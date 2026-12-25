#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Idempotent, atomic patcher for the three lab pages + the track simulator.

Additive only: original files are backed up once to app/.backup/, and every
rewrite is validated in memory before anything is written to disk.
Run: python app/tools/patch.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
APP = ROOT / 'app'
BACKUP = APP / '.backup'

MARK_APP = '/* LAB-SMOOTH v1 */'
MARK_TRACK = 'LAB-TRACK-SMOOTH v1'
MARK_HTML = '<!-- LAB-SMOOTH-INJECT -->'
MARK_AUDIO = 'LAB-AUDIO v1'

APPS = ['ferrari-f458/app.js', 'maybach-s680/app.js', 'drone-qx450/app.js']
HTMLS = ['ferrari-f458/index.html', 'maybach-s680/index.html', 'drone-qx450/index.html']


class PatchError(Exception):
    pass


def must(cond, msg):
    if not cond:
        raise PatchError(msg)


def read(rel):
    return (ROOT / rel).read_text(encoding='utf-8')


def sub1(text, pattern, repl, label, flags=0):
    new, n = re.subn(pattern, repl, text, count=1, flags=flags)
    must(n == 1, '%s: expected 1 match, got %d' % (label, n))
    return new


def literal1(text, old, new, label):
    n = text.count(old)
    must(n == 1, '%s: expected 1 occurrence, got %d' % (label, n))
    return text.replace(old, new, 1)


# ------------------------------------------------------------------ app.js
def rewrite_update_camera(text, label):
    start = text.find('  function updateCamera(dt) {')
    must(start >= 0, label + ': updateCamera() not found')
    kpos = text.find('const k = 1 - Math.exp(', start)
    must(kpos >= 0, label + ': camera damping line not found')
    end = text.find('\n  }\n', kpos)
    must(end >= 0, label + ': updateCamera() closing brace not found')

    prefix = text[start:kpos]
    prefix, n = re.subn(
        r'[ \t]*if \(cam\.auto && !dragging\) cam\.tTheta \+= dt \* [\d.]+;[ \t]*\n',
        '', prefix)
    must(n == 1, label + ': auto-rotation line not found (got %d)' % n)

    body = (prefix.rstrip() + '\n'
            '    LAB.stepCamera(cam, camera, dt, { dragging: dragging, explode: explode, '
            'selected: selected, W: W, H: H });\n'
            '  }\n')
    return text[:start] + body + text[end + len('\n  }\n'):]


def patch_app(text, rel, ferrari):
    label = rel
    must(MARK_APP not in text, label + ': already patched (remove backup to re-run)')

    # Input coefficients are read from the ORIGINAL handlers so every page keeps
    # its own sensitivity and zoom limits.
    zoom = re.search(
        r'cam\.tRadius\s*=\s*clamp\(cam\.tRadius\s*\*\s*Math\.pow\([^)]*\),\s*([\d.]+),\s*([\d.]+)\)',
        text)
    min_r = zoom.group(1) if zoom else '3'
    max_r = zoom.group(2) if zoom else '60'
    rt = re.search(r'cam\.tTheta -= dx \* ([\d.]+)', text)
    rp = re.search(r'cam\.tPhi = clamp\(cam\.tPhi - dy \* ([\d.]+)', text)
    rot_t = rt.group(1) if rt else '0.0062'
    rot_p = rp.group(1) if rp else '0.0052'

    # 1) spring state for the explode progress
    text = literal1(
        text, '  const cam = {\n',
        '  /* LAB-SMOOTH v1 */\n  const __labExpVel = { v: 0 };\n\n  const cam = {\n',
        label + ': cam declaration')

    # 2) replace the one-pole camera lerp with the shared critically-damped step
    text = rewrite_update_camera(text, label)

    # 3) bind inertia + normalized wheel, right after the page wires its handlers
    hook = ('    initInteraction();\n'
            '    ' + MARK_APP + '\n'
            '    LAB.bindCamera(cam, canvas, { syncToggles: syncToggles, '
            'minRadius: %s, maxRadius: %s, rotTheta: %s, rotPhi: %s });\n'
            % (min_r, max_r, rot_t, rot_p))
    if ferrari:
        hook += ('    LAB.onCar = function (id) { switchCar(id); };\n'
                 '    LAB.onMode = function (m) { setMode(m); };\n')
    text = literal1(text, '    initInteraction();\n', hook, label + ': initInteraction call')

    # 4) spring-like explode (critically damped, no linear snap)
    text = sub1(
        text,
        r'[ \t]*const k = 1 - Math\.exp\(-dt \* [\d.]+\);[ \t]*\n'
        r'[ \t]*if \(Math\.abs\(explodeTarget - explode\) < [\d.]+\)[^\n]*\n'
        r'[ \t]*else[^\n]*\n',
        '    explode = LAB.smoothDamp(explode, explodeTarget, __labExpVel, 0.22, dt);\n',
        label + ': explode integrator')

    # 5) skip all work while the shell has this scene parked
    text = sub1(
        text,
        r'(  function animate\(\) \{\n    requestAnimationFrame\(animate\);\n)',
        r'\1    if (window.__LAB_ACTIVE === false) return; ' + MARK_APP + '\n',
        label + ': animate() head')

    # 6) extra cars: derived from chiron so the 200-line parts list is shared
    if ferrari:
        # Pure EVs have no displacement: show drive units instead of "0.0 L".
        text = literal1(
            text,
            "    set('sDis', c.disp.toFixed(1));\n    set('sDisU', c.dispU);",
            "    /* LAB-CARS v3: EV header stat has no displacement. */\n"
            "    if (c.dispTxt) {\n"
            "      set('sDisLab', '\\u52a8\\u529b');\n"
            "      set('sDis', '4');\n"
            "      set('sDisU', '\\u7535\\u673a \\u00b7 1200 V');\n"
            "    } else {\n"
            "      set('sDisLab', '\\u5f15\\u64ce');\n"
            "      set('sDis', c.disp.toFixed(1));\n"
            "      set('sDisU', c.dispU);\n"
            "    }",
            label + ': EV header stat')
        # The original table wrote PS into the kW field for two cars.
        text = literal1(
            text, "      mass: 1490, massTxt: '1.49', power: 916, torque: 900,",
            "      mass: 1490, massTxt: '1.49', power: 674, torque: 900,",
            label + ': p1 power unit (916 PS = 674 kW)')
        text = literal1(
            text, "      mass: 1420, massTxt: '1.42', power: 1600, torque: 1500,",
            "      mass: 1420, massTxt: '1.42', power: 1177, torque: 1500,",
            label + ': jesko power unit (1600 PS = 1177 kW)')
        cars = '''  /* LAB-CARS v2 · 参数自洽 + 3 台真实新车
     动力学量一律由公开参数（功率 / 质量 / 0-100 / 极速）推导，不再沿用别的车基准。
     来源：Ferrari / McLaren / Lamborghini / Bugatti 官方技术规格，
     汽车之家、易车参数库（2026-11-07 核对）。 */
  (function () {
    const base = CARS.chiron;
    const T0 = { ferrari: 3.4, chiron: 2.4, valkyrie: 2.6, p1: 2.8, jesko: 2.8,
      bolide: 2.2, chiron_ss: 2.4, laferrari: 2.9, senna: 2.8, revuelto: 2.5,
      tourbillon: 2.0, valhalla: 2.5, mc12: 3.8, huayra_r: 2.7 };
      /* 2026-11-10: U9X 参数化模型（不是真车扫描）整体下线，换成 4 台
         真实 GLB 车型。0-100 均取厂方公布值；MC12 为 2004 年旧胎实测口径。 */

    /* 通用十二总成：id 必须与 buildModel / bucketOf / INNER 的既有约定一致，
       specs 只写该车真实且已核实的参数，避免把 A 车数据挂到 B 车上。 */
    function partsFor(c) {
      const P = function (id, code, name, en, label, tag, ex, an, specs) {
        return { id: id, code: code, name: name, en: en, label: label, mass: 0,
          tag: tag, labelOff: [88, -24], explode: ex, anchor: an,
          specs: specs, note: '' };
      };
      const M = function (v) { return (v * 1000).toFixed(0) + ' mm'; };
      const t0 = (T0[c.id] || 3).toFixed(1) + ' s';
      /* EVs have no displacement / crank torque: let a car supply honest
         text instead of printing "0.0 L" or another car's torque. */
      const dispTxt = c.dispTxt || (c.disp.toFixed(1) + ' L ' + c.dispU);
      const powerTxt = c.powerTxt ||
        (c.power + ' kW / ' + c.torque + ' N·m');
      return [
        P('body', '01', '车身壳体与覆盖件', 'BODY SHELL & PANELS', '车身覆盖件',
          c.bodyTag, [0, 1.05, 0], [0, 0.62, 0.85], [
            ['车身长度', M(c.L)], ['车身宽度', M(c.W)], ['车身高度', M(c.H)],
            ['轴距', M(c.WB)], ['整备质量', c.mass + ' kg'],
            ['0-100 km/h', t0], ['最高车速', c.vmaxKmh + ' km/h']]),
        P('glass', '02', '玻璃座舱与风挡', 'GLAZING & CANOPY', '玻璃座舱',
          '双层夹胶玻璃', [0, 1.84, -0.88], [0, 0.60, -0.15],
          [['结构', '双层夹胶风挡 + 固定式侧窗']]),
        P('aero', '03', '空气动力学套件', 'AERODYNAMICS', '空力套件',
          c.aeroTag, [0, 0.68, 0.52], [0, 0.42, 1.6], [['形式', c.aeroTag]]),
        P('under', '04', '底盘与舱壁结构', 'CHASSIS & BULKHEAD', '底盘结构',
          '碳纤维单体壳', [0, -0.62, 0], [0, 0.30, 0],
          [['结构', '碳纤维单体壳 + 铝合金副车架']]),
        P('cool', '05', '冷却与排气系统', 'COOLING & EXHAUST', '冷却排气',
          dispTxt, [0, 0.42, -0.30], [0, 0.36, -1.2],
          [['动力单元', dispTxt]]),
        P('cabin', '06', '座舱内饰与安全件', 'CABIN & SAFETY', '座舱',
          '2 座 · 碳纤维座椅', [0, 1.40, 0], [0, 0.70, 0.2],
          [['座位', '2 座'], ['驱动形式', c.layout]]),
        P('fwheel', '07', '前轮总成', 'FRONT WHEELS', '前轮',
          c.tyreF, [-0.9, 0.10, 0.6], [0, 0.34, 1.35], [['前轮', c.tyreF]]),
        P('rwheel', '08', '后轮总成', 'REAR WHEELS', '后轮',
          c.tyreR, [0.9, 0.10, -0.6], [0, 0.34, -1.35], [['后轮', c.tyreR]]),
        P('engine', '09', '动力总成', 'POWERTRAIN', '动力总成',
          powerTxt, [0, 0.86, 0], [0, 0.60, -0.9],
          [['最大功率', c.power + ' kW'], ['最大扭矩', c.torque + ' N·m'],
           ['动力单元', dispTxt], ['0-100 km/h', t0]]),
        P('drive', '10', '变速箱与驱动系统', 'GEARBOX & DRIVETRAIN', '传动系统',
          c.gearTxt, [0, 0.60, -0.1], [0, 0.36, -0.6],
          [['变速箱', c.gearTxt], ['驱动形式', c.layout],
           ['挡位数', c.gearCountTxt || String(c.gears.length)],
           ['最高转速', c.redline + ' rpm']]),
        P('brake', '11', '碳陶制动系统', 'CARBON-CERAMIC BRAKES', '制动系统',
          c.brakeTxt, [0, 0.55, 0], [0, 0.32, 1.0], [['制动盘', c.brakeTxt]]),
        P('susp', '12', '悬架与转向系统', 'SUSPENSION & STEERING', '悬架',
          '前后双叉臂', [0, 0.52, 0], [0, 0.30, 0], [['形式', '前后双叉臂']]),
      ];
    }

    function add(o) {
      o.parts = partsFor(o);
      o.accel0100 = T0[o.id];
      CARS[o.id] = Object.assign({}, base, o);
    }

    add({
      id: 'bolide', key: 'CAR_MODEL_BOLIDE', chip: 'Bolide',
      brand: 'BUGATTI', name: 'BOLIDE', tag: 'W16 TRACK CAR',
      sub: '布加迪 Bolide · 8.0 L W16 四涡轮 · 1 600 PS 量产版',
      title: 'BUGATTI BOLIDE · 整车三维拆解工作台',
      L: 4.76, W: 1.99, H: 1.00, WB: 2.75,
      mass: 1450, massTxt: '1.45', power: 1177, torque: 1600,
      disp: 8.0, dispU: 'L W16', layout: '中置四驱', vmaxKmh: 380,
      gears: [3.36, 2.15, 1.56, 1.20, 0.96, 0.79, 0.55], final: 3.90,
      rRear: 0.355, rFront: 0.340, redline: 6700, idle: 800,
      engine: 'w16', drive: 'awd',
      tyreF: '285/30 R20', tyreR: '355/25 R21',
      bodyTag: '碳纤维单体壳 · 4 760 mm', aeroTag: '赛道专用极限空力',
      gearTxt: '7 速 DSG 双离合', brakeTxt: '碳陶通风盘',
      overview: [
        ['车型', 'Bugatti Bolide · 量产版赛道车'],
        ['发动机', '8.0 L W16 四涡轮 · 1 600 PS'],
        ['最大功率 / 扭矩', '1 177 kW / 1 600 N·m'],
        ['干重', '1 450 kg'],
        ['0-100 km/h', '2.2 s'],
        ['最高车速', '380 km/h（限速）'],
        ['驱动形式', '中置四驱'],
      ],
      intro: 'Bolide 把 W16 塞进一副几乎只为下压力服务的碳纤维壳体。<br>来源：Bugatti 官方量产版规格；动力学由功率与质量推导。',
    });
    add({
      id: 'chiron_ss', key: 'CAR_MODEL_CHIRON_SS', chip: 'SS 300+',
      brand: 'BUGATTI', name: 'CHIRON SUPER SPORT 300+', tag: 'LONGTAIL',
      sub: '布加迪 Chiron Super Sport 300+ · 8.0 L W16 · 长尾极速版',
      title: 'BUGATTI CHIRON SUPER SPORT 300+ · 整车三维拆解工作台',
      L: 4.62, W: 2.04, H: 1.21, WB: 2.71,
      mass: 1995, massTxt: '2.00', power: 1177, torque: 1600,
      disp: 8.0, dispU: 'L W16', layout: '中置四驱', vmaxKmh: 440,
      gears: [3.36, 2.15, 1.56, 1.20, 0.96, 0.79, 0.55], final: 3.90,
      rRear: 0.355, rFront: 0.340, redline: 6700, idle: 800,
      engine: 'w16', drive: 'awd',
      tyreF: '285/30 R20', tyreR: '355/25 R21',
      bodyTag: '长尾车身 · 4 620 mm', aeroTag: '长尾低阻空力套件',
      gearTxt: '7 速 DSG 双离合', brakeTxt: '碳陶通风盘',
      overview: [
        ['车型', 'Bugatti Chiron Super Sport 300+'],
        ['发动机', '8.0 L W16 四涡轮 · 1 600 PS'],
        ['最大功率 / 扭矩', '1 177 kW / 1 600 N·m'],
        ['整备质量', '1 995 kg'],
        ['0-100 km/h', '2.4 s'],
        ['最高车速', '440 km/h（限速）'],
        ['驱动形式', '中置四驱'],
      ],
      intro: 'Super Sport 300+ 用更长的车尾换取极速段稳定性。<br>来源：Bugatti 官方规格；动力学由功率与质量推导。',
    });
    add({
      id: 'laferrari', key: 'CAR_MODEL_LAFERRARI', chip: 'LaFerrari',
      brand: 'FERRARI', name: 'LAFERRARI', tag: 'HY-KERS V12',
      sub: '法拉利 LaFerrari · 6.3 L V12 + HY-KERS · 963 CV 综合',
      title: 'FERRARI LAFERRARI · 整车三维拆解工作台',
      L: 4.702, W: 1.992, H: 1.116, WB: 2.650,
      mass: 1255, massTxt: '1.26', power: 708, torque: 900,
      disp: 6.3, dispU: 'L V12 混动', layout: '中置后驱', vmaxKmh: 350,
      gears: [3.10, 2.10, 1.56, 1.20, 0.96, 0.79, 0.64], final: 4.00,
      rRear: 0.345, rFront: 0.330, redline: 9250, idle: 900,
      engine: 'v12', drive: 'rwd',
      tyreF: '265/30 R19', tyreR: '345/30 R20',
      bodyTag: '碳纤维单体壳 · 4 702 mm', aeroTag: '主动式空气动力学',
      gearTxt: '7 速 F1 双离合', brakeTxt: '前 Ø398 / 后 Ø380 mm 碳陶',
      overview: [
        ['车型', 'Ferrari LaFerrari（2014）'],
        ['动力总成', '6.3 L V12 自然吸气 + HY-KERS'],
        ['综合最大功率', '963 CV / 708 kW @ 9 000 rpm'],
        ['综合最大扭矩', '> 900 N·m'],
        ['整备质量', '1 255 kg'],
        ['0-100 km/h', '2.9 s'],
        ['最高车速', '> 350 km/h'],
        ['变速箱 / 驱动', '7 速 F1 DCT · 中置后驱'],
      ],
      intro: 'LaFerrari 是法拉利第一套 HY-KERS 混合动力超跑：V12 负责高转，电机填补低转扭矩。<br>来源：Ferrari 官方技术规格、汽车之家参数库。',
    });
    add({
      id: 'senna', key: 'CAR_MODEL_SENNA', chip: 'Senna',
      brand: 'MCLAREN', name: 'SENNA', tag: 'TRACK V8',
      sub: '迈凯伦 Senna · 4.0 L V8 双涡轮 · 800 PS · 赛道取向',
      title: 'MCLAREN SENNA · 整车三维拆解工作台',
      L: 4.744, W: 1.958, H: 1.229, WB: 2.670,
      mass: 1198, massTxt: '1.20', power: 588, torque: 800,
      disp: 4.0, dispU: 'L V8 TT', layout: '中置后驱', vmaxKmh: 335,
      gears: [3.20, 2.15, 1.58, 1.22, 0.98, 0.81, 0.68], final: 3.85,
      rRear: 0.340, rFront: 0.325, redline: 8000, idle: 850,
      engine: 'v8', turbo: true, drive: 'rwd',
      tyreF: '245/35 R19', tyreR: '315/30 R20',
      bodyTag: 'MonoCage III · 4 744 mm', aeroTag: '主动前翼 + 双层尾翼',
      gearTxt: '7 速 SSG 序列式', brakeTxt: '碳陶通风盘',
      overview: [
        ['车型', 'McLaren Senna'],
        ['发动机', '4.0 L V8 双涡轮（M840TR）'],
        ['最大功率 / 扭矩', '800 PS / 588 kW · 800 N·m'],
        ['干重（最轻）', '1 198 kg'],
        ['0-100 km/h', '2.8 s'],
        ['0-200 km/h', '6.8 s'],
        ['最高车速', '335 km/h'],
        ['驱动形式', '中置后驱'],
      ],
      intro: 'Senna 的一切都服务于赛道圈速：MonoCage III 碳纤维座舱、主动空力、800 kg 下压力。<br>来源：McLaren 官方规格页。',
    });
    add({
      id: 'revuelto', key: 'CAR_MODEL_REVUELTO', chip: 'Revuelto',
      brand: 'LAMBORGHINI', name: 'REVUELTO', tag: 'V12 HPEV',
      sub: '兰博基尼 Revuelto · 6.5 L V12 + 三电机 · 1 015 CV',
      title: 'LAMBORGHINI REVUELTO · 整车三维拆解工作台',
      L: 4.947, W: 2.033, H: 1.160, WB: 2.779,
      mass: 1772, massTxt: '1.77', power: 747, torque: 725,
      disp: 6.5, dispU: 'L V12 混动', layout: '中置四驱', vmaxKmh: 350,
      gears: [3.20, 2.10, 1.55, 1.20, 0.96, 0.79, 0.66, 0.55], final: 3.80,
      rRear: 0.355, rFront: 0.340, redline: 9500, idle: 900,
      engine: 'v12', drive: 'awd',
      tyreF: '265/35 R20', tyreR: '345/30 R21',
      bodyTag: '碳纤维单体式车壳 · 4 947 mm', aeroTag: '主动式三段尾翼',
      gearTxt: '8 速 E-DCT 双离合', brakeTxt: '前 Ø410 / 后 Ø390 mm 碳陶',
      overview: [
        ['车型', 'Lamborghini Revuelto'],
        ['动力总成', '6.5 L V12 自然吸气 + 三电机'],
        ['综合最大功率', '1 015 CV / 747 kW'],
        ['内燃机扭矩', '725 N·m @ 6 750 rpm'],
        ['整备质量', '1 772 kg'],
        ['0-100 km/h', '2.5 s'],
        ['最高车速', '> 350 km/h'],
        ['变速箱 / 驱动', '8 速 E-DCT · 中置四驱'],
      ],
      intro: 'Revuelto 是兰博基尼首款 HPEV V12 混动超跑，三台电机与横置 8 速双离合组成四驱系统。<br>来源：Lamborghini 官方技术手册、易车参数库。',
    });

    /* ---------------- 四台真实 GLB 车型（2026-11-10） ----------------
       U9X 是用脚本参数化生成的工程示意，观感达不到要求，整体下线；
       换成四台有真实三维资产的车。参数只写厂方公布口径，
       查不到的量在 overview 里直接注明"未公布"，不留估算值冒充实测。 */

    add({
      id: 'tourbillon', key: 'CAR_MODEL_TOURBILLON', chip: 'Tourbillon',
      /* add() 默认继承 Chiron 的 paint:'Orange' 和它的 roleMap，会把本车
         Paint 材质降级成碳（整车发黑）。每台新车必须自己声明 paint。 */
      paint: 'bBugatti_Tourbillon_2026Paint_Material1',
      paintColor: 0x2B6B78, roleMap: {
        'bBugatti_Tourbillon_2026Carbon1_Material1': 'carbon',
        'bBugatti_Tourbillon_2026Window_Material1': 'glass',
        'red_glass': 'glass',
        'bBugatti_Tourbillon_2026LightA_Material1': 'light',
        'bBugatti_Tourbillon_2026GrilleAlpha1A_Material1': 'dark',
        'bBugatti_Tourbillon_2026GrilleAlpha2A_Material1': 'dark',
        'bBugatti_Tourbillon_2026GrilleAlpha4A_Material1': 'dark',
        'bBugatti_Tourbillon_2026GrilleNoAlpha3A_Material1': 'dark',
        'bBugatti_Tourbillon_2026GrilleNoAlpha5A_Material1': 'dark',
        'bBugatti_Tourbillon_2026GrilleNoAlpha6A_Material1': 'dark',
        'bBugatti_Tourbillon_2026GrilleNoAlpha7A_Material1': 'dark',
        'bBugatti_Tourbillon_2026GrilleNoAlpha8A_Material1': 'dark',
        'bBugatti_Tourbillon_2026InteriorA_Material1': 'dark',
        'bBugatti_Tourbillon_2026EngineA_Material1': 'trim',
        'bBugatti_Tourbillon_2026Base_Material1': 'rubber',
        'bBugatti_Tourbillon_2026_Wheel1A_3D_3DWheel1A_Material1': 'rim',
        'col_2': 'dark',
      },
      brand: 'BUGATTI', name: 'TOURBILLON', tag: 'V16 HYBRID',
      sub: '布加迪 Tourbillon · 8.3 L V16 自吸 + 三电机 · 1 800 PS',
      title: 'BUGATTI TOURBILLON · 整车三维拆解工作台',
      L: 4.67, W: 2.18, H: 1.19, WB: 2.74,
      mass: 1995, massTxt: '2.00', power: 1324, torque: 900,
      disp: 8.3, dispU: 'L V16 自吸混动', layout: '中置四驱', vmaxKmh: 445,
      gears: [3.10, 2.05, 1.52, 1.18, 0.95, 0.79, 0.66, 0.56], final: 3.60,
      rRear: 0.360, rFront: 0.345, redline: 9000, idle: 900,
      engine: 'v12', drive: 'awd',
      tyreF: '285/30 R20', tyreR: '355/25 R21',
      bodyTag: '碳纤维单体壳 · 4 670 mm', aeroTag: '主动尾翼 + 扩散器',
      gearTxt: '8 速双离合 + 三电机', brakeTxt: '碳陶通风盘 · 线控刹车',
      overview: [
        ['车型', 'Bugatti Tourbillon（2026 年投产）'],
        ['动力总成', '8.3 L V16 自然吸气 + 前双 / 后单三电机'],
        ['系统最大功率', '1 800 PS / 1 324 kW'],
        ['内燃机扭矩', '900 N·m @ 6 000 rpm'],
        ['整备质量', '1 995 kg'],
        ['0-100 km/h', '2.0 s'],
        ['0-300 km/h', '＜10 s'],
        ['最高车速', '445 km/h（需专用钥匙）'],
        ['车身尺寸', '4 670 × 2 180 × 1 190 mm · 轴距 2 740 mm（含外后视镜）'],
      ],
      intro: 'Tourbillon 换掉了 Chiron 的 W16，用一台 9 000 rpm 的 8.3 L V16 自吸配三电机，<br>仪表是瑞士制表师做的机械表盘，中控屏幕可以完全收起。<br>来源：Bugatti 官方发布资料、Auto Motor und Sport 技术稿。',
    });

    add({
      id: 'valhalla', key: 'CAR_MODEL_VALHALLA', chip: 'Valhalla',
      paint: 'Material.001', paintColor: 0x1E4536, roleMap: {
        'Material.001': 'paint',
        'Material.004': 'dark',
        'Material.003': 'rubber',
        'Material.002': 'rim',
      },
      brand: 'ASTON MARTIN', name: 'VALHALLA', tag: 'F1 DERIVED',
      sub: '阿斯顿·马丁 Valhalla · 4.0 L V8 双涡轮 + 三电机 · 1 079 PS',
      title: 'ASTON MARTIN VALHALLA · 整车三维拆解工作台',
      L: 4.70, W: 2.09, H: 1.19, WB: 2.76,
      mass: 1655, massTxt: '1.66', power: 794, torque: 800,
      disp: 4.0, dispU: 'L V8 双涡轮混动', layout: '中置四驱', vmaxKmh: 350,
      gears: [3.25, 2.10, 1.55, 1.20, 0.96, 0.80, 0.67, 0.56], final: 3.70,
      rRear: 0.355, rFront: 0.340, redline: 7200, idle: 850,
      engine: 'v8', drive: 'awd',
      tyreF: '285/35 R20', tyreR: '335/30 R21',
      bodyTag: '碳纤维单体壳 · 4 700 mm', aeroTag: 'F1 式主动空力 · 600 kg 下压力',
      gearTxt: '8 速双离合 · 前轴双电机', brakeTxt: '碳陶通风盘 · 线控制动',
      overview: [
        ['车型', 'Aston Martin Valhalla'],
        ['动力总成', '4.0 L V8 双涡轮 + 前双 / 后单三电机'],
        ['综合最大功率', '1 079 PS / 794 kW'],
        ['系统扭矩', '800 N·m'],
        ['干重', '1 655 kg'],
        ['0-100 km/h', '2.5 s'],
        ['最高车速', '350 km/h'],
        ['纯电续航', '约 14 km'],
      ],
      intro: 'Valhalla 的空力思路直接搬自 F1：车底文丘里通道加主动翼片，<br>241 km/h 时能压出 600 kg 下压力。来源：Aston Martin 官方规格页。',
    });

    add({
      id: 'mc12', key: 'CAR_MODEL_MC12', chip: 'MC12',
      paint: 'Material.001', paintColor: 0xE8E9EA, roleMap: {
        'Material.001': 'paint',
        'Material.002': 'rim',
        'Material.003': 'dark',
        'Material.004': 'rubber',
        'Chassis_licenseplate__0': 'dark',
      },
      brand: 'MASERATI', name: 'MC12', tag: 'GT1 HOMOLOGATION',
      sub: '玛莎拉蒂 MC12 · 6.0 L V12 自吸 · 630 PS · GT1 认证车',
      title: 'MASERATI MC12 · 整车三维拆解工作台',
      L: 5.14, W: 2.27, H: 1.20, WB: 2.80,
      mass: 1335, massTxt: '1.34', power: 463, torque: 652,
      disp: 6.0, dispU: 'L V12 自吸', layout: '中置后驱', vmaxKmh: 330,
      gears: [3.15, 2.18, 1.63, 1.29, 1.03, 0.84, 0.68], final: 3.90,
      rRear: 0.355, rFront: 0.340, redline: 7700, idle: 900,
      engine: 'v12', drive: 'rwd',
      tyreF: '245/35 R19', tyreR: '345/35 R19',
      bodyTag: '碳纤维单体壳 · 5 140 mm（车长含尾翼）', aeroTag: '固定式双片尾翼',
      gearTxt: '6 速序列式（Cambiocorsa）', brakeTxt: '碳陶通风盘',
      overview: [
        ['车型', 'Maserati MC12（2004，全球 50 台 + 25 台 Corsa）'],
        ['发动机', '6.0 L V12 自然吸气（源自 Ferrari Enzo）'],
        ['最大功率 / 扭矩', '630 PS / 463 kW · 652 N·m'],
        ['干重', '1 335 kg'],
        ['0-100 km/h', '3.8 s'],
        ['最高车速', '330 km/h'],
        ['车身尺寸', '5 140 × 2 270 × 1 200 mm · 轴距 2 800 mm（含尾翼外扩）'],
      ],
      intro: 'MC12 和 Enzo 共用底盘与 V12，但车身为了 GT1 赛规做得又长又宽，<br>量产版把尾翼缩短到 2 m 以内才拿到道路认证。<br>来源：Maserati 官方历史资料、Road & Track 实测。',
    });

    add({
      id: 'huayra_r', key: 'CAR_MODEL_HUAYRA_R', chip: 'Huayra R',
      /* 这台 CSR2 移植模型的 baseColor 几乎全黑（贴图丢了），
         靠面积投票会把整车判成 rubber。逐个按材质名给角色。 */
      paint: 'CSR2_Coloured_ao', paintColor: 0x9C0F1A, roleMap: {
        'CSR2_Coloured_ao': 'paint',
        'CSR2_OEM_Pagani_HuayraR_1': 'paint',
        'body1': 'paint',
        'GlassClear': 'glass', 'win_int': 'glass', 'int_alpha': 'glass',
        'CSR2_Badge': 'glass', 'CSR2_Textured': 'glass',
        'red_rear_glass': 'light',
        'CSR2_Light': 'light',
        'rim_chrome_ao': 'rim', 'rim_nakl': 'rim', 'rim_black_ao': 'rim',
        'CSR2_Wheel1A_Tire': 'rubber', 'CSR2_Base': 'rubber',
        'CSR2_Wheel1A_Rotor': 'dark', 'Brake_Disk2': 'dark',
        'caliper': 'dark', 'CSR2_Calliper_Color': 'dark',
        'CSR2_CalliperZone': 'dark', 'CSR2_CalliperBadge': 'dark',
        'CSR2_Interior': 'dark', 'CSR2_InteriorA': 'dark',
        'CSR2_Grille1': 'dark', 'CSR2_Grille2': 'dark', 'CSR2_Grille3': 'dark',
        'CSR2_Textured2_ao': 'carbon',
        'ex_ao': 'carbon', 'ex_ao2': 'carbon',
        'material': 'carbon', 'material_19': 'dark',
      },
      brand: 'PAGANI', name: 'HUAYRA R', tag: 'V12 RACE',
      sub: '帕加尼 Huayra R · 6.0 L V12 自吸 · 850 PS · 赛道专用',
      title: 'PAGANI HUAYRA R · 整车三维拆解工作台',
      L: 4.83, W: 2.30, H: 1.22, WB: 2.79,
      mass: 1050, massTxt: '1.05', power: 625, torque: 750,
      disp: 6.0, dispU: 'L V12 自吸', layout: '中置后驱', vmaxKmh: 320,
      gears: [2.95, 2.05, 1.55, 1.22, 0.99, 0.83], final: 4.10,
      rRear: 0.360, rFront: 0.345, redline: 9000, idle: 1100,
      engine: 'v12', drive: 'rwd',
      tyreF: '275/30 R19', tyreR: '335/30 R20',
      bodyTag: 'Carbo-Titanium 单体壳 · 4 830 mm', aeroTag: '赛车级固定尾翼 + 扩散器',
      gearTxt: '6 速序列式（HWA 变速箱）', brakeTxt: '碳陶通风盘 · ABS',
      overview: [
        ['车型', 'Pagani Huayra R（2021，限量 30 台，赛道专用）'],
        ['发动机', '6.0 L V12 自然吸气（HWA 合作开发）'],
        ['最大功率 / 扭矩', '850 PS / 625 kW · 750 N·m'],
        ['干重', '1 050 kg'],
        ['0-100 km/h', '2.7 s'],
        ['最高车速', '320 km/h（齿比限制）'],
        ['车身尺寸', '4 830 × 2 300 × 1 220 mm · 轴距 2 790 mm（含宽体套件）'],
        ['备注', '不能上牌，只用于赛道'],
      ],
      intro: 'Huayra R 不是改装版，是一台从头设计的赛车：没有混动、没有涡轮，<br>靠 9 000 rpm 自吸 V12 的声音撑场面，官方称之为"最接近 F1 的帕加尼"。<br>来源：Pagani 官方发布资料、Evo 赛道测试。',
    });

    /* 每台车按自己的公开参数重算动力学：HUD 数字与赛道表现由此一致 */
    Object.keys(CARS).forEach(function (id) {
      const c = CARS[id], old = c.sim || {}, t = T0[id] || 3.0;
      c.sim = {
        aLat: old.aLat || 16.0,
        powerW: c.power * 1000,
        massKg: c.mass,
        topMs: c.vmaxKmh / 3.6,
        accMax: (27.78 / t) * 1.12,
        decelMax: old.decelMax || 17.0,
        rollK: old.rollK || 0.040,
        pitchK: old.pitchK || 0.020,
      };
    });
  })();

'''
        text = literal1(text, "  let ACTIVE = 'ferrari';\n", cars + "  let ACTIVE = 'ferrari';\n",
                        label + ': CARS insertion point')

    return text


