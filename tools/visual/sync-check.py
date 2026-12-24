#!/usr/bin/env python3
"""Compare audio marker times in a source video and an exported video.

Usage:
  python3 tools/visual/sync-check.py source.mp4 exported.webm
  python3 tools/visual/sync-check.py --selftest

Decodes both files at 48 kHz mono, finds each marker onset at sample level
(1 ms envelope, threshold at 15% of the peak), then refines the whole-file
lag by cross-correlating the two envelopes. Needs ffmpeg and numpy.
Dev-only tool.
"""
import subprocess
import sys

import numpy as np

RATE = 48000
ENV_STEP = 48          # 1 ms envelope
QUIET_GAP = 0.05       # a marker needs 50 ms of quiet before it counts


def envelope(path):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-map', '0:a', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'],
        stdout=subprocess.PIPE, check=True).stdout
    samples = np.frombuffer(raw[:len(raw) // 2 * 2], dtype='<i2').astype(np.float32)
    if samples.size == 0:
        return np.zeros(0)
    blocks = samples[:samples.size // ENV_STEP * ENV_STEP].reshape(-1, ENV_STEP)
    return np.sqrt((blocks ** 2).mean(axis=1))


def onsets(env):
    """Marker start times in seconds, at 1 ms resolution."""
    if env.size == 0:
        return []
    peak = float(env.max()) or 1.0
    threshold = peak * 0.15
    quiet = int(QUIET_GAP * 1000)
    marks = []
    last = -quiet
    for i, value in enumerate(env):
        if value > threshold and i - last > quiet:
            marks.append(round(i / 1000.0, 3))
            last = i
        elif value > threshold:
            last = i
    return marks


def whole_file_lag(a, b):
    """Best lag between two envelopes in milliseconds (positive = b is later)."""
    size = min(a.size, b.size)
    if size < 16:
        return 0.0
    x = a[:size] - a[:size].mean()
    y = b[:size] - b[:size].mean()
    n = 1 << int(np.ceil(np.log2(size * 2)))
    corr = np.fft.irfft(np.fft.rfft(y, n) * np.conj(np.fft.rfft(x, n)), n)
    lag = int(np.argmax(corr))
    if lag > n // 2:
        lag -= n
    return lag * 1.0  # one envelope step is 1 ms


def report(source, export):
    a, b = envelope(source), envelope(export)
    sa, sb = onsets(a), onsets(b)
    print('source markers:', sa)
    print('export markers:', sb)
    offsets = []
    for i in range(min(len(sa), len(sb))):
        offset = round((sb[i] - sa[i]) * 1000, 1)
        offsets.append(offset)
        print('marker %d offset: %+.1f ms' % (i + 1, offset))
    if offsets:
        print('mean offset: %+.1f ms | max |offset|: %.1f ms | drift: %+.1f ms'
              % (sum(offsets) / len(offsets), max(abs(o) for o in offsets), offsets[-1] - offsets[0]))
    print('whole-file lag (cross-correlation): %+.1f ms' % whole_file_lag(a, b))
    print('precision: 1 ms (48 kHz envelope steps)')
    return offsets


def selftest():
    import tempfile, os
    ok = True
    for expected in (0, 10, 20, 40, 50, -15):
        folder = tempfile.mkdtemp()
        base = os.path.join(folder, 'a.wav')
        shifted = os.path.join(folder, 'b.wav')
        # both files come from the same undelayed tone; a negative offset is
        # made by delaying the source instead of the export
        plain = os.path.join(folder, 'plain.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=0.2',
                        '-ar', '48000', '-ac', '1', plain], check=True)
        for out, delay in ((base, 500 + max(0, -expected)), (shifted, 500 + max(0, expected))):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', plain, '-af',
                            'adelay=%d|%d' % (delay, delay), out], check=True)
        a, b = envelope(base), envelope(shifted)
        lag = whole_file_lag(a, b)
        measured = lag
        good = abs(measured - expected) <= 2
        ok = ok and good
        print('%s expected %+d ms, measured %+.1f ms' % ('PASS' if good else 'FAIL', expected, measured))
    print('SELFTEST', 'PASS' if ok else 'FAIL')
    return ok


if __name__ == '__main__':
    if len(sys.argv) >= 2 and sys.argv[1] == '--selftest':
        sys.exit(0 if selftest() else 1)
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    report(sys.argv[1], sys.argv[2])
