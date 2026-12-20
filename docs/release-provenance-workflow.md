# Release Provenance Workflow

**Backcountry Cookbook Publishing Pipeline — v1.5 Foundation**

This document covers the complete release identity and provenance system: every file it touches, every npm script it provides, the correct workflow order, and what each step proves or does not prove. It is the operator reference for anyone running or maintaining the release pipeline.

For canonical publishing runs, use:

```bash
npm run export
```

---

## What This System Is

A lightweight, professional release provenance layer built on top of the existing export pipeline. It answers three questions about any distributed PDF:

1. **Where did this come from?** — Release ID, version, build number, provenance seed embedded in the file and recorded in a manifest.
2. **Has it been tampered with?** — SHA-256 checksum of the exported artifact, stored in the manifest and a separate checksum file.
3. **Who owns it?** — Author, copyright, and ownership metadata embedded in the PDF Info dictionary and invisibly in every page's content stream.

This system does **not** implement DRM, encryption, customer fingerprinting, online activation, or screenshot resistance. Those are explicitly out of scope.

---

## System Architecture

### Separation of Concerns

```
config/release.json          ← operator configuration
scripts/release-identity.js  ← core module (shared utilities, no side effects)
scripts/generate-release-manifest.js  ← produces provenance record + checksum
scripts/embed-attribution.js          ← embeds invisible attribution in PDF
scripts/validate-release.js           ← validates all layers are consistent
scripts/release-dry-run.js            ← preview without touching files
scripts/release-status.js             ← snapshot of current release state
```

Nothing in the release system is coupled to the rendering core (`app.js`, `styles.css`, `index.html`). All release scripts run as independent post-export passes.

### Data Flow

```
export:pdf
    ↓
apply:metadata (PDF Info dictionary)
    ↓
release:manifest  →  releases/v{version}/{profile}/manifests/release-manifest.json
                  →  releases/v{version}/{profile}/checksums/{file}.sha256
                  →  releases/v{version}/{profile}/manifests/release-summary.txt
    ↓
release:embed  →  invisible attribution text embedded in every PDF page
                  manifest.attributionEmbeddedAt updated
    ↓
release:validate  →  all layers cross-checked
                   →  manifest.validationStatus updated
                   →  release-summary.txt updated
```

---

## Files Added

### `config/release.json`

The single source of truth for release configuration. Every script reads from this file. No release parameters are hardcoded in scripts.

**Key fields:**

| Field | Purpose |
|---|---|
| `manifestSchemaVersion` | Version of the manifest JSON schema. Increment when manifest structure changes. |
| `attributionStrategyVersion` | Version of the attribution embedding approach. Increment if the embedding method changes. |
| `projectCode` | Short project identifier used in release IDs (e.g. `UGBC`). |
| `currentVersion` | Semantic version of the current book edition. |
| `releaseChannel` | Release channel label (e.g. `pre-release`, `release`, `sample`). |
| `buildCounter` | Auto-incrementing build number. Managed by `--bump` flag. |
| `attribution` | Owner name, ownership statement, project name embedded in PDFs. |
| `enabledAttributionLayers` | Toggle each layer on/off independently. |
| `exportProfiles` | Per-profile metadata and subdirectory names. |
| `visibilityPolicy` | Determines which attribution layers are active per profile. |
| `releasesDir` | Root directory for release output (default: `releases/`). |
| `hooks` | Lifecycle hook paths (preManifest, postManifest, etc.) — all `null` until implemented. |
| `_futureProvenance` | Disabled placeholders for future visual provenance systems. |
| `_futureFeatures` | Disabled placeholders for future features (topo markers, customer fingerprinting, signed manifests, storefront order ID). |

**To update for a new book version:**
1. Change `currentVersion` to the new semantic version
2. Reset `buildCounter` to `1`
3. Update `attribution` if owner details changed

---

### `scripts/release-identity.js`

The shared core module. Not a runnable script — it is `require()`d by all other release scripts. Contains no main() or side effects.

**Exported functions:**

