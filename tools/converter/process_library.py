"""Parallel batch converter for the 582-lesson WeDo 2.0 library + R2 bundle assembly."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from tqdm import tqdm

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from cli import DEFAULT_CONFIG, _dir_size_bytes, _load_json, _process_pdf_lesson
from manifest_builder import write_catalog
from scanner import DiscoveredLesson

REPO_ROOT = SCRIPT_DIR.parent.parent
INDEX_PATH = REPO_ROOT / "build" / "r2-meta" / "library-index.json"
DEFAULT_OUTPUT = REPO_ROOT / "build" / "r2-content"


def _convert_one_pdf(task: dict[str, Any]) -> dict[str, Any]:
    """Worker function executed inside ProcessPoolExecutor."""
    course_id = task["courseId"]
    lesson_id = task["lessonId"]
    pdf_path = Path(task["pdfPath"])
    lesson_dir = Path(task["lessonDir"])
    webp_cfg = task["webpCfg"]
    title = task["title"]
    min_slides = int(task["minSlides"])
    force = bool(task["force"])

    manifest_path = lesson_dir / "manifest.json"
    cover_path = lesson_dir / "cover.webp"
    stamp_path = lesson_dir / ".source-stamp.json"
    pdf_stat = pdf_path.stat()
    stamp = {
        "size": pdf_stat.st_size,
        "mtime": int(pdf_stat.st_mtime),
        "title": title,
        "pipeline": "lib-1.0",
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
                    "slideCount": len(manifest.get("slides", [])),
                    "hasProgramSlide": any(s.get("kind") == "program" for s in manifest.get("slides", [])),
                    "sizeBytes": size_bytes,
                    "topicId": task["topicId"],
                    "courseTitle": task["courseTitle"],
                }
        except Exception:
            pass

    discovered = DiscoveredLesson(
        course_id=course_id,
        course_raw_name=task["courseTitle"],
        lesson_id=lesson_id,
        lesson_raw_name=title,
        source_type="pdf",
        source_path=pdf_path,
        source_rel=task["pdfRel"],
    )

    try:
        manifest, _review_pages = _process_pdf_lesson(
            discovered,
            lesson_dir,
            webp_cfg,
            masks=[],
            override={"title": title},
        )
        slide_count = len(manifest.get("slides", []))
        if slide_count < min_slides:
            if lesson_dir.exists():
                shutil.rmtree(lesson_dir)
            return {
                "ok": False,
                "skipped": True,
                "key": f"{course_id}/{lesson_id}",
                "error": f"only {slide_count} < minSlides={min_slides}",
            }

        stamp_path.write_text(json.dumps(stamp), encoding="utf-8")
        size_bytes = _dir_size_bytes(lesson_dir)
        return {
            "ok": True,
            "cached": False,
            "courseId": course_id,
            "lessonId": lesson_id,
            "title": manifest["title"],
            "slideCount": slide_count,
            "hasProgramSlide": any(s.get("kind") == "program" for s in manifest.get("slides", [])),
            "sizeBytes": size_bytes,
            "topicId": task["topicId"],
            "courseTitle": task["courseTitle"],
        }
    except Exception as exc:
        return {
            "ok": False,
            "skipped": False,
            "key": f"{course_id}/{lesson_id}",
            "error": str(exc),
        }


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert downloaded 582 library PDFs in parallel.")
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--index", type=Path, default=INDEX_PATH)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--workers", type=int, default=max(2, min(12, (os.cpu_count() or 4) - 2)))
    parser.add_argument("--min-slides", type=int, default=3)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    cfg = _load_json(args.config, {})
    webp_cfg = cfg.get("webp", {})
    records = json.loads(args.index.read_text(encoding="utf-8"))
    if args.limit > 0:
        records = records[: args.limit]

    tasks: list[dict[str, Any]] = []
    missing_pdfs = 0
    for rec in records:
        pdf_path = Path(rec["pdfPath"])
        if not pdf_path.exists():
            missing_pdfs += 1
            continue
        lesson_dir = args.output / "courses" / rec["courseId"] / rec["lessonId"]
        tasks.append(
            {
                "courseId": rec["courseId"],
                "courseTitle": rec["courseTitle"],
                "lessonId": rec["lessonId"],
                "title": rec["title"],
                "topicId": rec["topicId"],
                "pdfPath": str(pdf_path),
                "pdfRel": rec["pdfRel"],
                "lessonDir": str(lesson_dir),
                "webpCfg": webp_cfg,
                "minSlides": args.min_slides,
                "force": args.force,
            }
        )

    if missing_pdfs:
        print(f"[WARN] {missing_pdfs} PDFs missing from index (will only convert existing ones).")

    print(f"[START] Converting {len(tasks)} PDFs with {args.workers} worker processes -> {args.output}")
    t0 = time.perf_counter()

    courses_map: dict[str, dict[str, Any]] = {}
    cached = 0
    converted = 0
    skipped: list[str] = []
    errors: list[str] = []
    total_bytes = 0

    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(_convert_one_pdf, task) for task in tasks]
        with tqdm(total=len(futures), desc="Rendering WebP", unit="lesson") as bar:
            for fut in as_completed(futures):
                res = fut.result()
                bar.update(1)
                if not res.get("ok"):
                    msg = f"{res.get('key')}: {res.get('error')}"
                    if res.get("skipped"):
                        skipped.append(msg)
                    else:
                        errors.append(msg)
                    bar.set_postfix(done=converted, cached=cached, err=len(errors))
                    continue

                if res.get("cached"):
                    cached += 1
                else:
                    converted += 1

                cid = res["courseId"]
                lid = res["lessonId"]
                rel_base = f"courses/{cid}/{lid}"
                cover_rel = f"{rel_base}/cover.webp"

                if cid not in courses_map:
                    courses_map[cid] = {
                        "id": cid,
                        "title": res["courseTitle"],
                        "cover": cover_rel,
                        "topicId": res["topicId"],
                        "lessonCount": 0,
                        "lessons": [],
                    }

                size_bytes = int(res["sizeBytes"])
                total_bytes += size_bytes
                courses_map[cid]["lessons"].append(
                    {
                        "id": lid,
                        "courseId": cid,
                        "title": res["title"],
                        "cover": cover_rel,
                        "slideCount": res["slideCount"],
                        "hasProgramSlide": res["hasProgramSlide"],
                        "manifest": f"{rel_base}/manifest.json",
                        "topicId": res["topicId"],
                        "sizeBytes": size_bytes,
                        "sizeMB": round(size_bytes / (1024 * 1024), 2),
                    }
                )
                bar.set_postfix(done=converted, cached=cached, err=len(errors))

    # Deterministic order matching library-index order
    order_map = {(r["courseId"], r["lessonId"]): r["index"] for r in records}
    courses_list = list(courses_map.values())
    for c in courses_list:
        c["lessons"].sort(key=lambda l: order_map.get((c["id"], l["id"]), 999999))
        c["lessonCount"] = len(c["lessons"])
        if c["lessons"]:
            c["cover"] = c["lessons"][0]["cover"]
    courses_list.sort(key=lambda c: c["title"])

    catalog_path = write_catalog(args.output, courses_list, total_bytes)
    elapsed = time.perf_counter() - t0
    print("-" * 60)
    print(
        f"[DONE] {elapsed:.1f}s | converted={converted} cached={cached} "
        f"skipped={len(skipped)} errors={len(errors)}\n"
        f"       courses={len(courses_list)} lessons={converted + cached} "
        f"size={total_bytes / (1024 * 1024):.2f} MB\n"
        f"       library catalog: {catalog_path}"
    )
    if skipped:
        print(f"[SKIPPED] {len(skipped)}: {skipped[:10]}")
    if errors:
        for e in errors[:20]:
            print(f"  [ERR] {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