# ------------------------------------------------------------------ track.js
def patch_track_tail(text):
    """Tail insertion without depending on the section-number comment."""
    needle = '    camera.updateProjectionMatrix();\n  }\n'
    idx = text.find(needle, text.find('  function updateCamera(dt) {'))
    must(idx >= 0, 'track.js: updateCamera() tail not found')
    blend = '''    /* LAB-FEEL v2: cross-fade camera OFFSETS relative to the car, driven by
       wall-clock time so a slow frame cannot stretch the transition. */
    const bt = (performance.now() - camBlendAt) / (CAM_BLEND_DUR * 1000);
    if (bt >= 0 && bt < 1) {
      const e = bt * bt * (3 - 2 * bt);
      const px = camera.position.x - carRoot.position.x;
      const py = camera.position.y - carRoot.position.y;
      const pz = camera.position.z - carRoot.position.z;
      const lx = camLook.x - carRoot.position.x;
      const ly = camLook.y - carRoot.position.y;
      const lz = camLook.z - carRoot.position.z;
      const fv = camera.fov;
      camera.position.set(
        carRoot.position.x + camBlendFrom.x + (px - camBlendFrom.x) * e,
        carRoot.position.y + camBlendFrom.y + (py - camBlendFrom.y) * e,
        carRoot.position.z + camBlendFrom.z + (pz - camBlendFrom.z) * e);
      camLook.set(
        carRoot.position.x + camLookFrom.x + (lx - camLookFrom.x) * e,
        carRoot.position.y + camLookFrom.y + (ly - camLookFrom.y) * e,
        carRoot.position.z + camLookFrom.z + (lz - camLookFrom.z) * e);
      camera.lookAt(camLook);
      camera.fov = camFovFrom + (fv - camFovFrom) * e;
    }
'''
    return text[:idx] + blend + text[idx:]


