from __future__ import annotations

import json
import os
import tempfile
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .analysis import ImageAnalysis
from .config import ToolPaths
from .pipeline import AdjustmentSettings, verify_export
from .targets import ResizeTarget, TargetResolver


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass(slots=True)
class ExportResult:
    output_path: Path
    width: int
    height: int
    file_size: int


class WorkflowState:
    MANIFEST_VERSION = 1

    STATUS_PENDING = "pending"
    STATUS_DONE = "done"
    STATUS_REVISIT = "revisit"
    STATUS_SKIPPED = "skipped"
    STATUS_ERROR = "error"
    STATUS_MISSING = "missing"
    STATUS_EXPORTING = "exporting"

    def __init__(self, paths: ToolPaths, resolver: TargetResolver):
        self.paths = paths
        self.resolver = resolver
        self._created_at = now_iso()
        self._queue: list[dict[str, Any]] = []
        self._index = 0
        self.last_settings = AdjustmentSettings().to_dict()
        self._scan_source()
        self.load_manifest()
        self.recover_incomplete_exports()
        self.save_manifest()

    def _scan_source(self) -> None:
        self._queue = []
        if not self.paths.source_dir.is_dir():
            return
        for path in sorted(self.paths.source_dir.rglob("*.png")):
            if path.is_file():
                self._queue.append(self._new_entry(path))

    def _new_entry(self, abs_path: Path) -> dict[str, Any]:
        rel_path = abs_path.relative_to(self.paths.repo_root).as_posix()
        target = self.resolver.resolve(rel_path, str(abs_path))
        width, height = self._safe_dims(abs_path)
        return {
            "path": str(abs_path),
            "rel_path": rel_path,
            "status": self.STATUS_PENDING,
            "last_updated": now_iso(),
            "notes": [],
            "source_width": width,
            "source_height": height,
            "output_path": None,
            "export_status": None,
            "exported_at": None,
            "output_size": None,
            "output_width": None,
            "output_height": None,
            "cleanup_done": False,
            "cleanup_at": None,
            "recovered_at": None,
            "recovery_note": None,
            "analysis": None,
            "recommendations": [],
            "cohesion_warnings": [],
            "suggested_settings": {},
            "applied_adjustments": AdjustmentSettings().to_dict(),
            "target": asdict(target),
        }

    @staticmethod
    def _safe_dims(path: Path) -> tuple[int | None, int | None]:
        try:
            from PIL import Image

            with Image.open(path) as img:
                return int(img.size[0]), int(img.size[1])
        except Exception:
            return None, None

    def _refresh_target(self, entry: dict[str, Any]) -> None:
        target = self.resolver.resolve(entry.get("rel_path", ""), entry.get("path", ""))
        entry["target"] = asdict(target)

    @property
    def queue(self) -> list[dict[str, Any]]:
        return self._queue

    @property
    def index(self) -> int:
        return self._index

    @property
    def current(self) -> dict[str, Any] | None:
        if 0 <= self._index < len(self._queue):
            return self._queue[self._index]
        return None

    @property
    def total(self) -> int:
        return len(self._queue)

    def counts(self) -> dict[str, int]:
        counts = {
            "pending": 0,
            "done": 0,
            "revisit": 0,
            "skipped": 0,
            "error": 0,
            "missing": 0,
            "exporting": 0,
        }
        for entry in self._queue:
            status = entry.get("status")
            if status in counts:
                counts[status] += 1
        return counts

    def jump(self, index: int) -> bool:
        if 0 <= index < self.total:
            self._index = index
            return True
        return False

    def next_image(self) -> bool:
        if self._index + 1 < self.total:
            self._index += 1
            return True
        return False

    def prev_image(self) -> bool:
        if self._index > 0:
            self._index -= 1
            return True
        return False

    def advance_to_next_pending(self) -> bool:
        for i in range(self._index + 1, self.total):
            if self._queue[i].get("status") == self.STATUS_PENDING:
                self._index = i
                return True
        return False

    def rescan(self) -> None:
        existing = {e["path"]: e for e in self._queue}
        self._scan_source()
        merged: list[dict[str, Any]] = []
        current_paths = {entry["path"] for entry in self._queue}

        for entry in self._queue:
            old = existing.get(entry["path"])
            if old:
                for key in (
                    "status",
                    "notes",
                    "output_path",
                    "export_status",
                    "exported_at",
                    "output_size",
                    "output_width",
                    "output_height",
                    "cleanup_done",
                    "cleanup_at",
                    "recovered_at",
                    "recovery_note",
                    "analysis",
                    "recommendations",
                    "cohesion_warnings",
                    "suggested_settings",
                    "applied_adjustments",
                ):
                    entry[key] = old.get(key)
            self._refresh_target(entry)
            merged.append(entry)

        for path, old in existing.items():
            if path not in current_paths:
                missing = dict(old)
                missing["status"] = self.STATUS_MISSING
                merged.append(missing)

        self._queue = merged
        self._index = min(self._index, max(0, self.total - 1))
        self.save_manifest()

    def set_status(self, status: str) -> None:
        entry = self.current
        if not entry:
            return
        entry["status"] = status
        entry["last_updated"] = now_iso()
        self.save_manifest()

    def set_current_settings(self, settings: AdjustmentSettings) -> None:
        entry = self.current
        if not entry:
            return
        data = settings.to_dict()
        entry["applied_adjustments"] = data
        self.last_settings = data
        entry["last_updated"] = now_iso()

    def set_analysis(
        self,
        analysis: ImageAnalysis,
        recommendations: list[str],
        cohesion_warnings: list[str],
        suggested_settings: dict | None = None,
    ) -> None:
        entry = self.current
        if not entry:
            return
        entry["analysis"] = {
            "width": analysis.width,
            "height": analysis.height,
            "dpi_x": analysis.dpi_x,
            "dpi_y": analysis.dpi_y,
            "brightness": analysis.brightness,
            "contrast": analysis.contrast,
            "saturation": analysis.saturation,
            "alpha_coverage": analysis.alpha_coverage,
            "edge_detail": analysis.edge_detail,
            "luma_p05": analysis.luma_p05,
            "luma_p95": analysis.luma_p95,
            "luma_p50": analysis.luma_p50,
            "analyzed_at": now_iso(),
        }
        entry["recommendations"] = list(recommendations)
        entry["cohesion_warnings"] = list(cohesion_warnings)
        entry["suggested_settings"] = dict(suggested_settings or {})
        entry["last_updated"] = now_iso()

    def recent_done_analyses(self, sample_size: int = 12) -> list[ImageAnalysis]:
        samples: list[ImageAnalysis] = []
        for entry in reversed(self._queue):
            if entry.get("status") != self.STATUS_DONE:
                continue
            analysis = entry.get("analysis") or {}
            try:
                samples.append(
                    ImageAnalysis(
                        width=int(analysis.get("width", 0)),
                        height=int(analysis.get("height", 0)),
                        dpi_x=float(analysis.get("dpi_x")) if analysis.get("dpi_x") else None,
                        dpi_y=float(analysis.get("dpi_y")) if analysis.get("dpi_y") else None,
                        brightness=float(analysis.get("brightness")),
                        contrast=float(analysis.get("contrast")),
                        saturation=float(analysis.get("saturation")),
                        alpha_coverage=float(analysis.get("alpha_coverage")),
                        edge_detail=float(analysis.get("edge_detail")),
                        luma_p05=float(analysis.get("luma_p05", 0.0)),
                        luma_p95=float(analysis.get("luma_p95", 1.0)),
                        luma_p50=float(analysis.get("luma_p50", 0.5)),
                    )
                )
            except Exception:
                continue
            if len(samples) >= sample_size:
                break
        return list(reversed(samples))

    def compute_output_path(self, source_path: Path) -> Path:
        rel = source_path.relative_to(self.paths.source_dir)
        return self.paths.output_dir / rel

    def start_export(self) -> Path:
        entry = self.current
        if not entry:
            raise RuntimeError("No current image selected")
        source_path = Path(entry["path"])
        output_path = self.compute_output_path(source_path)

        entry["status"] = self.STATUS_EXPORTING
        entry["export_status"] = "exporting"
        entry["output_path"] = str(output_path)
        entry["last_updated"] = now_iso()
        self.save_manifest()
        return output_path

    def finalize_export(self, result: ExportResult, cleanup_source: bool) -> None:
        entry = self.current
        if not entry:
            return

        entry["status"] = self.STATUS_DONE
        entry["export_status"] = "exported"
        entry["output_path"] = str(result.output_path)
        entry["exported_at"] = now_iso()
        entry["output_size"] = result.file_size
        entry["output_width"] = result.width
        entry["output_height"] = result.height
        entry["last_updated"] = now_iso()

        if cleanup_source:
            source_path = Path(entry["path"])
            if source_path.is_file():
                source_path.unlink()
                entry["cleanup_done"] = True
                entry["cleanup_at"] = now_iso()

        self.save_manifest()

    def fail_export(self, error_text: str) -> None:
        entry = self.current
        if not entry:
            return
        entry["status"] = self.STATUS_ERROR
        entry["export_status"] = "export_error"
        entry.setdefault("notes", []).append(f"export-error: {error_text}")
        entry["last_updated"] = now_iso()
        self.save_manifest()

    def recover_incomplete_exports(self) -> None:
        for entry in self._queue:
            if entry.get("export_status") != "exporting":
                continue
            output_path = entry.get("output_path")
            if not output_path:
                entry["status"] = self.STATUS_REVISIT
                entry["export_status"] = "export_error"
                entry["recovered_at"] = now_iso()
                entry["recovery_note"] = "No output path recorded during interrupted export"
                continue
            out = Path(output_path)
            try:
                width, height, size = verify_export(out)
                entry["status"] = self.STATUS_DONE
                entry["export_status"] = "exported"
                entry["output_width"] = width
                entry["output_height"] = height
                entry["output_size"] = size
                entry["recovered_at"] = now_iso()
                entry["recovery_note"] = "Recovered from interrupted export: output verified"
            except Exception:
                entry["status"] = self.STATUS_REVISIT
                entry["export_status"] = "export_error"
                entry["recovered_at"] = now_iso()
                entry["recovery_note"] = "Interrupted export had invalid output"

    def append_operation(self, action: str, detail: str) -> None:
        self.paths.reports_dir.mkdir(parents=True, exist_ok=True)
        line = f"{now_iso()} | {self.current_filename()} | {action} | {detail}\n"
        with self.paths.ops_log_path.open("a", encoding="utf-8") as handle:
            handle.write(line)

    def append_json_log(self, event: str, details: dict[str, Any] | None = None, traceback: str | None = None) -> None:
        payload: dict[str, Any] = {
            "timestamp": now_iso(),
            "event": event,
            "details": details or {},
        }
        if traceback:
            payload["traceback"] = traceback
        self.paths.reports_dir.mkdir(parents=True, exist_ok=True)
        with self.paths.json_log_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(payload, ensure_ascii=False) + "\n")

    def current_filename(self) -> str:
        entry = self.current
        if not entry:
            return "<none>"
        return Path(entry["path"]).name

    def save_manifest(self) -> None:
        self.paths.reports_dir.mkdir(parents=True, exist_ok=True)
        data = {
            "schema_version": self.MANIFEST_VERSION,
            "generated": self._created_at,
            "updated": now_iso(),
            "source_folder": str(self.paths.source_dir.relative_to(self.paths.repo_root).as_posix()),
            "output_folder": str(self.paths.output_dir.relative_to(self.paths.repo_root).as_posix()),
            "current_index": self._index,
            "last_settings": self.last_settings,
            "images": self._queue,
        }

        fd, tmp_path = tempfile.mkstemp(
            dir=str(self.paths.reports_dir),
            prefix="image-workflow-tool-manifest-",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(data, handle, indent=2)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
            Path(tmp_path).replace(self.paths.manifest_path)
        except Exception:
            Path(tmp_path).unlink(missing_ok=True)
            raise

    def load_manifest(self) -> None:
        if not self.paths.manifest_path.is_file():
            return
        try:
            data = json.loads(self.paths.manifest_path.read_text(encoding="utf-8"))
        except Exception:
            return

        if not isinstance(data, dict):
            return

        saved = {img.get("path"): img for img in data.get("images", []) if isinstance(img, dict)}
        merged: list[dict[str, Any]] = []

        for entry in self._queue:
            persisted = saved.get(entry["path"])
            if persisted:
                for key in (
                    "status",
                    "last_updated",
                    "notes",
                    "source_width",
                    "source_height",
                    "output_path",
                    "export_status",
                    "exported_at",
                    "output_size",
                    "output_width",
                    "output_height",
                    "cleanup_done",
                    "cleanup_at",
                    "recovered_at",
                    "recovery_note",
                    "analysis",
                    "recommendations",
                    "cohesion_warnings",
                    "suggested_settings",
                    "applied_adjustments",
                    "target",
                ):
                    if key in persisted:
                        entry[key] = persisted.get(key)
            self._refresh_target(entry)
            merged.append(entry)

        scanned_paths = {e["path"] for e in merged}
        for path, persisted in saved.items():
            if path not in scanned_paths:
                missing = dict(persisted)
                missing["status"] = self.STATUS_MISSING
                merged.append(missing)

        self._queue = merged
        self._index = int(data.get("current_index", 0)) if self._queue else 0
        self._index = min(max(self._index, 0), max(len(self._queue) - 1, 0))
        self.last_settings = data.get("last_settings") or self.last_settings
