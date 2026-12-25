#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Build the newly downloaded GLBs into merged single-file CARM models.

Axis mapping is auto-detected: try candidates, score the resulting W/H against
the real published dimensions, keep the best. Default Z-forward is tried first
and accepted immediately when it already matches.
"""
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
ASSETS = ROOT / '_assets'
MODELS_DIR = ROOT / 'ferrari-f458' / 'models'
CONV = ROOT / '_build' / 'glb2carm.py'
MERGE = ROOT / 'app' / 'tools' / 'merge_carm.py'
PY = sys.executable

CARS = [
    # source glb, output js, name, window key, target length(m), real W, real H, min bytes
    ('2014_ferrari_laferrari.glb', 'laferrari.js', 'laferrari',
     'CAR_MODEL_LAFERRARI', 4.702, 1.992, 1.116, 10000000),
    ('mclaren_senna.glb', 'senna.js', 'senna',
     'CAR_MODEL_SENNA', 4.744, 1.958, 1.229, 11000000),
    ('free_lamborghini_revuelto.glb', 'revuelto.js', 'revuelto',
     'CAR_MODEL_REVUELTO', 4.947, 2.033, 1.160, 4800000),
]

ENV = dict(os.environ, PYTHONIOENCODING='utf-8')


def axis_candidates():
    default = (2, 0, 1, 1)
    yield default
    for ln in (0, 1, 2):
        for wd in (0, 1, 2):
            if wd == ln:
                continue
            hg = 3 - ln - wd
            for nose in (1, -1):
                ax = (ln, wd, hg, nose)
                if ax != default:
                    yield ax


def convert(src, out, name, key, length, ax):
    ln, wd, hg, nose = ax
    cmd = [PY, str(CONV), str(src), str(out),
           '--name', name, '--len-axis', str(ln), '--wid-axis', str(wd),
           '--hgt-axis', str(hg), '--nose', str(nose),
           '--target-len', str(length), '--key', key]
    r = subprocess.run(cmd, capture_output=True, text=True,
                       encoding='utf-8', errors='replace', env=ENV)
    if r.returncode != 0:
        return None
    m = re.search(r'L\s+([\d.]+)\s+W\s+([\d.]+)\s+H\s+([\d.]+)', r.stdout or '')
    if not m:
        return None
    return float(m.group(2)), float(m.group(3))


def main():
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    tmp = MODELS_DIR / '_axis_probe.js'
    failed = 0
    for glb, out, name, key, length, rw, rh, minsz in CARS:
        src = ASSETS / glb
        if not src.exists() or src.stat().st_size < minsz:
            print('[SKIP] %s (missing or incomplete)' % glb)
            failed += 1
            continue
        best = None
        for ax in axis_candidates():
            dims = convert(src, tmp, name, key, length, ax)
            if not dims:
                continue
            w, h = dims
            score = abs(w - rw) / rw + abs(h - rh) / rh
            if best is None or score < best[0]:
                best = (score, ax, w, h)
            if score < 0.12:
                break
        if not best:
            print('[FAIL] %s: no axis mapping produced a valid model' % glb)
            failed += 1
            continue
        score, ax, w, h = best
        final = MODELS_DIR / out
        convert(src, final, name, key, length, ax)
        subprocess.run([PY, str(MERGE), str(final)], check=True, env=ENV)
        print('[OK] %-16s axes=%s W=%.3f H=%.3f (published %.3f / %.3f) score=%.3f'
              % (out, ax, w, h, rw, rh, score))
    if tmp.exists():
        tmp.unlink()
    # GLBs whose meshes are all named "Object_N" have no separable wheel nodes.
    # Audit every model and append procedural wheels where the four groups are
    # missing - otherwise a rebuild silently brings back empty wheel arches.
    subprocess.run([PY, str(ROOT / 'app' / 'tools' / 'fix_wheels.py')],
                   check=True, env=ENV)
    # Axis matching only checks W/H - it CANNOT detect a GLB authored with the
    # nose towards -Z. Re-apply the verified 180-degree correction every build.
    subprocess.run([PY, str(ROOT / 'app' / 'tools' / 'fix_orientation.py')],
                   check=True, env=ENV)
    print('built %d/%d models' % (len(CARS) - failed, len(CARS)))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
