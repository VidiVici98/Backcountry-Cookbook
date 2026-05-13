from __future__ import annotations

from dataclasses import dataclass, field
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
    # Histogram percentile data (added; defaults allow old manifest data to load)
    luma_p05: float = 0.0   # 5th percentile of luminance — shadow floor
    luma_p95: float = 1.0   # 95th percentile — highlight ceiling
    luma_p50: float = 0.5   # median — midtone centre


@dataclass
class RecommendationBundle:
    lines: list[str]
    cohesion_warnings: list[str]
    # Direct field→value map consumed by "Apply Suggestions" without text parsing
    suggested_settings: dict = field(default_factory=dict)


def analyze_image(path: Path, sample_size: int = 128) -> ImageAnalysis:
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
    luma_visible = luma[visible_mask]

    brightness = float(np.mean(luma_visible))
    contrast = float(np.std(luma_visible))
    luma_p05 = float(np.percentile(luma_visible, 5))
    luma_p95 = float(np.percentile(luma_visible, 95))
    luma_p50 = float(np.percentile(luma_visible, 50))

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
        luma_p05=luma_p05,
        luma_p95=luma_p95,
        luma_p50=luma_p50,
    )


def build_recommendations(
    analysis: ImageAnalysis,
    target: ResizeTarget,
    recent_analyses: list[ImageAnalysis],
) -> RecommendationBundle:
    lines: list[str] = []
    cohesion_warnings: list[str] = []
    suggested: dict = {}

    tonal_range = analysis.luma_p95 - analysis.luma_p05

    # ── Levels: only flag clearly hazy images (floor > 0.30 = 77/255) ────────
    # Intentional light backgrounds (parchment, paper, illustrations) have a
    # naturally high luminance floor and should NOT trigger this correction.
    if analysis.luma_p05 > 0.30:
        black_pt = max(0.0, round(analysis.luma_p05 * 255 * 0.75, 1))
        lines.append(f"Levels Black: {black_pt:.0f}  (shadow floor at {analysis.luma_p05:.2f} — hazy image)")
        suggested["levels_black"] = black_pt

    # Levels White: only when highlights are clearly compressed (below 0.78 = 200/255)
    if analysis.luma_p95 < 0.78:
        white_pt = min(255.0, round(analysis.luma_p95 * 255 * 1.08, 1))
        lines.append(f"Levels White: {white_pt:.0f}  (highlight ceiling at {analysis.luma_p95:.2f} — compressed)")
        suggested["levels_white"] = white_pt

    # ── Auto-correct: very narrow tonal range only ──────────────────────────
    if tonal_range < 0.25 and "levels_black" not in suggested and "levels_white" not in suggested:
        lines.append("Contrast Stretch: ON  (very narrow tonal range — auto-expand recommended)")
        suggested["contrast_stretch"] = True

    # ── Gamma: only for clearly dark or clearly blown midtones ─────────────
    if analysis.luma_p50 < 0.20 and analysis.brightness < 0.28:
        gamma_val = round(min(2.0, 1.0 + (0.35 - analysis.brightness) * 1.5), 2)
        lines.append(f"Gamma: {gamma_val:.2f}  (dark midtones — p50={analysis.luma_p50:.2f})")
        suggested["gamma"] = gamma_val
    elif analysis.luma_p50 > 0.82 and analysis.brightness > 0.85:
        gamma_val = round(max(0.6, 1.0 - (analysis.brightness - 0.80) * 0.8), 2)
        lines.append(f"Gamma: {gamma_val:.2f}  (blown midtones — p50={analysis.luma_p50:.2f})")
        suggested["gamma"] = gamma_val

    # ── Brightness: only clearly under or over-exposed ──────────────────────
    if analysis.brightness < 0.30:
        b_val = int(round((0.42 - analysis.brightness) * 45))
        lines.append(f"Brightness: +{b_val}  (mean {analysis.brightness:.3f} — under-exposed)")
        suggested["brightness"] = float(b_val)
    elif analysis.brightness > 0.88:
        b_val = int(round((0.78 - analysis.brightness) * 40))
        lines.append(f"Brightness: {b_val}  (mean {analysis.brightness:.3f} — over-exposed)")
        suggested["brightness"] = float(b_val)

    # ── Contrast: only for genuinely flat or excessively harsh images ───────
    if analysis.contrast < 0.08:
        c_val = int(round((0.15 - analysis.contrast) * 60))
        lines.append(f"Contrast: +{c_val}  (std {analysis.contrast:.3f} — very flat)")
        suggested["contrast"] = float(c_val)
    elif analysis.contrast > 0.48:
        c_val = int(round((0.38 - analysis.contrast) * 60))
        lines.append(f"Contrast: {c_val}  (std {analysis.contrast:.3f} — very harsh)")
        suggested["contrast"] = float(c_val)

    # ── Saturation: only extreme cases ─────────────────────────────────────
    if analysis.saturation > 0.50:
        s_val = int(round((0.30 - analysis.saturation) * 30))
        lines.append(f"Saturation: {s_val}  (mean {analysis.saturation:.3f} — oversaturated)")
        suggested["saturation"] = float(s_val)
    elif analysis.saturation < 0.03:
        s_val = int(round((0.08 - analysis.saturation) * 30))
        lines.append(f"Saturation: +{s_val}  (mean {analysis.saturation:.3f} — near-greyscale)")
        suggested["saturation"] = float(s_val)

    # ── Sharpen ─────────────────────────────────────────────────────────────
    if analysis.edge_detail < 0.045:
        lines.append(f"Sharpen Amount: 1.2  Radius: 0.8  Sigma: 0.6  (soft — edge {analysis.edge_detail:.4f})")
        suggested["sharpen_amount"] = 1.2
        suggested["sharpen_radius"] = 0.8
        suggested["sharpen_sigma"] = 0.6
        suggested["sharpen_threshold"] = 0.02
    elif analysis.edge_detail < 0.065:
        lines.append(f"Sharpen Amount: 0.6  Radius: 0.5  Sigma: 0.4  (slightly soft — edge {analysis.edge_detail:.4f})")
        suggested["sharpen_amount"] = 0.6
        suggested["sharpen_radius"] = 0.5
        suggested["sharpen_sigma"] = 0.4
        suggested["sharpen_threshold"] = 0.01

    # ── Size & DPI warnings ─────────────────────────────────────────────────
    if target.required_width and target.required_height:
        if analysis.width < target.required_width or analysis.height < target.required_height:
            lines.append(
                f"! Undersized: source {analysis.width}x{analysis.height} < "
                f"required {target.required_width}x{target.required_height}"
            )

    if analysis.dpi_x and analysis.dpi_y and (analysis.dpi_x < 300 or analysis.dpi_y < 300):
        lines.append(f"! Source DPI {analysis.dpi_x:.0f}x{analysis.dpi_y:.0f} below 300")

    # ── Cohesion: consistency with recent done exports ──────────────────────
    if recent_analyses:
        b_mean = float(np.mean([x.brightness for x in recent_analyses]))
        c_mean = float(np.mean([x.contrast for x in recent_analyses]))
        s_mean = float(np.mean([x.saturation for x in recent_analyses]))
        e_mean = float(np.mean([x.edge_detail for x in recent_analyses]))

        if abs(analysis.brightness - b_mean) > 0.15:
            cohesion_warnings.append(
                f"! Brightness {analysis.brightness:.2f} drifts from recent avg {b_mean:.2f}"
            )
        if abs(analysis.contrast - c_mean) > 0.08:
            cohesion_warnings.append(
                f"! Contrast {analysis.contrast:.2f} drifts from recent avg {c_mean:.2f}"
            )
        if abs(analysis.saturation - s_mean) > 0.11:
            cohesion_warnings.append(
                f"! Saturation {analysis.saturation:.2f} drifts from recent avg {s_mean:.2f}"
            )
        if analysis.edge_detail < e_mean * 0.75:
            cohesion_warnings.append(
                f"! Softer than recent exports (edge {analysis.edge_detail:.4f} vs avg {e_mean:.4f})"
            )

    lines.extend(cohesion_warnings)
    if not lines:
        lines.append("No corrections suggested — image looks good as-is.")

    return RecommendationBundle(
        lines=lines[:12],
        cohesion_warnings=cohesion_warnings,
        suggested_settings=suggested,
    )
