#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Backcountry Cookbook — GIMP Image Workflow Assistant
=====================================================

GIMP 3.2+ plugin that guides the cookbook operator through a structured
per-image review workflow.  It scans ``assets/images-review-source/`` for
pending PNG images, opens each one in GIMP, and presents a step-by-step
checklist panel so the operator can work through every adjustment in the
correct order without navigating GIMP's menus manually.

Architecture overview
---------------------
WorkflowStep
    Describes one step (label, description, and a ``launch_hook`` stub).
    When ``launch_hook`` is not None, the assistant calls it to open the
    relevant GIMP dialog automatically.  All hooks are None in this first
    pass — each is marked ``TODO: HOOK`` with implementation notes.

AssistantState
    In-memory queue manager.  Scans the source directory, tracks per-image
    status (pending / done / revisit / skipped), and owns the step index.
    Stub methods for manifest persistence and renderer-size lookup are
    present but no-ops in this pass.

AssistantDialog
    GTK 3 dialog.  Owns all UI elements, dispatches button events to
    AssistantState, and handles image loading via ``Gimp.file_load``.

CookbookAssistant (Gimp.PlugIn)
    GIMP plug-in entry point.  Registers the procedure, adds it to
    ``Filters → Backcountry Cookbook``, and constructs the two objects
    above when invoked.

Extension guide
---------------
To wire a GIMP operation to a step in a later pass:

1. Write a function that accepts ``(image, drawable)`` and calls the
   appropriate GI / PDB procedure (e.g. ``Gimp.curves_spline(...)``).
2. Pass that function as the ``launch_hook`` argument when constructing
   the relevant ``WorkflowStep`` inside ``_build_workflow_steps()``.
3. The "Launch GIMP Dialog" button in the UI will become active and call
   your hook when clicked.

To add manifest persistence:
    Implement ``AssistantState.save_manifest()`` and
    ``AssistantState.load_manifest()``, then call them in
    ``CookbookAssistant._run_procedure()`` (load) and every status-change
    handler in ``AssistantDialog`` (save).

To wire renderer-size lookup:
    Implement ``AssistantState.get_target_size(image_name)`` to read
    ``scripts/page-map.json`` and convert CSS pixels → 300 PPI print
    dimensions.  Surface the return value in the Scale step's description.
