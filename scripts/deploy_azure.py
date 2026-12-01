#!/usr/bin/env python3
"""Zip-deploy the built app to an Azure App Service with the az CLI.

Needs the az CLI, signed in (`az login`), and a zip from scripts/build_zip.py.

Usage:
    python scripts/deploy_azure.py -g <resource-group> -n <app-name>
    python scripts/deploy_azure.py -g my-rg -n my-app --build          # build + zip first

The resource group and app name can also come from the env vars
AZURE_RESOURCE_GROUP and AZURE_WEBAPP_NAME. Pass --subscription to pick a subscription.
"""

from __future__ import annotations  # allows `str | None` on Python < 3.10

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def az(az_bin: str, *args: str, subscription: str | None) -> None:
    cmd = [az_bin, *args]
    if subscription:
        cmd += ["--subscription", subscription]
    print(">", " ".join(cmd))
    subprocess.run(cmd, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("-g", "--resource-group", default=os.environ.get("AZURE_RESOURCE_GROUP"))
    parser.add_argument("-n", "--name", default=os.environ.get("AZURE_WEBAPP_NAME"), help="App Service name")
    parser.add_argument("-s", "--subscription", default=os.environ.get("AZURE_SUBSCRIPTION_ID"))
    parser.add_argument("--slot", help="deployment slot (optional)")
    parser.add_argument("--zip", type=Path, default=ROOT / "dist.zip", help="zip to deploy (default: dist.zip)")
    parser.add_argument("--build", action="store_true", help="run scripts/build_zip.py first")
    args = parser.parse_args()

    if not args.resource_group or not args.name:
        parser.error("resource group and app name are required (-g/-n or AZURE_RESOURCE_GROUP/AZURE_WEBAPP_NAME)")

    az_bin = shutil.which("az")  # resolves az.cmd on Windows
    if not az_bin:
        sys.exit("az CLI not found on PATH")

    if args.build:
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build_zip.py"), "-o", str(args.zip)], check=True)

    zip_path = args.zip.resolve()
    if not zip_path.is_file():
        sys.exit(f"{zip_path} not found; run scripts/build_zip.py or pass --build")

    target = ["--resource-group", args.resource_group, "--name", args.name]
    if args.slot:
        target += ["--slot", args.slot]

    # --clean removes files from the previous deploy that are not in this zip (old hashed assets).
    az(az_bin, "webapp", "deploy", *target, "--src-path", str(zip_path), "--type", "zip", "--clean", "true",
       subscription=args.subscription)

    print(f"Deployed {zip_path.name} to {args.name}")


if __name__ == "__main__":
    main()
