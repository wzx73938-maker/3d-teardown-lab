#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Turn a CARM model around when its source GLB was authored nose-towards -Z.

The track renderer assumes +Z is the nose: front wheel groups sit at +Z, the
chase camera sits behind at -Z, and the cockpit camera looks towards +Z.
`build_new_models.py` picks an axis mapping by matching published W/H, which
cannot detect a 180-degree nose flip. Geometry evidence on the offenders:
the cabin (topmost vertices) sits at +Z and the +Z end is TALLER than the -Z
end (tail / wing), i.e. +Z is actually the rear.

Fix is at the data layer: rotate every vertex 180 degrees about Y
((x, y, z) -> (-x, y, -z), a rigid rotation so winding stays valid), and
swap the wheel group tags so "front left" still means front left.
Idempotent via meta.oriented. Run after every model rebuild.
"""
import base64
import json
import re
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
MODELS = ROOT / 'ferrari-f458' / 'models'

# Verified by the cabin/height audit (see work log 2026-11-07).
REVERSED = {'bolide.js'}

SWAP = {
    'wheel_fl': 'wheel_rr', 'wheel_rr': 'wheel_fl',
    'wheel_fr': 'wheel_rl', 'wheel_rl': 'wheel_fr',
}


def orient(path):
    text = path.read_text(encoding='utf-8')
    m = re.search(r"b64: '([A-Za-z0-9+/=]+)'", text)
    if not m:
        raise ValueError('no b64 payload')
    blob = base64.b64decode(m.group(1))
    if blob[:4] != b'CARM':
        raise ValueError('bad CARM magic')
    ver, meta_len, flags = struct.unpack_from('<III', blob, 4)
    meta = json.loads(blob[16:16 + meta_len].decode('utf-8'))
    if meta.get('oriented'):
        print('[SKIP] %-14s already oriented' % path.name)
        return 0

    payload = bytearray(blob[16 + meta_len:])
    off = 0
    total = 0
    for mesh in meta['mesh']:
        v, i = mesh['v'], mesh['i']
        for k in range(v):
            px, pz = off + k * 6, off + k * 6 + 4
            x = struct.unpack_from('<h', payload, px)[0]
            z = struct.unpack_from('<h', payload, pz)[0]
            struct.pack_into('<h', payload, px, max(-32767, min(32767, -x)))
            struct.pack_into('<h', payload, pz, max(-32767, min(32767, -z)))
        off += v * 6 + i * 2
        total += v
        t = mesh.get('t', '')
        if t in SWAP:
            mesh['t'] = SWAP[t]
            n = mesh.get('n')
            if isinstance(n, str) and n.startswith(t):
                mesh['n'] = SWAP[t] + n[len(t):]
    if off != len(payload):
        raise ValueError('payload size mismatch: %d vs %d' % (off, len(payload)))

    meta['oriented'] = True
    js = json.dumps(meta, separators=(',', ':')).encode('utf-8')
    out = b'CARM' + struct.pack('<III', ver, len(js), flags) + js + bytes(payload)
    b64 = base64.b64encode(out).decode('ascii')
    key = re.search(r'window\.(\w+)\s*=', text)
    key = key.group(1) if key else 'CAR_MODEL'
    path.write_text(
        '/* %s · rotated 180 deg about Y (source GLB nose pointed -Z) */\n'
        "window.%s = { b64: '%s' };\n" % (path.stem, key, b64),
        encoding='utf-8')
    print('[OK]   %-14s rotated %d vertices, wheel groups swapped' %
          (path.name, total))
    return 1


def main():
    fixed = 0
    for name in sorted(REVERSED):
        path = MODELS / name
        if not path.exists():
            print('[FAIL] missing %s' % name)
            continue
        fixed += orient(path)
    print('oriented %d model(s)' % fixed)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