| Function | Purpose |
|---|---|
| `loadReleaseConfig()` | Load and parse `config/release.json` |
| `saveReleaseConfig(config)` | Persist config back to disk |
| `formatBuildNumber(n)` | Zero-pad build number: `1 → "0001"` |
| `buildReleaseId(...)` | Assemble release ID string |
| `generateProvenanceSeed(releaseId)` | Deterministic 16-hex-char seed from SHA-256 of release ID |
| `readBuildCounter()` | Read current counter without incrementing |
| `incrementBuildCounter(dryRun)` | Increment counter and persist (or dry-run preview) |
| `resolveReleaseIdentity(profile, opts)` | Full identity object for a profile |
| `resolveReleaseDir(version, profile, dir, subdir)` | Resolve standard release output path |
| `ensureDir(path)` | Create directory recursively if missing |
| `generateSummaryText(manifest)` | Render human-readable summary text from a manifest object |
| `writeSummaryFile(manifest, manifestDir)` | Write `release-summary.txt` alongside the manifest |

**Release ID format:**
```
UGBC-2026-1.0.0-digital-b0001
│    │    │     │       └─ build number (zero-padded)
│    │    │     └─ export profile
│    │    └─ semantic version
│    └─ publication year
└─ project code
```

**Provenance seed:** 16 hex characters derived from SHA-256 of the release ID. Fully deterministic — the same release ID always produces the same seed. Not a security primitive; intended for identification only.

---

### `scripts/generate-release-manifest.js`

Generates the provenance record for a released PDF artifact.

**Produces:**
- `releases/v{version}/{profile}/manifests/release-manifest.json` — machine-readable provenance record
- `releases/v{version}/{profile}/checksums/{pdfname}.sha256` — standalone checksum file
- `releases/v{version}/{profile}/manifests/release-summary.txt` — human-readable summary

**Manifest fields include:**
- `manifestSchemaVersion`, `attributionStrategyVersion`
- Release ID, version, build, profile, channel, timestamp
- SHA-256 of the exported PDF (`outputChecksum`)
- SHA-256 of source files (`sourceChecksum`) — a "source fingerprint" of app.js + styles.css + index.html at export time
- Page count, file size
- Attribution layers configured
- Pipeline tool versions
- Git commit hash (when available)
- Renderer version
- Page range + export settings snapshot
- Resolved metadata values snapshot
- Provenance seed
- `validationStatus: "pending"` (updated by `release:validate`)

---

### `scripts/embed-attribution.js`

Embeds invisible attribution text into every page of the PDF using `pdf-lib`.

**Method:** Each page receives zero-opacity (`opacity: 0`) text objects drawn in the bottom margin using Helvetica at 4pt. The text is structurally present in the PDF content stream — extractable by text extraction tools — but renders as completely transparent to any viewer. No rasterization. No visual degradation.

**Per-page content embedded:**
```
Release: UGBC-2026-1.0.0-digital-b0001
Provenance: 3d5d1979bbe69091
Build: 0001  Profile: digital  Channel: First Edition
Owner: Bryan G. Peraino Hickman
Copyright © 2026 Bryan G. Peraino Hickman. All rights reserved.
Ultimate Guide To Backcountry Cooking
```

After embedding, updates `manifest.attributionEmbeddedAt` with a timestamp.

**Toggle:** Set `enabledAttributionLayers.invisibleText: false` in `config/release.json` to skip this step entirely.

---

### `scripts/validate-release.js`

CLI validation and inspection tool. Three subcommands:

#### `validate`

Full release validation pass. Checks:
1. PDF file exists
2. Manifest file exists and is parseable
3. SHA-256 checksum of PDF matches manifest record
4. Release ID in manifest matches current config identity
5. Export profile in manifest matches `--profile` argument
6. Attribution has been embedded (warning if not)
7. PDF author metadata is present (required); title present (warning)

Every failure includes a `→ Fix:` line with the exact command to run. Updates `manifest.validationStatus` and writes `release-summary.txt` when done.

Exit codes: `0` = all checks passed, `1` = one or more failures.

