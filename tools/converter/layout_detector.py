"""Detect PDF page layout type (A: single, B: split-2-rows, C: split-2-cols, D: intro/cover)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

import numpy as np
import pymupdf

SplitMode = Literal["single", "split-2-rows", "split-2-cols"]
SlideKind = Literal["cover", "intro", "step", "program"]


@dataclass
class StepAnchor:
    number: int
    x: float  # normalized [0..1]
    y: float  # normalized [0..1]
    h: float  # normalized [0..1]


@dataclass
class PageLayout:
    mode: SplitMode
    kind: SlideKind
    vline_x: float | None = None
    step_anchors: list[StepAnchor] = field(default_factory=list)
    confidence: float = 1.0
    needs_review: bool = False


def _extract_step_anchors(page: pymupdf.Page) -> list[StepAnchor]:
    rect = page.rect
    w, h = max(rect.width, 1.0), max(rect.height, 1.0)
    anchors: list[StepAnchor] = []
    for word in page.get_text("words"):
        x0, y0, x1, y1, text = word[0], word[1], word[2], word[3], word[4].strip()
        if not text.isdigit():
            continue
        val = int(text)
        if val <= 0 or val > 200:
            continue
        nx, ny = x0 / w, y0 / h
        nh = (y1 - y0) / h
        # Exclude bottom-right page numbers (e.g. "1", "2" at corner)
        if nx > 0.86 and ny > 0.85:
            continue
        # Step numbers on real PDFs have relative height >= 0.055
        if nh >= 0.050:
            anchors.append(StepAnchor(number=val, x=nx, y=ny, h=nh))
    return anchors


def _find_vector_divider_x(page: pymupdf.Page) -> float | None:
    rect = page.rect
    w, h = max(rect.width, 1.0), max(rect.height, 1.0)
    candidates: list[tuple[float, float]] = []
    for d in page.get_drawings():
        dr = d.get("rect")
        if dr is None:
            continue
        rel_h = dr.height / h
        rel_w = dr.width / w
        nx = ((dr.x0 + dr.x1) * 0.5) / w
        if rel_h >= 0.35 and rel_w <= 0.02 and 0.35 <= nx <= 0.65:
            candidates.append((rel_h, nx))
    if not candidates:
        return None
    candidates.sort(reverse=True)
    return candidates[0][1]


def _find_pixel_divider_x(gray_arr: np.ndarray) -> float | None:
    """Fallback vertical divider detection from rendered grayscale array."""
    h, w = gray_arr.shape
    if h < 50 or w < 50:
        return None
    y0, y1 = int(h * 0.14), int(h * 0.86)
    x0, x1 = int(w * 0.38), int(w * 0.62)
    band = gray_arr[y0:y1, x0:x1] < 150
    col_density = band.mean(axis=0)
    peak_idx = int(np.argmax(col_density))
    if col_density[peak_idx] >= 0.65:
        return (x0 + peak_idx) / w
    return None


def _is_intro_or_cover(
    page_index: int,
    words_count: int,
    anchors: list[StepAnchor],
    vline_x: float | None,
) -> SlideKind:
    if page_index == 0 and not anchors and vline_x is None:
        return "cover"
    if page_index == 0 and len(anchors) == 0:
        return "cover"
    # Knowledge/intro slide: lots of text, no step numbers, no divider
    if not anchors and vline_x is None and words_count >= 25:
        return "intro"
    return "step"


def detect_page_layout(
    page: pymupdf.Page,
    gray_arr: np.ndarray,
    page_index: int,
    override_mode: SplitMode | None = None,
) -> PageLayout:
    rect = page.rect
    is_portrait = rect.height > rect.width * 1.05
    words = page.get_text("words")
    anchors = _extract_step_anchors(page)
    vline_x = _find_vector_divider_x(page)

    # Portrait pages (e.g. Lao Maozi, LDD manuals, Bionic Engineering) must NEVER be sliced horizontally
    if is_portrait and override_mode is None:
        kind = _is_intro_or_cover(page_index, len(words), anchors, None)
        return PageLayout(mode="single", kind=kind, step_anchors=anchors, confidence=1.0)

    # Explicit override always takes precedence
    if override_mode == "single":
        kind = _is_intro_or_cover(page_index, len(words), anchors, None)
        return PageLayout(mode="single", kind=kind, step_anchors=anchors, confidence=1.0)

    if override_mode == "split-2-rows":
        # Even when course enforces split-2-rows, check if page looks like a blank/cover
        return PageLayout(
            mode="split-2-rows",
            kind="step",
            step_anchors=anchors,
            confidence=0.9 if anchors else 0.85,
        )

    if override_mode == "split-2-cols":
        vx = vline_x or _find_pixel_divider_x(gray_arr) or 0.5
        return PageLayout(
            mode="split-2-cols",
            kind="step",
            vline_x=vx,
            step_anchors=anchors,
            confidence=0.9 if vline_x else 0.78,
        )

    # Auto detection
    left_anchors = [a for a in anchors if a.x < 0.30]
    right_anchors = [a for a in anchors if 0.42 <= a.x <= 0.65]

    # Type C: 2-column grid (vertical divider OR step anchors in both columns)
    if vline_x is not None and (left_anchors or right_anchors):
        return PageLayout(
            mode="split-2-cols",
            kind="step",
            vline_x=vline_x,
            step_anchors=anchors,
            confidence=0.95,
        )

    if left_anchors and right_anchors:
        vx = _find_pixel_divider_x(gray_arr)
        if vx is None:
            # Estimate divider slightly left of the rightmost column's anchors
            vx = max(0.42, min(0.58, min(a.x for a in right_anchors) - 0.015))
        return PageLayout(
            mode="split-2-cols",
            kind="step",
            vline_x=vx,
            step_anchors=anchors,
            confidence=0.82,
        )

    # Type B: 2 vertically stacked steps on left side (e.g. Ferris Wheel)
    if len(left_anchors) == 2:
        sorted_left = sorted(left_anchors, key=lambda a: a.y)
        if sorted_left[1].y - sorted_left[0].y >= 0.22:
            return PageLayout(
                mode="split-2-rows",
                kind="step",
                step_anchors=sorted_left,
                confidence=0.92,
            )

    # Fallback Type A: single step / cover / intro
    kind = _is_intro_or_cover(page_index, len(words), anchors, vline_x)
    return PageLayout(mode="single", kind=kind, step_anchors=anchors, confidence=0.95)
