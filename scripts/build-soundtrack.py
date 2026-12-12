#!/usr/bin/env python3
"""Original skin soundtrack. Requires numpy + FFmpeg; pass IDs to render selectively.

Score data: each bar has a root/voicing; the phrases are (beat, semitones, duration)
relative to its root. Distinct grooves and voice combinations are scored per skin.
The delay, releases and reverb are circular, so an Ogg repeat has no cut tail.
"""
import argparse
import math
from pathlib import Path
import subprocess
import tempfile
import wave
from dataclasses import dataclass

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / 'src/assets/audio/bgm'

@dataclass(frozen=True)
class Score:
    bpm: int
    meter: int
    tonic: int
    chords: tuple
    lead: str
    bed: str
    bass: str
    groove: str
    phr: tuple
    answer: tuple
    wet: float

# Voicings (third, fourth, suspended, open fifths, and clusters where suitable).
M7 = (0, 7, 11, 16); m9 = (0, 7, 10, 14, 15); A6 = (0, 7, 9, 16)
S2 = (0, 7, 12, 14); S4 = (0, 7, 10, 17); OPEN = (0, 7, 12, 19)
MIN = (0, 7, 12, 15); MAJ = (0, 7, 12, 16); L7 = (0, 6, 10, 15)
D7 = (0, 7, 10, 16); M9 = (0, 7, 11, 14, 16); BW = (0, 7, 14, 17)
# Phrases are hand positioned, including rests, held tones and offbeats.
SCORES = {
'neon': Score(104,4,48,((0,m9),(-4,M7),(3,M7),(-2,S4)), 'fm','analog','round','afterhours',
  ((.5,19,.33),(1.25,22,.27),(1.75,24,.55),(3.25,26,.34)), ((0,27,.75),(1.5,22,.45),(2.75,19,.3),(3.5,24,.25)), .18),
'cream': Score(72,4,48,((0,A6),(5,M9),(-3,m9),(7,S2)), 'felt','brush','wood','none',
  ((0,16,.7),(1,19,.55),(2,21,1.35)), ((.5,24,.42),(1.5,19,.9),(3,16,.6)), .26),
'sakura': Score(86,3,50,((0,S2),(-3,MIN),(5,M7),(7,S2)), 'koto','flute','wood','Petals',
  ((.5,19,.68),(1.25,21,.45),(2,24,.83)), ((0,24,.45),(.75,21,.65),(1.75,16,.93)), .33),
'ocean': Score(60,4,45,((0,S4),(-2,BW),(-5,m9),(3,S2)), 'glass','tide','sub','tide',
  ((.5,24,1.32),(2,22,1.75)), ((1,19,1.6),(3,29,.88)), .48),
'autumn': Score(88,4,47,((0,m9),(5,D7),(3,M7),(-2,M9)), 'rhodes','brush','wood','swing',
  ((.66,15,.35),(1.66,19,.32),(2,22,1.1),(3.66,24,.31)), ((.66,22,.39),(1.66,17,.58),(2.66,16,.52),(3.66,12,.31)), .17),
'cyber': Score(116,4,45,((0,MIN),(3,L7),(-2,S4),(1,L7)), 'chip','analog','square','machine',
  ((0,12,.22),(.5,15,.22),(1.25,19,.2),(1.75,24,.25),(2.5,22,.24),(3.25,19,.2)), ((.25,13,.2),(1,19,.22),(1.5,22,.21),(2.75,24,.47)), .09),
'guofeng': Score(104,4,48,((0,MIN),(3,OPEN),(-2,S2),(-5,S4)), 'ruan','bow','sub','lantern',
  ((0,19,.35),(.75,24,.39),(1.5,27,.37),(2.25,24,.64),(3.5,22,.34)), ((.5,17,.4),(1.25,19,.26),(2,24,.54),(3,29,.72)), .21),
'zhulin': Score(74,4,48,((0,OPEN),(5,BW),(-2,S4),(0,S2)), 'xiao','bow','wood','bamboo',
  ((.28,19,.98),(1.6,24,.5),(2.45,22,1.29)), ((.55,17,.65),(1.6,19,.94),(3.02,12,.84)), .41),
'weilu': Score(68,3,45,((0,MAJ),(-3,S2),(5,A6),(2,MIN)), 'box','brush','wood','embers',
  ((0,28,.36),(.72,31,.52),(1.5,33,.83)), ((0,31,.61),(1,28,.5),(2.2,24,.72)), .31),
'skyland': Score(92,4,48,((0,M9),(7,S2),(9,m9),(5,A6)), 'harp','air','round','flight',
  ((0,19,.35),(.5,24,.43),(1.25,28,.6),(2.4,31,1.45)), ((0,29,1.26),(1.5,26,.35),(2.25,24,1.4)), .37),
'chunsheng': Score(83,4,50,((0,A6),(2,m9),(5,M7),(7,S2)), 'flute','rhodes','round','sprout',
  ((.7,14,.42),(1.6,16,.43),(2.35,19,1.28)), ((.25,21,.29),(1,24,.78),(2.4,16,.87)), .24),
'paperstage': Score(127,3,48,((0,MAJ),(7,D7),(-3,MIN),(5,A6)), 'pizz','box','wood','paper',
  ((0,24,.23),(.53,28,.35),(1.35,31,.25),(2,33,.62)), ((.5,29,.28),(1,26,.32),(1.55,24,.35),(2.5,19,.4)), .20),
'shengxia': Score(112,4,48,((0,A6),(5,M9),(7,S2),(2,m9)), 'mallet','rhodes','wood','boardwalk',
  ((0,24,.2),(.75,28,.4),(1.5,31,.36),(2.25,33,.25),(3,31,.57)), ((.5,26,.4),(1.25,28,.34),(2,33,.4),(3.25,24,.28)), .17),
'qiufen': Score(84,5,45,((0,MIN),(-4,M7),(3,M9),(5,S4)), 'felt','glass','wood','clock',
  ((0,15,.72),(1,19,.61),(2,24,1.22),(4,22,.7)), ((.5,19,.46),(1.7,26,.55),(3,24,1.46)), .30),
'poster': Score(115,4,47,((0,D7),(-2,D7),(3,D7),(5,S4)), 'brass','harp','square','print',
  ((0,12,.32),(.75,16,.36),(1.5,22,.32),(2.5,24,.27),(3.25,26,.31)), ((.5,19,.33),(1.25,22,.3),(2,28,.46),(3,24,.23)), .10),
'mirror': Score(67,4,47,((0,L7),(-3,m9),(1,BW),(-5,S4)), 'glass','tide','sub','mirror',
  ((0,24,1.7),(2.75,30,1.1)), ((.25,27,1.45),(2.08,18,1.6)), .52),
'enamel': Score(96,4,50,((0,MAJ),(-2,S4),(-5,OPEN),(2,m9)), 'ruan','glass','round','enamel',
  ((0,19,.28),(.5,24,.38),(1.17,28,.45),(2.25,31,.45),(3.02,28,.62)), ((.5,26,.4),(1.25,29,.37),(2.06,24,.44),(3,19,.68)), .27),
'onair': Score(92,4,45,((0,m9),(-4,M9),(3,M7),(-2,BW)), 'shortwave','analog','sub','cue',
  ((.5,19,.28),(1,22,.31),(1.75,24,.44),(2.5,26,.34)), ((0,27,.31),(.75,24,.34),(2,19,.71)), .22),
}

