"""Render the original stereo sound beds with Blender's bundled NumPy and Audaspace.
Run blender --background --factory-startup --python-exit-code 1 --python tasks/ambience.py from web.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import wave

import aud
import numpy as np

RATE = 32000
TAU = 2 * np.pi
OUT = Path(__file__).resolve().parents[1] / 'tasks' / 'generated-ambience'
rng = np.random.default_rng(704)
rand = rng.uniform


def noise(n, low, high, slope=0):
    # Circular, coloured noise. Independent phases give a stereo room without a hard pan.
    f = np.fft.rfftfreq(n, 1 / RATE)
    filt = (f / (low + f)) ** 2 / (1 + (f / high) ** 4) / (1 + f / low) ** slope
    a = np.fft.irfft(np.fft.rfft(rng.normal(size=n)) * filt, n)
    return a / a.std()


class Bed:
    def __init__(self, seconds):
        self.n = RATE * seconds
        self.data = np.zeros((2, self.n))

    def air(self, gain, low, high, slope=0):
        common = noise(self.n, low, high, slope)
        for side in self.data:
            side += gain * (.8 * common + .6 * noise(self.n, low, high, slope))

    def event(self, start, samples, pan=None):
        pan = rand(-.88, .88) if pan is None else pan
        for side, sign in zip(self.data, [-1, 1]):
            i = round(start * RATE + sign * pan * 8) % self.n
            length = min(len(samples), self.n - i)
            gain = (1 + sign * pan) ** .5
            side[i:i+length] += samples[:length] * gain
            if length < len(samples):
                side[:len(samples)-length] += samples[length:] * gain

    def export(self, name, rms):
        y = self.data
        y -= y.mean(axis=1, keepdims=True)
        y = .68 * np.tanh(y * rms / (y.std() * .68))
        OUT.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory() as temp:
            src = str(Path(temp) / 'source.wav')
            with wave.open(src, 'wb') as f:
                f.setparams((2, 2, RATE, 0, 'NONE', ''))
                f.writeframes((y.T * 32767).astype('<i2').tobytes())
            aud.Sound(src).write(str(OUT / (name + '.mp3')), RATE, 2, aud.FORMAT_S16,
                                 aud.CONTAINER_MP3, aud.CODEC_MP3, 128000, 16384)
        print(name, round(y.std(), 4), 'peak', round(abs(y).max(), 3))


def times(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def rain():
    bed = Bed(29)
    bed.air(.63, 130, 9900, .57)
    bed.air(.44, 75, 1300, .8)
    # Fine spray, individual impacts and larger drops hitting a resonant sill.
    for i in range(4300):
        t = times(rand(.009, .055))
        f = rand(470, 4400)
        strike = rng.normal(size=len(t)) + np.sin(TAU * f * t * (1 + t * 4))
        bed.event(rand(0, 29), rand(.06, 1.15) * np.exp(-t * 6 / t[-1]) * strike)
    for i in range(103):
        t = times(.11)
        f = rand(270, 1100)
        drop = .8 * rng.normal(size=len(t)) + .6*np.sin(TAU*f*t) + .35*np.sin(TAU*f*2.81*t)
        bed.event(rand(0, 29), rand(.35, 1.8) * np.exp(-t*rand(58, 150)) * drop)
    bed.export('rain', .075)


def cafe():
    bed = Bed(37)
    bed.air(.28, 50, 1800, .65)
    bed.air(.07, 250, 6500)
    # Indistinct overlapping vowel bands. There is no recorded speech.
    for _ in range(19):
        pan, pitch, start = rand(-.87,.87), rand(95,233), rand(0,2)
        while start < 37:
            for _ in range(rng.integers(3, 11)):
                d = rand(.13,.41)
                t = times(d)
                f = pitch * rand(.92,1.13)
                phase = TAU*f*t*(1+rand(-.055,.055)*t/d)
                a, b = rand(320,800), rand(950,2100)
                voice = sum(np.sin(k*phase) * (np.exp(-((k*f-a)/170)**2)
                            + .28*np.exp(-((k*f-b)/245)**2) + .55/k) for k in range(1, 15))
                bed.event(start, rand(.04,.36) * np.sin(np.pi*t/d)**2 * voice, pan)
                start += d * rand(.59,1.1)
            start += rand(.4, 3.8)
    for _ in range(19):
        pan, start, f = rand(-.8,.8), rand(0,37), rand(800,2250)
        for _ in range(rng.integers(1, 4)):
            t = times(.49)
            clink = sum(np.sin(TAU*f*k*t)*np.exp(-t*rand(15,45)) for k in [1,1.493,2.596,3.917])
            bed.event(start, rand(.17,.85) * clink, pan)
            start += rand(.056,.37)
    for start in (6, 24):
        t = times(2.8)
        bed.event(start, .33*noise(len(t),1300,7300)*np.sin(np.pi*t/t[-1])**2, .51)
    # Short early reflections soften cutlery and room chatter.
    for delay in (.019, .037, .071, .127):
        bed.data += .16 * np.roll(bed.data[::-1], int(RATE*delay), axis=1)
    bed.export('cafe', .083)


def city():
    bed = Bed(41)
    bed.air(.56, 49, 1300, 1.16)
    bed.air(.11, 410, 4800, .5)
    for _ in range(11):
        d, start = rand(4,9), rand(0,41)
        t = times(d)
        pass_by = (t - d/2) / rand(.64,1.4)
        freq = rand(54,106) * (1 - .075*np.tanh(pass_by))
        phase = TAU * np.cumsum(freq) / RATE
        engine = np.sin(phase) + .5*np.sin(2*phase) + .29*np.sin(3*phase)
        tires = noise(len(t), 120, rand(1400,4500), .59)
        s = (engine*.36 + tires*.9) * np.sin(np.pi*t/d)**2 / (1 + pass_by**2)**.6
        direction = rng.choice([-1,1])
        for side, sign in zip(bed.data, [-1,1]):
            side += np.roll(np.pad(s*(1 + sign*direction*.7*np.tanh(pass_by))**.5, (0,bed.n-len(t))), int(start*RATE))
    for start in (2.6, 20.5, 21.1, 36):
        t = times(.38)
        horn = sum(np.sin(TAU*f*t) for f in [382,478,764,956])
        bed.event(start, .093 * horn * np.sin(np.pi*t/.38)**3, -.4)
    # Crickets in the gaps between passing cars.
    for start in (3, 11, 17, 33, 35):
        t = times(.062)
        for chirp in range(4):
            s = .044 * np.sin(TAU * rand(3680, 3770) * t) * np.sin(np.pi*t/.062)**4
            bed.event(start + .108*chirp, s, .55)
    bed.export('city', .10)


def crackles(fire):
    seconds = 31 if fire else 27
    bed = Bed(seconds)
    if fire:
        bed.air(.52, 44, 1030, 1.4)
        bed.air(.18, 420, 8400, .75)
        for _ in range(180):
            t = times(rand(.015,.18))
            bed.event(rand(0,seconds), rand(.2,.84)*noise(len(t),90,rand(440,1300),.7)*np.exp(-t*8/t[-1]))
        for _ in range(16):
            t = times(rand(.5,3.8))
            bed.event(rand(0,seconds), .52 * noise(len(t),48,760,1.2)*np.sin(np.pi*t/t[-1])**2)
    else:
        bed.air(.18, 27, 280, .95)
        bed.air(.28, 550, 7900, .65)
    for _ in range(1150 if fire else 870):
        start, pan = rand(0,seconds), rand(-.68,.68)
        strength = .31 + rand()**4 * (4.2 if fire else 4)
        for j in range(rng.integers(1,4) if fire else 1):
            d = rand(.003,.032) if fire else rand(.001,.008)
            t = times(d)
            spark = rng.normal(size=len(t))*.85
            if fire:
                spark += .34 * np.roll(spark,1)
                spark[:4] += rng.choice([-1,1])*np.array([1.1, .7, -.6, -.3])
            else:
                spark += np.sin(TAU*rand(190,2500)*t)
            bed.event(start, strength*np.exp(-t*8/d)*spark, pan)
            start += rand(.004,.039)
            strength *= .72
    if not fire:
        for start in np.arange(0,seconds,1.8):
            t = times(.013)
            bed.event(start, 1.45*np.exp(-t*516)*np.sin(TAU*850*t), -.24)
    bed.export('fire' if fire else 'vinyl', .084 if fire else .042)


rain()
cafe()
city()
crackles(True)
crackles(False)
