/* ============================================================
   MAYBACH S 680 · 整车三维拆解工作台
   Three.js r155 / 全部几何与材质程序化生成 / 无外部资源
   ------------------------------------------------------------
   数据来源：梅赛德斯-奔驰中国官网、汽车之家 / 太平洋汽车 2026 款
   S 680 4MATIC 参数表、auto-data.net(Z223)、motoro.ch 型式认证。
   分总成质量为按整车 2350 kg 的工程分解估算。
   ============================================================ */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const ACCENT = 0xd8a96e;
  const TOTAL_MASS = 2350;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* 整车尺寸（米） */
  const CAR = {
    L: 5.470, W: 1.921, H: 1.510, WB: 3.396,
    TRACK_F: 1.655 / 2, TRACK_R: 1.683 / 2,
    WHEEL_R: 0.356, RIM_R: 0.254,
  };
  const ZF = CAR.L / 2 - 0.877;   // 前轴
  const ZR = -CAR.L / 2 + 1.196;  // 后轴

  let W = window.innerWidth, H = window.innerHeight;
  let renderer, scene, camera, clock, raycaster;
  const pointerNDC = new THREE.Vector2();
  const canvas = document.getElementById('c');

  const M = {};
  const textures = {};
  const modules = [];
  const partsById = new Map();
  const pickables = [];
  let engineModule = null;
  /* 装配状态下被车身壳体完全包住的总成：拆解时才显示 */
  const INNER = ['engine', 'drive', 'fsusp', 'rsusp', 'brake', 'cabin', 'rear', 'adas'];

  /* ============================================================
     01 · 总成数据
     ============================================================ */
  const PARTS = [
    {
      id: 'body', code: '01', name: '车身结构与外覆盖件', en: 'BODY STRUCTURE & PANELS',
      label: '车身结构', mass: 618, tag: '5470 × 1921 × 1510', labelOff: [96, -36],
      explode: [0, 1.30, 0], anchor: [0, 0.95, 0.6],
      specs: [
        ['车身形式', '4 门 4 座 · 长轴三厢 · 承载式'],
        ['长 × 宽 × 高', '5470 × 1921 × 1510 mm'],
        ['车宽（含后视镜）', '2109 mm'],
        ['轴距', '3396 mm'],
        ['轮距 前 / 后', '1655 / 1683 mm'],
        ['前悬 / 后悬', '877 / 1196 mm'],
        ['最小离地间隙', '130 mm（空气悬架可调）'],
        ['接近角 / 离去角', '14.7° / 15.4°'],
        ['最小转弯直径', '11.4 – 12.4 m'],
        ['整备 / 满载质量', '2350 / 2890 kg'],
        ['行李厢 / 油箱', '495 L / 76 L'],
        ['涂装', 'MANUFAKTUR 双色 · 分界线手工描绘'],
      ],
      note: '长轴车身把 B 柱之后整体加长，几乎所有轴距增量都给了后排；双色漆的分界线由技师按车身型面手工描绘，单台涂装工时远超普通单色车。',
    },
    {
      id: 'engine', code: '02', name: 'M279 V12 双涡轮增压发动机', en: 'M279 6.0 V12 BITURBO',
      label: 'V12 发动机', mass: 292, tag: '450 kW · 900 N·m', labelOff: [110, -18],
      explode: [0, 0.55, 1.45], anchor: [0, 0.5, 0],
      specs: [
        ['发动机型号', 'M 279 E 60 LA'],
        ['排量', '5980 mL（6.0 L）'],
        ['型式', '60° 夹角 V12 · 双涡轮增压 · 中冷'],
        ['缸径 × 行程', '82.6 × 93.0 mm'],
        ['压缩比', '9.0 : 1'],
        ['配气机构', 'SOHC · 每缸 3 气门（共 36 气门）'],
        ['供油方式', '多点电喷（MPI）'],
        ['最大功率', '450 kW / 612 PS @ 5250–5500 r/min'],
        ['最大扭矩', '900 N·m @ 2000–4000 r/min'],
        ['增压压力', '最大值 1.5 bar（BorgWarner 涡轮）'],
        ['发动机干重', '约 246 kg'],
        ['机油容量', '10.5 L · 5W-30'],
      ],
      note: 'M279 是梅赛德斯-奔驰现役唯一的 V12。三点式：SOHC 每缸 3 气门（两进一排）、多点电喷而非缸内直喷，为的是避免低温短途工况下的进气门积碳；900 N·m 从 2000 r/min 起全量输出，配 9 挡变速箱让巡航转速压到极低。',
    },
    {
      id: 'drive', code: '03', name: '传动与四驱系统', en: 'DRIVETRAIN & 4MATIC',
      label: '传动四驱', mass: 152, tag: '9G-TRONIC · 4MATIC', labelOff: [-110, 28],
      explode: [0, -1.05, -0.25], anchor: [0, -0.05, -0.4],
      specs: [
        ['变速箱', '9G-TRONIC 9 挡手自一体'],
        ['挡位数', '9'],
        ['驱动形式', '前置全时四驱（4MATIC）'],
        ['0–100 km/h', '4.5 – 4.6 s'],
        ['最高车速', '250 km/h（电子限速）'],
        ['WLTC 综合油耗', '13.2 – 13.5 L/100 km'],
        ['综合 CO₂ 排放', '305 – 322 g/km'],
        ['燃油标号', '95 号汽油'],
        ['环保标准', '国 VI'],
      ],
      note: '4MATIC 为全时四驱，正常行驶前后扭矩偏向后轴，保持后驱的转向手感；9 个前进挡把 100 km/h 巡航转速压到 1200 r/min 附近，是这台 6.0 L 十二缸在 13 L/100 km 级别油耗的关键。',
    },
    {
      id: 'fsusp', code: '04', name: '前悬挂总成', en: 'FRONT SUSPENSION',
      label: '前悬挂', mass: 132, tag: '双叉臂 · AIRMATIC', labelOff: [96, 42],
      explode: [0, -0.72, 0.95], anchor: [0, -0.05, 0.3],
      specs: [
        ['悬架形式', '双叉臂式独立悬架'],
        ['弹性元件', 'AIRMATIC 空气弹簧'],
        ['减振', '自适应连续可调减振'],
        ['可调范围', '车身高度 + 软硬均可调'],
        ['转向', '电动助力 · 可变转向比'],
        ['副车架', '铝合金前副车架'],
      ],
      note: '双叉臂让前轮在压缩与回弹全程保持接近垂直的接地姿态，配合空气弹簧可实现车身高度升降：高速时自动降低以减小升力，越野/坏路时抬高以越过障碍。',
    },
    {
      id: 'rsusp', code: '05', name: '后悬挂总成', en: 'REAR SUSPENSION',
      label: '后悬挂', mass: 144, tag: '多连杆 · 后轮转向 10°', labelOff: [-100, 44],
      explode: [0, -0.72, -0.95], anchor: [0, -0.05, -0.3],
      specs: [
        ['悬架形式', '多连杆式独立悬架'],
        ['弹性元件', 'AIRMATIC 空气弹簧'],
        ['后轮转向', '最大转角 10°（选装整体主动转向）'],
        ['转弯直径', '12.4 m → 11.4 m（开启后轮转向）'],
        ['选装价格', '22 100 元'],
        ['副车架', '铝合金后副车架（隔振布置）'],
      ],
      note: '低速时后轮与前轮反向偏转最多 10°，把这台 5.47 m 长轴轿车的转弯直径压到 11.4 m，接近一台紧凑型两厢车；高速时改为同向偏转，变道时车身几乎是平移而非摆动。',
    },
    {
      id: 'brake', code: '06', name: '制动系统', en: 'BRAKE SYSTEM',
      label: '制动系统', mass: 98, tag: '前 Ø390 通风打孔', labelOff: [88, 54],
      explode: [0, 0, 0], anchor: [0, -0.02, 0.35],
      specs: [
        ['前制动器', '通风盘式（打孔通风盘）'],
        ['后制动器', '通风盘式'],
        ['驻车制动', '电子驻车（EPB）'],
        ['前轮胎', '255/40 R20 · 9J × 20'],
        ['后轮胎', '285/35 R20 · 10J × 20'],
        ['备胎', '无（补胎套件）'],
        ['制动辅助', 'ABS · EBD · EBA · ESP'],
      ],
      note: '前后均为通风盘，后轮更宽的 285 mm 胎宽用来把 900 N·m 的扭矩落到地面；四轮均为打孔通风盘，长时间制动下的热衰减明显小于实心盘。',
    },
    {
      id: 'wheel', code: '07', name: '车轮总成', en: 'WHEEL & TYRE ASSEMBLY',
      label: '车轮总成', mass: 108, tag: '20" 锻造 · 255/40 R20', labelOff: [-104, -30],
      explode: [0, 0, 0], anchor: [0.25, -0.05, 0.35],
      specs: [
        ['轮辋', '迈巴赫锻造铝合金 · 20 英寸'],
        ['前轮', '9J × 20 · 255/40 R20（外径 712 mm）'],
        ['后轮', '10J × 20 · 285/35 R20（外径 708 mm）'],
        ['辐条形式', '20 辐锻造轮毂'],
        ['中央盖', '迈巴赫双 M 徽标'],
        ['轮胎', '缺气保用 · 胎压显示'],
      ],
      note: '锻造轮辋比同尺寸铸造件轻 15–20%，直接降低非簧载质量，让空气悬架对细碎路面的响应更快；后轮加宽到 10J 是为了匹配后轴更宽的 285 mm 轮胎。',
    },
    {
      id: 'cabin', code: '08', name: '座舱与前排', en: 'COCKPIT & FRONT SEATS',
      label: '座舱前排', mass: 272, tag: 'MBUX 超联屏 · Burmester 4D', labelOff: [92, -46],
      explode: [0, 1.05, 0.28], anchor: [0, 0.5, 0.4],
      specs: [
        ['仪表屏', '12.3 英寸全液晶仪表'],
        ['中控屏', '12.8 英寸 OLED 中央显示屏'],
        ['系统', 'MBUX 第二代 · 支持 OTA'],
        ['HUD', '增强现实平视显示（AR-HUD）'],
        ['音响', 'Burmester 4D 环绕 · 31 扬声器 · 1750 W'],
        ['氛围灯', '64 色主动式环境氛围灯'],
        ['方向盘', '真皮 · 电动调节 + 记忆 + 换挡拨片'],
        ['前排座椅', 'Nappa 真皮 · 通风 / 加热 / 按摩'],
      ],
      note: 'Burmester 4D 在 3D 环绕之上加入座椅内置激励器，声音通过椅背与坐垫直接传递到身体；主动式氛围灯会在变道预警、盲区提示时以特定颜色闪烁，把提示信息从屏幕转移到余光可见的视野边缘。',
    },
    {
      id: 'rear', code: '09', name: '后排行政舱', en: 'EXECUTIVE REAR SUITE',
      label: '后排行政舱', mass: 306, tag: '43° 放倒 · 热石按摩', labelOff: [-96, -40],
      explode: [0, 1.05, -1.15], anchor: [0, 0.45, -0.5],
      specs: [
        ['行政座椅', '靠背最大放倒 43.5°'],
        ['腿托', '电动小腿托 + 电动脚踏'],
        ['按摩', '热石按摩（靠背加热石）'],
        ['桌板', '后排左右折叠小桌板'],
        ['冰箱', '后排车载冰箱（含迈巴赫香槟杯）'],
        ['娱乐', 'MBUX 后排平板 + 后排双屏'],
        ['车门', '后门电动开闭 · 全车电吸门'],
        ['遮阳', '后排电动侧遮阳帘 · 全景天窗'],
      ],
      note: '这台车的开发目标是「右后座位」。43.5° 的靠背放倒角配合电动小腿托，让乘客接近半躺姿态；热石按摩用加热过的石质滚轮模拟人手温度；车载冰箱标配两只迈巴赫香槟杯。',
    },
    {
      id: 'adas', code: '10', name: '智驾与电气系统', en: 'ADAS & ELECTRICAL',
      label: '智驾电气', mass: 228, tag: 'L2+ 领航 · 48 V 轻混', labelOff: [84, -56],
      explode: [0, 2.05, -0.5], anchor: [0, 0.3, -0.2],
      specs: [
        ['大灯', '像素式 LED（DIGITAL LIGHT）'],
        ['灯光功能', '自适应远近光 · 自动转向 · 延时关闭'],
        ['日行灯', 'LED 日间行车灯'],
        ['全景影像', '360° 摄像头 + 前后泊车雷达'],
        ['巡航', '全速自适应巡航 + 车道保持'],
        ['泊车', '自动泊车入位 · 遥控泊车'],
        ['被动安全', '前后侧气囊 · 头部气帘 · 行人保护'],
        ['悬架控制', 'AIRMATIC 高低 + 软硬可调'],
      ],
      note: 'DIGITAL LIGHT 的每只大灯内含约 130 万片微镜，可把警示符号、车道引导线直接投射到前方路面；配合 360° 影像与遥控泊车，让这台 5.47 m 的轿车在窄车位里也能由驾驶员在车外完成泊入。',
    },
  ];

  /* ============================================================
     02 · 程序化纹理
     ============================================================ */
  let rndSeed = 20261027;
  function rnd() {
    rndSeed = (rndSeed * 1664525 + 1013904223) % 4294967296;
    return rndSeed / 4294967296;
  }

  function carbonCanvas() {
    const S = 512, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    x.fillStyle = '#0d0e11'; x.fillRect(0, 0, S, S);
    const cell = 32;
    for (let i = 0; i < S / cell; i++) {
      for (let j = 0; j < S / cell; j++) {
        const ph = ((i + j) % 4) < 2;
        const g = x.createLinearGradient(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell);
        if (ph) { g.addColorStop(0, '#2b2d33'); g.addColorStop(.5, '#181a1e'); g.addColorStop(1, '#2e3037'); }
        else { g.addColorStop(0, '#17191d'); g.addColorStop(.5, '#22242a'); g.addColorStop(1, '#131518'); }
        x.fillStyle = g; x.fillRect(i * cell, j * cell, cell, cell);
        x.globalAlpha = .14;
        x.strokeStyle = ph ? '#4c505a' : '#33363d';
        x.lineWidth = 2;
        for (let k = 1; k < 6; k++) {
          x.beginPath();
          if (ph) { x.moveTo(i * cell, j * cell + k * cell / 6); x.lineTo(i * cell + cell, j * cell + k * cell / 6); }
          else { x.moveTo(i * cell + k * cell / 6, j * cell); x.lineTo(i * cell + k * cell / 6, j * cell + cell); }
          x.stroke();
        }
        x.globalAlpha = 1;
      }
    }
    return cc;
  }

  function woodCanvas() {
    const S = 512, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    x.fillStyle = '#3a2517'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) {
      const y = rnd() * S;
      x.strokeStyle = 'rgba(' + (110 + rnd() * 60 | 0) + ',' + (66 + rnd() * 40 | 0) + ',30,' + (.10 + rnd() * .28).toFixed(2) + ')';
      x.lineWidth = 1 + rnd() * 5;
      x.beginPath();
      x.moveTo(0, y);
      for (let k = 0; k < 6; k++) x.lineTo(k * S / 5, y + Math.sin(k * 1.6 + i) * 7);
      x.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const cx = rnd() * S, cy = rnd() * S;
      for (let r = 4; r < 34; r += 4) {
        x.strokeStyle = 'rgba(20,10,5,' + (0.22 - r * 0.005).toFixed(3) + ')';
        x.lineWidth = 1.6;
        x.beginPath();
        x.ellipse(cx, cy, r * 1.7, r, .4, 0, TAU);
        x.stroke();
      }
    }
    return cc;
  }

  function leatherCanvas() {
    const S = 256, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    x.fillStyle = '#8d7a66'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 3400; i++) {
      const a = .04 + rnd() * .12;
      x.fillStyle = rnd() > .5 ? 'rgba(255,240,220,' + a.toFixed(3) + ')' : 'rgba(30,20,12,' + a.toFixed(3) + ')';
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 1 + rnd() * 2.4, 0, TAU);
      x.fill();
    }
    for (let i = 0; i < 60; i++) {
      x.strokeStyle = 'rgba(40,26,16,.16)';
      x.lineWidth = .8;
      x.beginPath();
      const px = rnd() * S, py = rnd() * S;
      x.moveTo(px, py);
      x.quadraticCurveTo(px + 8 - rnd() * 16, py + 8 - rnd() * 16, px + 14 - rnd() * 28, py + 14 - rnd() * 28);
      x.stroke();
    }
    return cc;
  }

  function discCanvas() {
    const S = 512, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    const c = S / 2;
    x.fillStyle = '#8b9099'; x.fillRect(0, 0, S, S);
    for (let ring = 0; ring < 3; ring++) {
      const rr = 92 + ring * 46;
      const n = 26 + ring * 8;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + ring * .1;
        x.fillStyle = '#20242a';
        x.beginPath();
        x.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 5.5, 0, TAU);
        x.fill();
        x.strokeStyle = 'rgba(220,228,236,.30)';
        x.lineWidth = 1.2;
        x.stroke();
      }
    }
    for (let i = 0; i < 240; i++) {
      const a = rnd() * TAU, rr = 60 + rnd() * 190;
      x.strokeStyle = 'rgba(210,218,226,' + (.03 + rnd() * .09).toFixed(3) + ')';
      x.lineWidth = .8;
      x.beginPath();
      x.arc(c, c, rr, a, a + .05 + rnd() * .3);
      x.stroke();
    }
    return cc;
  }

  function screenCanvas() {
    const cc = document.createElement('canvas');
    cc.width = 512; cc.height = 320;
    const x = cc.getContext('2d');
    const g = x.createLinearGradient(0, 0, 512, 320);
    g.addColorStop(0, '#081820'); g.addColorStop(.5, '#0c2530'); g.addColorStop(1, '#071420');
    x.fillStyle = g; x.fillRect(0, 0, 512, 320);
    x.fillStyle = 'rgba(216,169,110,.92)'; x.fillRect(24, 26, 150, 8);
    x.fillStyle = 'rgba(190,220,235,.5)'; x.fillRect(24, 46, 96, 6);
    for (let i = 0; i < 5; i++) {
      x.fillStyle = 'rgba(140,200,225,.14)';
      x.fillRect(24, 74 + i * 42, 300, 30);
      x.fillStyle = 'rgba(216,169,110,.55)';
      x.fillRect(24, 74 + i * 42, 6, 30);
    }
    x.strokeStyle = 'rgba(190,220,235,.28)'; x.lineWidth = 2;
    x.beginPath(); x.arc(400, 180, 84, 0, TAU); x.stroke();
    x.strokeStyle = 'rgba(216,169,110,.85)'; x.lineWidth = 6;
    x.beginPath(); x.arc(400, 180, 84, -2.3, 0.5); x.stroke();
    x.fillStyle = 'rgba(200,226,238,.75)';
    x.font = '600 34px "Segoe UI", Arial, sans-serif';
    x.fillText('136', 366, 190);
    x.fillStyle = 'rgba(170,200,215,.45)';
    x.font = '400 18px "Segoe UI", Arial, sans-serif';
    x.fillText('km/h', 366, 220);
    return cc;
  }

  function badgeCanvas() {
    const cc = document.createElement('canvas');
    cc.width = cc.height = 256;
    const x = cc.getContext('2d');
    x.clearRect(0, 0, 256, 256);
    x.fillStyle = '#e8ecf0';
    x.beginPath(); x.arc(128, 128, 120, 0, TAU); x.fill();
    x.fillStyle = '#12171c';
    x.beginPath(); x.arc(128, 128, 112, 0, TAU); x.fill();
    x.strokeStyle = '#d8a96e'; x.lineWidth = 5;
    x.beginPath(); x.arc(128, 128, 96, 0, TAU); x.stroke();
    x.fillStyle = '#e8ecf0';
    x.font = '700 92px "Times New Roman", Georgia, serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('M', 88, 122);
    x.fillText('M', 168, 122);
    return cc;
  }

  function glowCanvas() {
    const S = 128, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(.25, 'rgba(255,255,255,.5)');
    g.addColorStop(.6, 'rgba(255,255,255,.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    return cc;
  }

  function contactCanvas() {
    const S = 256, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(0,0,0,.85)');
    g.addColorStop(.4, 'rgba(0,0,0,.45)');
    g.addColorStop(.75, 'rgba(0,0,0,.1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    return cc;
  }

  function tex(cv, rx, ry, srgb) {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx || 1, ry || 1);
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ============================================================
     03 · 材质
     ============================================================ */
  function initMaterials() {
    const carbon = tex(carbonCanvas(), 6, 6);
    const wood = tex(woodCanvas(), 1, 1);
    const leather = tex(leatherCanvas(), 4, 4);
    const brakeMap = tex(discCanvas(), 1, 1);
    const screenMap = tex(screenCanvas(), 1, 1);
    const badgeMap = tex(badgeCanvas(), 1, 1);
    badgeMap.wrapS = badgeMap.wrapT = THREE.ClampToEdgeWrapping;
    textures.glow = tex(glowCanvas(), 1, 1);
    textures.contact = tex(contactCanvas(), 1, 1);

    /* 金属漆闪点法线：随机微片，营造车漆颗粒感 */
    function flakeTex() {
      const S = 256, c = document.createElement('canvas');
      c.width = c.height = S;
      const q = c.getContext('2d');
      q.fillStyle = 'rgb(128,128,255)'; q.fillRect(0, 0, S, S);
      for (let i = 0; i < 6000; i++) {
        const a = Math.random() * TAU;
        const nx = Math.cos(a) * 46, ny = Math.sin(a) * 46;
        q.fillStyle = 'rgb(' + Math.round(128 + nx) + ',' + Math.round(128 + ny) + ',255)';
        q.beginPath(); q.arc(Math.random() * S, Math.random() * S, 0.8 + Math.random() * 1.8, 0, TAU); q.fill();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(10, 10);
      return t;
    }
    const flake = flakeTex();

    /* MANUFAKTUR 双色：下部铱银 + 上部曜岩黑 */
    M.paintLower = new THREE.MeshPhysicalMaterial({
      color: 0xb6bec7, metalness: 0.9, roughness: 0.16,
      clearcoat: 1, clearcoatRoughness: 0.045, envMapIntensity: 1.9,
      normalMap: flake, normalScale: new THREE.Vector2(0.035, 0.035),
    });
    M.paintUpper = new THREE.MeshPhysicalMaterial({
      color: 0x0b0c0e, metalness: 0.82, roughness: 0.12,
      clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 2.1,
      normalMap: flake, normalScale: new THREE.Vector2(0.030, 0.030),
    });
    M.paintDark = M.paintUpper;
    M.paintSilver = M.paintLower;

    /* 玻璃：侧窗隐私玻璃 / 前风挡 / 后窗与天窗 */
    M.glass = new THREE.MeshPhysicalMaterial({
      color: 0x1d2b36, metalness: 0.18, roughness: 0.02, transparent: true, opacity: 0.55,
      clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.2, side: THREE.DoubleSide,
    });
    M.glassWind = new THREE.MeshPhysicalMaterial({
      color: 0x22323f, metalness: 0.16, roughness: 0.015, transparent: true, opacity: 0.50,
      clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.3, side: THREE.DoubleSide,
    });
    M.glassDark = new THREE.MeshPhysicalMaterial({
      color: 0x22303d, metalness: 0.15, roughness: 0.025, transparent: true, opacity: 0.36,
      clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.4, side: THREE.DoubleSide,
    });
    M.sunroof = new THREE.MeshPhysicalMaterial({
      color: 0x0d141b, metalness: 0.25, roughness: 0.05, transparent: true, opacity: 0.88,
      clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3, side: THREE.DoubleSide,
    });
    M.pillar = new THREE.MeshPhysicalMaterial({ color: 0x090a0c, metalness: 0.55, roughness: 0.18, clearcoat: 0.9, clearcoatRoughness: 0.08, envMapIntensity: 1.4 });
    M.seam = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.85, metalness: 0.1 });
    M.mirror = new THREE.MeshStandardMaterial({ color: 0x6b7580, metalness: 1, roughness: 0.06, envMapIntensity: 1.8 });
    M.lampHousing = new THREE.MeshPhysicalMaterial({ color: 0x0d1015, metalness: 0.5, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6 });
    M.lampDRL = new THREE.MeshStandardMaterial({ color: 0x0a1418, emissive: 0xdff1ff, emissiveIntensity: 1.5, roughness: 0.3 });
    M.tailHousing = new THREE.MeshPhysicalMaterial({ color: 0x120609, metalness: 0.5, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6 });
    M.trimDark = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.7, metalness: 0.25 });
    /* 座舱内衬（装在车身内，透过玻璃可见，仅视觉，不参与拆解） */
    M.headliner = new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.97, metalness: 0.0, emissive: 0x040403, emissiveIntensity: 0.25 });
    M.seatLining = new THREE.MeshStandardMaterial({ color: 0x1e1a15, roughness: 0.92, metalness: 0.0, emissive: 0x060504, emissiveIntensity: 0.28 });
    M.dashLining = new THREE.MeshStandardMaterial({ color: 0x0d0c0a, roughness: 0.80, metalness: 0.05, emissive: 0x030302, emissiveIntensity: 0.25 });
    M.chrome = new THREE.MeshStandardMaterial({ color: 0xdde4ea, metalness: 1, roughness: 0.05, envMapIntensity: 2.6 });
    M.chromeDark = new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 1, roughness: 0.18 });
    M.trim = new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.5, roughness: 0.45 });
    M.rubber = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.9, metalness: 0 });

    M.tyre = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.85, metalness: 0.03 });
    M.rim = new THREE.MeshStandardMaterial({ color: 0xdde3ea, metalness: 1, roughness: 0.08, envMapIntensity: 2.3 });

    M.engineBlock = new THREE.MeshStandardMaterial({ color: 0x6f767e, metalness: 0.95, roughness: 0.34 });
    M.engineHead = new THREE.MeshStandardMaterial({ color: 0x949ba3, metalness: 0.95, roughness: 0.28 });
    M.engineCover = new THREE.MeshPhysicalMaterial({ color: 0x15171b, metalness: 0.4, roughness: 0.3, clearcoat: 0.7 });
    M.turbo = new THREE.MeshStandardMaterial({ color: 0x9a9088, metalness: 1, roughness: 0.42 });
    M.exhaust = new THREE.MeshStandardMaterial({ color: 0x8c8177, metalness: 0.95, roughness: 0.5 });
    M.carbon = new THREE.MeshPhysicalMaterial({ map: carbon, roughness: 0.5, metalness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.3 });

    M.gearbox = new THREE.MeshStandardMaterial({ color: 0x7b828a, metalness: 0.95, roughness: 0.36 });
    M.shaft = new THREE.MeshStandardMaterial({ color: 0x50565e, metalness: 1, roughness: 0.3 });

    M.susp = new THREE.MeshStandardMaterial({ color: 0x565c64, metalness: 0.95, roughness: 0.38 });
    M.suspDark = new THREE.MeshStandardMaterial({ color: 0x2a2e34, metalness: 0.8, roughness: 0.45 });
    M.airSpring = new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.8, metalness: 0.15 });

    M.brakeDisc = new THREE.MeshStandardMaterial({ map: brakeMap, metalness: 0.9, roughness: 0.42 });
    M.caliper = new THREE.MeshStandardMaterial({ color: 0x33383e, metalness: 0.7, roughness: 0.4 });

    M.leather = new THREE.MeshPhysicalMaterial({
      map: leather, bumpMap: leather, bumpScale: 0.0018, color: 0xffffff,
      roughness: 0.78, metalness: 0.02, clearcoat: 0.15,
    });
    M.leatherDark = new THREE.MeshPhysicalMaterial({ color: 0x2b2620, roughness: 0.72, metalness: 0.05 });
    M.wood = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.22, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
    M.screen = new THREE.MeshBasicMaterial({ map: screenMap });
    M.badge = new THREE.MeshBasicMaterial({ map: badgeMap, transparent: true, depthWrite: false });

    M.lamp = new THREE.MeshStandardMaterial({ color: 0x0d1218, emissive: 0xdfeaf2, emissiveIntensity: 1.1, roughness: 0.3, metalness: 0.5 });
    M.tail = new THREE.MeshStandardMaterial({ color: 0x2a0d10, emissive: 0xd8403a, emissiveIntensity: 1.3, roughness: 0.35, metalness: 0.4 });
    M.accent = new THREE.MeshStandardMaterial({ color: 0x171310, emissive: ACCENT, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.5 });

    M.sensor = new THREE.MeshStandardMaterial({ color: 0x1c2026, metalness: 0.7, roughness: 0.35 });
    M.battery48 = new THREE.MeshStandardMaterial({ color: 0x232830, metalness: 0.6, roughness: 0.45 });
  }

  /* ============================================================
     04 · 几何工具
     ============================================================ */
  function put(parent, geo, mat, p, r, s) {
    const m = new THREE.Mesh(geo, mat);
    if (p) m.position.set(p[0], p[1], p[2]);
    if (r) m.rotation.set(r[0], r[1], r[2]);
    if (s) m.scale.set(s[0], s[1], s[2]);
    parent.add(m);
    return m;
  }

  function cyl(rt, rb, h, seg) {
    return new THREE.CylinderGeometry(rt, rb, h, seg || 24, 1, false);
  }

  function roundedRect(w, h, r) {
    const s = new THREE.Shape();
    const x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    return s;
  }

  function softBox(w, h, d, r) {
    const bt = Math.min(r * 0.55, h * 0.22, 0.05);
    const geo = new THREE.ExtrudeGeometry(roundedRect(w - 2 * bt, d - 2 * bt, r), {
      depth: h - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt,
      bevelSegments: 3, curveSegments: 10, steps: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bt - h / 2, 0);
    return geo;
  }

  function flatPlateGeo(w, d, r, thick) {
    const bt = thick * 0.22;
    const geo = new THREE.ExtrudeGeometry(roundedRect(w, d, r), {
      depth: thick - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt,
      bevelSegments: 2, curveSegments: 12, steps: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bt - thick / 2, 0);
    return geo;
  }

  function tubeBetween(parent, a, b, r, mat, seg) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(r, r, len, seg || 14, 1, false);
    geo.rotateZ(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
    parent.add(m);
    return m;
  }

  function loft(sections, capStart, capEnd) {
    const n = sections[0].length;
    const pos = [], uvs = [], idx = [];
    for (let i = 0; i < sections.length; i++) {
      for (let j = 0; j < n; j++) {
        const p = sections[i][j];
        pos.push(p.x, p.y, p.z);
        uvs.push(j / (n - 1), i / (sections.length - 1));
      }
    }
    for (let i = 0; i < sections.length - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j, b = a + 1, c = (i + 1) * n + j, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    function addCap(si, flip) {
      const base = pos.length / 3;
      const ring = sections[si];
      const c = new THREE.Vector3();
      ring.forEach(p => c.add(p));
      c.multiplyScalar(1 / ring.length);
      pos.push(c.x, c.y, c.z); uvs.push(.5, .5);
      for (let j = 0; j < ring.length; j++) {
        pos.push(ring[j].x, ring[j].y, ring[j].z);
        uvs.push(j / (ring.length - 1), 0);
      }
      for (let j = 0; j < ring.length - 1; j++) {
        const a = base, b = base + 1 + j, d = base + 2 + j;
        if (flip) idx.push(a, d, b); else idx.push(a, b, d);
      }
    }
    if (capStart) addCap(0, false);
    if (capEnd) addCap(sections.length - 1, true);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* 车身放样：截面为上下分段超椭圆（大指数 → 圆角矩形，侧壁竖直） */
  function bodyGeo(sections, N) {
    N = N || 44;
    const secs = sections.slice().sort((a, b) => a.z - b.z).map(s => {
      const pts = [];
      const yc = (s.yb + s.yt) / 2, hh = (s.yt - s.yb) / 2;
      for (let k = 0; k <= N; k++) {
        const a = k / N * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const e = sa >= 0 ? (s.et || 4.2) : (s.eb || 5.5);
        const x = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / e) * s.w;
        const y = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / e) * hh;
        pts.push(new THREE.Vector3(x, yc + y, s.z));
      }
      return pts;
    });
    return loft(secs, true, true);
  }

  /* ============================================================
     05 · 01 车身结构与外覆盖件（真实剖面放样）
     ------------------------------------------------------------
     坐标：x 车宽（右正） y 车高（地面 0） z 车长（车头 +）
     z ∈ [-2.735, +2.735]  全宽 1921 出现在 y≈0.9 m（腰线下方肩部）
     车顶收窄至 ~1410 mm，轮拱为真实开口（内壁 x=±0.80）
     ============================================================ */

  const CAR_Z0 = -2.700, CAR_Z1 = 2.700;   /* 壳体前后各留 35 mm 给前脸 / 尾端组件 */
  const NCTRL = 13;                 // 半截面控制点数（含底中 / 顶中）
  const PER = 3;                    // 每段采样
  const NSEG = NCTRL * 2 - 2;       // 闭合环段数 = 24
  const NV = NSEG * PER;            // 周向点数 = 72
  const NU = 160;                   // 纵向段
  const JBELT = 6 * PER;            // 肩部最宽 = 18
  const JGLASS0 = 7 * PER + 1;      // 车窗下沿 = 22
  const JGLASS1 = 11 * PER - 1;     // 车窗上沿 = 32
  const JROOF = 11 * PER;           // 车顶边缘 = 33
  const JTOP = 12 * PER;            // 车顶中央 = 36
  let BP = [], BN = [], BPOUT = [];

  /* 侧影 + 宽度 keyframe：yb 底板 / yt 顶线 / wm 最大半宽 / wr 车顶半宽 */
  const BODY_KEYS = [
    { z: -2.700, yb: 0.26, yt: 0.900, wm: 0.720, wr: 0.450 },
    { z: -2.669, yb: 0.20, yt: 0.945, wm: 0.868, wr: 0.500 },
    { z: -2.615, yb: 0.19, yt: 0.980, wm: 0.912, wr: 0.550 },
    { z: -2.508, yb: 0.18, yt: 0.996, wm: 0.928, wr: 0.590 },
    { z: -2.360, yb: 0.18, yt: 1.022, wm: 0.934, wr: 0.630 },
    { z: -2.180, yb: 0.17, yt: 1.048, wm: 0.932, wr: 0.655 },
    { z: -2.040, yb: 0.17, yt: 1.108, wm: 0.938, wr: 0.668 },
    { z: -1.860, yb: 0.17, yt: 1.232, wm: 0.941, wr: 0.678 },
    { z: -1.660, yb: 0.17, yt: 1.352, wm: 0.942, wr: 0.685 },
    { z: -1.520, yb: 0.17, yt: 1.422, wm: 0.943, wr: 0.692 },
    { z: -1.380, yb: 0.17, yt: 1.462, wm: 0.944, wr: 0.698 },
    { z: -1.100, yb: 0.17, yt: 1.492, wm: 0.944, wr: 0.704 },
    { z: -0.700, yb: 0.17, yt: 1.508, wm: 0.944, wr: 0.706 },
    { z: -0.200, yb: 0.17, yt: 1.510, wm: 0.944, wr: 0.706 },
    { z:  0.250, yb: 0.17, yt: 1.503, wm: 0.944, wr: 0.704 },
    { z:  0.560, yb: 0.17, yt: 1.468, wm: 0.944, wr: 0.700 },
    { z:  0.740, yb: 0.17, yt: 1.390, wm: 0.944, wr: 0.684 },
    { z:  0.930, yb: 0.17, yt: 1.262, wm: 0.943, wr: 0.662 },
    { z:  1.120, yb: 0.17, yt: 1.152, wm: 0.942, wr: 0.636 },
    { z:  1.290, yb: 0.17, yt: 1.048, wm: 0.942, wr: 0.606 },
    { z:  1.420, yb: 0.17, yt: 0.998, wm: 0.942, wr: 0.584 },
    { z:  1.620, yb: 0.17, yt: 0.980, wm: 0.942, wr: 0.564 },
    { z:  1.900, yb: 0.17, yt: 0.976, wm: 0.942, wr: 0.544 },
    { z:  2.180, yb: 0.17, yt: 0.972, wm: 0.936, wr: 0.520 },
    { z:  2.400, yb: 0.17, yt: 0.962, wm: 0.918, wr: 0.494 },
    { z:  2.520, yb: 0.17, yt: 0.945, wm: 0.888, wr: 0.470 },
    { z:  2.600, yb: 0.17, yt: 0.912, wm: 0.846, wr: 0.440 },
    { z:  2.660, yb: 0.18, yt: 0.868, wm: 0.790, wr: 0.412 },
    { z:  2.700, yb: 0.19, yt: 0.820, wm: 0.720, wr: 0.388 },
    { z:  2.725, yb: 0.21, yt: 0.760, wm: 0.650, wr: 0.366 },
    { z:  2.735, yb: 0.24, yt: 0.700, wm: 0.590, wr: 0.350 },
  ];



  /* 三次 Hermite（切线取中心差分）：不会像均匀 Catmull-Rom 那样在
     不等距 keyframe 上过冲并产生波浪 */
  function hermite(K, z, f) {
    let i = 0;
    while (i < K.length - 2 && K[i + 1].z < z) i++;
    const k0 = K[Math.max(0, i - 1)], k1 = K[i], k2 = K[i + 1], k3 = K[Math.min(K.length - 1, i + 2)];
    const h = k2.z - k1.z;
    const t = clamp(h === 0 ? 0 : (z - k1.z) / h, 0, 1);
    const m1 = (k2[f] - k0[f]) / Math.max(1e-6, k2.z - k0.z);
    const m2 = (k3[f] - k1[f]) / Math.max(1e-6, k3.z - k1.z);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * k1[f] + (t3 - 2 * t2 + t) * h * m1
      + (-2 * t3 + 3 * t2) * k2[f] + (t3 - t2) * h * m2;
  }

  function archBoost(z, za, hl) {
    const d = Math.abs(z - za);
    return d < hl ? Math.cos(d / hl * Math.PI * 0.5) : 0;
  }

  function bodyKeyAt(z) {
    const K = BODY_KEYS;
    const boost = Math.max(archBoost(z, ZF, 0.62), archBoost(z, ZR, 0.66));
    return {
      yb: hermite(K, z, 'yb'),
      yt: hermite(K, z, 'yt'),
      wm: hermite(K, z, 'wm') + 0.017 * boost,
      wr: hermite(K, z, 'wr'),
    };
  }

  /* 半截面控制点：纵向等距分布 → 均匀 Catmull-Rom 不过冲
     yFrac 从底板 0 → 车顶 1；xFrac 相对最大半宽 */
  const HALF = [
    [0.000, 0.000],
    [0.035, 0.580],
    [0.100, 0.850],
    [0.200, 0.945],
    [0.300, 0.975],
    [0.400, 0.994],
    [0.510, 1.000],   // 肩部最宽：整车 1921 mm
    [0.625, 0.986],
    [0.700, 0.955],
    [0.800, 0.895],
    [0.880, 0.815],
    [0.940, 1.010],   // 车顶边缘（占位，下面用 wr 覆盖）
    [1.000, 0.000],
  ];

  function halfRing(k) {
    const H = Math.max(k.yt - k.yb, 0.06);
    const m = k.wm, r = Math.min(k.wr, m * 0.92);
    return HALF.map(function (q) {
      const x = q[0] >= 0.939 ? r : q[1] * m;
      return new THREE.Vector3(x, k.yb + H * q[0], 0);
    });
  }

  function crv(p0, p1, p2, p3, t, out) {
    const t2 = t * t, t3 = t2 * t;
    out.set(
      0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      0);
    return out;
  }

  /* 轮拱：把开口内的侧壁推到内壁 x=±0.80，形成真正的翼子板开口 */
  const ARCH = [[ZF, 0.62], [ZR, 0.66]];

  function ringAt(z) {
    const k = bodyKeyAt(z);
    const R = halfRing(k);
    const C = [];
    for (let i = 0; i < NCTRL; i++) C.push(R[i]);
    for (let i = NCTRL - 2; i >= 1; i--) C.push(new THREE.Vector3(-R[i].x, R[i].y, 0));
    const pts = [];
    const tmp = new THREE.Vector3();
    for (let i = 0; i < NSEG; i++) {
      const p0 = C[(i + NSEG - 1) % NSEG], p1 = C[i], p2 = C[(i + 1) % NSEG], p3 = C[(i + 2) % NSEG];
      for (let s = 0; s < PER; s++) pts.push(crv(p0, p1, p2, p3, s / PER, tmp).clone());
    }
    const base = pts.map(function (q) { return q.clone(); });
    ARCH.forEach(function (a) {
      const dz = Math.abs(z - a[0]);
      if (dz >= a[1] + 0.10) return;
      const fz = dz <= a[1] ? 1 : 1 - (dz - a[1]) / 0.10;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const dy = (p.y - 0.22) / (0.78 - 0.22);
        if (dy <= 0 || dy >= 1) continue;
        const fy = Math.min(1, Math.min(dy, 1 - dy) / 0.14);
        const f = fz * fy;
        const ax = Math.abs(p.x);
        if (ax < 0.35) continue;
        p.x = Math.sign(p.x) * (ax + (Math.min(ax, 0.80) - ax) * f);
      }
    });
    return { pts: pts, base: base };
  }

  function buildBodyShell() {
    BP = []; BN = [];
    const pos = [], uvs = [], low = [], up = [];
    for (let i = 0; i <= NU; i++) {
      const z = CAR_Z0 + (CAR_Z1 - CAR_Z0) * (i / NU);
      const r = ringAt(z);
      const ring = r.pts;
      for (let q = 0; q < ring.length; q++) { ring[q].z = z; r.base[q].z = z; }
      BP.push(ring);
      BPOUT.push(r.base);
      for (let j = 0; j < NV; j++) { pos.push(ring[j].x, ring[j].y, z); uvs.push(j / NV, i / NU); }
    }
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const jn = (j + 1) % NV;
        const a = i * NV + j, b = i * NV + jn, c = (i + 1) * NV + j, d = (i + 1) * NV + jn;
        const zmid = CAR_Z0 + (CAR_Z1 - CAR_Z0) * ((i + 0.5) / NU);
        if (inGlassOpening(zmid, j) || inGlassOpening(zmid, jn)) continue;   // 窗洞
        const tri = [a, b, c, b, d, c];
        if (j >= JGLASS0 && j < NV - JGLASS0) up.push.apply(up, tri); else low.push.apply(low, tri);
      }
    }
    function cap(i, flip) {
      const base = pos.length / 3, ring = BP[i], c = new THREE.Vector3(), z = CAR_Z0 + (CAR_Z1 - CAR_Z0) * (i / NU);
      ring.forEach(function (q) { c.add(q); });
      c.multiplyScalar(1 / ring.length);
      pos.push(c.x, c.y, z); uvs.push(.5, .5);
      for (let j = 0; j < NV; j++) { pos.push(ring[j].x, ring[j].y, z); uvs.push(j / NV, 0); }
      for (let j = 0; j < NV; j++) {
        const a = base, b = base + 1 + j, d = base + 1 + (j + 1) % NV;
        if (flip) low.push(a, d, b); else low.push(a, b, d);
      }
    }
    cap(NU, true); cap(0, false);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(low.concat(up));
    g.addGroup(0, low.length, 0);
    g.addGroup(low.length, up.length, 1);
    g.computeVertexNormals();
    const n = g.attributes.normal.array;
    BN = [];
    for (let i = 0; i <= NU; i++) {
      const row = [];
      for (let j = 0; j < NV; j++) {
        const k = (i * NV + j) * 3;
        row.push(new THREE.Vector3(n[k], n[k + 1], n[k + 2]));
      }
      BN.push(row);
    }
    return g;
  }

  /* 蒙皮子面片：与车身型面 100% 贴合（玻璃 / 饰板） */
  function patchGeo(z0, z1, j0, j1, off) {
    const i0 = Math.max(0, Math.round((z0 - CAR_Z0) / (CAR_Z1 - CAR_Z0) * NU));
    const i1 = Math.min(NU, Math.round((z1 - CAR_Z0) / (CAR_Z1 - CAR_Z0) * NU));
    const pos = [], uvs = [], idx = [];
    const cols = j1 - j0 + 1;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const jj = ((j % NV) + NV) % NV;
        const p = BP[i][jj], nn = BN[i][jj];
        pos.push(p.x + nn.x * off, p.y + nn.y * off, p.z + nn.z * off);
        uvs.push((j - j0) / Math.max(1, cols - 1), (i - i0) / Math.max(1, i1 - i0));
      }
    }
    for (let i = 0; i < i1 - i0; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j, b = a + 1, c = (i + 1) * cols + j, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function ribbon(pts, hw, off) {
    const pos = [], uvs = [], idx = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i].p, n = pts[i].n;
      const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(pts.length - 1, i + 1)].p;
      const t = new THREE.Vector3().subVectors(b, a);
      if (t.lengthSq() < 1e-9) t.copy(up);
      t.normalize();
      const side = new THREE.Vector3().crossVectors(t, n).normalize().multiplyScalar(hw);
      const q0 = p.clone().addScaledVector(n, off).add(side);
      const q1 = p.clone().addScaledVector(n, off).sub(side);
      pos.push(q0.x, q0.y, q0.z, q1.x, q1.y, q1.z);
      uvs.push(0, i / (pts.length - 1), 1, i / (pts.length - 1));
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function srf(z, j) {
    const i = clamp(Math.round((z - CAR_Z0) / (CAR_Z1 - CAR_Z0) * NU), 0, NU);
    const jj = ((j % NV) + NV) % NV;
    return { p: BP[i][jj], n: BN[i][jj] };
  }
  function srfLine(z0, z1, j, n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(srf(z0 + (z1 - z0) * (i / (n - 1)), j));
    return out;
  }
  function sideJ(j, sx) { return sx > 0 ? j : NV - j; }

  /* 在蒙皮上按 (z, y) 取点：用于轮眉这类需要同时贴合高度与长度方向的部件 */
  function srfAtY(z, y, sx, outer) {
    const i = clamp(Math.round((z - CAR_Z0) / (CAR_Z1 - CAR_Z0) * NU), 0, NU);
    const src = outer ? BPOUT : BP;
    let best = 0, bd = 1e9;
    for (let j = 0; j < NV; j++) {
      const jj = ((sideJ(j, sx) % NV) + NV) % NV;
      const d = Math.abs(src[i][jj].y - y);
      if (d < bd) { bd = d; best = j; }
    }
    const jj = ((sideJ(best, sx) % NV) + NV) % NV;
    return { p: src[i][jj].clone(), n: BN[i][jj] };
  }

  /* ---- 玻璃开口：车身壳体在这些区域不生成面，形成真正的窗洞 ----
     A 柱斜线 z=1.34 → 0.55；C 柱斜线 z=-1.06 → -1.52 */
  function glassTopFront(z) { return JGLASS0 + (JGLASS1 - JGLASS0) * clamp((1.34 - z) / 0.79, 0, 1); }
  function glassTopRear(z) { return JGLASS0 + (JGLASS1 - JGLASS0) * clamp((z + 1.52) / 0.46, 0, 1); }

  function inGlassOpening(z, j) {
    const jn = ((j % NV) + NV) % NV, jm = (NV - jn) % NV;
    if (z >= 0.56 && z <= 1.30) {
      const t = glassTopFront(z);
      if ((jn >= JGLASS0 && jn <= t) || (jm >= JGLASS0 && jm <= t)) return true;
    }
    if (z >= -1.50 && z <= 0.22) {
      const t = glassTopRear(z);
      if ((jn >= JGLASS0 && jn <= t) || (jm >= JGLASS0 && jm <= t)) return true;
    }
    if (z >= 0.62 && z <= 1.26 && jn >= JGLASS1 - 4 && jn <= NV - JGLASS1 + 4) return true;
    if (z >= -2.18 && z <= -1.58 && jn >= JGLASS1 - 3 && jn <= NV - JGLASS1 + 3) return true;
    if (z >= -1.30 && z <= -0.88 && jn >= JTOP - 3 && jn <= JTOP + 3) return true;
    if (z >= -0.72 && z <= -0.30 && jn >= JTOP - 3 && jn <= JTOP + 3) return true;
    return false;
  }

  /* 变高度玻璃面片：每行上界随 z 变化 → A 柱 / C 柱斜切边 */
  function taperGeo(z0, z1, jBot, topAt, off, sx) {
    const i0 = Math.max(0, Math.round((z0 - CAR_Z0) / (CAR_Z1 - CAR_Z0) * NU));
    const i1 = Math.min(NU, Math.round((z1 - CAR_Z0) / (CAR_Z1 - CAR_Z0) * NU));
    const cols = JGLASS1 - jBot + 1;
    const pos = [], uvs = [], idx = [];
    for (let i = i0; i <= i1; i++) {
      const z = CAR_Z0 + (CAR_Z1 - CAR_Z0) * (i / NU);
      const jt = clamp(Math.round(topAt(z)), jBot, JGLASS1);
      for (let j = 0; j < cols; j++) {
        const jj = ((sideJ(Math.min(jBot + j, jt), sx) % NV) + NV) % NV;
        const pp = BP[i][jj], nn = BN[i][jj];
        pos.push(pp.x + nn.x * off, pp.y + nn.y * off, pp.z + nn.z * off);
        uvs.push(j / (cols - 1), (i - i0) / Math.max(1, i1 - i0));
      }
    }
    for (let i = 0; i < i1 - i0; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j, b = a + 1, c = (i + 1) * cols + j, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    gg.setIndex(idx);
    gg.computeVertexNormals();
    return gg;
  }

  function buildBody() {
    const g = new THREE.Group();

    const shell = new THREE.Mesh(buildBodyShell(), [M.paintLower, M.paintUpper]);
    shell.castShadow = true; shell.receiveShadow = true;
    g.add(shell);

    /* ---- 玻璃：蒙皮子面片，与开口完全贴合 ---- */
    const GL = 0.012;
    [1, -1].forEach(function (sx) {
      const jb = sideJ(JGLASS0, sx) > sideJ(JGLASS1, sx) ? JGLASS0 : JGLASS0;
      put(g, taperGeo(0.56, 1.30, JGLASS0, glassTopFront, GL, sx), M.glass, [0, 0, 0]);   // 前门（A 柱切角）
      put(g, taperGeo(-1.50, 0.22, JGLASS0, glassTopRear, GL, sx), M.glass, [0, 0, 0]);   // 后门（C 柱切角）
      // 窗洞内框（亮黑，位于玻璃内侧，形成 30 mm 窗框边）
      put(g, taperGeo(0.56, 1.30, JGLASS0 - 3, function (z) { return glassTopFront(z) + 3; }, 0.004, sx), M.pillar, [0, 0, 0]);
      put(g, taperGeo(-1.50, 0.22, JGLASS0 - 3, function (z) { return glassTopRear(z) + 3; }, 0.004, sx), M.pillar, [0, 0, 0]);
    });
    put(g, patchGeo(0.62, 1.26, JGLASS1 - 4, NV - JGLASS1 + 4, GL), M.glassWind, [0, 0, 0]);
    put(g, patchGeo(-2.18, -1.58, JGLASS1 - 3, NV - JGLASS1 + 3, GL), M.glassDark, [0, 0, 0]);
    put(g, patchGeo(-1.30, -0.88, JTOP - 3, JTOP + 3, 0.014), M.sunroof, [0, 0, 0]);
    put(g, patchGeo(-0.72, -0.30, JTOP - 3, JTOP + 3, 0.014), M.sunroof, [0, 0, 0]);  // 全景天窗

    /* ---- 斜 A 柱 / C 柱 + 窗框镀铬 + B 柱亮黑 ---- */
    function slopePillar(zA, zB, jA, jB, sx, n) {
      const line = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        line.push(srf(zA + (zB - zA) * t, sideJ(Math.round(jA + (jB - jA) * t), sx)));
      }
      return line;
    }
    [1, -1].forEach(function (sx) {
      // A 柱：cowl(z=1.30) → 车顶前缘(z=0.57)
      put(g, ribbon(slopePillar(1.34, 0.55, JGLASS0 - 1, JGLASS1 + 1, sx, 22), 0.040, 0.010),
          M.paintUpper, M.paintUpper, [0, 0, 0]);
      // C 柱：车顶后缘(z=-1.50) → 后轮拱上方(z=-1.05)
      put(g, ribbon(slopePillar(-1.52, -1.06, JGLASS1 + 1, JGLASS0 - 1, sx, 20), 0.055, 0.016), M.paintUpper, [0, 0, 0]);
      // 窗框镀铬（下沿 + 上沿）
      [sideJ(JGLASS0, sx), sideJ(JGLASS1 + 1, sx)].forEach(function (j) {
        put(g, ribbon(srfLine(0.74, 1.20, j, 22), 0.021, 0.018), M.chrome, [0, 0, 0]);
        put(g, ribbon(srfLine(-1.46, 0.18, j, 34), 0.021, 0.018), M.chrome, [0, 0, 0]);
      });
      // B 柱亮黑
      const b0 = sideJ(JGLASS0, sx), b1 = sideJ(JGLASS1, sx);
      put(g, patchGeo(0.17, 0.35, Math.min(b0, b1), Math.max(b0, b1), 0.016), M.pillar, [0, 0, 0]);
      [0.165, 0.355].forEach(function (bz) {
        const ln = [];
        for (let j = JGLASS0 - 1; j <= JGLASS1 + 1; j++) ln.push(srf(bz, sideJ(j, sx)));
        put(g, ribbon(ln, 0.010, 0.019), M.chrome, [0, 0, 0]);
      });
    });

    /* ---- 座舱内衬：仅为透过玻璃的视觉，不参与拾取与拆解 ---- */
    const lining = new THREE.Group();
    put(lining, softBox(1.44, 0.03, 2.62, 0.12), M.headliner, [0, 1.435, -0.30]);
    [1, -1].forEach(function (sx) {
      put(lining, softBox(0.56, 0.72, 0.19, 0.08), M.seatLining, [sx * 0.40, 1.00, 0.58]);   // 前排靠背
      put(lining, softBox(0.56, 0.78, 0.19, 0.08), M.seatLining, [sx * 0.40, 1.02, -0.60]);  // 后排靠背
      put(lining, softBox(0.50, 0.42, 0.50, 0.07), M.seatLining, [sx * 0.40, 0.66, 0.74]);   // 前排坐垫
      put(lining, softBox(0.52, 0.40, 0.56, 0.07), M.seatLining, [sx * 0.40, 0.64, -1.02]);  // 后排坐垫
    });
    put(lining, softBox(1.72, 0.26, 0.42, 0.09), M.dashLining, [0, 0.90, 1.02]);             // 仪表台
    put(lining, softBox(1.62, 0.34, 0.14, 0.06), M.seatLining, [0, 1.00, -1.60]);            // 后窗台
    put(lining, softBox(1.50, 0.02, 2.10, 0.06), M.dashLining, [0, 0.50, -0.30]);            // 地毯
    lining.traverse(function (o) { if (o.isMesh) { o.userData.noBox = true; o.userData.noPick = true; } });
    g.add(lining);

    /* ---- 腰线饰条 / 侧裙镀铬 / 门缝 ---- */
    [1, -1].forEach(function (sx) {
      put(g, ribbon(srfLine(-2.12, 2.32, sideJ(JBELT, sx), 50), 0.009, 0.008), M.chrome, [0, 0, 0]);
      put(g, ribbon(srfLine(-1.90, 1.98, sideJ(3 * PER, sx), 44), 0.024, 0.008), M.chrome, [0, 0, 0]);
      [1.30, 0.20, -1.08].forEach(function (z) {
        const line = [];
        for (let j = 3; j <= JGLASS1 + 2; j++) line.push(srf(z, sideJ(j, sx)));
        put(g, ribbon(line, 0.006, 0.007), M.seam, [0, 0, 0]);
      });
    });

    /* ---- 隐藏式门把手（与腰线下沿齐平） ---- */
    [1, -1].forEach(function (sx) {
      [0.40, -0.74].forEach(function (z) {
        const q = srf(z, sideJ(JBELT - 2, sx));
        const bar = put(g, new THREE.BoxGeometry(0.030, 0.024, 0.17), M.chrome,
          [q.p.x + q.n.x * 0.010, q.p.y + q.n.y * 0.010, q.p.z + q.n.z * 0.010]);
        bar.lookAt(bar.position.x + q.n.x, bar.position.y + q.n.y, bar.position.z + q.n.z);
      });
    });

    /* ---- 后视镜（含连杆与转向灯） ---- */
    [1, -1].forEach(function (sx) {
      const a = srf(0.90, sideJ(JGLASS0 - 2, sx));
      const arm = put(g, new THREE.BoxGeometry(0.19, 0.040, 0.055), M.paintUpper,
        [(a.p.x + sx * 0.06) * 1.0, 1.035, 0.885], [0, 0, -sx * 0.10]);
      arm.castShadow = true;
      const cap = put(g, softBox(0.19, 0.105, 0.080, 0.030), M.paintUpper, [sx * 1.10, 1.045, 0.845]);
      cap.castShadow = true;
      put(g, new THREE.PlaneGeometry(0.165, 0.078), M.mirror, [sx * 1.132, 1.048, 0.850], [0, -sx * Math.PI / 2, 0]);
      put(g, new THREE.BoxGeometry(0.011, 0.013, 0.10), M.lamp, [sx * 1.075, 0.988, 0.815]);
    });

    /* ---- 直瀑式镀铬格栅（迈巴赫专属） ---- */
    const gz = 2.725, gy = 0.50;
    put(g, flatPlateGeo(1.02, 0.46, 0.09, 0.05), M.paintLower, [0, gy, gz - 0.02], [Math.PI / 2, 0, 0]);
    put(g, new THREE.BoxGeometry(1.06, 0.05, 0.045), M.chrome, [0, gy + 0.255, gz + 0.02], [0.10, 0, 0]);
    put(g, new THREE.BoxGeometry(1.06, 0.05, 0.045), M.chrome, [0, gy - 0.255, gz + 0.02], [0.10, 0, 0]);
    [1, -1].forEach(function (sx) {
      put(g, new THREE.BoxGeometry(0.05, 0.52, 0.045), M.chrome, [sx * 0.515, gy, gz + 0.02], [0.10, 0, 0]);
    });
    for (let i = 0; i < 19; i++) {
      const x = -0.475 + i * 0.0528;
      put(g, new THREE.BoxGeometry(0.026, 0.44, 0.030), M.chrome, [x, gy, gz + 0.022], [0.08, 0, 0]);
      put(g, new THREE.BoxGeometry(0.026, 0.44, 0.014), M.chromeDark, [x + 0.0264, gy, gz + 0.006], [0.08, 0, 0]);
    }
    put(g, cyl(0.007, 0.011, 0.095, 14), M.chrome, [0, 1.005, 2.30]);           // 立标支柱
    put(g, cyl(0.013, 0.013, 0.012, 16), M.chrome, [0, 0.955, 2.30]);            // 底座
    put(g, new THREE.TorusGeometry(0.030, 0.0055, 8, 28), M.chrome, [0, 1.075, 2.30], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.011, 0.011, 0.010, 16), M.chrome, [0, 1.075, 2.30], [Math.PI / 2, 0, 0]);
    put(g, new THREE.BoxGeometry(0.22, 0.006, 0.012), M.chrome, [0, 0.968, 2.16], [0.10, 0, 0]);

    /* ---- DIGITAL LIGHT 大灯 ---- */
    [1, -1].forEach(function (sx) {
      const hz = 2.655, hy = 0.655;
      put(g, softBox(0.50, 0.17, 0.10, 0.03), M.lampHousing, [sx * 0.60, hy, hz]);
      put(g, new THREE.BoxGeometry(0.46, 0.034, 0.02), M.lampDRL, [sx * 0.60, hy + 0.060, hz + 0.05], [0.12, 0, 0]);
      for (let i = 0; i < 3; i++) {
        put(g, cyl(0.036, 0.036, 0.032, 16), M.lamp, [sx * (0.46 + i * 0.14), hy - 0.005, hz + 0.045], [Math.PI / 2, 0, 0]);
        put(g, new THREE.TorusGeometry(0.038, 0.006, 6, 20), M.chrome, [sx * (0.46 + i * 0.14), hy - 0.005, hz + 0.058], [0, 0, 0]);
      }
      put(g, new THREE.BoxGeometry(0.48, 0.018, 0.02), M.lampDRL, [sx * 0.60, hy - 0.068, hz + 0.05], [0.12, 0, 0]);
    });
    put(g, softBox(1.24, 0.26, 0.22, 0.09), M.paintLower, [0, 0.22, 2.70]);
    put(g, new THREE.BoxGeometry(1.20, 0.030, 0.04), M.chrome, [0, 0.135, 2.755], [0.14, 0, 0]);
    [1, -1].forEach(function (sx) {
      put(g, softBox(0.34, 0.18, 0.06, 0.03), M.trim, [sx * 0.44, 0.28, 2.745], [0.14, 0, 0]);
      put(g, new THREE.BoxGeometry(0.30, 0.014, 0.02), M.chrome, [sx * 0.44, 0.375, 2.762], [0.14, 0, 0]);
    });

    /* ---- 尾灯 + 贯穿饰条 + 排气 ---- */
    [1, -1].forEach(function (sx) {
      put(g, softBox(0.52, 0.15, 0.10, 0.03), M.tailHousing, [sx * 0.44, 0.66, -2.700]);
      put(g, new THREE.BoxGeometry(0.46, 0.055, 0.02), M.tail, [sx * 0.44, 0.685, -2.760], [0.06, 0, 0]);
      put(g, new THREE.BoxGeometry(0.30, 0.030, 0.02), M.tail, [sx * 0.40, 0.615, -2.760], [0.06, 0, 0]);
    });
    put(g, new THREE.BoxGeometry(1.32, 0.032, 0.028), M.chrome, [0, 0.66, -2.757], [0.06, 0, 0]);
    put(g, new THREE.BoxGeometry(0.66, 0.11, 0.03), M.trim, [0, 0.42, -2.752]);
    put(g, softBox(1.42, 0.26, 0.22, 0.09), M.paintLower, [0, 0.24, -2.70]);
    put(g, new THREE.BoxGeometry(1.36, 0.028, 0.04), M.chrome, [0, 0.145, -2.752], [0.14, 0, 0]);
    [1, -1].forEach(function (sx) {
      put(g, cyl(0.048, 0.056, 0.10, 20), M.chrome, [sx * 0.42, 0.26, -2.745], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.042, 0.042, 0.10, 20), M.chromeDark, [sx * 0.42, 0.26, -2.790], [Math.PI / 2, 0, 0]);
    });

    /* ---- 轮眉：沿开口边缘的翼子板卷边 ---- */
    ARCH.forEach(function (a) {
      [1, -1].forEach(function (sx) {
        const pts = [];
        for (let i = 0; i <= 34; i++) {
          const ang = Math.PI * (i / 34);
          const rr = a[1] * 0.60;
          const y = 0.356 + Math.sin(ang) * rr;
          const z = a[0] + Math.cos(ang) * (rr * 1.32);
          pts.push(srfAtY(z, y, sx, true));
        }
        put(g, ribbon(pts, 0.016, 0.005), M.paintLower, [0, 0, 0]);
      });
    });

    /* ---- 鲨鱼鳍 / 油箱盖 / C 柱双 M 徽标 ---- */
    put(g, softBox(0.075, 0.10, 0.26, 0.03), M.paintUpper, [0, 1.545, -1.30]);
    [1, -1].forEach(function (sx) {
      const q = srf(-1.12, sideJ(JBELT - 3, sx));
      const b = put(g, new THREE.PlaneGeometry(0.13, 0.13), M.badge,
        [q.p.x + q.n.x * 0.011, q.p.y + q.n.y * 0.011, q.p.z + q.n.z * 0.011]);
      b.lookAt(b.position.x + q.n.x, b.position.y + q.n.y, b.position.z + q.n.z);
    });

    return g;
  }

  /* ============================================================
     06 · 02 M279 V12 双涡轮增压发动机
     ============================================================ */
  function buildEngine() {
    const g = new THREE.Group();
    const cy = 0.50, cz = 1.98;

    // 曲轴箱 + 油底壳
    put(g, softBox(0.32, 0.18, 0.82, 0.06), M.engineBlock, [0, cy - 0.20, cz]);
    put(g, softBox(0.38, 0.10, 0.76, 0.05), M.engineCover, [0, cy - 0.32, cz]);

    // 左右缸排（V 60°）
    [1, -1].forEach(side => {
      const bank = new THREE.Group();
      put(bank, new THREE.BoxGeometry(0.18, 0.28, 0.70), M.engineBlock, [0, 0, 0]);
      put(bank, new THREE.BoxGeometry(0.22, 0.11, 0.72), M.engineHead, [0, 0.18, 0]);
      for (let i = 0; i < 6; i++) {
        put(bank, new THREE.BoxGeometry(0.18, 0.032, 0.10), M.engineCover, [0, 0.25, -0.29 + i * 0.116]);
        put(bank, cyl(0.026, 0.026, 0.028, 12), M.chrome, [0, 0.275, -0.29 + i * 0.116]);
      }
      bank.position.set(side * 0.11, cy + 0.05, cz);
      bank.rotation.z = -side * 0.52;
      g.add(bank);
    });

    // 进气歧管
    put(g, softBox(0.24, 0.14, 0.66, 0.05), M.engineCover, [0, cy + 0.24, cz]);
    for (let i = 0; i < 6; i++) {
      [1, -1].forEach(side => {
        put(g, cyl(0.022, 0.022, 0.11, 10), M.carbon, [side * 0.09, cy + 0.27, cz - 0.26 + i * 0.104], [0, 0, side * 0.5]);
      });
    }

    // 双涡轮 + 排气歧管
    [1, -1].forEach(side => {
      const tx = side * 0.40, tz = cz - 0.28;
      put(g, new THREE.TorusGeometry(0.072, 0.042, 10, 22), M.turbo, [tx, cy + 0.01, tz], [0, Math.PI / 2, 0]);
      put(g, cyl(0.056, 0.056, 0.10, 18), M.turbo, [tx, cy + 0.01, tz], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.030, 0.030, 0.14, 14), M.chrome, [tx * 1.1, cy + 0.14, tz + 0.06], [0.4, 0, 0]);
      for (let i = 0; i < 3; i++) {
        tubeBetween(g, new THREE.Vector3(side * 0.16, cy + 0.08, cz + 0.22 - i * 0.15),
          new THREE.Vector3(tx * 0.92, cy + 0.04, tz + 0.04), 0.024, M.exhaust, 8);
      }
    });

    // 前端轮系
    [[0.10, 0.5], [0.14, -0.05], [0.07, -0.42]].forEach(([r, dy]) => {
      put(g, cyl(r, r, 0.05, 20), M.chrome, [0, cy + dy - 0.06, cz + 0.50], [Math.PI / 2, 0, 0]);
    });
    put(g, new THREE.BoxGeometry(0.05, 0.40, 0.03), M.rubber, [0.16, cy - 0.04, cz + 0.50]);

    // V12 铭牌
    put(g, new THREE.PlaneGeometry(0.22, 0.08), M.badge, [0, cy + 0.34, cz + 0.10], [-Math.PI / 2 + 0.6, 0, 0]);

    return g;
  }

  /* ============================================================
     07 · 03 传动与四驱系统
     ============================================================ */
  function buildDrivetrain() {
    const g = new THREE.Group();
    const y = 0.42;

    // 变速箱本体
    [[1.00, 0.198], [0.70, 0.182], [0.40, 0.158], [0.15, 0.134]].forEach(([z, r]) => {
      put(g, cyl(r, r * 0.94, 0.30, 20), M.gearbox, [0, y, z], [Math.PI / 2, 0, 0]);
    });
    put(g, softBox(0.30, 0.10, 0.60, 0.05), M.engineCover, [0, y - 0.20, 0.55]);

    // 分动箱
    put(g, softBox(0.30, 0.26, 0.26, 0.05), M.gearbox, [0, y - 0.02, -0.10]);
    put(g, cyl(0.13, 0.13, 0.10, 18), M.gearbox, [0.18, y - 0.02, -0.10], [0, 0, Math.PI / 2]);

    // 传动轴（两段）
    tubeBetween(g, new THREE.Vector3(0, y - 0.06, -0.26), new THREE.Vector3(0, y - 0.06, -0.80), 0.045, M.shaft, 12);
    put(g, new THREE.SphereGeometry(0.065, 14, 12), M.shaft, [0, y - 0.06, -0.82]);
    put(g, cyl(0.05, 0.05, 0.10, 14), M.shaft, [0, y - 0.06, -0.94], [Math.PI / 2, 0, 0]);
    tubeBetween(g, new THREE.Vector3(0, y - 0.06, -0.98), new THREE.Vector3(0, y - 0.06, -1.38), 0.042, M.shaft, 12);
    put(g, new THREE.SphereGeometry(0.062, 14, 12), M.shaft, [0, y - 0.06, -1.40]);

    // 后差速器
    put(g, new THREE.SphereGeometry(0.145, 18, 14), M.gearbox, [0, y - 0.06, ZR]);
    put(g, cyl(0.11, 0.11, 0.34, 18), M.gearbox, [0, y - 0.06, ZR], [0, 0, Math.PI / 2]);
    [1, -1].forEach(sx => {
      put(g, cyl(0.075, 0.075, 0.10, 16), M.shaft, [sx * 0.30, y - 0.06, ZR], [0, 0, Math.PI / 2]);
    });

    // 前差速器
    put(g, new THREE.SphereGeometry(0.125, 16, 12), M.gearbox, [0, y - 0.06, ZF - 0.20]);
    put(g, cyl(0.10, 0.10, 0.30, 16), M.gearbox, [0, y - 0.06, ZF - 0.20], [0, 0, Math.PI / 2]);

    return g;
  }

  /* ============================================================
     08 · 04 / 05 悬挂总成
     ============================================================ */
  function suspensionSet(rear) {
    const g = new THREE.Group();
    const zc = rear ? ZR : ZF;
    const trk = rear ? CAR.TRACK_R : CAR.TRACK_F;
    const y = CAR.WHEEL_R;

    // 副车架
    [1, -1].forEach(sx => {
      tubeBetween(g, new THREE.Vector3(sx * 0.42, y - 0.24, zc + (rear ? 0.22 : -0.20)),
        new THREE.Vector3(sx * 0.42, y - 0.24, zc - (rear ? 0.22 : -0.20)), 0.035, M.suspDark, 10);
    });
    tubeBetween(g, new THREE.Vector3(-0.42, y - 0.24, zc + (rear ? 0.18 : -0.16)),
      new THREE.Vector3(0.42, y - 0.24, zc + (rear ? 0.18 : -0.16)), 0.032, M.suspDark, 10);
    tubeBetween(g, new THREE.Vector3(-0.42, y - 0.24, zc - (rear ? 0.18 : -0.16)),
      new THREE.Vector3(0.42, y - 0.24, zc - (rear ? 0.18 : -0.16)), 0.032, M.suspDark, 10);

    [1, -1].forEach(sx => {
      const knuckle = new THREE.Vector3(sx * (trk - 0.05), y, zc);

      if (!rear) {
        tubeBetween(g, new THREE.Vector3(sx * 0.16, y - 0.30, zc + 0.26), knuckle, 0.030, M.susp, 10);
        tubeBetween(g, new THREE.Vector3(sx * 0.16, y - 0.30, zc - 0.26), knuckle, 0.030, M.susp, 10);
        tubeBetween(g, new THREE.Vector3(sx * 0.20, y + 0.24, zc + 0.20), new THREE.Vector3(sx * (trk - 0.05), y + 0.18, zc), 0.026, M.susp, 10);
        tubeBetween(g, new THREE.Vector3(sx * 0.20, y - 0.08, zc + 0.10), new THREE.Vector3(sx * (trk - 0.06), y - 0.05, zc + 0.16), 0.022, M.susp, 8);
      } else {
        [[0.20, -0.26, 0.28], [0.20, -0.26, -0.30], [0.26, 0.22, 0.20], [0.16, -0.10, 0.34], [0.30, -0.02, -0.24]].forEach(a => {
          tubeBetween(g, new THREE.Vector3(sx * a[0], y + a[1], zc + a[2]), knuckle, 0.024, M.susp, 8);
        });
        tubeBetween(g, new THREE.Vector3(sx * 0.22, y - 0.10, zc - 0.12), new THREE.Vector3(sx * (trk - 0.10), y - 0.08, zc - 0.08), 0.040, M.suspDark, 10);
        put(g, cyl(0.055, 0.055, 0.16, 14), M.susp, [sx * 0.34, y - 0.10, zc - 0.10], [0, 0, Math.PI / 2]);
      }

      // 转向节 / 轮毂座
      put(g, cyl(0.085, 0.085, 0.10, 16), M.susp, [sx * (trk - 0.05), y, zc], [0, 0, Math.PI / 2]);
      put(g, cyl(0.05, 0.05, 0.14, 12), M.chromeDark, [sx * (trk - 0.02), y, zc], [0, 0, Math.PI / 2]);

      // 空气弹簧 + 减振
      const sx2 = sx * (trk - 0.14);
      put(g, cyl(0.085, 0.085, 0.06, 16), M.chromeDark, [sx2, y + 0.30, zc]);
      for (let i = 0; i < 4; i++) {
        put(g, new THREE.TorusGeometry(0.088, 0.030, 8, 20), M.airSpring, [sx2, y + 0.24 - i * 0.055, zc], [Math.PI / 2, 0, 0]);
      }
      put(g, cyl(0.042, 0.042, 0.30, 14), M.chromeDark, [sx2, y + 0.10, zc]);
      put(g, cyl(0.062, 0.062, 0.16, 14), M.suspDark, [sx2, y - 0.06, zc]);
      put(g, cyl(0.062, 0.062, 0.02, 14), M.chromeDark, [sx2, y + 0.335, zc]);
    });

    // 防倾杆
    tubeBetween(g, new THREE.Vector3(-(trk - 0.16), y - 0.16, zc - (rear ? 0.30 : -0.26)),
      new THREE.Vector3(trk - 0.16, y - 0.16, zc - (rear ? 0.30 : -0.26)), 0.022, M.susp, 10);

    return g;
  }

  /* ============================================================
     09 · 06 制动系统
     ============================================================ */
  function buildBrakes() {
    const g = new THREE.Group();
    const y = CAR.WHEEL_R;
    const spread = [];
    [[CAR.TRACK_F, ZF, 0.195, 0.040], [-CAR.TRACK_F, ZF, 0.195, 0.040],
     [CAR.TRACK_R, ZR, 0.180, 0.032], [-CAR.TRACK_R, ZR, 0.180, 0.032]].forEach(([x, z, r, th]) => {
      const set = new THREE.Group();
      const disc = put(set, cyl(r, r, th, 36), M.brakeDisc, [0, 0, 0], [0, 0, Math.PI / 2]);
      disc.castShadow = true;
      put(set, cyl(r * 0.62, r * 0.62, th + 0.03, 24), M.chromeDark, [0, 0, 0], [0, 0, Math.PI / 2]);
      put(set, new THREE.BoxGeometry(0.07, 0.16, 0.30), M.caliper, [0, r * 0.72, -0.02]);
      put(set, new THREE.BoxGeometry(0.075, 0.05, 0.10), M.accent, [0, r * 0.90, -0.02]);
      set.position.set(x, y, z);
      set.userData.home = new THREE.Vector3(x, y, z);
      set.userData.out = new THREE.Vector3(Math.sign(x) * 0.92, -0.30, Math.sign(z) * 0.30).normalize().multiplyScalar(1.35);
      g.add(set);
      spread.push(set);
    });
    g.userData.spread = spread;
    return g;
  }

  /* ============================================================
     10 · 07 车轮总成
     ============================================================ */
  function buildWheels() {
    const g = new THREE.Group();
    const spread = [];
    /* 前 255/40 R20（9J×20，Ø712 mm） 后 285/35 R20（10J×20，Ø707.5 mm） */
    const SF = { R: 0.3560, hw: 0.1275, rh: 0.1143 };
    const SR = { R: 0.3538, hw: 0.1425, rh: 0.1270 };

    function makeWheel(sp, sx) {
      const w = new THREE.Group();
      const sgn = sx > 0 ? -1 : 1;          // Lathe 轴向 → x；左轮整体镜像
      const R = sp.R, hw = sp.hw, rh = sp.rh, rr = 0.254;

      const tp = [
        [rr * 0.97, -hw * 0.90], [rr * 1.02, -hw], [R * 0.93, -hw * 0.98],
        [R * 0.985, -hw * 0.74], [R, 0], [R * 0.985, hw * 0.74],
        [R * 0.93, hw * 0.98], [rr * 1.02, hw], [rr * 0.97, hw * 0.90],
      ].map(function (v) { return new THREE.Vector2(v[0], v[1]); });
      const tyre = put(w, new THREE.LatheGeometry(tp, 44), M.tyre);
      tyre.rotation.z = sgn * Math.PI / 2;
      tyre.castShadow = true;

      const rp = [
        [0.148, -rh * 0.96], [0.206, -rh], [0.242, -rh * 0.92], [0.252, -rh * 0.55],
        [0.254, -rh * 0.18], [0.254, rh * 0.30], [0.249, rh * 0.74], [0.234, rh], [0.150, rh],
      ].map(function (v) { return new THREE.Vector2(v[0], v[1]); });
      const rim = put(w, new THREE.LatheGeometry(rp, 44), M.rim);
      rim.rotation.z = sgn * Math.PI / 2;

      // 20 辐条锻造轮毂
      const holder = new THREE.Group();
      const spokeGeo = new THREE.BoxGeometry(0.028, 0.180, 0.026);
      for (let i = 0; i < 20; i++) {
        const pv = new THREE.Group();
        pv.rotation.x = i / 20 * TAU;
        const s2 = new THREE.Mesh(spokeGeo, M.rim);
        s2.position.y = 0.155;
        pv.add(s2);
        holder.add(pv);
      }
      w.add(holder);

      const lip = put(w, new THREE.TorusGeometry(0.246, 0.013, 8, 36), M.rim);
      lip.rotation.y = Math.PI / 2;
      const ring2 = put(w, new THREE.TorusGeometry(0.150, 0.010, 6, 28), M.rim);
      ring2.rotation.y = Math.PI / 2;
      put(w, cyl(0.070, 0.078, 0.042, 24), M.rim, [sx * rh * 0.32, 0, 0], [0, 0, Math.PI / 2]);
      put(w, new THREE.PlaneGeometry(0.095, 0.095), M.badge,
        [sx * (rh * 0.32 + 0.022), 0, 0], [0, sx * Math.PI / 2, 0]);
      put(w, cyl(0.008, 0.008, 0.05, 10), M.chromeDark, [0, -0.235, 0], [0, 0, 0.35]);
      return w;
    }

    [[CAR.TRACK_F, ZF, SF], [-CAR.TRACK_F, ZF, SF], [CAR.TRACK_R, ZR, SR], [-CAR.TRACK_R, ZR, SR]].forEach(function (cfg) {
      const x = cfg[0], z = cfg[1], sp = cfg[2];
      const wheel = makeWheel(sp, Math.sign(x));
      wheel.position.set(x, sp.R, z);
      wheel.userData.home = new THREE.Vector3(x, sp.R, z);
      wheel.userData.out = new THREE.Vector3(Math.sign(x) * 0.92, -0.30, Math.sign(z) * 0.30).normalize().multiplyScalar(1.25);
      g.add(wheel);
      spread.push(wheel);
    });
    g.userData.spread = spread;
    return g;
  }

  /* ============================================================
     11 · 08 座舱与前排
     ============================================================ */
  function seat(w, d, h, mat, matDark) {
    const s = new THREE.Group();
    put(s, softBox(w, 0.14, d, 0.06), mat, [0, 0, 0]);
    const back = put(s, softBox(w, h, 0.16, 0.07), mat, [0, h / 2 + 0.04, -d / 2 + 0.08]);
    back.rotation.x = -0.16;
    put(s, softBox(w * 0.62, 0.16, 0.12, 0.05), mat, [0, h + 0.06, -d / 2 + 0.02]);
    put(s, softBox(w * 0.96, 0.08, d * 0.9, 0.04), matDark, [0, -0.10, 0]);
    return s;
  }

  function buildCabin() {
    const g = new THREE.Group();

    // 仪表台
    put(g, softBox(1.78, 0.28, 0.50, 0.08), M.leatherDark, [0, 0.80, 1.14]);
    put(g, softBox(1.78, 0.09, 0.40, 0.05), M.leather, [0, 0.93, 1.18]);
    put(g, new THREE.BoxGeometry(1.20, 0.06, 0.05), M.wood, [0, 0.88, 0.92]);

    // 12.8 英寸 OLED 中控屏 + 12.3 英寸仪表屏
    put(g, new THREE.PlaneGeometry(0.30, 0.20), M.screen, [0.10, 0.89, 0.92], [-0.30, 0, 0]).userData.noBox = true;
    put(g, new THREE.PlaneGeometry(0.28, 0.13), M.screen, [-0.34, 0.91, 0.88], [-0.42, 0.10, 0]).userData.noBox = true;

    // 方向盘
    const sw = new THREE.Group();
    put(sw, new THREE.TorusGeometry(0.185, 0.022, 10, 28), M.leatherDark);
    put(sw, new THREE.TorusGeometry(0.185, 0.022, 10, 28), M.wood);
    [0, 2.1, 4.2].forEach(a => {
      put(sw, new THREE.BoxGeometry(0.16, 0.028, 0.02), M.wood, [Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0], [0, 0, a]);
    });
    put(sw, cyl(0.062, 0.062, 0.03, 18), M.leather, [0, 0, 0], [Math.PI / 2, 0, 0]);
    put(sw, new THREE.PlaneGeometry(0.07, 0.07), M.badge, [0, 0, 0.017]);
    sw.position.set(-0.34, 0.86, 0.74);
    sw.rotation.x = -0.42;
    g.add(sw);

    // 中控台
    put(g, softBox(0.34, 0.22, 1.10, 0.05), M.leatherDark, [0, 0.62, 0.56]);
    put(g, new THREE.BoxGeometry(0.30, 0.03, 0.62), M.wood, [0, 0.74, 0.56]);
    put(g, cyl(0.045, 0.045, 0.04, 16), M.chrome, [0, 0.76, 0.80]);

    // 前排座椅
    [[-0.42], [0.42]].forEach(([x]) => {
      const s = seat(0.52, 0.54, 0.62, M.leather, M.leatherDark);
      s.position.set(x, 0.56, 0.38);
      g.add(s);
    });

    // A 柱 + 门内衬
    [1, -1].forEach(sx => {
      const pillar = put(g, new THREE.BoxGeometry(0.09, 0.52, 0.10), M.leatherDark, [sx * 0.72, 1.02, 0.86]);
      pillar.rotation.z = sx * 0.24;
      put(g, softBox(0.10, 0.72, 1.05, 0.05), M.leather, [sx * 0.78, 0.80, 0.44]);
      put(g, new THREE.BoxGeometry(0.06, 0.14, 0.40), M.wood, [sx * 0.77, 0.88, 0.50]);
    });

    return g;
  }

  /* ============================================================
     12 · 09 后排行政舱
     ============================================================ */
  function buildRearSuite() {
    const g = new THREE.Group();

    // 双独立行政座椅
    [[-0.46], [0.46]].forEach(([x]) => {
      const s = new THREE.Group();
      put(s, softBox(0.56, 0.16, 0.58, 0.07), M.leather, [0, 0, 0]);
      const back = put(s, softBox(0.56, 0.70, 0.20, 0.08), M.leather, [0, 0.36, -0.26]);
      back.rotation.x = -0.35;
      put(s, softBox(0.40, 0.19, 0.14, 0.06), M.leather, [0, 0.70, -0.34]);
      put(s, softBox(0.52, 0.10, 0.44, 0.05), M.leather, [0, 0.10, 0.42]).rotation.x = 0.5;
      put(s, softBox(0.48, 0.08, 0.30, 0.04), M.leatherDark, [0, -0.06, 0.62]);
      [1, -1].forEach(side => {
        put(s, softBox(0.14, 0.66, 0.16, 0.05), M.leatherDark, [side * 0.24, 0.36, -0.24]);
      });
      s.position.set(x, 0.56, -0.80);
      g.add(s);
    });

    // 中央通道：冷藏箱 + 温感杯架 + 折叠小桌板
    put(g, softBox(0.34, 0.30, 0.90, 0.06), M.leatherDark, [0, 0.62, -0.38]);
    put(g, new THREE.BoxGeometry(0.30, 0.04, 0.56), M.wood, [0, 0.78, -0.38]);
    put(g, softBox(0.26, 0.26, 0.34, 0.04), M.chromeDark, [0, 0.62, -0.80]);
    put(g, new THREE.BoxGeometry(0.24, 0.02, 0.30), M.trim, [0, 0.78, -0.80]);
    [1, -1].forEach(sx => {
      put(g, cyl(0.045, 0.045, 0.08, 14), M.chrome, [sx * 0.09, 0.80, -0.16]);
    });
    const table = put(g, softBox(0.50, 0.03, 0.34, 0.03), M.wood, [0, 0.92, -0.08]);
    table.rotation.x = -0.12;
    // Robbe & Berking 银质香槟杯
    [1, -1].forEach(sx => {
      put(g, cyl(0.032, 0.022, 0.10, 14), M.chrome, [sx * 0.10, 0.86, -0.48]);
      put(g, cyl(0.020, 0.020, 0.07, 12), M.chrome, [sx * 0.10, 0.84, -0.48]);
    });

    // 后排双娱乐屏
    [1, -1].forEach(sx => {
      put(g, new THREE.PlaneGeometry(0.30, 0.18), M.screen, [sx * 0.30, 0.92, 0.00], [-0.20, 0, 0]).userData.noBox = true;
    });

    // 后排门内衬 + 遮阳帘
    [1, -1].forEach(sx => {
      put(g, softBox(0.10, 0.70, 0.95, 0.05), M.leather, [sx * 0.78, 0.80, -0.88]);
      put(g, new THREE.BoxGeometry(0.06, 0.12, 0.38), M.wood, [sx * 0.77, 0.88, -0.88]);
      put(g, new THREE.BoxGeometry(0.03, 0.34, 0.62), M.leatherDark, [sx * 0.79, 1.06, -0.88]);
    });

    put(g, new THREE.BoxGeometry(1.60, 0.02, 1.20), M.leatherDark, [0, 0.40, -0.58]);

    return g;
  }

  /* ============================================================
     13 · 10 智驾与电气系统
     ============================================================ */
  function buildADAS() {
    const g = new THREE.Group();

    // 前风挡感知模块
    put(g, softBox(0.32, 0.13, 0.15, 0.03), M.sensor, [0, 1.22, 0.86]);
    [1, -1].forEach(sx => {
      put(g, cyl(0.045, 0.045, 0.06, 14), M.chromeDark, [sx * 0.10, 1.16, 0.80], [0.3, 0, 0]);
    });

    // 前格栅毫米波雷达
    put(g, cyl(0.10, 0.10, 0.06, 20), M.sensor, [0, 0.36, 2.58], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.07, 0.07, 0.02, 20), M.accent, [0, 0.36, 2.62], [Math.PI / 2, 0, 0]);

    // 四角环视摄像头
    [[0.86, 2.26], [-0.86, 2.26], [0.88, -2.36], [-0.88, -2.36]].forEach(([x, z]) => {
      put(g, softBox(0.08, 0.07, 0.09, 0.02), M.sensor, [x, 0.94, z]);
      put(g, cyl(0.022, 0.022, 0.02, 12), M.chromeDark, [x * 1.01, 0.94, z], [0, 0, Math.PI / 2]);
    });

    // 超声波雷达
    for (let i = 0; i < 4; i++) {
      const t = -0.42 + i * 0.28;
      put(g, cyl(0.018, 0.018, 0.014, 10), M.sensor, [t, 0.44, 2.66], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.018, 0.018, 0.014, 10), M.sensor, [t, 0.42, -2.68], [Math.PI / 2, 0, 0]);
    }

    // 48 V 电池 + DC/DC + 保险盒
    put(g, softBox(0.44, 0.20, 0.28, 0.04), M.battery48, [0, 0.72, -1.96]);
    put(g, new THREE.BoxGeometry(0.40, 0.03, 0.24), M.chromeDark, [0, 0.83, -1.96]);
    put(g, softBox(0.26, 0.16, 0.20, 0.03), M.sensor, [0.42, 0.72, -1.96]);
    put(g, softBox(0.26, 0.16, 0.20, 0.03), M.sensor, [-0.42, 0.72, -1.96]);
    [1, -1].forEach(sx => {
      put(g, cyl(0.03, 0.03, 0.05, 10), M.chrome, [sx * 0.10, 0.86, -1.96]);
    });

    // 主线束
    const wire = [
      new THREE.Vector3(0.15, 0.62, -0.90), new THREE.Vector3(0.20, 0.58, -1.30),
      new THREE.Vector3(0.12, 0.60, -1.75), new THREE.Vector3(0.05, 0.66, -1.94),
    ];
    put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 24, 0.022, 6, false), M.rubber);
    put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire.map(p => p.clone().add(new THREE.Vector3(-0.30, 0.01, 0)))), 24, 0.018, 6, false), M.rubber);

    return g;
  }

  /* ============================================================
     14 · 场景
     ============================================================ */
  function initScene() {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(W, H) < 720 ? 1.5 : 2));
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.20;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 80);
    clock = new THREE.Clock();
    raycaster = new THREE.Raycaster();

    initMaterials();
    initEnvironment();
    initLights();
    initFloor();
  }

  /* RGBE (Radiance) 解码：把内嵌的 HDRI base64 还原成线性 Float32 RGBA */
  function decodeRGBE(b64, w, h) {
    const bin = atob(b64);
    const n = w * h;
    const out = new Float32Array(n * 4);
    let p = 0;
    for (let i = 0; i < n; i++) {
      const r = bin.charCodeAt(p), g = bin.charCodeAt(p + 1), b = bin.charCodeAt(p + 2), e = bin.charCodeAt(p + 3);
      p += 4;
      const k = i * 4;
      if (e === 0) { out[k] = 0; out[k + 1] = 0; out[k + 2] = 0; out[k + 3] = 1; continue; }
      const f = Math.pow(2, e - 136);          // 2^(E-128) / 256
      out[k] = r * f; out[k + 1] = g * f; out[k + 2] = b * f; out[k + 3] = 1;
    }
    return out;
  }

  function initEnvironment() {
    const HDRI = window.MAYBACH_HDRI;
    if (HDRI) {
      const data = decodeRGBE(HDRI.data, HDRI.w, HDRI.h);
      const tex = new THREE.DataTexture(data, HDRI.w, HDRI.h, THREE.RGBAFormat, THREE.FloatType);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.LinearSRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const rt = pmrem.fromEquirectangular(tex);
      scene.environment = rt.texture;
      scene.userData.envIsHDRI = true;
      tex.dispose();
      pmrem.dispose();
      return;
    }
    const cc = document.createElement('canvas');
    cc.width = 1024; cc.height = 512;
    const x = cc.getContext('2d');

    const lg = x.createLinearGradient(0, 0, 0, 512);
    lg.addColorStop(0, '#3a3b3f');
    lg.addColorStop(.28, '#171a1e');
    lg.addColorStop(.54, '#090a0c');
    lg.addColorStop(1, '#040507');
    x.fillStyle = lg; x.fillRect(0, 0, 1024, 512);

    /* 拉伸椭圆柔光：车漆长条高光的来源 */
    function soft(cx, cy, rx, ry, a, rgb) {
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
      g.addColorStop(.5, 'rgba(' + rgb + ',' + (a * 0.62) + ')');
      g.addColorStop(.82, 'rgba(' + rgb + ',' + (a * 0.16) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.save(); x.translate(cx, cy); x.scale(rx, ry);
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore();
    }
    // 顶部主光箱（左前）与副光箱（右）
    soft(280, 64, 250, 24, 0.86, '242,246,250');
    soft(768, 92, 200, 26, 0.42, '226,232,240');
    // 车顶上方横贯窄光带 —— 车身肩线 / 车顶的长高光
    soft(520, 146, 470, 13, 0.26, '234,240,248');
    soft(520, 210, 620, 10, 0.20, '228,236,246');
    // 侧后轮廓光
    soft(62, 232, 210, 150, 0.17, '222,232,244');
    soft(972, 246, 230, 165, 0.22, '172,202,228');
    // 赤道亮带：提升车身侧面 / 玻璃的反射层次
    soft(512, 300, 640, 26, 0.30, '236,240,246');
    soft(300, 340, 380, 22, 0.16, '200,214,230');
    // 地面漫反射
    soft(512, 468, 540, 62, 0.12, '126,126,132');

    const envTex = new THREE.CanvasTexture(cc);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(envTex);
    scene.environment = rt.texture;
    envTex.dispose();
    pmrem.dispose();
  }

  function initLights() {
    scene.add(new THREE.HemisphereLight(0xb4bcc8, 0x0a0a0c, 0.25));

    const key = new THREE.DirectionalLight(0xf4f7fc, 1.30);
    key.position.set(4.2, 7.5, 5.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -4.6;
    key.shadow.camera.right = 4.6;
    key.shadow.camera.top = 4.6;
    key.shadow.camera.bottom = -4.6;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 22;
    key.shadow.bias = -0.0009;
    key.shadow.normalBias = 0.012;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xd8e4f0, 0.35);
    fill.position.set(-6.5, 3.2, -2.5);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xc6d6ec, 0.65);
    rim.position.set(1.2, 1.8, -7.5);
    scene.add(rim);

    const top = new THREE.DirectionalLight(0xf2f4f8, 0.25);
    top.position.set(-2.0, 8.5, -2.5);
    scene.add(top);

    const front = new THREE.DirectionalLight(0xeef2f8, 0.35);
    front.position.set(1.6, 1.6, 8.0);
    scene.add(front);
  }

  function initFloor() {
    const gridMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(0x6b6152) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'varying vec2 vUv; uniform vec3 uColor;',
        'void main(){',
        '  vec2 p = (vUv - 0.5) * 2.0;',
        '  float r = length(p);',
        '  float mask = smoothstep(1.0, 0.22, r);',
        '  vec2 uv = vUv * 26.0;',
        '  vec2 g = abs(fract(uv + 0.5) - 0.5);',
        '  float l = 1.0 - smoothstep(0.0, 0.03, min(g.x, g.y));',
        '  vec2 g2 = abs(fract(vUv * 6.5 + 0.5) - 0.5);',
        '  float l2 = 1.0 - smoothstep(0.0, 0.0022, min(g2.x, g2.y));',
        '  float a = (l * 0.22 + l2 * 0.55) * mask;',
        '  gl_FragColor = vec4(uColor, a * 0.62);',
        '}',
      ].join('\n'),
    });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = -0.004;
    grid.renderOrder = 0;
    scene.add(grid);
    scene.userData.grid = grid;

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.55, transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.receiveShadow = true;
    shadowPlane.renderOrder = 1;
    scene.add(shadowPlane);

    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(7.4, 3.4),
      new THREE.MeshBasicMaterial({ map: textures.contact, transparent: true, opacity: 0.8, depthWrite: false, color: 0x000000 })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.004;
    blob.renderOrder = 2;
    scene.add(blob);

    const ringMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.215, 128), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.006;
    ring.renderOrder = 3;
    scene.add(ring);
    const ring2 = new THREE.Mesh(
      new THREE.RingGeometry(5.0, 5.012, 128, 1, 0, TAU * 0.72),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false })
    );
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.006;
    ring2.renderOrder = 3;
    scene.add(ring2);
    scene.userData.ring = ring2;
  }

  /* ============================================================
     15 · 装配
     ============================================================ */
  function buildModel() {
    PARTS.forEach((part) => {
      let built;
      if (part.id === 'body') built = buildBody();
      else if (part.id === 'engine') built = buildEngine();
      else if (part.id === 'drive') built = buildDrivetrain();
      else if (part.id === 'fsusp') built = suspensionSet(false);
      else if (part.id === 'rsusp') built = suspensionSet(true);
      else if (part.id === 'brake') built = buildBrakes();
      else if (part.id === 'wheel') built = buildWheels();
      else if (part.id === 'cabin') built = buildCabin();
      else if (part.id === 'rear') built = buildRearSuite();
      else built = buildADAS();

      const group = built.isObject3D ? built : built.group;
      const base = new THREE.Vector3(0, 0, 0);
      group.position.copy(base);
      scene.add(group);

      const mod = {
        ...part, group: group, base: base,
        dir: new THREE.Vector3(part.explode[0], part.explode[1], part.explode[2]),
        dist: new THREE.Vector3(part.explode[0], part.explode[1], part.explode[2]).length(),
        anchorLocal: new THREE.Vector3(part.anchor[0], part.anchor[1], part.anchor[2]),
      };
      if (mod.dist > 0) mod.dir.normalize();
      if (mod.id === 'engine') engineModule = mod;
      if (group.userData.spread) {
        const list = group.userData.spread;
        mod.spread = function (e) {
          for (const o of list) o.position.copy(o.userData.home).addScaledVector(o.userData.out, e);
        };
      }

      registerModule(mod);
      modules.push(mod);
      partsById.set(mod.id, mod);
    });
  }

  function registerModule(mod) {
    const cache = new Map();
    mod.group.traverse(o => {
      if (!o.isMesh) return;
      o.userData.pid = mod.id;
      if (!o.userData.noPick) pickables.push(o);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || !mat.isMaterial) continue;
        let rec = cache.get(mat);
        if (!rec) {
          const cm = mat.clone();
          rec = {
            mat: cm,
            baseE: cm.emissive ? cm.emissive.getHex() : 0,
            baseI: cm.emissiveIntensity === undefined ? 1 : cm.emissiveIntensity,
          };
          cache.set(mat, rec);
          if (Array.isArray(o.material)) o.material[i] = cm; else o.material = cm;
        } else {
          if (Array.isArray(o.material)) o.material[i] = rec.mat; else o.material = rec.mat;
        }
      }
    });
    mod.mats = Array.from(cache.values());
  }

  /* ============================================================
     16 · 相机
     ============================================================ */
  /* LAB-SMOOTH v1 */
  const __labExpVel = { v: 0 };

  const cam = {
    theta: 0.62, phi: 1.17, radius: 12.4,
    tTheta: 0.62, tPhi: 1.17, tRadius: 9.2,
    target: new THREE.Vector3(0, 0.78, 0),
    tTarget: new THREE.Vector3(0, 0.78, 0),
    auto: true,
  };

  function updateCamera(dt) {
    LAB.stepCamera(cam, camera, dt, { dragging: dragging, explode: explode, selected: selected, W: W, H: H });
  }

  /* ============================================================
     17 · 交互
     ============================================================ */
  let dragging = false, dragMode = null;
  let lastX = 0, lastY = 0, moved = 0, downT = 0;
  let hovered = null, selected = null;
  let labelsOn = true, gridOn = true;
  let explode = 0, explodeTarget = 0;
  let engineBoost = 0, engineTarget = 0, engineTimer = 0;
  let fps = 60, fpsAcc = 0, fpsCount = 0, hudT = 0;
  let bracket, bracketPulse = 0;
  const pointers = new Map();
  let lastPinch = 0;

  function initInteraction() {
    const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    bracket = new THREE.LineSegments(boxGeo, new THREE.LineBasicMaterial({
      color: ACCENT, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false,
    }));
    bracket.visible = false;
    bracket.renderOrder = 999;
    bracket.frustumCulled = false;
    scene.add(bracket);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', () => { if (!dragging) setHover(null); });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
  }

  function onPointerDown(e) {
    dragMode = (e.button === 2 || e.shiftKey) ? 'pan' : 'orbit';
    dragging = true;
    moved = 0;
    lastX = e.clientX; lastY = e.clientY;
    downT = performance.now();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    canvas.classList.add('dragging');
  }

  function onPointerMove(e) {
    const p = pointers.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pointers.size === 2) {
      const arr = Array.from(pointers.values());
      const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (lastPinch) cam.tRadius = clamp(cam.tRadius * (lastPinch / d), 4, 40);
      lastPinch = d;
      return;
    }
    if (!dragging) { updateHover(e); return; }
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (dragMode === 'orbit') {
      cam.tTheta -= dx * 0.0062;
      cam.tPhi = clamp(cam.tPhi - dy * 0.0052, 0.25, 1.5);
    } else {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      const sc = cam.radius * 0.0016;
      cam.tTarget.addScaledVector(right, -dx * sc).addScaledVector(up, dy * sc);
      cam.tTarget.x = clamp(cam.tTarget.x, -2.5, 2.5);
      cam.tTarget.y = clamp(cam.tTarget.y, -0.5, 2.5);
      cam.tTarget.z = clamp(cam.tTarget.z, -2.5, 2.5);
    }
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinch = 0;
    const wasDrag = moved > 6 || performance.now() - downT > 420;
    dragging = false;
    canvas.classList.remove('dragging');
    try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    if (!wasDrag && e.button !== 2) {
      const hit = pickAt(e.clientX, e.clientY);
      select(hit ? hit.id : null);
    }
    if (pointers.size === 0) dragMode = null;
  }

  function onWheel(e) {
    e.preventDefault();
    cam.tRadius = clamp(cam.tRadius * Math.pow(1.0016, e.deltaY), 4.5, 40);
    cam.auto = false;
    syncToggles();
  }

  function onDblClick(e) {
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) select(hit.id, true, true);
  }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'e') { setExplode(explodeTarget > 0.5 ? 0 : 1); return; }
    if (k === 'r') { resetView(); return; }
    if (k === 'a') { cam.auto = !cam.auto; syncToggles(); return; }
    if (k === 'l') { labelsOn = !labelsOn; if (!labelsOn) showLabels(false); syncToggles(); return; }
    if (k === 'g') { gridOn = !gridOn; scene.userData.grid.visible = gridOn; syncToggles(); return; }
    if (k === 't') { triggerEngine(); return; }
    if (k === 'escape') { select(null); return; }
    if (/^[0-9]$/.test(k)) {
      const idx = k === '0' ? 9 : (parseInt(k, 10) - 1);
      if (PARTS[idx]) select(PARTS[idx].id);
    }
  }

  let hoverRaf = 0, hoverX = 0, hoverY = 0;
  function updateHover(e) {
    hoverX = e.clientX; hoverY = e.clientY;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(function () {
      hoverRaf = 0;
      if (dragging) return;
      const hit = pickAt(hoverX, hoverY);
      if (hit !== hovered) setHover(hit);
      canvas.classList.toggle('hot', !!hit);
    });
  }

  function pickAt(cx, cy) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((cx - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((cy - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    for (const h of hits) {
      if (h.object.userData.noPick) continue;
      const id = h.object.userData.pid;
      if (!id) continue;
      const mod = partsById.get(id);
      if (mod && mod.group.visible) return mod;
    }
    return null;
  }

  function setHover(mod) { hovered = mod; refreshHighlight(); }

  function refreshHighlight() {
    for (const m of modules) {
      const on = m === selected || m === hovered;
      for (const r of m.mats) {
        if (r.baseE !== 0 || !r.mat.emissive) continue;
        if (!on) {
          r.mat.emissive.setHex(0x000000);
          r.mat.emissiveIntensity = r.baseI;
          continue;
        }
        const lv = (m === selected && m === hovered) ? 0.075 : (m === selected ? 0.028 : 0.055);
        r.mat.emissive.setHex(ACCENT);
        r.mat.emissiveIntensity = lv;
      }
    }
  }

  function select(id, focus, keepAuto) {
    const mod = id ? partsById.get(id) : null;
    selected = mod || null;
    refreshHighlight();
    updateListActive();
    if (!mod) {
      bracket.visible = false;
      cam.tTarget.set(0, 0.78, 0);
      cam.tRadius = 9.2;
      renderDetail(null);
      document.getElementById('detail').classList.remove('show');
      return;
    }
    renderDetail(mod);
    document.getElementById('detail').classList.add('show');
    // 内部总成被车身包住，选中时自动拉开一段
    if (['cabin', 'rear', 'engine', 'drive', 'adas'].indexOf(mod.id) >= 0 && explodeTarget < 0.35) {
      setExplode(0.55);
    }
    if (focus !== false) focusOn(mod);
    if (!keepAuto) { cam.auto = false; syncToggles(); }
    bracket.visible = true;
  }

  function focusOn(mod) {
    const box = new THREE.Box3();
    mod.group.updateWorldMatrix(true, true);
    mod.group.traverse(function (o) {
      if (!o.isMesh || o.userData.noBox || o.userData.noPick) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    });
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const len = Math.max(size.x, size.y, size.z);
    cam.tTarget.copy(c);
    cam.tRadius = mod.id === 'body' ? 9.6 : clamp(len * 2.1, 3.4, 12);
  }

  function resetView() {
    cam.tTheta = 0.62; cam.tPhi = 1.17; cam.tRadius = 9.2;
    cam.tTarget.set(0, 0.78, 0);
    cam.auto = true;
    select(null);
  }

  function setExplode(v) {
    explodeTarget = clamp(v, 0, 1);
    const el = document.getElementById('explode');
    el.value = Math.round(explodeTarget * 100);
    el.style.setProperty('--v', (explodeTarget * 100) + '%');
    document.getElementById('expOut').textContent = Math.round(explodeTarget * 100) + '%';
    if (explodeTarget > 0.02) cam.auto = false;
    syncToggles();
  }

  function triggerEngine() {
    if (engineTarget > 0) {
      engineTarget = 0;
      clearTimeout(engineTimer);
    } else {
      engineTarget = 1;
      engineTimer = setTimeout(function () { engineTarget = 0; syncToggles(); }, 4600);
    }
    syncToggles();
  }

  function updateListActive() {
    document.querySelectorAll('.mod').forEach(el => {
      el.classList.toggle('active', !!selected && el.dataset.id === selected.id);
    });
  }

  function syncToggles() {
    document.querySelectorAll('.chip[data-act]').forEach(b => {
      const act = b.dataset.act;
      if (act === 'rotate') b.classList.toggle('on', cam.auto);
      if (act === 'labels') b.classList.toggle('on', labelsOn);
      if (act === 'grid') b.classList.toggle('on', gridOn);
      if (act === 'engine') b.classList.toggle('on', engineTarget > 0);
    });
  }

  /* ============================================================
     18 · UI
     ============================================================ */
  function initUI() {
    const list = document.getElementById('list');
    PARTS.forEach(p => {
      const b = document.createElement('button');
      b.className = 'mod';
      b.dataset.id = p.id;
      b.innerHTML = '<span class="ix">' + p.code + '</span>' +
        '<span class="tx"><span class="n">' + p.name + '</span><span class="e">' + p.en + '</span></span>' +
        '<span class="m">' + p.mass + '<em>kg</em></span>';
      b.addEventListener('click', () => select(p.id));
      b.addEventListener('mouseenter', () => { if (!dragging) setHover(partsById.get(p.id)); });
      b.addEventListener('mouseleave', () => setHover(null));
      list.appendChild(b);
    });

    const ly = document.getElementById('labels');
    const lsv = document.getElementById('leaders');
    const NS = 'http://www.w3.org/2000/svg';
    PARTS.forEach(p => {
      const mod = partsById.get(p.id);
      const el = document.createElement('div');
      el.className = 'lbl';
      el.innerHTML = '<b>' + p.code + '</b><span>' + p.label + '</span>';
      el.addEventListener('click', () => select(p.id));
      el.addEventListener('mouseenter', () => { if (!dragging) setHover(partsById.get(p.id)); });
      el.addEventListener('mouseleave', () => setHover(null));
      ly.appendChild(el);
      const line = document.createElementNS(NS, 'line');
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', '2');
      lsv.appendChild(line); lsv.appendChild(dot);
      if (mod) { mod._lbl = el; mod._line = line; mod._dot = dot; }
    });

    document.getElementById('explode').addEventListener('input', e => {
      setExplode(parseInt(e.target.value, 10) / 100);
    });
    document.getElementById('expUp').addEventListener('click', () => setExplode(Math.round((explodeTarget + 0.1) * 10) / 10));
    document.getElementById('expDown').addEventListener('click', () => setExplode(Math.round((explodeTarget - 0.1) * 10) / 10));

    document.querySelectorAll('.chip[data-act]').forEach(b => {
      b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'rotate') cam.auto = !cam.auto;
        if (act === 'labels') { labelsOn = !labelsOn; if (!labelsOn) showLabels(false); }
        if (act === 'grid') { gridOn = !gridOn; scene.userData.grid.visible = gridOn; }
        if (act === 'engine') triggerEngine();
        if (act === 'reset') resetView();
        syncToggles();
      });
    });

    renderDetail(null);
    setExplode(0);
    syncToggles();
  }

  function renderDetail(mod) {
    const el = document.getElementById('detail');
    if (!mod) {
      el.innerHTML =
        '<div class="dt-head">' +
        '<div class="dt-code">S6</div>' +
        '<div class="dt-ttl"><h2>整车概览</h2><p>MERCEDES-MAYBACH S 680 4MATIC</p></div>' +
        '</div>' +
        '<div class="dt-chips"><span class="pill acc">10 总成</span><span class="pill">2350 kg</span><span class="pill">3396 mm</span></div>' +
        '<div class="ovgrid">' +
        '<div><span>车长</span><b>5470<i>mm</i></b></div>' +
        '<div><span>轴距</span><b>3396<i>mm</i></b></div>' +
        '<div><span>最大功率</span><b>450<i>kW</i></b></div>' +
        '<div><span>峰值扭矩</span><b>900<i>N·m</i></b></div>' +
        '</div>' +
        '<div class="dt-sec"><span>整车参数</span><span class="mono">VEHICLE</span></div>' +
        '<div class="specs">' +
        '<div class="k">车身形式</div><div class="v">4 门 4 座 · 长轴三厢</div>' +
        '<div class="k">发动机</div><div class="v">M279 6.0T V12 双涡轮</div>' +
        '<div class="k">变速箱</div><div class="v">9G-TRONIC 9 挡自动</div>' +
        '<div class="k">驱动形式</div><div class="v">4MATIC 全时四驱</div>' +
        '<div class="k">0-100 km/h</div><div class="v">4.6 s</div>' +
        '<div class="k">最高车速</div><div class="v">250 km/h（电子限速）</div>' +
        '<div class="k">油箱 / 行李厢</div><div class="v">76 L / 495 L</div>' +
        '</div>' +
        '<div class="hintbox">拖动旋转视角，滚轮缩放。<br>点击车身部件或左侧总成查看参数；按 <b>E</b> 展开拆解。</div>';
      return;
    }
    const pct = (mod.mass / TOTAL_MASS * 100).toFixed(1);
    el.innerHTML =
      '<div class="dt-head">' +
      '<div class="dt-code">' + mod.code + '</div>' +
      '<div class="dt-ttl"><h2>' + mod.name + '</h2><p>' + mod.en + '</p></div>' +
      '<button class="dt-x" id="dtClose" aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="dt-chips"><span class="pill acc">' + mod.mass + ' kg</span><span class="pill">' + mod.tag + '</span></div>' +
      '<div class="dt-sec"><span>技术参数</span><span class="mono">SPEC</span></div>' +
      '<div class="specs">' + mod.specs.map(s => '<div class="k">' + s[0] + '</div><div class="v">' + s[1] + '</div>').join('') + '</div>' +
      '<div class="dt-sec"><span>结构说明</span><span class="mono">NOTE</span></div>' +
      '<p class="note">' + mod.note + '</p>' +
      '<div class="massrow"><div class="mline"><span>整车质量占比</span><b>' + pct + '%</b></div>' +
      '<div class="mbar"><i style="width:' + pct + '%"></i></div></div>';
    const close = document.getElementById('dtClose');
    if (close) close.onclick = () => select(null);
  }

  function showLabels(on) {
    modules.forEach(m => {
      if (!on && m._lbl) {
        m._lbl.classList.remove('show');
        m._line.classList.remove('show');
        m._dot.classList.remove('show');
      }
    });
  }

  const _lblAnchor = new THREE.Vector3();
  const _brkBox = new THREE.Box3();
  const _brkTmp = new THREE.Box3();
  const _brkCtr = new THREE.Vector3();
  const _brkSize = new THREE.Vector3();

  function updateLabels() {
    if (!labelsOn) return;
    const items = [];
    const mx = W > 1080 ? 326 : 18;
    const mxr = W > 1080 ? 336 : 18;
    const showAll = explode > 0.05;
    for (const mod of modules) {
      const on = showAll || mod === selected;
      const el = mod._lbl, ln = mod._line, dot = mod._dot;
      if (!el || !ln || !dot) continue;
      if (!on) {
        el.classList.remove('show'); ln.classList.remove('show'); dot.classList.remove('show');
        continue;
      }
      _lblAnchor.copy(mod.anchorLocal);
      mod.group.localToWorld(_lblAnchor);
      _lblAnchor.project(camera);
      if (_lblAnchor.z > 1 || _lblAnchor.z < -1) {
        el.classList.remove('show'); ln.classList.remove('show'); dot.classList.remove('show');
        continue;
      }
      const ax = (_lblAnchor.x * 0.5 + 0.5) * W, ay = (-_lblAnchor.y * 0.5 + 0.5) * H;
      const off = mod.labelOff || [56, 20];
      items.push({
        mod: mod, el: el, ln: ln, dot: dot, ax: ax, ay: ay,
        lx: ax + off[0], ly: ay + off[1], side: off[0] < 0 ? -1 : 1,
      });
    }
    items.sort(function (a, b) { return a.ly - b.ly; });
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.ly = clamp(it.ly, 94, H - 104);
      if (i > 0 && it.ly - items[i - 1].ly < 25) it.ly = items[i - 1].ly + 25;
      it.ly = clamp(it.ly, 94, H - 104);
      it.lx = clamp(it.lx, mx + (it.side < 0 ? 88 : 0), W - mxr - (it.side > 0 ? 8 : 0));
    }
    for (const it of items) {
      it.el.style.transform = 'translate3d(' + it.lx.toFixed(1) + 'px,' + it.ly.toFixed(1) + 'px,0) translate(' +
        (it.side < 0 ? '-100%' : '0') + ',-50%)';
      it.el.classList.add('show');
      it.el.classList.toggle('sel', it.mod === selected);
      it.ln.setAttribute('x1', it.ax.toFixed(1));
      it.ln.setAttribute('y1', it.ay.toFixed(1));
      it.ln.setAttribute('x2', (it.lx + it.side * -8).toFixed(1));
      it.ln.setAttribute('y2', it.ly.toFixed(1));
      it.ln.classList.add('show');
      it.dot.setAttribute('cx', it.ax.toFixed(1));
      it.dot.setAttribute('cy', it.ay.toFixed(1));
      it.dot.classList.add('show');
    }
  }

  function updateBracket(dt) {
    if (!selected) { bracket.visible = false; return; }
    bracket.visible = true;
    _brkBox.makeEmpty();
    selected.group.updateWorldMatrix(true, true);
    selected.group.traverse(function (o) {
      if (!o.isMesh || o.userData.noBox || o.userData.noPick) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      _brkTmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      _brkBox.union(_brkTmp);
    });
    if (!_brkBox.isEmpty()) {
      _brkBox.getCenter(_brkCtr);
      _brkBox.getSize(_brkSize);
      bracket.position.copy(_brkCtr);
      bracket.scale.set(_brkSize.x + 0.08, _brkSize.y + 0.08, _brkSize.z + 0.08);
    }
    bracketPulse += dt;
    bracket.material.opacity = 0.5 + Math.sin(bracketPulse * 2.4) * 0.18;
  }

  function updateHUD(dt) {
    fpsAcc += dt; fpsCount++;
    hudT += dt;
    if (fpsAcc > 0.4) { fps = Math.round(fpsCount / fpsAcc); fpsAcc = 0; fpsCount = 0; }
    if (hudT < 0.12) return;
    hudT = 0;
    const az = ((-cam.theta * 180 / Math.PI) % 360 + 360) % 360;
    const el = 90 - cam.phi * 180 / Math.PI;
    document.getElementById('hudA').textContent =
      'AZ ' + String(Math.round(az)).padStart(3, '0') + '° · EL ' + (el >= 0 ? '+' : '') + Math.round(el) + '°';
    document.getElementById('hudB').textContent =
      'R ' + cam.radius.toFixed(2) + ' m · ' + fps + ' FPS';
  }

  /* ============================================================
     19 · 主循环
     ============================================================ */
  function animate() {
    requestAnimationFrame(animate);
    if (window.__LAB_ACTIVE === false) return; /* LAB-SMOOTH v1 */
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    explode = LAB.smoothDamp(explode, explodeTarget, __labExpVel, 0.22, dt);
    const showInner = explode > 0.015;
    for (const m of modules) {
      m.group.position.copy(m.base).addScaledVector(m.dir, m.dist * explode);
      if (m.spread) m.spread(explode);
      if (INNER.indexOf(m.id) >= 0 && m.group.visible !== showInner) m.group.visible = showInner;
    }

    engineBoost += (engineTarget - engineBoost) * (1 - Math.exp(-dt * 3));
    if (engineModule && engineBoost > 0.005) {
      engineModule.group.position.y += Math.sin(t * 62) * 0.0018 * engineBoost;
    }

    updateCamera(dt);
    updateBracket(dt);
    updateLabels();
    updateHUD(dt);
    if (scene.userData.ring) scene.userData.ring.rotation.z += dt * 0.04;

    renderer.render(scene, camera);
  }

  function onResize() {
    W = window.innerWidth; H = window.innerHeight;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setSize(W, H, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(W, H) < 720 ? 1.5 : 2));
  }

  /* ============================================================
     20 · 启动
     ============================================================ */
  function boot() {
    initScene();
    buildModel();
    initUI();
    initInteraction();
    /* LAB-SMOOTH v1 */
    LAB.bindCamera(cam, canvas, { syncToggles: syncToggles, minRadius: 4.5, maxRadius: 40, rotTheta: 0.0062, rotPhi: 0.0052 });
    animate();

    // 联调 / 深链参数：?explode=100&select=02&still=1&az=1.57&el=1.45&dist=11
    const q = new URLSearchParams(location.search);
    if (q.has('still') || q.has('explode') || q.has('select') || q.has('az')) {
      cam.auto = false;
      syncToggles();
      setTimeout(() => {
        if (q.has('explode')) setExplode((parseFloat(q.get('explode')) || 0) / 100);
        if (q.has('select')) {
          const p = PARTS.find(x => x.code === q.get('select') || x.id === q.get('select'));
          if (p) select(p.id, true);
        }
        if (q.has('az')) { cam.tTheta = parseFloat(q.get('az')); cam.theta = cam.tTheta; }
        if (q.has('el')) { cam.tPhi = parseFloat(q.get('el')); cam.phi = cam.tPhi; }
        if (q.has('dist')) { cam.tRadius = parseFloat(q.get('dist')); cam.radius = cam.tRadius; }
        if (q.has('still')) {
          explode = explodeTarget;
          for (const m of modules) {
            m.group.position.copy(m.base).addScaledVector(m.dir, m.dist * explode);
            if (m.spread) m.spread(explode);
          }
          cam.target.copy(cam.tTarget);
          updateCamera(0.016);
        }
      }, 80);
    }

    setTimeout(() => {
      const l = document.getElementById('loader');
      if (l && !l.classList.contains('err')) {
        l.classList.add('done');
        setTimeout(() => { l.style.display = 'none'; }, 800);
      }
    }, 420);

    window.addEventListener('error', function (e) {
      if (!e || !e.message) return;
      const l = document.getElementById('loader');
      if (l && !l.classList.contains('done')) {
        l.classList.add('err');
        const tx = l.querySelector('.ltx');
        if (tx) tx.innerHTML = '初始化失败：' + e.message;
      }
    });
  }

  try {
    boot();
  } catch (err) {
    const l = document.getElementById('loader');
    if (l) {
      l.classList.add('err');
      const tx = l.querySelector('.ltx');
      if (tx) tx.innerHTML = '初始化失败：' + (err && err.message ? err.message : err);
    }
    console.error(err);
  }
})();
