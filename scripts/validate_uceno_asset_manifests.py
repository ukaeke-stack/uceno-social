#!/usr/bin/env python3
"""Validate UCENO asset provenance manifests against the versioned JSON Schema."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker


def validate(schema_path: Path, manifest_paths: list[Path]) -> list[str]:
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    failures: list[str] = []
    for path in manifest_paths:
        try:
            instance = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            failures.append(f"{path}: cannot read valid JSON: {exc}")
            continue
        errors = sorted(validator.iter_errors(instance), key=lambda error: list(map(str, error.absolute_path)))
        for error in errors:
            location = ".".join(map(str, error.absolute_path)) or "$"
            failures.append(f"{path}:{location}: {error.message}")
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--schema", type=Path, default=Path("schemas/uceno-asset-manifest.schema.json"))
    parser.add_argument("manifests", nargs="+", type=Path)
    args = parser.parse_args()
    failures = validate(args.schema, args.manifests)
    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1
    print(f"Validated {len(args.manifests)} UCENO asset manifest(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