# Timbre: amplitude and frequency ratio of each partial, plus decay constants.
PLUCKS = {
 'felt': ((1,1,.92),(2,.29,.61),(3,.12,.38),(4.01,.06,.24),(5.02,.035,.15)),
 'rhodes': ((1,1,1.15),(2,.12,.7),(3,.35,.23),(7.01,.07,.095)),
 'koto': ((1,1,.65),(2,.48,.42),(3.002,.26,.30),(5.015,.18,.19),(8.04,.09,.085)),
 'harp': ((1,1,.93),(2,.41,.62),(3,.2,.29),(4,.1,.2),(5.003,.065,.15)),
 'ruan': ((1,.82,.62),(2,1,.4),(3,.26,.29),(4,.25,.24),(6.01,.076,.115)),
 'pizz': ((1,1,.27),(2,.38,.20),(3.006,.2,.16),(5.02,.12,.10)),
 'box': ((1,1,.9),(2.755,.17,.3),(5.24,.23,.18),(8.99,.08,.09)),
 'glass': ((1,1,1.65),(2.02,.24,.93),(2.71,.21,.62),(5.41,.044,.36)),
 'mallet': ((1,1,.71),(3.996,.35,.15),(8.97,.16,.08)),
 'shortwave': ((1,1,.31),(2,.32,.21),(3,.18,.18),(6,.06,.09)),
}
GROOVES = {
 'none': (), 'afterhours':((0,'kick',1),(1.5,'hat',.6),(2,'kick',.68),(3,'snap',.63),(3.5,'hat',.48)),
 'Petals':((1.4,'tap',.53),(2.6,'hat',.36)), 'tide':((0,'puff',.75),(2.5,'bubble',.68)),
 'swing':((.66,'hat',.5),(1,'snap',.42),(2.66,'hat',.39),(3,'snap',.5)),
 'machine':((0,'kick',1),(1,'snap',.74),(1.5,'hat',.5),(2,'kick',.79),(2.75,'kick',.56),(3,'snap',.66),(3.5,'hat',.48)),
 'lantern':((0,'drum',.94),(1.5,'tap',.65),(2.5,'drum',.62),(3.5,'tap',.52)),
 'bamboo':((0,'puff',.45),(2.75,'tap',.55)), 'embers':((.18,'bubble',.33),(2.4,'snap',.38)),
 'flight':((0,'puff',.6),(2,'hat',.47),(3.5,'hat',.39)), 'sprout':((1,'snap',.39),(2.5,'tap',.45),(3.5,'hat',.36)),
 'paper':((0,'tap',.85),(1,'tap',.5),(2,'snap',.59)),
 'boardwalk':((0,'kick',.79),(.5,'hat',.45),(1,'snap',.66),(2.5,'kick',.6),(3,'snap',.53),(3.5,'hat',.49)),
 'clock':((0,'tick',.59),(1,'tick',.34),(2,'tick',.49),(3,'tick',.35),(4,'tick',.66)),
 'print':((0,'drum',.85),(.75,'tap',.75),(1.5,'snap',.71),(2.5,'drum',.66),(3,'snap',.72)),
 'mirror':((.21,'tick',.27),(2.75,'bubble',.48)), 'enamel':((0,'puff',.58),(1.75,'tap',.61),(3.5,'tick',.49)),
 'cue':((0,'kick',.49),(.88,'tick',.36),(1.88,'tick',.29),(2,'puff',.72),(3.88,'tick',.26)),
}


