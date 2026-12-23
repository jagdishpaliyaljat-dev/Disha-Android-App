#!/usr/bin/env python3
"""
render_high_level_feature_graphic.py
Generates a Studio-Grade, Ultra High-Quality Google Play Store Feature Graphic (1024x500).
Aesthetic: Dark Modern EdTech Pro (Apple/Linear inspired)
- Seamless 3D Glassmorphism layers
- Real brand logo integration with ambient backlighting
- 3D Mockup Cards with glowing borders and subtle drop-shadows
- Micro-typography with sharp readability
"""

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUTPUT_DIR = Path("/data/user/0/ai.antigem/files/home/projects/Disha-/playstore-release")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_PATH = OUTPUT_DIR / "feature_graphic_high_level_1024x500.png"

W, H = 1024, 500

# 1. Base Dark Luxury Gradient Background
base = Image.new("RGBA", (W, H), (8, 12, 22, 255))
draw = ImageDraw.Draw(base)

# Create multi-stop smooth linear gradient across canvas
for y in range(H):
    ratio = y / H
    r = int(7 + ratio * 8)
    g = int(10 + ratio * 6)
    b = int(22 + ratio * 18)
    draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

# 2. Ambient Lighting Layers (Neon Aurora Glows)
aurora = Image.new("RGBA", (W, H), (0, 0, 0, 0))
aurora_draw = ImageDraw.Draw(aurora)

# Violet/Purple Glow on top-left (#7045D8)
for radius in range(360, 40, -15):
    alpha = int(45 * (1 - radius / 360))
    aurora_draw.ellipse([140 - radius, 100 - radius, 140 + radius, 100 + radius], fill=(112, 69, 216, alpha))

# Cyan/Blue Glow in center-bottom (#0284C7)
for radius in range(300, 40, -15):
    alpha = int(35 * (1 - radius / 300))
    aurora_draw.ellipse([540 - radius, 480 - radius, 540 + radius, 480 + radius], fill=(2, 132, 199, alpha))

# Vibrant Golden Amber Glow behind the phone mockup on right (#F59E0B)
for radius in range(380, 50, -15):
    alpha = int(55 * (1 - radius / 380))
    aurora_draw.ellipse([820 - radius, 250 - radius, 820 + radius, 250 + radius], fill=(245, 158, 11, alpha))

# Subtle grid pattern
grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
grid_draw = ImageDraw.Draw(grid)
for x in range(0, W, 28):
    grid_draw.line([(x, 0), (x, H)], fill=(255, 255, 255, 8), width=1)
for y in range(0, H, 28):
    grid_draw.line([(0, y), (W, y)], fill=(255, 255, 255, 8), width=1)

base = Image.alpha_composite(base, aurora)
base = Image.alpha_composite(base, grid)
draw = ImageDraw.Draw(base)

# Fonts
deva_bold = "/system/fonts/NotoSansDevanagari-VF.ttf"
sans_bold = "/data/user/0/ai.antigem/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf"
sans_reg = "/data/user/0/ai.antigem/files/usr/share/fonts/TTF/DejaVuSans.ttf"

f_hero = ImageFont.truetype(deva_bold, 54)
f_brand_eng = ImageFont.truetype(sans_bold, 40)
f_tag = ImageFont.truetype(sans_bold, 13)
f_sub = ImageFont.truetype(deva_bold, 22)
f_badge = ImageFont.truetype(sans_bold, 14)
f_card_h = ImageFont.truetype(sans_bold, 17)
f_card_p = ImageFont.truetype(deva_bold, 15)
f_small = ImageFont.truetype(sans_bold, 12)

# 3. Insert Brand Logo Icon with Glow
logo_path = Path("/data/user/0/ai.antigem/files/home/projects/Disha-/public/brand-logo.png")
if logo_path.exists():
    try:
        logo_img = Image.open(logo_path).convert("RGBA")
        logo_img = logo_img.resize((64, 64), Image.Resampling.LANCZOS)
        
        # Soft logo glow backdrop
        logo_bg = Image.new("RGBA", (84, 84), (0, 0, 0, 0))
        logo_bg_draw = ImageDraw.Draw(logo_bg)
        logo_bg_draw.rounded_rectangle([0, 0, 84, 84], radius=24, fill=(112, 69, 216, 70), outline=(245, 158, 11, 180), width=2)
        base.paste(logo_bg, (54, 42), logo_bg)
        base.paste(logo_img, (64, 52), logo_img)
    except Exception:
        pass

# Top Pill: Official Badge
draw.rounded_rectangle([150, 52, 450, 92], radius=20, fill=(245, 158, 11, 35), outline=(245, 158, 11, 160), width=1)
draw.ellipse([168, 68, 178, 78], fill=(239, 68, 68, 255)) # Glowing red status dot
draw.text((190, 62), "RAJASTHAN NO.1 PYQ PLATFORM", font=f_tag, fill=(253, 224, 71, 255))

# Brand Title
draw.text((60, 135), "DISHA PYQ", font=f_brand_eng, fill=(255, 255, 255, 255))
draw.text((310, 128), "दिशा 20-20", font=f_hero, fill=(245, 158, 11, 255))

# Main Value Headline
draw.text((60, 204), "16,004 प्रामाणिक पूर्व वर्ष प्रश्न बैंक", font=f_sub, fill=(248, 250, 252, 255))
draw.text((60, 238), "Exam, Subject, Chapter & Topic-wise Deep Filtration", font=f_tag, fill=(148, 163, 184, 255))

