"""CLI entry point for WeDoConverter build-time pipeline."""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
import pymupdf

# Ensure sibling modules import cleanly when run as `python tools/converter/cli.py`
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from image_processor import (
    crop_normalized,
    load_image_file,
    render_pdf_page,
    save_cover,
    save_slide_and_thumb,
    smart_trim,
)
from layout_detector import SplitMode, detect_page_layout
from manifest_builder import write_catalog, write_lesson_manifest
from masker import apply_masks
from qa_reporter import generate_qa_report
from scanner import DiscoveredLesson, scan_input
from splitter import split_page

REPO_ROOT = SCRIPT_DIR.parent.parent
DEFAULT_CONFIG = REPO_ROOT / "config" / "converter.config.json"
DEFAULT_MASKS = REPO_ROOT / "config" / "overrides" / "default-masks.json"
DEFAULT_OVERRIDES = REPO_ROOT / "config" / "overrides" / "lesson-overrides.json"
PIPELINE_VERSION = "2.2.0"


def _load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _lesson_source_hash(lesson: DiscoveredLesson, extra_cfg: dict[str, Any]) -> str:
    h = hashlib.sha256()
    h.update(PIPELINE_VERSION.encode("utf-8"))
    h.update(json.dumps(extra_cfg, sort_keys=True, ensure_ascii=False).encode("utf-8"))
    if lesson.source_type == "pdf":
        h.update(_sha256_file(lesson.source_path).encode("ascii"))
    else:
        for img in lesson.image_files:
            h.update(img.name.encode("utf-8"))
            h.update(_sha256_file(img).encode("ascii"))
    for prog in lesson.program_files:
        h.update(b"prog:")
        h.update(prog.name.encode("utf-8"))
        h.update(_sha256_file(prog).encode("ascii"))
    return h.hexdigest()


def _dir_size_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    return sum(f.stat().st_size for f in path.rglob("*") if f.is_file())


def _resolve_masks(lesson: DiscoveredLesson, masks_cfg: dict[str, Any]) -> list[list[float]]:
    key = f"{lesson.course_id}/{lesson.lesson_id}"
    lesson_masks = masks_cfg.get("lessons", {}).get(key)
    if lesson_masks is not None:
        return lesson_masks
    return masks_cfg.get("courses", {}).get(lesson.course_id, [])


def _resolve_lesson_override(lesson: DiscoveredLesson, overrides_cfg: dict[str, Any]) -> dict[str, Any]:
    key = f"{lesson.course_id}/{lesson.lesson_id}"
    course_ov = overrides_cfg.get("courses", {}).get(lesson.course_id, {})
    lesson_ov = overrides_cfg.get("lessons", {}).get(key, {})
    merged: dict[str, Any] = {}
    if "splitMode" in course_ov:
        merged["splitMode"] = course_ov["splitMode"]
    merged.update(lesson_ov)
    return merged


