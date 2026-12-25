/* ============================================================
   FERRARI 458 SPIDER · 赛道动态演示
   ------------------------------------------------------------
   程序化生成的 3.57 km 闭合赛道 + 车辆运动模型 + 遥测 HUD
   · 全部几何 / 贴图现场生成，零外部资源
   · 车辆沿中心线行驶，速度剖面由曲率、抓地、功率共同决定
   · 四种机位：追车 / 车头 / 环绕 / 电影（航点自动布机）
   ============================================================ */
(function () {
  'use strict';
  const T = window.THREE;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ============================================================
     01 · 赛道中心线
     ============================================================ */
  /* 航点（米）· x 向东 / z 向北 · 起终点位于主直道中段，行车方向东 */
  const WP_GP = [
    [  -606.0,  -819.4], [  -600.0,  -819.9], [  -594.0,  -820.0], [  -449.1,  -820.0],
    [  -304.2,  -820.0], [  -159.3,  -820.0], [   -14.3,  -820.0], [   130.6,  -820.0],
    [   275.5,  -820.0], [   420.4,  -820.0], [   565.3,  -820.0], [   710.3,  -820.0],
    [   719.9,  -819.2], [   729.3,  -817.0], [   860.7,  -774.7], [   895.9,  -756.5],
    [   923.2,  -727.9], [   984.0,  -638.3], [  1004.1,  -598.0], [  1012.7,  -553.8],
    [  1017.6,  -471.5], [  1014.5,  -431.2], [  1000.7,  -393.2], [   965.9,  -326.6],
    [   957.5,  -299.4], [   959.5,  -271.0], [   986.9,  -164.2], [   988.2,  -160.1],
    [   989.7,  -156.0], [  1026.3,   -70.6], [  1038.7,   -19.4], [  1033.6,    33.1],
    [  1014.0,   105.2], [  1008.5,   119.2], [   999.9,   131.5], [   917.7,   224.9],
    [   898.4,   242.9], [   875.9,   256.6], [   771.3,   306.9], [   739.1,   318.5],
    [   705.3,   323.2], [   575.3,   327.5], [   560.2,   326.7], [   545.4,   323.2],
    [   472.1,   298.9], [   444.0,   276.5], [   437.1,   241.2], [   450.8,   157.5],
    [   451.4,   150.0], [   450.7,   142.5], [   434.6,    47.2], [   427.1,    21.2],
    [   413.9,    -2.5], [   338.5,  -108.1], [   328.7,  -118.3], [   316.4,  -125.4],
    [   222.1,  -163.2], [   201.2,  -165.3], [   182.4,  -156.0], [   130.7,  -108.8],
    [   115.9,   -87.6], [   111.9,   -62.1], [   118.7,    40.1], [   121.8,    59.5],
    [   128.4,    78.1], [   165.6,   158.7], [   168.4,   187.3], [   153.1,   211.5],
    [   122.9,   235.7], [    87.6,   255.2], [    47.9,   262.0], [   -45.3,   262.0],
    [   -59.7,   260.6], [   -73.7,   256.6], [  -166.5,   220.3], [  -180.2,   215.8],
    [  -194.4,   213.1], [  -242.7,   206.6], [  -286.8,   191.2], [  -321.2,   159.8],
    [  -361.2,   104.8], [  -371.0,    89.4], [  -378.6,    72.9], [  -423.4,   -43.1],
    [  -431.6,   -59.0], [  -442.8,   -72.8], [  -522.8,  -152.8], [  -541.1,  -168.4],
    [  -561.8,  -180.9], [  -676.7,  -238.3], [  -698.0,  -252.3], [  -715.6,  -270.9],
    [  -792.5,  -373.8], [  -808.3,  -401.5], [  -817.1,  -432.2], [  -837.5,  -561.5],
    [  -838.3,  -589.6], [  -832.0,  -617.0], [  -799.1,  -705.6], [  -787.0,  -727.7],
    [  -769.2,  -745.5], [  -706.2,  -792.4], [  -678.4,  -807.9], [  -647.4,  -815.3],
  ];

  /* LAYOUT v1 · 极速环道：两条 8 km 直道 + 两端 R=800 m 高速倾斜弯，整圈约 21 km。
     直道曲率≈0，速度剖面直接给到厂方极速；大半径弯限速约 400 km/h，
     车几乎不必收油，适合做极速与暖胎测试。倾斜弯用 BANK 提高有效侧向抓地。
     LAB-V3 v1: 4 km -> 8 km，给 445 km/h 的车留出跑到 vEq 的距离。 */
  const LAYOUT = (function () {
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
  const BANK = LAYOUT === 'oval' ? 1.55 : (IS_LONG ? 1.30 : 1.0);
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
  function bankY(lat) { return lat * BANK_SLOPE; }
  const SPEED_STRAIGHT = 8000, SPEED_R = 800;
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
  const WP = LAYOUT === 'oval' ? WP_OVAL :
    (IS_LONG ? WP_SPEED : WP_GP);
  const SPEED_CORNER_NAMES = ['东环 · 高速倾斜弯', '西环 · 高速倾斜弯'];

  const PATH = {
    N: 2400, halfW: 7.5, len: 0,
    pts: [], tan: [], side: [], curv: [], cum: [], vProf: null,
    lat: null, nx: null, nz: null,
    cornerAt: [], corners: [],
  };
  const LINE_OUT = { lat: 0, nx: 0, nz: 0 };

  const _at = { p: new T.Vector3(), tan: new T.Vector3(), side: new T.Vector3(), k: 0 };
  /* 每帧复用：updateCamera 每帧 new 一个 Vector3，60 fps 下就是一分钟 3600 个
     垃圾对象，GC 的尖峰正好落在最不该卡的那一帧上。 */
  const _camWant = new T.Vector3();
  const _camFwd = new T.Vector3();
  const _camTmp = new T.Vector3();     /* 车头机位的 localToWorld 目标 */
  const _camLead = new T.Vector3();    /* 电影机位的看向点 */

  function buildPath() {
    /* LAB-V3 v1: 21 km needs proportionally more samples so the spacing
       stays at ~3.6 m (the old 13 km lap used 3600). 5800 is 1.61x, not a
       doubling - tangents/curvature stay accurate without inflating the
       per-frame arrays. deco stays 1.8: speedRefs is one draw call and its
       instance capacity is derived from PATH.len, so nothing can overflow. */
    if (IS_LONG) PATH.N = 5800;
    PATH.deco = IS_LONG ? 1.8 : 1;
    const curve = new T.CatmullRomCurve3(
      WP.map(p => new T.Vector3(p[0], 0, p[1])), true, 'centripetal', 0.5);
    const raw = curve.getSpacedPoints(PATH.N);
    const N = PATH.N;
    for (let i = 0; i < N; i++) PATH.pts.push(raw[i].clone());

    for (let i = 0; i < N; i++) {
      const a = PATH.pts[(i - 1 + N) % N], b = PATH.pts[(i + 1) % N];
      const t = new T.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
      PATH.tan.push(t);
      PATH.side.push(new T.Vector3(t.z, 0, -t.x).normalize());
    }

    let s = 0;
    for (let i = 0; i < N; i++) {
      PATH.cum.push(s);
      const a = PATH.pts[i], b = PATH.pts[(i + 1) % N];
      s += Math.hypot(b.x - a.x, b.z - a.z);
    }
    PATH.len = s;

    /* 有符号曲率：左转为正 */
    const ds = PATH.len / N;
    const rawK = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const t0 = PATH.tan[(i - 1 + N) % N], t1 = PATH.tan[(i + 1) % N];
      rawK[i] = (t0.x * t1.z - t0.z * t1.x) / (2 * ds);
    }
    for (let i = 0; i < N; i++) {
      let acc = 0;
      for (let k = -5; k <= 5; k++) acc += rawK[(i + k + N) % N];
      PATH.curv.push(acc / 11);
    }

    /* 弯道区段 */
    let inC = false, st = 0;
    /* LAYOUT v1: R=800 turns are far gentler than the GP hairpins; without
       a looser threshold the oval would report zero corners. */
    const lim = LAYOUT === 'oval' ? 1 / 2500 :
      (IS_LONG ? 1 / 900 : 1 / 155);
    for (let i = 0; i < N; i++) {
      const lo = Math.abs(PATH.curv[i]) > lim;
      if (lo && !inC) { inC = true; st = i; }
      if (!lo && inC) {
        inC = false;
        if (i - st > 6) PATH.corners.push([st, i]);
      }
    }
    if (inC && N - st > 6) PATH.corners.push([st, N - 1]);
    PATH.corners.forEach(([a, b]) => {
      let m = 0;
      for (let i = a; i <= b; i++) if (Math.abs(PATH.curv[i]) > Math.abs(m)) m = PATH.curv[i];
      PATH.cornerAt.push({ s0: a * ds, s1: b * ds, k: m, apex: (a + b) / 2 * ds });
    });
  }

  /* 取 s 处的中心线信息（复用对象，勿保存引用） */
  function at(s) {
    const L = PATH.len;
    s = ((s % L) + L) % L;
    const f = (s / L) * PATH.N;
    const i = Math.floor(f) % PATH.N, u = f - Math.floor(f), j = (i + 1) % PATH.N;
    _at.p.copy(PATH.pts[i]).lerp(PATH.pts[j], u);
    _at.tan.copy(PATH.tan[i]).lerp(PATH.tan[j], u).normalize();
    _at.side.copy(PATH.side[i]).lerp(PATH.side[j], u).normalize();
    _at.k = lerp(PATH.curv[i], PATH.curv[j], u);
    return _at;
  }

  function cornerName(s) {
    for (let i = 0; i < PATH.cornerAt.length; i++) {
      const c = PATH.cornerAt[i];
      const names = LAYOUT === 'oval' ? OVAL_CORNER_NAMES :
        (IS_LONG ? SPEED_CORNER_NAMES : CORNER_NAMES);
      if (s >= c.s0 - 6 && s <= c.s1 + 6) return { name: names[i] || ('T' + (i + 1)), idx: i + 1 };
    }
    return null;
  }
  const CORNER_NAMES = [
    'T1 · 高速左弯', 'T2 · 右向折返', 'T3 · 出弯加速', 'T4 · 高速左弯',
    'T5 · 北段弯', 'T6 · 内场发夹', 'T7 · 折返组合', 'T8 · 复合弯',
    'T9 · 西段大弯', 'T10 · 大回转', 'T11 · 收尾弯', 'T12 · 起终点弯',
  ];

  /* ============================================================
     02 · 程序化贴图
     ============================================================ */
  function makeTex(w, h, draw, srgb) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    draw(x, w, h);
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (srgb !== false) t.colorSpace = T.SRGBColorSpace;
    /* 沥青是 15 m 一循环、草地 520 次重复，掠射角下的 mip 选择稍有偏差就
       糊成一片灰。各向异性 16 让远处路面纹理还能看出颗粒与接缝方向，
       代价是斜视角最多 16 次采样 —— 只在贴地视线里生效，独显完全吃得下。 */
    t.anisotropy = QUALITY === 'high' ? 16 : QUALITY === 'low' ? 4 : 8;
    return t;
  }
  function noise(x, w, h, n, base, spread, alpha) {
    for (let i = 0; i < n; i++) {
      const g = base + Math.random() * spread | 0;
      x.fillStyle = 'rgba(' + g + ',' + (g + 1) + ',' + (g + 3) + ',' + alpha + ')';
      x.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
    }
  }

  const TEX = {};
  function buildTEX() {
    TEX.asphalt = makeTex(512, 512, (x, w, h) => {
      x.fillStyle = '#3a3c40'; x.fillRect(0, 0, w, h);
      noise(x, w, h, 30000, 38, 44, 0.5);
      /* 只保留颗粒与极淡的纵向磨痕，避免平铺出现条带 */
      for (let i = 0; i < 90; i++) {
        const gx = Math.random() * w;
        x.fillStyle = 'rgba(30,31,34,' + (0.03 + Math.random() * 0.04) + ')';
        x.fillRect(gx, 0, 4 + Math.random() * 10, h);
      }
      /* 细密轮胎磨痕：只做很轻的竖纹，避免平铺出补丁感 */
      for (let i = 0; i < 26; i++) {
        const gx = Math.random() * w;
        x.fillStyle = 'rgba(26,26,29,' + (0.04 + Math.random() * 0.05) + ')';
        x.fillRect(gx, 0, 2 + Math.random() * 5, h);
      }
      /* 摊铺缝必须是纵向的：真实赛道由摊铺机沿行车方向一条条铺成。
         横贯全宽的浅色接缝会被读成公路减速带 / 车道标线，非常出戏。
         纵缝同时提供了高速下最好的"路面往后跑"参照。 */
      for (let j = 0; j < 4; j++) {
        const x0 = j * 128 + 10;
        for (let seg = 0; seg < 3; seg++) {
          const sy = seg * (h / 3) + Math.random() * 30;
          const sh = h / 3 - Math.random() * 40;
          const dx = (Math.random() - 0.5) * 2.4;
          x.fillStyle = 'rgba(17,18,21,0.52)';
          x.fillRect(x0 + dx, sy, 3.2, sh);
          x.fillStyle = 'rgba(124,128,134,0.06)';
          x.fillRect(x0 + dx + 3.2, sy, 1.4, sh);
        }
      }
      /* 细碎的石子与补丁：近距离掠过时提供额外的高频颗粒 */
      for (let i = 0; i < 260; i++) {
        const gx = Math.random() * w, gy = Math.random() * h;
        x.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '150,152,156,' : '22,23,26,') + (0.05 + Math.random() * 0.13) + ')';
        x.fillRect(gx, gy, 1 + Math.random() * 2.6, 1 + Math.random() * 2.6);
      }
    });
    TEX.grass = makeTex(512, 512, (x, w, h) => {
      x.fillStyle = '#55643f'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 26000; i++) {
        const g = 62 + Math.random() * 54 | 0;
        x.fillStyle = 'rgba(' + (g * 0.72 | 0) + ',' + g + ',' + (g * 0.55 | 0) + ',' + (0.18 + Math.random() * 0.4) + ')';
        x.fillRect(Math.random() * w, Math.random() * h, 2.2, 2.2);
      }
      /* 割草条纹 */
      for (let i = 0; i < 8; i++) {
        x.fillStyle = i % 2 ? 'rgba(180,200,140,.045)' : 'rgba(20,40,10,.05)';
        x.fillRect(0, i * h / 8, w, h / 8);
      }
    });
    TEX.kerb = makeTex(64, 256, (x, w, h) => {
      x.fillStyle = '#f2f0ea'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#c0392b';
      for (let i = 0; i < 8; i += 2) x.fillRect(0, i * h / 8, w, h / 8);
      x.fillStyle = 'rgba(0,0,0,.13)';
      for (let i = 0; i < 400; i++) x.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
    });
    TEX.wall = makeTex(256, 256, (x, w, h) => {
      /* u 沿高度、v 沿赛道：纹理 x 轴 = 高度，y 轴 = 行车方向。
         真赛道护墙是素混凝土，红色只出现在弯道顶部的反光条上；
         之前 55%~71% 那条大红带，远看像一段段红白围栏。 */
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#c9c5ba'); g.addColorStop(.62, '#c1bdb1');
      g.addColorStop(.68, '#8e3a30'); g.addColorStop(.74, '#9a463a');
      g.addColorStop(.80, '#bab6a9'); g.addColorStop(1, '#8e8a7d');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      /* 混凝土麻面 */
      for (let i = 0; i < 5200; i++) {
        x.fillStyle = 'rgba(' + (Math.random() < .5 ? '70,68,62,' : '250,248,242,') + (0.03 + Math.random() * 0.12) + ')';
        x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
      }
      /* 竖向分隔缝（纹理 y 方向 → 世界中的立柱缝） */
      x.fillStyle = 'rgba(58,56,50,.32)';
      x.fillRect(0, 0, w, 3);
      x.fillRect(0, h / 2 - 1.5, w, 3);
      /* 顶部一道深色压顶 */
      x.fillStyle = 'rgba(40,38,34,.22)';
      x.fillRect(0, 0, w * 0.07, h);
      /* 底部溅泥 */
      const gr = x.createLinearGradient(w * 0.72, 0, w, 0);
      gr.addColorStop(0, 'rgba(60,54,44,0)'); gr.addColorStop(1, 'rgba(56,50,40,.5)');
      x.fillStyle = gr; x.fillRect(w * 0.72, 0, w * 0.28, h);
    });
    TEX.gravel = makeTex(256, 256, (x, w, h) => {
      x.fillStyle = '#b6a98e'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 34000; i++) {
        const g = 128 + Math.random() * 90 | 0;
        x.fillStyle = 'rgba(' + (g + 14) + ',' + (g + 4) + ',' + (g - 24) + ',' + (0.25 + Math.random() * 0.5) + ')';
        x.fillRect(Math.random() * w, Math.random() * h, 1.4 + Math.random() * 2.2, 1.4 + Math.random() * 2.2);
      }
      for (let i = 0; i < 900; i++) {
        x.fillStyle = 'rgba(' + (70 + Math.random() * 40 | 0) + ',' + (66 + Math.random() * 36 | 0) + ',' + (56 + Math.random() * 30 | 0) + ',.35)';
        x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 2 + Math.random() * 5);
      }
    });
    /* 限位桩：x=高度方向（0=地面），画布顶部 = 杆顶 */
    TEX.post = makeTex(32, 128, (x, w, h) => {
      x.fillStyle = '#cfcbc0'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#a8332a'; x.fillRect(0, 0, w, h * 0.15);
      x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(w * 0.62, 0, w * 0.38, h);
      x.fillStyle = 'rgba(60,56,48,.30)'; x.fillRect(0, h * 0.95, w, h * 0.05);
    });
    /* 轮胎墙：纹理 x 轴 = 高度（3 层），y 轴 = 沿赛道一列 */
    TEX.tire = makeTex(96, 32, (x, w, h) => {
      x.fillStyle = '#26262a'; x.fillRect(0, 0, w, h);
      const cols = 3;
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * w / cols, cy = h * 0.5;
        const rx = w / cols * 0.44, ry = h * 0.42;
        x.fillStyle = '#141416';
        x.beginPath(); x.ellipse(cx, cy, ry, rx, 0, 0, TAU); x.fill();
        x.fillStyle = '#0a0a0c';
        x.beginPath(); x.ellipse(cx, cy, ry * 0.62, rx * 0.34, 0, 0, TAU); x.fill();
        x.strokeStyle = 'rgba(210,208,200,.10)'; x.lineWidth = 1.2;
        x.beginPath(); x.ellipse(cx, cy, ry * 0.94, rx * 0.92, 0, 0, TAU); x.stroke();
      }
    });
    /* 兜底网：菱形铁丝网，透明底 + 细钢线。远看会自然消失，近看有实体感 */
    TEX.chain = makeTex(256, 256, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.strokeStyle = 'rgba(158,166,175,0.95)';
      x.lineWidth = 2.0;
      x.beginPath();
      for (let i = -h; i < w + h; i += 11) {
        x.moveTo(i, 0); x.lineTo(i + h, h);
        x.moveTo(i, h); x.lineTo(i + h, 0);
      }
      x.stroke();
      /* 网面自重造成的轻微暗部，避免整片网像白纱 */
      x.globalAlpha = 0.10;
      x.fillStyle = '#2a3138';
      x.fillRect(0, 0, w, h);
      x.globalAlpha = 1;
    });
    /* 赛车线：两条轮胎磨出来的深色轮迹，中间稍浅，边缘完全淡出。
       单色半透明的宽带在直道上会被读成"另一条车道"，有轮迹才像橡胶沉积。 */
    TEX.racing = makeTex(128, 8, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0.00, 'rgba(20,21,25,0)');
      g.addColorStop(0.09, 'rgba(20,21,25,0.26)');
      g.addColorStop(0.20, 'rgba(12,13,17,0.62)');
      g.addColorStop(0.32, 'rgba(5,6,9,0.95)');
      g.addColorStop(0.41, 'rgba(24,25,29,0.34)');
      g.addColorStop(0.50, 'rgba(24,25,29,0.28)');
      g.addColorStop(0.59, 'rgba(24,25,29,0.34)');
      g.addColorStop(0.68, 'rgba(5,6,9,0.95)');
      g.addColorStop(0.80, 'rgba(12,13,17,0.62)');
      g.addColorStop(0.91, 'rgba(20,21,25,0.26)');
      g.addColorStop(1.00, 'rgba(20,21,25,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });

    /* 弯前距离牌：白底黑字，红边 */
    const bdTex = (txt) => makeTex(256, 160, (x, w, h) => {
      x.fillStyle = '#f2efe6'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#b8342a'; x.lineWidth = h * 0.075;
      x.strokeRect(x.lineWidth / 2, x.lineWidth / 2, w - x.lineWidth, h - x.lineWidth);
      x.fillStyle = '#16181b';
      x.font = 'bold ' + Math.round(h * 0.56) + 'px Arial, Helvetica, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(txt, w * 0.5, h * 0.53);
    });
    TEX.bd200 = bdTex('200'); TEX.bd100 = bdTex('100'); TEX.bd50 = bdTex('50');

    TEX.check = makeTex(512, 96, (x, w, h) => {
      const n = 32, cw = w / n, ch = h / 3;
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
        x.fillStyle = (i + j) % 2 ? '#eceae4' : '#15171a';
        x.fillRect(i * cw, j * ch, cw, ch);
      }
    });
    /* 观众：一行一排坐满的人。单块贴图代表约 3 m 宽的看台，
       使用时按看台长度设置 repeat.x；之前 512 px 拉满 78 m，
       人变成 0.4 m 宽 2 cm 高的色块，远看就是一堵砖墙。 */
    TEX.crowd = makeTex(512, 128, (x, w, h) => {
      x.fillStyle = '#20252c'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        x.fillStyle = i % 2 ? '#1b2027' : '#252b33';
        x.fillRect(i * w / 8, 0, w / 8, h);
      }
      const cols = ['#e8e0cf', '#bcc9d8', '#e08a63', '#f0c579', '#8fb2cc', '#d4594a', '#f4f0e6', '#7a8ea6', '#3d4a5c', '#c9b38a'];
      const skins = ['#d8b391', '#c08a63', '#8a5a3c', '#e6c8a8', '#a8764e'];
      const n = 9;
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.10) continue;                    /* 空座 */
        const cx = (i + 0.5) * w / n + (Math.random() - 0.5) * 6;
        const pw = w / n * 0.74;
        const ph = h * (0.56 + Math.random() * 0.28);
        x.fillStyle = cols[(Math.random() * cols.length) | 0];
        x.beginPath();
        x.ellipse(cx, h - ph * 0.40, pw * 0.47, ph * 0.42, 0, 0, TAU);
        x.fill();
        /* 竖起来的手臂/举起的衣物，让轮廓不规则 */
        x.globalAlpha = 0.85;
        x.beginPath();
        x.ellipse(cx + (Math.random() < 0.5 ? -1 : 1) * pw * 0.34, h - ph * 0.72,
          pw * 0.13, ph * 0.26, 0, 0, TAU);
        x.fill();
        x.globalAlpha = 1;
        x.fillStyle = skins[(Math.random() * skins.length) | 0];
        x.beginPath();
        x.arc(cx + (Math.random() - 0.5) * pw * 0.12, h - ph * 0.84, pw * 0.185, 0, TAU);
        x.fill();
      }
      /* 栏杆阴影把整排压暗一档 */
      const g = x.createLinearGradient(0, h, 0, h * 0.40);
      g.addColorStop(0, 'rgba(10,13,18,.55)'); g.addColorStop(1, 'rgba(10,13,18,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    /* 单块赞助商板：底色场 + 压条 + 字样块，横向连续铺贴后成为一条花带 */
    TEX.ad = makeTex(512, 128, (x, w, h) => {
      x.fillStyle = '#f6f4ec'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#1b2027'; x.fillRect(0, 0, w, h * 0.15);
      x.fillStyle = '#b8342a'; x.fillRect(0, h * 0.15, w * 0.40, h * 0.09);
      x.fillStyle = '#23272d';
      x.fillRect(w * 0.06, h * 0.38, w * 0.29, h * 0.17);
      x.fillRect(w * 0.39, h * 0.38, w * 0.15, h * 0.17);
      x.fillRect(w * 0.58, h * 0.38, w * 0.35, h * 0.17);
      x.fillStyle = '#4a5158';
      x.fillRect(w * 0.06, h * 0.63, w * 0.21, h * 0.11);
      x.fillRect(w * 0.31, h * 0.63, w * 0.13, h * 0.11);
      x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(0, h * 0.80, w, h * 0.20);
      x.fillStyle = 'rgba(28,32,38,.55)'; x.fillRect(0, 0, 3, h); x.fillRect(w - 3, 0, 3, h);
    });
    /* 直道大型广告墙：4 块一循环，底色饱和、图形抽象，
       避免整排白板在远景里糊成一道白墙 */
    TEX.adBig = makeTex(1024, 256, (x, w, h) => {
      const pal = [
        ['#12233f', '#e8e3d6', '#9aa7bb'],
        ['#9c2b23', '#f4efe4', '#e0c9a6'],
        ['#e2ddd0', '#1b2027', '#9c2b23'],
        ['#1e3a2e', '#efe8d8', '#c8891f'],
      ];
      for (let i = 0; i < 4; i++) {
        const px = i * w / 4, pw = w / 4;
        const p = pal[i];
        x.fillStyle = p[0]; x.fillRect(px, 0, pw, h);
        /* 顶部压条 */
        x.fillStyle = p[1]; x.globalAlpha = 0.9;
        x.fillRect(px, 0, pw, h * 0.055);
        x.globalAlpha = 1;
        /* 抽象标记：圆 + 条 */
        x.fillStyle = p[1];
        x.beginPath(); x.arc(px + pw * 0.26, h * 0.42, pw * 0.115, 0, TAU); x.fill();
        x.fillRect(px + pw * 0.44, h * 0.33, pw * 0.42, h * 0.075);
        x.fillRect(px + pw * 0.44, h * 0.47, pw * 0.30, h * 0.055);
        x.fillStyle = p[2]; x.globalAlpha = 0.85;
        x.fillRect(px + pw * 0.30, h * 0.63, pw * 0.52, h * 0.035);
        x.globalAlpha = 1;
        /* 底部积灰与接缝 */
        const g = x.createLinearGradient(0, h, 0, h * 0.72);
        g.addColorStop(0, 'rgba(8,10,14,.55)'); g.addColorStop(1, 'rgba(8,10,14,0)');
        x.fillStyle = g; x.fillRect(px, 0, pw, h);
        x.fillStyle = 'rgba(10,12,16,.55)';
        x.fillRect(px, 0, 2.5, h); x.fillRect(px + pw - 2.5, 0, 2.5, h);
      }
    });
    TEX.sign = makeTex(1024, 192, (x, w, h) => {      x.fillStyle = '#0f1216'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(216,169,110,.65)'; x.lineWidth = 4;
      x.strokeRect(10, 10, w - 20, h - 20);
      x.fillStyle = '#f2e2c8';
      x.font = '600 78px "Helvetica Neue",Arial,sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.letterSpacing = '14px';
      x.fillText('458 SPIDER', w / 2, h / 2 - 6);
      x.fillStyle = 'rgba(216,169,110,.85)';
      x.font = '400 26px "Helvetica Neue",Arial,sans-serif';
      x.fillText('START · FINISH', w / 2, h - 46);
    });
    TEX.grid = makeTex(64, 64, (x, w, h) => {
      x.fillStyle = '#1d2024'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(120,140,160,.5)'; x.lineWidth = 1;
      x.strokeRect(.5, .5, w - 1, h - 1);
    });
    TEX.blob = makeTex(128, 128, (x, w, h) => {
      const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,.55)');
      g.addColorStop(.55, 'rgba(0,0,0,.26)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }, false);

    /* ---- 阔叶树（billboard）---- */
    TEX.treeA = makeTex(512, 640, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      const cx = w * 0.5, cyC = h * 0.355;
      const blobs = [];
      for (let i = 0; i < 150; i++) {
        const a = Math.random() * TAU, r = Math.pow(Math.random(), 0.58);
        blobs.push([
          cx + Math.cos(a) * r * w * 0.395,
          cyC + Math.sin(a) * r * h * 0.225,
          22 + Math.random() * 46,
        ]);
      }
      /* 剪影底：轻模糊让枝叶轮廓有毛边，否则近看像贴纸 */
      x.save();
      if ('filter' in x) x.filter = 'blur(6px)';
      x.fillStyle = '#26381b';
      blobs.forEach(([bx, by, rad]) => { x.beginPath(); x.arc(bx, by, rad, 0, TAU); x.fill(); });
      x.restore();
      /* 明暗：source-atop 只在剪影内上色，上/左上亮，下/右暗 */
      x.globalCompositeOperation = 'source-atop';
      const lit = blobs.slice().sort((p, q) => p[1] - q[1]);
      lit.forEach(([bx, by, rad]) => {
        const up = clamp((cyC + h * 0.17 - by) / (h * 0.34), 0, 1);
        const left = clamp((cx - bx) / (w * 0.42), 0, 1);
        const t = clamp(0.18 + up * 0.50 + left * 0.22 + Math.random() * 0.14, 0, 1);
        x.fillStyle = 'rgb(' + Math.round(30 + t * 108) + ',' + Math.round(60 + t * 136) + ',' + Math.round(26 + t * 64) + ')';
        x.beginPath(); x.arc(bx, by, rad * 0.94, 0, TAU); x.fill();
      });
      /* 透光的针叶高光 */
      for (let i = 0; i < 260; i++) {
        x.fillStyle = 'rgba(' + (110 + Math.random() * 70 | 0) + ',' + (140 + Math.random() * 70 | 0) + ',' + (70 + Math.random() * 50 | 0) + ',' + (0.10 + Math.random() * 0.22) + ')';
        x.beginPath();
        x.arc(cx + (Math.random() - 0.5) * w * 0.66, cyC - h * 0.02 + (Math.random() - 0.5) * h * 0.30, 1.6 + Math.random() * 4.2, 0, TAU);
        x.fill();
      }
      x.globalCompositeOperation = 'source-over';
      /* 树干 */
      x.fillStyle = '#4a3a2b';
      x.beginPath();
      x.moveTo(cx - 28, h - 1); x.lineTo(cx - 9, h * 0.52);
      x.lineTo(cx + 9, h * 0.52); x.lineTo(cx + 30, h - 1);
      x.closePath(); x.fill();
      x.strokeStyle = 'rgba(86,68,50,.92)'; x.lineWidth = 5; x.lineCap = 'round';
      x.beginPath(); x.moveTo(cx, h * 0.58); x.lineTo(cx - 34, h * 0.40); x.stroke();
      x.beginPath(); x.moveTo(cx + 2, h * 0.62); x.lineTo(cx + 32, h * 0.46); x.stroke();
    });

    /* ---- 针叶树（billboard）---- */
    TEX.treeB = makeTex(440, 680, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      /* 树干 */
      x.fillStyle = '#43352a';
      x.fillRect(cx - 9, h * 0.66, 18, h * 0.34);
      const L = 6;
      if ('filter' in x) x.filter = 'blur(1.1px)';
      for (let i = L - 1; i >= 0; i--) {
        const t = i / (L - 1);
        const yTop = h * (0.02 + t * 0.60);
        const yBot = h * (0.20 + t * 0.63);
        const halfW = w * (0.075 + t * 0.415);
        x.fillStyle = 'rgb(' + Math.round(26 + t * 50) + ',' + Math.round(56 + t * 92) + ',' + Math.round(28 + t * 42) + ')';
        x.beginPath();
        x.moveTo(cx, yTop);
        x.lineTo(cx + halfW, yBot);
        for (let k = 6; k >= 0; k--) {
          const px = cx - halfW + (k / 6) * halfW * 2;
          const dip = (k % 2 ? 0.088 : 0.028) * h;
          x.lineTo(px, yBot - dip);
        }
        x.closePath(); x.fill();
        /* 左侧受光边 */
        x.fillStyle = 'rgba(' + (86 + t * 46 | 0) + ',' + (116 + t * 44 | 0) + ',' + (58 + t * 30 | 0) + ',.55)';
        x.beginPath();
        x.moveTo(cx, yTop);
        x.lineTo(cx - halfW * 0.92, yBot - 0.03 * h);
        x.lineTo(cx - halfW * 0.34, yBot - 0.04 * h);
        x.lineTo(cx - halfW * 0.10, yTop + (yBot - yTop) * 0.5);
        x.closePath(); x.fill();
      }
      if ('filter' in x) x.filter = 'none';
    });

    /* 灌木：只有树冠没有树干，避免压扁的树变成"蘑菇" */
    TEX.bush = makeTex(360, 260, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      const cx = w * 0.5, cy = h * 0.56;
      const blobs = [];
      for (let i = 0; i < 96; i++) {
        const a = Math.random() * TAU, r = Math.pow(Math.random(), 0.6);
        blobs.push([
          cx + Math.cos(a) * r * w * 0.42,
          cy + Math.sin(a) * r * h * 0.34,
          13 + Math.random() * 30,
        ]);
      }
      x.save();
      if ('filter' in x) x.filter = 'blur(4px)';
      x.fillStyle = '#26381b';
      blobs.forEach(([bx, by, rad]) => { x.beginPath(); x.arc(bx, by, rad, 0, TAU); x.fill(); });
      x.restore();
      x.globalCompositeOperation = 'source-atop';
      blobs.slice().sort((p, q) => p[1] - q[1]).forEach(([bx, by, rad]) => {
        const up = clamp((cy + h * 0.2 - by) / (h * 0.5), 0, 1);
        const t = clamp(0.16 + up * 0.50 + Math.random() * 0.12, 0, 1);
        x.fillStyle = 'rgb(' + Math.round(28 + t * 86) + ',' + Math.round(56 + t * 108) + ',' + Math.round(24 + t * 50) + ')';
        x.beginPath(); x.arc(bx, by, rad * 0.92, 0, TAU); x.fill();
      });
      x.globalCompositeOperation = 'source-over';
    });

    /* 轮胎烟：柔和白色团块 */
    TEX.smoke = makeTex(128, 128, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        const cx = w * (0.24 + Math.random() * 0.52);
        const cy = h * (0.24 + Math.random() * 0.52);
        const rr = w * (0.10 + Math.random() * 0.22);
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
        g.addColorStop(0, 'rgba(255,255,255,0.085)');
        g.addColorStop(0.5, 'rgba(250,252,255,0.040)');
        g.addColorStop(1, 'rgba(240,246,255,0)');
        x.fillStyle = g;
        x.beginPath(); x.arc(cx, cy, rr, 0, TAU); x.fill();
      }
    }, false);

    /* 轮胎烟专用团块：TEX.smoke 是给排气喷焰（加色混合）用的，单层 alpha
       只有 0.085，直接拿来做普通混合的白烟，在深色沥青上几乎全透明 ——
       实测 13 个 1.4 m 的粒子摆好了位置也看不出来。这张把单层 alpha
       提到 0.34，再用 destination-out 把四角磨圆，避免看到方形贴图边缘。 */
    TEX.puff = makeTex(128, 128, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) {
        const cx = w * (0.30 + Math.random() * 0.40);
        const cy = h * (0.30 + Math.random() * 0.40);
        const rr = w * (0.12 + Math.random() * 0.21);
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
        g.addColorStop(0, 'rgba(255,255,255,0.34)');
        g.addColorStop(0.55, 'rgba(246,249,255,0.15)');
        g.addColorStop(1, 'rgba(238,244,255,0)');
        x.fillStyle = g;
        x.beginPath(); x.arc(cx, cy, rr, 0, TAU); x.fill();
      }
      const vg = x.createRadialGradient(w / 2, h / 2, w * 0.20, w / 2, h / 2, w * 0.50);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.72, 'rgba(0,0,0,0.15)');
      vg.addColorStop(1, 'rgba(0,0,0,1)');
      x.globalCompositeOperation = 'destination-out';
      x.fillStyle = vg;
      x.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'source-over';
    }, false);

    /* 路边草丛：单株草叶剪影，用来打断整片草地的平涂感 */
    TEX.tuft = makeTex(160, 180, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.lineCap = 'round';
      for (let i = 0; i < 52; i++) {
        const bx = w * (0.10 + Math.random() * 0.80);
        const bh = h * (0.38 + Math.random() * 0.62);
        const lean = (Math.random() - 0.5) * w * 0.42;
        const g = 86 + Math.random() * 92 | 0;
        x.strokeStyle = 'rgba(' + (g * 0.70 | 0) + ',' + g + ',' + (g * 0.42 | 0) + ',' + (0.70 + Math.random() * 0.30) + ')';
        x.lineWidth = 1.5 + Math.random() * 2.4;
        x.beginPath();
        x.moveTo(bx, h - 1);
        x.quadraticCurveTo(bx + lean * 0.35, h - bh * 0.55, bx + lean, h - bh);
        x.stroke();
      }
    });
  }

  /* ============================================================
     03 · 世界搭建
     ============================================================ */
  let scene, camera, renderer, carRoot, carTilt, partsById, partMods;
  let world = null, sky = null, sun = null, sunTarget = null, ENV_SKY = null, envPrev = null;
  let carBlob = null, headBeams = [], carFX = null;
  /* ---- 画质档位 ----
     阴影相机只罩车周围 52 m，所以纹素密度只跟贴图边长走：
     1024 → 5.1 cm，2048 → 2.5 cm。2.5 cm 下车影边缘才真正锐利到
     能在地面上看出后视镜的轮廓，1024 只能是一团软雾。

     默认 high，不做设备猜测：实测 headless + SwiftShader 软光栅下
     2048² 的阴影 pass 也只是 16 s 出图，真机独显更不必说。
     ?q=auto（1024）/ ?q=low（512）留给极老的核显，也方便画质对照。 */
  const QUALITY = (function () {
    const q = (new URLSearchParams(location.search).get('q') || '').toLowerCase();
    if (q === 'high' || q === 'auto' || q === 'low') return q;
    return 'high';
  })();
  /* 给 app.js 的自适应分辨率用：它先于赛道初始化读这个值 */
  window.__QLEVEL = QUALITY;
  let shadowMap = QUALITY === 'high' ? 2048 : QUALITY === 'low' ? 512 : 1024;
  /* 阴影相机半宽固定 26 m（总宽 52 m）：车长 4.5 m，26 m 足够罩住
     车影与身旁护栏，再往外扩只会摊薄纹素密度。 */
  const SHADOW_R = 26;
  /* 一个阴影像素对应的世界尺寸：2048 档 25.4 mm，1024 档 50.8 mm。
     阴影相机跟车走时必须按这个步长量化，否则车一动采样网格就换一个
     亚像素相位，阴影边缘每秒爬几百个纹素，读起来像整幅画面在抖。 */
  const SHADOW_TEXEL = (SHADOW_R * 2) / shadowMap;
  const MAT = {};
  const SUN_DIR = new T.Vector3(-0.58, 0.585, 0.567).normalize();

  function buildMaterials() {
    MAT.road = new T.MeshStandardMaterial({
      map: TEX.asphalt, color: 0xc6c7ca, roughness: 0.94, metalness: 0.02, dithering: true,
    });
    MAT.line = new T.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.78, metalness: 0 });
    /* 橡胶沉积：不是纯黑，是带一点暖调的深灰，透明度让沥青颗粒仍透出来 */
    MAT.racing = new T.MeshStandardMaterial({
      map: TEX.racing, roughness: 0.90, metalness: 0.02,
      transparent: true, opacity: 0.92, depthWrite: false,
      /* 带状几何的绕序在不同路段会翻转，单面渲染会有一半路面完全看不到 */
      side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    MAT.kerb = new T.MeshStandardMaterial({ map: TEX.kerb, roughness: 0.75, metalness: 0 });
    MAT.wall = new T.MeshStandardMaterial({ map: TEX.wall, roughness: 0.82, metalness: 0.04, side: T.DoubleSide });
    MAT.check = new T.MeshStandardMaterial({ map: TEX.check, roughness: 0.68 });
    MAT.grass = new T.MeshStandardMaterial({ map: TEX.grass, color: 0xa6ac93, roughness: 1, metalness: 0, vertexColors: true });
    MAT.grassEdge = new T.MeshStandardMaterial({ map: TEX.grass, color: 0xd2dda6, roughness: 1, metalness: 0 });
    MAT.concrete = new T.MeshStandardMaterial({ color: 0xb3aca0, roughness: 0.9 });
    MAT.dark = new T.MeshStandardMaterial({ color: 0x24262a, roughness: 0.85 });
    MAT.door = new T.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.62, metalness: 0.25 });
    MAT.metal = new T.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.42, metalness: 0.72 });
    /* 护栏钢梁单独一份哑光钢：满金属度在侧逆光下会变成一条黑带 */
    MAT.rail = new T.MeshStandardMaterial({ color: 0xa8aeb6, roughness: 0.52, metalness: 0.34 });
    /* 看台 / 维修区顶棚：金属度过高在没有环境贴图时会直接发黑，
       从赛道看过去就是一块悬在天上的黑板。按膜结构做浅灰白。 */
    MAT.roof = new T.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.74, metalness: 0.10, side: T.DoubleSide });
    MAT.glass = new T.MeshStandardMaterial({
      color: 0x14202c, roughness: 0.12, metalness: 0.25,
      emissive: 0xffb977, emissiveIntensity: 0.55, transparent: true, opacity: 0.92,
    });
    MAT.lamp = new T.MeshStandardMaterial({ color: 0xfff2d8, emissive: 0xffe3b4, emissiveIntensity: 2.2, roughness: 0.4 });
    MAT.crowd = new T.MeshStandardMaterial({ map: TEX.crowd, roughness: 1 });
    MAT.ad = new T.MeshStandardMaterial({ map: TEX.ad, roughness: 0.7, metalness: 0.15 });
    MAT.sign = new T.MeshStandardMaterial({ map: TEX.sign, roughness: 0.6, emissive: 0x1a1208, emissiveIntensity: 0.6 });
    MAT.hill = new T.MeshStandardMaterial({ color: 0x5a6472, roughness: 1, flatShading: true });
    MAT.tree = new T.MeshStandardMaterial({ color: 0x33452e, roughness: 1, flatShading: true });
    MAT.trunk = new T.MeshStandardMaterial({ color: 0x3a2f28, roughness: 1 });
    /* 砂石压暗：原色在黄昏光下比草地亮太多，整条直道像镶了一道白边 */
    MAT.gravel = new T.MeshStandardMaterial({ map: TEX.gravel, color: 0x8f8672, roughness: 1, metalness: 0 });
    MAT.post = new T.MeshStandardMaterial({ map: TEX.post, roughness: 0.72, metalness: 0.04 });
    MAT.tire = new T.MeshStandardMaterial({ map: TEX.tire, roughness: 0.95, metalness: 0, side: T.DoubleSide });
    /* 双波钢护栏：镀锌钢，比混凝土墙亮一档 */
    MAT.armco = new T.MeshStandardMaterial({ color: 0xb6bbc1, roughness: 0.44, metalness: 0.58, side: T.DoubleSide });
    /* 兜底网 */
    MAT.chain = new T.MeshStandardMaterial({
      map: TEX.chain, side: T.DoubleSide, transparent: true, depthWrite: false,
      alphaTest: 0.02, color: 0xd2d8de, roughness: 0.52, metalness: 0.26,
    });
    /* 直道广告墙：比维修区的小广告板更大、更饱和，否则 120 m 长的一排
       白板在远景里读成"又一道白墙"，和分段的意义正好相反 */
    MAT.adBig = new T.MeshStandardMaterial({ map: TEX.adBig, roughness: 0.66, metalness: 0.10 });
    /* 草坡土堤：比修剪带深、比远处草地亮 */
    MAT.berm = new T.MeshStandardMaterial({ map: TEX.grass, color: 0x8c9a68, roughness: 1, metalness: 0 });
    /* 轮胎墙的真身：黑色橡胶圆柱，实例化 */
    MAT.tyreStack = new T.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.88, metalness: 0.04 });
    MAT.bd = [
      new T.MeshStandardMaterial({ map: TEX.bd200, roughness: 0.68 }),
      new T.MeshStandardMaterial({ map: TEX.bd100, roughness: 0.68 }),
      new T.MeshStandardMaterial({ map: TEX.bd50, roughness: 0.68 }),
    ];
  }

  function buildSky() {
    const geo = new T.SphereGeometry(3400, 44, 26);
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        cTop: { value: new T.Color(0x2f5580) },
        cMid: { value: new T.Color(0x8ba3c2) },
        cHor: { value: new T.Color(0xf4c49a) },
        cSun: { value: new T.Color(0xffeccb) },
        sunDir: { value: SUN_DIR.clone() },
      },
      vertexShader: [
        'varying vec3 vDir;',
        'void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cHor; uniform vec3 cSun; uniform vec3 sunDir;',
        'varying vec3 vDir;',
        'void main(){',
        '  vec3 d = normalize(vDir);',
        '  float h = d.y;',
        '  vec3 col = mix(cHor, cMid, smoothstep(0.012, 0.155, h));',
        '  col = mix(col, cTop, smoothstep(0.16, 0.80, h));',
        '  col += cHor * 0.34 * exp(-abs(h) * 30.0);',
        '  float s = max(dot(d, sunDir), 0.0);',
        '  col += cSun * pow(s, 2600.0) * 2.2;',
        '  col += cSun * pow(s, 26.0) * 0.16;',
        '  col += cSun * pow(s, 3.0) * 0.045;',
        '  col = mix(col * 0.42, col, smoothstep(-0.18, 0.01, h));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}',
      ].join('\n'),
    });
    sky = new T.Mesh(geo, mat);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    world.add(sky);
  }

  /* 用天空配色生成一张环境贴图，供车漆/金属在赛道模式下反射 */
  function buildEnv() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 32;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0.00, '#4a7cab');
    g.addColorStop(0.30, '#9fb8d2');
    g.addColorStop(0.46, '#ffe6c4');
    g.addColorStop(0.53, '#e0be97');
    g.addColorStop(0.62, '#9a8a67');
    g.addColorStop(0.80, '#6a6450');
    g.addColorStop(1.00, '#4c483a');
    x.fillStyle = g; x.fillRect(0, 0, 64, 32);
    /* 太阳（等距柱面：与 SUN_DIR 大致对应），给车漆一个集中的高光 */
    const halo = x.createRadialGradient(40, 9.6, 0, 40, 9.6, 8);
    halo.addColorStop(0, 'rgba(255,224,180,.30)');
    halo.addColorStop(1, 'rgba(255,210,150,0)');
    x.fillStyle = halo; x.fillRect(0, 0, 64, 32);
    const sg = x.createRadialGradient(40, 9.6, 0, 40, 9.6, 2.6);
    sg.addColorStop(0, 'rgba(255,250,236,1)');
    sg.addColorStop(0.5, 'rgba(255,232,190,.6)');
    sg.addColorStop(1, 'rgba(255,214,160,0)');
    x.fillStyle = sg; x.fillRect(0, 0, 64, 32);
    const tex = new T.CanvasTexture(c);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.colorSpace = T.SRGBColorSpace;
    try {
      const pm = new T.PMREMGenerator(renderer);
      pm.compileEquirectangularShader();
      const rt = pm.fromEquirectangular(tex);
      ENV_SKY = rt.texture;
      pm.dispose();
    } catch (e) {
      ENV_SKY = tex;
    }
  }

  function buildGround() {
    /* LAB-V3 v1: the 8 km speed bowl reaches x = H + R = 4800 m at the end
       turns, so GS/2 = 4500 was NOT enough - the car left the plane (air
       wall). 14000 gives +/-7000 m. Still a 96x96 grid: zero extra tris. */
    const GS = IS_LONG ? 14000 : 5200;
    const geo = new T.PlaneGeometry(GS, GS, 96, 96);
    geo.rotateX(-Math.PI / 2);
    /* 大尺度草色起伏：顶点色叠加，避免整片草地死板 */
    const pa = geo.attributes.position;
    const cols = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), z = pa.getZ(i);
      const n = Math.sin(x * 0.0029) * Math.cos(z * 0.0026) * 0.52
        + Math.sin(x * 0.0104 + z * 0.0071) * 0.30
        + Math.sin(x * 0.031 + z * 0.024) * 0.14
        + Math.sin(z * 0.061 - x * 0.048) * 0.06;
      const l = clamp(0.78 + n * 0.42, 0.40, 1.30);
      cols[i * 3] = l * 0.99; cols[i * 3 + 1] = l; cols[i * 3 + 2] = l * 0.84;
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    TEX.grass.repeat.set(GS / 10, GS / 10);
    const m = new T.Mesh(geo, MAT.grass);
    m.position.y = -0.04;
    m.receiveShadow = true;
    world.add(m);
  }

  /* 带状几何：沿中心线拉出 latA→latB、yA→yB 的条带 */
  function stripGeo(i0, count, latA, latB, yA, yB, vScale, keepUV) {
    const pos = [], uv = [], idx = [];
    const N = PATH.N;
    let v = 0;
    for (let k = 0; k <= count; k++) {
      const i = (i0 + k) % N;
      const p = PATH.pts[i], sd = PATH.side[i];
      /* LAB-OVAL: bowl banking applied to EVERY ribbon (road, kerb,
         white lines, gravel, check line) so nothing floats or cuts. */
      pos.push(p.x + sd.x * latA, yA + bankY(latA), p.z + sd.z * latA);
      pos.push(p.x + sd.x * latB, yB + bankY(latB), p.z + sd.z * latB);
      if (k > 0) {
        const a = PATH.pts[(i - 1 + N) % N];
        v += Math.hypot(p.x - a.x, p.z - a.z);
      }
      const vv = keepUV ? v / vScale : (PATH.cum[i] / vScale);
      uv.push(0, vv, 1, vv);
    }
    for (let k = 0; k < count; k++) {
      const a = k * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function buildRoad() {
    const N = PATH.N, hw = PATH.halfW;
    const road = new T.Mesh(stripGeo(0, N, -hw, hw, 0, 0, 15, true), MAT.road);
    road.receiveShadow = true;
    world.add(road);

    /* 赛车线：真实赛道最显眼的特征，没有它就是一块刚铺好的新沥青。
       做法是沿路径铺一条 2.6 m 宽的深色带，横向偏移由平滑后的曲率决定：
       弯心贴内侧、直道回中间，形成"外—内—外"的走线。 */
    {
      const M = PATH.N, hw2 = PATH.halfW;
      const kk = new Float32Array(M);
      for (let i = 0; i < M; i++) kk[i] = PATH.curv[i];
      for (let pass = 0; pass < 3; pass++) {
        const t = Float32Array.from(kk), R = 26;
        for (let i = 0; i < M; i++) {
          let sum = 0;
          for (let j = -R; j <= R; j++) sum += t[(i + j + M * 4) % M];
          kk[i] = sum / (2 * R + 1);
        }
      }
      const pos = [], uv = [], idx = [];
      const half = 1.52;
      for (let i = 0; i <= M; i++) {
        const ii = i % M;
        const a = at((i * PATH.len) / M);
        /* 直道给死区：曲率小于 1/420 时强制回中，否则平滑后的残量
           会让整条直道偏出一条"第三车道"。 */
        const mag = Math.abs(kk[ii]);
        const wgt = clamp((mag - 1 / 430) / (1 / 250), 0, 1);
        const off = -Math.sign(kk[ii]) * wgt * (hw2 - 2.5);
        const l0 = off - half, l1 = off + half;
        pos.push(a.p.x + a.side.x * l0, 0.0085, a.p.z + a.side.z * l0);
        pos.push(a.p.x + a.side.x * l1, 0.0085, a.p.z + a.side.z * l1);
        uv.push(0, i * 0.06, 1, i * 0.06);
        if (i < M) {
          const b = ii * 2;
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const g2 = new T.BufferGeometry();
      g2.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g2.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g2.setIndex(idx);
      g2.computeVertexNormals();
      const m2 = new T.Mesh(g2, MAT.racing);
      m2.receiveShadow = true;
      world.add(m2);
    }

    /* 修剪带：路面与野草之间的一道浅色草坪，没有它路缘像贴在绿纸上 */
    [-1, 1].forEach(sgn => {
      const m = new T.Mesh(stripGeo(0, N, sgn * (hw + 0.04), sgn * (hw + 4.2), 0.006, 0.006, 5, true), MAT.grassEdge);
      m.receiveShadow = true;
      world.add(m);
    });

    /* 白边线 */
    const lineA = new T.Mesh(stripGeo(0, N, -hw + 0.30, -hw + 0.50, 0.012, 0.012, 8, true), MAT.line);
    const lineB = new T.Mesh(stripGeo(0, N, hw - 0.50, hw - 0.30, 0.012, 0.012, 8, true), MAT.line);
    lineA.receiveShadow = lineB.receiveShadow = true;
    world.add(lineA); world.add(lineB);

    /* 路肩：弯道内外两侧都铺，外侧更宽。
       红白块是低视角下最强的高速参照——每块 5 m，250 km/h 时每秒掠过 14 块。 */
    PATH.corners.forEach(([a, b]) => {
      let kSum = 0;
      for (let i = a; i <= b; i++) kSum += PATH.curv[i];
      const sgn = kSum >= 0 ? 1 : -1;
      const i0 = Math.max(0, a - 11), i1 = Math.min(N - 1, b + 11);
      const span = i1 - i0;
      if (span < 4) return;
      const outer = new T.Mesh(
        stripGeo(i0, span, sgn * (hw + 0.02), sgn * (hw + 1.58), 0.024, 0.024, 20, false), MAT.kerb);
      outer.receiveShadow = true;
      world.add(outer);
      const inner = new T.Mesh(
        stripGeo(i0, span, -sgn * (hw + 0.02), -sgn * (hw + 1.22), 0.021, 0.021, 20, false), MAT.kerb);
      inner.receiveShadow = true;
      world.add(inner);
    });

    /* 弯道外侧砂石缓冲区 */
    PATH.corners.forEach(([a, b]) => {
      let kSum = 0;
      const span = (b - a + N) % N;
      for (let i = 0; i <= span; i++) kSum += PATH.curv[(a + i) % N];
      const sgn = kSum >= 0 ? 1 : -1;
      const i0 = (a - 14 + N) % N, len = span + 26;
      const g = stripGeo(i0, len, sgn * (hw + 1.52), sgn * (hw + 6.9), 0.014, 0.014, 7, true);
      const m = new T.Mesh(g, MAT.gravel);
      m.receiveShadow = true;
      world.add(m);
    });

    /* 边界由 buildBarriers() 按分段各自生成（见 03b） */
    buildBarriers();

    /* 起终点格纹 */
    const i0 = 2;
    const sg = new T.BufferGeometry();
    {
      const p0 = PATH.pts[i0], s0 = PATH.side[i0];
      const p1 = at(3.4), p1p = p1.p, s1 = p1.side;
      const hw2 = hw;
      const v = [
        p0.x - s0.x * hw2, 0.016, p0.z - s0.z * hw2,
        p0.x + s0.x * hw2, 0.016, p0.z + s0.z * hw2,
        p1p.x - s1.x * hw2, 0.016, p1p.z - s1.z * hw2,
        p1p.x + s1.x * hw2, 0.016, p1p.z + s1.z * hw2,
      ];
      sg.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      sg.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
      sg.setIndex([0, 2, 1, 1, 2, 3]);
      sg.computeVertexNormals();
    }
    world.add(new T.Mesh(sg, MAT.check));

    /* 维修区通道 */
    const pit = stripGeo(Math.round(70 / (PATH.len / N)), Math.round(270 / (PATH.len / N)),
      -(hw + 3.4), -(hw + 8.4), 0.005, 0.005, 12, false);
    const pitMesh = new T.Mesh(pit, MAT.road);
    pitMesh.receiveShadow = true;
    world.add(pitMesh);
  }

  /* ============================================================
     03b · 赛道边界分段（左右两侧各自独立）
     ------------------------------------------------------------
     真实赛道两侧的边界从来不是镜像的：主直道一侧是维修区混凝土墙，
     另一侧是看台前的矮广告围板；高速弯外侧是兜底网或轮胎墙，
     内侧只是草坡；乡野路段干脆只有双波钢护栏和贴着路边的树林。
     之前左右两侧铺同一条墙、同一排白色限位桩，所以整条赛道像照镜子。
     ============================================================ */
  const SEG = { 1: [], '-1': [] };      /* 每侧的分段表 */
  const BAR_LAT = { 1: null, '-1': null };  /* 每侧平滑后的护栏横向位置 */

  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 写死的锚定段：s0→s1 之间强制某个边界类型（维修区与主看台） */
  const ANCHORS = [
    { side: -1, s0: 0, s1: 238, type: 'wall' },      /* 维修区那侧：混凝土墙 + 钢梁 */
    { side: 1, s0: 0, s1: 352, type: 'hoarding' },   /* 看台那侧：矮广告围板 */
  ];

  /* 直道上的轮换池：armco / 树林 / 广告墙 / 草坡，偶尔兜底网 */
  const STRAIGHT_MIX = ['armco', 'forest', 'armco', 'forest', 'billboard', 'bank', 'armco', 'forest', 'billboard'];

  function buildSegments() {
    const N = PATH.N, L = PATH.len, ds = L / N, hw = PATH.halfW;
    const rnd = mulberry32(0x51ce31);

    /* 弯区：以整段弯的曲率之和定"外"侧（逐点曲率在 S 弯里会来回翻号，
       按点判断会把弯外侧切成 5 m 一段的碎渣）。 */
    const czone = new Array(N).fill(null);
    PATH.corners.forEach(([a, b], ci) => {
      const span = (b - a + N) % N;
      let kSum = 0, kmax = 0;
      for (let i = 0; i <= span; i++) {
        const k = PATH.curv[(a + i) % N];
        kSum += k;
        if (Math.abs(k) > kmax) kmax = Math.abs(k);
      }
      const cs = kSum >= 0 ? 1 : -1;
      const tight = kmax > 1 / 108;
      for (let i = -9; i <= span + 9; i++) {
        const idx = ((a + i) % N + N) % N;
        if (!czone[idx] || kmax > czone[idx].kmax) {
          czone[idx] = { sgn: cs, tight: tight, kmax: kmax, ci: ci };
        }
      }
    });

    function anchorOf(sgn, i) {
      const s = PATH.cum[i];
      for (let q = 0; q < ANCHORS.length; q++) {
        const o = ANCHORS[q];
        if (o.side === sgn && s >= o.s0 && s <= o.s1) return o.type;
      }
      return null;
    }

    [1, -1].forEach(sgn => {
      const typ = new Array(N);

      /* 1) 先按锚定段 / 弯区填好，直道留 '*' 待切 */
      for (let i = 0; i < N; i++) {
        const an = anchorOf(sgn, i);
        if (an) { typ[i] = an; continue; }
        const z = czone[i];
        if (z) {
          typ[i] = (z.sgn === sgn)
            ? (z.tight ? 'tyre' : 'fence')          /* 弯外侧 */
            : (z.ci % 2 ? 'forest' : 'bank');       /* 弯内侧 */
        } else {
          typ[i] = '*';
        }
      }

      /* 2) 直道按 74~158 m 切碎并轮换类型，两侧各自取随机数，段落长度天然错位 */
      for (let i = 0; i < N; i++) {
        if (typ[i] !== '*') continue;
        let j = i;
        while (j + 1 < N && typ[j + 1] === '*') j++;
        let p = i, prev = typ[(i - 1 + N) % N];
        while (p <= j) {
          const want = Math.max(10, Math.round((74 + rnd() * 84) / ds));
          const q = Math.min(j, p + want - 1);
          let tt = prev;
          for (let g = 0; g < 8; g++) {
            tt = STRAIGHT_MIX[(rnd() * STRAIGHT_MIX.length) | 0];
            if (tt !== prev) break;
          }
          for (let k = p; k <= q; k++) typ[k] = tt;
          prev = tt; p = q + 1;
        }
        i = j;
      }

      /* 3) 短于 26 m 的碎段并进前一段，避免出现 5 m 长的兜底网 */
      const MIN = Math.round(26 / ds);
      for (let pass = 0; pass < 6; pass++) {
        let changed = false, start = 0;
        while (start < N) {
          let end = start;
          while (end + 1 < N && typ[end + 1] === typ[start]) end++;
          if (end - start + 1 < MIN && !anchorOf(sgn, start)) {
            const t = typ[(start - 1 + N) % N];
            for (let k = start; k <= end; k++) typ[k] = t;
            changed = true;
          }
          start = end + 1;
        }
        if (!changed) break;
      }

      /* 4) 压成区间 */
      const list = SEG[sgn];
      list.length = 0;
      let i = 0;
      while (i < N) {
        let j = i;
        while (j + 1 < N && typ[j + 1] === typ[i]) j++;
        list.push({ a: i, b: j, type: typ[i], sgn: sgn });
        i = j + 1;
      }
    });

    /* 护栏横向位置：弯道外侧必须退到砂石缓冲区之外，内侧贴近路缘；
       再按当前分段类型做小幅进出，最后整体平滑，形成自然的收放线 */
    [1, -1].forEach(sgn => {
      const raw = new Float32Array(N);
      SEG[sgn].forEach(o => {
        for (let i = o.a; i <= o.b; i++) {
          const z = czone[i];
          const outer = z && z.sgn === sgn;
          let lat = outer ? hw + 8.8 : (z ? hw + 2.9 : hw + 2.3);
          /* 没有硬质护栏的段落，边界线就是土堤的坡顶，要退得更远 */
          if (o.type === 'forest') lat = hw + 9.6;
          else if (o.type === 'bank') lat = hw + 5.9;
          else if (o.type === 'billboard') lat += 0.9;
          else if (o.type === 'wall' || o.type === 'hoarding') lat = hw + 9.2;
          raw[i] = lat;
        }
      });
      const out = new Float32Array(N);
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < N; i++) {
          let acc = 0;
          for (let k = -8; k <= 8; k++) acc += raw[(i + k + N) % N];
          out[i] = acc / 17;
        }
        raw.set(out);
      }
      BAR_LAT[sgn] = raw;
    });
    console.log('TRACK segs A=' + SEG[1].length + ' B=' + SEG[-1].length);
    if (location.search.indexOf('segdump') >= 0) {
      function at2(sg, ss) {
        const o = SEG[sg].find(q => ss >= PATH.cum[q.a] && ss <= PATH.cum[q.b]);
        return o ? o.type : '??';
      }
      const cn = PATH.corners.map(function (c) {
        return Math.round(PATH.cum[c[0]]) + '-' + Math.round(PATH.cum[c[1]]);
      }).slice(0, 18).join(' ');
      document.title = 'CORNERS ' + cn + ' || PROBE 120:' + at2(1, 120) + '/' + at2(-1, 120) +
        ' 1340:' + at2(1, 1340) + '/' + at2(-1, 1340) +
        ' 3050:' + at2(1, 3050) + '/' + at2(-1, 3050) +
        ' 5050:' + at2(1, 5050) + '/' + at2(-1, 5050) +
        ' n1=' + SEG[1].length + ' nm1=' + SEG[-1].length;
    }
  }

  function rangesOf(type, sgn) {
    const out = [];
    SEG[sgn].forEach(o => { if (o.type === type) out.push([o.a, o.b - o.a]); });
    return out;
  }

  /* 沿若干区间生成一条带面，横向位置读 BAR_LAT（随分段平滑变化）。
     latOffA 作用于下边缘、latOffB 作用于上边缘 —— 两者不同就是一段斜坡（草坡/土堤）。 */
  function barGeo(sgn, ranges, yA, yB, vScale, latOffA, latOffB) {
    const N = PATH.N, lat = BAR_LAT[sgn];
    const oA = latOffA || 0;
    const oB = (latOffB === undefined ? oA : latOffB);
    const pos = [], uv = [], idx = [];
    let base = 0;
    for (let q = 0; q < ranges.length; q++) {
      const i0 = ranges[q][0], cnt = ranges[q][1];
      if (cnt < 1) continue;
      let v = 0;
      for (let k = 0; k <= cnt; k++) {
        const i = (i0 + k) % N;
        const p = PATH.pts[i], sd = PATH.side[i];
        const l0 = sgn * (lat[i] + (typeof oA === 'function' ? oA(i) : oA));
        const l1 = sgn * (lat[i] + (typeof oB === 'function' ? oB(i) : oB));
        /* LAB-OVAL: barriers follow the same bank as the road. */
        const y0 = (typeof yA === 'function' ? yA(i) : yA) + bankY(l0);
        const y1 = (typeof yB === 'function' ? yB(i) : yB) + bankY(l1);
        pos.push(p.x + sd.x * l0, y0, p.z + sd.z * l0);
        pos.push(p.x + sd.x * l1, y1, p.z + sd.z * l1);
        if (k > 0) {
          const a2 = PATH.pts[(i - 1 + N) % N];
          v += Math.hypot(p.x - a2.x, p.z - a2.z);
        }
        const vv = v / vScale;
        uv.push(0, vv, 1, vv);
      }
      for (let k = 0; k < cnt; k++) {
        const a2 = base + k * 2, b2 = a2 + 1, c2 = a2 + 2, d2 = a2 + 3;
        idx.push(a2, c2, b2, b2, c2, d2);
      }
      base += (cnt + 1) * 2;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* 沿区间等距布点的实例化盒子（护栏立柱 / 网柱 / 广告板） */
  function placeGrid(sgn, segs, step, geo, mat, y, faceMode, jitter) {
    const N = PATH.N, lat = BAR_LAT[sgn], ds = PATH.len / N;
    let total = 0;
    segs.forEach(o => { total += Math.ceil((o.b - o.a) * ds / step) + 1; });
    const im = new T.InstancedMesh(geo, mat, Math.max(1, total));
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1);
    const p = new T.Vector3();
    let n = 0;
    segs.forEach(o => {
      const span = (o.b - o.a) * ds;
      const cnt = Math.max(1, Math.round(span / step));
      for (let k = 0; k <= cnt; k++) {
        const s = PATH.cum[o.a] + (k / cnt) * span;
        const a = at(s);
        const i = ((o.a + Math.round((k / cnt) * (o.b - o.a))) % N + N) % N;
        const l = sgn * (lat[i] + (jitter || 0));
        p.set(a.p.x + a.side.x * l, y, a.p.z + a.side.z * l);
        e.set(0, Math.atan2(a.tan.x, a.tan.z) + (faceMode || 0), 0);
        q.setFromEuler(e);
        m4.compose(p, q, one);
        im.setMatrixAt(n++, m4);
      }
    });
    im.count = n;
    im.castShadow = false; im.receiveShadow = true;
    world.add(im);
    return im;
  }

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
    const hw = PATH.halfW;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1), p = new T.Vector3();

    [1, -1].forEach(sgn => {
      /* --- 混凝土墙 + 顶部钢梁（维修区） --- */
      const wR = rangesOf('wall', sgn);
      if (wR.length) {
        const w = new T.Mesh(barGeo(sgn, wR, 0, 0.88, 9), MAT.wall);
        w.receiveShadow = true; world.add(w);
        world.add(new T.Mesh(barGeo(sgn, wR, 0.86, 1.26, 9), MAT.rail));
        world.add(new T.Mesh(barGeo(sgn, wR, 0.86, 0.90, 6), MAT.dark));
        /* 墙顶伸缩缝立柱 */
        placeGrid(sgn, SEG[sgn].filter(o => o.type === 'wall'), 4.5,
          new T.BoxGeometry(0.16, 1.30, 0.24), MAT.dark, 0.65, 0, -0.02);
      }

      /* --- 看台前的矮广告围板 --- */
      const hR = rangesOf('hoarding', sgn);
      if (hR.length) {
        const w = new T.Mesh(barGeo(sgn, hR, 0, 0.52, 8), MAT.wall);
        w.receiveShadow = true; world.add(w);
        /* 板面：靠内侧贴广告，外侧露灰背板 */
        world.add(new T.Mesh(barGeo(sgn, hR, 0.52, 1.42, 8, -0.02), MAT.ad));
        world.add(new T.Mesh(barGeo(sgn, hR, 1.42, 1.50, 8), MAT.metal));
        placeGrid(sgn, SEG[sgn].filter(o => o.type === 'hoarding'), 3.2,
          new T.BoxGeometry(0.10, 1.06, 0.10), MAT.metal, 0.95, 0, 0.06);
      }

      /* --- 双波钢护栏：横梁两道 + 立柱 --- */
      const aR = rangesOf('armco', sgn);
      if (aR.length) {
        const beam = new T.Mesh(barGeo(sgn, aR, 0.40, 0.82, 4), MAT.armco);
        beam.receiveShadow = true; world.add(beam);
        world.add(new T.Mesh(barGeo(sgn, aR, 0.60, 0.66, 4, 0.05), MAT.rail));
        world.add(new T.Mesh(barGeo(sgn, aR, 0.14, 0.40, 4, -0.04), MAT.dark));
        placeGrid(sgn, SEG[sgn].filter(o => o.type === 'armco'), 3.6,
          new T.BoxGeometry(0.12, 0.86, 0.14), MAT.dark, 0.36, 0, -0.05);
      }

      /* --- 兜底网：混凝土基座 + 网面 + 顶杆 + 立柱（快弯外侧） --- */
      const fR = rangesOf('fence', sgn);
      if (fR.length) {
        const base = new T.Mesh(barGeo(sgn, fR, 0, 0.55, 6), MAT.wall);
        base.receiveShadow = true; world.add(base);
        const mesh = new T.Mesh(barGeo(sgn, fR, 0.55, 3.30, 3.3), MAT.chain);
        mesh.castShadow = false; mesh.receiveShadow = false;
        world.add(mesh);
        world.add(new T.Mesh(barGeo(sgn, fR, 3.26, 3.40, 6, 0.03), MAT.metal));
        world.add(new T.Mesh(barGeo(sgn, fR, 3.36, 3.40, 6, -0.02), MAT.dark));
        placeGrid(sgn, SEG[sgn].filter(o => o.type === 'fence'), 3.2,
          new T.BoxGeometry(0.16, 3.40, 0.16), MAT.metal, 1.70, 0, 0.02);
      }

      /* --- 广告墙：矮墙 + 高板，直道两侧的"赞助商街" --- */
      const bR = rangesOf('billboard', sgn);
      if (bR.length) {
        const w = new T.Mesh(barGeo(sgn, bR, 0, 0.46, 8), MAT.concrete);
        w.receiveShadow = true; world.add(w);
        const panel = new T.Mesh(barGeo(sgn, bR, 0.58, 2.32, 12.8, -0.05), MAT.adBig);
        panel.receiveShadow = true; world.add(panel);
        world.add(new T.Mesh(barGeo(sgn, bR, 2.32, 2.44, 6.4, -0.05), MAT.metal));
        world.add(new T.Mesh(barGeo(sgn, bR, 0.46, 0.58, 6, 0.02), MAT.dark));
        placeGrid(sgn, SEG[sgn].filter(o => o.type === 'billboard'), 6.4,
          new T.BoxGeometry(0.14, 1.90, 0.14), MAT.dark, 0.95, 0, 0.10);
      }

      /* --- 草坡：从路缘外缓缓抬起的土堤（无硬质护栏） --- */
      const kR = rangesOf('bank', sgn);
      if (kR.length) {
        const g = barGeo(sgn, kR, () => 0.02, () => 0.95, 7,
          i => (PATH.halfW + 0.9) - BAR_LAT[sgn][i], 0);
        displaceBerm(g, 0.55);   /* LAB-V3 v1: real relief + normals */
        const m = new T.Mesh(g, MAT.berm);
        m.receiveShadow = true; world.add(m);
      }

      /* --- 林缘：更高的土堤，树直接长在坡后 --- */
      const tR = rangesOf('forest', sgn);
      if (tR.length) {
        const g = barGeo(sgn, tR, () => 0.02, () => 1.75, 7,
          i => (PATH.halfW + 1.1) - BAR_LAT[sgn][i], 0);
        displaceBerm(g, 0.85);   /* LAB-V3 v1: real relief + normals */
        const m = new T.Mesh(g, MAT.berm);
        m.receiveShadow = true; world.add(m);
      }

      /* --- 轮胎墙：真圆柱堆叠，朝赛道的一面是圆的 --- */
      const yR = rangesOf('tyre', sgn);
      if (yR.length) {
        const tg = new T.CylinderGeometry(0.315, 0.315, 0.235, 9, 1, false);
        tg.rotateZ(Math.PI / 2);            /* 轴指向赛道法向 → 侧面看到圆 */
        let cap = 0;
        yR.forEach(([i0, cnt]) => { cap += Math.ceil(cnt * (PATH.len / PATH.N) / 0.63) + 2; });
        const im = new T.InstancedMesh(tg, MAT.tyreStack, cap * 2);
        let n = 0;
        yR.forEach(([i0, cnt]) => {
          const span = cnt * (PATH.len / PATH.N);
          const num = Math.max(2, Math.round(span / 0.63));
          for (let k = 0; k < num; k++) {
            const s = PATH.cum[i0] + (k / num) * span;
            const a = at(s);
            const i = ((i0 + Math.round((k / num) * cnt)) % PATH.N + PATH.N) % PATH.N;
            const l = sgn * (BAR_LAT[sgn][i] + 0.02);
            const yaw = Math.atan2(a.tan.x, a.tan.z);
            e.set(0, yaw, 0); q.setFromEuler(e);
            for (let row = 0; row < 2; row++) {
              p.set(a.p.x + a.side.x * l, 0.30 + row * 0.60, a.p.z + a.side.z * l);
              m4.compose(p, q, one);
              im.setMatrixAt(n++, m4);
            }
          }
        });
        im.count = n;
        im.castShadow = false; im.receiveShadow = true;
        world.add(im);
      }
    });
  }

  /* 让物体的局部 +z 朝向赛道（inward）或背离赛道 */
  function placeFacing(obj, s, lat, inward) {
    const a = at(s);
    const sgn = lat >= 0 ? 1 : -1;
    obj.position.set(a.p.x + a.side.x * lat, 0, a.p.z + a.side.z * lat);
    const k = inward ? -sgn : sgn;
    obj.rotation.y = Math.atan2(a.side.x * k, a.side.z * k);
    world.add(obj);
    return obj;
  }

  /* 沿赛道摆放物体（局部 +z 对齐行进方向） */
  function placeAlong(obj, s, lat, faceIn) {
    const a = at(s);
    obj.position.set(a.p.x + a.side.x * lat, 0, a.p.z + a.side.z * lat);
    obj.rotation.y = Math.atan2(a.tan.x, a.tan.z) + (faceIn ? Math.PI : 0);
    world.add(obj);
    return obj;
  }

  function box(w, h, d, mat, x, y, z, parent) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    (parent || world).add(m);
    return m;
  }

  function buildGantry() {
    const g = new T.Group();
    box(0.9, 9.2, 0.9, MAT.metal, -10.6, 4.6, 0, g);
    box(0.9, 9.2, 0.9, MAT.metal, 10.6, 4.6, 0, g);
    box(22.8, 1.1, 1.0, MAT.metal, 0, 8.9, 0, g);
    /* 招牌 */
    const sign = new T.Mesh(new T.PlaneGeometry(12.6, 2.36), MAT.sign);
    sign.position.set(0, 8.15, 0.55);
    sign.castShadow = false;
    g.add(sign);
    const sign2 = sign.clone();
    sign2.position.set(0, 8.15, -0.55);
    sign2.rotation.y = Math.PI;
    g.add(sign2);
    /* 发车灯 */
    for (let i = 0; i < 5; i++) {
      const l = new T.Mesh(new T.SphereGeometry(0.17, 10, 8),
        new T.MeshStandardMaterial({ color: 0x2a0d08, emissive: 0xff2a12, emissiveIntensity: 2.6, roughness: .4 }));
      l.position.set(-2.4 + i * 1.2, 7.35, 0.62);
      g.add(l);
    }
    placeAlong(g, 3, 0, false);
  }

  /* 横跨赛道的广告拱门：车从下面钻过去的瞬间是最强的速度体感之一，
     所以除了起终点龙门架，再沿全程插四道。 */
  function buildArch(s) {
    const g = new T.Group();
    box(0.62, 8.60, 0.62, MAT.metal, -9.55, 4.30, 0, g);
    box(0.62, 8.60, 0.62, MAT.metal, 9.55, 4.30, 0, g);
    box(20.0, 1.02, 0.72, MAT.metal, 0, 8.42, 0, g);
    const p1 = new T.Mesh(new T.PlaneGeometry(9.4, 1.72), MAT.ad);
    p1.position.set(0, 7.52, 0.40);
    p1.castShadow = false;
    g.add(p1);
    const p2 = p1.clone();
    p2.position.z = -0.40; p2.rotation.y = Math.PI;
    g.add(p2);
    placeAlong(g, s, 0, false);
  }

  function buildGrandstand(s, lat, len, tiers) {
    const g = new T.Group();
    const depth = 1.95, rise = 0.92, baseY = 0.55;
    /* 每座看台自己的观众贴图：横向按"每 3 m 一块"重复，人才有正常大小 */
    const cTex = TEX.crowd.clone();
    cTex.needsUpdate = true;
    cTex.repeat.set(Math.max(4, (len - 1.0) / 3.0), 1);
    const crowdMat = new T.MeshStandardMaterial({ map: cTex, roughness: 1 });
    for (let i = 0; i < tiers; i++) {
      const y = baseY + (i + 1) * rise;
      const zc = 2.4 - i * depth;
      box(len, y, depth, MAT.concrete, 0, y / 2, zc, g);
      /* 观众只贴在踏面上（竖面），台阶面留暗色座椅 */
      const c = new T.Mesh(new T.PlaneGeometry(len - 1.0, rise * 0.96), crowdMat);
      c.position.set(0, y - rise * 0.5, zc + depth / 2 + 0.015);
      g.add(c);
      const t = new T.Mesh(new T.PlaneGeometry(len - 1.0, depth * 0.88), MAT.dark);
      t.rotation.x = -Math.PI / 2;
      t.position.set(0, y + 0.014, zc - 0.03);
      g.add(t);
    }
    const topY = baseY + tiers * rise;
    const backZ = 2.4 - (tiers - 1) * depth - depth / 2;
    box(len, topY + 1.4, 0.5, MAT.concrete, 0, (topY + 1.4) / 2, backZ - 0.3, g);
    /* 屋顶前沿与看台前沿齐平：原来的 +1.4 悬挑在低机位下会变成
       一块悬在天上的暗板，而且下方没有任何支撑结构。 */
    const roofFront = 3.52, roofBack = backZ - 0.55;
    const roofZ = (roofFront + roofBack) / 2;
    box(len + 1.4, 0.30, roofFront - roofBack, MAT.roof, 0, topY + 2.35, roofZ, g);
    /* 檐口加厚，给屋顶一条读得出来的轮廓线 */
    box(len + 1.5, 0.46, 0.34, MAT.roof, 0, topY + 2.30, roofFront - 0.17, g);
    box(len + 1.5, 0.14, 0.40, MAT.dark, 0, topY + 2.10, roofFront - 0.20, g);
    for (let i = -1; i <= 1; i++) {
      box(0.3, 2.4, 0.3, MAT.metal, i * (len / 2 - 1.6), topY + 1.2, backZ - 0.25, g);
    }
    box(len, 1.05, 0.14, MAT.ad, 0, 1.0, 3.42, g);
    /* 两端封边，否则从侧面看是一摞悬空的台阶 */
    const zA = 3.42, zB = backZ - 0.55;
    box(0.42, topY, Math.abs(zA - zB), MAT.concrete, -len / 2, topY / 2, (zA + zB) / 2, g);
    box(0.42, topY, Math.abs(zA - zB), MAT.concrete, len / 2, topY / 2, (zA + zB) / 2, g);
    addStandBacking(g, len, topY, backZ);   /* LAB-V3 v1 */
    placeFacing(g, s, lat, true);
  }

  function buildPit() {
    const s0 = 104, len = 226, depth = 14, hgt = 7.0;
    const g = new T.Group();
    box(len, hgt, depth, MAT.concrete, 0, hgt / 2, -depth / 2, g);
    /* 面向赛道的雨棚 */
    box(len, 0.3, 4.4, MAT.roof, 0, 5.35, 2.0, g);
    box(len, 0.5, 0.5, MAT.metal, 0, 5.1, 4.1, g);
    for (let i = 0; i <= 8; i++) box(0.26, 5.3, 0.26, MAT.metal, -len / 2 + i * (len / 8), 2.65, 3.9, g);
    /* 玻璃带 */
    const glass = new T.Mesh(new T.PlaneGeometry(len - 10, 1.7), MAT.glass);
    glass.position.set(0, 5.9, 0.03);
    g.add(glass);
    /* 车库门 */
    for (let i = 0; i < 8; i++) {
      box(13.5, 4.1, 0.26, MAT.door, -len / 2 + 22 + i * 26, 2.05, 0.12, g);
      /* 卷帘门横向分格：纯黑方块在近景里像一排货架 */
      for (let r = 1; r < 7; r++) box(13.4, 0.055, 0.06, MAT.metal, -len / 2 + 22 + i * 26, 0.32 + r * 0.58, 0.26, g);
      box(13.5, 0.16, 0.3, MAT.metal, -len / 2 + 22 + i * 26, 4.18, 0.14, g);
    }
    /* 立面横向分带：勒脚 / 腰线 / 檐口，避免大白盒子 */
    box(len, 1.15, 0.22, MAT.dark, 0, 0.575, 0.1, g);
    box(len, 0.2, 0.26, MAT.metal, 0, 4.52, 0.11, g);
    box(len, 0.95, 0.3, MAT.roof, 0, 6.55, 0.13, g);
    for (let i = 0; i <= 8; i++) box(0.66, 7.0, 0.36, MAT.concrete, -len / 2 + i * (len / 8), 3.5, 0.15, g);

    /* 红色裙带与屋顶招牌 */
    box(len, 0.34, 0.16, MAT.wall, 0, 5.12, 0.14, g);
    const sign = new T.Mesh(new T.PlaneGeometry(46, 3.4), MAT.sign);
    sign.position.set(0, 8.6, 0.6);
    g.add(sign);
    box(48, 3.6, 0.3, MAT.dark, 0, 8.6, 0.45, g);
    sign.position.z = 0.62;
    placeFacing(g, s0, -(PATH.halfW + 20), true);
  }

  /* 沿赛道按固定间距均匀布点（赛道长度会变，写死坐标会失配） */
  function spread(step, offset) {
    const out = [];
    for (let s = (offset || 0); s < PATH.len; s += step * (PATH.deco || 1)) out.push(s);
    return out;
  }

  /* LAB-VISUAL v1: perceived speed comes from LOW objects whipping past
     close to the camera. The oval deliberately thins its big scenery for draw
     calls, which also removed exactly the references that sell velocity.
     This instanced row of reflector posts + edge dashes is cheap, dense, and
     deliberately independent of PATH.deco. */
  function buildSpeedRefs() {
    /* LAB-V3 v1: count is derived from PATH.len and both InstancedMeshes
       are allocated with count*2, so a longer lap cannot overflow them. */
    const stepM = IS_LONG ? 26 : 36;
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
        dummy.position.set(px + sx * sgn * postLat,
                           0.53 + bankY(sgn * postLat),
                           pz + sz * sgn * postLat);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        posts.setMatrixAt(k, dummy.matrix);
        dummy.position.set(px + sx * sgn * (half - 0.65),
                           0.012 + bankY(sgn * (half - 0.65)),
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

  function buildMasts() {
    const groups = spread(420, 120);
    groups.forEach((s, i) => {
      const g = new T.Group();
      const h = 26;
      box(0.55, h, 0.55, MAT.metal, 0, h / 2, 0, g);
      box(4.6, 0.5, 0.9, MAT.metal, 0, h + 0.1, 0, g);
      for (let k = 0; k < 4; k++) {
        const lamp = new T.Mesh(new T.BoxGeometry(0.85, 0.42, 0.5), MAT.lamp);
        lamp.position.set(-1.6 + k * 1.05, h - 0.35, 0.1);
        g.add(lamp);
      }
      placeAlong(g, s, (i % 2 ? 1 : -1) * (PATH.halfW + 26), false);
    });
  }

  function buildAds() {
    /* 广告只贴在维修区那道混凝土墙的内侧（看台侧由矮围板自带板面）。
       之前全环 3.5 km 两侧各铺一条，反而把"分段非对称"全部抹平了。 */
    const AW = 6.34;
    const geo = new T.BoxGeometry(AW, 0.80, 0.09);
    const list = [];
    [-1, 1].forEach(sgn => {
      SEG[sgn].forEach(o => { if (o.type === 'wall') list.push(o); });
    });
    if (!list.length) return;
    const N = list.reduce((acc, o) => acc + Math.ceil((o.b - o.a) * 0.62), 0);
    const im = new T.InstancedMesh(geo, MAT.ad, Math.max(4, N));
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1);
    const p = new T.Vector3(), col = new T.Color();
    let n = 0;
    list.forEach(o => {
      const span = (o.b - o.a) * (PATH.len / PATH.N);
      const cnt = Math.ceil(span / AW);
      for (let k = 0; k < cnt; k++) {
        const s = PATH.cum[o.a] + (k / cnt) * span;
        const a = at(s);
        const i = ((o.a + Math.round((k / cnt) * (o.b - o.a))) % PATH.N + PATH.N) % PATH.N;
        const lat = o.sgn * (BAR_LAT[o.sgn][i] - 0.055);
        p.set(a.p.x + a.side.x * lat, 0.62, a.p.z + a.side.z * lat);
        e.set(0, Math.atan2(a.tan.x, a.tan.z) + Math.PI / 2, 0);
        q.setFromEuler(e);
        m4.compose(p, q, one);
        im.setMatrixAt(n, m4);
        col.setHSL(Math.random() * 0.10 + (Math.random() < 0.5 ? 0.02 : 0.56),
          0.02 + Math.random() * 0.18, 0.90 + Math.random() * 0.10);
        im.setColorAt(n, col);
        n++;
      }
    });
    im.count = n;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = false; im.receiveShadow = true;
    world.add(im);
  }

  /* 交叉双面片（billboard）几何，局部底边在 y=0 */
  function crossGeo(w, h) {
    const pos = [], uv = [], idx = [];
    const hw = w / 2;
    const corner = [[-hw, 0], [hw, 0], [hw, h], [-hw, h]];
    for (let k = 0; k < 2; k++) {
      const ca = Math.cos(k * Math.PI / 2), sa = Math.sin(k * Math.PI / 2);
      corner.forEach(([px, py]) => { pos.push(px * ca, py, -px * sa); });
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      const b = k * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    /* 白色顶点色：片元着色器只在 USE_COLOR 下乘 vColor，
       没有这一层的话 InstancedMesh.setColorAt 会被静默忽略（整片全黑） */
    const vc = [];
    for (let i = 0; i < 8; i++) vc.push(1, 1, 1);
    g.setAttribute('color', new T.Float32BufferAttribute(vc, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* ============================================================
     04b · 近景赛道设施 —— 高速感的主要来源
     ------------------------------------------------------------
     250 km/h = 69 m/s。远处树林与护墙在 30 m 外，角速度只有约 1 rad/s，
     画面几乎"不动"，所以再快的数字也不像快。
     真正让人体感到速度的是 9~12 m 处的近距离竖向物体：限位桩每 6.2 m 一根，
     250 km/h 时每秒掠过 11 根、角速度超过 10 rad/s，这才是速度的视觉来源。
     ============================================================ */
  function buildTrackFurniture() {
    const hw = PATH.halfW;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    const p = new T.Vector3(), one = new T.Vector3(1, 1, 1);

    /* --- 1) 限位桩：只在没有硬质护栏的草坡/林缘段出现（真实赛道也这样，
       有墙的地方不需要柱子提示边界）。之前两侧全程 6.2 m 一根，
       整条直道排成两道白栅栏，左右完全镜像，是"假"的最大来源。 --- */
    {
      const step = 11.4;
      const segs = [];
      [1, -1].forEach(sgn => {
        SEG[sgn].forEach(o => { if (o.type === 'bank') segs.push({ o: o, sgn: sgn }); });
      });
      const pg = new T.BoxGeometry(0.13, 0.74, 0.13);
      pg.translate(0, 0.37, 0);
      let cap = 0;
      segs.forEach(s => { cap += Math.ceil((s.o.b - s.o.a) * (PATH.len / PATH.N) / step) + 2; });
      const im = new T.InstancedMesh(pg, MAT.post, Math.max(1, cap));
      let k = 0;
      segs.forEach(s => {
        const span = (s.o.b - s.o.a) * (PATH.len / PATH.N);
        const cnt = Math.max(1, Math.round(span / step));
        for (let i = 0; i < cnt; i++) {
          const ss = PATH.cum[s.o.a] + (i / cnt) * span;
          const a = at(ss);
          const lat = s.sgn * (PATH.halfW + 1.15);
          p.set(a.p.x + a.side.x * lat, 0, a.p.z + a.side.z * lat);
          e.set(0, Math.atan2(a.tan.x, a.tan.z), 0);
          q.setFromEuler(e);
          m4.compose(p, q, one);
          im.setMatrixAt(k++, m4);
        }
      });
      im.count = k;
      im.castShadow = false; im.receiveShadow = false;
      world.add(im);
    }

    /* --- 2) 弯前 200 / 100 / 50 m 距离牌：给"刹车点"一个实体参照 --- */
    {
      const dists = [200, 100, 50];
      const bg = new T.BoxGeometry(1.66, 1.04, 0.09);
      const lg = new T.BoxGeometry(0.12, 0.80, 0.12);
      lg.translate(0, 0.40, 0);
      const slots = [[], [], []];
      PATH.corners.forEach(([a, b]) => {
        const sc = PATH.cum[a];
        /* 弯外侧：与路肩同一个方向约定 */
        const span = (b - a + PATH.N) % PATH.N;
        let kSum = 0;
        for (let i = 0; i <= span; i++) kSum += PATH.curv[(a + i) % PATH.N];
        const sgn = kSum >= 0 ? 1 : -1;
        const lat = sgn * (hw + 3.55);
        dists.forEach((d, j) => {
          const s = ((sc - d) % PATH.len + PATH.len) % PATH.len;
          slots[j].push({ s: s, lat: lat });
        });
      });
      slots.forEach((list, j) => {
        if (!list.length) return;
        const bi = new T.InstancedMesh(bg, MAT.bd[j], list.length);
        const li = new T.InstancedMesh(lg, MAT.metal, list.length);
        list.forEach((o, i) => {
          const a = at(o.s);
          const ry = Math.atan2(a.tan.x, a.tan.z) + Math.PI;
          e.set(0, ry, 0); q.setFromEuler(e);
          p.set(a.p.x + a.side.x * o.lat, 1.30, a.p.z + a.side.z * o.lat);
          m4.compose(p, q, one); bi.setMatrixAt(i, m4);
          p.y = 0;
          m4.compose(p, q, one); li.setMatrixAt(i, m4);
        });
        bi.castShadow = false; bi.receiveShadow = true;
        li.castShadow = false;
        world.add(bi); world.add(li);
      });
    }

    /* --- 3) 轮胎墙已由 buildBarriers() 用真实圆柱堆出来，这里不再重复铺贴图带 --- */

    /* --- 4) 旗手站：贴着护栏外侧，只出现在有弯的段落，
       位置由分段类型决定，不再等距镜像 --- */
    {
      const spots = [];
      [1, -1].forEach(sgn => {
        SEG[sgn].forEach((o, i) => {
          if (o.type === 'tyre' || o.type === 'fence' || (o.type === 'bank' && i % 3 === 0)) {
            const s = PATH.cum[o.a] + ((o.b - o.a) * (PATH.len / PATH.N)) * 0.5;
            spots.push({ s: s, sgn: sgn });
          }
        });
      });
      const flagMat = new T.MeshStandardMaterial({ color: 0xe8c33e, roughness: 0.85, side: T.DoubleSide });
      spots.forEach(o => {
        const g = new T.Group();
        box(1.75, 0.12, 1.75, MAT.concrete, 0, 2.28, 0, g);          /* 顶棚 */
        box(0.12, 2.22, 0.12, MAT.metal, -0.78, 1.11, -0.78, g);
        box(0.12, 2.22, 0.12, MAT.metal, 0.78, 1.11, -0.78, g);
        box(0.12, 2.22, 0.12, MAT.metal, -0.78, 1.11, 0.78, g);
        box(0.12, 2.22, 0.12, MAT.metal, 0.78, 1.11, 0.78, g);
        box(1.62, 0.90, 0.10, MAT.concrete, 0, 0.98, -0.82, g);        /* 后墙 */
        box(1.62, 0.86, 0.10, MAT.concrete, 0, 0.45, 0.82, g);         /* 前护栏 */
        const pole = box(0.07, 4.60, 0.07, MAT.metal, 0, 2.30, 1.02, g);
        const flag = new T.Mesh(new T.PlaneGeometry(1.15, 0.70), flagMat);
        flag.position.set(0.60, 4.12, 1.02);
        flag.rotation.y = Math.PI / 2;
        g.add(flag);
        pole.castShadow = false;
        const a = at(o.s);
        const lat = o.sgn * (BAR_LAT[o.sgn][Math.round(o.s / (PATH.len / PATH.N)) % PATH.N] + 3.4);
        g.position.set(a.p.x + a.side.x * lat, 0, a.p.z + a.side.z * lat);
        g.rotation.y = Math.atan2(a.tan.x, a.tan.z) + (o.sgn > 0 ? -Math.PI / 2 : Math.PI / 2);
        world.add(g);
      });
    }
  }

  /* 树林：交叉面片 + 成簇分布 */
  function buildTrees() {
    const NA = 1240, NB = 1340;
    const geoA = crossGeo(8.6, 10.6);   /* 阔叶 */
    const geoB = crossGeo(6.8, 11.6);   /* 针叶 */
    const matA = new T.MeshLambertMaterial({ map: TEX.treeA, alphaTest: 0.28, side: T.DoubleSide, vertexColors: true, emissive: 0x1b2712 });
    const matB = new T.MeshLambertMaterial({ map: TEX.treeB, alphaTest: 0.28, side: T.DoubleSide, vertexColors: true, emissive: 0x1b2712 });
    const leafA = new T.InstancedMesh(geoA, matA, NA);
    const leafB = new T.InstancedMesh(geoB, matB, NB);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    const p = new T.Vector3(), sc = new T.Vector3();
    const col = new T.Color();
    const clusters = [];
    let na = 0, nb = 0, guard = 0;

    function free(x, z) {
      if (x > 40 && x < 400 && z > -430 && z < -360) return false;   /* 维修区 */
      for (let i = 0; i < PATH.N; i += 6) {
        const a = PATH.pts[i];
        const dx = x - a.x, dz = z - a.z;
        if (dx * dx + dz * dz < 72 * 72) return false;
      }
      return true;
    }

    while ((na < NA || nb < NB) && guard < 30000) {
      guard++;
      let x, z;
      if (clusters.length > 3 && Math.random() < 0.62) {
        const c = clusters[(Math.random() * clusters.length) | 0];
        const a = Math.random() * TAU, r = 3 + Math.pow(Math.random(), 0.7) * 17;
        x = c[0] + Math.cos(a) * r;
        z = c[1] + Math.sin(a) * r;
      } else {
        const s = Math.random() * PATH.len;
        const aa = at(s);
        const lat = (Math.random() < 0.5 ? -1 : 1) * (68 + Math.pow(Math.random(), 0.72) * 200);
        x = aa.p.x + aa.side.x * lat + (Math.random() - 0.5) * 24;
        z = aa.p.z + aa.side.z * lat + (Math.random() - 0.5) * 24;
        if (clusters.length < 260) clusters.push([x, z]);
      }
      if (!free(x, z)) continue;
      const conifer = Math.random() < 0.52;
      const k = 0.72 + Math.random() * 0.66;
      p.set(x, 0, z);
      e.set(0, Math.random() * TAU, 0);
      q.setFromEuler(e);
      sc.set(k, k * (0.88 + Math.random() * 0.3), k);
      m4.compose(p, q, sc);
      if (conifer && nb < NB) {
        leafB.setMatrixAt(nb, m4);
        col.setHSL(0.27 + Math.random() * 0.05, 0.10 + Math.random() * 0.12, 0.58 + Math.random() * 0.20);
        leafB.setColorAt(nb, col);
        nb++;
      } else if (na < NA) {
        leafA.setMatrixAt(na, m4);
        col.setHSL(0.25 + Math.random() * 0.06, 0.09 + Math.random() * 0.12, 0.55 + Math.random() * 0.20);
        leafA.setColorAt(na, col);
        na++;
      }
    }
    /* 树底接触阴影：把树“钉”到地面上，避免纸片感 */
    {
      const sq = new T.PlaneGeometry(1, 1);
      sq.rotateX(-Math.PI / 2);
      const sm = new T.MeshBasicMaterial({
        map: TEX.blob, transparent: true, depthWrite: false,
        color: 0xffffff, opacity: 0.42, fog: true,
      });
      const sh = new T.InstancedMesh(sq, sm, NA + NB);
      const pp = new T.Vector3(), ss = new T.Vector3(), qq = new T.Quaternion();
      let k = 0;
      for (let i = 0; i < na; i++) {
        leafA.getMatrixAt(i, m4);
        pp.setFromMatrixPosition(m4); ss.setFromMatrixScale(m4);
        pp.y = 0.03; ss.set(ss.x * 1.45, 1, ss.x * 1.45);
        qq.identity();
        m4.compose(pp, qq, ss);
        sh.setMatrixAt(k++, m4);
      }
      for (let i = 0; i < nb; i++) {
        leafB.getMatrixAt(i, m4);
        pp.setFromMatrixPosition(m4); ss.setFromMatrixScale(m4);
        pp.y = 0.03; ss.set(ss.x * 1.3, 1, ss.x * 1.3);
        qq.identity();
        m4.compose(pp, qq, ss);
        sh.setMatrixAt(k++, m4);
      }
      sh.count = k;
      sh.renderOrder = 1;
      world.add(sh);
    }

    leafA.count = na; leafB.count = nb;
    if (leafA.instanceColor) leafA.instanceColor.needsUpdate = true;
    if (leafB.instanceColor) leafB.instanceColor.needsUpdate = true;
    leafA.castShadow = leafB.castShadow = false;
    leafA.receiveShadow = leafB.receiveShadow = false;
    world.add(leafA); world.add(leafB);
    console.log('TRACK trees A=' + na + ' B=' + nb);
  }

  /* 远景山脊：三层环形剪影 + 空气透视（近浓远淡） */
  function buildHills() {
    function ring(R, base, amp, seed, color, op) {
      const N = 300, pos = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU;
        const x = Math.cos(a) * R, z = Math.sin(a) * R;
        const h = base
          + amp * (0.52 * Math.sin(a * 2.3 + seed) + 0.30 * Math.sin(a * 5.1 + seed * 2.1)
            + 0.13 * Math.sin(a * 11.7 + seed * 3.7) + 0.05 * Math.sin(a * 27.3 + seed));
        pos.push(x, -80, z, x, Math.max(26, h), z);
        if (i < N) {
          const b = i * 2;
          idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: color, fog: true, side: T.DoubleSide, transparent: op < 1, opacity: op }));
      m.renderOrder = -5;
      world.add(m);
    }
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
    ring(2760 * HS, 124, 66, 1.7, 0xb0a79a, 1);
    ring(2100 * HS, 88, 46, 4.3, 0x8c8f86, 1);
    ring(1520 * HS, 52, 28, 8.1, 0x5f6a55, 1);
  }

  /* 灌木层：把阔叶树压扁当灌木，填补草坪到树林之间的空档 */
  function buildBushes() {
    const N = 760;
    const geo = crossGeo(3.4, 1.9);
    const mat = new T.MeshLambertMaterial({ map: TEX.bush, alphaTest: 0.30, side: T.DoubleSide, vertexColors: true, emissive: 0x20301a });
    const im = new T.InstancedMesh(geo, mat, N);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    const p = new T.Vector3(), sc = new T.Vector3(), col = new T.Color();
    let n = 0, guard = 0;
    while (n < N && guard < N * 8) {
      guard++;
      const ss = Math.random() * PATH.len;
      const a = at(ss);
      const sgn = Math.random() < 0.5 ? -1 : 1;
      if (sgn > 0 && standNear(ss, 52)) continue;   /* LAB-V3 v1 */
      const lat = sgn * (31 + Math.pow(Math.random(), 1.3) * 28);
      const x = a.p.x + a.side.x * lat + (Math.random() - 0.5) * 8;
      const z = a.p.z + a.side.z * lat + (Math.random() - 0.5) * 8;
      if (x > 40 && x < 400 && z > -430 && z < -380) continue;
      p.set(x, 0, z);
      e.set(0, Math.random() * TAU, 0);
      q.setFromEuler(e);
      const k = 0.55 + Math.random() * 0.75;
      sc.set(k, k * (0.42 + Math.random() * 0.3), k);
      m4.compose(p, q, sc);
      im.setMatrixAt(n, m4);
      col.setHSL(0.26 + Math.random() * 0.05, 0.14 + Math.random() * 0.12, 0.72 + Math.random() * 0.22);
      im.setColorAt(n, col);
      n++;
    }
    im.count = n;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = false;
    world.add(im);
  }

  /* 路边草丛：实例化交叉面片，只在护墙外 17–47 m 分布 */
  function buildTufts() {
    const N = 3200;
    const geo = crossGeo(1.05, 0.58);
    const mat = new T.MeshLambertMaterial({ map: TEX.tuft, alphaTest: 0.32, side: T.DoubleSide, vertexColors: true, emissive: 0x233014 });
    const im = new T.InstancedMesh(geo, mat, N);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    const p = new T.Vector3(), sc = new T.Vector3(), col = new T.Color();
    let n = 0, guard = 0;
    while (n < N && guard < N * 8) {
      guard++;
      const ss = Math.random() * PATH.len;
      const a = at(ss);
      const sgn = Math.random() < 0.5 ? -1 : 1;
      const lat = sgn * (18.5 + Math.pow(Math.random(), 1.7) * 42);
      /* 看台 / 维修区脚下不长草 */
      if (sgn > 0 && standNear(ss, 48)) continue;   /* LAB-V3 v1 */
      const x = a.p.x + a.side.x * lat + (Math.random() - 0.5) * 5;
      const z = a.p.z + a.side.z * lat + (Math.random() - 0.5) * 5;
      if (x > 40 && x < 400 && z > -430 && z < -380) continue;
      p.set(x, 0, z);
      e.set(0, Math.random() * TAU, 0);
      q.setFromEuler(e);
      const k = 0.62 + Math.random() * 0.72;
      sc.set(k, k * (0.8 + Math.random() * 0.55), k);
      m4.compose(p, q, sc);
      im.setMatrixAt(n, m4);
      col.setHSL(0.23 + Math.random() * 0.06, 0.10 + Math.random() * 0.12, 0.62 + Math.random() * 0.22);
      im.setColorAt(n, col);
      n++;
    }
    im.count = n;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = false;
    im.receiveShadow = false;
    world.add(im);
  }

  /* 林缘近树：森林段的树紧贴赛道（14~38 m），是高速下最强的速度参照。
     之前所有树都被 `free()` 挡在 72 m 外，赛道两侧因此是一圈空旷草地。 */
  function buildEdgeTrees() {
    const segs = [];
    [1, -1].forEach(sgn => SEG[sgn].forEach(o => { if (o.type === 'forest') segs.push(o); }));
    if (!segs.length) return;
    const stepS = 3.6;
    let cap = 0;
    segs.forEach(o => { cap += Math.ceil((o.b - o.a) * (PATH.len / PATH.N) / stepS) + 2; });
    const geoA = crossGeo(8.2, 10.4);
    const geoB = crossGeo(6.6, 11.4);
    const matA = new T.MeshLambertMaterial({ map: TEX.treeA, alphaTest: 0.28, side: T.DoubleSide, vertexColors: true, emissive: 0x1b2712 });
    const matB = new T.MeshLambertMaterial({ map: TEX.treeB, alphaTest: 0.28, side: T.DoubleSide, vertexColors: true, emissive: 0x1b2712 });
    const leafA = new T.InstancedMesh(geoA, matA, cap * 2);
    const leafB = new T.InstancedMesh(geoB, matB, cap * 2);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    const p = new T.Vector3(), sc = new T.Vector3(), col = new T.Color();
    let na = 0, nb = 0;
    segs.forEach(o => {
      const span = (o.b - o.a) * (PATH.len / PATH.N);
      const cnt = Math.max(2, Math.round(span / stepS));
      for (let k = 0; k < cnt; k++) {
        const t = (k + Math.random() * 0.6) / cnt;
        const s = PATH.cum[o.a] + t * span;
        const a = at(s);
        const rows = 2 + (Math.random() < 0.45 ? 1 : 0);
        for (let r = 0; r < rows; r++) {
          const lat = o.sgn * (BAR_LAT[o.sgn][((o.a + Math.round(t * (o.b - o.a))) % PATH.N + PATH.N) % PATH.N]
            + 5.2 + r * (7 + Math.random() * 6) + Math.random() * 4);
          const x = a.p.x + a.side.x * lat + (Math.random() - 0.5) * 3;
          const z = a.p.z + a.side.z * lat + (Math.random() - 0.5) * 3;
          const kk = 0.66 + Math.random() * 0.52;
          p.set(x, 0.8 + Math.random() * 0.5, z);
          e.set(0, Math.random() * TAU, 0);
          q.setFromEuler(e);
          sc.set(kk, kk * (0.86 + Math.random() * 0.3), kk);
          m4.compose(p, q, sc);
          if ((na + nb) % 2 === 0 && na < cap * 2) {
            leafA.setMatrixAt(na, m4);
            col.setHSL(0.26 + Math.random() * 0.05, 0.10 + Math.random() * 0.12, 0.56 + Math.random() * 0.20);
            leafA.setColorAt(na, col);
            na++;
          } else if (nb < cap * 2) {
            leafB.setMatrixAt(nb, m4);
            col.setHSL(0.275 + Math.random() * 0.05, 0.09 + Math.random() * 0.12, 0.52 + Math.random() * 0.20);
            leafB.setColorAt(nb, col);
            nb++;
          }
        }
      }
    });
    leafA.count = na; leafB.count = nb;
    if (leafA.instanceColor) leafA.instanceColor.needsUpdate = true;
    if (leafB.instanceColor) leafB.instanceColor.needsUpdate = true;
    leafA.castShadow = leafB.castShadow = false;
    world.add(leafA); world.add(leafB);
    console.log('TRACK edge trees A=' + na + ' B=' + nb);
  }

  function buildWorld() {
    buildSegments();
    /* LAB-V3 v1: PATH.len is known only after buildPath(); recompute the
       stand spacing here, before any scenery is placed. */
    STAND_S = LAYOUT === 'speed'
      ? [158, PATH.len * 0.45, PATH.len * 0.78]
      : [158, 300, 2390];
    buildSky();
    buildGround();
    buildRoad();
    buildGantry();
    spread(1430, 742).forEach(s => buildArch(s));
    buildPit();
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
    buildAds();
    buildTrackFurniture();
    buildTrees();
    buildEdgeTrees();
    buildBushes();
    buildTufts();
    buildHills();
    buildBermTerrain();   /* LAB-V3 v1: real relief outside the guardrail */

    /* 光照 */
    const hemi = new T.HemisphereLight(0x9fb4d0, 0x4d4838, 0.46);
    world.add(hemi);

    sun = new T.DirectionalLight(0xffd3a4, 1.68);
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowMap, shadowMap);
    sun.shadow.camera.left = -SHADOW_R;
    sun.shadow.camera.right = SHADOW_R;
    sun.shadow.camera.top = SHADOW_R;
    sun.shadow.camera.bottom = -SHADOW_R;
    sun.shadow.camera.near = 60;
    sun.shadow.camera.far = 210;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.022;
    sunTarget = new T.Object3D();
    world.add(sunTarget);
    sun.target = sunTarget;
    world.add(sun);

    const bounce = new T.DirectionalLight(0xa8c0dc, 0.18);
    bounce.position.set(0.6, 0.4, -0.8);
    world.add(bounce);

    carFX = new T.Group();
    carRoot.add(carFX);
    /* 烟粒子挂 world（不跟车走），初始化一次即可 */
    buildSmoke();

    /* 车底接地阴影 */
    carBlob = new T.Mesh(new T.PlaneGeometry(6.4, 3.1),
      new T.MeshBasicMaterial({ map: TEX.blob, transparent: true, depthWrite: false, color: 0x000000, opacity: 0.95 }));
    carBlob.rotation.x = -Math.PI / 2;
    carBlob.position.y = 0.015;
    carBlob.renderOrder = 2;
    carFX.add(carBlob);

    /* 车头射灯（黄昏氛围） */
    [[-0.66, 0.62, 1.95, -0.9], [0.66, 0.62, 1.95, 0.9]].forEach(([x, y, z, tx]) => {
      const sp = new T.SpotLight(0xffeccd, 13, 70, 0.46, 0.72, 1.2);
      sp.position.set(x, y, z);
      sp.target.position.set(tx, -0.4, 22);
      carFX.add(sp);
      carFX.add(sp.target);
      headBeams.push(sp);
    });
  }

  /* ============================================================
     04 · 车辆姿态与驱动
     三台车的差别全在 SPEC 里：传动比、轮胎半径、推重比、侧向抓地、
     红线转速、车身姿态系数。换车时由 app 调 setCar() 热替换。
     ============================================================ */
  const BASE_SPEC = {
    id: 'ferrari',
    gears: [3.30, 2.20, 1.60, 1.25, 1.02, 0.86, 0.72], final: 4.30,
    rRear: 0.357, rFront: 0.343, redline: 9000, idle: 900,
    aLat: 15.6, powerW: 340000, massKg: 1430, topMs: 88.9,
    accMax: 9.8, decelMax: 16.5, rollK: 0.0455, pitchK: 0.0225,
    wb: 2.65, len: 4.527, hgt: 1.211, vmaxKmh: 320,
  };
  let SPEC = Object.assign({}, BASE_SPEC);

  const SIM = {
    s: 0, v: 62, a: 0, rpm: 900, rpmShow: 900, gear: 3, shift: 0, shiftCd: 0,
    latG: 0, longG: 0, throttle: 0, brake: 0, steer: 0, spin: 0,
    roll: 0, pitch: 0, lap: 1, lapT: 0, best: 0, last: 0, vmax: 0, gmax: 0,
    /* 单圈计时：splits 是 S1/S2/终点的累计时间；lapVmax/lapGmax 只统计本圈 */
    splits: [0, 0, 0], bestSplits: [], lapVmax: 0, lapGmax: 0,
    paused: false, scale: 1, t: 0, dist: 0,
    tyreT: 28, tyreGrip: 0.88,   /* LAB-TYRE v1 · 冷胎起步 */

    /* ---- 玩家操控引入的自由度 ----
       lat  = 相对中心线的横向偏移（正 = 沿 side 方向，即车辆左侧）
       yaw  = 世界朝向角（yaw 增大 = 车头向左，与 three 的 +Y 旋转同向）
       psi  = yaw − 赛道切线角（车头相对路径的偏航角），每步重算
       off  = 在草地/缓冲区上（抓地力下降）
       hitT = 撞墙后的冲击计时（给镜头与音效用） */
    lat: 0, yaw: 0, psi: 0, yawRate: 0, off: 0, hitT: 0, hitMag: 0,
    /* 满舵转角的一阶跟随值：smax 随 v² 变，刹车入弯时若让它瞬变，
       方向盘不动而转角自己涨 10 倍，车会突然"咬"进弯。 */
    smaxF: 0.42,
    /* shiftKick = 换挡冲击的视觉量 1→0，喂给镜头做一次短促仰俯；
       prevWantYaw = 上一物理步的偏航率指令，用来做前馈（见 updateDrive） */
    shiftKick: 0, prevWantYaw: 0,
    /* latV = 车体坐标下的横向速度（m/s）。轮胎不是瞬间给出侧向力的，
       lat 必须由它积分，否则车头一转车身就横着平移，读起来"贴轨道"。 */
    kEff: 0, sdot: 0, latV: 0, rollV: 0, pitchV: 0, popT: 0,
  };

  /* ============================================================
     输入层
     默认是 AUTO：由纯跟踪控制器沿赛车线自动跑（和以前一样的演示效果）。
     玩家一按方向键/WASD 就切到 MANUAL，操控权交出去，直到按 R 交还。
     输入本身做二阶平滑（不是直接读按键），否则键盘是 0/1 阶跃，
     方向盘会在按下的一瞬间"啪"地打到底 —— 这正是用户说的"生硬"。
     ============================================================ */
  /* LAB-TYRE v1: a compact, physically motivated tyre thermal model. */
  const TYRE = { ambient: 28, optLo: 88, optHi: 112, hot: 135 };
  const TYRE_HUD = { val: null, state: null, fill: null, bar: null, tick: 0 };

  /* LAB-WORLD v1 · 物理世界层在 app/world.js。下面是空实现兜底：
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

  const CTRL = {
    manual: false,
    key: { thr: 0, brk: 0, left: 0, right: 0 },
    thr: 0, brk: 0, steer: 0,        // 平滑后的实际输入
    steerV: 0,                       // 方向盘角速度（调试/探针用）
    steerF: 0,                       // 平滑后的实际转角（delta 用它，抹掉速率拐角）
    assist: 0,                       // 接管辅助剩余量 0..1
    pad: 0,
    hintT: 0,
    handover: 0,   /* LAB-TRACK-SMOOTH v1 */
  };
  let CTRL_BOUND = false;
  /* LAYOUT / TYRE / VISUAL v1: structured probe for the regression suite. */
  window.__LAB_TRACK = function () {
    let refs = 0, v3Tris = 0, v3Meshes = 0;
    if (world) world.traverse(function (o) {
      if (o.isInstancedMesh && o.name === 'speedRef') refs += o.count;
      /* LAB-V3 v1: exact cost of the new terrain, for the perf audit. */
      if (o.userData && o.userData.labV3Tris) {
        v3Tris += o.userData.labV3Tris;
        v3Meshes++;
      }
    });
    return { layout: LAYOUT, len: PATH.len, corners: PATH.corners.length,
      deco: PATH.deco || 1, hillScale: PATH.hillScale || 1,
      topMs: SPEC.topMs, vmaxKmh: SPEC.vmaxKmh,
      tyreT: SIM.tyreT, tyreGrip: SIM.tyreGrip, steerF: CTRL.steerF, v: SIM.v,
      skyGap: sky && camera ? sky.position.distanceTo(camera.position) : -1,
      carVisible: carRoot ? carRoot.visible : null, refs: refs,
      hiddenMeshes: cockpitMeshes ? cockpitMeshes.length : 0,
      spin: SIM.spin, world: WORLD.probe(),
      bankDeg: OVAL_BANK_DEG, bankSlope: BANK_SLOPE,
      ovalR: OVAL_R, vEq: SIM.vEq || 0,
      lap: SIM.lap, best: SIM.best,
      tyreEff: SIM.tyreEff || 0, tyreWarm: SIM.tyreWarm || 0,
      engine: SPEC.engine || 'v8',
      v3Tris: v3Tris, v3Meshes: v3Meshes };   /* LAB-V3 v1 */
  };
  /* LAB-TYRE v2: telemetry hook still needs an INSTANT working tyre,
     but the user-facing warm-up is a gradual heat source. */
  window.__LAB_WARM = function () {
    SIM.tyreT = 98; SIM.tyreCore = 98; SIM.tyreWarm = 0;
    return SIM.tyreT;
  };

  /* 联调：?cin=油门,刹车,左,右（0/1）—— headless 下没法按键，用它注入输入 */
  const CINQ = new URLSearchParams(location.search).get('cin');
  const CIN = CINQ ? CINQ.split(',').map(Number) : null;

  /* 最佳圈持久化（file:// 下 localStorage 可能被拒，全部包在 try 里）· 按车型分开记 */
  let BEST_KEY = 'f458.lap.v1' + LAYOUT_SUFFIX;
  let bestLap = 0, bestSplitsLap = [];
  function loadBest() {
    bestLap = 0; bestSplitsLap = [];
    try {
      const raw = localStorage.getItem(BEST_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && o.t > 20 && o.t < 900) {
          bestLap = o.t;
          if (Array.isArray(o.s) && o.s.length === 3) bestSplitsLap = o.s.slice();
        }
      }
    } catch (e) { void e; }
    SIM.best = bestLap; SIM.bestSplits = bestSplitsLap.slice();
  }
  loadBest();
  function saveBest() {
    try { localStorage.setItem(BEST_KEY, JSON.stringify({ t: bestLap, s: bestSplitsLap })); } catch (e) { void e; }
  }


  let wheels = [];     // {grp, pivot, front, anchor}
  const _wp = new T.Vector3();
  const _qP = new T.Quaternion(), _qI = new T.Quaternion();
  const _qS = new T.Quaternion(), _qR = new T.Quaternion(), _qB = new T.Quaternion();
  const _qC = new T.Quaternion();
  const _eA = new T.Euler(), _eB = new T.Euler(), _eC = new T.Euler(), _eD = new T.Euler();

  function setupWheels() {
    ['fwheel', 'rwheel'].forEach(id => {
      const mod = partsById.get(id);
      if (!mod || !mod.group.userData.spread) return;
      mod.group.userData.spread.forEach(grp => {
        /* 已经建过枢轴就别再套一层，但必须重新登记进 wheels——
           setCar() 每次都会先清空 wheels，早先这里直接 return，
           结果换过车的轮组数组永远是空的：轮子不转、不转向，
           只跟着车身一起滚转，过弯时就会陷进路面/悬空。 */
        if (grp.userData.pivot) {
          const pv = grp.userData.pivot;
          const home = grp.userData.home || new T.Vector3();
          wheels.push({ grp: grp, pivot: pv, front: id === 'fwheel',
            anchor: home.clone().add(pv.position) });
          return;
        }
        if (grp.userData.home) grp.position.copy(grp.userData.home);
        grp.updateWorldMatrix(true, true);
        const box3 = new T.Box3().setFromObject(grp);
        const c = box3.getCenter(new T.Vector3());
        const pivot = new T.Group();
        pivot.position.copy(grp.worldToLocal(c.clone()));
        const kids = grp.children.slice();
        kids.forEach(k => { k.position.sub(pivot.position); pivot.add(k); });
        grp.add(pivot);
        grp.userData.pivot = pivot;
        /* 轮心在车体坐标系里的静止位置，赛道模式靠它把轮胎钉在地面上 */
        wheels.push({ grp, pivot, front: id === 'fwheel',
          anchor: grp.position.clone().add(pivot.position) });
      });
    });
  }

  /* ============================================================
     02b · 赛车线（外—内—外）
     曲率驱动的最优走线：弯心最大内切，入弯前外放，出弯延迟回中。
     纯几何推导，无随机，赛道一改自动跟着重算。
     ============================================================ */
  function buildRacingLine() {
    const N = PATH.N, k = PATH.curv;
    const ds = PATH.len / N;

    /* (1) 全局方向校验：nInward = -sign(k) * side 是否真的指向弯心 */
    let vote = 0;
    for (let i = 0; i < N; i += 4) {
      if (Math.abs(k[i]) < 0.0045) continue;
      const a = PATH.pts[i], b = PATH.pts[(i + 9) % N];
      const dx = b.x - a.x, dz = b.z - a.z;
      const sd = PATH.side[i];
      vote += Math.sign((sd.x * dx + sd.z * dz) * -Math.sign(k[i]));
    }
    const gs = vote >= 0 ? 1 : -1;

    /* (2) 弯内单位方向场（原始），曲率符号翻转处会突变 */
    const rx = new Float32Array(N), rz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const sg = -Math.sign(k[i] || 1) * gs;
      rx[i] = PATH.side[i].x * sg;
      rz[i] = PATH.side[i].z * sg;
    }
    /* (3) 三角核平滑方向场 → 直道上方向连续过渡，位置不会跳 */
    const nx = new Float32Array(N), nz = new Float32Array(N);
    const RR = 24;
    for (let i = 0; i < N; i++) {
      let ax = 0, az = 0;
      for (let j = -RR; j <= RR; j++) {
        const w = 1 - Math.abs(j) / (RR + 1);
        const q = (i + j + N) % N;
        ax += rx[q] * w; az += rz[q] * w;
      }
      const L = Math.hypot(ax, az) || 1;
      nx[i] = ax / L; nz[i] = az / L;
    }

    /* (4) 强度：平滑后的 |k|，指数压缩让中等半径的弯也吃满偏移 */
    let ka = new Float32Array(N);
    for (let i = 0; i < N; i++) ka[i] = Math.abs(k[i]);
    for (let pass = 0; pass < 3; pass++) {
      const tmp = new Float32Array(N), R2 = 16;
      for (let i = 0; i < N; i++) {
        let sum = 0;
        for (let j = -R2; j <= R2; j++) sum += ka[(i + j + N) % N];
        tmp[i] = sum / (2 * R2 + 1);
      }
      ka = tmp;
    }
    const KREF = 1 / 118;                    /* 半径 118 m 的弯 = 满偏移 */
    const MAXL = PATH.halfW - 1.15;          /* 6.35 m，外侧车轮刚好压到白线 */
    const lat = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      lat[i] = MAXL * clamp(Math.pow(ka[i] / KREF, 0.62), 0, 1);
    }

    /* (5) 相位补偿：入弯前把车推向弯外，apex 后才压回内侧 */
    const LG = 15, look = 28;
    const ph = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      ph[i] = (lat[(i + LG) % N] - lat[(i - LG + N) % N]) / (2 * LG * ds);
    }
    for (let i = 0; i < N; i++) {
      lat[i] = clamp(lat[i] - ph[i] * look, -MAXL * 1.05, MAXL * 1.02);
    }
    /* (6) 收一次折角，防止补偿项留下锯齿 */
    for (let pass = 0; pass < 2; pass++) {
      const tmp = new Float32Array(N), R3 = 6;
      for (let i = 0; i < N; i++) {
        let sum = 0;
        for (let j = -R3; j <= R3; j++) sum += lat[(i + j + N) % N];
        tmp[i] = sum / (2 * R3 + 1);
      }
      lat.set(tmp);
    }

    PATH.lat = lat; PATH.nx = nx; PATH.nz = nz;
    let mx = 0;
    for (let i = 0; i < N; i++) mx = Math.max(mx, Math.abs(lat[i]));
    console.log('RACELINE maxLat=' + mx.toFixed(2) + 'm halfW=' + PATH.halfW + ' gs=' + gs);
  }

  function latAt(s, out) {
    out = out || LINE_OUT;
    const L = PATH.len;
    s = ((s % L) + L) % L;
    const f = (s / L) * PATH.N;
    const i = Math.floor(f) % PATH.N, u = f - Math.floor(f);
    const j = (i + 1) % PATH.N;
    if (!PATH.lat) { out.lat = 0; out.nx = 0; out.nz = 1; return out; }
    out.lat = lerp(PATH.lat[i], PATH.lat[j], u);
    out.nx = lerp(PATH.nx[i], PATH.nx[j], u);
    out.nz = lerp(PATH.nz[i], PATH.nz[j], u);
    return out;
  }

  function buildProfile() {
    const N = PATH.N, ds = PATH.len / N;
    const v = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const k = Math.abs(PATH.curv[i]);
      v[i] = k < 1e-5 ? SPEC.topMs : Math.min(SPEC.topMs, Math.sqrt(SPEC.aLat * BANK / k));
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = N - 1; i >= 0; i--) {
        const nx = v[(i + 1) % N];
        v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * SPEC.decelMax * ds));
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < N; i++) {
        const pv = v[(i - 1 + N) % N];
        const acc = Math.min(SPEC.accMax, SPEC.powerW / (SPEC.massKg * Math.max(pv, 6)));
        v[i] = Math.min(v[i], Math.sqrt(pv * pv + 2 * acc * ds));
      }
    }
    PATH.vProf = v;
  }

  function profAt(s) {
    const L = PATH.len;
    s = ((s % L) + L) % L;
    const f = (s / L) * PATH.N;
    const i = Math.floor(f) % PATH.N, u = f - Math.floor(f);
    return lerp(PATH.vProf[i], PATH.vProf[(i + 1) % PATH.N], u);
  }

  /* 世界位置由 (s, lat) 还原；lat 正 = 沿 side 方向（车辆左侧） */
  function posAt(s, lat, out) {
    const A = at(s);
    out = out || _posOut;
    out.x = A.p.x + A.side.x * lat;
    out.z = A.p.z + A.side.z * lat;
    return out;
  }
  const _posOut = { x: 0, z: 0 };
  /* 赛道切线角，与 carRoot.rotation.y 同一套约定 */
  function roadYawAt(s) {
    const A = at(s);
    return Math.atan2(A.tan.x, A.tan.z);
  }
  function wrapPi(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  /* 按车速挑一个"转速落在红线 90% 以内"的最低挡位。
     静止起步时如果还挂在 4 挡，头 1 s 全在降挡、每 0.26 s 断一次油，
     踩到底也肉得像没给油 —— 这是"起步提不上速"的首要原因。 */
  function gearForSpeed(v) {
    const n = SPEC.gears ? SPEC.gears.length : 7;
    for (let i = 0; i < n; i++) {
      const rpm = (v / (TAU * SPEC.rRear)) * SPEC.gears[i] * SPEC.final * 60;
      if (rpm <= SPEC.redline * 0.9) return i + 1;
    }
    return n;
  }

  function resetDrive(s0, v0) {
    SIM.s = s0 || 0;
    SIM.v = v0 === undefined ? 68 : v0;
    SIM.gear = gearForSpeed(SIM.v);
    SIM.rpmShow = Math.max(SPEC.idle,
      (SIM.v / (TAU * SPEC.rRear)) * SPEC.gears[SIM.gear - 1] * SPEC.final * 60);
    SIM.lap = 1; SIM.lapT = 0; SIM.last = 0;
    SIM.best = bestLap;
    SIM.bestSplits = bestSplitsLap.slice();
    SIM.splits = [0, 0, 0]; SIM.lapVmax = 0; SIM.lapGmax = 0;
    SIM.vmax = 0; SIM.gmax = 0; SIM.t = 0; SIM.dist = 0;
    resT = 0;
    if (DOM.tResult) DOM.tResult.classList.remove('on');
    if (rpmHot) {
      rpmHot = false;
      if (DOM.tRpm && DOM.tRpm.parentNode) DOM.tRpm.parentNode.classList.remove('hot');
    }
    SIM.roll = SIM.pitch = 0; SIM.steer = 0; SIM.spin = 0;
    SIM.slip = 0; SIM.sat = 0;
    SIM.latG = SIM.longG = 0; SIM.throttle = SIM.brake = 0;
    SIM.a = 0;
    /* 起始位置落在赛车线上，车头沿切线 —— 与 AUTO 模式的稳态一致 */
    const line = latAt(SIM.s);
    SIM.lat = line.lat;
    SIM.yaw = roadYawAt(SIM.s);
    SIM.psi = 0; SIM.yawRate = 0; SIM.kEff = 0; SIM.sdot = 0; SIM.latV = 0;
    SIM.off = 0; SIM.hitT = 0; SIM.hitMag = 0; SIM.rollV = 0; SIM.pitchV = 0;
    SIM.shiftKick = 0; SIM.prevWantYaw = 0;
    SIM.smaxF = steerMaxAt(SIM.v);
    CTRL.steer = CTRL.steerF = CTRL.steerV = 0;
    traceBuf.length = 0; traceT = -1; traceReady = false;
    const strip = document.querySelector('.tstrip');
    if (strip) strip.classList.remove('on');
    SIM.shift = 0; SIM.shiftCd = 0;
    CTRL.thr = CTRL.brk = CTRL.steer = 0; CTRL.steerV = 0;
    accT = 0;
    clearSmoke();
    if (typeof poseReset === 'function') poseReset();
    traceBuf.length = 0;
  }

  /* 换挡：真实变速箱不可能每 8 ms 换一次挡。
     没有冷却时，一脚刹车从 220 km/h 掉到 60 km/h 会在 0.2 s 内连降 4 挡 ——
     听感是"啪啪啪啪"四声排气回火，HUD 的挡位数字闪成一片。
     冷却 0.26 s，并允许掉转速太多时一次跨两挡（kickdown），
     读起来才像自动变速箱而不是坏的换挡逻辑。 */
  const SHIFT_T = 0.13;      /* 换挡断油时长，shiftTo 与纵向模型共用 */
  function shiftTo(g) {
    const n = SPEC.gears ? SPEC.gears.length : 7;
    g = Math.max(1, Math.min(n, g | 0));
    if (g === SIM.gear || SIM.shiftCd > 0) return;
    const up = g > SIM.gear;
    SIM.gear = g;
    SIM.shift = SHIFT_T;
    SIM.shiftCd = 0.26;
    /* 升挡给一次排气回火 + 镜头冲击。这是"有劲儿"最便宜也最直接的线索：
       转速刚顶到红线、车身被顶一下、尾喉炸一声，三者同一帧发生，玩家就知道
       刚才那一挡是"用完了"而不是"没力了"。节气门不开的时候不炸，
       否则匀速巡航也会一路放炮，像故障。 */
    if (up && SIM.throttle > 0.55) {
      SIM.popT = 1;
      SIM.shiftKick = clamp(SIM.throttle, 0, 1) * clamp(SIM.rpmShow / SPEC.redline, 0, 1);
    }
  }
  function shiftUp() { shiftTo(SIM.gear + 1); }      /* 保留给外部/调试调用 */
  function shiftDown() { shiftTo(SIM.gear - 1); }

  /* ============================================================
     固定步长物理 + 渲染插值
     之前物理直接吃渲染帧的 dt：显示器 60 Hz，但帧时间在 16~30 ms 之间抖，
     车位每帧前进 1.4 m / 2.6 m 交替跳，镜头再怎么平滑读起来也是"一顿一顿"。
     现在物理固定 1/120 s 推进（圈速也与帧率无关），渲染在最近两步之间
     按 alpha 插值：帧率只决定采样密度，不决定运动量。
     ============================================================ */
  const STEP = 1 / 120;
  let accT = 0;
  const POSE_A = {}, POSE_B = {}, POSE_R = {};
  let poseOn = false;

  function poseSet(p, S) {
    p.s = S.s; p.slip = S.slip; p.roll = S.roll; p.pitch = S.pitch;
    p.steer = S.steer; p.spin = S.spin; p.latG = S.latG; p.brake = S.brake;
    p.lat = S.lat; p.yaw = S.yaw; p.longG = S.longG;
  }
  function poseCopy(dst, src) {
    dst.s = src.s; dst.slip = src.slip; dst.roll = src.roll; dst.pitch = src.pitch;
    dst.steer = src.steer; dst.spin = src.spin; dst.latG = src.latG; dst.brake = src.brake;
    dst.lat = src.lat; dst.yaw = src.yaw; dst.longG = src.longG;
  }
  function poseCapture() { poseSet(POSE_B, SIM); }

  /* 一步开始时把 B 抄进 A：一帧里可能跑 2~8 步，插值只需要
     "上一个物理步的末态"和"当前步的末态"这一对。 */
  function poseSwap() { poseCopy(POSE_A, POSE_B); }

  function poseReset() {
    poseSet(POSE_B, SIM);
    poseCopy(POSE_A, POSE_B);
    poseOn = true;
    applyPose(POSE_B);
  }

  function poseLerp(a) {
    if (!poseOn) return;
    const A = POSE_A, B = POSE_B, R = POSE_R;
    let sa = A.s, sb = B.s;
    /* 越线：末段 → 起点取最短弧，否则插值会把车倒着弹回整圈 */
    if (sb < sa - PATH.len * 0.5) sb += PATH.len;
    else if (sa < sb - PATH.len * 0.5) sa += PATH.len;
    R.s = (sa + (sb - sa) * a) % PATH.len;
    R.slip = A.slip + (B.slip - A.slip) * a;
    R.roll = A.roll + (B.roll - A.roll) * a;
    R.pitch = A.pitch + (B.pitch - A.pitch) * a;
    R.steer = A.steer + (B.steer - A.steer) * a;
    R.spin = A.spin + wrapPi(B.spin - A.spin) * a;
    R.latG = A.latG + (B.latG - A.latG) * a;
    R.longG = A.longG + (B.longG - A.longG) * a;
    R.brake = A.brake + (B.brake - A.brake) * a;
    R.lat = A.lat + (B.lat - A.lat) * a;
    /* 朝向也走最短弧插值：否则 179° → −179° 会整圈甩回来 */
    R.yaw = A.yaw + wrapPi(B.yaw - A.yaw) * a;
    applyPose(R);
  }

  function applyPose(P) {
    const A = at(P.s);
    const lat = P.lat === undefined ? latAt(P.s).lat : P.lat;
    carRoot.position.set(A.p.x + A.side.x * lat, bankY(lat),
      A.p.z + A.side.z * lat);
    carRoot.rotation.set(0, P.yaw + P.slip, BANK_ROLL, 'YXZ');

    /* 压路肩：越靠近白线，悬挂颠簸越明显（4.9 m 起，6.4 m 满）
       这里必须用实际横向位置，不是赛车线偏移 —— 玩家可以自己决定压不压 */
    const kerb = clamp((Math.abs(lat) - 4.9) / 1.5, 0, 1);
    /* LAB-DRIVE v1: stronger kerb + continuous micro-texture at speed */
    const vN = clamp((SIM.v || 0) / 70, 0, 1);
    const micro = (snz(SIM.t, 11.3) * 0.62 + snz(SIM.t + 2.7, 17.1) * 0.38)
      * 0.0042 * vN;
    const rum = (Math.sin(P.s * 0.63) * 0.62 + Math.sin(P.s * 1.51) * 0.38)
      * 0.048 * kerb * (lat > 0 ? 1 : -1) + micro;
    /* 悬挂载荷：侧向和纵向一起把车身压下去。之前只有侧向，
       于是全力刹车时车身只会"点头"，不会连带下沉，重心转移读不出来。 */
    const load = Math.abs(P.latG) * 0.017 + Math.abs(P.longG) * 0.007;
    if (carTilt) {
      carTilt.rotation.set(P.pitch, 0, P.roll + rum * 1.2, 'YXZ');
      carTilt.position.y = -load + rum + WORLD.getSusp() * 0.055;
      /* 前后位移只有 7 mm，但配合俯仰能把"刹车点头 / 加速后坐"从旋转变成有重心的位移 */
      carTilt.position.z = -clamp(P.longG || 0, -1.9, 1.3) * 0.007;
    }

    /* 轮组的两个自由度必须分开给：
         · 水平 —— 跟随车身滚转（轮拱与轮心始终同轴，才不会切进轮胎侧面）
         · 竖直 —— 保持静止高度（5 cm 的沉降被悬架行程吸收，轮胎不扎进路面）
       上一版把轮心整个钉死在世界上，车身滚 3.7° 时轮拱相对轮胎横移 4~5 cm，
       轮拱直接切进轮胎侧壁 —— 这就是"过弯轮胎穿模"。
       反过来完全跟随也不行：内侧轮胎会沉 5.5 cm 扎进路面。
       姿态只抵消 62% 的车身滚转，留下约 1.4° 外倾：
       既贴地，又不会像"轮胎钉在地面、车身在上面晃"。 */
    const rollNow = P.roll + rum * 1.2;
    const tiltY = carTilt ? carTilt.position.y : 0;
    if (carTilt) {
      _qP.setFromEuler(_eA.set(P.pitch, 0, rollNow, 'YXZ'));
      _qI.copy(_qP).invert();
      _qB.identity().slerp(_qI, 0.62);
    } else {
      _qP.identity(); _qI.identity(); _qB.identity();
    }
    for (const w of wheels) {
      const piv = w.pivot;
      if (!piv) continue;
      /* 轮心：先按车身滚转摆到"跟着车身走"的位置，再把竖直分量换回静止高度 */
      _wp.copy(w.anchor).applyQuaternion(_qP);
      /* 再叠一点反向的悬挂行程：车身被颠起来时轮子往下压住路面，
         两者相对运动 1 cm 左右就够了 —— 轮胎整块跟着车身跳是最大的"假" */
      _wp.y = w.anchor.y - tiltY - rum * 0.35;
      _wp.applyQuaternion(_qI).sub(piv.position);
      w.grp.position.copy(_wp);
      /* 姿态：父级逆 × 转向 × 外倾 × 滚动（滚动是绕轮自身轴，必须在转向之后） */
      _qS.setFromEuler(_eB.set(0, w.front ? P.steer : 0, 0, 'YXZ'));
      /* 外倾：横向载荷越大，轮子越向弯心倒（负外倾）。1 g 约 1.2°，只是暗示。 */
      _qC.setFromEuler(_eD.set(0, 0, clamp(P.latG || 0, -1.4, 1.4) * 0.020, 'YXZ'));
      _qR.setFromEuler(_eC.set(P.spin * (w.front ? 1.04 : 1), 0, 0, 'YXZ'));
      piv.quaternion.copy(_qB).multiply(_qS).multiply(_qC).multiply(_qR);
    }

    setBrakeLights(P.brake > 0.08);
  }

  /* ============================================================
     满舵对应的前轮转角。

     必须按**抓地极限**给，不能按"机械最大转角"给。实测（_build/gain.js）：
     旧式 0.42·(1−0.58·v/vmax) 在 160 km/h 仍是 17.1°，而该速度的抓地极限
     只需要 1.5° —— 于是方向盘推 **10% 就到极限，剩下 90% 行程全是推头死区**。
     300 km/h 更夸张，5% 饱和。玩家手指能用的只有整段行程的十分之一，
     所以只能一顿一顿地点按，读起来就是"操控性差"。

     现在让满舵 = MARGIN 倍极限横向加速度（MARGIN 取 1.7 是扫出来的：
       1.35 满舵只能到 91% 抓地，玩家永远探不到极限；2.0 线性区只剩 38%）。
       0 ~ 45% 舵 → 0~72% 抓地，完全线性；
       45% ~ 81% → 72%~99%，tanh 软饱和；
       81% ~ 100% → 贴在极限上，给出"再打也没用"的连续提示。
     低速（< 44 km/h）仍取机械极限 0.42 rad，掉头/挪车不受影响。
     ============================================================ */
  const STEER_MARGIN = 1.7;
  function steerMaxAt(v) {
    const lo = Math.sqrt((SPEC.wb * SPEC.aLat * STEER_MARGIN) / Math.tan(0.42));
    const r = Math.min(1, lo / Math.max(v, 0.5));
    return 0.42 * r * r;
  }

  /* ============================================================
     AUTO 模式的方向控制器：纯跟踪（pure pursuit）
     取前视点 look 处的赛车线，算目标点在车体系的方位角 α，
     需要的路径曲率 κ = 2·sin(α)/L，前轮角 δ = atan(wb·κ)。
     这是 Stanley / pure-pursuit 这一类几何跟踪器的标准形式，
     比"直接套几何角"自然：入弯提前、出弯回正都是连续的量。
     ============================================================ */
  function aiSteer(S, A) {
    const look = 7.5 + S.v * 0.40;
    const ts = S.s + look;
    /* 注意：at() 返回的是模块级复用对象 _at，A 也是它。
       必须先把自身世界坐标取出来，再去取前视点，否则 A 会被覆盖。 */
    const px = A.p.x + A.side.x * S.lat;
    const pz = A.p.z + A.side.z * S.lat;
    const B = at(ts);
    const lt = latAt(ts);
    const tx = B.p.x + B.side.x * lt.lat - px;
    const tz = B.p.z + B.side.z * lt.lat - pz;
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw);
    const lf = tx * sy + tz * cy;          /* 前向分量 */
    const ll = tx * cy - tz * sy;          /* 左向分量（yaw 增大 = 向左） */
    const alpha = Math.atan2(ll, Math.max(2.5, lf));
    const kappa = 2 * Math.sin(alpha) / Math.max(4, look);
    return clamp(Math.atan(SPEC.wb * kappa) * 1.08, -0.30, 0.30);
  }

  function updateDrive(dt) {
    const S = SIM;
    S.t += dt;
    WORLD.tick(dt, S);   /* LAB-WORLD: weather / damage / suspension */

    const A = at(S.s);
    const roadY = Math.atan2(A.tan.x, A.tan.z);
    /* at() 是复用对象，aiSteer 内部还会调一次，这里先把需要的量取干净 */
    const kRoad = A.k;
    /* WORLD.frame() only reads S + roadY; it never calls at(), so the
       reused-at() aliasing hazard does not apply here. */
    const WX = WORLD.frame(S, roadY);

    /* ---------------- 1 · 输入 ----------------
       油门刹车一阶平滑（踏板本来就是逐渐踩下去的），
       方向盘按速率积分（见下：键盘只有 0/±1，按住时长就是转角旋钮）。 */
    if (CIN) {
      if (!CTRL.manual) takeManual();
      CTRL.key.thr = CIN[0] ? 1 : 0;
      CTRL.key.brk = CIN[1] ? 1 : 0;
      CTRL.key.left = CIN[2] ? 1 : 0;
      CTRL.key.right = CIN[3] ? 1 : 0;
    }
    /* LAB-DRIVE v1: pedals are rate-integrated like the wheel, so a key
       press is a continuous stroke (0.29 s in / 0.19 s out), not a jump. */
    const thrT = CTRL.manual ? CTRL.key.thr : 0;
    const brkT = CTRL.manual ? CTRL.key.brk : 0;
    const rThr = thrT > CTRL.thr ? 4.2 : 6.2;
    const rBrk = brkT > CTRL.brk ? 4.8 : 7.0;
    CTRL.thr += clamp(thrT - CTRL.thr, -rThr * dt, rThr * dt);
    CTRL.brk += clamp(brkT - CTRL.brk, -rBrk * dt, rBrk * dt);
    {
      const st = CTRL.manual ? (CTRL.key.left - CTRL.key.right) : 0;
      /* 键盘只有 0 / ±1，所以「按多久」就是玩家唯一的转角旋钮。
         原来是 ζ=1 的二阶（ωn=12.2）：按住 0.2 s 就到了 70%，
         根本按不出"四成舵"这种可以维持的量，只能一顿一顿地点。
         改成**按速率积分**：0.38 s 走满整段行程，按住时长 ∝ 转角。
         回中(1.5)比打方向(2.6)慢得多 —— 松手不该像弹簧把方向盘拽回去，
         高速弯里松一下键，转角还有余量，不会立刻摆正跑偏；
         反打(4.2)最快 —— 真车救车就是一把甩过去，慢了就救不回来。 */
      const cur = CTRL.steer;
      const rev = st !== 0 && cur !== 0 && (st > 0) !== (cur > 0);
      const rate = st === 0 ? 2.6 : (rev ? 6.2 : 5.2);
      if (st === 0) {
        /* LAB-FEEL v4: damped self-centring - taper the return rate near
           zero so angular velocity reaches 0 continuously. A linear rate
           stops dead on the last frame and reads like a spring hitting a stop.
           Holding a partial lock still maps to hold-time. */
        const ez = clamp(Math.abs(cur) / 0.22, 0, 1);
        const rr = rate * (0.18 + 0.82 * ez);
        CTRL.steer = Math.abs(cur) <= rr * dt ? 0 : cur - Math.sign(cur) * rr * dt;
        CTRL.steerV = -Math.sign(cur) * rr;
      } else {
        const d = st - cur, stepLen = rate * dt;
        CTRL.steer = Math.abs(d) <= stepLen ? st : cur + Math.sign(d) * stepLen;
        CTRL.steerV = Math.sign(d) * rate;
      }
      /* 一阶平滑 30 ms：速率限制在按下/松开那一帧是加速度阶跃，
         不打磨会有轻微"顿"。只抹棱角，不改行程总量。 */
      CTRL.steerF += (CTRL.steer - CTRL.steerF) * (1 - Math.exp(-dt * 44));
    }
    if (CTRL.hintT > 0) CTRL.hintT -= dt;

    /* ---------------- 2 · 路面状态 ----------------
       6.4 m 是白线，7.5 m 是路面边缘，再往外就是草地/护栏。 */
    const absLat = Math.abs(S.lat);
    /* 沥青半宽 7.5 m，白线在 6.4 —— 6.4~7.5 还是柏油（路肩条），
       原来 6.35 就把整条边带判成草地，贴边走会突然没抓地、还多出 0.9 m/s² 滚阻，
       手感像"路边有一层泥"。真正的越野从路面外沿 7.1 起算。 */
    /* LAB-VISUAL v1: a 0/1 edge drops 45% of the grip in one frame -
       at 320 km/h that IS the invisible wall. Ramp 7.1 -> 9.3 m. */
    const offT = clamp((absLat - 7.1) / 2.2, 0, 1);
    S.off += (offT - S.off) * (1 - Math.exp(-dt * (offT ? 7 : 3)));
    const gripK = 1 - 0.45 * S.off;
    /* LAB-TYRE v2 · 双质量热模型。冷胎起步抓地 88%；胎面快速生热、
       胎体慢速蓄热，两者串联形成 S 形升温曲线，而不是"给油立刻爬、
       松油立刻停"的生硬斜坡。 */
    {
      const vN = clamp(S.v / 70, 0, 1.8);
      const heat = 0.30 * CTRL.thr + 0.65 * CTRL.brk +
        1.35 * Math.abs(S.latG) + 1.60 * vN * vN;
      const cool = (S.tyreT - WX.ambient) *
        (0.008 + 0.011 * vN + 0.045 * WX.wet);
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
    }

    /* ---------------- 3 · 转向 ----------------
       高速时机械转角必须收小：全速打满 24° 在物理上做不到，
       而且这个模的轮拱只留 8 cm 余量（上一版穿模就是 15° 造成的）。 */
    /* 满舵转角按抓地极限给（见 steerMaxAt）。用一阶跟随（τ≈140 ms）：
       刹车入弯时 v 掉一个档，smax 会自己涨好几倍，瞬变会让车"咬"进弯。 */
    S.smaxF += (steerMaxAt(S.v) - S.smaxF) * (1 - Math.exp(-dt * 13));
    const smax = S.smaxF;
    let delta;
    if (CTRL.manual) {
      delta = CTRL.steerF * smax;
      /* 接管辅助：刚接过方向盘的头 0.9 s，转向由 AI 逐渐淡出。
         否则玩家在看演示时点一下方向键，车正在弯心 —— 一接手就冲出去，
         体验上等于"接管即撞墙"。 */
      if (CTRL.assist > 0) {
        const a2 = aiSteer(S, A);
        delta = a2 + (delta - a2) * (1 - CTRL.assist);
        CTRL.assist = Math.max(0, CTRL.assist - dt / 0.9);
      }
    } else delta = aiSteer(S, A);
    /* LAB-WORLD: a damaged car wanders; the player must trim it. */
    delta = clamp(delta + WX.pull, -0.42, 0.42);

    const vv = Math.max(S.v, 0.5);
    let kCmd = Math.tan(delta) / SPEC.wb;          /* 曲率，左转为正 */
    /* 轮胎侧向抓地上限：超出就推头（understeer），车继续往外滑。
       —— 但饱和必须是"软"的。原来是 if (needA > grip) 硬截断：needA 越过 grip 的
       那一帧，曲率导数从 1 直接掉到 0，车身像撞进一堵棉花墙，入弯到极限时会"顿"一下。
       这里在 72% 处起拐、用 tanh 渐近到 100%，在拐点处一阶连续（导数都是 1），
       推头就变成"越给越推"的连续过程 —— 这是过弯顺不顺最关键的一处。 */
    const grip = SPEC.aLat * BANK * gripK * S.tyreGrip * WX.grip;
    const needA = vv * vv * Math.abs(kCmd);
    if (needA > 1e-6) {
      const x = needA / grip, knee = 0.82;
      const aEff = x <= knee ? needA
        : grip * (knee + (1 - knee) * Math.tanh((x - knee) / (1 - knee)));
      kCmd *= aEff / needA;
    }
    S.kEff = kCmd;
    /* 轮胎侧偏力不是瞬间建立的：偏航率先朝指令值一阶收敛（≈60 ms）。
       少了这一层，车头会"应声而转"，读起来像贴纸在轨道上滑；
       给太长又变成"打方向要等一下"。18 → 16 是把入弯的初段放软一点，
       配合下面的侧向滞后，整体是"先沉、再转"，不是"一打就拧"。 */
    const wantYaw = vv * kCmd;
    /* 前馈：轮胎建立侧偏力要 60 ms，只靠一阶滞后的话"打方向 → 车开始转"
       中间那段是空的。玩家感到没反应就会再打一把，回过神又得修回来 ——
       这就是"过弯一顿一顿"的来源。这里用偏航指令的导数做一个 55 ms 的提前量：
       稳态完全不变（导数项最终衰减到 0），只把瞬态做利落。上限压在 35%，
       避免键盘切键的阶跃把偏航率顶飞。 */
    const dWant = (wantYaw - S.prevWantYaw) / dt;
    S.prevWantYaw = wantYaw;
    const cap = Math.abs(wantYaw) * 0.35 + 0.22;
    const lead = clamp(dWant * 0.055, -cap, cap);
    S.yawRate += ((wantYaw + lead) - S.yawRate) * (1 - Math.exp(-dt * 26));
    S.kEff = S.yawRate / vv;

    /* ---------------- 4 · 纵向 ---------------- */
    /* LAB-TYRE v1: cold rubber has slightly higher rolling resistance. */
    /* LAB-WORLD: drag follows EFFECTIVE airspeed, so a headwind
       costs top speed and a tailwind gives some of it back. */
    const dragA = 0.30 + 3.0e-4 * WX.vAir * Math.abs(WX.vAir) +
      0.25 * clamp((1 - S.tyreGrip) / 0.12, 0, 1.5) + WX.dragAdd;
    /* LAB-WORLD: real attainable VMAX from FORCE BALANCE, not a fixed
       spec number. Steady state P/(m*v) = c*v^2 + r; five Newton
       steps solve the cubic. r carries rolling/weather drag and the
       headwind; P is derated by wet traction. Clear + calm collapses
       back to the manufacturer topMs, keeping 0-100 calibrated. */
    const Pm = (SPEC.powerW / SPEC.massKg) * WX.power;
    const cD = 3.0e-4;
    const rD = Math.max(0.18, 0.30 + WX.dragAdd +
      Math.max(0, -WX.windAlong) * 0.055);
    let vEq = SPEC.topMs;
    for (let nEq = 0; nEq < 5; nEq++) {
      const f = cD * vEq * vEq * vEq + rD * vEq - Pm;
      const df = 3 * cD * vEq * vEq + rD;
      vEq = clamp(vEq - f / df, 8, SPEC.topMs * 1.4);
    }
    S.vEq = vEq;
    let aLong, aMan, aAuto;
    {
      const aEng = Math.min(SPEC.accMax * 0.94, SPEC.powerW / (SPEC.massKg * Math.max(S.v, 6)));
      const thrEff = CTRL.thr * (1 - clamp(CTRL.brk * 1.35, 0, 1));
      aMan = thrEff * aEng * gripK * WX.power - dragA;
      const brkTyre = 0.80 + 0.20 * clamp((S.tyreGrip - 0.88) / 0.12, 0, 1);
      aMan -= CTRL.brk * SPEC.decelMax * WX.brake *
        (0.32 + 0.68 * gripK) * brkTyre;
      /* LAB-FEEL v4: fade coast drag continuously. The old 0/1 switch at
         brk=0.05 was a +0.55 m/s^2 step exactly when the brake came on. */
      const idleF = (1 - clamp(CTRL.thr / 0.12, 0, 1)) *
        (1 - clamp(CTRL.brk / 0.12, 0, 1));
      aMan -= 0.55 * idleF;
    }
    {
      /* LAB-WORLD: the real attainable VMAX (force balance) caps the
         AUTO target, so weather/road condition genuinely changes it. */
      const vT = Math.min(profAt(S.s) * 0.995 * (1 - 0.34 * S.off), vEq);
      aAuto = clamp((vT - S.v) / 0.42,
        -SPEC.decelMax * WX.brake, SPEC.accMax * WX.power);
      if (aAuto > 0) aAuto = Math.min(aAuto,
        Math.min(SPEC.accMax, SPEC.powerW / (SPEC.massKg * Math.max(S.v, 6))) * WX.power);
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
    if (S.off > 0.05) aLong -= S.off * 0.9 * WX.roll;      /* 草地滚阻（不要大到全油门也起不来） */
    /* 换挡断油：原来是"75 ms 砍到 15% 再瞬间满血"的方波，收尾那一帧
       纵向加速度从 1.4 g 直接跳回 7 g，读起来就是"顿一下"。改成 q² 收尾，
       头最狠、尾平滑接回，冲击感保留但不再有台阶。 */
    if (S.shift > 0) {
      const q = clamp(S.shift / SHIFT_T, 0, 1);
      /* LAB-TRACK-SMOOTH v1: bell-shaped cut, zero slope at both ends */
      aLong *= 1 - 0.52 * Math.sin(Math.PI * (1 - q));
      S.shift -= dt;
    }
    if (S.shiftKick > 0) S.shiftKick = Math.max(0, S.shiftKick - dt / 0.16);
    if (S.shiftCd > 0) S.shiftCd -= dt;
    S.a = aLong;
    /* No hard spec ceiling: the force balance decides the real top
       speed. This clamp is only a numerical safety net. */
    S.v = clamp(S.v + aLong * dt, 0,
      Math.max(SPEC.topMs * 1.25, vEq * 1.12));

    /* ---------------- 5 · 位置积分（赛道坐标） ----------------
       ṡ = v·cosψ /(1 + k·lat)：内侧（左弯 lat>0）弧长更短，必须补偿，
       否则在弯心贴着内侧跑的车"表速"会比实际快 10% 以上。
       ḋlat = v·sinψ：车头偏左就往左走。
       不转向时 ψ 会因为道路自身转向而变负，车自然被甩到弯外 —— 这就是
       "过弯要打方向"的来源，也是这一版操控感的根。 */
    const psi = wrapPi(S.yaw - roadY);
    S.psi = psi;
    const sdot = (S.v * Math.cos(psi)) / Math.max(0.45, 1 + kRoad * S.lat);
    S.sdot = sdot;
    S.s += sdot * dt;
    /* 横向位移由"侧向速度"积分，而不是直接用 v·sinψ：
       轮胎把车推向新方向需要约 80 ms 建立侧偏力，这一段滞后就是车身的惯性感。
       没有它，车头指哪车身立刻横移到哪，画面像贴在轨道上滑（玩家说的"不丝滑"）。 */
    const latWant = S.v * Math.sin(psi);
    S.latV += (latWant - S.latV) * (1 - Math.exp(-dt * 17));
    S.latV += WX.latAcc * dt;   /* LAB-WORLD: crosswind pushes the car */
    S.lat += S.latV * dt;
    S.yaw = wrapPi(S.yaw + S.yawRate * dt);
    S.dist += Math.abs(sdot) * dt;

    /* ---------------- 6 · 护栏 ---------------- */
    /* 边界：按**这一点的真实护栏位置**判，不是写死的半宽。
       原来写 PATH.halfW - 0.60 = 6.9 m，可护栏实际立在 halfW + 2.3 ~ 9.6 m
       处（弯外甚至 +8.8）—— 于是路面上凭空多出一堵看不见的墙，
       车贴着白线就被停住，而旁边两米多的砂石缓冲区永远走不到。
       现在：可以冲出沥青进缓冲区，直到撞上真护栏为止。 */
    const sIdx = ((Math.round((S.s / PATH.len) * PATH.N) % PATH.N) + PATH.N) % PATH.N;
    const sgnLat = S.lat >= 0 ? 1 : -1;
    const barLat = BAR_LAT[sgnLat] ? BAR_LAT[sgnLat][sIdx] : PATH.halfW + 2.3;
    /* 上限再压一道：缓冲区几何只铺到 hw+4.2（草边）/ hw+6.9（弯外砂石），
       再往外是土坡和树林。真开进树线里既没有路面也没有意义，
       所以最多放到 hw+5.0，剩下的 1.15 m 留给车身半宽。 */
    /* LAB-WORLD: the old hw+5.0 cap stopped the car 4~5 m SHORT of
       the visible guardrail on outer corners (barLat up to hw+9.6).
       That gap IS the invisible wall the user could feel. */
    const LIM = Math.min(Math.max(PATH.halfW + 1.2, barLat - 1.15), PATH.halfW + 9.6);
    /* 这一侧是不是真有硬护栏：barLat 落在 1.15 m 可达范围内才算。
       被上限压住的那些段落（土坡 / 树林）边界是地形，不是墙 ——
       蹭上去不该有钢板撞击音效，摩擦也该小得多。 */
    const hardBar = barLat <= PATH.halfW + 9.0;
    if (Math.abs(S.lat) > LIM) {
      const sg = Math.sign(S.lat) || 1;
      S.lat = sg * LIM;
      const d = wrapPi(roadY - S.yaw);
      S.yaw += d * (1 - Math.exp(-dt * 16));
      if (hardBar) {
        /* LAB-WORLD: ONE impact per wall contact. The old 0.42 s
           hitT timer re-fired while the car was still pinned to the
           rail, farming damage every half second. */
        if (!S.wallLatch) {
          const impact = Math.abs(S.v * Math.sin(psi));
          if (impact > 2.2) {
            /* Momentum loss scales with the normal impact speed,
               damage accumulates, suspension takes a hit. */
            const hit = WORLD.onImpact(impact, S);
            S.hitT = 0.42;
            S.hitMag = hit.mag;
            S.popT = 1;
            WORLD.bump(0.55 * hit.mag);
          }
          S.wallLatch = 1;
        }
        /* 贴墙滑行只做轻微摩擦，否则一蹭墙就再也起不来 */
        /* Scrape only - WX.wallFric is ~0.22/s, not a second impact. */
        S.v *= (1 - WX.wallFric * dt);
      } else {
        S.v *= (1 - 0.16 * WX.roll * dt);      /* 草坡：地形拖住，不撞不响 */
      }
    }
    /* LAB-WORLD: re-arm only after the car has genuinely left the rail. */
    if (Math.abs(S.lat) < LIM - 0.45) S.wallLatch = 0;
    if (S.hitT > 0) S.hitT -= dt;

    /* ---------------- 7 · 计时 ---------------- */
    const prev = S.s - sdot * dt;
    const L = PATH.len;
    if (S.s >= L) {
      /* 越线时刻按步内插值，圈速不受帧率与倍速影响 */
      const frac = clamp((L - prev) / Math.max(Math.abs(sdot) * dt, 1e-6), 0, 1);
      const lapDone = S.lapT + dt * frac;
      S.s -= L;
      S.lapT = dt * (1 - frac);
      S.splits[2] = lapDone;
      completeLap(lapDone);
      /* 越过终点线后重置分段（否则下一圈的 S1/S2 会残留上一圈的数） */
      S.splits[0] = 0; S.splits[1] = 0;
    } else if (S.s < 0) {
      S.s += L;                    /* 掉头反向越线：不算圈，也不扣时间 */
    } else {
      S.lapT += dt;
      const b1 = L / 3, b2 = (L * 2) / 3;
      if (prev < b1 && S.s >= b1) S.splits[0] = S.lapT;
      else if (prev < b2 && S.s >= b2) S.splits[1] = S.lapT;
    }

    /* ---------------- 8 · 挡位 / 转速 ---------------- */
    let ratio = SPEC.gears[S.gear - 1] * SPEC.final;
    let rpm = (S.v / (TAU * SPEC.rRear)) * ratio * 60;
    if (S.v < 8) rpm = Math.max(SPEC.idle, rpm);
    if (rpm > SPEC.redline * 0.983) shiftTo(S.gear + 1);
    else if (S.gear > 1) {
      /* 降挡判据从"转速掉到 34.5% 红线"改成"挡位比这个速度该在的挡高出一挡"。
         原来 31.5% 才降挡，等于 200 km/h 还挂在 6 挡 5600 转跑；
         刹车进弯再给油，转速只有三千多，声音是闷的、油门也没戏 —— 
         这正是"提不上速"最直接的来源。按速度算理想挡位后，
         转速始终待在 60~90% 红线区间，出弯一给油就有转速可拉。 */
      const ideal = gearForSpeed(S.v);
      if (S.gear > ideal + 1 || rpm < SPEC.redline * 0.22) shiftTo(S.gear - 1);
    }
    ratio = SPEC.gears[S.gear - 1] * SPEC.final;
    const target = Math.max(SPEC.idle, (S.v / (TAU * SPEC.rRear)) * ratio * 60);
    S.rpm = target;
    S.rpmShow += (target - S.rpmShow) * (1 - Math.exp(-dt * (S.shift > 0 ? 30 : 12)));

    /* ---------------- 9 · 姿态 ---------------- */
    const gLat = SPEC.aLat / 9.81;
    /* 符号沿用旧约定：左弯 latG < 0（HUD 的 G 点、侧倾、镜头都按这个方向） */
    S.latG = clamp((-S.v * S.yawRate) / 9.81, -gLat, gLat);
    S.longG = clamp(aLong / 9.81, -1.95, 1.45);
    /* LAB-ACCEL v1: surge pulse from longitudinal g. Quick rise, slow
       fall; both ends are first-order so nothing ever steps. */
    const boostT = clamp((S.longG - 0.12) / 0.88, 0, 1);
    accelBoost += (boostT - accelBoost) *
      (1 - Math.exp(-dt * (boostT > accelBoost ? 9.0 : 2.6)));
    window.__LAB_BOOST = accelBoost;
    if (location.search.indexOf('telemetry=1') >= 0) {
      window.__LAB_TEL = { t: S.t, v: S.v, longG: S.longG, latG: S.latG,
        yaw: S.yawRate, steer: CTRL.steerF, boost: accelBoost,
        handover: CTRL.handover, shift: S.shift,
        /* LAB-FEEL-PROBE: A/B driving-feel metrics (telemetry=1 only) */
        thr: CTRL.thr, brk: CTRL.brk, a: aLong,
        steerRaw: CTRL.steer, steerVis: S.steer, smax: S.smaxF,
        pitch: S.pitch, roll: S.roll, gear: S.gear, off: S.off,
        assist: CTRL.assist, roadY: roadY, want: S.prevWantYaw };
      var ser = window.__LAB_SERIES || (window.__LAB_SERIES = []);
      ser.push(S.longG);
      if (ser.length > 4000) ser.shift();
    }
    const hot = accelBoost > 0.34;
    if (hot !== accelHot) {
      accelHot = hot;
      if (document.body) document.body.classList.toggle('accel', hot);
    }

    const aL = Math.abs(S.latG);
    const sat = clamp((aL - gLat * 0.43) / (gLat * 0.52), 0, 1);
    S.sat = sat;
    /* 视觉滑移角：给到 0.31 rad（17°）时，车头指向和实际轨迹差得太远，
       读起来像"车身在轨道上横着走"。0.20 rad（11°）已经能看出在滑，但不出戏。 */
    const slipT = -Math.sign(S.latG) * (0.010 + Math.pow(sat, 1.22) * 0.200);
    S.slip += (slipT - S.slip) * (1 - Math.exp(-dt * 6.4));

    /* 侧倾/俯仰改用二阶阻尼：一阶滤波在阶跃输入下是"立刻开始、指数收敛"，
       读起来像被绳子拉着；二阶有质量感，入弯压下去、弯心稳住、出弯慢慢回正。
       频率从 13.5 降到 9.2 rad/s（1.46 Hz）：13.5 时车身在 0.15 s 内就压到位，
       每次入弯都是一次"抽"，这就是"过弯生硬"最直接的来源。
       真实街车侧倾固有频率在 1.2~1.6 Hz，取 1.46 Hz、ζ=0.90（留一点回弹）。 */
    const rollT = -clamp(S.latG, -gLat * 1.08, gLat * 1.08) * SPEC.rollK;
    const pitchT = -clamp(S.longG, -2.0, 1.42) * SPEC.pitchK;
    {
      const wn = 10.2, zeta = 0.92, c2 = 2 * zeta * wn;
      S.rollV += (wn * wn * (rollT - S.roll) - c2 * S.rollV) * dt;
      S.roll += S.rollV * dt;
      /* 俯仰慢一点：8.6 rad/s，刹车点头要"压得住"，不能像弹簧门 */
      S.pitchV += (8.6 * 8.6 * (pitchT - S.pitch) - 2 * 0.92 * 8.6 * S.pitchV) * dt;
      S.pitch += S.pitchV * dt;
    }

    /* 前轮视觉角：硬限 0.20 rad，给轮拱留余量 */
    const sVis = clamp(delta, -0.20, 0.20);
    S.steer += (sVis - S.steer) * (1 - Math.exp(-dt * 24));
    /* LAB-VISUAL v1: an unbounded accumulator reaches ~15000 rad after
       a minute at vmax. Interpolating such large floats makes the rim
       shimmer; keep it bounded and use the shortest arc in poseLerp. */
    S.spin = (S.spin + (S.v / SPEC.rRear) * dt) % TAU;

    S.throttle = CTRL.manual ? CTRL.thr : (aLong > 0.05 ? clamp(aLong / 5.0, 0, 1) : 0);
    S.brake = CTRL.manual ? CTRL.brk : (aLong < -0.05 ? clamp(-aLong / 15, 0, 1) : 0);

    S.vmax = Math.max(S.vmax, S.v);
    /* GMAX 只能记"实际用到的抓地力"，不能记横纵向的矢量和：
       本模型里刹车力和侧向力是独立给的，弯心满舵同时满刹会算出 2.12 g，
       而这条胎的摩擦圆只有 1.59 g —— HUD 上出现物理上不存在的读数。 */
    S.gmax = Math.max(S.gmax, Math.min(SPEC.aLat / 9.81, Math.hypot(S.latG, S.longG)));
    S.lapVmax = Math.max(S.lapVmax, S.v);
    S.lapGmax = Math.max(S.lapGmax, Math.hypot(S.latG, S.longG));

    /* 速度曲线按**仿真时间**采样，不按渲染帧：
       0.5× 时按帧采样会让曲线看起来"时间轴被拉长"，与圈速对不上；
       预跑（?run=N）也只推进物理步，按帧采样时截图里曲线永远是空的。 */
    if (S.t - traceT >= 0.1) {
      traceT = S.t;
      traceBuf.push(S.v * 3.6);
      if (traceBuf.length > 240) traceBuf.shift();
      if (!traceReady && traceBuf.length >= 26) {
        traceReady = true;
        const el = document.querySelector('.tstrip');
        if (el) el.classList.add('on');
      }
    }

    /* 只记快照，不在这里写 transform —— 见 applyPose 的说明 */
    poseCapture();
  }

  let brakeOn = null, brakeMats = [], headMats = [], brakeForce = false;
  let carMats = null;
  function collectLights() {
    const set = new Set();
    carRoot.traverse(o => {
      if (!o.isMesh || !o.userData || !o.userData.src) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || set.has(m)) continue;
        const nm = o.userData.src;
        const role = (m.userData && m.userData.role) || '';
        if (nm === 'lights_red') { set.add(m); brakeMats.push(m); continue; }
        if (nm === 'lights' || nm === 'leds') { set.add(m); headMats.push(m); continue; }
        /* 无语义命名的模型：红色灯材质当尾灯，其余发光件当头灯 */
        if (role === 'light') {
          set.add(m);
          if (m.color && m.color.r > 0.18 && m.color.g < 0.35) brakeMats.push(m);
          else headMats.push(m);
        }
      }
    });
  }
  function setBrakeLights(on) {
    if (brakeForce) on = true;
    if (on === brakeOn) return;
    brakeOn = on;
    brakeMats.forEach(m => {
      if (!m.emissive) return;
      m.emissive.setHex(0xff1c08);
      m.emissiveIntensity = on ? 5.2 : 0.55;
      if (console && !m._logged) {
        m._logged = true;
        console.log('BRAKEMAT ' + m.type + ' emis=' + m.emissive.getHexString() +
          ' map=' + !!m.map + ' emap=' + !!m.emissiveMap + ' col=' + m.color.getHexString() +
          ' op=' + m.opacity + ' tr=' + m.transparent + ' emissiveMap?');
      }
    });
  }

  /* 赛道模式下重新配平车漆：影棚 HDRI 的反射强度在户外会过曝 */
  function tuneCarMaterials() {
    if (!carMats) {
      const seen = new Set();
      carMats = [];
      carRoot.traverse(o => {
        if (!o.isMesh) return;
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(m => {
          if (!m || seen.has(m)) return;
          seen.add(m);
          carMats.push({ m: m, env: m.envMapIntensity, rough: m.roughness, ccr: m.clearcoatRoughness, met: m.metalness, cc: m.clearcoat });
        });
      });
    }
    carMats.forEach(it => {
      const m = it.m;
      if (m.envMapIntensity !== undefined) m.envMapIntensity = Math.min(it.env, 1.0) * 0.72;
      /* 车漆：金属度 0.88 在影棚里好看，放到强天空下整块反射成白板。
         户外按真实车漆处理——介质底色 + 清漆层。 */
      const isPaint = (it.met || 0) > 0.7 && (m.clearcoat || 0) > 0.6;
      if (isPaint) {
        m.metalness = 0.14;
        m.roughness = 0.24;
        m.clearcoat = Math.min(it.cc === undefined ? 1 : it.cc, 0.62);
        m.clearcoatRoughness = 0.11;
        m.envMapIntensity = 0.62;
      } else if (m.clearcoat !== undefined && m.clearcoat > 0.6) {
        m.clearcoatRoughness = Math.max(it.ccr || 0, 0.075);
        m.roughness = Math.max(it.rough || 0, 0.085);
      }
    });
  }
  function restoreCarMaterials() {
    if (!carMats) return;
    carMats.forEach(it => {
      const m = it.m;
      if (m.envMapIntensity !== undefined && it.env !== undefined) m.envMapIntensity = it.env;
      if (it.rough !== undefined) m.roughness = it.rough;
      if (it.ccr !== undefined) m.clearcoatRoughness = it.ccr;
      if (it.met !== undefined) m.metalness = it.met;
      if (it.cc !== undefined) m.clearcoat = it.cc;
    });
  }

  /* ============================================================
     04a · 轮胎烟 / 换挡喷焰
     ============================================================ */
  /* 换挡喷焰：只闪 0.08 s，克制一点，不然像氮气加速 */
  let FLAME = null, flameT = 0;
  function buildFlame() {
    const geo = new T.PlaneGeometry(1.5, 0.7);
    const mat = new T.MeshBasicMaterial({
      map: TEX.smoke, transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, color: 0xffa53a, opacity: 0, fog: false,
    });
    const m = new T.Mesh(geo, mat);
    m.position.set(0, 0.42, -(SPEC.len / 2 + 0.06));
    m.rotation.x = Math.PI / 2;
    m.visible = false;
    carTilt.add(m);
    FLAME = { mesh: m, mat: mat };
  }
  function updateFlame(dt) {
    if (!FLAME) return;
    if (SIM.shift > 0) flameT = 0.085;
    if (flameT > 0) {
      flameT -= dt;
      const k = Math.max(0, flameT / 0.085);
      FLAME.mesh.visible = true;
      FLAME.mat.opacity = 0.85 * k;
      const s = 0.7 + (1 - k) * 0.9;
      FLAME.mesh.scale.set(s, s * 0.8, s);
    } else if (FLAME.mesh.visible) {
      FLAME.mesh.visible = false;
    }
  }

  /* ============================================================
     04b · 轮胎烟
     起步烧胎与弯心滑移的白烟。
     用四边形而不是 Points：Points 的 size 以屏幕像素计，车一近，
     三五个粒子就糊成一块方块；四边形按世界尺寸缩放，透视收缩自然，
     也能吃到场景雾。26 个池化实例，用完即借，不产生垃圾。
     ============================================================ */
  let SMOKE = null;
  function buildSmoke() {
    if (!world || SMOKE) return;
    /* ?smoketest=1：纯红不透明、无贴图。用来区分"看不见"到底是
       贴图 alpha 太低、位置错、还是根本没进渲染队列。 */
    const TST = location.search.indexOf('smoketest=1') >= 0;
    const geo = new T.PlaneGeometry(1, 1);
    const arr = [];
    for (let i = 0; i < 46; i++) {
      const mat = new T.MeshBasicMaterial({
        map: TST ? null : TEX.puff, transparent: true, depthWrite: false,
        color: TST ? 0xff0000 : 0xf1f5fb, opacity: 0, fog: !TST,
      });
      const m = new T.Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = 3;
      world.add(m);
      arr.push({ m: m, mat: mat, life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2 });
    }
    SMOKE = { arr: arr, i: 0, acc: 0, side: 0 };
  }
  function clearSmoke() {
    if (!SMOKE) return;
    for (let i = 0; i < SMOKE.arr.length; i++) {
      const p = SMOKE.arr[i];
      p.life = 0; p.mat.opacity = 0; p.m.visible = false;
    }
    SMOKE.acc = 0;
  }
  function spawnSmoke(x, y, z, s0, s1, life, bx, bz) {
    if (!SMOKE) return;
    const p = SMOKE.arr[SMOKE.i];
    SMOKE.i = (SMOKE.i + 1) % SMOKE.arr.length;
    p.life = life; p.max = life;
    p.m.position.set(x, y, z);
    p.m.visible = true;
    p.vx = bx + (Math.random() - 0.5) * 0.85;
    p.vy = 1.28 + Math.random() * 0.82;
    p.vz = bz + (Math.random() - 0.5) * 0.85;
    p.s0 = s0; p.s1 = s1;
  }
  function updateSmoke(dt) {
    if (!SMOKE) return;
    /* 发射判据不追求物理准确，只要"我踩狠了它在叫"的反馈成立：
       ① 低速 + 大油门（烧胎起步）
       ② 侧向 G 逼近可用抓地（弯心滑移） */
    const spin = CTRL.thr * clamp((26 - SIM.v) / 22, 0, 1);
    /* latG 的单位是 g，SPEC.aLat 是 m/s² —— 必须先换算，否则 1.59 g 除 15.6
       得到 0.10，弯道滑移判据永远进不去（这条曾让"弯里冒烟"完全失效）。 */
    const slipN = Math.abs(SIM.latG) / Math.max(0.5, SPEC.aLat / 9.81);
    const slip = clamp((slipN - 0.74) / 0.26, 0, 1);
    const rate = Math.max(spin * (CTRL.manual ? 1 : 0.62), slip * 1.15);
    if (rate > 0.06) {
      SMOKE.acc += dt * rate;
      if (SMOKE.acc >= 0.034) {
        /* 减去间隔而不是清零：清零会把余数丢掉，实际发射率永远低于 rate */
        SMOKE.acc -= 0.034;
        /* 位置直接由整车位置 + 后轴几何算出，**不再查 wheel.pivot 的世界矩阵**：
         pivot 在深层层级里，matrixWorld 只在渲染时更新，物理预跑/台架里
         拿到的是几秒前的旧值（实测烟生成在车后 11 m，怎么看都没有）。
         后轴用 SPEC.wb/2（五车轴距不同），半轮距取 0.82 m。 */
        const sy = Math.sin(SIM.yaw), cy2 = Math.cos(SIM.yaw);
        const rx = Math.cos(SIM.yaw), rz = -Math.sin(SIM.yaw);
        const dir = SMOKE.side >= 0 ? 1 : -1;
        const hb = SPEC.wb * 0.5;
        const ax = carRoot.position.x - sy * hb + rx * dir * 0.82;
        const az = carRoot.position.z - cy2 * hb + rz * dir * 0.82;
        spawnSmoke(ax, 0.18, az, 0.85, 4.6, 1.10 + Math.random() * 0.45,
          -sy * 1.1 + rx * dir * 2.0, -cy2 * 1.1 + rz * dir * 2.0);
        SMOKE.side = -dir;
      }
    } else {
      SMOKE.acc = 0;
    }
    /* 更新 */
    const q = camera.quaternion;
    for (let i = 0; i < SMOKE.arr.length; i++) {
      const p = SMOKE.arr[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; p.mat.opacity = 0; continue; }
      const k = 1 - p.life / p.max;                 /* 0 → 1 */
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      p.m.position.z += p.vz * dt;
      p.vy *= 0.988;                                /* 上升逐渐失速 */
      const s = p.s0 + (p.s1 - p.s0) * k;
      p.m.scale.set(s, s, s);
      p.m.quaternion.copy(q);                       /* billboard */
      /* 起亮快、淡出慢：线性淡出读起来像"幽灵"，先顶上去再散才像烟。
         0.55 是按"深色沥青上要看得见"定的 —— TEX.smoke 本身是十几层
         低 alpha 径向渐变叠出来的，整体透明度只有三四成。 */
      p.mat.opacity = location.search.indexOf('smoketest=1') >= 0 ? 1
        : Math.min(1, k / 0.10) * (1 - k) * 1.12;
    }
  }

  /* ============================================================
     04c · 屏幕空间速度线
     从消失点向外发散的细线。3D 线路的做法行不通——线会被投影到天上，
     而且关掉深度测试就会穿到草地和云上。屏幕空间才控得住。
     ============================================================ */
  let SL = null, slPhase = 0, slDrawn = false;
  const SEGS = [[], [], [], []];
  addEventListener('resize', function () { resizeSpeedLines(); }, { passive: true });

  function buildSpeedLines() {
    const cv = document.getElementById('tLines');
    if (!cv) return;
    /* 58 条在 1440 宽的画面里太稀，读起来像零星划痕；92 条才连成'风' */
    const N = 92, arr = [];
    for (let i = 0; i < N; i++) {
      arr.push({
        a: Math.random() * TAU,
        r: Math.random(),
        len: 0.048 + Math.random() * 0.105,
        w: 0.9 + Math.random() * 1.7,
        br: 0.40 + Math.random() * 0.55,
        sp: 0.62 + Math.random() * 1.10,
      });
    }
    SL = { cv: cv, ctx: cv.getContext('2d'), arr: arr, w: 0, h: 0, dpr: 1 };
    resizeSpeedLines();
  }

  function resizeSpeedLines() {
    if (!SL) return;
    /* 速度线是模糊光带，不需要按设备像素渲染：这张 canvas 每帧都要全清 +
       重新上传给合成器，1440p × 1.5 倍就是 290 万像素的额外填充。
       按 1 倍逻辑像素画，肉眼几乎无差，填充量降一半以上。 */
    const dpr = Math.min(window.devicePixelRatio || 1, 1.0);
    const w = Math.max(1, Math.round(window.innerWidth));
    const h = Math.max(1, Math.round(window.innerHeight));
    SL.cv.width = Math.round(w * dpr);
    SL.cv.height = Math.round(h * dpr);
    SL.cv.style.width = w + 'px';
    SL.cv.style.height = h + 'px';
    SL.w = SL.cv.width; SL.h = SL.cv.height; SL.dpr = dpr;
    slDrawn = false;
  }

  /* 径向拉伸条：头部在外、尾迹朝消失点，越靠边缘越长越亮。
     之前那种等粗细短线段在高分辨率下会被读成"雨丝"，这里改成
     宽而淡的光晕 + 细而亮的芯，两层叠加后才有被速度拽出去的感觉。 */
  function drawSpeedLines(dt, v) {
    if (!SL) return;
    /* 起点从 72 km/h 提前到 50 km/h、满强度从 230 提前到 180：
       原来的曲线要到 200 km/h 以上才有可见变化，而赛道里三分之二的时间
       在 90~170 之间，玩家读到的就是"速度上不去"。
       SL_MAX 同时抬到 0.46，中速段也有一点被拽出去的感觉。 */
    const SL_MAX = 0.58;
    const itV = clamp((v - 14) / 36, 0, 1);
    /* LAB-ACCEL v1: speed lines react to the PULL, not just the speed. */
    const it = clamp(itV * (1 + accelBoost * 0.55), 0, 1.3);
    const ctx = SL.ctx;
    if (it < 0.015) {
      if (slDrawn) { ctx.clearRect(0, 0, SL.w, SL.h); slDrawn = false; }
      return;
    }
    slDrawn = true;
    slPhase = (slPhase + dt * (0.55 + it * 1.85 + accelBoost * 1.4)) % 1;
    ctx.clearRect(0, 0, SL.w, SL.h);
    ctx.lineCap = 'round';
    const W = SL.w, H = SL.h;
    const cx = W * 0.5, cy = H * 0.455;          /* 透视消失点，不是画面正中 */
    const hw = W * 0.5, hh = H * 0.5;
    const diag = Math.hypot(W, H) * 0.5;
    const sc = SL.dpr;
    /* 亮度分 4 档、每档一条路径：整帧 8 次 stroke，
       原来是每线两次（116 次）—— 每帧 116 次 strokeStyle 解析+路径提交
       在 4K 逻辑分辨率下是实打实的帧时间。 */
    const BUCK = 4;
    /* 四个桶复用同一组数组：每帧 new 4 个数组 + 几十次 push 会扩容，
       这些短命数组正是 GC 尖峰的来源。 */
    for (let i = 0; i < SEGS.length; i++) SEGS[i].length = 0;
    const seg = SEGS;
    /* 线数按画面宽度取用：92 条铺在 1440 宽上刚好连成风，
       铺在 390 宽的手机上就是一场暴雨，把整个天空都糊住。
       每 15 逻辑像素一条，窄屏自动降到 26 条。 */
    const cnt = Math.min(SL.arr.length, Math.max(18, Math.round(SL.w / (15 * SL.dpr))));
    for (let i = 0; i < cnt; i++) {
      const p = SL.arr[i];
      const t = (p.r + slPhase * p.sp) % 1;
      /* 只活在画面最外圈：内半径锁在 0.80，车与路面永远干净 */
      const k = 0.86 + t * 0.54;
      const ca = Math.cos(p.a), sa = Math.sin(p.a);
      const hx = cx + ca * hw * k, hy = cy + sa * hh * k;
      const ext = diag * p.len * (0.45 + t * 1.15);
      const kt = Math.max(0.86, k - ext / diag);
      if (kt >= k - 0.001) continue;
      const tx = cx + ca * hw * kt, ty = cy + sa * hh * kt;
      /* 出生与出画前淡出 */
      const fade = clamp(t / 0.16, 0, 1) * (1 - clamp((t - 0.80) / 0.20, 0, 1));
      const al = p.br * fade * it * SL_MAX;
      if (al < 0.020) continue;
      const bi = Math.min(BUCK - 1, Math.floor(al / (SL_MAX * it) * BUCK));
      seg[bi].push(tx, ty, hx, hy);
    }
    const maxA = SL_MAX * it;
    ctx.strokeStyle = 'rgb(214,231,255)';
    for (let b = 0; b < BUCK; b++) {
      const s = seg[b];
      if (!s.length) continue;
      const aRep = maxA * ((b + 0.5) / BUCK);
      /* 外层极淡光晕 */
      ctx.globalAlpha = aRep * 0.20;
      ctx.lineWidth = 4.6 * sc;
      ctx.beginPath();
      for (let i = 0; i < s.length; i += 4) { ctx.moveTo(s[i], s[i + 1]); ctx.lineTo(s[i + 2], s[i + 3]); }
      ctx.stroke();
      /* 内层亮芯 */
      ctx.globalAlpha = aRep * 0.75;
      ctx.lineWidth = 1.5 * sc;
      ctx.beginPath();
      for (let i = 0; i < s.length; i += 4) { ctx.moveTo(s[i], s[i + 1]); ctx.lineTo(s[i + 2], s[i + 3]); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ============================================================
     05 · 相机
     ============================================================ */
  const CAMS = ['追车', '车头', '环绕', '电影'];
  /* 环绕机位半径 / 高度，固定下来构图才可控；联调可用 ?orb=7&orbh=1.6 覆盖 */
  let ORB_R = 17.0, ORB_H = 6.9, ORB_ANG = NaN;
  {
    const _q = new URLSearchParams(location.search);
    if (_q.get('orb')) {
      ORB_R = parseFloat(_q.get('orb')) || ORB_R;
      ORB_H = parseFloat(_q.get('orbh') || '') || 2.2;
    }
    /* ?orbang=<弧度> 钉住环绕方位角：截图对比同一机位必须可复现 */
    if (_q.get('orbang')) ORB_ANG = parseFloat(_q.get('orbang'));
  }
  let camMode = 0;
  const camPos = new T.Vector3(0, 4, -12);
  /* 追车机位的速度状态：一阶 lerp 在目标速度突变时会有速度跳变（读起来是"顿一下"），
     二阶弹簧的位置与速度都连续。camG 是 latG 的低通，用来平滑跟随时基的变化。 */
  const camVel = new T.Vector3();
  let camG = 0;
  const camLook = new T.Vector3();
  let camInit = false, droneT = 0, cineIdx = 0, cineTimer = 0, camBank = 0;
  /* 追车机位的两个平滑量：偏航角与高度。位置由它们直接算出，
     不像原来那样让弹簧去追世界坐标（那会随速度累积距离误差）。 */
  let camYaw = 0, camH = 1.35;
  /* LAB-TRACK-SMOOTH v1 · 镜头切换交叉渐变 */
  const camBlendFrom = new T.Vector3();
  const camLookFrom = new T.Vector3();
  let camFovFrom = 42, camBlendAt = -1e9;
  const CAM_BLEND_DUR = 0.55;
  let accelBoost = 0, accelHot = false;   /* LAB-ACCEL v1 · 加速感脉冲 */
  if (location.search.indexOf('telemetry=1') >= 0) {
    window.__LAB_STEP = function (n) {
      for (var i = 0; i < n; i++) updateDrive(STEP);
    };
    /* LAB-FEEL-PROBE: deterministic keys/seed for A/B response tests. */
    window.__LAB_PROBE_KEYS = function (thr, brk, left, right) {
      if (!CTRL.manual) takeManual();
      CTRL.key.thr = thr ? 1 : 0;
      CTRL.key.brk = brk ? 1 : 0;
      CTRL.key.left = left ? 1 : 0;
      CTRL.key.right = right ? 1 : 0;
      return true;
    };
    window.__LAB_PROBE_SEED = function (v) {
      SIM.v = Math.max(1, v || 30);
      SIM.s = 0; SIM.lat = 0; SIM.latV = 0;
      const A0 = at(SIM.s);
      SIM.yaw = Math.atan2(A0.tan.x, A0.tan.z); SIM.psi = 0;
      SIM.yawRate = 0; SIM.prevWantYaw = 0; SIM.off = 0; SIM.hitT = 0;
      SIM.roll = 0; SIM.rollV = 0; SIM.pitch = 0; SIM.pitchV = 0;
      SIM.steer = 0; SIM.slip = 0; SIM.shift = 0; SIM.shiftCd = 0;
      SIM.gear = gearForSpeed(SIM.v);
      SIM.a = 0; SIM.longG = 0; SIM.latG = 0; SIM.smaxF = steerMaxAt(SIM.v);
      CTRL.manual = true; CTRL.handover = 0; CTRL.assist = 0;
      CTRL.thr = 0; CTRL.brk = 0; CTRL.steer = 0; CTRL.steerF = 0; CTRL.steerV = 0;
      CTRL.key.thr = CTRL.key.brk = CTRL.key.left = CTRL.key.right = 0;
      if (window.__LAB_SERIES) window.__LAB_SERIES.length = 0;
      return true;
    };
    window.__LAB_LAUNCH = function () {
      const sv = { v: SIM.v, gear: SIM.gear, off: SIM.off, lat: SIM.lat,
        man: CTRL.manual, thr: CTRL.thr, brk: CTRL.brk, ho: CTRL.handover,
        kt: CTRL.key.thr, kb: CTRL.key.brk, kl: CTRL.key.left, kr: CTRL.key.right };
      const tySv = SIM.tyreT;
      const tyCv = SIM.tyreCore, tyWv = SIM.tyreWarm;
      WORLD.beginBaseline();
      SIM.tyreT = 98; SIM.tyreCore = 98; SIM.tyreWarm = 0;   /* 厂方 0-100 为暖胎 / 理想路面 */
      SIM.v = 0; SIM.gear = 1; SIM.off = 0; SIM.lat = 0;
      CTRL.manual = true; CTRL.thr = 1; CTRL.brk = 0; CTRL.handover = 0;
      CTRL.key.thr = 1; CTRL.key.brk = 0; CTRL.key.left = 0; CTRL.key.right = 0;
      let t = 0;
      for (let i = 0; i < 1200; i++) {
        SIM.off = 0;
        updateDrive(STEP);
        t += STEP;
        if (SIM.v >= 27.78) break;
      }
      const out = { t: t, v: SIM.v * 3.6 };
      SIM.v = sv.v; SIM.gear = sv.gear; SIM.off = sv.off; SIM.lat = sv.lat;
      CTRL.manual = sv.man; CTRL.thr = sv.thr; CTRL.brk = sv.brk; CTRL.handover = sv.ho;
      CTRL.key.thr = sv.kt; CTRL.key.brk = sv.kb;
      CTRL.key.left = sv.kl; CTRL.key.right = sv.kr;
      WORLD.endBaseline();
      SIM.tyreT = tySv; SIM.tyreCore = tyCv; SIM.tyreWarm = tyWv;
      return out;
    };
  }
  let cineList = [];

  /* 自动导播：按“只在本直道上切、弯道里不切”的规则自动排镜头 */
  const DIR = { on: false, t: 0, hold: 5.4, i: -1 };
  /* LAB-VISUAL v1: cockpit hides the body; keep it out of the director. */
  const DIR_SEQ = [3, 0, 3, 2, 3, 0, 1, 3, 2];

  function buildCineCams() {
    /* 每隔约 220 m 一个机位，交错放在赛道两侧护栏外 */
    cineList = [];
    const n = 34;
    for (let i = 0; i < n; i++) {
      const s = (i / n) * PATH.len + 40;
      const lat = (i % 2 ? 1 : -1) * (19.2 + (i % 3) * 1.6);
      const h = 3.0 + ((i * 7) % 5) * 0.72;
      const a = at(s);
      cineList.push({
        s: s % PATH.len,
        pos: new T.Vector3(a.p.x + a.side.x * lat, h, a.p.z + a.side.z * lat),
        look: new T.Vector3(a.p.x, 0.8, a.p.z),
      });
    }
  }

  let cineSnap = true;
  function pickCine() {
    cineSnap = true;
    cineTimer = 0;
    const S = SIM, L = PATH.len;
    let best = -1, bestD = 1e9;
    for (let i = 0; i < cineList.length; i++) {
      let d = cineList[i].s - S.s;
      if (d < -L / 2) d += L;
      if (d > L / 2) d -= L;
      if (d > 10 && d < 112 && d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0) { cineIdx = best; return; }
    /* 没有合适的前方机位时，取最近的一个（绕回） */
    let minAbs = 1e9;
    for (let i = 0; i < cineList.length; i++) {
      let d = cineList[i].s - S.s;
      if (d < -L / 2) d += L;
      if (d > L / 2) d -= L;
      const ad = Math.abs(d);
      if (ad < minAbs) { minAbs = ad; cineIdx = i; }
    }
  }

  /* 镜头抖动：用带限噪声取代固定频率正弦。
     15~21 Hz 的正弦在 60 fps 下每周期只有 3~4 个采样点，会拍出规律的
     "每帧一弹"，看着正是顿挫；平滑噪声连续、不重复，更像真实路面激励。 */
  let shakeSeed = Math.random() * 100;
  function snz(t, k) {
    const x = t * k;
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    const h1 = Math.sin((i + 1) * 12.9898 + shakeSeed) * 43758.5453;
    const h2 = Math.sin((i + 2) * 12.9898 + shakeSeed) * 43758.5453;
    const a = (h1 - Math.floor(h1)) * 2 - 1;
    const b = (h2 - Math.floor(h2)) * 2 - 1;
    return a + (b - a) * u;
  }

  /* 追车机位不再用二阶弹簧追世界坐标：
     临界阻尼跟踪匀速目标的稳态误差是 2ζv/ωn，ωn=7 时 200 km/h 落后 16 m，
     车在画面里越跑越小（曾经的"加速没激情"有一半来自这里）。
     现在只平滑偏航角、位置直算，距离恒定 —— 见 updateCamera 的 camMode 0。 */

  /* LAB-VISUAL v1: hide only meshes in cockpit view. SpotLights are not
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

  function updateCamera(dt) {
    /* LAB-FEEL v2: the camera blend uses wall-clock time, not dt. */
    const S = SIM, A = at(S.s);
    const carP = carRoot.position;
    /* 车头朝向直接用车身 yaw，不再用赛道切线：
       玩家一打方向，车头就偏，镜头必须跟着车头走，否则会像"在放录像"。
       yawRate 与车速成正比，所以原地打方向时镜头不会乱转。 */
    const fwd = _camFwd.set(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    let fov = 42;
    const snap = !camInit;
    /* 瞬时偏移（刹车前扑 / 高速抖动）只作用于最终相机位置，
       绝不能累加进 camPos——它是持久状态，累加会把镜头推进车里。 */
    let jx = 0, jy = 0, jz = 0;

    if (!camInit) {
      /* 首帧直接落在目标机位，否则静帧/切镜头后相机会停在插值半路 */
      if (camMode === 0) camPos.set(carP.x - fwd.x * 5.2, 1.62, carP.z - fwd.z * 5.2);
      else if (camMode === 2) camPos.set(carP.x + Math.cos(droneT) * ORB_R, ORB_H, carP.z + Math.sin(droneT) * ORB_R);
      else if (camMode === 3 && cineList.length) camPos.copy(cineList[cineIdx].pos);
      /* camMode 1 由下方的 localToWorld 直接给出，不需要初值 */
      camInit = true;
      camVel.set(0, 0, 0);
      camG = 0;
    }

    setCockpitMeshes(camMode === 4);
    if (camMode === 0) {
      /* 追车：贴地低机位 + 随速度暴力扩张的广角。
         速度感 = FOV 变化幅度 × 相机贴地程度 × 高频抖动，三者缺一不可。 */
      const sp = clamp(S.v / 84, 0, 1);
      /* 竖屏/窄屏补偿：垂直 FOV 固定时横向视野会被压窄，车会顶满下半屏。
         按宽高比把机位整体拉远，等比恢复构图。 */
      const nf = clamp(1.55 / Math.max(camera.aspect, 0.4), 1, 1.80);
      /* back 从车心量起，458 半长 2.26 m → 车尾还要再留 2.1 m。
         加速时再往后坐 0.34 m：车被"推远"一点，是加速感最便宜也最有效的一招。 */
      const gx = clamp(S.longG, 0, 1.2);
      const back = (4.38 + sp * 0.95 + gx * 0.34 + accelBoost * 0.46) * nf;
      /* 相机跟车头朝向（含滑移角），否则车尾会把车挤出画面中心 */
      const hy = Math.atan2(fwd.x, fwd.z) + S.slip * 0.86;
      /* 弯中把机位往弯心挪一点：车会呈现 3/4 侧后角度，
         既看得到车头指向与弯心的关系，也让画面"偏"起来不那么死板。
         幅度从 0.62 收到 0.42 —— 入弯出弯时这一下侧移会把整幅画面推一下，
         在弯里连着 FOV 收放一起看就是"顿"。 */
      const inOff = -clamp(S.latG, -1.6, 1.6) / 1.6 * 0.60;
      /* 关键：**位置由角度直算，距离恒定**，不再用二阶弹簧追世界坐标。
         临界阻尼弹簧跟踪一个匀速移动的目标时，稳态误差是 2ζv/ωn：
         ωn=7 时 88 km/h 落后 6.9 m、200 km/h 落后 16 m。
         实测相机距离从 5.6 m 一路涨到 15.1 m —— 车在画面里越来越小，
         玩家读到的是"越踩越小、越开越慢"，与油门给的力量感完全相反。
         现在只平滑"相机偏航角"，位置每帧直接落在车后 back 米，
         弯里仍有惯性，但不会累积任何距离误差。 */
      camYaw = snap ? hy : camYaw + wrapPi(hy - camYaw) * (1 - Math.exp(-dt * 8.5));
      const cfx = Math.sin(camYaw), cfz = Math.cos(camYaw);
      /* 高度单独一阶平滑：刹车/加速时车身姿态变化很快，高度跟着跳会晕 */
      /* LAB-VISUAL v1: a LOWER camera sells speed; the old formula
         raised it by 30 cm at vmax, which flattened the rush. */
      const wantH = (1.40 - sp * 0.16) * (1 + (nf - 1) * 0.42);
      camH += (wantH - camH) * (1 - Math.exp(-dt * 9.0));
      camPos.set(
        carP.x - cfx * back + A.side.x * inOff,
        camH,
        carP.z - cfz * back + A.side.z * inOff);
      camVel.set(0, 0, 0);
      /* latG 的平滑值仍留着给别的分支用（camBank/后续调参），
         但不再参与跟随速率 —— 距离恒定之后它没必要了。 */
      camG += (clamp(S.latG, -1.8, 1.8) - camG) * (1 - Math.exp(-dt * 7.0));
      /* 纵向冲量：刹车镜头前扑、全油门后坐 */
      jx -= fwd.x * S.longG * 0.16;
      jz -= fwd.z * S.longG * 0.16;
      /* 视线严格穿过车身：用 (车 - 相机) 归一化外推，车必然落在画面水平中心。
         直接沿车头向量外推会在带滑移角时把车挤出中心。 */
      const dx = carP.x - camPos.x, dz = carP.z - camPos.z;
      const dl = Math.hypot(dx, dz) || 1;
      camLook.set(carP.x + (dx / dl) * 11, 0.66 + accelBoost * 0.10,
                 carP.z + (dz / dl) * 11);
      if (location.search.indexOf('lookat=1') >= 0) camLook.set(carP.x, 0.66, carP.z);
      /* FOV 幅度从 17 收到 13：弯里车速一直在 100→60 之间走，17 度的收放
         等于每过一个弯画面被"变焦"一次，和掉帧的观感很难区分。
         再叠一层"油门推进"：纯看车速的 FOV 在 200 km/h 以后几乎不动，
         踩到底也只是慢慢涨，这就是"提不上速"的视觉来源。 */
      fov = 51 + Math.pow(sp, 1.05) * 13 + gx * 3.6 + accelBoost * 7.5 + sp * 3.0;
      /* 高速微振：两个不同频率叠加，避免机械感。
         幅度 48 mm → 24 mm、高频 11~14 Hz → 7~9 Hz：原来那组参数在 5 m 车距下
         是约 1% 的画面位移，叠在 8 Hz 上眼睛读到的是"画面在抖/卡"，
         而不是"车在飞"。速度感主要靠 FOV 与贴地机位，抖动只是佐料。 */
      const shk = clamp((S.v - 20) / 62, 0, 1) * 0.024;
      if (shk > 0.0012) {
        const tt = S.t;
        jx += (snz(tt, 4.6) * 0.70 + snz(tt + 3.7, 7.8) * 0.30) * shk;
        jy += (snz(tt + 7.1, 5.2) * 0.62 + snz(tt + 1.9, 9.2) * 0.38) * shk * 0.84;
        jz += snz(tt + 4.3, 4.1) * shk * 0.84;
      }
    } else if (camMode === 1) {
      /* 车头：机位压在引擎盖前沿，几乎看不到车 —— 视点越低越像在贴地飞 */
      /* 机位高度按车高收：Valkyrie 只有 1.07 m，固定 0.98 会跑到车顶之上 */
      const hy = Math.min(0.98, SPEC.hgt * 0.80);
      const p = carRoot.localToWorld(_camTmp.set(0, hy, Math.min(1.62, SPEC.len * 0.36)));
      camPos.copy(p);
      camLook.set(carP.x + fwd.x * 40, 0.54, carP.z + fwd.z * 40);
      fov = 66;
      /* 与追车同一套高频抖动，车头视角的抖动会被放大，最出速度感 */
      const shk1 = clamp((S.v - 18) / 62, 0, 1) * 0.028;
      if (shk1 > 0.001) {
        const tt = S.t;
        jy += (snz(tt + 2.1, 5.6) * 0.60 + snz(tt + 8.3, 12.1) * 0.40) * shk1;
        jx += snz(tt + 5.5, 4.4) * shk1 * 0.55;
      }
    } else if (camMode === 2) {
      /* 环绕 */
      if (isNaN(ORB_ANG)) droneT += dt * 0.22;
      const h = ORB_H + Math.sin(droneT * 0.7) * 1.2;
      const want = _camWant.set(carP.x + Math.cos(droneT) * ORB_R, h, carP.z + Math.sin(droneT) * ORB_R);
      camPos.lerp(want, 1 - Math.exp(-dt * 3.4));
      camLook.set(carP.x, 0.85, carP.z);
      fov = 40;
    } else if (camMode === 3) {
      /* 电影 */
      cineTimer += dt;
      let ds = cineList[cineIdx].s - S.s;
      if (ds < -PATH.len / 2) ds += PATH.len;
      if (ds > PATH.len / 2) ds -= PATH.len;
      if (cineTimer > 8.3 || ds < -14) pickCine();
      const c = cineList[cineIdx];
      const lead = _camLead.set(carP.x + fwd.x * 3.0, 0.95, carP.z + fwd.z * 3.0);
      if (cineSnap) {
        camPos.copy(c.pos); camLook.copy(lead); cineSnap = false;
      } else {
        camPos.lerp(c.pos, 1 - Math.exp(-dt * 2.6));
        camLook.lerp(lead, 1 - Math.exp(-dt * 3.4));
      }
      const d = camPos.distanceTo(carP);
      fov = clamp(600 / Math.max(d, 6), 6.5, 46);
    } else {
      /* LAB-VISUAL v1: eye height / fore-aft position derive from this car's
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
      jy += (snz(S.t, 11.3) * 0.6 + snz(S.t + 2.7, 17.1) * 0.4) * 0.010 * vNc;
      if (document.body) document.body.style.setProperty('--wheel',
        (S.steer * 3.2).toFixed(3) + 'rad');
    }

    /* 撞护栏：短促冲击抖动，二次衰减；越野：低频颠簸，幅度随速度 */
    if (S.hitT > 0) {
      const kk = S.hitT / 0.42;
      const amp = S.hitMag * 0.34 * kk * kk;
      jx += snz(S.t, 14) * amp;
      jy += snz(S.t + 2.1, 17) * amp * 0.85;
      jz += snz(S.t + 4.7, 11) * amp;
    }
    if (S.off > 0.02) {
      const amp = S.off * clamp(S.v / 42, 0, 1) * 0.05;
      jy += snz(S.t + 1.3, 13) * amp;
      jx += snz(S.t + 6.1, 9) * amp * 0.4;
    }
    /* 换挡那一下：镜头被顶起来再落回。幅度 5.2 cm、160 ms —— 比撞墙（34 cm）
       小一个量级，只是给"这一挡用完了"一个视觉上的重音，配合尾喉回火成对出现。 */
    if (S.shiftKick > 0) {
      jy += Math.sin(S.shiftKick * Math.PI) * 0.072;
    }

    camera.position.set(camPos.x + jx, camPos.y + jy, camPos.z + jz);
    camera.lookAt(camLook);
    /* 过弯时镜头随横向 G 轻微侧倾：真实车载/摇臂都有这个角度，
       地平线永远水平反而像"贴在天上的游戏视角"。
       幅度压在 2.7° 以内，只做暗示，不做甩镜。 */
    if (camMode === 0 || camMode === 2 || camMode === 4) {
      /* 侧倾本身走低通：latG 由 v²k 直接算，弯心处的曲率采样仍有几个千分点的
         台阶，直接用会让地平线每帧微跳，叠在 60 Hz 上很像掉帧。 */
      camBank += (clamp(-S.latG, -1.6, 1.6) * 0.040 - camBank) * (1 - Math.exp(-dt * 8.0));
      if (Math.abs(camBank) > 0.0005) camera.rotateZ(camBank);
    }
    if (snap) camera.fov = fov;
    else camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 3.2));
    /* LAB-FEEL v2: cross-fade camera OFFSETS relative to the car, driven by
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
    camera.updateProjectionMatrix();
  }

  /* ============================================================
     06 · 遥测 HUD
     ============================================================ */
  const DOM = {};
  let hudAcc = 0, lapFlash = 0, rpmHot = false;
  let audioAcc = 0;
  const traceBuf = [];
  let traceT = -1, traceReady = false;

  function buildHUD() {
    ['tArc', 'tNeedle', 'tSpeed', 'tGear', 'tRpm', 'tThr', 'tBrk', 'tDot', 'tGripRing', 'tLap', 'tTime',
      'tBest', 'tVmax', 'tGmax', 'tCorner', 'tSector', 'tTrace', 'tScale', 'tPause',
      'tResult', 'tResTitle', 'tResFlag', 'tResTime', 'tResDelta',
      'tResS1', 'tResS2', 'tResS3', 'tResD1', 'tResD2', 'tResD3',
      'tResVmax', 'tResGmax', 'tResBest', 'tDir', 'dip', 'tCirc',
      'tMode', 'tHint', 'tDriveBtn', 'tAudio', 'tLayout',
      'ttyre', 'tyFill', 'tyVal', 'tyState', 'tMapCv', 'tMapLab'].forEach(id => {
        DOM[id] = document.getElementById(id);
      });
    if (DOM.tCirc) DOM.tCirc.textContent =
      (LAYOUT === 'oval' ? 'BANKED RING · ' :
        IS_LONG ? 'SPEED BOWL · ' : 'CIRCUIT · ') +
      (PATH.len / 1000).toFixed(2) + ' km';
    if (DOM.tLayout) DOM.tLayout.textContent =
      LAYOUT === 'oval' ? '赛道 环形倾斜' :
        (IS_LONG ? '赛道 极速环道' : '赛道 GP');
    if (DOM.tMapLab) DOM.tMapLab.textContent =
      (LAYOUT === 'oval' ? 'OVAL · ' : (IS_LONG ? 'SPEED · ' : 'GP · ')) +
      (PATH.len / 1000).toFixed(1) + ' km';
    DOM.arcLen = 2 * Math.PI * 92 * (240 / 360);
    DOM.traceCtx = DOM.tTrace ? DOM.tTrace.getContext('2d') : null;
    DOM.mapCtx = DOM.tMapCv ? DOM.tMapCv.getContext('2d') : null;
    buildTicks();
    buildMinimap();
  }

  /* 转速刻度：圆弧 240°，从 −120°(0) 扫到 +120°(满量程)。
     没有刻度的圆环读起来只是"进度条"，补上主刻度才知道这是一块转速表。
     刻度值要跟着车型的红线走，所以换车时要重建（见 setCar）。 */
  /* 刻度只是"这是一块转速表"的量感提示：红线 8.5k 时满量程落在 8.67k，
     硬标数字会出现 0/2/4/7/9 这种不整齐的序列，不如不标 —— 数字交给大号速度读数和挡位。 */
  function buildTicks() {
    const g = document.getElementById('tTicks');
    if (!g) return;
    const NS = 'http://www.w3.org/2000/svg';
    while (g.firstChild) g.removeChild(g.firstChild);
    for (let i = 0; i <= 24; i++) {
      const a = (-120 + i * 10) * Math.PI / 180;
      const major = i % 4 === 0;
      const r1 = major ? 74 : 79, r2 = 85;
      const ln = document.createElementNS(NS, 'line');
      ln.setAttribute('x1', (120 + Math.sin(a) * r1).toFixed(2));
      ln.setAttribute('y1', (120 - Math.cos(a) * r1).toFixed(2));
      ln.setAttribute('x2', (120 + Math.sin(a) * r2).toFixed(2));
      ln.setAttribute('y2', (120 - Math.cos(a) * r2).toFixed(2));
      if (major) ln.setAttribute('class', 'major');
      g.appendChild(ln);
    }
  }

  function fmtTime(t) {
    if (!t) return '--:--.--';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
  }
  function fmtSec(t) { return t ? t.toFixed(2) : '--.--'; }
  function signed(d) { return (d < 0 ? '\u2212' : '+') + Math.abs(d).toFixed(2); }

  let resT = 0, resHold = false;

  /* 完成一圈：更新最佳、弹出成绩卡 */
  function completeLap(t) {
    const S = SIM;
    const refSplits = (S.bestSplits && S.bestSplits.length === 3) ? S.bestSplits.slice() : null;
    const prevBest = S.best;
    const isBest = !prevBest || t < prevBest - 0.005;
    const delta = prevBest ? t - prevBest : 0;
    const splits = S.splits.slice();
    S.last = t;
    if (isBest) {
      S.best = t;
      bestLap = t;
      bestSplitsLap = splits.slice();
      saveBest();
      S.bestSplits = bestSplitsLap.slice();
    }
    showResult(S.lap, t, isBest, delta, splits, refSplits, S.lapVmax, S.lapGmax);
    S.lap++;
    S.splits = [0, 0, 0];
    S.lapVmax = 0; S.lapGmax = 0;
  }

  function showResult(lapNo, t, isBest, delta, splits, refSplits, lv, lg) {
    if (!DOM.tResult) return;
    resT = resHold ? 1e9 : 6.4;
    const s1 = splits[0] || 0;
    const s2 = (splits[1] || 0) - s1;
    const s3 = t - (splits[1] || 0);
    const cur = [s1, s2, s3];

    if (DOM.tResTitle) DOM.tResTitle.textContent = 'LAP ' + lapNo + ' COMPLETE';
    if (DOM.tResTime) DOM.tResTime.textContent = fmtTime(t);
    if (DOM.tResFlag) {
      DOM.tResFlag.textContent = isBest ? (delta ? 'NEW BEST' : 'FIRST LAP') : 'BEST ' + fmtTime(SIM.best);
      DOM.tResFlag.classList.toggle('slow', !isBest);
    }
    if (DOM.tResDelta) {
      DOM.tResDelta.textContent = delta ? signed(delta) : '';
      DOM.tResDelta.classList.toggle('slow', !isBest);
    }
    for (let i = 0; i < 3; i++) {
      const b = DOM['tResS' + (i + 1)], d = DOM['tResD' + (i + 1)];
      if (b) b.textContent = fmtSec(cur[i]);
      if (d) {
        if (refSplits && refSplits[i]) {
          const base = i === 0 ? refSplits[0] : refSplits[i] - refSplits[i - 1];
          const dd = cur[i] - base;
          d.textContent = Math.abs(dd) < 0.005 ? '' : signed(dd);
          d.className = dd < 0 ? 'up' : (dd > 0 ? 'dn' : '');
        } else {
          d.textContent = ''; d.className = '';
        }
      }
    }
    if (DOM.tResVmax) DOM.tResVmax.textContent = Math.round(lv * 3.6);
    if (DOM.tResGmax) DOM.tResGmax.textContent = lg.toFixed(2);
    if (DOM.tResBest) DOM.tResBest.textContent = fmtTime(SIM.best);
    DOM.tResult.classList.add('on');
  }

  function updateHUD(dt) {
    const S = SIM;
    if (resT > 0) {
      resT -= dt;
      if (resT <= 0 && DOM.tResult) DOM.tResult.classList.remove('on');
    }

    /* 表盘与文本统一走 30 Hz。原来表针/转速弧/油门条/G 点每帧都写 SVG 属性
       与 transform —— 每帧一次样式重算 + 整条仪表弧线重绘，在集显上是固定开销。
       30 Hz 与 60 Hz 的表针肉眼看不出差别，省下的却是每帧的 paint。 */
    hudAcc += dt;
    if (hudAcc < 0.0333) return;
    hudAcc = 0;

    /* 接管提示只留 3.4 s：一直挂在左下角会盖住仪表上方的构图 */
    if (DOM.tHint) DOM.tHint.classList.toggle('on', CTRL.manual && CTRL.hintT > 0);

    const frac = clamp(S.rpmShow / (SPEC.redline * 1.02), 0, 1);
    if (DOM.tNeedle) DOM.tNeedle.setAttribute('transform', 'rotate(' + (-120 + frac * 240).toFixed(2) + ' 120 120)');
    if (DOM.tArc) DOM.tArc.style.strokeDashoffset = (DOM.arcLen * (1 - frac)).toFixed(1);
    if (DOM.tThr) DOM.tThr.style.transform = 'scaleY(' + S.throttle.toFixed(3) + ')';
    if (DOM.tBrk) DOM.tBrk.style.transform = 'scaleY(' + S.brake.toFixed(3) + ')';
    if (DOM.tDot) {
      /* G-G 图的虚线环 = 这辆车的抓地极限（环半径固定 50 px，各车按自己的
         aLat 缩放 G 点）。原来写死 26 px/g 且 clamp ±1.5 g，而 458 的极限是
         1.59 g —— G 点永远够不到环，环只是装饰，玩家看不出还剩多少余量。
         现在点压到环上就是 100% 抓地，环同时按饱和度变暖色。 */
      const gLatH = Math.max(0.6, SPEC.aLat / 9.81);
      const gl = S.latG / gLatH, gn = S.longG / gLatH;
      /* 合成 G 必须落在抓地圆内：横向和纵向在本模型里是独立给的，
         弯心满舵同时满刹会算出 |G| = 2.1 这种物理上不存在的值 ——
         点跑到环外面，读数就是错的。超过 1 个抓地圆时按矢量等比缩回环上。 */
      const mag = Math.hypot(gl, gn);
      const k = mag > 1 ? 1 / mag : 1;
      DOM.tDot.setAttribute('cx', (60 + gl * k * 50).toFixed(1));
      DOM.tDot.setAttribute('cy', (60 - gn * k * 50).toFixed(1));
      if (DOM.tGripRing) DOM.tGripRing.classList.toggle('hot', S.sat > 0.55);
    }

    if (DOM.tSpeed) DOM.tSpeed.textContent = Math.round(S.v * 3.6);
    if (DOM.tGear) DOM.tGear.textContent = S.gear;
    if (DOM.tRpm) {
      DOM.tRpm.textContent = (S.rpmShow / 1000).toFixed(1);
      /* 只在跨过阈值那一刻改一次 class，别在 30 Hz 的 HUD 里反复 toggle */
      const hot = S.rpmShow > SPEC.redline * 0.94;
      if (hot !== rpmHot) {
        rpmHot = hot;
        if (DOM.tRpm.parentNode) DOM.tRpm.parentNode.classList.toggle('hot', hot);
      }
    }
    if (DOM.tLap) DOM.tLap.textContent = S.lap;
    if (DOM.tTime) DOM.tTime.textContent = fmtTime(S.lapT);
    if (DOM.tBest) DOM.tBest.textContent = fmtTime(S.best);
    if (DOM.tVmax) DOM.tVmax.innerHTML = Math.round(S.vmax * 3.6) + '<i>km/h</i>';
    if (DOM.tGmax) DOM.tGmax.innerHTML = S.gmax.toFixed(2) + '<i>g</i>';

    const cn = cornerName(S.s);
    if (DOM.tCorner) DOM.tCorner.textContent = cn ? cn.name : '主直道';
    if (DOM.tSector) {
      const sec = Math.min(3, Math.floor(S.s / (PATH.len / 3)) + 1);
      DOM.tSector.textContent = 'SECTOR ' + sec + ' · ' + Math.round(S.s) + ' m';
    }
    drawTrace();
    drawMinimap();
  }

  /* 实时赛道小地图：预计算赛道轮廓 2D 投影，每帧仅绘制轻量矢量与实时车标 */
  let mapPts = null, mapMeta = null;
  function buildMinimap() {
    const cv = DOM.tMapCv;
    if (!cv || !PATH.pts || !PATH.pts.length) return;
    const w = cv.width, h = cv.height, pad = 22;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const step = Math.max(1, Math.floor(PATH.pts.length / 260));
    for (let i = 0; i < PATH.pts.length; i += step) {
      const p = PATH.pts[i];
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const sc = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const ox = (w - spanX * sc) * 0.5 - minX * sc;
    const oy = (h - spanZ * sc) * 0.5 - minZ * sc;
    mapMeta = { sc: sc, ox: ox, oy: oy };
    mapPts = [];
    for (let i = 0; i < PATH.pts.length; i += step) {
      const p = PATH.pts[i];
      mapPts.push(p.x * sc + ox, p.z * sc + oy);
    }
  }

  function drawMinimap() {
    const cv = DOM.tMapCv, x = DOM.mapCtx;
    if (!cv || !x || !mapPts || !mapMeta) return;
    const w = cv.width, h = cv.height;
    x.clearRect(0, 0, w, h);

    /* 外发光 + 柏油轮廓线 */
    x.beginPath();
    x.moveTo(mapPts[0], mapPts[1]);
    for (let i = 2; i < mapPts.length; i += 2) x.lineTo(mapPts[i], mapPts[i + 1]);
    x.closePath();
    x.strokeStyle = 'rgba(150,195,225,.16)';
    x.lineWidth = 7;
    x.lineJoin = 'round';
    x.stroke();
    x.strokeStyle = 'rgba(186,216,238,.58)';
    x.lineWidth = 2.4;
    x.stroke();

    /* 起终点线标记 */
    const s0 = PATH.pts[0], t0 = PATH.tan[0];
    if (s0 && t0) {
      const sx = s0.x * mapMeta.sc + mapMeta.ox;
      const sy = s0.z * mapMeta.sc + mapMeta.oy;
      const nx = -t0.z * 7, ny = t0.x * 7;
      x.beginPath();
      x.moveTo(sx - nx, sy - ny);
      x.lineTo(sx + nx, sy + ny);
      x.strokeStyle = '#ffffff';
      x.lineWidth = 2.4;
      x.stroke();
    }

    /* 实时车辆位置与车头指向 */
    const cp = carRoot ? carRoot.position : at(SIM.s).p;
    const cx = cp.x * mapMeta.sc + mapMeta.ox;
    const cy = cp.z * mapMeta.sc + mapMeta.oy;
    const yaw = carRoot ? carRoot.rotation.y : roadYawAt(SIM.s);
    const fx = Math.sin(yaw), fy = Math.cos(yaw);

    x.save();
    x.translate(cx, cy);
    x.beginPath();
    x.arc(0, 0, 10, 0, TAU);
    x.fillStyle = CTRL.manual ? 'rgba(255,138,85,.24)' : 'rgba(216,169,110,.22)';
    x.fill();

    x.rotate(Math.atan2(fy, fx));
    x.beginPath();
    x.moveTo(8, 0);
    x.lineTo(-5, -4.6);
    x.lineTo(-2.6, 0);
    x.lineTo(-5, 4.6);
    x.closePath();
    x.fillStyle = CTRL.manual ? '#ff8a55' : '#f2d8b0';
    x.fill();
    x.strokeStyle = '#070b10';
    x.lineWidth = 1.4;
    x.stroke();
    x.restore();
  }

  let traceGrad = null, traceGradW = 0;
  function drawTrace() {
    const cv = DOM.tTrace, x = DOM.traceCtx;
    if (!cv || !x) return;
    const w = cv.width, h = cv.height;
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(150,195,225,.16)';
    x.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = 6 + (h - 12) * i / 3;
      x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke();
    }
    if (traceBuf.length < 2) return;
    const N = 240;
    /* 渐变对象只在尺寸变化时重建，不要每帧 new 一个 */
    if (!traceGrad || traceGradW !== w) {
      traceGrad = x.createLinearGradient(0, 0, w, 0);
      traceGrad.addColorStop(0, 'rgba(216,169,110,.10)');
      traceGrad.addColorStop(.55, 'rgba(230,180,120,.75)');
      traceGrad.addColorStop(1, 'rgba(255,208,155,1)');
      traceGradW = w;
    }
    x.strokeStyle = traceGrad;
    x.lineWidth = 2.4;
    x.beginPath();
    const off = N - traceBuf.length;
    for (let i = 0; i < traceBuf.length; i++) {
      const px = ((off + i) / (N - 1)) * w;
      const py = h - 6 - (traceBuf[i] / (SPEC.vmaxKmh * 1.06)) * (h - 12);
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
    /* 当前值 */
    x.fillStyle = 'rgba(255,224,180,1)';
    const lastY = h - 6 - (traceBuf[traceBuf.length - 1] / (SPEC.vmaxKmh * 1.06)) * (h - 12);
    x.fillRect(w - 2, lastY - 1.5, 2, 3);
  }

  /* ============================================================
     07 · 入口 / 出口
     ============================================================ */
  let inited = false;
  let active = false;
  let uiBound = false;
  const api = {};

  let DBG = null;
  function init(ctx) {
    if (inited) return api;
    if (location.search.indexOf('dbg=1') >= 0) {
      DBG = document.createElement('div');
      DBG.style.cssText = 'position:fixed;left:8px;top:120px;z-index:9999;color:#0f0;font:12px monospace;background:#000a;padding:4px;white-space:pre';
      document.body.appendChild(DBG);
      window.addEventListener('error', e => { DBG.textContent = 'ERR ' + e.message; });
    }
    inited = true;
    brakeForce = location.search.indexOf('bl=1') >= 0;
    scene = ctx.scene; camera = ctx.camera; renderer = ctx.renderer;
    carRoot = ctx.carRoot; carTilt = ctx.carTilt; partsById = ctx.partsById; partMods = ctx.partMats;
    buildPath();
    buildRacingLine();
    buildTEX();
    buildMaterials();
    buildProfile();
    world = new T.Group();
    world.visible = false;
    scene.add(world);
    buildEnv();
    buildWorld();
    buildSpeedRefs();
    buildCineCams();
    buildHUD();
    setupWheels();
    collectLights();
    console.log('TRACK lights brake=' + brakeMats.length + ' head=' + headMats.length);
    api.ready = true;
    console.log('TRACK len=' + (PATH.len / 1000).toFixed(3) + 'km corners=' + PATH.corners.length +
      ' profMax=' + (Math.max.apply(null, Array.from(PATH.vProf)) * 3.6).toFixed(0) + 'km/h');
    return api;
  }

  /* LAYOUT v1: the centreline rebuilds ALL track geometry, so a reload is
     the honest option. ?car= keeps the current model across the switch. */
  function switchLayout() {
    const q = new URLSearchParams(location.search);
    /* three-state cycle: GP -> speed bowl -> banked ring -> GP */
    q.set('layout', LAYOUT === 'gp' ? 'speed' :
      (LAYOUT === 'oval' ? 'gp' : 'oval'));
    /* 切换赛道布局时保持在赛道模式，不再把玩家踢回拆解台 */
    if (active) q.set('track', '1');
    const on = document.querySelector('#carpick [data-car].on') ||
               document.querySelector('#tcars [data-car].on');
    if (on && on.dataset.car) q.set('car', on.dataset.car);
    location.href = location.pathname + '?' + q.toString();
  }

  function bindUI() {
    if (uiBound) return;
    uiBound = true;
    const dock = document.getElementById('tdock');
    if (dock) {
      dock.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.cam !== undefined) { dirStop(); setCam(parseInt(b.dataset.cam, 10)); }
        else if (b.dataset.act === 'speed') { cycleScale(); }
        else if (b.dataset.act === 'pause') { togglePause(); }
        else if (b.dataset.act === 'dir') { dirToggle(); }
        else if (b.dataset.act === 'audio') { toggleAudio(); }
        else if (b.dataset.act === 'layout') { switchLayout(); }
        else if (b.dataset.act === 'weather') { WORLD.cycle(); }
        else if (b.dataset.act === 'drive') { if (CTRL.manual) takeAuto(); else takeManual(); }
        else if (b.dataset.act === 'back') { if (api.onExit) api.onExit(); }
      });
    }
  }

  /* ============================================================
     玩家操控
     默认 AUTO（演示用，纯跟踪沿赛车线跑）。按下任一驾驶键即接管，
     按 R 交还。输入不直接改转向角，而是喂给物理层的平滑器，
     所以键盘的 0/1 阶跃不会变成方向盘的"啪"一下。
     ============================================================ */
  let audioOn = true;
  function takeManual() {
    if (!active || CTRL.manual) return;
    /* 接管瞬间必须把方向盘摆到 AI 此刻的角度。
       否则玩家在弯心点一下方向键，方向盘从"回正"0 → 目标是 AI 的 24°，
       车会在 0.2 s 里突然失去转向力直接推出去 —— 读起来就是"一接管就撞墙"。
       assist 只负责前 0.9 s 的转向混合，接管瞬间的连续性得靠这里。 */
    /* 用 SIM.smaxF（与 delta 同一个值），否则接管瞬间会按另一个 smax 反算比例，
       玩家一接手方向盘角度就跳一下。 */
    const smax = SIM.smaxF > 1e-4 ? SIM.smaxF : steerMaxAt(SIM.v);
    const ai = aiSteer(SIM, at(SIM.s));
    CTRL.steer = smax > 1e-4 ? clamp(ai / smax, -1, 1) : 0;
    CTRL.steerF = CTRL.steer;
    CTRL.steerV = 0;
    /* LAB-TRACK-SMOOTH v1: seed the throttle from the AI acceleration so
       taking over never feels like an instant lift-off. */
    const aEngNow = Math.min(SPEC.accMax * 0.94, SPEC.powerW / (SPEC.massKg * Math.max(SIM.v, 6)));
    const aNow = (SIM.a || SIM.longG * 9.81) + 0.30 + 3.0e-4 * SIM.v * SIM.v + 0.55;
    CTRL.thr = clamp(aNow / Math.max(aEngNow, 0.001), 0, 1);
    CTRL.handover = 1;
    CTRL.manual = true;
    CTRL.hintT = 3.4;
    CTRL.assist = 1;
    syncChips();
  }
  function takeAuto() {
    if (!CTRL.manual) return;
    CTRL.handover = 1;   /* LAB-TRACK-SMOOTH v1 */
    CTRL.manual = false;
    CTRL.assist = 0;
    CTRL.key.thr = CTRL.key.brk = CTRL.key.left = CTRL.key.right = 0;
    syncChips();
  }
  function setAudio(on) {
    audioOn = !!on;
    if (window.ENGINE_AUDIO) {
      if (audioOn) { ENGINE_AUDIO.start(); ENGINE_AUDIO.setMuted(false); }
      else ENGINE_AUDIO.setMuted(true);
    }
    syncChips();
  }
  function toggleAudio() { setAudio(!audioOn); }

  function bindControls() {
    if (CTRL_BOUND) return;
    CTRL_BOUND = true;
    const DRIVE = {
      KeyW: 'thr', ArrowUp: 'thr',
      KeyS: 'brk', ArrowDown: 'brk',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
    };
    function down(code, on) {
      if (!active) return false;
      if (DRIVE[code]) {
        takeManual();
        CTRL.key[DRIVE[code]] = on ? 1 : 0;
        return true;
      }
      if (code === 'KeyR' && on) { takeAuto(); return true; }
      if (code === 'KeyB' && on) { WORLD.cycle(); return true; }
      if (code === 'KeyP' && on) { WORLD.repair(); return true; }
      if (code === 'KeyM' && on) { toggleAudio(); return true; }
      return false;
    }
    window.addEventListener('keydown', function (e) {
      if (e.repeat) { if (DRIVE[e.code]) e.preventDefault(); return; }
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (down(e.code, true)) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) {
      if (down(e.code, false)) e.preventDefault();
    });
    /* 切走标签页必须松开所有键，否则回来时车还顶着油门 */
    window.addEventListener('blur', function () {
      CTRL.key.thr = CTRL.key.brk = CTRL.key.left = CTRL.key.right = 0;
    });
    /* 触屏 / 鼠标按住虚拟踏板（HUD 底部的 DRIVE 区） */
    const pad = document.getElementById('tPad');
    if (pad) {
      /* 手机上的标准姿势是**左拇指方向、右拇指油门**——两根手指同时按。
         原来只用一个 cur 变量记"当前踏板"：第二根手指按下就把第一根顶掉，
         松开任意一根还会把手里那个一起放掉，结果只能"要么转向要么给油"。
         改成按 pointerId 记账，再把四个键的状态从账本整体重算一遍。 */
      const held = new Map();          /* pointerId -> 元素 */
      const KEYS = ['left', 'right', 'thr', 'brk'];
      const sync = function () {
        const on = { left: 0, right: 0, thr: 0, brk: 0 };
        held.forEach(function (el) {
          const k = el && el.dataset ? el.dataset.drive : '';
          if (KEYS.indexOf(k) >= 0) on[k] = 1;
        });
        for (let i = 0; i < KEYS.length; i++) CTRL.key[KEYS[i]] = on[KEYS[i]];
      };
      const pick = function (e) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        return el && el.closest ? el.closest('[data-drive]') : null;
      };
      pad.addEventListener('pointerdown', function (e) {
        const el = pick(e);
        if (!el) return;
        e.preventDefault();
        takeManual();
        held.set(e.pointerId, el); sync();
        try { pad.setPointerCapture(e.pointerId); } catch (err) { void err; }
      });
      pad.addEventListener('pointermove', function (e) {
        if (!held.has(e.pointerId)) return;
        const el = pick(e);          /* 手指滑出按钮 → el 为空 → 该踏板自动松开 */
        if (held.get(e.pointerId) !== el) { held.set(e.pointerId, el); sync(); }
      });
      const rel = function (e) {
        if (!held.delete(e.pointerId)) return;
        sync();
        try { pad.releasePointerCapture(e.pointerId); } catch (err) { void err; }
      };
      pad.addEventListener('pointerup', rel);
      pad.addEventListener('pointercancel', rel);
      /* 兜底：指针捕获失败（部分浏览器 / 外接鼠标）时手指在 pad 外抬起，
         pointerup 不会回到 pad，油门会一直顶着。窗口级再挂一道。 */
      window.addEventListener('pointerup', rel);
      window.addEventListener('pointercancel', rel);
      /* 切走标签页 / 来电：账本必须清空，否则回来还顶着油门 */
      window.addEventListener('blur', function () { held.clear(); sync(); });
      pad.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      /* 联调：?probe=1 把按键状态暴露出来，用来验证"两指同时按方向+油门"。
         合成 PointerEvent 没法触发真实的触摸，只能靠这个读回结果。 */
      if (/[?&]probe=1/.test(location.search)) {
        window.__pad = function () {
          return {
            left: CTRL.key.left, right: CTRL.key.right, thr: CTRL.key.thr, brk: CTRL.key.brk,
            held: held.size, manual: CTRL.manual,
          };
        };
      }
    }
  }

  /* LAB-TYRE v1: click the tyre HUD to simulate a warm-up lap / pre-heated
     set, which is the condition manufacturer acceleration figures use. */
  addEventListener('click', function (e) {
    const b = e.target && e.target.closest && e.target.closest('#ttyre');
    if (!b) return;
    /* LAB-TYRE v2: set a target, let the two-mass model absorb the heat. */
    SIM.tyreWarm = 98;
  }, true);

  /* LAB-DRIVE v1: an obvious entry into manual driving. */
  addEventListener('click', function (e) {
    const b = e.target && e.target.closest && e.target.closest('[data-act="startdrive"]');
    if (!b) return;
    takeManual();
    setCam(4);
    CTRL.hintT = 5;
    if (DOM.tHint) DOM.tHint.textContent = '手动驾驶 · W/↑ 油门 · S/↓ 刹车 · A/D 转向 · R 交还';
    syncChips();
  }, true);

  function syncChips() {
    if (document.body) document.body.classList.toggle('cockpit-view', camMode === 4);
    const dock = document.getElementById('tdock');
    if (!dock) return;
    dock.querySelectorAll('[data-cam]').forEach(b => {
      b.classList.toggle('on', parseInt(b.dataset.cam, 10) === camMode);
    });
    const sb = dock.querySelector('[data-act="speed"]');
    if (sb && DOM.tScale) DOM.tScale.textContent = '时间 ' + SIM.scale.toFixed(1) + '×';
    if (DOM.tPause) DOM.tPause.textContent = SIM.paused ? '继续' : '暂停';
    const db = dock.querySelector('[data-act="dir"]');
    if (db) db.classList.toggle('on', DIR.on);
    if (DOM.tDir) DOM.tDir.textContent = DIR.on ? '导播中' : '自动导播';
    const ab = dock.querySelector('[data-act="audio"]');
    if (ab) ab.classList.toggle('on', audioOn);
    if (DOM.tAudio) DOM.tAudio.textContent = audioOn ? '声浪 开' : '声浪 关';
    const mb = dock.querySelector('[data-act="drive"]');
    if (mb) mb.classList.toggle('on', CTRL.manual);
    if (DOM.tDriveBtn) DOM.tDriveBtn.textContent = CTRL.manual ? '手动中' : '接管驾驶';
    if (DOM.tMode) {
      DOM.tMode.textContent = CTRL.manual ? 'MANUAL' : 'AUTO';
      DOM.tMode.classList.toggle('man', CTRL.manual);
    }
    if (DOM.tHint) DOM.tHint.classList.toggle('on', CTRL.manual && CTRL.hintT > 0);
  }

  function setCam(i) {
    /* LAB-TRACK-SMOOTH v1: ease from the old viewpoint instead of a hard cut */
    if (camInit) {
      /* LAB-FEEL v1: store OFFSETS from the car, not world positions.
         Blending absolute positions while the car moves drags the camera
         backwards for 0.55 s - exactly the jerk on every director cut. */
      camBlendFrom.copy(camera.position).sub(carRoot.position);
      camLookFrom.copy(camLook).sub(carRoot.position);
      camFovFrom = camera.fov;
      camBlendAt = performance.now();
    }
    camMode = clamp(i | 0, 0, 4);
    camInit = false;
    /* LAB-FEEL v1: keep the bank - zeroing it snaps the horizon. */
    /* 切机位必须把弹簧的速度清掉：上一机位攒下的速度会在新机位第一帧
       把相机顺着旧方向甩出去，表现为"切镜头时画面飘一下"。 */
    camVel.set(0, 0, 0);
    camG = 0;
    if (camMode === 2) droneT = isNaN(ORB_ANG) ? Math.atan2(camPos.z - carRoot.position.z, camPos.x - carRoot.position.x) : ORB_ANG;
    if (camMode === 3) { pickCine(); cineSnap = true; }
    camera.fov = camMode === 4 ? 72 : (camMode === 1 ? 62 : 42);
    syncChips();
  }
  function cycleScale() {
    SIM.scale = SIM.scale === 1 ? 0.5 : (SIM.scale === 0.5 ? 2 : 1);
    syncChips();
  }
  function togglePause() {
    SIM.paused = !SIM.paused;
    syncChips();
  }

  function dipCut() {
    const d = DOM.dip;
    if (!d) return;
    d.classList.remove('on');
    void d.offsetWidth;
    d.classList.add('on');
  }
  function dirNext() {
    DIR.i = (DIR.i + 1) % DIR_SEQ.length;
    DIR.hold = 4.6 + Math.random() * 2.8;
    DIR.t = 0;
    setCam(DIR_SEQ[DIR.i]);
    dipCut();
  }
  function dirStart() {
    if (DIR.on) return;
    DIR.on = true; DIR.t = 0; DIR.i = -1;
    document.body.classList.add('dir');
    syncChips();
    dirNext();
  }
  function dirStop() {
    if (!DIR.on) return;
    DIR.on = false;
    document.body.classList.remove('dir');
    syncChips();
  }
  function dirToggle() { if (DIR.on) dirStop(); else dirStart(); }
  function updateDir(dt) {
    if (!DIR.on || SIM.paused) return;
    DIR.t += dt;
    if (DIR.t < DIR.hold) return;
    /* 弯道内先不切，最多等 2.4 s 再强制换 */
    if (Math.abs(at(SIM.s).k) > 0.0045 && DIR.t < DIR.hold + 2.4) return;
    dirNext();
  }

  function dumpStray() {
    const v = new T.Vector3(), bb = new T.Box3();
    const out = [];
    carRoot.traverse(function (o) {
      if (!o.isMesh) return;
      bb.setFromObject(o);
      if (bb.isEmpty()) return;
      bb.getCenter(v);
      /* 用位置差而不是 worldToLocal：carRoot 的 matrixWorld 在这里不一定是最新的 */
      const cp = carRoot.position;
      const dx = v.x - cp.x, dy = v.y - cp.y, dz = v.z - cp.z;
      if (Math.hypot(dx, dz) > 2.9 || dy > 1.45 || dy < -0.06) {
        out.push('dx=' + dx.toFixed(2) + ' dy=' + dy.toFixed(2) + ' dz=' + dz.toFixed(2) +
          ' src=' + (o.userData.src || '-') + ' mat=' + (o.material && o.material.name || '-') +
          ' par=' + (o.parent && (o.parent.name || o.parent.type) || '-'));
      }
    });
    console.log('STRAY n=' + out.length);
    out.slice(0, 40).forEach(function (x) { console.log('STRAY ' + x); });
  }

  function enter(opts) {
    opts = opts || {};
    bindUI();
    bindControls();
    active = true;
    world.visible = true;
    scene.background = new T.Color(0xa8bcd2).convertSRGBToLinear();
    scene.fog = new T.Fog(new T.Color(0xdcae88).convertSRGBToLinear(),
      IS_LONG ? 900 : 520, IS_LONG ? 13000 : 3600);
    renderer.toneMappingExposure = 0.99;
    /* LAB-WORLD: capture the clear-weather baseline AFTER fog/exposure
       are set, then let the world layer drive them. */
    WORLD.attach({ THREE: T, scene: scene, world: world, sky: sky,
      sun: sun, MAT: MAT, camera: camera, renderer: renderer,
      carFX: carFX, carRoot: carRoot });
    if (ENV_SKY) { envPrev = scene.environment; scene.environment = ENV_SKY; }
    tuneCarMaterials();
    camera.near = 0.12;
    camera.far = IS_LONG ? 13000 : 3600;
    camera.updateProjectionMatrix();
    document.body.classList.add('tracking');
    /* 触屏踏板是否出现，看设备能力而不是媒体查询（带触屏的笔记本 hover:hover），
       再说一遍"想不想用"本来也该由用户决定：?touch=1 / ?touch=0 可强制。
       但只在窄屏或纯触屏设备上自动开 —— 1440 宽的触屏工作站上弹两个大圆钮
       只会挡视野，那里有键盘。 */
    {
      const q = new URLSearchParams(location.search).get('touch');
      const hasTouch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
      const coarse = matchMedia('(hover:none) and (pointer:coarse)').matches;
      const auto = hasTouch && (coarse || innerWidth <= 1100);
      document.body.classList.toggle('touch', q === '1' ? true : q === '0' ? false : auto);
    }
    if (carTilt) carTilt.visible = true;
    if (carFX) carFX.visible = true;
    resetDrive(opts.s || 0, opts.v === undefined ? 70 : opts.v);
    /* 联调：?lat0=<米> 把起步位置横向挪开（>7.1 就在缓冲区上）。
       用来验证"冲出赛道之后 AUTO 还能不能自己回来"这条最容易悄悄坏掉的路径。 */
    {
      const l0 = parseFloat(new URLSearchParams(location.search).get('lat0') || '');
      if (isFinite(l0) && l0) SIM.lat = l0;
    }
    if (opts.pre) {
      const s0 = SIM.s;
      for (let i = 0; i < opts.pre; i++) { updateDrive(1 / 60); SIM.s = s0; }
      updateDrive(1 / 60);
      /* 热车阶段把 s 钉死在 s0，但 updateDrive 会照常累加 lapT/dist ——
         不归零的话圈速表一开始就多了 pre/60 秒，圈速永远偏大。
         里程与分段同理，都必须从 0 起算。 */
      SIM.lapT = 0; SIM.dist = 0; SIM.splits[0] = SIM.splits[1] = 0;
      SIM.lapVmax = SIM.v; SIM.lapGmax = 0;
      /* 姿态先落地，相机才有的可跟 */
      poseLerp(1);
      /* 相机也要收敛，否则暂停静帧停在插值半路 */
      for (let i = 0; i < 26; i++) updateCamera(1 / 60);
    }
    /* 联调：?run=N 让动力学空跑 N 帧（不重置位置），用于验证计圈逻辑 */
    if (opts.run) {
      for (let i = 0; i < opts.run; i++) {
        updateDrive(1 / 60);
        if (SIMD && i % 120 === 119) simDump();
      }
    }
    poseLerp(1);
    setCam(opts.cam === undefined ? 0 : opts.cam);
    pickCine();
    buildSpeedLines();
    if (!FLAME) buildFlame();
    camera.fov = camMode === 4 ? 72 : (camMode === 1 ? 62 : 42);
    camInit = false;
    updateDrive(STEP);
    poseLerp(1);
    updateCamera(0.016);
    drawSpeedLines(0.016, SIM.v);
    hudAcc = 1;
    updateHUD(0.06);
    SIM.paused = !!opts.paused;
    syncChips();

    /* 声浪：enter 一定由用户点击触发，正好是 AudioContext 允许启动的时机。
       file:// 直开时也没有跨域问题 —— 全部是节点合成，不加载任何音频文件。 */
    if (window.ENGINE_AUDIO) {
      const ua = navigator.userActivation;
      const ok2 = !ua || ua.hasBeenActive;
      if (audioOn && ok2) { ENGINE_AUDIO.start(); ENGINE_AUDIO.setMuted(false); }
      ENGINE_AUDIO.setVolume(0.5);
    }
    /* 手动操控：?drive=1 直接进手动（联调/演示用） */
    if (location.search.indexOf('drive=1') >= 0) takeManual();
    /* 联调：?stray=1 列出偏离车身包围盒的网格（加新车时定位错位零件用） */
    if (location.search.indexOf('stray=1') >= 0) dumpStray();


    /* 联调：?lapres=1 定格一张成绩卡；?dir=1 直接进导播 */
    if (location.search.indexOf('lapres=1') >= 0) {
      resHold = true;
      SIM.best = 102.36;
      SIM.bestSplits = [33.10, 68.52, 102.36];
      showResult(3, 102.36, true, -0.84, [33.10, 68.52, 102.36], [33.28, 68.71, 103.20], 78.6, 1.42);
    }
    if (opts.dir) dirStart();
  }

  function exit() {
    active = false;
    WORLD.detach();
    dirStop();
    if (window.ENGINE_AUDIO) ENGINE_AUDIO.stop();
    CTRL.manual = false;
    CTRL.key.thr = CTRL.key.brk = CTRL.key.left = CTRL.key.right = 0;
    resT = 0;
    if (DOM.tResult) DOM.tResult.classList.remove('on');
    setCockpitMeshes(false);   /* LAB-VISUAL v1: restore body on exit */
    world.visible = false;
    scene.fog = null;
    scene.background = null;
    if (ENV_SKY && envPrev !== null) { scene.environment = envPrev; envPrev = null; }
    restoreCarMaterials();
    renderer.toneMappingExposure = 1.20;
    camera.near = 0.05;
    camera.far = 80;
    camera.fov = 30;
    camera.updateProjectionMatrix();
    document.body.classList.remove('tracking');
    carRoot.position.set(0, 0, 0);
    carRoot.rotation.set(0, 0, 0);
    if (carTilt) carTilt.rotation.set(0, 0, 0);
    if (carFX) carFX.visible = false;
    clearSmoke();
    wheels.forEach(w => {
      if (w.pivot) { w.pivot.rotation.set(0, 0, 0); w.pivot.quaternion.identity(); }
      w.grp.rotation.set(0, 0, 0);
      if (w.anchor) w.grp.position.copy(w.anchor).sub(w.pivot.position);
    });
    setBrakeLights(false);
  }

  /* ============================================================
     性能分段探针（?prof=1，联调用；不开时每帧只多几个空函数调用）
     用户报"顿挫只在弯道出现"：把一帧拆成 物理 / 姿态 / 相机 / 速度线 /
     HUD / render 六段，按 |latG| 分成弯道帧与直道帧各存一份，
     输出均值与 p95 —— 平均帧率看不出弯道特有的长帧，分段才看得出。
     ============================================================ */
  const PFON = location.search.indexOf('prof=1') >= 0;
  const PFLOG = [];
  let pfNext = 0;
  const PF = PFON ? {
    tmp: [0, 0, 0, 0, 0, 0], n: 0,
    cur: { js: [], rd: [], tri: [], cr: [] },
    str: { js: [], rd: [], tri: [], cr: [] },
  } : null;
  function pfMark(i, t) {
    if (!PF) return t;
    const x = performance.now();
    PF.tmp[i] += x - t;
    return x;
  }
  function pfStat(a) {
    const s = a.slice().sort(function (p, q) { return p - q; });
    const sum = s.reduce(function (p, q) { return p + q; }, 0);
    return (sum / Math.max(1, s.length)).toFixed(2) + '/' +
      (s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] || 0).toFixed(2);
  }
  function pfRender(ms, info) {
    if (!PF) return;
    PF.tmp[5] = ms;
    const C = Math.abs(SIM.latG) > 0.55 ? PF.cur : PF.str;
    C.js.push(PF.tmp[0] + PF.tmp[1] + PF.tmp[2] + PF.tmp[3] + PF.tmp[4]);
    C.rd.push(ms);
    C.tri.push(info ? info.triangles / 1000 : 0);
    C.cr.push(info ? info.calls : 0);
    if (PFLOG.length < 4000) {
      PFLOG.push({
        t: +SIM.t.toFixed(3), s: Math.round(SIM.s), v: Math.round(SIM.v * 3.6),
        g: +SIM.latG.toFixed(2), rl: +SIM.roll.toFixed(4),
        dt: +((PF.dt || 0) * 1000).toFixed(2),
        js: +(PF.tmp[0] + PF.tmp[1] + PF.tmp[2] + PF.tmp[3] + PF.tmp[4]).toFixed(2),
        rd: +ms.toFixed(2),
        tri: info ? info.triangles : 0, dc: info ? info.calls : 0,
      });
    }
    for (let i = 0; i < 6; i++) PF.tmp[i] = 0;
    const nw = performance.now();
    if (nw - pfNext > 2600) {
      pfNext = nw;
      try {
        fetch('http://127.0.0.1:8777/dump', {
          method: 'POST', mode: 'no-cors',
          body: JSON.stringify({ rows: PFLOG.slice(), cur: PF.cur.js.slice(), str: PF.str.js.slice() }),
        });
      } catch (e) { void e; }
    }
    if (++PF.n % 30) return;
    console.log('PROF curve n=' + PF.cur.js.length + ' js=' + pfStat(PF.cur.js) +
      ' rd=' + pfStat(PF.cur.rd) + ' tri=' + pfStat(PF.cur.tri) + ' dc=' + pfStat(PF.cur.cr));
    console.log('PROF line  n=' + PF.str.js.length + ' js=' + pfStat(PF.str.js) +
      ' rd=' + pfStat(PF.str.rd) + ' tri=' + pfStat(PF.str.tri) + ' dc=' + pfStat(PF.str.cr));
    PF.cur.js.length = PF.cur.rd.length = PF.cur.tri.length = PF.cur.cr.length = 0;
    PF.str.js.length = PF.str.rd.length = PF.str.tri.length = PF.str.cr.length = 0;
  }

  /* 联调：?simdump=1 每 2 s 打一行状态，用来验证 AUTO 是否稳定跟线 */
  let simAcc = 0, simN = 0;
  const SIMD = location.search.indexOf('simdump') >= 0;
  function simDump() {
    console.log('SIM t=' + SIM.lapT.toFixed(2) + ' s=' + SIM.s.toFixed(0) +
      ' lat=' + SIM.lat.toFixed(2) + ' tgt=' + latAt(SIM.s).lat.toFixed(2) +
      ' v=' + (SIM.v * 3.6).toFixed(0) +
      ' psi=' + (SIM.psi * 57.3).toFixed(1) + ' k=' + SIM.kEff.toFixed(4) +
      ' off=' + SIM.off.toFixed(2) + ' hit=' + SIM.hitT.toFixed(2) +
      ' gear=' + SIM.gear + ' mode=' + (CTRL.manual ? 'M' : 'A') +
      ' g=' + SIM.latG.toFixed(2) + '/' + SIM.longG.toFixed(2) +
      ' roll=' + (SIM.roll * 57.3).toFixed(1) + ' pitch=' + (SIM.pitch * 57.3).toFixed(1));
  }

  function update(dt, now) {
    if (!active) return;
    let pT = PFON ? performance.now() : 0;
    const fdt = Math.min(dt, 0.05);
    if (PF) PF.dt = dt;
    if (!SIM.paused) {
      accT += fdt * SIM.scale;
      /* 一帧最多补 12 步（0.1 s），掉帧时宁可慢放也不让车瞬移 */
      let n = 0;
      while (accT >= STEP && n < 12) {
        poseSwap();
        updateDrive(STEP);
        accT -= STEP;
        n++;
      }
      if (n === 12) accT = 0;
    }
    pT = pfMark(0, pT);
    /* 渲染位置落在两次物理步之间，alpha = 剩余时间 / 步长 */
    poseLerp(SIM.paused ? 1 : clamp(accT / STEP, 0, 1));
    pT = pfMark(1, pT);
    updateDir(fdt);
    updateCamera(fdt);
    pT = pfMark(2, pT);
    drawSpeedLines(fdt, SIM.v);
    WORLD.render(fdt, SIM);   /* rain / atmosphere / HUD / flash */
    updateFlame(fdt);
    updateSmoke(fdt);
    pT = pfMark(3, pT);
    updateHUD(fdt);
    pT = pfMark(4, pT);
    if (location.search.indexOf('wheeldump') >= 0) {
      const v = new T.Vector3();
      console.log('WY n=' + wheels.length + ' y=' +
        wheels.map(w => w.pivot.getWorldPosition(v).y.toFixed(3)).join(',') +
        ' roll=' + SIM.roll.toFixed(3) + ' latG=' + SIM.latG.toFixed(2) +
        ' tiltY=' + (carTilt ? carTilt.position.y.toFixed(3) : 'na'));
    }

    /* 阳光跟随车辆（阴影贴图跟着车走）。
       目标点量化到阴影视锥的纹素，步长随画质档位走（见 SHADOW_TEXEL）。 */
    const cp = carRoot.position;
    const stx = Math.round(cp.x / SHADOW_TEXEL) * SHADOW_TEXEL;
    const stz = Math.round(cp.z / SHADOW_TEXEL) * SHADOW_TEXEL;
    sun.position.set(stx + SUN_DIR.x * 120, SUN_DIR.y * 120, stz + SUN_DIR.z * 120);
    sunTarget.position.set(stx, 0, stz);
    sunTarget.updateMatrixWorld();

    if (SIMD) {
      simAcc += fdt;
      if (simAcc > 2) { simAcc = 0; simN++; simDump(); }
    }
    /* 灯光闪烁的起终点灯 */
    /* LAB-VISUAL v1: ONE sky writer, centred on the camera. */
    if (sky) sky.position.copy(camera.position);

    /* ---- 声浪 ----
       30 Hz 足够：AudioParam 内部按 128 采样块插值，每帧写是浪费。
       rpm 用 rpmShow（已经过低通），否则换挡那一帧的阶跃会让音高"咔"一下。 */
    if (window.ENGINE_AUDIO && audioOn) {
      audioAcc += fdt;
      if (audioAcc >= 0.033) {
        audioAcc = 0;
        ENGINE_AUDIO.update({
          rpm: SIM.rpmShow,
          thr: SIM.throttle,
          brk: SIM.brake,
          v: SIM.v,
          gear: SIM.gear,
          slip: Math.min(1, SIM.sat * 0.85 + Math.abs(SIM.slip) * 1.1),
          hit: SIM.popT > 0 ? 1 : 0,
          paused: SIM.paused,
          boost: accelBoost,
          engine: SPEC.engine,   /* LAB-AUDIO-ENGINE v1 */
        });
        /* popT 由音频采样来消费，不在这里清：
           原来是在 update() 末尾无条件清，而音频 30 Hz 采样、渲染 60 Hz ——
           popT 只活 16 ms，音频那一拍有一半概率落不到这个窗口里，
           撞墙回火/换挡回火就成了"随机不响"。现在谁消费谁清，
           保证一声不漏、也不重复（同一拍里只 update 一次）。 */
        SIM.popT = 0;
      }
    } else {
      /* 没开声音：立刻丢掉，避免下次开声音补放一声早过期的回火 */
      SIM.popT = 0;
    }
  }

  /* 热切换车型：动力学参数、车轮枢轴、灯光材质、车漆配平全部重来一遍。
     几何由 app 层重建，这里只关心"怎么动"。 */
  function setCar(spec) {
    if (!spec) return;
    SPEC = Object.assign({}, BASE_SPEC, spec);
    BEST_KEY = (SPEC.id === 'ferrari' ? 'f458.lap.v1' : 'lap.' + SPEC.id + '.v1')
      + LAYOUT_SUFFIX;
    loadBest();
    buildProfile();
    wheels = [];
    setupWheels();
    cockpitMeshes = null;
    brakeMats.length = 0; headMats.length = 0; brakeOn = null;
    collectLights();
    if (FLAME) FLAME.mesh.position.z = -(SPEC.len / 2 + 0.06);
    /* 新车带来全新的材质实例，旧的配平缓存直接作废 */
    carMats = null;
    if (active) tuneCarMaterials();
    if (SIM.v > SPEC.topMs) SIM.v = SPEC.topMs;
    /* 换到挡位更少的车时，当前挡位可能越界 → SPEC.gears[gear-1] 变 undefined */
    if (SPEC.gears && SIM.gear > SPEC.gears.length) SIM.gear = SPEC.gears.length;
    if (DOM.tBest) DOM.tBest.textContent = fmtTime(bestLap);
    buildTicks();
    console.log('TRACK car=' + SPEC.id + ' len=' + PATH.len.toFixed(0) + 'm' +
      ' profMax=' + (Math.max.apply(null, Array.from(PATH.vProf)) * 3.6).toFixed(0) + 'km/h');
  }

  api.init = init;
  api.setCar = setCar;
  api.spec = function () { return SPEC; };
  api.enter = enter;
  api.exit = exit;
  api.update = update;
  api.isActive = () => active;
  api.setCam = setCam;
  api.camIndex = () => camMode;
  api.togglePause = togglePause;
  api.dirStart = dirStart;
  api.dirStop = dirStop;
  api.dirToggle = dirToggle;
  api.isDir = () => DIR.on;
  api.resumeAudio = function () {
    if (active && audioOn && window.ENGINE_AUDIO) {
      ENGINE_AUDIO.start();
      ENGINE_AUDIO.setMuted(false);
    }
  };
  api.lapBest = () => bestLap;
  api.clearBest = function () {
    bestLap = 0; bestSplitsLap = [];
    SIM.best = 0; SIM.bestSplits = [];
    try { localStorage.removeItem(BEST_KEY); } catch (e) { void e; }
    if (DOM.tBest) DOM.tBest.textContent = '--:--.--';
  };
  /* 分段探针的 render 段由 app 层回填（render 在那边调用） */
  api.profRender = pfRender;
  api.profOn = PFON;
  /* 自适应降载的第二步：把赛道阴影贴图从 2048 降到 1024（level 0 = 关）。
     改 mapSize 必须同时释放旧的 shadow.map，否则 three 不会重建。 */
  api.setShadow = function (level) {
    if (!sun || !sun.shadow) return;
    if (level <= 0) { sun.castShadow = false; return; }
    sun.castShadow = true;
    /* 恢复时不能越过本机的画质档位：low 档恢复成 2048 会把老核显再打回原形 */
    const sz = level >= 2 ? shadowMap : (QUALITY === 'low' ? 512 : 1024);
    if (sun.shadow.mapSize.x !== sz) {
      sun.shadow.mapSize.set(sz, sz);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  };
  api.onExit = null;
  api.sim = SIM;
  /* 联调：赛车线（手感台架里模拟"玩家沿走线开"时的目标横向偏移） */
  api.line = function (s) { return latAt(s).lat; };
  /* 联调：烟粒子存活数 / 输入层快照（手感台架与回归用） */
  api.smoke = function () {
    if (!SMOKE) return 0;
    let n = 0;
    for (let i = 0; i < SMOKE.arr.length; i++) if (SMOKE.arr[i].life > 0) n++;
    return n;
  };
  /* 联调：烟粒子的世界坐标/透明度（判断"生成了却看不见"是位置还是浓度问题） */
  api.dbgSmoke = function () {
    if (!SMOKE) return 'nosmoke';
    const out = [];
    const v = new T.Vector3();
    for (let i = 0; i < SMOKE.arr.length; i++) {
      const p = SMOKE.arr[i];
      if (p.life <= 0) continue;
      p.m.updateWorldMatrix(true, false);
      p.m.getWorldPosition(v);
      const wx = v.x, wy = v.y, wz = v.z;
      v.project(camera);            /* NDC：|x|,|y|<1 才在画面内 */
      out.push([+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2),
        +p.mat.opacity.toFixed(2), +p.m.scale.x.toFixed(1),
        +wx.toFixed(0), +wz.toFixed(0)]);
      if (out.length >= 6) break;
    }
    return { car: [+carRoot.position.x.toFixed(0), +carRoot.position.z.toFixed(0)],
      cam: [+camera.position.x.toFixed(0), +camera.position.z.toFixed(0)],
      n: out.length, ndc: out };
  };
  api.ctrl = function () { return CTRL; };
  /* 联调：镜头实测位置/朝向（台架截图对不上构图时用来判断是不是机位没跟） */
  api.cam = function () {
    return {
      x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2),
      z: +camera.position.z.toFixed(2), fov: +camera.fov.toFixed(1),
      mode: camMode, init: camInit, dist: +camera.position.distanceTo(carRoot.position).toFixed(2),
    };
  };
  /* 脚本化驾驶：直接喂物理步，不依赖 requestAnimationFrame。
     headless 的虚拟时钟下 rAF 的 dt 完全不可控（一个回调能跳 300 ms，
     被 clamp 后又只剩几帧），那样测出来的"手感"是测量误差不是代码。
     keys = {thr,brk,left,right}，传 null 表示保持当前输入。 */
  api.step = function (n, keys) {
    if (!active) return SIM;
    if (keys) {
      takeManual();
      CTRL.key.thr = keys.thr ? 1 : 0;
      CTRL.key.brk = keys.brk ? 1 : 0;
      CTRL.key.left = keys.left ? 1 : 0;
      CTRL.key.right = keys.right ? 1 : 0;
    }
    const dt = 1 / 120;
    for (let i = 0; i < n; i++) {
      poseSwap(); updateDrive(dt);
      /* 粒子与相机也跟着走，否则台架里车会越跑越远、相机留在原地，
         截出来的图全是一个小点。相机按 60 Hz 更新，和真实帧率一致。 */
      updateFlame(dt); updateSmoke(dt);
      /* 相机读的是 carRoot.position，而它由 poseLerp 写入 —— 必须先把
         插值结果落到车上再算机位，否则整段预跑里相机都按起点位置算，
         车跑出 50 m，机位还在原地（截图里车就成了一个点）。 */
      if (i & 1) { poseLerp(1); updateCamera(dt * 2); }
    }
    poseLerp(1);
    return SIM;
  };
  api.quality = QUALITY;
  api.path = PATH;
  window.TRACK = api;
})();
