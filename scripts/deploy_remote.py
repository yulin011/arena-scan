"""
One-shot deploy to remote Docker host.
Usage (PowerShell):
  $env:DEPLOY_HOST='172.17.115.116'
  $env:DEPLOY_PASS='...'
  python scripts/deploy_remote.py
"""
from __future__ import annotations

import io
import os
import sys
import tarfile
import time
from pathlib import Path

import paramiko

ROOT = Path(__file__).resolve().parents[1]
HOST = os.environ.get("DEPLOY_HOST", "101.37.80.155")
ROOT_USER = os.environ.get("DEPLOY_USER", "root")
PASS = os.environ.get("DEPLOY_PASS", "")
APP_USER = os.environ.get("APP_USER", "silin")
REMOTE_DIR = os.environ.get("REMOTE_DIR", f"/home/{APP_USER}/arena-scan")

INCLUDE_PREFIXES = (
    "Dockerfile",
    "docker-compose.yml",
    ".dockerignore",
    "package.json",
    "package-lock.json",
    "index.html",
    "vite.config.ts",
    "tsconfig.json",
    "tsconfig.app.json",
    ".env",
    "src/",
    "server/",
    "public/",
    "data/demo/",
    "data/runtime/",
)

SKIP_DIRS = {
    "node_modules",
    "dist",
    ".git",
    ".cursor",
    "docs",
    "design",
    "scripts",
}


def die(msg: str) -> None:
    print(f"[deploy] ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def should_include(rel: str) -> bool:
    rel = rel.replace("\\", "/")
    for p in INCLUDE_PREFIXES:
        if p.endswith("/"):
            if rel.startswith(p) or rel == p[:-1]:
                return True
        elif rel == p:
            return True
    return False


def make_tarball() -> bytes:
    buf = io.BytesIO()
    count = 0
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for path in ROOT.rglob("*"):
            if not path.is_file():
                continue
            rel = path.relative_to(ROOT).as_posix()
            parts = rel.split("/")
            if any(p in SKIP_DIRS for p in parts):
                continue
            if not should_include(rel):
                continue
            tar.add(path, arcname=rel)
            count += 1
    print(f"[deploy] packed {count} files")
    return buf.getvalue()


def ssh_connect() -> paramiko.SSHClient:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        HOST,
        username=ROOT_USER,
        password=PASS,
        timeout=30,
        allow_agent=False,
        look_for_keys=False,
    )
    return client


def run(client: paramiko.SSHClient, cmd: str, check: bool = True, timeout: int = 600) -> str:
    print(f"$ {cmd}")
    stdin, stdout, stderr = client.exec_command(cmd, get_pty=True, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    text = (out + ("\n" + err if err.strip() else "")).rstrip()
    if text:
        safe = text.encode(sys.stdout.encoding or "utf-8", errors="replace").decode(
            sys.stdout.encoding or "utf-8",
            errors="replace",
        )
        print(safe)
    if check and code != 0:
        die(f"command failed ({code}): {cmd}")
    return out


def main() -> None:
    if not PASS:
        die("set DEPLOY_PASS env var")
    if not (ROOT / ".env").exists():
        die(".env missing — copy from .env.example first")

    print("[deploy] packing...")
    blob = make_tarball()
    print(f"[deploy] archive {len(blob)} bytes → {HOST}")

    client = ssh_connect()
    try:
        run(client, f"id -u {APP_USER} >/dev/null 2>&1 || useradd -m -s /bin/bash {APP_USER}", check=False)
        # password via chpasswd stdin over SSH channel (avoid shell metachar issues)
        chan = client.get_transport().open_session()
        chan.exec_command("chpasswd")
        chan.sendall(f"{APP_USER}:{PASS}\n".encode())
        chan.shutdown_write()
        _ = chan.recv_exit_status()
        print(f"[deploy] password set for {APP_USER}")

        run(client, "command -v docker >/dev/null 2>&1 || (curl -fsSL https://get.docker.com | sh)", check=False)
        run(client, "systemctl enable --now docker", check=False)
        # compose plugin
        run(
            client,
            "docker compose version >/dev/null 2>&1 || "
            "(apt-get update && apt-get install -y docker-compose-plugin)",
            check=False,
        )
        run(client, f"usermod -aG docker {APP_USER}")

        remote_tar = "/tmp/arena-scan-deploy.tgz"
        sftp = client.open_sftp()
        print(f"[deploy] uploading {remote_tar} ...")
        with sftp.file(remote_tar, "wb") as f:
            f.write(blob)
        sftp.close()

        run(client, f"rm -rf {REMOTE_DIR} && mkdir -p {REMOTE_DIR}")
        run(client, f"tar -xzf {remote_tar} -C {REMOTE_DIR}")
        run(client, f"mkdir -p {REMOTE_DIR}/data/runtime {REMOTE_DIR}/data/demo")
        run(
            client,
            f"if grep -q '^PORT=' {REMOTE_DIR}/.env; then "
            f"sed -i 's/^PORT=.*/PORT=5173/' {REMOTE_DIR}/.env; "
            f"else echo 'PORT=5173' >> {REMOTE_DIR}/.env; fi",
        )
        run(
            client,
            f"if grep -q '^HOST=' {REMOTE_DIR}/.env; then "
            f"sed -i 's/^HOST=.*/HOST=0.0.0.0/' {REMOTE_DIR}/.env; "
            f"else echo 'HOST=0.0.0.0' >> {REMOTE_DIR}/.env; fi",
        )
        run(client, f"chown -R {APP_USER}:{APP_USER} /home/{APP_USER}")
        run(client, f"rm -f {remote_tar}")

        # build/run with docker group via sg
        run(
            client,
            f"su - {APP_USER} -c \"cd {REMOTE_DIR} && sg docker -c 'docker compose down --remove-orphans'\"",
            check=False,
        )
        run(
            client,
            f"su - {APP_USER} -c \"cd {REMOTE_DIR} && sg docker -c 'docker compose up -d --build'\"",
            timeout=1200,
        )

        time.sleep(5)
        run(client, "docker ps --filter name=arena-scan")
        run(client, "curl -fsS http://127.0.0.1:5173/api/health || docker logs arena-scan --tail 80", check=False)
        print(f"[deploy] OK → http://{HOST}:5173/")
    finally:
        client.close()


if __name__ == "__main__":
    main()
