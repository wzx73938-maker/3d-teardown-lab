#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Build the five newly downloaded real-GLB cars into CARM models.

Each entry was picked for naming quality (real wheel_* groups or a clean
Wheel prefix) so the teardown / wheel-spin paths work without patching.
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
ASSETS = ROOT / '_assets'
MODELS = ROOT / 'ferrari-f458' / 'models'
CONV = ROOT / '_build' / 'glb2carm.py'
PY = sys.executable

# glb, out, name, key, target len (m), len-axis, wid-axis, hgt-axis, nose, wheel-prefix
CARS = [
    ('2026_bugatti_tourbillon.glb', 'tourbillon.js', 'tourbillon',
     'CAR_MODEL_TOURBILLON', 4.67, 2, 0, 1, 1, 'Wheel'),
    ('aston_martin_valhalla.glb', 'valhalla.js', 'valhalla',
     'CAR_MODEL_VALHALLA', 4.70, 2, 0, 1, 1, 'Wheel'),
    ('maserati_mc12.glb', 'mc12.js', 'mc12',
     'CAR_MODEL_MC12', 5.14, 2, 0, 1, 1, 'Wheel'),
    ('pagani_huayra_r.glb', 'huayra_r.js', 'huayra_r',
     'CAR_MODEL_HUAYRA_R', 4.83, 2, 0, 1, 1, 'wheel_'),
]


def run(car):
    glb, out, name, key, ln, al, aw, ah, nose, whl = car
    cmd = [PY, str(CONV), str(ASSETS / glb), str(MODELS / out),
           '--name', name, '--len-axis', str(al), '--wid-axis', str(aw),
           '--hgt-axis', str(ah), '--nose', str(nose),
           '--target-len', str(ln), '--key', key, '--wheel-prefix', whl]
    r = subprocess.run(cmd, capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    print('=' * 60)
    print(name)
    print(r.stdout or '', r.stderr or '')
    m = re.search(r'L\s+([\d.]+)\s+W\s+([\d.]+)\s+H\s+([\d.]+)', r.stdout or '')
    return name, (m.groups() if m else None), r.returncode


if __name__ == '__main__':
    only = sys.argv[1:] 
    for c in CARS:
        if only and c[2] not in only:
            continue
        run(c)
