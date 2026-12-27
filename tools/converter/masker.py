"""Apply normalized rectangle masks to cover QR codes / corner watermarks."""

from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw


def _sample_border_color(arr: np.ndarray, px1: int, py1: int, px2: int, py2: int) -> tuple[int, int, int]:
    """Sample median RGB from a 4px ring surrounding the masked region."""
    h, w = arr.shape[:2]
    ring = 4
    samples: list[np.ndarray] = []

    if py1 - ring >= 0:
        samples.append(arr[max(0, py1 - ring) : py1, px1:px2].reshape(-1, 3))
    if py2 < h:
        samples.append(arr[py2 : min(h, py2 + ring), px1:px2].reshape(-1, 3))
    if px1 - ring >= 0:
        samples.append(arr[py1:py2, max(0, px1 - ring) : px1].reshape(-1, 3))
    if px2 < w:
        samples.append(arr[py1:py2, px2 : min(w, px2 + ring)].reshape(-1, 3))

    if not samples:
        return (255, 255, 255)
    ring_pixels = np.concatenate([s for s in samples if s.size > 0], axis=0)
    if ring_pixels.size == 0:
        return (255, 255, 255)
    med = np.median(ring_pixels, axis=0)
    # Snap near-white background cleanly to pure white to avoid visible light-gray boxes
    if float(np.mean(med)) >= 242:
        return (255, 255, 255)
    return (int(med[0]), int(med[1]), int(med[2]))


def apply_masks(img: Image.Image, masks: list[list[float]] | None) -> Image.Image:
    if not masks:
        return img
    rgb = img.convert("RGB")
    arr = np.asarray(rgb)
    w, h = rgb.size
    draw = ImageDraw.Draw(rgb)

    for box in masks:
        if len(box) != 4:
            continue
        x1, y1, x2, y2 = (float(v) for v in box)
        px1 = max(0, min(w - 1, int(round(x1 * w))))
        py1 = max(0, min(h - 1, int(round(y1 * h))))
        px2 = max(px1 + 1, min(w, int(round(x2 * w))))
        py2 = max(py1 + 1, min(h, int(round(y2 * h))))
        fill_color = _sample_border_color(arr, px1, py1, px2, py2)
        draw.rectangle([px1, py1, px2, py2], fill=fill_color)

    return rgb
