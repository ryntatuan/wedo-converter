"""Split PDF pages into individual step crop regions safely without clipping LEGO details."""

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


def _smooth_1d(arr: np.ndarray, window: int = 3) -> np.ndarray:
    if len(arr) < window or window <= 1:
        return arr
    kernel = np.ones(window, dtype=np.float32) / window
    return np.convolve(arr, kernel, mode="same")


def _estimate_page_bg(gray_arr: np.ndarray, rgb_arr: np.ndarray | None) -> np.ndarray | int:
    """Estimate background color from outer page border so colored pages (pink/cream) work too."""
    if rgb_arr is not None:
        h, w = rgb_arr.shape[:2]
        samples = np.concatenate(
            [
                rgb_arr[: max(2, h // 40), :, :].reshape(-1, 3),
                rgb_arr[-max(2, h // 40) :, :, :].reshape(-1, 3),
                rgb_arr[:, : max(2, w // 40), :].reshape(-1, 3),
            ],
            axis=0,
        )
        return np.median(samples, axis=0).astype(np.int16)
    return int(np.median(gray_arr[: max(2, gray_arr.shape[0] // 40), :]))


def _find_horizontal_valley(
    gray_arr: np.ndarray,
    x1: float,
    x2: float,
    y_start: float,
    y_end: float,
    prefer_bottom: bool = False,
    default_ratio: float = 0.5,
    rgb_arr: np.ndarray | None = None,
) -> tuple[float, float]:
    """Return (split_y_normalized, min_density) using background-relative foreground detection."""
    h, w = gray_arr.shape
    px1 = max(0, min(w - 1, int(x1 * w)))
    px2 = max(px1 + 1, min(w, int(x2 * w)))
    py1 = max(0, min(h - 1, int(y_start * h)))
    py2 = max(py1 + 1, min(h, int(y_end * h)))

    if py2 - py1 < 4:
        return (y_start + (y_end - y_start) * default_ratio), 0.0

    bg = _estimate_page_bg(gray_arr, rgb_arr)
    if rgb_arr is not None and isinstance(bg, np.ndarray):
        patch = rgb_arr[py1:py2, px1:px2].astype(np.int16)
        diff = np.abs(patch - bg).max(axis=2)
        # Ignore light-gray neutral watermarks (close to white/bg) while catching dark text & colored LEGO parts
        fg = diff > 38
    else:
        fg = np.abs(gray_arr[py1:py2, px1:px2].astype(np.int16) - int(bg)) > 45

    row_density = _smooth_1d(fg.astype(np.float32).mean(axis=1), window=3)
    min_val = float(row_density.min())

    near_min = np.where(row_density <= min_val + 0.004)[0]
    if len(near_min) > 0:
        runs = np.split(near_min, np.where(np.diff(near_min) > 1)[0] + 1)
        if prefer_bottom:
            # Prefer clean valley closest to the next step header (prevents detaching step i's model!)
            best_run = runs[-1]
        else:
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
    y_top: float = 0.07,
    y_bottom: float = 0.90,
    rgb_arr: np.ndarray | None = None,
) -> list[CropRegion]:
    if not anchors:
        return [CropRegion(x1=x1, y1=y_top, x2=x2, y2=y_bottom, kind="step")]

    ordered = sorted(anchors, key=lambda a: a.y)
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

    # Compute cut lines only where a genuinely clean gap exists right above step i+1
    # If any boundary lacks a clean gap (e.g. overlapping parts/models or watermark), keep the column whole
    # so zero LEGO pieces or sub-assemblies are ever sliced in half.
    cuts: list[float] = [y_top]
    for i in range(len(deduped) - 1):
        ya = deduped[i].y
        yb = deduped[i + 1].y
        # Search close to the upper edge of step i+1 (prefer_bottom=True avoids splitting step i's parts from its model)
        search_top = max(ya + 0.06, yb - 0.14, y_top)
        search_bot = min(yb - 0.008, y_bottom)
        if search_bot <= search_top:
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
        cut_y, density = _find_horizontal_valley(
            gray_arr,
            x1,
            x2,
            search_top,
            search_bot,
            prefer_bottom=True,
            rgb_arr=rgb_arr,
        )
        if density > 0.025:
            # No clean empty horizontal gap -> keep entire column intact rather than clipping models!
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
        cuts.append(cut_y)
    cuts.append(y_bottom)

    regions: list[CropRegion] = []
    for i, anchor in enumerate(deduped):
        ry1, ry2 = cuts[i], cuts[i + 1]
        if ry2 - ry1 < 0.06:
            continue
        regions.append(
            CropRegion(
                x1=x1,
                y1=ry1,
                x2=x2,
                y2=ry2,
                step_number=anchor.number,
                kind="step",
                needs_review=False,
            )
        )
    return regions


def split_page(
    gray_arr: np.ndarray,
    layout: PageLayout,
    page_override: dict[str, Any] | None = None,
    rgb_arr: np.ndarray | None = None,
) -> list[CropRegion]:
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
                gray_arr, 0.02, 0.98, y_start, y_end, prefer_bottom=True, rgb_arr=rgb_arr
            )
            if density <= 0.03:
                return [
                    CropRegion(
                        x1=0.0, y1=0.0, x2=1.0, y2=split_y,
                        step_number=anchors[0].number, kind="step",
                    ),
                    CropRegion(
                        x1=0.0, y1=split_y, x2=1.0, y2=1.0,
                        step_number=anchors[-1].number, kind="step",
                    ),
                ]
        # Safe fallback: if no clean gap or missing anchors, keep whole page intact
        return [CropRegion(x1=0.0, y1=0.0, x2=1.0, y2=1.0, kind=layout.kind)]

    if layout.mode == "split-2-cols":
        vx = layout.vline_x if layout.vline_x is not None else 0.5
        # Tight 0.002 margin removes only the vertical divider line without clipping adjacent cyan boxes
        margin = 0.002
        left_x1, left_x2 = 0.0, max(0.25, vx - margin)
        right_x1, right_x2 = min(0.75, vx + margin), 1.0

        left_anchors = [a for a in layout.step_anchors if a.x < vx - 0.08]
        right_anchors = [
            a
            for a in layout.step_anchors
            if (vx - 0.02) <= a.x <= (vx + 0.14) and a.h >= 0.055
        ]
        if not right_anchors:
            right_anchors = [a for a in layout.step_anchors if a.x >= vx and a.h >= 0.055]

        left_regions = _split_column_by_anchors(gray_arr, left_x1, left_x2, left_anchors, rgb_arr=rgb_arr)
        right_regions = _split_column_by_anchors(gray_arr, right_x1, right_x2, right_anchors, rgb_arr=rgb_arr)
        return left_regions + right_regions

    return [CropRegion(x1=0.0, y1=0.0, x2=1.0, y2=1.0, kind=layout.kind)]
