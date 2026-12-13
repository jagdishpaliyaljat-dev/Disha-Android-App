#!/usr/bin/env python3
"""Generate unified splash assets (single source of truth for splash screens).

Design (P0, 2026-12-13): ONE splash look on every layer.
  - Fixed dark background #130E26 everywhere (native / PWA / web / React)
  - Brand wordmark logo shown ONCE, centered, on a white rounded card
    (the navy wordmark needs the white card to stay readable on dark)
  - No duplicated brand text under the logo

Outputs:
  - public/brand-logo-transparent.png / .webp  (border-connected white made
    transparent via flood fill so enclosed white letters, e.g. "PYQ", survive)
  - android/app/src/main/res/drawable*/splash.png at the existing densities
  - public/apple-touch-startup-*.png (iOS PWA launch images, P1)
  - public/splash-screenshot-narrow.png (PWA manifest screenshot, narrow)
  - SPLASH_CSS marker regions in index.html and src/index.css (P2 single
    source for splash CSS — edit templates in this file, not the targets)

Run: python3 scripts/generate_splash_assets.py
"""

from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE_LOGO = ROOT / "public" / "pwa-512x512.png"
SPLASH_BG = (19, 14, 38)  # #130E26
CARD_BG = (255, 255, 255)
NEAR_WHITE_MIN = 240


def make_transparent_wordmark(src: Image.Image) -> Image.Image:
    """Make only border-connected near-white pixels transparent, then crop."""
    img = src.convert("RGBA")
    w, h = img.size
    px = img.load()
    alpha = bytearray([255]) * (w * h)
    visited = bytearray(w * h)
    queue = deque()

    def is_near_white(x, y):
        r, g, b, _ = px[x, y]
        return min(r, g, b) >= NEAR_WHITE_MIN

    def try_seed(x, y):
        idx = y * w + x
        if not visited[idx] and is_near_white(x, y):
            visited[idx] = 1
            alpha[idx] = 0
            queue.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_near_white(nx, ny):
                    visited[idx] = 1
                    alpha[idx] = 0
                    queue.append((nx, ny))

    out_alpha = Image.frombytes("L", (w, h), bytes(alpha))
    img.putalpha(out_alpha)
    bbox = out_alpha.getbbox()
    if bbox is None:
        raise RuntimeError("Transparent conversion produced an empty logo")
    pad = 6
    bbox = (
        max(0, bbox[0] - pad),
        max(0, bbox[1] - pad),
        min(w, bbox[2] + pad),
        min(h, bbox[3] + pad),
    )
    return img.crop(bbox)


# --- P2 single-source splash CSS -------------------------------------------
# The pre-React splash in index.html and the React splash animations in
# src/index.css used to be hand-duplicated copies that could drift apart.
# Both blocks are now generated from the templates below (between
# SPLASH_CSS:START/END markers). Edit values HERE, then re-run this script.

HTML_SPLASH_CSS = """\
      #initial-app-splash {
        position: fixed;
        top: 0;
        right: 0;
        bottom: 0;
        left: 0;
        inset: 0;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 24px;
        text-align: center;
        /* Unified splash (P0): fixed deep-navy launch screen on every layer
           (native / PWA / web / React) so there is no color jump at boot. */
        background-color: #130E26;
        color: #F8FAFC;
        font-family: 'Plus Jakarta Sans', 'Hind', system-ui, -apple-system, sans-serif;
        user-select: none;
      }
      #initial-app-splash .splash-stage {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        animation: disha-html-enter 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      #initial-app-splash .splash-card {
        position: relative;
        border-radius: 28px;
        background: #FFFFFF;
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 24px 48px -12px rgba(0, 0, 0, 0.55), 0 0 32px -4px rgba(167, 139, 250, 0.28);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px 24px;
        margin-bottom: 20px;
        animation: disha-html-float 2.8s ease-in-out infinite;
        will-change: transform;
      }
      #initial-app-splash .splash-logo {
        width: min(58vw, 230px);
        height: auto;
        object-fit: contain;
        display: block;
      }
      #initial-app-splash .splash-track {
        width: 144px;
        height: 4px;
        border-radius: 9999px;
        background: #241D48;
        overflow: hidden;
        margin-bottom: 12px;
      }
      #initial-app-splash .splash-bar {
        width: 45%;
        height: 100%;
        border-radius: 9999px;
        background: linear-gradient(90deg, #7045D8 0%, #A78BFA 100%);
        animation: disha-html-slide 1.25s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      }
      #initial-app-splash .splash-sub {
        margin: 0;
        font-size: 12px;
        font-weight: 600;
        color: #A39DBE;
      }
      @keyframes disha-html-enter {
        from { opacity: 0; transform: scale(0.94) translateY(6px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      @keyframes disha-html-float {
        0%, 100% { transform: translateY(0px) scale(1); }
        50% { transform: translateY(-3px) scale(1.015); }
      }
      @keyframes disha-html-slide {
        0% { transform: translateX(-100%); }
        50% { transform: translateX(85%); }
        100% { transform: translateX(220%); }
      }
      @media (prefers-reduced-motion: reduce) {
        #initial-app-splash .splash-stage,
        #initial-app-splash .splash-card { animation: none; transform: none; }
        #initial-app-splash .splash-bar { animation: none; width: 100%; transform: none; }
      }"""

