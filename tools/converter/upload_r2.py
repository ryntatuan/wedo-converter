"""Upload processed WeDo 2.0 slides and catalogs incrementally to Cloudflare R2."""

from __future__ import annotations

import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from tqdm import tqdm

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent
ENV_PATH = REPO_ROOT / ".env"

MIME_TYPES = {
    ".webp": "image/webp",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def _load_dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        values[k] = v
        os.environ.setdefault(k, v)
    return values


def _cache_control_for(rel_key: str) -> str:
    if rel_key.endswith(".webp"):
        return "public, max-age=31536000, immutable"
    if rel_key.endswith("manifest.json"):
        return "public, max-age=86400"
    return "public, max-age=60"


def _make_s3_client(account_id: str, access_key: str, secret_key: str):
    try:
        import boto3
        from botocore.config import Config
    except ImportError as exc:
        raise RuntimeError(
            "Thiếu thư viện 'boto3'. Chạy `pip install boto3` trước khi upload R2."
        ) from exc

    return boto3.client(
        "s3",
        endpoint_url=f"https://{account_id}.r2.cloudflarestorage.com",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name="auto",
        config=Config(
            signature_version="s3v4",
            max_pool_connections=64,
            retries={"max_attempts": 4, "mode": "standard"},
        ),
    )


def _configure_cors(client: Any, bucket: str) -> None:
    client.put_bucket_cors(
        Bucket=bucket,
        CORSConfiguration={
            "CORSRules": [
                {
                    "AllowedHeaders": ["*"],
                    "AllowedMethods": ["GET", "HEAD"],
                    "AllowedOrigins": ["*"],
                    "ExposeHeaders": ["Content-Length", "ETag"],
                    "MaxAgeSeconds": 86400,
                }
            ]
        },
    )
    print(f"[CORS] Configured public GET/HEAD CORS policy on bucket '{bucket}'.")


def _list_existing_objects(client: Any, bucket: str) -> dict[str, int]:
    existing: dict[str, int] = {}
    paginator = client.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=bucket):
        for obj in page.get("Contents", []):
            existing[obj["Key"]] = int(obj["Size"])
    return existing


def _collect_files(dirs: list[Path]) -> dict[str, Path]:
    """Collect relative S3 key -> local Path; later dirs override earlier ones on conflict."""
    files: dict[str, Path] = {}
    for root in dirs:
        if not root.exists():
            continue
        for f in root.rglob("*"):
            if not f.is_file():
                continue
            if f.name in {"qa-report.html", ".source-stamp.json", ".DS_Store", "Thumbs.db"}:
                continue
            rel = f.relative_to(root).as_posix()
            files[rel] = f
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description="Upload WeDo lessons to Cloudflare R2.")
    parser.add_argument(
        "--source",
        type=Path,
        action="append",
        help="Content root directory to upload (can pass multiple; defaults to build/r2-content + app/public/content)",
    )
    parser.add_argument("--workers", type=int, default=24)
    parser.add_argument("--configure-cors", action="store_true", help="Apply GET/HEAD CORS policy on R2 bucket")
    parser.add_argument("--force", action="store_true", help="Re-upload even if key+size matches R2")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    _load_dotenv(ENV_PATH)
    account_id = os.environ.get("R2_ACCOUNT_ID", "").strip()
    access_key = os.environ.get("R2_ACCESS_KEY_ID", "").strip()
    secret_key = os.environ.get("R2_SECRET_ACCESS_KEY", "").strip()
    bucket = os.environ.get("R2_BUCKET_NAME", "").strip()

    sources = args.source or [
        REPO_ROOT / "build" / "r2-content",
        REPO_ROOT / "app" / "public" / "content",
    ]
    files = _collect_files(sources)
    print(f"[SCAN] Found {len(files)} files across {len(sources)} directories.")

    if args.dry_run:
        total_mb = sum(p.stat().st_size for p in files.values()) / (1024 * 1024)
        print(f"[DRY-RUN] Would check/upload {len(files)} files ({total_mb:.2f} MB) -> bucket '{bucket or '<unset>'}'.")
        return 0

    missing = [
        name
        for name, val in [
            ("R2_ACCOUNT_ID", account_id),
            ("R2_ACCESS_KEY_ID", access_key),
            ("R2_SECRET_ACCESS_KEY", secret_key),
            ("R2_BUCKET_NAME", bucket),
        ]
        if not val or val.startswith("your_")
    ]
    if missing:
        print(
            f"[ERR] Thiếu cấu hình trong .env: {', '.join(missing)}.\n"
            f"      Hãy copy .env.example thành .env rồi điền thông tin R2 của bạn.",
            file=sys.stderr,
        )
        return 1

    client = _make_s3_client(account_id, access_key, secret_key)
    if args.configure_cors:
        _configure_cors(client, bucket)

    print(f"[R2] Listing existing objects in '{bucket}'...")
    existing = _list_existing_objects(client, bucket) if not args.force else {}
    print(f"[R2] Existing objects in bucket: {len(existing)}")

    to_upload: list[tuple[str, Path]] = []
    skipped = 0
    for key, path in sorted(files.items()):
        size = path.stat().st_size
        # Always re-upload top-level catalog JSONs because their size might rarely collide or change slightly
        is_root_json = "/" not in key and key.endswith(".json")
        if not args.force and not is_root_json and existing.get(key) == size:
            skipped += 1
            continue
        to_upload.append((key, path))

    print(f"[UPLOAD] Uploading {len(to_upload)} files (skipping {skipped} unchanged) with {args.workers} workers...")
    if not to_upload:
        return 0

    uploaded = 0
    errors: list[str] = []

    def _put(item: tuple[str, Path]) -> None:
        key, path = item
        suffix = path.suffix.lower()
        ct = MIME_TYPES.get(suffix, "application/octet-stream")
        cc = _cache_control_for(key)
        client.upload_file(
            str(path),
            bucket,
            key,
            ExtraArgs={"ContentType": ct, "CacheControl": cc},
        )

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {pool.submit(_put, item): item[0] for item in to_upload}
        with tqdm(total=len(futures), desc="Uploading to R2", unit="file") as bar:
            for fut in as_completed(futures):
                key = futures[fut]
                try:
                    fut.result()
                    uploaded += 1
                except Exception as exc:
                    errors.append(f"{key}: {exc}")
                bar.update(1)
                bar.set_postfix(ok=uploaded, err=len(errors))

    print(f"[DONE] uploaded={uploaded} skipped={skipped} errors={len(errors)}")
    if errors:
        for e in errors[:20]:
            print(f"  [ERR] {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
