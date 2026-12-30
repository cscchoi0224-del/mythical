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
ASSET = "Mythical-Windows-8.57.zip"
BASE_ASSET = "Mythical-Windows-8.56.zip"
TAG = "v8.57"
BASE_TAG = "v8.56"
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
                "8.57\n統一磁力、分享與下載分頁視覺風格，全面對齊主頁面黑金透光玻璃質感：\n"
                "1. 磁力分頁（`MagnetsPage`）：升級為半透明黑金玻璃表單與任務卡片（透出 4K 動態丁達爾光線）、黃銅聚焦光暈輸入框、狀態膠囊標籤、質感空狀態與滾動頂部羽化遮罩（`lane-mask`）。\n"
                "2. 下載分頁（`DownloadsPage`）：同步升級為半透明玻璃卡片、黃銅狀態膠囊（完成／下載中／失敗）、`glass-chip` 操作按鈕、質感空狀態與滾動頂部羽化遮罩。\n"
                "3. 分享抽屜（`ShareDialog`）：升級為毛玻璃半透明右側抽屜、黃銅光暈輸入框、膠囊「全部儲存」按鈕與獨立透光檔案卡片列。\n",
                encoding="utf-8",
            )
            subprocess.check_call(["gh", "release", "create", TAG, "--repo", REPO, "--title", "8.57", "--notes-file", str(notes)])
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
