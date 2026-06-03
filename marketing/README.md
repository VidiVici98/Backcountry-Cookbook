# Marketing Social Pipeline (Local-First)

This pipeline generates **reviewable social content drafts** from project files.

## BTS intake folders

Drop source BTS material into:

- `/tmp/workspace/VidiVici98/Backcountry-Cookbook/marketing/bts/raw/`
- `/tmp/workspace/VidiVici98/Backcountry-Cookbook/marketing/bts/processed/`
- Archive old source files in `/tmp/workspace/VidiVici98/Backcountry-Cookbook/marketing/bts/archive/`

The generator also scans configured project folders (recipes, covers, docs, exports, reports, assets).

## Commands

From repository root:

- `node scripts/generate-marketing-content.js --scan`
- `node scripts/generate-marketing-content.js --generate`
- `node scripts/generate-marketing-content.js --render`
- `node scripts/generate-marketing-content.js --all`

If `package.json` scripts are available, you can also run:

- `npm run marketing:scan`
- `npm run marketing:generate`
- `npm run marketing:render`
- `npm run marketing:all`

## Output locations

Generated drafts are written to:

- JSON posts: `/tmp/workspace/VidiVici98/Backcountry-Cookbook/marketing/generated/posts/`
- Markdown captions: `/tmp/workspace/VidiVici98/Backcountry-Cookbook/marketing/generated/captions/`
- Rendered PNG cards: `/tmp/workspace/VidiVici98/Backcountry-Cookbook/marketing/generated/images/`
- Review queue: `/tmp/workspace/VidiVici98/Backcountry-Cookbook/marketing/generated/queue/review-queue.json`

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
