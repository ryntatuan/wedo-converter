"""Build and validate lesson manifest.json and root catalog.json."""

from __future__ import annotations

import json
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

SCHEMA_VERSION = "1.0.0"
VALID_KINDS = {"cover", "intro", "step", "program"}


def _now_iso() -> str:
    tz = timezone(timedelta(hours=7))
    return datetime.now(tz).isoformat(timespec="seconds")


def validate_slide(slide: dict[str, Any]) -> None:
    if slide.get("kind") not in VALID_KINDS:
        raise ValueError(f"Invalid slide kind: {slide.get('kind')}")
    for key in ("index", "image", "thumb", "width", "height"):
        if key not in slide:
            raise ValueError(f"Slide missing required key '{key}': {slide}")


def write_lesson_manifest(lesson_dir: Path, manifest: dict[str, Any]) -> Path:
    for s in manifest.get("slides", []):
        validate_slide(s)
    manifest_path = lesson_dir / "manifest.json"
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return manifest_path


def write_catalog(
    output_dir: Path,
    courses_data: list[dict[str, Any]],
    total_size_bytes: int,
) -> Path:
    total_lessons = sum(len(c["lessons"]) for c in courses_data)
    total_slides = sum(l["slideCount"] for c in courses_data for l in c["lessons"])

    catalog = {
        "version": SCHEMA_VERSION,
        "generatedAt": _now_iso(),
        "stats": {
            "courses": len(courses_data),
            "lessons": total_lessons,
            "slides": total_slides,
            "totalSizeMB": round(total_size_bytes / (1024 * 1024), 2),
        },
        "courses": courses_data,
    }
    catalog_path = output_dir / "catalog.json"
    catalog_path.parent.mkdir(parents=True, exist_ok=True)
    catalog_path.write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return catalog_path
