"""Convert PDFs in Docs/Rebrickable into WebP slide lessons and sync catalogs/prefixes."""

from __future__ import annotations

import argparse
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from cli import DEFAULT_CONFIG, _dir_size_bytes, _load_json, _process_pdf_lesson
from scanner import DiscoveredLesson, slugify

REPO_ROOT = SCRIPT_DIR.parent.parent
COURSE_ID = "rebrickable-45300"
DEFAULT_INPUT = REPO_ROOT / "Docs" / "Rebrickable"
DEFAULT_OVERRIDES = REPO_ROOT / "config" / "overrides" / "lesson-overrides.json"
DEFAULT_APP_CONTENT = REPO_ROOT / "app" / "public" / "content"
DEFAULT_R2_CONTENT = REPO_ROOT / "build" / "r2-content"


def _now_iso() -> str:
    return datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")


def _convert_one_pdf(task: dict[str, Any]) -> dict[str, Any]:
    course_id = task["courseId"]
    lesson_id = task["lessonId"]
    pdf_path = Path(task["pdfPath"])
    lesson_dir = Path(task["lessonDir"])
    webp_cfg = task["webpCfg"]
    title = task["title"]
    topic_id = task["topicId"]
    course_title = task["courseTitle"]
    force = bool(task["force"])

    manifest_path = lesson_dir / "manifest.json"
    cover_path = lesson_dir / "cover.webp"
    stamp_path = lesson_dir / ".source-stamp.json"
    pdf_stat = pdf_path.stat()
    stamp = {
        "size": pdf_stat.st_size,
        "mtime": int(pdf_stat.st_mtime),
        "title": title,
        "pipeline": "rebrickable-1.0",
    }

    if not force and manifest_path.exists() and cover_path.exists() and stamp_path.exists():
        try:
            old_stamp = json.loads(stamp_path.read_text(encoding="utf-8"))
            if old_stamp == stamp:
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
                size_bytes = _dir_size_bytes(lesson_dir)
                return {
                    "ok": True,
                    "cached": True,
                    "courseId": course_id,
                    "lessonId": lesson_id,
                    "title": manifest["title"],
                    "topicId": topic_id,
                    "slideCount": len(manifest.get("slides", [])),
                    "hasProgramSlide": any(
                        s.get("kind") == "program" for s in manifest.get("slides", [])
                    ),
                    "sizeBytes": size_bytes,
                    "courseTitle": course_title,
                }
        except Exception:
            pass

    discovered = DiscoveredLesson(
        course_id=course_id,
        course_raw_name=course_title,
        lesson_id=lesson_id,
        lesson_raw_name=title,
        source_type="pdf",
        source_path=pdf_path,
        source_rel=task["pdfRel"],
    )

    try:
        manifest, _review = _process_pdf_lesson(
            discovered,
            lesson_dir,
            webp_cfg,
            masks=[],
            override={"title": title},
        )
        slide_count = len(manifest.get("slides", []))
        if slide_count == 0:
            return {
                "ok": False,
                "key": f"{course_id}/{lesson_id}",
                "error": "0 slides generated",
            }
        stamp_path.write_text(json.dumps(stamp), encoding="utf-8")
        size_bytes = _dir_size_bytes(lesson_dir)
        return {
            "ok": True,
            "cached": False,
            "courseId": course_id,
            "lessonId": lesson_id,
            "title": manifest["title"],
            "topicId": topic_id,
            "slideCount": slide_count,
            "hasProgramSlide": any(
                s.get("kind") == "program" for s in manifest.get("slides", [])
            ),
            "sizeBytes": size_bytes,
            "courseTitle": course_title,
        }
    except Exception as exc:
        return {
            "ok": False,
            "key": f"{course_id}/{lesson_id}",
            "error": str(exc),
        }


def _apply_course_prefixes(catalog: dict[str, Any], courses_ov: dict[str, Any]) -> int:
    updated = 0
    for course in catalog.get("courses", []):
        cid = course.get("id", "")
        ov = courses_ov.get(cid)
        if ov and ov.get("title") and course.get("title") != ov["title"]:
            course["title"] = ov["title"]
            updated += 1
    return updated


