#!/usr/bin/env python3
"""
generate-handwriting-font-variants.py
======================================
Offline build tool: derives 5 subtle sibling TTF fonts from the Square Peg base
font so the quote renderer can assign different glyph-shape variants per word.

Each generated font still looks like the same handwriting style but carries tiny
deterministic variations in outline coordinates, slant, width, and baseline so
repeated letters look less mechanically identical.

Usage
-----
    python3 scripts/generate-handwriting-font-variants.py [--dry-run]

Dependencies
------------
    pip install fonttools

License note
------------
Square Peg is distributed under the SIL Open Font License 1.1 which permits
modification and redistribution provided the derived fonts are renamed and the
original copyright notice is preserved.  Generated fonts are renamed to the
"Backcountry Hand" family and are used solely for the book render pipeline.
"""

import argparse
import json
import math
import os
import random
import sys

# ---------------------------------------------------------------------------
# CONFIG — adjust these values before re-running the generator
# ---------------------------------------------------------------------------
INPUT_FONT_PATH   = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "assets", "fonts", "Square_Peg", "SquarePeg-Regular.ttf",
)
OUTPUT_DIR        = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "assets", "fonts", "generated",
)
BASE_FAMILY_NAME  = "Backcountry Hand"
MASTER_SEED       = 20240501          # change only when intentional re-generation
WRITE_METADATA    = True
NUM_VARIANTS      = 5

# Per-variant personality parameters
# x_scale: width squeeze/stretch (1.0 = unchanged); 3–6% difference = visible at render size
# y_scale: height squeeze/stretch (1.0 = unchanged)
# slant:   horizontal shear in font-unit-per-font-unit (positive = italic lean right)
#          Rule of thumb for UPM=1000, 36px render: slant 0.07 ≈ 2.5px shift at cap-height
# jitter:  max ±font-units of random per-point coordinate noise
#          Rule of thumb for UPM=1000, 36px render: 28 units ≈ ±1px visible noise
# y_offset: constant baseline shift in font units (positive = raise)
# preserve_advance_widths: keep advance widths stable for line-length consistency
VARIANT_CONFIGS = [
    {  # A — near-reference; gentle point wobble only
        "letter":                 "A",
        "x_scale":                1.000,
        "y_scale":                1.000,
        "slant":                  0.000,
        "jitter":                 5,
        "y_offset":               0,
        "preserve_advance_widths": True,
    },
    {  # B — right-leaning, noticeably condensed, moderate wobble
        "letter":                 "B",
        "x_scale":                0.942,
        "y_scale":                1.000,
        "slant":                  0.090,
        "jitter":                 32,
        "y_offset":               0,
        "preserve_advance_widths": False,
    },
    {  # C — left-leaning, clearly expanded, mild roughness
        "letter":                 "C",
        "x_scale":                1.058,
        "y_scale":                1.006,
        "slant":                 -0.080,
        "jitter":                 22,
        "y_offset":               5,
        "preserve_advance_widths": False,
    },
    {  # D — steepest left lean, most compressed, heavy wobble
        "letter":                 "D",
        "x_scale":                0.916,
        "y_scale":                1.014,
        "slant":                 -0.120,
        "jitter":                 60,
        "y_offset":              -5,
        "preserve_advance_widths": False,
    },
    {  # E — steepest right lean, widest, roughest graphite feel
        "letter":                 "E",
        "x_scale":                1.078,
        "y_scale":                0.984,
        "slant":                  0.140,
        "jitter":                 95,
        "y_offset":               3,
        "preserve_advance_widths": False,
    },
]

# Safety clamp: no single coordinate shift larger than this many font units.
# Raised to allow the stronger E-variant wobble without catastrophic distortion.
MAX_JITTER_CLAMP = 120
# ---------------------------------------------------------------------------


def _seeded_rng(seed):
    """Return a random.Random instance seeded deterministically."""
    rng = random.Random()
    rng.seed(seed, version=2)
    return rng


def _per_glyph_seed(master_seed, glyph_name, variant_letter):
    """Derive a stable per-glyph seed from master seed + glyph name + variant."""
    combined = f"{master_seed}:{variant_letter}:{glyph_name}"
    # Simple djb2 hash
    h = 5381
    for ch in combined.encode("utf-8"):
        h = ((h * 33) ^ ch) & 0xFFFFFFFF
    return h


def _transform_point(x, y, cfg, point_rng, upm):
    """
    Apply global scale + slant to (x, y) then add tiny per-point jitter.
    Returns (new_x, new_y) as integers (font coordinates are integers in TrueType).
    """
    # Global personality transform
    nx = x * cfg["x_scale"] + y * cfg["slant"]
    ny = y * cfg["y_scale"] + cfg["y_offset"]

    # Per-point jitter scaled proportionally to UPM so the effect is consistent
    # across fonts with different units-per-em.
    jitter_scale = upm / 1000.0
    max_j = min(cfg["jitter"] * jitter_scale, MAX_JITTER_CLAMP)
    nx += point_rng.uniform(-max_j, max_j)
    ny += point_rng.uniform(-max_j, max_j)

    return round(nx), round(ny)


