# A small sample MIDI backing track for PianoLab (written by Claude, CC0): 8 bars, C - G - Am - F twice, 96 BPM.
import struct, sys
TPQ = 480
def vlq(n):
    b = [n & 0x7f]; n >>= 7
    while n: b.insert(0, (n & 0x7f) | 0x80); n >>= 7
    return bytes(b)
def track(name, events, ch):
    # events: (tick, kind, note, vel)
    ev = [(0, b'\xff\x03' + vlq(len(name)) + name.encode())]
    for t, on, n, v in events:
        ev.append((t, bytes([(0x90 if on else 0x80) | ch, n, v])))
    ev.sort(key=lambda e: e[0])
    out, last = b'', 0
    for t, data in ev:
        out += vlq(t - last) + data; last = t
    out += vlq(0) + b'\xff\x2f\x00'
    return b'MTrk' + struct.pack('>I', len(out)) + out
def notes(lst, ch):
    ev = []
    for start, length, n, v in lst:
        ev += [(start, True, n, v), (start + length, False, n, 0)]
    return ev
Q = TPQ; BAR = 4 * Q
prog = [('C', 48, [60, 64, 67]), ('G', 43, [59, 62, 67]), ('A', 45, [60, 64, 69]), ('F', 41, [60, 65, 69])] * 2
chords, bass, drums, mel = [], [], [], []
for i, (_, root, tri) in enumerate(prog):
    b = i * BAR
    for beat in (0, 2):  # half-note chords
        for n in tri: chords.append((b + beat * Q, 2 * Q - 20, n - 12 + 12, 70))
    for st, ln in ((0, 3 * Q // 2), (3 * Q // 2, Q // 2), (2 * Q, 2 * Q - 20)):  # bass with the kick
        bass.append((b + st, ln, root, 90))
    for k in (0, 3 * Q // 2, 2 * Q): drums.append((b + k, 60, 36, 100))
    for s_ in (Q, 3 * Q): drums.append((b + s_, 60, 38, 95))
    for h in range(8): drums.append((b + h * Q // 2, 30, 42, 60))
# Melody: one phrase per 2 bars, in C4-C5.
phr = [[(0, 2, 64), (2, 1, 67), (3, 1, 69), (4, 4, 67)], [(0, 1, 72), (1, 1, 71), (2, 2, 69), (4, 2, 65), (6, 2, 64)]]
for i in range(4):
    for beat, ln, n in phr[i % 2]:
        mel.append((i * 2 * BAR + beat * Q, ln * Q - 30, n, 90))
tempo = b'MTrk'
tt = vlq(0) + b'\xff\x03' + vlq(len('Sample: pop in C')) + b'Sample: pop in C' + vlq(0) + b'\xff\x51\x03' + struct.pack('>I', 60000000 // 96)[1:] + vlq(0) + b'\xff\x58\x04\x04\x02\x18\x08' + vlq(0) + b'\xff\x2f\x00'
data = b'MThd' + struct.pack('>IHHH', 6, 1, 5, TPQ) + b'MTrk' + struct.pack('>I', len(tt)) + tt
data += track('Drums', notes(drums, 9), 9) + track('Bass', notes(bass, 1), 1) + track('Chords', notes(chords, 2), 2) + track('Melody', notes(mel, 0), 0)
open(sys.argv[1], 'wb').write(data)
print(len(data), 'bytes')