def patch_track_full(text):
    label = 'track.js'
    must(MARK_TRACK not in text, label + ': already patched')

    text = literal1(
        text, '  let camYaw = 0, camH = 1.35;\n',
        '  let camYaw = 0, camH = 1.35;\n'
        '  /* LAB-TRACK-SMOOTH v1 · 镜头切换交叉渐变 */\n'
        '  const camBlendFrom = new T.Vector3();\n'
        '  const camLookFrom = new T.Vector3();\n'
        '  let camFovFrom = 42, camBlendAt = -1e9;\n'
        '  const CAM_BLEND_DUR = 0.55;\n'
        '  let accelBoost = 0, accelHot = false;   /* LAB-ACCEL v1 · 加速感脉冲 */\n'
        '  if (location.search.indexOf(\'telemetry=1\') >= 0) {\n'
        '    window.__LAB_STEP = function (n) {\n'
        '      for (var i = 0; i < n; i++) updateDrive(STEP);\n'
        '    };\n'
        '  }\n',
        label + ': camera state')

    text = literal1(
        text, '  function setCam(i) {\n',
        '  function setCam(i) {\n'
        '    /* ' + MARK_TRACK + ': ease from the old viewpoint instead of a hard cut */\n'
        '    if (camInit) {\n'
        '      /* LAB-FEEL v1: store OFFSETS from the car, not world positions.\n'
        '         Blending absolute positions while the car moves drags the camera\n'
        '         backwards for 0.55 s - exactly the jerk on every director cut. */\n'
        '      camBlendFrom.copy(camera.position).sub(carRoot.position);\n'
        '      camLookFrom.copy(camLook).sub(carRoot.position);\n'
        '      camFovFrom = camera.fov;\n'
        '      camBlendAt = performance.now();\n'
        '    }\n',
        label + ': setCam()')

    text = literal1(
        text, '  function updateCamera(dt) {\n    const S = SIM, A = at(S.s);\n',
        '  function updateCamera(dt) {\n'
        '    /* LAB-FEEL v2: the camera blend uses wall-clock time, not dt. */\n'
        '    const S = SIM, A = at(S.s);\n',
        label + ': updateCamera() head')

    text = patch_track_tail(text)

    # hand-over cross-fade state
    text = literal1(
        text, '    pad: 0,\n    hintT: 0,\n  };',
        '    pad: 0,\n    hintT: 0,\n    handover: 0,   /* ' + MARK_TRACK + ' */\n  };',
        label + ': CTRL state')

    text = literal1(
        text, '    CTRL.manual = true;\n    CTRL.hintT = 3.4;',
        '    /* ' + MARK_TRACK + ': seed the throttle from the AI acceleration so\n'
        '       taking over never feels like an instant lift-off. */\n'
        '    const aEngNow = Math.min(SPEC.accMax * 0.94, '
        'SPEC.powerW / (SPEC.massKg * Math.max(SIM.v, 6)));\n'
        '    const aNow = (SIM.a || SIM.longG * 9.81) + 0.30 + 3.0e-4 * SIM.v * SIM.v + 0.55;\n'
        '    CTRL.thr = clamp(aNow / Math.max(aEngNow, 0.001), 0, 1);\n'
        '    CTRL.handover = 1;\n'
        '    CTRL.manual = true;\n    CTRL.hintT = 3.4;',
        label + ': takeManual()')

    text = literal1(
        text, '    CTRL.manual = false;\n    CTRL.assist = 0;',
        '    CTRL.handover = 1;   /* ' + MARK_TRACK + ' */\n'
        '    CTRL.manual = false;\n    CTRL.assist = 0;',
        label + ': takeAuto()')

    # simultaneous force models + 0.45 s cross-fade
    longitudinal = '''    let aLong, aMan, aAuto;
    {
      const aEng = Math.min(SPEC.accMax * 0.94, SPEC.powerW / (SPEC.massKg * Math.max(S.v, 6)));
      const thrEff = CTRL.thr * (1 - clamp(CTRL.brk * 1.35, 0, 1));
      aMan = thrEff * aEng * gripK - dragA;
      aMan -= CTRL.brk * SPEC.decelMax * (0.32 + 0.68 * gripK);
      /* LAB-FEEL v4: fade coast drag continuously. The old 0/1 switch at
         brk=0.05 was a +0.55 m/s^2 step exactly when the brake came on. */
      const idleF = (1 - clamp(CTRL.thr / 0.12, 0, 1)) *
        (1 - clamp(CTRL.brk / 0.12, 0, 1));
      aMan -= 0.55 * idleF;
    }
    {
      const vT = profAt(S.s) * 0.995 * (1 - 0.34 * S.off);
      aAuto = clamp((vT - S.v) / 0.42, -SPEC.decelMax, SPEC.accMax);
      if (aAuto > 0) aAuto = Math.min(aAuto,
        Math.min(SPEC.accMax, SPEC.powerW / (SPEC.massKg * Math.max(S.v, 6))));
    }
    /* LAB-TRACK-SMOOTH v1: cross-fade the two longitudinal models so that
       taking / returning control never produces an acceleration step. */
    const aTarget = CTRL.manual ? aMan : aAuto;
    const aOther = CTRL.manual ? aAuto : aMan;
    if (CTRL.handover > 0) {
      const w = 1 - CTRL.handover;
      aLong = aOther + (aTarget - aOther) * (w * w * (3 - 2 * w));
      CTRL.handover = Math.max(0, CTRL.handover - dt / 0.26);
    } else {
      aLong = aTarget;
    }
'''
    text = sub1(
        text,
        r'    let aLong;\n    if \(CTRL\.manual\) \{.*?\n    \}\n(?=    if \(S\.off > 0\.05\))',
        lambda m: longitudinal,
        label + ': longitudinal force block', flags=re.S)

    # bell-shaped torque cut: no step at either end of a gear change
    text = literal1(
        text, '      aLong *= 1 - 0.85 * q * q;',
        '      /* LAB-TRACK-SMOOTH v1: bell-shaped cut, zero slope at both ends */\n'
        '      aLong *= 1 - 0.52 * Math.sin(Math.PI * (1 - q));',
        label + ': shift torque cut')

    # ---- LAB-ACCEL v1: acceleration-derived surge -------------------------
    # Every speed cue used to be f(v) only, so a steady 180 km/h looked the
    # same as a hard pull to 180. A smoothed high-pass of longitudinal g adds
    # the missing "push" while staying continuous (no step / no new jerk).
    text = literal1(
        text, '    S.longG = clamp(aLong / 9.81, -1.95, 1.45);',
        '    S.longG = clamp(aLong / 9.81, -1.95, 1.45);\n'
        '    /* LAB-ACCEL v1: surge pulse from longitudinal g. Quick rise, slow\n'
        '       fall; both ends are first-order so nothing ever steps. */\n'
        '    const boostT = clamp((S.longG - 0.12) / 0.88, 0, 1);\n'
        '    accelBoost += (boostT - accelBoost) *\n'
        '      (1 - Math.exp(-dt * (boostT > accelBoost ? 9.0 : 2.6)));\n'
        '    window.__LAB_BOOST = accelBoost;\n'
        '    if (location.search.indexOf(\'telemetry=1\') >= 0) {\n'
        '      window.__LAB_TEL = { t: S.t, v: S.v, longG: S.longG, latG: S.latG,\n'
        '        yaw: S.yawRate, steer: CTRL.steerF, boost: accelBoost,\n'
        '        handover: CTRL.handover, shift: S.shift,\n'
        '        /* LAB-FEEL-PROBE: A/B driving-feel metrics (telemetry=1 only) */\n'
        '        thr: CTRL.thr, brk: CTRL.brk, a: aLong,\n'
        '        steerRaw: CTRL.steer, steerVis: S.steer, smax: S.smaxF,\n'
        '        pitch: S.pitch, roll: S.roll, gear: S.gear, off: S.off,\n'
        '        assist: CTRL.assist, roadY: roadY, want: S.prevWantYaw };\n'
        '      var ser = window.__LAB_SERIES || (window.__LAB_SERIES = []);\n'
        '      ser.push(S.longG);\n'
        '      if (ser.length > 4000) ser.shift();\n'
        '    }\n'
        '    const hot = accelBoost > 0.34;\n'
        '    if (hot !== accelHot) {\n'
        '      accelHot = hot;\n'
        '      if (document.body) document.body.classList.toggle(\'accel\', hot);\n'
        '    }',
        label + ': accel pulse')

    text = literal1(
        text, '    const SL_MAX = 0.46;\n    const it = clamp((v - 14) / 36, 0, 1);',
        '    const SL_MAX = 0.58;\n'
        '    const itV = clamp((v - 14) / 36, 0, 1);\n'
        '    /* LAB-ACCEL v1: speed lines react to the PULL, not just the speed. */\n'
        '    const it = clamp(itV * (1 + accelBoost * 0.55), 0, 1.3);',
        label + ': speed line intensity')

    text = literal1(
        text, '    slPhase = (slPhase + dt * (0.55 + it * 1.85)) % 1;',
        '    slPhase = (slPhase + dt * (0.55 + it * 1.85 + accelBoost * 1.4)) % 1;',
        label + ': speed line phase')

    text = literal1(
        text, '      const back = (4.38 + sp * 0.95 + gx * 0.34) * nf;',
        '      const back = (4.38 + sp * 0.95 + gx * 0.34 + accelBoost * 0.46) * nf;',
        label + ': accel camera setback')

    text = literal1(
        text, '      fov = 51 + Math.pow(sp, 1.05) * 13 + gx * 3.6;',
        '      fov = 51 + Math.pow(sp, 1.05) * 13 + gx * 3.6 + accelBoost * 7.5;',
        label + ': accel FOV punch')

    text = literal1(
        text, '      camLook.set(carP.x + (dx / dl) * 11, 0.66, carP.z + (dz / dl) * 11);',
        '      camLook.set(carP.x + (dx / dl) * 11, 0.66 + accelBoost * 0.10,\n'
        '                 carP.z + (dz / dl) * 11);',
        label + ': accel pitch')

    text = literal1(
        text, '      jy += Math.sin(S.shiftKick * Math.PI) * 0.052;',
        '      jy += Math.sin(S.shiftKick * Math.PI) * 0.072;',
        label + ': shift kick accent')

    # ---- LAB-FEEL v1: restore steering authority without re-adding steps ----
    # The steering chain had FIVE cascaded one-pole filters (~0.3-0.5 s lag)
    # and grip saturation started compressing curvature at only 72% of grip.
    # Shortening time constants keeps every signal continuous (the keyboard
    # 0/1 is still rate-integrated first), but lets the car actually bite.
    feel = [
        ('  const SHIFT_T = 0.075;', '  const SHIFT_T = 0.13;'),
        ('      const rate = st === 0 ? 1.5 : (rev ? 4.2 : 2.6);',
         '      const rate = st === 0 ? 2.6 : (rev ? 6.2 : 5.2);'),
        ('      if (st === 0) {\n'
         '        CTRL.steer = Math.abs(cur) <= rate * dt ? 0 : cur - Math.sign(cur) * rate * dt;\n'
         '        CTRL.steerV = -Math.sign(cur) * rate;\n'
         '      }',
         '      if (st === 0) {\n'
         '        /* LAB-FEEL v4: damped self-centring - taper the return rate near\n'
         '           zero so angular velocity reaches 0 continuously. A linear rate\n'
         '           stops dead on the last frame and reads like a spring hitting a stop.\n'
         '           Holding a partial lock still maps to hold-time. */\n'
         '        const ez = clamp(Math.abs(cur) / 0.22, 0, 1);\n'
         '        const rr = rate * (0.18 + 0.82 * ez);\n'
         '        CTRL.steer = Math.abs(cur) <= rr * dt ? 0 : cur - Math.sign(cur) * rr * dt;\n'
         '        CTRL.steerV = -Math.sign(cur) * rr;\n'
         '      }'),
        ('      CTRL.steerF += (CTRL.steer - CTRL.steerF) * (1 - Math.exp(-dt * 33));',
         '      CTRL.steerF += (CTRL.steer - CTRL.steerF) * (1 - Math.exp(-dt * 44));'),
        ('    S.smaxF += (steerMaxAt(S.v) - S.smaxF) * (1 - Math.exp(-dt * 7));',
         '    S.smaxF += (steerMaxAt(S.v) - S.smaxF) * (1 - Math.exp(-dt * 13));'),
        ('    S.yawRate += ((wantYaw + lead) - S.yawRate) * (1 - Math.exp(-dt * 16));',
         '    S.yawRate += ((wantYaw + lead) - S.yawRate) * (1 - Math.exp(-dt * 26));'),
        ('    S.latV += (latWant - S.latV) * (1 - Math.exp(-dt * 12));',
         '    S.latV += (latWant - S.latV) * (1 - Math.exp(-dt * 17));'),
        ('    S.steer += (sVis - S.steer) * (1 - Math.exp(-dt * 14));',
         '    S.steer += (sVis - S.steer) * (1 - Math.exp(-dt * 24));'),
        ('      const x = needA / grip, knee = 0.72;',
         '      const x = needA / grip, knee = 0.82;'),
        ('      const inOff = -clamp(S.latG, -1.6, 1.6) / 1.6 * 0.42;',
         '      const inOff = -clamp(S.latG, -1.6, 1.6) / 1.6 * 0.60;'),
        ('      camBank += (clamp(-S.latG, -1.6, 1.6) * 0.022 - camBank) * (1 - Math.exp(-dt * 6.0));',
         '      camBank += (clamp(-S.latG, -1.6, 1.6) * 0.040 - camBank) * (1 - Math.exp(-dt * 8.0));'),
        ('      const wn = 9.2, zeta = 0.90, c2 = 2 * zeta * wn;',
         '      const wn = 10.2, zeta = 0.92, c2 = 2 * zeta * wn;'),
        ('    return clamp(Math.atan(SPEC.wb * kappa), -0.30, 0.30);',
         '    return clamp(Math.atan(SPEC.wb * kappa) * 1.08, -0.30, 0.30);'),
        ('    camMode = clamp(i | 0, 0, 3);\n    camInit = false;\n    camBank = 0;\n',
         '    camMode = clamp(i | 0, 0, 3);\n    camInit = false;\n'
         '    /* LAB-FEEL v1: keep the bank - zeroing it snaps the horizon. */\n'),
    ]
    for old, new in feel:
        text = literal1(text, old, new, label + ': feel ' + old.strip()[:40])

    # ---- LAB-DRIVE v1: real driving feel ----------------------------------
    drive = [
        ('    const kthr = 1 - Math.exp(-dt * (CTRL.manual ? 9.0 : 20));\n'
         '    CTRL.thr += ((CTRL.manual ? CTRL.key.thr : 0) - CTRL.thr) * kthr;\n'
         '    CTRL.brk += ((CTRL.manual ? CTRL.key.brk : 0) - CTRL.brk) * (1 - Math.exp(-dt * 14));',
         '    /* LAB-DRIVE v1: pedals are rate-integrated like the wheel, so a key\n'
         '       press is a continuous stroke (0.29 s in / 0.19 s out), not a jump. */\n'
         '    const thrT = CTRL.manual ? CTRL.key.thr : 0;\n'
         '    const brkT = CTRL.manual ? CTRL.key.brk : 0;\n'
         '    const rThr = thrT > CTRL.thr ? 4.2 : 6.2;\n'
         '    const rBrk = brkT > CTRL.brk ? 4.8 : 7.0;\n'
         '    CTRL.thr += clamp(thrT - CTRL.thr, -rThr * dt, rThr * dt);\n'
         '    CTRL.brk += clamp(brkT - CTRL.brk, -rBrk * dt, rBrk * dt);'),

        ('    camMode = clamp(i | 0, 0, 3);',
         '    camMode = clamp(i | 0, 0, 4);'),

        ('  const DIR_SEQ = [3, 0, 3, 2, 3, 0, 1, 3, 2];',
         '  const DIR_SEQ = [3, 0, 3, 2, 3, 0, 1, 4, 3, 2];'),

        ('    } else {\n      /* 电影 */',
         '    } else if (camMode === 3) {\n      /* 电影 */'),

        ('      fov = clamp(600 / Math.max(d, 6), 6.5, 46);\n    }\n',
         '      fov = clamp(600 / Math.max(d, 6), 6.5, 46);\n'
         '    } else {\n'
         '      /* LAB-DRIVE v1: cockpit / first-person view. Position is derived\n'
         '         from the car root so yaw, roll and pitch all reach the eye. */\n'
         '      const eh = SPEC.hgt * 0.86;\n'
         '      camPos.copy(carRoot.localToWorld(_camTmp.set(-0.32, eh, 0.05)));\n'
         '      camLook.copy(carRoot.localToWorld(_camLead.set(-0.30, eh - 0.02, 24)));\n'
         '      camVel.set(0, 0, 0);\n'
         '      fov = 72;\n'
         '      jy -= S.pitch * 0.28;\n'
         '      if (document.body) document.body.style.setProperty(\'--wheel\',\n'
         '        (S.steer * 3.2).toFixed(3) + \'rad\');\n'
         '    }\n'),

        ('    if (camMode === 0 || camMode === 2) {',
         '    if (camMode === 0 || camMode === 2 || camMode === 4) {'),

        ('    const rum = (Math.sin(P.s * 0.63) * 0.62 + Math.sin(P.s * 1.51) * 0.38) * 0.034 * kerb * (lat > 0 ? 1 : -1);',
         '    /* LAB-DRIVE v1: stronger kerb + continuous micro-texture at speed */\n'
         '    const vN = clamp((SIM.v || 0) / 70, 0, 1);\n'
         '    const micro = (snz(SIM.t, 11.3) * 0.62 + snz(SIM.t + 2.7, 17.1) * 0.38)\n'
         '      * 0.0042 * vN;\n'
         '    const rum = (Math.sin(P.s * 0.63) * 0.62 + Math.sin(P.s * 1.51) * 0.38)\n'
         '      * 0.048 * kerb * (lat > 0 ? 1 : -1) + micro;'),

        ('          paused: SIM.paused,',
         '          paused: SIM.paused,\n'
         '          boost: accelBoost,'),
    ]
    for old, new in drive:
        text = literal1(text, old, new, label + ': drive ' + old.strip()[:40])

    # Two places seed the initial FOV (setCam and enter): update both.
    fov_old = '    camera.fov = camMode === 1 ? 62 : 42;'
    must(fov_old in text, label + ': initial fov seed not found')
    text = text.replace(fov_old,
                        '    camera.fov = camMode === 4 ? 72 : (camMode === 1 ? 62 : 42);')

    # Explicit "start driving" entry + cockpit body class
    start_drive = '''  /* LAB-DRIVE v1: an obvious entry into manual driving. */
  addEventListener('click', function (e) {
    const b = e.target && e.target.closest && e.target.closest('[data-act="startdrive"]');
    if (!b) return;
    takeManual();
    setCam(4);
    CTRL.hintT = 5;
    if (DOM.tHint) DOM.tHint.textContent = '手动驾驶 · W/↑ 油门 · S/↓ 刹车 · A/D 转向 · R 交还';
    syncChips();
  }, true);

'''
    text = literal1(text, '  function syncChips() {\n',
                    start_drive + '  function syncChips() {\n',
                    label + ': start-drive handler')
    text = literal1(
        text, '  function syncChips() {\n    const dock = document.getElementById(\'tdock\');',
        '  function syncChips() {\n'
        '    if (document.body) document.body.classList.toggle(\'cockpit-view\', camMode === 4);\n'
        '    const dock = document.getElementById(\'tdock\');',
        label + ': cockpit class')

    # 0-100 launch probe: fixed-step, independent of rendering / network
    text = literal1(
        text,
        '    window.__LAB_STEP = function (n) {\n'
        '      for (var i = 0; i < n; i++) updateDrive(STEP);\n'
        '    };',
        '    window.__LAB_STEP = function (n) {\n'
        '      for (var i = 0; i < n; i++) updateDrive(STEP);\n'
        '    };\n'
        '    /* LAB-FEEL-PROBE: deterministic keys/seed for A/B response tests. */\n'
        '    window.__LAB_PROBE_KEYS = function (thr, brk, left, right) {\n'
        '      if (!CTRL.manual) takeManual();\n'
        '      CTRL.key.thr = thr ? 1 : 0;\n'
        '      CTRL.key.brk = brk ? 1 : 0;\n'
        '      CTRL.key.left = left ? 1 : 0;\n'
        '      CTRL.key.right = right ? 1 : 0;\n'
        '      return true;\n'
        '    };\n'
        '    window.__LAB_PROBE_SEED = function (v) {\n'
        '      SIM.v = Math.max(1, v || 30);\n'
        '      SIM.s = 0; SIM.lat = 0; SIM.latV = 0;\n'
        '      const A0 = at(SIM.s);\n'
        '      SIM.yaw = Math.atan2(A0.tan.x, A0.tan.z); SIM.psi = 0;\n'
        '      SIM.yawRate = 0; SIM.prevWantYaw = 0; SIM.off = 0; SIM.hitT = 0;\n'
        '      SIM.roll = 0; SIM.rollV = 0; SIM.pitch = 0; SIM.pitchV = 0;\n'
        '      SIM.steer = 0; SIM.slip = 0; SIM.shift = 0; SIM.shiftCd = 0;\n'
        '      SIM.gear = gearForSpeed(SIM.v);\n'
        '      SIM.a = 0; SIM.longG = 0; SIM.latG = 0; SIM.smaxF = steerMaxAt(SIM.v);\n'
        '      CTRL.manual = true; CTRL.handover = 0; CTRL.assist = 0;\n'
        '      CTRL.thr = 0; CTRL.brk = 0; CTRL.steer = 0; CTRL.steerF = 0; CTRL.steerV = 0;\n'
        '      CTRL.key.thr = CTRL.key.brk = CTRL.key.left = CTRL.key.right = 0;\n'
        '      if (window.__LAB_SERIES) window.__LAB_SERIES.length = 0;\n'
        '      return true;\n'
        '    };\n'
        '    window.__LAB_LAUNCH = function () {\n'
        '      const sv = { v: SIM.v, gear: SIM.gear, off: SIM.off, lat: SIM.lat,\n'
        '        man: CTRL.manual, thr: CTRL.thr, brk: CTRL.brk, ho: CTRL.handover,\n'
        '        kt: CTRL.key.thr, kb: CTRL.key.brk, kl: CTRL.key.left, kr: CTRL.key.right };\n'
        '      SIM.v = 0; SIM.gear = 1; SIM.off = 0; SIM.lat = 0;\n'
        '      CTRL.manual = true; CTRL.thr = 1; CTRL.brk = 0; CTRL.handover = 0;\n'
        '      CTRL.key.thr = 1; CTRL.key.brk = 0; CTRL.key.left = 0; CTRL.key.right = 0;\n'
        '      let t = 0;\n'
        '      for (let i = 0; i < 1200; i++) {\n'
        '        SIM.off = 0;\n'
        '        updateDrive(STEP);\n'
        '        t += STEP;\n'
        '        if (SIM.v >= 27.78) break;\n'
        '      }\n'
        '      const out = { t: t, v: SIM.v * 3.6 };\n'
        '      SIM.v = sv.v; SIM.gear = sv.gear; SIM.off = sv.off; SIM.lat = sv.lat;\n'
        '      CTRL.manual = sv.man; CTRL.thr = sv.thr; CTRL.brk = sv.brk; CTRL.handover = sv.ho;\n'
        '      CTRL.key.thr = sv.kt; CTRL.key.brk = sv.kb;\n'
        '      CTRL.key.left = sv.kl; CTRL.key.right = sv.kr;\n'
        '      return out;\n'
        '    };',
        label + ': launch probe')
    return patch_oval(patch_world(patch_visual(patch_tyre(patch_layout(text)))))


