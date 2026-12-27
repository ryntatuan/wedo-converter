"""Create minimal offline demo content when CI builds APK without content_zip_url."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
CONTENT_DIR = REPO_ROOT / "app" / "public" / "content"


def _load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                pass
    return ImageFont.load_default()


def _draw_slide(title: str, subtitle: str, bg: str, accent: str) -> Image.Image:
    w, h = 1280, 720
    img = Image.new("RGB", (w, h), bg)
    draw = ImageDraw.Draw(img)

    # Simple friendly rounded card + LEGO-style studs illustration
    draw.rounded_rectangle([80, 70, w - 80, h - 70], radius=36, fill="#ffffff", outline=accent, width=8)
    brick_x, brick_y, brick_w, brick_h = 460, 210, 360, 150
    for i in range(4):
        sx = brick_x + 28 + i * 84
        draw.rounded_rectangle([sx, brick_y - 26, sx + 54, brick_y + 6], radius=10, fill=accent)
    draw.rounded_rectangle([brick_x, brick_y, brick_x + brick_w, brick_y + brick_h], radius=18, fill=accent)

    font_title = _load_font(54)
    font_sub = _load_font(30)
    tb = draw.textbbox((0, 0), title, font=font_title)
    draw.text(((w - (tb[2] - tb[0])) // 2, 420), title, fill="#0f172a", font=font_title)
    sb = draw.textbbox((0, 0), subtitle, font=font_sub)
    draw.text(((w - (sb[2] - sb[0])) // 2, 505), subtitle, fill="#475569", font=font_sub)
    return img


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    lesson_dir = CONTENT_DIR / "courses" / "demo-course" / "demo-build"
    slides_dir = lesson_dir / "slides"
    thumbs_dir = lesson_dir / "thumbs"
    slides_dir.mkdir(parents=True, exist_ok=True)
    thumbs_dir.mkdir(parents=True, exist_ok=True)

    specs = [
        ("cover", 0, "WeDo Builder Demo", "Ban APK mau tu GitHub Actions CI", "#f0f9ff", "#006cb7"),
        ("step", 1, "Buoc 1: Chuan bi gach", "Nap goi bai hoc that bang content_zip_url", "#fefce8", "#f59e0b"),
        ("step", 2, "Buoc 2: Hoan thanh!", "Vuot trai/phai hoac bam nut de lap rap", "#f0fdf4", "#16a34a"),
    ]

    slides = []
    for idx, (kind, step_num, title, subtitle, bg, accent) in enumerate(specs, start=1):
        img = _draw_slide(title, subtitle, bg, accent)
        fname = f"{idx:03d}.webp"
        img.save(slides_dir / fname, format="WEBP", quality=80)
        thumb = img.resize((320, 180), Image.Resampling.LANCZOS)
        thumb.save(thumbs_dir / fname, format="WEBP", quality=70)
        if idx == 1:
            img.resize((640, 360), Image.Resampling.LANCZOS).save(
                lesson_dir / "cover.webp", format="WEBP", quality=80
            )
        slides.append(
            {
                "index": idx,
                "stepNumber": step_num,
                "kind": kind,
                "image": f"slides/{fname}",
                "thumb": f"thumbs/{fname}",
                "width": img.width,
                "height": img.height,
                "caption": "",
            }
        )

    manifest = {
        "id": "demo-build",
        "courseId": "demo-course",
        "title": "Bài mẫu khởi động",
        "sourceFile": "demo",
        "splitMode": "single",
        "needsReview": False,
        "slides": slides,
    }
    (lesson_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    total_bytes = sum(f.stat().st_size for f in lesson_dir.rglob("*") if f.is_file())
    tz = timezone(timedelta(hours=7))
    catalog = {
        "version": "1.0.0",
        "generatedAt": datetime.now(tz).isoformat(timespec="seconds"),
        "stats": {
            "courses": 1,
            "lessons": 1,
            "slides": len(slides),
            "totalSizeMB": round(total_bytes / (1024 * 1024), 2),
        },
        "courses": [
            {
                "id": "demo-course",
                "title": "Khóa học Demo",
                "cover": "courses/demo-course/demo-build/cover.webp",
                "lessonCount": 1,
                "lessons": [
                    {
                        "id": "demo-build",
                        "title": "Bài mẫu khởi động",
                        "cover": "courses/demo-course/demo-build/cover.webp",
                        "slideCount": len(slides),
                        "hasProgramSlide": False,
                        "manifest": "courses/demo-course/demo-build/manifest.json",
                    }
                ],
            }
        ],
    }
    CONTENT_DIR.mkdir(parents=True, exist_ok=True)
    (CONTENT_DIR / "catalog.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[DONE] Created demo content in {CONTENT_DIR} ({len(slides)} slides)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