def voice(kind, note, seconds, rng):
    t = np.arange(round(SR * seconds)) / SR
    freq = 440 * 2 ** ((note - 69) / 12)
    ph = (2 * np.pi * freq) * t
    pi = np.pi
    sine = np.sin
    noise = lambda: rng.uniform(-1, 1, len(t))
    smear = lambda x, n: np.roll(x, n)
    attack, release = .009, .12
    if kind in PLUCKS:
        v = np.zeros_like(t)
        for partial, amp, decay in PLUCKS[kind]:
            if freq * partial < SR * .43:
                v += amp * sine(ph * partial) * np.exp(-t / decay)
        if kind in ('felt','koto','ruan','pizz','harp'):
            nh = noise()
            v += .085 * (nh + smear(nh, 1)) * np.exp(-t * 48)
        attack, release = .0035, .20
    elif kind in ('flute','xiao','air'):
        # Breathy attack, delayed vibrato, and pitch arriving from slightly below.
        phase = ph - freq * .015 * (1 - np.exp(-t * 21)) + .37 * sine(2*pi*4.4*t) * (1-np.exp(-2.2*t))
        nh = noise()
        breath = (nh + smear(nh, 2) + smear(nh, 4) + smear(nh, 8)) / 4
        v = .78*sine(phase) + (.21 if kind == 'xiao' else .08)*sine(phase*2) + .078*sine(phase*3) + .14*breath
        v *= .92 + .08*sine(2*pi*3*t)
        attack, release = (.15,.27) if kind == 'xiao' else (.11,.25)
    elif kind == 'brass':
        v = sine(ph + (.95 + .44*np.exp(-t*6))*sine(2*ph)) + .24*sine(ph*2.004)
        attack, release = .031,.11
    elif kind in ('analog','bow','tide','brush'):
        v = .56*sine(ph) + .26*sine(ph*1.003+1) + .19*sine(ph*.996+.6)
        if kind in ('analog','bow'): v += (.33 if kind == 'bow' else .16)*sine(ph*2.004) + .08*sine(3*ph)
        if kind == 'brush': v += .06*sine(ph/2+.9)
        if kind == 'tide': v *= .8 + .2*sine(2*pi*.38*t+.4)
        attack, release = (.59,.91) if kind in ('bow','tide','air') else (.35,.68)
    elif kind == 'chip':
        v = .73*sine(ph + 1.24*sine(2.01*ph))+.24*sine(ph*3)+.15*sine(ph*5)
    elif kind == 'fm':
        v = sine(ph + 1.35*np.exp(-2*t)*sine(2.001*ph)) + .15*sine(ph*.502)
    else:
        v = sine(ph) + (.14 if kind == 'sub' else .36)*sine(2*ph) + (.37 if kind == 'square' else .075)*sine(3*ph)
        if kind == 'wood': v *= np.exp(-2.1*t)
        attack, release = .024,.14
    attack = min(attack, seconds*.44); release = min(release, seconds*.46)
    env = np.sin(np.minimum(1, t / attack)*pi/2)**2 * np.sin(np.minimum(1, (t[-1]-t)/release)*pi/2)**2
    return v * env