#### `inspect`

Displays all manifest fields in formatted, human-readable output. Does not modify anything.

#### `verify`

Reads PDF metadata fields (Title, Author, Subject, Creator, Producer, Keywords) and reports presence/absence. Useful for quickly confirming `apply:metadata` was run.

---

### `scripts/release-dry-run.js`

Preview script. Prints the full resolved identity, expected file paths (with `[EXISTS]`/`[MISSING]` markers), and attribution layer state — without reading or writing any PDF or manifest.

Safe to run at any time. Use before committing to a `--bump` to see what the next build number will look like.

**Options:**
- `--profile=<name>` — preview a specific profile (default: `digital`)
- `--bump` — preview with the **next** build number, without persisting it

---

### `scripts/release-status.js`

Single-glance dashboard. Reports the current state of all release layers for a profile:

- PDF exists / missing / size
- Manifest exists / missing
- Checksum consistent / mismatched
- Attribution embedded / not embedded
- Validation status
- PDF metadata author and title
- **Next recommended command** based on what's missing

Does not modify anything. Run this after an export to see exactly what step to take next.

---

## npm Scripts Reference

| Script | Command | Description |
|---|---|---|
| `release:dry-run` | `node scripts/release-dry-run.js` | Preview identity + paths without touching files |
| `release:status` | `node scripts/release-status.js` | Dashboard: current state + next recommended step |
| `release:manifest` | `node scripts/generate-release-manifest.js` | Generate manifest, checksum, summary for current build |
| `release:manifest:bump` | `...generate-release-manifest.js --bump` | Increment build counter, then generate manifest |
| `release:embed` | `node scripts/embed-attribution.js` | Embed invisible attribution on all PDF pages |
| `release:validate` | `node scripts/validate-release.js validate` | Full validation pass |
| `release:inspect` | `node scripts/validate-release.js inspect` | Print manifest contents |
| `release:verify` | `node scripts/validate-release.js verify` | Inspect PDF metadata fields |

All scripts accept `--profile=<name>` (default: `digital`).  
`release:manifest` and `release:embed` accept `--input=<path>` to override the PDF path.

---

## Correct Workflow Order

### Starting a new release build

```bash
# 1. Export the PDF
npm run export:pdf

# 2. Apply PDF metadata (author, title, subject, keywords)
npm run apply:metadata:digital    # or :print

# 3. Preview what the release will look like (optional — read-only)
npm run release:dry-run -- --profile=digital

# 4. Generate the manifest and checksum (increments build counter)
npm run release:manifest:bump -- --profile=digital

# 5. Embed invisible attribution on every PDF page
npm run release:embed -- --profile=digital

# 6. Validate all layers
npm run release:validate -- --profile=digital
```

### Checking current state at any point

```bash
npm run release:status -- --profile=digital
```

### Inspecting a previously generated manifest

```bash
npm run release:inspect -- --profile=digital
```

### Re-running validation after a fix

```bash
npm run release:validate -- --profile=digital
```

---

## What Each Step Proves

### After `export:pdf`
- A PDF exists at the configured output path.
- **Does not prove:** metadata is set, attribution is embedded, integrity is recorded.

### After `apply:metadata`
- The PDF Info dictionary contains Title, Author, Subject, Keywords, Creator, Producer.
- **Does not prove:** the content is correct, attribution is embedded.

### After `release:manifest:bump`
- A machine-readable provenance record exists with the SHA-256 hash of the PDF at that moment.
- The source fingerprint records which version of app.js/styles.css/index.html produced this export.
- The build counter has been incremented in `config/release.json`.
- **Does not prove:** the PDF has been modified since (checksum is a point-in-time snapshot), or that attribution is embedded.

### After `release:embed`
- Every page of the PDF contains zero-opacity attribution text in its content stream.
- The manifest records `attributionEmbeddedAt` with the timestamp.
- **Does not prove:** the checksum in the manifest still matches (embedding modifies the PDF, so `release:manifest` should be re-run after embedding if the checksum record needs to reflect the final artifact — see note below).

