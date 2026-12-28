"""Generate cohesive SVG/PNG/ICO brand logo, favicons, PWA icons, and Android launcher/splash assets."""

from __future__ import annotations

from pathlib import Path

import pymupdf
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
PUBLIC_DIR = REPO_ROOT / "app" / "public"
ANDROID_RES = REPO_ROOT / "app" / "android" / "app" / "src" / "main" / "res"

# Solid high-contrast palette (avoids SVG linearGradient quirks in headless SVG rasterizers while keeping crisp depth layers)
MASCOT_SVG_GROUP = ""

MASCOT_EMBLEM = """
  <!-- Drop shadow -->
  <ellipse cx="256" cy="404" rx="134" ry="18" fill="#00325c" opacity="0.28"/>

  <!-- Left & Right LEGO Brick Studs -->
  <rect x="136" y="122" width="84" height="52" rx="16" fill="#fcd34d" stroke="#78350f" stroke-width="14"/>
  <rect x="150" y="132" width="56" height="10" rx="5" fill="#fef9c3" opacity="0.85"/>

  <rect x="292" y="122" width="84" height="52" rx="16" fill="#fcd34d" stroke="#78350f" stroke-width="14"/>
  <rect x="306" y="132" width="56" height="10" rx="5" fill="#fef9c3" opacity="0.85"/>

  <!-- Main LEGO Brick Robot Head -->
  <rect x="102" y="164" width="308" height="226" rx="46" fill="#fbbf24" stroke="#78350f" stroke-width="14"/>
  <!-- Bottom tactile bevel -->
  <path d="M112 332 L400 332 L400 344 Q400 382 362 382 L150 382 Q112 382 112 344 Z" fill="#f59e0b"/>
  <!-- Re-stroke border cleanly over bevel -->
  <rect x="102" y="164" width="308" height="226" rx="46" fill="none" stroke="#78350f" stroke-width="14"/>
  <!-- Top gloss strip -->
  <rect x="128" y="180" width="256" height="18" rx="9" fill="#fef9c3" opacity="0.65"/>

  <!-- Friendly LEGO Visor Band -->
  <rect x="142" y="216" width="228" height="108" rx="34" fill="#fffbeb" stroke="#b45309" stroke-width="8"/>

  <!-- Expressive Robot Eyes -->
  <circle cx="204" cy="264" r="22" fill="#0f172a"/>
  <circle cx="204" cy="264" r="22" fill="none" stroke="#38bdf8" stroke-width="5"/>
  <circle cx="212" cy="256" r="7.5" fill="#ffffff"/>
  <circle cx="197" cy="272" r="3.5" fill="#ffffff" opacity="0.75"/>

  <circle cx="308" cy="264" r="22" fill="#0f172a"/>
  <circle cx="308" cy="264" r="22" fill="none" stroke="#38bdf8" stroke-width="5"/>
  <circle cx="316" cy="256" r="7.5" fill="#ffffff"/>
  <circle cx="301" cy="272" r="3.5" fill="#ffffff" opacity="0.75"/>

  <!-- Rosy Cheeks -->
  <ellipse cx="168" cy="288" rx="13" ry="8" fill="#fb7185" opacity="0.5"/>
  <ellipse cx="344" cy="288" rx="13" ry="8" fill="#fb7185" opacity="0.5"/>

  <!-- Happy Smile -->
  <path d="M218 294 Q256 322 294 294" fill="none" stroke="#0f172a" stroke-width="13" stroke-linecap="round"/>

  <!-- Playful STEM Sparkle Star (top-right accent) -->
  <g transform="translate(394, 118)">
    <path d="M0,-28 L8,-8 L28,0 L8,8 L0,28 L-8,8 L-28,0 L-8,-8 Z" fill="#34d399" stroke="#065f46" stroke-width="6" stroke-linejoin="round"/>
    <circle cx="0" cy="0" r="6" fill="#ecfdf5"/>
  </g>
"""