def drum(kind, rng):
    t = np.arange(int(SR*.42))/SR
    n = rng.uniform(-1,1,len(t))
    hp = (n-np.roll(n,1))/2
    sin = np.sin
    phase = lambda f: 2*np.pi*f*t
    if kind in ('kick','puff','drum'):
        f = {'kick':46,'puff':41,'drum':73}[kind]
        x = sin(phase(f) + 10*(1-np.exp(-t*38))) * np.exp(-t*(15 if kind=='puff' else 20))
        if kind == 'drum': x += .25*sin(phase(f*1.59))*np.exp(-t*31)
        if kind != 'puff': x += .15*hp*np.exp(-t*198)
    elif kind == 'tap': x = (.66*sin(phase(420))+.29*sin(phase(1477))+.16*hp)*np.exp(-t*62)
    elif kind == 'tick': x = (.47*sin(phase(1389))+.23*sin(phase(2080))+.2*hp)*np.exp(-t*130)
    elif kind == 'snap': x = (hp + .35*n)*np.exp(-t*48)*(.65+.35*sin(phase(47))**2)
    elif kind == 'bubble': x = .58*sin(phase(225)+5*(1-np.exp(-t*31)))*np.exp(-t*16)
    else: x = hp*np.exp(-t*69)
    return x * np.minimum(1, t*1100) * np.minimum(1,(t[-1]-t)*70)


