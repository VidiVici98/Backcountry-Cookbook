# Content Protection & Copyright Attribution Guide

**Backcountry Cookbook — Release Provenance System**

This guide explains how the release identity and attribution system functions to establish ownership, deter low-effort content piracy, support proof of origin, and lay the groundwork for per-instance distribution tracking. It covers what each layer does, what it protects against, how to verify it, how to customize it, and how to extend it.

---

## Overview

This system is **not DRM**. It does not prevent copying. It does not encrypt the PDF. It does not phone home.

What it does is establish a **provenance record** — a chain of evidence connecting every distributed copy of the book to its origin, its owner, and its specific release. This record makes it straightforward to:

- Prove you created and published this work
- Establish the specific version and date of any given copy
- Detect whether a copy has been tampered with (metadata stripped, content modified)
- Identify which release a file came from if multiple builds exist
- Lay groundwork for per-copy tracing in future distribution systems

The goal is professional publishing infrastructure, not anti-piracy paranoia. Determined copying cannot be prevented at the PDF level. The purpose here is to make your ownership **unambiguous, documented, and persistent**.

---

## Attribution Layers

The system operates in four distinct layers. Each is independently toggleable in `config/release.json` under `enabledAttributionLayers`.

---

### Layer 1: PDF Metadata (Info Dictionary)

**Script:** `apply-pdf-metadata.js`  
**Config toggle:** `enabledAttributionLayers.pdfMetadata`  
**Applies to:** The PDF file's standard metadata fields  

Every PDF contains a structured metadata dictionary (the PDF Info dictionary) storing:

| Field | Content |
|---|---|
| `Title` | Book title + edition label |
| `Author` | Bryan G. Peraino Hickman |
| `Subject` | Edition description |
| `Keywords` | Trail cooking, backpacking, camping recipes, etc. |
| `Creator` | Custom Typesetting & Rendering Engine |
| `Producer` | Playwright / Chromium PDF Export Pipeline |

**What it does for you:**

- Readable by any PDF viewer's "Document Properties" or "Get Info" panel
- Indexed by operating system file browsers (Spotlight, GNOME Files, etc.)
- Readable by PDF metadata tools: `exiftool`, `pdfinfo`, `pdftotext -info`
- Establishes author attribution at the file level without opening the document
- Persists through typical PDF distribution (email, cloud storage, download links)

**What it doesn't survive:**

- Deliberate metadata stripping (e.g. `exiftool -all= file.pdf`)
- Re-export/re-processing through a PDF printer driver or Ghostscript with metadata stripped
- Tools like PDF Squeezer that strip metadata as part of optimization

**How to verify:**

```bash
# Quick check via release tooling:
npm run release:verify -- --profile=digital

# Or with system tools:
exiftool exports/book.pdf | grep -E "Title|Author|Creator|Producer"
pdfinfo exports/book.pdf
```

**Profile-aware behavior:** Different profiles apply different title/subject fields. The `digital` profile adds "Digital PDF Edition" to the title; `print` adds "Print Edition". Keywords are also per-profile. See `config/pdf-metadata.json` for full per-profile field values.

---

### Layer 2: Invisible Text Attribution

**Script:** `embed-attribution.js`  
**Config toggle:** `enabledAttributionLayers.invisibleText`  
**Applies to:** Every page of the PDF, in the content stream  

After export, this script opens the PDF with `pdf-lib` and draws zero-opacity text objects on every page. These text objects are:

- **Invisible** — opacity 0, no visual rendering whatsoever
- **Structurally present** — exist in the page's content stream as real PDF text operators
- **Extractable** — tools like `pdftotext`, copy-paste, PDF accessibility readers, and forensic tools will find this text
- **Per-page** — every single page carries the attribution independently

**Content embedded per page:**
```
Release: UGBC-2026-1.0.0-digital-b0001
Provenance: 3d5d1979bbe69091
Build: 0001  Profile: digital  Channel: First Edition
Owner: Bryan G. Peraino Hickman
Copyright © 2026 Bryan G. Peraino Hickman. All rights reserved.
Ultimate Guide To Backcountry Cooking
```

**What it does for you:**

- Attribution survives individual page extraction (each page carries its own copy)
- Attribution survives casual metadata stripping (this layer is in the page content, not the info dictionary)
- Provides a second, independent channel for ownership assertion
- The provenance seed ties every page back to the exact release ID it came from
- Extractable text makes it useful for automated provenance scanning

