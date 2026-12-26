#!/usr/bin/env python3
"""Start the karaoke server and give it a public https link (Cloudflare Quick Tunnel).

No Cloudflare account is needed. The link changes every run and works only while
this window stays open. The first run downloads cloudflared from its official
GitHub releases into ./bin and installs the two Python packages into ./.venv.
"""

import os
import platform
import queue
import re
import shutil
import subprocess
import sys
import tarfile
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

BASE = Path(__file__).resolve().parent
PORT = os.environ.get("WATERMUSIC_PORT", "8080")
RELEASES = "https://github.com/cloudflare/cloudflared/releases/latest/download/"
ROOM = "ปีใหม่"


def venv_python() -> Path:
    windows = os.name == "nt"
    python = BASE / ".venv" / ("Scripts/python.exe" if windows else "bin/python")
    ready = BASE / ".venv" / ".ready"
    if not ready.exists():
        print("กำลังติดตั้งส่วนประกอบ (ครั้งแรกครั้งเดียว)...")
        subprocess.check_call([sys.executable, "-m", "venv", str(BASE / ".venv")])
        subprocess.check_call([str(python), "-m", "pip", "install", "-q", "-r", str(BASE / "requirements.txt")])
        ready.touch()
    return python


def cloudflared() -> str:
    found = shutil.which("cloudflared")
    if found:
        return found
    system = platform.system()
    arch = "arm64" if platform.machine().lower() in ("arm64", "aarch64") else "amd64"
    name = "cloudflared.exe" if system == "Windows" else "cloudflared"
    target = BASE / "bin" / name
    if target.exists():
        return str(target)
    if system == "Windows":
        asset = "cloudflared-windows-amd64.exe"
    elif system == "Darwin":
        asset = f"cloudflared-darwin-{arch}.tgz"
    else:
        asset = f"cloudflared-linux-{arch}"
    print(f"กำลังดาวน์โหลด {asset} จาก GitHub ของ Cloudflare...")
    target.parent.mkdir(exist_ok=True)
    part = target.parent / (asset + ".part")
    urllib.request.urlretrieve(RELEASES + asset, part)
    if asset.endswith(".tgz"):
        with tarfile.open(part) as archive:
            # Copy out the one expected file; never extract the archive's own paths.
            source = archive.extractfile("cloudflared")
            with open(target, "wb") as out:
                shutil.copyfileobj(source, out)
        part.unlink()
    else:
        part.replace(target)
    target.chmod(0o755)
    return str(target)


def open_tunnel():
    process = subprocess.Popen(
        [cloudflared(), "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{PORT}"],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace",
    )
    lines: queue.Queue = queue.Queue()

    def drain():
        for line in process.stdout:
            if lines.qsize() < 500:
                lines.put(line)
        lines.put(None)

    threading.Thread(target=drain, daemon=True).start()
    seen, deadline = [], time.time() + 60
    while time.time() < deadline:
        try:
            line = lines.get(timeout=1)
        except queue.Empty:
            continue
        if line is None:
            break
        seen.append(line)
        match = re.search(r"https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com", line)
        if match:
            return process, match.group(0)
    process.terminate()
    print("".join(seen[-15:]))
    raise SystemExit("สร้างลิงก์สาธารณะไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่")


def main() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    python = venv_python()
    tunnel, url = open_tunnel()
    env = dict(os.environ, WATERMUSIC_PUBLIC_URL=url, WATERMUSIC_PORT=PORT, WATERMUSIC_HOST="127.0.0.1")
    server = subprocess.Popen([str(python), str(BASE / "server.py")], env=env, cwd=BASE)
    try:
        host_url = f"{url}/host/{urllib.parse.quote(ROOM)}"
        time.sleep(8)  # a brand-new tunnel name needs a moment before it resolves
        if server.poll() is not None:
            raise SystemExit(f"เซิร์ฟเวอร์เปิดไม่สำเร็จ (พอร์ต {PORT} อาจถูกใช้อยู่)")
        print(f"\n  ลิงก์สาธารณะ : {url}\n  จอใหญ่       : {host_url}\n\n  ห้ามปิดหน้าต่างนี้จนกว่างานจะจบ (กด Ctrl+C เพื่อปิด)\n")
        webbrowser.open(host_url)
        while server.poll() is None and tunnel.poll() is None:
            time.sleep(2)
        print("เซิร์ฟเวอร์หรืออุโมงค์หยุดทำงาน ให้เปิดใหม่อีกครั้ง")
    except KeyboardInterrupt:
        pass
    finally:
        for process in (server, tunnel):
            if process.poll() is None:
                process.terminate()


if __name__ == "__main__":
    main()