def render(key):
    sc = SCORES[key]
    rng = np.random.default_rng(7325 + sum(ord(c)*i for i,c in enumerate(key,1)))
    bar = sc.meter * 60 / sc.bpm
    beat = bar / sc.meter
    n = round(SR * bar * 16)
    dry = np.zeros((n,2), dtype=np.float64)
    sends = np.zeros_like(dry)
    fx = {name:drum(name,rng) for _,name,_ in GROOVES[sc.groove]}

    def pan_place(at, sig, level, pan, space=.3):
        sig = sig[:,None] * np.array([math.sqrt(1-pan),math.sqrt(pan)])[None,:] * level
        idx = round(at * SR) % n
        split = min(n-idx,len(sig))
        dry[idx:idx+split] += sig[:split]
        sends[idx:idx+split] += space * sig[:split]
        if len(sig) > split:
            dry[:len(sig)-split] += sig[split:]
            sends[:len(sig)-split] += space * sig[split:]

    def note(at, midi, dur, timbre, gain, pan, space=.3):
        pan_place(at, voice(timbre,midi,dur,rng), gain, pan, space)

    for i in range(16):
        start = i * bar
        root, chord = sc.chords[i%4]
        base = sc.tonic + root
        if sc.groove in ('paper','print','boardwalk','swing','Petals','sprout','clock','enamel'):
            for j in range(sc.meter):
                off = (.58 if j%2 else .07) if sc.groove=='swing' else .05
                delta = chord[(j + i%2) % len(chord)]
                note(start+(j+off)*beat, base+delta+12, beat*1.52, sc.bed,.082 if j==0 else .058,.31+j*.32/sc.meter,.46)
        else:
            for j, delta in enumerate(chord):
                note(start + beat*(j*.16-.16), base+delta, bar+beat*.74,sc.bed,.045,.19+j*.62/max(1,len(chord)-1),.44)
        pace = (0, 1.5, 2.5, 3.5) if sc.groove in ('machine','afterhours','lantern','print') else ((0,2.5) if sc.groove in ('boardwalk','cue','clock','swing','paper','enamel') else (0,))
        for j, tick in enumerate(pace):
            note(start+tick*beat,base-12+(7 if sc.groove in ('paper','swing','boardwalk') and j else 0),
                 beat*(.87 if len(pace)>2 else 1.56),sc.bass,.13 if j==0 else .095,.5,.08)
        if i not in (3,11) or sc.groove in ('machine','boardwalk','paper','print'):
            phrase = sc.phr if i%4 in (0,2) else sc.answer
            for j,(tick,delta,dur) in enumerate(phrase):
                # A later phrase answers a little higher on airy tracks; busier tracks drop one accent instead.
                if i==7 and j==len(phrase)-1 and sc.groove not in ('none','tide'): continue
                lift = 12 if i in (8,12) and j==len(phrase)-1 and sc.lead in ('box','felt','fm','shortwave','glass') else 0
                tm = start+(tick + float(rng.uniform(-.012,.012)))*beat
                note(tm,base+delta+lift,beat*dur+.14,sc.lead,.126 if j%3==0 else .100,.46+(.11 if (i+j)%2 else -.1),.66)
        if i in (3,7,11,15):
            note(start+beat*(sc.meter-.9),base+chord[-1]+12,beat*1.42,'glass' if sc.lead!='glass' else 'flute',.055,.72,.72)
        for tick,name,weight in GROOVES[sc.groove]:
            pan_place(start+tick*beat,fx[name], .113*weight*(1 if i>=4 else .81), .5 if name in ('kick','drum','puff') else (.68 if (i+int(tick))%2 else .33), .13)
    # Stereo early reflections + dark diffuse tail. Circular convolution avoids audible seams.
    track = dry.copy()
    for delay, gain, cross in ((.038,.32,True),(.061,.28,False),(.103,.23,True),(.173,.17,False),(.239,.14,True),(beat*.75,.13,True),(.48,.08,False),(.71,.047,True),(1.02,.028,False)):
        track += sc.wet * gain * np.roll(sends[:,::-1] if cross else sends,round(delay*SR),axis=0)
    track -= np.mean(track,axis=0)
    rms = np.sqrt(np.mean(track**2)); track *= min(.103/max(rms,.0001), 6.5)
    return np.tanh(track*1.03)/1.03


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('ids', nargs='*')
    args = cli.parse_args()
    if set(args.ids) - SCORES.keys(): cli.error('unknown skin: ' + ', '.join(set(args.ids) - SCORES.keys()))
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='tnt-score-') as td:
        temp = Path(td)
        for key in args.ids or SCORES:
            sig = render(key)
            print(f'{key:12s} {len(sig)/SR:5.1f}s  RMS={20*np.log10(np.sqrt(np.mean(sig**2))):.1f}dBFS',flush=True)
            wav = temp / 'score.wav'
            with wave.open(str(wav),'wb') as f:
                f.setparams((2,2,SR,len(sig),'NONE','not compressed'))
                f.writeframes((sig*32767).astype('<i2').tobytes())
            for ext, args in (('ogg', ['-c:a','libvorbis','-q:a','4']),('mp3', ['-c:a','libmp3lame','-q:a','5'])):
                dest = OUT / f'{key}.{ext}'
                # Render beside target, then replace, so failures don't truncate a working asset.
                tmp = OUT / f'{key}.temp.{ext}'
                try:
                    subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav), *args,str(tmp)],check=True)
                    tmp.replace(dest)
                finally:
                    tmp.unlink(missing_ok=True)


if __name__ == '__main__':
    main()
