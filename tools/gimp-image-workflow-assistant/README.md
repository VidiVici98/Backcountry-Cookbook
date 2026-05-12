# Backcountry Cookbook — GIMP Image Workflow Assistant

A GIMP 3.2+ plugin that guides the cookbook operator through a structured
per-image review workflow for the Backcountry Cookbook print project.

---

## What it does

- Scans `assets/images-review-source/` recursively for PNG images
- Maintains an in-memory queue of pending images
- Opens the first pending image in GIMP automatically
- Displays a step-by-step workflow panel with description and navigation
- Lets you move forward/backward through steps without navigating GIMP menus
- Tracks image status: **pending → done / revisit / skipped**
- Advances to the next pending image automatically on Mark Done / Skip / Revisit

### Workflow steps (in order)

| # | Step | Status |
|---|------|--------|
| 1 | Open Image | Auto (queue) |
| 2 | Crop / Padding / Borders | Fallback dialog (instructions) |
| 3 | Levels | Fallback dialog (instructions) |
| 4 | Curves | Fallback dialog (instructions) |
| 5 | Brightness / Contrast | Fallback dialog (instructions) |
| 6 | Hue-Saturation / Colorize | Fallback dialog (instructions) |
| 7 | Scale Image | **Automated (real hook)** |
| 8 | Set 300 PPI Metadata | **Automated (real hook)** |
| 9 | Sharpen / Unsharp Mask | **Automated (real hook)** |
| 10 | Export PNG | **Automated (real hook)** |
| 11 | Mark Done & Open Next | Button |

Steps 2–6 show a **▶ Instructions** dialog with the GIMP menu path and
tips — GIMP 3.2 does not expose Colors-menu filters as callable PDB
dialogs from a plugin process, so these steps require manual operation.

Steps 7–10 show a **▶ Launch** button that opens a parameter dialog
and applies the operation directly in GIMP via GI / PDB calls, inside
an undo group.

---

## Requirements

| Requirement | Notes |
|-------------|-------|
| Chromebook / Crostini Linux | Or any Linux desktop |
| Flatpak GIMP 3.2.2+ | `flatpak install flathub org.gimp.GIMP` |
| Python 3 + GObject Introspection | Provided by the Flatpak runtime |
| Repository cloned locally | `assets/images-review-source/` must be accessible |

---

## Installation (Flatpak GIMP 3.x)

### One-step install

From the repository root:

```bash
chmod +x tools/gimp-image-workflow-assistant/install.sh
./tools/gimp-image-workflow-assistant/install.sh
```

The script:
1. Copies the plugin to the Flatpak GIMP plug-ins directory
2. Makes the file executable (required by GIMP)
3. Sets the `COOKBOOK_REPO` environment variable via `flatpak override`
   so the plugin can locate the repository regardless of where it is installed

### Manual install

If you prefer not to use the install script:

```bash
# 1. Create the plugin directory
mkdir -p ~/.var/app/org.gimp.GIMP/config/GIMP/3.0/plug-ins/cookbook-assistant

# 2. Copy the plugin file
cp tools/gimp-image-workflow-assistant/cookbook-assistant/cookbook-assistant.py \
   ~/.var/app/org.gimp.GIMP/config/GIMP/3.0/plug-ins/cookbook-assistant/

# 3. Make it executable
chmod +x ~/.var/app/org.gimp.GIMP/config/GIMP/3.0/plug-ins/cookbook-assistant/cookbook-assistant.py

# 4. Tell GIMP where the repository is
flatpak override --user \
  --env=COOKBOOK_REPO="$(pwd)" \
  org.gimp.GIMP
```

### Re-install after updates

Re-run the install script.  It overwrites the existing plugin file.

---

## Running the assistant

1. **Add images to review:**
   ```
   assets/images-review-source/
   ```
   Any `.png` files placed here (at any depth) will be picked up.

2. **Launch GIMP:**
   ```bash
   flatpak run org.gimp.GIMP
   ```

3. **Open the assistant:**
   ```
   Filters → Backcountry Cookbook → Cookbook Workflow Assistant…
   ```

4. The assistant opens the first pending image automatically and displays
   the workflow step panel.

5. Work through each step:
   - Use the GIMP menu path shown in the description panel
   - Click **Next Step →** when done with a step
   - Click **← Prev Step** to go back if needed
   - Click a step in the sidebar to jump directly to it

