#!/usr/bin/env python3
"""Compare the audio of a source video and an exported video.

Usage: python3 tools/visual/audio-fft.py source.mp4 exported.webm [start:dur ...]
Prints RMS, peak, clipped samples and the dominant frequencies in each window.
Needs ffmpeg and numpy. Dev-only tool.
"""
import subprocess
import sys

import numpy as np

RATE = 48000
DEFAULT_WINDOWS = [(0.3, 0.5), (1.3, 0.5), (2.3, 0.5)]


def load(path):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-map', '0:a', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'],
        stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(raw[:len(raw) // 2 * 2], dtype='<i2').astype(np.float32) / 32768.0


def peaks(x, start, dur):
    seg = x[int(start * RATE):int((start + dur) * RATE)]
    if seg.size < 4096:
        return []
    spectrum = np.abs(np.fft.rfft(seg * np.hanning(seg.size)))
    if spectrum.max() <= 0:
        return []
    freqs = np.fft.rfftfreq(seg.size, 1 / RATE)
    order = np.argsort(spectrum)[-3:][::-1]
    return [round(float(freqs[i]), 1) for i in order]


def describe(label, path, windows):
    x = load(path)
    print('%s: samples=%d (%.2f s) rms=%.4f peak=%.4f clipped=%d'
          % (label, x.size, x.size / RATE, float(np.sqrt((x ** 2).mean())),
             float(np.abs(x).max()), int((np.abs(x) >= 0.999).sum())))
    for start, dur in windows:
        print('   window %.2f s: top frequencies %s' % (start, peaks(x, start, dur)))


if __name__ == '__main__':
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    windows = DEFAULT_WINDOWS
    if len(sys.argv) > 3:
        windows = [tuple(float(v) for v in arg.split(':')) for arg in sys.argv[3:]]
    describe('source', sys.argv[1], windows)
    describe('export', sys.argv[2], windows)