> **Important workflow note:** `release:embed` modifies the PDF in-place. If you run `release:manifest` **before** `release:embed`, the manifest checksum will reflect the pre-attribution PDF. If you want the checksum to reflect the final attributed PDF, run `release:manifest` **after** `release:embed`.
>
> **Recommended order for a checksum-accurate release:**
> ```
> export:pdf → apply:metadata → release:embed → release:manifest → release:validate
> ```
> The alternative order (manifest before embed) is acceptable for provenance tracking purposes but will produce a `[WARN]` on checksum during validate (expected).

### After `release:validate`
- All configured checks have been run.
- The manifest records `validationStatus` as `"valid"`, `"valid-with-warnings"`, or `"failed"`.
- `release-summary.txt` has been updated.
- **Does not prove:** the PDF is free of content errors, that metadata values are correct, or that the release is ready for any specific distribution channel.

---

## Release Output Folder Structure

```
releases/
  v1.0.0/
    digital/
      manifests/
        release-manifest.json    ← machine-readable provenance record
        release-summary.txt      ← human-readable summary
      checksums/
        book.sha256              ← standalone SHA-256 checksum file
    print/
      manifests/
      checksums/
```

Future subdirectories (`pdf/`, `validation/`) are not created by current scripts but are reserved by the gitignore pattern.

**Git behavior:** `releases/**/*.pdf` is gitignored. Manifests, checksums, and summaries are **not** gitignored and should be committed as part of your release record.

---

## Troubleshooting

### `[FAIL] SHA-256 checksum consistent`

The PDF was modified after the manifest was generated. This happens if you ran `release:embed` or `apply:metadata` after generating the manifest.

**Fix:** Re-run `release:manifest` to capture the final artifact's checksum:
```bash
npm run release:manifest -- --profile=digital
```
Then re-run `release:validate`.

---

### `[FAIL] Release ID consistent`

The manifest was generated with a different build number or version than what `config/release.json` currently resolves to. Typically caused by running `release:manifest:bump` multiple times, or manually editing `buildCounter` or `currentVersion`.

**Fix:** Re-generate the manifest:
```bash
npm run release:manifest -- --profile=digital
```

If you bumped the counter unintentionally, manually restore `buildCounter` in `config/release.json` to the previous value before re-generating.

---

### `[FAIL] PDF author metadata present`

`apply:metadata` was not run, or it was run before this validation.

**Fix:**
```bash
npm run apply:metadata:digital
npm run release:validate -- --profile=digital
```

---

### `[WARN] Attribution not yet embedded`

`release:embed` has not been run on this PDF.

**Fix:**
```bash
npm run release:embed -- --profile=digital
```
Then re-run `release:validate`.

---

### Manifest not found

The `releases/` directory structure has not been created for this version/profile yet.

**Fix:**
```bash
npm run release:manifest -- --profile=digital
```

---

### Build counter keeps changing unexpectedly

Check whether `release:manifest:bump` is being run inadvertently. The plain `release:manifest` does **not** increment the counter. Use `release:dry-run -- --bump` to preview what the next counter value would be without persisting it.

---

## Future Expansion Hooks

The following future features are documented as configuration placeholders in `config/release.json` under `_futureFeatures`. None are implemented. Enabling a field in config has no effect until a corresponding script exists.

| Feature | Config field | Status |
|---|---|---|
| Topographic edition markers | `topoEditionMarkers` | Future — not implemented |
| Per-customer fingerprinting | `customerFingerprinting` | Future — not implemented |
| Storefront order ID embedding | `storefrontOrderIdEmbedding` | Future — not implemented |
| Cryptographically signed manifests | `signedManifests` | Future — not implemented |

When implementing any of these, the pattern is:
1. Add the implementation script in `scripts/`
2. Update `_futureFeatures` to `_activeFeatures` in config (or move to a dedicated config block)
3. Wire into the pipeline via `hooks.postManifest`, `hooks.postAttribution`, or a new npm script
4. Increment `attributionStrategyVersion` if the embedding method changes
5. Update this document
