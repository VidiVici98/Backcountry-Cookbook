from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .config import (
    IMAGE_MASTER_FOLDER,
    IMAGE_OPTIMIZED_FOLDER,
    IMAGE_REVIEW_SOURCE_FOLDER,
    TargetRules,
)


@dataclass(slots=True)
class ResizeTarget:
    rendered_css_width: int | None
    rendered_css_height: int | None
    required_width: int | None
    required_height: int | None
    recommended_width: int | None
    recommended_height: int | None
    largest_render_page: int | None = None
    multiple_render_sizes: bool = False
    source: str = "unknown"


class TargetResolver:
    def __init__(self, rendered_sizes_path: Path, rules: TargetRules):
        self._sizes_path = rendered_sizes_path
        self._rules = rules
        self._by_norm_path: dict[str, dict[str, Any]] = {}
        self._loaded = False

    @staticmethod
    def _norm(path_like: str) -> str:
        return path_like.replace("\\", "/").lstrip("/").lower()

    def load(self) -> None:
        self._by_norm_path.clear()
        self._loaded = True
        if not self._sizes_path.is_file():
            return
        try:
            data = json.loads(self._sizes_path.read_text(encoding="utf-8"))
        except Exception:
            return
        for image in data.get("images", []):
            src = image.get("src")
            if not src:
                continue
            self._by_norm_path[self._norm(src)] = image

    def _fragments(self, rel_path: str, abs_path: str) -> list[str]:
        fragments = set()
        for item in (rel_path, abs_path):
            if not item:
                continue
            norm = self._norm(item)
            fragments.add(norm)
            for folder in (IMAGE_REVIEW_SOURCE_FOLDER, IMAGE_OPTIMIZED_FOLDER, IMAGE_MASTER_FOLDER):
                marker = f"assets/{folder}/"
                idx = norm.find(marker)
                if idx >= 0:
                    tail = norm[idx + len(marker) :]
                    fragments.add(f"assets/{IMAGE_MASTER_FOLDER}/{tail}")
                    fragments.add(f"assets/{IMAGE_REVIEW_SOURCE_FOLDER}/{tail}")
                    fragments.add(f"assets/{IMAGE_OPTIMIZED_FOLDER}/{tail}")
        return list(fragments)

    def resolve(self, rel_path: str, abs_path: str) -> ResizeTarget:
        if not self._loaded:
            self.load()

        record = None
        for fragment in self._fragments(rel_path, abs_path):
            record = self._by_norm_path.get(fragment)
            if record:
                break

        if record:
            return ResizeTarget(
                rendered_css_width=record.get("rendered_css_width"),
                rendered_css_height=record.get("rendered_css_height"),
                required_width=record.get("required_width"),
                required_height=record.get("required_height"),
                recommended_width=record.get("recommended_width"),
                recommended_height=record.get("recommended_height"),
                largest_render_page=record.get("largest_render_page"),
                multiple_render_sizes=bool(record.get("multiple_render_sizes", False)),
                source="rendered-size-map",
            )

        req_w = self._rules.default_required_width
        req_h = self._rules.default_required_height
        if req_w and req_h:
            return ResizeTarget(
                rendered_css_width=None,
                rendered_css_height=None,
                required_width=req_w,
                required_height=req_h,
                recommended_width=round(req_w * self._rules.recommended_headroom),
                recommended_height=round(req_h * self._rules.recommended_headroom),
                source="fallback-rule",
            )

        return ResizeTarget(
            rendered_css_width=None,
            rendered_css_height=None,
            required_width=None,
            required_height=None,
            recommended_width=None,
            recommended_height=None,
            source="unknown",
        )