def patch_layout(text):
    """LAYOUT v1: a switchable high-speed bowl with a 4 km straight.

    The original GP waypoints stay the default. The new layout is a closed
    oval: two 4 km straights joined by R=800 m banked turns (~13 km a lap),
    so vProf reaches the manufacturer's top speed on the straight and the
    car barely has to lift for the turns. All geometry is generated from WP,
    so switching layouts requires one reload; ?car= keeps the current model.
    """
    label = 'track.js/layout'
    text = literal1(text, '  const WP = [', '  const WP_GP = [', label + ': rename WP')
    text = literal1(
        text,
        '  ];\n\n  const PATH = {',
        '''  ];

  /* LAYOUT v1 · 极速环道：两条 4 km 直道 + 两端 R=800 m 高速倾斜弯，整圈约 13 km。
     直道曲率≈0，速度剖面直接给到厂方极速；大半径弯限速约 400 km/h，
     车几乎不必收油，适合做极速与暖胎测试。倾斜弯用 BANK 提高有效侧向抓地。 */
  const LAYOUT = new URLSearchParams(location.search).get('layout') === 'speed'
    ? 'speed' : 'gp';
  const BANK = LAYOUT === 'speed' ? 1.30 : 1.0;
  const SPEED_STRAIGHT = 4000, SPEED_R = 800;
  const WP_SPEED = (function () {
    const p = [], H = SPEED_STRAIGHT / 2;
    for (let i = 0; i <= 16; i++) p.push([-H + SPEED_STRAIGHT * i / 16, -SPEED_R]);
    for (let i = 1; i < 20; i++) {
      const a = -Math.PI / 2 + Math.PI * i / 20;
      p.push([H + SPEED_R * Math.cos(a), SPEED_R * Math.sin(a)]);
    }
    for (let i = 0; i <= 16; i++) p.push([H - SPEED_STRAIGHT * i / 16, SPEED_R]);
    for (let i = 1; i < 20; i++) {
      const a = Math.PI / 2 + Math.PI * i / 20;
      p.push([-H + SPEED_R * Math.cos(a), SPEED_R * Math.sin(a)]);
    }
    return p;
  })();
  const WP = LAYOUT === 'speed' ? WP_SPEED : WP_GP;
  const SPEED_CORNER_NAMES = ['东环 · 高速倾斜弯', '西环 · 高速倾斜弯'];

  const PATH = {''',
        label + ': layouts')

    text = literal1(
        text,
        "      if (s >= c.s0 - 6 && s <= c.s1 + 6) return { name: CORNER_NAMES[i] || ('T' + (i + 1)), idx: i + 1 };",
        "      const names = LAYOUT === 'speed' ? SPEED_CORNER_NAMES : CORNER_NAMES;\n"
        "      if (s >= c.s0 - 6 && s <= c.s1 + 6) return { name: names[i] || ('T' + (i + 1)), idx: i + 1 };",
        label + ': corner names')

    text = literal1(
        text,
        '  function buildPath() {\n    const curve = new T.CatmullRomCurve3(',
        '  function buildPath() {\n'
        '    /* LAYOUT v1: a 13 km centreline needs more samples; scenery is\n'
        '       thinned so the longer lap costs no extra draw calls. */\n'
        "    if (LAYOUT === 'speed') PATH.N = 3600;\n"
        "    PATH.deco = LAYOUT === 'speed' ? 2.4 : 1;\n"
        '    const curve = new T.CatmullRomCurve3(',
        label + ': buildPath')
    text = literal1(
        text, '    const lim = 1 / 155;',
        "    /* LAYOUT v1: R=800 turns are far gentler than the GP hairpins; without\n"
        "       a looser threshold the oval would report zero corners. */\n"
        "    const lim = LAYOUT === 'speed' ? 1 / 900 : 1 / 155;",
        label + ': corner threshold')
    text = literal1(
        text,
        '    for (let s = (offset || 0); s < PATH.len; s += step) out.push(s);',
        '    for (let s = (offset || 0); s < PATH.len; '
        's += step * (PATH.deco || 1)) out.push(s);',
        label + ': deco density')
    text = literal1(
        text,
        '      v[i] = k < 1e-5 ? SPEC.topMs : Math.min(SPEC.topMs, Math.sqrt(SPEC.aLat / k));',
        '      v[i] = k < 1e-5 ? SPEC.topMs : '
        'Math.min(SPEC.topMs, Math.sqrt(SPEC.aLat * BANK / k));',
        label + ': banked profile')

    text = literal1(
        text, "  let BEST_KEY = 'f458.lap.v1';",
        "  let BEST_KEY = 'f458.lap.v1' + (LAYOUT === 'speed' ? '.speed' : '');",
        label + ': best key init')
    text = literal1(
        text,
        "    BEST_KEY = SPEC.id === 'ferrari' ? 'f458.lap.v1' : 'lap.' + SPEC.id + '.v1';",
        "    BEST_KEY = (SPEC.id === 'ferrari' ? 'f458.lap.v1' : "
        "'lap.' + SPEC.id + '.v1')\n"
        "      + (LAYOUT === 'speed' ? '.speed' : '');",
        label + ': best key per car')

    text = literal1(
        text,
        "      'tMode', 'tHint', 'tDriveBtn', 'tAudio'].forEach(id => {",
        "      'tMode', 'tHint', 'tDriveBtn', 'tAudio', 'tLayout',\n"
        "      'ttyre', 'tyFill', 'tyVal', 'tyState'].forEach(id => {",
        label + ': DOM ids')
    text = literal1(
        text,
        "    if (DOM.tCirc) DOM.tCirc.textContent = 'CIRCUIT · ' + (PATH.len / 1000).toFixed(2) + ' km';",
        "    if (DOM.tCirc) DOM.tCirc.textContent =\n"
        "      (LAYOUT === 'speed' ? 'SPEED BOWL · ' : 'CIRCUIT · ') +\n"
        "      (PATH.len / 1000).toFixed(2) + ' km';\n"
        "    if (DOM.tLayout) DOM.tLayout.textContent =\n"
        "      LAYOUT === 'speed' ? '赛道 极速环道' : '赛道 GP';",
        label + ': HUD layout label')

    switch_fn = '''  /* LAYOUT v1: the centreline rebuilds ALL track geometry, so a reload is
     the honest option. ?car= keeps the current model across the switch. */
  function switchLayout() {
    const q = new URLSearchParams(location.search);
    q.set('layout', LAYOUT === 'speed' ? 'gp' : 'speed');
    const on = document.querySelector('#carpick [data-car].on') ||
               document.querySelector('#tcars [data-car].on');
    if (on && on.dataset.car) q.set('car', on.dataset.car);
    location.href = location.pathname + '?' + q.toString();
  }

'''
    text = literal1(text, '  function bindUI() {',
                    switch_fn + '  function bindUI() {', label + ': switch fn')
    text = literal1(
        text,
        "        else if (b.dataset.act === 'audio') { toggleAudio(); }",
        "        else if (b.dataset.act === 'audio') { toggleAudio(); }\n"
        "        else if (b.dataset.act === 'layout') { switchLayout(); }",
        label + ': dock click')

    text = literal1(
        text, '  let CTRL_BOUND = false;',
        '''  let CTRL_BOUND = false;
  /* LAYOUT / TYRE / VISUAL v1: structured probe for the regression suite. */
  window.__LAB_TRACK = function () {
    let refs = 0;
    if (world) world.traverse(function (o) {
      if (o.isInstancedMesh && o.name === 'speedRef') refs += o.count;
    });
    return { layout: LAYOUT, len: PATH.len, corners: PATH.corners.length,
      deco: PATH.deco || 1, hillScale: PATH.hillScale || 1,
      topMs: SPEC.topMs, vmaxKmh: SPEC.vmaxKmh,
      tyreT: SIM.tyreT, tyreGrip: SIM.tyreGrip, steerF: CTRL.steerF, v: SIM.v,
      skyGap: sky && camera ? sky.position.distanceTo(camera.position) : -1,
      carVisible: carRoot ? carRoot.visible : null, refs: refs,
      hiddenMeshes: cockpitMeshes ? cockpitMeshes.length : 0,
      spin: SIM.spin };
  };
  window.__LAB_WARM = function () { SIM.tyreT = 98; return SIM.tyreT; };
''',
        label + ': probe')

    # A 13 km oval needs a longer view distance: with the GP fog/far values
    # the whole far straight is buried in fog and the sky turns into grey soup.
    text = literal1(
        text, '    camera.far = 3600;',
        "    camera.far = LAYOUT === 'speed' ? 9000 : 3600;",
        label + ': camera far')
    text = literal1(
        text,
        "    scene.fog = new T.Fog(new T.Color(0xdcae88).convertSRGBToLinear(), 520, 3600);",
        "    scene.fog = new T.Fog(new T.Color(0xdcae88).convertSRGBToLinear(),\n"
        "      LAYOUT === 'speed' ? 900 : 520, LAYOUT === 'speed' ? 9000 : 3600);",
        label + ': fog range')
    return text


def patch_tyre(text):
    """TYRE v1: tyre temperature, warm-up and its effect on performance.

    Cold tyres start at ambient (28 C) with ~88% grip. Lateral g, throttle,
    braking and high-speed carcass flex add heat; airflow removes it. Grip
    rises smoothly into the working window (88-112 C) and fades again when
    overheated (>135 C). Everything is a first-order ODE + smoothstep, so
    no step is introduced into the already de-jerked dynamics.
    """
    label = 'track.js/tyre'
    text = literal1(
        text,
        '    paused: false, scale: 1, t: 0, dist: 0,',
        '    paused: false, scale: 1, t: 0, dist: 0,\n'
        '    tyreT: 28, tyreGrip: 0.88,   /* LAB-TYRE v1 · 冷胎起步 */',
        label + ': SIM state')
    tyre_def = '''  /* LAB-TYRE v1: a compact, physically motivated tyre thermal model. */
  const TYRE = { ambient: 28, optLo: 88, optHi: 112, hot: 135 };
  const TYRE_HUD = { val: null, state: null, fill: null, bar: null, tick: 0 };

'''
    text = literal1(text, '  const CTRL = {', tyre_def + '  const CTRL = {',
                    label + ': constants')

    text = literal1(
        text,
        '    const gripK = 1 - 0.45 * S.off;',
        '''    const gripK = 1 - 0.45 * S.off;
    /* LAB-TYRE v2 · 双质量热模型。冷胎起步抓地 88%；胎面快速生热、
       胎体慢速蓄热，两者串联形成 S 形升温曲线，而不是"给油立刻爬、
       松油立刻停"的生硬斜坡。 */
    {
      const vN = clamp(S.v / 70, 0, 1.8);
      const heat = 0.30 * CTRL.thr + 0.65 * CTRL.brk +
        1.35 * Math.abs(S.latG) + 1.60 * vN * vN;
      const cool = (S.tyreT - TYRE.ambient) * (0.008 + 0.011 * vN);
      /* 一键暖胎是渐进热源，不是温度赋值：点 HUD 只设目标，热量在数秒内
         被胎体吸收。没有阶跃，也不会"点一下瞬间 98°C"。 */
      let warmHeat = 0;
      if (S.tyreWarm > 0) {
        warmHeat = 8.0 * clamp((S.tyreWarm - S.tyreT) / 30, 0, 1.2);
        if (S.tyreT >= S.tyreWarm - 1.2) S.tyreWarm = 0;
      }
      S.tyreT = clamp(S.tyreT + (heat + warmHeat - cool) * dt, TYRE.ambient, 175);
      if (!isFinite(S.tyreCore)) S.tyreCore = S.tyreT;
      S.tyreCore += (S.tyreT - S.tyreCore) * (1 - Math.exp(-dt / 6.5));
      const Te = 0.58 * S.tyreT + 0.42 * S.tyreCore;
      S.tyreEff = Te;
      const w = clamp((Te - 30) / 60, 0, 1);
      const o = clamp((Te - 125) / 40, 0, 1);
      const ew = w * w * (3 - 2 * w), eo = o * o * (3 - 2 * o);
      S.tyreGrip = 0.88 + 0.12 * ew - 0.10 * eo;
      if (active && !TYRE_HUD.val) {
        TYRE_HUD.val = document.getElementById('tyVal');
        TYRE_HUD.state = document.getElementById('tyState');
        TYRE_HUD.fill = document.getElementById('tyFill');
        TYRE_HUD.bar = document.getElementById('ttyre');
      }
      if (TYRE_HUD.val && (++TYRE_HUD.tick & 3) === 0) {
        if (TYRE_HUD.fill) TYRE_HUD.fill.style.width =
          clamp((Te - 20) / 150 * 100, 0, 100).toFixed(1) + '%';
        TYRE_HUD.val.textContent = Te.toFixed(1) + '°C';
        const st = S.tyreWarm > 0 ? '暖胎中 → 98°C' :
          Te < 60 ? '冷胎' : Te < TYRE.optLo ? '升温中'
          : Te <= TYRE.hot ? '工作温度' : '胎温过高';
        if (TYRE_HUD.state) TYRE_HUD.state.textContent =
          st + ' · 抓地 ' + Math.round(S.tyreGrip * 100) + '%';
        if (TYRE_HUD.bar) {
          TYRE_HUD.bar.classList.toggle('hot', Te > TYRE.hot);
          TYRE_HUD.bar.classList.toggle('cold', Te < 60);
        }
      }
    }''',
        label + ': thermal model')
    text = literal1(
        text,
        '    const grip = SPEC.aLat * gripK;',
        '    const grip = SPEC.aLat * BANK * gripK * S.tyreGrip;',
        label + ': lateral grip')
    text = literal1(
        text,
        '      aMan -= CTRL.brk * SPEC.decelMax * (0.32 + 0.68 * gripK);',
        '      const brkTyre = 0.80 + 0.20 * '
        'clamp((S.tyreGrip - 0.88) / 0.12, 0, 1);\n'
        '      aMan -= CTRL.brk * SPEC.decelMax * (0.32 + 0.68 * gripK) * brkTyre;',
        label + ': braking')
    text = literal1(
        text,
        '    const dragA = 0.30 + 3.0e-4 * S.v * S.v;',
        '    /* LAB-TYRE v1: cold rubber has slightly higher rolling resistance. */\n'
        '    const dragA = 0.30 + 3.0e-4 * S.v * S.v +\n'
        '      0.25 * clamp((1 - S.tyreGrip) / 0.12, 0, 1.5);',
        label + ': rolling resistance')

    warm_click = '''  /* LAB-TYRE v1: click the tyre HUD to simulate a warm-up lap / pre-heated
     set, which is the condition manufacturer acceleration figures use. */
  addEventListener('click', function (e) {
    const b = e.target && e.target.closest && e.target.closest('#ttyre');
    if (!b) return;
    /* LAB-TYRE v2: set a target, let the two-mass model absorb the heat. */
    SIM.tyreWarm = 98;
  }, true);

'''
    text = literal1(
        text, '  /* LAB-DRIVE v1: an obvious entry into manual driving. */',
        warm_click + '  /* LAB-DRIVE v1: an obvious entry into manual driving. */',
        label + ': warm click')

    # 0-100 probe must run at working temperature, like the published figures
    text = literal1(
        text,
        '      SIM.v = 0; SIM.gear = 1; SIM.off = 0; SIM.lat = 0;\n'
        '      CTRL.manual = true; CTRL.thr = 1; CTRL.brk = 0; CTRL.handover = 0;',
        '      const tySv = SIM.tyreT;\n'
        '      SIM.tyreT = 98;   /* 厂方 0-100 为暖胎 / 理想路面 */\n'
        '      SIM.v = 0; SIM.gear = 1; SIM.off = 0; SIM.lat = 0;\n'
        '      CTRL.manual = true; CTRL.thr = 1; CTRL.brk = 0; CTRL.handover = 0;',
        label + ': launch save')
    text = literal1(
        text,
        '      CTRL.key.left = sv.kl; CTRL.key.right = sv.kr;\n'
        '      return out;\n'
        '    };',
        '      CTRL.key.left = sv.kl; CTRL.key.right = sv.kr;\n'
        '      SIM.tyreT = tySv;\n'
        '      return out;\n'
        '    };',
        label + ': launch restore')
    return text


