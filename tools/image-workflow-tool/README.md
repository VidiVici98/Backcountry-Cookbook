# Backcountry Cookbook — Precision Image Workflow Tool

Standalone production-focused bulk image finishing tool for the cookbook pipeline.

This tool is **new** and does **not** replace the existing GIMP assistant. The GIMP workflow remains intact as fallback/manual cleanup tooling.

## What this tool is optimized for

- High-fidelity PNG output
- Print-first 300 PPI workflow
- Chromebook-friendly compact desktop UI
- Keyboard-first repetitive processing
- Queueing and fast navigation across 100+ PNGs
- Deterministic, verified exports
- Crash-safe manifest persistence and resume

## Primary folders

- Review source queue: `assets/images-review-source/`
- Optimized output: `assets/images-optimized/`
- Tool reports/manifests/logs: `reports/`

The tool preserves original filenames and relative subpaths.

## Features

### Queue/workflow

- Recursive PNG queue from review-source folder
- Next / previous image navigation
- Jump-to-image index navigation
- Queue status tracking (`pending`, `done`, `revisit`, `skipped`, `error`, `exporting`, `missing`)
- Revisit/skip status actions

### Precision controls (numeric-first)

- Brightness / contrast
- Levels (black point, midpoint, white point)
- Gamma
- Saturation / hue
- Colorize/tint (color + strength)
- Resize (percent or exact pixels, aspect preserve toggle)
- Sharpen/unsharp mask (radius, sigma, amount, threshold)
- Optional normalize / contrast stretch
- Optional trim / crop / padding
- 300 PPI metadata toggle

### Analysis + recommendations

Per-image analysis (Pillow + NumPy):

- Dimensions and DPI metadata
- Brightness
- Contrast
- Saturation
- Alpha coverage
- Edge detail estimate
- Cohesion drift warnings against recent processed images

Recommendation output stays compact and actionable.

### Render target aware sizing

- Reads `reports/rendered-image-sizes.json` when available
- Matches current source image against rendered target metadata
- Displays required/recommended sizes
- Warns when source is undersized for target

### Export pipeline

- Uses ImageMagick backend for transforms/export
- Verified export checks before cleanup:
  - output exists
  - output non-empty
  - PNG signature valid
  - readable PNG
  - valid dimensions
- Crash sentinel (`exporting`) written before export
- Recovery logic on launch resolves interrupted exports
- Optional deletion of review-source copy only after verified export
- Never deletes original master assets outside review-source queue

## Dependencies

Install tool dependencies in a Python virtual environment:

```bash
cd /home/runner/work/Backcountry-Cookbook/Backcountry-Cookbook/tools/image-workflow-tool
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Required runtime tools:

- Python 3.10+
- ImageMagick CLI (`magick`)
- PySide6

## Launch

From repo root:

```bash
python3 tools/image-workflow-tool/run.py
```

## Keyboard workflow

- `Left` / `Right`: previous/next image
- `N` / `P`: next/previous image
- `Ctrl+J`: focus jump index control
- `Ctrl+Enter`: render preview
- `B`: toggle original/current preview
- `E`: export current image
- `R`: mark revisit
- `S`: mark skipped

## Manifest + logs

### Manifest

`reports/image-workflow-tool-manifest.json`

Stores:

- queue entries and statuses
- source/output metadata
- per-image adjustment values
- analysis snapshots and recommendations
- current queue index
- last-used settings for reuse

Manifest writes are atomic (temp file + replace) to avoid partial-write corruption.

### Operation log

`reports/image-workflow-tool-operations.log`

Line-oriented workflow log:

`timestamp | filename | action | detail`

### Structured diagnostics log

`reports/image-workflow-tool.log`

JSON-lines records with:

- timestamp
- event
- details
- traceback (when available)

## Crash recovery behavior

On startup, entries left in `exporting` status are checked:

- If output verifies successfully, the entry is promoted to `done/exported` and marked recovered.
- If output is missing/invalid, the entry is marked `revisit` with recovery note.

## Presets + value reuse

- Presets are stored in `reports/image-workflow-tool-presets.json`
- "Reuse Last Exported" applies previously persisted settings for cohesion across related recipe images

## Notes

- This workflow is designed to keep the existing GIMP assistant untouched.
- Use the GIMP assistant only for rare manual cleanup edge cases after deterministic export from this tool.
