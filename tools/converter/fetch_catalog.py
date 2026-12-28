"""Fetch and organize the 582 WeDo 2.0 instruction PDFs from Figarist/lego-catalog."""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import requests
from tqdm import tqdm

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from library_translations import CATEGORY_META, TITLE_TOPIC_OVERRIDE, TITLE_VI
from scanner import slugify

REPO_ROOT = SCRIPT_DIR.parent.parent
RAW_URL = "https://raw.githubusercontent.com/Figarist/lego-catalog/main/data_localized.js"
RAW_CACHE = REPO_ROOT / "build" / "r2-meta" / "library_raw.json"
INDEX_PATH = REPO_ROOT / "build" / "r2-meta" / "library-index.json"
OVERRIDES_PATH = REPO_ROOT / "config" / "overrides" / "library-overrides.json"
DEFAULT_DEST = REPO_ROOT / "Docs" / "Wedo 2.0 Library"

_DRIVE_ID_RE = re.compile(r"/d/([a-zA-Z0-9_-]+)/")
_CONFIRM_INPUT_RE = re.compile(r'name="(confirm|uuid)"\s+value="([^"]+)"')


def _is_valid_pdf(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < 1024:
        return False
    try:
        with path.open("rb") as f:
            return f.read(5) == b"%PDF-"
    except OSError:
        return False


def _load_raw_catalog(refresh: bool = False) -> list[dict[str, Any]]:
    if RAW_CACHE.exists() and not refresh:
        return json.loads(RAW_CACHE.read_text(encoding="utf-8"))
    RAW_CACHE.parent.mkdir(parents=True, exist_ok=True)
    raw = requests.get(RAW_URL, timeout=30).text
    m = re.search(r"const LEGO_DATA\s*=\s*(\[.*\]);?", raw, re.S)
    if not m:
        raise RuntimeError("Could not parse LEGO_DATA array from data_localized.js")
    data = json.loads(m.group(1))
    RAW_CACHE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


def _download_drive_pdf(drive_id: str, dest: Path, retries: int = 4) -> tuple[bool, str]:
    if _is_valid_pdf(dest):
        return True, "cached"

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".pdf.part")
    urls = [
        f"https://drive.usercontent.google.com/download?id={drive_id}&export=download&confirm=t",
        f"https://drive.google.com/uc?export=download&confirm=t&id={drive_id}",
    ]

    last_err = "unknown error"
    session = requests.Session()
    session.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"})

    try:
        for attempt in range(retries):
            url = urls[attempt % len(urls)]
            try:
                with session.get(url, stream=True, timeout=(20, 180), allow_redirects=True) as resp:
                    if resp.status_code == 429:
                        time.sleep(2.0 * (attempt + 1))
                        last_err = "HTTP 429 rate limited"
                        continue
                    if resp.status_code >= 400:
                        last_err = f"HTTP {resp.status_code}"
                        time.sleep(1.5 * (attempt + 1))
                        continue

                    ct = (resp.headers.get("content-type") or "").lower()
                    it = resp.iter_content(chunk_size=65536)
                    first_chunk = next(it, b"")
                    if not first_chunk.startswith(b"%PDF-") and "html" in ct:
                        html = first_chunk.decode("utf-8", errors="ignore") + "".join(
                            c.decode("utf-8", errors="ignore") for c in it
                        )
                        params = {"id": drive_id, "export": "download"}
                        for k, v in _CONFIRM_INPUT_RE.findall(html):
                            params[k] = v
                        params.setdefault("confirm", "t")
                        with session.get(
                            "https://drive.usercontent.google.com/download",
                            params=params,
                            stream=True,
                            timeout=(20, 180),
                        ) as resp2:
                            it2 = resp2.iter_content(chunk_size=65536)
                            head2 = next(it2, b"")
                            if not head2.startswith(b"%PDF-"):
                                last_err = f"HTML page returned instead of PDF (status={resp2.status_code})"
                                time.sleep(1.5 * (attempt + 1))
                                continue
                            with tmp.open("wb") as f:
                                f.write(head2)
                                for chunk in it2:
                                    if chunk:
                                        f.write(chunk)
                    else:
                        if not first_chunk.startswith(b"%PDF-"):
                            last_err = f"Not a PDF header ({first_chunk[:16]!r})"
                            time.sleep(1.5 * (attempt + 1))
                            continue
                        with tmp.open("wb") as f:
                            f.write(first_chunk)
                            for chunk in it:
                                if chunk:
                                    f.write(chunk)

                if _is_valid_pdf(tmp):
                    tmp.replace(dest)
                    return True, "downloaded"
                last_err = "Downloaded file failed %PDF- validation"
            except requests.RequestException as exc:
                last_err = str(exc)
                time.sleep(1.5 * (attempt + 1))
            finally:
                if tmp.exists():
                    try:
                        tmp.unlink()
                    except OSError:
                        pass
    finally:
        session.close()

    return False, last_err


