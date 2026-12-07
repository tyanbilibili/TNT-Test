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


def schroeder_reverb(bus: Bus, wet: float = 0.22):
    """轻量 comb + allpass，给整轨一点空间感。"""
    def process(ch: list[float]) -> list[float]:
        out = ch[:]
        # comb filters
        for delay_ms, fb in ((29.7, 0.78), (37.1, 0.74), (41.1, 0.7), (43.7, 0.68)):
            d = int(SR * delay_ms / 1000)
            buf = [0.0] * d
            bi = 0
            for i in range(len(out)):
                y = out[i] + fb * buf[bi]
                buf[bi] = y
                bi = (bi + 1) % d
                out[i] = y
        # allpass
        for delay_ms, g in ((5.0, 0.7), (1.7, 0.7)):
            d = int(SR * delay_ms / 1000)
            buf = [0.0] * d
            bi = 0
            yl = []
            for i in range(len(out)):
                bufout = buf[bi]
                inp = out[i]
                y = -g * inp + bufout
                buf[bi] = inp + g * y
                bi = (bi + 1) % d
                yl.append(y)
            out = yl
        return out

    # 只对前 12 秒处理，避免太慢
    lim = min(bus.n, int(SR * 12))
    bus.l[:lim] = process(bus.l[:lim])
    bus.r[:lim] = process(bus.r[:lim])
    for i in range(bus.n):
        bus.l[i] = (1 - wet) * bus.l[i] + wet * bus.l[i] * 1.15
        bus.r[i] = (1 - wet) * bus.r[i] + wet * bus.r[i] * 1.15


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


def build_track(track_id: str) -> Bus:
    if track_id == "zhulin":
        return _zhulin()
    if track_id == "weilu":
        return _weilu()
    if track_id == "skyland":
        return _skyland()
    if track_id == "chunsheng":
        return _chunsheng()
    if track_id == "paperstage":
        return _paperstage()
    if track_id == "shengxia":
        return _shengxia()
    if track_id == "qiufen":
        return _qiufen()
    if track_id == "poster":
        return _poster()
    if track_id == "enamel":
        return _enamel()
    if track_id == "mirror":
        return _mirror()
    if track_id == "neon":
        return _neon()
    if track_id == "cream":
        return _cream()
    raise KeyError(track_id)


