"""Pack v1.13.0 「镜中残局」assets into src/assets/skins/mirror/.

全程序化（Pillow + numpy），无 SD 依赖——棋盘是精确几何图形，
SD 画不直；玻璃光晕按 README 教训用 (1-d)^1.35 平缓衰减。

  hero_hall : 首页整屏——一点透视玻璃棋厅（不透明底）
  bg_main   : 游戏内整屏 / 卡池横幅——悬浮巨盘全景（不透明底）
  bg_mtn    : 远景——雾中透视网格（透明底）
  bg_forest : 倒影层——「另一局棋」，带镜面波纹（透明底）
  fig_hero  : 悬浮巨盘主体，带玻璃厚度（透明底）
  deco      : 前景——围棋罐剪影 + 散落棋子 + 棱镜折线（透明底）
  fx_ink    : 黑白棋子迸溅（透明底）
  fx_moon   : 冷光晕（透明底，(1-d)^1.35 衰减）
  fx_seal   : 镜面裂纹徽章（透明底）

Run:  python scripts/build-mirror-assets.py
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "skins" / "mirror"

# ── 四色体系 ──
INK = (11, 13, 16)        # #0B0D10 曜黑
DEEP = (21, 26, 32)       # #151A20 深玻璃
GLASS = (42, 49, 56)      # #2A3138 玻璃青灰
FROST = (232, 237, 242)   # #E8EDF2 霜白
GOLD = (201, 164, 92)     # #C9A45C 残金

# 残局棋形（两块纠缠的对杀形），坐标为 13 路网格 (col, row)
BLACK_STONES = [
    (4, 3), (4, 4), (5, 4), (6, 4), (6, 5), (5, 6), (4, 6), (3, 5),
    (8, 7), (8, 8), (9, 8),
]
WHITE_STONES = [
    (5, 3), (6, 3), (7, 3), (7, 4), (7, 5), (6, 6), (5, 5), (3, 4),
    (3, 6), (3, 7), (4, 7),
    (9, 7), (10, 8), (9, 9),
]
# 另一局棋（倒影里的棋形，布局不同）
BLACK_STONES_B = [
    (2, 2), (3, 2), (4, 2), (4, 3), (3, 4), (2, 4),
    (7, 6), (8, 6), (8, 7), (7, 8), (6, 7),
    (10, 3), (11, 4),
]
WHITE_STONES_B = [
    (2, 3), (3, 3), (5, 3), (5, 4), (6, 4), (6, 5), (5, 5), (3, 5), (2, 5),
    (7, 7), (8, 8), (6, 8),
    (10, 4), (11, 3), (11, 5),
]


def save(image: Image.Image, name: str, quality: int = 88) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    image.save(path, "WEBP", quality=quality, method=6)
    print(f"  {name}.webp  {image.size[0]}x{image.size[1]}  {path.stat().st_size // 1024} KB")


def new(size: tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


def vgrad(size: tuple[int, int], stops: list[tuple[float, tuple[int, int, int]]]) -> Image.Image:
    """竖向线性渐变底（RGB）。stops = [(t, rgb), ...]，t ∈ [0,1]。"""
    w, h = size
    ys = np.linspace(0.0, 1.0, h)
    ts = np.array([s[0] for s in stops])
    cols = np.array([s[1] for s in stops], dtype=np.float64)
    out = np.empty((h, 3), dtype=np.float64)
    for c in range(3):
        out[:, c] = np.interp(ys, ts, cols[:, c])
    arr = np.broadcast_to(out[:, None, :], (h, w, 3)).astype(np.uint8)
    return Image.fromarray(arr, "RGB")


def radial_glow(size: tuple[int, int], color: tuple[int, int, int], peak: int = 255,
                power: float = 1.35, squash: float = 1.0) -> Image.Image:
    """径向光晕（RGBA 透明底）。衰减 (1-d)^power —— README 教训：过陡只剩一个点。"""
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


def vignette(image: Image.Image, strength: float = 0.55) -> Image.Image:
    """暗角：四角压暗。"""
    w, h = image.size
    y, x = np.mgrid[0:h, 0:w]
    d = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2))
    factor = 1.0 - strength * np.clip(d - 0.45, 0, 1) ** 1.6
    arr = np.asarray(image.convert("RGB"), dtype=np.float64) * factor[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def add_grain(image: Image.Image, amount: float = 3.2, seed: int = 7) -> Image.Image:
    """细噪（压平 WebP 色带）。"""
    rng = np.random.default_rng(seed)
    arr = np.asarray(image.convert("RGB"), dtype=np.float64)
    arr += rng.normal(0, amount, arr.shape[:2])[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def draw_stone(d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, white: bool) -> None:
    """棋子：黑子深面+顶部高光，白子亮面+底部阴影。"""
    if white:
        d.ellipse((cx - r + 2, cy - r + 3, cx + r + 2, cy + r + 3), fill=(0, 0, 0, 90))
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(226, 231, 237, 250))
        d.ellipse((cx - r * 0.55, cy - r * 0.62, cx + r * 0.18, cy - r * 0.05),
                  fill=(255, 255, 255, 170))
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, 120), width=1)
    else:
        d.ellipse((cx - r + 2, cy - r + 3, cx + r + 2, cy + r + 3), fill=(0, 0, 0, 110))
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(14, 16, 20, 252))
        d.ellipse((cx - r * 0.52, cy - r * 0.60, cx + r * 0.16, cy - r * 0.06),
                  fill=(92, 102, 114, 200))
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(120, 132, 146, 90), width=1)


class Board:
    """仿射棋盘：P(i,j) = O + i/n·U + j/n·V。"""

    def __init__(self, origin, u_vec, v_vec, n: int = 13):
        self.O, self.U, self.V, self.n = origin, u_vec, v_vec, n

    def p(self, i: float, j: float) -> tuple[float, float]:
        return (self.O[0] + i / self.n * self.U[0] + j / self.n * self.V[0],
                self.O[1] + i / self.n * self.U[1] + j / self.n * self.V[1])

    def glass_fill(self, d: ImageDraw.ImageDraw, lift: int = 7) -> None:
        """玻璃砖质感：格内极弱交替提亮（不是围棋的黑白格，只是玻璃起伏）。"""
        for i in range(self.n):
            for j in range(self.n):
                pts = [self.p(i, j), self.p(i + 1, j), self.p(i + 1, j + 1), self.p(i, j + 1)]
                v = lift if (i + j) % 2 == 0 else -lift // 2
                c = (GLASS[0] + v, GLASS[1] + v, GLASS[2] + v, 66)
                d.polygon(pts, fill=c)

    def grid_lines(self, d: ImageDraw.ImageDraw, color=FROST, alpha: int = 88,
                   width: int = 2) -> None:
        n = self.n
        for i in range(n + 1):
            d.line([self.p(i, 0), self.p(i, n)], fill=color + (alpha,), width=width)
        for j in range(n + 1):
            d.line([self.p(0, j), self.p(n, j)], fill=color + (alpha,), width=width)

    def stones(self, d: ImageDraw.ImageDraw, black, white, radius: float) -> None:
        for (i, j) in black:
            x, y = self.p(i, j)
            draw_stone(d, x, y, radius, False)
        for (i, j) in white:
            x, y = self.p(i, j)
            draw_stone(d, x, y, radius, True)


# ──────────────────────────────────────────────────────────────
# hero_hall：一点透视玻璃棋厅（首页整屏）
# ──────────────────────────────────────────────────────────────
def make_hero_hall(size: tuple[int, int] = (1536, 864)) -> Image.Image:
    w, h = size
    base = vgrad(size, [
        (0.00, (8, 10, 13)),
        (0.38, (13, 17, 22)),
        (0.46, (18, 23, 29)),     # 地平线雾带
        (0.55, (14, 18, 23)),
        (1.00, (10, 12, 16)),
    ])
    horizon = h * 0.44
    vx, vy = w * 0.5, horizon

    # 透视棋盘格地面（透明层）
    floor = new(size)
    fd = ImageDraw.Draw(floor, "RGBA")
    step = 96
    x0 = -w
    while x0 < 2 * w:
        fd.line([(x0, h + 40), (vx, vy)], fill=FROST + (60,), width=2)
        x0 += step
    # 横线：t² 分布（远密近疏），y 从地平线单调走向画面底
    n_lines = 30
    for i in range(1, n_lines + 1):
        t = i / n_lines
        y = horizon + (h - horizon + 60) * (t ** 2.2)
        if y > h + 40:
            break
        fd.line([(0, y), (w, y)], fill=FROST + (52,), width=2)

    # 远淡近浓的 alpha 渐变（越远越入雾）
    arr = np.asarray(floor, dtype=np.float64)
    ys = np.arange(h)[:, None]
    fade = np.clip((ys - horizon) / (h - horizon), 0, 1) ** 1.25
    arr[..., 3] *= (0.14 + 0.86 * fade)
    floor = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    base = Image.alpha_composite(base.convert("RGBA"), floor)

    # 地平线冷雾带
    fog = radial_glow((w, int(h * 0.30)), (150, 172, 196), peak=64, power=1.6, squash=0.5)
    base.alpha_composite(fog, (0, int(horizon - h * 0.15)))

    # 顶部悬浮冷光
    top = radial_glow((int(w * 0.62), int(h * 0.42)), (168, 190, 214), peak=44, power=1.8)
    base.alpha_composite(top, (int(w * 0.19), int(-h * 0.16)))

    # 地面上的两枚远子（点缀「厅中已有棋」）
    gd = ImageDraw.Draw(base, "RGBA")
    draw_stone(gd, w * 0.34, h * 0.78, 26, False)
    draw_stone(gd, w * 0.63, h * 0.70, 22, True)

    out = vignette(base.convert("RGB"), 0.5)
    return add_grain(out, 3.0, seed=11)


# ──────────────────────────────────────────────────────────────
# bg_main：悬浮巨盘全景（游戏内整屏 / 卡池横幅）
# ──────────────────────────────────────────────────────────────
def make_bg_main(size: tuple[int, int] = (1536, 864)) -> Image.Image:
    w, h = size
    base = vgrad(size, [
        (0.00, (9, 11, 14)),
        (0.50, (15, 19, 25)),
        (1.00, (10, 13, 17)),
    ])
    base = base.convert("RGBA")

    # 盘下辉光（托起悬浮感）
    glow = radial_glow((int(w * 0.86), int(h * 0.52)), (146, 176, 208), peak=70, power=1.5)
    base.alpha_composite(glow, (int(w * 0.07), int(h * 0.38)))

    # 斜置悬浮棋盘
    board = Board(origin=(w * 0.24, h * 0.30),
                  u_vec=(w * 0.50, h * 0.16),
                  v_vec=(-w * 0.26, h * 0.44),
                  n=13)
    layer = new(size)
    ld = ImageDraw.Draw(layer, "RGBA")
    # 盘体（玻璃面）
    corners = [board.p(0, 0), board.p(13, 0), board.p(13, 13), board.p(0, 13)]
    ld.polygon(corners, fill=DEEP + (232,))
    board.glass_fill(ld, lift=8)
    board.grid_lines(ld, FROST, 96, 2)
    # 星位（4-4 点）稍亮
    for (i, j) in ((4, 4), (4, 8), (8, 4), (8, 8), (6, 6)):
        x, y = board.p(i, j)
        ld.ellipse((x - 5, y - 5, x + 5, y + 5), fill=FROST + (150,))
    board.stones(ld, BLACK_STONES, WHITE_STONES, radius=15)
    # 盘缘高光
    ld.line(corners + [corners[0]], fill=FROST + (170,), width=3)
    layer = layer.filter(ImageFilter.GaussianBlur(0.4))
    base.alpha_composite(layer)

    # 盘体在空间中的倒影微光（下缘一条淡光）
    refl = radial_glow((int(w * 0.6), int(h * 0.2)), (170, 196, 224), peak=44, power=1.7, squash=0.35)
    base.alpha_composite(refl, (int(w * 0.14), int(h * 0.74)))

    out = vignette(base.convert("RGB"), 0.52)
    return add_grain(out, 3.0, seed=23)


# ──────────────────────────────────────────────────────────────
# bg_mtn：远景——雾中透视网格（透明底）
# ──────────────────────────────────────────────────────────────
def make_bg_mtn(size: tuple[int, int] = (1400, 760)) -> Image.Image:
    w, h = size
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    horizon = h * 0.30
    vx = w * 0.5
    # 远处地面网格（极淡）
    x0 = -w
    while x0 < 2 * w:
        d.line([(x0, h), (vx, horizon)], fill=FROST + (34,), width=2)
        x0 += 130
    # 横线：t² 分布（远密近疏），y 从地平线单调走向画面底
    n_lines = 26
    for i in range(1, n_lines + 1):
        t = i / n_lines
        y = horizon + (h - horizon) * (t ** 2.2)
        if y > h:
            break
        d.line([(0, y), (w, y)], fill=FROST + (30,), width=2)
    # 远淡近浓
    arr = np.asarray(layer, dtype=np.float64)
    ys = np.arange(h)[:, None]
    fade = np.clip((ys - horizon) / (h - horizon), 0, 1)
    arr[..., 3] *= (0.25 + 0.75 * fade)
    layer = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")

    # 地平线光带
    band = radial_glow((w, int(h * 0.34)), (150, 176, 204), peak=54, power=1.7, squash=0.42)
    layer.alpha_composite(band, (0, int(horizon - h * 0.17)))

    # 两三处微光点
    gd = ImageDraw.Draw(layer, "RGBA")
    for (px, py, pr, pa) in ((w * 0.22, h * 0.52, 46, 40), (w * 0.78, h * 0.44, 38, 34),
                             (w * 0.55, h * 0.70, 54, 30)):
        g = radial_glow((pr * 2, pr * 2), (190, 210, 232), peak=pa, power=1.5)
        layer.alpha_composite(g, (int(px - pr), int(py - pr)))
    return layer


# ──────────────────────────────────────────────────────────────
# bg_forest：倒影层——「另一局棋」，带镜面波纹（透明底）
# ──────────────────────────────────────────────────────────────
def make_bg_forest(size: tuple[int, int] = (1400, 700)) -> Image.Image:
    w, h = size
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    board = Board(origin=(w * 0.30, h * 0.16),
                  u_vec=(w * 0.54, h * 0.14),
                  v_vec=(-w * 0.24, h * 0.52),
                  n=13)
    corners = [board.p(0, 0), board.p(13, 0), board.p(13, 13), board.p(0, 13)]
    d.polygon(corners, fill=DEEP + (170,))
    board.glass_fill(d, lift=5)
    board.grid_lines(d, FROST, 58, 2)
    board.stones(d, BLACK_STONES_B, WHITE_STONES_B, radius=14)
    d.line(corners + [corners[0]], fill=FROST + (90,), width=2)

    # 整体压暗（倒影本来就暗）
    arr = np.asarray(layer, dtype=np.float64)
    arr[..., 3] *= 0.72
    layer = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")

    # 镜面波纹：逐行水平正弦位移（倒影被扰动）
    arr = np.array(layer, dtype=np.uint8)
    for y in range(h):
        shift = int(3.2 * math.sin(y / 17.0) + 1.6 * math.sin(y / 6.3))
        if shift:
            arr[y] = np.roll(arr[y], shift, axis=0)
    layer = Image.fromarray(arr, "RGBA")

    # 柔化（倒影不该锋利）
    return layer.filter(ImageFilter.GaussianBlur(1.1))


# ──────────────────────────────────────────────────────────────
# fig_hero：悬浮巨盘主体，带玻璃厚度（透明底）
# ──────────────────────────────────────────────────────────────
def make_fig_hero(size: tuple[int, int] = (900, 900)) -> Image.Image:
    w, h = size
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")

    board = Board(origin=(w * 0.30, h * 0.30),
                  u_vec=(w * 0.56, h * 0.16),
                  v_vec=(-w * 0.24, h * 0.36),
                  n=13)
    top = [board.p(0, 0), board.p(13, 0), board.p(13, 13), board.p(0, 13)]
    depth = 42
    # 玻璃厚度侧面（顶面四边向下挤出）
    side_cols = [(26, 33, 41, 240), (18, 23, 29, 240), (32, 40, 49, 240), (22, 28, 35, 240)]
    for idx in range(4):
        a, b = top[idx], top[(idx + 1) % 4]
        d.polygon([a, b, (b[0], b[1] + depth), (a[0], a[1] + depth)], fill=side_cols[idx])
    # 侧面竖向玻璃棱线
    for t in (0.25, 0.5, 0.75):
        for idx in range(4):
            a, b = top[idx], top[(idx + 1) % 4]
            x = a[0] + (b[0] - a[0]) * t
            y = a[1] + (b[1] - a[1]) * t
            d.line([(x, y), (x, y + depth)], fill=FROST + (36,), width=1)

    # 顶面
    d.polygon(top, fill=DEEP + (246,))
    board.glass_fill(d, lift=9)
    board.grid_lines(d, FROST, 110, 2)
    for (i, j) in ((4, 4), (4, 8), (8, 4), (8, 8), (6, 6)):
        x, y = board.p(i, j)
        d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=FROST + (160,))
    board.stones(d, BLACK_STONES[:7], WHITE_STONES[:7], radius=15)
    # 顶面边缘高光 + 底缘残金一线
    d.line(top + [top[0]], fill=FROST + (200,), width=3)
    d.line([(top[3][0], top[3][1] + depth), (top[2][0], top[2][1] + depth)],
           fill=GOLD + (120,), width=2)

    # 悬浮感不靠素材光晕——透明底上的光晕在任何底色上都会显形为色块
    # （第一版右下淡蓝补丁肉眼可见）。悬浮由 CSS drop-shadow + mi-h-lamp 承担。
    return layer


# ──────────────────────────────────────────────────────────────
# deco：前景——围棋罐剪影 + 散落棋子 + 棱镜折线（透明底）
# ──────────────────────────────────────────────────────────────
def make_deco(size: tuple[int, int] = (1400, 900)) -> Image.Image:
    w, h = size
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")

    def bowl(cx: float, cy: float, r: float) -> None:
        # 罐身（下宽上窄的弧）
        d.polygon([
            (cx - r, cy), (cx - r * 0.92, cy + r * 0.5), (cx - r * 0.6, cy + r * 0.98),
            (cx + r * 0.6, cy + r * 0.98), (cx + r * 0.92, cy + r * 0.5), (cx + r, cy),
        ], fill=(9, 11, 14, 242))
        # 罐口（椭圆）：深腔 + 边缘微光
        d.ellipse((cx - r, cy - r * 0.34, cx + r, cy + r * 0.34), fill=(6, 8, 10, 250))
        d.ellipse((cx - r, cy - r * 0.34, cx + r, cy + r * 0.34),
                  outline=FROST + (70,), width=3)
        d.ellipse((cx - r * 0.86, cy - r * 0.27, cx + r * 0.86, cy + r * 0.27),
                  outline=FROST + (26,), width=2)

    # 左下大罐 + 罐内黑白子
    bowl(w * 0.15, h * 0.66, 150)
    for (dx, dy, wh) in ((-40, -10, False), (10, -22, True), (52, 4, False), (-6, 14, True)):
        draw_stone(d, w * 0.15 + dx, h * 0.66 + dy, 26, wh)

    # 右下小罐（部分出画）
    bowl(w * 0.94, h * 0.74, 120)

    # 散落棋子（中景几枚）
    for (px, py, r, wh) in ((w * 0.44, h * 0.87, 24, False), (w * 0.52, h * 0.92, 22, True),
                            (w * 0.60, h * 0.86, 20, False), (w * 0.70, h * 0.93, 23, True)):
        draw_stone(d, px, py, r, wh)

    # 右上棱镜折线（玻璃折射感）
    for i, (alpha, width) in enumerate(((44, 3), (30, 2), (22, 2))):
        x = w * 0.72 + i * 46
        d.line([(x, 0), (x + 170, h * 0.52)], fill=FROST + (alpha,), width=width)
        d.line([(x + 170, h * 0.52), (x + 96, h * 0.66)], fill=GOLD + (alpha - 8,), width=width)
    return layer


# ──────────────────────────────────────────────────────────────
# fx_ink：黑白棋子迸溅（透明底，抽卡 burst）
# ──────────────────────────────────────────────────────────────
def make_fx_ink(size: tuple[int, int] = (1024, 1024)) -> Image.Image:
    s = size[0]
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    rng = np.random.default_rng(42)
    cx = cy = s / 2
    # 中心密、外圈疏：极坐标散布
    for k in range(58):
        t = rng.random()
        dist = (t ** 0.62) * (s * 0.47)
        ang = rng.random() * math.tau
        x = cx + math.cos(ang) * dist
        y = cy + math.sin(ang) * dist
        r = max(5.0, 30 * (1 - dist / (s * 0.5)) + rng.uniform(3, 11))
        alpha = int(np.clip(245 * (1 - dist / (s * 0.52)) + 30, 30, 245))
        white = rng.random() < 0.5
        if white:
            d.ellipse((x - r, y - r, x + r, y + r), fill=(226, 231, 237, alpha))
            d.ellipse((x - r * 0.5, y - r * 0.55, x + r * 0.15, y - r * 0.05),
                      fill=(255, 255, 255, min(255, alpha + 30)))
        else:
            d.ellipse((x - r, y - r, x + r, y + r), fill=(13, 15, 19, alpha))
            d.ellipse((x - r * 0.48, y - r * 0.54, x + r * 0.14, y - r * 0.06),
                      fill=(88, 98, 110, min(255, alpha + 20)))
    # 少量残金屑（命中色点缀）
    for k in range(10):
        dist = rng.uniform(0.2, 0.47) * s
        ang = rng.random() * math.tau
        x, y = cx + math.cos(ang) * dist, cy + math.sin(ang) * dist
        r = rng.uniform(3, 7)
        d.ellipse((x - r, y - r, x + r, y + r), fill=GOLD + (190,))
    return layer


# ──────────────────────────────────────────────────────────────
# fx_moon：冷光晕（透明底，(1-d)^1.35 平缓衰减）
# ──────────────────────────────────────────────────────────────
def make_fx_moon(size: tuple[int, int] = (720, 720)) -> Image.Image:
    core = radial_glow(size, (214, 230, 246), peak=236, power=1.35)
    halo = radial_glow(size, (150, 180, 214), peak=72, power=1.9)
    out = new(size)
    out.alpha_composite(halo)
    out.alpha_composite(core)
    return out


# ──────────────────────────────────────────────────────────────
# fx_seal：镜面裂纹徽章（透明底）
# ──────────────────────────────────────────────────────────────
def make_fx_seal(size: tuple[int, int] = (512, 512)) -> Image.Image:
    s = size[0]
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    c = s / 2
    # 双环
    d.ellipse((36, 36, s - 36, s - 36), outline=FROST + (170,), width=6)
    d.ellipse((58, 58, s - 58, s - 58), outline=GOLD + (150,), width=2)
    # 中央 5 路网格（围棋盘意象）
    inner, n = 150, 4
    for i in range(n + 1):
        t = -inner + 2 * inner * i / n
        d.line([(c + t, c - inner), (c + t, c + inner)], fill=FROST + (110,), width=2)
        d.line([(c - inner, c + t), (c + inner, c + t)], fill=FROST + (110,), width=2)
    # 天元一枚黑子
    draw_stone(d, c, c, 30, False)
    # 裂纹：从边缘伸向中心的折线
    cracks = [
        [(c - 10, 36), (c - 26, 120), (c - 6, 178)],
        [(s - 40, c + 34), (s - 130, c + 14), (s - 186, c + 44)],
        [(c + 64, s - 44), (c + 40, s - 128), (c + 66, s - 180)],
    ]
    for seg in cracks:
        d.line(seg, fill=FROST + (120,), width=3)
        d.line(seg, fill=(255, 255, 255, 60), width=1)
    return layer


def main() -> int:
    print("procedural:")
    save(make_hero_hall(), "hero_hall", 64)
    save(make_bg_main(), "bg_main", 66)
    save(make_bg_mtn(), "bg_mtn", 84)
    save(make_bg_forest(), "bg_forest", 84)
    save(make_fig_hero(), "fig_hero", 88)
    save(make_deco(), "deco", 86)
    save(make_fx_ink(), "fx_ink", 88)
    save(make_fx_moon(), "fx_moon", 86)
    save(make_fx_seal(), "fx_seal", 90)
    print(f"\n-> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
