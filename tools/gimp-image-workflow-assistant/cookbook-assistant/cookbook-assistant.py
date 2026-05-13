#!/usr/bin/env python3
# -*- coding: utf-8 -*-

# ---------------------------------------------------------------------------
# Early startup log — written BEFORE any GI imports.
# If this entry appears in /tmp/cookbook-gimp-plugin.log after launching GIMP
# the file is being executed by GIMP.  Missing = plugin discovery problem.
# ---------------------------------------------------------------------------
import os as _os
import sys as _sys

_LOG = '/tmp/cookbook-gimp-plugin.log'
try:
    with open(_LOG, 'a') as _f:
        _f.write(
            f'[cookbook-assistant] EXECUTED'
            f' | PID={_os.getpid()}'
            f' | interpreter={_sys.executable}'
            f' | file={__file__}\n'
        )
except Exception:
    pass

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
gi.require_version('GdkPixbuf', '2.0')

from gi.repository import Gimp, GimpUi, Gtk, Gdk, GLib, Gio, GObject, GdkPixbuf
import os
import sys
import json
import datetime
import tempfile
import shutil
import struct
import math
import traceback

try:
    with open(_LOG, 'a') as _lf:
        _lf.write('[cookbook-assistant] GI imports OK\n')
except Exception:
    pass

SNAPSHOT_LAYER_NAME = '__assistant_original_snapshot__'
STEP_COLOR_COMPLETED = '#2e7d32'
STEP_COLOR_ACTIVE = '#1565c0'
STEP_COLOR_PENDING = '#888888'
COHESION_SAMPLE_SIZE = 12
COHESION_BRIGHTNESS_DELTA = 0.15
COHESION_CONTRAST_DELTA = 0.08
COHESION_SATURATION_DELTA = 0.11
WORKFLOW_LOG_FILENAME = 'image-workflow-assistant.log'
STEP_CAPABILITY_TOKENS = {
    'callable': '✔',
    'fallback-only': '⚠',
    'probe-failed': '⛔',
    'unavailable': '✖',
    'no-hook': '•',
}
MAX_RECENT_OPERATIONS = 6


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
# Workflow operation hooks
# ---------------------------------------------------------------------------
# All hooks share the signature:  hook(image, drawable, parent=None)
#
# hook_is_real = True  — opens a real input dialog and calls a GIMP API
# hook_is_real = False — shows manual instructions; GIMP 3.2 does not expose
#                        Colors-menu filters as callable PDB dialogs from a
#                        plugin process
# ---------------------------------------------------------------------------

def _step_recommendation_lines(state, step_key):
    if state is None or state.current_entry is None:
        return []
    rec = state.current_entry.get('recommendation_snapshot') or {}
    lines = []
    if step_key in ('levels', 'curves'):
        lines.extend(rec.get('levels_hints', []))
    elif step_key == 'brightness_contrast':
        bc = rec.get('brightness_contrast', {})
        if bc:
            lines.append(
                f'Suggested start: Brightness {bc.get("brightness", 0)}, '
                f'Contrast {bc.get("contrast", 0)}.'
            )
    elif step_key == 'hue_saturation':
        hs = rec.get('hue_saturation', {})
        if hs:
            lines.append(
                f'Suggested start: Saturation adjustment '
                f'{hs.get("saturation_adjust", 0)}.'
            )
        lines.extend(rec.get('hue_hints', []))
    elif step_key == 'sharpen':
        shp = rec.get('sharpen', {})
        if shp:
            lines.append(
                f'Suggested start: Radius {shp.get("radius", 0.5)}, '
                f'Amount {shp.get("amount", 0.5)}, '
                f'Threshold {shp.get("threshold", 0)}.'
            )
        lines.extend(shp.get('warnings', []))
    lines.extend(rec.get('cohesion_warnings', []))
    return [line for line in lines if line]


def _show_manual_fallback(
    parent,
    step_name,
    menu_path,
    detail_text,
    state=None,
    step_key=None,
):
    """Modal dialog guiding the operator to perform a step manually in GIMP."""
    recommendation_lines = _step_recommendation_lines(state, step_key)
    if recommendation_lines:
        detail_text += (
            '\n\nCalculated suggestions for this image:\n'
            + '\n'.join('  • ' + line for line in recommendation_lines)
        )
    if state is not None:
        _append_workflow_log(
            state.repo_root,
            'manual-fallback',
            details={
                'step_name': step_name,
                'step_key': step_key,
                'menu_path': menu_path,
                'image_path': (
                    state.current_entry.get('path') if state.current_entry else None
                ),
            },
        )
    dlg = Gtk.MessageDialog(
        transient_for=parent,
        modal=True,
        message_type=Gtk.MessageType.INFO,
        buttons=Gtk.ButtonsType.OK,
        text=step_name,
    )
    dlg.format_secondary_text(
        f'Open in GIMP:  {menu_path}\n\n'
        f'{detail_text}\n\n'
        'Perform the adjustment in the GIMP image window, then return\n'
        'here and click  Next Step →  to continue.'
    )
    dlg.run()
    dlg.destroy()


def _hook_no_image(parent, step_name):
    """Warning shown when a hook fires before any image has been loaded."""
    dlg = Gtk.MessageDialog(
        transient_for=parent,
        modal=True,
        message_type=Gtk.MessageType.WARNING,
        buttons=Gtk.ButtonsType.OK,
        text=f'{step_name} — No Image Open',
    )
    dlg.format_secondary_text(
        'No image is loaded in the assistant queue.\n\n'
        'Add PNG files to  assets/images-review-source/  and click ↺ Rescan,\n'
        'or confirm the image has opened in GIMP from Step 1.'
    )
    dlg.run()
    dlg.destroy()


# -- Manual fallback hooks (GIMP 3.2: Colors-menu dialogs not openable from plugin) --

def hook_crop(image, drawable, parent=None, state=None, image_path=None):
    """FALLBACK — Crop / canvas resize: manual GIMP instructions."""
    _show_manual_fallback(
        parent=parent,
        step_name='Crop / Padding / Borders',
        menu_path='Image → Canvas Size…   or   Image → Autocrop Image',
        detail_text=(
            'Options:\n'
            '  • Image → Canvas Size…       adjust canvas edges / offsets\n'
            '  • Image → Autocrop Image     trim empty/transparent borders\n'
            '  • Crop tool (Shift+C)        draw a crop rectangle manually\n\n'
            'Do NOT flatten the image if it has an alpha transparency channel.'
        ),
        state=state,
        step_key='crop',
    )


def hook_levels(image, drawable, parent=None, state=None, image_path=None):
    """FALLBACK — Levels: manual GIMP instructions."""
    _show_manual_fallback(
        parent=parent,
        step_name='Levels',
        menu_path='Colors → Levels…',
        detail_text=(
            'Set black point, white point, and midtone gamma.\n\n'
            'For AI sketch assets:\n'
            '  • Pull the Input black point slider right to remove\n'
            '    muddy grey midtones and increase ink contrast.\n'
            '  • Leave the alpha channel untouched.'
        ),
        state=state,
        step_key='levels',
    )


def hook_curves(image, drawable, parent=None, state=None, image_path=None):
    """FALLBACK — Curves: manual GIMP instructions."""
    _show_manual_fallback(
        parent=parent,
        step_name='Curves',
        menu_path='Colors → Curves…',
        detail_text=(
            'Fine-tune tonal response beyond what Levels provides.\n\n'
            'Tip: an S-curve adds snap to sketch ink lines without\n'
            'blowing white areas on transparency-backed assets.'
        ),
        state=state,
        step_key='curves',
    )


def hook_brightness_contrast(image, drawable, parent=None, state=None, image_path=None):
    """FALLBACK — Brightness/Contrast: manual GIMP instructions."""
    _show_manual_fallback(
        parent=parent,
        step_name='Brightness / Contrast',
        menu_path='Colors → Brightness-Contrast…',
        detail_text=(
            'Apply final brightness and contrast tweaks.\n\n'
            'Caution: watch for blown highlights on transparency-backed\n'
            'sketches.  Keep the alpha channel visually clean.'
        ),
        state=state,
        step_key='brightness_contrast',
    )


def hook_hue_saturation(image, drawable, parent=None, state=None, image_path=None):
    """FALLBACK — Hue-Saturation / Colorize: manual GIMP instructions."""
    _show_manual_fallback(
        parent=parent,
        step_name='Hue-Saturation / Colorize',
        menu_path='Colors → Hue-Saturation…   or   Colors → Colorize…',
        detail_text=(
            'Hue-Saturation: adjust hue, saturation, and lightness globally\n'
            'or per channel.\n\n'
            'Colorize: for sepia-toned monochrome sketches\n'
            '  Hue ≈ 25  ·  Saturation ≈ 40  ·  Lightness = 0'
        ),
        state=state,
        step_key='hue_saturation',
    )


# -- Real hooks (operator-confirmed dialogs + direct GI / PDB calls) ----------

def _do_gimp_scale(image, new_w, new_h):
    """Scale *image* to new_w×new_h using Cubic interpolation inside an undo group."""
    image.undo_group_start()
    try:
        pdb = Gimp.get_pdb()
        try:
            pdb.run_procedure('gimp-image-scale-full', [
                GObject.Value(Gimp.Image, image),
                GObject.Value(GObject.TYPE_INT, new_w),
                GObject.Value(GObject.TYPE_INT, new_h),
                GObject.Value(Gimp.InterpolationType,
                              Gimp.InterpolationType.CUBIC),
            ])
        except Exception:
            Gimp.context_set_interpolation(Gimp.InterpolationType.CUBIC)
            pdb = Gimp.get_pdb()
            pdb.run_procedure('gimp-image-scale', [
                GObject.Value(Gimp.Image, image),
                GObject.Value(GObject.TYPE_INT, new_w),
                GObject.Value(GObject.TYPE_INT, new_h),
            ])
        Gimp.displays_flush()
    finally:
        image.undo_group_end()


def hook_scale_image(image, drawable, parent=None, state=None, image_path=None):
    """REAL — Scale Image dialog with target-size guidance.

    If *state* and *image_path* are provided (injected by _on_launch_step),
    the dialog shows current/required/recommended print dimensions from
    reports/rendered-image-sizes.json and offers an 'Apply Recommended Resize'
    one-click button.

    No pixels change without explicit operator confirmation.
    Upscale is always warned.  Resize history is recorded in the manifest.
    """
    if image is None:
        _hook_no_image(parent, 'Scale Image')
        return

    cur_w = image.get_width()
    cur_h = image.get_height()

    target = None
    if state is not None and image_path is not None:
        target = state.get_target_size(image_path)

    APPLY_RECOMMENDED = 10

    dlg = Gtk.Dialog(
        title='Scale Image',
        transient_for=parent,
        modal=True,
    )
    if target and target.get('recommended_width'):
        dlg.add_button('Apply Recommended Resize', APPLY_RECOMMENDED)
    dlg.add_buttons('_Cancel', Gtk.ResponseType.CANCEL,
                    '_Scale', Gtk.ResponseType.OK)
    dlg.set_default_response(Gtk.ResponseType.OK)

    box = dlg.get_content_area()
    box.set_spacing(6)
    box.set_margin_top(12)
    box.set_margin_bottom(12)
    box.set_margin_start(16)
    box.set_margin_end(16)

    info = Gtk.Label(label=f'Current size: {cur_w} × {cur_h} px')
    info.set_xalign(0.0)
    box.pack_start(info, False, False, 0)

    if target:
        req_w = target.get('required_width')
        req_h = target.get('required_height')
        rec_w = target.get('recommended_width')
        rec_h = target.get('recommended_height')
        css_w = target.get('rendered_css_width')
        css_h = target.get('rendered_css_height')
        res_status = target.get('resize_status', '')
        multi = target.get('multiple_render_sizes', False)

        if css_w and css_h:
            lbl = Gtk.Label(
                label=f'Rendered in book: {css_w} × {css_h} CSS px'
                      f'  ({css_w / 96:.2f}" × {css_h / 96:.2f}")'
            )
            lbl.set_xalign(0.0)
            box.pack_start(lbl, False, False, 0)
        if req_w and req_h:
            lbl = Gtk.Label(
                label=f'Required (exact 300 PPI): {req_w} × {req_h} px'
            )
            lbl.set_xalign(0.0)
            box.pack_start(lbl, False, False, 0)
        if rec_w and rec_h:
            lbl = Gtk.Label(
                label=f'Recommended (+5% headroom): {rec_w} × {rec_h} px'
            )
            lbl.set_xalign(0.0)
            box.pack_start(lbl, False, False, 0)
        if res_status:
            lbl = Gtk.Label(label=f'Status: {res_status}')
            lbl.set_xalign(0.0)
            box.pack_start(lbl, False, False, 0)
        if multi:
            lbl = Gtk.Label(
                label='⚠ Image renders at multiple sizes — largest context used.'
            )
            lbl.set_xalign(0.0)
            lbl.set_line_wrap(True)
            box.pack_start(lbl, False, False, 0)
        if rec_w and cur_w < rec_w:
            lbl = Gtk.Label(
                label='⚠ Upscaling: source smaller than recommended — quality may degrade.'
            )
            lbl.set_xalign(0.0)
            lbl.set_line_wrap(True)
            box.pack_start(lbl, False, False, 0)
    else:
        no_data = Gtk.Label(
            label='No rendered-size data found.\n'
                  'Run: npm run capture:rendered-sizes && npm run merge:rendered-sizes'
        )
        no_data.set_xalign(0.0)
        no_data.set_line_wrap(True)
        box.pack_start(no_data, False, False, 0)

    box.pack_start(
        Gtk.Separator(orientation=Gtk.Orientation.HORIZONTAL), False, False, 4
    )
    interp_note = Gtk.Label(label='Interpolation: Cubic  ·  Placed in undo history')
    interp_note.set_xalign(0.0)
    box.pack_start(interp_note, False, False, 0)
    box.pack_start(
        Gtk.Separator(orientation=Gtk.Orientation.HORIZONTAL), False, False, 4
    )

    grid = Gtk.Grid(column_spacing=8, row_spacing=6)
    w_lbl = Gtk.Label(label='Target width (px):')
    w_lbl.set_xalign(1.0)
    grid.attach(w_lbl, 0, 0, 1, 1)
    w_spin = Gtk.SpinButton.new_with_range(1, 32000, 1)
    w_spin.set_value(cur_w)
    grid.attach(w_spin, 1, 0, 1, 1)
    h_lbl = Gtk.Label(label='Target height (px):')
    h_lbl.set_xalign(1.0)
    grid.attach(h_lbl, 0, 1, 1, 1)
    h_spin = Gtk.SpinButton.new_with_range(1, 32000, 1)
    h_spin.set_value(cur_h)
    grid.attach(h_spin, 1, 1, 1, 1)
    box.pack_start(grid, False, False, 0)
    box.show_all()

    resp  = dlg.run()
    new_w = int(w_spin.get_value())
    new_h = int(h_spin.get_value())
    dlg.destroy()

    if resp == Gtk.ResponseType.CANCEL:
        return

    action_label = 'manual'

    if resp == APPLY_RECOMMENDED and target:
        rec_w = target.get('recommended_width')
        rec_h = target.get('recommended_height')
        if rec_w and rec_h:
            is_upscale = (cur_w < rec_w or cur_h < rec_h)
            confirm_text = (
                f'Resize from {cur_w}×{cur_h} px  →  {rec_w}×{rec_h} px?'
            )
            if is_upscale:
                confirm_text += (
                    '\n\n⚠ This is an UPSCALE.  Quality may degrade.  '
                    'Proceed only if no higher-resolution source is available.'
                )
            confirm_dlg = Gtk.MessageDialog(
                transient_for=parent,
                modal=True,
                message_type=Gtk.MessageType.QUESTION,
                buttons=Gtk.ButtonsType.OK_CANCEL,
                text=confirm_text,
            )
            confirm_dlg.set_title('Confirm Recommended Resize')
            confirm_resp = confirm_dlg.run()
            confirm_dlg.destroy()
            if confirm_resp != Gtk.ResponseType.OK:
                return
            new_w = rec_w
            new_h = rec_h
            action_label = 'applied_recommended'

    resize_result = 'error'
    resize_error = None
    try:
        _do_gimp_scale(image, new_w, new_h)
        resize_result = 'done'
    except Exception as exc:
        resize_error = exc
        Gimp.message(f'Scale Image failed: {exc}')

    if state is not None and image_path is not None:
        entry = state.current_entry
        if entry is not None:
            entry['last_resize_action'] = action_label
            entry['last_resize_result'] = resize_result
            entry['resize_before_w']    = cur_w
            entry['resize_before_h']    = cur_h
            entry['resize_after_w']     = new_w if resize_result == 'done' else cur_w
            entry['resize_after_h']     = new_h if resize_result == 'done' else cur_h
            entry['last_resize_at']     = _now_iso()
            state.save_manifest()
    if resize_error is not None:
        raise RuntimeError(f'Scale Image failed: {resize_error}')