def patch_visual(text):
    """LAB-VISUAL v1: kill the "air wall", fix cockpit clipping, stop ghosting
    and rebuild the sense of speed from near-field reference geometry.

    Learned from open racing projects (Axis Rush / HexGL-style arcade racers,
    and the standard "perceived speed" literature): perceived speed is a
    presentation budget spent on low camera, wider FOV, and CLOSE objects
    whipping past - not on the number on the dash.
    """
    label = 'track.js/visual'

    # Review finding: 2.4 thinned mid-ground scenery (trees / grandstands /
    # masts) too aggressively. Near-field posts alone cannot sell speed; keep
    # more of the real world while still costing less than a 1:1 13 km layout.
    text = literal1(
        text, "    PATH.deco = LAYOUT === 'speed' ? 2.4 : 1;",
        "    PATH.deco = LAYOUT === 'speed' ? 1.8 : 1;",
        label + ': deco density')

    # ---- 1 · ground must cover the whole 13 km oval ------------------------
    text = literal1(
        text,
        '  function buildGround() {\n'
        '    const geo = new T.PlaneGeometry(5200, 5200, 96, 96);',
        '  function buildGround() {\n'
        '    /* LAB-VISUAL v1: the oval reaches +/-2800 m. A 5200 m plane\n'
        '       runs out of ground at both end turns - reads as an air wall. */\n'
        "    const GS = LAYOUT === 'speed' ? 9000 : 5200;\n"
        '    const geo = new T.PlaneGeometry(GS, GS, 96, 96);',
        label + ': ground size')
    text = literal1(
        text, '    TEX.grass.repeat.set(520, 520);',
        '    TEX.grass.repeat.set(GS / 10, GS / 10);',
        label + ': grass repeat')

    # THE actual "air wall": buildHills() puts three opaque mountain RINGS at
    # R=1520/2100/2760 m around the origin. The 5.9 km GP track only reaches
    # +/-1038 m so it never showed; the 13 km oval reaches +/-2800 m and the
    # car drives straight into those walls. Push them outside the layout.
    text = literal1(
        text, '    ring(2760, 124, 66, 1.7, 0xb0a79a, 1);',
        '    /* LAB-VISUAL v1: these rings are centred on the origin. On the\n'
        '       13 km oval the car used to drive straight THROUGH them. */\n'
        "    const HS = LAYOUT === 'speed' ? 3.0 : 1.0;\n"
        '    PATH.hillScale = HS;\n'
        '    ring(2760 * HS, 124, 66, 1.7, 0xb0a79a, 1);',
        label + ': hill scale')
    text = literal1(
        text, '    ring(2100, 88, 46, 4.3, 0x8c8f86, 1);',
        '    ring(2100 * HS, 88, 46, 4.3, 0x8c8f86, 1);',
        label + ': hill 2')
    text = literal1(
        text, '    ring(1520, 52, 28, 8.1, 0x5f6a55, 1);',
        '    ring(1520 * HS, 52, 28, 8.1, 0x5f6a55, 1);',
        label + ': hill 3')

    # ---- 2 · dense near-field reference geometry --------------------------
    refs = '''  /* LAB-VISUAL v1: perceived speed comes from LOW objects whipping past
     close to the camera. The oval deliberately thins its big scenery for draw
     calls, which also removed exactly the references that sell velocity.
     This instanced row of reflector posts + edge dashes is cheap, dense, and
     deliberately independent of PATH.deco. */
  function buildSpeedRefs() {
    const stepM = LAYOUT === 'speed' ? 26 : 36;
    const count = Math.floor(PATH.len / stepM);
    const posts = new T.InstancedMesh(
      new T.BoxGeometry(0.14, 1.05, 0.14), MAT.post, count * 2);
    const marks = new T.InstancedMesh(
      new T.BoxGeometry(0.9, 0.02, 0.16), MAT.line, count * 2);
    const dummy = new T.Object3D();
    const half = PATH.halfW;
    let k = 0;
    for (let i = 0; i < count; i++) {
      const A = at(i * stepM);
      const yaw = Math.atan2(A.tan.x, A.tan.z);
      for (let q = 0; q < 2; q++) {
        const sgn = q ? 1 : -1;
        const px = A.p.x, pz = A.p.z, sx = A.side.x, sz = A.side.z;
        /* LAB-WORLD: posts must stand OUTSIDE the real guardrail. The old
           hw+1.05 put them at 8.55 m, but on an outer corner the car can
           reach ~16 m - it drove straight through a row of solid posts. */
        const sIdx = ((Math.round((i * stepM / PATH.len) * PATH.N) % PATH.N) + PATH.N) % PATH.N;
        const bl = BAR_LAT[sgn] ? BAR_LAT[sgn][sIdx] : half + 2.3;
        const postLat = Math.min(bl + 0.55, half + 10.2);
        dummy.position.set(px + sx * sgn * postLat, 0.53,
                           pz + sz * sgn * postLat);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        posts.setMatrixAt(k, dummy.matrix);
        dummy.position.set(px + sx * sgn * (half - 0.65), 0.012,
                           pz + sz * sgn * (half - 0.65));
        dummy.updateMatrix();
        marks.setMatrixAt(k, dummy.matrix);
        k++;
      }
    }
    posts.count = marks.count = k;
    posts.instanceMatrix.needsUpdate = true;
    marks.instanceMatrix.needsUpdate = true;
    posts.frustumCulled = marks.frustumCulled = false;
    posts.name = marks.name = 'speedRef';
    world.add(posts); world.add(marks);
  }

'''
    text = literal1(text, '  function buildMasts() {',
                    refs + '  function buildMasts() {', label + ': speed refs fn')
    text = literal1(
        text, '    buildWorld();\n    buildCineCams();',
        '    buildWorld();\n    buildSpeedRefs();\n    buildCineCams();',
        label + ': speed refs call')

    # ---- 3 · soft track edge instead of a 0/1 grip cliff ------------------
    # Keep the ORIGINAL 7.1 m threshold: 6.4 m is the white line and 7.1 m is
    # where the tarmac actually ends. Starting the ramp at 6.6 m would bleed
    # grip while still on a perfectly legal kerb (a real regression).
    text = literal1(
        text, '    const offT = absLat > 7.1 ? 1 : 0;',
        '    /* LAB-VISUAL v1: a 0/1 edge drops 45% of the grip in one frame -\n'
        '       at 320 km/h that IS the invisible wall. Ramp 7.1 -> 9.3 m. */\n'
        '    const offT = clamp((absLat - 7.1) / 2.2, 0, 1);',
        label + ': soft edge')

    # ---- 4 · sky: REPLACE the existing writer, do not add a second one -----
    # update() already has `sky.position.set(cp.x, 0, cp.z)` in the sun block.
    # An earlier writer is silently overwritten by it. Replace that single
    # assignment so the dome follows the eye instead of the car centre.
    # (Also: TEX.kerb's stripes run along V, so scrolling offset.x is a no-op
    #  and would make the whole road look like it is sliding - removed.)
    text = literal1(
        text, '    if (sky) sky.position.set(cp.x, 0, cp.z);',
        '    /* LAB-VISUAL v1: ONE sky writer, centred on the camera. */\n'
        '    if (sky) sky.position.copy(camera.position);',
        label + ': single sky writer')

    # ---- 5 · cockpit: hide body MESHES only, keep the headlights ----------
    # carFX lives under carRoot and holds the two SpotLights that illuminate
    # the road ahead. Hiding the whole carRoot switched them off too.
    cockpit_fn = '''  /* LAB-VISUAL v1: hide only meshes in cockpit view. SpotLights are not
     meshes, so the road ahead stays lit. Cached to avoid a full traverse
     every frame; rebuilt automatically after setCar() replaces geometry. */
  let cockpitMeshes = null;
  function setCockpitMeshes(hide) {
    if (!carRoot) return;
    if (hide) {
      if (cockpitMeshes) return;
      cockpitMeshes = [];
      carRoot.traverse(function (o) {
        if (o.isMesh && o.visible) { o.visible = false; cockpitMeshes.push(o); }
      });
    } else if (cockpitMeshes) {
      for (let i = 0; i < cockpitMeshes.length; i++) cockpitMeshes[i].visible = true;
      cockpitMeshes = null;
    }
  }

'''
    text = literal1(text, '  function updateCamera(dt) {',
                    cockpit_fn + '  function updateCamera(dt) {',
                    label + ': cockpit mesh fn')
    text = literal1(
        text,
        '    if (camMode === 0) {\n      /* 追车：',
        '    setCockpitMeshes(camMode === 4);\n'
        '    if (camMode === 0) {\n      /* 追车：',
        label + ': hide meshes in cockpit')
    text = literal1(
        text,
        '''      /* LAB-DRIVE v1: cockpit / first-person view. Position is derived
         from the car root so yaw, roll and pitch all reach the eye. */
      const eh = SPEC.hgt * 0.86;
      camPos.copy(carRoot.localToWorld(_camTmp.set(-0.32, eh, 0.05)));
      camLook.copy(carRoot.localToWorld(_camLead.set(-0.30, eh - 0.02, 24)));
      camVel.set(0, 0, 0);
      fov = 72;
      jy -= S.pitch * 0.28;''',
        '''      /* LAB-VISUAL v1: eye height / fore-aft position derive from this car's
         own dimensions. The fixed 0.86*h, z=0.05 put the camera INSIDE the
         bodywork on low cars (Bolide was black, LaFerrari a wall of tris). */
      const eh = clamp(SPEC.hgt * 0.78, 0.74, 1.30);
      const ez = SPEC.len * 0.10;
      camPos.copy(carRoot.localToWorld(_camTmp.set(-0.28, eh, ez)));
      camLook.copy(carRoot.localToWorld(_camLead.set(-0.28, eh - 0.03, ez + 24)));
      camVel.set(0, 0, 0);
      const vNc = clamp(S.v / 90, 0, 1);
      fov = 68 + vNc * 12 + accelBoost * 4;
      jy -= S.pitch * 0.20;
      /* continuous road texture, amplitude scaled by speed - never a step */
      jy += (snz(S.t, 11.3) * 0.6 + snz(S.t + 2.7, 17.1) * 0.4) * 0.010 * vNc;''',
        label + ': cockpit eye + FOV')
    text = literal1(
        text, '    world.visible = false;\n    scene.fog = null;',
        '    setCockpitMeshes(false);   /* LAB-VISUAL v1: restore body on exit */\n'
        '    world.visible = false;\n    scene.fog = null;',
        label + ': restore body on exit')
    # setCar() swaps in new meshes; the old cache must be dropped so the next
    # frame re-collects them (otherwise the new body shows through the cockpit).
    text = literal1(
        text, '    brakeMats.length = 0; headMats.length = 0; brakeOn = null;',
        '    cockpitMeshes = null;\n'
        '    brakeMats.length = 0; headMats.length = 0; brakeOn = null;',
        label + ': cockpit cache reset on setCar')
    # Auto-director must not cycle through the cockpit view: the body would pop
    # in/out every lap. Manual cam chip 4 still works.
    text = literal1(
        text, '  const DIR_SEQ = [3, 0, 3, 2, 3, 0, 1, 4, 3, 2];',
        '  /* LAB-VISUAL v1: cockpit hides the body; keep it out of the director. */\n'
        '  const DIR_SEQ = [3, 0, 3, 2, 3, 0, 1, 3, 2];',
        label + ': director without cockpit')

    # ---- 6 · lower camera + wider FOV as speed climbs ---------------------
    text = literal1(
        text,
        '      const wantH = (1.32 + sp * 0.30) * (1 + (nf - 1) * 0.42);',
        '      /* LAB-VISUAL v1: a LOWER camera sells speed; the old formula\n'
        '         raised it by 30 cm at vmax, which flattened the rush. */\n'
        '      const wantH = (1.40 - sp * 0.16) * (1 + (nf - 1) * 0.42);',
        label + ': lower chase camera')
    text = literal1(
        text,
        '      fov = 51 + Math.pow(sp, 1.05) * 13 + gx * 3.6 + accelBoost * 7.5;',
        '      fov = 51 + Math.pow(sp, 1.05) * 13 + gx * 3.6 + '
        'accelBoost * 7.5 + sp * 3.0;',
        label + ': speed FOV')

    # ---- 7 · NO alpha low-pass (review finding) ---------------------------
    # Low-passing accT/STEP adds a frame-rate-dependent phase lag, jumps when
    # the 12-step catch-up clamp zeroes accT, and lets the car drift on pause.
    # The original fixed-step alpha is the correct interpolation. The real
    # ghosting cause is the unbounded S.spin accumulator, fixed in #8.

    # ---- 8 · bounded wheel angle + shortest-arc interpolation -------------
    text = literal1(
        text, '    S.spin += (S.v / SPEC.rRear) * dt;',
        '    /* LAB-VISUAL v1: an unbounded accumulator reaches ~15000 rad after\n'
        '       a minute at vmax. Interpolating such large floats makes the rim\n'
        '       shimmer; keep it bounded and use the shortest arc in poseLerp. */\n'
        '    S.spin = (S.spin + (S.v / SPEC.rRear) * dt) % TAU;',
        label + ': bounded spin')
    text = literal1(
        text, '    R.spin = A.spin + (B.spin - A.spin) * a;',
        '    R.spin = A.spin + wrapPi(B.spin - A.spin) * a;',
        label + ': shortest-arc spin')
    return text


# ------------------------------------------------------------------ index.html
def patch_html(text, rel, ferrari):
    label = rel
    must(MARK_HTML not in text, label + ': already patched')
    text = literal1(
        text, '</head>',
        '  <script src="../app/smooth.js"></script>\n'
        '  <link rel="stylesheet" href="../app/smooth.css" />\n'
        '  ' + MARK_HTML + '\n</head>',
        label + ': head injection')

    if ferrari:
        text = literal1(
            text, '<span>\u5f15\u64ce</span><b id="sDis">4.5</b>',
            '<span id="sDisLab">\u5f15\u64ce</span><b id="sDis">4.5</b>',
            label + ': displacement label')
        text = literal1(
            text, '<script src="models/jesko.js"></script>',
            '<script src="models/jesko.js"></script>\n'
            '<script src="models/bolide.js"></script>\n'
            '<script src="models/chiron_ss.js"></script>\n'
            '<script src="models/laferrari.js"></script>\n'
            '<script src="models/senna.js"></script>\n'
            '<script src="models/revuelto.js"></script>\n'
            '<script src="models/tourbillon.js"></script>\n'
            '<script src="models/valhalla.js"></script>\n'
            '<script src="models/mc12.js"></script>\n'
            '<script src="models/huayra_r.js"></script>',
            label + ': model scripts')

        def add_chips(m):
            ind = m.group(1)
            ids = [('jesko', 'Jesko'), ('bolide', 'Bolide'),
                   ('chiron_ss', 'SS 300+'), ('laferrari', 'LaFerrari'),
                   ('senna', 'Senna'), ('revuelto', 'Revuelto'),
                   ('tourbillon', 'Tourbillon'), ('valhalla', 'Valhalla'),
                   ('mc12', 'MC12'), ('huayra_r', 'Huayra R')]
            return '\n'.join(ind + '<button class="chip" data-car="%s"><i></i>%s</button>'
                             % (k, v) for k, v in ids)

        text, n = re.subn(
            r'([ \t]*)<button class="chip" data-car="jesko"><i></i>Jesko</button>',
            add_chips, text)
        must(n == 2, label + ': expected 2 jesko chips, got %d' % n)

        text = literal1(
            text,
            '        <button class="chip" data-cam="3"><i></i>电影</button>',
            '        <button class="chip" data-cam="3"><i></i>电影</button>\n'
            '        <button class="chip" data-cam="4"><i></i>座舱</button>',
            label + ': cockpit cam chip')
        text = literal1(
            text,
            '      <button class="chip" data-act="drive"><i></i><span id="tDriveBtn">接管驾驶</span></button>',
            '      <button class="chip accent" data-act="startdrive"><i></i>开始驾驶</button>\n'
            '      <button class="chip" data-act="drive"><i></i><span id="tDriveBtn">接管驾驶</span></button>',
            label + ': start-drive button')

        text = literal1(
            text,
            '      <button class="chip" data-act="audio"><i></i><span id="tAudio">声浪 开</span></button>',
            '      <button class="chip" data-act="audio"><i></i><span id="tAudio">声浪 开</span></button>\n'
            '      <button class="chip" data-act="layout"><i></i><span id="tLayout">赛道 GP</span></button>',
            label + ': layout chip')

        text = literal1(
            text,
            '    <div class="tdrive" id="tDrive">',
            '''    <div class="ttyre cold" id="ttyre" title="点击 = 一键暖胎（模拟暖胎圈 / 预热胎）">
      <span class="ty-lab">TYRE</span>
      <div class="ty-track"><i id="tyFill"></i><b class="ty-opt"></b></div>
      <em id="tyVal">28°C</em>
      <u id="tyState">冷胎 · 抓地 88%</u>
    </div>
    <div class="tdrive" id="tDrive">''',
            label + ': tyre readout')

        overlay = '''    <div class="cockpit" id="cockpit" aria-hidden="true">
      <div class="cp-vig"></div>
      <div class="cp-pillar cp-l"></div>
      <div class="cp-pillar cp-r"></div>
      <div class="cp-roof"></div>
      <div class="cp-dash"></div>
      <svg class="cp-wheel" viewBox="0 0 220 220" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round">
          <circle cx="110" cy="110" r="86" opacity=".92"/>
          <path d="M110 24v42M24 110h42M196 110h-42" opacity=".55"/>
          <path d="M46 166 L110 140 L174 166" opacity=".72"/>
        </g>
        <rect x="84" y="98" width="52" height="28" rx="8" fill="currentColor" opacity=".9"/>
      </svg>
    </div>
'''
        text = literal1(text, '    <div class="tcorner">',
                        overlay + '    <div class="tcorner">',
                        label + ': cockpit overlay')

        # LAB-WORLD v1: standalone world layer + weather chip + WX/DMG HUD
        text = literal1(
            text, '<script src="track.js"></script>',
            '<script src="../app/world.js"></script>\n'
            '<script src="track.js"></script>',
            label + ': world.js script')
        text = literal1(
            text,
            '      <button class="chip" data-act="layout"><i></i><span id="tLayout">赛道 GP</span></button>',
            '      <button class="chip" data-act="layout"><i></i><span id="tLayout">赛道 GP</span></button>\n'
            '      <button class="chip" data-act="weather"><i></i><span id="tWeather">天气 晴天</span></button>',
            label + ': weather chip')
        text = literal1(
            text, '  <div class="tui" id="tui" aria-hidden="true">',
            '''  <div class="tui" id="tui" aria-hidden="true">
    <div id="wxVeil" aria-hidden="true"></div>
    <div id="wxFlash" aria-hidden="true"></div>
    <div class="tworld" id="tworld" data-preset="clear">
      <div class="twx" id="twx">
        <div class="tw-head"><span class="tw-lab">WORLD</span><b id="wxPreset">CLEAR</b></div>
        <div class="tw-line"><span>风</span><em id="wxWind">— 0 m/s · 侧风 0</em></div>
        <div class="tw-line"><span>雨 / 气温</span><em id="wxRain">0% · 28°C</em></div>
        <div class="tw-line"><span>路面</span><em id="wxSurface">柏油</em></div>
        <div class="tw-foot" id="wxGrip">路面抓地 100%</div>
        <div class="tw-foot" id="wxVeq">可达极速 —</div>
      </div>
    </div>''',
            label + ': world HUD')
    return text


