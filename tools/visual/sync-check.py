#!/usr/bin/env python3
"""Compare audio marker times in a source video and an exported video.

Usage: python3 tools/visual/sync-check.py source.mp4 exported.webm
Prints the detected marker onsets for both files and the offset at each marker.
Needs ffmpeg on PATH. Dev-only tool.
"""
import struct
import subprocess
import sys

RATE = 8000
WINDOW = 0.02


def onsets(path):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-map', '0:a', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'],
        stdout=subprocess.PIPE, check=True).stdout
    count = len(raw) // 2
    samples = struct.unpack('<%dh' % count, raw[:count * 2])
    size = int(RATE * WINDOW)
    energy = []
    for i in range(0, count - size, size):
        seg = samples[i:i + size]
        energy.append(sum(x * x for x in seg) / size)
    peak = max(energy) or 1
    marks, was_on = [], False
    for i, value in enumerate(energy):
        on = value > peak * 0.15
        if on and not was_on:
            marks.append(round(i * WINDOW, 2))
        was_on = on
    return marks


if __name__ == '__main__':
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    a, b = onsets(sys.argv[1]), onsets(sys.argv[2])
    print('source markers:', a)
    print('export markers:', b)
    for i in range(min(len(a), len(b))):
        print('marker %d offset: %+d ms' % (i + 1, round((b[i] - a[i]) * 1000)))