def hook_set_300_ppi(image, drawable, parent=None, state=None, image_path=None):
    """REAL \u2014 Set 300 PPI: confirmation dialog \u2192 image.set_resolution().

    Metadata-only \u2014 no pixel resampling occurs.  Fully undoable.
    """
    if image is None:
        _hook_no_image(parent, 'Set 300 PPI Metadata')
        return

    try:
        xres, yres = image.get_resolution()
    except Exception:
        xres = yres = 0.0

    dlg = Gtk.MessageDialog(
        transient_for=parent,
        modal=True,
        message_type=Gtk.MessageType.QUESTION,
        buttons=Gtk.ButtonsType.OK_CANCEL,
        text='Set 300 PPI Resolution Metadata',
    )
    dlg.format_secondary_text(
        f'Current resolution : {xres:.0f} \u00d7 {yres:.0f} PPI\n'
        f'Will set to        : 300 \u00d7 300 PPI\n\n'
        'Metadata only \u2014 no pixels will be resampled.\n'
        'The operation is placed in the undo history.'
    )
    resp = dlg.run()
    dlg.destroy()

    if resp != Gtk.ResponseType.OK:
        return

    try:
        image.set_resolution(300.0, 300.0)
        Gimp.displays_flush()
    except Exception as exc:
        Gimp.message(f'Set resolution failed: {exc}')
        raise RuntimeError(f'Set 300 PPI metadata failed: {exc}')


def hook_unsharp_mask(image, drawable, parent=None, state=None, image_path=None):
    """REAL \u2014 Unsharp Mask: parameter dialog \u2192 DrawableFilter (GIMP 3 native).

    Primary:  gegl:unsharp-mask via Gimp.DrawableFilter.
    Fallback: plug-in-unsharp-mask via PDB (GIMP 2 legacy, still present in 3.x).
    Applied inside an undo group.  No pixels change without confirmation.
    """
    if image is None:
        _hook_no_image(parent, 'Unsharp Mask')
        return
    if drawable is None:
        _show_manual_fallback(
            parent=parent,
            step_name='Sharpen / Unsharp Mask',
            menu_path='Filters → Enhance → Unsharp Mask…',
            detail_text=(
                'No active drawable/layer is selected.\n'
                'Select the target layer manually, then run Unsharp Mask.'
            ),
            state=state,
            step_key='sharpen',
        )
        return

    dlg = Gtk.Dialog(
        title='Unsharp Mask',
        transient_for=parent,
        modal=True,
    )
    dlg.add_buttons('_Cancel', Gtk.ResponseType.CANCEL,
                    '_Apply', Gtk.ResponseType.OK)
    dlg.set_default_response(Gtk.ResponseType.OK)

    box = dlg.get_content_area()
    box.set_spacing(8)
    box.set_margin_top(12)
    box.set_margin_bottom(12)
    box.set_margin_start(16)
    box.set_margin_end(16)

    suggested = None
    if state is not None:
        entry = state.current_entry
        rec = entry.get('recommendation_snapshot') if entry else None
        if rec:
            suggested = rec.get('sharpen')

    default_radius = 0.5
    default_amount = 0.50
    default_threshold = 0
    suggestion_lines = []
    if suggested:
        default_radius = suggested.get('radius', default_radius)
        default_amount = suggested.get('amount', default_amount)
        default_threshold = suggested.get('threshold', default_threshold)
        suggestion_lines.append(
            f'Recommended start: Radius {default_radius:.2f}  \u00b7  '
            f'Amount {default_amount:.2f}  \u00b7  Threshold {default_threshold}'
        )
        for warn in suggested.get('warnings', []):
            suggestion_lines.append('\u26a0 ' + warn)

    tip = Gtk.Label(
        label=(
            '\n'.join(suggestion_lines)
            if suggestion_lines
            else 'AI sketch defaults: Radius 0.5  \u00b7  Amount 0.50  \u00b7  Threshold 0'
        )
    )
    tip.set_xalign(0.0)
    tip.set_line_wrap(True)
    box.pack_start(tip, False, False, 0)
    box.pack_start(
        Gtk.Separator(orientation=Gtk.Orientation.HORIZONTAL), False, False, 4
    )

    grid = Gtk.Grid(column_spacing=8, row_spacing=6)

    r_lbl = Gtk.Label(label='Radius (std-dev):')
    r_lbl.set_xalign(1.0)
    grid.attach(r_lbl, 0, 0, 1, 1)
    r_spin = Gtk.SpinButton.new_with_range(0.1, 10.0, 0.1)
    r_spin.set_value(default_radius)
    r_spin.set_digits(1)
    grid.attach(r_spin, 1, 0, 1, 1)

    a_lbl = Gtk.Label(label='Amount (scale):')
    a_lbl.set_xalign(1.0)
    grid.attach(a_lbl, 0, 1, 1, 1)
    a_spin = Gtk.SpinButton.new_with_range(0.0, 5.0, 0.05)
    a_spin.set_value(default_amount)
    a_spin.set_digits(2)
    grid.attach(a_spin, 1, 1, 1, 1)

    t_lbl = Gtk.Label(label='Threshold (0\u2013255):')
    t_lbl.set_xalign(1.0)
    grid.attach(t_lbl, 0, 2, 1, 1)
    t_spin = Gtk.SpinButton.new_with_range(0, 255, 1)
    t_spin.set_value(default_threshold)
    grid.attach(t_spin, 1, 2, 1, 1)

    box.pack_start(grid, False, False, 0)
    box.show_all()

    resp      = dlg.run()
    radius    = r_spin.get_value()
    amount    = a_spin.get_value()
    threshold = int(t_spin.get_value())
    dlg.destroy()

    if resp != Gtk.ResponseType.OK:
        return

    drawable, _drawable_info = _resolve_active_drawable(image)
    if drawable is None:
        _show_manual_fallback(
            parent=parent,
            step_name='Sharpen / Unsharp Mask',
            menu_path='Filters → Enhance → Unsharp Mask…',
            detail_text=(
                'The assistant could not resolve an active drawable in GIMP 3.x.\n'
                'Open the image layer stack, select the target layer manually,\n'
                'then run Unsharp Mask from the menu path above.'
            ),
            state=state,
            step_key='sharpen',
        )
        return
    err1 = err2 = None
    try:
        image.undo_group_start()
        # GIMP 3 native: GEGL DrawableFilter
        usm = Gimp.DrawableFilter.new(drawable, 'gegl:unsharp-mask', '')
        cfg = usm.get_config()
        cfg.set_property('std-dev',   radius)
        cfg.set_property('scale',     amount)
        cfg.set_property('threshold', threshold / 255.0)
        drawable.merge_filter(usm)
        Gimp.displays_flush()
    except Exception as exc:
        err1 = exc
        try:
            # Legacy PDB fallback
            Gimp.get_pdb().run_procedure('plug-in-unsharp-mask', [
                GObject.Value(Gimp.RunMode,        Gimp.RunMode.NONINTERACTIVE),
                GObject.Value(Gimp.Image,          image),
                GObject.Value(Gimp.Drawable,       drawable),
                GObject.Value(GObject.TYPE_DOUBLE, radius),
                GObject.Value(GObject.TYPE_DOUBLE, amount),
                GObject.Value(GObject.TYPE_INT,    threshold),
            ])
            Gimp.displays_flush()
        except Exception as exc2:
            err2 = exc2
    finally:
        try:
            image.undo_group_end()
        except Exception:
            pass

    if err1 and err2:
        Gimp.message(
            f'Unsharp Mask could not be applied.\n'
            f'DrawableFilter error: {err1}\n'
            f'PDB fallback error: {err2}'
        )
        raise RuntimeError(
            'Unsharp Mask failed via DrawableFilter and PDB fallback.\n'
            f'DrawableFilter error: {err1}\nPDB fallback error: {err2}'
        )


def hook_export_png(image, drawable, parent=None, state=None, image_path=None):
    """Placeholder — export is dispatched to AssistantDialog._on_export_png().

    This stub keeps ``hook_is_real=True`` active so the Launch button is
    enabled for step 10.  ``_on_launch_step`` special-cases ``key=='export'``
    and calls the full dialog method instead of invoking this function.
    """
    pass  # real dispatch: AssistantDialog._on_launch_step → _on_export_png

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

    def __init__(self, key, label, description, launch_hook=None, hook_is_real=False):
        self.key = key
        self.label = label
        self.description = description
        self.launch_hook = launch_hook
        self.hook_is_real = hook_is_real  # True = real op dialog; False = manual fallback


def _build_workflow_steps():
    """Return the canonical ordered list of per-image workflow steps.

    This is the single source of truth for step ordering and hook wiring.
    """
    return [
        WorkflowStep(
            key='open',
            label='1. Open Image',
            description=(
                'The assistant opens images from the queue automatically.\n\n'
                'Verify the image loaded correctly, the canvas dimensions look\n'
                'reasonable, and transparency regions appear as expected.\n\n'
                'If no image appears in GIMP, click \u21ba Rescan to refresh the\n'
                'queue and confirm the source folder contains PNG files.'
            ),
            # No launch hook — image loading is automatic via the queue.
        ),

        WorkflowStep(
            key='crop',
            label='2. Crop / Padding / Borders',
            description=(
                'Inspect image edges for unwanted borders, excessive padding,\n'
                'or ragged transparency margins.  Crop or canvas-resize as needed.\n\n'
                'Options in GIMP:\n'
                '  Image \u2192 Canvas Size\u2026       adjust canvas edges / offsets\n'
                '  Image \u2192 Autocrop Image     trim empty/transparent borders\n'
                '  Crop tool (Shift+C)        draw a crop rectangle manually\n\n'
                'Click \u25b6 Instructions for step-by-step guidance.'
            ),
            launch_hook=hook_crop,
            hook_is_real=False,
        ),

        WorkflowStep(
            key='levels',
            label='3. Levels',
            description=(
                'Adjust tonal range with Levels.\n\n'
                'Colors \u2192 Levels\u2026\n\n'
                'For AI sketch assets: pull the Input black point slider right\n'
                'to remove muddy grey midtones and increase ink contrast.\n\n'
                'Click \u25b6 Instructions for the exact menu path and tips.'
            ),
            launch_hook=hook_levels,
            hook_is_real=False,
        ),

        WorkflowStep(
            key='curves',
            label='4. Curves',
            description=(
                'Fine-tune tonal response with Curves when Levels alone is\n'
                'insufficient.  Focus on ink density and highlight rolloff.\n\n'
                'Colors \u2192 Curves\u2026\n\n'
                'Tip: an S-curve adds snap to sketch lines without blowing\n'
                'white areas on transparency-backed sketches.\n\n'
                'Click \u25b6 Instructions for the exact menu path and tips.'
            ),
            launch_hook=hook_curves,
            hook_is_real=False,
        ),

        WorkflowStep(
            key='brightness_contrast',
            label='5. Brightness / Contrast',
            description=(
                'Apply final brightness and contrast adjustments.\n\n'
                'Colors \u2192 Brightness-Contrast\u2026\n\n'
                'Caution: watch for blown highlights on transparency-backed\n'
                'sketches.  Keep the alpha channel visually clean.\n\n'
                'Click \u25b6 Instructions for the exact menu path.'
            ),
            launch_hook=hook_brightness_contrast,
            hook_is_real=False,
        ),

        WorkflowStep(
            key='hue_saturation',
            label='6. Hue-Saturation / Colorize',
            description=(
                'Adjust hue, saturation, and lightness \u2014 or apply Colorize\n'
                'for tinted monochrome sketches.\n\n'
                'Colors \u2192 Hue-Saturation\u2026\n'
                'Colors \u2192 Colorize\u2026\n\n'
                'Tip: for sepia-toned sketch assets, use Colorize:\n'
                '  Hue \u2248 25  \u00b7  Saturation \u2248 40  \u00b7  Lightness = 0\n\n'
                'Click \u25b6 Instructions for the exact menu paths.'
            ),
            launch_hook=hook_hue_saturation,
            hook_is_real=False,
        ),

        WorkflowStep(
            key='scale',
            label='7. Scale Image',
            description=(
                'Scale to the target print dimensions for this image slot.\n\n'
                'Resolution: 300 PPI  \u00b7  Interpolation: Cubic\n\n'
                'To find the target size: check page-map.json or the cookbook\n'
                'layout for the CSS pixel dimensions, then multiply by 300\u00f796\n'
                'to convert to 300 PPI print pixels.\n\n'
                'Click \u25b6 Launch to open the Scale dialog and apply.'
            ),
            launch_hook=hook_scale_image,
            hook_is_real=True,
        ),

        WorkflowStep(
            key='ppi_metadata',
            label='8. Set 300 PPI Metadata',
            description=(
                'Set the image resolution metadata to 300 PPI for correct\n'
                'physical sizing in the print pipeline.\n\n'
                'This changes metadata only \u2014 no pixels are resampled.\n'
                'The operation is fully undoable.\n\n'
                'Click \u25b6 Launch to apply 300 PPI automatically.'
            ),
            launch_hook=hook_set_300_ppi,
            hook_is_real=True,
        ),

        WorkflowStep(
            key='sharpen',
            label='9. Sharpen / Unsharp Mask',
            description=(
                'Apply sharpening after scaling to recover edge detail lost\n'
                'during resampling.\n\n'
                'Typical values for AI sketch assets:\n'
                '  Radius: 0.5  \u00b7  Amount: 0.50  \u00b7  Threshold: 0\n\n'
                'Avoid over-sharpening thin ink lines on transparent backgrounds.\n\n'
                'Click \u25b6 Launch to open the Unsharp Mask parameter dialog.'
            ),
            launch_hook=hook_unsharp_mask,
            hook_is_real=True,
        ),

        WorkflowStep(
            key='export',
            label='10. Export PNG',
            description=(
                'Export the reviewed image to assets/images-optimized/.\n\n'
                'Preserves alpha/transparency and relative subfolder path.\n'
                'Example:\n'
                '  images-review-source/recipes/foo.png\n'
                '  \u2192 images-optimized/recipes/foo.png\n\n'
                'After export:\n'
                '  \u2022 Output verified (size + dimensions recorded)\n'
                '  \u2022 Review-source copy deleted to conserve storage\n'
                '  \u2022 Next pending image opened automatically\n\n'
                'Click \u25b6 Launch or the Export PNG button in the toolbar.'
            ),
            launch_hook=hook_export_png,
            hook_is_real=True,
        ),

        WorkflowStep(
            key='done',
            label='11. Mark Done & Open Next',
            description=(
                'Mark this image as complete and load the next pending image.\n\n'
                'Click "\u2713 Mark Done" below.\n\n'
                'The assistant will:\n'
                '  1. Record this image as done in the queue\n'
                '  2. Advance to the next pending image\n'
                '  3. Open it in GIMP automatically\n'
                '  4. Reset the workflow steps to Step 1\n\n'
                'Manifest persistence (saving progress across GIMP restarts)\n'
                'will be wired in a future pass.'
            ),
            # No launch hook — completion is handled by the Mark Done button.
        ),
    ]
# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------

def _now_iso():
    """Return the current UTC time as an ISO-8601 string."""
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def _append_workflow_log(repo_root, event, details=None, traceback_text=None):
    """Append a structured diagnostics line to reports/image-workflow-assistant.log."""
    if not repo_root:
        return
    log_dir = os.path.join(repo_root, 'reports')
    log_path = os.path.join(log_dir, WORKFLOW_LOG_FILENAME)
    payload = {
        'timestamp': _now_iso(),
        'event': event,
    }
    if details is not None:
        payload['details'] = details
    if traceback_text:
        payload['traceback'] = traceback_text
    try:
        os.makedirs(log_dir, exist_ok=True)
        with open(log_path, 'a', encoding='utf-8') as fh:
            fh.write(json.dumps(payload, ensure_ascii=False))
            fh.write('\n')
    except Exception:
        pass


def _resolve_active_drawable(image):
    """Resolve the active drawable using GIMP 3 GI methods with fallbacks."""
    result = {
        'method': None,
        'candidate_count': 0,
        'errors': [],
    }
    if image is None:
        result['errors'].append('no image')
        return None, result

    def _as_list(candidate):
        if candidate is None:
            return []
        try:
            return list(candidate)
        except Exception:
            return [candidate]

    strategies = (
        ('get_selected_drawables', lambda img: img.get_selected_drawables()),
        ('get_selected_layers', lambda img: img.get_selected_layers()),
        ('get_active_layer', lambda img: img.get_active_layer()),
        ('get_layers', lambda img: img.get_layers()),
    )
    for method_name, loader in strategies:
        if not hasattr(image, method_name):
            continue
        try:
            candidates = _as_list(loader(image))
            candidates = [c for c in candidates if c is not None]
            result['candidate_count'] = len(candidates)
            if candidates:
                result['method'] = method_name
                return candidates[0], result
        except Exception as exc:
            result['errors'].append(f'{method_name}: {exc}')

    result['errors'].append('no drawable/layer candidates found')
    return None, result


def _read_png_metadata(path):
    """Read PNG width/height/alpha info without loading into GIMP."""
    try:
        with open(path, 'rb') as fh:
            sig = fh.read(8)
            if sig != b'\x89PNG\r\n\x1a\n':
                return None, None, None
            fh.read(4)   # IHDR chunk length
            fh.read(4)   # chunk type 'IHDR'
            w, h = struct.unpack('>II', fh.read(8))
            bit_depth = fh.read(1)
            color_type = fh.read(1)
            if len(bit_depth) != 1 or len(color_type) != 1:
                return w, h, None
            # PNG color types: 0=gray, 2=rgb, 3=indexed, 4=gray+alpha, 6=rgba.
            color_type_value = color_type[0]
            if color_type_value not in (0, 2, 3, 4, 6):
                return w, h, None
            has_alpha = color_type_value in (4, 6)
            return w, h, has_alpha
    except Exception:
        return None, None, None


def _read_png_dims(path):
    w, h, _ = _read_png_metadata(path)
    return w, h


def _clamp(value, lo, hi):
    return max(lo, min(hi, value))


def _safe_float(value, digits=3):
    try:
        return round(float(value), digits)
    except Exception:
        return None


def _normalize_image_path(path):
    return (path or '').replace('\\', '/').lower()


