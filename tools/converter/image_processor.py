"""Render PDF pages, trim whitespace smartly, and encode WebP slides + thumbnails."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image, ImageOps


def render_pdf_page(page: pymupdf.Page, target_width: int = 1600, extra_scale: float = 1.0) -> Image.Image:
    rect = page.rect
    base_scale = (target_width * extra_scale) / max(rect.width, 1.0)
    scale = max(1.5, min(3.0, base_scale))
    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def load_image_file(path: Path) -> Image.Image:
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im)
        return im.convert("RGB").copy()


def crop_normalized(img: Image.Image, x1: float, y1: float, x2: float, y2: float) -> Image.Image:
    w, h = img.size
    px1 = max(0, min(w - 1, int(round(x1 * w))))
    py1 = max(0, min(h - 1, int(round(y1 * h))))
    px2 = max(px1 + 1, min(w, int(round(x2 * w))))
    py2 = max(py1 + 1, min(h, int(round(y2 * h))))
    return img.crop((px1, py1, px2, py2))


def smart_trim(img: Image.Image, padding_ratio: float = 0.04, threshold: int = 242) -> Image.Image:
    """Trim uniform white borders while keeping balanced padding around LEGO artwork."""
    gray = np.asarray(img.convert("L"))
    h, w = gray.shape
    if h < 16 or w < 16:
        return img

    non_white = gray < threshold
    # Ignore isolated 1px speckles by requiring minimal row/col density
    row_has = non_white.sum(axis=1) >= max(2, int(w * 0.002))
    col_has = non_white.sum(axis=0) >= max(2, int(h * 0.002))

    ys = np.where(row_has)[0]
    xs = np.where(col_has)[0]
    if ys.size == 0 or xs.size == 0:
        return img

    top, bottom = int(ys[0]), int(ys[-1]) + 1
    left, right = int(xs[0]), int(xs[-1]) + 1

    cw, ch = right - left, bottom - top
    if cw < 16 or ch < 16:
        return img

    pad = int(round(max(cw, ch) * padding_ratio))
    # Expand cleanly with white canvas when content touches crop edge
    trimmed = img.crop((left, top, right, bottom))
    if pad <= 0:
        return trimmed
    canvas = Image.new("RGB", (cw + pad * 2, ch + pad * 2), (255, 255, 255))
    canvas.paste(trimmed, (pad, pad))
    return canvas


def save_slide_and_thumb(
    img: Image.Image,
    slide_path: Path,
    thumb_path: Path,
    max_width: int = 1600,
    quality: int = 80,
    thumb_width: int = 320,
    thumb_quality: int = 70,
) -> tuple[int, int]:
    slide_path.parent.mkdir(parents=True, exist_ok=True)
    thumb_path.parent.mkdir(parents=True, exist_ok=True)

    rgb = img.convert("RGB")
    w, h = rgb.size
    if w > max_width:
        nh = max(1, int(round(h * (max_width / w))))
        rgb = rgb.resize((max_width, nh), Image.Resampling.LANCZOS)
        w, h = rgb.size

    rgb.save(slide_path, format="WEBP", quality=quality, method=4)

    tw = min(thumb_width, w)
    th = max(1, int(round(h * (tw / w))))
    thumb = rgb.resize((tw, th), Image.Resampling.LANCZOS)
    thumb.save(thumb_path, format="WEBP", quality=thumb_quality, method=4)

    return w, h


def save_cover(img: Image.Image, cover_path: Path, max_width: int = 640, quality: int = 80) -> None:
    cover_path.parent.mkdir(parents=True, exist_ok=True)
    rgb = img.convert("RGB")
    w, h = rgb.size
    if w > max_width:
        nh = max(1, int(round(h * (max_width / w))))
        rgb = rgb.resize((max_width, nh), Image.Resampling.LANCZOS)
    rgb.save(cover_path, format="WEBP", quality=quality, method=4)