def _recompute_stats(catalog: dict[str, Any], total_bytes: int | None = None) -> None:
    courses = catalog.get("courses", [])
    total_lessons = sum(len(c.get("lessons", [])) for c in courses)
    total_slides = sum(
        int(l.get("slideCount", 0)) for c in courses for l in c.get("lessons", [])
    )
    if total_bytes is None:
        total_bytes = sum(
            int(l.get("sizeBytes", 0)) for c in courses for l in c.get("lessons", [])
        )
    catalog["generatedAt"] = _now_iso()
    catalog["stats"] = {
        "courses": len(courses),
        "lessons": total_lessons,
        "slides": total_slides,
        "totalSizeMB": round(total_bytes / (1024 * 1024), 2),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert Docs/Rebrickable PDFs and update catalogs.")
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--overrides", type=Path, default=DEFAULT_OVERRIDES)
    parser.add_argument("--app-content", type=Path, default=DEFAULT_APP_CONTENT)
    parser.add_argument("--r2-content", type=Path, default=DEFAULT_R2_CONTENT)
    parser.add_argument("--workers", type=int, default=max(2, min(6, (os.cpu_count() or 4) - 2)))
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if not args.input.exists():
        print(f"[ERR] Input folder not found: {args.input}", file=sys.stderr)
        return 1

    cfg = _load_json(args.config, {})
    webp_cfg = cfg.get("webp", {})
    overrides = _load_json(args.overrides, {})
    courses_ov: dict[str, Any] = overrides.get("courses", {})
    lessons_ov: dict[str, Any] = overrides.get("lessons", {})

    course_title = courses_ov.get(COURSE_ID, {}).get("title", "Rebrickable: Mô hình 45300 Chọn lọc")
    pdfs = sorted(args.input.glob("*.pdf"))
    if not pdfs:
        print(f"[ERR] No PDF files found in {args.input}", file=sys.stderr)
        return 1

    print(f"[SCAN] Found {len(pdfs)} PDFs in {args.input}")
    tasks: list[dict[str, Any]] = []
    for pdf in pdfs:
        lid = slugify(pdf.stem, fallback_seed=pdf.name)
        ov = lessons_ov.get(f"{COURSE_ID}/{lid}", {})
        title = ov.get("title") or pdf.stem.replace("_", " ").strip()
        topic_id = ov.get("topicId") or "topic-engineering-fun"
        lesson_dir = args.r2_content / "courses" / COURSE_ID / lid
        tasks.append(
            {
                "courseId": COURSE_ID,
                "courseTitle": course_title,
                "lessonId": lid,
                "title": title,
                "topicId": topic_id,
                "pdfPath": str(pdf),
                "pdfRel": f"Rebrickable/{pdf.name}",
                "lessonDir": str(lesson_dir),
                "webpCfg": webp_cfg,
                "force": args.force,
            }
        )

    results: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []
    workers = min(args.workers, len(tasks))
    with ProcessPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(_convert_one_pdf, t): t for t in tasks}
        for fut in as_completed(futures):
            res = fut.result()
            if res.get("ok"):
                tag = "CACHE" if res.get("cached") else "OK"
                print(
                    f"[{tag}] {res['lessonId']} -> {res['slideCount']} slides "
                    f"({res['sizeBytes'] / (1024 * 1024):.2f} MB) | {res['title']}"
                )
                results.append(res)
            else:
                print(f"[ERR] {res.get('key')}: {res.get('error')}", file=sys.stderr)
                errors.append(res)

    if errors:
        print(f"[FAIL] {len(errors)} PDF(s) failed to convert.", file=sys.stderr)
        return 1

    # Stable order by lessonId
    results.sort(key=lambda r: r["lessonId"])
    lesson_entries: list[dict[str, Any]] = []
    for r in results:
        lid = r["lessonId"]
        lesson_entries.append(
            {
                "id": lid,
                "courseId": COURSE_ID,
                "title": r["title"],
                "topicId": r["topicId"],
                "cover": f"courses/{COURSE_ID}/{lid}/cover.webp",
                "manifest": f"courses/{COURSE_ID}/{lid}/manifest.json",
                "slideCount": r["slideCount"],
                "hasProgramSlide": r["hasProgramSlide"],
                "sizeBytes": r["sizeBytes"],
                "sizeMB": round(r["sizeBytes"] / (1024 * 1024), 2),
                "source": "remote",
            }
        )

    rebrickable_course = {
        "id": COURSE_ID,
        "title": course_title,
        "cover": lesson_entries[0]["cover"],
        "lessonCount": len(lesson_entries),
        "lessons": lesson_entries,
    }

    # 1. Update app/public/content/catalog.json prefixes (bundled courses)
    bundled_path = args.app_content / "catalog.json"
    bundled_cat = json.loads(bundled_path.read_text(encoding="utf-8"))
    b_upd = _apply_course_prefixes(bundled_cat, courses_ov)
    bundled_cat["generatedAt"] = _now_iso()
    bundled_path.write_text(json.dumps(bundled_cat, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[CATALOG] Updated {b_upd} course title(s) in {bundled_path}")

    # 2. Update remote-catalog.json in both app/public/content and build/r2-content
    remote_app_path = args.app_content / "remote-catalog.json"
    remote_r2_path = args.r2_content / "remote-catalog.json"
    remote_cat = json.loads(remote_app_path.read_text(encoding="utf-8"))
    r_upd = _apply_course_prefixes(remote_cat, courses_ov)

    # Remove any old rebrickable-45300 entry and place right before lib-* courses
    non_reb = [c for c in remote_cat.get("courses", []) if c.get("id") != COURSE_ID]
    insert_idx = next(
        (i for i, c in enumerate(non_reb) if str(c.get("id", "")).startswith("lib-")),
        len(non_reb),
    )
    non_reb.insert(insert_idx, rebrickable_course)
    remote_cat["courses"] = non_reb
    _recompute_stats(remote_cat)

    remote_text = json.dumps(remote_cat, ensure_ascii=False, indent=2)
    remote_app_path.write_text(remote_text, encoding="utf-8")
    remote_r2_path.write_text(remote_text, encoding="utf-8")
    rs = remote_cat["stats"]
    print(
        f"[REMOTE ] Updated {r_upd} course title(s) & added '{COURSE_ID}' ({len(lesson_entries)} lessons) | "
        f"total={rs['courses']} courses, {rs['lessons']} lessons, {rs['slides']} slides, {rs['totalSizeMB']:.2f} MB"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
