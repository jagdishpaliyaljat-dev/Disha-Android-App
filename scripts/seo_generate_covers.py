#!/usr/bin/env python3
"""Generate DishaPYQ branded 1200x675 covers for the SEO gap articles.

Style matches the existing seo/articles/images covers: purple-blue gradient,
faint grid, rounded DishaPYQ badge, bold white headline, yellow subtitle.
Latin text uses DroidSans-Bold, Devanagari uses NotoSansDevanagari VF.
"""

from PIL import Image, ImageDraw, ImageFont
import os

W, H = 1200, 675
OUT = "public/images/news"
LATIN = "/system/fonts/DroidSans-Bold.ttf"
DEVA = "/system/fonts/NotoSansDevanagari-VF.ttf"

COVERS = [
    ("20-ras-previous-year-papers.jpg",
     ["RAS PYQ", "Papers 2013–2026"], "हिंदी में प्रश्न, उत्तर कुंजी सहित"),
    ("21-reet-level-1-pyq.jpg",
     ["REET Level 1", "PYQ Papers"], "हिंदी में पेपर, नि:शुल्क अभ्यास"),
    ("22-reet-level-2-pyq.jpg",
     ["REET Level 2", "PYQ Papers"], "हिंदी में पेपर, नि:शुल्क अभ्यास"),
    ("23-cet-previous-year-paper.jpg",
     ["CET PYQ", "PDF Practice"], "हिंदी में डाउनलोड व अभ्यास"),
    ("24-rssb-vdo-previous-year-papers.jpg",
     ["RSSB VDO", "PYQ Papers"], "हिंदी में पेपर, उत्तर कुंजी सहित"),
    ("25-rpsc-5th-option-e-omr.jpg",
     ["5th Option (E)", "OMR Mock Test"], "हिंदी में मॉक टेस्ट, आरएएस"),
    ("26-ten-hours-study-plan.jpg",
     ["10 Hours", "Study Plan"], "रोज़ की दिनचर्या, फोकस तकनीक"),
    ("27-cet-2026-exam-date.jpg",
     ["CET 2026", "Exam Date"], "सिलेबस और एडमिट कार्ड जानकारी"),
    ("28-about-disha-20-20.jpg",
     ["About", "Disha 20-20"], "किताब और ऐप का परिचय"),
]


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient():
    top = (76, 29, 149)      # #4C1D95
    bottom = (30, 27, 75)    # #1E1B4B
    im = Image.new("RGB", (W, H))
    px = im.load()
    for y in range(H):
        t = y / (H - 1)
        row = lerp(top, bottom, t)
        for x in range(W):
            # diagonal shift towards indigo on the right
            t2 = min(1.0, max(0.0, (x / W) * 0.45 + t * 0.55))
            px[x, y] = lerp(row, (49, 46, 129), t2 * 0.55)
    return im


def draw_grid(d):
    step = 120
    for x in range(0, W, step):
        d.line([(x, 0), (x, H)], fill=(255, 255, 255, 18), width=1)
    for y in range(0, H, step):
        d.line([(0, y), (W, y)], fill=(255, 255, 255, 18), width=1)


def rounded_badge(d, x, y, text, font):
    pad_x, pad_y = 26, 14
    tw = d.textlength(text, font=font)
    th = font.size
    box = [x, y, x + tw + pad_x * 2, y + th + pad_y * 2]
    d.rounded_rectangle(box, radius=(box[3] - box[1]) // 2,
                        outline=(103, 232, 249, 235), width=3)
    d.text((x + pad_x, y + pad_y - 4), text, font=font, fill=(255, 255, 255))


def fit(text, max_w, start, minimum, path, variation=None):
    size = start
    while size >= minimum:
        f = ImageFont.truetype(path, size)
        if variation:
            try:
                f.set_variation_by_axes([variation])
            except Exception:
                pass
        if ImageDraw.Draw(Image.new("RGB", (10, 10))).textlength(text, font=f) <= max_w:
            return f
        size -= 2
    return ImageFont.truetype(path, minimum)


def decorations(im):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # soft book block
    book = Image.new("RGBA", (260, 200), (0, 0, 0, 0))
    bd = ImageDraw.Draw(book)
    bd.rounded_rectangle([8, 8, 250, 190], radius=18, fill=(24, 20, 55, 245),
                         outline=(167, 139, 250, 220), width=3)
    bd.rounded_rectangle([34, 42, 132, 78], radius=10, fill=(196, 181, 253, 235))
    for i, y in enumerate((100, 130, 160)):
        bd.rounded_rectangle([34, y, 150 - i * 14, y + 14], radius=7,
                             fill=(129, 140, 248, 210))
    book = book.rotate(-8, expand=True, resample=Image.BICUBIC)
    layer.alpha_composite(book, (830, 360))

    # phone block
    phone = Image.new("RGBA", (190, 330), (0, 0, 0, 0))
    pd = ImageDraw.Draw(phone)
    pd.rounded_rectangle([4, 4, 186, 326], radius=28, fill=(20, 18, 48, 250),
                         outline=(103, 232, 249, 220), width=3)
    pd.rounded_rectangle([16, 26, 174, 296], radius=20, fill=(167, 139, 250, 235))
    pd.ellipse([82, 304, 108, 330], fill=(103, 232, 249, 255))
    phone = phone.rotate(10, expand=True, resample=Image.BICUBIC)
    layer.alpha_composite(phone, (1000, 300))

    # bottom accent
    d.rectangle([0, H - 8, W, H], fill=(245, 183, 49, 255))
    im.alpha_composite(layer)


def make(name, lines, subtitle):
    im = gradient().convert("RGBA")
    d = ImageDraw.Draw(im)
    draw_grid(d)

    badge_font = ImageFont.truetype(LATIN, 30)
    rounded_badge(d, 62, 52, "DishaPYQ.online", badge_font)

    y = 165
    for line in lines:
        f = fit(line, 700, 96, 52, LATIN)
        d.text((62, y), line, font=f, fill=(255, 255, 255))
        y += f.size + 18

    sub_font = fit(subtitle, 640, 46, 30, DEVA, variation=600)
    d.text((64, y + 12), subtitle, font=sub_font, fill=(252, 211, 77))

    foot = ImageFont.truetype(LATIN, 26)
    d.text((62, H - 58), "dishapyq.online", font=foot, fill=(226, 232, 240))

    decorations(im)
    im.convert("RGB").save(os.path.join(OUT, name), "JPEG", quality=86,
                           optimize=True, progressive=True)
    print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, lines, sub in COVERS:
        make(name, lines, sub)
