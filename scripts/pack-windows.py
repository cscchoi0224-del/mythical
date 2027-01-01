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
ASSET = "Mythical-Windows-8.73.zip"
BASE_ASSET = "Mythical-Windows-8.72.zip"
TAG = "v8.73"
BASE_TAG = "v8.72"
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
                "8.73\n全面升級 Phoenix／Chimera 個性化設定與功能開關：\n"
                "1. 外觀與動效：新增 6 套全局強調色主題（暖銅／琥珀／冰藍／翡翠／玫瑰／銀霧，黑夜與白天模式同步適配）、丁達爾光影模式（動態／靜態／純色）、卡片滑鼠微光、懸停微動、平滑滾動與低動效／極速模式。\n"
                "2. 片庫瀏覽與播放：新增啟動預設頁面、主頁預設分頁、側欄預設展開／收合／記憶、卡片點擊行為（直接播放／點擊選取）、4 項卡片資訊顯示開關、滑鼠懸停預載連結，以及跨內建播放器與 Windows MPV 的播放進度記憶與清除功能。\n"
                "3. 隱私與推介：新增視窗失焦自動模糊、快速遮蔽快捷鍵（`Alt + B`）與即時遮蔽／解除、推介觀看學習開關（關閉即無痕瀏覽）與觀看紀錄清除。\n"
                "4. 快取管理與設定備份：新增縮圖與列表索引快取即時容量統計與一鍵清除重建，以及應用程式設定 JSON 匯出／匯入備份還原（自動排除所有帳號與登入憑證）。\n",
                encoding="utf-8",
            )
            subprocess.check_call(["gh", "release", "create", TAG, "--repo", REPO, "--title", "8.73", "--notes-file", str(notes)])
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