def build_metadata(raw: list[dict[str, Any]], dest_root: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    records: list[dict[str, Any]] = []
    courses_ov: dict[str, dict[str, str]] = {}
    lessons_ov: dict[str, dict[str, str]] = {}

    missing_cats: set[str] = set()
    missing_titles: list[str] = []

    for idx, item in enumerate(raw):
        cat_raw = item["c"]
        en_title = item["t"]["en"].strip()
        if cat_raw not in CATEGORY_META:
            missing_cats.add(cat_raw)
            continue
        if en_title not in TITLE_VI:
            missing_titles.append(en_title)

        course_id, course_title_vi, default_topic_id = CATEGORY_META[cat_raw]
        topic_id = TITLE_TOPIC_OVERRIDE.get(en_title, default_topic_id)
        vi_title = TITLE_VI.get(en_title, en_title)
        m = _DRIVE_ID_RE.search(item["p"])
        if not m:
            raise RuntimeError(f"Missing Google Drive ID at index {idx}: {item['p']}")
        drive_id = m.group(1)

        lesson_slug = f"{idx + 1:03d}-{slugify(en_title, fallback_seed=drive_id)}"
        pdf_rel = f"{course_id}/{lesson_slug}.pdf"
        key = f"{course_id}/{lesson_slug}"

        courses_ov[course_id] = {"title": course_title_vi}
        lessons_ov[key] = {"title": vi_title}

        records.append(
            {
                "index": idx + 1,
                "courseId": course_id,
                "courseTitle": course_title_vi,
                "lessonId": lesson_slug,
                "title": vi_title,
                "enTitle": en_title,
                "rawCategory": cat_raw,
                "topicId": topic_id,
                "driveId": drive_id,
                "pdfPath": str(dest_root / pdf_rel),
                "pdfRel": pdf_rel,
                "previewImage": item.get("i", ""),
            }
        )

    if missing_cats:
        raise RuntimeError(f"Unmapped categories: {sorted(missing_cats)}")
    if missing_titles:
        raise RuntimeError(f"{len(missing_titles)} unmapped titles, e.g. {missing_titles[:5]}")

    overrides = {"courses": courses_ov, "lessons": lessons_ov}
    return records, overrides


def main() -> int:
    parser = argparse.ArgumentParser(description="Download 582 WeDo 2.0 PDFs and write metadata/overrides.")
    parser.add_argument("--dest", type=Path, default=DEFAULT_DEST)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--limit", type=int, default=0, help="Download at most N items (0 = all)")
    parser.add_argument("--refresh-raw", action="store_true")
    parser.add_argument("--dry-run", action="store_true", help="Only validate metadata & overrides without downloading")
    args = parser.parse_args()

    raw = _load_raw_catalog(refresh=args.refresh_raw)
    records, overrides = build_metadata(raw, args.dest)

    INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)
    INDEX_PATH.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    OVERRIDES_PATH.parent.mkdir(parents=True, exist_ok=True)
    OVERRIDES_PATH.write_text(json.dumps(overrides, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[META] Verified {len(records)}/582 entries across {len(overrides['courses'])} categories.")
    print(f"       Index    : {INDEX_PATH}")
    print(f"       Overrides: {OVERRIDES_PATH}")

    if args.dry_run:
        return 0

    targets = records[: args.limit] if args.limit > 0 else records
    downloaded = 0
    cached = 0
    failed: list[tuple[str, str]] = []

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {
            pool.submit(_download_drive_pdf, rec["driveId"], Path(rec["pdfPath"])): rec
            for rec in targets
        }
        with tqdm(total=len(futures), desc="Downloading PDFs", unit="pdf") as bar:
            for fut in as_completed(futures):
                rec = futures[fut]
                ok, status = fut.result()
                if ok:
                    if status == "cached":
                        cached += 1
                    else:
                        downloaded += 1
                else:
                    failed.append((rec["pdfRel"], status))
                bar.update(1)
                bar.set_postfix(new=downloaded, cached=cached, fail=len(failed))

    print(f"[DONE] downloaded={downloaded} cached={cached} failed={len(failed)}")
    if failed:
        for rel, err in failed[:20]:
            print(f"  [FAIL] {rel}: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