**What it doesn't survive:**

- Full re-rendering (scanning and re-OCRing the pages)
- PDF-to-image conversion followed by re-OCR
- Content stream replacement by sophisticated tools

**Implementation detail:** The text is drawn in the bottom 30 points of each page (below the printable margin). Font is Helvetica (standard PDF font, zero file size overhead per page). File size increase per page is approximately 200–400 bytes of compressed content stream data.

**How to verify:**

```bash
# Extract all text from a page and search for attribution:
pdftotext -f 1 -l 1 exports/book.pdf - | grep -i "UGBC\|provenance\|Bryan"

# Or search entire document:
pdftotext exports/book.pdf - | grep -i "UGBC"
```

---

### Layer 3: Release Manifest

**Script:** `generate-release-manifest.js`  
**Config toggle:** `enabledAttributionLayers.manifest`  
**Output:** `releases/v{version}/{profile}/manifests/release-manifest.json`  

The manifest is the **primary provenance record**. It is a machine-readable JSON document that captures the complete state of a release at a specific point in time.

**Key provenance fields:**

| Field | What it records |
|---|---|
| `releaseId` | Exact release identifier |
| `exportTimestamp` | When this artifact was built |
| `outputChecksum.sha256` | SHA-256 of the exact PDF file at time of manifest generation |
| `sourceChecksum.sha256` | SHA-256 of app.js + styles.css + index.html at export time |
| `provenanceSeed` | Deterministic 16-char hex derived from the release ID |
| `attributionLayersConfigured` | Which layers were active |
| `pipelineToolVersions` | Node, pdf-lib, playwright versions used |
| `metadataSnapshot` | Snapshot of owner/copyright/project fields |

**What it does for you:**

- Creates a timestamped, point-in-time record linking the release ID to the exact PDF bytes
- The SHA-256 checksum allows you to prove a file has not been modified since the manifest was generated
- The source checksum ties the artifact to the specific version of the rendering engine that produced it
- Committed to your git repository, the manifest becomes part of your permanent revision history
- The `pipelineToolVersions` field provides a full audit trail of the software stack

**What it doesn't prove:**

- That the manifest itself hasn't been tampered with (manifests are plain JSON, not signed — yet; see `_futureFeatures.signedManifests`)
- That the PDF has not been modified after attribution was embedded (if manifest was generated pre-embed)

**How to use for dispute resolution:**

1. Generate and commit the manifest to git at release time
2. If you need to prove a file was created by you at a specific date: the git commit timestamp of the manifest, combined with the SHA-256 of the PDF, establishes that you possessed and published this exact file at that time
3. The manifest's `metadataSnapshot` records your copyright statement as part of the provenance record

---

### Layer 4: Checksum Files

**Script:** `generate-release-manifest.js`  
**Config toggle:** `enabledAttributionLayers.checksums`  
**Output:** `releases/v{version}/{profile}/checksums/{filename}.sha256`  

A standalone SHA-256 checksum file in standard `sha256sum` format:
```
abc123...  book.pdf
```

**What it does for you:**

- Allows any recipient to independently verify file integrity
- Standard format compatible with `sha256sum -c` on Linux/macOS
- Can be distributed alongside the PDF to recipients who want to verify their download
- Independent of the manifest — verifiable even without the full JSON record

**How to verify:**

```bash
# Verify from the releases directory:
sha256sum -c releases/v1.0.0/digital/checksums/book.sha256

# Or manually compute and compare:
sha256sum exports/book.pdf
cat releases/v1.0.0/digital/checksums/book.sha256
```

---

## Proof of Ownership

### What You Can Demonstrate

With the full release pipeline run and artifacts committed to version control:

1. **Authorship:** PDF metadata (Author field) + manifest `metadataSnapshot.ownerName` + invisible text attribution
2. **Creation date:** Git commit timestamp of the manifest + `manifest.exportTimestamp`
3. **Integrity:** SHA-256 checksum in manifest + standalone `.sha256` file
4. **Version identity:** Release ID embedded in manifest + invisible text on every page
5. **Source authenticity:** `manifest.sourceChecksum` records which version of the rendering engine produced the file

### Establishing a Provenance Trail

For the strongest ownership record:

