#!/usr/bin/env python3
"""Validate the committed UCENO city-asset inventory without network access."""
import argparse
import json
import pathlib
import sys

from city_asset_inventory import InventoryError, validate_inventory

DEFAULT_PATH = pathlib.Path("data/virtual-world/city-asset-inventory.json")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inventory", nargs="?", type=pathlib.Path, default=DEFAULT_PATH)
    args = parser.parse_args()
    try:
        inventory = json.loads(args.inventory.read_text(encoding="utf-8"))
        report = validate_inventory(inventory)
    except (OSError, json.JSONDecodeError, InventoryError) as exc:
        print(f"INVALID city asset inventory: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
    print(
        "VALID city asset inventory: "
        f"{report['record_count']} records, "
        f"{report['identity_count']} unique provider/source identities, "
        f"{len(report['duplicate_binary_groups'])} cross-provider duplicate hash groups"
    )


if __name__ == "__main__":
    main()
