from __future__ import annotations

import subprocess
from dataclasses import asdict, dataclass
from pathlib import Path

from PIL import Image

MAGICK_TIMEOUT_SECONDS = 120


class ImageMagickError(RuntimeError):
    pass


@dataclass(slots=True)
class AdjustmentSettings:
    brightness: float = 0.0
    contrast: float = 0.0
    levels_black: float = 0.0
    levels_midpoint: float = 1.0
    levels_white: float = 255.0
    gamma: float = 1.0
    saturation: float = 0.0
    hue: float = 0.0
    colorize_enabled: bool = False
    colorize_color: str = "#8b6a4e"
    colorize_strength: float = 0.0
    resize_mode: str = "none"  # none | percent | pixels
    resize_percent: float = 100.0
    resize_width: int = 0
    resize_height: int = 0
    keep_aspect: bool = True
    sharpen_radius: float = 0.8
    sharpen_sigma: float = 0.6
    sharpen_amount: float = 0.0
    sharpen_threshold: float = 0.0
    normalize: bool = False
    contrast_stretch: bool = False
    trim: bool = False
    crop_enabled: bool = False
    crop_x: int = 0
    crop_y: int = 0
    crop_width: int = 0
    crop_height: int = 0
    padding: int = 0
    set_300_ppi: bool = True

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, value: dict | None) -> "AdjustmentSettings":
        if not value:
            return cls()
        base = cls()
        for key, incoming in value.items():
            if hasattr(base, key):
                setattr(base, key, incoming)
        return base


def ensure_magick_available() -> None:
    result = subprocess.run(
        ["convert", "-version"],
        capture_output=True,
        text=True,
        check=False,
        timeout=30,
    )
    if result.returncode != 0:
        raise ImageMagickError("ImageMagick not available: install `magick` CLI first.")


def _level_arg(black: float, white: float, midpoint: float) -> str:
    black = max(0.0, min(254.0, black))
    white = max(0.0, min(255.0, white))
    if white <= black:
        white = black + 1.0
    black_pct = (black / 255.0) * 100.0
    white_pct = (white / 255.0) * 100.0
    midpoint = max(0.1, min(9.99, midpoint))
    return f"{black_pct:.4f}%,{white_pct:.4f}%,{midpoint:.4f}"


def _hue_rotation_to_modulate_hue(hue_degrees: float) -> float:
    """Convert a -180..180 hue rotation (degrees) into ImageMagick modulate hue percent."""
    return 100.0 + (hue_degrees / 360.0) * 100.0


