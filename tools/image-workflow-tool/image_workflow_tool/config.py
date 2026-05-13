from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

IMAGE_REVIEW_SOURCE_FOLDER = "images-review-source"
IMAGE_OPTIMIZED_FOLDER = "images-optimized"
IMAGE_MASTER_FOLDER = "images"


def find_repo_root(start: Path | None = None) -> Path:
    candidate = (start or Path(__file__).resolve()).resolve()
    if candidate.is_file():
        candidate = candidate.parent
    for _ in range(10):
        if (candidate / "data" / "index.json").is_file():
            return candidate
        if candidate.parent == candidate:
            break
        candidate = candidate.parent
    raise RuntimeError("Could not locate repository root (missing data/index.json).")


@dataclass(slots=True)
class ToolPaths:
    repo_root: Path
    source_dir: Path
    output_dir: Path
    reports_dir: Path
    manifest_path: Path
    ops_log_path: Path
    json_log_path: Path
    rendered_sizes_path: Path
    presets_path: Path


@dataclass(slots=True)
class TargetRules:
    default_required_width: int | None = None
    default_required_height: int | None = None
    recommended_headroom: float = 1.05
    print_dpi: int = 300
    screen_dpi: int = 96


def default_paths(repo_root: Path) -> ToolPaths:
    reports_dir = repo_root / "reports"
    return ToolPaths(
        repo_root=repo_root,
        source_dir=repo_root / "assets" / IMAGE_REVIEW_SOURCE_FOLDER,
        output_dir=repo_root / "assets" / IMAGE_OPTIMIZED_FOLDER,
        reports_dir=reports_dir,
        manifest_path=reports_dir / "image-workflow-tool-manifest.json",
        ops_log_path=reports_dir / "image-workflow-tool-operations.log",
        json_log_path=reports_dir / "image-workflow-tool.log",
        rendered_sizes_path=reports_dir / "rendered-image-sizes.json",
        presets_path=reports_dir / "image-workflow-tool-presets.json",
    )