def generate_variant(font, cfg, master_seed, dry_run=False):
    """
    Return a new TTFont with the given personality applied.
    Modifies glyf outlines and updates internal name records.
    """
    from fontTools.ttLib import TTFont
    from fontTools import ttLib

    # Deep-copy by round-tripping through bytes so we never mutate the original.
    # recalcTimestamp=False ensures the head.modified field is not auto-updated
    # on every save, which is required for deterministic byte-identical output.
    import io
    buf = io.BytesIO()
    font.save(buf)
    buf.seek(0)
    variant_font = TTFont(buf, recalcTimestamp=False)

    letter   = cfg["letter"]
    upm      = variant_font["head"].unitsPerEm

    # -----------------------------------------------------------------------
    # Patch glyf outlines
    # -----------------------------------------------------------------------
    glyf_table = variant_font.get("glyf")
    if glyf_table is None:
        print(f"  [WARN] No glyf table found — skipping outline transform for variant {letter}",
              file=sys.stderr)
    else:
        glyph_names = variant_font.getGlyphOrder()
        for glyph_name in glyph_names:
            glyph = glyf_table[glyph_name]
            if glyph.isComposite():
                # Composite glyphs: apply global translation/baseline shift only;
                # the component references carry their own outlines.
                # We shift the bounding box rather than the components to keep
                # composite assembly intact.
                continue
            if not hasattr(glyph, "coordinates") or glyph.coordinates is None:
                continue

            glyph_seed = _per_glyph_seed(master_seed, glyph_name, letter)
            point_rng  = _seeded_rng(glyph_seed)

            orig_coords = list(glyph.coordinates)
            new_coords  = []
            for (px, py) in orig_coords:
                nx, ny = _transform_point(px, py, cfg, point_rng, upm)
                new_coords.append((nx, ny))

            if not dry_run:
                from fontTools.ttLib.tables._g_l_y_f import Glyph as GlyphTable
                glyph.coordinates = ttLib.tables._g_l_y_f.GlyphCoordinates(new_coords)

                # Recompute bounding box from updated coordinates
                if new_coords:
                    xs = [p[0] for p in new_coords]
                    ys = [p[1] for p in new_coords]
                    glyph.xMin = min(xs)
                    glyph.yMin = min(ys)
                    glyph.xMax = max(xs)
                    glyph.yMax = max(ys)

    # -----------------------------------------------------------------------
    # Preserve advance widths (optional — governed by config)
    # -----------------------------------------------------------------------
    if not cfg["preserve_advance_widths"]:
        hmtx = variant_font.get("hmtx")
        if hmtx:
            for glyph_name, (advance, lsb) in hmtx.metrics.items():
                new_advance = round(advance * cfg["x_scale"])
                hmtx.metrics[glyph_name] = (new_advance, lsb)

    # -----------------------------------------------------------------------
    # Rename internal font names so browsers treat these as distinct families
    # -----------------------------------------------------------------------
    if not dry_run:
        _rename_font(variant_font, cfg)
        # Zero the modified timestamp so byte output is deterministic
        # across reruns (the created timestamp stays from the original).
        variant_font["head"].modified = 0

    return variant_font


def _rename_font(font, cfg):
    """
    Update all relevant name-table records so the generated font is registered
    as "Backcountry Hand <letter>" and not as the original Square Peg family.
    Preserves the original copyright notice.
    """
    name_table = font["name"]
    letter     = cfg["letter"]
    family     = f"{BASE_FAMILY_NAME} {letter}"
    full_name  = f"{BASE_FAMILY_NAME} {letter} Regular"
    postscript = f"BackcountryHand{letter}-Regular"

    # nameID reference: https://learn.microsoft.com/en-us/typography/opentype/spec/name
    NAME_FAMILY          = 1
    NAME_SUBFAMILY       = 2
    NAME_UNIQUE_ID       = 3
    NAME_FULL_NAME       = 4
    NAME_POSTSCRIPT      = 6
    NAME_PREFERRED_FAMILY = 16

    updates = {
        NAME_FAMILY:           family,
        NAME_SUBFAMILY:        "Regular",
        NAME_UNIQUE_ID:        f"{family};Regular",
        NAME_FULL_NAME:        full_name,
        NAME_POSTSCRIPT:       postscript,
        NAME_PREFERRED_FAMILY: family,
    }

    # Collect existing platform/encoding/language IDs so we cover all records
    existing_params = set()
    for record in name_table.names:
        existing_params.add((record.platformID, record.platEncID, record.langID))

    for name_id, value in updates.items():
        for (pid, eid, lid) in existing_params:
            name_table.setName(value, name_id, pid, eid, lid)

    # Add a derivative notice to nameID 0 (copyright) while preserving original
    copyright_records = [r for r in name_table.names if r.nameID == 0]
    if copyright_records:
        for record in copyright_records:
            try:
                original = record.toUnicode()
            except Exception:
                original = ""
            derivative_note = (
                f" | Derivative font '{family}' generated for the Backcountry Cookbook "
                f"render pipeline. Modified from Square Peg under the SIL Open Font License 1.1."
            )
            if derivative_note not in original:
                name_table.setName(
                    original + derivative_note,
                    0, record.platformID, record.platEncID, record.langID
                )


