#!/usr/bin/env python3
"""
Generate Google Play Store Feature Graphic (1024 x 500 px) for Disha PYQ.
Follows Google Play official guidelines:
- Dimensions: 1024 x 500 px
- Format: PNG / JPEG (max 15MB)
- High contrast, dark-mode modern SaaS aesthetic
- Prominent branding, key value proposition, and visual elements
"""

import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUTPUT_DIR = Path("/data/user/0/ai.antigem/files/home/projects/Disha-/playstore-release")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_PATH = OUTPUT_DIR / "feature_graphic_1024x500.png"

WIDTH, HEIGHT = 1024, 500

# Create base canvas with deep midnight indigo gradient
img = Image.new("RGBA", (WIDTH, HEIGHT), (11, 15, 29, 255))
draw = ImageDraw.Draw(img)

# 1. Subtle radial gradient glow in background
for r in range(260, 0, -10):
    alpha = int(35 * (1 - r / 260))
    glow_color = (112, 69, 216, alpha) # #7045D8
    draw.ellipse([80 - r, 120 - r, 80 + r, 120 + r], fill=glow_color)

for r in range(320, 0, -15):
    alpha = int(40 * (1 - r / 320))
    glow_color = (245, 158, 11, alpha) # Gold #F59E0B
    draw.ellipse([880 - r, 380 - r, 880 + r, 380 + r], fill=glow_color)

# 2. Tech blueprint grid overlay (subtle)
grid_color = (255, 255, 255, 10)
for x in range(0, WIDTH, 32):
    draw.line([(x, 0), (x, HEIGHT)], fill=grid_color, width=1)
for y in range(0, HEIGHT, 32):
    draw.line([(0, y), (WIDTH, y)], fill=grid_color, width=1)

# Fonts
deva_bold = "/system/fonts/NotoSansDevanagari-VF.ttf"
sans_bold = "/data/user/0/ai.antigem/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf"
sans_reg = "/data/user/0/ai.antigem/files/usr/share/fonts/TTF/DejaVuSans.ttf"

font_title = ImageFont.truetype(deva_bold, 50)
font_brand = ImageFont.truetype(sans_bold, 36)
font_subtitle = ImageFont.truetype(deva_bold, 24)
font_pill = ImageFont.truetype(sans_bold, 13)
font_pill_deva = ImageFont.truetype(deva_bold, 16)
font_card_head = ImageFont.truetype(sans_bold, 16)
font_card_sub = ImageFont.truetype(deva_bold, 14)

# 3. Left Side: Brand & Value Proposition
# Pill: RAJASTHAN EXAM REVOLUTION
draw.rounded_rectangle([60, 48, 380, 84], radius=18, fill=(245, 158, 11, 40), outline=(245, 158, 11, 180), width=1)
draw.ellipse([78, 62, 86, 70], fill=(239, 68, 68, 255)) # Red live dot
draw.text((96, 56), "RAJASTHAN NO.1 PYQ VAULT", font=font_pill, fill=(252, 211, 77, 255))

# Brand Title
draw.text((60, 100), "DISHA PYQ", font=font_brand, fill=(255, 255, 255, 255))
draw.text((60, 150), "दिशा 20-20 PYQ बैंक", font=font_title, fill=(245, 158, 11, 255))

# Subheading & Hook
draw.text((60, 222), "16,004 पुराने सवाल • 100% सटीक व्याख्या", font=font_subtitle, fill=(241, 245, 249, 255))
draw.text((60, 260), "Exam, Subject, Chapter & Topic-wise वर्गीकरण", font=font_subtitle, fill=(148, 163, 184, 255))

# 3 Feature Badges on Left
badges = [
    ("⚡ RPSC 5th Option 'E' Ready", (56, 189, 248, 255), (56, 189, 248, 40)),
    ("🛡️ 100% Offline Vault", (16, 185, 129, 255), (16, 185, 129, 40)),
    ("🎯 Spaced Repetition AI", (168, 85, 247, 255), (168, 85, 247, 40)),
]

