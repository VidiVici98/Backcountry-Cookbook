#!/usr/bin/env python3
"""
update_recipe_jsons.py

Utility script for maintaining recipe JSON files in the Backcountry Cookbook.

What it does:
  1. Reads data/recipes/0-recipe-template.json as the authoritative schema.
  2. For every recipe JSON (excluding the template), ensures all top-level
     fields and continuation sub-keys defined in the template are present.
     Missing fields are added with empty/default values; existing content is
     never overwritten.
  3. Validates data/index.json for broken file references and offers to fix
     them (or fixes them automatically when --fix-index is passed).

Usage:
  python3 update_recipe_jsons.py              # report issues only
  python3 update_recipe_jsons.py --apply      # apply schema fixes to recipes
  python3 update_recipe_jsons.py --fix-index  # fix broken index.json references
  python3 update_recipe_jsons.py --apply --fix-index  # apply both
"""

import argparse
import json
import os
import sys
from copy import deepcopy
from difflib import SequenceMatcher

RECIPES_DIR = os.path.join(os.path.dirname(__file__), "data", "recipes")
TEMPLATE_FILE = os.path.join(RECIPES_DIR, "0-recipe-template.json")
INDEX_FILE = os.path.join(os.path.dirname(__file__), "data", "index.json")

# Fields that are optional — only their sub-keys are enforced if the field
# already exists; they are never added from scratch to a recipe that lacks them.
OPTIONAL_FIELDS = {"variation"}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def load_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def default_for_template_value(value):
    """Return a sensible empty default that mirrors the template's structure."""
    if isinstance(value, dict):
        return {k: default_for_template_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return []
    if isinstance(value, (int, float)):
        return 0
    return ""


# ---------------------------------------------------------------------------
# Schema enforcement
# ---------------------------------------------------------------------------

def apply_template_defaults(recipe, template):
    """
    Recursively ensure all keys present in *template* exist in *recipe*.
    Only adds keys that are missing; never modifies existing values.
    Returns (updated_recipe, list_of_changes).
    """
    changes = []

    def _merge(target, source, path=""):
        for key, tmpl_val in source.items():
            full_path = f"{path}.{key}" if path else key
            # Skip optional top-level fields that are absent from the recipe
            if not path and key in OPTIONAL_FIELDS and key not in target:
                continue
            if key not in target:
                target[key] = default_for_template_value(tmpl_val)
                changes.append(f"added missing key: {full_path!r}")
            elif isinstance(tmpl_val, dict) and isinstance(target[key], dict):
                _merge(target[key], tmpl_val, full_path)

    updated = deepcopy(recipe)
    _merge(updated, template)
    return updated, changes


def check_and_fix_recipes(apply=False):
    if not os.path.exists(TEMPLATE_FILE):
        print(f"ERROR: template not found at {TEMPLATE_FILE}", file=sys.stderr)
        return False

    template = load_json(TEMPLATE_FILE)
    all_ok = True

    recipe_files = sorted(
        f for f in os.listdir(RECIPES_DIR)
        if f.endswith(".json") and not f.startswith("0-")
    )

    for filename in recipe_files:
        path = os.path.join(RECIPES_DIR, filename)
        recipe = load_json(path)
        updated, changes = apply_template_defaults(recipe, template)

        if not changes:
            continue

        all_ok = False
        print(f"\n{filename}:")
        for c in changes:
            print(f"  • {c}")

        if apply:
            save_json(path, updated)
            print(f"  → saved.")

    if all_ok:
        print("All recipe files conform to the template schema. ✓")

    return all_ok


# ---------------------------------------------------------------------------
# Index validation
# ---------------------------------------------------------------------------

def check_and_fix_index(apply=False):
    if not os.path.exists(INDEX_FILE):
        print(f"ERROR: index not found at {INDEX_FILE}", file=sys.stderr)
        return False

    index = load_json(INDEX_FILE)
    repo_root = os.path.dirname(os.path.abspath(__file__))
    broken = []

    for entry in index:
        file_ref = entry.get("file")
        if not file_ref:
            continue
        abs_path = os.path.join(repo_root, file_ref)
        if not os.path.exists(abs_path):
            # Try to find the closest real filename in the same directory
            dir_path = os.path.dirname(abs_path)
            target_name = os.path.basename(abs_path)
            suggestion = None
            if os.path.isdir(dir_path):
                candidates = [
                    f for f in os.listdir(dir_path) if f.endswith(".json")
                ]
                best_score = 0.0
                for cand in candidates:
                    score = SequenceMatcher(
                        None, target_name, cand
                    ).ratio()
                    if score > best_score:
                        best_score = score
                        suggestion = cand
                # Only suggest if there's a meaningful similarity
                if best_score < 0.8:
                    suggestion = None
            broken.append((entry, file_ref, suggestion))

    if not broken:
        print("All index.json file references are valid. ✓")
        return True

    for entry, ref, suggestion in broken:
        fix_note = f" → suggest: {os.path.dirname(ref)}/{suggestion}" if suggestion else ""
        print(f"BROKEN: {ref}{fix_note}")

    if apply:
        for entry, ref, suggestion in broken:
            if suggestion:
                new_ref = os.path.join(os.path.dirname(ref), suggestion)
                entry["file"] = new_ref
                print(f"  Fixed: {ref!r} → {new_ref!r}")
            else:
                print(f"  Skipped (no suggestion found): {ref!r}")
        save_json(INDEX_FILE, index)
        print("index.json saved.")

    return False


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(
        description="Validate and update Backcountry Cookbook recipe JSON files."
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply schema fixes to recipe JSON files (default: report only).",
    )
    parser.add_argument(
        "--fix-index",
        action="store_true",
        help="Fix broken file references in data/index.json.",
    )
    args = parser.parse_args()

    print("=== Recipe schema check ===")
    check_and_fix_recipes(apply=args.apply)

    print("\n=== Index reference check ===")
    check_and_fix_index(apply=args.fix_index)

    if not args.apply and not args.fix_index:
        print(
            "\nRun with --apply to fix recipe schema issues "
            "and/or --fix-index to repair broken index references."
        )


if __name__ == "__main__":
    main()
