# Marketing Social Pipeline (Local-First)

This pipeline generates **reviewable social content drafts** from project files.

## BTS intake folders

Drop source BTS material into:

- `marketing/bts/raw/`
- `marketing/bts/processed/`
- Archive old source files in `marketing/bts/archive/`

The generator also scans configured project folders (recipes, covers, docs, exports, reports, assets).

## Commands

From repository root:

- `node scripts/generate-marketing-content.js --scan` → scans configured folders and writes discovered source metadata
- `node scripts/generate-marketing-content.js --generate` → creates/updates draft JSON posts + Markdown captions
- `node scripts/generate-marketing-content.js --render` → renders PNG review cards from generated posts
- `node scripts/generate-marketing-content.js --all` → runs scan + generate + render in sequence

If `package.json` scripts are available, you can also run:

- `npm run marketing:scan`
- `npm run marketing:generate`
- `npm run marketing:render`
- `npm run marketing:all`

## Source folder expectations

`marketing/config/social-pipeline.json` controls scan sources via `sourceFoldersToScan`. The default folder intent is:

- `marketing/bts/raw`, `marketing/bts/processed` → screenshots, WIP images, and visual BTS material
- `exports`, `reports` → export logs, render summaries, and process artifacts
- `data/recipes` → recipe JSON source files
- `data/covers` → cover/chapter cover metadata JSON
- `docs` → changelog-style notes, audit notes, and milestone documentation
- `assets` → source images and design assets used during production

## Output locations

Generated drafts are written to:

- JSON posts: `marketing/generated/posts/`
- Markdown captions: `marketing/generated/captions/`
- Rendered PNG cards: `marketing/generated/images/`
- Review queue: `marketing/generated/queue/review-queue.json`

## Review workflow (approve/reject)

1. Review a post JSON file in `marketing/generated/posts/`.
2. Update `status` to one of:
   - `approved`
   - `rejected`
   - `reviewed`
   - keep `draft` while still iterating
3. Re-run `--generate` or `--all` to refresh queue output.

By default, posts marked `approved` or `reviewed` are not overwritten. Use `--force` to replace them intentionally.

## Intentionally not automated (v1)

- No social platform API integrations
- No auto-posting or scheduling
- No credential storage
- No paid/hosted service requirement
- AI provider hooks are config-only and disabled by default