```bash
# After completing the full release workflow:
git add releases/v1.0.0/
git commit -m "Release: UGBC-2026-1.0.0-digital-b0001"
git push
```

The combination of:
- A signed git commit (if you sign commits) or timestamped commit
- The manifest JSON with SHA-256 of the exact PDF
- The invisible text embedded in every page

...provides a layered, redundant ownership record that would be difficult to dispute in any reasonable forum.

---

## What the System Deters vs. What It Doesn't

### Deterred or Complicated

| Threat | How the system responds |
|---|---|
| **Casual redistribution** | Metadata and invisible text make the source of the file obvious. Many re-distributors will not bother if attribution is clearly present. |
| **Metadata-only stripping** | The invisible text layer remains in the content stream even after Info dictionary stripping. |
| **"I found this online, don't know who made it"** | Release ID + owner name in content stream makes attribution unambiguous even for someone who found the file stripped of its filename. |
| **Reposting individual pages** | Each page carries the full attribution independently in its content stream. |
| **Unintentional copyright ignorance** | Visible metadata in file browser and document properties makes copyright clear before opening. |

### Not Deterred

| Threat | Why |
|---|---|
| **Determined piracy** | Nothing at the PDF level prevents a sufficiently motivated person from redistributing the file. |
| **Full re-render attacks** | Scanning and re-OCRing pages would strip both metadata and invisible text. |
| **Content extraction and reformatting** | Someone copying text and images into a new document bypasses all PDF-level attribution. |
| **Screen capture / photography** | No mechanism in this system addresses visual capture. |

### Honest Assessment

This system makes casual, low-effort redistribution less anonymous and more attributable. It does not prevent determined copying. That is an appropriate scope for an indie publishing workflow. Enterprise DRM would impose significant user friction, lock-in, and maintenance burden for marginal security gain.

---

## Testing and Verification

### Quick Health Check

```bash
# See current release state at a glance:
npm run release:status -- --profile=digital
```

### Full Validation Pass

```bash
npm run release:validate -- --profile=digital
```

Expected output when all layers are complete:
```
  [PASS] PDF file exists (12.34 MB)
  [PASS] Manifest file exists
  [PASS] SHA-256 checksum consistent
  [PASS] Release ID consistent
  [PASS] Export profile consistent
  [PASS] Attribution embedded (2026-05-19T...)
  [PASS] PDF author metadata present ("Bryan G. Peraino Hickman")
  [PASS] PDF title metadata present

  Status:  VALID
```

### Verifying Invisible Text

```bash
# Requires poppler-utils (pdftotext):
pdftotext -f 1 -l 3 exports/book.pdf - | grep -i "ugbc\|provenance\|bryan"

# If attribution is present, you'll see lines like:
# Release: UGBC-2026-1.0.0-digital-b0001
# Owner: Bryan G. Peraino Hickman
```

### Verifying Manifest Integrity

```bash
# Check SHA-256 of the PDF against the manifest:
sha256sum exports/book.pdf
cat releases/v1.0.0/digital/checksums/book.sha256

# They should match (second field = filename, first = hash)
```

### Verifying PDF Metadata

```bash
# Via release tooling:
npm run release:verify -- --profile=digital

# Via system tools:
exiftool exports/book.pdf | grep -E "Title|Author|Creator|Keywords"
# or:
pdfinfo exports/book.pdf
```

---

## Customization Guide

### Changing Attribution Content

Edit `config/release.json` → `attribution`:

```json
"attribution": {
  "ownerName": "Your Name",
  "ownershipStatement": "Copyright © 2026 Your Name. All rights reserved.",
  "projectName": "Your Book Title"
}
```

Re-run `release:embed` to apply to a new PDF export.

### Changing the Project Code

Edit `config/release.json` → `projectCode`. This changes the prefix of all future release IDs. Existing manifests retain their original release IDs.

### Disabling a Layer

Set the corresponding field in `enabledAttributionLayers` to `false`:

```json
"enabledAttributionLayers": {
  "pdfMetadata": true,
  "invisibleText": false,   ← disabled
  "manifest": true,
  "checksums": true
}
```

### Adding a New Export Profile

Add a new entry to `exportProfiles` and `visibilityPolicy`:

```json
"exportProfiles": {
  "review": {
    "label": "Review Copy",
    "outputSubdir": "review",
    "filenameTag": "review"
  }
},
"visibilityPolicy": {
  "review": "invisible-only"
}
```

