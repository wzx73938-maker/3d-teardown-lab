#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""One-shot installer for the portable desktop app.

Detects Node / Chrome or Edge, writes .runtime/env.ini, builds icon.ico and
creates a real desktop .lnk through IShellLinkW (no PowerShell COM needed).
Safe to run repeatedly.
"""
import ctypes
import os
import shutil
import struct
import sys
import zlib
from ctypes import wintypes
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
ROOT = APP.parent
RT = APP / '.runtime'
RT.mkdir(parents=True, exist_ok=True)

CLSID_SHELL_LINK = '{00021401-0000-0000-C000-000000000046}'
IID_ISHELLLINKW = '{000214F9-0000-0000-C000-000000000046}'
IID_IPERSISTFILE = '{0000010b-0000-0000-C000-000000000046}'


def find_node():
    # Prefer a system-wide install on E: over the WorkBuddy-managed runtime
    # under C: (that path changes whenever the host app is updated).
    for c in (r'E:\Program Files\nodejs\node.exe',
              r'D:\Program Files\nodejs\node.exe',
              r'C:\Program Files\nodejs\node.exe',
              r'C:\Program Files (x86)\nodejs\node.exe'):
        if Path(c).exists():
            return c
    p = shutil.which('node')
    if p:
        return str(Path(p).resolve())
    return 'node'


def find_browser():
    for c in (r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
              r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'):
        if Path(c).exists():
            return c
    return ''


def make_icon(path: Path, size: int = 64):
    """PNG-in-ICO: dark disc + amber ring + cyan hub, no external libs."""
    cx = cy = (size - 1) / 2.0
    rows = []
    for y in range(size):
        row = bytearray([0])  # PNG filter: none
        for x in range(size):
            dx, dy = x - cx, y - cy
            d = (dx * dx + dy * dy) ** 0.5
            if d > size * 0.48:
                r, g, b, a = 0, 0, 0, 0
            elif size * 0.335 <= d <= size * 0.395:
                r, g, b, a = 216, 169, 110, 255
            elif d <= size * 0.06:
                r, g, b, a = 67, 226, 255, 255
            elif (abs(dx) < 0.8 or abs(dy) < 0.8) and d < size * 0.34:
                r, g, b, a = 92, 116, 134, 110
            elif size * 0.42 <= d <= size * 0.44:
                r, g, b, a = 216, 169, 110, 90
            else:
                r, g, b, a = 11, 15, 20, 255
            row += bytes((r, g, b, a))
        rows.append(bytes(row))

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + \
            struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(b''.join(rows), 9))
           + chunk(b'IEND', b''))
    ico = (struct.pack('<HHH', 0, 1, 1)
           + struct.pack('<BBBBHHII', size, size, 0, 0, 1, 32, len(png), 22)
           + png)
    path.write_bytes(ico)


def make_shortcut(lnk: Path, target: Path, args: str, workdir: Path,
                  icon: Path, desc: str):
    ole32 = ctypes.windll.ole32
    ole32.CoInitialize(None)

    def guid(text):
        buf = (ctypes.c_ubyte * 16)()
        ole32.IIDFromString(text, ctypes.byref(buf))
        return ctypes.byref(buf)

    clsid, iid_link, iid_file = (guid(CLSID_SHELL_LINK), guid(IID_ISHELLLINKW),
                                guid(IID_IPERSISTFILE))
    shell_link = ctypes.c_void_p()
    hr = ole32.CoCreateInstance(clsid, None, 1, iid_link, ctypes.byref(shell_link))
    if hr != 0:
        raise OSError('CoCreateInstance failed: 0x%08x' % (hr & 0xffffffff))

    vt = ctypes.cast(ctypes.cast(shell_link, ctypes.POINTER(ctypes.c_void_p))[0],
                     ctypes.POINTER(ctypes.c_ulonglong))
    addr = lambda i: vt[i]
    LONG = ctypes.c_long
    P = ctypes.c_void_p
    W = wintypes.LPCWSTR

    ctypes.WINFUNCTYPE(LONG, P, W)(addr(20))(shell_link, str(target))          # SetPath
    ctypes.WINFUNCTYPE(LONG, P, W)(addr(11))(shell_link, args)                  # SetArguments
    ctypes.WINFUNCTYPE(LONG, P, W)(addr(9))(shell_link, str(workdir))           # SetWorkingDirectory
    ctypes.WINFUNCTYPE(LONG, P, W, ctypes.c_int)(addr(17))(shell_link, str(icon), 0)
    ctypes.WINFUNCTYPE(LONG, P, W)(addr(7))(shell_link, desc)                   # SetDescription
    ctypes.WINFUNCTYPE(LONG, P, ctypes.c_int)(addr(15))(shell_link, 1)          # SW_SHOWNORMAL

    persist = ctypes.c_void_p()
    qi = ctypes.WINFUNCTYPE(LONG, P, P, ctypes.POINTER(P))(addr(0))
    qi(shell_link, iid_file, ctypes.byref(persist))
    if not persist:
        raise OSError('QueryInterface(IPersistFile) failed')
    pvt = ctypes.cast(ctypes.cast(persist, ctypes.POINTER(P))[0],
                      ctypes.POINTER(ctypes.c_ulonglong))
    save = ctypes.WINFUNCTYPE(LONG, P, W, wintypes.BOOL)(pvt[6])
    hr = save(persist, str(lnk), True)
    if hr != 0:
        raise OSError('IPersistFile::Save failed: 0x%08x' % (hr & 0xffffffff))
    return lnk


def desktop_dir():
    home = Path(os.environ.get('USERPROFILE', r'C:\Users\Lenovo'))
    for p in (home / 'Desktop', home / 'OneDrive' / 'Desktop'):
        if p.is_dir():
            return p
    return home


def main():
    node, browser = find_node(), find_browser()
    if not browser:
        print('[FAIL] Chrome / Edge not found')
        return 1
    env = RT / 'env.ini'
    env.write_text('node=%s\nbrowser=%s\n' % (node, browser), encoding='ascii')
    icon = APP / 'icon.ico'
    make_icon(icon)

    # Launcher lives in the project folder; the desktop stays clean.
    launcher = ROOT / '启动.vbs'
    shutil.copyfile(APP / 'start.vbs', launcher)

    lnk = desktop_dir() / '3D 拆解实验室.lnk'
    if '--desktop' in sys.argv:
        wscript = Path(os.environ.get('WINDIR', r'C:\Windows')) / 'System32' / 'wscript.exe'
        if not wscript.exists():
            print('[FAIL] wscript.exe not found')
            return 1
        make_shortcut(lnk, wscript, '"%s"' % (APP / 'start.vbs'), APP, icon,
                      '3D Teardown Lab - offline desktop app')
        print('[OK] desktop shortcut =', lnk)
    elif lnk.exists():
        lnk.unlink()
        print('[OK] removed desktop shortcut =', lnk)

    print('[OK] node     =', node)
    print('[OK] browser  =', browser)
    print('[OK] env      =', env)
    print('[OK] icon     =', icon, icon.stat().st_size, 'B')
    print('[OK] launcher =', launcher, '(double-click this file)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
