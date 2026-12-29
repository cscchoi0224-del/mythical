#!/usr/bin/env python3
"""Overlay desktop/windows onto the Mythical Windows zip.

The Electron binary stays in the last GitHub release. Shell scripts in
desktop/windows replace resources/app. The web build under
desktop/windows/web is a separate windows-web.zip so the emergency shell
update stays small. A full installer still contains both.
"""

import argparse
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHELL = ROOT / "desktop" / "windows"
WEB = SHELL / "web"
PREFIX = "Mythical-win32-x64/resources/app/"
ASSET = "Mythical-Windows-8.38.zip"
BASE_ASSET = "Mythical-Windows-8.37.zip"
TAG = "v8.38"
BASE_TAG = "v8.37"
REPO = "cscchoi0224-del/mythical"


def ignored(path: Path) -> bool:
    return path.name.startswith(".") or "__pycache__" in path.parts


def shell_paths():
    return [
        path
        for path in SHELL.rglob("*")
        if path.is_file() and not ignored(path) and "web" not in path.relative_to(SHELL).parts
    ]


def web_paths():
    if not (WEB / "server" / "index.mjs").is_file():
        return []
    return [path for path in WEB.rglob("*") if path.is_file() and not ignored(path)]


def write_zip(dest: Path, files: list[tuple[str, Path]], sanitize: bool = False):
    dest.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as zout:
        for name, path in files:
            data = path.read_bytes()
            if sanitize:
                # The installed updater treats any ".." in a name as a path escape.
                # Rolldown writes "[...]" into chunk names, so rename just for this zip.
                name = name.replace("[...]", "[x]")
                data = data.replace(b"[...]", b"[x]")
            zout.writestr(name, data)
    print(f"packed {dest} ({dest.stat().st_size} bytes, {len(files)} files)")
    return dest


def write_shell_zip():
    files = [(path.relative_to(SHELL).as_posix(), path) for path in shell_paths()]
    return write_zip(ROOT / "public" / "windows-shell.zip", files)


def write_web_zip():
    paths = web_paths()
    if not paths:
        print("skip windows-web.zip：還沒有 desktop/windows/web，請先 npm run build:desktop")
        return None
    version = SHELL / "version.json"
    files = [(path.relative_to(WEB).as_posix(), path) for path in paths]
    if version.is_file() and not any(name == "version.json" for name, _path in files):
        files.append(("version.json", version))
    return write_zip(ROOT / "public" / "windows-web.zip", files, sanitize=True)


def shell_files():
    files = {}
    for path in shell_paths():
        files[PREFIX + path.relative_to(SHELL).as_posix()] = path.read_bytes()
    for path in web_paths():
        files[PREFIX + "web/" + path.relative_to(WEB).as_posix()] = path.read_bytes()
    icon = ROOT / "public" / "mythical.png"
    if icon.is_file():
        files[PREFIX + "mythical.png"] = icon.read_bytes()
    version = json.loads((SHELL / "version.json").read_text(encoding="utf-8"))
    web_version = WEB / "version.json"
    if web_version.is_file():
        built = json.loads(web_version.read_text(encoding="utf-8"))
        if built.get("shell") != version.get("shell") or built.get("web") != version.get("web"):
            raise SystemExit(f"版本不一致：殼 {version}，網頁 {built}")
    if not files:
        raise SystemExit(f"沒有殼檔案：{SHELL}")
    return files


