from __future__ import annotations

import json
import tempfile
import traceback
from pathlib import Path

from PySide6.QtCore import Qt, QSize
from PySide6.QtGui import QColor, QImage, QImageReader, QKeySequence, QPixmap, QShortcut
from PySide6.QtWidgets import (
    QApplication,
    QCheckBox,
    QColorDialog,
    QComboBox,
    QDoubleSpinBox,
    QFileDialog,
    QFormLayout,
    QFrame,
    QGraphicsPixmapItem,
    QGraphicsScene,
    QGraphicsView,
    QGroupBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QScrollArea,
    QSpinBox,
    QSplitter,
    QTextEdit,
    QVBoxLayout,
    QWidget,
)

from .analysis import analyze_image, build_recommendations
from .config import ToolPaths
from .pipeline import AdjustmentSettings, ImageMagickError, ensure_magick_available, run_magick, verify_export
from .state import ExportResult, WorkflowState

# ---------------------------------------------------------------------------
# Dark theme stylesheet
# ---------------------------------------------------------------------------

DARK_QSS = """
QMainWindow, QWidget, QDialog {
    background-color: #1c1c1c;
    color: #e0e0e0;
    font-size: 12px;
}
QGroupBox {
    border: 1px solid #3a3a3a;
    border-radius: 4px;
    margin-top: 8px;
    padding-top: 4px;
    color: #a0a0a0;
    font-weight: bold;
    font-size: 11px;
}
QGroupBox::title {
    subcontrol-origin: margin;
    subcontrol-position: top left;
    left: 8px;
    padding: 0 4px;
}
QDoubleSpinBox, QSpinBox, QLineEdit {
    background: #2a2a2a;
    border: 1px solid #444;
    border-radius: 3px;
    color: #e0e0e0;
    padding: 2px 4px;
    min-width: 70px;
    selection-background-color: #1565c0;
}
QDoubleSpinBox:focus, QSpinBox:focus, QLineEdit:focus {
    border-color: #4db6ac;
    outline: none;
}
QDoubleSpinBox::up-button, QDoubleSpinBox::down-button,
QSpinBox::up-button, QSpinBox::down-button {
    background: #333;
    border: none;
    width: 14px;
}
QDoubleSpinBox::up-button:hover, QDoubleSpinBox::down-button:hover,
QSpinBox::up-button:hover, QSpinBox::down-button:hover {
    background: #444;
}
QDoubleSpinBox[modified="true"], QSpinBox[modified="true"] {
    background: #2a2000;
    border-color: #c8a000;
    color: #ffe082;
}
QLineEdit[modified="true"] {
    background: #2a2000;
    border-color: #c8a000;
    color: #ffe082;
}
QCheckBox[modified="true"] {
    color: #c8a000;
    font-weight: bold;
}
QCheckBox::indicator {
    width: 14px;
    height: 14px;
    background: #2a2a2a;
    border: 1px solid #555;
    border-radius: 2px;
}
QCheckBox::indicator:checked {
    background: #4db6ac;
    border-color: #4db6ac;
}
QCheckBox::indicator[modified="true"] {
    border-color: #c8a000;
}
QComboBox {
    background: #2a2a2a;
    border: 1px solid #444;
    border-radius: 3px;
    color: #e0e0e0;
    padding: 2px 4px;
    min-width: 80px;
}
QComboBox:focus { border-color: #4db6ac; }
QComboBox::drop-down { border: none; width: 18px; background: #333; }
QComboBox QAbstractItemView {
    background: #2a2a2a;
    border: 1px solid #555;
    selection-background-color: #1565c0;
    color: #e0e0e0;
}
QComboBox[modified="true"] {
    background: #2a2000;
    border-color: #c8a000;
    color: #ffe082;
}
QPushButton {
    background: #2e2e2e;
    border: 1px solid #4a4a4a;
    border-radius: 4px;
    padding: 4px 10px;
    color: #d0d0d0;
}
QPushButton:hover { background: #3a3a3a; border-color: #666; }
QPushButton:pressed { background: #1a1a1a; }
QPushButton:disabled { color: #555; border-color: #333; }
QPushButton#export_btn {
    background: #1a3a1e;
    border: 1px solid #2e7d32;
    color: #a5d6a7;
    font-weight: bold;
    padding: 6px 12px;
}
QPushButton#export_btn:hover { background: #2e7d32; color: #e8f5e9; }
QPushButton#export_btn[ready="warn"] {
    background: #3a2a00;
    border-color: #c8a000;
    color: #ffe082;
}
QPushButton#export_btn[ready="block"] {
    background: #3a1a1a;
    border-color: #c62828;
    color: #ef9a9a;
}
QPushButton#reset_btn {
    background: #2a1a00;
    border-color: #6d4c41;
    color: #bcaaa4;
}
QPushButton#reset_btn:hover { background: #3e2723; border-color: #8d6e63; }
QPushButton#apply_btn {
    background: #0d2a3a;
    border-color: #0277bd;
    color: #81d4fa;
}
QPushButton#apply_btn:hover { background: #0277bd; color: #e1f5fe; }
QPushButton#color_pick_btn {
    min-width: 28px;
    max-width: 28px;
    padding: 2px;
    border-radius: 3px;
}
QListWidget {
    background: #222;
    border: 1px solid #3a3a3a;
    alternate-background-color: #272727;
    outline: none;
}
QListWidget::item { padding: 2px 4px; }
QListWidget::item:selected { background: #1565c0; color: #fff; }
QListWidget::item:hover { background: #2d2d2d; }
QScrollArea { border: none; background: transparent; }
QScrollBar:vertical {
    background: #222;
    width: 8px;
    margin: 0;
}
QScrollBar::handle:vertical {
    background: #484848;
    min-height: 20px;
    border-radius: 4px;
}
QScrollBar::handle:vertical:hover { background: #5a5a5a; }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0; }
QScrollBar:horizontal {
    background: #222;
    height: 8px;
}
QScrollBar::handle:horizontal {
    background: #484848;
    min-width: 20px;
    border-radius: 4px;
}
QScrollBar::add-line:horizontal, QScrollBar::sub-line:horizontal { width: 0; }
QSplitter::handle { background: #333; }
QSplitter::handle:horizontal { width: 2px; }
QLabel { color: #d8d8d8; }
QLabel#status_label { color: #80cbc4; font-size: 11px; }
QLabel#target_label { color: #a5d6a7; font-size: 11px; }
QLabel#readiness_label { font-size: 11px; font-weight: bold; }
QTextEdit {
    background: #212121;
    border: 1px solid #333;
    border-radius: 3px;
    color: #c8c8c8;
    font-size: 11px;
    font-family: monospace;
    selection-background-color: #1565c0;
}
QToolTip {
    background: #2d2d2d;
    color: #e0e0e0;
    border: 1px solid #666;
    padding: 4px 6px;
    border-radius: 3px;
}
"""

STATUS_COLORS: dict[str, str] = {
    "pending": "#d0d0d0",
    "done": "#66bb6a",
    "revisit": "#ffc107",
    "skipped": "#757575",
    "error": "#ef5350",
    "missing": "#ef5350",
    "exporting": "#4db6ac",
}
STATUS_ICONS: dict[str, str] = {
    "pending": "○",
    "done": "✓",
    "revisit": "↺",
    "skipped": "–",
    "error": "✗",
    "missing": "✗",
    "exporting": "⟳",
}

PIPELINE_STEPS: list[dict] = [
    {
        "id": "crop",
        "label": "① Crop / Trim",
        "tooltip": (
            "Trim transparent borders and/or crop to a specific region.\n"
            "Applied FIRST — operates on original geometry before any colour corrections.\n"
            "Keeping geometry operations first prevents colour adjustments from affecting\n"
            "pixels you intend to remove."
        ),
        "fields": ["trim", "crop_enabled"],
    },
    {
        "id": "auto_correct",
        "label": "② Auto-Correct",
        "tooltip": (
            "Normalize expands the full tonal range to 0-255 automatically.\n"
            "Contrast Stretch clips the darkest 0.5% and brightest 0.5% then expands.\n"
            "Applied BEFORE manual Levels -- do not use both together."
        ),
        "fields": ["normalize", "contrast_stretch"],
    },
    {
        "id": "levels",
        "label": "③ Levels & Gamma",
        "tooltip": (
            "Set the black point, white point, and midpoint of the tonal range.\n"
            "Gamma corrects the midtone curve independently.\n"
            "Applied BEFORE Brightness/Contrast -- establishes the tonal range\n"
            "that Brightness/Contrast then fine-tunes."
        ),
        "fields": ["levels_black", "levels_midpoint", "levels_white", "gamma"],
    },
    {
        "id": "tone",
        "label": "④ Brightness / Contrast",
        "tooltip": (
            "Fine-tune overall lightness and contrast AFTER the tonal range\n"
            "is established by Levels. Avoid large values here; prefer Levels\n"
            "for structural corrections."
        ),
        "fields": ["brightness", "contrast"],
    },
    {
        "id": "color",
        "label": "⑤ Colour",
        "tooltip": (
            "Saturation, hue rotation, and colorize tint.\n"
            "Applied AFTER luminance corrections so colour shifts do not\n"
            "interact with unfinished tonal adjustments."
        ),
        "fields": ["saturation", "hue", "colorize_enabled", "colorize_strength"],
    },
    {
        "id": "resize",
        "label": "⑥ Resize",
        "tooltip": (
            "Rescale using Lanczos filter.\n"
            "Applied AFTER all colour/tone corrections -- all adjustments operate\n"
            "at full source resolution, then the image is downsampled, giving\n"
            "Lanczos the maximum pixel information to work with."
        ),
        "fields": ["resize_mode", "resize_percent", "resize_width", "resize_height"],
    },
    {
        "id": "sharpen",
        "label": "⑦ Sharpen",
        "tooltip": (
            "Unsharp Mask applied AFTER resize.\n"
            "Sharpening at the final output resolution is critical -- sharpening\n"
            "before downscaling is blurred away by the resize filter.\n"
            "Amount 0.6-1.5 is typical; Radius 0.5-1.0; Sigma 0.4-0.8."
        ),
        "fields": ["sharpen_amount", "sharpen_radius", "sharpen_sigma", "sharpen_threshold"],
    },
    {
        "id": "output",
        "label": "⑧ Padding / PPI",
        "tooltip": (
            "Add a transparent padding border (px) around the final image.\n"
            "Embed 300 PPI metadata for print-ready output.\n"
            "Applied LAST -- padding and metadata are output decorations."
        ),
        "fields": ["padding", "set_300_ppi"],
    },
]

