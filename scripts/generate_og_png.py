#!/usr/bin/env python3
"""Generate public/images/og-default.png (1200x630) for Open Graph."""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "images" / "og-default.png"
W, H = 1200, 630


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def gradient_bg() -> Image.Image:
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        for x in range(W):
            t = (x / W * 0.55) + (y / H * 0.45)
            r = lerp(26, 11, t)
            g = lerp(46, 18, t)
            b = lerp(5, 32, t)
            px[x, y] = (r, g, b)
    return img


def main() -> None:
    img = gradient_bg()
    draw = ImageDraw.Draw(img)

    # accent bar
    draw.rectangle((0, 0, 8, H), fill=(132, 204, 22))

    # glow
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    gdraw.ellipse((760, -40, 1240, 440), fill=(132, 204, 22, 48))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    draw = ImageDraw.Draw(img)

    try:
        title_font = ImageFont.truetype("arial.ttf", 52)
        brand_font = ImageFont.truetype("arialbd.ttf", 34)
        sub_font = ImageFont.truetype("arial.ttf", 30)
        url_font = ImageFont.truetype("arial.ttf", 22)
    except OSError:
        title_font = ImageFont.load_default()
        brand_font = title_font
        sub_font = title_font
        url_font = title_font

    draw.text((72, 96), "WORLDCASHBOX", fill=(217, 249, 157), font=brand_font)
    draw.rectangle((72, 148, 212, 152), fill=(101, 163, 13))
    draw.text((72, 220), "Разработка, CRM и автоматизация", fill=(248, 250, 252), font=title_font)
    draw.text((72, 300), "Сайты, боты, интеграции и внедрение CRM по России", fill=(203, 213, 225), font=sub_font)
    draw.text((72, 560), "digital.worldcashbox.ru", fill=(148, 163, 184), font=url_font)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, format="PNG", optimize=True)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
