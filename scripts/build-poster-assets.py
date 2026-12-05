"""Pack v1.12.0 「构成宣言」assets into src/assets/skins/poster/.

Two sources, following README §Step 1 — with this pack the usual split is
reversed: the skin's language is *graphic symbols*, which SD draws badly, so
only the three pieces that need photographic/print texture come from SD
(127.0.0.1:7860, anything-v5) into artifacts/poster-raw/, and everything else
— shapes, slogans, diagonals, plates — is drawn here with Pillow.

  SD        : hero_hall (poster ground) · bg_main (game ground) · fig_char
  Pillow    : bg_mtn · bg_forest · fig_hero · deco · fx_ink · fx_moon · fx_seal

fig_char breaks the series' standing-pose rule on purpose: an *active
three-quarter walking figure* striding to the side (Rodchenko's "man in
motion"), rendered as a high-contrast stencil so the face stays graphic.

Run:  python scripts/build-poster-assets.py          # SD + procedural + pack
      python scripts/build-poster-assets.py --no-sd  # uses raw cache only
"""

from __future__ import annotations

import base64
import io
import json
import math
import sys
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "artifacts" / "poster-raw"
OUT = ROOT / "src" / "assets" / "skins" / "poster"

SD_URL = "http://127.0.0.1:7860/sdapi/v1/txt2img"

# 三原色 + 炭黑 + 纸白
RED = (226, 49, 39)      # #E23127 正红
BLUE = (31, 79, 216)     # #1F4FD8 钴蓝
YELLOW = (245, 197, 24)  # #F5C518 铬黄
BLACK = (23, 23, 26)     # #17171A 炭黑
PAPER = (244, 241, 234)  # #F4F1EA 纸白

NEG = (
    "text, watermark, logo, signature, username, blurry, low quality, "
    "deformed, duplicate, extra limbs, photorealistic skin"
)

# name -> (prompt, width, height, seed)
# v1.12.0 终稿：**无 SD 图**。人物立绘经四次返工（放射线/尖刺纹理/灰黑混沌，
# anything-v5 遇风格化词必然往整幅填黑）后按用户决定整体移除；
# 纸底已改为程序化 make_paper——本包全部 8 张素材由 Pillow 程序化生成。
SD_JOBS: dict[str, tuple[str, int, int, int]] = {}
SD_NEG_EXTRA = ""


