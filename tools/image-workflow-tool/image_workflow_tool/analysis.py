from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

from .targets import ResizeTarget


@dataclass(slots=True)
class ImageAnalysis:
    width: int
    height: int
    dpi_x: float | None
    dpi_y: float | None
    brightness: float
    contrast: float
    saturation: float
    alpha_coverage: float
    edge_detail: float


@dataclass(slots=True)
class RecommendationBundle:
    lines: list[str]
    cohesion_warnings: list[str]


def analyze_image(path: Path, sample_size: int = 256) -> ImageAnalysis:
    with Image.open(path) as img:
        width, height = img.size
        dpi = img.info.get("dpi")
        if isinstance(dpi, (tuple, list)) and len(dpi) >= 2:
            dpi_x = float(dpi[0])
            dpi_y = float(dpi[1])
        else:
            dpi_x = None
            dpi_y = None

        rgba = img.convert("RGBA")
        rgba.thumbnail((sample_size, sample_size), Image.Resampling.LANCZOS)
        arr = np.asarray(rgba, dtype=np.float32) / 255.0

    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3]
    visible_mask = alpha > 0.01
    if not np.any(visible_mask):
        visible_mask = np.ones_like(alpha, dtype=bool)

    luma = rgb[:, :, 0] * 0.2126 + rgb[:, :, 1] * 0.7152 + rgb[:, :, 2] * 0.0722
    brightness = float(np.mean(luma[visible_mask]))
    contrast = float(np.std(luma[visible_mask]))

    c_max = np.max(rgb, axis=2)
    c_min = np.min(rgb, axis=2)
    saturation_map = np.where(c_max <= 0.0, 0.0, (c_max - c_min) / c_max)
    saturation = float(np.mean(saturation_map[visible_mask]))

    alpha_coverage = float(np.mean(visible_mask))

    grad_x = np.abs(np.diff(luma, axis=1))
    grad_y = np.abs(np.diff(luma, axis=0))
    edge_detail = float((np.mean(grad_x) + np.mean(grad_y)) / 2.0)

    return ImageAnalysis(
        width=width,
        height=height,
        dpi_x=dpi_x,
        dpi_y=dpi_y,
        brightness=brightness,
        contrast=contrast,
        saturation=saturation,
        alpha_coverage=alpha_coverage,
        edge_detail=edge_detail,
    )


def build_recommendations(
    analysis: ImageAnalysis,
    target: ResizeTarget,
    recent_analyses: list[ImageAnalysis],
) -> RecommendationBundle:
    lines: list[str] = []
    cohesion_warnings: list[str] = []

    if analysis.brightness < 0.42:
        lines.append(f"Suggested Brightness: +{int(round((0.47 - analysis.brightness) * 50))}")
    elif analysis.brightness > 0.72:
        lines.append(f"Suggested Brightness: {int(round((0.68 - analysis.brightness) * 45))}")

    if analysis.contrast < 0.16:
        lines.append(f"Suggested Contrast: +{int(round((0.22 - analysis.contrast) * 80))}")
    elif analysis.contrast > 0.40:
        lines.append(f"Suggested Contrast: {int(round((0.34 - analysis.contrast) * 80))}")

    if analysis.saturation > 0.34:
        lines.append(f"Suggested Saturation: {int(round((0.26 - analysis.saturation) * 40))}")
    elif analysis.saturation < 0.07:
        lines.append(f"Suggested Saturation: +{int(round((0.10 - analysis.saturation) * 40))}")

    if analysis.edge_detail < 0.045:
        lines.append("Suggested Sharpen Amount: 1.2")

    if target.required_width and target.required_height:
        if analysis.width < target.required_width or analysis.height < target.required_height:
            lines.append("Warning: undersized for render target")

    if analysis.dpi_x and analysis.dpi_y and (analysis.dpi_x < 300 or analysis.dpi_y < 300):
        lines.append("Warning: source metadata below 300 PPI")

    if recent_analyses:
        b_mean = float(np.mean([x.brightness for x in recent_analyses]))
        c_mean = float(np.mean([x.contrast for x in recent_analyses]))
        s_mean = float(np.mean([x.saturation for x in recent_analyses]))
        e_mean = float(np.mean([x.edge_detail for x in recent_analyses]))

        if abs(analysis.brightness - b_mean) > 0.15:
            cohesion_warnings.append("Warning: brightness drifts from recent recipe images")
        if abs(analysis.contrast - c_mean) > 0.08:
            cohesion_warnings.append("Warning: contrast drift vs recent recipe images")
        if abs(analysis.saturation - s_mean) > 0.11:
            cohesion_warnings.append("Warning: saturation drift vs recent recipe images")
        if analysis.edge_detail < e_mean * 0.75:
            cohesion_warnings.append("Warning: softer than recent recipe images")

    lines.extend(cohesion_warnings)
    if not lines:
        lines.append("No strong corrections suggested")
    return RecommendationBundle(lines=lines[:8], cohesion_warnings=cohesion_warnings)