"""

import gi
gi.require_version('Gimp', '3.0')
gi.require_version('GimpUi', '3.0')
gi.require_version('Gtk', '3.0')
gi.require_version('Gdk', '3.0')

from gi.repository import Gimp, GimpUi, Gtk, Gdk, GLib, Gio
import os
import sys


# ---------------------------------------------------------------------------
# Repository detection
# ---------------------------------------------------------------------------

def _find_repo_root():
    """Walk up from this plugin file to find the cookbook repository root.

    Identification heuristic: presence of ``data/index.json``.

    Override by setting the ``COOKBOOK_REPO`` environment variable to an
    absolute path before launching GIMP.
    """
    env_override = os.environ.get('COOKBOOK_REPO')
    if env_override and os.path.isdir(env_override):
        return env_override

    # Expected plugin location inside the repo:
    #   <repo>/tools/gimp-image-workflow-assistant/cookbook-assistant/cookbook-assistant.py
    # 4 levels up reaches <repo>: cookbook-assistant.py → cookbook-assistant/ →
    # gimp-image-workflow-assistant/ → tools/ → <repo>.  The extra headroom
    # handles symlink installs or alternate nesting depths gracefully.
    MAX_PARENT_TRAVERSAL_DEPTH = 8
    candidate = os.path.dirname(os.path.abspath(__file__))
    for _ in range(MAX_PARENT_TRAVERSAL_DEPTH):
        if os.path.isfile(os.path.join(candidate, 'data', 'index.json')):
            return candidate
        parent = os.path.dirname(candidate)
        if parent == candidate:
            break
        candidate = parent
    return None


# ---------------------------------------------------------------------------
# Workflow step definitions
# ---------------------------------------------------------------------------

class WorkflowStep:
    """One step in the per-image review workflow.

    Attributes
    ----------
    key : str
        Short identifier used internally for state tracking.
    label : str
        Human-readable name shown in the step sidebar list.
    description : str
        Instructional text shown in the detail panel.  Should name the
        GIMP menu path the operator should use until a ``launch_hook``
        is wired for this step.
    launch_hook : callable or None
        When not None, called as ``launch_hook(image, drawable)`` to
        open the relevant GIMP dialog automatically.
        All hooks are ``None`` in this initial pass.
        See ``TODO: HOOK`` comments for wiring instructions.
    """

    def __init__(self, key, label, description, launch_hook=None):
        self.key = key
        self.label = label
        self.description = description
        self.launch_hook = launch_hook  # TODO: HOOK — wire GIMP operation here


def _build_workflow_steps():
    """Return the canonical ordered list of per-image workflow steps.

    This list is the single source of truth for step ordering.  Attach
    ``launch_hook`` callables here as GIMP operations are automated in
    later implementation passes.
    """
    return [
        WorkflowStep(
            key='open',
            label='1. Open Image',
            description=(
                'The assistant opens images from the queue automatically.\n\n'
                'Verify the image loaded correctly, the canvas dimensions look\n'
                'reasonable, and transparency regions appear as expected.'
            ),
            # TODO: HOOK — reserved for re-open / force-reload logic if needed.
        ),

        WorkflowStep(
            key='crop',
            label='2. Crop / Padding / Borders',
            description=(
                'Inspect image edges for unwanted borders, excessive padding,\n'
                'or ragged transparency margins.  Crop or canvas-resize as needed.\n\n'
                'Tools:\n'
                '  Image → Canvas Size…\n'
                '  Tools → Transform Tools → Crop\n'
                '  Script-Fu: (gimp-image-crop image w h x y)'
            ),
            # TODO: HOOK — launch gimp-image-crop dialog or Script-Fu canvas-size.
            # Implementation: call Gimp.image_crop(image, new_w, new_h, offx, offy)
            # after reading desired dimensions from operator input.
        ),

        WorkflowStep(
            key='levels',
            label='3. Levels',
            description=(
                'Adjust tonal range with Levels.  Set the black point, white\n'
                'point, and midtone gamma to suit the sketch ink density.\n\n'
                'Colors → Levels…\n\n'
                'Tip: for AI sketch assets, pull black point right to remove\n'
                'muddy grey midtones and increase contrast without color shift.'
            ),
            # TODO: HOOK — open the interactive Levels dialog via:
            # Gimp.curves_spline / gimp-levels-stretch / gimp-drawable-levels
            # In GIMP 3 Script-Fu: (gimp-levels drawable INPUT-LEVELS 0 255 1.0 0 255)
        ),

        WorkflowStep(
            key='curves',
            label='4. Curves',
            description=(
                'Fine-tune tonal response with Curves when Levels alone is not\n'
                'sufficient.  Focus on ink density and highlight rolloff.\n\n'
                'Colors → Curves…\n\n'
                'Tip: an S-curve adds snap to sketch lines without blowing\n'
                'white areas on sketches with transparency backgrounds.'
            ),
            # TODO: HOOK — open Curves dialog via gimp-drawable-curves-spline
            # or Gimp.curves_spline(drawable, Gimp.HistogramChannel.VALUE, ...)
        ),

        WorkflowStep(
            key='brightness_contrast',
            label='5. Brightness / Contrast',
            description=(
                'Apply final brightness and contrast adjustments.\n\n'
                'Colors → Brightness-Contrast…\n\n'
                'Caution: watch for blown highlights on transparency-backed\n'
                'sketches.  Keep alpha channel visually clean.'
            ),
            # TODO: HOOK — Gimp.brightness_contrast(drawable, brightness, contrast)
            # or gimp-drawable-brightness-contrast via PDB.
        ),

        WorkflowStep(
            key='hue_saturation',
            label='6. Hue-Saturation / Colorize',
            description=(
                'Adjust hue, saturation, and lightness — or apply Colorize for\n'
                'tinted monochrome sketches.\n\n'
                'Colors → Hue-Saturation…\n'
                'Colors → Colorize…\n\n'
                'Tip: for sepia-toned sketch assets, use Colorize with\n'
                'Hue ~25, Saturation ~40, Lightness 0.'
            ),
            # TODO: HOOK — gimp-drawable-hue-saturation or gimp-colorize-hsl
            # Gimp.drawable_hue_saturation(drawable, hue_range, hue_offset, lightness, saturation, overlap)
        ),

        WorkflowStep(
            key='scale',
            label='7. Scale Image',
            description=(
                'Scale to the target print dimensions for this image slot.\n\n'
                'Image → Scale Image…\n'
                'Resolution: 300 PPI  |  Interpolation: Cubic or Sinc (Lanczos)\n\n'
                'Target size will be surfaced automatically here once renderer\n'
                'integration is complete (see get_target_size() stub).\n\n'
                'Current target: (check page-map.json or cookbook layout)'
            ),
            # TODO: HOOK — call AssistantState.get_target_size(image_name) to
            # retrieve target_w, target_h at 300 PPI from the renderer page map.
            # Then: Gimp.image_scale_full(image, target_w, target_h,
            #                             Gimp.InterpolationType.CUBIC)
        ),

        WorkflowStep(
            key='ppi_metadata',
            label='8. Set 300 PPI Metadata',
            description=(
                'Set the image resolution metadata to 300 PPI for correct\n'
                'physical sizing in the print pipeline.\n\n'
                'Image → Print Size…\n'
                '  Set X resolution: 300  |  Y resolution: 300  |  pixels/in\n\n'
                'Script-Fu equivalent:\n'
                '  (gimp-image-set-resolution image 300 300)'
            ),
            # TODO: HOOK — Gimp.image_set_resolution(image, 300.0, 300.0)
            # This is a simple one-liner; candidate for early automation.
        ),

        WorkflowStep(
            key='sharpen',
            label='9. Sharpen / Unsharp Mask',
            description=(
                'Apply sharpening after scaling to recover edge detail lost\n'
                'during resampling.\n\n'
                'Filters → Enhance → Unsharp Mask…\n\n'
                'Typical values for AI sketch assets:\n'
                '  Radius: 0.5 – 1.0\n'
                '  Amount: 0.3 – 0.6\n'
                '  Threshold: 0\n\n'
                'Avoid over-sharpening thin ink lines on transparent backgrounds.'
            ),
            # TODO: HOOK — plug-in-unsharp-mask or gimp-drawable-unsharp-mask
            # Gimp.plug_in_unsharp_mask(image, drawable, radius, amount, threshold)
        ),

        WorkflowStep(
            key='export',
            label='10. Export PNG',
            description=(
                'Export the reviewed image as a PNG into:\n'
                '  assets/images/\n\n'
                'File → Export As…  (or File → Overwrite if re-exporting)\n\n'
                'Settings:\n'
                '  Format: PNG\n'
                '  Preserve transparency: yes\n'
                '  Compression: 6 – 9 (lossless)\n'
                '  No color profile embedding issues for print pipeline\n\n'
                'Export automation will be wired here in a future pass.\n'
                'Originals in images-review-source/ are never overwritten.'
            ),
            # TODO: HOOK — auto-export via:
            # Gimp.file_overwrite(Gimp.RunMode.NONINTERACTIVE, image,
            #                     drawable, Gio.File.new_for_path(out_path))
            # or file-png-save with transparency flags.
            # out_path = os.path.join(repo_root, 'assets', 'images', basename)
        ),

        WorkflowStep(
            key='done',
            label='11. Mark Done & Open Next',
            description=(
                'Mark this image as complete and load the next pending image.\n\n'
                'Click "✓ Mark Done" below.\n\n'
                'The assistant will:\n'
                '  1. Record this image as done in the queue\n'
                '  2. Advance to the next pending image\n'
                '  3. Open it in GIMP automatically\n'
                '  4. Reset the workflow steps to Step 1\n\n'
                'Manifest persistence (saving progress across GIMP restarts)\n'
                'will be wired in a future pass.'
            ),
            # TODO: HOOK — persist status to workflow-state.json via
            # AssistantState.save_manifest() before advancing the queue.
        ),
    ]


# ---------------------------------------------------------------------------
# Assistant state (in-memory queue manager)
# ---------------------------------------------------------------------------

class AssistantState:
    """In-memory queue manager and workflow step controller.

    Tracks which images are pending / done / revisit / skipped and the
    current step index within the workflow.

    Future extension stubs
    ----------------------
    save_manifest() / load_manifest()
        Persist/restore queue state to ``tools/gimp-image-workflow-assistant/
        workflow-state.json``.  Called after every status change (save) and
        on plugin startup (load).

    get_target_size(image_name)
        Look up expected print dimensions from the cookbook renderer's
        ``scripts/page-map.json`` output.  Used by the Scale step to
        populate target width/height automatically.
    """

    STATUS_PENDING = 'pending'
    STATUS_DONE    = 'done'
    STATUS_REVISIT = 'revisit'
    STATUS_SKIPPED = 'skipped'

    def __init__(self, source_dir):
        self.source_dir = source_dir
        self.workflow_steps = _build_workflow_steps()
        self._queue = []        # list of {'path': str, 'status': str}
        self._queue_index = 0   # current position in queue
        self._step_index = 0    # current workflow step index
        self._scan()

    # -- Queue management ---------------------------------------------------

    def _scan(self):
        """Recursively scan source_dir for PNG files and populate the queue."""
        self._queue = []
        if not os.path.isdir(self.source_dir):
            return
        for root, dirs, files in os.walk(self.source_dir):
            dirs.sort()
            for fname in sorted(files):
                if fname.lower().endswith('.png'):
                    self._queue.append({
                        'path': os.path.join(root, fname),
                        'status': self.STATUS_PENDING,
                    })

    def rescan(self):
        """Re-scan source dir, preserving existing status entries by path."""
        old_statuses = {e['path']: e['status'] for e in self._queue}
        self._scan()
        for entry in self._queue:
            if entry['path'] in old_statuses:
                entry['status'] = old_statuses[entry['path']]

    @property
    def queue(self):
        return list(self._queue)

    @property
    def total_count(self):
        return len(self._queue)

    @property
    def pending_count(self):
        return sum(1 for e in self._queue if e['status'] == self.STATUS_PENDING)

    @property
    def done_count(self):
        return sum(1 for e in self._queue if e['status'] == self.STATUS_DONE)

    def current_image_entry(self):
        if 0 <= self._queue_index < len(self._queue):
            return self._queue[self._queue_index]
        return None

    def current_image_path(self):
        entry = self.current_image_entry()
        return entry['path'] if entry else None

    def current_image_name(self):
        path = self.current_image_path()
        return os.path.basename(path) if path else None

    def current_queue_position(self):
        """Return (1-based position, total count)."""
        return (self._queue_index + 1, self.total_count)

    def advance_to_next_pending(self):
        """Move queue index to the next pending image.  Returns True if found."""
        for i in range(self._queue_index + 1, len(self._queue)):
            if self._queue[i]['status'] == self.STATUS_PENDING:
                self._queue_index = i
                self._step_index = 0
                return True
        return False

    def set_current_status(self, status):
        entry = self.current_image_entry()
        if entry:
            entry['status'] = status

    # -- Workflow step navigation -------------------------------------------

    @property
    def current_step(self):
        if 0 <= self._step_index < len(self.workflow_steps):
            return self.workflow_steps[self._step_index]
        return None

    @property
    def step_index(self):
        return self._step_index

    @property
    def step_count(self):
        return len(self.workflow_steps)

    def next_step(self):
        if self._step_index < len(self.workflow_steps) - 1:
            self._step_index += 1
            return True
        return False

    def prev_step(self):
        if self._step_index > 0:
            self._step_index -= 1
            return True
        return False

    def jump_to_step(self, index):
        if 0 <= index < len(self.workflow_steps):
            self._step_index = index

    def reset_steps(self):
        self._step_index = 0

    # -- Future extension stubs --------------------------------------------

    def save_manifest(self):
        """TODO: HOOK — persist queue state to workflow-state.json.

        Implementation notes
        --------------------
        Write JSON to:
            tools/gimp-image-workflow-assistant/workflow-state.json

        Format::

            {
              "queue_index": 7,
              "queue": [
                {"path": "assets/images-review-source/foo.png", "status": "done"},
                ...
              ]
            }

        Call this after every ``set_current_status()`` invocation.
        """
        pass  # Not implemented in initial pass

    def load_manifest(self):
        """TODO: HOOK — restore queue state from workflow-state.json on startup.

        Implementation notes
        --------------------
        Read workflow-state.json, merge persisted statuses into the
        freshly-scanned queue, and restore ``_queue_index``.
        Call this once in ``CookbookAssistant._run_procedure()`` after
        constructing ``AssistantState``.
        """
        pass  # Not implemented in initial pass

    def get_target_size(self, image_name):
        """TODO: HOOK — return (width_px, height_px) at 300 PPI for this image.

        Integration target: ``scripts/page-map.json``, which is generated by
        the existing ``npm run generate:page-map`` script
        (``scripts/generate-page-map.js``).

        Implementation sketch
        ---------------------
        1. Read ``<repo>/scripts/page-map.json``.
        2. Find the entry whose ``src`` (or equivalent key) matches
           ``image_name``.
        3. Convert rendered CSS dimensions (96 DPI screen resolution) to
           300 PPI print pixels: ``print_px = round(css_px * 300 / 96)``.
        4. Return ``(print_w, print_h)`` or ``None`` if not found.

        Surface the return value in the Scale step description so the operator
        can enter the correct dimensions without consulting the renderer.
        """
        return None  # Not implemented in initial pass


# ---------------------------------------------------------------------------
# GTK 3 Assistant Dialog
# ---------------------------------------------------------------------------

class AssistantDialog:
    """GTK 3 dialog that drives the per-image workflow.

    Layout::

        ┌────────────────────────────────────────────────────────┐
        │  Image 3 of 47  ·  filename.png  [3 pending, 44 done] │  ← header
        ├──────────────────┬─────────────────────────────────────┤
        │  Step List       │  Step Detail (description)          │
        │  (sidebar)       │                                     │
        │                  │  [ ▶  Launch GIMP Dialog ]          │
        ├──────────────────┴─────────────────────────────────────┤
        │  [← Prev]  [Next →]      [⏭ Skip] [⚑ Revisit] [✓ Done]│
        └────────────────────────────────────────────────────────┘
    """

    DIALOG_WIDTH  = 740
    DIALOG_HEIGHT = 540

    def __init__(self, state):
        self.state = state
        self._dialog = None
        self._step_rows = []
        self._detail_label = None
        self._queue_label = None
        self._launch_btn = None
        # Tracks the Gimp.Image handle most recently opened by this assistant
        # so hook callbacks receive the correct image rather than guessing from
        # an unordered Gimp.get_images() list.
        self._current_gimp_image = None
        self._build_dialog()

    def _build_dialog(self):
        GimpUi.init('cookbook-assistant')

        self._dialog = GimpUi.Dialog(
            title='Backcountry Cookbook — Workflow Assistant',
            role='cookbook-assistant',
            use_header_bar=False,
        )
        self._dialog.set_default_size(self.DIALOG_WIDTH, self.DIALOG_HEIGHT)
        self._dialog.set_resizable(True)
        self._dialog.connect('destroy', Gtk.main_quit)

        content = self._dialog.get_content_area()
        content.set_spacing(0)

        # -- Header: queue info + rescan button -----------------------------
        header_box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        header_box.set_margin_top(10)
        header_box.set_margin_start(12)
        header_box.set_margin_end(12)
        header_box.set_margin_bottom(8)

        self._queue_label = Gtk.Label(label='')
        self._queue_label.set_halign(Gtk.Align.START)
        self._queue_label.set_xalign(0.0)
        self._queue_label.set_line_wrap(True)
        header_box.pack_start(self._queue_label, True, True, 0)

        rescan_btn = Gtk.Button(label='↺  Rescan')
        rescan_btn.set_tooltip_text(
            'Re-scan assets/images-review-source/ for new images'
        )
        rescan_btn.connect('clicked', self._on_rescan)
        header_box.pack_end(rescan_btn, False, False, 0)

        content.pack_start(header_box, False, False, 0)
        content.pack_start(
            Gtk.Separator(orientation=Gtk.Orientation.HORIZONTAL), False, False, 0
        )

        # -- Main paned: step list | detail panel ---------------------------
        paned = Gtk.HPaned()
        paned.set_margin_top(8)
        paned.set_margin_start(8)
        paned.set_margin_end(8)
        paned.set_margin_bottom(0)
        paned.set_position(220)

        # Left pane: step list
        step_scroll = Gtk.ScrolledWindow()
        step_scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        step_scroll.set_min_content_width(200)

        self._step_list_box = Gtk.ListBox()
        self._step_list_box.set_selection_mode(Gtk.SelectionMode.SINGLE)
        self._step_list_box.connect('row-activated', self._on_step_row_activated)

        for i, step in enumerate(self.state.workflow_steps):
            row = Gtk.ListBoxRow()
            lbl = Gtk.Label(label=step.label)
            lbl.set_xalign(0.0)
            lbl.set_margin_top(6)
            lbl.set_margin_bottom(6)
            lbl.set_margin_start(10)
            lbl.set_margin_end(8)
            lbl.set_line_wrap(True)
            row.add(lbl)
            row.step_index = i
            self._step_list_box.add(row)
            self._step_rows.append(row)

        step_scroll.add(self._step_list_box)
        paned.pack1(step_scroll, resize=False, shrink=False)

        # Right pane: detail + launch button
        detail_vbox = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=8)
        detail_vbox.set_margin_start(8)
        detail_vbox.set_margin_bottom(8)

        detail_scroll = Gtk.ScrolledWindow()
        detail_scroll.set_policy(Gtk.PolicyType.AUTOMATIC, Gtk.PolicyType.AUTOMATIC)
        detail_scroll.set_min_content_height(220)

        self._detail_label = Gtk.Label(label='')
        self._detail_label.set_xalign(0.0)
        self._detail_label.set_yalign(0.0)
        self._detail_label.set_line_wrap(True)
        self._detail_label.set_selectable(True)
        self._detail_label.set_margin_top(8)
        self._detail_label.set_margin_start(10)
        self._detail_label.set_margin_end(8)
        self._detail_label.set_margin_bottom(8)
        detail_scroll.add(self._detail_label)
        detail_vbox.pack_start(detail_scroll, True, True, 0)

        # Launch button — active only when step has a wired hook
        self._launch_btn = Gtk.Button(label='▶  Launch GIMP Dialog for This Step')
        self._launch_btn.set_tooltip_text(
            'Will open the GIMP dialog for this step automatically.\n'
            'Not yet wired in this pass — use the menu path shown above.'
        )
        self._launch_btn.set_margin_start(0)
        self._launch_btn.set_margin_end(0)
        self._launch_btn.connect('clicked', self._on_launch_step)
        detail_vbox.pack_start(self._launch_btn, False, False, 0)

        paned.pack2(detail_vbox, resize=True, shrink=False)
        content.pack_start(paned, True, True, 0)

        # -- Separator + action bar -----------------------------------------
        content.pack_start(
            Gtk.Separator(orientation=Gtk.Orientation.HORIZONTAL), False, False, 0
        )

        action_box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=6)
        action_box.set_margin_top(8)
        action_box.set_margin_bottom(10)
        action_box.set_margin_start(12)
        action_box.set_margin_end(12)

        prev_btn = Gtk.Button(label='← Prev Step')
        prev_btn.set_tooltip_text('Go to the previous workflow step')
        prev_btn.connect('clicked', self._on_prev_step)
        action_box.pack_start(prev_btn, False, False, 0)

        next_btn = Gtk.Button(label='Next Step →')
        next_btn.set_tooltip_text('Advance to the next workflow step')
        next_btn.connect('clicked', self._on_next_step)
        action_box.pack_start(next_btn, False, False, 0)

        # spacer
        action_box.pack_start(Gtk.Box(), True, True, 0)

        skip_btn = Gtk.Button(label='⏭  Skip Image')
        skip_btn.set_tooltip_text('Skip this image and open the next pending one')
        skip_btn.connect('clicked', self._on_skip_image)
        action_box.pack_start(skip_btn, False, False, 0)

        revisit_btn = Gtk.Button(label='⚑  Mark Revisit')
        revisit_btn.set_tooltip_text('Flag this image to revisit later and load the next one')
        revisit_btn.connect('clicked', self._on_mark_revisit)
        action_box.pack_start(revisit_btn, False, False, 0)

        done_btn = Gtk.Button(label='✓  Mark Done')
        done_btn.set_tooltip_text(
            'Mark this image as complete and load the next pending image'
        )
        done_btn.get_style_context().add_class('suggested-action')
        done_btn.connect('clicked', self._on_mark_done)
        action_box.pack_start(done_btn, False, False, 0)

        content.pack_start(action_box, False, False, 0)

        self._dialog.show_all()
        self._refresh_ui()

    # -- UI refresh ---------------------------------------------------------

    def _refresh_ui(self):
        """Synchronise all UI elements to the current AssistantState."""
        # Queue header
        entry = self.state.current_image_entry()
        pos, total = self.state.current_queue_position()
        if entry:
            status_badge = {
                AssistantState.STATUS_PENDING: '',
                AssistantState.STATUS_DONE:    ' <span foreground="#4caf50">[DONE]</span>',
                AssistantState.STATUS_REVISIT: ' <span foreground="#ff9800">[REVISIT]</span>',
                AssistantState.STATUS_SKIPPED: ' <span foreground="#9e9e9e">[SKIPPED]</span>',
            }.get(entry['status'], '')
            name = os.path.basename(entry['path'])
            self._queue_label.set_markup(
                f'<b>Image {pos} of {total}</b>  ·  <tt>{name}</tt>{status_badge}'
                f'  <span foreground="#888888">— {self.state.pending_count} pending'
                f', {self.state.done_count} done</span>'
            )
        else:
            self._queue_label.set_markup(
                '<b>No images found.</b>  Add PNG files to '
                '<tt>assets/images-review-source/</tt> and click ↺ Rescan.'
            )

        # Highlight current step in list
        current_idx = self.state.step_index
        for i, row in enumerate(self._step_rows):
            ctx = row.get_style_context()
            if i == current_idx:
                ctx.add_class('cookbook-step-active')
            else:
                ctx.remove_class('cookbook-step-active')
        active_row = self._step_list_box.get_row_at_index(current_idx)
        if active_row:
            self._step_list_box.select_row(active_row)

        # Detail panel
        step = self.state.current_step
        if step:
            self._detail_label.set_text(step.description)
            has_hook = step.launch_hook is not None
            self._launch_btn.set_sensitive(has_hook)
            if has_hook:
                self._launch_btn.set_label(f'▶  Launch: {step.label}')
                self._launch_btn.set_tooltip_text(
                    'Click to open the GIMP dialog for this step automatically.'
                )
            else:
                self._launch_btn.set_label('▶  Launch GIMP Dialog  (not yet wired)')
                self._launch_btn.set_tooltip_text(
                    'This step does not yet have an automated GIMP hook.\n'
                    'Use the menu path shown in the description above,\n'
                    'then click "Next Step →" when ready.'
                )

    # -- Event handlers -----------------------------------------------------

    def _on_step_row_activated(self, listbox, row):
        """Clicking a step row jumps directly to that step."""
        if hasattr(row, 'step_index'):
            self.state.jump_to_step(row.step_index)
            self._refresh_ui()

    def _on_prev_step(self, _btn):
        self.state.prev_step()
        self._refresh_ui()

    def _on_next_step(self, _btn):
        advanced = self.state.next_step()
        if not advanced:
            self._show_info(
                'End of Workflow',
                'You have reached the last step.\n'
                'Use "✓ Mark Done" to complete this image and open the next one.'
            )
        self._refresh_ui()

    def _on_skip_image(self, _btn):
        self.state.set_current_status(AssistantState.STATUS_SKIPPED)
        self.state.save_manifest()  # no-op in initial pass
        self._advance_and_open()

    def _on_mark_revisit(self, _btn):
        self.state.set_current_status(AssistantState.STATUS_REVISIT)
        self.state.save_manifest()  # no-op in initial pass
        self._advance_and_open()

    def _on_mark_done(self, _btn):
        self.state.set_current_status(AssistantState.STATUS_DONE)
        self.state.save_manifest()  # no-op in initial pass
        self._advance_and_open()

    def _on_launch_step(self, _btn):
        """Dispatch the GIMP operation hook for the current step."""
        step = self.state.current_step
        if step and step.launch_hook:
            # Use the image handle opened by this assistant so we operate on
            # the correct image even when multiple images are open in GIMP.
            image = self._current_gimp_image
            drawable = image.get_active_drawable() if image else None
            step.launch_hook(image, drawable)
        else:
            self._show_info(
                'Not Yet Wired',
                'This step does not have an automated GIMP hook in this pass.\n\n'
                'Use the menu path shown in the description to perform the\n'
                'operation manually, then click "Next Step →" to continue.'
            )

    def _on_rescan(self, _btn):
        self.state.rescan()
        self._refresh_ui()
        self._show_info(
            'Rescan Complete',
            f'Found {self.state.total_count} PNG images in the source folder.\n'
            f'{self.state.pending_count} pending  ·  {self.state.done_count} done'
        )

    # -- Image loading helpers ----------------------------------------------

    def _get_active_gimp_image(self):
        """Return the Gimp.Image handle most recently opened by this assistant.

        Returns ``self._current_gimp_image`` (set by ``_open_image``) so that
        hook callables always receive the image the assistant loaded rather
        than relying on ``Gimp.get_images()`` whose order is not guaranteed.
        Falls back to None if no image has been opened yet.
        """
        return self._current_gimp_image

    def _open_image(self, path):
        """Load a file into GIMP, create a display window, and track the handle."""
        try:
            image = Gimp.file_load(
                Gimp.RunMode.NONINTERACTIVE,
                Gio.File.new_for_path(path),
            )
            if image:
                self._current_gimp_image = image
                Gimp.Display.new(image)
                Gimp.displays_flush()
                return image
        except Exception as exc:
            self._show_error(f'Failed to open image:\n{path}\n\n{exc}')
        return None

    def _advance_and_open(self):
        """Move to the next pending image and open it, or signal completion."""
        found = self.state.advance_to_next_pending()
        if found:
            self._open_image(self.state.current_image_path())
            self._refresh_ui()
        else:
            self._queue_label.set_markup(
                '<b>Queue complete!</b>  '
                'All images have been processed.  '
                'Use ↺ Rescan to pick up newly added images.'
            )
            self._show_info(
                'Queue Complete',
                'All images have been marked as done, skipped, or flagged\n'
                'for revisit.  Add more images to assets/images-review-source/\n'
                'and click ↺ Rescan to continue.'
            )

    # -- Utility dialogs ----------------------------------------------------

    def _show_info(self, title, message):
        dlg = Gtk.MessageDialog(
            transient_for=self._dialog,
            modal=True,
            message_type=Gtk.MessageType.INFO,
            buttons=Gtk.ButtonsType.OK,
            text=title,
        )
        dlg.format_secondary_text(message)
        dlg.run()
        dlg.destroy()

    def _show_error(self, message):
        dlg = Gtk.MessageDialog(
            transient_for=self._dialog,
            modal=True,
            message_type=Gtk.MessageType.ERROR,
            buttons=Gtk.ButtonsType.OK,
            text='Error',
        )
        dlg.format_secondary_text(message)
        dlg.run()
        dlg.destroy()

    # -- Public interface ---------------------------------------------------

    def run(self):
        """Open the first pending image and show the dialog."""
        entry = self.state.current_image_entry()
        if entry and entry['status'] == AssistantState.STATUS_PENDING:
            self._open_image(entry['path'])

        self._dialog.run()
        self._dialog.destroy()


# ---------------------------------------------------------------------------
# GIMP PlugIn entry point
# ---------------------------------------------------------------------------

PROCEDURE_NAME = 'cookbook-workflow-assistant'
MENU_LABEL     = 'Cookbook Workflow Assistant…'
MENU_PATH      = '<Image>/Filters/Backcountry Cookbook'


class CookbookAssistant(Gimp.PlugIn):
    """Backcountry Cookbook GIMP Workflow Assistant.

    Registers the procedure ``cookbook-workflow-assistant`` accessible via::

        Filters → Backcountry Cookbook → Cookbook Workflow Assistant…

    The sensitivity mask is set to ``ALWAYS`` so the menu item is enabled
    even when no image is currently open in GIMP.
    """

    def do_query_procedures(self):
        return [PROCEDURE_NAME]

    def do_create_procedure(self, name):
        if name != PROCEDURE_NAME:
            return None

        procedure = Gimp.Procedure.new(
            self,
            name,
            Gimp.PDBProcType.PLUGIN,
            self._run_procedure,
            None,
        )
        procedure.set_menu_label(MENU_LABEL)
        procedure.add_menu_path(MENU_PATH)
        procedure.set_documentation(
            'Backcountry Cookbook Image Workflow Assistant',
            (
                'Opens the guided per-image review workflow assistant. '
                'Scans assets/images-review-source/ for pending PNG images '
                'and guides the operator through each adjustment step in order.'
            ),
            name,
        )
        procedure.set_attribution(
            'Backcountry Cookbook Project',
            'Backcountry Cookbook Project',
            '2025',
        )
        # Available even with no image open (queue-first workflow)
        procedure.set_sensitivity_mask(Gimp.ProcedureSensitivityMask.ALWAYS)
        return procedure

    def _run_procedure(self, procedure, run_mode, args, run_data):
        repo_root = _find_repo_root()

        if repo_root is None:
            GimpUi.init('cookbook-assistant')
            dlg = Gtk.MessageDialog(
                message_type=Gtk.MessageType.ERROR,
                buttons=Gtk.ButtonsType.OK,
                text='Repository Not Found',
            )
            dlg.format_secondary_text(
                'Could not locate the Backcountry Cookbook repository root.\n\n'
                'Options:\n'
                '  1. Set the COOKBOOK_REPO environment variable to the full\n'
                '     repository path before launching GIMP.\n'
                '  2. Verify the plugin is installed inside the repository tree\n'
                '     (see tools/gimp-image-workflow-assistant/README.md).\n\n'
                'Expected marker file: data/index.json'
            )
            dlg.run()
            dlg.destroy()
            return procedure.new_return_values(
                Gimp.PDBStatusType.EXECUTION_ERROR,
                GLib.Error('cookbook-assistant', 0, 'Repository root not found'),
            )

        source_dir = os.path.join(repo_root, 'assets', 'images-review-source')

        if not os.path.isdir(source_dir):
            GimpUi.init('cookbook-assistant')
            dlg = Gtk.MessageDialog(
                message_type=Gtk.MessageType.WARNING,
                buttons=Gtk.ButtonsType.OK,
                text='Source Folder Missing',
            )
            dlg.format_secondary_text(
                f'Expected source folder not found:\n  {source_dir}\n\n'
                'Create the folder and add PNG images to begin.\n'
                'The assistant will open with an empty queue.'
            )
            dlg.run()
            dlg.destroy()
            # Continue — AssistantState handles an empty source_dir gracefully.

        state = AssistantState(source_dir)
        # TODO: HOOK — state.load_manifest() to restore persisted progress

        assistant = AssistantDialog(state)
        assistant.run()

        return procedure.new_return_values(
            Gimp.PDBStatusType.SUCCESS,
            GLib.Error(),
        )


Gimp.main(CookbookAssistant.__gtype__, sys.argv)
