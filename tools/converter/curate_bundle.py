"""Curate featured lessons for the offline app bundle and build remote-catalog.json for R2."""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from cli import _dir_size_bytes

REPO_ROOT = SCRIPT_DIR.parent.parent
DEFAULT_BUNDLED_DIR = REPO_ROOT / "app" / "public" / "content"
DEFAULT_R2_DIR = REPO_ROOT / "build" / "r2-content"

# Featured lessons (~74 total across all 7 topics) kept inside app/public/content/ for offline-first launch
FEATURED_KEYS: set[str] = {
    # 1. Starter
    "wedo2-0-official-lego-core-set-45300/45300-easystart-m1",
    "wedo2-0-official-lego-core-set-45300/45300-easystart-m2",
    "wedo2-0-official-lego-core-set-45300/45300-easystart-m3",
    "wedo2-0-official-lego-core-set-45300/45300-easystart-m4",
    "wedo2-0-official-lego-core-set-45300/45300-p01-cody",
    "wedo2-0-official-lego-core-set-45300/45300-p01a-cody-with-motion-sensor",
    "wedo2-0-official-lego-core-set-45300/45300-p01b-cody-with-tilt-sensor",
    "wedo2-0-early-course-12/conver",
    "wedo2-0-early-course-12/small-glasses-robot",
    "wedo2-0-early-course-12/walking-robot",
    # 2. Mechanisms (all 16 official core LEGO mechanisms)
    "wedo2-0-official-lego-core-set-45300/45300-01-wobble",
    "wedo2-0-official-lego-core-set-45300/45300-02-drive",
    "wedo2-0-official-lego-core-set-45300/45300-03-crank",
    "wedo2-0-official-lego-core-set-45300/45300-04-walk",
    "wedo2-0-official-lego-core-set-45300/45300-05-spin",
    "wedo2-0-official-lego-core-set-45300/45300-06-flex",
    "wedo2-0-official-lego-core-set-45300/45300-07-reel",
    "wedo2-0-official-lego-core-set-45300/45300-08-lift",
    "wedo2-0-official-lego-core-set-45300/45300-09-grab",
    "wedo2-0-official-lego-core-set-45300/45300-10-push",
    "wedo2-0-official-lego-core-set-45300/45300-11-revolve",
    "wedo2-0-official-lego-core-set-45300/45300-12-steer",
    "wedo2-0-official-lego-core-set-45300/45300-13-sweep",
    "wedo2-0-official-lego-core-set-45300/45300-14-motion",
    "wedo2-0-official-lego-core-set-45300/45300-15-tilt",
    "wedo2-0-official-lego-core-set-45300/45300-16-turn",
    # 3. Robots & Space
    "wedo2-0-official-lego-core-set-45300/45300-16-milo",
    "wedo2-0-official-lego-core-set-45300/45300-16a-milo-arm-1",
    "wedo2-0-official-lego-core-set-45300/45300-16a-milo-arm-2",
    "wedo2-0-official-lego-core-set-45300/45300-16a-milo-twins-3",
    "wedo2-0-official-lego-core-set-45300/45300-16a-luna-rover",
    "wedo2-0-official-lego-core-set-45300/45300-09a-robotic-arm",
    "wedo2-0-official-lego-core-set-45300/45300-15b-joystick",
    "wedo2-0-construction-manual-section-27/lesson-3-mobile-satellite",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/84-mobile-robot-wall-e-version",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/54-robot-vacuum-cleaner",
    # 4. Animals & Nature
    "wedo2-0-engineering-and-animals-10-lessons/crocodile",
    "wedo2-0-official-lego-core-set-45300/45300-04c-young-frog",
    "wedo2-0-official-lego-core-set-45300/45300-05a-flower",
    "wedo2-0-nature-engineers-12-lessons/bird",
    "wedo2-0-nature-engineers-12-lessons/frog",
    "wedo2-0-nature-engineers-12-lessons/turtle",
    "wedo2-0-self-developed-course-13-lessons/monkey",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/31-sheep-drawing-string-waves",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/42-the-donkey-pulling-the-mill",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/43-rudolph-santa-claus",
    # 5. Dinosaurs
    "wedo2-0-self-developed-course-13-lessons/3b-dinosaur",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/t-rex",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/20-parasaurolophus",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/57-plesiosaur",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/71-pteranodon",
    "wedo2-0-dinosaur-series-12-lessons/dino-x-67-page",
    "wedo2-0-dinosaur-series-12-lessons/plesiosaur-page-134",
    "wedo2-0-dinosaur-series-12-lessons/stegosaurus-page-135",
    # 6. Vehicles
    "wedo2-0-official-lego-core-set-45300/45300-02a-race-car",
    "wedo2-0-official-lego-core-set-45300/45300-01a-pull",
    "wedo2-0-official-lego-core-set-45300/45300-7a-helicopter",
    "wedo2-0-official-lego-core-set-45300/45300-08a-recycling-truck",
    "wedo2-0-early-course-12/the-bus",
    "wedo2-0-construction-manual-section-27/lesson-27-driving",
    "18th-bionic-engineering-building-diagram/10forklift",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/92-simple-car",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/77-train",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/74-small-plane",
    # 7. Engineering & Fun
    "wedo2-0-official-lego-core-set-45300/45300-03a-earthquake",
    "wedo2-0-official-lego-core-set-45300/45300-06a-floodgate",
    "wedo2-0-official-lego-core-set-45300/45300-11a-alarm-device",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/17-suspension-bridge",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/61-tower-crane-full-rotation-version",
    "wedo2-0-advanced-course-100-lessons-pdf-source-code/90-smart-trash-can",
    "18th-bionic-engineering-building-diagram/13-goalkeeper",
    "wedo2-0-phoenix-robot-12-lesson/ferris-wheel-lesson-7",
    "wedo2-0-self-developed-course-13-lessons/password-box",
    "wedo2-0-american-course-22-lessons/lao-maozi-course-1",
}


