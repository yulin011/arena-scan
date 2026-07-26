import os
import sys

import paramiko

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

host = os.environ.get("DEPLOY_HOST", "101.37.80.155")
pw = os.environ["DEPLOY_PASS"]

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(host, username="root", password=pw, timeout=30, allow_agent=False, look_for_keys=False)


def run(cmd: str, check: bool = True, timeout: int = 1200) -> str:
    print("$", cmd)
    _, stdout, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = stdout.read().decode("utf-8", "replace")
    code = stdout.channel.recv_exit_status()
    tail = out[-6000:] if len(out) > 6000 else out
    print(tail)
    if check and code != 0:
        raise SystemExit(f"fail {code}: {cmd}")
    return out


run("docker ps -a --filter name=arena-scan", check=False)
run("id silin; groups silin; ls -la /home/silin/arena-scan | head -n 20")
run(
    "su - silin -c \"cd /home/silin/arena-scan && sg docker -c 'docker compose up -d --build'\"",
    timeout=1200,
)
run("docker ps --filter name=arena-scan")
run(
    "curl -fsS http://127.0.0.1:5173/api/health || "
    "(echo '--- logs ---'; docker logs arena-scan --tail 120; exit 1)"
)
c.close()
print(f"OK http://{host}:5173/")