def build_magick_args(settings: AdjustmentSettings) -> list[str]:
    """Build ordered ImageMagick argument list.

    Operation order matters for output quality:
      1. Geometric prep  — trim & crop on original geometry before any color work
      2. Auto-correct    — normalize / contrast-stretch expands tonal range first
      3. Levels & gamma  — set black/white points and midtone curve before fine-tuning
      4. Brightness/contrast — fine-tune overall tone after range is established
      5. Color           — saturation/hue/colorize after luminance is finalised
      6. Resize          — downsample after all corrections (Lanczos on corrected pixels)
      7. Sharpen         — unsharp mask targets the final output resolution, not source
      8. Padding/metadata — border and PPI tag on the finished output
    """
    args: list[str] = []

    # 1. Geometric prep — operate on original geometry first
    if settings.trim:
        args.extend(["-trim", "+repage"])

    if settings.crop_enabled and settings.crop_width > 0 and settings.crop_height > 0:
        args.extend([
            "-crop",
            f"{settings.crop_width}x{settings.crop_height}+{settings.crop_x}+{settings.crop_y}",
            "+repage",
        ])

    # 2. Auto-correct — expand tonal range before manual level adjustments
    if settings.normalize:
        args.append("-normalize")

    if settings.contrast_stretch:
        args.extend(["-contrast-stretch", "0.5%x0.5%"])

    # 3. Levels & gamma — establish tonal range BEFORE brightness/contrast
    if (
        abs(settings.levels_black) > 0.001
        or abs(settings.levels_white - 255.0) > 0.001
        or abs(settings.levels_midpoint - 1.0) > 0.001
    ):
        args.extend([
            "-level",
            _level_arg(settings.levels_black, settings.levels_white, settings.levels_midpoint),
        ])

    if abs(settings.gamma - 1.0) > 0.0001:
        args.extend(["-gamma", f"{settings.gamma:.5f}"])

    # 4. Brightness/contrast — fine-tune after tonal range is set
    if abs(settings.brightness) > 0.001 or abs(settings.contrast) > 0.001:
        args.extend(["-brightness-contrast", f"{settings.brightness:.3f}x{settings.contrast:.3f}"])

    # 5. Color — saturation/hue/colorize after luminance is finalised
    if abs(settings.saturation) > 0.001 or abs(settings.hue) > 0.001:
        sat = max(0.0, 100.0 + settings.saturation)
        hue = max(0.0, _hue_rotation_to_modulate_hue(settings.hue))
        args.extend(["-modulate", f"100,{sat:.3f},{hue:.3f}"])

    if settings.colorize_enabled and settings.colorize_strength > 0.0:
        args.extend(["-fill", settings.colorize_color, "-colorize", f"{settings.colorize_strength:.3f}%"])

    # 6. Resize — downsample after all corrections for maximum quality
    if settings.resize_mode == "percent" and abs(settings.resize_percent - 100.0) > 0.001:
        args.extend(["-filter", "Lanczos", "-resize", f"{settings.resize_percent:.3f}%"])
    elif settings.resize_mode == "pixels" and settings.resize_width > 0 and settings.resize_height > 0:
        resize_value = f"{settings.resize_width}x{settings.resize_height}"
        if not settings.keep_aspect:
            resize_value += "!"
        args.extend(["-filter", "Lanczos", "-resize", resize_value])

    # 7. Sharpen — after resize so unsharp mask targets final output resolution
    if settings.sharpen_amount > 0.0:
        args.extend(
            [
                "-unsharp",
                (
                    f"{max(settings.sharpen_radius, 0.0):.3f}x"
                    f"{max(settings.sharpen_sigma, 0.0):.3f}x"
                    f"{max(settings.sharpen_amount, 0.0):.3f}x"
                    f"{max(settings.sharpen_threshold, 0.0):.3f}"
                ),
            ]
        )

    # 8. Padding & metadata — final output decoration
    if settings.padding > 0:
        args.extend(["-bordercolor", "none", "-border", str(settings.padding)])

    if settings.set_300_ppi:
        args.extend(["-units", "PixelsPerInch", "-density", "300"])

    return args


def run_magick(
    input_path: Path,
    output_path: Path,
    settings: AdjustmentSettings,
    preview: bool = False,
    preview_size: int = 1800,
) -> None:
    transform_args = build_magick_args(settings)
    # Constrain ImageMagick RAM use — critical on memory-limited machines.
    # These limits cause IM to fail with an error rather than triggering OOM.
    mem_limit = "300MB" if preview else "500MB"
    map_limit = "600MB" if preview else "1000MB"
    command = [
        "convert",
        "-limit", "memory", mem_limit,
        "-limit", "map", map_limit,
        str(input_path),
        *transform_args,
    ]
    if preview:
        command.extend(["-thumbnail", f"{preview_size}x{preview_size}>"])
    command.append(f"png32:{output_path}")

    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=False,
            timeout=MAGICK_TIMEOUT_SECONDS,
        )
    except subprocess.TimeoutExpired as exc:
        raise ImageMagickError(
            f"ImageMagick timed out after {MAGICK_TIMEOUT_SECONDS}s for {input_path.name}"
        ) from exc
    if result.returncode != 0:
        stderr = (result.stderr or "").strip()
        raise ImageMagickError(f"ImageMagick failed: {stderr or 'unknown error'}")


def verify_export(path: Path) -> tuple[int, int, int]:
    if not path.is_file():
        raise ImageMagickError("Export verification failed: file missing")
    size = path.stat().st_size
    if size <= 0:
        raise ImageMagickError("Export verification failed: file is empty")

    with path.open("rb") as handle:
        signature = handle.read(8)
    if signature != b"\x89PNG\r\n\x1a\n":
        raise ImageMagickError("Export verification failed: output is not a valid PNG signature")

    with Image.open(path) as img:
        img.verify()
    with Image.open(path) as img:
        width, height = img.size

    if width <= 0 or height <= 0:
        raise ImageMagickError("Export verification failed: invalid dimensions")

    return width, height, size