# 3 Luxury Glass Badges on Left
badges = [
    ("✓ RPSC 5th Option 'E' Simulator", (56, 189, 248), (14, 165, 233)),
    ("✓ 100% Zero-Data Offline Vault", (52, 211, 153), (16, 185, 129)),
    ("✓ Spaced Repetition Memory AI", (192, 132, 252), (147, 51, 234)),
]

by = 286
for text, col_text, col_glow in badges:
    draw.rounded_rectangle([60, by, 480, by + 40], radius=14, fill=(15, 23, 42, 180), outline=(col_glow[0], col_glow[1], col_glow[2], 90), width=1)
    # Colored left indicator bar
    draw.rounded_rectangle([60, by, 66, by + 40], radius=4, fill=(col_glow[0], col_glow[1], col_glow[2], 255))
    draw.text((82, by + 10), text, font=f_badge, fill=(col_text[0], col_text[1], col_text[2], 255))
    by += 48

# Exams Coverage Bar
draw.text((60, 436), "COVERING: RPSC RAS • REET • POLICE CONSTABLE • PATWAR • CET", font=f_small, fill=(100, 116, 139, 255))

# 4. Right Side: Multi-Layered Angled 3D Device Showcase
# Background Floating Metric Card (Angled behind)
mc_x, mc_y = 560, 45
draw.rounded_rectangle([mc_x, mc_y, mc_x + 280, mc_y + 110], radius=20, fill=(15, 23, 42, 190), outline=(59, 130, 246, 80), width=1)
draw.text((mc_x + 20, mc_y + 18), "ACTIVE QUESTIONS VAULT", font=f_small, fill=(148, 163, 184, 255))
draw.text((mc_x + 20, mc_y + 40), "20,480+ PYQs", font=f_brand_eng, fill=(56, 189, 248, 255))
draw.text((mc_x + 20, mc_y + 82), "★ 100% Official RPSC & RSSB Keys", font=f_small, fill=(52, 211, 153, 255))

# Main Hero Device Card (Front Glassmorphism)
fx, fy = 600, 95
fw, fh = 370, 365

# Outer Glow & Glass Card
draw.rounded_rectangle([fx, fy, fx + fw, fy + fh], radius=28, fill=(11, 17, 33, 240), outline=(245, 158, 11, 140), width=2)

# Inside Header: Live Exam Status Bar
draw.rounded_rectangle([fx + 18, fy + 18, fx + fw - 18, fy + 68], radius=16, fill=(21, 29, 50, 255), outline=(255, 255, 255, 25), width=1)
draw.text((fx + 34, fy + 30), "RPSC OMR SIMULATOR", font=f_card_h, fill=(248, 250, 252, 255))
draw.rounded_rectangle([fx + fw - 100, fy + 26, fx + fw - 28, fy + 60], radius=10, fill=(245, 158, 11, 40), outline=(245, 158, 11, 180), width=1)
draw.text((fx + fw - 92, fy + 35), "5th OPTION", font=f_small, fill=(252, 211, 77, 255))

# Question Box
qy = fy + 82
draw.rounded_rectangle([fx + 18, qy, fx + fw - 18, qy + 95], radius=16, fill=(255, 255, 255, 10), outline=(255, 255, 255, 30), width=1)
draw.text((fx + 30, qy + 14), "Q. राजस्थान का राज्य पुष्प कौन-सा है?", font=f_card_p, fill=(255, 255, 255, 255))
draw.text((fx + 30, qy + 44), "RPSC RAS Pre Exam Official Question", font=f_small, fill=(148, 163, 184, 255))
draw.text((fx + 30, qy + 66), "Category: Rajasthan Geography & Flora", font=f_small, fill=(56, 189, 248, 255))

# 5 Realistic OMR Ink Bubbles
omr_y = qy + 112
draw.text((fx + 30, omr_y), "OMR RESPONSE SHEET:", font=f_small, fill=(148, 163, 184, 255))

bubbles = [
    ("A", False, (255, 255, 255)),
    ("B", True, (16, 185, 129)),  # Rohida (Selected Correct)
    ("C", False, (255, 255, 255)),
    ("D", False, (255, 255, 255)),
    ("E", False, (245, 158, 11)), # 5th Option
]

bx = fx + 30
by = omr_y + 22
for char, selected, color in bubbles:
    if selected:
        draw.ellipse([bx, by, bx + 36, by + 36], fill=(16, 185, 129, 255), outline=(255, 255, 255, 255), width=2)
        draw.text((bx + 12, by + 8), char, font=f_card_h, fill=(255, 255, 255, 255))
    elif char == "E":
        draw.ellipse([bx, by, bx + 36, by + 36], fill=(245, 158, 11, 40), outline=(245, 158, 11, 220), width=1)
        draw.text((bx + 13, by + 8), char, font=f_card_h, fill=(252, 211, 77, 255))
    else:
        draw.ellipse([bx, by, bx + 36, by + 36], fill=(255, 255, 255, 18), outline=(255, 255, 255, 60), width=1)
        draw.text((bx + 12, by + 8), char, font=f_card_h, fill=(203, 213, 225, 255))
    bx += 58

# Bottom Solution Strip
sy = by + 56
draw.rounded_rectangle([fx + 18, sy, fx + fw - 18, sy + 48], radius=14, fill=(16, 185, 129, 30), outline=(16, 185, 129, 140), width=1)
draw.text((fx + 32, sy + 14), "✓ रोहिड़ा (Tecomella undulata) • 100% सही उत्तर", font=f_card_p, fill=(52, 211, 153, 255))

# Save Final Studio Grade Graphic
final_img = base.convert("RGB")
final_img.save(OUT_PATH, "PNG", optimize=True)
print(f"🎉 Studio-Grade Feature Graphic generated at:\n{OUT_PATH.resolve()}")
