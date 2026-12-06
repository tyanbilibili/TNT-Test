"""Pack v1.14.0 「珐琅万象」assets into src/assets/skins/enamel/.

生成策略（README「美术素材的生成途径选择」）：
  · 场景图（hero_hall / bg_main / bg_mtn / bg_forest / fig_hero）走本地 SD
    （anything-v5 @ 127.0.0.1:7860）——珐琅釉面、金丝团花有具体物象，
    SD 质量尚可；偏题时靠固定 seed + 重试，仍不理想再考虑 chickener。
  · 纯光效与图形符号（fx_moon / fx_seal / fx_ink / deco）程序化——
    SD 画不好光晕与纹章，透明底边缘必须可控（README 反复记过的教训）。

  hero_hall : 首页整屏——深海蓝釉板墙 + 大开光（不透明底）
  bg_main   : 游戏内整屏 / 卡池横幅——珐琅壁面全景（不透明底）
  bg_mtn    : 远景缠枝金丝（RGBA，边缘羽化）
  bg_forest : 中景织纹釉面（可平铺感）
  fig_hero  : 开光主体——团花山水徽章（RGBA，程序化更稳）
  deco      : 前景金丝缠枝（透明底，程序化）
  fx_ink    : 金屑与釉点（透明底，程序化）
  fx_moon   : 开光光晕（透明底，(1-d)^1.35 衰减，程序化）
  fx_seal   : 掐丝纹章（透明底，程序化）

Run:  python scripts/build-enamel-assets.py
"""

from __future__ import annotations

import io
import json
import math
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "skins" / "enamel"
SD_URL = "http://127.0.0.1:7860"
SD_MODEL = "sd1.5_anything-v5"

# ── 四色体系（珐琅万象） ──
BLUE = (14, 31, 51)        # #0E1F33 景泰蓝地
BLUE2 = (21, 42, 66)       # #152A42
GOLD = (201, 162, 39)      # #C9A227 鎏金
GOLD_HI = (232, 196, 90)   # #E8C45A
GREEN = (47, 122, 110)     # #2F7A6E 松绿釉
CARMINE = (184, 74, 92)    # #B84A5C 胭脂釉
IVORY = (242, 237, 227)    # #F2EDE3 素胎白


def save(image: Image.Image, name: str, quality: int = 88) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    image.save(path, "WEBP", quality=quality, method=6)
    print(f"  {name}.webp  {image.size[0]}x{image.size[1]}  {path.stat().st_size // 1024} KB")


