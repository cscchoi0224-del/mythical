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
ASSET = "Mythical-Windows-8.39.zip"
BASE_ASSET = "Mythical-Windows-8.38.zip"
TAG = "v8.39"
BASE_TAG = "v8.38"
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
                "8.39\n修復開啟 SVP 4 時 MPV 播放器按鈕高延遲（時間線跳轉、暫停、關閉、縮小／全螢幕切換）：\n1. phoenix-osc.lua 全面無鎖化與非同步疊加層：改由 observe_property 快取所有播放狀態與滑鼠座標，移動滑鼠與渲染 OSC 零同步鎖呼叫；以非同步單飛 osd-overlay 取代同步 osd:update()，相同畫面自動跳過，並合併 MOUSE_MOVE 事件，徹底消除 SVP 4 下 Lua 事件佇列堆積。\n2. 修復時間線雙重跳轉與拖曳卡死：點一下時間條僅送出 1 次非同步 keyframes seek（不再 down＋up 連跳 2 次）；拖曳時游標即時 60fps 跟手，實際 seek 合併限流為最多 1 筆進行中，鬆手精準落點。\n3. 暫停／全螢幕縮小／關閉全非同步零阻塞：暫停改原子非同步 cycle pause、縮小／全螢幕改非同步 cycle fullscreen；關閉時立刻並行通知 phoenix-sr 停止重裝濾鏡、隱藏縮小並 stop，待 idle 後才清 vf（不再在播放中重建 VapourSynth）。\n4. phoenix-sr.lua 防抖與避讓：縮放／視窗化／最小化時防抖 400ms 且最小化／關閉中直接略過，避免一按縮小或關閉就同步抽換 @phoenix-nv 造成 VapourSynth 整條重刷；方向鍵單按跳轉不再拆裝 SVP，長按才暫卸。\n5. 修正 SVP 4 解碼與緩衝參數：SVP 模式改用官方建議的 --hwdec=d3d11va-copy、--vd-lavc-dr=no 與 --framedrop=vo（非 SVP 維持 d3d11va 零拷貝），消除解碼器與 VapourSynth 爭搶鎖造成的操作卡頓。\n",
                encoding="utf-8",
            )
            subprocess.check_call(["gh", "release", "create", TAG, "--repo", REPO, "--title", "8.39", "--notes-file", str(notes)])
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
