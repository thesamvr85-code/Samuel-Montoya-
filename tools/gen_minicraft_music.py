import numpy as np
import wave
import os

SR = 44100
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

def freq(note):
    name = note[:-1]
    octave = int(note[-1])
    midi = 12 * (octave + 1) + NAMES.index(name)
    return 440.0 * (2 ** ((midi - 69) / 12))

def lcg(seed):
    s = seed & 0x7fffffff
    while True:
        s = (s * 1103515245 + 12345) & 0x7fffffff
        yield (s % 10000) / 10000.0

def make_track(path, seconds, bpm, prog, pent, seed, mood):
    n = int(seconds * SR)
    audio = np.zeros(n, dtype=np.float64)
    rng = lcg(seed)
    beat = 60.0 / bpm
    bar = beat * 4

    def add_tone(start, dur, f, vol, timbre):
        i0 = int(start * SR)
        i1 = min(n, int((start + dur) * SR))
        if i0 >= n:
            return
        t = np.arange(i1 - i0) / SR
        env = np.minimum(1, t * 40) * np.exp(-t * (3.5 if timbre != 'pad' else 0.8))
        if timbre == 'pad':
            w = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2 * t) + 0.3 * np.sin(2 * np.pi * f * 0.5 * t)
        elif timbre == 'bass':
            w = np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2 * t)
        elif timbre == 'lead':
            vibr = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t)
            w = np.sin(2 * np.pi * f * vibr * t) + 0.25 * np.sin(2 * np.pi * f * 2 * t)
        else:
            w = np.sign(np.sin(2 * np.pi * f * t)) * 0.3 + np.sin(2 * np.pi * f * t) * 0.7
        audio[i0:i1] += w * env * vol

    echo = np.zeros(n)
    total_bars = int(seconds / bar)
    for b in range(total_bars):
        chord = prog[b % len(prog)]
        t0 = b * bar
        for note in chord:
            add_tone(t0, bar * 1.05, freq(note), mood['pad'], 'pad')
        add_tone(t0, beat * 3.8, freq(chord[0]) / 2, mood['bass'], 'bass')
        steps = 8
        for s in range(steps):
            if next(rng) < mood['density']:
                note = pent[int(next(rng) * len(pent)) % len(pent)]
                dur = beat / 2 if next(rng) < 0.7 else beat
                add_tone(t0 + s * beat / 2, dur, freq(note), mood['lead'], 'lead')

    d = int(0.28 * SR)
    echo[d:] = audio[:-d] * 0.32
    d2 = int(0.56 * SR)
    echo[d2:] += audio[:-d2] * 0.14
    audio += echo

    if mood.get('wind', 0) > 0:
        t = np.arange(n) / SR
        wind = np.zeros(n)
        chunk = SR * 2
        r = np.random.RandomState(seed)
        for i in range(0, n, chunk):
            seg = r.randn(min(chunk, n - i))
            wind[i:i + len(seg)] = seg
        wind = np.convolve(wind, np.ones(400) / 400, mode='same')
        lfo = 0.5 + 0.5 * np.sin(2 * np.pi * 0.07 * t)
        audio += wind * lfo * mood['wind']

    audio = np.tanh(audio * 1.2) * 0.85
    pcm = (audio * 32767).astype(np.int16)
    with wave.open(path, 'w') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(path, round(os.path.getsize(path) / 1048576, 1), 'MB')

OUT = '/workspace/github__thesamvr85-code__Samuel-Montoya-/minicraft/public/sound'
os.makedirs(OUT, exist_ok=True)

C = lambda s: s
TRACKS = [
    ('night.wav', 1080, 62, [['A2','C3','E3'],['F2','A2','C3'],['D2','F2','A2'],['E2','G2','B2']],
     ['A3','C4','D4','E4','G4','A4'], 777, {'pad':0.10,'bass':0.16,'lead':0.07,'density':0.30,'wind':0.05}),
    ('cave.wav', 1080, 50, [['D2','A2','D3'],['C2','G2','C3'],['B1','F#2','B2'],['A1','E2','A2']],
     ['D4','F4','G4','A4','C5','D5'], 4242, {'pad':0.09,'bass':0.18,'lead':0.06,'density':0.18,'wind':0.03}),
    ('battle.wav', 1080, 128, [['E2','B2','E3'],['C2','G2','C3'],['A1','E2','A2'],['B1','F#2','B2']],
     ['E4','G4','A4','B4','D5','E5','G5'], 1337, {'pad':0.07,'bass':0.22,'lead':0.11,'density':0.62,'wind':0}),
    ('sunrise.wav', 1080, 84, [['C3','E3','G3'],['F2','A2','C3'],['A2','C3','E3'],['G2','B2','D3']],
     ['C4','D4','E4','G4','A4','C5','E5'], 90210, {'pad':0.11,'bass':0.14,'lead':0.09,'density':0.42,'wind':0.02}),
    ('credits.wav', 1080, 72, [['G2','B2','D3'],['E2','G2','B2'],['C3','E3','G3'],['D3','F#3','A3']],
     ['G4','A4','B4','D5','E5','G5'], 555, {'pad':0.12,'bass':0.13,'lead':0.08,'density':0.36,'wind':0.02}),
]
for name, secs, bpm, prog, pent, seed, mood in TRACKS:
    make_track(os.path.join(OUT, name), secs, bpm, prog, pent, seed, mood)
