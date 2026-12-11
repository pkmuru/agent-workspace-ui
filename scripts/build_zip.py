#!/usr/bin/env python3
"""Build an app of this repo and package its dist/ into a zip ready for Azure App Service zip deploy.

Usage:
    python scripts/build_zip.py --app staat-command-center-app            # pnpm nx build, then zip
    python scripts/build_zip.py --app staat-mcp-apps --origin https://<apps-host>
    python scripts/build_zip.py --app staat-command-center-app --skip-build   # zip the existing dist/
    python scripts/build_zip.py --app staat-command-center-app -o out.zip     # choose the zip path

The zip goes to apps/<app>/dist.zip unless -o says otherwise.

--origin (staat-mcp-apps only) is where the pages will be served: a build writes it before every
asset URL. It sets MCP_APPS_ORIGIN for the build; without it, the build uses MCP_APPS_ORIGIN from
the environment, else apps/staat-mcp-apps/apps.config.ts.
"""

from __future__ import annotations  # allows `str | None` on Python < 3.10

import argparse
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS = sorted(p.name for p in (ROOT / "apps").iterdir() if (p / "package.json").is_file())


def build(app: str, origin: str | None) -> None:
    pnpm = shutil.which("pnpm")  # resolves pnpm.cmd on Windows
    if not pnpm:
        sys.exit("pnpm not found on PATH")
    env = dict(os.environ)
    if origin:
        env["MCP_APPS_ORIGIN"] = origin
    print(f"> pnpm nx build {app}" + (f"  (MCP_APPS_ORIGIN={origin})" if origin else ""))
    subprocess.run([pnpm, "nx", "build", app], cwd=ROOT, env=env, check=True)


def make_zip(dist: Path, out: Path) -> None:
    if not (dist / "index.html").is_file() and not any(dist.glob("*/index.html")):
        sys.exit(f"no index.html in {dist}; run the build first")
    out.unlink(missing_ok=True)
    count = 0
    # Files go at the root of the zip (index.html, not dist/index.html),
    # because App Service unpacks the zip straight into wwwroot.
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(dist.rglob("*")):
            if path.is_file():
                zf.write(path, path.relative_to(dist).as_posix())
                count += 1
    size_kb = out.stat().st_size / 1024
    print(f"Wrote {out} ({count} files, {size_kb:.0f} KB)")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--app", required=True, choices=APPS, help="the app to build (a folder of apps/)")
    parser.add_argument("--origin", help="staat-mcp-apps: the origin the pages are served from (https://...)")
    parser.add_argument("--skip-build", action="store_true", help="zip the existing dist/ without building")
    parser.add_argument("-o", "--output", type=Path, help="zip path (default: apps/<app>/dist.zip)")
    args = parser.parse_args()

    if args.origin and args.app != "staat-mcp-apps":
        parser.error("--origin is only for staat-mcp-apps")
    if not args.skip_build:
        build(args.app, args.origin)
    out = (args.output or ROOT / "apps" / args.app / "dist.zip").resolve()
    make_zip(ROOT / "apps" / args.app / "dist", out)


if __name__ == "__main__":
    main()