_DEFAULTS = AdjustmentSettings()


class PreviewView(QGraphicsView):
    _BG_PRESETS: list = [
        ("#f0ebe0", "off-white"),
        ("#e8e8e8", "light grey"),
        ("#141414", "dark"),
    ]

    def __init__(self) -> None:
        super().__init__()
        self._scene = QGraphicsScene(self)
        self._pixmap_item = QGraphicsPixmapItem()
        self._scene.addItem(self._pixmap_item)
        self.setScene(self._scene)
        self.setDragMode(QGraphicsView.ScrollHandDrag)
        self.setTransformationAnchor(QGraphicsView.AnchorUnderMouse)
        self._bg_index = 0
        self.setBackgroundBrush(QColor(self._BG_PRESETS[0][0]))
        self.setFrameShape(QFrame.NoFrame)
        self._zoom = 1.0

    def cycle_background(self) -> str:
        """Cycle through preset background colours; returns the colour name."""
        self._bg_index = (self._bg_index + 1) % len(self._BG_PRESETS)
        color, name = self._BG_PRESETS[self._bg_index]
        self.setBackgroundBrush(QColor(color))
        return name

    def set_pixmap(self, pixmap: QPixmap) -> None:
        self._pixmap_item.setPixmap(pixmap)
        self._scene.setSceneRect(self._pixmap_item.boundingRect())
        self.fitInView(self._pixmap_item, Qt.KeepAspectRatio)
        self._zoom = 1.0

    def wheelEvent(self, event):
        if event.angleDelta().y() == 0:
            return
        factor = 1.15 if event.angleDelta().y() > 0 else 1 / 1.15
        self._zoom *= factor
        self.scale(factor, factor)

    def reset_zoom(self) -> None:
        if not self._pixmap_item.pixmap().isNull():
            self.fitInView(self._pixmap_item, Qt.KeepAspectRatio)
            self._zoom = 1.0