def write_metadata(output_dir, generated):
    """Write assets/fonts/generated/variants.json listing all generated files."""
    meta = {
        "generated_by": "scripts/generate-handwriting-font-variants.py",
        "base_font":    "Square Peg Regular (OFL 1.1)",
        "base_family":  BASE_FAMILY_NAME,
        "variants":     generated,
    }
    path = os.path.join(output_dir, "variants.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
    print(f"  Metadata → {path}")


def main():
    parser = argparse.ArgumentParser(
        description="Generate subtle Square Peg handwriting variant fonts."
    )
    parser.add_argument(
        "--dry-run", action="store_true",
        help="Report what would be generated without writing any files.",
    )
    parser.add_argument(
        "--input", default=INPUT_FONT_PATH,
        help="Path to the base Square Peg TTF (default: %(default)s).",
    )
    parser.add_argument(
        "--output-dir", default=OUTPUT_DIR,
        help="Directory where generated TTFs and metadata are written (default: %(default)s).",
    )
    args = parser.parse_args()

    dry_run    = args.dry_run
    input_path = args.input
    output_dir = args.output_dir

    # ------------------------------------------------------------------
    # Validate dependencies
    # ------------------------------------------------------------------
    try:
        from fontTools.ttLib import TTFont  # noqa: F401
    except ImportError:
        print(
            "ERROR: fontTools is not installed.\n"
            "Install it with:  pip install fonttools\n"
            "Then rerun this script.",
            file=sys.stderr,
        )
        sys.exit(1)

    from fontTools.ttLib import TTFont

    # ------------------------------------------------------------------
    # Load base font (read-only reference)
    # ------------------------------------------------------------------
    if not os.path.isfile(input_path):
        print(f"ERROR: Base font not found: {input_path}", file=sys.stderr)
        sys.exit(1)

    print(f"Loading base font: {input_path}")
    base_font = TTFont(input_path, recalcTimestamp=False)
    upm = base_font["head"].unitsPerEm
    print(f"  Units-per-em: {upm}")

    # ------------------------------------------------------------------
    # Prepare output directory
    # ------------------------------------------------------------------
    if not dry_run:
        os.makedirs(output_dir, exist_ok=True)

    # ------------------------------------------------------------------
    # Generate variants
    # ------------------------------------------------------------------
    generated = []
    for cfg in VARIANT_CONFIGS[:NUM_VARIANTS]:
        letter    = cfg["letter"]
        file_name = f"BackcountryHand-{letter}.ttf"
        out_path  = os.path.join(output_dir, file_name)
        family    = f"{BASE_FAMILY_NAME} {letter}"

        print(f"\nVariant {letter}: {family}")
        print(f"  x_scale={cfg['x_scale']}  y_scale={cfg['y_scale']}  "
              f"slant={cfg['slant']}  jitter={cfg['jitter']}  y_offset={cfg['y_offset']}")

        if dry_run:
            print(f"  [dry-run] Would write → {out_path}")
        else:
            variant_font = generate_variant(base_font, cfg, MASTER_SEED, dry_run=False)
            variant_font.save(out_path)
            variant_font.close()
            size_kb = os.path.getsize(out_path) / 1024
            print(f"  Written  → {out_path}  ({size_kb:.1f} KB)")

        generated.append({
            "letter":      letter,
            "family":      family,
            "postscript":  f"BackcountryHand{letter}-Regular",
            "file":        f"generated/{file_name}",
            "css_class":   f"hw-font-{letter.lower()}",
            "css_family":  family,
        })

    # ------------------------------------------------------------------
    # Write metadata JSON
    # ------------------------------------------------------------------
    if WRITE_METADATA and not dry_run:
        write_metadata(output_dir, generated)
    elif dry_run:
        print(f"\n[dry-run] Would write metadata → {os.path.join(output_dir, 'variants.json')}")

    print("\nDone.")


if __name__ == "__main__":
    main()
