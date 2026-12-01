#!/usr/bin/env python3
"""Build the app and package dist/ into a zip ready for Azure App Service zip deploy.

Usage:
    python scripts/build_zip.py              # npm run build, then zip dist/ -> dist.zip
    python scripts/build_zip.py --skip-build # zip the existing dist/
    python scripts/build_zip.py -o out.zip   # choose the zip path
"""

import argparse
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def build() -> None:
    npm = shutil.which("npm")  # resolves npm.cmd on Windows
    if not npm:
        sys.exit("npm not found on PATH")
    print("> npm run build")
    subprocess.run([npm, "run", "build"], cwd=ROOT, check=True)


def make_zip(out: Path) -> None:
    if not (DIST / "index.html").is_file():
        sys.exit(f"{DIST / 'index.html'} not found; run the build first")
    out.unlink(missing_ok=True)
    count = 0
    # Files go at the root of the zip (index.html, not dist/index.html),
    # because App Service unpacks the zip straight into wwwroot.
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(DIST.rglob("*")):
            if path.is_file():
                zf.write(path, path.relative_to(DIST).as_posix())
                count += 1
    size_kb = out.stat().st_size / 1024
    print(f"Wrote {out} ({count} files, {size_kb:.0f} KB)")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--skip-build", action="store_true", help="zip the existing dist/ without building")
    parser.add_argument("-o", "--output", type=Path, default=ROOT / "dist.zip", help="zip path (default: dist.zip)")
    args = parser.parse_args()

    if not args.skip_build:
        build()
    make_zip(args.output.resolve())


if __name__ == "__main__":
    main()