def new(size: tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


def vgrad(size, stops) -> Image.Image:
    w, h = size
    ys = np.linspace(0.0, 1.0, h)
    ts = np.array([s[0] for s in stops])
    cols = np.array([s[1] for s in stops], dtype=np.float64)
    out = np.empty((h, 3), dtype=np.float64)
    for c in range(3):
        out[:, c] = np.interp(ys, ts, cols[:, c])
    arr = np.broadcast_to(out[:, None, :], (h, w, 3)).astype(np.uint8)
    return Image.fromarray(arr, "RGB")


def radial_glow(size, color, peak=255, power=1.35, squash=1.0) -> Image.Image:
    w, h = size
    y, x = np.mgrid[0:h, 0:w]
    cx, cy = w / 2, h / 2
    d = np.hypot((x - cx) / (w / 2), (y - cy) / (h / 2) * squash)
    d = np.clip(d, 0, 1)
    a = ((1.0 - d) ** power) * peak
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[..., 0] = color[0]
    rgba[..., 1] = color[1]
    rgba[..., 2] = color[2]
    rgba[..., 3] = np.clip(a, 0, 255).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def vignette(image: Image.Image, strength: float = 0.5) -> Image.Image:
    w, h = image.size
    y, x = np.mgrid[0:h, 0:w]
    d = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2))
    factor = 1.0 - strength * np.clip(d - 0.4, 0, 1) ** 1.5
    arr = np.asarray(image.convert("RGB"), dtype=np.float64) * factor[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def add_grain(image: Image.Image, amount: float = 2.8, seed: int = 11) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = np.asarray(image.convert("RGB"), dtype=np.float64)
    arr += rng.normal(0, amount, arr.shape[:2])[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def draw_cloisonne_wire(d: ImageDraw.ImageDraw, pts, width=3, color=GOLD, highlight=True):
    """掐丝：主丝 + 左上高光细丝，模拟镀金铜丝的立体感。"""
    if highlight:
        hl = [(x - 1, y - 1) for x, y in pts]
        d.line(hl, fill=GOLD_HI + (200,), width=max(1, width - 1), joint="curve")
    d.line(pts, fill=color + (255,), width=width, joint="curve")


def draw_meander(d: ImageDraw.ImageDraw, x, y, s, color=GOLD, width=2):
    """回纹（雷纹）一小段。"""
    pts = [
        (x, y), (x + s, y), (x + s, y + s), (x + s * 0.35, y + s),
        (x + s * 0.35, y + s * 0.4), (x + s * 0.7, y + s * 0.4),
        (x + s * 0.7, y + s * 0.7), (x + s * 0.5, y + s * 0.7),
    ]
    d.line(pts, fill=color + (255,), width=width, joint="curve")


def draw_lotus_petals(d: ImageDraw.ImageDraw, cx, cy, r, n=8, fill=GREEN, outline=GOLD):
    """团花：圆润莲瓣（掐丝珐琅开光里的宝相花，不是尖锐星芒）。"""
    for i in range(n):
        a0 = (i / n) * math.tau - math.pi / 2
        a1 = ((i + 1) / n) * math.tau - math.pi / 2
        am = (a0 + a1) / 2
        # 花瓣中段最宽：用二次贝塞尔近似的控制点
        inner = r * 0.30
        outer = r
        left = (cx + math.cos(a0) * inner, cy + math.sin(a0) * inner)
        right = (cx + math.cos(a1) * inner, cy + math.sin(a1) * inner)
        tip = (cx + math.cos(am) * outer, cy + math.sin(am) * outer)
        # 两侧鼓起的控制点
        ctrl_l = (
            cx + math.cos(a0 + (am - a0) * 0.35) * outer * 0.92,
            cy + math.sin(a0 + (am - a0) * 0.35) * outer * 0.92,
        )
        ctrl_r = (
            cx + math.cos(am + (a1 - am) * 0.65) * outer * 0.92,
            cy + math.sin(am + (a1 - am) * 0.65) * outer * 0.92,
        )
        # 用多段折线模拟贝塞尔（PIL 无原生 bezier）
        pts = []
        for t in [i / 16 for i in range(17)]:
            # left → tip（二次）
            x = (1 - t) ** 2 * left[0] + 2 * (1 - t) * t * ctrl_l[0] + t * t * tip[0]
            y = (1 - t) ** 2 * left[1] + 2 * (1 - t) * t * ctrl_l[1] + t * t * tip[1]
            pts.append((x, y))
        for t in [i / 16 for i in range(17)]:
            x = (1 - t) ** 2 * tip[0] + 2 * (1 - t) * t * ctrl_r[0] + t * t * right[0]
            y = (1 - t) ** 2 * tip[1] + 2 * (1 - t) * t * ctrl_r[1] + t * t * right[1]
            pts.append((x, y))
        # 回到内缘
        pts.append(left)
        d.polygon(pts, fill=fill + (255,), outline=outline + (255,))
        # 瓣中脉金丝
        mid_pts = []
        for t in [i / 8 for i in range(9)]:
            x = (1 - t) ** 2 * (cx + math.cos(am) * inner * 0.9) + 2 * (1 - t) * t * (
                cx + math.cos(am) * outer * 0.55
            ) + t * t * tip[0]
            y = (1 - t) ** 2 * (cy + math.sin(am) * inner * 0.9) + 2 * (1 - t) * t * (
                cy + math.sin(am) * outer * 0.55
            ) + t * t * tip[1]
            mid_pts.append((x, y))
        d.line(mid_pts, fill=outline + (180,), width=2)
    # 花心
    cr = r * 0.26
    d.ellipse(
        [cx - cr, cy - cr, cx + cr, cy + cr],
        fill=CARMINE + (255,),
        outline=GOLD + (255,),
        width=3,
    )
    # 花心连珠
    for i in range(8):
        a = i / 8 * math.tau
        px = cx + math.cos(a) * cr * 0.55
        py = cy + math.sin(a) * cr * 0.55
        pr = cr * 0.16
        d.ellipse(
            [px - pr, py - pr, px + pr, py + pr],
            fill=GOLD_HI + (255,),
            outline=GOLD + (255,),
            width=1,
        )


def draw_scrolling_vine(img: Image.Image, scale=1.0, alpha=255):
    """缠枝纹：连续 S 形金丝 + 叶点。"""
    w, h = img.size
    layer = new(img.size)
    d = ImageDraw.Draw(layer, "RGBA")
    for row in range(4):
        y = int(h * (0.18 + row * 0.22))
        pts = []
        for x in range(0, w + 1, 8):
            t = x / max(w, 1)
            yy = y + int(math.sin(t * math.pi * 4 + row) * 28 * scale)
            pts.append((x, yy))
        draw_cloisonne_wire(d, pts, width=max(1, int(2 * scale)))
        for i in range(0, len(pts), 28):
            px, py = pts[i]
            d.ellipse(
                [px - 5 * scale, py - 3 * scale, px + 5 * scale, py + 3 * scale],
                fill=GREEN + (alpha,),
                outline=GOLD + (alpha,),
                width=1,
            )
            d.ellipse(
                [px + 8 * scale, py - 12 * scale, px + 18 * scale, py - 2 * scale],
                fill=CARMINE + (int(alpha * 0.85),),
                outline=GOLD + (alpha,),
                width=1,
            )
    return layer


def draw_openwork_frame(d: ImageDraw.ImageDraw, box, color=GOLD, width=4):
    """开光双环：外粗内细，中间珐琅点。"""
    x0, y0, x1, y1 = box
    d.ellipse(box, outline=color + (255,), width=width)
    inset = width * 3
    d.ellipse(
        [x0 + inset, y0 + inset, x1 - inset, y1 - inset],
        outline=color + (200,),
        width=max(1, width - 1),
    )
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    rx, ry = (x1 - x0) / 2, (y1 - y0) / 2
    for i in range(16):
        a = i / 16 * math.tau
        px = cx + math.cos(a) * (rx - inset * 0.4)
        py = cy + math.sin(a) * (ry - inset * 0.4)
        r = 4
        fill = [GREEN, CARMINE, GOLD, IVORY][i % 4]
        d.ellipse([px - r, py - r, px + r, py + r], fill=fill + (255,), outline=GOLD + (255,), width=1)


# ═══════════ SD 调用 ═══════════

def sd_txt2img(prompt: str, negative: str, w: int, h: int, seed: int = 20260114,
               steps: int = 28, cfg: float = 7.0) -> Image.Image:
    payload = {
        "prompt": prompt,
        "negative_prompt": negative,
        "width": w,
        "height": h,
        "steps": steps,
        "cfg_scale": cfg,
        "seed": seed,
        "sampler_name": "Euler a",
        "restore_faces": False,
        "override_settings": {"sd_model_checkpoint": SD_MODEL},
        "override_settings_restore_afterwards": True,
    }
    req = urllib.request.Request(
        f"{SD_URL}/sdapi/v1/txt2img",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    b64 = data["images"][0]
    # 去掉可能的 data URI 前缀
    if "," in b64[:64]:
        b64 = b64.split(",", 1)[1]
    raw = __import__("base64").b64decode(b64)
    return Image.open(io.BytesIO(raw)).convert("RGB")


def sd_available() -> bool:
    try:
        with urllib.request.urlopen(f"{SD_URL}/sdapi/v1/sd-models", timeout=3) as resp:
            return resp.status == 200
    except Exception:
        return False


# ═══════════ 程序化素材 ═══════════

def build_programmatic() -> None:
    """fx_* / deco / fig_hero / 背景兜底——不依赖 SD 也能出全套。"""
    # fig_hero：开光团花徽章（透明底）——圆润宝相花，非尖锐色块
    size = (720, 720)
    medal = new(size)
    d = ImageDraw.Draw(medal, "RGBA")
    # 外圈素胎厚边（铜胎感）
    d.ellipse([24, 24, 696, 696], fill=(90, 70, 40, 255))
    d.ellipse([32, 32, 688, 688], fill=GOLD + (255,))
    # 景泰蓝地
    d.ellipse([48, 48, 672, 672], fill=BLUE + (255,))
    # 内圈一圈松绿釉环带（不是大色块拼盘）
    d.ellipse([78, 78, 642, 642], fill=BLUE2 + (255,))
    d.ellipse([88, 88, 632, 632], outline=GOLD + (255,), width=3)
    # 环带上均布珐琅点（八宝色）
    ring_r = 272
    for i in range(16):
        a = i / 16 * math.tau
        px = 360 + math.cos(a) * ring_r
        py = 360 + math.sin(a) * ring_r
        col = [GREEN, CARMINE, GOLD, IVORY][i % 4]
        pr = 11
        d.ellipse(
            [px - pr, py - pr, px + pr, py + pr],
            fill=col + (255,),
            outline=GOLD + (255,),
            width=2,
        )
    # 中央双层宝相花
    draw_lotus_petals(d, 360, 360, 175, n=12, fill=GREEN, outline=GOLD)
    draw_lotus_petals(d, 360, 360, 108, n=8, fill=CARMINE, outline=GOLD)
    # 外开光双环 + 珐琅点
    draw_openwork_frame(d, (36, 36, 684, 684), GOLD, 6)
    # 四向回纹卡在环外
    for ox, oy in ((330, 40), (640, 330), (330, 640), (40, 330)):
        draw_meander(d, ox, oy, 34)
    save(medal, "fig_hero", 90)

    # deco：金丝缠枝（透明底，横带）
    deco = new((960, 420))
    deco.alpha_composite(draw_scrolling_vine(deco, scale=1.2, alpha=240))
    # 两枝主藤
    dd = ImageDraw.Draw(deco, "RGBA")
    for row, y0 in ((0, 120), (1, 280)):
        pts = []
        for x in range(0, 961, 6):
            yy = y0 + int(math.sin(x / 960 * math.pi * 3 + row * 1.7) * 70)
            pts.append((x, yy))
        draw_cloisonne_wire(dd, pts, width=4)
        for i in range(20, 940, 90):
            # 叶
            dd.polygon(
                [
                    (i, y0 + int(math.sin(i / 960 * math.pi * 3 + row * 1.7) * 70)),
                    (i + 28, y0 + int(math.sin(i / 960 * math.pi * 3 + row * 1.7) * 70) - 22),
                    (i + 36, y0 + int(math.sin(i / 960 * math.pi * 3 + row * 1.7) * 70) + 6),
                ],
                fill=GREEN + (235,),
                outline=GOLD + (255,),
            )
    save(deco, "deco", 88)

    # fx_ink：金屑 + 釉点
    flecks = new((512, 512))
    fd = ImageDraw.Draw(flecks, "RGBA")
    rng = np.random.default_rng(42)
    for _ in range(90):
        x, y = rng.integers(20, 492, 2)
        r = int(rng.integers(2, 9))
        col = [GOLD, GOLD_HI, GREEN, CARMINE, IVORY][int(rng.integers(0, 5))]
        fd.ellipse([x - r, y - r, x + r, y + r], fill=col + (int(rng.integers(120, 255)),))
        if r > 5:
            fd.ellipse(
                [x - r // 2, y - r // 2, x + r // 3, y + r // 3],
                fill=(255, 245, 210, 160),
            )
    save(flecks, "fx_ink", 88)

    # fx_moon：鎏金光晕（(1-d)^1.35）
    save(radial_glow((512, 512), GOLD, peak=210, power=1.35), "fx_moon", 90)

    # fx_seal：掐丝纹章——连珠环 + 团花 + 回纹心
    seal = new((320, 320))
    sd = ImageDraw.Draw(seal, "RGBA")
    sd.ellipse([20, 20, 300, 300], fill=BLUE2 + (235,))
    draw_openwork_frame(sd, (28, 28, 292, 292), GOLD, 5)
    draw_lotus_petals(sd, 160, 160, 88, n=8, fill=GREEN, outline=GOLD)
    # 中心回纹方
    sd.rectangle([132, 132, 188, 188], outline=GOLD + (255,), width=3)
    draw_meander(sd, 140, 140, 32, width=2)
    save(seal, "fx_seal", 90)

    # bg_mtn：远景缠枝（程序化兜底，SD 成功后会被覆盖）
    w, h = 1536, 400
    mtn = vgrad((w, h), [(0, (10, 22, 38)), (1, (18, 36, 58))])
    mtn = mtn.convert("RGBA")
    mtn.alpha_composite(draw_scrolling_vine(mtn, scale=1.6, alpha=180))
    # 顶底羽化
    arr = np.asarray(mtn, dtype=np.float64)
    yy = np.linspace(0, 1, h)[:, None, None]
    fade = np.clip(np.minimum(yy, 1 - yy) * 4.5, 0, 1)
    arr[..., 3] *= fade[..., 0]
    mtn = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    save(mtn, "bg_mtn", 86)

    # bg_forest：中景织纹（可平铺感）
    tile = new((512, 512))
    td = ImageDraw.Draw(tile, "RGBA")
    td.rectangle([0, 0, 512, 512], fill=BLUE2 + (255,))
    # 斜纹地
    for i in range(-512, 1024, 18):
        td.line([(i, 0), (i + 512, 512)], fill=(18, 38, 60, 255), width=3)
    # 团窠循环
    for gy in range(2):
        for gx in range(2):
            cx, cy = 128 + gx * 256, 128 + gy * 256
            td.ellipse([cx - 70, cy - 70, cx + 70, cy + 70], outline=GOLD + (200,), width=3)
            draw_lotus_petals(td, cx, cy, 52, n=8, fill=GREEN if (gx + gy) % 2 == 0 else CARMINE, outline=GOLD)
    # 金丝方格
    for i in range(0, 513, 128):
        td.line([(i, 0), (i, 512)], fill=GOLD + (70,), width=1)
        td.line([(0, i), (512, i)], fill=GOLD + (70,), width=1)
    save(tile, "bg_forest", 86)


def build_with_sd() -> None:
    """场景五张走 SD；失败则保留程序化兜底。"""
    neg = (
        "lowres, bad anatomy, bad hands, text, error, missing fingers, "
        "extra digit, fewer digits, cropped, worst quality, low quality, "
        "jpeg artifacts, signature, watermark, username, blurry, photo, "
        "modern furniture, neon, cyberpunk"
    )
    common_style = (
        "masterpiece, best quality, chinese cloisonne enamel, jingtailan, "
        "gold wire cloisonne, deep blue enamel ground, turquoise green enamel, "
        "carmine enamel, ornamental pattern, museum lighting, no people, "
        "flat decorative art, ultra detailed"
    )

    jobs = [
        (
            "hero_hall",
            1280,
            720,
            f"{common_style}, interior wall of a palace hall covered with large "
            "cloisonne enamel panels, one large circular medallion on the right "
            "showing landscape in enamel, gold wire scrolling vines on deep blue "
            "ground, soft warm light from left, cinematic composition, "
            "empty left side for UI text, wide shot",
            20260114,
        ),
        (
            "bg_main",
            1280,
            720,
            f"{common_style}, full wall of interlocking cloisonne enamel plaques, "
            "geometric and floral gold wire patterns, deep peacock blue base, "
            "turquoise and carmine cells, slight sheen of polished glaze, "
            "symmetrical decorative panorama",
            20260115,
        ),
        (
            "bg_mtn",
            1280,
            360,
            f"{common_style}, horizontal band of gold wire scrolling vine pattern "
            "on deep blue enamel, repeating lotus and cloud motifs, "
            "decorative border strip, soft focus edges",
            20260116,
        ),
        (
            "bg_forest",
            768,
            768,
            f"{common_style}, square tile of cloisonne enamel texture, "
            "diagonal weave ground with roundel medallions containing lotus, "
            "gold wire outlines, deep blue and green glaze",
            20260117,
        ),
    ]

    for name, w, h, prompt, seed in jobs:
        print(f"  SD → {name} {w}x{h} seed={seed} ...")
        try:
            img = sd_txt2img(prompt, neg, w, h, seed=seed)
            if name in ("hero_hall", "bg_main"):
                img = vignette(img, 0.38)
                img = add_grain(img, 2.4, seed=seed)
            elif name == "bg_mtn":
                # 底部透明羽化
                img = img.convert("RGBA")
                arr = np.asarray(img, dtype=np.float64)
                hh = img.size[1]
                yy = np.linspace(0, 1, hh)[:, None, None]
                fade = np.clip(np.minimum(yy * 3.2, (1 - yy) * 3.2), 0, 1)
                arr[..., 3] = 255 * fade[..., 0]
                img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
            elif name == "bg_forest":
                img = add_grain(img, 2.0, seed=seed)
            save(img, name, 86 if name != "hero_hall" else 84)
        except Exception as e:
            print(f"  ! SD {name} 失败，保留程序化: {e}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    print("珐琅万象素材 →", OUT)
    print("· 程序化层（fx / deco / fig_hero / 兜底背景）")
    build_programmatic()
    if sd_available():
        print("· 本地 SD 场景层（anything-v5 @ 7860）")
        build_with_sd()
    else:
        print("· 本地 SD 不可用，场景层使用程序化兜底（质量受限，可稍后重跑）")
    total = sum(p.stat().st_size for p in OUT.glob("*.webp"))
    print(f"合计 {len(list(OUT.glob('*.webp')))} 张 · {total // 1024} KB")


if __name__ == "__main__":
    main()