def build_squircle_svg(radius: int = 112) -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  {MASCOT_SVG_GROUP}
  <!-- Rounded Brand Badge -->
  <rect x="16" y="16" width="480" height="480" rx="{radius}" fill="#006cb7"/>
  <!-- Soft sky glow inside badge (stays well clear of rounded corners) -->
  <ellipse cx="256" cy="116" rx="185" ry="72" fill="#0ea5e9" opacity="0.30"/>
  <!-- Subtle inner rim highlight -->
  <rect x="24" y="24" width="464" height="464" rx="{max(24, radius - 8)}" fill="none" stroke="#ffffff" stroke-opacity="0.26" stroke-width="8"/>
  <!-- Decorative subtle baseplate studs -->
  <circle cx="84" cy="84" r="18" fill="#38bdf8" opacity="0.25"/>
  <circle cx="428" cy="428" r="22" fill="#38bdf8" opacity="0.22"/>
  <circle cx="84" cy="428" r="16" fill="#38bdf8" opacity="0.20"/>
  {MASCOT_EMBLEM}
</svg>
"""


def build_fullbleed_svg() -> str:
    """Full-bleed square icon (ideal for maskable PWA icon and circle crop)."""
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  {MASCOT_SVG_GROUP}
  <rect x="0" y="0" width="512" height="512" fill="#006cb7"/>
  <path d="M0,0 L512,0 L512,210 Q320,165 0,240 Z" fill="#0ea5e9" opacity="0.30"/>
  <circle cx="76" cy="76" r="22" fill="#38bdf8" opacity="0.22"/>
  <circle cx="436" cy="436" r="24" fill="#38bdf8" opacity="0.22"/>
  <g transform="translate(256,256) scale(0.84) translate(-256,-256)">
    {MASCOT_EMBLEM}
  </g>
</svg>
"""


def build_foreground_svg() -> str:
    """Transparent foreground centered cleanly inside Android Adaptive Icon 66% safe zone."""
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  {MASCOT_SVG_GROUP}
  <g transform="translate(256,256) scale(0.76) translate(-256,-256)">
    {MASCOT_EMBLEM}
  </g>