def rewrite(base: Path, dest: Path, files: dict):
    seen = set()
    web_prefix = PREFIX + "web/"
    has_web = any(name.startswith(web_prefix) for name in files)
    with zipfile.ZipFile(base) as zin, zipfile.ZipFile(dest, "w") as zout:
        for info in zin.infolist():
            if has_web and info.filename.startswith(web_prefix) and info.filename not in files:
                continue
            data = files.get(info.filename)
            if data is None:
                data = zin.read(info.filename)
            else:
                seen.add(info.filename)
                info.compress_type = zipfile.ZIP_DEFLATED
            zout.writestr(info, data)
        missing = [name for name in files if name not in seen]
        for name in missing:
            zout.writestr(name, files[name], compress_type=zipfile.ZIP_DEFLATED)
    return seen, missing


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", type=Path, help="existing Mythical Windows zip")
    parser.add_argument("--out", type=Path, default=ROOT / "artifacts" / ASSET)
    parser.add_argument("--upload", action="store_true")
    parser.add_argument("--shell-only", action="store_true")
    args = parser.parse_args()
    write_shell_zip()
    web = write_web_zip()
    if args.shell_only:
        return
    base = args.base
    if base is None:
        base = Path("/tmp") / BASE_ASSET
        if not base.is_file():
            subprocess.check_call(["gh", "release", "download", BASE_TAG, "--repo", REPO, "--pattern", BASE_ASSET, "--output", str(base)])
    files = shell_files()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    seen, added = rewrite(base, args.out, files)
    print(f"packed {args.out} ({args.out.stat().st_size} bytes), replaced {len(seen)}, added {len(added)}")
    if args.upload:
        view = subprocess.run(["gh", "release", "view", TAG, "--repo", REPO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if view.returncode != 0:
            notes = Path("/tmp") / "mythical-release-notes.txt"
            notes.write_text(
                "8.38\n不影響使用習慣的影片秒開全鏈路優化：\n1. 修復背景預熱 MPV processKey 失配：啟動時按實際畫質設定持久化精準預熱常駐 MPV、預套初始 runtime 並啟用 --gpu-shader-cache=yes，徹底消除首部片冷重啟。\n2. 縮短雙擊等待並即時預取：維持單擊播片／雙擊詳情頁習慣，雙擊視窗由 500ms 縮為 220ms 且第一下點擊當下立刻背景預取直鏈；滑鼠懸停影片卡 200ms 自動單飛預取並快取直鏈（3～5 分鐘 TTL）。\n3. 常駐 Win32 輔助行程取代冷啟 PowerShell：HDR 切換與視窗置頂改由啟動時編譯一次的常駐 win-helper 執行（< 5ms），消除播片前 0.8～2.5 秒卡頓與重複搶 CPU。\n4. MPV IPC 單連線管線化＋畫質差異化跳過：設定未變時略過重複 runtime／Shader 清空重載，單條 pipe 連線批次送出開播指令；SVP 合併為單次指令寫入且輪詢由 50ms 縮為 15ms；冷啟動 launch 偵測到 IPC 即刻就緒不再硬睡 1600ms。\n5. AI 字幕節點非阻塞＋清單首部即開：開著 AI 字幕點片直接開播由背景掛載節點；順序／隨機播放拿到第 1 部直鏈即刻開播，其餘背景追加（補齊 preload playMore／warm／setVolume 並支援 SVP 追加）。\n6. 媒體代理、線上片與 Telegram 加速：媒體代理加上 TLS Keep-Alive 與 302 轉址快取；線上片優先輕量 HTTP 解析並移除封面阻塞；Telegram 影片改原生 Uint8Array 非同步寫入並復用常駐 MPV。\n",
                encoding="utf-8",
            )
            subprocess.check_call(["gh", "release", "create", TAG, "--repo", REPO, "--title", "8.38", "--notes-file", str(notes)])
        subprocess.check_call(["gh", "release", "upload", TAG, str(args.out), "--clobber", "--repo", REPO])
        shell = ROOT / "public" / "windows-shell.zip"
        subprocess.check_call(["gh", "release", "upload", TAG, str(shell), "--clobber", "--repo", REPO])
        version = SHELL / "version.json"
        subprocess.check_call(["gh", "release", "upload", TAG, str(version), "--clobber", "--repo", REPO])
        if web:
            subprocess.check_call(["gh", "release", "upload", TAG, str(web), "--clobber", "--repo", REPO])
        print("uploaded", ASSET, "windows-shell.zip" + (" and windows-web.zip" if web else ""))


if __name__ == "__main__":
    sys.exit(main() or 0)
