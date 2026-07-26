#!/usr/bin/env bash
# 在能 SSH 到目标机的机器上执行：
#   export DEPLOY_PASS='你的密码'
#   bash scripts/remote_bootstrap.sh
set -euo pipefail

HOST="${DEPLOY_HOST:-101.37.80.155}"
PASS="${DEPLOY_PASS:?set DEPLOY_PASS}"
APP_USER="${APP_USER:-silin}"
REMOTE_DIR="${REMOTE_DIR:-/home/${APP_USER}/arena-scan}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

ssh_opts=(-o StrictHostKeyChecking=no -o PreferredAuthentications=password -o PubkeyAuthentication=no)

sshpass -p "$PASS" ssh "${ssh_opts[@]}" "root@${HOST}" bash -s <<EOF
set -euo pipefail
id -u ${APP_USER} >/dev/null 2>&1 || useradd -m -s /bin/bash ${APP_USER}
echo '${APP_USER}:${PASS}' | chpasswd
command -v docker >/dev/null 2>&1 || curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
docker compose version >/dev/null 2>&1 || (apt-get update && apt-get install -y docker-compose-plugin)
usermod -aG docker ${APP_USER}
mkdir -p ${REMOTE_DIR}
chown -R ${APP_USER}:${APP_USER} /home/${APP_USER}
EOF

TMP=$(mktemp /tmp/arena-scan-XXXXXX.tgz)
tar -czf "$TMP" \
  --exclude=node_modules --exclude=dist --exclude=.git --exclude=.cursor \
  --exclude=docs --exclude=design --exclude=scripts \
  -C "$ROOT" \
  Dockerfile docker-compose.yml .dockerignore \
  package.json package-lock.json index.html \
  vite.config.ts tsconfig.json tsconfig.app.json .env \
  src server public data/demo data/runtime

sshpass -p "$PASS" scp "${ssh_opts[@]}" "$TMP" "root@${HOST}:/tmp/arena-scan-deploy.tgz"
rm -f "$TMP"

sshpass -p "$PASS" ssh "${ssh_opts[@]}" "root@${HOST}" bash -s <<EOF
set -euo pipefail
rm -rf ${REMOTE_DIR}
mkdir -p ${REMOTE_DIR}
tar -xzf /tmp/arena-scan-deploy.tgz -C ${REMOTE_DIR}
mkdir -p ${REMOTE_DIR}/data/runtime ${REMOTE_DIR}/data/demo
sed -i 's/^PORT=.*/PORT=5173/' ${REMOTE_DIR}/.env || true
grep -q '^HOST=' ${REMOTE_DIR}/.env || echo 'HOST=0.0.0.0' >> ${REMOTE_DIR}/.env
sed -i 's/^HOST=.*/HOST=0.0.0.0/' ${REMOTE_DIR}/.env
chown -R ${APP_USER}:${APP_USER} ${REMOTE_DIR}
rm -f /tmp/arena-scan-deploy.tgz
su - ${APP_USER} -c "cd ${REMOTE_DIR} && sg docker -c 'docker compose up -d --build'"
docker ps --filter name=arena-scan
curl -fsS http://127.0.0.1:5173/api/health
echo
echo "OK http://${HOST}:5173/"
EOF