def _now_iso() -> str:
    return datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")


def _build_catalog_payload(
    version: str,
    courses: list[dict[str, Any]],
    total_bytes: int,
) -> dict[str, Any]:
    total_lessons = sum(len(c["lessons"]) for c in courses)
    total_slides = sum(l["slideCount"] for c in courses for l in c["lessons"])
    return {
        "version": version,
        "generatedAt": _now_iso(),
        "stats": {
            "courses": len(courses),
            "lessons": total_lessons,
            "slides": total_slides,
            "totalSizeMB": round(total_bytes / (1024 * 1024), 2),
        },
        "courses": courses,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Split curated featured lessons (bundled) from remaining lessons (Cloudflare R2)."
    )
    parser.add_argument("--bundled-dir", type=Path, default=DEFAULT_BUNDLED_DIR)
    parser.add_argument("--r2-dir", type=Path, default=DEFAULT_R2_DIR)
    parser.add_argument("--prune-non-featured", action="store_true", help="Remove non-featured lessons from bundled-dir after backing up to r2-dir")
    args = parser.parse_args()

    bundled_catalog_path = args.bundled_dir / "catalog.json"
    if not bundled_catalog_path.exists():
        print(f"[ERR] Missing bundled catalog: {bundled_catalog_path}", file=sys.stderr)
        return 1

    r2_catalog_path = args.r2_dir / "catalog.json"
    if not r2_catalog_path.exists():
        print(f"[ERR] Missing library catalog: {r2_catalog_path}. Run process_library.py first.", file=sys.stderr)
        return 1

    bundled_cat = json.loads(bundled_catalog_path.read_text(encoding="utf-8"))
    r2_cat = json.loads(r2_catalog_path.read_text(encoding="utf-8"))
    version = bundled_cat.get("version", "1.0.0")

    # Merge any previously curated remote courses (non-lib-*) so curate_bundle is idempotent
    prev_remote_path = args.bundled_dir / "remote-catalog.json"
    all_local_courses: dict[str, dict[str, Any]] = {}
    for src_cat in [
        bundled_cat,
        json.loads(prev_remote_path.read_text(encoding="utf-8")) if prev_remote_path.exists() else {"courses": []},
    ]:
        for c in src_cat.get("courses", []):
            cid = c["id"]
            if cid.startswith("lib-"):
                continue
            target = all_local_courses.setdefault(
                cid,
                {"id": cid, "title": c["title"], "lessons": [], "_seen": set()},
            )
            for l in c.get("lessons", []):
                if l["id"] not in target["_seen"]:
                    target["_seen"].add(l["id"])
                    target["lessons"].append(l)

    featured_courses: list[dict[str, Any]] = []
    remote_courses_map: dict[str, dict[str, Any]] = {}
    bundled_bytes = 0
    moved_count = 0

    # 1. Process existing courses from app/public/content/ (+ any previously moved non-lib courses)
    for course in all_local_courses.values():
        cid = course["id"]
        kept_lessons: list[dict[str, Any]] = []
        moved_lessons: list[dict[str, Any]] = []

        for lesson in course.get("lessons", []):
            lid = lesson["id"]
            key = f"{cid}/{lid}"
            src_dir = args.bundled_dir / "courses" / cid / lid
            r2_lesson_dir = args.r2_dir / "courses" / cid / lid

            # Ensure every lesson exists in r2-content too so R2 is always a complete mirror/backup
            if src_dir.exists() and not (r2_lesson_dir / "manifest.json").exists():
                r2_lesson_dir.parent.mkdir(parents=True, exist_ok=True)
                shutil.copytree(src_dir, r2_lesson_dir, dirs_exist_ok=True)
            elif key in FEATURED_KEYS and not src_dir.exists() and (r2_lesson_dir / "manifest.json").exists():
                src_dir.parent.mkdir(parents=True, exist_ok=True)
                shutil.copytree(r2_lesson_dir, src_dir, dirs_exist_ok=True)

            size_bytes = _dir_size_bytes(src_dir) or _dir_size_bytes(r2_lesson_dir)
            enriched = {
                **lesson,
                "courseId": cid,
                "sizeBytes": size_bytes,
                "sizeMB": round(size_bytes / (1024 * 1024), 2),
            }

            if key in FEATURED_KEYS and src_dir.exists():
                kept_lessons.append({**enriched, "source": "bundled"})
                bundled_bytes += size_bytes
            else:
                moved_lessons.append({**enriched, "source": "remote"})
                moved_count += 1
                if args.prune_non_featured and src_dir.exists() and (r2_lesson_dir / "manifest.json").exists():
                    shutil.rmtree(src_dir)

        if kept_lessons:
            featured_courses.append(
                {
                    "id": cid,
                    "title": course["title"],
                    "cover": kept_lessons[0]["cover"],
                    "lessonCount": len(kept_lessons),
                    "lessons": kept_lessons,
                }
            )

        if moved_lessons:
            remote_courses_map[cid] = {
                "id": cid,
                "title": course["title"],
                "cover": moved_lessons[0]["cover"],
                "lessonCount": len(moved_lessons),
                "lessons": moved_lessons,
            }

        # Clean empty course dir in bundled-dir when pruned
        course_dir = args.bundled_dir / "courses" / cid
        if args.prune_non_featured and course_dir.exists() and not kept_lessons:
            shutil.rmtree(course_dir)

    # 2. Merge all library courses from build/r2-content/catalog.json
    for rc in r2_cat.get("courses", []):
        cid = rc["id"]
        if cid in remote_courses_map:
            existing_ids = {l["id"] for l in remote_courses_map[cid]["lessons"]}
            for rl in rc.get("lessons", []):
                if rl["id"] not in existing_ids:
                    remote_courses_map[cid]["lessons"].append({**rl, "source": "remote"})
            remote_courses_map[cid]["lessonCount"] = len(remote_courses_map[cid]["lessons"])
        else:
            lessons = [{**rl, "source": "remote"} for rl in rc.get("lessons", [])]
            remote_courses_map[cid] = {
                "id": cid,
                "title": rc["title"],
                "cover": rc["cover"],
                "topicId": rc.get("topicId"),
                "lessonCount": len(lessons),
                "lessons": lessons,
            }

    remote_courses = list(remote_courses_map.values())
    remote_bytes = sum(
        int(l.get("sizeBytes") or 0)
        for c in remote_courses
        for l in c.get("lessons", [])
    )

    new_bundled_payload = _build_catalog_payload(version, featured_courses, bundled_bytes)
    remote_payload = _build_catalog_payload(version, remote_courses, remote_bytes)

    (args.bundled_dir / "catalog.json").write_text(
        json.dumps(new_bundled_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    remote_out_app = args.bundled_dir / "remote-catalog.json"
    remote_out_r2 = args.r2_dir / "remote-catalog.json"
    remote_text = json.dumps(remote_payload, ensure_ascii=False, indent=2)
    remote_out_app.write_text(remote_text, encoding="utf-8")
    remote_out_r2.write_text(remote_text, encoding="utf-8")

    bs = new_bundled_payload["stats"]
    rs = remote_payload["stats"]
    print("-" * 60)
    print(
        f"[BUNDLED] {bs['courses']} courses | {bs['lessons']} featured lessons | "
        f"{bs['slides']} slides | {bs['totalSizeMB']:.2f} MB"
    )
    print(
        f"[REMOTE ] {rs['courses']} courses | {rs['lessons']} R2 lessons ({moved_count} moved from old pack) | "
        f"{rs['slides']} slides | {rs['totalSizeMB']:.2f} MB"
    )
    print(f"          wrote {remote_out_app}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