def _zhulin() -> Bus:
    """竹林幽语：五声羽调 · 快板点水 · 武侠轻功感（提至 ~112）。"""
    bpm = 112
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.0)
    # 更亮的五声：D-F-G-A-C，和声偏「行进」
    prog = [(n("D3"), "min"), (n("C3"), "maj"), (n("F2"), "maj"), (n("G2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.18)
        place_bass(bus, t0, beat, root, "1-5-1-5", amp=0.4)
    # 旋律：更密的十六分点缀 + 上行
    mel = [
        (0, 0.5, n("D5"), "pluck"), (0.5, 0.5, n("F5"), "pluck"),
        (1, 0.5, n("A5"), "pluck"), (1.5, 0.5, n("G5"), "pluck"),
        (2, 1, n("F5"), "pluck"), (3, 1, n("A5"), "flute"),
        (4, 0.5, n("C6"), "pluck"), (4.5, 0.5, n("A5"), "pluck"),
        (5, 1, n("G5"), "pluck"), (6, 2, n("D5"), "flute"),
        (8, 0.5, n("C5"), "pluck"), (8.5, 0.5, n("D5"), "pluck"),
        (9, 0.5, n("F5"), "pluck"), (9.5, 0.5, n("A5"), "pluck"),
        (10, 1, n("C6"), "pluck"), (11, 1, n("A5"), "pluck"),
        (12, 0.5, n("G5"), "pluck"), (12.5, 0.5, n("F5"), "pluck"),
        (13, 1, n("D5"), "flute"), (14, 2, n("F5"), "bell"),
        (16, 0.5, n("G5"), "pluck"), (16.5, 0.5, n("A5"), "pluck"),
        (17, 0.5, n("C6"), "pluck"), (17.5, 0.5, n("D6"), "pluck"),
        (18, 1, n("C6"), "pluck"), (19, 1, n("A5"), "pluck"),
        (20, 0.5, n("G5"), "pluck"), (20.5, 0.5, n("F5"), "pluck"),
        (21, 1, n("E5"), "pluck"), (22, 2, n("G5"), "flute"),
        (24, 0.5, n("F5"), "pluck"), (24.5, 0.5, n("D5"), "pluck"),
        (25, 0.5, n("C5"), "pluck"), (25.5, 0.5, n("A4"), "pluck"),
        (26, 1, n("C5"), "pluck"), (27, 1, n("D5"), "pluck"),
        (28, 1, n("F5"), "pluck"), (29, 1, n("A5"), "pluck"),
        (30, 2, n("D5"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.42, instrument="pluck", pan=0.52)
    place_perc(bus, 0, beat, bars, "drive")
    schroeder_reverb(bus, 0.22)
    stereo_widen(bus, 12)
    bus.normalize(0.9)
    bus.soft_clip()
    return bus


def _weilu() -> Bus:
    """围炉听雪：雪夜小暖 · 八音盒快板 + 炉火（提至 ~100，去阴间感）。"""
    bpm = 100
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.2)
    # 偏暖：Am→F→C→G 循环，少用长衰减阴间钟
    prog = [(n("A2"), "min"), (n("F2"), "maj"), (n("C3"), "maj"), (n("G2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.2)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.38)
    bus.add(0, render_noise_texture(bars * 4 * beat, amp=0.028, cutoff=900, crackle=True))
    mel = [
        (0, 0.5, n("A4"), "bell"), (0.5, 0.5, n("C5"), "bell"), (1, 1, n("E5"), "bell"),
        (2, 0.5, n("D5"), "bell"), (2.5, 0.5, n("C5"), "bell"), (3, 1, n("A4"), "bell"),
        (4, 0.5, n("F4"), "bell"), (4.5, 0.5, n("A4"), "bell"), (5, 1, n("C5"), "bell"),
        (6, 1, n("E5"), "bell"), (7, 1, n("D5"), "bell"),
        (8, 0.5, n("C5"), "bell"), (8.5, 0.5, n("E5"), "bell"), (9, 1, n("G5"), "bell"),
        (10, 0.5, n("F5"), "bell"), (10.5, 0.5, n("E5"), "bell"), (11, 1, n("C5"), "bell"),
        (12, 0.5, n("A4"), "bell"), (12.5, 0.5, n("C5"), "bell"), (13, 1, n("D5"), "bell"),
        (14, 2, n("E5"), "bell"),
        (16, 0.5, n("G4"), "bell"), (16.5, 0.5, n("A4"), "bell"), (17, 1, n("C5"), "bell"),
        (18, 0.5, n("B4"), "bell"), (18.5, 0.5, n("C5"), "bell"), (19, 1, n("E5"), "bell"),
        (20, 0.5, n("A5"), "bell"), (20.5, 0.5, n("G5"), "bell"), (21, 1, n("E5"), "bell"),
        (22, 1, n("C5"), "bell"), (23, 1, n("D5"), "bell"),
        (24, 0.5, n("E5"), "bell"), (24.5, 0.5, n("G5"), "bell"), (25, 1, n("A5"), "bell"),
        (26, 0.5, n("G5"), "bell"), (26.5, 0.5, n("E5"), "bell"), (27, 1, n("C5"), "bell"),
        (28, 1, n("D5"), "bell"), (29, 1, n("C5"), "bell"), (30, 2, n("A4"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.4, instrument="bell", pan=0.5)
    place_perc(bus, 0, beat, bars, "cozy")
    schroeder_reverb(bus, 0.2)
    stereo_widen(bus, 12)
    bus.normalize(0.88)
    bus.soft_clip()
    return bus


def _skyland() -> Bus:
    """行于天穹：明亮大调 · 钟琴上升 · 金辉开阔（提至 ~120）。"""
    bpm = 120
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.0)
    prog = [(n("C3"), "maj"), (n("G2"), "maj"), (n("A2"), "min"), (n("F2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.26)
        place_bass(bus, t0, beat, root, "1-5-1-5", amp=0.42)
    mel = [
        (0, 0.5, n("E5"), "bell"), (0.5, 0.5, n("G5"), "bell"), (1, 1, n("C6"), "bell"),
        (2, 0.5, n("B5"), "bell"), (2.5, 0.5, n("A5"), "bell"), (3, 1, n("G5"), "bell"),
        (4, 1, n("A5"), "bell"), (5, 1, n("C6"), "bell"), (6, 2, n("G5"), "bell"),
        (8, 0.5, n("D5"), "bell"), (8.5, 0.5, n("G5"), "bell"), (9, 1, n("B5"), "bell"),
        (10, 0.5, n("A5"), "bell"), (10.5, 0.5, n("G5"), "bell"), (11, 1, n("E5"), "bell"),
        (12, 0.5, n("F5"), "flute"), (12.5, 0.5, n("G5"), "flute"), (13, 1, n("A5"), "flute"),
        (14, 2, n("C6"), "bell"),
        (16, 0.5, n("C5"), "bell"), (16.5, 0.5, n("E5"), "bell"), (17, 1, n("G5"), "bell"),
        (18, 0.5, n("A5"), "bell"), (18.5, 0.5, n("B5"), "bell"), (19, 1, n("C6"), "bell"),
        (20, 0.5, n("D6"), "bell"), (20.5, 0.5, n("C6"), "bell"), (21, 1, n("A5"), "bell"),
        (22, 1, n("G5"), "bell"), (23, 1, n("F5"), "bell"),
        (24, 0.5, n("E5"), "bell"), (24.5, 0.5, n("D5"), "bell"), (25, 1, n("C5"), "bell"),
        (26, 0.5, n("D5"), "bell"), (26.5, 0.5, n("E5"), "bell"), (27, 1, n("G5"), "bell"),
        (28, 1, n("A5"), "bell"), (29, 1, n("B5"), "bell"), (30, 2, n("C6"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.42, instrument="bell", pan=0.5)
    place_perc(bus, 0, beat, bars, "drive")
    schroeder_reverb(bus, 0.2)
    stereo_widen(bus, 12)
    bus.normalize(0.9)
    bus.soft_clip()
    return bus


def _chunsheng() -> Bus:
    """春声先至：晨雾试音 · 暖合成快板（提至 ~112）。"""
    bpm = 112
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.0)
    prog = [(n("A2"), "min"), (n("F2"), "maj"), (n("C3"), "maj"), (n("G2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.24)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.38)
    bus.add(0, render_noise_texture(bars * 4 * beat, amp=0.02, cutoff=2200, crackle=False))
    mel = [
        (0, 0.5, n("A4"), "pluck"), (0.5, 0.5, n("C5"), "pluck"), (1, 1, n("E5"), "pluck"),
        (2, 0.5, n("D5"), "flute"), (2.5, 0.5, n("C5"), "flute"), (3, 1, n("A4"), "flute"),
        (4, 0.5, n("F4"), "pluck"), (4.5, 0.5, n("A4"), "pluck"), (5, 1, n("C5"), "pluck"),
        (6, 1, n("E5"), "flute"), (7, 1, n("D5"), "flute"),
        (8, 0.5, n("C5"), "pluck"), (8.5, 0.5, n("E5"), "pluck"), (9, 1, n("G5"), "pluck"),
        (10, 0.5, n("A5"), "flute"), (10.5, 0.5, n("G5"), "flute"), (11, 1, n("E5"), "flute"),
        (12, 0.5, n("D5"), "pluck"), (12.5, 0.5, n("C5"), "pluck"), (13, 1, n("B4"), "pluck"),
        (14, 2, n("A4"), "bell"),
        (16, 0.5, n("G4"), "pluck"), (16.5, 0.5, n("C5"), "pluck"), (17, 1, n("E5"), "pluck"),
        (18, 0.5, n("G5"), "flute"), (18.5, 0.5, n("E5"), "flute"), (19, 1, n("C5"), "flute"),
        (20, 0.5, n("A4"), "pluck"), (20.5, 0.5, n("C5"), "pluck"), (21, 1, n("E5"), "pluck"),
        (22, 1, n("G5"), "bell"), (23, 1, n("A5"), "bell"),
        (24, 0.5, n("E5"), "pluck"), (24.5, 0.5, n("D5"), "pluck"), (25, 1, n("C5"), "pluck"),
        (26, 0.5, n("B4"), "pluck"), (26.5, 0.5, n("A4"), "pluck"), (27, 1, n("G4"), "pluck"),
        (28, 1, n("A4"), "flute"), (29, 1, n("C5"), "flute"), (30, 2, n("A4"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.42, pan=0.48)
    place_perc(bus, 0, beat, bars, "soft")
    schroeder_reverb(bus, 0.18)
    stereo_widen(bus, 10)
    bus.normalize(0.9)
    bus.soft_clip()
    return bus


def _paperstage() -> Bus:
    """纸上剧场：3/4 快圆舞 · 拨奏俏皮（提至 ~120）。"""
    bpm = 120
    beat = 60.0 / bpm  # 四分音符；小节 3 拍
    bars = 12
    bus = Bus(bars * 3 * beat + 2.0)
    prog = [(n("F2"), "maj"), (n("C3"), "maj"), (n("D2"), "min"), (n("C3"), "maj")]
    for b in range(bars):
        t0 = b * 3 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.16)
        s = render_bass(midi_hz(root - 12), beat * 0.8, amp=0.4)
        bus.add(t0, s)
        for i in range(1, 3):
            s2 = render_pizz(midi_hz(root + 7), beat * 0.65, amp=0.24)
            bus.add(t0 + i * beat, s2)
    mel = [
        (0, 1, n("F5"), "pizz"), (1, 1, n("A5"), "pizz"), (2, 1, n("C6"), "pizz"),
        (3, 1, n("Bb5"), "pizz"), (4, 1, n("A5"), "pizz"), (5, 1, n("G5"), "pizz"),
        (6, 1, n("F5"), "bell"), (7, 1, n("E5"), "bell"), (8, 2, n("F5"), "bell"),
        (9, 1, n("C5"), "pizz"), (10, 1, n("E5"), "pizz"), (11, 1, n("G5"), "pizz"),
        (12, 1, n("A5"), "pizz"), (13, 1, n("G5"), "pizz"), (14, 1, n("F5"), "pizz"),
        (15, 1, n("E5"), "bell"), (16, 1, n("F5"), "bell"), (17, 2, n("A5"), "bell"),
        (18, 1, n("G5"), "pizz"), (19, 1, n("E5"), "pizz"), (20, 1, n("C5"), "pizz"),
        (21, 1, n("D5"), "pizz"), (22, 2, n("F5"), "bell"),
        (24, 1, n("A5"), "pizz"), (25, 1, n("G5"), "pizz"), (26, 1, n("F5"), "pizz"),
        (27, 1, n("E5"), "pizz"), (28, 2, n("F5"), "bell"), (30, 2, n("C5"), "bell"),
        (32, 1, n("F5"), "pizz"), (33, 1, n("A5"), "pizz"), (34, 2, n("C6"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.42, pan=0.5)
    place_perc(bus, 0, beat, bars, "waltz")
    schroeder_reverb(bus, 0.16)
    stereo_widen(bus, 8)
    bus.normalize(0.9)
    bus.soft_clip()
    return bus


def _shengxia() -> Bus:
    """盛夏环游：日光游乐园 · 最欢的一首（提至 ~132）。"""
    bpm = 132
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 1.8)
    prog = [(n("F2"), "maj"), (n("C3"), "maj"), (n("D2"), "min"), (n("Bb1"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.22)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.44)
    mel = [
        (0, 0.5, n("F5"), "bell"), (0.5, 0.5, n("A5"), "bell"), (1, 1, n("C6"), "bell"),
        (2, 0.5, n("A5"), "bell"), (2.5, 0.5, n("G5"), "bell"), (3, 1, n("F5"), "bell"),
        (4, 0.5, n("G5"), "bell"), (4.5, 0.5, n("A5"), "bell"), (5, 1, n("C6"), "bell"),
        (6, 1, n("A5"), "bell"), (7, 1, n("G5"), "bell"),
        (8, 0.5, n("D6"), "bell"), (8.5, 0.5, n("C6"), "bell"), (9, 1, n("A5"), "bell"),
        (10, 0.5, n("F5"), "bell"), (10.5, 0.5, n("G5"), "bell"), (11, 1, n("A5"), "bell"),
        (12, 0.5, n("G5"), "bell"), (12.5, 0.5, n("F5"), "bell"), (13, 1, n("E5"), "bell"),
        (14, 2, n("F5"), "bell"),
        (16, 0.5, n("C5"), "pizz"), (16.5, 0.5, n("F5"), "pizz"), (17, 1, n("A5"), "pizz"),
        (18, 0.5, n("C6"), "pizz"), (18.5, 0.5, n("Bb5"), "pizz"), (19, 1, n("A5"), "pizz"),
        (20, 0.5, n("G5"), "bell"), (20.5, 0.5, n("A5"), "bell"), (21, 1, n("C6"), "bell"),
        (22, 1, n("A5"), "bell"), (23, 1, n("F5"), "bell"),
        (24, 0.5, n("A5"), "bell"), (24.5, 0.5, n("C6"), "bell"), (25, 1, n("D6"), "bell"),
        (26, 0.5, n("C6"), "bell"), (26.5, 0.5, n("A5"), "bell"), (27, 1, n("G5"), "bell"),
        (28, 1, n("F5"), "bell"), (29, 1, n("A5"), "bell"), (30, 2, n("F5"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.44, pan=0.5)
    place_perc(bus, 0, beat, bars, "park")
    schroeder_reverb(bus, 0.16)
    stereo_widen(bus, 8)
    bus.normalize(0.92)
    bus.soft_clip()
    return bus


def _qiufen() -> Bus:
    """钟鸣秋分：钟表铺 · 滴答对时 · 斜阳钢琴（提至 ~116）。"""
    bpm = 116
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.0)
    prog = [(n("C3"), "maj"), (n("A2"), "min"), (n("F2"), "maj"), (n("G2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.2)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.38)
    mel = [
        (0, 0.5, n("C5"), "pluck"), (0.5, 0.5, n("E5"), "pluck"), (1, 1, n("G5"), "pluck"),
        (2, 0.5, n("E5"), "pluck"), (2.5, 0.5, n("C5"), "pluck"), (3, 1, n("G4"), "pluck"),
        (4, 1, n("A5"), "bell"), (5, 0.5, n("G5"), "bell"), (5.5, 0.5, n("E5"), "bell"), (6, 2, n("G5"), "pluck"),
        (8, 0.5, n("E5"), "pluck"), (8.5, 0.5, n("C5"), "pluck"), (9, 1, n("A4"), "pluck"),
        (10, 0.5, n("C5"), "pluck"), (10.5, 0.5, n("E5"), "pluck"), (11, 1, n("A4"), "pluck"),
        (12, 1, n("F5"), "bell"), (13, 0.5, n("E5"), "bell"), (13.5, 0.5, n("D5"), "bell"), (14, 2, n("C5"), "bell"),
        (16, 0.5, n("C5"), "pluck"), (16.5, 0.5, n("D5"), "pluck"), (17, 1, n("E5"), "pluck"),
        (18, 0.5, n("G5"), "pluck"), (18.5, 0.5, n("E5"), "pluck"), (19, 1, n("C5"), "pluck"),
        (20, 1, n("C6"), "bell"), (21, 0.5, n("B5"), "bell"), (21.5, 0.5, n("A5"), "bell"), (22, 2, n("G5"), "bell"),
        (24, 0.5, n("A5"), "pluck"), (24.5, 0.5, n("G5"), "pluck"), (25, 1, n("E5"), "pluck"),
        (26, 0.5, n("D5"), "pluck"), (26.5, 0.5, n("C5"), "pluck"), (27, 1, n("E5"), "pluck"),
        (28, 1, n("C5"), "bell"), (29, 0.5, n("D5"), "bell"), (29.5, 0.5, n("E5"), "bell"), (30, 2, n("C5"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.42, pan=0.5)
    place_perc(bus, 0, beat, bars, "clock")
    schroeder_reverb(bus, 0.18)
    stereo_widen(bus, 10)
    bus.normalize(0.9)
    bus.soft_clip()
    return bus


def _poster() -> Bus:
    """构成宣言：三原色纪律 · 断奏动势（提至 ~128）。"""
    bpm = 128
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 1.8)
    prog = [(n("A2"), "min"), (n("G2"), "maj"), (n("F2"), "maj"), (n("E2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.14)
        place_bass(bus, t0, beat, root, "1-1-1-5", amp=0.5)
    mel = [
        (0, 0.5, n("A4"), "brass"), (0.5, 0.5, n("A4"), "brass"), (1, 0.5, n("C5"), "brass"), (1.5, 0.5, n("E5"), "brass"),
        (2, 0.5, n("D5"), "brass"), (2.5, 0.5, n("C5"), "brass"), (3, 1, n("B4"), "brass"),
        (4, 0.5, n("A4"), "brass"), (4.5, 0.5, n("C5"), "brass"), (5, 1, n("E5"), "brass"),
        (6, 0.5, n("D5"), "brass"), (6.5, 0.5, n("C5"), "brass"), (7, 1, n("A4"), "brass"),
        (8, 0.5, n("G4"), "brass"), (8.5, 0.5, n("B4"), "brass"), (9, 1, n("D5"), "brass"),
        (10, 0.5, n("C5"), "brass"), (10.5, 0.5, n("B4"), "brass"), (11, 1, n("G4"), "brass"),
        (12, 0.5, n("F4"), "brass"), (12.5, 0.5, n("A4"), "brass"), (13, 1, n("C5"), "brass"),
        (14, 2, n("E5"), "brass"),
        (16, 0.5, n("A4"), "brass"), (16.5, 0.5, n("A4"), "brass"), (17, 1, n("E5"), "brass"),
        (18, 0.5, n("D5"), "brass"), (18.5, 0.5, n("C5"), "brass"), (19, 1, n("B4"), "brass"),
        (20, 0.5, n("A4"), "brass"), (20.5, 0.5, n("C5"), "brass"), (21, 1, n("E5"), "brass"),
        (22, 1, n("A4"), "brass"), (23, 1, n("G4"), "brass"),
        (24, 0.5, n("F4"), "brass"), (24.5, 0.5, n("A4"), "brass"), (25, 1, n("C5"), "brass"),
        (26, 0.5, n("B4"), "brass"), (26.5, 0.5, n("A4"), "brass"), (27, 1, n("G4"), "brass"),
        (28, 1, n("A4"), "brass"), (29, 1, n("C5"), "brass"), (30, 2, n("A4"), "brass"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.38, pan=0.5)
    place_perc(bus, 0, beat, bars, "bold")
    schroeder_reverb(bus, 0.14)
    stereo_widen(bus, 6)
    bus.normalize(0.92)
    bus.soft_clip()
    return bus


def _enamel() -> Bus:
    """珐琅万象：掐丝点釉 · 琵琶装饰 · 金丝流转（提至 ~112）。"""
    bpm = 112
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.0)
    prog = [(n("D3"), "maj"), (n("B2"), "min"), (n("G2"), "maj"), (n("A2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.22)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.4)
    mel = [
        (0, 0.5, n("D5"), "pluck"), (0.5, 0.5, n("E5"), "pluck"), (1, 0.5, n("F#5"), "pluck"), (1.5, 0.5, n("A5"), "pluck"),
        (2, 1, n("F#5"), "pluck"), (3, 1, n("E5"), "pluck"),
        (4, 0.5, n("D5"), "bell"), (4.5, 0.5, n("E5"), "pluck"), (5, 0.5, n("F#5"), "pluck"), (5.5, 0.5, n("A5"), "pluck"),
        (6, 1, n("B5"), "pluck"), (7, 1, n("A5"), "pluck"),
        (8, 0.5, n("B4"), "pluck"), (8.5, 0.5, n("C#5"), "pluck"), (9, 1, n("D5"), "pluck"),
        (10, 0.5, n("F#5"), "pluck"), (10.5, 0.5, n("E5"), "pluck"), (11, 1, n("D5"), "pluck"),
        (12, 1, n("D5"), "bell"), (13, 0.5, n("B4"), "bell"), (13.5, 0.5, n("A4"), "bell"), (14, 2, n("A4"), "bell"),
        (16, 0.5, n("G4"), "pluck"), (16.5, 0.5, n("A4"), "pluck"), (17, 1, n("B4"), "pluck"),
        (18, 0.5, n("D5"), "pluck"), (18.5, 0.5, n("B4"), "pluck"), (19, 1, n("G4"), "pluck"),
        (20, 1, n("A4"), "bell"), (21, 0.5, n("B4"), "bell"), (21.5, 0.5, n("D5"), "bell"), (22, 2, n("D5"), "bell"),
        (24, 0.5, n("E5"), "pluck"), (24.5, 0.5, n("F#5"), "pluck"), (25, 1, n("A5"), "pluck"),
        (26, 0.5, n("G5"), "pluck"), (26.5, 0.5, n("F#5"), "pluck"), (27, 1, n("E5"), "pluck"),
        (28, 1, n("E5"), "bell"), (29, 0.5, n("F#5"), "bell"), (29.5, 0.5, n("E5"), "bell"), (30, 2, n("D5"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.42, pan=0.5)
    place_perc(bus, 0, beat, bars, "ornate")
    schroeder_reverb(bus, 0.18)
    stereo_widen(bus, 10)
    bus.normalize(0.9)
    bus.soft_clip()
    return bus


def _mirror() -> Bus:
    """镜中残局：玻璃残金 · 轻盈回旋（提至 ~100，去空拍阴间感）。"""
    bpm = 100
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.0)
    prog = [(n("D3"), "min"), (n("Bb2"), "maj"), (n("F2"), "maj"), (n("C3"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.2)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.36)
    mel = [
        (0, 1, n("D5"), "glass"), (1, 1, n("F5"), "glass"), (2, 1, n("A5"), "glass"), (3, 1, n("G5"), "glass"),
        (4, 1, n("F5"), "glass"), (5, 1, n("D5"), "glass"), (6, 1, n("C5"), "glass"), (7, 1, n("A4"), "glass"),
        (8, 1, n("Bb4"), "glass"), (9, 1, n("D5"), "glass"), (10, 1, n("F5"), "glass"), (11, 1, n("E5"), "glass"),
        (12, 1, n("D5"), "glass"), (13, 1, n("C5"), "glass"), (14, 2, n("D5"), "glass"),
        (16, 0.5, n("A5"), "glass"), (16.5, 0.5, n("G5"), "glass"), (17, 1, n("F5"), "glass"),
        (18, 0.5, n("E5"), "glass"), (18.5, 0.5, n("D5"), "glass"), (19, 1, n("C5"), "glass"),
        (20, 1, n("D5"), "glass"), (21, 1, n("F5"), "glass"), (22, 1, n("A5"), "glass"), (23, 1, n("G5"), "glass"),
        (24, 1, n("F5"), "glass"), (25, 1, n("E5"), "glass"), (26, 1, n("D5"), "glass"), (27, 1, n("C5"), "glass"),
        (28, 2, n("D5"), "glass"), (30, 2, n("A4"), "glass"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.4, instrument="glass", pan=0.5)
    place_perc(bus, 0, beat, bars, "minimal")
    schroeder_reverb(bus, 0.24)
    stereo_widen(bus, 12)
    bus.normalize(0.88)
    bus.soft_clip()
    return bus


def _neon() -> Bus:
    """舞台霓虹（默认）：合成器脉冲 · 粉紫夜航（提至 ~120）。"""
    bpm = 120
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 1.8)
    prog = [(n("A2"), "min"), (n("F2"), "maj"), (n("C3"), "maj"), (n("G2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.24)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.44)
    mel = [
        (0, 0.5, n("A4"), "bell"), (0.5, 0.5, n("C5"), "bell"), (1, 1, n("E5"), "bell"),
        (2, 0.5, n("D5"), "bell"), (2.5, 0.5, n("C5"), "bell"), (3, 1, n("B4"), "bell"),
        (4, 1, n("A4"), "pluck"), (5, 0.5, n("C5"), "pluck"), (5.5, 0.5, n("E5"), "pluck"), (6, 2, n("G5"), "bell"),
        (8, 0.5, n("A4"), "bell"), (8.5, 0.5, n("C5"), "bell"), (9, 1, n("E5"), "bell"),
        (10, 0.5, n("G5"), "bell"), (10.5, 0.5, n("E5"), "bell"), (11, 1, n("D5"), "bell"),
        (12, 1, n("C5"), "bell"), (13, 0.5, n("E5"), "bell"), (13.5, 0.5, n("G5"), "bell"), (14, 2, n("A5"), "bell"),
        (16, 0.5, n("G5"), "bell"), (16.5, 0.5, n("E5"), "bell"), (17, 1, n("C5"), "bell"),
        (18, 0.5, n("A4"), "bell"), (18.5, 0.5, n("C5"), "bell"), (19, 1, n("E5"), "bell"),
        (20, 1, n("A5"), "bell"), (21, 0.5, n("G5"), "bell"), (21.5, 0.5, n("E5"), "bell"), (22, 2, n("C5"), "bell"),
        (24, 0.5, n("D5"), "pluck"), (24.5, 0.5, n("C5"), "pluck"), (25, 1, n("B4"), "pluck"),
        (26, 0.5, n("A4"), "pluck"), (26.5, 0.5, n("C5"), "pluck"), (27, 1, n("E5"), "pluck"),
        (28, 1, n("A4"), "bell"), (29, 1, n("C5"), "bell"), (30, 2, n("E5"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.42, pan=0.5)
    place_perc(bus, 0, beat, bars, "drive")
    schroeder_reverb(bus, 0.18)
    stereo_widen(bus, 10)
    bus.normalize(0.9)
    bus.soft_clip()
    return bus


def _cream() -> Bus:
    """温柔奶油（默认）：轻快小品 · 不催眠（提至 ~100）。"""
    bpm = 100
    beat = 60.0 / bpm
    bars = 8
    bus = Bus(bars * 4 * beat + 2.0)
    prog = [(n("C3"), "maj"), (n("A2"), "min"), (n("F2"), "maj"), (n("G2"), "maj")]
    for b in range(bars):
        t0 = b * 4 * beat
        root, q = prog[b % 4]
        place_pad(bus, t0, beat, root, q, bars=1, amp=0.22)
        place_bass(bus, t0, beat, root, "1-1-5-1", amp=0.36)
    mel = [
        (0, 1, n("E5"), "bell"), (1, 1, n("G5"), "bell"), (2, 1, n("C6"), "bell"), (3, 1, n("G5"), "bell"),
        (4, 1, n("A5"), "bell"), (5, 1, n("G5"), "bell"), (6, 1, n("E5"), "bell"), (7, 1, n("D5"), "bell"),
        (8, 1, n("C5"), "bell"), (9, 1, n("E5"), "bell"), (10, 1, n("G5"), "bell"), (11, 1, n("A5"), "bell"),
        (12, 1, n("G5"), "bell"), (13, 1, n("E5"), "bell"), (14, 2, n("C5"), "bell"),
        (16, 1, n("E5"), "bell"), (17, 1, n("G5"), "bell"), (18, 1, n("A5"), "bell"), (19, 1, n("C6"), "bell"),
        (20, 1, n("B5"), "bell"), (21, 1, n("A5"), "bell"), (22, 1, n("G5"), "bell"), (23, 1, n("E5"), "bell"),
        (24, 1, n("D5"), "bell"), (25, 1, n("E5"), "bell"), (26, 1, n("G5"), "bell"), (27, 1, n("E5"), "bell"),
        (28, 2, n("C5"), "bell"), (30, 2, n("C5"), "bell"),
    ]
    place_melody(bus, 0, beat, mel, amp=0.38, pan=0.5)
    place_perc(bus, 0, beat, bars, "soft")
    schroeder_reverb(bus, 0.18)
    stereo_widen(bus, 10)
    bus.normalize(0.88)
    bus.soft_clip()
    return bus


# ───────────────────────── SFX ─────────────────────────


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
    "paperstage", "shengxia", "qiufen", "poster", "enamel", "mirror",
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
