#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Add procedural wheels to CARM models whose GLB has no separable wheel nodes.

Some free GLBs name every mesh "Object_N" with no tyre/rim material hints, so
glb2carm.py cannot tag wheel_* groups and buildWheelsGLB() returns an empty
group - the car renders with empty arches. This tool appends four real wheel
meshes (tyre + rim) directly into the CARM payload, without touching any of
the existing geometry or the renderer.

Safe to run repeatedly: models that already have all four groups are skipped.
"""
import base64
import json
import math
import re
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
MODELS = ROOT / 'ferrari-f458' / 'models'
QS = 5000.0
NEED = ('wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr')

# Wheel geometry per car, from the published track width / wheel radius.
TARGETS = {
    'bolide.js': dict(wb=2.75, tf=0.8745, tr=0.8305, rf=0.340, rr=0.355),
    'senna.js': dict(wb=2.670, tf=0.850, tr=0.820, rf=0.325, rr=0.340),
}

UNIT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]


def read_carm(path):
    text = path.read_text(encoding='utf-8')
    m = re.search(r"b64: '([A-Za-z0-9+/=]+)'", text)
    if not m:
        raise ValueError('no b64 payload: %s' % path)
    blob = base64.b64decode(m.group(1))
    if blob[:4] != b'CARM':
        raise ValueError('bad CARM magic: %s' % path)
    ver, meta_len, flags = struct.unpack_from('<III', blob, 4)
    meta = json.loads(blob[16:16 + meta_len].decode('utf-8'))
    payload = blob[16 + meta_len:]
    key = re.search(r'window\.(\w+)\s*=', text)
    return text, key.group(1) if key else 'CAR_MODEL', ver, flags, meta, payload


def ring(cx, cy, cz, outer, inner, width, n=24):
    """A tyre-shaped annulus extruded along X (the car's width axis)."""
    verts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        co, si = math.cos(a), math.sin(a)
        y, z = cy + outer * co, cz + outer * si
        yi, zi = cy + inner * co, cz + inner * si
        verts.extend([(cx - width / 2, y, z), (cx + width / 2, y, z),
                      (cx - width / 2, yi, zi), (cx + width / 2, yi, zi)])
    idx = []
    for i in range(n):
        j = (i + 1) % n
        a, b = 4 * i, 4 * j
        oL, oR, iL, iR = a, a + 1, a + 2, a + 3
        oL2, oR2, iL2, iR2 = b, b + 1, b + 2, b + 3
        idx.extend([oL, oR, oR2, oL, oR2, oL2])          # tread
        idx.extend([oL, iL, iL2, oL, iL2, oL2])          # left face
        idx.extend([oR, oR2, iR2, oR, iR2, iR])          # right face
    return verts, idx


def add_materials(meta):
    def find(role):
        for i, m in enumerate(meta['mats']):
            if m.get('role') == role:
                return i
        return None
    tyre = find('rubber')
    if tyre is None:
        meta['mats'].append({
            'name': 'proc_tyre', 'role': 'rubber',
            'pbrMetallicRoughness': {'baseColorFactor': [0.05, 0.05, 0.06, 1],
                                     'metallicFactor': 0.0, 'roughnessFactor': 0.92}})
        tyre = len(meta['mats']) - 1
    rim = find('rim')
    if rim is None:
        meta['mats'].append({
            'name': 'proc_rim', 'role': 'rim',
            'pbrMetallicRoughness': {'baseColorFactor': [0.52, 0.56, 0.62, 1],
                                     'metallicFactor': 0.86, 'roughnessFactor': 0.30}})
        rim = len(meta['mats']) - 1
    return tyre, rim


def fix(path, spec):
    text, key, ver, flags, meta, payload = read_carm(path)
    have = {m.get('t') for m in meta['mesh']}
    if all(k in have for k in NEED):
        print('[SKIP] %-14s already has all four wheel groups' % path.name)
        return 0
    tyre_mat, rim_mat = add_materials(meta)
    zf = spec['wb'] / 2 - 0.18
    zr = -spec['wb'] / 2 - 0.18
    positions = [
        ('wheel_fl', -spec['tf'], zf, spec['rf']),
        ('wheel_fr', spec['tf'], zf, spec['rf']),
        ('wheel_rl', -spec['tr'], zr, spec['rr']),
        ('wheel_rr', spec['tr'], zr, spec['rr']),
    ]
    extra = bytearray()
    for top, cx, cz, radius in positions:
        cy = radius
        wheel_w = radius * 0.82
        for outer, inner, width, mat, suffix in (
            (radius, radius * 0.63, wheel_w, tyre_mat, 'tyre'),
            (radius * 0.65, 0.028, wheel_w * 1.03, rim_mat, 'rim'),
        ):
            verts, idx = ring(cx, cy, cz, outer, inner, width)
            for (x, y, z) in verts:
                extra += struct.pack('<hhh', int(round(x * QS)),
                                     int(round(y * QS)), int(round(z * QS)))
            for i in idx:
                extra += struct.pack('<H', i)
            meta['mesh'].append({
                'n': top + '_' + suffix, 't': top, 'm': mat,
                'v': len(verts), 'i': len(idx), 'x': UNIT,
            })
    js = json.dumps(meta, separators=(',', ':')).encode('utf-8')
    blob = (b'CARM' + struct.pack('<III', ver, len(js), flags) + js
            + payload + bytes(extra))
    b64 = base64.b64encode(blob).decode('ascii')
    head = ('/* %s  ·  procedural wheels added (source GLB had no wheel nodes)\n'
            '   four groups: fl/fr/rl/rr — tyre + rim each */\n' % path.stem)
    path.write_text(head + "window.%s = { b64: '%s' };\n" % (key, b64),
                    encoding='utf-8')
    print('[OK]   %-14s +8 meshes (4 tyres + 4 rims), %.2f MB'
          % (path.name, path.stat().st_size / 1048576.0))
    return 1


def auto_spec(meta):
    """Fallback wheel geometry when no hand-tuned numbers are available."""
    length = float(meta.get('len') or 4.6)
    width = float(meta.get('wid') or 2.0)
    height = float(meta.get('hgt') or 1.2)
    return dict(wb=length * 0.58, tf=width * 0.42, tr=width * 0.41,
                rf=height * 0.29, rr=height * 0.30)


def main():
    fixed = 0
    for path in sorted(MODELS.glob('*.js')):
        if path.name.startswith('_'):
            continue
        try:
            _text, _key, _ver, _flags, meta, _payload = read_carm(path)
        except Exception as e:
            print('[SKIP] %-14s %s' % (path.name, e))
            continue
        have = {m.get('t') for m in meta['mesh']}
        if all(k in have for k in NEED):
            continue
        fixed += fix(path, TARGETS.get(path.name) or auto_spec(meta))
    # The 180-degree nose correction must survive ANY rebuild path, not just
    # build_new_models.py. This tool is the common post-processing step for
    # every CARM conversion, so run it here too (idempotent via meta.oriented).
    try:
        import fix_orientation
        fix_orientation.main()
    except Exception as e:
        print('[WARN] orientation step: %s' % e)
    print('patched %d model(s); all models audited' % fixed)
    return 0


if __name__ == '__main__':
    sys.exit(main())
