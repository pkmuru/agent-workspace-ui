#!/usr/bin/env python3
"""Zip-deploy an app of this repo to an Azure App Service with the az CLI.

Needs the az CLI, signed in (`az login`), and a zip from scripts/build_zip.py.

Usage:
    python scripts/deploy_azure.py --app staat-command-center-app -g <resource-group> -n <app-name>
    python scripts/deploy_azure.py --app staat-command-center-app -g my-rg -n my-app --build   # build + zip first
    python scripts/deploy_azure.py --app staat-mcp-apps -g my-rg -n my-apps --build

The resource group and app name can also come from the env vars
AZURE_RESOURCE_GROUP and AZURE_WEBAPP_NAME. Pass --subscription to pick a subscription.

staat-mcp-apps: with --build, the pages are built for https://<app-name>.azurewebsites.net (or the
slot's host), unless --origin or MCP_APPS_ORIGIN names another origin (a custom domain). Its deploy
keeps the files of earlier deploys: an MCP server may still hand out a page's previous HTML for a
while, and that HTML names the previous asset files.
"""

from __future__ import annotations  # allows `str | None` on Python < 3.10

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APPS = sorted(p.name for p in (ROOT / "apps").iterdir() if (p / "package.json").is_file())
# Apps whose old hashed assets must stay after a deploy (see the docstring).
KEEP_OLD_FILES = {"staat-mcp-apps"}


def az(az_bin: str, *args: str, subscription: str | None) -> None:
    cmd = [az_bin, *args]
    if subscription:
        cmd += ["--subscription", subscription]
    print(">", " ".join(cmd))
    subprocess.run(cmd, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--app", required=True, choices=APPS, help="the app to deploy (a folder of apps/)")
    parser.add_argument("-g", "--resource-group", default=os.environ.get("AZURE_RESOURCE_GROUP"))
    parser.add_argument("-n", "--name", default=os.environ.get("AZURE_WEBAPP_NAME"), help="App Service name")
    parser.add_argument("-s", "--subscription", default=os.environ.get("AZURE_SUBSCRIPTION_ID"))
    parser.add_argument("--slot", help="deployment slot (optional)")
    parser.add_argument("--zip", type=Path, help="zip to deploy (default: apps/<app>/dist.zip)")
    parser.add_argument("--build", action="store_true", help="run scripts/build_zip.py first")
    parser.add_argument("--origin", help="staat-mcp-apps with --build: the origin the pages are served from")
    args = parser.parse_args()

    if not args.resource_group or not args.name:
        parser.error("resource group and app name are required (-g/-n or AZURE_RESOURCE_GROUP/AZURE_WEBAPP_NAME)")
    if args.origin and args.app != "staat-mcp-apps":
        parser.error("--origin is only for staat-mcp-apps")

    az_bin = shutil.which("az")  # resolves az.cmd on Windows
    if not az_bin:
        sys.exit("az CLI not found on PATH")

    zip_path = (args.zip or ROOT / "apps" / args.app / "dist.zip").resolve()
    if args.build:
        build = [sys.executable, str(ROOT / "scripts" / "build_zip.py"), "--app", args.app, "-o", str(zip_path)]
        if args.app == "staat-mcp-apps":
            host = f"{args.name}-{args.slot}" if args.slot else args.name
            build += ["--origin", args.origin or os.environ.get("MCP_APPS_ORIGIN") or f"https://{host}.azurewebsites.net"]
        subprocess.run(build, check=True)

    if not zip_path.is_file():
        sys.exit(f"{zip_path} not found; run scripts/build_zip.py or pass --build")

    target = ["--resource-group", args.resource_group, "--name", args.name]
    if args.slot:
        target += ["--slot", args.slot]

    # --clean removes files from the previous deploy that are not in this zip (old hashed assets).
    clean = "false" if args.app in KEEP_OLD_FILES else "true"
    az(az_bin, "webapp", "deploy", *target, "--src-path", str(zip_path), "--type", "zip", "--clean", clean,
       subscription=args.subscription)

    print(f"Deployed {zip_path.name} ({args.app}) to {args.name}")


if __name__ == "__main__":
    main()