def cover(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    tw, th = size
    sw, sh = image.size
    scale = max(tw / sw, th / sh)
    resized = image.resize((max(tw, round(sw * scale)), max(th, round(sh * scale))), Image.LANCZOS)
    left = (resized.width - tw) // 2
    top = (resized.height - th) // 2
    return resized.crop((left, top, left + tw, top + th))


def save(image: Image.Image, name: str, quality: int = 88) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    image.save(path, "WEBP", quality=quality, method=6)
    print(f"  {name}.webp  {image.size[0]}x{image.size[1]}  {path.stat().st_size // 1024} KB")


def new(size: tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


# ──────────────────────────────────────────────────────────────
# 1. SD generation (cached in artifacts/poster-raw/)
# ──────────────────────────────────────────────────────────────
def sd_txt2img(prompt: str, width: int, height: int, seed: int) -> Image.Image:
    body = json.dumps({
        "prompt": prompt,
        "negative_prompt": f"{NEG}, {SD_NEG_EXTRA}",
        "steps": 26,
        "width": width,
        "height": height,
        "cfg_scale": 7,
        "sampler_name": "DPM++ 2M Karras",
        "seed": seed,
        "model": "sd1.5_anything-v5",
    }).encode("utf-8")
    req = urllib.request.Request(
        SD_URL, data=body, headers={"Content-Type": "application/json"}, method="POST"
    )
    with urllib.request.urlopen(req, timeout=600) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    return Image.open(io.BytesIO(base64.b64decode(payload["images"][0])))


def run_sd(skip: bool) -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    print("sd:")
    for name, (prompt, w, h, seed) in SD_JOBS.items():
        cache = RAW / f"{name}.png"
        if cache.exists():
            print(f"  {name}.png  cached")
            continue
        if skip:
            print(f"  {name}.png  MISSING (skip mode)")
            continue
        print(f"  {name}.png  generating {w}x{h} ...", flush=True)
        image = sd_txt2img(prompt, w, h, seed)
        image.save(cache)
        print(f"  {name}.png  done {image.size}")


# ──────────────────────────────────────────────────────────────
# 2. Post-process SD art → WebP
# ──────────────────────────────────────────────────────────────
def cutout(image: Image.Image) -> Image.Image:
    """抠人物（已随人物层移除，保留函数以备复用）。"""
    from rembg import remove

    removed = remove(image.convert("RGBA"))
    bbox = removed.getbbox()
    if bbox is None:
        raise RuntimeError("rembg 输出全透明：抠图失败")
    return removed.crop(bbox)


def halftone_overlay(size: tuple[int, int], spacing: int = 7) -> Image.Image:
    """规整 45° 网点阵列：奇偶行错位半格，无需坐标旋转（第一版的旋转变换
    写错，网点被拉成放射线，整张立绘报废——简单规律图形用错位行就够了）。"""
    w, h = size
    layer = new((w, h))
    d = ImageDraw.Draw(layer)
    r = 1.3
    for row, y in enumerate(range(0, h + spacing, spacing)):
        offset = spacing // 2 if row % 2 else 0
        for x in range(-spacing, w + spacing, spacing):
            cx = x + offset
            d.ellipse((cx - r, y - r, cx + r, y + r), fill=(0, 0, 0, 110))
    return layer


def make_paper(size: tuple[int, int], tone: int = 246) -> Image.Image:
    """程序化招贴纸底：素纸 + 细网点 + 滚墨不匀 + 四角轻微红蓝色偏。

    SD 画"空白无图案"必然放飞（第一版画出满屏斜粗条纹），纸纹这种
    可控的规则质感交给 Pillow。
    """
    w, h = size
    import numpy as np

    rng = np.random.default_rng(7)
    base = np.full((h, w), float(tone), dtype=np.float64)
    # 低频滚墨不匀：大块软斑
    coarse = rng.normal(0, 1, (max(2, h // 90), max(2, w // 90)))
    coarse_img = Image.fromarray(
        np.clip(coarse * 40 + 128, 0, 255).astype("uint8")).resize((w, h), Image.BICUBIC)
    base += (np.asarray(coarse_img, dtype=np.float64) - 128) * 0.16
    # 纸纤维细噪
    base += rng.normal(0, 3.4, (h, w))
    base = np.clip(base, 225, 252)
    rgb = np.stack([base, base * 0.997, base * 0.986], axis=-1)  # 微暖纸
    paper = Image.fromarray(np.clip(rgb, 0, 255).astype("uint8"), "RGB").convert("RGBA")

    d = ImageDraw.Draw(paper, "RGBA")
    # 60° 细网点，压极低透明度
    sp = 6
    for row, y in enumerate(range(0, h + sp, sp)):
        off = sp // 2 if row % 2 else 0
        for x in range(-sp, w + sp, sp):
            d.ellipse((x + off - 1, y - 1, x + off + 1, y + 1), fill=(23, 23, 26, 16))
    # 四角红蓝色偏（riso 套印不匀）
    for cx, cy, c in ((w * 0.06, h * 0.08, RED), (w * 0.95, h * 0.9, BLUE),
                      (w * 0.9, h * 0.1, YELLOW), (w * 0.1, h * 0.92, RED)):
        glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        rr = int(min(w, h) * 0.34)
        gd.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=c + (26,))
        glow = glow.filter(ImageFilter.GaussianBlur(rr * 0.55))
        paper.alpha_composite(glow)
    return paper.convert("RGB")


def posterize_person(rgba: Image.Image) -> Image.Image:
    """把 SD 人物压成双调印刷剪影（已随人物层移除，保留以备复用）。"""
    gray = rgba.convert("L")
    mask = rgba.getchannel("A")
    lut = [0 if i < 96 else (140 if i < 172 else 255) for i in range(256)]
    hard = gray.point(lut)
    return Image.merge("RGBA", (hard, hard, hard, mask))


def pack_photos() -> None:
    print("photos:")
    # 两张纸底：程序化（SD 画空白必然放飞，第一版满屏斜粗条纹）。
    # quality 62：噪点纸纹图是 WebP 的压分大户，62 肉眼无损、体积降一半以上
    save(cover(make_paper((1480, 832), tone=247), (1536, 864)), "hero_hall", 62)
    save(cover(make_paper((1480, 832), tone=243), (1536, 864)), "bg_main", 62)


# ──────────────────────────────────────────────────────────────
# 3. Procedural graphics (the skin's actual language)
# ──────────────────────────────────────────────────────────────
def make_slogan() -> Image.Image:
    """bg_mtn：超粗标语水印层——空心大字竖排，程序化控制字距与描边。"""
    w, h = 1400, 760
    layer = new((w, h))
    d = ImageDraw.Draw(layer)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 210)
        small = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 64)
    except OSError:
        font = small = ImageFont.load_default()
    # 空心大字：只描边不填（stroke_width 在 PIL ≥ 8 支持）
    for text, xy in (("构成", (40, 40)), ("宣言", (40, 300))):
        d.text(xy, text, font=font, fill=None,
               stroke_width=7, stroke_fill=BLACK + (46,))
    d.text((700, 620), "MANIFESTO  № 05", font=small, fill=None,
           stroke_width=3, stroke_fill=RED + (60,))
    # 右缘竖排标语条
    d.rectangle((1180, 40, 1250, 560), outline=BLACK + (50,), width=8)
    d.text((1300, 40), "R", font=font, fill=None, stroke_width=7, stroke_fill=BLUE + (54,))
    return layer


def make_matrix() -> Image.Image:
    """bg_forest：色块矩阵——红黄蓝矩形按栅格排布，留白即纸。"""
    w, h = 1400, 700
    layer = new((w, h))
    d = ImageDraw.Draw(layer)
    cells = [
        (30, 40, 330, 240, RED + (225,)),
        (360, 40, 560, 150, BLUE + (215,)),
        (590, 40, 900, 330, YELLOW + (210,)),
        (930, 40, 1170, 240, BLUE + (150,)),
        (30, 270, 330, 430, BLUE + (175,)),
        (360, 180, 560, 430, YELLOW + (165,)),
        (590, 360, 810, 620, RED + (195,)),
        (840, 360, 1170, 620, BLUE + (130,)),
        (30, 460, 330, 640, YELLOW + (185,)),
    ]
    for x0, y0, x1, y1, c in cells:
        d.rectangle((x0, y0, x1, y1), fill=c)
    # 粗黑分栏线
    d.rectangle((0, 255, 1400, 267), fill=BLACK + (210,))
    d.rectangle((1195, 0, 1207, 700), fill=BLACK + (190,))
    return layer


def make_shapes() -> Image.Image:
    """fig_hero：几何组——大红圆 + 钻蓝斜条 + 铬黄方 + 十字，全直角/正圆。"""
    size = 900
    layer = new((size, size))
    d = ImageDraw.Draw(layer)
    # 大红圆（偏心，构图主音）
    d.ellipse((120, 90, 640, 610), fill=RED + (230,))
    # 钴蓝斜条（28° 切角方向）
    bar = new((size, size))
    bd = ImageDraw.Draw(bar)
    bd.rectangle((0, 330, size, 470), fill=BLUE + (235,))
    bar = bar.rotate(-28, resample=Image.BICUBIC, expand=False)
    layer.alpha_composite(bar)
    d = ImageDraw.Draw(layer)
    # 铬黄方（右下压角，黑边）
    d.rectangle((560, 560, 830, 830), fill=YELLOW + (240,), outline=BLACK + (255,), width=10)
    # 黑十字（左下平衡点）
    d.rectangle((70, 660, 250, 706), fill=BLACK + (235,))
    d.rectangle((173, 560, 219, 800), fill=BLACK + (235,))
    return layer


def make_diagonals() -> Image.Image:
    """deco：斜线束——-28° 平行细线组，构成主义的速度感。"""
    w, h = 1400, 900
    layer = new((w, h))
    d = ImageDraw.Draw(layer)
    for i in range(9):
        x = 60 + i * 155
        color = (BLACK + (70,)) if i % 3 else (RED + (80,))
        d.line((x, h, x + int(h * 0.53), 0), fill=color, width=6 if i % 3 else 9)
    return layer.rotate(-6, resample=Image.BICUBIC, expand=False)


def make_halftone_fx() -> Image.Image:
    """fx_ink：半调网点爆散——中心密、外圈疏，抽卡与错位层共用。"""
    size = 1024
    layer = new((size, size))
    d = ImageDraw.Draw(layer)
    cx = cy = size / 2
    rng_step = 26
    for gy in range(0, size, rng_step):
        for gx in range(0, size, rng_step):
            dist = math.hypot(gx - cx, gy - cy) / (size / 2)
            if dist >= 1:
                continue
            r = max(1.0, (1 - dist) * 13)
            t = (gx + gy * 7) % 100
            if t < 46:
                c = RED
            elif t < 78:
                c = BLUE
            else:
                c = BLACK
            a = int(210 * (1 - dist) + 26)
            d.ellipse((gx - r, gy - r, gx + r, gy + r), fill=c + (a,))
    return layer


def make_dots_fx() -> Image.Image:
    """fx_moon：圆点阵光——同心圆环状的网点密度渐变（不发光，是「印」出来的光）。"""
    size = 720
    layer = new((size, size))
    d = ImageDraw.Draw(layer)
    cx = cy = size / 2
    ring = 34
    for gy in range(0, size, ring):
        for gx in range(0, size, ring):
            dist = math.hypot(gx - cx, gy - cy) / (size / 2)
            if dist >= 1:
                continue
            wave = 0.5 + 0.5 * math.sin(dist * 9.0)
            r = max(1.2, (1 - dist) * 11 * (0.45 + 0.55 * wave))
            d.ellipse((gx - r, gy - r, gx + r, gy + r), fill=RED + (150,))
    return layer


def make_seal() -> Image.Image:
    """fx_seal：编号红章——红色实心方 + 反白「№」+ 黑色偏移影（套色错位）。"""
    size = 512
    layer = new((size, size))
    d = ImageDraw.Draw(layer)
    # 黑版偏移 8px：misregistration 是这套皮肤的灵魂
    d.rectangle((38, 38, 470, 470), fill=BLACK + (235,))
    d.rectangle((30, 30, 462, 462), fill=RED + (245,))
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 150)
        small = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 54)
    except OSError:
        font = small = ImageFont.load_default()
    d.text((246, 170), "№5", font=font, fill=PAPER + (255,), anchor="mm")
    d.rectangle((90, 320, 402, 344), fill=PAPER + (255,))
    d.text((246, 400), "REV 1.12", font=small, fill=PAPER + (255,), anchor="mm")
    return layer


def main() -> int:
    skip_sd = "--no-sd" in sys.argv
    run_sd(skip_sd)

    raw_ok = all((RAW / f"{name}.png").exists() for name in SD_JOBS)
    if raw_ok:
        print("photos:")
        pack_photos()
    else:
        print("photos: SKIPPED (raw PNGs missing)")
    print("procedural:")
    save(make_slogan(), "bg_mtn", 86)
    save(make_matrix(), "bg_forest", 86)
    save(make_shapes(), "fig_hero", 90)
    save(make_diagonals(), "deco", 86)
    save(make_halftone_fx(), "fx_ink", 88)
    save(make_dots_fx(), "fx_moon", 88)
    save(make_seal(), "fx_seal", 90)
    print(f"\n-> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
