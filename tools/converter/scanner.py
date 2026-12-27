"""Scan input directory, normalize ASCII slugs, and classify lessons/resources."""

from __future__ import annotations

import hashlib
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXTS = {".mp4", ".avi", ".mov", ".mkv"}
SKIPPED_EXTS = {".lxf", ".doc", ".docx", ".wav", ".rar", ".zip", ".txt", ".ppt", ".pptx"}
PROGRAM_KEYWORDS = ("程序", "code", "program")

# Invisible / control characters commonly found in scraped filenames
_INVISIBLE_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\x00-\x1f\x7f]")


@dataclass
class DiscoveredLesson:
    course_id: str
    course_raw_name: str
    lesson_id: str
    lesson_raw_name: str
    source_type: Literal["pdf", "images"]
    source_path: Path
    source_rel: str
    image_files: list[Path] = field(default_factory=list)
    program_files: list[Path] = field(default_factory=list)


@dataclass
class ScanResult:
    lessons: list[DiscoveredLesson]
    skipped_counts: dict[str, int]


def strip_invisible(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    return _INVISIBLE_RE.sub("", text).strip()


def slugify(text: str, fallback_seed: str = "") -> str:
    cleaned = strip_invisible(text)
    # Remove accents on latin characters
    ascii_candidate = (
        unicodedata.normalize("NFKD", cleaned)
        .encode("ascii", "ignore")
        .decode("ascii")
        .lower()
    )
    # Replace anything non-alphanumeric with hyphen
    ascii_candidate = re.sub(r"[^a-z0-9]+", "-", ascii_candidate)
    ascii_candidate = re.sub(r"-{2,}", "-", ascii_candidate).strip("-")
    if ascii_candidate:
        return ascii_candidate
    seed = fallback_seed or cleaned or "item"
    digest = hashlib.sha1(seed.encode("utf-8", errors="ignore")).hexdigest()[:8]
    return f"lesson-{digest}"


def natural_sort_key(name: str) -> list[tuple[int, int | str]]:
    cleaned = strip_invisible(name).lower()
    parts = re.split(r"(\d+)", cleaned)
    key: list[tuple[int, int | str]] = []
    for p in parts:
        if not p:
            continue
        if p.isdigit():
            key.append((0, int(p)))
        else:
            key.append((1, p))
    return key


def is_program_image(filename: str) -> bool:
    low = strip_invisible(filename).lower()
    return any(kw in low for kw in PROGRAM_KEYWORDS)


def _norm_rel(path: Path, base: Path) -> str:
    return strip_invisible(path.relative_to(base).as_posix()).lower()


def _matches_profile(
    rel_posix: str,
    profile_patterns: list[str] | None,
) -> bool:
    if not profile_patterns or "*" in profile_patterns:
        return True
    rel_norm = strip_invisible(rel_posix).lower().rstrip("/")
    for raw in profile_patterns:
        pat = strip_invisible(raw).lower().rstrip("/")
        if rel_norm == pat or rel_norm.startswith(pat + "/"):
            return True
    return False


def _make_lesson_slug(path: Path, is_file: bool, course_dir: Path) -> str:
    raw = path.stem if is_file else path.name
    slug = slugify(raw, fallback_seed="")
    # If filename was purely non-ASCII (e.g. 无齿翼龙.pdf), slugify falls back to lesson-<hash>
    if slug.startswith("lesson-") and not re.search(r"[a-zA-Z0-9]", raw):
        parent = path.parent
        if parent != course_dir:
            parent_slug = slugify(parent.name, fallback_seed=str(path))
            if not parent_slug.startswith("lesson-"):
                return parent_slug
    return slugify(raw, fallback_seed=str(path))


def _dedupe_slug(candidate: str, used: set[str], seed: str) -> str:
    if candidate not in used:
        used.add(candidate)
        return candidate
    suffix = 2
    while f"{candidate}-{suffix}" in used:
        suffix += 1
    result = f"{candidate}-{suffix}"
    if result in used:
        result = f"{candidate}-{hashlib.sha1(seed.encode('utf-8')).hexdigest()[:6]}"
    used.add(result)
    return result


def scan_input(
    input_dir: Path,
    profile_patterns: list[str] | None = None,
    course_filter: str | None = None,
) -> ScanResult:
    if not input_dir.exists():
        raise FileNotFoundError(f"Input directory not found: {input_dir}")

    lessons: list[DiscoveredLesson] = []
    skipped_counts: dict[str, int] = {}
    used_course_ids: set[str] = set()
    course_filter_norm = strip_invisible(course_filter).lower() if course_filter else None

    course_dirs = sorted(
        (d for d in input_dir.iterdir() if d.is_dir()),
        key=lambda p: natural_sort_key(p.name),
    )

    # Fallback: if input_dir has PDFs directly with no subdirectories
    direct_pdfs = sorted(
        (f for f in input_dir.iterdir() if f.is_file() and f.suffix.lower() == ".pdf"),
        key=lambda p: natural_sort_key(p.name),
    )
    if direct_pdfs:
        cid = _dedupe_slug(slugify(input_dir.name, str(input_dir)), used_course_ids, str(input_dir))
        used_lesson_ids: set[str] = set()
        for pdf in direct_pdfs:
            rel_posix = pdf.relative_to(input_dir).as_posix()
            if not _matches_profile(rel_posix, profile_patterns):
                continue
            lid = _dedupe_slug(_make_lesson_slug(pdf, True, input_dir), used_lesson_ids, str(pdf))
            lessons.append(
                DiscoveredLesson(
                    course_id=cid,
                    course_raw_name=strip_invisible(input_dir.name),
                    lesson_id=lid,
                    lesson_raw_name=strip_invisible(pdf.stem),
                    source_type="pdf",
                    source_path=pdf,
                    source_rel=rel_posix,
                )
            )

    for course_dir in course_dirs:
        course_raw = strip_invisible(course_dir.name)
        course_id = _dedupe_slug(slugify(course_raw, str(course_dir)), used_course_ids, str(course_dir))
        if course_filter_norm and (
            course_filter_norm not in course_raw.lower()
            and course_filter_norm not in course_id.lower()
        ):
            continue

        used_lesson_ids = set()
        # Collect all files under this course
        all_files = sorted(
            (f for f in course_dir.rglob("*") if f.is_file()),
            key=lambda p: natural_sort_key(p.as_posix()),
        )

        # Count skipped resources
        for f in all_files:
            ext = f.suffix.lower()
            if ext in VIDEO_EXTS or ext in SKIPPED_EXTS:
                skipped_counts[ext] = skipped_counts.get(ext, 0) + 1

        # 1. PDF lessons
        pdf_files = [f for f in all_files if f.suffix.lower() == ".pdf"]
        pdf_dirs = {f.parent for f in pdf_files}
        for pdf in pdf_files:
            rel_posix = pdf.relative_to(input_dir).as_posix()
            if not _matches_profile(rel_posix, profile_patterns):
                continue
            raw_name = strip_invisible(pdf.stem)
            base_slug = _make_lesson_slug(pdf, True, course_dir)
            lid = _dedupe_slug(base_slug, used_lesson_ids, rel_posix)
            # Check for companion program images sitting next to this PDF
            companion_programs = sorted(
                (
                    img
                    for img in pdf.parent.iterdir()
                    if img.is_file()
                    and img.suffix.lower() in IMAGE_EXTS
                    and is_program_image(img.name)
                ),
                key=lambda p: natural_sort_key(p.name),
            )
            lessons.append(
                DiscoveredLesson(
                    course_id=course_id,
                    course_raw_name=course_raw,
                    lesson_id=lid,
                    lesson_raw_name=raw_name,
                    source_type="pdf",
                    source_path=pdf,
                    source_rel=rel_posix,
                    program_files=companion_programs,
                )
            )

        # 2. Image-folder lessons (leaf dirs with images and no PDFs)
        img_dirs: dict[Path, list[Path]] = {}
        for f in all_files:
            if f.suffix.lower() in IMAGE_EXTS and f.parent not in pdf_dirs:
                img_dirs.setdefault(f.parent, []).append(f)

        for folder in sorted(img_dirs.keys(), key=lambda p: natural_sort_key(p.as_posix())):
            rel_posix = folder.relative_to(input_dir).as_posix()
            if not _matches_profile(rel_posix, profile_patterns):
                continue
            imgs = sorted(img_dirs[folder], key=lambda p: natural_sort_key(p.name))
            step_imgs = [im for im in imgs if not is_program_image(im.name)]
            prog_imgs = [im for im in imgs if is_program_image(im.name)]
            if not step_imgs and not prog_imgs:
                continue
            raw_name = strip_invisible(folder.name)
            base_slug = _make_lesson_slug(folder, False, course_dir)
            lid = _dedupe_slug(base_slug, used_lesson_ids, rel_posix)
            lessons.append(
                DiscoveredLesson(
                    course_id=course_id,
                    course_raw_name=course_raw,
                    lesson_id=lid,
                    lesson_raw_name=raw_name,
                    source_type="images",
                    source_path=folder,
                    source_rel=rel_posix,
                    image_files=step_imgs,
                    program_files=prog_imgs,
                )
            )

    return ScanResult(lessons=lessons, skipped_counts=skipped_counts)
