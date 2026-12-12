#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""build-audio.py — 程序化编曲：卡池超皮 BGM + 指令战音效
零第三方依赖（仅标准库 wave/struct/math/array），产出 WAV 后用 ffmpeg 转 OGG/MP3。

用法：
  python scripts/build-audio.py          # 生成全部
  python scripts/build-audio.py zhulin   # 只生成指定 id
"""
from __future__ import annotations

import array
import math
import os
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_WAV = ROOT / "src" / "assets" / "audio" / "_wav"
OUT_BGM = ROOT / "src" / "assets" / "audio" / "bgm"
OUT_SFX = ROOT / "src" / "assets" / "audio" / "sfx"
SR = 44100

# ───────────────────────── 基础 DSP ─────────────────────────


def midi_hz(n: float) -> float:
    return 440.0 * (2.0 ** ((n - 69) / 12.0))


def clamp(x: float, a: float = -1.0, b: float = 1.0) -> float:
    return a if x < a else b if x > b else x


class Bus:
    """立体声累加缓冲。"""

    def __init__(self, seconds: float):
        n = int(SR * seconds)
        self.n = n
        self.l = [0.0] * n
        self.r = [0.0] * n

    def add(self, start_s: float, samples_l, samples_r=None):
        i0 = int(start_s * SR)
        if samples_r is None:
            samples_r = samples_l
        for i, (sl, sr) in enumerate(zip(samples_l, samples_r)):
            j = i0 + i
            if 0 <= j < self.n:
                self.l[j] += sl
                self.r[j] += sr

    def normalize(self, peak: float = 0.89):
        m = 1e-9
        for i in range(self.n):
            a = abs(self.l[i])
            b = abs(self.r[i])
            if a > m:
                m = a
            if b > m:
                m = b
        if m < 1e-8:
            return
        g = peak / m
        for i in range(self.n):
            self.l[i] *= g
            self.r[i] *= g

    def soft_clip(self):
        for i in range(self.n):
            self.l[i] = math.tanh(self.l[i] * 1.15)
            self.r[i] = math.tanh(self.r[i] * 1.15)


def adsr(n: int, a: float, d: float, s: float, r: float) -> list[float]:
    """秒为单位的 ADSR，返回 n 个采样点的增益。"""
    a_n = max(1, int(a * SR))
    d_n = max(1, int(d * SR))
    r_n = max(1, int(r * SR))
    s_n = max(0, n - a_n - d_n - r_n)
    env = []
    for i in range(a_n):
        env.append(i / a_n)
    for i in range(d_n):
        env.append(1.0 + (s - 1.0) * (i / d_n))
    for _ in range(s_n):
        env.append(s)
    for i in range(r_n):
        env.append(s * (1.0 - i / r_n))
    while len(env) < n:
        env.append(0.0)
    return env[:n]


def one_pole_lp(x: list[float], cutoff: float) -> list[float]:
    if cutoff >= SR * 0.49:
        return x
    a = math.exp(-2.0 * math.pi * cutoff / SR)
    y = []
    z = 0.0
    for v in x:
        z = (1 - a) * v + a * z
        y.append(z)
    return y


def soft_sine(phase: float) -> float:
    # 轻微谐波，避免纯正弦过「电子」
    return (
        math.sin(phase)
        + 0.18 * math.sin(2 * phase)
        + 0.07 * math.sin(3 * phase)
    )


# ───────────────────────── 乐器 ─────────────────────────


def render_pluck(freq: float, dur: float, amp: float = 0.5, bright: float = 0.55) -> list[float]:
    """拨弦：指数衰减 + 少量谐波，近似古筝/吉他/钢琴混合。"""
    n = int(dur * SR)
    out = [0.0] * n
    # Karplus-Strong 简化版
    period = max(2, int(SR / max(freq, 20.0)))
    buf = [0.0] * period
    for i in range(period):
        buf[i] = (hash(i) % 1000 / 1000.0) * 2 - 1
    # 预滤波使音色更柔
    for _ in range(3):
        buf = [(buf[i] + buf[(i + 1) % period]) * 0.5 for i in range(period)]
    idx = 0
    decay = 0.5 + 0.49 * bright
    for i in range(n):
        cur = buf[idx]
        nxt = buf[(idx + 1) % period]
        v = decay * 0.5 * (cur + nxt)
        buf[idx] = v
        out[i] = cur
        idx = (idx + 1) % period
    # 包络 + 低通收尾
    env = adsr(n, 0.002, max(0.05, dur * 0.35), 0.15, max(0.08, dur * 0.4))
    out = [out[i] * env[i] * amp for i in range(n)]
    return one_pole_lp(out, 2800 + 4000 * bright)


def render_bell(freq: float, dur: float, amp: float = 0.4) -> list[float]:
    """钟/八音盒：非谐波分音。"""
    n = int(dur * SR)
    out = [0.0] * n
    partials = [(1.0, 1.0, 1.0), (2.01, 0.45, 0.7), (3.02, 0.28, 0.5), (4.15, 0.16, 0.35), (5.4, 0.1, 0.25)]
    for mult, a, decay_scale in partials:
        f = freq * mult
        if f > SR * 0.45:
            continue
        w = 2 * math.pi * f / SR
        dec = math.exp(-3.2 * decay_scale * np_damp(dur))
        for i in range(n):
            t = i / SR
            out[i] += a * math.sin(w * i) * math.exp(-t / max(0.08, dur * 0.28 * decay_scale))
    env = adsr(n, 0.004, 0.02, 0.9, max(0.1, dur * 0.5))
    return [out[i] * env[i] * amp for i in range(n)]


def np_damp(dur: float) -> float:
    return max(0.2, dur)


def render_pad(freq: float, dur: float, amp: float = 0.28, detune: float = 0.004) -> list[float]:
    """柔和 pad：三路微失谐 + 慢包络。"""
    n = int(dur * SR)
    out = [0.0] * n
    for k, dt in enumerate((-detune, 0.0, detune)):
        f = freq * (1 + dt)
        w = 2 * math.pi * f / SR
        ph0 = k * 0.7
        for i in range(n):
            out[i] += soft_sine(w * i + ph0) * (0.4 if k != 1 else 0.55)
    env = adsr(n, min(0.45, dur * 0.25), 0.2, 0.75, min(0.6, dur * 0.35))
    out = [out[i] * env[i] * amp / 3.0 for i in range(n)]
    return one_pole_lp(out, 1600)


def render_bass(freq: float, dur: float, amp: float = 0.45) -> list[float]:
    n = int(dur * SR)
    w = 2 * math.pi * freq / SR
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        v = math.sin(w * i) + 0.25 * math.sin(2 * w * i)
        out[i] = v
    env = adsr(n, 0.01, 0.08, 0.7, max(0.08, dur * 0.3))
    out = [out[i] * env[i] * amp for i in range(n)]
    return one_pole_lp(out, 220)


def render_kick(dur: float = 0.28, amp: float = 0.7) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        f = 120 * math.exp(-t * 18) + 42
        ph = 2 * math.pi * f * t  # 近似积分
        # 更准确的相位累加
        out[i] = math.sin(ph) * math.exp(-t * 11)
    return [o * amp for o in out]


def render_hat(dur: float = 0.06, amp: float = 0.18) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    state = 0.4
    for i in range(n):
        # LFSR-ish noise
        state = (state * 1103515245 + 12345) % 2147483648
        noise = (state / 2147483648.0) * 2 - 1
        t = i / SR
        out[i] = noise * math.exp(-t * 55)
    hp = out
    # 简易高通：差分
    y = [0.0] * n
    for i in range(1, n):
        y[i] = hp[i] - hp[i - 1]
    return [v * amp for v in y]


def render_tick(dur: float = 0.03, amp: float = 0.22, freq: float = 3200) -> list[float]:
    n = int(dur * SR)
    w = 2 * math.pi * freq / SR
    out = []
    for i in range(n):
        t = i / SR
        out.append(math.sin(w * i) * math.exp(-t * 90) * amp)
    return out


def render_woodblock(dur: float = 0.1, amp: float = 0.35) -> list[float]:
    n_samples = int(dur * SR)
    out = [0.0] * n_samples
    for i in range(n_samples):
        t = i / SR
        f = 900 * math.exp(-t * 25) + 400
        out[i] = math.sin(2 * math.pi * f * t) * math.exp(-t * 40) * amp
    return out


def render_shaker(dur: float = 0.12, amp: float = 0.12) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    state = 99
    for i in range(n):
        state = (state * 16807) % 2147483647
        noise = (state / 2147483647.0) * 2 - 1
        t = i / SR
        env = math.sin(math.pi * min(1.0, t / dur)) ** 1.5
        out[i] = noise * env * amp
    return one_pole_lp(out, 6000)


def render_noise_texture(dur: float, amp: float = 0.06, cutoff: float = 900, crackle: bool = False) -> list[float]:
    """氛围底噪：火噼啪 / 风 / 电流。"""
    n = int(dur * SR)
    out = [0.0] * n
    state = 12345
    for i in range(n):
        state = (state * 1103515245 + 12345) % 2147483648
        noise = (state / 2147483648.0) * 2 - 1
        out[i] = noise
    out = one_pole_lp(out, cutoff)
    if crackle:
        state = 777
        for _ in range(max(4, int(dur * 14))):
            state = (state * 48271) % 2147483647
            pos = int((state / 2147483647.0) * (n - 80))
            burst = 0.9 if (state % 3 == 0) else 0.45
            for j in range(60):
                if pos + j < n:
                    out[pos + j] += burst * math.exp(-j / 12.0) * (0.5 if j % 2 else -0.5)
    # 慢起伏
    for i in range(n):
        t = i / SR
        lfo = 0.75 + 0.25 * math.sin(2 * math.pi * 0.15 * t)
        out[i] *= lfo * amp
    return out


def render_flute(freq: float, dur: float, amp: float = 0.3) -> list[float]:
    """笛/箫：气声 + 基频 + 轻颤音。"""
    n = int(dur * SR)
    out = [0.0] * n
    vibr = 1.0 + 0.004 * math.sin(2 * math.pi * 5.2)
    for i in range(n):
        t = i / SR
        # 气声
        state = (i * 1103515245 + 12345) % 2147483648
        breath = ((state / 2147483648.0) * 2 - 1) * 0.04
        f = freq * vibr * (1 + 0.002 * math.sin(2 * math.pi * 0.7 * t))
        ph = 2 * math.pi * f * t
        tone = math.sin(ph) + 0.2 * math.sin(2 * ph) + 0.06 * math.sin(3 * ph)
        out[i] = tone + breath
    env = adsr(n, min(0.12, dur * 0.2), 0.1, 0.85, min(0.3, dur * 0.35))
    out = [out[i] * env[i] * amp for i in range(n)]
    return one_pole_lp(out, 3500)


def render_brass_stab(freq: float, dur: float, amp: float = 0.35) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        # 方波感 + 轻微失真
        ph = 2 * math.pi * freq * t
        v = 0.6 * math.sin(ph) + 0.3 * math.sin(3 * ph) * 0.4 + 0.15 * math.sin(5 * ph)
        if freq * t % 1.0 < 0.5:
            v = abs(v) ** 0.85 * (1 if v >= 0 else -1)
        out[i] = v
    env = adsr(n, 0.01, 0.06, 0.7, max(0.05, dur * 0.4))
    out = [out[i] * env[i] * amp for i in range(n)]
    return one_pole_lp(out, 4000)


def render_glass(freq: float, dur: float, amp: float = 0.32) -> list[float]:
    """玻璃/残局：极软正弦簇 + 长混响感（用慢衰减模拟）。"""
    n = int(dur * SR)
    out = [0.0] * n
    for mult, a in ((1.0, 1.0), (2.0, 0.35), (2.76, 0.2), (5.4, 0.1)):
        f = freq * mult
        if f > SR * 0.45:
            continue
        w = 2 * math.pi * f / SR
        for i in range(n):
            t = i / SR
            out[i] += a * math.sin(w * i) * math.exp(-t * (2.2 / max(0.3, dur * 0.4)))
    env = adsr(n, 0.01, 0.05, 0.85, max(0.2, dur * 0.55))
    return [out[i] * env[i] * amp for i in range(n)]


def render_pizz(freq: float, dur: float, amp: float = 0.4) -> list[float]:
    """拨奏弦乐。"""
    return render_pluck(freq, dur, amp=amp, bright=0.7)


# ───────────────────────── 简易混响 ─────────────────────────


def schroeder_reverb(bus: Bus, wet: float = 0.14):
    """并联混响：干湿分离，整轨均匀（修复：原先只处理前 12s → 开头发脏）。
       实现用较短反馈 comb，纯 Python 下约 8s/轨。"""
    dry_l = bus.l[:]
    dry_r = bus.r[:]

    def process(ch: list[float]) -> list[float]:
        # 两路 comb + 一路 allpass，反馈较低
        out = ch[:]
        for delay_ms, fb in ((31.1, 0.38), (41.7, 0.32)):
            d = int(SR * delay_ms / 1000)
            buf = [0.0] * d
            bi = 0
            n = len(out)
            for i in range(n):
                y = out[i] + fb * buf[bi]
                buf[bi] = y
                bi += 1
                if bi >= d:
                    bi = 0
                out[i] = y * 0.5
        # 简易 allpass
        d = int(SR * 0.005)
        buf = [0.0] * d
        bi = 0
        g = 0.45
        for i in range(len(out)):
            bufout = buf[bi]
            inp = out[i]
            y = -g * inp + bufout
            buf[bi] = inp + g * y
            bi += 1
            if bi >= d:
                bi = 0
            out[i] = y
        return out

    wet_l = process(dry_l[:])
    wet_r = process(dry_r[:])
    w = wet
    dw = 1.0 - wet
    for i in range(bus.n):
        bus.l[i] = dry_l[i] * dw + wet_l[i] * w
        bus.r[i] = dry_r[i] * dw + wet_r[i] * w


def gentle_limit(bus: Bus, ceiling: float = 0.92):
    """软限幅：只削超 ceiling 的峰，保留中低电平细节（比全局 tanh 干净）。"""
    for i in range(bus.n):
        for ch in (bus.l, bus.r):
            x = ch[i]
            ax = abs(x)
            if ax > ceiling:
                # 超出部分压向 ceiling
                over = ax - ceiling
                ax = ceiling + (1.0 - ceiling) * math.tanh(over / (1.0 - ceiling))
                ch[i] = math.copysign(ax, x)


def stereo_widen(bus: Bus, ms: float = 12.0):
    d = int(SR * ms / 1000)
    for i in range(bus.n - 1, d - 1, -1):
        bus.r[i] = 0.82 * bus.r[i] + 0.18 * bus.l[i - d]


# ───────────────────────── 写文件 ─────────────────────────


def write_wav(path: Path, bus: Bus):
    path.parent.mkdir(parents=True, exist_ok=True)
    frames = bytearray()
    for i in range(bus.n):
        l = int(clamp(bus.l[i]) * 32767)
        r = int(clamp(bus.r[i]) * 32767)
        frames += struct.pack("<hh", l, r)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(bytes(frames))


def ffmpeg_convert(src: Path, dst: Path, codec_args: list[str]):
    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), *codec_args, str(dst)]
    subprocess.run(cmd, check=True)


# ───────────────────────── 乐理工具 ─────────────────────────

# 音名 → MIDI
NOTE = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def n(name: str) -> int:
    """'D4' → midi"""
    i = 1
    if len(name) > 1 and name[1] in "#b":
        i = 2
    return NOTE[name[:i]] + 12 * (int(name[i:]) + 1)


def chord_notes(root: int, quality: str) -> list[int]:
    if quality == "maj":
        return [root, root + 4, root + 7]
    if quality == "min":
        return [root, root + 3, root + 7]
    if quality == "maj7":
        return [root, root + 4, root + 7, root + 11]
    if quality == "min7":
        return [root, root + 3, root + 7, root + 10]
    if quality == "sus2":
        return [root, root + 2, root + 7]
    if quality == "sus4":
        return [root, root + 5, root + 7]
    if quality == "dim":
        return [root, root + 3, root + 6]
    if quality == "aug":
        return [root, root + 4, root + 8]
    if quality == "7":
        return [root, root + 4, root + 7, root + 10]
    return [root, root + 4, root + 7]


# ───────────────────────── 各曲目 ─────────────────────────
# 结构约定：bar = 小节，beat 秒 = 60/bpm
# 每首 8 小节循环，听感「耐听」= 低密度 + 稳和声 + 旋律留白


def place_pad(bus: Bus, t0: float, beat: float, root: int, qual: str, bars: int = 1, amp: float = 0.26):
    dur = bars * 4 * beat
    for k, midi in enumerate(chord_notes(root, qual)):
        pan_l = 1.0 if k % 2 == 0 else 0.75
        pan_r = 0.75 if k % 2 == 0 else 1.0
        samples = render_pad(midi_hz(midi), dur, amp=amp)
        # 简单声像
        bus.add(t0, [s * pan_l for s in samples], [s * pan_r for s in samples])


def place_bass(bus: Bus, t0: float, beat: float, root: int, pattern: str = "1---1---", amp: float = 0.42):
    """pattern: 每拍一个字符，1=弹根音 5=五度 o=休止"""
    for i, ch in enumerate(pattern[:4]):
        if ch == "o" or ch == "-":
            continue
        midi = root - 12 if ch == "1" else (root - 12 + 7 if ch == "5" else root - 12)
        s = render_bass(midi_hz(midi), beat * 0.9, amp=amp)
        bus.add(t0 + i * beat, s)


def place_melody(bus: Bus, t0: float, beat: float, notes: list[tuple[float, float, int, str]], amp: float = 0.42, instrument: str = "pluck", pan: float = 0.5):
    """notes: (beat_offset, dur_beats, midi, instrument)"""
    for off, db, midi, inst in notes:
        dur = db * beat
        if inst == "pluck":
            s = render_pluck(midi_hz(midi), dur + 0.15, amp=amp, bright=0.6)
        elif inst == "bell":
            s = render_bell(midi_hz(midi), dur + 0.4, amp=amp)
        elif inst == "flute":
            s = render_flute(midi_hz(midi), dur, amp=amp)
        elif inst == "glass":
            s = render_glass(midi_hz(midi), dur + 0.3, amp=amp)
        elif inst == "pizz":
            s = render_pizz(midi_hz(midi), dur, amp=amp)
        elif inst == "brass":
            s = render_brass_stab(midi_hz(midi), dur, amp=amp)
        else:
            s = render_pluck(midi_hz(midi), dur, amp=amp)
        # 声像：旋律略偏中
        gl = math.sqrt(1 - pan) * 1.4
        gr = math.sqrt(pan) * 1.4
        bus.add(t0 + off * beat, [x * gl for x in s], [x * gr for x in s])


def place_perc(bus: Bus, t0: float, beat: float, bars: int, style: str):
    total_beats = bars * 4
    for b in range(total_beats):
        t = t0 + b * beat
        beat_in_bar = b % 4
        eighth = beat * 0.5
        t8 = t + eighth
        if style == "soft":
            if beat_in_bar in (0, 2):
                bus.add(t, render_kick(0.2, 0.42))
            if beat_in_bar == 2:
                bus.add(t, render_shaker(0.1, 0.1))
            bus.add(t, render_hat(0.04, 0.1))
            bus.add(t8, render_hat(0.03, 0.06))
        elif style == "drive":
            # 强律动：四踩 + 反拍军鼓感 + 八分踩镲
            bus.add(t, render_kick(0.18, 0.5))
            if beat_in_bar in (1, 3):
                bus.add(t, render_woodblock(0.06, 0.22))
            bus.add(t, render_hat(0.04, 0.12))
            bus.add(t8, render_hat(0.03, 0.08))
            if beat_in_bar == 3:
                bus.add(t8, render_shaker(0.08, 0.1))
        elif style == "waltz":
            if beat_in_bar == 0:
                bus.add(t, render_kick(0.16, 0.34))
                bus.add(t, render_woodblock(0.07, 0.18))
            bus.add(t + beat, render_woodblock(0.05, 0.14))
            bus.add(t + 2 * beat, render_hat(0.04, 0.1))
            bus.add(t + 3 * beat, render_shaker(0.07, 0.08))
        elif style == "clock":
            bus.add(t, render_tick(0.025, 0.14, 3600 if beat_in_bar == 0 else 3000))
            if beat_in_bar in (0, 2):
                bus.add(t, render_kick(0.16, 0.38))
            bus.add(t8, render_tick(0.02, 0.08, 2400))
        elif style == "bold":
            if beat_in_bar in (0, 2):
                bus.add(t, render_kick(0.18, 0.55))
            if beat_in_bar in (1, 3):
                bus.add(t, render_brass_stab(midi_hz(n("C3") if beat_in_bar == 1 else n("G3")), 0.1, 0.2))
            bus.add(t, render_hat(0.05, 0.12))
            bus.add(t8, render_hat(0.03, 0.08))
        elif style == "park":
            if beat_in_bar in (0, 2):
                bus.add(t, render_kick(0.18, 0.48))
            bus.add(t, render_shaker(0.09, 0.12))
            if beat_in_bar % 2 == 1:
                bus.add(t, render_woodblock(0.06, 0.18))
            bus.add(t8, render_hat(0.03, 0.07))
        elif style == "minimal":
            if beat_in_bar in (0, 2):
                bus.add(t, render_kick(0.2, 0.46))
            bus.add(t, render_hat(0.05, 0.1))
            bus.add(t8, render_hat(0.03, 0.07))
        elif style == "none":
            # 无鼓：极轻八分沙锤撑律动，避免“阴间”空拍
            if beat_in_bar % 2 == 0:
                bus.add(t, render_shaker(0.08, 0.055))
            else:
                bus.add(t8, render_shaker(0.06, 0.035))
        elif style == "ornate":
            if beat_in_bar in (0, 2):
                bus.add(t, render_kick(0.18, 0.4))
            bus.add(t, render_shaker(0.08, 0.1))
            if beat_in_bar == 2:
                bus.add(t, render_woodblock(0.055, 0.16))
            bus.add(t8, render_hat(0.03, 0.07))
        elif style == "cozy":
            # 围炉：轻快小鼓 + 铃，不再是葬礼感
            if beat_in_bar in (0, 2):
                bus.add(t, render_kick(0.18, 0.4))
            if beat_in_bar == 2:
                bus.add(t, render_woodblock(0.06, 0.16))
            bus.add(t, render_hat(0.04, 0.09))
            bus.add(t8, render_shaker(0.07, 0.06))


# ── 具体曲目 ──


# ───────────────────────── 电子编曲引擎（v1.16.1：≥140 BPM · ≥2min） ─────────────────────────
# 结构：intro8 + A16 + B16 + A16 + B16 + A16 + outro8 = 96 bars
# 140 BPM → 96 * 4 * 60/140 ≈ 164s；156 BPM → ≈148s（均 > 120s）

ELECTRO = {
    # id: (bpm, prog_roots_midi, quality_cycle, lead_style, bass_octave_shift)
    "neon":      (148, [n("A2"), n("F2"), n("C3"), n("G2")], ["min","maj","maj","maj"], "saw", -12),
    "cream":     (142, [n("C3"), n("A2"), n("F2"), n("G2")], ["maj","min","maj","maj"], "pluck", -12),
    "zhulin":    (144, [n("D3"), n("C3"), n("F2"), n("G2")], ["min","maj","maj","maj"], "pluck", -12),
    "weilu":     (140, [n("A2"), n("F2"), n("C3"), n("G2")], ["min","maj","maj","maj"], "bell", -12),
    "skyland":   (152, [n("C3"), n("G2"), n("A2"), n("F2")], ["maj","maj","min","maj"], "bell", -12),
    "chunsheng": (146, [n("A2"), n("F2"), n("C3"), n("G2")], ["min","maj","maj","maj"], "pluck", -12),
    "paperstage":(150, [n("F2"), n("C3"), n("D2"), n("C3")], ["maj","maj","min","maj"], "pizz", -12),
    "shengxia":  (156, [n("F2"), n("C3"), n("D2"), n("Bb1")], ["maj","maj","min","maj"], "bell", -12),
    "qiufen":    (144, [n("C3"), n("A2"), n("F2"), n("G2")], ["maj","min","maj","maj"], "pluck", -12),
    "poster":    (154, [n("A2"), n("G2"), n("F2"), n("E2")], ["min","maj","maj","maj"], "brass", -12),
    "enamel":    (148, [n("D3"), n("B2"), n("G2"), n("A2")], ["maj","min","maj","maj"], "pluck", -12),
    "mirror":    (142, [n("D3"), n("Bb2"), n("F2"), n("C3")], ["min","maj","maj","maj"], "glass", -12),
}


def render_saw(freq: float, dur: float, amp: float = 0.28, cutoff: float = 2200) -> list[float]:
    """锯齿波主音：电子 lead（少谐波 + 更低截止，去掉前段毛刺）。"""
    n_samples = int(dur * SR)
    out = [0.0] * n_samples
    w = 2 * math.pi * freq / SR
    for i in range(n_samples):
        ph = (w * i) % (2 * math.pi)
        v = 0.0
        for h in range(1, 6):
            if freq * h > SR * 0.4:
                break
            v += math.sin(ph * h) / (h * 1.35)
        out[i] = v * 0.5
    env = adsr(n_samples, 0.006, 0.05, 0.72, max(0.06, dur * 0.28))
    out = [out[i] * env[i] * amp for i in range(n_samples)]
    return one_pole_lp(out, cutoff)


def render_sub_bass(freq: float, dur: float, amp: float = 0.42) -> list[float]:
    """干净电子 sub：正弦 + 极轻二次谐波（去掉方波感，避免前段发毛）。"""
    n_samples = int(dur * SR)
    out = [0.0] * n_samples
    w = 2 * math.pi * freq / SR
    for i in range(n_samples):
        ph = (w * i) % (2 * math.pi)
        out[i] = math.sin(ph) + 0.12 * math.sin(2 * ph)
    env = adsr(n_samples, 0.006, 0.06, 0.78, max(0.05, dur * 0.22))
    out = [out[i] * env[i] * amp for i in range(n_samples)]
    return one_pole_lp(out, 380)


def render_clap(dur: float = 0.14, amp: float = 0.34) -> list[float]:
    """拍手：噪声簇，略降高频刺耳。"""
    n_samples = int(dur * SR)
    out = [0.0] * n_samples
    state = 99
    for i in range(n_samples):
        state = (state * 1103515245 + 12345) % 2147483648
        noise = (state / 2147483648.0) * 2 - 1
        t = i / SR
        env = math.exp(-t * 32)
        if t < 0.025:
            env = max(env, 0.75 * math.exp(-t * 110))
        out[i] = noise * env * amp
    hp = [out[i] - (out[i - 1] if i else 0) for i in range(n_samples)]
    return one_pole_lp(hp, 4200)


def render_arp_note(freq: float, dur: float, amp: float = 0.24, style: str = "pluck") -> list[float]:
    if style == "saw":
        return render_saw(freq, dur, amp=amp, cutoff=2400)
    if style == "bell":
        return render_bell(freq, dur, amp=amp * 0.85)
    if style == "pizz":
        return render_pizz(freq, dur, amp=amp)
    if style == "brass":
        return render_brass_stab(freq, dur, amp=amp * 0.85)
    if style == "glass":
        return render_glass(freq, dur, amp=amp * 0.9)
    return render_pluck(freq, dur, amp=amp, bright=0.55)


def place_electro_groove(bus: Bus, t0: float, beat: float, bars: int, drop: bool = False):
    """四踩 + 拍手 + 16 分踩镲 + 反拍 open-hat。"""
    total = bars * 4
    for b in range(total):
        t = t0 + b * beat
        bib = b % 4
        bus.add(t, render_kick(0.15, 0.50 if drop else 0.44))
        if bib in (1, 3):
            bus.add(t, render_clap(0.13, 0.34 if drop else 0.28))
        for s in range(4):
            ts = t + s * beat * 0.25
            amp = 0.075 if s % 2 == 0 else 0.045
            if drop and s == 2:
                amp = 0.09
            bus.add(ts, render_hat(0.028, amp))
        if bib % 2 == 1:
            bus.add(t + beat * 0.5, render_shaker(0.06, 0.055 if drop else 0.035))


def place_offbeat_bassline(bus: Bus, t0: float, beat: float, bars: int, root: int, oct_shift: int = -12):
    """电子 offbeat bass：每拍后半。"""
    for b in range(bars * 4):
        t = t0 + b * beat + beat * 0.5
        midi = root + oct_shift + (7 if (b % 8) == 7 else 0)
        bus.add(t, render_sub_bass(midi_hz(midi), beat * 0.4, amp=0.40))
        if b % 2 == 0:
            bus.add(t0 + b * beat, render_sub_bass(midi_hz(root + oct_shift), beat * 0.26, amp=0.24))


def place_pad_chord(bus: Bus, t0: float, beat: float, bars: int, root: int, qual: str, amp: float = 0.16):
    dur = bars * 4 * beat
    for midi in chord_notes(root, qual):
        samples = render_pad(midi_hz(midi), dur, amp=amp, detune=0.006)
        bus.add(t0, samples)


def place_lead_arp(bus: Bus, t0: float, beat: float, bars: int, root: int, qual: str, style: str, amp: float = 0.3):
    """16 分上行/下行琶音。"""
    ch = chord_notes(root, qual)
    # 扩展到八度内音级
    pool = ch + [c + 12 for c in ch] + [c - 12 for c in ch[:1]]
    steps = bars * 16  # 16分
    for i in range(steps):
        # 跳过部分空拍，留呼吸
        if i % 16 in (7, 15) and style != "brass":
            continue
        direction = (i // 16) % 2
        idx = i % len(pool) if direction == 0 else (len(pool) - 1 - (i % len(pool)))
        midi = pool[idx % len(pool)]
        # 高八度 lead
        if style in ("saw", "bell"):
            midi += 12
        t = t0 + i * beat * 0.25
        bus.add(t, render_arp_note(midi_hz(midi), beat * 0.28, amp=amp, style=style))


def place_melody_hook(bus: Bus, t0: float, beat: float, root: int, qual: str, style: str, bars: int = 4, amp: float = 0.34):
    """4 小节钩子旋律（每 8 小节 A 段重复用）。"""
    ch = chord_notes(root, qual)
    # 相对音级索引
    degrees = [0, 2, 4, 5, 4, 2, 0, 2, 4, 7, 5, 4, 2, 0, 2, 4]
    pattern_beats = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5]
    # 两小节动机 ×2（bars 至少 2）
    for rep in range(max(1, bars // 2)):
        base = rep * 8 * beat
        for i, deg in enumerate(degrees):
            if i >= 16:
                break
            midi = ch[deg % len(ch)] + 12 * (deg // len(ch))
            if style in ("saw", "bell"):
                midi += 12
            t = t0 + base + pattern_beats[i] * beat
            bus.add(t, render_arp_note(midi_hz(midi), beat * 0.55, amp=amp, style=style))


def sidechain_pads_on_kick(bus: Bus, beat: float, bars: int):
    """轻量侧链泵感：浅 duck，避免整轨听感被压毛。"""
    steps = bars * 4
    for b in range(steps):
        t0 = int((b * beat) * SR)
        duck_n = int(beat * 0.28 * SR)
        for i in range(duck_n):
            j = t0 + i
            if 0 <= j < bus.n:
                # 0.78 → 1.0，比原先 0.55 温和
                g = 0.78 + 0.22 * (i / max(1, duck_n))
                bus.l[j] *= g
                bus.r[j] *= g


def build_electro(track_id: str) -> Bus:
    bpm, roots, quals, style, oct_shift = ELECTRO[track_id]
    beat = 60.0 / bpm
    # 96 bars structure
    plan = [
        ("intro", 8, False),
        ("A", 16, True),
        ("B", 16, True),
        ("A", 16, True),
        ("B", 16, True),
        ("A", 16, True),
        ("outro", 8, False),
    ]
    total_bars = sum(p[1] for p in plan)
    # 尾部加 2s 混响余量
    bus = Bus(total_bars * 4 * beat + 2.5)

    bar_cursor = 0
    for section, bars, drop in plan:
        t0 = bar_cursor * 4 * beat
        # 和声：每 4 小节轮换
        for bi in range(bars):
            bt = t0 + bi * 4 * beat
            ci = ((bar_cursor + bi) // 4) % len(roots)
            root, qual = roots[ci], quals[ci]
            # pad 每 4 小节
            if bi % 4 == 0:
                pad_amp = 0.08 if section == "intro" else (0.14 if drop else 0.10)
                place_pad_chord(bus, bt, beat, 4, root, qual, amp=pad_amp)
            # bass
            if section != "intro" or bi >= 4:
                place_offbeat_bassline(bus, bt, beat, 4, root, oct_shift)
            # 鼓
            if section == "intro":
                if bi >= 4:
                    place_electro_groove(bus, bt, beat, 4, drop=False)
                elif bi >= 2:
                    for s in range(16):
                        bus.add(bt + s * beat * 0.25, render_hat(0.028, 0.04))
            elif section == "outro":
                if bi < bars - 2:
                    place_electro_groove(bus, bt, beat, 4, drop=False)
                if bi == bars - 2:
                    root0, qual0 = roots[0], quals[0]
                    place_lead_arp(bus, bt, beat, 2, root0, qual0, style, amp=0.18)
            else:
                place_electro_groove(bus, bt, beat, 4, drop=drop)
                if section == "A":
                    if bi % 4 == 0:
                        place_melody_hook(bus, bt, beat, root, qual, style, bars=4, amp=0.26 if drop else 0.22)
                    elif bi % 2 == 1:
                        place_lead_arp(bus, bt, beat, 2, root, qual, style, amp=0.16)
                else:  # B
                    if bi % 4 == 0:
                        place_lead_arp(bus, bt, beat, 4, root, qual, style, amp=0.22)
                    if bi % 8 == 0:
                        place_melody_hook(bus, bt, beat, root, qual, style, bars=2, amp=0.24)
        bar_cursor += bars

    # 后期链：轻侧链 → 并联混响（整轨）→ 加宽 → 限幅 → 归一
    sidechain_pads_on_kick(bus, beat, total_bars)
    schroeder_reverb(bus, 0.12 if style in ("saw", "brass") else 0.14)
    stereo_widen(bus, 10)
    gentle_limit(bus, 0.90)
    bus.normalize(0.88)
    # 保证 ≥120s
    min_n = int(122 * SR)
    if bus.n < min_n:
        # 不够就静音延长（一般不会）
        pad_n = min_n - bus.n
        bus.l.extend([0.0] * pad_n)
        bus.r.extend([0.0] * pad_n)
        bus.n = min_n
    return bus


def build_onair() -> Bus:
    """TX–07: subdued analogue pads, magnetic clicks and a seven-note cue."""
    beat = 60 / 96
    bar = 4 * beat
    chords = ((45, 52, 55, 59, 60), (41, 48, 52, 55, 57),
              (48, 55, 59, 62, 64), (43, 50, 57, 59, 62))
    bus = Bus(16 * bar)

    def stereo(t, samples, pan):
        left, right = math.sqrt(1 - pan), math.sqrt(pan)
        # Let the last release wrap back into the opening chord instead of cutting.
        offset = round(t * SR)
        for i, sample in enumerate(samples):
            j = (offset + i) % bus.n
            bus.l[j] += sample * left
            bus.r[j] += sample * right

    for index, chord in enumerate(chords * 2):
        t = index * 2 * bar
        for k, note in enumerate(chord):
            stereo(t - .08, render_pad(midi_hz(note), 2 * bar + .4, amp=.085), .24 + .13 * k)
        for pulse in range(4):
            stereo(t + pulse * 2 * beat, render_bass(midi_hz(chord[0] - 12), .48, amp=.16), .5)
        motif = (chord[1], chord[3], chord[4], chord[2], chord[3], chord[1], chord[4])
        for k, (note, tick) in enumerate(zip(motif, (2.0, 2.75, 3.5, 4.25, 5.5, 6.0, 7.0))):
            voice = render_glass(midi_hz(note + 12), .63, amp=.048 if index % 2 == 0 else .036)
            stereo(t + tick * beat, voice, .32 if k % 2 == 0 else .68)
            stereo(t + (tick + .6) * beat, [x * .24 for x in voice], .69 if k % 2 == 0 else .31)
        for k in range(8):
            stereo(t + (k + .5) * beat, render_tick(.018, .012, 1900 if k % 2 else 1400), .4 if k % 2 else .6)
    bus.normalize(.69)
    return bus


def build_track(track_id: str) -> Bus:
    if track_id == "onair":
        return build_onair()
    if track_id not in ELECTRO:
        raise KeyError(track_id)
    return build_electro(track_id)


def build_sfx(sfx_id: str) -> list[float]:
    if sfx_id == "ui_select":
        return render_pluck(midi_hz(n("E5")), 0.12, 0.35, 0.7)
    if sfx_id == "ui_confirm":
        # 上行双音
        a = render_pluck(midi_hz(n("A4")), 0.1, 0.3, 0.6)
        b = render_pluck(midi_hz(n("E5")), 0.18, 0.35, 0.7)
        out = [0.0] * (len(a) + len(b))
        for i, v in enumerate(a):
            out[i] += v
        for i, v in enumerate(b):
            out[i + int(0.05 * SR)] += v
        return out
    if sfx_id == "battle_select":
        return render_tick(0.04, 0.3, 1800)
    if sfx_id == "battle_guard":
        # 格挡：低沉闷响
        n_ = int(0.22 * SR)
        out = []
        for i in range(n_):
            t = i / SR
            f = 90 * math.exp(-t * 12) + 55
            out.append(math.sin(2 * math.pi * f * t) * math.exp(-t * 14) * 0.55)
        return out
    if sfx_id == "battle_rush":
        # 冲击：噪声瞬态 + 中低频
        n_ = int(0.28 * SR)
        out = [0.0] * n_
        state = 42
        for i in range(n_):
            state = (state * 1103515245 + 12345) % 2147483648
            noise = (state / 2147483648.0) * 2 - 1
            t = i / SR
            body = math.sin(2 * math.pi * (140 * math.exp(-t * 8) + 70) * t)
            out[i] = (noise * 0.35 + body * 0.75) * math.exp(-t * 12)
        return one_pole_lp(out, 2500)
    if sfx_id == "battle_cam":
        # 快门
        n_ = int(0.12 * SR)
        out = []
        for i in range(n_):
            t = i / SR
            click = math.sin(2 * math.pi * 2400 * t) * math.exp(-t * 80)
            click += math.sin(2 * math.pi * 3600 * t) * math.exp(-t * 55) * 0.5
            out.append(click * 0.4)
        return out
    if sfx_id == "battle_scout":
        # 识破：清亮 ping
        return render_bell(midi_hz(n("E6")), 0.45, 0.4)
    if sfx_id == "battle_comeback":
        # 逆袭：上行滑音感
        n_ = int(0.4 * SR)
        out = []
        for i in range(n_):
            t = i / SR
            f = 180 + 700 * (t / 0.4) ** 1.4
            out.append(math.sin(2 * math.pi * f * t) * math.sin(math.pi * t / 0.4) * 0.4)
        return out
    if sfx_id == "battle_momentum":
        # 气势：火焰呼啸
        n_ = int(0.35 * SR)
        out = [0.0] * n_
        state = 7
        for i in range(n_):
            state = (state * 1103515245 + 12345) % 2147483648
            noise = (state / 2147483648.0) * 2 - 1
            t = i / SR
            env = math.sin(math.pi * min(1, t / 0.35)) ** 1.2
            out[i] = noise * env * 0.45
        return one_pole_lp(out, 1800)
    if sfx_id == "battle_win":
        # 短凯旋
        notes = [n("C5"), n("E5"), n("G5"), n("C6")]
        out = [0.0] * int(0.9 * SR)
        for k, m in enumerate(notes):
            s = render_bell(midi_hz(m), 0.35, 0.4)
            i0 = int(k * 0.09 * SR)
            for i, v in enumerate(s):
                if i0 + i < len(out):
                    out[i0 + i] += v
        return out
    if sfx_id == "battle_lose":
        notes = [n("E4"), n("C4")]
        out = [0.0] * int(0.7 * SR)
        for k, m in enumerate(notes):
            s = render_pluck(midi_hz(m), 0.4, 0.3, 0.4)
            i0 = int(k * 0.16 * SR)
            for i, v in enumerate(s):
                if i0 + i < len(out):
                    out[i0 + i] += v
        return out
    if sfx_id == "battle_draw":
        return render_pluck(midi_hz(n("A4")), 0.3, 0.3, 0.5)
    if sfx_id == "ui_error":
        n_ = int(0.15 * SR)
        out = []
        for i in range(n_):
            t = i / SR
            out.append(math.sin(2 * math.pi * 160 * t) * math.exp(-t * 18) * 0.35)
        return out
    raise KeyError(sfx_id)


# ───────────────────────── 主流程 ─────────────────────────

BGM_IDS = [
    "neon", "cream", "zhulin", "weilu", "skyland", "chunsheng",
    "paperstage", "shengxia", "qiufen", "poster", "enamel", "mirror", "onair",
]
SFX_IDS = [
    "ui_select", "ui_confirm", "ui_error",
    "battle_select", "battle_guard", "battle_rush", "battle_cam",
    "battle_scout", "battle_comeback", "battle_momentum",
    "battle_win", "battle_lose", "battle_draw",
]


def main():
    only = set(sys.argv[1:])
    OUT_WAV.mkdir(parents=True, exist_ok=True)
    OUT_BGM.mkdir(parents=True, exist_ok=True)
    OUT_SFX.mkdir(parents=True, exist_ok=True)

    bgm_list = [i for i in BGM_IDS if not only or i in only]
    sfx_list = [i for i in SFX_IDS if not only or i in only]

    for tid in bgm_list:
        print(f"[bgm] {tid} …", flush=True)
        bus = build_track(tid)
        wav = OUT_WAV / f"{tid}.wav"
        write_wav(wav, bus)
        ogg = OUT_BGM / f"{tid}.ogg"
        ffmpeg_convert(wav, ogg, ["-c:a", "libvorbis", "-q:a", "4"])
        # 预览用 mp3（可选）
        mp3 = OUT_BGM / f"{tid}.mp3"
        ffmpeg_convert(wav, mp3, ["-c:a", "libmp3lame", "-q:a", "5"])
        print(f"       → {ogg.name} / {mp3.name}", flush=True)

    for sid in sfx_list:
        print(f"[sfx] {sid} …", flush=True)
        samples = build_sfx(sid)
        # 转立体声
        bus = Bus(len(samples) / SR + 0.05)
        bus.add(0, samples)
        bus.normalize(0.9)
        wav = OUT_WAV / f"sfx_{sid}.wav"
        write_wav(wav, bus)
        ogg = OUT_SFX / f"{sid}.ogg"
        ffmpeg_convert(wav, ogg, ["-c:a", "libvorbis", "-q:a", "5"])
        mp3 = OUT_SFX / f"{sid}.mp3"
        ffmpeg_convert(wav, mp3, ["-c:a", "libmp3lame", "-q:a", "4"])
        print(f"       → {ogg.name} / {mp3.name}", flush=True)

    print("done.")


if __name__ == "__main__":
    main()