</svg>
"""


def render_svg_png(svg_text: str, size: int) -> Image.Image:
    doc = pymupdf.open(stream=svg_text.encode("utf-8"), filetype="svg")
    try:
        page = doc[0]
        scale = size / max(page.rect.width, 1.0)
        pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=True)
        return Image.frombytes("RGBA", (pix.width, pix.height), pix.samples)
    finally:
        doc.close()


def make_circle_icon(fullbleed: Image.Image, size: int) -> Image.Image:
    resized = fullbleed.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((2, 2, size - 3, size - 3), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(resized, (0, 0), mask)
    return out


def make_splash(w: int, h: int, emblem: Image.Image) -> Image.Image:
    """Render clean brand splash screen centered on #006CB7 backdrop."""
    canvas = Image.new("RGB", (w, h), (0, 108, 183))
    draw = ImageDraw.Draw(canvas)

    # Subtle radial-like top glow band
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    r_glow = int(min(w, h) * 0.48)
    cx, cy = w // 2, int(h * 0.46)
    od.ellipse((cx - r_glow, cy - r_glow, cx + r_glow, cy + r_glow), fill=(56, 189, 248, 38))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), overlay).convert("RGB")

    icon_size = max(140, int(min(w, h) * 0.44))
    resized_icon = emblem.resize((icon_size, icon_size), Image.Resampling.LANCZOS)
    canvas.paste(resized_icon, (cx - icon_size // 2, cy - icon_size // 2 - int(min(w, h) * 0.05)), resized_icon)

    # Crisp label below emblem when space allows
    draw = ImageDraw.Draw(canvas)
    title = "WeDo Builder"
    font_size = max(20, int(min(w, h) * 0.068))
    font = None
    for font_candidate in [
        "C:/Windows/Fonts/segoeuib.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
    ]:
        if Path(font_candidate).exists():
            font = ImageFont.truetype(font_candidate, font_size)
            break
    if font is None:
        font = ImageFont.load_default()

    bbox = draw.textbbox((0, 0), title, font=font)
    tw = bbox[2] - bbox[0]
    ty = cy + icon_size // 2 - int(min(w, h) * 0.01)
    draw.text((cx - tw // 2, ty), title, fill=(255, 255, 255), font=font)
    return canvas


def main() -> int:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    squircle_svg = build_squircle_svg(112)
    fullbleed_svg = build_fullbleed_svg()
    foreground_svg = build_foreground_svg()

    # 1. Web favicon + PWA icons
    (PUBLIC_DIR / "favicon.svg").write_text(squircle_svg, encoding="utf-8")

    master_squircle = render_svg_png(squircle_svg, 512)
    master_fullbleed = render_svg_png(fullbleed_svg, 512)
    master_fg = render_svg_png(foreground_svg, 512)

    master_squircle.save(PUBLIC_DIR / "icon-512.png")
    master_squircle.resize((192, 192), Image.Resampling.LANCZOS).save(PUBLIC_DIR / "icon-192.png")
    master_squircle.resize((180, 180), Image.Resampling.LANCZOS).save(PUBLIC_DIR / "apple-touch-icon.png")
    master_fullbleed.save(PUBLIC_DIR / "icon-maskable-512.png")

    # Multi-resolution favicon.ico (16, 32, 48)
    ico_48 = master_squircle.resize((48, 48), Image.Resampling.LANCZOS)
    ico_48.save(
        PUBLIC_DIR / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )
    print("[WEB] Generated favicon.svg, favicon.ico, apple-touch-icon.png, icon-192/512/maskable.")

    # 2. Android launcher background color
    bg_xml = ANDROID_RES / "values" / "ic_launcher_background.xml"
    bg_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#006CB7</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )

    # Remove vector v24 default Capacitor foreground override if present so mipmap/ic_launcher_foreground.png is always used
    v24_fg = ANDROID_RES / "drawable-v24" / "ic_launcher_foreground.xml"
    if v24_fg.exists():
        v24_fg.unlink()

    # 3. Android mipmaps (exact standard sizes matching Capacitor template)
    densities = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }
    for folder, (ic_size, fg_size) in densities.items():
        d = ANDROID_RES / folder
        d.mkdir(parents=True, exist_ok=True)
        master_squircle.resize((ic_size, ic_size), Image.Resampling.LANCZOS).save(d / "ic_launcher.png")
        make_circle_icon(master_fullbleed, ic_size).save(d / "ic_launcher_round.png")
        master_fg.resize((fg_size, fg_size), Image.Resampling.LANCZOS).save(d / "ic_launcher_foreground.png")
    print("[ANDROID] Updated ic_launcher, ic_launcher_round, ic_launcher_foreground across mdpi..xxxhdpi.")

    # 4. Android splash screens
    splashes = {
        "drawable/splash.png": (480, 320),
        "drawable-land-mdpi/splash.png": (480, 320),
        "drawable-land-hdpi/splash.png": (800, 480),
        "drawable-land-xhdpi/splash.png": (1280, 720),
        "drawable-land-xxhdpi/splash.png": (1600, 960),
        "drawable-land-xxxhdpi/splash.png": (1920, 1280),
        "drawable-port-mdpi/splash.png": (320, 480),
        "drawable-port-hdpi/splash.png": (480, 800),
        "drawable-port-xhdpi/splash.png": (720, 1280),
        "drawable-port-xxhdpi/splash.png": (960, 1600),
        "drawable-port-xxxhdpi/splash.png": (1280, 1920),
    }
    for rel, (sw, sh) in splashes.items():
        target = ANDROID_RES / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        make_splash(sw, sh, master_fg).save(target, format="PNG", optimize=True)
    print(f"[ANDROID] Updated {len(splashes)} splash screens.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
