from __future__ import annotations

import json
import tempfile
import traceback
from pathlib import Path

from PySide6.QtCore import Qt
from PySide6.QtGui import QKeySequence, QPixmap, QShortcut
from PySide6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QDoubleSpinBox,
    QFileDialog,
    QFormLayout,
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
    QVBoxLayout,
    QWidget,
)

from .analysis import analyze_image, build_recommendations
from .config import ToolPaths
from .pipeline import AdjustmentSettings, ImageMagickError, ensure_magick_available, run_magick, verify_export
from .state import ExportResult, WorkflowState


class PreviewView(QGraphicsView):
    def __init__(self) -> None:
        super().__init__()
        self.setRenderHint(self.renderHints())
        self._scene = QGraphicsScene(self)
        self._pixmap_item = QGraphicsPixmapItem()
        self._scene.addItem(self._pixmap_item)
        self.setScene(self._scene)
        self.setDragMode(QGraphicsView.ScrollHandDrag)
        self.setTransformationAnchor(QGraphicsView.AnchorUnderMouse)
        self._zoom = 1.0

    def set_pixmap(self, pixmap: QPixmap) -> None:
        self._pixmap_item.setPixmap(pixmap)
        self._scene.setSceneRect(self._pixmap_item.boundingRect())
        self.fitInView(self._pixmap_item, Qt.KeepAspectRatio)
        self._zoom = 1.0

    def wheelEvent(self, event):  # noqa: N802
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

        self.setWindowTitle("Backcountry Cookbook - Precision Image Workflow Tool")
        self.resize(1380, 860)

        self._build_ui()
        self._bind_shortcuts()
        self._populate_queue()

        if self.state.total:
            self._load_entry(self.state.index)
        else:
            self.status_label.setText("Queue is empty. Add PNG files to assets/images-review-source.")

    def closeEvent(self, event):  # noqa: N802
        try:
            self.preview_path.unlink(missing_ok=True)
        finally:
            super().closeEvent(event)

    def _build_ui(self) -> None:
        root = QWidget(self)
        main_layout = QVBoxLayout(root)

        top = QHBoxLayout()
        self.status_label = QLabel("")
        self.status_label.setTextInteractionFlags(Qt.TextSelectableByMouse)
        top.addWidget(self.status_label, 1)

        self.render_target_label = QLabel("")
        self.render_target_label.setTextInteractionFlags(Qt.TextSelectableByMouse)
        top.addWidget(self.render_target_label, 1)

        rescan_btn = QPushButton("Rescan")
        rescan_btn.clicked.connect(self._rescan)
        top.addWidget(rescan_btn)

        main_layout.addLayout(top)

        splitter = QSplitter(Qt.Horizontal)

        left = QWidget()
        left_layout = QVBoxLayout(left)

        jump_row = QHBoxLayout()
        self.jump_spin = QSpinBox()
        self.jump_spin.setMinimum(1)
        self.jump_spin.setMaximum(max(1, self.state.total))
        jump_btn = QPushButton("Jump")
        jump_btn.clicked.connect(self._jump_to)
        jump_row.addWidget(QLabel("Image #"))
        jump_row.addWidget(self.jump_spin)
        jump_row.addWidget(jump_btn)
        left_layout.addLayout(jump_row)

        self.queue_list = QListWidget()
        self.queue_list.currentRowChanged.connect(self._load_entry)
        left_layout.addWidget(self.queue_list, 1)

        nav_row = QHBoxLayout()
        self.prev_btn = QPushButton("Prev")
        self.next_btn = QPushButton("Next")
        self.prev_btn.clicked.connect(self._prev_image)
        self.next_btn.clicked.connect(self._next_image)
        nav_row.addWidget(self.prev_btn)
        nav_row.addWidget(self.next_btn)
        left_layout.addLayout(nav_row)

        action_row = QHBoxLayout()
        revisit_btn = QPushButton("Revisit")
        revisit_btn.clicked.connect(lambda: self._set_status(WorkflowState.STATUS_REVISIT))
        skip_btn = QPushButton("Skip")
        skip_btn.clicked.connect(lambda: self._set_status(WorkflowState.STATUS_SKIPPED))
        action_row.addWidget(revisit_btn)
        action_row.addWidget(skip_btn)
        left_layout.addLayout(action_row)

        splitter.addWidget(left)

        center = QWidget()
        center_layout = QVBoxLayout(center)

        self.preview_view = PreviewView()
        center_layout.addWidget(self.preview_view, 1)

        preview_row = QHBoxLayout()
        self.show_original_checkbox = QCheckBox("Show original")
        self.show_original_checkbox.stateChanged.connect(self._refresh_preview_display)
        preview_row.addWidget(self.show_original_checkbox)

        reset_zoom_btn = QPushButton("Reset Zoom")
        reset_zoom_btn.clicked.connect(self.preview_view.reset_zoom)
        preview_row.addWidget(reset_zoom_btn)

        preview_btn = QPushButton("Render Preview")
        preview_btn.clicked.connect(self._render_preview)
        preview_row.addWidget(preview_btn)

        center_layout.addLayout(preview_row)

        self.recommend_label = QLabel("")
        self.recommend_label.setWordWrap(True)
        center_layout.addWidget(self.recommend_label)

        splitter.addWidget(center)

        right_scroll = QScrollArea()
        right_scroll.setWidgetResizable(True)
        controls = QWidget()
        controls_layout = QVBoxLayout(controls)

        preset_group = QGroupBox("Presets")
        preset_layout = QHBoxLayout(preset_group)
        self.preset_combo = QComboBox()
        self.preset_combo.addItem("<no preset>")
        for name in sorted(self.presets.keys()):
            self.preset_combo.addItem(name)
        load_preset = QPushButton("Load")
        load_preset.clicked.connect(self._load_selected_preset)
        save_preset = QPushButton("Save")
        save_preset.clicked.connect(self._save_preset)
        preset_layout.addWidget(self.preset_combo, 1)
        preset_layout.addWidget(load_preset)
        preset_layout.addWidget(save_preset)
        controls_layout.addWidget(preset_group)

        controls_layout.addWidget(self._build_tone_group())
        controls_layout.addWidget(self._build_color_group())
        controls_layout.addWidget(self._build_geometry_group())
        controls_layout.addWidget(self._build_sharpen_group())
        controls_layout.addWidget(self._build_option_group())

        misc_row = QHBoxLayout()
        reuse_btn = QPushButton("Reuse Last Exported")
        reuse_btn.clicked.connect(self._reuse_last_exported)
        rec_btn = QPushButton("Apply Suggestions")
        rec_btn.clicked.connect(self._apply_suggested_values)
        misc_row.addWidget(reuse_btn)
        misc_row.addWidget(rec_btn)
        controls_layout.addLayout(misc_row)

        controls_layout.addWidget(QLabel("Export & Recovery"))
        self.cleanup_checkbox = QCheckBox("Delete review-source copy after verified export")
        self.cleanup_checkbox.setChecked(True)
        controls_layout.addWidget(self.cleanup_checkbox)

        export_btn = QPushButton("Export Verified PNG")
        export_btn.clicked.connect(self._export_current)
        controls_layout.addWidget(export_btn)

        analysis_btn = QPushButton("Refresh Analysis")
        analysis_btn.clicked.connect(self._refresh_analysis)
        controls_layout.addWidget(analysis_btn)

        controls_layout.addStretch(1)
        right_scroll.setWidget(controls)
        splitter.addWidget(right_scroll)

        splitter.setSizes([260, 660, 420])
        main_layout.addWidget(splitter, 1)

        self.setCentralWidget(root)

    def _build_tone_group(self) -> QGroupBox:
        group = QGroupBox("Tone")
        form = QFormLayout(group)

        self.brightness_spin = self._double_spin(-100, 100, 0.1)
        self.contrast_spin = self._double_spin(-100, 100, 0.1)
        self.level_black_spin = self._double_spin(0, 255, 0.1)
        self.level_mid_spin = self._double_spin(0.1, 9.99, 0.01, 1.0)
        self.level_white_spin = self._double_spin(1, 255, 0.1, 255.0)
        self.gamma_spin = self._double_spin(0.1, 9.99, 0.01, 1.0)

        form.addRow("Brightness", self.brightness_spin)
        form.addRow("Contrast", self.contrast_spin)
        form.addRow("Levels Black", self.level_black_spin)
        form.addRow("Levels Midpoint", self.level_mid_spin)
        form.addRow("Levels White", self.level_white_spin)
        form.addRow("Gamma", self.gamma_spin)
        return group

    def _build_color_group(self) -> QGroupBox:
        group = QGroupBox("Color")
        form = QFormLayout(group)

        self.saturation_spin = self._double_spin(-100, 100, 0.1)
        self.hue_spin = self._double_spin(-180, 180, 0.1)
        self.colorize_check = QCheckBox("Enable colorize")
        self.colorize_color_edit = QLineEdit("#8b6a4e")
        self.colorize_strength_spin = self._double_spin(0, 100, 0.1)

        form.addRow("Saturation", self.saturation_spin)
        form.addRow("Hue", self.hue_spin)
        form.addRow(self.colorize_check)
        form.addRow("Tint color", self.colorize_color_edit)
        form.addRow("Tint strength %", self.colorize_strength_spin)
        return group

    def _build_geometry_group(self) -> QGroupBox:
        group = QGroupBox("Geometry")
        form = QFormLayout(group)

        self.resize_mode_combo = QComboBox()
        self.resize_mode_combo.addItems(["none", "percent", "pixels"])
        self.resize_percent_spin = self._double_spin(1, 400, 0.1, 100)
        self.resize_width_spin = QSpinBox()
        self.resize_width_spin.setRange(0, 40000)
        self.resize_height_spin = QSpinBox()
        self.resize_height_spin.setRange(0, 40000)
        self.keep_aspect_check = QCheckBox("Keep aspect ratio")
        self.keep_aspect_check.setChecked(True)

        self.trim_check = QCheckBox("Trim transparent border")
        self.crop_check = QCheckBox("Enable crop")
        self.crop_x_spin = QSpinBox()
        self.crop_x_spin.setRange(0, 40000)
        self.crop_y_spin = QSpinBox()
        self.crop_y_spin.setRange(0, 40000)
        self.crop_w_spin = QSpinBox()
        self.crop_w_spin.setRange(0, 40000)
        self.crop_h_spin = QSpinBox()
        self.crop_h_spin.setRange(0, 40000)
        self.padding_spin = QSpinBox()
        self.padding_spin.setRange(0, 2000)

        form.addRow("Resize mode", self.resize_mode_combo)
        form.addRow("Resize %", self.resize_percent_spin)
        form.addRow("Resize width", self.resize_width_spin)
        form.addRow("Resize height", self.resize_height_spin)
        form.addRow(self.keep_aspect_check)
        form.addRow(self.trim_check)
        form.addRow(self.crop_check)
        form.addRow("Crop X", self.crop_x_spin)
        form.addRow("Crop Y", self.crop_y_spin)
        form.addRow("Crop width", self.crop_w_spin)
        form.addRow("Crop height", self.crop_h_spin)
        form.addRow("Padding px", self.padding_spin)
        return group

    def _build_sharpen_group(self) -> QGroupBox:
        group = QGroupBox("Sharpen / Unsharp Mask")
        form = QFormLayout(group)

        self.sharp_radius_spin = self._double_spin(0, 20, 0.01, 0.8)
        self.sharp_sigma_spin = self._double_spin(0, 20, 0.01, 0.6)
        self.sharp_amount_spin = self._double_spin(0, 20, 0.01)
        self.sharp_threshold_spin = self._double_spin(0, 10, 0.01)

        form.addRow("Radius", self.sharp_radius_spin)
        form.addRow("Sigma", self.sharp_sigma_spin)
        form.addRow("Amount", self.sharp_amount_spin)
        form.addRow("Threshold", self.sharp_threshold_spin)
        return group

    def _build_option_group(self) -> QGroupBox:
        group = QGroupBox("Options")
        layout = QVBoxLayout(group)
        self.normalize_check = QCheckBox("Normalize")
        self.contrast_stretch_check = QCheckBox("Contrast stretch")
        self.set_ppi_check = QCheckBox("Set 300 PPI metadata")
        self.set_ppi_check.setChecked(True)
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

    def _bind_shortcuts(self) -> None:
        QShortcut(QKeySequence("Right"), self, activated=self._next_image)
        QShortcut(QKeySequence("Left"), self, activated=self._prev_image)
        QShortcut(QKeySequence("N"), self, activated=self._next_image)
        QShortcut(QKeySequence("P"), self, activated=self._prev_image)
        QShortcut(QKeySequence("B"), self, activated=self._toggle_preview_mode)
        QShortcut(QKeySequence("E"), self, activated=self._export_current)
        QShortcut(QKeySequence("R"), self, activated=lambda: self._set_status(WorkflowState.STATUS_REVISIT))
        QShortcut(QKeySequence("S"), self, activated=lambda: self._set_status(WorkflowState.STATUS_SKIPPED))
        QShortcut(QKeySequence("Ctrl+J"), self, activated=lambda: self.jump_spin.setFocus())
        QShortcut(QKeySequence("Ctrl+Enter"), self, activated=self._render_preview)

    def _populate_queue(self) -> None:
        self.queue_list.blockSignals(True)
        self.queue_list.clear()
        counts = self.state.counts()
        self.jump_spin.setMaximum(max(1, self.state.total))

        for entry in self.state.queue:
            status = entry.get("status", "pending")
            label = f"[{status.upper()}] {Path(entry.get('path', '')).name}"
            self.queue_list.addItem(QListWidgetItem(label))

        self.queue_list.blockSignals(False)
        self.status_label.setText(
            (
                f"Queue: total {self.state.total} | pending {counts['pending']} | done {counts['done']} | "
                f"revisit {counts['revisit']} | error {counts['error']}"
            )
        )

    def _entry_from_row(self, row: int):
        if 0 <= row < self.state.total:
            return self.state.queue[row]
        return None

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

        self._apply_settings(AdjustmentSettings.from_dict(entry.get("applied_adjustments")))
        self._refresh_analysis()
        self._render_preview()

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
        self.state.set_status(status)
        self._populate_queue()
        self._load_entry(self.state.index)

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

    def _persist_current_settings(self) -> None:
        if not self.state.current:
            return
        self.state.set_current_settings(self._collect_settings())
        self.state.save_manifest()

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
        try:
            run_magick(source, self.preview_path, settings, preview=True)
            self.state.set_current_settings(settings)
            self.state.save_manifest()
            if not self.show_original_checkbox.isChecked():
                self._refresh_preview_display()
        except Exception as exc:
            self.state.append_json_log(
                "preview-error",
                {"source": str(source), "error": str(exc)},
                traceback.format_exc(),
            )
            QMessageBox.critical(self, "Preview failed", str(exc))

    def _refresh_analysis(self) -> None:
        entry = self.state.current
        if not entry:
            return
        source = Path(entry["path"])
        if not source.is_file():
            self.recommend_label.setText("Missing source image")
            return

        analysis = analyze_image(source)
        target_raw = entry.get("target") or {}

        class TargetObj:
            required_width = target_raw.get("required_width")
            required_height = target_raw.get("required_height")

        bundle = build_recommendations(
            analysis=analysis,
            target=TargetObj(),
            recent_analyses=self.state.recent_done_analyses(),
        )
        self.state.set_analysis(analysis, bundle.lines, bundle.cohesion_warnings)
        self.state.save_manifest()

        metrics = (
            f"Metrics: {analysis.width}x{analysis.height}px | "
            f"brightness {analysis.brightness:.3f} | contrast {analysis.contrast:.3f} | "
            f"saturation {analysis.saturation:.3f} | alpha {analysis.alpha_coverage:.3f} | "
            f"edge {analysis.edge_detail:.3f}"
        )
        text = "\n".join(bundle.lines)
        self.recommend_label.setText(f"{metrics}\n{text}")

        target_info = []
        req_w = target_raw.get("required_width")
        req_h = target_raw.get("required_height")
        rec_w = target_raw.get("recommended_width")
        rec_h = target_raw.get("recommended_height")
        if req_w and req_h:
            target_info.append(f"required {req_w}x{req_h}")
        if rec_w and rec_h:
            target_info.append(f"recommended {rec_w}x{rec_h}")
        if target_raw.get("source"):
            target_info.append(f"source: {target_raw.get('source')}")
        if not target_info:
            target_info.append("target unknown")
        self.render_target_label.setText("Render target: " + " | ".join(target_info))

    def _apply_suggested_values(self) -> None:
        lines = (self.state.current or {}).get("recommendations") or []
        for line in lines:
            if line.startswith("Suggested Brightness:"):
                self.brightness_spin.setValue(float(line.split(":", 1)[1].strip()))
            elif line.startswith("Suggested Contrast:"):
                self.contrast_spin.setValue(float(line.split(":", 1)[1].strip()))
            elif line.startswith("Suggested Saturation:"):
                self.saturation_spin.setValue(float(line.split(":", 1)[1].strip()))
            elif line.startswith("Suggested Sharpen Amount:"):
                self.sharp_amount_spin.setValue(float(line.split(":", 1)[1].strip()))
        self._render_preview()

    def _reuse_last_exported(self) -> None:
        self._apply_settings(AdjustmentSettings.from_dict(self.state.last_settings))
        self._render_preview()

    def _export_current(self) -> None:
        entry = self.state.current
        if not entry:
            return
        source = Path(entry["path"])
        if not source.is_file():
            QMessageBox.warning(self, "Missing source", f"Source file missing:\n{source}")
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

            QMessageBox.information(
                self,
                "Export complete",
                f"Verified PNG exported:\n{output}\n\nDimensions: {width}x{height}\nBytes: {size}",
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

    def _load_presets(self) -> dict[str, dict]:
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
        self.paths.presets_path.write_text(json.dumps(self.presets, indent=2) + "\n", encoding="utf-8")

    def _save_preset(self) -> None:
        name, selected_filter = QFileDialog.getSaveFileName(
            self,
            "Save preset as JSON filename",
            str(self.paths.reports_dir / "preset.json"),
            "JSON Files (*.json)",
        )
        if not selected_filter or not name:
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