Then add matching metadata to `config/pdf-metadata.json` under `profiles.review`.

### Incrementing Version for a New Edition

```json
"currentVersion": "1.0.0",
"buildCounter": 1
```

Reset `buildCounter` to 1 when bumping the major/minor version so build numbers restart cleanly.

---

## Upgrade Paths

### Planned Future Features

These are documented in `config/release.json` under `_futureFeatures`. All are disabled and unimplemented.

#### Per-Customer Fingerprinting (`customerFingerprinting`)

Each distributed PDF would carry a unique per-customer instance identifier embedded in the invisible text layer. Would require:
- A unique `instanceId` generated at fulfillment time (per order/customer)
- A modified version of `embed-attribution.js` that accepts an instance ID
- A fulfillment webhook or API call that triggers the attribution pass before delivery
- A lookup table mapping instance IDs to customer records

With this in place, if a copy is shared publicly, you can trace it back to the specific transaction.

#### Storefront Order ID Embedding (`storefrontOrderIdEmbedding`)

Similar to per-customer fingerprinting but specifically for order management systems (Gumroad, Shopify, etc.). The storefront webhook would trigger a per-order attribution pass that embeds the order ID into the PDF before delivery. Requires API integration with the storefront.

#### Topographic Edition Markers (`topoEditionMarkers`)

Encoding edition-specific information into the topographic line artwork of the book's maps and illustrations via subtle contour perturbations. This is a purely visual steganographic technique that would survive metadata stripping and content stream extraction. Requires custom image processing on the source artwork before export. This is a longer-term research path.

#### Signed Manifests (`signedManifests`)

Cryptographic signing of release manifests using an asymmetric key pair (e.g. Ed25519). A signed manifest allows third parties to verify that the manifest was generated by the holder of the private key, without needing to trust the manifest file alone. The public key would be distributed or published. This is the clearest path to making the manifest tamper-evident.

### Upgrading the Attribution Strategy

When the embedding method changes materially (new fields, new placement, new approach), increment `attributionStrategyVersion` in `config/release.json`. This field is recorded in every manifest, allowing future tooling to detect and handle manifests from different generations of the attribution system.

Similarly, increment `manifestSchemaVersion` if the manifest JSON structure changes in a backward-incompatible way.

---

## How the Provenance Seed Works

The provenance seed is a 16-character hex string computed as the first 16 hex characters of `SHA-256(releaseId)`.

```
releaseId = "UGBC-2026-1.0.0-digital-b0001"
SHA-256(releaseId) = "3d5d1979bbe69091..."
provenanceSeed = "3d5d1979bbe69091"
```

**Properties:**
- **Deterministic:** Same release ID always produces the same seed. No randomness, no external state.
- **Unique per release:** Different build numbers, versions, or profiles produce different seeds.
- **Not a security primitive:** 64 bits is sufficient for identification, not for cryptographic guarantee.
- **Human-readable:** Short enough to embed in documents, include in email footers, or reference in support conversations.

The provenance seed appears:
1. In the manifest JSON
2. In the invisible text on every page
3. In the `release-summary.txt`

This means you can extract the seed from any complete page of the PDF (via text extraction) and verify it matches the manifest's `provenanceSeed` field, confirming the page came from that specific release.

---

## File Locations Reference

```
config/
  release.json              ← operator configuration
  pdf-metadata.json         ← book metadata + per-profile overrides

scripts/
  release-identity.js       ← core module (shared by all release scripts)
  generate-release-manifest.js
  embed-attribution.js
  validate-release.js
  release-dry-run.js
  release-status.js

releases/
  v1.0.0/
    digital/
      manifests/
        release-manifest.json   ← commit to git
        release-summary.txt     ← commit to git
      checksums/
        book.sha256             ← commit to git; distribute alongside PDF

docs/
  release-provenance-workflow.md    ← operator reference
  copyright-content-protection.md  ← this document
```

**What to commit to git:** Everything under `releases/` except PDFs (which are gitignored via `releases/**/*.pdf`). Manifests, checksums, and summaries are lightweight text files that form your permanent release record.

**What to distribute alongside the PDF:** Optionally include the `.sha256` checksum file and/or the `release-summary.txt` with digital distribution packages. This allows recipients to self-verify their download.
