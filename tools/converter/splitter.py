"""Split PDF pages into individual step crop regions."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np

from layout_detector import PageLayout, SlideKind, StepAnchor


@dataclass
class CropRegion:
    x1: float  # normalized [0..1]
    y1: float
    x2: float
    y2: float
    step_number: int | None = None
    kind: SlideKind = "step"
    needs_review: bool = False


def _smooth_1d(arr: np.ndarray, window: int = 7) -> np.ndarray:
    if len(arr) < window or window <= 1:
        return arr
    kernel = np.ones(window, dtype=np.float32) / window
    return np.convolve(arr, kernel, mode="same")


def _find_horizontal_valley(
    gray_arr: np.ndarray,
    x1: float,
    x2: float,
    y_start: float,
    y_end: float,
    dark_threshold: int = 160,
    default_ratio: float = 0.5,
    rgb_arr: np.ndarray | None = None,
) -> tuple[float, float]:
    """Return (split_y_normalized, min_density). Ignores neutral light-gray watermarks."""
    h, w = gray_arr.shape
    px1 = max(0, min(w - 1, int(x1 * w)))
    px2 = max(px1 + 1, min(w, int(x2 * w)))
    py1 = max(0, min(h - 1, int(y_start * h)))
    py2 = max(py1 + 1, min(h, int(y_end * h)))

    if py2 - py1 < 4:
        return (y_start + (y_end - y_start) * default_ratio), 0.0

    # Detect dark pixels AND saturated colored borders (e.g. cyan parts boxes in #1-pata.pdf)
    # while ignoring neutral light-gray watermarks (e.g. legogbc.com ~190-230, low saturation).
    fg = gray_arr[py1:py2, px1:px2] < dark_threshold
    if rgb_arr is not None:
        patch = rgb_arr[py1:py2, px1:px2]
        sat = patch.max(axis=2).astype(np.int16) - patch.min(axis=2).astype(np.int16)
        fg = fg | (sat > 35)

    # Use a small smoothing window (3px) so tight box gaps (e.g. 5px between steps) stay crisp
    row_density = _smooth_1d(fg.astype(np.float32).mean(axis=1), window=3)

    min_val = float(row_density.min())
    # If there is a flat zero/near-zero valley, take the midpoint of the widest contiguous valley
    near_min = np.where(row_density <= min_val + 0.004)[0]
    if len(near_min) > 0:
        runs = np.split(near_min, np.where(np.diff(near_min) > 1)[0] + 1)
        best_run = max(runs, key=len)
        best_offset = int(best_run[len(best_run) // 2])
    else:
        best_offset = int(np.argmin(row_density))

    return (py1 + best_offset) / h, min_val


def _split_column_by_anchors(
    gray_arr: np.ndarray,
    x1: float,
    x2: float,
    anchors: list[StepAnchor],
    y_top: float = 0.08,
    y_bottom: float = 0.89,
    rgb_arr: np.ndarray | None = None,
) -> list[CropRegion]:
    if not anchors:
        return [CropRegion(x1=x1, y1=y_top, x2=x2, y2=y_bottom, kind="step")]

    ordered = sorted(anchors, key=lambda a: a.y)
    # Remove duplicate anchors sitting almost at the same Y
    deduped: list[StepAnchor] = []
    for a in ordered:
        if not deduped or abs(a.y - deduped[-1].y) >= 0.08:
            deduped.append(a)

    if len(deduped) == 1:
        return [
            CropRegion(
                x1=x1,
                y1=y_top,
                x2=x2,
                y2=y_bottom,
                step_number=deduped[0].number,
                kind="step",
            )
        ]

    # Compute horizontal cut lines between consecutive step numbers
    cuts: list[float] = [y_top]
    review_flags: list[bool] = []
    for i in range(len(deduped) - 1):
        ya = deduped[i].y
        yb = deduped[i + 1].y
        search_top = max(ya + 0.045, y_top)
        search_bot = min(yb - 0.012, y_bottom)
        if search_bot <= search_top:
            cut_y = (ya + yb) * 0.5
            review_flags.append(True)
        else:
            cut_y, density = _find_horizontal_valley(
                gray_arr, x1, x2, search_top, search_bot, dark_threshold=160, rgb_arr=rgb_arr
            )
            # If the lowest density line is still dense, a callout box likely crosses the boundary
            review_flags.append(density > 0.16)
        cuts.append(cut_y)
    cuts.append(y_bottom)

    regions: list[CropRegion] = []
    for i, anchor in enumerate(deduped):
        ry1, ry2 = cuts[i], cuts[i + 1]
        if ry2 - ry1 < 0.06:
            continue
        needs_rev = False
        if i > 0 and review_flags[i - 1]:
            needs_rev = True
        if i < len(review_flags) and review_flags[i]:
            needs_rev = True
        regions.append(
            CropRegion(
                x1=x1,
                y1=ry1,
                x2=x2,
                y2=ry2,
                step_number=anchor.number,
                kind="step",
                needs_review=needs_rev,
            )
        )
    return regions


def split_page(
    gray_arr: np.ndarray,
    layout: PageLayout,
    page_override: dict[str, Any] | None = None,
    rgb_arr: np.ndarray | None = None,
) -> list[CropRegion]:
    # Manual cropBoxes override for tricky pages
    if page_override and page_override.get("cropBoxes"):
        boxes = page_override["cropBoxes"]
        override_kind: SlideKind = page_override.get("kind", layout.kind)
        return [
            CropRegion(
                x1=float(b[0]),
                y1=float(b[1]),
                x2=float(b[2]),
                y2=float(b[3]),
                kind=override_kind,
            )
            for b in boxes
        ]

    if layout.mode == "single":
        return [CropRegion(x1=0.0, y1=0.0, x2=1.0, y2=1.0, kind=layout.kind)]

    if layout.mode == "split-2-rows":
        anchors = sorted(layout.step_anchors, key=lambda a: a.y)
        if len(anchors) >= 2 and abs(anchors[-1].y - anchors[0].y) >= 0.22:
            y_start = min(0.65, anchors[0].y + 0.06)
            y_end = max(y_start + 0.08, anchors[-1].y - 0.015)
            split_y, density = _find_horizontal_valley(
                gray_arr, 0.02, 0.98, y_start, y_end, dark_threshold=160, rgb_arr=rgb_arr
            )
            s1, s2 = anchors[0].number, anchors[-1].number
        else:
            # No text layer (e.g. scanned American Course 6.pdf)
            # Search 0.42..0.60 focusing left/center where parts boxes & models sit
            split_y, density = _find_horizontal_valley(
                gray_arr, 0.05, 0.80, 0.42, 0.60, dark_threshold=140, default_ratio=0.45, rgb_arr=rgb_arr
            )
            s1, s2 = None, None
        needs_rev = density > 0.14
        return [
            CropRegion(
                x1=0.0, y1=0.0, x2=1.0, y2=split_y,
                step_number=s1, kind="step", needs_review=needs_rev,
            ),
            CropRegion(
                x1=0.0, y1=split_y, x2=1.0, y2=1.0,
                step_number=s2, kind="step", needs_review=needs_rev,
            ),
        ]

    if layout.mode == "split-2-cols":
        vx = layout.vline_x if layout.vline_x is not None else 0.5
        margin = 0.008
        left_x1, left_x2 = 0.0, max(0.25, vx - margin)
        right_x1, right_x2 = min(0.75, vx + margin), 1.0

        # Anchors belonging to left column and right column (ignore small sub-callout step numbers)
        left_anchors = [a for a in layout.step_anchors if a.x < vx - 0.08]
        # Main right-column step numbers sit near the vertical divider line
        right_anchors = [
            a
            for a in layout.step_anchors
            if (vx - 0.02) <= a.x <= (vx + 0.14) and a.h >= 0.055
        ]
        # Fallback if step numbers sit further inside right column
        if not right_anchors:
            right_anchors = [a for a in layout.step_anchors if a.x >= vx and a.h >= 0.055]

        left_regions = _split_column_by_anchors(gray_arr, left_x1, left_x2, left_anchors, rgb_arr=rgb_arr)
        right_regions = _split_column_by_anchors(gray_arr, right_x1, right_x2, right_anchors, rgb_arr=rgb_arr)
        return left_regions + right_regions

    return [CropRegion(x1=0.0, y1=0.0, x2=1.0, y2=1.0, kind=layout.kind)]