REACT_SPLASH_CSS = """\
  /* Smooth Boot Splash Logo Entrance & Float */
  @keyframes disha-splash-enter {
    from {
      opacity: 0;
      transform: scale(0.94) translateY(6px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }
  @keyframes disha-splash-float {
    0%, 100% {
      transform: translateY(0px) scale(1);
    }
    50% {
      transform: translateY(-3px) scale(1.015);
    }
  }
  .disha-splash-stage {
    animation: disha-splash-enter 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  .disha-splash-float {
    animation: disha-splash-float 2.8s ease-in-out infinite;
    will-change: transform;
  }

  /* Smooth Indeterminate Boot Splash Progress Bar */
  @keyframes disha-splash-slide {
    0% {
      transform: translateX(-100%);
    }
    50% {
      transform: translateX(85%);
    }
    100% {
      transform: translateX(220%);
    }
  }
  .disha-splash-bar {
    width: 45%;
    background: linear-gradient(90deg, #7045D8 0%, #A78BFA 100%);
    animation: disha-splash-slide 1.25s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    will-change: transform;
  }

  @media (prefers-reduced-motion: reduce) {
    .disha-splash-stage,
    .disha-splash-float {
      animation: none;
      transform: none;
    }
    .disha-splash-bar {
      animation: none;
      width: 100%;
      transform: none;
    }
  }"""


def replace_between_markers(path, start_marker, end_marker, content):
    text = path.read_text(encoding="utf-8")
    start = text.index(start_marker) + len(start_marker)
    end = text.index(end_marker, start)
    new_text = text[:start] + "\n" + content.rstrip("\n") + "\n" + text[end:]
    if new_text != text:
        path.write_text(new_text, encoding="utf-8")
        print(f"splash css updated: {path.relative_to(ROOT)}")
    else:
        print(f"splash css unchanged: {path.relative_to(ROOT)}")


def write_splash_css_files() -> None:
    # Markers are short CSS comments (valid inside <style> in index.html too).
    # replace_between_markers keeps everything up to the full start marker and
    # from the full end marker, so the marker lines themselves stay intact.
    replace_between_markers(
        ROOT / "index.html",
        "/* SPLASH_CSS:START */",
        "/* SPLASH_CSS:END */",
        HTML_SPLASH_CSS,
    )
    replace_between_markers(
        ROOT / "src" / "index.css",
        "/* SPLASH_CSS:START */",
        "/* SPLASH_CSS:END */",
        REACT_SPLASH_CSS,
    )


