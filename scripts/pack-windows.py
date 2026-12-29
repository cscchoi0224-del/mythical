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
ASSET = "Mythical-Windows-8.41.zip"
BASE_ASSET = "Mythical-Windows-8.40.zip"
TAG = "v8.41"
BASE_TAG = "v8.40"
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
                "8.41\n新增設定頁「畫質」專區並完整支援 SVP + NVIDIA HDR 一同啟動：\n1. 設定頁新增「畫質」摺疊區塊：提供「啟用畫質設定」總開關、一鍵快速預設（超分 + HDR／標準超分／純淨原畫）、NVIDIA 超分（RTX VSR）、NVIDIA HDR（RTX Video HDR）、去色帶、銳化與強度、降噪與強度、GLSL 畫質著色器（ArtCNN／Anime4K）與縮放演算法。\n2. 修復 SVP 模式下的 NVIDIA HDR 輸出：補齊 --target-colorspace-hint=yes 與自動色彩空間同步，開啟 NVIDIA HDR 時播放自動連動開啟 Windows HDR，並可與 NVIDIA 超分及 SVP 4 補幀同時啟動。\n3. 解耦 NVIDIA 超分與 HDR 旗標並加入容錯退回：超分與 HDR 可獨立開關；若本機 SVP MPV 版本或顯卡不支援 nvidia-true-hdr=yes，phoenix-sr.lua 會自動恢復標準色彩空間、提示 OSD 並保留 NVIDIA 超分。\n4. SVP 模式動態著色器控制：不再寫死載入著色器，改為依畫質設定動態套用且在影片切換時自動略過無變動的著色器重編譯。\n",
                encoding="utf-8",
            )
            subprocess.check_call(["gh", "release", "create", TAG, "--repo", REPO, "--title", "8.41", "--notes-file", str(notes)])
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