def _compute_pixbuf_stats(path, sample_size=128):
    """Compute lightweight image stats from a downscaled pixbuf."""
    try:
        pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(
            path, sample_size, sample_size, True
        )
    except Exception:
        return None

    width = pixbuf.get_width()
    height = pixbuf.get_height()
    channels = pixbuf.get_n_channels()
    rowstride = pixbuf.get_rowstride()
    has_alpha = pixbuf.get_has_alpha()
    pixels = pixbuf.get_pixels()

    if not pixels or width <= 0 or height <= 0:
        return None

    lum_values = []
    sat_values = []
    alpha_values = []
    gray_delta_sum = 0.0
    edge_sum = 0.0
    edge_count = 0
    luma_rows = [[0.0] * width for _ in range(height)]

    for y in range(height):
        base = y * rowstride
        for x in range(width):
            i = base + (x * channels)
            r = pixels[i] / 255.0
            g = pixels[i + 1] / 255.0
            b = pixels[i + 2] / 255.0
            a = (pixels[i + 3] / 255.0) if has_alpha and channels >= 4 else 1.0

            lum = (0.2126 * r + 0.7152 * g + 0.0722 * b)
            cmax = max(r, g, b)
            cmin = min(r, g, b)
            sat = 0.0 if cmax == 0 else (cmax - cmin) / cmax

            lum_values.append(lum)
            sat_values.append(sat)
            alpha_values.append(a)
            gray_delta_sum += abs(r - g) + abs(g - b) + abs(r - b)
            luma_rows[y][x] = lum

    for y in range(height):
        for x in range(width):
            v = luma_rows[y][x]
            if x > 0:
                edge_sum += abs(v - luma_rows[y][x - 1])
                edge_count += 1
            if y > 0:
                edge_sum += abs(v - luma_rows[y - 1][x])
                edge_count += 1

    n = len(lum_values)
    if n == 0:
        return None

    lum_mean = sum(lum_values) / n
    sat_mean = sum(sat_values) / n
    alpha_mean = sum(alpha_values) / n
    var = sum((v - lum_mean) ** 2 for v in lum_values) / n
    lum_std = math.sqrt(var)
    gray_score = _clamp((gray_delta_sum / (n * 3.0)) * 1.5, 0.0, 1.0)
    edge_detail = _clamp((edge_sum / edge_count) if edge_count else 0.0, 0.0, 1.0)
    alpha_coverage = _clamp(
        sum(1 for a in alpha_values if a > 0.01) / n, 0.0, 1.0
    )

    return {
        'sample_width': width,
        'sample_height': height,
        'brightness': _safe_float(lum_mean),
        'contrast': _safe_float(lum_std),
        'saturation': _safe_float(sat_mean),
        'alpha_mean': _safe_float(alpha_mean),
        'alpha_coverage': _safe_float(alpha_coverage),
        'edge_detail': _safe_float(edge_detail),
        'grayscale_score': _safe_float(gray_score),
        'is_grayscale_like': bool(gray_score < 0.08 and sat_mean < 0.12),
    }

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
    STATUS_ERROR     = 'error'
    STATUS_MISSING   = 'missing'
    STATUS_EXPORTING = 'exporting'  # crash-recovery sentinel

    MANIFEST_VERSION = 1

    def __init__(self, source_dir, repo_root=None):
        self.source_dir = source_dir
        self.repo_root  = repo_root
        self.workflow_steps = _build_workflow_steps()
        self._queue = []        # list of rich entry dicts (see _make_entry)
        self._queue_index = 0   # current position in queue
        self._step_index = 0    # current workflow step index
        self._manifest_path = (
            os.path.join(repo_root, 'reports', 'image-review-manifest.json')
            if repo_root else None
        )
        self._manifest_created = _now_iso()
        self._scan()
        self.enrich_source_metadata(log_event='initial-scan')

    # -- Queue management ---------------------------------------------------

    @staticmethod
    def _make_entry(path, status=None):
        """Return a fresh, fully-populated queue entry for *path*."""
        return {
            'path':          path,
            'status':        status or AssistantState.STATUS_PENDING,
            'step_index':    0,
            'last_opened':   None,
            'last_updated':  None,
            'notes':         [],
            'source_width':  None,
            'source_height': None,
            'source_file_size': None,
            'source_has_alpha': None,
            'output_path':   None,
            'export_status': None,
            'exported_at':   None,
            'output_size':   None,
            'output_width':  None,
            'output_height': None,
            'cleanup_done':  False,
            'cleanup_at':    None,
            # --- Rendered-size / resize target fields ---
            'rendered_css_width':    None,
            'rendered_css_height':   None,
            'required_width':        None,
            'required_height':       None,
            'recommended_width':     None,
            'recommended_height':    None,
            'resize_status':         None,
            # --- Operator resize history ---
            'last_resize_action':    None,
            'last_resize_result':    None,
            'resize_before_w':       None,
            'resize_before_h':       None,
            'resize_after_w':        None,
            'resize_after_h':        None,
            'last_resize_at':        None,
            # --- Crash recovery ---
            'recovered_at':          None,
            'recovery_note':         None,
            # --- Analysis / recommendation snapshot ---
            'analysis_brightness':   None,
            'analysis_contrast':     None,
            'analysis_saturation':   None,
            'analysis_alpha_coverage': None,
            'analysis_edge_detail':  None,
            'analysis_grayscale_like': None,
            'analysis_at':           None,
            'analysis_snapshot':     None,
            'recommendation_snapshot': None,
            'cohesion_warnings':     [],
        }

    def _rel(self, abs_path):
        """Return *abs_path* relative to repo_root, or abs_path itself."""
        if self.repo_root and abs_path.startswith(self.repo_root):
            return os.path.relpath(abs_path, self.repo_root)
        return abs_path

    def _scan(self):
        """Recursively scan source_dir for PNG files and populate the queue."""
        self._queue = []
        if not os.path.isdir(self.source_dir):
            return
        for root, dirs, files in os.walk(self.source_dir):
            dirs.sort()
            for fname in sorted(files):
                if fname.lower().endswith('.png'):
                    self._queue.append(
                        self._make_entry(os.path.join(root, fname))
                    )

    def enrich_source_metadata(self, log_event='manifest-enrichment'):
        """Populate source dimensions/filesize for all readable source PNGs."""
        summary = {
            'total_entries': len(self._queue),
            'readable_pngs': 0,
            'updated_dimensions': 0,
            'updated_file_sizes': 0,
            'updated_alpha_flags': 0,
            'unreadable_pngs': 0,
        }
        for entry in self._queue:
            path = entry.get('path')
            if not path or not os.path.isfile(path):
                continue
            if not path.lower().endswith('.png'):
                continue
            summary['readable_pngs'] += 1
            w, h, has_alpha = _read_png_metadata(path)
            if w and h:
                if entry.get('source_width') != w or entry.get('source_height') != h:
                    summary['updated_dimensions'] += 1
                entry['source_width'] = w
                entry['source_height'] = h
            else:
                summary['unreadable_pngs'] += 1
            if has_alpha is not None:
                if entry.get('source_has_alpha') != has_alpha:
                    summary['updated_alpha_flags'] += 1
                entry['source_has_alpha'] = bool(has_alpha)
            try:
                size = os.path.getsize(path)
                if entry.get('source_file_size') != size:
                    summary['updated_file_sizes'] += 1
                entry['source_file_size'] = size
            except Exception:
                pass
        _append_workflow_log(
            self.repo_root,
            log_event,
            details={
                'source_dir': self._rel(self.source_dir),
                **summary,
            },
        )
        return summary

    def rescan(self):
        """Re-scan source dir, preserving existing entry data by path."""
        old_entries = {e['path']: e for e in self._queue}
        self._scan()
        for entry in self._queue:
            if entry['path'] in old_entries:
                saved = old_entries[entry['path']]
                for key in ('status', 'step_index', 'last_opened',
                            'last_updated', 'notes', 'source_width',
                            'source_height', 'source_file_size', 'source_has_alpha',
                            'output_path',
                            'export_status', 'exported_at', 'output_size',
                            'output_width', 'output_height',
                            'cleanup_done', 'cleanup_at',
                            'rendered_css_width', 'rendered_css_height',
                            'required_width', 'required_height',
                            'recommended_width', 'recommended_height',
                            'resize_status', 'last_resize_action',
                            'last_resize_result', 'resize_before_w',
                            'resize_before_h', 'resize_after_w',
                             'resize_after_h', 'last_resize_at',
                            'recovered_at', 'recovery_note',
                            'analysis_brightness', 'analysis_contrast',
                            'analysis_saturation', 'analysis_alpha_coverage',
                            'analysis_edge_detail', 'analysis_grayscale_like',
                            'analysis_at', 'analysis_snapshot',
                            'recommendation_snapshot', 'cohesion_warnings'):
                    if key in saved:
                        entry[key] = saved[key]
        # Re-append entries for files that disappeared since last scan
        current = {e['path'] for e in self._queue}
        for saved_path, saved in old_entries.items():
            if saved_path not in current:
                missing = dict(saved)
                missing['status'] = self.STATUS_MISSING
                self._queue.append(missing)
        self.enrich_source_metadata(log_event='rescan-enrichment')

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

    @property
    def revisit_count(self):
        return sum(1 for e in self._queue if e['status'] == self.STATUS_REVISIT)

    @property
    def error_count(self):
        return sum(1 for e in self._queue if e['status'] == self.STATUS_ERROR)

    @property
    def processed_count(self):
        return sum(
            1 for e in self._queue
            if e['status'] in (
                self.STATUS_DONE,
                self.STATUS_SKIPPED,
                self.STATUS_REVISIT,
                self.STATUS_ERROR,
                self.STATUS_MISSING,
            )
        )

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

    def _find_next_index_by_status(self, status, start_index=None, wrap=False):
        if not self._queue:
            return None
        if start_index is None:
            start_index = self._queue_index
        for i in range(start_index + 1, len(self._queue)):
            if self._queue[i]['status'] == status:
                return i
        if wrap:
            for i in range(0, start_index + 1):
                if self._queue[i]['status'] == status:
                    return i
        return None

    def open_next_revisit(self, wrap=True):
        idx = self._find_next_index_by_status(self.STATUS_REVISIT, wrap=wrap)
        if idx is None:
            return False
        self._queue_index = idx
        self._step_index = 0
        return True

    def open_first_revisit(self):
        for i, entry in enumerate(self._queue):
            if entry['status'] == self.STATUS_REVISIT:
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
    def current_entry(self):
        """The manifest dict for the currently active image, or None."""
        if 0 <= self._queue_index < len(self._queue):
            return self._queue[self._queue_index]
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

    # -- Manifest persistence ------------------------------------------------

    def sync_step_to_entry(self):
        """Copy the current step index into the active queue entry."""
        entry = self.current_image_entry()
        if entry is not None:
            entry['step_index'] = self._step_index
            entry['last_updated'] = _now_iso()

    def save_manifest(self):
        """Atomically persist queue state to the manifest JSON.

        Uses write-to-temp + os.replace() so a crash during save cannot
        leave a half-written manifest.  Safe to call after every action.
        """
        if not self._manifest_path:
            return

        self.sync_step_to_entry()
        now = _now_iso()
        current_entry = self.current_image_entry()

        manifest = {
            'schema_version':     self.MANIFEST_VERSION,
            'generated':          self._manifest_created,
            'updated':            now,
            'source_folder':      self._rel(self.source_dir),
            'output_folder':      'assets/images-optimized',
            'current_image_path': current_entry['path'] if current_entry else None,
            'current_step_index': self._step_index,
            'images': [
                {
                    'path':          e['path'],
                    'rel_path':      self._rel(e['path']),
                    'status':        e['status'],
                    'step_index':    e.get('step_index', 0),
                    'last_opened':   e.get('last_opened'),
                    'last_updated':  e.get('last_updated'),
                    'notes':         e.get('notes', []),
                     'source_width':  e.get('source_width'),
                     'source_height': e.get('source_height'),
                     'source_file_size': e.get('source_file_size'),
                     'source_has_alpha': e.get('source_has_alpha'),
                     'output_path':   e.get('output_path'),
                    'export_status': e.get('export_status'),
                    'exported_at':   e.get('exported_at'),
                    'output_size':   e.get('output_size'),
                    'output_width':  e.get('output_width'),
                    'output_height': e.get('output_height'),
                    'cleanup_done':  e.get('cleanup_done', False),
                    'cleanup_at':    e.get('cleanup_at'),
                    'recovered_at':  e.get('recovered_at'),
                    'recovery_note': e.get('recovery_note'),
                    'analysis_brightness': e.get('analysis_brightness'),
                    'analysis_contrast': e.get('analysis_contrast'),
                    'analysis_saturation': e.get('analysis_saturation'),
                    'analysis_alpha_coverage': e.get('analysis_alpha_coverage'),
                    'analysis_edge_detail': e.get('analysis_edge_detail'),
                    'analysis_grayscale_like': e.get('analysis_grayscale_like'),
                    'analysis_at': e.get('analysis_at'),
                    'analysis_snapshot': e.get('analysis_snapshot'),
                    'recommendation_snapshot': e.get('recommendation_snapshot'),
                    'cohesion_warnings': e.get('cohesion_warnings', []),
                }
                for e in self._queue
            ],
        }

        manifest_dir = os.path.dirname(self._manifest_path)
        try:
            os.makedirs(manifest_dir, exist_ok=True)
            fd, tmp_path = tempfile.mkstemp(
                dir=manifest_dir, suffix='.tmp',
                prefix='image-review-manifest-'
            )
            try:
                with os.fdopen(fd, 'w', encoding='utf-8') as fh:
                    json.dump(manifest, fh, indent=2)
                    fh.write('\n')
                    fh.flush()
                    os.fsync(fh.fileno())
                os.replace(tmp_path, self._manifest_path)
            except Exception:
                try:
                    os.unlink(tmp_path)
                except Exception:
                    pass
                raise
        except Exception as exc:
            try:
                with open(_LOG, 'a') as lf:
                    lf.write(
                        '[cookbook-assistant] save_manifest FAILED: '
                        + str(exc) + '\n'
                    )
            except Exception:
                pass

    def load_manifest(self):
        """Restore persisted queue state from the manifest JSON.

        Merge strategy:
        - Images on disk AND in manifest: restore all saved fields.
        - Images on disk but NOT in manifest: keep as pending (new).
        - Images in manifest but NOT on disk: append as missing.
        - Restore current_image_path and step index.

        Malformed manifests are backed up and ignored so the assistant
        remains usable even after a corrupt write.
        """
        if not self._manifest_path or not os.path.isfile(self._manifest_path):
            return

        try:
            with open(self._manifest_path, encoding='utf-8') as fh:
                data = json.load(fh)
        except Exception as exc:
            backup = self._manifest_path + '.bak'
            try:
                shutil.copy2(self._manifest_path, backup)
            except Exception:
                pass
            try:
                with open(_LOG, 'a') as lf:
                    lf.write(
                        '[cookbook-assistant] load_manifest: malformed, '
                        'backed up to ' + backup + ': ' + str(exc) + '\n'
                    )
            except Exception:
                pass
            return

        if not isinstance(data, dict):
            return

        if 'generated' in data:
            self._manifest_created = data['generated']

        saved_images = {}
        for img in data.get('images', []):
            if isinstance(img, dict) and 'path' in img:
                saved_images[img['path']] = img

        current_paths = {e['path'] for e in self._queue}

        # Restore fields for images already in the scanned queue
        for entry in self._queue:
            saved = saved_images.get(entry['path'])
            if saved:
                for key in ('status', 'step_index', 'last_opened',
                            'last_updated', 'notes', 'source_width',
                            'source_height', 'source_file_size', 'source_has_alpha',
                            'output_path',
                            'export_status', 'exported_at', 'output_size',
                            'output_width', 'output_height',
                            'cleanup_done', 'cleanup_at',
                            'rendered_css_width', 'rendered_css_height',
                            'required_width', 'required_height',
                            'recommended_width', 'recommended_height',
                            'resize_status', 'last_resize_action',
                            'last_resize_result', 'resize_before_w',
                            'resize_before_h', 'resize_after_w',
                            'resize_after_h', 'last_resize_at',
                            'recovered_at', 'recovery_note',
                            'analysis_brightness', 'analysis_contrast',
                            'analysis_saturation', 'analysis_alpha_coverage',
                            'analysis_edge_detail', 'analysis_grayscale_like',
                            'analysis_at', 'analysis_snapshot',
                            'recommendation_snapshot', 'cohesion_warnings'):
                    if key in saved:
                        entry[key] = saved[key]

        # Append entries for images in the manifest that are now missing on disk
        for saved_path, saved in saved_images.items():
            if saved_path not in current_paths:
                missing = dict(saved)
                missing['status'] = self.STATUS_MISSING
                missing.setdefault('step_index', 0)
                missing.setdefault('last_opened', None)
                missing.setdefault('last_updated', None)
                missing.setdefault('notes', [])
                missing.setdefault('source_width', None)
                missing.setdefault('source_height', None)
                missing.setdefault('source_file_size', None)
                missing.setdefault('source_has_alpha', None)
                missing.setdefault('output_path', None)
                missing.setdefault('export_status', None)
                missing.setdefault('exported_at', None)
                missing.setdefault('output_size', None)
                missing.setdefault('output_width', None)
                missing.setdefault('output_height', None)
                missing.setdefault('cleanup_done', False)
                missing.setdefault('cleanup_at', None)
                missing.setdefault('rendered_css_width', None)
                missing.setdefault('rendered_css_height', None)
                missing.setdefault('required_width', None)
                missing.setdefault('required_height', None)
                missing.setdefault('recommended_width', None)
                missing.setdefault('recommended_height', None)
                missing.setdefault('resize_status', None)
                missing.setdefault('last_resize_action', None)
                missing.setdefault('last_resize_result', None)
                missing.setdefault('resize_before_w', None)
                missing.setdefault('resize_before_h', None)
                missing.setdefault('resize_after_w', None)
                missing.setdefault('resize_after_h', None)
                missing.setdefault('last_resize_at', None)
                missing.setdefault('recovered_at', None)
                missing.setdefault('recovery_note', None)
                missing.setdefault('analysis_brightness', None)
                missing.setdefault('analysis_contrast', None)
                missing.setdefault('analysis_saturation', None)
                missing.setdefault('analysis_alpha_coverage', None)
                missing.setdefault('analysis_edge_detail', None)
                missing.setdefault('analysis_grayscale_like', None)
                missing.setdefault('analysis_at', None)
                missing.setdefault('analysis_snapshot', None)
                missing.setdefault('recommendation_snapshot', None)
                missing.setdefault('cohesion_warnings', [])
                self._queue.append(missing)

        # Crash recovery: if status was 'exporting' when GIMP last exited,
        # check whether the output file was actually written.
        for entry in self._queue:
            if (entry.get('status') == self.STATUS_EXPORTING
                    or entry.get('export_status') == 'exporting'):
                out = entry.get('output_path')
                now = _now_iso()
                if out and os.path.isfile(out) and os.path.getsize(out) > 0:
                    entry['status']        = self.STATUS_DONE
                    entry['export_status'] = 'exported'
                    entry['recovered_at']  = now
                    entry['recovery_note'] = 'crash-recovery: output verified'
                    entry['notes'].append(
                        'crash-recovery: output verified, promoted to done at '
                        + now
                    )
                    if self._manifest_path:
                        try:
                            _log_path = os.path.join(
                                os.path.dirname(self._manifest_path),
                                'assistant-operations.log'
                            )
                            _img = os.path.basename(entry.get('path', '?'))
                            with open(_log_path, 'a', encoding='utf-8') as _lf:
                                _lf.write(
                                    now + '  |  ' + _img
                                    + '  |  crash-recovery  |  '
                                    + 'DONE (output verified)\n'
                                )
                        except Exception:
                            pass
                else:
                    entry['status']        = self.STATUS_REVISIT
                    entry['export_status'] = 'export_error'
                    entry['recovered_at']  = now
                    entry['recovery_note'] = 'crash-recovery: export incomplete'
                    entry['notes'].append(
                        'crash-recovery: export interrupted, marked revisit at '
                        + now
                    )
                    if self._manifest_path:
                        try:
                            _log_path = os.path.join(
                                os.path.dirname(self._manifest_path),
                                'assistant-operations.log'
                            )
                            _img = os.path.basename(entry.get('path', '?'))
                            with open(_log_path, 'a', encoding='utf-8') as _lf:
                                _lf.write(
                                    now + '  |  ' + _img
                                    + '  |  crash-recovery  |  '
                                    + 'REVISIT (export incomplete)\n'
                                )
                        except Exception:
                            pass

        self.enrich_source_metadata(log_event='load-manifest-enrichment')

        # Restore position to the previously active image
        saved_image_path = data.get('current_image_path')
        if saved_image_path:
            for i, entry in enumerate(self._queue):
                if entry['path'] == saved_image_path:
                    self._queue_index = i
                    self._step_index  = entry.get('step_index', 0)
                    break
        else:
            self._step_index = data.get('current_step_index', 0)

    # ------------------------------------------------------------------ #
    #  Rendered-size lookup                                                #
    # ------------------------------------------------------------------ #

    def _load_rendered_sizes(self):
        """Read reports/rendered-image-sizes.json; returns image list or [] on error."""
        if not self.repo_root:
            return []
        sizes_path = os.path.join(
            self.repo_root, 'reports', 'rendered-image-sizes.json'
        )
        if not os.path.isfile(sizes_path):
            return []
        try:
            with open(sizes_path, encoding='utf-8') as fh:
                data = json.load(fh)
            return data.get('images', [])
        except Exception:
            return []

    @staticmethod
    def _norm_src(s):
        """Normalise a path for loose matching (lower, forward-slash, no leading /)."""
        if not s:
            return ''
        return s.replace('\\', '/').lstrip('/').lower()

    def get_target_size(self, image_path):
        """Return rendered-size record for *image_path*, or None if not found.

        Looks up reports/rendered-image-sizes.json by path fragment or basename.
        Handles images-review-source / images-optimized / images path variants.
        Returns a copy of the record dict.
        """
        images = self._load_rendered_sizes()
        if not images:
            return None
        src_norm = self._norm_src(image_path)
        src_base = src_norm.split('/')[-1]
        rendered_frags = {src_norm}
        for folder in ('images-review-source', 'images-optimized', 'images'):
            if folder in src_norm:
                idx = src_norm.find(folder)
                sub = src_norm[idx + len(folder):].lstrip('/')
                rendered_frags.add('assets/images/' + sub)
                rendered_frags.add('assets/images-optimized/' + sub)
                break
        for record in images:
            rec_norm = self._norm_src(record.get('src', ''))
            rec_base = rec_norm.split('/')[-1]
            if rec_norm in rendered_frags or rec_base == src_base:
                return dict(record)
        return None

    def compute_recommendations_for_entry(self, entry):
        """Compute lightweight adjustment recommendations for one queue entry."""
        if not entry:
            return {}

        path = entry.get('path')
        stats = _compute_pixbuf_stats(path) if path and os.path.isfile(path) else None
        if not stats:
            entry['recommendation_snapshot'] = {
                'generated_at': _now_iso(),
                'warnings': ['Image analysis unavailable; using manual judgment only.'],
            }
            return entry['recommendation_snapshot']

        entry['analysis_brightness'] = stats.get('brightness')
        entry['analysis_contrast'] = stats.get('contrast')
        entry['analysis_saturation'] = stats.get('saturation')
        entry['analysis_alpha_coverage'] = stats.get('alpha_coverage')
        entry['analysis_edge_detail'] = stats.get('edge_detail')
        entry['analysis_grayscale_like'] = stats.get('is_grayscale_like')
        entry['analysis_at'] = _now_iso()
        entry['analysis_snapshot'] = dict(stats)

        brightness = stats.get('brightness') or 0.5
        contrast = stats.get('contrast') or 0.15
        saturation = stats.get('saturation') or 0.1
        edge = stats.get('edge_detail') or 0.1
        grayscale_like = bool(stats.get('is_grayscale_like'))

        resize = self.get_target_size(path) if path else None
        src_w = entry.get('source_width') or 1
        src_h = entry.get('source_height') or 1
        rec_w = resize.get('recommended_width') if resize else None
        rec_h = resize.get('recommended_height') if resize else None
        if rec_w and rec_h:
            scale_factor = max(rec_w / float(src_w), rec_h / float(src_h))
        else:
            scale_factor = 1.0

        bc_brightness = int(_clamp(round((0.55 - brightness) * 60), -40, 40))
        bc_contrast = int(_clamp(round((0.18 - contrast) * -120), -40, 60))
        sat_adjust = int(_clamp(round((0.16 - saturation) * 120), -40, 45))

        sharpen_amount = 0.45
        sharpen_radius = 0.5
        sharpen_threshold = 0
        sharpen_warnings = []
        if scale_factor < 0.85:
            delta = 1.0 - scale_factor
            sharpen_amount += delta * 0.9
            sharpen_radius = 0.5 + delta * 0.4
        elif scale_factor > 1.05:
            sharpen_amount = 0.35
            sharpen_radius = 0.45
            sharpen_warnings.append('Upscale detected: avoid aggressive sharpening artifacts.')
        if edge < 0.06:
            sharpen_amount += 0.2
            sharpen_warnings.append('Low edge detail detected: use moderate sharpening to recover softness.')
        elif edge > 0.2:
            sharpen_amount -= 0.2
            sharpen_threshold = 2
            sharpen_warnings.append('Already detailed/noisy image: keep sharpening light.')
        sharpen_amount = _clamp(round(sharpen_amount, 2), 0.2, 1.4)
        sharpen_radius = _clamp(round(sharpen_radius, 2), 0.3, 1.3)

        level_hint = []
        if brightness < 0.35:
            level_hint.append('Image trends dark; lift midtones or white point slightly.')
        elif brightness > 0.78:
            level_hint.append('Image trends bright; pull white point/midtones down slightly.')
        if contrast < 0.11:
            level_hint.append('Low tonal separation; consider a gentle S-curve or black-point pull.')

        hue_hint = []
        if grayscale_like:
            hue_hint.append('Mostly grayscale/sketch-like; colorize is optional, keep saturation restrained.')
        elif saturation > 0.32:
            hue_hint.append('Saturation is already high; avoid further boosts.')
        elif saturation < 0.08:
            hue_hint.append('Saturation is low; small bump may improve cohesion if needed.')

        cohesion_warnings = self._cohesion_warnings(stats, current_path=path)
        entry['cohesion_warnings'] = cohesion_warnings

        rec = {
            'generated_at': _now_iso(),
            'brightness_contrast': {
                'brightness': bc_brightness,
                'contrast': bc_contrast,
            },
            'hue_saturation': {
                'saturation_adjust': sat_adjust,
                'grayscale_like': grayscale_like,
            },
            'sharpen': {
                'radius': sharpen_radius,
                'amount': sharpen_amount,
                'threshold': sharpen_threshold,
                'scale_factor': round(scale_factor, 3),
                'warnings': sharpen_warnings,
            },
            'levels_hints': level_hint,
            'hue_hints': hue_hint,
            'cohesion_warnings': cohesion_warnings,
        }
        entry['recommendation_snapshot'] = rec
        return rec

    def _cohesion_warnings(self, stats, current_path=None):
        """Compare current image stats to recent completed images."""
        recent = []
        for item in self._queue:
            if item.get('path') == current_path:
                continue
            if item.get('status') != self.STATUS_DONE:
                continue
            b = item.get('analysis_brightness')
            c = item.get('analysis_contrast')
            s = item.get('analysis_saturation')
            if b is None or c is None or s is None:
                continue
            recent.append((b, c, s))
        recent = recent[-COHESION_SAMPLE_SIZE:]
        if len(recent) < 3:
            return []

        avg_b = sum(x[0] for x in recent) / len(recent)
        avg_c = sum(x[1] for x in recent) / len(recent)
        avg_s = sum(x[2] for x in recent) / len(recent)

        warnings = []
        b = stats.get('brightness')
        c = stats.get('contrast')
        s = stats.get('saturation')
        if b is not None and abs(b - avg_b) > COHESION_BRIGHTNESS_DELTA:
            if b < avg_b:
                warnings.append('Current image is significantly darker than recent processed images.')
            else:
                warnings.append('Current image is significantly brighter than recent processed images.')
        if c is not None and abs(c - avg_c) > COHESION_CONTRAST_DELTA:
            if c < avg_c:
                warnings.append('Contrast is lower than recent session norms.')
            else:
                warnings.append('Contrast is higher than recent session norms.')
        if s is not None and abs(s - avg_s) > COHESION_SATURATION_DELTA:
            if s < avg_s:
                warnings.append('Saturation is much lower than recent recipe illustrations.')
            else:
                warnings.append('Saturation is much higher than recent recipe illustrations.')
        return warnings

    def generate_cleanup_reports(self):
        """Write lightweight queue/review cleanup reports under reports/."""
        if not self.repo_root:
            return None
        reports_dir = os.path.join(self.repo_root, 'reports')
        os.makedirs(reports_dir, exist_ok=True)

        rendered = self._load_rendered_sizes()
        rendered_srcs = {
            _normalize_image_path(r.get('src'))
            for r in rendered
            if isinstance(r, dict) and r.get('src')
        }

        manifest_paths = []
        pending_items = []
        revisit_items = []
        error_items = []
        never_rendered = []
        for entry in self._queue:
            path = entry.get('path')
            manifest_paths.append(_normalize_image_path(path))
            status = entry.get('status')
            if status == self.STATUS_PENDING:
                pending_items.append(path)
            elif status == self.STATUS_REVISIT:
                revisit_items.append(path)
            elif status == self.STATUS_ERROR:
                error_items.append(path)
            rs = entry.get('resize_status')
            if rs == 'NEVER_RENDERED':
                never_rendered.append(path)
            elif rendered_srcs and _normalize_image_path(path) not in rendered_srcs:
                never_rendered.append(path)

        dup_map = {}
        for p in manifest_paths:
            dup_map[p] = dup_map.get(p, 0) + 1
        duplicate_paths = [p for p, n in dup_map.items() if n > 1]

        review_source_unused = [
            p for p in never_rendered if '/assets/images-review-source/' in _normalize_image_path(p)
        ]

        report = {
            'generated_at': _now_iso(),
            'total_images': len(self._queue),
            'pending_count': len(pending_items),
            'revisit_count': len(revisit_items),
            'error_count': len(error_items),
            'never_rendered_count': len(never_rendered),
            'duplicate_path_count': len(duplicate_paths),
            'pending_items': pending_items,
            'revisit_items': revisit_items,
            'error_items': error_items,
            'never_rendered_items': never_rendered,
            'unused_review_source_items': review_source_unused,
            'duplicate_paths': duplicate_paths,
        }

        json_path = os.path.join(reports_dir, 'assistant-cleanup-report.json')
        md_path = os.path.join(reports_dir, 'assistant-cleanup-report.md')
        with open(json_path, 'w', encoding='utf-8') as fh:
            json.dump(report, fh, indent=2)
            fh.write('\n')

        lines = [
            '# Assistant Cleanup Report',
            '',
            f'- Generated: {report["generated_at"]}',
            f'- Total images: {report["total_images"]}',
            f'- Pending: {report["pending_count"]}',
            f'- Revisit: {report["revisit_count"]}',
            f'- Error: {report["error_count"]}',
            f'- Never rendered: {report["never_rendered_count"]}',
            f'- Duplicate paths: {report["duplicate_path_count"]}',
        ]
        def _append_section(title, items):
            lines.append('')
            lines.append(title)
            if items:
                lines.extend(f'- {p}' for p in items)
            else:
                lines.append('- (none)')
        _append_section('## Pending', pending_items)
        _append_section('## Revisit', revisit_items)
        _append_section('## Error', error_items)
        _append_section('## Never Rendered in Cookbook Output', never_rendered)
        _append_section('## Unused Review-Source Images', review_source_unused)
        _append_section('## Duplicate Paths', duplicate_paths)
        lines.append('')
        with open(md_path, 'w', encoding='utf-8') as fh:
            fh.write('\n'.join(lines))

        return {'json_path': json_path, 'md_path': md_path, 'data': report}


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
        self._recommendation_label = None
        self._queue_label = None
        self._launch_btn = None
        self._use_suggestion_btn = None
        self._toggle_compare_btn = None
        # Tracks the Gimp.Image handle most recently opened by this assistant
        # so hook callbacks receive the correct image rather than guessing from
        # an unordered Gimp.get_images() list.
        self._current_gimp_image = None
        self._snapshot_layer_name = SNAPSHOT_LAYER_NAME
        self._showing_original = False
        self._saved_layer_visibility = None
        self._queue_mode = 'pending'
        self._status_strip = None
        self._error_strip = None
        self._last_error_button = None
        self._last_error_summary = None
        self._last_error_traceback = None
        self._recent_ops_label = None
        self._recent_ops = []
        self._capability_map = {}
        self._capability_summary_label = None
        self._dialog_destroyed = False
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
        self._dialog.connect('destroy', self._on_dialog_destroy)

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

        tools_btn = Gtk.Button(label='Tools ▼')
        tools_btn.set_tooltip_text(
            'Manifest tools: repair, summary, errors, backup'
        )
        tools_btn.connect('clicked', self._on_tools_clicked)
        header_box.pack_end(tools_btn, False, False, 0)

        content.pack_start(header_box, False, False, 0)
        content.pack_start(
            Gtk.Separator(orientation=Gtk.Orientation.HORIZONTAL), False, False, 0
        )

        # -- Status info strip ---------------------------------------------
        self._status_strip = Gtk.Label(label='')
        self._status_strip.set_xalign(0.0)
        self._status_strip.set_use_markup(True)
        self._status_strip.set_line_wrap(True)
        self._status_strip.set_margin_top(4)
        self._status_strip.set_margin_start(12)
        self._status_strip.set_margin_end(12)
        self._status_strip.set_margin_bottom(4)
        content.pack_start(self._status_strip, False, False, 0)
        error_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        error_row.set_margin_start(12)
        error_row.set_margin_end(12)
        error_row.set_margin_bottom(4)
        self._error_strip = Gtk.Label(label='No launch errors in this session.')
        self._error_strip.set_xalign(0.0)
        self._error_strip.set_line_wrap(True)
        self._error_strip.set_use_markup(True)
        error_row.pack_start(self._error_strip, True, True, 0)
        self._last_error_button = Gtk.Button(label='Show Last Error')
        self._last_error_button.set_sensitive(False)
        self._last_error_button.connect('clicked', self._on_show_last_error)
        error_row.pack_end(self._last_error_button, False, False, 0)
        content.pack_start(error_row, False, False, 0)
        self._capability_summary_label = Gtk.Label(label='Capabilities: probing...')
        self._capability_summary_label.set_xalign(0.0)
        self._capability_summary_label.set_use_markup(True)
        self._capability_summary_label.set_line_wrap(True)
        self._capability_summary_label.set_margin_start(12)
        self._capability_summary_label.set_margin_end(12)
        self._capability_summary_label.set_margin_bottom(4)
        content.pack_start(self._capability_summary_label, False, False, 0)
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
            lbl.set_use_markup(True)
            lbl.set_margin_top(6)
            lbl.set_margin_bottom(6)
            lbl.set_margin_start(10)
            lbl.set_margin_end(8)
            lbl.set_line_wrap(True)
            row.add(lbl)
            row.step_index = i
            row.step_label = lbl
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

        self._recommendation_label = Gtk.Label(label='')
        self._recommendation_label.set_xalign(0.0)
        self._recommendation_label.set_line_wrap(True)
        self._recommendation_label.set_selectable(True)
        self._recommendation_label.set_margin_start(10)
        self._recommendation_label.set_margin_end(8)
        self._recommendation_label.set_margin_bottom(4)
        self._recommendation_label.set_use_markup(True)
        detail_vbox.pack_start(self._recommendation_label, False, False, 0)
        self._recent_ops_label = Gtk.Label(label='Recent operations: (none)')
        self._recent_ops_label.set_xalign(0.0)
        self._recent_ops_label.set_line_wrap(True)
        self._recent_ops_label.set_selectable(True)
        self._recent_ops_label.set_margin_start(10)
        self._recent_ops_label.set_margin_end(8)
        self._recent_ops_label.set_margin_bottom(4)
        detail_vbox.pack_start(self._recent_ops_label, False, False, 0)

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

        self._use_suggestion_btn = Gtk.Button(label='⚡ Use Suggested Values')
        self._use_suggestion_btn.set_tooltip_text(
            'Quickly apply suggested values for supported steps.\n'
            'Values are never applied without a confirm action.'
        )
        self._use_suggestion_btn.connect('clicked', self._on_use_suggestion)
        detail_vbox.pack_start(self._use_suggestion_btn, False, False, 0)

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

        next_revisit_btn = Gtk.Button(label='↪  Open Next Revisit')
        next_revisit_btn.set_tooltip_text('Jump to the next revisit item')
        next_revisit_btn.connect('clicked', self._on_open_next_revisit)
        action_box.pack_start(next_revisit_btn, False, False, 0)

        process_revisit_btn = Gtk.Button(label='⟳  Process Revisit Queue')
        process_revisit_btn.set_tooltip_text(
            'Switch queue mode to revisit-only and open revisit items in sequence'
        )
        process_revisit_btn.connect('clicked', self._on_process_revisit_queue)
        action_box.pack_start(process_revisit_btn, False, False, 0)

        export_btn = Gtk.Button(label='⬆  Export PNG')
        export_btn.set_tooltip_text(
            'Export the reviewed image to assets/images-optimized/\n'
            'then delete the review-source copy after verification.'
        )
        export_btn.connect('clicked', self._on_export_png)
        action_box.pack_start(export_btn, False, False, 0)

        done_btn = Gtk.Button(label='✓  Mark Done')
        done_btn.set_tooltip_text(
            'Mark this image as complete. Export first is recommended.'
        )
        done_btn.get_style_context().add_class('suggested-action')
        done_btn.connect('clicked', self._on_mark_done)
        action_box.pack_start(done_btn, False, False, 0)

        self._toggle_compare_btn = Gtk.Button(label='⇄  Show Original')
        self._toggle_compare_btn.set_tooltip_text(
            'Toggle between original snapshot and current edited state'
        )
        self._toggle_compare_btn.connect('clicked', self._on_toggle_compare)
        action_box.pack_start(self._toggle_compare_btn, False, False, 0)

        content.pack_start(action_box, False, False, 0)

        self._dialog.connect('key-press-event', self._on_key_press)
        self._capability_map = self._probe_runtime_capabilities()
        self._dialog.show_all()
        self._refresh_ui()

    def _pdb_has_procedure(self, pdb, proc_name):
        try:
            if hasattr(pdb, 'procedure_exists'):
                return bool(pdb.procedure_exists(proc_name))
        except Exception:
            pass
        try:
            if hasattr(pdb, 'lookup_procedure'):
                return pdb.lookup_procedure(proc_name) is not None
        except Exception:
            pass
        return None

    def _probe_runtime_capabilities(self):
        capabilities = {}
        try:
            pdb = Gimp.get_pdb()
        except Exception as exc:
            pdb = None
            _append_workflow_log(
                self.state.repo_root,
                'capability-probe-failed',
                details={'error': str(exc)},
                traceback_text=traceback.format_exc(),
            )
        for step in self.state.workflow_steps:
            if step.launch_hook is None:
                capabilities[step.key] = {
                    'state': 'no-hook',
                    'reason': 'No launch hook for this workflow step.',
                }
                continue
            if not step.hook_is_real:
                capabilities[step.key] = {
                    'state': 'fallback-only',
                    'reason': 'Manual/fallback step by design in GIMP 3.x.',
                }
                continue
            try:
                if step.key == 'scale':
                    has_full = self._pdb_has_procedure(pdb, 'gimp-image-scale-full') if pdb else None
                    has_basic = self._pdb_has_procedure(pdb, 'gimp-image-scale') if pdb else None
                    callable_state = bool(has_full or has_basic)
                    reason = 'Scale procedures detected.' if callable_state else 'No scale procedure detected.'
                elif step.key == 'ppi_metadata':
                    callable_state = hasattr(Gimp.Image, 'set_resolution')
                    reason = 'Image.set_resolution available.' if callable_state else 'set_resolution unavailable.'
                elif step.key == 'sharpen':
                    has_filter = hasattr(Gimp, 'DrawableFilter') and hasattr(Gimp.DrawableFilter, 'new')
                    has_legacy = self._pdb_has_procedure(pdb, 'plug-in-unsharp-mask') if pdb else None
                    callable_state = bool(has_filter or has_legacy)
                    reason = 'DrawableFilter or legacy unsharp mask available.' if callable_state else 'No sharpen API/procedure detected.'
                elif step.key == 'export':
                    callable_state = hasattr(Gimp, 'file_overwrite')
                    reason = 'Gimp.file_overwrite available.' if callable_state else 'file_overwrite unavailable.'
                else:
                    callable_state = True
                    reason = 'Hook probe defaults to callable.'
                capabilities[step.key] = {
                    'state': 'callable' if callable_state else 'unavailable',
                    'reason': reason,
                }
            except Exception as exc:
                capabilities[step.key] = {
                    'state': 'probe-failed',
                    'reason': str(exc),
                }
        _append_workflow_log(
            self.state.repo_root,
            'capability-probe',
            details=capabilities,
        )
        return capabilities

    def _step_capability(self, step):
        if not step:
            return {'state': 'unavailable', 'reason': 'No step selected.'}
        return self._capability_map.get(
            step.key,
            {'state': 'probe-failed', 'reason': 'Capability state not recorded.'},
        )

    def _capability_badge(self, state):
        if state == 'callable':
            return '<span foreground="#2e7d32">✔ callable</span>'
        if state == 'fallback-only':
            return '<span foreground="#f9a825">⚠ fallback</span>'
        if state == 'probe-failed':
            return '<span foreground="#d32f2f">✖ probe-failed</span>'
        if state == 'no-hook':
            return '<span foreground="#888888">• no-hook</span>'
        return '<span foreground="#d32f2f">✖ unavailable</span>'

    def _record_recent_operation(self, action, detail=''):
        msg = action if not detail else f'{action}: {detail}'
        self._recent_ops.append(msg)
        self._recent_ops = self._recent_ops[-MAX_RECENT_OPERATIONS:]

    def _on_dialog_destroy(self, _widget):
        if self._dialog_destroyed:
            return
        self._dialog_destroyed = True
        _append_workflow_log(
            self.state.repo_root,
            'assistant-dialog-destroy',
            details={'queue_mode': self._queue_mode},
        )
        if Gtk.main_level() > 0:
            Gtk.main_quit()

    def _active_image_state(self, image, drawable_info=None):
        info = {
            'has_image': image is not None,
            'image_path': (
                self.state.current_entry.get('path') if self.state.current_entry else None
            ),
        }
        if image is not None:
            try:
                info['image_width'] = image.get_width()
                info['image_height'] = image.get_height()
            except Exception:
                info['image_width'] = None
                info['image_height'] = None
        if drawable_info is not None:
            info['drawable_lookup'] = drawable_info
        return info

    def _set_last_error(self, summary, traceback_text=None):
        self._last_error_summary = summary
        self._last_error_traceback = traceback_text
        if self._error_strip is not None:
            self._error_strip.set_markup(
                f'<span foreground=\"#f44336\"><b>Last error:</b> '
                f'{GLib.markup_escape_text(summary)}</span>'
            )
        if self._last_error_button is not None:
            self._last_error_button.set_sensitive(True)

    def _clear_last_error(self):
        self._last_error_summary = None
        self._last_error_traceback = None
        if self._error_strip is not None:
            self._error_strip.set_markup(
                '<span foreground=\"#2e7d32\">No launch errors in this session.</span>'
            )
        if self._last_error_button is not None:
            self._last_error_button.set_sensitive(False)

    def _on_show_last_error(self, _btn=None):
        if not self._last_error_summary:
            self._show_info('Last Error', 'No errors recorded in this session.')
            return
        detail = self._last_error_summary
        if self._last_error_traceback:
            detail += '\n\n' + self._last_error_traceback
        self._show_error(detail)

    def _show_launch_fallback(self, step, reason):
        menu_hints = {
            'scale': 'Image → Scale Image…',
            'ppi_metadata': 'Image → Print Size…',
            'sharpen': 'Filters → Enhance → Unsharp Mask…',
            'export': 'File → Export As…',
        }
        manual_hint = menu_hints.get(step.key, 'Use the step description above.')
        self._show_info(
            f'{step.label} — Launch Unavailable',
            f'{reason}\n\n'
            f'Fallback:\n'
            f'  {manual_hint}\n\n'
            'The workflow remains active; apply the step manually and continue.'
        )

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
                AssistantState.STATUS_ERROR:     ' <span foreground="#f44336">[ERROR]</span>',
                AssistantState.STATUS_MISSING:   ' <span foreground="#f44336">[MISSING]</span>',
                AssistantState.STATUS_EXPORTING: ' <span foreground="#2196f3">[EXPORTING…]</span>',
            }.get(entry['status'], '')
            name = os.path.basename(entry['path'])
            self._queue_label.set_markup(
                f'<b>Image {pos} of {total}</b>  ·  <tt>{name}</tt>{status_badge}'
                f'  <span foreground="#888888">— processed {self.state.processed_count}/{self.state.total_count}'
                f' · pending {self.state.pending_count}'
                f' · revisit {self.state.revisit_count}'
                f' · errors {self.state.error_count}'
                f' · mode {self._queue_mode}</span>'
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
            step = self.state.workflow_steps[i]
            cap = self._step_capability(step)
            cap_token = STEP_CAPABILITY_TOKENS.get(cap.get('state'), '?')
            label = row.step_label if hasattr(row, 'step_label') else None
            if label is not None:
                if i < current_idx:
                    label.set_markup(
                        f'<span foreground="{STEP_COLOR_COMPLETED}">\u2713 {GLib.markup_escape_text(step.label)} [{cap_token}]</span>'
                    )
                elif i == current_idx:
                    label.set_markup(
                        f'<span foreground="{STEP_COLOR_ACTIVE}"><b>\u25b6 {GLib.markup_escape_text(step.label)} [{cap_token}]</b></span>'
                    )
                else:
                    label.set_markup(
                        f'<span foreground="{STEP_COLOR_PENDING}">\u2022 {GLib.markup_escape_text(step.label)} [{cap_token}]</span>'
                    )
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
            capability = self._step_capability(step)
            cap_state = capability.get('state')
            self._launch_btn.set_sensitive(has_hook)
            rec_text = self._recommendation_text_for_step(step, entry)
            self._recommendation_label.set_markup(
                GLib.markup_escape_text(rec_text) if rec_text else ''
            )
            self._use_suggestion_btn.set_sensitive(step.key in ('scale', 'sharpen'))
            if has_hook:
                if cap_state in ('unavailable', 'probe-failed'):
                    self._launch_btn.set_label(f'⚠  Unsupported: {step.label}')
                    self._launch_btn.set_tooltip_text(
                        f'Capability: {cap_state} — {capability.get("reason", "")}'
                    )
                elif step.hook_is_real and cap_state == 'callable':
                    self._launch_btn.set_label(f'▶  Launch: {step.label}')
                    self._launch_btn.set_tooltip_text(
                        'Opens a dialog to perform this operation directly in GIMP.'
                    )
                else:
                    self._launch_btn.set_label(f'▶  Instructions: {step.label}')
                    self._launch_btn.set_tooltip_text(
                        'Shows step-by-step instructions for performing this operation\n'
                        'in GIMP.  (The dialog cannot be opened programmatically\n'
                        'from a plugin in GIMP 3.2.)'
                    )
            else:
                self._launch_btn.set_label('▶  No action for this step')
                self._launch_btn.set_tooltip_text(
                    'This step does not require a separate GIMP dialog.\n'
                    'Follow the description and use the action buttons below.'
                )
        else:
            self._detail_label.set_text('')
            self._recommendation_label.set_markup('')
            self._use_suggestion_btn.set_sensitive(False)

        if self._capability_summary_label is not None:
            counts = {'callable': 0, 'fallback-only': 0, 'probe-failed': 0, 'unavailable': 0, 'no-hook': 0}
            for cap in self._capability_map.values():
                state = cap.get('state')
                if state in counts:
                    counts[state] += 1
            self._capability_summary_label.set_markup(
                'Capabilities: '
                f'<span foreground="#2e7d32">callable {counts["callable"]}</span>  ·  '
                f'<span foreground="#f9a825">fallback {counts["fallback-only"]}</span>  ·  '
                f'<span foreground="#d32f2f">unavailable/probe-failed {counts["unavailable"] + counts["probe-failed"]}</span>  ·  '
                f'<span foreground="#888888">no-hook {counts["no-hook"]}</span>'
            )

        # Status info strip
        if self._status_strip is not None:
            entry = self.state.current_image_entry()
            if entry:
                src_w  = entry.get('source_width')
                src_h  = entry.get('source_height')
                rec_w  = entry.get('recommended_width')
                rec_h  = entry.get('recommended_height')
                exp_st = entry.get('export_status') or 'not exported'
                rs     = entry.get('resize_status') or ''
                parts  = []
                if src_w and src_h:
                    parts.append(f'src: {src_w}\u00d7{src_h}')
                if rec_w and rec_h:
                    parts.append(f'target: {rec_w}\u00d7{rec_h} (rec +5%)')
                parts.append(f'export: {exp_st}')
                line = '  \u00b7  '.join(parts)
                warn = ''
                if rs == 'UNDERSIZED_FOR_300PPI':
                    warn = '  <span foreground="#f44336">\u26a0 UNDERSIZED</span>'
                elif rs == 'OVERSIZED_CAN_DOWNSCALE':
                    warn = '  <span foreground="#ff9800">\u2b07 OVERSIZED</span>'
                elif rs == 'MULTIPLE_RENDER_SIZES_USE_LARGEST':
                    warn = '  <span foreground="#ff9800">\u26a0 MULTIPLE SIZES</span>'
                coh = entry.get('cohesion_warnings') or []
                if coh:
                    warn += '  <span foreground="#f44336">\u26a0 COHESION DRIFT</span>'
                self._status_strip.set_markup(line + warn)
            else:
                self._status_strip.set_markup('')

        if self._toggle_compare_btn is not None:
            self._toggle_compare_btn.set_label(
                '⇄  Show Current' if self._showing_original else '⇄  Show Original'
            )
        if self._recent_ops_label is not None:
            if self._recent_ops:
                self._recent_ops_label.set_text(
                    'Recent operations:\n' + '\n'.join(f'• {x}' for x in self._recent_ops)
                )
            else:
                self._recent_ops_label.set_text('Recent operations: (none)')

    # -- Event handlers -----------------------------------------------------

    def _on_step_row_activated(self, listbox, row):
        """Clicking a step row jumps directly to that step."""
        if hasattr(row, 'step_index'):
            self.state.jump_to_step(row.step_index)
            self.state.save_manifest()
            self._refresh_ui()

    def _on_prev_step(self, _btn):
        self.state.prev_step()
        self.state.save_manifest()
        self._refresh_ui()

    def _on_next_step(self, _btn):
        advanced = self.state.next_step()
        if not advanced:
            self._show_info(
                'End of Workflow',
                'You have reached the last step.\n'
                'Use "✓ Mark Done" to complete this image and open the next one.'
            )
        self.state.save_manifest()
        self._refresh_ui()

    def _on_skip_image(self, _btn):
        self.state.set_current_status(AssistantState.STATUS_SKIPPED)
        self.state.save_manifest()
        self._log_op('skip')
        self._advance_and_open()

    def _on_mark_revisit(self, _btn):
        self.state.set_current_status(AssistantState.STATUS_REVISIT)
        self.state.save_manifest()
        self._log_op('mark-revisit')
        self._advance_and_open()

    def _on_mark_done(self, _btn):
        entry = self.state.current_image_entry()
        if entry and entry.get('export_status') != 'exported':
            dlg = Gtk.MessageDialog(
                transient_for=self._dialog,
                modal=True,
                message_type=Gtk.MessageType.QUESTION,
                buttons=Gtk.ButtonsType.NONE,
                text='Image Has Not Been Exported',
            )
            dlg.format_secondary_text(
                'This image has not been exported to assets/images-optimized/ yet.\n\n'
                'Export first (recommended) or mark done without exporting?'
            )
            dlg.add_button('Cancel', Gtk.ResponseType.CANCEL)
            dlg.add_button('Mark Done Without Export', Gtk.ResponseType.OK)
            resp = dlg.run()
            dlg.destroy()
            if resp != Gtk.ResponseType.OK:
                return
        self.state.set_current_status(AssistantState.STATUS_DONE)
        self.state.save_manifest()
        self._log_op('mark-done')
        self._advance_and_open()

    def _on_launch_step(self, _btn):
        """Dispatch the GIMP operation hook for the current step."""
        self._ensure_current_view()
        step = self.state.current_step
        if not step or not step.launch_hook:
            return
        if step.key == 'export':
            self._on_export_png()
            return

        image = self._current_gimp_image
        drawable, drawable_info = _resolve_active_drawable(image)
        image_path = (
            self.state.current_entry.get('path')
            if self.state.current_entry else None
        )
        launch_details = {
            'step_key': step.key,
            'step_label': step.label,
            'hook_name': getattr(step.launch_hook, '__name__', '<unknown>'),
            **self._active_image_state(image, drawable_info=drawable_info),
        }
        _append_workflow_log(
            self.state.repo_root,
            'launch-attempt',
            details=launch_details,
        )
        self._record_recent_operation('launch', step.label)
        capability = self._step_capability(step)
        cap_state = capability.get('state')
        if cap_state in ('unavailable', 'probe-failed'):
            reason = capability.get('reason', 'Unsupported in current runtime.')
            self._log_op('launch-unsupported', f'{step.key}: {reason}')
            _append_workflow_log(
                self.state.repo_root,
                'launch-unsupported',
                details={**launch_details, 'capability': capability},
            )
            self._show_launch_fallback(step, reason)
            self._refresh_ui()
            return

        try:
            step.launch_hook(
                image,
                drawable,
                parent=self._dialog,
                state=self.state,
                image_path=image_path,
            )
            self.state.save_manifest()
            _append_workflow_log(
                self.state.repo_root,
                'launch-success',
                details=launch_details,
            )
            if self._last_error_summary:
                self._clear_last_error()
        except Exception as exc:
            tb = traceback.format_exc()
            summary = f'{step.label} launch failed: {exc}'
            self._set_last_error(summary, tb)
            _append_workflow_log(
                self.state.repo_root,
                'launch-exception',
                details=launch_details,
                traceback_text=tb,
            )
            self._log_op('launch-error', f'{step.key}: {exc}')
            self._show_launch_fallback(step, str(exc))
        finally:
            self._refresh_ui()

    def _on_rescan(self, _btn):
        self.state.rescan()
        summary = self.state.enrich_source_metadata(log_event='rescan-manual-enrichment')
        self.state.save_manifest()
        self._log_op('rescan',
                     f'{self.state.total_count} total, '
                     f'{self.state.pending_count} pending, '
                     f'{self.state.done_count} done, '
                     f'{summary.get("readable_pngs", 0)} enriched')
        self._refresh_ui()
        self._show_info(
            'Rescan Complete',
            f'Found {self.state.total_count} PNG images in the source folder.\n'
            f'{self.state.pending_count} pending  ·  {self.state.done_count} done\n\n'
            f'Metadata refreshed for {summary.get("readable_pngs", 0)} readable PNG files.'
        )

    def _activate_current_step_action(self):
        step = self.state.current_step
        if not step:
            return
        if step.key == 'done':
            self._on_mark_done(None)
            return
        if step.key == 'export':
            self._on_export_png()
            return
        if step.launch_hook:
            self._on_launch_step(None)
            return
        self._on_next_step(None)

    def _on_open_next_revisit(self, _btn=None):
        found = self.state.open_next_revisit(wrap=True)
        if not found:
            self._show_info('Revisit Queue', 'No revisit items found.')
            return
        self.state.save_manifest()
        self._open_image(self.state.current_image_path())
        self._log_op('open-next-revisit')
        self._refresh_ui()

    def _on_process_revisit_queue(self, _btn=None):
        self._queue_mode = 'revisit'
        found = self.state.open_first_revisit()
        if not found:
            self._show_info('Revisit Queue', 'No revisit items are currently queued.')
            self._queue_mode = 'pending'
            return
        self.state.save_manifest()
        self._open_image(self.state.current_image_path())
        self._log_op('process-revisit-queue')
        self._refresh_ui()

    def _on_use_suggestion(self, _btn=None):
        step = self.state.current_step
        if not step:
            return
        if step.key in ('scale', 'sharpen'):
            self._on_launch_step(None)
        else:
            self._show_info(
                'Suggestions',
                'Suggested values are currently available for Scale and Sharpen steps.'
            )

    def _recommendation_text_for_step(self, step, entry):
        if not entry or not step:
            return ''
        rec = entry.get('recommendation_snapshot') or {}
        lines = []
        if step.key == 'scale':
            rw = entry.get('recommended_width')
            rh = entry.get('recommended_height')
            if rw and rh:
                lines.append(f'Recommended resize start: {rw}×{rh} px (+5% headroom).')
        elif step.key == 'levels':
            for s in rec.get('levels_hints', []):
                lines.append('• ' + s)
        elif step.key == 'brightness_contrast':
            bc = rec.get('brightness_contrast', {})
            if bc:
                lines.append(
                    'Recommended Brightness/Contrast start: '
                    f'Brightness {bc.get("brightness", 0)}, '
                    f'Contrast {bc.get("contrast", 0)}.'
                )
        elif step.key == 'hue_saturation':
            hs = rec.get('hue_saturation', {})
            if hs:
                lines.append(
                    f'Recommended saturation adjustment start: {hs.get("saturation_adjust", 0)}.'
                )
            for s in rec.get('hue_hints', []):
                lines.append('• ' + s)
        elif step.key == 'sharpen':
            shp = rec.get('sharpen', {})
            if shp:
                lines.append(
                    'Recommended sharpen start: '
                    f'Radius {shp.get("radius", 0.5)}, '
                    f'Amount {shp.get("amount", 0.5)}, '
                    f'Threshold {shp.get("threshold", 0)}.'
                )
            for s in shp.get('warnings', []) if shp else []:
                lines.append('⚠ ' + s)
        for w in rec.get('cohesion_warnings', []):
            lines.append('⚠ ' + w)
        return '\n'.join(lines)

    def _iter_layers(self, image):
        try:
            layers = image.get_layers()
            return list(layers) if layers else []
        except Exception:
            return []

    def _find_snapshot_layer(self, image):
        for layer in self._iter_layers(image):
            try:
                if layer.get_name() == self._snapshot_layer_name:
                    return layer
            except Exception:
                continue
        return None

    def _ensure_snapshot_layer(self, image):
        if image is None:
            return None
        existing = self._find_snapshot_layer(image)
        if existing is not None:
            return existing
        try:
            active, _drawable_info = _resolve_active_drawable(image)
            if active is None:
                _append_workflow_log(
                    self.state.repo_root,
                    'snapshot-layer-skip',
                    details={
                        'reason': 'no active drawable resolved',
                        'drawable_lookup': _drawable_info,
                    },
                )
                return None
            snap = Gimp.Layer.new_from_drawable(active, image)
            snap.set_name(self._snapshot_layer_name)
            snap.set_visible(False)
            image.insert_layer(snap, None, 0)
            return snap
        except Exception as exc:
            _append_workflow_log(
                self.state.repo_root,
                'snapshot-layer-failed',
                details={'error': str(exc)},
                traceback_text=traceback.format_exc(),
            )
            return None

    def _reset_compare_state(self):
        self._showing_original = False
        self._saved_layer_visibility = None

    def _on_toggle_compare(self, _btn=None):
        image = self._current_gimp_image
        if image is None:
            self._show_error('No active image loaded for comparison.')
            return
        snapshot = self._ensure_snapshot_layer(image)
        if snapshot is None:
            self._show_error(
                'Could not create in-memory original snapshot layer for this image.'
            )
            return

        layers = self._iter_layers(image)
        if not self._showing_original:
            self._saved_layer_visibility = []
            for layer in layers:
                vis = False
                try:
                    vis = bool(layer.get_visible())
                except Exception:
                    pass
                self._saved_layer_visibility.append((layer, vis))
                try:
                    layer.set_visible(layer == snapshot)
                except Exception:
                    pass
            self._showing_original = True
        else:
            if self._saved_layer_visibility:
                for layer, vis in self._saved_layer_visibility:
                    try:
                        layer.set_visible(vis)
                    except Exception:
                        pass
            else:
                for layer in layers:
                    try:
                        layer.set_visible(layer != snapshot)
                    except Exception:
                        pass
            self._showing_original = False
            self._saved_layer_visibility = None

        try:
            if self._showing_original:
                image.set_active_layer(snapshot)
            else:
                for layer in layers:
                    if layer != snapshot:
                        image.set_active_layer(layer)
                        break
        except Exception:
            pass
        Gimp.displays_flush()
        self._refresh_ui()

    def _ensure_current_view(self):
        if self._showing_original:
            self._on_toggle_compare(None)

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
        entry = self.state.current_image_entry()
        try:
            image = Gimp.file_load(
                Gimp.RunMode.NONINTERACTIVE,
                Gio.File.new_for_path(path),
            )
            if image:
                self._current_gimp_image = image
                self._reset_compare_state()
                Gimp.Display.new(image)
                Gimp.displays_flush()
                if entry and entry['path'] == path:
                    now = _now_iso()
                    entry['last_opened']  = now
                    entry['last_updated'] = now
                    try:
                        entry['source_width']  = image.get_width()
                        entry['source_height'] = image.get_height()
                        entry['source_file_size'] = os.path.getsize(path)
                        _w, _h, _alpha = _read_png_metadata(path)
                        if _alpha is not None:
                            entry['source_has_alpha'] = bool(_alpha)
                    except Exception:
                        pass
                    self.state.compute_recommendations_for_entry(entry)
                self.state.save_manifest()
                self._ensure_snapshot_layer(image)
                _append_workflow_log(
                    self.state.repo_root,
                    'open-image-success',
                    details=self._active_image_state(image),
                )
                return image
        except Exception as exc:
            tb = traceback.format_exc()
            if entry and entry['path'] == path:
                entry['status'] = AssistantState.STATUS_ERROR
                entry['notes'].append('open failed: ' + str(exc))
                entry['last_updated'] = _now_iso()
                self.state.save_manifest()
            _append_workflow_log(
                self.state.repo_root,
                'open-image-failed',
                details={'path': path, 'error': str(exc)},
                traceback_text=tb,
            )
            self._show_error(f'Failed to open image:\n{path}\n\n{exc}')
        return None

    # -- Export helpers -------------------------------------------------------

    def _compute_output_path(self, source_path):
        """Return the optimized output path for a review-source image.

        Maps:  <source_dir>/sub/file.png
        To:    <repo_root>/assets/images-optimized/sub/file.png
        """
        repo_root = self.state.repo_root
        if not repo_root:
            return None
        try:
            rel = os.path.relpath(source_path, self.state.source_dir)
        except ValueError:
            rel = os.path.basename(source_path)
        return os.path.join(repo_root, 'assets', 'images-optimized', rel)

    def _export_failed(self, entry, error_msg):
        """Mark the active entry as export-error and show an error dialog."""
        entry['status']        = AssistantState.STATUS_ERROR
        entry['export_status'] = 'export_error'
        entry['last_updated']  = _now_iso()
        entry['notes'].append('export error: ' + error_msg)
        self.state.save_manifest()
        self._log_op('export-error', error_msg)
        tb = traceback.format_exc()
        has_active_exception = sys.exc_info()[0] is not None
        if has_active_exception and tb and tb.strip():
            _append_workflow_log(
                self.state.repo_root,
                'export-exception',
                details={'error': error_msg},
                traceback_text=tb,
            )
        else:
            _append_workflow_log(
                self.state.repo_root,
                'export-error',
                details={'error': error_msg},
            )
        self._refresh_ui()
        self._show_error(
            'Export failed — image remains active.\n\n' + error_msg
        )

    def _on_export_png(self, _btn=None):
        """Export the currently-open image to assets/images-optimized/.

        Full pipeline:
        1. Compute output path preserving relative subfolder.
        2. Confirm overwrite if output already exists.
        3. Set status=exporting (crash sentinel) and save manifest.
        4. Export PNG via Gimp.file_overwrite.
        5. Verify output (exists, nonzero, read dims).
        6. Record metadata; set status=done; save manifest.
        7. Delete review-source copy (cleanup).
        8. Advance to next pending image.
        """
        entry = self.state.current_image_entry()
        self._ensure_current_view()
        if not entry:
            self._show_error('No image is active in the queue.')
            return

        image = self._current_gimp_image
        if image is None:
            self._show_error(
                'No image is open in GIMP.\n'
                'Use Step 1 to open the current image first.'
            )
            return

        source_path = entry['path']
        out_path = self._compute_output_path(source_path)
        if out_path is None:
            self._show_error(
                'Cannot determine output path.\n'
                'Repository root not found. Set COOKBOOK_REPO or re-run install.sh.'
            )
            return

        # Safety: never write into assets/images/
        repo_root = self.state.repo_root
        if repo_root:
            protected = os.path.normpath(
                os.path.join(repo_root, 'assets', 'images')
            )
            if os.path.normpath(out_path).startswith(protected + os.sep):
                self._show_error(
                    'Export path resolves inside assets/images/ — protected folder.\n'
                    'The assistant never overwrites source images.'
                )
                return

        # Overwrite confirmation
        overwrite_note = None
        if os.path.isfile(out_path):
            dlg = Gtk.MessageDialog(
                transient_for=self._dialog,
                modal=True,
                message_type=Gtk.MessageType.QUESTION,
                buttons=Gtk.ButtonsType.NONE,
                text='Overwrite Existing File?',
            )
            dlg.format_secondary_text(
                f'Output already exists:\n  {out_path}\n\n'
                'Overwrite with the current reviewed image?'
            )
            dlg.add_button('Cancel', Gtk.ResponseType.CANCEL)
            dlg.add_button('Overwrite', Gtk.ResponseType.OK)
            resp = dlg.run()
            dlg.destroy()
            if resp != Gtk.ResponseType.OK:
                return
            overwrite_note = 'overwrite at ' + _now_iso()

        # Disk space check (non-fatal: warns operator if < 100 MB free)
        out_dir = os.path.dirname(out_path)
        try:
            _chk = out_dir
            while _chk and not os.path.exists(_chk):
                _chk = os.path.dirname(_chk)
            if _chk:
                _st = os.statvfs(_chk)
                _free_mb = (_st.f_bavail * _st.f_frsize) / (1024 * 1024)
                if _free_mb < 100:
                    _dlg = Gtk.MessageDialog(
                        transient_for=self._dialog, modal=True,
                        message_type=Gtk.MessageType.WARNING,
                        buttons=Gtk.ButtonsType.NONE,
                        text='Low Disk Space Warning',
                    )
                    _dlg.format_secondary_text(
                        f'Only {_free_mb:.0f} MB free on the output volume.\n\n'
                        'Export may fail if space runs out mid-write.\n'
                        'Proceed anyway or cancel to free up space first?'
                    )
                    _dlg.add_button('Cancel', Gtk.ResponseType.CANCEL)
                    _dlg.add_button('Proceed', Gtk.ResponseType.OK)
                    _resp = _dlg.run()
                    _dlg.destroy()
                    if _resp != Gtk.ResponseType.OK:
                        return
        except Exception:
            pass  # non-fatal: skip disk check if statvfs unavailable

        self._log_op('export-start', out_path)

        # Pre-export: set crash-recovery sentinel
        entry['status']        = AssistantState.STATUS_EXPORTING
        entry['export_status'] = 'exporting'
        entry['last_updated']  = _now_iso()
        self.state.save_manifest()
        self._refresh_ui()

        # Ensure output directory exists
        try:
            os.makedirs(out_dir, exist_ok=True)
        except Exception as exc:
            self._export_failed(entry, 'Could not create output directory: ' + str(exc))
            return

        # Export via GIMP
        try:
            drawable, drawable_info = _resolve_active_drawable(image)
            if drawable is None:
                self._export_failed(
                    entry,
                    'Could not resolve active drawable for export '
                    f'({drawable_info}). Select a layer and retry.'
                )
                return
            _append_workflow_log(
                self.state.repo_root,
                'export-drawable-selected',
                details={
                    'output_path': out_path,
                    'drawable_lookup': drawable_info,
                    **self._active_image_state(image, drawable_info=drawable_info),
                },
            )
            Gimp.file_overwrite(
                Gimp.RunMode.NONINTERACTIVE,
                image,
                [drawable],
                Gio.File.new_for_path(out_path),
            )
        except Exception as exc:
            self._export_failed(entry, 'GIMP export failed: ' + str(exc))
            return

        # Verify output
        if not os.path.isfile(out_path):
            self._export_failed(entry, 'Output file does not exist after export')
            return
        out_size = os.path.getsize(out_path)
        if out_size == 0:
            self._export_failed(entry, 'Output file is empty (zero bytes)')
            return

        # Read dimensions from PNG binary header (no GIMP load needed)
        out_w, out_h = _read_png_dims(out_path)

        # Record success
        now = _now_iso()
        entry['status']        = AssistantState.STATUS_DONE
        entry['export_status'] = 'exported'
        entry['output_path']   = out_path
        entry['exported_at']   = now
        entry['output_size']   = out_size
        entry['output_width']  = out_w
        entry['output_height'] = out_h
        entry['last_updated']  = now
        if overwrite_note:
            entry['notes'].append(overwrite_note)
        self.state.save_manifest()
        _dim_detail = f'{out_w}x{out_h} {out_size} bytes -> {out_path}'
        self._log_op('export-done', _dim_detail)

        # Cleanup: delete review-source copy
        cleanup_msg = '  Review-source copy deleted.'
        try:
            if os.path.isfile(source_path):
                os.unlink(source_path)
                entry['cleanup_done'] = True
                entry['cleanup_at']   = _now_iso()
                self.state.save_manifest()
        except Exception as exc:
            cleanup_msg = '  Warning: could not delete review-source copy (see manifest).'
            entry['notes'].append('cleanup warning: ' + str(exc))
            self.state.save_manifest()

        # Advance to next pending image
        found = self.state.advance_to_next_pending()
        self.state.save_manifest()
        if found:
            self._open_image(self.state.current_image_path())
        self._refresh_ui()

        # Result summary
        if out_w and out_h:
            dim_msg = f'  {out_w} × {out_h} px  ·  {out_size:,} bytes'
        else:
            dim_msg = f'  {out_size:,} bytes'
        self._show_info(
            'Export Complete',
            f'Exported to:\n  {out_path}\n\n'
            f'{dim_msg}\n'
            f'{cleanup_msg}'
        )

    # -- Image queue helpers --------------------------------------------------

    def _advance_and_open(self):
        """Move to the next pending image and open it, or signal completion."""
        if self._queue_mode == 'revisit':
            found = self.state.open_next_revisit(wrap=False)
            if not found:
                self._queue_mode = 'pending'
                found = self.state.advance_to_next_pending()
        else:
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
        self._set_last_error(message)
        _append_workflow_log(
            self.state.repo_root,
            'ui-error',
            details={'message': message},
        )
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

    # -- Operation log -------------------------------------------------------

    def _log_op(self, action, detail=''):
        """Append a timestamped line to reports/assistant-operations.log."""
        if not self.state.repo_root:
            return
        log_path = os.path.join(
            self.state.repo_root, 'reports', 'assistant-operations.log'
        )
        entry = self.state.current_image_entry()
        name = os.path.basename(entry['path']) if entry else '-'
        line = (
            _now_iso() + '  |  ' + name + '  |  '
            + action + '  |  ' + detail + '\n'
        )
        self._record_recent_operation(action, detail)
        try:
            with open(log_path, 'a', encoding='utf-8') as fh:
                fh.write(line)
        except Exception:
            pass
        _append_workflow_log(
            self.state.repo_root,
            'operation',
            details={
                'action': action,
                'detail': detail,
                'image_name': name,
                'image_path': entry.get('path') if entry else None,
            },
        )

    # -- Keyboard shortcuts --------------------------------------------------

    def _on_key_press(self, widget, event):
        """Handle keyboard shortcuts for the main assistant dialog.

        No modifier:
            Left/Right — Prev/Next Step
            Enter      — Run current step action
            L  — Launch current step
            E  — Export PNG
            D  — Mark Done
            R  — Mark Revisit
            S  — Skip Image
            B  — Toggle Original/Current compare
            F5 — Rescan

        Ctrl/Alt:
            Ctrl+Right — Next Step
            Ctrl+Left  — Prev Step
            Ctrl+N     — Open Next Pending
        """
        key  = event.keyval
        mods = event.state & Gtk.accelerator_get_default_mod_mask()
        CTRL = Gdk.ModifierType.CONTROL_MASK
        ALT = Gdk.ModifierType.MOD1_MASK
        if mods == 0:
            if key == Gdk.KEY_Right:
                self._on_next_step(None)
                return True
            if key == Gdk.KEY_Left:
                self._on_prev_step(None)
                return True
            if key in (Gdk.KEY_Return, Gdk.KEY_KP_Enter):
                self._activate_current_step_action()
                return True
            if key in (Gdk.KEY_l, Gdk.KEY_L):
                self._on_launch_step(None)
                return True
            if key in (Gdk.KEY_e, Gdk.KEY_E):
                self._on_export_png()
                return True
            if key in (Gdk.KEY_d, Gdk.KEY_D):
                self._on_mark_done(None)
                return True
            if key in (Gdk.KEY_r, Gdk.KEY_R):
                self._on_mark_revisit(None)
                return True
            if key in (Gdk.KEY_s, Gdk.KEY_S):
                self._on_skip_image(None)
                return True
            if key in (Gdk.KEY_b, Gdk.KEY_B):
                self._on_toggle_compare(None)
                return True
            if key == Gdk.KEY_F5:
                self._on_rescan(None)
                return True
        elif mods in (CTRL, ALT):
            if key == Gdk.KEY_Right:
                self._on_next_step(None)
                return True
            if key == Gdk.KEY_Left:
                self._on_prev_step(None)
                return True
            if key in (Gdk.KEY_n, Gdk.KEY_N):
                self._advance_and_open()
                return True
        return False

    # -- Manifest safety tools -----------------------------------------------

    def _on_tools_clicked(self, btn):
        """Show the Tools dropdown menu."""
        menu = Gtk.Menu()

        item_repair = Gtk.MenuItem(label='\u21ba  Repair / Rebuild Manifest')
        item_repair.connect('activate', self._on_repair_manifest)
        menu.append(item_repair)

        item_summary = Gtk.MenuItem(label='\U0001f4ca  Show Summary Counts')
        item_summary.connect('activate', self._on_show_summary)
        menu.append(item_summary)

        item_errors = Gtk.MenuItem(label='\u26a0  Show Errors / Revisit Items')
        item_errors.connect('activate', self._on_show_errors)
        menu.append(item_errors)

        item_cleanup = Gtk.MenuItem(label='\U0001f9f9  Generate Cleanup Report')
        item_cleanup.connect('activate', self._on_generate_cleanup_report)
        menu.append(item_cleanup)

        menu.append(Gtk.SeparatorMenuItem())

        item_backup = Gtk.MenuItem(label='\U0001f4be  Backup Manifest Now')
        item_backup.connect('activate', self._on_backup_manifest)
        menu.append(item_backup)

        menu.show_all()
        try:
            menu.popup_at_widget(
                btn, Gdk.Gravity.SOUTH_WEST, Gdk.Gravity.NORTH_WEST, None
            )
        except Exception as exc:
            self._log_op('tools-popup-error', str(exc))
            self._show_info(
                'Tools Menu Unavailable',
                'Could not open the popup menu in this display/session backend.\n\n'
                'Use direct buttons: ↺ Rescan, Show Last Error, and Export/Done '
                'actions in the main assistant while this session is active.'
            )

    def _on_repair_manifest(self, _item=None):
        """Rescan source folder and normalize all manifest entries."""
        self.state.rescan()
        summary = self.state.enrich_source_metadata(log_event='repair-manifest-enrichment')
        self.state.save_manifest()
        self._log_op(
            'repair-manifest',
            'readable={0} dims={1} filesize={2} alpha={3} unreadable={4}'.format(
                summary.get('readable_pngs', 0),
                summary.get('updated_dimensions', 0),
                summary.get('updated_file_sizes', 0),
                summary.get('updated_alpha_flags', 0),
                summary.get('unreadable_pngs', 0),
            )
        )
        self._refresh_ui()
        self._show_info(
            'Manifest Repaired',
            f'Rescanned source folder and normalised all entries.\n\n'
            f'{self.state.total_count} images total\n'
            f'{self.state.pending_count} pending  \u00b7  '
            f'{self.state.done_count} done\n\n'
            f'Source metadata refreshed for {summary.get("readable_pngs", 0)} PNGs.'
        )

    def _on_show_summary(self, _item=None):
        """Show a modal dialog with per-status image counts."""
        statuses = [
            AssistantState.STATUS_PENDING,
            AssistantState.STATUS_DONE,
            AssistantState.STATUS_REVISIT,
            AssistantState.STATUS_SKIPPED,
            AssistantState.STATUS_ERROR,
            AssistantState.STATUS_MISSING,
            AssistantState.STATUS_EXPORTING,
        ]
        counts = {}
        for e in self.state.queue:
            s = e.get('status', 'unknown')
            counts[s] = counts.get(s, 0) + 1
        lines = [f'Total images: {self.state.total_count}\n']
        for s in statuses:
            n = counts.get(s, 0)
            if n > 0:
                lines.append(f'  {s}: {n}')
        for s, n in counts.items():
            if s not in statuses:
                lines.append(f'  {s}: {n}')
        self._show_info('Queue Summary', '\n'.join(lines))

    def _on_show_errors(self, _item=None):
        """Show a modal list of ERROR, REVISIT, and MISSING images."""
        problem_statuses = (
            AssistantState.STATUS_ERROR,
            AssistantState.STATUS_REVISIT,
            AssistantState.STATUS_MISSING,
        )
        problems = [
            e for e in self.state.queue
            if e.get('status') in problem_statuses
        ]
        if not problems:
            self._show_info(
                'No Problems Found',
                'No images are marked as ERROR, REVISIT, or MISSING.'
            )
            return
        lines = []
        for e in problems:
            lines.append(
                f'[{e.get("status", "?").upper()}]  '
                f'{os.path.basename(e["path"])}'
            )
            for note in e.get('notes', [])[-2:]:
                lines.append(f'    \u2192 {note}')
        self._show_info(
            f'Problems ({len(problems)} images)',
            '\n'.join(lines)
        )

    def _on_backup_manifest(self, _item=None):
        """Copy the current manifest to a timestamped backup file."""
        if not self.state._manifest_path:
            self._show_error('No manifest path configured.')
            return
        if not os.path.isfile(self.state._manifest_path):
            self._show_error(
                'Manifest file does not exist yet.\n'
                'Process at least one image to create it.'
            )
            return
        ts = datetime.datetime.now().strftime('%Y%m%d%H%M%S')
        backup_path = self.state._manifest_path + '.bak.' + ts
        try:
            shutil.copy2(self.state._manifest_path, backup_path)
            self._log_op('backup-manifest', backup_path)
            self._show_info(
                'Backup Created',
                f'Manifest backed up to:\n{backup_path}'
            )
        except Exception as exc:
            self._show_error(f'Backup failed:\n{exc}')

    def _on_generate_cleanup_report(self, _item=None):
        result = self.state.generate_cleanup_reports()
        if not result:
            self._show_error('Could not generate cleanup report (repository path missing).')
            return
        data = result.get('data', {})
        self._log_op(
            'cleanup-report',
            f'pending={data.get("pending_count", 0)} '
            f'revisit={data.get("revisit_count", 0)} '
            f'error={data.get("error_count", 0)} '
            f'never_rendered={data.get("never_rendered_count", 0)}'
        )
        self._show_info(
            'Cleanup Report Generated',
            f'JSON: {result["json_path"]}\n'
            f'Markdown: {result["md_path"]}\n\n'
            f'Pending: {data.get("pending_count", 0)}\n'
            f'Revisit: {data.get("revisit_count", 0)}\n'
            f'Error: {data.get("error_count", 0)}\n'
            f'Never rendered: {data.get("never_rendered_count", 0)}\n'
            f'Duplicate paths: {data.get("duplicate_path_count", 0)}'
        )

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


# ---------------------------------------------------------------------------
# Module-level run function
#
# Must be a plain callable (not a bound method) — matches the pattern used
# by all GIMP 3 built-in Python plugins (python-console, foggify, etc.).
# Signature for Gimp.Procedure: (procedure, config, data)
# ---------------------------------------------------------------------------

def _cookbook_assistant_run(procedure, config, run_data):
    """GIMP 3 run callback for cookbook-workflow-assistant."""
    try:
        with open('/tmp/cookbook-gimp-plugin.log', 'a') as _f:
            _f.write('[cookbook-assistant] _cookbook_assistant_run() invoked\n')
    except Exception:
        pass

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

    state = AssistantState(source_dir, repo_root=repo_root)
    state.load_manifest()
    state.save_manifest()  # record launch event / register new images

    assistant = AssistantDialog(state)
    assistant.run()

    return procedure.new_return_values(
        Gimp.PDBStatusType.SUCCESS,
        GLib.Error(),
    )


class CookbookAssistant(Gimp.PlugIn):
    """Backcountry Cookbook GIMP Workflow Assistant.

    Registers the procedure ``cookbook-workflow-assistant`` accessible via::

        Filters → Backcountry Cookbook → Cookbook Workflow Assistant…

    Gimp.Procedure is always-sensitive by default — no set_sensitivity_mask
    needed.  Available even when no image is currently open in GIMP.
    """

    # Required in GIMP 3.2: return (use_i18n, gettext_domain, locale_dir)
    def do_set_i18n(self, name):
        return True, 'gimp30-python', None

    def do_query_procedures(self):
        try:
            with open('/tmp/cookbook-gimp-plugin.log', 'a') as _f:
                _f.write('[cookbook-assistant] do_query_procedures() called\n')
        except Exception:
            pass
        return [PROCEDURE_NAME]

    def do_create_procedure(self, name):
        if name != PROCEDURE_NAME:
            return None

        try:
            with open('/tmp/cookbook-gimp-plugin.log', 'a') as _f:
                _f.write(f'[cookbook-assistant] do_create_procedure({name!r}) called\n')
        except Exception:
            pass

        procedure = Gimp.Procedure.new(
            self,
            name,
            Gimp.PDBProcType.PLUGIN,
            _cookbook_assistant_run,   # module-level function — required pattern
            None,
        )
        procedure.set_menu_label(MENU_LABEL)
        procedure.set_documentation(
            'Backcountry Cookbook Workflow Assistant',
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

        # Required for any <Image>/... menu path: GIMP enforces that the
        # procedure accepts a run-mode argument (GimpRunMode).  Without it,
        # add_menu_path raises "does not take standard Image plug-in arguments".
        procedure.add_enum_argument(
            'run-mode',
            'Run mode',
            'The run mode',
            Gimp.RunMode,
            Gimp.RunMode.INTERACTIVE,
            GObject.ParamFlags.READWRITE,
        )

        # Explicitly allow the menu item when no image is open.
        # ALWAYS = all sensitivity bits set.
        procedure.set_sensitivity_mask(Gimp.ProcedureSensitivityMask.ALWAYS)

        # Register under Filters → Backcountry Cookbook (image-window menu bar).
        # The <Image>/Filters hierarchy is accessible even without an open image
        # via the GIMP application menu bar when sensitivity mask includes NO_IMAGE.
        procedure.add_menu_path(MENU_PATH)

        return procedure


Gimp.main(CookbookAssistant.__gtype__, sys.argv)