def main() -> None:
    write_splash_css_files()
    logo = make_transparent_wordmark(Image.open(SOURCE_LOGO))
    png_path = ROOT / "public" / "brand-logo-transparent.png"
    webp_path = ROOT / "public" / "brand-logo-transparent.webp"
    logo.save(png_path, optimize=True)
    try:
        logo.save(webp_path, quality=84, method=6)
        webp_note = f"{webp_path.stat().st_size // 1024} KB"
    except Exception:
        # Pillow builds without WebP: fall back to the cwebp binary if present.
        import shutil
        import subprocess

        cwebp = shutil.which("cwebp")
        if cwebp:
            subprocess.run(
                [cwebp, "-q", "84", "-alpha_q", "90",
                 str(png_path), "-o", str(webp_path)],
                check=True, capture_output=True,
            )
            webp_note = f"{webp_path.stat().st_size // 1024} KB (cwebp)"
        else:
            webp_note = "WebP skipped (no Pillow WebP, no cwebp)"
    print(f"transparent logo: {logo.size} -> {png_path.name} "
          f"({png_path.stat().st_size // 1024} KB), webp: {webp_note}")

    res_dir = ROOT / "android" / "app" / "src" / "main" / "res"
    splash_files = sorted(res_dir.glob("drawable*/splash.png"))
    if not splash_files:
        raise RuntimeError("No existing splash.png densities found to reuse sizes from")

    for splash_path in splash_files:
        w, h = Image.open(splash_path).size
        render_splash_canvas(w, h, logo).convert("RGB").save(splash_path, optimize=True)
        print(f"splash: {splash_path.parent.name}/splash.png {w}x{h}")

    # P1: iOS PWA launch images (apple-touch-startup-image) + narrow manifest
    # screenshot. Same unified design, sized per device class.
    # (pixel_w, pixel_h, css_device_width, css_device_height, dpr)
    apple_sizes = [
        (1290, 2796, 430, 932, 3),
        (1179, 2556, 393, 852, 3),
        (1170, 2532, 390, 844, 3),
        (1125, 2436, 375, 812, 3),
        (1242, 2688, 414, 896, 3),
        (750, 1334, 375, 667, 2),
        (2048, 2732, 1024, 1366, 2),
        (1668, 2420, 834, 1210, 2),
        (1536, 2048, 768, 1024, 2),
    ]
    for pw, ph, dw, dh, dpr in apple_sizes:
        out_path = ROOT / "public" / f"apple-touch-startup-{pw}x{ph}.png"
        render_splash_canvas(pw, ph, logo).convert("RGB").save(out_path, optimize=True)
        print(f"apple startup: {out_path.name} "
              f"media=(device-width: {dw}px) and (device-height: {dh}px) "
              f"and (-webkit-device-pixel-ratio: {dpr}) "
              f"({out_path.stat().st_size // 1024} KB)")

    shot_path = ROOT / "public" / "splash-screenshot-narrow.png"
    render_splash_canvas(750, 1334, logo).convert("RGB").save(shot_path, optimize=True)
    print(f"narrow screenshot: {shot_path.name} ({shot_path.stat().st_size // 1024} KB)")


def render_splash_canvas(w, h, logo):
    """Unified splash canvas: #130E26 bg + centered white card + wordmark."""
    from PIL import ImageDraw

    canvas = Image.new("RGBA", (w, h), SPLASH_BG + (255,))
    logo_w = int(min(w, h) * 0.52)
    logo_h = max(1, round(logo_w * logo.size[1] / logo.size[0]))
    pad_x = round(logo_w * 0.10)
    pad_y = round(logo_h * 0.16)
    card_w, card_h = logo_w + pad_x * 2, logo_h + pad_y * 2

    # Card layer at 2x for smooth rounded corners, then downscale.
    ss = 2
    card = Image.new("RGBA", (card_w * ss, card_h * ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(card)
    radius = int(min(card_w, card_h) * 0.16) * ss
    draw.rounded_rectangle(
        [0, 0, card_w * ss - 1, card_h * ss - 1],
        radius=radius, fill=CARD_BG + (255,),
    )
    logo_big = logo.resize((logo_w * ss, logo_h * ss), Image.LANCZOS)
    card.paste(logo_big, (pad_x * ss, pad_y * ss), logo_big)
    card = card.resize((card_w, card_h), Image.LANCZOS)

    canvas.alpha_composite(card, ((w - card_w) // 2, (h - card_h) // 2))
    return canvas


if __name__ == "__main__":
    main()