6. When finished with an image:
   - **✓ Mark Done** — marks complete, opens next image
   - **⏭ Skip Image** — skips, opens next image
   - **⚑ Mark Revisit** — flags for later, opens next image

---

## Environment override

If the plugin cannot auto-detect the repository (e.g. the plugin is
installed as a symlink outside the repo tree), set `COOKBOOK_REPO`:

```bash
# Persistent (survives GIMP restarts)
flatpak override --user \
  --env=COOKBOOK_REPO="/path/to/Backcountry-Cookbook" \
  org.gimp.GIMP

# Session-only (one terminal session)
export COOKBOOK_REPO="/path/to/Backcountry-Cookbook"
flatpak run --env=COOKBOOK_REPO="${COOKBOOK_REPO}" org.gimp.GIMP
```

---

## Originals are never overwritten

Images in `assets/images-review-source/` are **read-only** from the
assistant's perspective.  The export step (Step 10) writes to
`assets/images/` — a separate folder — leaving originals intact.

---

## File layout

```
tools/gimp-image-workflow-assistant/
├── README.md                          ← this file
├── install.sh                         ← Flatpak installer
└── cookbook-assistant/
    └── cookbook-assistant.py          ← GIMP 3.x plugin

assets/
└── images-review-source/              ← drop PNG images here
    └── .gitkeep
```

---

## Architecture and future extension points

The plugin is structured around three classes designed for incremental
extension without rewrites:

### `WorkflowStep`

Each step carries a `launch_hook` field (`None` in this pass).
To automate a step in a future pass:

```python
# In _build_workflow_steps(), find the step and assign:
WorkflowStep(
    key='levels',
    label='3. Levels',
    description='...',
    launch_hook=lambda image, drawable: Gimp.levels_stretch(drawable),
)
```

The "Launch GIMP Dialog" button in the UI becomes active and calls the
hook when clicked.

### `AssistantState.save_manifest()` / `load_manifest()`

Stub methods for persisting queue progress across GIMP restarts.

**Implementation target:**
Write/read `tools/gimp-image-workflow-assistant/workflow-state.json`:
```json
{
  "queue_index": 7,
  "queue": [
    {"path": "assets/images-review-source/foo.png", "status": "done"}
  ]
}
```

### `AssistantState.get_target_size(image_name)`

Stub for renderer integration.  When implemented:
1. Reads `scripts/page-map.json` (generated by `generate-page-map.js`)
2. Finds the entry matching `image_name`
3. Converts CSS pixels (96 DPI screen) → 300 PPI print dimensions
4. Returns `(width_px, height_px)` for the Scale step

### Export automation (Step 10)

The export step description already documents the target path and
settings.  Wire the hook with:
```python
launch_hook=lambda image, drawable: Gimp.file_overwrite(
    Gimp.RunMode.NONINTERACTIVE, image, drawable,
    Gio.File.new_for_path(
        os.path.join(repo_root, 'assets', 'images',
                     os.path.basename(image.get_filename()))
    )
)
```

---

## Troubleshooting

### Menu item does not appear

- Confirm the plugin file is executable:
  ```bash
  ls -la ~/.var/app/org.gimp.GIMP/config/GIMP/3.0/plug-ins/cookbook-assistant/
  ```
- Check GIMP's error console: **Filters → Script-Fu → Console**, run:
  ```scheme
  (cadr (gimp-version))
  ```
  to confirm GIMP is running.
- Check `~/.var/app/org.gimp.GIMP/config/GIMP/3.0/error-console` or
  the GIMP **Filters → Script-Fu → Console** for load errors.

### "Repository Not Found" error

Set the `COOKBOOK_REPO` environment override (see above).

### "Source Folder Missing" warning

Create the folder and add images:
```bash
mkdir -p assets/images-review-source
cp your-images/*.png assets/images-review-source/
```
Then click **↺ Rescan** in the assistant.

### Plugin crashes on launch

Run GIMP from the terminal to capture Python tracebacks:
```bash
flatpak run org.gimp.GIMP
```
Errors from the plugin are printed to stdout/stderr.

---

## Uninstall

```bash
rm -rf ~/.var/app/org.gimp.GIMP/config/GIMP/3.0/plug-ins/cookbook-assistant
flatpak override --user --unset-env=COOKBOOK_REPO org.gimp.GIMP
```