def patch_world(text):
    """LAB-WORLD v1: wire app/world.js into the existing track physics.

    The world layer owns weather / aero / road surface / damage / suspension.
    This patch only multiplies the EXISTING coefficients, replaces the
    cosmetic-only wall hit with an impulse + cumulative damage model, and adds
    the UI hooks. No existing solver is rewritten, so the calibrated 0-100
    figures and the AUTO speed profile stay intact (clear weather is the
    neutral baseline: every WX factor is exactly 1 / 0).
    """
    label = 'track.js/world'

    # -- 0 · robust handle: a missing world.js must not break the track -----
    text = literal1(text, '  const CTRL = {', '''  /* LAB-WORLD v1 · 物理世界层在 app/world.js。下面是空实现兜底：
     即使脚本加载失败，赛道也照常能跑，只是没有天气与损坏。 */
  const WORLD = window.LABWORLD || {
    tick: function () {}, bump: function () {},
    frame: function () { return { grip: 1, power: 1, brake: 1, top: 1,
      dragAdd: 0, roll: 1, latAcc: 0, pull: 0, wallFric: 0.55, wet: 0,
      ambient: 28, vAir: 0, windAlong: 0, windCross: 0, susp: 0, damp: 0.55,
      surface: 'asphalt', damage: 0, rain: 0, off: 0, autoV: 1 }; },
    onImpact: function () { return { loss: 0.14, mag: 0.5, damage: 0 }; },
    render: function () {}, attach: function () {}, detach: function () {},
    beginBaseline: function () {}, endBaseline: function () {},
    probe: function () { return {}; }, repair: function () {},
    setDamage: function () {}, cycle: function () {}, getSusp: function () { return 0; },
  };

  const CTRL = {''', label + ': WORLD handle')

    # -- 1 · per-step state + coefficients ----------------------------------
    text = literal1(
        text,
        '  function updateDrive(dt) {\n    const S = SIM;\n    S.t += dt;\n',
        '  function updateDrive(dt) {\n    const S = SIM;\n    S.t += dt;\n'
        '    WORLD.tick(dt, S);   /* LAB-WORLD: weather / damage / suspension */\n',
        label + ': tick')
    text = literal1(
        text, '    const kRoad = A.k;\n',
        '    const kRoad = A.k;\n'
        '    /* WORLD.frame() only reads S + roadY; it never calls at(), so the\n'
        '       reused-at() aliasing hazard does not apply here. */\n'
        '    const WX = WORLD.frame(S, roadY);\n',
        label + ': frame')

    # -- 2 · tyre thermal: rain cools, ambient follows air temperature ------
    text = literal1(
        text,
        '      const cool = (S.tyreT - TYRE.ambient) * (0.008 + 0.011 * vN);',
        '      const cool = (S.tyreT - WX.ambient) *\n'
        '        (0.008 + 0.011 * vN + 0.045 * WX.wet);',
        label + ': wet cooling')

    # -- 3 · lateral grip, aero-load and damaged-steering pull --------------
    text = literal1(
        text,
        '    const grip = SPEC.aLat * BANK * gripK * S.tyreGrip;',
        '    const grip = SPEC.aLat * BANK * gripK * S.tyreGrip * WX.grip;',
        label + ': grip')
    text = literal1(
        text,
        '    } else delta = aiSteer(S, A);\n\n    const vv = Math.max(S.v, 0.5);',
        '    } else delta = aiSteer(S, A);\n'
        '    /* LAB-WORLD: a damaged car wanders; the player must trim it. */\n'
        '    delta = clamp(delta + WX.pull, -0.42, 0.42);\n\n'
        '    const vv = Math.max(S.v, 0.5);',
        label + ': steering pull')

    # -- 4 · longitudinal: effective airspeed, wet braking, damage ---------
    text = literal1(
        text,
        '    const dragA = 0.30 + 3.0e-4 * S.v * S.v +\n'
        '      0.25 * clamp((1 - S.tyreGrip) / 0.12, 0, 1.5);',
        '    /* LAB-WORLD: drag follows EFFECTIVE airspeed, so a headwind\n'
        '       costs top speed and a tailwind gives some of it back. */\n'
        '    const dragA = 0.30 + 3.0e-4 * WX.vAir * Math.abs(WX.vAir) +\n'
        '      0.25 * clamp((1 - S.tyreGrip) / 0.12, 0, 1.5) + WX.dragAdd;',
        label + ': airspeed drag')
    text = literal1(
        text,
        '      0.25 * clamp((1 - S.tyreGrip) / 0.12, 0, 1.5) + WX.dragAdd;',
        '      0.25 * clamp((1 - S.tyreGrip) / 0.12, 0, 1.5) + WX.dragAdd;\n'
        '    /* LAB-WORLD: real attainable VMAX from FORCE BALANCE, not a fixed\n'
        '       spec number. Steady state P/(m*v) = c*v^2 + r; five Newton\n'
        '       steps solve the cubic. r carries rolling/weather drag and the\n'
        '       headwind; P is derated by wet traction. Clear + calm collapses\n'
        '       back to the manufacturer topMs, keeping 0-100 calibrated. */\n'
        '    const Pm = (SPEC.powerW / SPEC.massKg) * WX.power;\n'
        '    const cD = 3.0e-4;\n'
        '    const rD = Math.max(0.18, 0.30 + WX.dragAdd +\n'
        '      Math.max(0, -WX.windAlong) * 0.055);\n'
        '    let vEq = SPEC.topMs;\n'
        '    for (let nEq = 0; nEq < 5; nEq++) {\n'
        '      const f = cD * vEq * vEq * vEq + rD * vEq - Pm;\n'
        '      const df = 3 * cD * vEq * vEq + rD;\n'
        '      vEq = clamp(vEq - f / df, 8, SPEC.topMs * 1.4);\n'
        '    }\n'
        '    S.vEq = vEq;',
        label + ': equilibrium vmax')
    text = literal1(
        text, '      aMan = thrEff * aEng * gripK - dragA;',
        '      aMan = thrEff * aEng * gripK * WX.power - dragA;',
        label + ': power')
    text = literal1(
        text,
        '      aMan -= CTRL.brk * SPEC.decelMax * (0.32 + 0.68 * gripK) * brkTyre;',
        '      aMan -= CTRL.brk * SPEC.decelMax * WX.brake *\n'
        '        (0.32 + 0.68 * gripK) * brkTyre;',
        label + ': brake')
    text = literal1(
        text, '    if (S.off > 0.05) aLong -= S.off * 0.9;',
        '    if (S.off > 0.05) aLong -= S.off * 0.9 * WX.roll;',
        label + ': rolling resistance')
    text = literal1(
        text, '    S.v = clamp(S.v + aLong * dt, 0, SPEC.topMs);',
        '    /* No hard spec ceiling: the force balance decides the real top\n'
        '       speed. This clamp is only a numerical safety net. */\n'
        '    S.v = clamp(S.v + aLong * dt, 0,\n'
        '      Math.max(SPEC.topMs * 1.25, vEq * 1.12));',
        label + ': damaged top speed')
    text = literal1(
        text,
        '    S.latV += (latWant - S.latV) * (1 - Math.exp(-dt * 17));\n',
        '    S.latV += (latWant - S.latV) * (1 - Math.exp(-dt * 17));\n'
        '    S.latV += WX.latAcc * dt;   /* LAB-WORLD: crosswind pushes the car */\n',
        label + ': crosswind')

    # -- 4b · AUTO is the DEFAULT demo mode: weather/damage must reach it too
    text = literal1(
        text,
        '      const vT = profAt(S.s) * 0.995 * (1 - 0.34 * S.off);\n'
        '      aAuto = clamp((vT - S.v) / 0.42, -SPEC.decelMax, SPEC.accMax);\n'
        '      if (aAuto > 0) aAuto = Math.min(aAuto,\n'
        '        Math.min(SPEC.accMax, SPEC.powerW / (SPEC.massKg * Math.max(S.v, 6))));',
        '      /* LAB-WORLD: the real attainable VMAX (force balance) caps the\n'
        '         AUTO target, so weather/road condition genuinely changes it. */\n'
        '      const vT = Math.min(profAt(S.s) * 0.995 * (1 - 0.34 * S.off), vEq);\n'
        '      aAuto = clamp((vT - S.v) / 0.42,\n'
        '        -SPEC.decelMax * WX.brake, SPEC.accMax * WX.power);\n'
        '      if (aAuto > 0) aAuto = Math.min(aAuto,\n'
        '        Math.min(SPEC.accMax, SPEC.powerW / (SPEC.massKg * Math.max(S.v, 6))) * WX.power);',
        label + ': auto weather')

    # -- 4c · the physical boundary must be AT the visible guardrail --------
    text = literal1(
        text,
        '    const LIM = Math.min(Math.max(PATH.halfW + 1.2, barLat - 1.15), PATH.halfW + 5.0);',
        '    /* LAB-WORLD: the old hw+5.0 cap stopped the car 4~5 m SHORT of\n'
        '       the visible guardrail on outer corners (barLat up to hw+9.6).\n'
        '       That gap IS the invisible wall the user could feel. */\n'
        '    const LIM = Math.min(Math.max(PATH.halfW + 1.2, barLat - 1.15), PATH.halfW + 9.6);',
        label + ': barrier limit')
    text = literal1(
        text,
        '    const hardBar = barLat - 1.15 <= PATH.halfW + 5.0;',
        '    const hardBar = barLat <= PATH.halfW + 9.0;',
        label + ': hard barrier')

    # -- 5 · wall impact becomes a real impulse + cumulative damage ---------
    text = literal1(
        text,
        '        if (S.hitT <= 0) {\n'
        '          const impact = Math.abs(S.v * Math.sin(psi));\n'
        '          if (impact > 2.2) {\n'
        '            S.hitT = 0.42;\n'
        '            S.hitMag = clamp(impact / 16, 0.25, 1);\n'
        '            S.popT = 1;\n'
        '            S.v *= 0.86;\n'
        '          }\n'
        '        }\n',
        '        /* LAB-WORLD: ONE impact per wall contact. The old 0.42 s\n'
        '           hitT timer re-fired while the car was still pinned to the\n'
        '           rail, farming damage every half second. */\n'
        '        if (!S.wallLatch) {\n'
        '          const impact = Math.abs(S.v * Math.sin(psi));\n'
        '          if (impact > 2.2) {\n'
        '            /* Momentum loss scales with the normal impact speed,\n'
        '               damage accumulates, suspension takes a hit. */\n'
        '            const hit = WORLD.onImpact(impact, S);\n'
        '            S.hitT = 0.42;\n'
        '            S.hitMag = hit.mag;\n'
        '            S.popT = 1;\n'
        '            WORLD.bump(0.55 * hit.mag);\n'
        '          }\n'
        '          S.wallLatch = 1;\n'
        '        }\n',
        label + ': impact')
    text = literal1(
        text, '        S.v *= (1 - 0.55 * dt);',
        '        /* Scrape only - WX.wallFric is ~0.22/s, not a second impact. */\n'
        '        S.v *= (1 - WX.wallFric * dt);',
        label + ': wall friction')
    text = literal1(
        text, '        S.v *= (1 - 0.16 * dt);',
        '        S.v *= (1 - 0.16 * WX.roll * dt);',
        label + ': offroad drag')
    text = literal1(
        text, '    if (S.hitT > 0) S.hitT -= dt;',
        '    /* LAB-WORLD: re-arm only after the car has genuinely left the rail. */\n'
        '    if (Math.abs(S.lat) < LIM - 0.45) S.wallLatch = 0;\n'
        '    if (S.hitT > 0) S.hitT -= dt;',
        label + ': wall latch reset')

    # -- 6 · suspension travel is visible on the body -----------------------
    text = literal1(
        text, '      carTilt.position.y = -load + rum;',
        '      carTilt.position.y = -load + rum + WORLD.getSusp() * 0.055;',
        label + ': suspension visual')

    # -- 7 · the 0-100 telemetry hook uses an ideal, dry, undamaged baseline
    text = literal1(
        text, '      const tySv = SIM.tyreT;\n      SIM.tyreT = 98;',
        '      const tySv = SIM.tyreT;\n'
        '      const tyCv = SIM.tyreCore, tyWv = SIM.tyreWarm;\n'
        '      WORLD.beginBaseline();\n'
        '      SIM.tyreT = 98; SIM.tyreCore = 98; SIM.tyreWarm = 0;',
        label + ': baseline enter')
    text = literal1(
        text, '      SIM.tyreT = tySv;\n      return out;',
        '      WORLD.endBaseline();\n'
        '      SIM.tyreT = tySv; SIM.tyreCore = tyCv; SIM.tyreWarm = tyWv;\n'
        '      return out;',
        label + ': baseline exit')
    text = literal1(
        text,
        '  window.__LAB_WARM = function () { SIM.tyreT = 98; return SIM.tyreT; };',
        '  /* LAB-TYRE v2: telemetry hook still needs an INSTANT working tyre,\n'
        '     but the user-facing warm-up is a gradual heat source. */\n'
        '  window.__LAB_WARM = function () {\n'
        '    SIM.tyreT = 98; SIM.tyreCore = 98; SIM.tyreWarm = 0;\n'
        '    return SIM.tyreT;\n'
        '  };',
        label + ': warm probe')

    # -- 8 · structured probe for the regression suite ----------------------
    text = literal1(
        text, '      spin: SIM.spin };',
        '      spin: SIM.spin, world: WORLD.probe() };',
        label + ': probe')

    # -- 9 · lifecycle -------------------------------------------------------
    text = literal1(
        text, '    renderer.toneMappingExposure = 0.99;',
        '    renderer.toneMappingExposure = 0.99;\n'
        '    /* LAB-WORLD: capture the clear-weather baseline AFTER fog/exposure\n'
        '       are set, then let the world layer drive them. */\n'
        '    WORLD.attach({ THREE: T, scene: scene, world: world, sky: sky,\n'
        '      sun: sun, MAT: MAT, camera: camera, renderer: renderer,\n'
        '      carFX: carFX, carRoot: carRoot });',
        label + ': attach')
    text = literal1(
        text, '  function exit() {\n    active = false;',
        '  function exit() {\n    active = false;\n    WORLD.detach();',
        label + ': detach')
    text = literal1(
        text, '    drawSpeedLines(fdt, SIM.v);\n',
        '    drawSpeedLines(fdt, SIM.v);\n'
        '    WORLD.render(fdt, SIM);   /* rain / atmosphere / HUD / flash */\n',
        label + ': render')

    # -- 10 · UI: chip, hotkeys, and the damage-card repair click ------------
    text = literal1(
        text,
        "        else if (b.dataset.act === 'layout') { switchLayout(); }",
        "        else if (b.dataset.act === 'layout') { switchLayout(); }\n"
        "        else if (b.dataset.act === 'weather') { WORLD.cycle(); }",
        label + ': weather chip dispatch')
    text = literal1(
        text,
        "      if (code === 'KeyR' && on) { takeAuto(); return true; }",
        "      if (code === 'KeyR' && on) { takeAuto(); return true; }\n"
        "      if (code === 'KeyB' && on) { WORLD.cycle(); return true; }\n"
        "      if (code === 'KeyP' && on) { WORLD.repair(); return true; }",
        label + ': hotkeys')
    return text


def patch_oval(text):
    """LAB-OVAL v1: a genuine large-radius, continuously BANKED ring.

    The existing `speed` layout is two straights plus two turns. The user
    asked for a circular bowl track for lap-time testing. A circle has
    constant curvature, so ONE fixed lateral slope banks the whole lap
    without twisting the ribbon; stripGeo / barGeo / car pose share bankY().
    """
    label = 'track.js/oval'

    # 1 · three-way layout, shared long-track helpers, ring waypoints -------
    text = literal1(
        text,
        "  const LAYOUT = new URLSearchParams(location.search).get('layout') === 'speed'\n"
        "    ? 'speed' : 'gp';\n"
        "  const BANK = LAYOUT === 'speed' ? 1.30 : 1.0;",
        '''  const LAYOUT = (function () {
    const q = new URLSearchParams(location.search).get('layout');
    return q === 'oval' ? 'oval' : (q === 'speed' ? 'speed' : 'gp');
  })();
  /* Both non-GP layouts are long/sparse and need the long view distance. */
  const IS_LONG = LAYOUT !== 'gp';
  const LAYOUT_SUFFIX = LAYOUT === 'gp' ? '' : '.' + LAYOUT;
  /* LAB-OVAL v1 · Nardo / Ehra-Lessien style ring: R = 1500 m, ~9.42 km lap,
     9 deg continuous banking. At 320 km/h the lateral demand is ~0.54 g,
     well inside the tyre limit, so the lap is flat-out and lap times mean
     something. Bank also raises the effective grip via BANK below. */
  const OVAL_R = 1500, OVAL_BANK_DEG = 9;
  const BANK_SLOPE = LAYOUT === 'oval' ? Math.tan(OVAL_BANK_DEG * Math.PI / 180) : 0;
  const BANK_ROLL = LAYOUT === 'oval' ? Math.atan(BANK_SLOPE) : 0;
  const BANK = LAYOUT === 'oval' ? 1.55 : (LAYOUT === 'speed' ? 1.30 : 1.0);
  const WP_OVAL = (function () {
    const p = [], n = 64;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * i / n;
      p.push([OVAL_R * Math.cos(a), OVAL_R * Math.sin(a)]);
    }
    return p;
  })();
  const OVAL_CORNER_NAMES = ['环形倾斜弯 · 全程'];
  /* Circle curvature never changes sign, so one fixed slope banks the lap. */
  function bankY(lat) { return lat * BANK_SLOPE; }''',
        label + ': layout consts')

    text = literal1(
        text, "  const WP = LAYOUT === 'speed' ? WP_SPEED : WP_GP;",
        "  const WP = LAYOUT === 'oval' ? WP_OVAL :\n"
        "    (LAYOUT === 'speed' ? WP_SPEED : WP_GP);",
        label + ': wp select')
    text = literal1(
        text, "    const lim = LAYOUT === 'speed' ? 1 / 900 : 1 / 155;",
        "    const lim = LAYOUT === 'oval' ? 1 / 2500 :\n"
        "      (LAYOUT === 'speed' ? 1 / 900 : 1 / 155);",
        label + ': corner threshold')
    text = literal1(
        text,
        "      const names = LAYOUT === 'speed' ? SPEED_CORNER_NAMES : CORNER_NAMES;",
        "      const names = LAYOUT === 'oval' ? OVAL_CORNER_NAMES :\n"
        "        (LAYOUT === 'speed' ? SPEED_CORNER_NAMES : CORNER_NAMES);",
        label + ': corner names')

    # 2 · lap records must be separate per layout ---------------------------
    text = literal1(
        text,
        "  let BEST_KEY = 'f458.lap.v1' + (LAYOUT === 'speed' ? '.speed' : '');",
        "  let BEST_KEY = 'f458.lap.v1' + LAYOUT_SUFFIX;",
        label + ': best key init')
    text = literal1(
        text, "      + (LAYOUT === 'speed' ? '.speed' : '');",
        "      + LAYOUT_SUFFIX;", label + ': best key per car')

    # 3 · HUD labels and the dock switch become three-state ------------------
    text = literal1(
        text,
        "    if (DOM.tCirc) DOM.tCirc.textContent =\n"
        "      (LAYOUT === 'speed' ? 'SPEED BOWL · ' : 'CIRCUIT · ') +\n"
        "      (PATH.len / 1000).toFixed(2) + ' km';\n"
        "    if (DOM.tLayout) DOM.tLayout.textContent =\n"
        "      LAYOUT === 'speed' ? '赛道 极速环道' : '赛道 GP';",
        "    if (DOM.tCirc) DOM.tCirc.textContent =\n"
        "      (LAYOUT === 'oval' ? 'BANKED RING · ' :\n"
        "        LAYOUT === 'speed' ? 'SPEED BOWL · ' : 'CIRCUIT · ') +\n"
        "      (PATH.len / 1000).toFixed(2) + ' km';\n"
        "    if (DOM.tLayout) DOM.tLayout.textContent =\n"
        "      LAYOUT === 'oval' ? '赛道 环形倾斜' :\n"
        "        (LAYOUT === 'speed' ? '赛道 极速环道' : '赛道 GP');",
        label + ': HUD label')
    text = literal1(
        text, "    q.set('layout', LAYOUT === 'speed' ? 'gp' : 'speed');",
        "    /* three-state cycle: GP -> speed bowl -> banked ring -> GP */\n"
        "    q.set('layout', LAYOUT === 'gp' ? 'speed' :\n"
        "      (LAYOUT === 'oval' ? 'gp' : 'oval'));",
        label + ': switch cycle')

    # 4 · every REMAINING speed-only check is really a "long track" check ---
    n = text.count("LAYOUT === 'speed'")
    must(n >= 6, label + ': expected long-track checks, got %d' % n)
    text = text.replace("LAYOUT === 'speed'", "IS_LONG")

    # 5 · bank the road ribbons, barriers, posts and the car ----------------
    text = literal1(
        text,
        "      pos.push(p.x + sd.x * latA, yA, p.z + sd.z * latA);\n"
        "      pos.push(p.x + sd.x * latB, yB, p.z + sd.z * latB);",
        "      /* LAB-OVAL: bowl banking applied to EVERY ribbon (road, kerb,\n"
        "         white lines, gravel, check line) so nothing floats or cuts. */\n"
        "      pos.push(p.x + sd.x * latA, yA + bankY(latA), p.z + sd.z * latA);\n"
        "      pos.push(p.x + sd.x * latB, yB + bankY(latB), p.z + sd.z * latB);",
        label + ': ribbon banking')
    text = literal1(
        text,
        "        const y0 = typeof yA === 'function' ? yA(i) : yA;\n"
        "        const y1 = typeof yB === 'function' ? yB(i) : yB;\n"
        "        const l0 = sgn * (lat[i] + (typeof oA === 'function' ? oA(i) : oA));\n"
        "        const l1 = sgn * (lat[i] + (typeof oB === 'function' ? oB(i) : oB));\n"
        "        pos.push(p.x + sd.x * l0, y0, p.z + sd.z * l0);\n"
        "        pos.push(p.x + sd.x * l1, y1, p.z + sd.z * l1);",
        "        const l0 = sgn * (lat[i] + (typeof oA === 'function' ? oA(i) : oA));\n"
        "        const l1 = sgn * (lat[i] + (typeof oB === 'function' ? oB(i) : oB));\n"
        "        /* LAB-OVAL: barriers follow the same bank as the road. */\n"
        "        const y0 = (typeof yA === 'function' ? yA(i) : yA) + bankY(l0);\n"
        "        const y1 = (typeof yB === 'function' ? yB(i) : yB) + bankY(l1);\n"
        "        pos.push(p.x + sd.x * l0, y0, p.z + sd.z * l0);\n"
        "        pos.push(p.x + sd.x * l1, y1, p.z + sd.z * l1);",
        label + ': barrier banking')
    text = literal1(
        text,
        "    carRoot.position.set(A.p.x + A.side.x * lat, 0, A.p.z + A.side.z * lat);\n"
        "    carRoot.rotation.set(0, P.yaw + P.slip, 0, 'YXZ');",
        "    carRoot.position.set(A.p.x + A.side.x * lat, bankY(lat),\n"
        "      A.p.z + A.side.z * lat);\n"
        "    carRoot.rotation.set(0, P.yaw + P.slip, BANK_ROLL, 'YXZ');",
        label + ': car pose banking')
    text = literal1(
        text,
        "        dummy.position.set(px + sx * sgn * postLat, 0.53,\n"
        "                           pz + sz * sgn * postLat);",
        "        dummy.position.set(px + sx * sgn * postLat,\n"
        "                           0.53 + bankY(sgn * postLat),\n"
        "                           pz + sz * sgn * postLat);",
        label + ': post banking')
    text = literal1(
        text,
        "        dummy.position.set(px + sx * sgn * (half - 0.65), 0.012,\n"
        "                           pz + sz * sgn * (half - 0.65));",
        "        dummy.position.set(px + sx * sgn * (half - 0.65),\n"
        "                           0.012 + bankY(sgn * (half - 0.65)),\n"
        "                           pz + sz * sgn * (half - 0.65));",
        label + ': mark banking')

    # 6 · probe for the regression suite ------------------------------------
    text = literal1(
        text, "      spin: SIM.spin, world: WORLD.probe() };",
        "      spin: SIM.spin, world: WORLD.probe(),\n"
        "      bankDeg: OVAL_BANK_DEG, bankSlope: BANK_SLOPE,\n"
        "      ovalR: OVAL_R, vEq: SIM.vEq || 0,\n"
        "      lap: SIM.lap, best: SIM.best,\n"
        "      tyreEff: SIM.tyreEff || 0, tyreWarm: SIM.tyreWarm || 0 };",
        label + ': oval probe')
    return text