def _build_previews(lesson_dir: Path, manifest: dict[str, Any]) -> list[dict[str, str]]:
    slides = manifest.get("slides", [])
    if not slides:
        return []
    # Pick evenly spaced previews (up to 10) for QA report
    if len(slides) <= 10:
        chosen = slides
    else:
        idxs = sorted({0, 1, 2, 3, len(slides) // 3, len(slides) // 2, (2 * len(slides)) // 3, len(slides) - 2, len(slides) - 1})
        chosen = [slides[i] for i in idxs if 0 <= i < len(slides)]
    rel_base = f"courses/{manifest['courseId']}/{manifest['id']}"
    previews: list[dict[str, str]] = []
    for s in chosen:
        kind = s.get("kind", "step")
        step_num = s.get("stepNumber")
        if kind == "cover":
            lbl = f"#{s['index']} Bìa"
        elif kind == "intro":
            lbl = f"#{s['index']} Mở đầu"
        elif kind == "program":
            lbl = f"#{s['index']} Code"
        else:
            lbl = f"#{s['index']} Bước {step_num}" if step_num else f"#{s['index']}"
        previews.append({"src": f"{rel_base}/{s['thumb']}", "label": lbl})
    return previews


def _process_pdf_lesson(
    lesson: DiscoveredLesson,
    lesson_dir: Path,
    webp_cfg: dict[str, Any],
    masks: list[list[float]],
    override: dict[str, Any],
) -> tuple[dict[str, Any], list[int]]:
    max_width = int(webp_cfg.get("maxWidth", 1600))
    quality = int(webp_cfg.get("quality", 80))
    thumb_width = int(webp_cfg.get("thumbWidth", 320))
    thumb_quality = int(webp_cfg.get("thumbQuality", 70))
    pad_ratio = float(webp_cfg.get("trimPaddingRatio", 0.04))

    override_mode: SplitMode | None = override.get("splitMode")
    skip_pages = {int(p) for p in override.get("skipPages", [])}
    page_overrides: dict[str, Any] = override.get("pages", {})

    if lesson_dir.exists():
        shutil.rmtree(lesson_dir)
    lesson_dir.mkdir(parents=True, exist_ok=True)

    slides: list[dict[str, Any]] = []
    mode_counts: dict[str, int] = {}
    review_pages: list[int] = []
    cover_img = None
    auto_step = 0

    doc = pymupdf.open(lesson.source_path)
    try:
        for page_index in range(len(doc)):
            page_num_1 = page_index + 1
            if page_num_1 in skip_pages:
                continue
            page = doc[page_index]
            page_ov = page_overrides.get(str(page_num_1))

            # First pass render for layout analysis & cropping
            full_img = render_pdf_page(page, target_width=max_width, extra_scale=1.15)
            # Apply masks on the full page BEFORE cropping so coordinates stay consistent
            if masks:
                full_img = apply_masks(full_img, masks)
            gray_arr = np.asarray(full_img.convert("L"))

            p_mode = page_ov.get("splitMode") if page_ov else override_mode
            layout = detect_page_layout(page, gray_arr, page_index, override_mode=p_mode)
            mode_counts[layout.mode] = mode_counts.get(layout.mode, 0) + 1

            # For 2-column dense pages, re-render crisper so each cropped step stays sharp
            if layout.mode == "split-2-cols":
                full_img = render_pdf_page(page, target_width=max_width, extra_scale=1.7)
                if masks:
                    full_img = apply_masks(full_img, masks)
                gray_arr = np.asarray(full_img.convert("L"))

            rgb_arr = np.asarray(full_img.convert("RGB"))
            regions = split_page(gray_arr, layout, page_override=page_ov, rgb_arr=rgb_arr)
            page_needs_review = layout.needs_review or any(r.needs_review for r in regions)
            if page_needs_review:
                review_pages.append(page_num_1)

            for reg in regions:
                cropped = crop_normalized(full_img, reg.x1, reg.y1, reg.x2, reg.y2)
                trimmed = smart_trim(cropped, padding_ratio=pad_ratio)

                slide_idx = len(slides) + 1
                fname = f"{slide_idx:03d}.webp"
                slide_path = lesson_dir / "slides" / fname
                thumb_path = lesson_dir / "thumbs" / fname
                w, h = save_slide_and_thumb(
                    trimmed,
                    slide_path,
                    thumb_path,
                    max_width=max_width,
                    quality=quality,
                    thumb_width=thumb_width,
                    thumb_quality=thumb_quality,
                )

                if cover_img is None:
                    cover_img = trimmed.copy()

                if reg.kind == "step":
                    auto_step += 1
                    step_num = reg.step_number if reg.step_number else auto_step
                else:
                    step_num = 0

                slides.append(
                    {
                        "index": slide_idx,
                        "stepNumber": step_num,
                        "kind": reg.kind,
                        "image": f"slides/{fname}",
                        "thumb": f"thumbs/{fname}",
                        "width": w,
                        "height": h,
                        "caption": "",
                    }
                )
    finally:
        doc.close()

    # Append companion program images (if any)
    for prog_file in lesson.program_files:
        p_img = smart_trim(load_image_file(prog_file), padding_ratio=pad_ratio)
        slide_idx = len(slides) + 1
        fname = f"{slide_idx:03d}.webp"
        w, h = save_slide_and_thumb(
            p_img,
            lesson_dir / "slides" / fname,
            lesson_dir / "thumbs" / fname,
            max_width=max_width,
            quality=quality,
            thumb_width=thumb_width,
            thumb_quality=thumb_quality,
        )
        slides.append(
            {
                "index": slide_idx,
                "stepNumber": 0,
                "kind": "program",
                "image": f"slides/{fname}",
                "thumb": f"thumbs/{fname}",
                "width": w,
                "height": h,
                "caption": "Sơ đồ lập trình",
            }
        )

    if cover_img is not None:
        save_cover(cover_img, lesson_dir / "cover.webp")

    dominant_mode = override_mode or (
        max(mode_counts.items(), key=lambda kv: kv[1])[0] if mode_counts else "single"
    )
    title = override.get("title") or lesson.lesson_raw_name
    manifest = {
        "id": lesson.lesson_id,
        "courseId": lesson.course_id,
        "title": title,
        "sourceFile": lesson.source_path.name,
        "splitMode": dominant_mode,
        "needsReview": bool(review_pages),
        "slides": slides,
    }
    write_lesson_manifest(lesson_dir, manifest)
    return manifest, review_pages


def _process_image_lesson(
    lesson: DiscoveredLesson,
    lesson_dir: Path,
    webp_cfg: dict[str, Any],
    masks: list[list[float]],
    override: dict[str, Any],
) -> tuple[dict[str, Any], list[int]]:
    max_width = int(webp_cfg.get("maxWidth", 1600))
    quality = int(webp_cfg.get("quality", 80))
    thumb_width = int(webp_cfg.get("thumbWidth", 320))
    thumb_quality = int(webp_cfg.get("thumbQuality", 70))
    pad_ratio = float(webp_cfg.get("trimPaddingRatio", 0.04))

    if lesson_dir.exists():
        shutil.rmtree(lesson_dir)
    lesson_dir.mkdir(parents=True, exist_ok=True)

    slides: list[dict[str, Any]] = []
    cover_img = None
    step_counter = 0

    for img_path in lesson.image_files:
        im = load_image_file(img_path)
        if masks:
            im = apply_masks(im, masks)
        trimmed = smart_trim(im, padding_ratio=pad_ratio)
        if cover_img is None:
            cover_img = trimmed.copy()
        step_counter += 1
        slide_idx = len(slides) + 1
        fname = f"{slide_idx:03d}.webp"
        w, h = save_slide_and_thumb(
            trimmed,
            lesson_dir / "slides" / fname,
            lesson_dir / "thumbs" / fname,
            max_width=max_width,
            quality=quality,
            thumb_width=thumb_width,
            thumb_quality=thumb_quality,
        )
        slides.append(
            {
                "index": slide_idx,
                "stepNumber": step_counter,
                "kind": "step",
                "image": f"slides/{fname}",
                "thumb": f"thumbs/{fname}",
                "width": w,
                "height": h,
                "caption": "",
            }
        )

    for prog_path in lesson.program_files:
        im = load_image_file(prog_path)
        trimmed = smart_trim(im, padding_ratio=pad_ratio)
        if cover_img is None:
            cover_img = trimmed.copy()
        slide_idx = len(slides) + 1
        fname = f"{slide_idx:03d}.webp"
        w, h = save_slide_and_thumb(
            trimmed,
            lesson_dir / "slides" / fname,
            lesson_dir / "thumbs" / fname,
            max_width=max_width,
            quality=quality,
            thumb_width=thumb_width,
            thumb_quality=thumb_quality,
        )
        slides.append(
            {
                "index": slide_idx,
                "stepNumber": 0,
                "kind": "program",
                "image": f"slides/{fname}",
                "thumb": f"thumbs/{fname}",
                "width": w,
                "height": h,
                "caption": "Sơ đồ lập trình",
            }
        )

    if cover_img is not None:
        save_cover(cover_img, lesson_dir / "cover.webp")

    title = override.get("title") or lesson.lesson_raw_name
    manifest = {
        "id": lesson.lesson_id,
        "courseId": lesson.course_id,
        "title": title,
        "sourceFile": lesson.source_path.name,
        "splitMode": "images",
        "needsReview": False,
        "slides": slides,
    }
    write_lesson_manifest(lesson_dir, manifest)
    return manifest, []


def main() -> int:
    # Ensure Vietnamese output prints cleanly on Windows terminals
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(description="Convert WeDo 2.0 PDFs/images into static lesson slides.")
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG, help="Path to converter.config.json")
    parser.add_argument("--input", type=Path, default=None, help="Override input folder")
    parser.add_argument("--output", type=Path, default=None, help="Override output folder")
    parser.add_argument("--profile", type=str, default="all", help="Profile name from converter.config.json")
    parser.add_argument("--course", type=str, default=None, help="Filter by course name substring")
    parser.add_argument("--force", action="store_true", help="Ignore cache and re-render all lessons")
    args = parser.parse_args()

    t0 = time.perf_counter()
    cfg = _load_json(args.config, {})
    masks_cfg = _load_json(DEFAULT_MASKS, {"courses": {}, "lessons": {}})
    overrides_cfg = _load_json(DEFAULT_OVERRIDES, {"courses": {}, "lessons": {}})

    input_dir = args.input or (REPO_ROOT / cfg.get("inputDir", "Docs/Wedo 2.0"))
    output_dir = args.output or (REPO_ROOT / cfg.get("outputDir", "app/public/content"))
    cache_path = REPO_ROOT / cfg.get("cacheFile", ".converter-cache.json")
    webp_cfg = cfg.get("webp", {})
    min_slides = int(cfg.get("minSlides", 1))

    profiles = cfg.get("profiles", {})
    profile_patterns = profiles.get(args.profile)
    if profile_patterns is None and args.profile != "all":
        print(f"[WARN] Unknown profile '{args.profile}', falling back to all.")
        profile_patterns = ["*"]

    cache: dict[str, Any] = {} if args.force else _load_json(cache_path, {})

    print(f"[WeDoConverter] Input : {input_dir}")
    print(f"[WeDoConverter] Output: {output_dir}")
    print(f"[WeDoConverter] Profile: {args.profile}" + (f" | Course filter: {args.course}" if args.course else ""))

    scan = scan_input(input_dir, profile_patterns=profile_patterns, course_filter=args.course)
    print(f"[WeDoConverter] Found {len(scan.lessons)} lesson(s).")

    courses_map: dict[str, dict[str, Any]] = {}
    lesson_reports: list[dict[str, Any]] = []
    errors: list[str] = []
    cache_hits = 0
    processed = 0
    new_cache: dict[str, Any] = dict(cache)

    for lesson in scan.lessons:
        key = f"{lesson.course_id}/{lesson.lesson_id}"
        lesson_dir = output_dir / "courses" / lesson.course_id / lesson.lesson_id
        masks = _resolve_masks(lesson, masks_cfg)
        override = _resolve_lesson_override(lesson, overrides_cfg)

        render_override = {k: v for k, v in override.items() if k != "title"}
        digest = _lesson_source_hash(
            lesson,
            {"webp": webp_cfg, "masks": masks, "override": render_override},
        )
        legacy_digest = (
            _lesson_source_hash(lesson, {"webp": webp_cfg, "masks": masks, "override": override})
            if "title" in override
            else digest
        )
        manifest_path = lesson_dir / "manifest.json"
        cached_entry = cache.get(key)

        try:
            if (
                not args.force
                and cached_entry
                and cached_entry.get("hash") in (digest, legacy_digest)
                and manifest_path.exists()
            ):
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
                desired_title = override.get("title") or lesson.lesson_raw_name
                if manifest.get("title") != desired_title:
                    manifest["title"] = desired_title
                    write_lesson_manifest(lesson_dir, manifest)
                review_pages = cached_entry.get("reviewPages", [])
                new_cache[key] = {"hash": digest, "reviewPages": review_pages}
                cache_hits += 1
                print(f"  [CACHE] {key} ({len(manifest.get('slides', []))} slides)")
            else:
                if lesson.source_type == "pdf":
                    manifest, review_pages = _process_pdf_lesson(
                        lesson, lesson_dir, webp_cfg, masks, override
                    )
                else:
                    manifest, review_pages = _process_image_lesson(
                        lesson, lesson_dir, webp_cfg, masks, override
                    )
                new_cache[key] = {"hash": digest, "reviewPages": review_pages}
                processed += 1
                flag = " [REVIEW]" if review_pages else ""
                print(
                    f"  [OK]    {key} | mode={manifest['splitMode']} | "
                    f"slides={len(manifest['slides'])}{flag}"
                )

            slide_count = len(manifest.get("slides", []))
            if slide_count < min_slides:
                if lesson_dir.exists():
                    shutil.rmtree(lesson_dir)
                print(f"  [SKIP]  {key} (only {slide_count} < minSlides={min_slides})")
                continue

            # Register into course catalog
            course_ov = overrides_cfg.get("courses", {}).get(lesson.course_id, {})
            course_title = course_ov.get("title") or lesson.course_raw_name
            rel_base = f"courses/{lesson.course_id}/{lesson.lesson_id}"
            cover_rel = f"{rel_base}/cover.webp"

            if lesson.course_id not in courses_map:
                courses_map[lesson.course_id] = {
                    "id": lesson.course_id,
                    "title": course_title,
                    "cover": cover_rel,
                    "lessonCount": 0,
                    "lessons": [],
                }
            has_program = any(s.get("kind") == "program" for s in manifest.get("slides", []))
            courses_map[lesson.course_id]["lessons"].append(
                {
                    "id": lesson.lesson_id,
                    "title": manifest["title"],
                    "cover": cover_rel,
                    "slideCount": len(manifest.get("slides", [])),
                    "hasProgramSlide": has_program,
                    "manifest": f"{rel_base}/manifest.json",
                }
            )
            courses_map[lesson.course_id]["lessonCount"] = len(courses_map[lesson.course_id]["lessons"])

            size_mb = _dir_size_bytes(lesson_dir) / (1024 * 1024)
            lesson_reports.append(
                {
                    "courseId": lesson.course_id,
                    "lessonId": lesson.lesson_id,
                    "title": manifest["title"],
                    "sourceFile": manifest["sourceFile"],
                    "splitMode": manifest["splitMode"],
                    "slideCount": len(manifest.get("slides", [])),
                    "sizeMB": size_mb,
                    "needsReview": manifest.get("needsReview", False),
                    "reviewPages": review_pages,
                    "previews": _build_previews(lesson_dir, manifest),
                }
            )
        except Exception as exc:
            msg = f"{key} ({lesson.source_path.name}): {exc}"
            errors.append(msg)
            print(f"  [ERR]   {msg}", file=sys.stderr)

    # Save cache
    cache_path.write_text(json.dumps(new_cache, ensure_ascii=False, indent=2), encoding="utf-8")

    # On full generation, prune stale/skipped directories from output/courses
    courses_root = output_dir / "courses"
    if args.profile == "all" and not args.course and courses_root.exists():
        active_lessons = {(c["id"], l["id"]) for c in courses_map.values() for l in c["lessons"]}
        active_courses = {c["id"] for c in courses_map.values()}
        for cdir in list(courses_root.iterdir()):
            if not cdir.is_dir():
                continue
            if cdir.name not in active_courses:
                shutil.rmtree(cdir)
                continue
            for ldir in list(cdir.iterdir()):
                if ldir.is_dir() and (cdir.name, ldir.name) not in active_lessons:
                    shutil.rmtree(ldir)

    # Compute total size of generated courses currently listed in catalog
    courses_list = list(courses_map.values())
    if args.profile != "all" or args.course:
        existing_catalog_path = output_dir / "catalog.json"
        if existing_catalog_path.exists():
            try:
                existing_catalog = json.loads(existing_catalog_path.read_text(encoding="utf-8"))
                merged_map: dict[str, dict[str, Any]] = {}
                for c in existing_catalog.get("courses", []):
                    cid = c.get("id")
                    if cid:
                        merged_map[cid] = {
                            **c,
                            "lessons": list(c.get("lessons", [])),
                        }
                for c in courses_list:
                    cid = c["id"]
                    if cid not in merged_map:
                        merged_map[cid] = c
                        continue
                    existing_lessons = {
                        l["id"]: l for l in merged_map[cid].get("lessons", []) if "id" in l
                    }
                    for l in c.get("lessons", []):
                        existing_lessons[l["id"]] = l
                    merged_lessons = list(existing_lessons.values())
                    merged_map[cid] = {
                        **merged_map[cid],
                        "title": c["title"],
                        "lessons": merged_lessons,
                        "lessonCount": len(merged_lessons),
                        "cover": merged_lessons[0]["cover"] if merged_lessons else c["cover"],
                    }
                courses_list = list(merged_map.values())
            except Exception as exc:
                print(f"  [WARN]  Could not merge existing catalog.json: {exc}", file=sys.stderr)

    total_bytes = sum(
        _dir_size_bytes(output_dir / "courses" / c["id"] / l["id"])
        for c in courses_list
        for l in c["lessons"]
    )
    catalog_path = write_catalog(output_dir, courses_list, total_bytes)
    catalog_data = json.loads(catalog_path.read_text(encoding="utf-8"))
    report_path = generate_qa_report(output_dir, catalog_data, lesson_reports, scan.skipped_counts, errors)

    elapsed = time.perf_counter() - t0
    stats = catalog_data["stats"]
    print("-" * 60)
    print(
        f"[DONE] {elapsed:.1f}s | processed={processed} cache_hits={cache_hits} errors={len(errors)}\n"
        f"       courses={stats['courses']} lessons={stats['lessons']} slides={stats['slides']} "
        f"size={stats['totalSizeMB']:.2f} MB\n"
        f"       catalog: {catalog_path}\n"
        f"       report : {report_path}"
    )
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
