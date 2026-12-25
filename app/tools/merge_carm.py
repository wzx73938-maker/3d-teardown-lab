#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Merge CARM meshes by (material, bucket) to cut WebGL draw calls.

Some GLB exports split a car into thousands of tiny nodes. Keeping them
separate means one THREE.Mesh (and one draw call) each, which tanks the frame
rate. This tool repacks the existing single-file JS model without touching
geometry: vertices are kept in their original int16 quantized form.

Usage: python app/tools/merge_carm.py <model.js>
"""
import base64
import json
import re
import struct
import sys
from pathlib import Path

MAX_V = 65000  # uint16 indices


def parse(path):
    text = path.read_text(encoding='utf-8')
    m = re.search(r"window\.(\w+)\s*=\s*\{\s*b64:\s*'([A-Za-z0-9+/=]+)'\s*\}", text)
    if not m:
        raise ValueError('not a CARM single-file model: %s' % path)
    src = re.search(r'source:\s*([^\s*]+)', text)
    return text, m.group(1), m.group(2), (src.group(1) if src else path.name)


def decode(b64):
    blob = base64.b64decode(b64)
    if blob[:4] != b'CARM':
        raise ValueError('bad CARM magic')
    ver, meta_len, flags = struct.unpack_from('<III', blob, 4)
    off = 16
    meta = json.loads(blob[off:off + meta_len].decode('utf-8'))
    off += meta_len
    meshes = []
    for m in meta['mesh']:
        v, i = int(m['v']), int(m['i'])
        vs = struct.unpack_from('<%dh' % (v * 3), blob, off)
        off += v * 3 * 2
        ids = struct.unpack_from('<%dH' % i, blob, off)
        off += i * 2
        meshes.append((m, list(vs), list(ids)))
    if off != len(blob):
        raise ValueError('CARM payload length mismatch (%d != %d)' % (off, len(blob)))
    return ver, flags, meta, meshes


def merge(meshes):
    buckets = {}
    for m, vs, ids in meshes:
        buckets.setdefault((m.get('m'), m.get('t')), []).append((m, vs, ids))

    out = []
    step = (MAX_V // 3) * 3
    for (_mi, _top), group in buckets.items():
        allv, alli = [], []
        for m, vs, ids in group:
            base = len(allv) // 3
            allv.extend(vs)
            alli.extend(base + i for i in ids)
        pos = 0
        while pos < len(alli):
            chunk = alli[pos:pos + step]
            remap, vv, ii = {}, [], []
            for vi in chunk:
                r = remap.get(vi)
                if r is None:
                    # vv is a FLAT xyz array: its length is 3x the vertex count.
                    r = len(vv) // 3
                    remap[vi] = r
                    vv.extend(allv[vi * 3:vi * 3 + 3])
                ii.append(r)
            if vv:
                nm = dict(group[0][0])
                nm['v'] = len(vv) // 3
                nm['i'] = len(ii)
                out.append((nm, vv, ii))
            pos += step
    return out


def encode(ver, flags, meta, meshes):
    meta['mesh'] = [m for m, _, _ in meshes]
    js = json.dumps(meta, separators=(',', ':')).encode('utf-8')
    payload = bytearray()
    for _m, vs, ids in meshes:
        for k in range(0, len(vs), 3):
            payload += struct.pack('<hhh', vs[k], vs[k + 1], vs[k + 2])
        for i in ids:
            payload += struct.pack('<H', i)
    blob = b'CARM' + struct.pack('<III', ver, len(js), flags) + js + bytes(payload)
    return base64.b64encode(blob).decode('ascii')


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    path = Path(sys.argv[1])
    _text, key, b64, src = parse(path)
    ver, flags, meta, meshes = decode(b64)
    before = len(meshes)
    out = merge(meshes)
    b64new = encode(ver, flags, meta, out)
    head = ('/* %s  ·  GLB → CARM (merged)   verts=%d tris=%d meshes=%d\n'
            '   source: %s */\n' % (meta.get('name', path.stem),
                                     sum(m['v'] for m, _, _ in out),
                                     sum(m['i'] for m, _, _ in out) // 3,
                                     len(out), src))
    path.write_text(head + "window.%s = { b64: '%s' };\n" % (key, b64new),
                    encoding='utf-8')
    print('%s: %d meshes -> %d meshes (%.2f MB)'
          % (path.name, before, len(out), path.stat().st_size / 1048576.0))
    return 0


if __name__ == '__main__':
    sys.exit(main())
