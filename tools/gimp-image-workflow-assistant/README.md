# Backcountry Cookbook — GIMP Image Workflow Assistant

A GIMP 3.2+ plugin that guides the operator through a structured per-image
review workflow under deadline pressure.  Manages a queue of PNG images,
opens each one automatically, walks you through 11 review steps, exports
to `assets/images-optimized/`, and advances to the next image.

---

## Table of Contents

1. [Requirements](#1-requirements)
2. [Install / Reinstall](#2-install--reinstall)
3. [How to Open the Assistant](#3-how-to-open-the-assistant)
4. [Workflow Reference](#4-workflow-reference)
5. [Keyboard Shortcuts](#5-keyboard-shortcuts)
6. [Status Panel and UI Guide](#6-status-panel-and-ui-guide)
7. [Manifest Safety Tools](#7-manifest-safety-tools)
8. [Daily Operator Workflow](#8-daily-operator-workflow)
9. [Crash Recovery](#9-crash-recovery)
10. [Folder Safety Guide](#10-folder-safety-guide)
11. [Manifest Inspection](#11-manifest-inspection)
12. [Updating Print-Target Sizes](#12-updating-print-target-sizes)
13. [Final Handoff Process](#13-final-handoff-process)
14. [End-to-End Validation Checklist](#14-end-to-end-validation-checklist)
15. [Troubleshooting](#15-troubleshooting)
16. [Recommendation Engine & Cohesion Warnings](#16-recommendation-engine--cohesion-warnings)
17. [Stability Notes (Chromebook / Crostini)](#17-stability-notes-chromebook--crostini)

---

## 1. Requirements

| Requirement | Version / Notes |
|---|---|
| Flatpak GIMP | 3.2.2 or later (`org.gimp.GIMP`) |
| Python 3 + GObject Introspection | Included in the Flatpak runtime — no separate install |
| Node.js | 18+ (for `npm run update:image-targets` only) |
| Playwright | `npm install` from repo root (for size capture only) |

Install Flatpak GIMP if not present:

```bash
flatpak install flathub org.gimp.GIMP
```

---

## 2. Install / Reinstall

Run from the **repository root**:

```bash
bash tools/gimp-image-workflow-assistant/install.sh
```

The script:
- Detects your GIMP version (must be 3.x)
- Copies `cookbook-assistant/` to `~/.config/GIMP/3.2/plug-ins/cookbook-assistant/`
- Sets `COOKBOOK_REPO=<repo path>` via `flatpak override --user --env`
- Removes stale installs from old GIMP 3.0 paths if present

**After reinstalling**, force GIMP to rescan its plugin directory:

```bash
# Close GIMP if open, then:
rm -f ~/.config/GIMP/3.2/pluginrc
flatpak run org.gimp.GIMP
```

**Verify installation** by checking the startup log:

```bash
cat /tmp/cookbook-gimp-plugin.log
```

Expected lines on first launch:

```
[cookbook-assistant] EXECUTED
[cookbook-assistant] GI imports OK
[cookbook-assistant] do_query_procedures() called
[cookbook-assistant] do_create_procedure('cookbook-workflow-assistant') called
[cookbook-assistant] _cookbook_assistant_run() invoked
```

If `do_create_procedure` never appears, GIMP did not pick up the plugin.
Delete `~/.config/GIMP/3.2/pluginrc` and restart GIMP.

### Uninstall

```bash
rm -rf ~/.config/GIMP/3.2/plug-ins/cookbook-assistant
flatpak override --user --unset-env=COOKBOOK_REPO org.gimp.GIMP
```

---

## 3. How to Open the Assistant

Inside GIMP:

```
Filters → Backcountry Cookbook → Cookbook Workflow Assistant…
```

The menu item is always active — no image needs to be open first.

The assistant will:
1. Scan `assets/images-review-source/` recursively for PNG files
2. Load saved progress from `reports/image-review-manifest.json`
3. Perform crash recovery on any interrupted exports (see §9)
4. Open the first pending image in GIMP automatically

If the source folder is empty or missing, the assistant opens with an empty
queue and displays instructions for adding images.

---

## 4. Workflow Reference

Each image passes through 11 steps in order.  You may jump to any step by
clicking it in the sidebar.

| # | Step | Mode | Action |
|---|------|------|--------|
| 1 | Open Image | Auto | Queue auto-opens images |
| 2 | Crop / Padding / Borders | Manual | Click ▶ Instructions |
| 3 | Levels | Manual | Click ▶ Instructions |
| 4 | Curves | Manual | Click ▶ Instructions |
| 5 | Brightness / Contrast | Manual | Click ▶ Instructions |
| 6 | Hue-Saturation / Colorize | Manual | Click ▶ Instructions |
| 7 | Scale Image | **Real dialog** | Click ▶ Launch — shows target dims |
| 8 | Set 300 PPI Metadata | **Real dialog** | Click ▶ Launch (metadata only) |
| 9 | Sharpen / Unsharp Mask | **Real dialog** | Click ▶ Launch — AI sketch defaults |
| 10 | Export PNG | **Real pipeline** | Click ▶ Launch or press **E** |
| 11 | Mark Done & Open Next | Button | Click ✓ Mark Done or press **D** |

**Manual steps (2–6):** GIMP 3.2 does not expose Colors-menu filters as
callable PDB dialogs from a plugin process.  The ▶ Instructions button shows
the GIMP menu path and workflow-specific tips.

**Scale step (7):** The Launch dialog shows the current image size, the
rendered CSS size from the book layout, and the required / recommended
print-pixel dimensions (300 PPI).  Use "Apply Recommended Resize" for
one-click scaling with confirmation.  Upscaling always shows a warning.

**Export step (10):** Preserves the relative subfolder path:
```
assets/images-review-source/recipes/foo.png
  → assets/images-optimized/recipes/foo.png
```
After a verified export the review-source copy is deleted automatically.
The next pending image opens automatically.

---

## 5. Keyboard Shortcuts

All shortcuts are active when the main assistant dialog has focus.

| Key | Action |
|-----|--------|
| **← / →** | Prev / Next workflow step |
| **Enter** | Launch/apply/confirm action for current step |
| **L** | Launch current step dialog |
| **E** | Export PNG |
| **D** | Mark Done |
| **R** | Mark Revisit |
| **S** | Skip Image |
| **B** | Toggle Original ↔ Current comparison |
| **F5** | Rescan source folder |
| **Ctrl + → / Ctrl + ←** | Modifier fallback for step navigation |
| **Alt + → / Alt + ←** | Modifier fallback for step navigation |
| **Ctrl + N** | Open Next Pending image |

Tab navigation remains available for button/control focus traversal.

Note: letter shortcuts (L, E, D, R, S, B) fire without modifier because the
main dialog contains no text entry fields.  They will not interfere with
nested dialogs (Scale, Unsharp Mask, etc.) which have their own focus scope.

---

## 6. Status Panel and UI Guide

```
┌────────────────────────────────────────────────────────────────┐
│ Image 12 of 97  ·  foo.png  [PENDING]  — processed 53/97 ...  │  ← header
│ Tools ▼                                              ↺ Rescan  │
├────────────────────────────────────────────────────────────────┤
│ src: 1024×768  ·  target: 2344×1758 (rec +5%)  ·  export: …   │  ← status strip
│                                               ⚠ UNDERSIZED     │
│ Last error: None                     [Show Last Error]         │  ← diagnostics
├──────────────────┬─────────────────────────────────────────────┤
│ 1. Open Image    │ Step description text                       │
│ 2. Crop …        │                                             │
│ ✓ 2. Crop …      │ [▶ Instructions / ▶ Launch]                 │
│ ► 3. Levels      │ [recommendations + cohesion warnings]        │
│ • 4. Curves      │                                             │
│ …                │                                             │
├──────────────────┴─────────────────────────────────────────────┤
│ ← Prev Step  Next Step →      ⏭ Skip  ⚑ Revisit  ⬆ Export  ✓ │
└────────────────────────────────────────────────────────────────┘
```

**Header:** Current image filename, status badge, and session summary counts
(processed/total, pending, revisit, errors, queue mode).

Status badges:
- (none) = PENDING
- `[DONE]` green = done
- `[REVISIT]` orange = flagged for revisit
- `[SKIPPED]` grey = skipped
- `[ERROR]` red = export or open error
- `[MISSING]` red = file no longer on disk
- `[EXPORTING…]` blue = export in progress / crash sentinel

**Status strip:** Source dimensions · Recommended target dimensions · Export
status, plus a warning badge:
- `⚠ UNDERSIZED` — image smaller than 300 PPI minimum
- `⬇ OVERSIZED` — can downscale without quality loss
- `⚠ MULTIPLE SIZES` — image used at multiple sizes; largest used

The status strip is populated once rendered-size data is available
(after `npm run update:image-targets`).  It is blank if the data has
not been generated yet.

**Diagnostics strip:** Shows the latest launch/export error in-session.  
Use **Show Last Error** to view the full stored failure text/trace context.

**Capability summary strip:** Runtime probe state for launch hooks:
- **green (`callable`)** — hook can execute directly
- **yellow (`fallback`)** — manual/fallback-only by design
- **red (`unavailable/probe-failed`)** — unsupported or failed probe; launch shows explicit fallback/error

**Step sidebar:**  
- **✓ green** = completed steps  
- **► blue** = current active step  
- **• muted** = pending steps  
Click any row to jump directly.

**Comparison toggle:** `⇄ Show Original / Show Current` switches between an
in-memory original snapshot layer and the live edited view (no large autosave
PNGs written).

**Action bar:**
- **← Prev Step / Next Step →** — navigate steps
- **⏭ Skip Image** — mark skipped, advance to next pending
- **⚑ Mark Revisit** — flag for later, advance to next pending
- **⬆ Export PNG** — run full export pipeline
- **✓ Mark Done** — mark complete, advance to next pending (warns if not exported)
- **Recent operations preview** (right panel) shows latest launch/export/rescan actions

---

## 7. Manifest Safety Tools

Click **Tools ▼** in the header to open the tools menu:

| Tool | What it does |
|------|------|
| **↺ Repair / Rebuild Manifest** | Re-scans source folder, merges with saved status, normalises all fields. Use if the manifest appears out of sync with disk. |
| **📊 Show Summary Counts** | Modal dialog with per-status image counts (pending, done, revisit, skipped, error, missing). |
| **⚠ Show Errors / Revisit Items** | Lists all ERROR, REVISIT, and MISSING images with their last two log notes. |
| **🧹 Generate Cleanup Report** | Writes `reports/assistant-cleanup-report.json` and `.md` with pending/revisit/error/unused/never-rendered/duplicate-path summaries. |
| **💾 Backup Manifest Now** | Copies `reports/image-review-manifest.json` to `.bak.YYYYMMDDHHMMSS`. Safe to run at any time. |

**Recommended practice:**
- Backup the manifest at the start and end of each session
- Run "Repair / Rebuild" after adding or moving images in the source folder
- Check "Show Errors" before handoff to catch anything that failed silently

---

## 8. Daily Operator Workflow

### Session start

1. **Back up the manifest:** Tools ▼ → Backup Manifest Now
2. Open GIMP: `flatpak run org.gimp.GIMP`
3. Open assistant: Filters → Backcountry Cookbook → Cookbook Workflow Assistant…
4. Check **Summary Counts** (Tools ▼ → Show Summary Counts) to confirm queue state
5. If you added new images since last session, click **↺ Rescan** (or press **F5**)

### Per-image processing loop

1. Image opens automatically in GIMP
2. Check the status strip: note source size, target size, and any warning badge
3. Work through steps 2–9 in order:
   - Click the step row in the sidebar to select it
   - Click **▶ Instructions** (manual steps) or **▶ Launch** (real hooks)
   - Read step recommendation text (levels / brightness / saturation / sharpen)
   - Use **⚡ Use Suggested Values** for Scale/Sharpen quick-starts when useful
   - Perform the operation in GIMP
   - Press **→** (or click Next Step →) to advance
4. At step 10 (Export PNG): press **E** or click **⬆ Export PNG**
   - Confirm overwrite if prompted
   - If disk space < 100 MB, a warning dialog appears — cancel and free space first
5. After export the next pending image opens automatically
6. Repeat until queue is empty

### Quick path for images that need no adjustment

1. Visually confirm the image looks correct in GIMP
2. Press **E** to export
3. Queue advances automatically

### Flagging for later

- Press **R** to mark an image for revisit (stays in queue, flagged orange)
- Press **S** to skip it (grey badge, not counted in pending)
- Use Tools ▼ → Show Errors / Revisit Items to list all flagged images
- Use **↪ Open Next Revisit** to jump to the next deferred image
- Use **⟳ Process Revisit Queue** to run revisit items in sequence

### Session end

1. Check Tools ▼ → Show Summary Counts
2. Check Tools ▼ → Show Errors / Revisit Items
3. Back up manifest: Tools ▼ → Backup Manifest Now
4. Close GIMP

---

## 9. Crash Recovery

### Automatic recovery at startup

When the assistant loads, it scans the manifest for images stuck in
`EXPORTING` status (the crash sentinel written before each export).

- **If the output file exists and is non-empty:** status promoted to
  `DONE`, `export_status` set to `exported`.  A note and `recovered_at`
  timestamp are written to the entry.
- **If the output file is missing or empty:** status set to `REVISIT`,
  `export_status` set to `export_error`.  A note and `recovered_at`
  timestamp are written.

Both cases are logged to `reports/assistant-operations.log`.

### Manual recovery

If automatic recovery does not cover your situation:

1. Use Tools ▼ → Show Errors / Revisit Items to list problem images
2. For each problem image:
   - Reopen the source image in GIMP manually (File → Open)
   - Reprocess and export via step 10
3. Alternatively, edit the manifest:
   ```bash
   # Back up first
   cp reports/image-review-manifest.json reports/image-review-manifest.json.manual-backup
   # Edit
   $EDITOR reports/image-review-manifest.json
   ```
   Then use Tools ▼ → Repair / Rebuild Manifest to reload the state.

### Manifest corruption

If the manifest file is invalid JSON, the assistant backs it up to
`image-review-manifest.json.bak` and starts fresh from a disk scan.
All in-progress state is lost but no image files are deleted.

To restore from a backup:
```bash
cp reports/image-review-manifest.json.bak.YYYYMMDDHHMMSS \
   reports/image-review-manifest.json
```
Then close and reopen the assistant.

---

## 10. Folder Safety Guide

| Folder | Safe to touch? | Notes |
|--------|----------------|-------|
| `assets/images-review-source/` | **Add files only** | Assistant reads from here. Do NOT delete or rename files while the assistant is open — use Rescan (F5) after any change. |
| `assets/images-optimized/` | **Read-only for humans** | Written by the export pipeline only. Never overwrite manually. |
| `assets/images/` | **Protected** | Original source images. The assistant refuses to export into this folder. Never touch. |
| `reports/image-review-manifest.json` | **Read-only while GIMP is open** | The assistant performs atomic writes here. Editing manually while GIMP is running will be overwritten on the next save. |
| `reports/rendered-image-sizes.json` | **Regenerate only** | Run `npm run capture:rendered-sizes` to update. Never edit by hand. |
| `reports/assistant-operations.log` | **Read-only** | Append-only operator action log. Safe to read at any time. Do not delete during an active session. |
| `reports/image-workflow-assistant.log` | **Read-only** | Structured diagnostics log (launch attempts, drawable lookup, exceptions, manifest enrichment). Primary file for API/hook troubleshooting. |

---

## 11. Manifest Inspection

The manifest lives at `reports/image-review-manifest.json`.

### Quick status summary

```bash
python3 -c "
import json, collections
d = json.load(open('reports/image-review-manifest.json'))
c = collections.Counter(i['status'] for i in d['images'])
for s, n in sorted(c.items()): print(f'  {s}: {n}')
print(f'  TOTAL: {len(d[\"images\"])}')
"
```

### Find all problem images

```bash
python3 -c "
import json
d = json.load(open('reports/image-review-manifest.json'))
for i in d['images']:
    if i['status'] in ('error', 'revisit', 'missing'):
        print(i['status'].upper(), i['path'])
        for n in i.get('notes', [])[-2:]:
            print('  ->', n)
"
```

### Find images not yet exported

```bash
python3 -c "
import json
d = json.load(open('reports/image-review-manifest.json'))
for i in d['images']:
    if i.get('export_status') != 'exported':
        print(i['status'], i['path'])
"
```

### Review operation logs

```bash
tail -50 reports/assistant-operations.log
tail -50 reports/image-workflow-assistant.log
```

`assistant-operations.log` format: `ISO-timestamp  |  filename  |  action  |  detail`

Diagnostics log format (`image-workflow-assistant.log`): newline-delimited JSON
objects with `timestamp`, `event`, `details`, and optional `traceback`.

Example:
```json
{"timestamp":"2026-05-13T00:00:00Z","event":"launch-exception","details":{"step_key":"sharpen","image_path":"..."},"traceback":"Traceback ..."}
```

Common actions: `export-start`, `export-done`, `export-error`, `mark-done`,
`skip`, `mark-revisit`, `rescan`, `repair-manifest`, `backup-manifest`,
`crash-recovery`.

---

## 12. Updating Print-Target Sizes

The Scale step (step 7) shows required and recommended print dimensions for
each image.  These come from `reports/rendered-image-sizes.json`, which is
generated by measuring the live book layout in a headless browser.

To update after changing image slots, recipes, or page layout:

```bash
npm run update:image-targets
```

This runs two scripts in sequence:
1. `capture:rendered-sizes` — Playwright headless render, measures every
   `<img>` and CSS `background-image` in the book, writes
   `reports/rendered-image-sizes.json`
2. `merge:rendered-sizes` — merges size data into `image-review-manifest.json`,
   computing `resize_status` for each image

Run this at the start of any new image batch, or whenever the book layout
changes.

**Resize status values:**
| Value | Meaning |
|-------|---------|
| `OK_FOR_300PPI` | Image meets or exceeds 300 PPI at its rendered size |
| `UNDERSIZED_FOR_300PPI` | Image is smaller than 300 PPI minimum — scale up or replace |
| `OVERSIZED_CAN_DOWNSCALE` | Image is larger than needed — safe to downscale |
| `TARGET_UNKNOWN` | No rendered-size data found for this image |
| `NEVER_RENDERED` | Image is in the manifest but not found in the book render |
| `MULTIPLE_RENDER_SIZES_USE_LARGEST` | Image appears at multiple sizes — largest context used |

---

## 13. Final Handoff Process

Before handing off the processed image set to the book-build pipeline:

1. Run the full validation checklist (§14)
2. Verify `assets/images-optimized/` contains the expected files:
   ```bash
   find assets/images-optimized -name '*.png' | sort
   ```
3. Confirm no review-source copies remain for completed images:
   ```bash
   python3 -c "
   import json
   d = json.load(open('reports/image-review-manifest.json'))
   for i in d['images']:
       if i.get('export_status') == 'exported' and not i.get('cleanup_done'):
           print('cleanup pending:', i['path'])
   "
   ```
4. Back up the final manifest:
   - In the assistant: Tools ▼ → Backup Manifest Now
   - Or: `cp reports/image-review-manifest.json reports/image-review-manifest.json.final`
5. Confirm no unexpected export errors in the operation log:
   ```bash
   grep 'export-error' reports/assistant-operations.log
   ```
6. Confirm the book renders correctly:
   ```bash
   # Open index.html in browser and check for broken images
   # Then Ctrl+P to verify print layout
   ```

---

## 14. End-to-End Validation Checklist

Run this checklist before declaring the image batch complete.

### A. Queue state

- [ ] Tools ▼ → Show Summary Counts: `pending` count is 0
- [ ] Tools ▼ → Show Errors / Revisit Items: no unexpected problems
- [ ] All intentionally-skipped images have been reviewed; decision documented in notes

### B. Export verification

- [ ] Every expected image has `"export_status": "exported"` with non-null
      `output_width` and `output_height`:
  ```bash
  python3 -c "
  import json
  d = json.load(open('reports/image-review-manifest.json'))
  for i in d['images']:
      if i.get('export_status') != 'exported':
          print('NOT EXPORTED:', i['path'])
  "
  ```
- [ ] Every exported file exists on disk and is non-zero:
  ```bash
  python3 -c "
  import json, os
  d = json.load(open('reports/image-review-manifest.json'))
  for i in d['images']:
      op = i.get('output_path')
      if op and (not os.path.isfile(op) or os.path.getsize(op) == 0):
          print('MISSING/EMPTY OUTPUT:', op)
  "
  ```

### C. Print-pixel size compliance

- [ ] No images have `resize_status` = `UNDERSIZED_FOR_300PPI` (or all
      undersized images have been consciously accepted):
  ```bash
  python3 -c "
  import json
  d = json.load(open('reports/image-review-manifest.json'))
  for i in d['images']:
      if i.get('resize_status') == 'UNDERSIZED_FOR_300PPI':
          print('UNDERSIZED:', i['path'])
  "
  ```

### D. Operation log review

- [ ] No `export-error` lines for images that should be done:
  ```bash
  grep 'export-error' reports/assistant-operations.log
  ```
- [ ] Any `crash-recovery` lines reviewed and resolved

### E. Source cleanup

- [ ] `assets/images-review-source/` contains only images intentionally
      kept (revisit / pending):
  ```bash
  find assets/images-review-source -name '*.png' | sort
  ```

### F. Book render check

- [ ] Book renders without broken images in browser
- [ ] Print preview (Ctrl+P) shows images at correct positions and sizes
- [ ] No `<img>` tags show placeholder / broken icons

---

## 15. Troubleshooting

### Plugin menu item does not appear

1. Check `/tmp/cookbook-gimp-plugin.log` — if the file is missing or empty,
   GIMP never executed the plugin
2. Verify the plugin file is executable:
   ```bash
   ls -la ~/.config/GIMP/3.2/plug-ins/cookbook-assistant/
   ```
3. Delete `~/.config/GIMP/3.2/pluginrc` and restart GIMP
4. Re-run `bash tools/gimp-image-workflow-assistant/install.sh`

### "Repository Not Found" error on launch

```bash
flatpak override --user \
  --env=COOKBOOK_REPO=/home/jon/Backcountry-Cookbook \
  org.gimp.GIMP
```
Then restart GIMP.

### Scale step shows "No rendered-size data found"

Run the size capture pipeline:
```bash
npm run update:image-targets
```
The data is read fresh each time the Scale dialog opens; no GIMP restart needed.

### Launch button appears dead / no dialog opens

1. Click **Show Last Error** in the diagnostics strip.
2. Check `reports/image-workflow-assistant.log` for:
   - `launch-attempt`
   - `launch-exception`
   - `manual-fallback`
3. If the hook is unavailable, follow the fallback dialog/menu path and continue
   the workflow (the queue state is preserved).

### GIMP 3.x API compatibility notes

- The assistant resolves drawables using GIMP 3 GI methods (`get_selected_drawables`,
  `get_selected_layers`, `get_active_layer`, `get_layers`) instead of deprecated
  GIMP 2-style active drawable access.
- If drawable resolution fails, the assistant now shows a visible fallback dialog
  instead of failing silently.

### Manifest dimensions remain null / only one image updates

Run **↺ Rescan** or **Tools ▼ → Repair / Rebuild Manifest**.  
Both paths now enrich all readable PNGs in `assets/images-review-source/` with:
- `source_width`
- `source_height`
- `source_file_size`
- `source_has_alpha` (PNG color-type based)

Existing status/progress fields (done/revisit/skipped/error) are preserved.

### Flatpak permissions and path access

If logs or manifest writes fail, verify Flatpak can access your repo path:

```bash
flatpak override --user --filesystem=/home/jon/Backcountry-Cookbook org.gimp.GIMP
flatpak override --user --env=COOKBOOK_REPO=/home/jon/Backcountry-Cookbook org.gimp.GIMP
```

Then restart GIMP.

### Wayland popup quirks (Flatpak)

On some Wayland sessions, transient popup/menu export warnings can appear.
If the Tools popup fails, use the main assistant actions and **Show Last Error**,
then restart GIMP. The assistant now avoids hard main-loop quit hooks and keeps
workflow state recoverable via the manifest.

### Export fails with "GIMP export failed"

- Ensure the image is open and active in GIMP (visible in a display window)
- Check that `assets/images-optimized/` is not on a read-only mount
- Check disk space: `df -h assets/`

### Manifest appears out of sync

Use Tools ▼ → Repair / Rebuild Manifest.  This re-scans the source folder
and normalises all entries while preserving existing done/revisit/skipped
status.

### Images stuck in EXPORTING status

Close GIMP, reopen, and let the assistant perform automatic crash recovery
at startup.  Or: use Tools ▼ → Repair / Rebuild Manifest to normalise the
stuck entries, then manually re-export the affected images.

---

## 16. Recommendation Engine & Cohesion Warnings

The assistant now performs a lightweight per-image analysis pass on open
(downscaled sampling only) and generates **recommendations only**:

- brightness / luminance estimate
- contrast estimate
- saturation estimate
- alpha coverage estimate
- edge/detail estimate
- grayscale/sketch-like detection

It surfaces starting-point guidance for:

- Levels hints
- Brightness/Contrast values
- Hue-Saturation suggestions
- Sharpen (radius/amount/threshold) with resize-aware warnings

It also runs session cohesion checks against recent processed images and warns
about strong drift (much brighter/darker/more/less saturated/contrast).

Important:
- Recommendations are never auto-applied destructively.
- Operator judgment remains final.
- Use `⚡ Use Suggested Values` only as a quick starting point.

---

## 17. Stability Notes (Chromebook / Crostini)

This workflow is optimized for low-resource and crash-prone environments:

- Original/current comparison uses an in-memory snapshot layer (no large disk autosaves).
- Analysis uses small downscaled sampling; no heavy background loops.
- Manifest writes remain atomic.
- Crash recovery keeps `EXPORTING` interruptions recoverable.
- Cleanup reports are lightweight files under `reports/`.

Recommended operator habits:

1. Keep one active image session at a time.
2. Use Revisit queue mode instead of blocking on difficult images.
3. Generate cleanup report before handoff.
4. Back up the manifest at session start/end.
