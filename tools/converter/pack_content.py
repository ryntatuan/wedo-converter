"""Pack app/public/content/ into release/wedo-content.zip for CI APK builds."""

from __future__ import annotations

import sys
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
CONTENT_DIR = REPO_ROOT / "app" / "public" / "content"
OUT_ZIP = REPO_ROOT / "release" / "wedo-content.zip"
EXCLUDED_NAMES = {"qa-report.html"}


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    if not (CONTENT_DIR / "catalog.json").exists():
        print(
            f"[ERR] Missing {CONTENT_DIR / 'catalog.json'}. "
            "Run `npm run generate:sample` or `npm run generate` first.",
            file=sys.stderr,
        )
        return 1

    OUT_ZIP.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_STORED) as zf:
        for file_path in sorted(CONTENT_DIR.rglob("*")):
            if not file_path.is_file():
                continue
            if file_path.name in EXCLUDED_NAMES:
                continue
            arcname = file_path.relative_to(CONTENT_DIR).as_posix()
            zf.write(file_path, arcname)
            count += 1

    size_mb = OUT_ZIP.stat().st_size / (1024 * 1024)
    print(f"[DONE] Packed {count} files -> {OUT_ZIP} ({size_mb:.2f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