class MainWindow(QMainWindow):
    def __init__(self, state: WorkflowState, paths: ToolPaths):
        super().__init__()
        self.state = state
        self.paths = paths
        self.preview_path = Path(
            tempfile.mkstemp(
                prefix="image-workflow-preview-",
                suffix=".png",
                dir=tempfile.gettempdir(),
            )[1]
        )
        self.presets = self._load_presets()
        self._preview_rendered = False

        self.setWindowTitle("Backcountry Cookbook -- Image Workflow Tool")
        self.resize(1480, 900)

        QApplication.instance().setStyleSheet(DARK_QSS)

        self._build_ui()
        self._bind_shortcuts()
        self._setup_change_tracking()
        self._populate_queue()

        if self.state.total:
            self._load_entry(self.state.index)
        else:
            self.status_label.setText(
                "Queue is empty -- add PNG files to assets/images-review-source/"
            )

    def closeEvent(self, event):
        try:
            self.preview_path.unlink(missing_ok=True)
        finally:
            super().closeEvent(event)

    # --- UI construction ---

    def _build_ui(self) -> None:
        root = QWidget(self)
        main_layout = QVBoxLayout(root)
        main_layout.setContentsMargins(6, 6, 6, 4)
        main_layout.setSpacing(4)

        # Top status bar
        top = QHBoxLayout()
        top.setSpacing(8)

        self.status_label = QLabel("")
        self.status_label.setObjectName("status_label")
        self.status_label.setTextInteractionFlags(Qt.TextSelectableByMouse)
        self.status_label.setToolTip("Queue totals: counts pending/done/revisit/error images")
        top.addWidget(self.status_label, 2)

        self.render_target_label = QLabel("")
        self.render_target_label.setObjectName("target_label")
        self.render_target_label.setTextInteractionFlags(Qt.TextSelectableByMouse)
        self.render_target_label.setToolTip("Required and recommended pixel dimensions for this image render target")
        top.addWidget(self.render_target_label, 2)

        self.readiness_label = QLabel("")
        self.readiness_label.setObjectName("readiness_label")
        self.readiness_label.setToolTip("Export readiness -- green=ready, amber=warnings, red=blocked")
        top.addWidget(self.readiness_label, 1)

        rescan_btn = QPushButton("Rescan")
        rescan_btn.setToolTip("Re-scan assets/images-review-source/ for new or removed files (preserves status)")
        rescan_btn.clicked.connect(self._rescan)
        top.addWidget(rescan_btn)

        help_btn = QPushButton("?")
        help_btn.setFixedWidth(28)
        help_btn.setToolTip("Show keyboard shortcuts")
        help_btn.clicked.connect(self._show_help)
        top.addWidget(help_btn)

        main_layout.addLayout(top)

        splitter = QSplitter(Qt.Horizontal)

        # LEFT: queue list + navigation
        left = QWidget()
        left_layout = QVBoxLayout(left)
        left_layout.setContentsMargins(0, 0, 4, 0)
        left_layout.setSpacing(4)

        jump_row = QHBoxLayout()
        jump_row.setSpacing(4)
        lbl = QLabel("Image #")
        lbl.setToolTip("Jump directly to a queue position by number")
        self.jump_spin = QSpinBox()
        self.jump_spin.setMinimum(1)
        self.jump_spin.setMaximum(max(1, self.state.total))
        self.jump_spin.setToolTip("Enter image number and press Jump (or Ctrl+J)")
        jump_btn = QPushButton("Jump")
        jump_btn.setToolTip("Jump to the entered image number")
        jump_btn.clicked.connect(self._jump_to)
        jump_row.addWidget(lbl)
        jump_row.addWidget(self.jump_spin, 1)
        jump_row.addWidget(jump_btn)
        left_layout.addLayout(jump_row)

        self.queue_list = QListWidget()
        self.queue_list.setToolTip(
            "Image queue -- colour indicates status:\n"
            "  green=done  amber=revisit  grey=skipped  red=error"
        )
        self.queue_list.currentRowChanged.connect(self._load_entry)
        left_layout.addWidget(self.queue_list, 1)

        nav_row = QHBoxLayout()
        nav_row.setSpacing(4)
        self.prev_btn = QPushButton("<- Prev")
        self.next_btn = QPushButton("Next ->")
        self.prev_btn.setToolTip("Previous image  [Left / P]")
        self.next_btn.setToolTip("Next image  [Right / N]")
        self.prev_btn.clicked.connect(self._prev_image)
        self.next_btn.clicked.connect(self._next_image)
        nav_row.addWidget(self.prev_btn)
        nav_row.addWidget(self.next_btn)
        left_layout.addLayout(nav_row)

        action_row = QHBoxLayout()
        action_row.setSpacing(4)
        revisit_btn = QPushButton("Revisit")
        revisit_btn.setToolTip("Mark this image for re-processing  [R]")
        revisit_btn.clicked.connect(lambda: self._set_status(WorkflowState.STATUS_REVISIT))
        skip_btn = QPushButton("Skip")
        skip_btn.setToolTip("Mark this image as intentionally skipped  [S]")
        skip_btn.clicked.connect(lambda: self._set_status(WorkflowState.STATUS_SKIPPED))
        action_row.addWidget(revisit_btn)
        action_row.addWidget(skip_btn)
        left_layout.addLayout(action_row)

        splitter.addWidget(left)

        # CENTER: preview + metrics
        center = QWidget()
        center_layout = QVBoxLayout(center)
        center_layout.setContentsMargins(0, 0, 0, 0)
        center_layout.setSpacing(4)

        self.preview_view = PreviewView()
        self.preview_view.setMinimumWidth(400)
        center_layout.addWidget(self.preview_view, 1)

        preview_row = QHBoxLayout()
        preview_row.setSpacing(6)

        self.show_original_checkbox = QCheckBox("Show original")
        self.show_original_checkbox.setToolTip("Toggle between original and processed preview  [B]")
        self.show_original_checkbox.stateChanged.connect(self._refresh_preview_display)
        preview_row.addWidget(self.show_original_checkbox)

        self.hires_checkbox = QCheckBox("Hi-res preview")
        self.hires_checkbox.setToolTip(
            "Use full source resolution for preview (slow but pixel-accurate).\n"
            "Unchecked = fast 1800px thumbnail  [F]"
        )
        preview_row.addWidget(self.hires_checkbox)

        bg_btn = QPushButton("BG")
        bg_btn.setFixedWidth(36)
        bg_btn.setToolTip(
            "Cycle preview background: off-white / light grey / dark  [G]\n"
            "Helps evaluate alpha-channel and transparent images accurately."
        )
        bg_btn.clicked.connect(self._cycle_preview_bg)
        preview_row.addWidget(bg_btn)

        reset_zoom_btn = QPushButton("Reset Zoom")
        reset_zoom_btn.setToolTip("Fit preview to window")
        reset_zoom_btn.clicked.connect(self.preview_view.reset_zoom)
        preview_row.addWidget(reset_zoom_btn)

        preview_btn = QPushButton("Render Preview")
        preview_btn.setToolTip("Apply current settings and render preview  [Ctrl+Enter / Space]")
        preview_btn.clicked.connect(self._render_preview)
        preview_row.addWidget(preview_btn)

        preview_row.addStretch(1)
        center_layout.addLayout(preview_row)

        self.metrics_text = QTextEdit()
        self.metrics_text.setReadOnly(True)
        self.metrics_text.setMaximumHeight(130)
        self.metrics_text.setToolTip("Image metrics and analysis recommendations for this image")
        center_layout.addWidget(self.metrics_text)

        splitter.addWidget(center)

        # RIGHT: controls panel (scrollable)
        right_scroll = QScrollArea()
        right_scroll.setWidgetResizable(True)
        right_scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        controls = QWidget()
        controls_layout = QVBoxLayout(controls)
        controls_layout.setContentsMargins(4, 4, 8, 4)
        controls_layout.setSpacing(6)

        controls_layout.addWidget(self._build_pipeline_panel())
        controls_layout.addWidget(self._build_presets_group())
        controls_layout.addWidget(self._build_tone_group())
        controls_layout.addWidget(self._build_color_group())
        controls_layout.addWidget(self._build_geometry_group())
        controls_layout.addWidget(self._build_sharpen_group())
        controls_layout.addWidget(self._build_option_group())

        action_grp = QGroupBox("Actions")
        action_layout = QVBoxLayout(action_grp)
        action_layout.setSpacing(4)

        apply_btn = QPushButton("Apply All Suggestions")
        apply_btn.setObjectName("apply_btn")
        apply_btn.setToolTip(
            "Apply all suggested values from the analysis panel to the controls, then render preview.\n"
            "Ctrl+A -- use as a starting point; adjust manually from there."
        )
        apply_btn.clicked.connect(self._apply_suggested_values)
        action_layout.addWidget(apply_btn)

        row2 = QHBoxLayout()
        reuse_btn = QPushButton("Reuse Last Exported")
        reuse_btn.setToolTip("Copy the adjustment settings from the most recently exported image")
        reuse_btn.clicked.connect(self._reuse_last_exported)

        reset_btn = QPushButton("Reset All")
        reset_btn.setObjectName("reset_btn")
        reset_btn.setToolTip("Reset every control back to its default value  [Z]")
        reset_btn.clicked.connect(self._reset_settings)

        row2.addWidget(reuse_btn)
        row2.addWidget(reset_btn)
        action_layout.addLayout(row2)
        controls_layout.addWidget(action_grp)

        export_grp = QGroupBox("Export")
        export_layout = QVBoxLayout(export_grp)
        export_layout.setSpacing(4)

        self.cleanup_checkbox = QCheckBox("Delete source after verified export")
        self.cleanup_checkbox.setChecked(True)
        self.cleanup_checkbox.setToolTip(
            "Remove the file from images-review-source/ once the export is verified.\n"
            "Keeps the source folder clean as you progress through the queue."
        )
        export_layout.addWidget(self.cleanup_checkbox)

        self.export_btn = QPushButton("Export Verified PNG")
        self.export_btn.setObjectName("export_btn")
        self.export_btn.setToolTip("Apply all settings, export to images-optimized/, and verify PNG integrity  [E]")
        self.export_btn.clicked.connect(self._export_current)
        export_layout.addWidget(self.export_btn)

        refresh_btn = QPushButton("Refresh Analysis")
        refresh_btn.setToolTip("Re-analyse the source image and update recommendations")
        refresh_btn.clicked.connect(self._refresh_analysis)
        export_layout.addWidget(refresh_btn)

        controls_layout.addWidget(export_grp)
        controls_layout.addStretch(1)

        right_scroll.setWidget(controls)
        splitter.addWidget(right_scroll)

        splitter.setSizes([240, 680, 440])
        main_layout.addWidget(splitter, 1)

        self.setCentralWidget(root)

    def _build_pipeline_panel(self) -> QGroupBox:
        group = QGroupBox("Pipeline -- Operation Order")
        group.setToolTip(
            "Shows the 8 processing stages in the order they are applied.\n"
            "Amber dot = stage has non-default settings and will run.\n"
            "Grey dot = stage is at defaults and will be skipped."
        )
        layout = QVBoxLayout(group)
        layout.setSpacing(2)
        layout.setContentsMargins(6, 4, 6, 4)

        self._step_indicators: dict[str, QLabel] = {}
        self._step_summaries: dict[str, QLabel] = {}

        for step in PIPELINE_STEPS:
            row = QHBoxLayout()
            row.setSpacing(6)

            dot = QLabel("*")
            dot.setFixedWidth(14)
            dot.setAlignment(Qt.AlignCenter)
            dot.setToolTip(step["tooltip"])

            name_lbl = QLabel(step["label"])
            name_lbl.setFixedWidth(148)
            name_lbl.setToolTip(step["tooltip"])

            summary_lbl = QLabel("--")
            summary_lbl.setStyleSheet("color: #606060; font-size: 11px;")
            summary_lbl.setToolTip(step["tooltip"])

            row.addWidget(dot)
            row.addWidget(name_lbl)
            row.addWidget(summary_lbl, 1)
            layout.addLayout(row)

            self._step_indicators[step["id"]] = dot
            self._step_summaries[step["id"]] = summary_lbl

        return group

    def _build_presets_group(self) -> QGroupBox:
        group = QGroupBox("Presets")
        layout = QHBoxLayout(group)
        layout.setSpacing(4)
        self.preset_combo = QComboBox()
        self.preset_combo.addItem("<no preset>")
        self.preset_combo.setToolTip("Select a saved preset to load its settings")
        for name in sorted(self.presets.keys()):
            self.preset_combo.addItem(name)
        load_preset = QPushButton("Load")
        load_preset.setToolTip("Apply the selected preset settings to all controls")
        load_preset.clicked.connect(self._load_selected_preset)
        save_preset = QPushButton("Save...")
        save_preset.setToolTip("Save the current control values as a named preset")
        save_preset.clicked.connect(self._save_preset)
        layout.addWidget(self.preset_combo, 1)
        layout.addWidget(load_preset)
        layout.addWidget(save_preset)
        return group

    def _build_tone_group(self) -> QGroupBox:
        group = QGroupBox("Tone  (steps 3 -> 4)")
        form = QFormLayout(group)
        form.setSpacing(3)

        self.brightness_spin = self._double_spin(-100, 100, 0.5)
        self.brightness_spin.setToolTip(
            "Brightness -- fine-tune overall lightness AFTER setting Levels.\n"
            "Applied in step 4. Range +-100. Default 0."
        )

        self.contrast_spin = self._double_spin(-100, 100, 0.5)
        self.contrast_spin.setToolTip(
            "Contrast -- fine-tune tonal spread AFTER Levels.\n"
            "Applied in step 4. Range +-100. Default 0."
        )

        self.level_black_spin = self._double_spin(0, 254, 0.5)
        self.level_black_spin.setToolTip(
            "Levels Black Point -- pixels at or below this value are mapped to black.\n"
            "Raises the shadow floor to remove haze. Applied in step 3 (before Brightness).\n"
            "Typical range 0-30 for lightly veiled images."
        )

        self.level_mid_spin = self._double_spin(0.1, 9.99, 0.01, 1.0)
        self.level_mid_spin.setToolTip(
            "Levels Midpoint -- gamma-like midtone control within the levels operation.\n"
            "Values < 1.0 brighten midtones; > 1.0 darken. Applied in step 3."
        )

        self.level_white_spin = self._double_spin(1, 255, 0.5, 255.0)
        self.level_white_spin.setToolTip(
            "Levels White Point -- pixels at or above this value are mapped to white.\n"
            "Lowers the highlight ceiling to recover compressed highlights. Applied in step 3.\n"
            "Typical range 220-255."
        )

        self.gamma_spin = self._double_spin(0.1, 9.99, 0.01, 1.0)
        self.gamma_spin.setToolTip(
            "Gamma -- pure midtone correction independent of black/white points.\n"
            "< 1.0 darkens midtones; > 1.0 brightens. Applied in step 3 after Levels.\n"
            "Typical range 0.8-1.4."
        )

        form.addRow(self._lbl("Brightness", "Fine-tune overall lightness (step 4)"), self.brightness_spin)
        form.addRow(self._lbl("Contrast", "Fine-tune tonal spread (step 4)"), self.contrast_spin)
        form.addRow(self._lbl("Levels Black", "Shadow floor -- remove haze (step 3)"), self.level_black_spin)
        form.addRow(self._lbl("Levels Midpoint", "Midtone within levels (step 3)"), self.level_mid_spin)
        form.addRow(self._lbl("Levels White", "Highlight ceiling (step 3)"), self.level_white_spin)
        form.addRow(self._lbl("Gamma", "Pure midtone curve (step 3)"), self.gamma_spin)
        return group

    def _build_color_group(self) -> QGroupBox:
        group = QGroupBox("Colour  (step 5)")
        form = QFormLayout(group)
        form.setSpacing(3)

        self.saturation_spin = self._double_spin(-100, 100, 0.5)
        self.saturation_spin.setToolTip(
            "Saturation -- amount by which to shift colour vividness.\n"
            "Negative = desaturate toward grey; Positive = boost vibrancy.\n"
            "Applied in step 5 after luminance is finalised. Range +-100."
        )

        self.hue_spin = self._double_spin(-180, 180, 1.0)
        self.hue_spin.setToolTip(
            "Hue Rotation -- shift all hues by this many degrees on the colour wheel.\n"
            "Rarely needed for recipe photos; useful for correcting colour casts.\n"
            "Range +-180 degrees."
        )

        self.colorize_check = QCheckBox("Enable Colorize")
        self.colorize_check.setToolTip(
            "Blend a flat colour tint over the image.\n"
            "Useful for stylistic warm/cool treatment. Controlled by Tint Colour + Strength below."
        )

        color_row = QHBoxLayout()
        color_row.setSpacing(4)
        self.colorize_color_edit = QLineEdit("#8b6a4e")
        self.colorize_color_edit.setToolTip("Hex colour code for the tint (e.g. #8b6a4e for warm brown)")
        self.colorize_color_edit.setMaximumWidth(90)
        self._color_preview_btn = QPushButton()
        self._color_preview_btn.setObjectName("color_pick_btn")
        self._color_preview_btn.setToolTip("Click to open colour picker")
        self._color_preview_btn.setFixedSize(QSize(28, 22))
        self._update_color_preview_btn()
        self._color_preview_btn.clicked.connect(self._pick_colorize_color)
        self.colorize_color_edit.textChanged.connect(lambda _: self._update_color_preview_btn())
        color_row.addWidget(self.colorize_color_edit)
        color_row.addWidget(self._color_preview_btn)
        color_row.addStretch(1)

        self.colorize_strength_spin = self._double_spin(0, 100, 0.5)
        self.colorize_strength_spin.setToolTip(
            "Tint Strength -- 0 = no effect, 100 = solid colour fill.\n"
            "Typically 5-25% for a natural treatment."
        )

        form.addRow(self._lbl("Saturation", "Colour vividness (step 5)"), self.saturation_spin)
        form.addRow(self._lbl("Hue Rotation", "Hue wheel shift (step 5)"), self.hue_spin)
        form.addRow(self.colorize_check)
        form.addRow(self._lbl("Tint Colour", "Hex colour + colour picker"), color_row)
        form.addRow(self._lbl("Tint Strength %", "0=off  100=solid"), self.colorize_strength_spin)
        return group

    def _build_geometry_group(self) -> QGroupBox:
        group = QGroupBox("Geometry  (steps 1 + 6)")
        form = QFormLayout(group)
        form.setSpacing(3)

        self.resize_mode_combo = QComboBox()
        self.resize_mode_combo.addItems(["none", "percent", "pixels"])
        self.resize_mode_combo.setToolTip(
            "Resize mode:\n"
            "  none    -- no resize\n"
            "  percent -- scale by a percentage (e.g. 50 = half size)\n"
            "  pixels  -- resize to an exact width x height\n"
            "Lanczos filter is used. Applied in step 6 after all tone/colour work."
        )

        self.resize_percent_spin = self._double_spin(1, 400, 0.5, 100)
        self.resize_percent_spin.setToolTip("Resize percent (active when mode = percent). 100 = no change.")

        self.resize_width_spin = QSpinBox()
        self.resize_width_spin.setRange(0, 40000)
        self.resize_width_spin.setToolTip("Target width in pixels (active when mode = pixels)")

        self.resize_height_spin = QSpinBox()
        self.resize_height_spin.setRange(0, 40000)
        self.resize_height_spin.setToolTip("Target height in pixels (active when mode = pixels)")

        self.keep_aspect_check = QCheckBox("Keep aspect ratio")
        self.keep_aspect_check.setChecked(True)
        self.keep_aspect_check.setToolTip(
            "When resizing to pixels, constrain proportions.\n"
            "Unchecked = stretch to exact W x H (distorts image)."
        )

        self.trim_check = QCheckBox("Trim transparent border")
        self.trim_check.setToolTip(
            "Remove transparent (alpha=0) margins from all four edges.\n"
            "Applied FIRST in step 1 -- useful for AI-generated images with empty space."
        )

        self.crop_check = QCheckBox("Enable crop")
        self.crop_check.setToolTip(
            "Crop to a rectangular region defined by X, Y, W, H below.\n"
            "Applied in step 1 after Trim. Use Render Preview to verify crop."
        )

        self.crop_x_spin = QSpinBox()
        self.crop_x_spin.setRange(0, 40000)
        self.crop_x_spin.setToolTip("Crop left edge: pixels from the left of the image")

        self.crop_y_spin = QSpinBox()
        self.crop_y_spin.setRange(0, 40000)
        self.crop_y_spin.setToolTip("Crop top edge: pixels from the top of the image")

        self.crop_w_spin = QSpinBox()
        self.crop_w_spin.setRange(0, 40000)
        self.crop_w_spin.setToolTip("Crop width in pixels (0 = disabled)")

        self.crop_h_spin = QSpinBox()
        self.crop_h_spin.setRange(0, 40000)
        self.crop_h_spin.setToolTip("Crop height in pixels (0 = disabled)")

        self.padding_spin = QSpinBox()
        self.padding_spin.setRange(0, 2000)
        self.padding_spin.setToolTip(
            "Add a transparent border of this many pixels on all sides.\n"
            "Applied LAST in step 8 after all other operations."
        )

        self._src_size_label = QLabel("--")
        self._src_size_label.setStyleSheet("color: #707070; font-size: 11px;")
        self._src_size_label.setToolTip("Source image dimensions -- reference for crop/resize values")

        form.addRow(self._lbl("Source size", "Reference dimensions"), self._src_size_label)
        form.addRow(self._lbl("Resize mode", "none / percent / pixels (step 6)"), self.resize_mode_combo)
        form.addRow(self._lbl("Resize %", "100 = no change"), self.resize_percent_spin)
        form.addRow(self._lbl("Resize width px", "Target width"), self.resize_width_spin)
        form.addRow(self._lbl("Resize height px", "Target height"), self.resize_height_spin)
        form.addRow(self.keep_aspect_check)
        form.addRow(self.trim_check)
        form.addRow(self.crop_check)
        form.addRow(self._lbl("Crop X (left px)", "Left offset"), self.crop_x_spin)
        form.addRow(self._lbl("Crop Y (top px)", "Top offset"), self.crop_y_spin)
        form.addRow(self._lbl("Crop width px", "0 = disabled"), self.crop_w_spin)
        form.addRow(self._lbl("Crop height px", "0 = disabled"), self.crop_h_spin)
        form.addRow(self._lbl("Padding px", "Transparent border (step 8)"), self.padding_spin)
        return group

    def _build_sharpen_group(self) -> QGroupBox:
        group = QGroupBox("Sharpen -- Unsharp Mask  (step 7)")
        form = QFormLayout(group)
        form.setSpacing(3)

        self.sharp_radius_spin = self._double_spin(0, 20, 0.05, 0.8)
        self.sharp_radius_spin.setToolTip(
            "Unsharp Mask Radius -- neighbourhood size for edge detection.\n"
            "Typical: 0.5-1.2. Larger values affect broader halos."
        )

        self.sharp_sigma_spin = self._double_spin(0, 20, 0.05, 0.6)
        self.sharp_sigma_spin.setToolTip(
            "Unsharp Mask Sigma (blur strength for the mask).\n"
            "Should be slightly less than Radius. Typical: 0.4-0.8."
        )

        self.sharp_amount_spin = self._double_spin(0, 20, 0.05)
        self.sharp_amount_spin.setToolTip(
            "Unsharp Mask Amount -- sharpening intensity. 0 = disabled.\n"
            "Typical: 0.6-1.5. Values above 2.0 create halos.\n"
            "Applied AFTER resize (step 7) -- critical for quality."
        )

        self.sharp_threshold_spin = self._double_spin(0, 10, 0.01)
        self.sharp_threshold_spin.setToolTip(
            "Unsharp Mask Threshold -- minimum edge contrast to sharpen.\n"
            "0.0 sharpens everything; 0.02-0.05 protects smooth areas from noise amplification."
        )

        form.addRow(self._lbl("Radius", "Edge neighbourhood (0.5-1.2)"), self.sharp_radius_spin)
        form.addRow(self._lbl("Sigma", "Blur for mask (0.4-0.8)"), self.sharp_sigma_spin)
        form.addRow(self._lbl("Amount", "Intensity -- 0 = off (0.6-1.5)"), self.sharp_amount_spin)
        form.addRow(self._lbl("Threshold", "Min edge contrast (0-0.05)"), self.sharp_threshold_spin)
        return group

    def _build_option_group(self) -> QGroupBox:
        group = QGroupBox("Auto-Correct Options  (step 2)")
        layout = QVBoxLayout(group)
        layout.setSpacing(3)

        self.normalize_check = QCheckBox("Normalize")
        self.normalize_check.setToolTip(
            "Expand histogram so darkest pixel = 0 and brightest = 255.\n"
            "Applied in step 2 before Levels -- do not combine with manual Levels Black/White."
        )

        self.contrast_stretch_check = QCheckBox("Contrast stretch  (0.5% clip)")
        self.contrast_stretch_check.setToolTip(
            "Clip the darkest 0.5% and brightest 0.5% of pixels, then expand the remainder.\n"
            "More aggressive than Normalize but handles extreme outlier pixels better.\n"
            "Applied in step 2."
        )

        self.set_ppi_check = QCheckBox("Set 300 PPI metadata")
        self.set_ppi_check.setChecked(True)
        self.set_ppi_check.setToolTip(
            "Embed 300 pixels-per-inch metadata in the exported PNG.\n"
            "Required for correct print sizing. Applied last in step 8."
        )

        layout.addWidget(self.normalize_check)
        layout.addWidget(self.contrast_stretch_check)
        layout.addWidget(self.set_ppi_check)
        return group

    @staticmethod
    def _double_spin(minimum: float, maximum: float, step: float, default: float = 0.0) -> QDoubleSpinBox:
        spin = QDoubleSpinBox()
        spin.setRange(minimum, maximum)
        spin.setSingleStep(step)
        spin.setDecimals(4)
        spin.setValue(default)
        return spin

    @staticmethod
    def _lbl(text: str, tooltip: str = "") -> QLabel:
        lbl = QLabel(text)
        if tooltip:
            lbl.setToolTip(tooltip)
        return lbl

    # --- Shortcuts ---

    def _bind_shortcuts(self) -> None:
        QShortcut(QKeySequence("Right"), self, activated=self._next_image)
        QShortcut(QKeySequence("Left"), self, activated=self._prev_image)
        QShortcut(QKeySequence("N"), self, activated=self._next_image)
        QShortcut(QKeySequence("P"), self, activated=self._prev_image)
        QShortcut(QKeySequence("B"), self, activated=self._toggle_preview_mode)
        QShortcut(QKeySequence("E"), self, activated=self._export_current)
        QShortcut(QKeySequence("R"), self, activated=lambda: self._set_status(WorkflowState.STATUS_REVISIT))
        QShortcut(QKeySequence("S"), self, activated=lambda: self._set_status(WorkflowState.STATUS_SKIPPED))
        QShortcut(QKeySequence("Z"), self, activated=self._reset_settings)
        QShortcut(QKeySequence("F"), self, activated=lambda: self.hires_checkbox.setChecked(not self.hires_checkbox.isChecked()))
        QShortcut(QKeySequence("Space"), self, activated=self._render_preview)
        QShortcut(QKeySequence("Ctrl+J"), self, activated=lambda: self.jump_spin.setFocus())
        QShortcut(QKeySequence("Ctrl+Return"), self, activated=self._render_preview)
        QShortcut(QKeySequence("Ctrl+A"), self, activated=self._apply_suggested_values)
        QShortcut(QKeySequence("Ctrl+R"), self, activated=self._refresh_analysis)
        QShortcut(QKeySequence("G"), self, activated=self._cycle_preview_bg)

    def _show_help(self) -> None:
        QMessageBox.information(
            self,
            "Keyboard Shortcuts",
            "Left/Right  or  P/N     Previous / Next image\n"
            "B                       Toggle original vs processed preview\n"
            "F                       Toggle Hi-res preview\n"
            "Space  or  Ctrl+Enter   Render preview\n"
            "E                       Export verified PNG\n"
            "R                       Mark Revisit\n"
            "S                       Mark Skip\n"
            "Z                       Reset all settings to defaults\n"
            "Ctrl+A                  Apply all suggested values\n"
            "Ctrl+R                  Refresh analysis\n"
            "Ctrl+J                  Focus jump-to field\n"
            "G                       Cycle preview background\n\n"
            "Pipeline order (applied in this sequence):\n"
            "  1 Crop/Trim\n"
            "  2 Auto-Correct\n"
            "  3 Levels/Gamma\n"
            "  4 Brightness/Contrast\n"
            "  5 Colour\n"
            "  6 Resize\n"
            "  7 Sharpen\n"
            "  8 Padding/PPI",
        )

    # --- Change tracking & modified indicators ---

    def _setup_change_tracking(self) -> None:
        spin_defaults: list[tuple] = [
            (self.brightness_spin, _DEFAULTS.brightness),
            (self.contrast_spin, _DEFAULTS.contrast),
            (self.level_black_spin, _DEFAULTS.levels_black),
            (self.level_mid_spin, _DEFAULTS.levels_midpoint),
            (self.level_white_spin, _DEFAULTS.levels_white),
            (self.gamma_spin, _DEFAULTS.gamma),
            (self.saturation_spin, _DEFAULTS.saturation),
            (self.hue_spin, _DEFAULTS.hue),
            (self.colorize_strength_spin, _DEFAULTS.colorize_strength),
            (self.resize_percent_spin, _DEFAULTS.resize_percent),
            (self.sharp_radius_spin, _DEFAULTS.sharpen_radius),
            (self.sharp_sigma_spin, _DEFAULTS.sharpen_sigma),
            (self.sharp_amount_spin, _DEFAULTS.sharpen_amount),
            (self.sharp_threshold_spin, _DEFAULTS.sharpen_threshold),
        ]
        int_spin_defaults: list[tuple] = [
            (self.resize_width_spin, _DEFAULTS.resize_width),
            (self.resize_height_spin, _DEFAULTS.resize_height),
            (self.crop_x_spin, _DEFAULTS.crop_x),
            (self.crop_y_spin, _DEFAULTS.crop_y),
            (self.crop_w_spin, _DEFAULTS.crop_width),
            (self.crop_h_spin, _DEFAULTS.crop_height),
            (self.padding_spin, _DEFAULTS.padding),
        ]
        bool_defaults: list[tuple] = [
            (self.colorize_check, _DEFAULTS.colorize_enabled),
            (self.keep_aspect_check, _DEFAULTS.keep_aspect),
            (self.trim_check, _DEFAULTS.trim),
            (self.crop_check, _DEFAULTS.crop_enabled),
            (self.normalize_check, _DEFAULTS.normalize),
            (self.contrast_stretch_check, _DEFAULTS.contrast_stretch),
            (self.set_ppi_check, _DEFAULTS.set_300_ppi),
        ]

        for spin, default in spin_defaults:
            spin.valueChanged.connect(
                lambda v, w=spin, d=default: (
                    self._mark_modified(w, abs(v - d) > 0.0005),
                    self._on_any_setting_changed(),
                )
            )

        for spin, default in int_spin_defaults:
            spin.valueChanged.connect(
                lambda v, w=spin, d=default: (
                    self._mark_modified(w, int(v) != int(d)),
                    self._on_any_setting_changed(),
                )
            )

        for check, default in bool_defaults:
            check.stateChanged.connect(
                lambda _, w=check, d=default: (
                    self._mark_modified(w, w.isChecked() != d),
                    self._on_any_setting_changed(),
                )
            )

        self.resize_mode_combo.currentTextChanged.connect(
            lambda t: (
                self._mark_modified(self.resize_mode_combo, t != _DEFAULTS.resize_mode),
                self._on_any_setting_changed(),
            )
        )

        self.colorize_color_edit.textChanged.connect(
            lambda t: (
                self._mark_modified(self.colorize_color_edit, t.strip() != _DEFAULTS.colorize_color),
                self._on_any_setting_changed(),
            )
        )

    def _mark_modified(self, widget: QWidget, is_modified: bool) -> None:
        widget.setProperty("modified", is_modified)
        widget.style().unpolish(widget)
        widget.style().polish(widget)

    def _on_any_setting_changed(self) -> None:
        self._preview_rendered = False
        self._update_pipeline_panel()
        self._update_readiness_indicator()

    def _update_pipeline_panel(self) -> None:
        settings = self._collect_settings()
        for step in PIPELINE_STEPS:
            sid = step["id"]
            active, summary = self._step_active_and_summary(sid, settings)
            dot = self._step_indicators[sid]
            summary_lbl = self._step_summaries[sid]
            if active:
                dot.setStyleSheet("color: #c8a000; font-size: 13px;")
            else:
                dot.setStyleSheet("color: #404040; font-size: 13px;")
            summary_lbl.setText(summary)
            if active:
                summary_lbl.setStyleSheet("color: #c8a000; font-size: 11px;")
            else:
                summary_lbl.setStyleSheet("color: #484848; font-size: 11px;")

    def _step_active_and_summary(self, step_id: str, s: AdjustmentSettings) -> tuple:
        if step_id == "crop":
            parts = []
            if s.trim:
                parts.append("Trim")
            if s.crop_enabled:
                parts.append(f"Crop {s.crop_width}x{s.crop_height}")
            return bool(parts), "  ".join(parts) if parts else "--"

        if step_id == "auto_correct":
            parts = []
            if s.normalize:
                parts.append("Normalize")
            if s.contrast_stretch:
                parts.append("C-Stretch")
            return bool(parts), "  ".join(parts) if parts else "--"

        if step_id == "levels":
            parts = []
            if abs(s.levels_black) > 0.001:
                parts.append(f"B:{s.levels_black:.0f}")
            if abs(s.levels_white - 255.0) > 0.001:
                parts.append(f"W:{s.levels_white:.0f}")
            if abs(s.levels_midpoint - 1.0) > 0.001:
                parts.append(f"M:{s.levels_midpoint:.2f}")
            if abs(s.gamma - 1.0) > 0.001:
                parts.append(f"g:{s.gamma:.2f}")
            return bool(parts), "  ".join(parts) if parts else "--"

        if step_id == "tone":
            parts = []
            if abs(s.brightness) > 0.001:
                parts.append(f"Br:{s.brightness:+.0f}")
            if abs(s.contrast) > 0.001:
                parts.append(f"Co:{s.contrast:+.0f}")
            return bool(parts), "  ".join(parts) if parts else "--"

        if step_id == "color":
            parts = []
            if abs(s.saturation) > 0.001:
                parts.append(f"Sat:{s.saturation:+.0f}")
            if abs(s.hue) > 0.001:
                parts.append(f"Hue:{s.hue:+.0f}")
            if s.colorize_enabled and s.colorize_strength > 0.001:
                parts.append(f"Tint:{s.colorize_strength:.0f}%")
            return bool(parts), "  ".join(parts) if parts else "--"

        if step_id == "resize":
            if s.resize_mode == "percent" and abs(s.resize_percent - 100.0) > 0.001:
                return True, f"{s.resize_percent:.1f}%"
            if s.resize_mode == "pixels" and s.resize_width > 0 and s.resize_height > 0:
                return True, f"{s.resize_width}x{s.resize_height}"
            return False, "--"

        if step_id == "sharpen":
            if s.sharpen_amount > 0.001:
                return True, f"Amt:{s.sharpen_amount:.2f}  s:{s.sharpen_sigma:.2f}"
            return False, "--"

        if step_id == "output":
            parts = []
            if s.padding > 0:
                parts.append(f"Pad:{s.padding}px")
            if s.set_300_ppi:
                parts.append("300ppi")
            return (s.padding > 0 or s.set_300_ppi), "  ".join(parts) if parts else "--"

        return False, "--"

    def _update_readiness_indicator(self) -> None:
        can_export, warnings, errors = self._check_export_readiness(silent=True)
        if errors:
            self.readiness_label.setText(f"X {errors[0]}")
            self.readiness_label.setStyleSheet("color: #ef5350; font-weight: bold;")
            self.export_btn.setProperty("ready", "block")
        elif warnings:
            self.readiness_label.setText(f"! {len(warnings)} warning(s)")
            self.readiness_label.setStyleSheet("color: #ffc107; font-weight: bold;")
            self.export_btn.setProperty("ready", "warn")
        else:
            self.readiness_label.setText("Ready to export")
            self.readiness_label.setStyleSheet("color: #66bb6a; font-weight: bold;")
            self.export_btn.setProperty("ready", "ok")
        self.export_btn.style().unpolish(self.export_btn)
        self.export_btn.style().polish(self.export_btn)

    def _check_export_readiness(self, silent: bool = False) -> tuple:
        warnings: list[str] = []
        errors: list[str] = []

        entry = self.state.current
        if not entry:
            errors.append("No image selected")
            return False, warnings, errors

        source = Path(entry.get("path", ""))
        if not source.is_file():
            errors.append(f"Source file missing: {source.name}")
            return False, warnings, errors

        if not self._preview_rendered:
            warnings.append("No preview rendered for current settings")

        recs = entry.get("recommendations") or []
        for line in recs:
            if line.startswith("! Undersized") or line.startswith("! Source DPI"):
                warnings.append(line.replace("! ", ""))

        return True, warnings, errors

    # --- Queue population ---

    def _populate_queue(self) -> None:
        self.queue_list.blockSignals(True)
        self.queue_list.clear()
        counts = self.state.counts()
        self.jump_spin.setMaximum(max(1, self.state.total))

        for entry in self.state.queue:
            status = entry.get("status", "pending")
            icon = STATUS_ICONS.get(status, "o")
            label = f"{icon} {Path(entry.get('path', '')).name}"
            item = QListWidgetItem(label)
            color = STATUS_COLORS.get(status, "#d0d0d0")
            item.setForeground(QColor(color))
            self.queue_list.addItem(item)

        self.queue_list.blockSignals(False)
        self.status_label.setText(
            f"Queue: {self.state.total} total  |  "
            f"{counts['pending']} pending  {counts['done']} done  "
            f"{counts['revisit']} revisit  {counts['error']} error"
        )

    def _load_entry(self, row: int) -> None:
        if row < 0 or row >= self.state.total:
            return
        self._persist_current_settings()
        self.state.jump(row)
        entry = self.state.current
        if not entry:
            return

        self.queue_list.blockSignals(True)
        self.queue_list.setCurrentRow(row)
        self.queue_list.blockSignals(False)
        self.jump_spin.setValue(row + 1)

        w = entry.get("source_width")
        h = entry.get("source_height")
        if w and h:
            self._src_size_label.setText(f"{w} x {h} px")
        else:
            self._src_size_label.setText("--")

        self._apply_settings(AdjustmentSettings.from_dict(entry.get("applied_adjustments")))
        self._preview_rendered = entry.get("status") in (
            WorkflowState.STATUS_DONE, WorkflowState.STATUS_REVISIT
        )
        self._display_cached_analysis(entry)
        self._show_source_preview(entry)
        self._update_readiness_indicator()

    def _display_cached_analysis(self, entry: dict) -> None:
        """Show previously-computed analysis from the manifest — no PIL/NumPy needed."""
        cached = entry.get("analysis")
        recs = entry.get("recommendations") or []
        if cached:
            lp05 = cached.get("luma_p05", 0.0)
            lp50 = cached.get("luma_p50", 0.5)
            lp95 = cached.get("luma_p95", 1.0)
            dpi_str = (
                f"  DPI: {cached.get('dpi_x', 0):.0f}" if cached.get("dpi_x") else "  DPI: unknown"
            )
            lines = [
                f"Source: {cached.get('width', '?')}x{cached.get('height', '?')}px{dpi_str}",
                (
                    f"Brightness: {cached.get('brightness', 0):.3f}"
                    f"  Contrast: {cached.get('contrast', 0):.3f}"
                    f"  Saturation: {cached.get('saturation', 0):.3f}"
                ),
                (
                    f"Luma p05/p50/p95: {lp05:.3f} / {lp50:.3f} / {lp95:.3f}"
                    f"  Edge: {cached.get('edge_detail', 0):.4f}"
                ),
                "",
                "-- Suggestions (cached) --",
            ] + (recs if recs else ["No suggestions cached -- press Ctrl+R to analyse."])
            self.metrics_text.setPlainText("\n".join(lines))
        else:
            self.metrics_text.setPlainText(
                "No analysis yet -- press Ctrl+R or Analyse button to compute."
            )

    def _show_source_preview(self, entry: dict) -> None:
        """Display source image directly via Qt (no ImageMagick needed for navigation)."""
        source = Path(entry.get("path", ""))
        if not source.is_file():
            return
        reader = QImageReader(str(source))
        sz = reader.size()
        if sz.isValid() and (sz.width() > 1600 or sz.height() > 1600):
            sz.scale(1600, 1600, Qt.KeepAspectRatio)
            reader.setScaledSize(sz)
        img = reader.read()
        if img.isNull():
            # QImageReader failed (e.g. unsupported format) — fall back to direct load
            pix = QPixmap(str(source))
        else:
            pix = QPixmap.fromImage(img)
        if not pix.isNull():
            self.preview_view.set_pixmap(pix)

    def _cycle_preview_bg(self) -> None:
        name = self.preview_view.cycle_background()
        self.status_label.setText(f"Preview background: {name}")

    def _rescan(self) -> None:
        self._persist_current_settings()
        self.state.rescan()
        self._populate_queue()
        if self.state.total:
            self._load_entry(min(self.state.index, self.state.total - 1))

    def _jump_to(self) -> None:
        idx = self.jump_spin.value() - 1
        if self.state.jump(idx):
            self._load_entry(idx)

    def _next_image(self) -> None:
        if self.state.next_image():
            self._load_entry(self.state.index)

    def _prev_image(self) -> None:
        if self.state.prev_image():
            self._load_entry(self.state.index)

    def _toggle_preview_mode(self) -> None:
        self.show_original_checkbox.setChecked(not self.show_original_checkbox.isChecked())

    def _set_status(self, status: str) -> None:
        entry = self.state.current
        if entry and status == WorkflowState.STATUS_SKIPPED:
            existing = entry.get("status", "")
            if existing not in ("pending", "revisit", "error", "missing", "exporting"):
                reply = QMessageBox.question(
                    self,
                    "Confirm Skip",
                    f"This image is currently '{existing}'.\nMark it as skipped anyway?",
                    QMessageBox.Yes | QMessageBox.No,
                    QMessageBox.No,
                )
                if reply != QMessageBox.Yes:
                    return
        self.state.set_status(status)
        self._populate_queue()
        self._load_entry(self.state.index)

    def _reset_settings(self) -> None:
        self._apply_settings(AdjustmentSettings())
        self._on_any_setting_changed()

    # --- Settings collect / apply ---

    def _collect_settings(self) -> AdjustmentSettings:
        return AdjustmentSettings(
            brightness=self.brightness_spin.value(),
            contrast=self.contrast_spin.value(),
            levels_black=self.level_black_spin.value(),
            levels_midpoint=self.level_mid_spin.value(),
            levels_white=self.level_white_spin.value(),
            gamma=self.gamma_spin.value(),
            saturation=self.saturation_spin.value(),
            hue=self.hue_spin.value(),
            colorize_enabled=self.colorize_check.isChecked(),
            colorize_color=self.colorize_color_edit.text().strip() or "#8b6a4e",
            colorize_strength=self.colorize_strength_spin.value(),
            resize_mode=self.resize_mode_combo.currentText(),
            resize_percent=self.resize_percent_spin.value(),
            resize_width=self.resize_width_spin.value(),
            resize_height=self.resize_height_spin.value(),
            keep_aspect=self.keep_aspect_check.isChecked(),
            sharpen_radius=self.sharp_radius_spin.value(),
            sharpen_sigma=self.sharp_sigma_spin.value(),
            sharpen_amount=self.sharp_amount_spin.value(),
            sharpen_threshold=self.sharp_threshold_spin.value(),
            normalize=self.normalize_check.isChecked(),
            contrast_stretch=self.contrast_stretch_check.isChecked(),
            trim=self.trim_check.isChecked(),
            crop_enabled=self.crop_check.isChecked(),
            crop_x=self.crop_x_spin.value(),
            crop_y=self.crop_y_spin.value(),
            crop_width=self.crop_w_spin.value(),
            crop_height=self.crop_h_spin.value(),
            padding=self.padding_spin.value(),
            set_300_ppi=self.set_ppi_check.isChecked(),
        )

    def _apply_settings(self, settings: AdjustmentSettings) -> None:
        widgets = [
            self.brightness_spin, self.contrast_spin, self.level_black_spin,
            self.level_mid_spin, self.level_white_spin, self.gamma_spin,
            self.saturation_spin, self.hue_spin, self.colorize_strength_spin,
            self.resize_percent_spin, self.resize_width_spin, self.resize_height_spin,
            self.sharp_radius_spin, self.sharp_sigma_spin, self.sharp_amount_spin,
            self.sharp_threshold_spin, self.crop_x_spin, self.crop_y_spin,
            self.crop_w_spin, self.crop_h_spin, self.padding_spin,
            self.colorize_check, self.keep_aspect_check, self.trim_check,
            self.crop_check, self.normalize_check, self.contrast_stretch_check,
            self.set_ppi_check, self.resize_mode_combo, self.colorize_color_edit,
        ]
        for w in widgets:
            w.blockSignals(True)

        self.brightness_spin.setValue(settings.brightness)
        self.contrast_spin.setValue(settings.contrast)
        self.level_black_spin.setValue(settings.levels_black)
        self.level_mid_spin.setValue(settings.levels_midpoint)
        self.level_white_spin.setValue(settings.levels_white)
        self.gamma_spin.setValue(settings.gamma)
        self.saturation_spin.setValue(settings.saturation)
        self.hue_spin.setValue(settings.hue)
        self.colorize_check.setChecked(settings.colorize_enabled)
        self.colorize_color_edit.setText(settings.colorize_color)
        self.colorize_strength_spin.setValue(settings.colorize_strength)
        self.resize_mode_combo.setCurrentText(settings.resize_mode)
        self.resize_percent_spin.setValue(settings.resize_percent)
        self.resize_width_spin.setValue(settings.resize_width)
        self.resize_height_spin.setValue(settings.resize_height)
        self.keep_aspect_check.setChecked(settings.keep_aspect)
        self.sharp_radius_spin.setValue(settings.sharpen_radius)
        self.sharp_sigma_spin.setValue(settings.sharpen_sigma)
        self.sharp_amount_spin.setValue(settings.sharpen_amount)
        self.sharp_threshold_spin.setValue(settings.sharpen_threshold)
        self.normalize_check.setChecked(settings.normalize)
        self.contrast_stretch_check.setChecked(settings.contrast_stretch)
        self.trim_check.setChecked(settings.trim)
        self.crop_check.setChecked(settings.crop_enabled)
        self.crop_x_spin.setValue(settings.crop_x)
        self.crop_y_spin.setValue(settings.crop_y)
        self.crop_w_spin.setValue(settings.crop_width)
        self.crop_h_spin.setValue(settings.crop_height)
        self.padding_spin.setValue(settings.padding)
        self.set_ppi_check.setChecked(settings.set_300_ppi)

        for w in widgets:
            w.blockSignals(False)

        self._mark_modified(self.brightness_spin, abs(settings.brightness) > 0.0005)
        self._mark_modified(self.contrast_spin, abs(settings.contrast) > 0.0005)
        self._mark_modified(self.level_black_spin, abs(settings.levels_black) > 0.0005)
        self._mark_modified(self.level_mid_spin, abs(settings.levels_midpoint - 1.0) > 0.0005)
        self._mark_modified(self.level_white_spin, abs(settings.levels_white - 255.0) > 0.0005)
        self._mark_modified(self.gamma_spin, abs(settings.gamma - 1.0) > 0.0005)
        self._mark_modified(self.saturation_spin, abs(settings.saturation) > 0.0005)
        self._mark_modified(self.hue_spin, abs(settings.hue) > 0.0005)
        self._mark_modified(self.colorize_check, settings.colorize_enabled != _DEFAULTS.colorize_enabled)
        self._mark_modified(self.colorize_color_edit, settings.colorize_color != _DEFAULTS.colorize_color)
        self._mark_modified(self.colorize_strength_spin, abs(settings.colorize_strength) > 0.0005)
        self._mark_modified(self.resize_mode_combo, settings.resize_mode != _DEFAULTS.resize_mode)
        self._mark_modified(self.resize_percent_spin, abs(settings.resize_percent - 100.0) > 0.0005)
        self._mark_modified(self.resize_width_spin, settings.resize_width != _DEFAULTS.resize_width)
        self._mark_modified(self.resize_height_spin, settings.resize_height != _DEFAULTS.resize_height)
        self._mark_modified(self.keep_aspect_check, settings.keep_aspect != _DEFAULTS.keep_aspect)
        self._mark_modified(self.trim_check, settings.trim != _DEFAULTS.trim)
        self._mark_modified(self.crop_check, settings.crop_enabled != _DEFAULTS.crop_enabled)
        self._mark_modified(self.crop_x_spin, settings.crop_x != _DEFAULTS.crop_x)
        self._mark_modified(self.crop_y_spin, settings.crop_y != _DEFAULTS.crop_y)
        self._mark_modified(self.crop_w_spin, settings.crop_width != _DEFAULTS.crop_width)
        self._mark_modified(self.crop_h_spin, settings.crop_height != _DEFAULTS.crop_height)
        self._mark_modified(self.padding_spin, settings.padding != _DEFAULTS.padding)
        self._mark_modified(self.normalize_check, settings.normalize != _DEFAULTS.normalize)
        self._mark_modified(self.contrast_stretch_check, settings.contrast_stretch != _DEFAULTS.contrast_stretch)
        self._mark_modified(self.set_ppi_check, settings.set_300_ppi != _DEFAULTS.set_300_ppi)
        self._mark_modified(self.sharp_radius_spin, abs(settings.sharpen_radius - _DEFAULTS.sharpen_radius) > 0.0005)
        self._mark_modified(self.sharp_sigma_spin, abs(settings.sharpen_sigma - _DEFAULTS.sharpen_sigma) > 0.0005)
        self._mark_modified(self.sharp_amount_spin, abs(settings.sharpen_amount) > 0.0005)
        self._mark_modified(self.sharp_threshold_spin, abs(settings.sharpen_threshold) > 0.0005)

        self._update_color_preview_btn()
        self._update_pipeline_panel()

    def _persist_current_settings(self) -> None:
        if not self.state.current:
            return
        self.state.set_current_settings(self._collect_settings())
        self.state.save_manifest()

    # --- Preview ---

    def _refresh_preview_display(self) -> None:
        entry = self.state.current
        if not entry:
            return
        path = Path(entry["path"]) if self.show_original_checkbox.isChecked() else self.preview_path
        if not path.is_file() and self.show_original_checkbox.isChecked():
            return
        if not path.is_file():
            self._render_preview()
            return
        pix = QPixmap(str(path))
        if pix.isNull():
            return
        self.preview_view.set_pixmap(pix)

    def _render_preview(self) -> None:
        entry = self.state.current
        if not entry:
            return
        settings = self._collect_settings()
        source = Path(entry["path"])
        if not source.is_file():
            QMessageBox.warning(self, "Missing source", f"Source file no longer exists:\n{source}")
            return
        preview_size = 0 if self.hires_checkbox.isChecked() else 1800
        try:
            if preview_size > 0:
                run_magick(source, self.preview_path, settings, preview=True, preview_size=preview_size)
            else:
                run_magick(source, self.preview_path, settings, preview=False)
            self.state.set_current_settings(settings)
            self.state.save_manifest()
            self._preview_rendered = True
            self._update_readiness_indicator()
            if not self.show_original_checkbox.isChecked():
                self._refresh_preview_display()
        except Exception as exc:
            self.state.append_json_log(
                "preview-error",
                {"source": str(source), "error": str(exc)},
                traceback.format_exc(),
            )
            QMessageBox.critical(self, "Preview failed", str(exc))

    # --- Analysis ---

    def _refresh_analysis(self) -> None:
        entry = self.state.current
        if not entry:
            return
        source = Path(entry["path"])
        if not source.is_file():
            self.metrics_text.setPlainText("Missing source image")
            return

        analysis = analyze_image(source)
        target_raw = entry.get("target") or {}

        class _Target:
            required_width = target_raw.get("required_width")
            required_height = target_raw.get("required_height")

        bundle = build_recommendations(
            analysis=analysis,
            target=_Target(),
            recent_analyses=self.state.recent_done_analyses(),
        )
        self.state.set_analysis(analysis, bundle.lines, bundle.cohesion_warnings, bundle.suggested_settings)
        self.state.save_manifest()

        luma_p05 = getattr(analysis, "luma_p05", 0.0)
        luma_p50 = getattr(analysis, "luma_p50", 0.5)
        luma_p95 = getattr(analysis, "luma_p95", 1.0)
        dpi_str = f"  DPI: {analysis.dpi_x:.0f}x{analysis.dpi_y:.0f}" if getattr(analysis, "dpi_x", None) else "  DPI: unknown"

        lines = [
            f"Source: {analysis.width}x{analysis.height}px{dpi_str}",
            f"Brightness: {analysis.brightness:.3f}  Contrast: {analysis.contrast:.3f}  "
            f"Saturation: {analysis.saturation:.3f}",
            f"Luma p05/p50/p95: {luma_p05:.3f} / {luma_p50:.3f} / {luma_p95:.3f}  "
            f"Edge: {analysis.edge_detail:.4f}",
            "",
            "-- Suggestions --",
        ] + bundle.lines

        target_parts = []
        req_w = target_raw.get("required_width")
        req_h = target_raw.get("required_height")
        rec_w = target_raw.get("recommended_width")
        rec_h = target_raw.get("recommended_height")
        if req_w and req_h:
            target_parts.append(f"required {req_w}x{req_h}")
        if rec_w and rec_h:
            target_parts.append(f"recommended {rec_w}x{rec_h}")
        if target_raw.get("source"):
            target_parts.append(f"[{target_raw.get('source')}]")
        self.render_target_label.setText(
            "Target: " + ("  ".join(target_parts) if target_parts else "unknown")
        )

        self.metrics_text.setPlainText("\n".join(lines))

    def _apply_suggested_values(self) -> None:
        entry = self.state.current or {}
        suggested = entry.get("suggested_settings") or {}
        if not suggested:
            self._refresh_analysis()
            entry = self.state.current or {}
            suggested = entry.get("suggested_settings") or {}
        if not suggested:
            self.metrics_text.append("\n[Apply Suggestions] No suggestions available for this image.")
            return

        float_fields: dict = {
            "brightness": self.brightness_spin,
            "contrast": self.contrast_spin,
            "levels_black": self.level_black_spin,
            "levels_midpoint": self.level_mid_spin,
            "levels_white": self.level_white_spin,
            "gamma": self.gamma_spin,
            "saturation": self.saturation_spin,
            "sharpen_amount": self.sharp_amount_spin,
            "sharpen_radius": self.sharp_radius_spin,
            "sharpen_sigma": self.sharp_sigma_spin,
            "sharpen_threshold": self.sharp_threshold_spin,
        }
        bool_fields: dict = {
            "normalize": self.normalize_check,
            "contrast_stretch": self.contrast_stretch_check,
            "colorize_enabled": self.colorize_check,
        }

        applied = []
        for field, widget in float_fields.items():
            if field in suggested:
                widget.setValue(float(suggested[field]))
                applied.append(field)
        for field, widget in bool_fields.items():
            if field in suggested:
                widget.setChecked(bool(suggested[field]))
                applied.append(field)

        if applied:
            self._render_preview()

    def _reuse_last_exported(self) -> None:
        self._apply_settings(AdjustmentSettings.from_dict(self.state.last_settings))
        self._render_preview()

    # --- Export ---

    def _export_current(self) -> None:
        entry = self.state.current
        if not entry:
            return
        source = Path(entry["path"])
        if not source.is_file():
            QMessageBox.warning(self, "Missing source", f"Source file missing:\n{source}")
            return

        can_export, warnings, errors = self._check_export_readiness()
        if errors:
            QMessageBox.critical(self, "Cannot export", "\n".join(errors))
            return
        if warnings:
            detail = "\n".join(f"  - {w}" for w in warnings)
            reply = QMessageBox.warning(
                self,
                "Export warnings",
                f"Warnings for {source.name}:\n\n{detail}\n\nExport anyway?",
                QMessageBox.Yes | QMessageBox.No,
                QMessageBox.No,
            )
            if reply != QMessageBox.Yes:
                return

        settings = self._collect_settings()
        self.state.set_current_settings(settings)

        try:
            ensure_magick_available()
            output = self.state.start_export()
            output.parent.mkdir(parents=True, exist_ok=True)
            self.state.append_operation("export-start", str(output))

            run_magick(source, output, settings, preview=False)
            width, height, size = verify_export(output)
            self.state.finalize_export(
                ExportResult(output_path=output, width=width, height=height, file_size=size),
                cleanup_source=self.cleanup_checkbox.isChecked(),
            )
            self.state.append_operation("export-done", f"{output} | {width}x{height} | {size} bytes")
            self._preview_rendered = True

            QMessageBox.information(
                self,
                "Export complete",
                f"Verified PNG exported:\n{output}\n\n"
                f"Dimensions: {width}x{height}    Size: {size:,} bytes",
            )

            self.state.resolver.load()
            self.state.rescan()
            self._populate_queue()
            if self.state.total:
                if not self.state.advance_to_next_pending():
                    self.state.jump(min(self.state.index, self.state.total - 1))
                self._load_entry(self.state.index)
        except Exception as exc:
            self.state.fail_export(str(exc))
            self.state.append_operation("export-error", str(exc))
            self.state.append_json_log(
                "export-error",
                {"source": str(source), "error": str(exc)},
                traceback.format_exc(),
            )
            QMessageBox.critical(self, "Export failed", str(exc))
            self._populate_queue()
            self._load_entry(self.state.index)

    # --- Colour picker ---

    def _pick_colorize_color(self) -> None:
        current = QColor(self.colorize_color_edit.text().strip() or "#8b6a4e")
        color = QColorDialog.getColor(current, self, "Choose Tint Colour")
        if color.isValid():
            self.colorize_color_edit.setText(color.name())
            self._update_color_preview_btn()

    def _update_color_preview_btn(self) -> None:
        hex_val = self.colorize_color_edit.text().strip()
        color = QColor(hex_val) if QColor(hex_val).isValid() else QColor("#8b6a4e")
        self._color_preview_btn.setStyleSheet(
            f"background-color: {color.name()}; border: 1px solid #666; border-radius: 3px;"
        )

    # --- Presets ---

    def _load_presets(self) -> dict:
        if not self.paths.presets_path.is_file():
            return {}
        try:
            data = json.loads(self.paths.presets_path.read_text(encoding="utf-8"))
        except Exception:
            return {}
        if not isinstance(data, dict):
            return {}
        return {k: v for k, v in data.items() if isinstance(v, dict)}

    def _save_presets(self) -> None:
        self.paths.reports_dir.mkdir(parents=True, exist_ok=True)
        self.paths.presets_path.write_text(
            json.dumps(self.presets, indent=2) + "\n", encoding="utf-8"
        )

    def _save_preset(self) -> None:
        name, _unused = QFileDialog.getSaveFileName(
            self,
            "Save preset -- enter a name (filename without .json)",
            str(self.paths.reports_dir / "my-preset.json"),
            "JSON Files (*.json)",
        )
        if not name:
            return
        preset_name = Path(name).stem
        self.presets[preset_name] = self._collect_settings().to_dict()
        self._save_presets()
        if self.preset_combo.findText(preset_name) < 0:
            self.preset_combo.addItem(preset_name)
        self.preset_combo.setCurrentText(preset_name)

    def _load_selected_preset(self) -> None:
        name = self.preset_combo.currentText()
        if name == "<no preset>" or name not in self.presets:
            return
        self._apply_settings(AdjustmentSettings.from_dict(self.presets[name]))
        self._render_preview()
