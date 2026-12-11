import numpy as np
import wave
import os

SR = 44100
BPM = 80
BEAT = 60.0 / BPM
BAR = BEAT * 4

PROGRESSION = [
    ['C3', 'E3', 'G3', 'B3'],
    ['A2', 'C3', 'E3', 'G3'],
    ['F2', 'A2', 'C3', 'E3'],
    ['G2', 'B2', 'D3', 'F3'],
]

NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
NOTE_FREQS = {}
for octave in range(1, 7):
    for i, name in enumerate(NAMES):
        midi = 12 * (octave + 1) + i
        NOTE_FREQS[f'{name}{octave}'] = 440.0 * (2 ** ((midi - 69) / 12))

PENT = ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5']

total_bars = 64
total_samples = int(total_bars * BAR * SR)
left = np.zeros(total_samples)
right = np.zeros(total_samples)


def add_note(start, dur, freq, vol, attack, release, detune=0.0, pan=0.0):
    i0 = int(start * SR)
    n = int(dur * SR)
    if i0 >= total_samples:
        return
    if i0 + n > total_samples:
        n = total_samples - i0
    if n <= 0:
        return
    t = np.arange(n) / SR
    env = np.ones(n)
    a = min(int(attack * SR), n // 2)
    r = min(int(release * SR), n // 2)
    if a > 0:
        env[:a] = np.linspace(0, 1, a)
    if r > 0:
        env[n - r:] = np.linspace(1, 0, r)
    w = (np.sin(2 * np.pi * freq * t) * 0.6
         + np.sin(2 * np.pi * (freq * 2 + detune) * t) * 0.25
         + np.sin(2 * np.pi * freq * 0.5 * t) * 0.15)
    sig = w * env * vol
    lg = 1 - max(0.0, pan)
    rg = 1 + min(0.0, pan)
    left[i0:i0 + n] += sig * lg
    right[i0:i0 + n] += sig * rg


rng = np.random.default_rng(1337)

for bar in range(total_bars):
    chord = PROGRESSION[(bar // 2) % 4]
    t0 = bar * BAR
    variation = bar // 8
    for ni, note in enumerate(chord):
        freq = NOTE_FREQS[note]
        pan = [-0.4, 0.4, -0.3, 0.3][ni]
        add_note(t0, BAR * 1.05, freq, 0.085, 0.5, 0.9,
                 detune=variation * 0.7, pan=pan)

for bar in range(total_bars):
    chord = PROGRESSION[(bar // 2) % 4]
    root = NOTE_FREQS[chord[0]]
    t0 = bar * BAR
    for beat in range(4):
        if beat % 2 == 0:
            add_note(t0 + beat * BEAT, BEAT * 1.6, root / 2, 0.11, 0.005, 0.12)

for bar in range(total_bars):
    variation = bar // 8
    if variation % 2 == 1 and bar % 2 == 1:
        continue
    t0 = bar * BAR
    steps = 8
    for s in range(steps):
        if rng.random() < 0.55:
            note = PENT[int(rng.integers(0, len(PENT)))]
            freq = NOTE_FREQS[note] * (2 if (variation >= 2 and rng.random() < 0.3) else 1)
            pan = rng.random() * 1.2 - 0.6
            add_note(t0 + s * BAR / steps, 0.5, freq, 0.05, 0.012, 0.35, pan=pan)

mix = np.stack([left, right], axis=1)
peak = np.max(np.abs(mix))
if peak > 0:
    mix = mix / peak * 0.72

fade = int(0.05 * SR)
mix[:fade] *= np.linspace(0, 1, fade)[:, None]
mix[-fade:] *= np.linspace(1, 0, fade)[:, None]

pcm = (mix * 32767).astype(np.int16)

os.makedirs('public/sound', exist_ok=True)
with wave.open('public/sound/liacraft-theme.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())

size = os.path.getsize('public/sound/liacraft-theme.wav')
print('WAV generado:', round(size / (1024 * 1024), 1), 'MB · duración:', round(total_samples / SR), 's')