bx = 60
by = 320
for text, stroke_color, bg_color in badges:
    bbox = font_pill.getbbox(text)
    w = bbox[2] - bbox[0] + 28
    draw.rounded_rectangle([bx, by, bx + w, by + 36], radius=12, fill=bg_color, outline=stroke_color, width=1)
    draw.text((bx + 14, by + 9), text, font=font_pill, fill=stroke_color)
    bx += w + 14
    if bx > 480:
        bx = 60
        by += 48

# Exams covered tag bar
draw.text((60, 420), "RPSC RAS • Patwari • Police Constable • REET • CET", font=font_pill, fill=(100, 116, 139, 255))

# 4. Right Side: Visual Mockup Showcase (Card Stack representation)
# Mockup Phone Container
rx, ry = 580, 50
rw, rh = 380, 400

# Outer Phone Glass Card
draw.rounded_rectangle([rx, ry, rx + rw, ry + rh], radius=28, fill=(15, 23, 42, 230), outline=(59, 130, 246, 120), width=2)

# Inside Phone Header
draw.rounded_rectangle([rx + 20, ry + 20, rx + rw - 20, ry + 70], radius=16, fill=(30, 41, 59, 255))
draw.text((rx + 36, ry + 32), "RPSC OMR SIMULATOR", font=font_card_head, fill=(56, 189, 248, 255))
draw.rounded_rectangle([rx + rw - 110, ry + 28, rx + rw - 32, ry + 62], radius=10, fill=(239, 68, 68, 40), outline=(239, 68, 68, 160), width=1)
draw.text((rx + rw - 100, ry + 37), "LIVE TEST", font=font_pill, fill=(248, 113, 113, 255))

# Question Box inside mockup
q_y = ry + 86
draw.rounded_rectangle([rx + 20, q_y, rx + rw - 20, q_y + 110], radius=16, fill=(255, 255, 255, 8), outline=(255, 255, 255, 20), width=1)
draw.text((rx + 34, q_y + 16), "Q. राजस्थान का पहला राष्ट्रीय उद्यान कौन-सा है?", font=font_card_sub, fill=(255, 255, 255, 255))
draw.text((rx + 34, q_y + 46), "• RPSC RAS Pre Exam Official Question", font=font_pill, fill=(148, 163, 184, 255))

# OMR 5 Bubbles Preview inside Mockup
omr_y = q_y + 130
draw.text((rx + 34, omr_y), "OMR ANSWER OPTIONS:", font=font_pill, fill=(148, 163, 184, 255))

options = [
    ("A", False),
    ("B", True), # Correct selected
    ("C", False),
    ("D", False),
    ("E", False) # 5th option
]

ox = rx + 34
oy = omr_y + 24
for letter, is_selected in options:
    if is_selected:
        draw.ellipse([ox, oy, ox + 38, oy + 38], fill=(16, 185, 129, 255), outline=(255, 255, 255, 255), width=2)
        draw.text((ox + 13, oy + 9), letter, font=font_card_head, fill=(255, 255, 255, 255))
    elif letter == "E":
        draw.ellipse([ox, oy, ox + 38, oy + 38], fill=(245, 158, 11, 40), outline=(245, 158, 11, 200), width=1)
        draw.text((ox + 14, oy + 10), letter, font=font_card_head, fill=(252, 211, 77, 255))
    else:
        draw.ellipse([ox, oy, ox + 38, oy + 38], fill=(255, 255, 255, 15), outline=(255, 255, 255, 60), width=1)
        draw.text((ox + 14, oy + 10), letter, font=font_card_head, fill=(203, 213, 225, 255))
    ox += 62

# Accuracy Pill
draw.rounded_rectangle([rx + 20, oy + 60, rx + rw - 20, oy + 106], radius=14, fill=(16, 185, 129, 25), outline=(16, 185, 129, 120), width=1)
draw.text((rx + 36, oy + 72), "✓ 100% Verified Answer & Detailed Solution", font=font_pill_deva, fill=(52, 211, 153, 255))

# Save image
img = img.convert("RGB")
img.save(OUT_PATH, "PNG", optimize=True)
print(f"✅ Generated Google Play Store Feature Graphic at: {OUT_PATH}")
print(f"Dimensions: {WIDTH}x{HEIGHT}px (Google Play Required Standard)")