def patch_audio(text):
    must(MARK_AUDIO not in text, 'audio.js: already patched')
    return literal1(
        text,
        '    const load = Math.max(0, Math.min(1, st.thr || 0));',
        '    /* ' + MARK_AUDIO + ': the acceleration surge opens intake/exhaust too,\n'
        '       so a hard pull is audible as well as visible. */\n'
        '    const boost = Math.max(0, Math.min(1, st.boost || 0));\n'
        '    const load = Math.max(0, Math.min(1, (st.thr || 0) * 0.82 + boost * 0.38));',
        'audio.js: load')


# ------------------------------------------------------------------ LAB-V3
# Additive v3 patches. Generated from a diff of the v1 baseline against the
# shipping files, then replayed in memory before anything is written. This
# guarantees `python app/tools/patch.py` from the pristine app/.backup
# originals reproduces every shipping file byte-for-byte, while a normal
# re-run stays idempotent (all four files still carry their v1 markers).
MARK_V3 = 'LAB-V3 v1'


def _v3_apply(text, pairs, label):
    for old, new in pairs:
        text = literal1(text, old, new, label + ': ' + old.strip()[:44])
    return text


def patch_track_v3(text):
    """LAB-V3 v1: 8 km speed straight, coupled geometry, berm + stand terrain."""
    pairs = [
        (
            r'''
  /* LAYOUT v1 · 极速环道：两条 4 km 直道 + 两端 R=800 m 高速倾斜弯，整圈约 13 km。
     直道曲率≈0，速度剖面直接给到厂方极速；大半径弯限速约 400 km/h，
     车几乎不必收油，适合做极速与暖胎测试。倾斜弯用 BANK 提高有效侧向抓地。 */
  const LAYOUT = (function () {
''',
            r'''
  /* LAYOUT v1 · 极速环道：两条 8 km 直道 + 两端 R=800 m 高速倾斜弯，整圈约 21 km。
     直道曲率≈0，速度剖面直接给到厂方极速；大半径弯限速约 400 km/h，
     车几乎不必收油，适合做极速与暖胎测试。倾斜弯用 BANK 提高有效侧向抓地。
     LAB-V3 v1: 4 km -> 8 km，给 445 km/h 的车留出跑到 vEq 的距离。 */
  const LAYOUT = (function () {
''',
        ),
        (
            '  function bankY(lat) { return lat * BANK_SLOPE; }\n  const SPEED_STRAIGHT = 4000, SPEED_R = 800;\n  const WP_SPEED = (function () {\n',
            '  function bankY(lat) { return lat * BANK_SLOPE; }\n  const SPEED_STRAIGHT = 8000, SPEED_R = 800;\n  const WP_SPEED = (function () {\n',
        ),
        (
            r'''  function buildPath() {
    /* LAYOUT v1: a 13 km centreline needs more samples; scenery is
       thinned so the longer lap costs no extra draw calls. */
    if (IS_LONG) PATH.N = 3600;
    PATH.deco = IS_LONG ? 1.8 : 1;
''',
            r'''  function buildPath() {
    /* LAB-V3 v1: 21 km needs proportionally more samples so the spacing
       stays at ~3.6 m (the old 13 km lap used 3600). 5800 is 1.61x, not a
       doubling - tangents/curvature stay accurate without inflating the
       per-frame arrays. deco stays 1.8: speedRefs is one draw call and its
       instance capacity is derived from PATH.len, so nothing can overflow. */
    if (IS_LONG) PATH.N = 5800;
    PATH.deco = IS_LONG ? 1.8 : 1;
''',
        ),
        (
            r'''  function buildGround() {
    /* LAB-VISUAL v1: the oval reaches +/-2800 m. A 5200 m plane
       runs out of ground at both end turns - reads as an air wall. */
    const GS = IS_LONG ? 9000 : 5200;
    const geo = new T.PlaneGeometry(GS, GS, 96, 96);
''',
            r'''  function buildGround() {
    /* LAB-V3 v1: the 8 km speed bowl reaches x = H + R = 4800 m at the end
       turns, so GS/2 = 4500 was NOT enough - the car left the plane (air
       wall). 14000 gives +/-7000 m. Still a 96x96 grid: zero extra tris. */
    const GS = IS_LONG ? 14000 : 5200;
    const geo = new T.PlaneGeometry(GS, GS, 96, 96);
''',
        ),
        (
            '\n  function buildBarriers() {\n',
            r'''
  /* ============================================================
     LAB-V3 v1 · 看台弧长表 + 护栏外侧起伏地形
     ------------------------------------------------------------
     路面高度基准（stripGeo 的 y=0）在这里完全不动：所有新增几何都在
     BAR_LAT（护栏线）之外，最低 y=0.02，只补 bankY(lat) 的倾斜量。
     ============================================================ */
  /* 位置由 buildWorld() 按当前赛道长度重算：GP / oval 用历史位置，
     极速环道按 0% / 45% / 78% 重新分布。草木避让读这张表，自动跟随。 */
  let STAND_S = [158, 300, 2390];
  function standNear(s, pad) {
    for (let i = 0; i < STAND_S.length; i++) {
      if (Math.abs(s - STAND_S[i]) < (pad || 52)) return true;
    }
    return false;
  }

  /* LAB-V3 v1: deterministic wave shared by the original berm ribbon and
     the new outer terrain, so they agree exactly along BAR_LAT (no crack). */
  function bermWave(x, z) {
    return Math.sin(x * 0.013 + z * 0.021) * 0.34
      + Math.sin(x * 0.041 - z * 0.033) * 0.16
      + Math.sin(x * 0.097 + z * 0.071) * 0.06;
  }

  /* 顶点位移 + 法线重算：给原有草坡/林缘土堤本身加真实起伏。零新增几何、
     零新增 draw call、零新增内存。barGeo 每个采样点 push 两个顶点，
     偶数是坡脚（贴地，只给 10% 起伏），奇数是坡顶（完整起伏）。 */
  function displaceBerm(g, amp) {
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), z = pa.getZ(i);
      const t = (i % 2 === 1) ? 1 : 0.10;
      pa.setY(i, pa.getY(i) + bermWave(x, z) * amp * t);
    }
    pa.needsUpdate = true;
    g.computeVertexNormals();
  }

  /* 两块低面数起伏草地共用的材质。必须 clone 纹理：buildGround() 把
     TEX.grass.repeat 设成 GS/10（1400），直接复用会把本网格的 UV 放大
     1400 倍，变成一片白噪。DoubleSide 因为左右侧条带绕序相反。 */
  let MAT_BERM_TERRAIN = null;
  function bermTerrainMaterial() {
    if (MAT_BERM_TERRAIN) return MAT_BERM_TERRAIN;
    const tex = TEX.grass.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, 1);
    MAT_BERM_TERRAIN = new T.MeshStandardMaterial({
      map: tex, color: 0x93a173, roughness: 1, metalness: 0,
      vertexColors: true, side: T.DoubleSide,
    });
    return MAT_BERM_TERRAIN;
  }

  /* 路缘外侧草坡缓冲区：bank / forest 段从护栏线继续向外延伸 20 m，
     横向 4 段、纵向约 7 m 采样，顶点位移 + computeVertexNormals。
     所有段拼进一个 BufferGeometry，整条赛道只多 1 个 draw call。 */
  function buildBermTerrain() {
    const N = PATH.N, ds = PATH.len / N;
    const stepI = Math.max(1, Math.round(7 / ds));
    const LANES = 4, OUT = 20;
    const pos = [], uv = [], cols = [], idx = [];
    let base = 0;
    [1, -1].forEach(sgn => {
      /* bank 段土堤顶 0.95 m，forest 段 1.75 m：从各自坡顶接出去，
         否则接缝处会出现一米高的台阶。 */
      [{ type: 'bank', top: 0.95, amp: 0.55 },
       { type: 'forest', top: 1.75, amp: 0.85 }].forEach(gr => {
        rangesOf(gr.type, sgn).forEach(rg => {
          const i0 = rg[0], cnt = rg[1];
          if (cnt < 2) return;
          const cn = Math.max(2, Math.ceil(cnt / stepI));
          const start = base;
          for (let c = 0; c <= cn; c++) {
            const i = (i0 + Math.min(cnt, c * stepI)) % N;
            const p = PATH.pts[i], sd = PATH.side[i];
            const edge = BAR_LAT[sgn][i], sArc = PATH.cum[i];
            for (let l = 0; l <= LANES; l++) {
              const u = l / LANES;
              const lat = sgn * (edge + OUT * u);
              /* 确定性多频起伏：沿程低频为主，越往外幅度越大；
                 u=0 处严格为 0，保证与土堤坡顶无缝衔接。 */
              const w = Math.sin(sArc * 0.021 + i * 0.013) * 0.34
                + Math.sin(sArc * 0.067 + l * 1.7) * 0.17
                + Math.sin(sArc * 0.163 + l * 2.9 + sgn) * 0.07;
              /* u=0 必须等于土堤坡顶：共享 bermWave + 同一世界坐标，
                 否则新旧两块草地之间会出现一道随波形起伏的裂缝。 */
              const lat0 = sgn * edge;
              const wx0 = p.x + sd.x * lat0, wz0 = p.z + sd.z * lat0;
              const edgeY = gr.top + bermWave(wx0, wz0) * gr.amp;
              const y = edgeY + u * 0.35 + w * u * 0.9;
              pos.push(p.x + sd.x * lat, y + bankY(lat), p.z + sd.z * lat);
              uv.push(sArc / 9, u * 2.4);
              const shade = clamp(0.82 + w * 0.30 + u * 0.10, 0.55, 1.15);
              cols.push(shade * 0.97, shade, shade * 0.84);
            }
          }
          const stride = LANES + 1;
          for (let c = 0; c < cn; c++) {
            for (let l = 0; l < LANES; l++) {
              const a = start + c * stride + l;
              idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
            }
          }
          base += (cn + 1) * stride;
        });
      });
    });
    if (!pos.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new T.Mesh(g, bermTerrainMaterial());
    m.receiveShadow = true;
    m.userData.labV3Tris = idx.length / 3;   /* LAB-V3 v1: exact perf cost */
    world.add(m);
  }

  /* 看台背面：竖向分格肋条 + 外伸支撑柱 + 一条带起伏的草坡基座。
     低机位追车时不再是一整块纯色混凝土板。每座看台只多 3 个 Mesh，
     其中 2 个是 InstancedMesh，不产生成千上万个独立物体。 */
  function addStandBacking(g, len, topY, backZ) {
    const zB = backZ - 0.55, wallH = topY + 1.4;
    const nRib = Math.max(2, Math.round(len / 5.5));
    const nCol = Math.max(2, Math.round(len / 11));
    const ribs = new T.InstancedMesh(
      new T.BoxGeometry(0.30, wallH, 0.30), MAT.metal, nRib);
    const colMesh = new T.InstancedMesh(
      new T.BoxGeometry(0.52, topY + 2.3, 0.52), MAT.concrete, nCol);
    const d = new T.Object3D();
    for (let i = 0; i < nRib; i++) {
      d.position.set(-len / 2 + (i + 0.5) * len / nRib, wallH / 2, zB - 0.20);
      d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
      d.updateMatrix(); ribs.setMatrixAt(i, d.matrix);
    }
    for (let i = 0; i < nCol; i++) {
      d.position.set(-len / 2 + (i + 0.5) * len / nCol,
        (topY + 2.3) / 2, zB - 2.3);
      d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
      d.updateMatrix(); colMesh.setMatrixAt(i, d.matrix);
    }
    ribs.instanceMatrix.needsUpdate = true;
    colMesh.instanceMatrix.needsUpdate = true;
    ribs.userData.labV3Tris = nRib * 12;      /* LAB-V3 v1: exact perf cost */
    colMesh.userData.labV3Tris = nCol * 12;
    ribs.castShadow = colMesh.castShadow = false;
    ribs.receiveShadow = colMesh.receiveShadow = true;
    g.add(ribs); g.add(colMesh);

    /* 局部 -z 是背离赛道方向；从背墙脚下向外 11 m 的起伏草坡 */
    const LANES = 3, SEGS = Math.max(2, Math.round(len / 3.5));
    const pos = [], uv = [], cols = [], idx = [];
    for (let c = 0; c <= SEGS; c++) {
      const x = -len / 2 + c * len / SEGS;
      for (let l = 0; l <= LANES; l++) {
        const u = l / LANES;
        const w = Math.sin(x * 0.19 + l * 1.3) * 0.16
          + Math.sin(x * 0.51 + l * 2.1) * 0.07;
        pos.push(x, 0.02 + u * 0.85 + w * u, zB - u * 11);
        uv.push(x / 8, u * 1.6);
        const shade = clamp(0.86 + w * 0.4 + u * 0.12, 0.60, 1.20);
        cols.push(shade * 0.97, shade, shade * 0.84);
      }
    }
    const stride = LANES + 1;
    for (let c = 0; c < SEGS; c++) {
      for (let l = 0; l < LANES; l++) {
        const a = c * stride + l;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    const bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    bg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    bg.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    bg.setIndex(idx);
    bg.computeVertexNormals();
    const bm = new T.Mesh(bg, bermTerrainMaterial());
    bm.receiveShadow = true;
    bm.userData.labV3Tris = idx.length / 3;   /* LAB-V3 v1: exact perf cost */
    g.add(bm);
  }

  function buildBarriers() {
''',
        ),
        (
            '          i => (PATH.halfW + 0.9) - BAR_LAT[sgn][i], 0);\n        const m = new T.Mesh(g, MAT.berm);\n',
            r'''          i => (PATH.halfW + 0.9) - BAR_LAT[sgn][i], 0);
        displaceBerm(g, 0.55);   /* LAB-V3 v1: real relief + normals */
        const m = new T.Mesh(g, MAT.berm);
''',
        ),
        (
            '          i => (PATH.halfW + 1.1) - BAR_LAT[sgn][i], 0);\n        const m = new T.Mesh(g, MAT.berm);\n',
            r'''          i => (PATH.halfW + 1.1) - BAR_LAT[sgn][i], 0);
        displaceBerm(g, 0.85);   /* LAB-V3 v1: real relief + normals */
        const m = new T.Mesh(g, MAT.berm);
''',
        ),
        (
            '    box(0.42, topY, Math.abs(zA - zB), MAT.concrete, len / 2, topY / 2, (zA + zB) / 2, g);\n    placeFacing(g, s, lat, true);\n',
            r'''    box(0.42, topY, Math.abs(zA - zB), MAT.concrete, len / 2, topY / 2, (zA + zB) / 2, g);
    addStandBacking(g, len, topY, backZ);   /* LAB-V3 v1 */
    placeFacing(g, s, lat, true);
''',
        ),
        (
            '  function buildSpeedRefs() {\n    const stepM = IS_LONG ? 26 : 36;\n',
            r'''  function buildSpeedRefs() {
    /* LAB-V3 v1: count is derived from PATH.len and both InstancedMeshes
       are allocated with count*2, so a longer lap cannot overflow them. */
    const stepM = IS_LONG ? 26 : 36;
''',
        ),
        (
            r'''    }
    /* LAB-VISUAL v1: these rings are centred on the origin. On the
       13 km oval the car used to drive straight THROUGH them. */
    const HS = IS_LONG ? 3.0 : 1.0;
    PATH.hillScale = HS;
''',
            r'''    }
    /* LAB-V3 v1: every ring must sit OUTSIDE the furthest point of the
       layout. The 8 km speed bowl reaches REACH = H + R = 4800 m; HS=3.0
       put the innermost ring at 1520*3 = 4560 m, i.e. INSIDE the track —
       the car drove straight through a mountain silhouette. Derived from
       the layout, so changing SPEED_STRAIGHT never needs a manual HS edit.
       GP stays at 1.0, oval stays at the historic 3.0. */
    const REACH = LAYOUT === 'oval' ? OVAL_R :
      (IS_LONG ? SPEED_STRAIGHT / 2 + SPEED_R : 1038);
    const HS = IS_LONG ? Math.max(3.0, (REACH + 1500) / 1520) : 1.0;
    PATH.hillScale = HS;
''',
        ),
        (
            r'''      const sgn = Math.random() < 0.5 ? -1 : 1;
      if (sgn > 0 && (Math.abs(ss - 158) < 52 || Math.abs(ss - 300) < 44 || Math.abs(ss - 2390) < 38)) continue;
      const lat = sgn * (31 + Math.pow(Math.random(), 1.3) * 28);
''',
            r'''      const sgn = Math.random() < 0.5 ? -1 : 1;
      if (sgn > 0 && standNear(ss, 52)) continue;   /* LAB-V3 v1 */
      const lat = sgn * (31 + Math.pow(Math.random(), 1.3) * 28);
''',
        ),
        (
            r'''      /* 看台 / 维修区脚下不长草 */
      if (sgn > 0 && (Math.abs(ss - 158) < 48 || Math.abs(ss - 300) < 40 || Math.abs(ss - 2390) < 34)) continue;
      const x = a.p.x + a.side.x * lat + (Math.random() - 0.5) * 5;
''',
            r'''      /* 看台 / 维修区脚下不长草 */
      if (sgn > 0 && standNear(ss, 48)) continue;   /* LAB-V3 v1 */
      const x = a.p.x + a.side.x * lat + (Math.random() - 0.5) * 5;
''',
        ),
        (
            '    buildSegments();\n    buildSky();\n',
            r'''    buildSegments();
    /* LAB-V3 v1: PATH.len is known only after buildPath(); recompute the
       stand spacing here, before any scenery is placed. */
    STAND_S = LAYOUT === 'speed'
      ? [158, PATH.len * 0.45, PATH.len * 0.78]
      : [158, 300, 2390];
    buildSky();
''',
        ),
        (
            r'''    buildPit();
    buildGrandstand(158, PATH.halfW + 15.5, 78, 5);
    buildGrandstand(300, PATH.halfW + 15.5, 64, 4);
    buildGrandstand(2390, PATH.halfW + 14.5, 52, 4);
    buildMasts();
''',
            r'''    buildPit();
    /* LAB-V3 v1: the three stand arc-lengths were hard-coded for a 13 km
       lap, so ALL of them sat in the first 2.4 km. Redistribute them over
       the 21 km bowl (0% / 45% / 78%) instead of ADDING stands: the user
       is performance-sensitive and each stand costs ~25 draw calls.
       GP / oval keep the historic positions, so the banked ring never
       sinks a stand into its 9 deg banked surface. */
    STAND_S.forEach(function (s, i) {
      const big = i === 0;
      buildGrandstand(s, PATH.halfW + (i === 2 ? 14.5 : 15.5),
        big ? 78 : (i === 1 ? 64 : (i === 2 ? 52 : 62)), big ? 5 : 4);
    });
    buildMasts();
''',
        ),
        (
            '    buildHills();\n\n',
            '    buildHills();\n    buildBermTerrain();   /* LAB-V3 v1: real relief outside the guardrail */\n\n',
        ),
        (
            r'''  window.__LAB_TRACK = function () {
    let refs = 0;
    if (world) world.traverse(function (o) {
      if (o.isInstancedMesh && o.name === 'speedRef') refs += o.count;
    });
''',
            r'''  window.__LAB_TRACK = function () {
    let refs = 0, v3Tris = 0, v3Meshes = 0;
    if (world) world.traverse(function (o) {
      if (o.isInstancedMesh && o.name === 'speedRef') refs += o.count;
      /* LAB-V3 v1: exact cost of the new terrain, for the perf audit. */
      if (o.userData && o.userData.labV3Tris) {
        v3Tris += o.userData.labV3Tris;
        v3Meshes++;
      }
    });
''',
        ),
        (
            '      lap: SIM.lap, best: SIM.best,\n      tyreEff: SIM.tyreEff || 0, tyreWarm: SIM.tyreWarm || 0 };\n  };\n',
            r'''      lap: SIM.lap, best: SIM.best,
      tyreEff: SIM.tyreEff || 0, tyreWarm: SIM.tyreWarm || 0,
      engine: SPEC.engine || 'v8',
      v3Tris: v3Tris, v3Meshes: v3Meshes };   /* LAB-V3 v1 */
  };
''',
        ),
        (
            r'''    scene.fog = new T.Fog(new T.Color(0xdcae88).convertSRGBToLinear(),
      IS_LONG ? 900 : 520, IS_LONG ? 9000 : 3600);
    renderer.toneMappingExposure = 0.99;
''',
            r'''    scene.fog = new T.Fog(new T.Color(0xdcae88).convertSRGBToLinear(),
      IS_LONG ? 900 : 520, IS_LONG ? 13000 : 3600);
    renderer.toneMappingExposure = 0.99;
''',
        ),
        (
            '    camera.near = 0.12;\n    camera.far = IS_LONG ? 9000 : 3600;\n    camera.updateProjectionMatrix();\n',
            '    camera.near = 0.12;\n    camera.far = IS_LONG ? 13000 : 3600;\n    camera.updateProjectionMatrix();\n',
        ),
        (
            '          boost: accelBoost,\n        });\n',
            '          boost: accelBoost,\n          engine: SPEC.engine,   /* LAB-AUDIO-ENGINE v1 */\n        });\n',
        ),
    ]
    return _v3_apply(text, pairs, 'track.js/v3')

