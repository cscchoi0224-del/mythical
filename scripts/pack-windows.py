#!/usr/bin/env python3
"""Overlay desktop/windows onto the Mythical Windows zip.

The Electron binary stays in the last GitHub release. Shell scripts in
desktop/windows replace resources/app, then the zip can be uploaded again.
Also writes public/windows-shell.zip for the in-app update button.
"""

import argparse
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHELL = ROOT / "desktop" / "windows"
PREFIX = "Mythical-win32-x64/resources/app/"
ASSET = "Mythical-Windows-2.0.zip"
BASE_ASSET = "Mythical-Windows-1.0.zip"
TAG = "v2.0"
BASE_TAG = "v1.0"
REPO = "cscchoi0224-del/mythical"


def shell_paths():
    return [path for path in SHELL.rglob("*") if path.is_file() and not path.name.startswith(".")]


def write_shell_zip():
    dest = ROOT / "public" / "windows-shell.zip"
    dest.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as zout:
        for path in shell_paths():
            zout.write(path, path.relative_to(SHELL).as_posix())
    print(f"shell {dest} ({dest.stat().st_size} bytes)")
    return dest


def shell_files():
    files = {}
    for path in shell_paths():
        files[PREFIX + path.relative_to(SHELL).as_posix()] = path.read_bytes()
    icon = ROOT / "public" / "mythical.png"
    if icon.is_file():
        files[PREFIX + "mythical.png"] = icon.read_bytes()
    if not files:
        raise SystemExit(f"沒有殼檔案：{SHELL}")
    return files


def rewrite(base: Path, dest: Path, files: dict):
    seen = set()
    with zipfile.ZipFile(base) as zin, zipfile.ZipFile(dest, "w") as zout:
        for info in zin.infolist():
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
            subprocess.check_call(["gh", "release", "create", TAG, "--repo", REPO, "--title", "Mythical 2.0", "--notes", "Windows 版 2.0。"])
        subprocess.check_call(["gh", "release", "upload", TAG, str(args.out), "--clobber", "--repo", REPO])
        shell = ROOT / "public" / "windows-shell.zip"
        subprocess.check_call(["gh", "release", "upload", TAG, str(shell), "--clobber", "--repo", REPO])
        print("uploaded", ASSET, "and windows-shell.zip")


if __name__ == "__main__":
    sys.exit(main() or 0)
