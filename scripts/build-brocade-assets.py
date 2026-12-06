"""Pack v1.14.0 「织夜成锦」assets into src/assets/skins/brocade/.

全程序化（Pillow + numpy），无 SD 依赖——理由同 poster / mirror：
  · 经线、织纹、金包边是精确几何，SD 画不直也画不匀；
  · 光晕必须能按 (1-d)^1.35 平缓衰减（README 记过的教训）；
  · 透明底边缘要可控，SD 生成的透明底不可靠。

母题取自蜀锦与云锦的真实工艺语汇（不是凭空「国风」）：
  · 五方正色：赤 / 黄 / 青 / 白 / 黑 —— 整套配色的骨架；
  · 晕裥炫色：蜀锦的色阶退晕，色彩像晕又像云；
  · 金包边：妆花纹样的轮廓一律用金线勾边（「第一铲金打头」）；
  · 通经通纬：经线纵贯整幅，彩纬只在需要处盘织；
  · 团窠 / 连珠：唐代蜀锦最常见的圆形循环构图；
  · 跑马看妆花：光与视角变化时锦面色彩流转——对应本套的「淌」。

  hero_hall : 首页整屏——夜里的花楼机房（不透明底）
  bg_main   : 游戏内整屏 / 卡池横幅——机房全景与已织出的锦（不透明底）
  bg_mtn    : 窗外——夜里远处的城灯与屋脊（RGBA，边缘化开）
  bg_forest : 织纹绢面——斜纹地 + 团窠 + 晕裥（可平铺）
  deco      : 垂线束 + 卷好的布轴（透明底）
  fig_hero  : 木梭——竹木胎、铁头、中缝一线金（透明底，不含轨道）
  fx_ink    : 金屑与落绒（透明底）
  fx_moon   : 工作灯光晕（透明底，(1-d)^1.35 衰减）
  fx_seal   : 团窠纹章（连珠环 + 团花 + 回纹心，透明底）

Run:  python scripts/build-brocade-assets.py
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "skins" / "brocade"

# ── 五方正色（蜀锦） ──
NIGHT = (22, 18, 28)        # #16121C 玄 · 檀夜
NIGHT2 = (33, 27, 42)       # #211B2A
WOOD = (54, 38, 30)         # 木胎
WOOD_HI = (96, 68, 48)      # 木 · 受光面
IVORY = (239, 230, 214)     # #EFE6D6 白 · 绢
GOLD = (201, 164, 76)       # #C9A44C 黄 · 金线
GOLD_HI = (224, 185, 100)   # #E0B964
AZURE = (94, 140, 151)      # #5E8C97 青 · 石青
VERM = (192, 80, 63)        # #C0503F 赤 · 朱

# 七名成员的纬线色（与 data/members.js 的 MEMBER_DEFS.color 一致）
MEMBER_COLORS = [
    (200, 85, 61), (47, 143, 138), (201, 162, 39), (196, 106, 58),
    (90, 143, 94), (122, 107, 181), (74, 127, 168),
]


def save(image: Image.Image, name: str, quality: int = 86) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    image.save(path, "WEBP", quality=quality, method=6)
    print(f"  {name}.webp  {image.size[0]}x{image.size[1]}  {path.stat().st_size // 1024} KB")


def new(size: tuple[int, int]) -> Image.Image:
    return Image.new("RGBA", size, (0, 0, 0, 0))


def vgrad(size, stops) -> Image.Image:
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


def hgrad(size, stops, alpha=255) -> Image.Image:
    """横向线性渐变（RGBA），用于「晕裥炫色」的色阶退晕。"""
    w, h = size
    xs = np.linspace(0.0, 1.0, w)
    ts = np.array([s[0] for s in stops])
    cols = np.array([s[1] for s in stops], dtype=np.float64)
    out = np.empty((w, 4), dtype=np.float64)
    for c in range(3):
        out[:, c] = np.interp(xs, ts, cols[:, c])
    out[:, 3] = alpha
    arr = np.broadcast_to(out[None, :, :], (h, w, 4)).astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def radial_glow(size, color, peak=255, power=1.35, squash=1.0) -> Image.Image:
    """径向光晕（RGBA）。衰减 (1-d)^power —— 过陡就只剩一个点。"""
    w, h = size
    y, x = np.mgrid[0:h, 0:w]
    d = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2) * squash)
    d = np.clip(d, 0, 1)
    a = ((1.0 - d) ** power) * peak
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[..., 0], rgba[..., 1], rgba[..., 2] = color
    rgba[..., 3] = np.clip(a, 0, 255).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def vignette(image, strength=0.55) -> Image.Image:
    w, h = image.size
    y, x = np.mgrid[0:h, 0:w]
    d = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2))
    factor = 1.0 - strength * np.clip(d - 0.45, 0, 1) ** 1.6
    arr = np.asarray(image.convert("RGB"), dtype=np.float64) * factor[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def add_grain(image, amount=3.2, seed=7) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = np.asarray(image.convert("RGB"), dtype=np.float64)
    arr += rng.normal(0, amount, arr.shape[:2])[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def edge_fade(image, margin=0.14, power=1.6) -> Image.Image:
    """四周 alpha 化开，避免素材贴到别的底色上露出矩形边。"""
    w, h = image.size
    y, x = np.mgrid[0:h, 0:w]
    fx = np.clip(np.minimum(x, w - 1 - x) / (w * margin), 0, 1) ** power
    fy = np.clip(np.minimum(y, h - 1 - y) / (h * margin), 0, 1) ** power
    arr = np.asarray(image.convert("RGBA"), dtype=np.float64)
    arr[..., 3] *= (fx * fy)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


# ──────────────────────────────────────────────────────────────
# 织物质感：斜纹地 + 晕裥 + 团窠（可平铺，供 CSS background-repeat）
# ──────────────────────────────────────────────────────────────
def weave_field(size, period=7, float_ratio=0.46, seed=3):
    """斜纹（twill）光照场：返回 0..1 的 float，float=亮起的浮长线。

    真实斜纹是「几上几下」的斜向阶梯，所以用 (x+2y) 的模数做台阶，
    再叠加一点行内抖动，避免看起来像规则的斜条纹纸。
    """
    w, h = size
    y, x = np.mgrid[0:h, 0:w]
    step = (x + 2 * y) % period
    lit = 1.0 - np.clip(np.abs(step - period * float_ratio) / (period * 0.5), 0, 1)
    lit = lit ** 1.4
    # 纬向轻微疏密（打纬不可能是完美的）
    rng = np.random.default_rng(seed)
    row = rng.normal(0, 0.06, h)[:, None]
    return np.clip(lit + row, 0, 1)


def make_bg_forest(size=(1400, 700)) -> Image.Image:
    """织纹绢面：玄底 + 斜纹浮长 + 晕裥色带 + 团窠暗花。

    这张是全库最「材质」的一张：布面推进、光泽流淌都靠它的纹理承载。
    """
    w, h = size
    base = vgrad(size, [
        (0.00, (26, 21, 33)),
        (0.42, (31, 25, 39)),
        (0.72, (28, 22, 35)),
        (1.00, (23, 19, 29)),
    ]).convert("RGBA")

    # ① 斜纹浮长：金线在浮长处受光
    lit = weave_field(size)
    arr = np.asarray(base, dtype=np.float64)
    for c in range(3):
        arr[..., c] += lit * (GOLD[c] * 0.30)
    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")

    # ② 晕裥炫色：横向色阶退晕（青 → 金 → 朱 → 青），极低 alpha
    #    蜀锦的看家本领，色与色之间是「晕」不是「界」。
    yun = hgrad(size, [
        (0.00, AZURE), (0.22, (150, 150, 120)), (0.40, GOLD),
        (0.54, (180, 130, 80)), (0.68, VERM), (0.84, (120, 100, 120)),
        (1.00, AZURE),
    ], alpha=30)
    base = Image.alpha_composite(base, yun)

    # ③ 团窠暗花：唐代蜀锦的圆形循环构图（连珠环 + 花瓣）
    roundel = new((360, 360))
    rd = ImageDraw.Draw(roundel, "RGBA")
    cx = cy = 180
    for r, a, wd in ((148, 90, 2), (126, 60, 1), (86, 74, 2), (46, 96, 3)):
        rd.ellipse((cx - r, cy - r, cx + r, cy + r), outline=GOLD + (a,), width=wd)
    for k in range(8):  # 八出团花
        ang = k * math.pi / 4
        px, py = cx + math.cos(ang) * 62, cy + math.sin(ang) * 62
        rd.ellipse((px - 17, py - 17, px + 17, py + 17), outline=GOLD + (82,), width=2)
        rd.ellipse((px - 6, py - 6, px + 6, py + 6), fill=VERM + (70,))
    for k in range(36):  # 连珠环
        ang = k * math.tau / 36
        px, py = cx + math.cos(ang) * 137, cy + math.sin(ang) * 137
        rd.ellipse((px - 4, py - 4, px + 4, py + 4), fill=IVORY + (56,))
    roundel = roundel.filter(ImageFilter.GaussianBlur(0.6))

    tuft = Image.new("RGBA", size, (0, 0, 0, 0))
    step_x, step_y = 350, 350
    for iy, yy in enumerate(range(-60, h + 350, step_y)):
        for ix, xx in enumerate(range(-60, w + 350, step_x)):
            tuft.alpha_composite(roundel, (xx + (ix % 2) * step_x // 2, yy + (iy % 2) * step_y // 2))
    ta = np.asarray(tuft, dtype=np.float64)
    ta[..., 3] *= 0.42
    base = Image.alpha_composite(base, Image.fromarray(np.clip(ta, 0, 255).astype(np.uint8), "RGBA"))

    # ④ 纬向一行行极淡的「织口」横线（打纬痕）
    gd = ImageDraw.Draw(base, "RGBA")
    for y0 in range(0, h, 24):
        gd.line([(0, y0), (w, y0)], fill=(0, 0, 0, 26), width=1)
        gd.line([(0, y0 + 1), (w, y0 + 1)], fill=GOLD + (12,), width=1)

    return add_grain(base.convert("RGB"), 2.4, seed=5)


# ──────────────────────────────────────────────────────────────
# 机房：花楼织机（hero_hall / bg_main 共用同一个造机函数）
# ──────────────────────────────────────────────────────────────
def draw_room(size, *, horizon=0.60, vpx=0.40, machine=(0.50, 0.96),
              cloth=True, window=True, lamp=True, warmth=1.0):
    """夜里的花楼机房。

    「花楼」是真实形制：四柱立起一座木塔，塔顶横梁垂下成百上千根提花纤绳，
    拽花工坐在上面提经；下面织手投梭。
    这里只画结构与光——经线、梭子、布面推进由 CSS 层实时绘制。
    """
    w, h = size
    base = vgrad(size, [
        (0.00, (18, 14, 23)),
        (0.34, (26, 21, 31)),
        (1.00, (20, 16, 25)),
    ]).convert("RGBA")

    # ① 木地板：从灭点放射的板缝
    floor = new(size)
    fd = ImageDraw.Draw(floor, "RGBA")
    vy = h * horizon
    vx = w * vpx
    for x0 in range(-w, 2 * w, 58):
        fd.line([(x0, h + 30), (vx, vy)], fill=WOOD_HI + (46,), width=2)
    n = 26
    for i in range(1, n + 1):
        t = i / n
        y = vy + (h - vy + 40) * (t ** 2.3)
        if y > h + 30:
            break
        fd.line([(0, y), (w, y)], fill=(0, 0, 0, 40), width=2)
    arr = np.asarray(floor, dtype=np.float64)
    ys = np.arange(h)[:, None]
    arr[..., 3] *= np.clip((ys - vy) / (h - vy), 0, 1) ** 1.2
    base = Image.alpha_composite(base, Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA"))

    # ② 左墙高窗：夜里是唯一冷光，与工作灯的暖光对冲
    if window:
        wx0, wx1 = w * 0.055, w * 0.215
        wy0, wy1 = h * 0.10, h * 0.60
        win = Image.new("RGBA", size, (0, 0, 0, 0))
        pd = ImageDraw.Draw(win, "RGBA")
        pd.rectangle((wx0, wy0, wx1, wy1), fill=(38, 44, 58, 255))
        # 窗外远城：一排排冷点 + 一条地平雾
        rng = np.random.default_rng(9)
        for _ in range(220):
            px = rng.uniform(wx0 + 4, wx1 - 4)
            py = rng.uniform(wy0 + 24, wy1 - 4)
            a = int(rng.uniform(30, 120))
            pd.point((px, py), fill=(196, 210, 226, a))
        pd.rectangle((wx0, wy0, wx1, wy0 + 26), fill=(24, 28, 38, 255))
        # 窗棂：一竖两横
        for xm in (wx0 + (wx1 - wx0) / 2,):
            pd.line([(xm, wy0), (xm, wy1)], fill=(30, 24, 32, 235), width=6)
        for ym in (wy0 + (wy1 - wy0) * 0.38, wy0 + (wy1 - wy0) * 0.72):
            pd.line([(wx0, ym), (wx1, ym)], fill=(30, 24, 32, 235), width=5)
        pd.rectangle((wx0, wy0, wx1, wy1), outline=(26, 21, 29, 255), width=9)
        base = Image.alpha_composite(base, win)
        # 窗口溢出的冷光
        base.alpha_composite(
            radial_glow((int(w * 0.42), int(h * 0.60)), (150, 172, 200), peak=30, power=1.9),
            (int(wx0 - w * 0.12), int(wy0 - h * 0.10)))

    # ③ 机架：两前柱两后柱 + 顶梁 + 花楼横档
    mx0, mx1 = w * machine[0], w * machine[1]
    mw = mx1 - mx0
    top = h * 0.085
    frame = new(size)
    dr = ImageDraw.Draw(frame, "RGBA")

    def post(x, wide, y0, y1, lit_side=True):
        dr.rectangle((x, y0, x + wide, y1), fill=(30, 23, 28, 255))
        if lit_side:
            dr.rectangle((x, y0, x + wide * 0.34, y1), fill=(66, 47, 38, 210))
        dr.rectangle((x + wide * 0.80, y0, x + wide, y1), fill=(14, 11, 15, 190))

    post(mx0, mw * 0.030, top, h * 0.93)
    post(mx1 - mw * 0.030, mw * 0.030, top, h * 0.93)
    # 后柱（更暗更细，给出纵深）
    post(mx0 + mw * 0.16, mw * 0.014, top + h * 0.05, h * 0.80, lit_side=False)
    post(mx1 - mw * 0.18, mw * 0.014, top + h * 0.05, h * 0.80, lit_side=False)
    # 顶梁 / 花楼横档
    dr.rectangle((mx0, top, mx1, top + h * 0.030), fill=(34, 26, 30, 255))
    dr.rectangle((mx0, top, mx1, top + h * 0.010), fill=(84, 60, 44, 235))
    dr.rectangle((mx0 + mw * 0.02, h * 0.245, mx1 - mw * 0.02, h * 0.245 + h * 0.014),
                 fill=(40, 30, 32, 245))
    # 斜撑（大花楼的斜梁，让结构不像几根直棍）
    dr.line([(mx0 + mw * 0.03, h * 0.245), (mx0 + mw * 0.20, top + h * 0.03)],
            fill=(52, 38, 34, 210), width=max(2, int(w * 0.003)))
    dr.line([(mx1 - mw * 0.03, h * 0.245), (mx1 - mw * 0.20, top + h * 0.03)],
            fill=(52, 38, 34, 210), width=max(2, int(w * 0.003)))
    base = Image.alpha_composite(base, frame)

    # ④ 提花纤绳：花楼的主特征——顶部垂下的整片细绳
    cords = Image.new("RGBA", size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(cords, "RGBA")
    rng = np.random.default_rng(21)
    n_cord = 132
    for i in range(n_cord):
        fx = mx0 + mw * 0.06 + (mx1 - mx0) * 0.88 * i / (n_cord - 1)
        # 轻微歪斜：真实纤绳不会笔直
        bend = rng.uniform(-w * 0.004, w * 0.004)
        y1 = h * 0.245 + rng.uniform(-h * 0.006, h * 0.006)
        a = int(rng.uniform(46, 104))
        cd.line([(fx, top + h * 0.030), (fx + bend, y1)], fill=IVORY + (a,), width=1)
    # 纤绳尾端的横压线（花本所在的横杆）
    cd.rectangle((mx0 + mw * 0.05, h * 0.245 - 3, mx1 - mw * 0.05, h * 0.245 + 5),
                 fill=(46, 34, 34, 200))
    base = Image.alpha_composite(base, cords.filter(ImageFilter.GaussianBlur(0.5)))

    # ⑤ 经线：从花本横杆垂到织口。给 CSS 打底的一层「软经线」，
    #    真正清晰的那组线由 .bc-warp 画，两者密度不同，不会打架。
    warp = Image.new("RGBA", size, (0, 0, 0, 0))
    wd = ImageDraw.Draw(warp, "RGBA")
    y_top, y_cloth = h * 0.245, h * 0.70
    for i in range(96):
        fx = mx0 + mw * 0.055 + (mx1 - mx0) * 0.89 * i / 95
        wd.line([(fx, y_top), (fx, y_cloth)], fill=(196, 178, 148, 30), width=1)
    base = Image.alpha_composite(base, warp.filter(ImageFilter.GaussianBlur(0.9)))

    # ⑥ 已织出的锦：布面是画面里最亮的东西（唯一被灯照亮的成品）
    if cloth:
        band_top, band_bot = h * 0.70, h * 0.775
        band = vgrad((int(mw * 0.94), int(band_bot - band_top)), [
            (0.00, (96, 78, 55)),
            (0.18, (150, 122, 74)),
            (0.52, (118, 90, 58)),
            (0.78, (168, 136, 84)),
            (1.00, (74, 58, 44)),
        ]).convert("RGBA")
        # 布面上的织纹：用斜纹场压出层次
        lit = weave_field((int(mw * 0.94), int(band_bot - band_top)), period=5)
        arr = np.asarray(band, dtype=np.float64)
        for c in range(3):
            arr[..., c] *= (0.72 + 0.55 * lit)
        band = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
        base.alpha_composite(band, (int(mx0 + mw * 0.03), int(band_top)))
        # 金包边：上下各一条金线（云锦「金打头」）
        gd = ImageDraw.Draw(base, "RGBA")
        gd.line([(mx0 + mw * 0.03, band_top), (mx1 - mw * 0.03, band_top)],
                fill=GOLD_HI + (190,), width=2)
        gd.line([(mx0 + mw * 0.03, band_bot), (mx1 - mw * 0.03, band_bot)],
                fill=GOLD + (150,), width=2)
        # 布轴：布从机前卷过去
        gd.line([(mx0 + mw * 0.03, h * 0.815), (mx1 - mw * 0.03, h * 0.815)],
                fill=(58, 42, 34, 235), width=max(3, int(h * 0.012)))

    # ⑦ 工作灯：唯一暖源。灯罩 + 锥形光，把布面点亮
    if lamp:
        lx, ly = w * 0.545, h * 0.055
        cone = Image.new("RGBA", size, (0, 0, 0, 0))
        cdw = ImageDraw.Draw(cone, "RGBA")
        cdw.polygon([(lx - w * 0.020, ly + h * 0.02),
                     (lx + w * 0.020, ly + h * 0.02),
                     (lx + w * 0.30, h * 0.86),
                     (lx - w * 0.30, h * 0.86)],
                    fill=(255, 214, 150, 26))
        cone = cone.filter(ImageFilter.GaussianBlur(w * 0.035))
        base = Image.alpha_composite(base, cone)
        # 灯体
        ld = ImageDraw.Draw(base, "RGBA")
        ld.line([(lx, 0), (lx, ly - h * 0.012)], fill=(36, 28, 30, 240), width=2)
        ld.polygon([(lx - w * 0.026, ly + h * 0.018), (lx + w * 0.026, ly + h * 0.018),
                    (lx + w * 0.014, ly - h * 0.014), (lx - w * 0.014, ly - h * 0.014)],
                   fill=(48, 36, 32, 255))
        ld.polygon([(lx - w * 0.026, ly + h * 0.018), (lx + w * 0.026, ly + h * 0.018),
                    (lx + w * 0.024, ly + h * 0.026), (lx - w * 0.024, ly + h * 0.026)],
                   fill=GOLD_HI + (170,))
        # 灯泡与光晕
        base.alpha_composite(
            radial_glow((int(w * 0.34), int(h * 0.42)), (255, 206, 138),
                        peak=int(120 * warmth), power=1.5),
            (int(lx - w * 0.17), int(ly - h * 0.10)))
        base.alpha_composite(
            radial_glow((int(w * 0.05), int(h * 0.05)), (255, 244, 216),
                        peak=235, power=1.0),
            (int(lx - w * 0.025), int(ly - h * 0.002)))

    # ⑧ 空气感：灯下的浮尘光柱（静态版，动态交给粒子）
    base.alpha_composite(
        radial_glow((int(w * 0.60), int(h * 0.80)), (255, 226, 172), peak=16, power=1.8),
        (int(w * 0.22), int(h * 0.06)))

    out = vignette(base.convert("RGB"), 0.52)
    return add_grain(out, 2.6, seed=13)


def make_hero_hall(size=(1792, 1008)) -> Image.Image:
    """首页整屏：左半留给菜单（更暗），右侧木塔与垂绳是主角。"""
    img = draw_room(size, horizon=0.60, vpx=0.40, machine=(0.50, 0.96),
                    cloth=False, window=True, lamp=True)
    # 左侧压暗通道：与围炉/秋分同一条铁律——给文字让出一条暗路
    w, h = size
    xs = np.linspace(0, 1, w)[None, :]
    shade = np.clip(1.0 - xs / 0.62, 0, 1) ** 1.5 * 0.55
    arr = np.asarray(img, dtype=np.float64) * (1.0 - shade[..., None])
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def make_bg_main(size=(1536, 864)) -> Image.Image:
    """游戏内全景 / 卡池横幅：更横、更暖，布面完整可见。"""
    return draw_room(size, horizon=0.58, vpx=0.34, machine=(0.42, 0.94),
                     cloth=True, window=True, lamp=True, warmth=1.1)


# ──────────────────────────────────────────────────────────────
# 窗外：夜里的远城
# ──────────────────────────────────────────────────────────────
def make_bg_mtn(size=(1400, 760)) -> Image.Image:
    w, h = size
    base = vgrad(size, [
        (0.00, (14, 17, 28)),
        (0.42, (22, 27, 40)),
        (0.56, (34, 34, 44)),
        (1.00, (16, 14, 20)),
    ]).convert("RGBA")

    gd = ImageDraw.Draw(base, "RGBA")
    # 屋脊剪影：三层，越远越淡
    rng = np.random.default_rng(31)
    for layer, (yy, tone, a) in enumerate((
            (0.62, (26, 28, 38), 190), (0.70, (18, 19, 27), 235), (0.80, (11, 11, 16), 255))):
        pts = [(0, h)]
        x = 0
        while x < w:
            bw = rng.uniform(w * 0.03, w * 0.10)
            bh = rng.uniform(h * 0.02, h * 0.10) * (1 - layer * 0.22)
            pts += [(x, h * yy), (x, h * yy - bh), (x + bw, h * yy - bh), (x + bw, h * yy)]
            x += bw
        pts.append((w, h))
        gd.polygon(pts, fill=tone + (a,))
        # 窗灯
        for _ in range(int(w * 0.16)):
            px = rng.uniform(0, w)
            py = rng.uniform(h * yy - h * 0.075, h * yy - h * 0.006)
            r = rng.uniform(0.8, 2.4)
            warm = rng.random() < 0.72
            col = (255, 206, 140) if warm else (170, 205, 220)
            gd.ellipse((px - r, py - r, px + r, py + r), fill=col + (int(rng.uniform(70, 190)),))

    base.alpha_composite(
        radial_glow((int(w * 0.9), int(h * 0.5)), (120, 140, 176), peak=26, power=1.8, squash=0.55),
        (int(w * 0.05), int(h * 0.05)))
    out = add_grain(base.convert("RGB"), 2.0, seed=17).convert("RGBA")
    return edge_fade(out, 0.10, 1.4)


# ──────────────────────────────────────────────────────────────
# 垂线束 + 布轴（deco）
# ──────────────────────────────────────────────────────────────
def make_deco(size=(900, 1400)) -> Image.Image:
    w, h = size
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    rng = np.random.default_rng(41)
    # 垂下的金线束：自顶部聚拢，中部散开，末端汇到一根木压条
    x_top, x_bot = w * 0.50, w * 0.50
    y_beam = h * 0.74
    for i in range(38):
        t = i / 37
        xt = x_top + (t - 0.5) * w * 0.10
        xb = x_top + (t - 0.5) * w * 0.62
        sag = math.sin(t * math.pi) * w * 0.02
        mid = ((xt + xb) / 2 + sag + rng.uniform(-2, 2), (h * 0.06 + y_beam) / 2)
        a = int(rng.uniform(60, 150))
        d.line([(xt, h * 0.03), mid, (xb, y_beam)], fill=GOLD + (a,), width=1)
        d.line([(xt, h * 0.03), mid, (xb, y_beam)], fill=GOLD_HI + (a // 3,), width=1)
    # 木压条
    d.rounded_rectangle((x_bot - w * 0.30, y_beam, x_bot + w * 0.30, y_beam + h * 0.018),
                        radius=6, fill=(58, 41, 32, 245))
    d.line([(x_bot - w * 0.30, y_beam + 2), (x_bot + w * 0.30, y_beam + 2)],
           fill=GOLD_HI + (120,), width=1)
    # 布轴：压条下卷起的一匹锦
    bw, bh = w * 0.52, h * 0.135
    bx, by = x_bot - bw / 2, y_beam + h * 0.030
    bolt = vgrad((int(bw), int(bh)), [
        (0.00, (86, 64, 48)), (0.16, (178, 142, 88)), (0.34, (128, 98, 62)),
        (0.58, (196, 158, 96)), (0.80, (104, 78, 52)), (1.00, (66, 50, 40)),
    ]).convert("RGBA")
    lit = weave_field((int(bw), int(bh)), period=5)
    arr = np.asarray(bolt, dtype=np.float64)
    for c in range(3):
        arr[..., c] *= (0.74 + 0.52 * lit)
    bolt = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    layer.alpha_composite(bolt, (int(bx), int(by)))
    # 金包边
    d.line([(bx, by), (bx + bw, by)], fill=GOLD_HI + (170,), width=2)
    d.line([(bx, by + bh), (bx + bw, by + bh)], fill=GOLD + (110,), width=1)
    # 布端垂下的散絮
    for i in range(9):
        fx = bx + bw * (0.06 + 0.88 * i / 8) + rng.uniform(-4, 4)
        d.line([(fx, by + bh), (fx + rng.uniform(-10, 10), by + bh + rng.uniform(30, 90))],
               fill=IVORY + (int(rng.uniform(20, 46)),), width=1)
    return layer.filter(ImageFilter.GaussianBlur(0.4))


# ──────────────────────────────────────────────────────────────
# 木梭（fig_hero）——CSS 会整块移动它，所以绝不能把轨道/经线画进去
# ──────────────────────────────────────────────────────────────
def make_fig_hero(size=(760, 220)) -> Image.Image:
    w, h = size
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    cy = h * 0.50
    # 梭身：两端尖、中间鼓的船形
    body = [
        (w * 0.045, cy), (w * 0.16, cy - h * 0.17), (w * 0.40, cy - h * 0.215),
        (w * 0.62, cy - h * 0.195), (w * 0.86, cy - h * 0.11),
        (w * 0.955, cy), (w * 0.86, cy + h * 0.11),
        (w * 0.62, cy + h * 0.195), (w * 0.40, cy + h * 0.215), (w * 0.16, cy + h * 0.17),
    ]
    d.polygon(body, fill=(62, 44, 34, 255))
    # 上缘受光
    d.polygon([(w * 0.05, cy), (w * 0.17, cy - h * 0.16), (w * 0.40, cy - h * 0.20),
               (w * 0.62, cy - h * 0.18), (w * 0.85, cy - h * 0.10)],
              fill=(118, 84, 56, 235))
    # 下缘阴影
    d.polygon([(w * 0.05, cy), (w * 0.17, cy + h * 0.16), (w * 0.40, cy + h * 0.20),
               (w * 0.62, cy + h * 0.18), (w * 0.85, cy + h * 0.10)],
              fill=(26, 19, 18, 210))
    # 中缝：掏出的一道槽，里面是一线金光
    d.rounded_rectangle((w * 0.30, cy - h * 0.045, w * 0.70, cy + h * 0.045),
                        radius=int(h * 0.045), fill=(28, 20, 18, 255))
    d.line([(w * 0.33, cy), (w * 0.67, cy)], fill=GOLD_HI + (215,), width=3)
    d.line([(w * 0.33, cy - 3), (w * 0.67, cy - 3)], fill=GOLD + (120,), width=1)
    # 金包边：两端各一道
    for t in (0.115, 0.905):
        d.line([(w * t, cy - h * 0.20), (w * t, cy + h * 0.20)], fill=GOLD + (185,), width=4)
    # 铁头：真实的梭子只有梭尖加了铁（蜀锦史料：上千个零件里唯有梭子用铁）
    d.polygon([(w * 0.905, cy - h * 0.105), (w * 0.955, cy),
               (w * 0.905, cy + h * 0.105)], fill=(112, 116, 124, 255))
    d.line([(w * 0.912, cy - h * 0.09), (w * 0.948, cy)], fill=(196, 202, 210, 180), width=2)
    # 竹木纤维的细纹
    rng = np.random.default_rng(53)
    for _ in range(26):
        y0 = rng.uniform(cy - h * 0.18, cy + h * 0.18)
        x0 = rng.uniform(w * 0.10, w * 0.80)
        d.line([(x0, y0), (x0 + rng.uniform(20, 90), y0 + rng.uniform(-1.5, 1.5))],
               fill=(20, 14, 12, int(rng.uniform(20, 50))), width=1)
    return layer.filter(ImageFilter.GaussianBlur(0.35))


# ──────────────────────────────────────────────────────────────
# 金屑与落绒（fx_ink）
# ──────────────────────────────────────────────────────────────
def make_fx_ink(size=(1024, 1024)) -> Image.Image:
    s = size[0]
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    rng = np.random.default_rng(61)
    c = s / 2
    # 中心密、外圈疏的金屑
    for _ in range(1500):
        r = abs(rng.normal(0, 1)) * s * 0.18
        ang = rng.uniform(0, math.tau)
        px, py = c + math.cos(ang) * r, c + math.sin(ang) * r
        if not (0 < px < s and 0 < py < s):
            continue
        rad = rng.uniform(0.6, 2.6)
        a = int(np.clip(rng.uniform(40, 190) * (1 - r / (s * 0.62)), 8, 210))
        col = GOLD_HI if rng.random() < 0.62 else GOLD
        d.ellipse((px - rad, py - rad, px + rad, py + rad), fill=col + (a,))
    # 几片大一点的箔屑
    for _ in range(46):
        r = abs(rng.normal(0, 1)) * s * 0.16
        ang = rng.uniform(0, math.tau)
        px, py = c + math.cos(ang) * r, c + math.sin(ang) * r
        w0, h0 = rng.uniform(3, 9), rng.uniform(1.5, 4)
        rot = rng.uniform(0, math.pi)
        pts = []
        for dx, dy in ((-w0, -h0), (w0, -h0), (w0, h0), (-w0, h0)):
            pts.append((px + dx * math.cos(rot) - dy * math.sin(rot),
                        py + dx * math.sin(rot) + dy * math.cos(rot)))
        d.polygon(pts, fill=GOLD_HI + (int(rng.uniform(70, 160)),))
    # 落绒：极细的弯曲绒毛，几缕就够
    for _ in range(24):
        px = rng.uniform(s * 0.12, s * 0.88)
        py = rng.uniform(s * 0.12, s * 0.88)
        pts = [(px, py)]
        for _ in range(rng.integers(4, 8)):
            px += rng.uniform(-14, 14)
            py += rng.uniform(6, 20)
            pts.append((px, py))
        d.line(pts, fill=IVORY + (int(rng.uniform(18, 46)),), width=1)
    return layer.filter(ImageFilter.GaussianBlur(0.5))


# ──────────────────────────────────────────────────────────────
# 工作灯光晕（fx_moon）
# ──────────────────────────────────────────────────────────────
def make_fx_moon(size=(720, 720)) -> Image.Image:
    s = size[0]
    outer = radial_glow((s, s), (255, 202, 132), peak=190, power=1.35)
    inner = radial_glow((int(s * 0.42), int(s * 0.42)), (255, 240, 210), peak=235, power=1.0)
    outer.alpha_composite(inner, (int(s * 0.29), int(s * 0.29)))
    return outer


# ──────────────────────────────────────────────────────────────
# 团窠纹章（fx_seal）：连珠环 + 八出团花 + 回纹心
# ──────────────────────────────────────────────────────────────
def make_fx_seal(size=(512, 512)) -> Image.Image:
    s = size[0]
    layer = new(size)
    d = ImageDraw.Draw(layer, "RGBA")
    c = s / 2
    # 外环（金包边）+ 内环
    d.ellipse((26, 26, s - 26, s - 26), outline=GOLD + (185,), width=5)
    d.ellipse((46, 46, s - 46, s - 46), outline=GOLD + (120,), width=2)
    # 连珠环：唐代蜀锦「连珠纹」的圆形循环
    for k in range(40):
        ang = k * math.tau / 40
        px, py = c + math.cos(ang) * (s * 0.5 - 13), c + math.sin(ang) * (s * 0.5 - 13)
        d.ellipse((px - 4.6, py - 4.6, px + 4.6, py + 4.6), fill=IVORY + (150,))
    # 八出团花
    for k in range(8):
        ang = k * math.tau / 8
        px, py = c + math.cos(ang) * 108, c + math.sin(ang) * 108
        d.ellipse((px - 30, py - 30, px + 30, py + 30), outline=IVORY + (120,), width=2)
        d.ellipse((px - 9, py - 9, px + 9, py + 9), fill=VERM + (165,))
    # 团花之间的卷草短线
    for k in range(8):
        ang = k * math.tau / 8 + math.tau / 16
        x1, y1 = c + math.cos(ang) * 66, c + math.sin(ang) * 66
        x2, y2 = c + math.cos(ang) * 96, c + math.sin(ang) * 96
        d.line([(x1, y1), (x2, y2)], fill=GOLD + (120,), width=2)
    # 回纹心：一个小方，四角出四道回纹（不是汉字，避免字体依赖）
    sq = 54
    d.rectangle((c - sq, c - sq, c + sq, c + sq), outline=GOLD_HI + (205,), width=3)
    d.rectangle((c - sq + 9, c - sq + 9, c + sq - 9, c + sq - 9), outline=GOLD + (120,), width=1)
    for ax, ay in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        d.line([(c + ax * sq, c + ay * sq), (c + ax * (sq + 26), c + ay * (sq + 26))],
               fill=GOLD_HI + (170,), width=3)
        d.line([(c + ax * (sq + 26), c + ay * (sq + 8)),
                (c + ax * (sq + 8), c + ay * (sq + 8))], fill=GOLD + (120,), width=2)
    return layer.filter(ImageFilter.GaussianBlur(0.3))


def main() -> int:
    print("procedural:")
    save(make_hero_hall(), "hero_hall", 66)
    save(make_bg_main(), "bg_main", 68)
    save(make_bg_mtn(), "bg_mtn", 84)
    save(make_bg_forest(), "bg_forest", 86)
    save(make_deco(), "deco", 86)
    save(make_fig_hero(), "fig_hero", 90)
    save(make_fx_ink(), "fx_ink", 88)
    save(make_fx_moon(), "fx_moon", 86)
    save(make_fx_seal(), "fx_seal", 90)
    print(f"\n-> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