def patch_app_v3(text):
    """LAB-V3 v1: Tourbillon is a V16; hand the engine id to the track spec."""
    pairs = [
        (
            "      rRear: 0.360, rFront: 0.345, redline: 9000, idle: 900,\n      engine: 'v12', drive: 'awd',\n      tyreF: '285/30 R20', tyreR: '355/25 R21',\n",
            r'''      rRear: 0.360, rFront: 0.345, redline: 9000, idle: 900,
      engine: 'v16', drive: 'awd',   /* LAB-AUDIO-ENGINE v1: 8.3 L V16 自吸 */
      tyreF: '285/30 R20', tyreR: '355/25 R21',
''',
        ),
        (
            '      wb: c.WB, len: c.L, hgt: c.H, vmaxKmh: c.vmaxKmh,\n    };\n',
            "      wb: c.WB, len: c.L, hgt: c.H, vmaxKmh: c.vmaxKmh,\n      engine: c.engine || 'v8',   /* LAB-AUDIO-ENGINE v1 */\n    };\n",
        ),
    ]
    return _v3_apply(text, pairs, 'app.js/v3')

def patch_audio_v3(text):
    """LAB-V3 v1: per-engine timbre table; every AudioParam stays setTargetAtTime."""
    pairs = [
        (
            r'''/* ============================================================
   ENGINE AUDIO · 程序化 V8 声浪（Web Audio，零音频文件）
   ------------------------------------------------------------
''',
            r'''/* ============================================================
   ENGINE AUDIO · 程序化发动机声浪（Web Audio，零音频文件）
   ------------------------------------------------------------
''',
        ),
        (
            '   本文件把它做成四层：\n     ① 点火阶次   sawtooth 基频 = rpm/60 × 4（V8 每转 4 次点火）\n                   叠 0.5/1/2/3 阶，模拟排气脉冲的谐波堆\n     ② 缸体噪声   白噪 + 带通，随负载移动中心频率（进气的"嘶"）\n',
            '   本文件把它做成四层：\n     ① 点火阶次   sawtooth 基频 = rpm/60 × 点火次数，叠 4 阶谐波堆\n     ② 缸体噪声   白噪 + 带通，随负载移动中心频率（进气的"嘶"）\n',
        ),
        (
            '   换挡瞬间断油 + 排气回火，是"有挡位"这件事最重要的听觉线索。\n   ============================================================ */\n(function () {\n  \'use strict\';\n\n',
            r'''   换挡瞬间断油 + 排气回火，是"有挡位"这件事最重要的听觉线索。

   LAB-AUDIO-ENGINE v1 · 按车型 engine 类型取音色：
     四冲程每转点火次数 = 缸数 / 2（V8→4 / V10→5 / V12→6 / V16→8 / W16→8）。
     之前写死 ×4，14 台车听起来是同一台 V8。现在用一张通用配方表，
     差异体现在点火次数、谐波比、各阶增益、低通截止、进气/排气混合。
     切车时只改变每帧 setTargetAtTime 的**目标值**，绝不 setValueAtTime，
     所以频率与增益都是连续过渡，不会爆音 / zipper noise。
   ============================================================ */
(function () {
  'use strict';

  /* 每份配方都必须是 4 阶（与 build() 里的振荡器数量一致）。
     ign    四冲程每转点火次数
     harm   每个振荡器相对点火基频的阶次比
     base   对应阶次的基准增益
     fCap   振荡器频率上限（V8 保持历史值 2400）
     lpK    低通截止"打开量"的系数（V12/V16 更亮更绵密）
     intakeK / intakeHz  进气嘶声的增益 / 中心频率系数
     turbo  涡轮高频气流声（W16 专属，随负载打开） */
  const ENGINE_PROFILES = {
    /* V8：粗粝、低频厚，偶次阶次堆出美式 V8 的"突突"感 */
    v8:  { ign: 4, harm: [0.5, 1, 2, 3],   base: [0.30, 0.40, 0.18, 0.07],
           fCap: 2400, lpK: 1.00, intakeK: 1.00, intakeHz: 1.00, turbo: 0.00 },
    /* V10：点火更密，二阶亮度略抬 */
    v10: { ign: 5, harm: [0.5, 1, 2, 3],   base: [0.26, 0.40, 0.22, 0.09],
           fCap: 2800, lpK: 1.06, intakeK: 1.05, intakeHz: 1.08, turbo: 0.00 },
    /* V12：阶次改为 1.5/2，绵密顺滑，基阶让位给中高频 */
    v12: { ign: 6, harm: [0.5, 1, 1.5, 2], base: [0.20, 0.38, 0.27, 0.13],
           fCap: 3000, lpK: 1.14, intakeK: 1.10, intakeHz: 1.15, turbo: 0.00 },
    /* V16：点火最密，高频最顺，几乎没有单缸脉冲的颗粒感 */
    v16: { ign: 8, harm: [0.5, 1, 1.5, 2], base: [0.16, 0.34, 0.29, 0.17],
           fCap: 3400, lpK: 1.20, intakeK: 1.16, intakeHz: 1.22, turbo: 0.00 },
    /* W16：四涡轮，高频气流"嘶"明显盖过排气脉冲 */
    w16: { ign: 8, harm: [0.5, 1, 2, 3],   base: [0.24, 0.36, 0.22, 0.10],
           fCap: 3200, lpK: 1.10, intakeK: 1.55, intakeHz: 1.45, turbo: 0.35 },
  };
  /* 兜底：未知名 / 未传 engine 时完全回到历史 V8 音色 */
  const DEFAULT_PROFILE = ENGINE_PROFILES.v8;

''',
        ),
        (
            '  let noiseBuf = null;\n  let oscs = [], gains = [], harm = [0.5, 1, 2, 3];\n  let blockGain = null, intakeGain = null, intakeBp = null;\n',
            "  let noiseBuf = null;\n  let oscs = [], gains = [];\n  let engineType = 'v8';\n  let blockGain = null, intakeGain = null, intakeBp = null;\n",
        ),
        (
            r'''
    for (let i = 0; i < harm.length; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 60 * harm[i];
      /* 每阶的增益是"配方"：基阶最厚，二阶给亮度，三阶只做边缘 */
      const g = ctx.createGain();
      g.gain.value = [0.30, 0.40, 0.18, 0.07][i];
      o.connect(g);
''',
            r'''
    /* 初始阶次取兜底配方；运行期每帧由 ENGINE_PROFILES 的目标值接管 */
    for (let i = 0; i < DEFAULT_PROFILE.harm.length; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 60 * DEFAULT_PROFILE.harm[i];
      /* 每阶的增益是"配方"：基阶最厚，二阶给亮度，三阶只做边缘 */
      const g = ctx.createGain();
      g.gain.value = DEFAULT_PROFILE.base[i];
      o.connect(g);
''',
        ),
        (
            '\n  /* 每帧调用（调用方已节流到 ~30 Hz）\n     st: { rpm, thr, brk, v, gear, slip, off, hit, paused, top } */\n  E.update = function (st) {\n',
            r'''
  /* LAB-AUDIO-ENGINE v1: 可选的"切车即指定"入口。只记录型号，
     任何 AudioParam 都不在这里改动 —— 平滑全部留给 update()。
     update() 带 st.engine 时以 st.engine 为准（track.js 走这条路）。 */
  E.setEngine = function (type) {
    engineType = (type && ENGINE_PROFILES[type]) ? type : 'v8';
    return engineType;
  };
  E.engine = function () { return engineType; };
  E.profile = function () { return ENGINE_PROFILES[engineType] || DEFAULT_PROFILE; };

  /* 每帧调用（调用方已节流到 ~30 Hz）
     st: { rpm, thr, brk, v, gear, slip, off, hit, paused, top, boost, engine } */
  E.update = function (st) {
''',
        ),
        (
            '\n    /* 转速 → 点火频率。V8 四冲程：每转 4 次点火 */\n    const rpm = Math.max(400, st.rpm || 900);\n    const fIgn = (rpm / 60) * 4;\n    const rpmN = Math.min(1, rpm / 9000);\n',
            r'''
    /* LAB-AUDIO-ENGINE v1: 按车型取配方。未知名 / 未传时回到历史 V8，
       所以旧调用方与所有既有回归完全不受影响。配方切换只是让下面的
       setTargetAtTime 目标值连续改变，不会有任何一帧的阶跃。 */
    const key = st.engine || engineType;
    const P = ENGINE_PROFILES[key] || DEFAULT_PROFILE;
    engineType = ENGINE_PROFILES[key] ? key : 'v8';

    /* 转速 → 点火频率。四冲程每转点火次数由配方给出 */
    const rpm = Math.max(400, st.rpm || 900);
    const fIgn = (rpm / 60) * P.ign;
    const rpmN = Math.min(1, rpm / 9000);
''',
        ),
        (
            r'''    for (let i = 0; i < oscs.length; i++) {
      const f = fIgn * harm[i];
      oscs[i].frequency.setTargetAtTime(Math.min(2400, f), t, TAU);
      /* 高转时高阶谐波衰减得更快，避免变成刺耳的蜂鸣 */
      const tilt = i === 0 ? 1 : Math.pow(rpmN, i * 0.55);
      const base = [0.30, 0.40, 0.18, 0.07][i];
      const gv = base * (0.55 + 0.45 * load) * (i >= 2 ? tilt : 1) * (cutT > 0 ? 0.25 : 1);
''',
            r'''    for (let i = 0; i < oscs.length; i++) {
      const f = fIgn * P.harm[i];
      oscs[i].frequency.setTargetAtTime(Math.min(P.fCap, f), t, TAU);
      /* 高转时高阶谐波衰减得更快，避免变成刺耳的蜂鸣 */
      const tilt = i === 0 ? 1 : Math.pow(rpmN, i * 0.55);
      const base = P.base[i];
      const gv = base * (0.55 + 0.45 * load) * (i >= 2 ? tilt : 1) * (cutT > 0 ? 0.25 : 1);
''',
        ),
        (
            r'''
    /* 低通截止：负载与转速共同打开，是"油门一踩声音变亮"的关键 */
    const cutHz = 420 + 3300 * load + 2000 * rpmN;
    lp.frequency.setTargetAtTime(Math.min(8200, cutHz), t, 0.05);
    lp.Q.setTargetAtTime(1.05 + 0.8 * load, t, 0.1);

    intakeBp.frequency.setTargetAtTime(680 + 2600 * load + 900 * rpmN, t, 0.06);
    intakeGain.gain.setTargetAtTime((0.012 + 0.085 * load) * off * (cutT > 0 ? 0.2 : 1), t, 0.05);

''',
            r'''
    /* 低通截止：负载与转速共同打开，是"油门一踩声音变亮"的关键。
       V8 的 lpK=1 与历史值逐字一致；V12/V16 打开得更多 → 更绵密顺滑。 */
    const cutHz = 420 + (3300 * load + 2000 * rpmN) * P.lpK;
    lp.frequency.setTargetAtTime(Math.min(8200, cutHz), t, 0.05);
    lp.Q.setTargetAtTime(1.05 + 0.8 * load, t, 0.1);

    /* 进气：涡轮车型额外的高频气流只随负载打开，音色与 V12/V16 拉开 */
    intakeBp.frequency.setTargetAtTime(
      680 + (2600 * load + 900 * rpmN) * P.intakeHz + P.turbo * 1400 * load,
      t, 0.06);
    intakeGain.gain.setTargetAtTime(
      (0.012 + 0.085 * load) * P.intakeK * off * (cutT > 0 ? 0.2 : 1), t, 0.05);

''',
        ),
        (
            r'''  E.ready = function () { return ready; };
  E.state = function () { return { ready: ready, running: running, muted: muted, vol: vol }; };
  E.ctx = function () { return ctx; };
''',
            r'''  E.ready = function () { return ready; };
  E.state = function () { return { ready: ready, running: running, muted: muted, vol: vol, engine: engineType }; };
  E.ctx = function () { return ctx; };
''',
        ),
    ]
    return _v3_apply(text, pairs, 'audio.js/v3')

def main():
    writes = {}
    notes = []

    for rel in APPS:
        src = read(rel)
        if MARK_APP in src:
            notes.append('SKIP (already patched) ' + rel)
            continue
        content = patch_app(src, rel, rel.startswith('ferrari'))
        if rel.startswith('ferrari'):
            content = patch_app_v3(content)
        writes[rel] = content
        notes.append('OK   ' + rel)

    for rel in HTMLS:
        src = read(rel)
        if MARK_HTML in src:
            notes.append('SKIP (already patched) ' + rel)
            continue
        writes[rel] = patch_html(src, rel, rel.startswith('ferrari'))
        notes.append('OK   ' + rel)

    tr = 'ferrari-f458/track.js'
    src = read(tr)
    if MARK_TRACK in src:
        notes.append('SKIP (already patched) ' + tr)
    else:
        writes[tr] = patch_track_v3(patch_track_full(src))
        notes.append('OK   ' + tr)

    au = 'ferrari-f458/audio.js'
    src = read(au)
    if MARK_AUDIO in src:
        notes.append('SKIP (already patched) ' + au)
    else:
        writes[au] = patch_audio_v3(patch_audio(src))
        notes.append('OK   ' + au)

    # All patches succeeded: back up originals once, then write atomically.
    BACKUP.mkdir(parents=True, exist_ok=True)
    for rel in writes:
        dst = BACKUP / rel.replace('/', '__')
        if not dst.exists():
            dst.write_text(read(rel), encoding='utf-8')
    for rel, content in writes.items():
        (ROOT / rel).write_text(content, encoding='utf-8')

    print('\n'.join(notes))
    print('\nPatched %d files; originals in %s' % (len(writes), BACKUP))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except PatchError as e:
        print('[PATCH FAILED] ' + str(e))
        sys.exit(1)
