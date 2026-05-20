# Keyword Metadata Workflow (YAKE)

This repository includes a lightweight keyword extraction workflow for KDP/SEO metadata baselining.

## Dependencies

- Python 3.9+
- `yake` (installed from `requirements.txt`)

## Install

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Run

```bash
npm run metadata
```

or directly:

```bash
python3 scripts/analyze_keywords.py
```

## Outputs

- `publishing/metadata-report.md` — readable report for metadata planning
- `publishing/keywords.json` — machine-readable keyword data

## Default Input Paths

- `data/content`
- `data/recipes`
- `data/covers`
- `data/indexes`
- `data/index.json`

## Optional Configuration

```bash
python3 scripts/analyze_keywords.py \
  --input data/content \
  --input data/recipes \
  --manifest data/index.json \
  --output-json publishing/keywords.json \
  --output-markdown publishing/metadata-report.md \
  --top 40
```

## Interpreting the Report

- **Top Keywords (Global):** strongest 2–4 word phrases across all scanned content.
- **By Chapter/Section:** targeted phrase pools for category-level metadata.
- **Recurring Phrases:** repeated language likely useful for discoverability consistency.
- **KDP/Subtitle/SEO Suggestions:** starting candidates to manually refine before publishing.

This workflow is intentionally simple: YAKE-only extraction, deterministic ranking, no external APIs.
