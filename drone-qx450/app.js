/* ============================================================
   QX-450 · 四旋翼无人机三维拆解工作台
   Three.js r155 / 全部几何与材质程序化生成 / 无外部资源
   ============================================================ */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const ACCENT = 0x43e2ff;
  const TOTAL_MASS = 1288;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  let W = window.innerWidth, H = window.innerHeight;
  let renderer, scene, camera, clock, raycaster;
  const pointerNDC = new THREE.Vector2();
  const canvas = document.getElementById('c');

  const M = {};                 // 材质库
  const textures = {};          // 纹理库
  const modules = [];           // 已装配模块
  const partsById = new Map();
  const pickables = [];         // 拾取用网格
  const propUnits = [];         // 螺旋桨动画单元

  /* ============================================================
     01 · 模块数据
     ============================================================ */
  const PARTS = [
    {
      id: 'frame', code: '01', name: '碳纤维 X 型机架', en: 'CARBON X FRAME',
      label: '机架', labelOff: [92,-46], mass: 188, tag: 'T700 · 450 mm',
      explode: [0, 0, 0], anchor: [0, 0.07, 0.02],
      specs: [
        ['结构形式', 'X 型四轴 · 一体承力'],
        ['轴距', '450 mm'],
        ['板材', 'T700 碳纤维 · 3K 斜纹'],
        ['底板 / 顶板', '3.2 mm / 2.6 mm'],
        ['机臂', '22 × 18 mm 碳管'],
        ['五金', '7075-T6 铝 · M3 钛螺丝'],
      ],
      note: '中央双层板夹持四根碳管机臂，构成等刚度的 X 型承力回路；板间走线、机臂内藏电机线，前端预留云台挂点。',
    },
    {
      id: 'm1', code: '02', name: '动力单元 · 左前', en: 'POWER UNIT / FRONT-LEFT',
      label: '左前动力', labelOff: [-76,-42], mass: 79, tag: '2812 · 900KV · CW',
      sx: -1, sz: 1, spin: -1, front: true,
      explode: [-0.08, 0.055, 0.08], anchor: [0, 0.022, 0],
      specs: [], note: '左前位于机头左上方，桨叶顺时针旋转，与右后动力单元成对角配对，抵消反扭矩。',
    },
    {
      id: 'm2', code: '03', name: '动力单元 · 右前', en: 'POWER UNIT / FRONT-RIGHT',
      label: '右前动力', labelOff: [76,-42], mass: 79, tag: '2812 · 900KV · CCW',
      sx: 1, sz: 1, spin: 1, front: true,
      explode: [0.08, 0.055, 0.08], anchor: [0, 0.022, 0],
      specs: [], note: '右前位于机头右上方，桨叶逆时针旋转；桨尖与相邻动力单元保持 64 mm 安全间隙。',
    },
    {
      id: 'm3', code: '04', name: '动力单元 · 右后', en: 'POWER UNIT / REAR-RIGHT',
      label: '右后动力', labelOff: [76,40], mass: 79, tag: '2812 · 900KV · CW',
      sx: 1, sz: -1, spin: -1, front: false,
      explode: [0.08, 0.055, -0.08], anchor: [0, 0.022, 0],
      specs: [], note: '右后位于机尾右下方，与左前同向旋转。机臂末端下挂 30 A 电调，缩短三相线长度。',
    },
    {
      id: 'm4', code: '05', name: '动力单元 · 左后', en: 'POWER UNIT / REAR-LEFT',
      label: '左后动力', labelOff: [-76,40], mass: 79, tag: '2812 · 900KV · CCW',
      sx: -1, sz: -1, spin: 1, front: false,
      explode: [-0.08, 0.055, -0.08], anchor: [0, 0.022, 0],
      specs: [], note: '左后位于机尾左下方，与右前同向旋转。四轴按对角同向原则配置，实现航向稳定。',
    },
    {
      id: 'battery', code: '06', name: '智能电池组', en: 'LI-PO BATTERY PACK',
      label: '电池组', labelOff: [-108,42], mass: 520, tag: '4S · 5000 mAh · 100C',
      offset: [0, -0.026, 0],
      explode: [0, -0.14, 0.02], anchor: [0, -0.012, 0.02],
      specs: [
        ['化学体系', '锂聚合物 · 4S1P'],
        ['容量 / 电压', '5000 mAh / 14.8 V'],
        ['能量', '74.0 Wh'],
        ['持续放电', '100C · 500 A'],
        ['接口', 'XT60 + JST-XH 5P'],
        ['尺寸 / 质量', '105 × 58 × 30 mm'],
      ],
      note: '电池吊装在底板下方的承载托盘中，重心低于桨盘约 40 mm；双绑带与托盘形成刚性约束，减小横滚转动惯量。',
    },
    {
      id: 'stack', code: '07', name: '飞控与电调堆栈', en: 'FLIGHT CONTROLLER STACK',
      label: '飞控堆栈', labelOff: [104,2], mass: 62, tag: 'F7 · 45A 4-in-1',
      explode: [0, 0.11, 0.02], anchor: [0, 0.046, 0.048],
      specs: [
        ['主控', 'STM32F722 · 216 MHz'],
        ['陀螺仪', 'ICM-42688-P'],
        ['固件', 'ArduPilot / PX4'],
        ['电调', '4-in-1 · 45 A BLHeli_32'],
        ['供电', '5 V / 3 A BEC'],
        ['安装孔位', '30.5 × 30.5 mm'],
      ],
      note: '飞控与四合一电调以 30.5 mm 标准孔位叠层安装，四角减振柱隔离机体高频振动；USB-C 朝后便于地面调参。',
    },
    {
      id: 'gimbal', code: '08', name: '三轴增稳云台相机', en: '3-AXIS GIMBAL CAMERA',
      label: '云台相机', labelOff: [-96,-8], mass: 118, tag: '4K60 · 1/1.7"',
      explode: [0, -0.03, 0.16], anchor: [0, -0.035, 0.03],
      specs: [
        ['传感器', '1/1.7" CMOS · 64 MP'],
        ['视频', '4K 60 fps / 1080p 120'],
        ['增稳', '三轴机械云台'],
        ['稳定精度', '±0.01°'],
        ['俯仰范围', '−120° ~ +30°'],
        ['等效焦距', '24 mm · f/2.8'],
      ],
      note: '三轴云台经前置挂架悬于机鼻下方，俯仰轴独立配平；起落架为相机留出 36 mm 离地间隙。',
    },
    {
      id: 'gear', code: '09', name: '碳管起落架', en: 'CARBON LANDING GEAR',
      label: '起落架', labelOff: [90,48], mass: 46, tag: 'Ø12 · 118 mm',
      explode: [0, -0.19, -0.015], anchor: [0.06, -0.09, 0.02],
      specs: [
        ['材质', '碳纤维管 + TPU'],
        ['离地高度', '118 mm'],
        ['管径', 'Ø12 mm'],
        ['减振', '硅胶垫 · 4 点'],
        ['快拆', 'M3 手拧螺丝'],
        ['质量', '46 g'],
      ],
      note: '一体式碳管脚架从底板四点锁付，落地时由硅胶垫吸收冲击，同时抬高云台离地间隙，避免镜头触地。',
    },
    {
      id: 'nav', code: '10', name: '导航与图传天线', en: 'GNSS & ANTENNA ARRAY',
      label: '导航天线', labelOff: [78,-30], mass: 38, tag: 'GNSS · 5.8G ×2',
      explode: [0, 0.16, -0.04], anchor: [0, 0.12, -0.11],
      specs: [
        ['定位', 'GPS + GLONASS + BDS'],
        ['罗盘', 'IST8310 三轴'],
        ['图传天线', '5.8 GHz 全向 ×2'],
        ['增益', '2.5 dBi'],
        ['安装', 'Ø7 mm 碳杆'],
        ['抗风', '6 级 · 10.8–13.8 m/s'],
      ],
      note: 'GNSS 蘑菇头架高至桨盘以上，避开机身遮挡与电机磁干扰；双 5.8G 天线呈 V 形后掠，改善航向覆盖。',
    },
  ];

  // 四个动力单元共用参数模板
  PARTS.filter(function (p) { return p.sx !== undefined; }).forEach(function (p) {
    const rotor = p.tag.split(' · ').pop();
    const posName = (p.front ? '前' : '后') + (p.sx < 0 ? '左' : '右');
    p.specs = [
      ['电机型号', '2812 外转子无刷'],
      ['KV 值', '900 KV'],
      ['定子尺寸', 'Ø28 × 12 mm'],
      ['桨叶', '10 × 4.5 双叶'],
      ['单轴最大拉力', '1.42 kg'],
      ['电调', '30 A · BLHeli_S'],
      ['安装位置', posName + ' · ' + rotor],
    ];
  });

  /* ============================================================
     02 · 程序化纹理
     ============================================================ */
  function carbonCanvas() {
    const S = 512, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    x.fillStyle = '#0a0c10';
    x.fillRect(0, 0, S, S);
    const cell = 32;
    for (let i = 0; i < S / cell; i++) {
      for (let j = 0; j < S / cell; j++) {
        const phase = ((i + j) % 4) < 2;
        const g = x.createLinearGradient(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell);
        if (phase) {
          g.addColorStop(0, '#39404b'); g.addColorStop(.5, '#232830'); g.addColorStop(1, '#3d4550');
        } else {
          g.addColorStop(0, '#1c2027'); g.addColorStop(.5, '#2a303a'); g.addColorStop(1, '#161a20');
        }
        x.fillStyle = g;
        x.fillRect(i * cell, j * cell, cell, cell);
        x.globalAlpha = .16;
        x.strokeStyle = phase ? '#5d6875' : '#3a434e';
        x.lineWidth = 2;
        for (let k = 1; k < 6; k++) {
          x.beginPath();
          if (phase) {
            x.moveTo(i * cell, j * cell + k * cell / 6);
            x.lineTo(i * cell + cell, j * cell + k * cell / 6);
          } else {
            x.moveTo(i * cell + k * cell / 6, j * cell);
            x.lineTo(i * cell + k * cell / 6, j * cell + cell);
          }
          x.stroke();
        }
        x.globalAlpha = 1;
      }
    }
    const rg = x.createRadialGradient(S * .34, S * .28, 0, S * .5, S * .5, S * .8);
    rg.addColorStop(0, 'rgba(130,165,195,.12)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg;
    x.fillRect(0, 0, S, S);
    return cc;
  }

  function pcbCanvas() {
    const S = 256, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    x.fillStyle = '#143a2e';
    x.fillRect(0, 0, S, S);
    x.strokeStyle = 'rgba(90,190,150,.4)';
    x.lineWidth = 1.4;
    for (let i = 0; i < 46; i++) {
      let px = rnd() * S, py = rnd() * S;
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 3; k++) {
        px += (rnd() - .5) * 90; py += (rnd() - .5) * 90;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const px = 14 + rnd() * (S - 28), py = 14 + rnd() * (S - 28);
      x.strokeStyle = 'rgba(215,180,95,.5)';
      x.lineWidth = 2;
      x.strokeRect(px, py, 10 + rnd() * 12, 4 + rnd() * 4);
    }
    x.fillStyle = 'rgba(190,215,205,.16)';
    for (let i = 0; i < 90; i++) x.fillRect(rnd() * S, rnd() * S, 1.6, 1.6);
    return cc;
  }

  function batteryTopCanvas() {
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 512;
    const x = cc.getContext('2d');
    x.fillStyle = '#14181e'; x.fillRect(0, 0, 256, 512);
    const g = x.createLinearGradient(0, 0, 256, 512);
    g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(.5, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 512);
    x.fillStyle = '#ff6a2a'; x.fillRect(0, 0, 256, 10);
    x.fillStyle = '#ff6a2a'; x.fillRect(0, 494, 256, 18);
    x.save(); x.translate(128, 256); x.rotate(-Math.PI / 2);
    x.textAlign = 'center';
    x.fillStyle = '#e9f4fa';
    x.font = '600 54px "Segoe UI", Arial, sans-serif';
    x.fillText('AEROPACK', 0, -34);
    x.fillStyle = '#ff8a3d';
    x.font = '700 86px "Segoe UI", Arial, sans-serif';
    x.fillText('5000', 0, 62);
    x.fillStyle = '#9fb6c6';
    x.font = '500 30px "Segoe UI", Arial, sans-serif';
    x.fillText('4S  ·  14.8V  ·  100C', 0, 112);
    x.fillStyle = 'rgba(160,190,205,.5)';
    x.font = '400 18px Consolas, monospace';
    x.fillText('74.0 Wh   /   Li-Po', 0, 156);
    x.restore();
    for (let i = 0; i < 4; i++) {
      x.fillStyle = i < 3 ? '#5cf0b0' : 'rgba(255,255,255,.15)';
      x.fillRect(38 + i * 18, 458, 10, 10);
    }
    x.fillStyle = 'rgba(255,255,255,.18)';
    x.font = '400 11px Consolas, monospace';
    x.fillText('SN  QX45-0620-0417', 20, 484);
    return cc;
  }

  function batterySideCanvas() {
    const cc = document.createElement('canvas');
    cc.width = 512; cc.height = 256;
    const x = cc.getContext('2d');
    x.fillStyle = '#12161c'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = 'rgba(255,106,42,.92)';
    x.beginPath();
    x.moveTo(0, 0); x.lineTo(210, 0); x.lineTo(150, 256); x.lineTo(0, 256); x.closePath(); x.fill();
    x.fillStyle = '#0d1116';
    x.font = '700 40px "Segoe UI", Arial, sans-serif';
    x.fillText('5000', 24, 96);
    x.font = '500 18px "Segoe UI", Arial, sans-serif';
    x.fillText('mAh', 24, 124);
    x.fillStyle = '#dbe9f2';
    x.font = '600 34px "Segoe UI", Arial, sans-serif';
    x.fillText('AEROPACK', 232, 92);
    x.fillStyle = '#8ba3b4';
    x.font = '400 19px Consolas, monospace';
    x.fillText('4S · 14.8V · 100C', 232, 128);
    x.fillText('74.0 Wh', 232, 158);
    x.strokeStyle = 'rgba(220,235,245,.25)';
    x.lineWidth = 2;
    x.strokeRect(232, 186, 176, 42);
    x.fillStyle = '#dbe9f2';
    x.font = '600 20px Consolas, monospace';
    x.fillText('WARNING  Li-Po', 244, 214);
    return cc;
  }

  function wrapCanvas() {
    const S = 256, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    x.fillStyle = '#2b3038'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 3) {
      x.fillStyle = 'rgba(255,255,255,' + (0.012 + (i % 9) * 0.003).toFixed(3) + ')';
      x.fillRect(0, i, S, 1.5);
    }
    x.fillStyle = 'rgba(0,0,0,.25)';
    x.fillRect(0, 0, S, 14);
    x.fillRect(0, S - 14, S, 14);
    x.strokeStyle = 'rgba(255,255,255,.05)';
    x.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      x.beginPath();
      x.moveTo(i * 36, 0); x.lineTo(i * 36 + 20, S);
      x.stroke();
    }
    return cc;
  }

  function badgeCanvas() {    const cc = document.createElement('canvas');
    cc.width = 512; cc.height = 256;
    const x = cc.getContext('2d');
    x.clearRect(0, 0, 512, 256);
    x.fillStyle = 'rgba(67,226,255,.9)';
    x.fillRect(24, 96, 4, 64);
    x.fillStyle = '#eaf8ff';
    x.font = '600 84px "Segoe UI", Arial, sans-serif';
    x.fillText('QX-450', 44, 148);
    x.fillStyle = 'rgba(190,220,235,.62)';
    x.font = '400 26px Consolas, monospace';
    x.fillText('CARBON AIRFRAME', 46, 194);
    x.fillStyle = 'rgba(67,226,255,.55)';
    x.fillRect(24, 214, 200, 2);
    return cc;
  }

  function glowCanvas() {
    const S = 128, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(.25, 'rgba(255,255,255,.55)');
    g.addColorStop(.6, 'rgba(255,255,255,.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    return cc;
  }

  function discCanvas() {
    const S = 512, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    x.clearRect(0, 0, S, S);
    const c = S / 2;
    for (let i = 0; i < 26; i++) {
      const a0 = rnd() * TAU, a1 = a0 + .5 + rnd() * 1.5;
      const r0 = 34 + rnd() * 120, r1 = r0 + 30 + rnd() * 150;
      const g = x.createLinearGradient(c + Math.cos(a0) * r0, c + Math.sin(a0) * r0,
        c + Math.cos(a1) * r1, c + Math.sin(a1) * r1);
      g.addColorStop(0, 'rgba(190,220,240,0)');
      g.addColorStop(.5, 'rgba(205,232,248,' + (.05 + rnd() * .1).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(190,220,240,0)');
      x.strokeStyle = g;
      x.lineWidth = 4 + rnd() * 12;
      x.beginPath(); x.arc(c, c, (r0 + r1) / 2, a0, a1); x.stroke();
    }
    const rg = x.createRadialGradient(c, c, 0, c, c, c);
    rg.addColorStop(0, 'rgba(180,210,230,.05)');
    rg.addColorStop(.55, 'rgba(180,210,230,.03)');
    rg.addColorStop(.92, 'rgba(180,210,230,.10)');
    rg.addColorStop(1, 'rgba(180,210,230,0)');
    x.fillStyle = rg; x.fillRect(0, 0, S, S);
    return cc;
  }

  function contactCanvas() {
    const S = 256, cc = document.createElement('canvas');
    cc.width = cc.height = S;
    const x = cc.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(0,0,0,.8)');
    g.addColorStop(.4, 'rgba(0,0,0,.42)');
    g.addColorStop(.75, 'rgba(0,0,0,.1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    return cc;
  }

  let rndSeed = 20261026;
  function rnd() {
    rndSeed = (rndSeed * 1664525 + 1013904223) % 4294967296;
    return rndSeed / 4294967296;
  }

  function tex(canvasEl, rx, ry, srgb) {
    const t = new THREE.CanvasTexture(canvasEl);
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
    const carbon = carbonCanvas();
    const tPlate = tex(carbon, 9, 9);
    const tPlateBump = tex(carbon, 9, 9, false);
    const tTube = tex(carbon, 2, 6);
    const tSmall = tex(carbon, 3, 3);

    const pcb = tex(pcbCanvas(), 1, 1);
    const bTop = tex(batteryTopCanvas(), 1, 1);
    const bSide = tex(batterySideCanvas(), 1, 1);
    const badge = tex(badgeCanvas(), 1, 1);
    badge.wrapS = badge.wrapT = THREE.ClampToEdgeWrapping;
    bTop.wrapS = bTop.wrapT = THREE.ClampToEdgeWrapping;
    bSide.wrapS = bSide.wrapT = THREE.ClampToEdgeWrapping;
    textures.glow = tex(glowCanvas(), 1, 1);
    textures.disc = tex(discCanvas(), 1, 1);
    textures.contact = tex(contactCanvas(), 1, 1);

    M.carbon = new THREE.MeshPhysicalMaterial({
      map: tPlate, bumpMap: tPlateBump, bumpScale: 0.0022, color: 0xffffff,
      roughness: 0.48, metalness: 0.18, clearcoat: 0.55, clearcoatRoughness: 0.3,
      envMapIntensity: 1.25,
    });
    M.carbonTube = new THREE.MeshPhysicalMaterial({
      map: tTube, bumpMap: tTube, bumpScale: 0.0018, roughness: 0.5, metalness: 0.16,
      clearcoat: 0.5, clearcoatRoughness: 0.35, envMapIntensity: 1.15,
    });
    M.carbonSmall = new THREE.MeshPhysicalMaterial({
      map: tSmall, roughness: 0.5, metalness: 0.16, clearcoat: 0.45, clearcoatRoughness: 0.4,
    });

    M.shell = new THREE.MeshPhysicalMaterial({
      color: 0x171d25, roughness: 0.4, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.22,
      envMapIntensity: 1.35,
    });
    M.alu = new THREE.MeshStandardMaterial({ color: 0xc2c8d0, roughness: 0.3, metalness: 1, envMapIntensity: 1.35 });
    M.aluDark = new THREE.MeshStandardMaterial({ color: 0x6d7681, roughness: 0.38, metalness: 0.95 });
    M.darkAlu = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.34, metalness: 0.92 });
    M.gunmetal = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.32, metalness: 0.95, envMapIntensity: 1.2 });
    M.motorDark = new THREE.MeshStandardMaterial({ color: 0x1b1f25, roughness: 0.5, metalness: 0.7 });
    M.screw = new THREE.MeshStandardMaterial({ color: 0x8d97a3, roughness: 0.28, metalness: 1 });
    M.screwDark = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.6, metalness: 0.4 });

    M.plastic = new THREE.MeshStandardMaterial({ color: 0x171b21, roughness: 0.62, metalness: 0.12 });
    M.camBody = new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 0.55, metalness: 0.25 });
    M.prop = new THREE.MeshPhysicalMaterial({ color: 0xa2a9b3, roughness: 0.44, metalness: 0.06, clearcoat: 0.45, clearcoatRoughness: 0.32 });
    M.propTip = new THREE.MeshPhysicalMaterial({ color: 0xff6a1a, roughness: 0.4, metalness: 0.1, clearcoat: 0.6 });
    M.orange = new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.45, metalness: 0.1 });
    M.rubber = new THREE.MeshStandardMaterial({ color: 0x0a0c0f, roughness: 0.95, metalness: 0 });
    M.strap = new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.85, metalness: 0.05 });
    M.gold = new THREE.MeshStandardMaterial({ color: 0xd9b25f, roughness: 0.28, metalness: 1 });
    M.pcb = new THREE.MeshStandardMaterial({ map: pcb, roughness: 0.55, metalness: 0.3 });
    M.chip = new THREE.MeshStandardMaterial({ color: 0x0d1014, roughness: 0.5, metalness: 0.2 });
    M.glass = new THREE.MeshPhysicalMaterial({
      color: 0x081622, roughness: 0.05, metalness: 0.55, clearcoat: 1,
      clearcoatRoughness: 0.02, envMapIntensity: 2.4,
    });
    M.batt = new THREE.MeshPhysicalMaterial({
      map: tex(wrapCanvas(), 3, 3), roughness: 0.5, metalness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.35,
    });
    M.battTop = new THREE.MeshStandardMaterial({ map: bTop, roughness: 0.55, metalness: 0.1 });
    M.battSide = new THREE.MeshStandardMaterial({ map: bSide, roughness: 0.55, metalness: 0.1 });
    M.badge = new THREE.MeshBasicMaterial({ map: badge, transparent: true, depthWrite: false, toneMapped: true });

    M.strip = new THREE.MeshStandardMaterial({
      color: 0x0a1a20, emissive: 0x43e2ff, emissiveIntensity: 1.5, roughness: 0.3, metalness: 0.2,
    });
    M.lensRing = new THREE.MeshStandardMaterial({ color: 0x0b1219, emissive: 0x43e2ff, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.6 });
    M.gnss = new THREE.MeshPhysicalMaterial({ color: 0xb9c4ce, roughness: 0.42, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.25 });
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
    const bt = Math.min(r * 0.55, h * 0.22, 0.0035);
    const shape = roundedRect(w, d, r);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: h - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt,
      bevelSegments: 3, curveSegments: 10, steps: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bt - h / 2, 0);
    return geo;
  }

  function tubeBetween(parent, a, b, r, mat, seg, squash) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(r, r, len, seg || 18, 1, false);
    geo.rotateZ(-Math.PI / 2);
    if (squash && squash !== 1) geo.scale(1, squash, 1);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
    parent.add(m);
    return m;
  }

  function screwAt(parent, x, y, z, r, mat) {
    put(parent, cyl(r, r, 0.0016, 12), mat || M.screw, [x, y, z]);
    put(parent, cyl(r * 0.52, r * 0.52, 0.0008, 6), M.screwDark, [x, y + 0.0011, z]);
  }

  /* 截面放样：sections = [[Vector3,...], ...] 同点数 */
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
    const addCap = (si, flip) => {
      const base = pos.length / 3;
      const ring = sections[si];
      const c = new THREE.Vector3();
      ring.forEach(p => c.add(p));
      c.multiplyScalar(1 / ring.length);
      pos.push(c.x, c.y, c.z); uvs.push(.5, .5);
      for (let j = 0; j < ring.length; j++) {
        pos.push(ring[j].x, ring[j].y, ring[j].z);
        uvs.push(j / (ring.length - 1), flip ? 0 : 1);
      }
      for (let j = 0; j < ring.length - 1; j++) {
        const a = base, b = base + 1 + j, d = base + 2 + j;
        if (flip) idx.push(a, d, b); else idx.push(a, b, d);
      }
    };
    if (capStart) addCap(0, false);
    if (capEnd) addCap(sections.length - 1, true);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* 超椭圆机身壳体 */
  function shellGeo(SH, seg) {
    const pos = [], uvs = [], idx = [];
    const N = seg || 56;
    for (let i = 0; i < SH.length; i++) {
      const s = SH[i], e = s.e || 2.7;
      for (let j = 0; j <= N; j++) {
        const a = j / N * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const px = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / e) * s.w;
        const py = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / e) * s.h;
        pos.push(px, s.y + py, s.z);
        uvs.push(j / N * 2, i / (SH.length - 1) * 3);
      }
    }
    for (let i = 0; i < SH.length - 1; i++) {
      for (let j = 0; j < N; j++) {
        const a = i * (N + 1) + j, b = a + 1, c = (i + 1) * (N + 1) + j, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    [[0, -1], [SH.length - 1, 1]].forEach(([si, sign]) => {
      const s = SH[si];
      const base = pos.length / 3;
      pos.push(0, s.y, s.z); uvs.push(.5, sign > 0 ? 3 : 0);
      const ringStart = si * (N + 1);
      for (let j = 0; j <= N; j++) {
        const src = (ringStart + j) * 3;
        pos.push(pos[src], pos[src + 1], pos[src + 2]);
        uvs.push(j / N * 2, sign > 0 ? 3 : 0);
      }
      for (let j = 0; j < N; j++) {
        const a = base, b = base + 1 + j, c = base + 2 + j;
        if (sign > 0) idx.push(a, b, c); else idx.push(a, c, b);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* 桨叶：沿半径放样，带弦长/扭转/厚度/后掠变化 */
  function bladeGeo(spin, stations, capStart, capEnd) {
    const N = 22;
    const secs = [];
    for (const st of stations) {
      const pts = [];
      const tw = st.tw * spin;
      for (let k = 0; k <= N; k++) {
        const a = k / N * TAU;
        const cx = Math.cos(a) * st.c / 2;
        const cy = Math.sin(a) * st.t / 2;
        const y = cx * Math.sin(tw) + cy * Math.cos(tw);
        const z = st.sw * spin + cx * Math.cos(tw) - cy * Math.sin(tw);
        pts.push(new THREE.Vector3(st.r, y, z));
      }
      secs.push(pts);
    }
    return loft(secs, capStart !== false, capEnd !== false);
  }

  /* ============================================================
     05 · 机架
     ============================================================ */
  const SHELL = [
    { z: -0.132, w: 0.014, h: 0.005, y: 0.045, e: 2.2 },
    { z: -0.118, w: 0.034, h: 0.017, y: 0.047, e: 2.6 },
    { z: -0.092, w: 0.048, h: 0.026, y: 0.050, e: 3.0 },
    { z: -0.050, w: 0.055, h: 0.030, y: 0.052, e: 3.2 },
    { z: -0.012, w: 0.055, h: 0.030, y: 0.052, e: 3.2 },
    { z: 0.008, w: 0.048, h: 0.025, y: 0.050, e: 3.0 },
    { z: 0.020, w: 0.032, h: 0.016, y: 0.046, e: 2.6 },
    { z: 0.028, w: 0.012, h: 0.005, y: 0.042, e: 2.2 },
  ];

  /* 圆角平板 */
  function flatPlateGeo(w, d, r, thick) {
    const bt = thick * 0.22;
    const geo = new THREE.ExtrudeGeometry(roundedRect(w, d, r), {
      depth: thick - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt,
      bevelSegments: 2, curveSegments: 14, steps: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, bt - thick / 2, 0);
    return geo;
  }

  /* 扁平碳臂：沿 X 轴放样 */
  function flatArmGeo(stations, seg) {
    const N = seg || 26;
    const secs = [];
    for (const s of stations) {
      const pts = [];
      for (let k = 0; k <= N; k++) {
        const a = k / N * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const py = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / 5) * s.t / 2;
        const pz = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / 5) * s.w / 2;
        pts.push(new THREE.Vector3(s.x, py, pz));
      }
      secs.push(pts);
    }
    return loft(secs, true, true);
  }

  function buildFrame() {
    const g = new THREE.Group();

    // 四根扁平碳臂
    const armStations = [
      { x: 0.018, w: 0.034, t: 0.0056 },
      { x: 0.05, w: 0.031, t: 0.0053 },
      { x: 0.09, w: 0.028, t: 0.0049 },
      { x: 0.125, w: 0.025, t: 0.0046 },
      { x: 0.152, w: 0.024, t: 0.0043 },
      { x: 0.167, w: 0.022, t: 0.0041 },
    ];
    const armGeo = flatArmGeo(armStations);
    [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([sx, sz]) => {
      const arm = new THREE.Mesh(armGeo, M.carbon);
      arm.position.y = -0.0034;
      arm.rotation.y = Math.atan2(-sz, sx);
      arm.castShadow = true;
      arm.receiveShadow = true;
      g.add(arm);

      // 机臂安装点：铝压块 + 螺栓
      const dir = new THREE.Vector3(sx, 0, sz).normalize();
      const d = new THREE.Vector3();
      d.copy(dir).multiplyScalar(0.086);
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.0075, 0.034), M.darkAlu);
      clamp.position.set(d.x, 0.0018, d.z);
      clamp.rotation.y = Math.atan2(-sz, sx);
      g.add(clamp);
      put(g, new THREE.BoxGeometry(0.026, 0.0012, 0.028), M.alu, [d.x, 0.0058, d.z], [0, Math.atan2(-sz, sx), 0]);
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.0095);
      screwAt(g, d.x + perp.x, 0.0064, d.z + perp.z, 0.0024, M.screw);
      screwAt(g, d.x - perp.x, 0.0064, d.z - perp.z, 0.0024, M.screw);
    });

    // 中央承载板
    const plate = put(g, flatPlateGeo(0.108, 0.108, 0.021, 0.0036), M.carbon, [0, 0, 0]);
    plate.castShadow = true;
    plate.receiveShadow = true;

    // 中心机加工环
    put(g, cyl(0.026, 0.028, 0.004, 36), M.darkAlu, [0, 0.0035, 0]);
    put(g, cyl(0.022, 0.022, 0.0012, 36), M.aluDark, [0, 0.0058, 0]);
    put(g, new THREE.TorusGeometry(0.0245, 0.0008, 6, 40), M.alu, [0, 0.0056, 0], [Math.PI / 2, 0, 0]);

    // 顶板
    const top = put(g, flatPlateGeo(0.092, 0.092, 0.016, 0.0026), M.carbon, [0, 0.028, 0]);
    top.receiveShadow = true;

    // 板间支柱
    [[0.037, 0.037], [-0.037, 0.037], [0.037, -0.037], [-0.037, -0.037]].forEach(([x, z]) => {
      put(g, cyl(0.0052, 0.0052, 0.026, 16), M.aluDark, [x, 0.0148, z]);
      put(g, cyl(0.007, 0.007, 0.0014, 16), M.darkAlu, [x, 0.0276, z]);
    });

    // 机身壳
    const body = put(g, shellGeo(SHELL), M.shell, [0, 0, 0]);
    body.castShadow = true;
    body.receiveShadow = true;

    // 侧向灯带
    [1, -1].forEach(sx => {
      const pts = SHELL.slice(1, 7).map(s => new THREE.Vector3(sx * (s.w * 1.008), s.y + 0.006, s.z));
      const curve = new THREE.CatmullRomCurve3(pts);
      put(g, new THREE.TubeGeometry(curve, 40, 0.0015, 6, false), M.strip);
    });

    // 顶盖铭牌
    put(g, flatPlateGeo(0.062, 0.031, 0.007, 0.0022), M.aluDark, [0, 0.0834, -0.028]);
    put(g, new THREE.PlaneGeometry(0.056, 0.026), M.badge, [0, 0.0852, -0.028], [-Math.PI / 2 + 0.05, 0, 0]);

    // 尾部散热格栅
    for (let i = 0; i < 5; i++) {
      put(g, new THREE.BoxGeometry(0.0035, 0.0012, 0.026), M.motorDark,
        [-0.016 + i * 0.008, 0.0818, -0.098], [0.18, 0, 0]);
    }

    // 顶盖分模线
    [-0.022, 0.022].forEach(x => {
      const pts = SHELL.map(s => new THREE.Vector3(x, s.y + s.h * 0.985, s.z));
      put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.0009, 5, false), M.chip);
    });
    // 侧面散热口
    [1, -1].forEach(sx => {
      [-0.078, -0.066, -0.054].forEach(z => {
        put(g, new THREE.BoxGeometry(0.0016, 0.0045, 0.0085), M.chip, [sx * 0.0545, 0.0555, z]);
      });
    });

    // 电池托盘
    put(g, flatPlateGeo(0.086, 0.114, 0.012, 0.0038), M.carbonSmall, [0, -0.008, 0]);
    [[0.034, 0.047], [-0.034, 0.047], [0.034, -0.047], [-0.034, -0.047]].forEach(([x, z]) => {
      put(g, cyl(0.0038, 0.0038, 0.005, 12), M.aluDark, [x, -0.0048, z]);
    });

    // 底部 / 顶板螺丝
    [[0.046, 0.018], [-0.046, 0.018], [0.046, -0.018], [-0.046, -0.018]].forEach(([x, z]) => {
      screwAt(g, x, -0.0019, z, 0.003, M.screw);
    });
    [[0.036, 0.036], [-0.036, 0.036], [0.036, -0.036], [-0.036, -0.036]].forEach(([x, z]) => {
      screwAt(g, x, 0.0293, z, 0.0026, M.screw);
    });

    return g;
  }

  /* ============================================================
     06 · 动力单元
     ============================================================ */
  const MOTOR_STATIONS = [
    { r: 0.0125, c: 0.021, t: 0.0052, tw: 0.42, sw: 0.000 },
    { r: 0.028, c: 0.0245, t: 0.0049, tw: 0.36, sw: 0.0015 },
    { r: 0.048, c: 0.0265, t: 0.0045, tw: 0.29, sw: 0.003 },
    { r: 0.072, c: 0.0255, t: 0.0039, tw: 0.22, sw: 0.0045 },
    { r: 0.096, c: 0.0215, t: 0.0031, tw: 0.16, sw: 0.006 },
    { r: 0.113, c: 0.0165, t: 0.0025, tw: 0.12, sw: 0.0072 },
  ];
  const MOTOR_TIP = [
    { r: 0.113, c: 0.0165, t: 0.0025, tw: 0.12, sw: 0.0072 },
    { r: 0.1225, c: 0.0115, t: 0.0019, tw: 0.095, sw: 0.0082 },
    { r: 0.127, c: 0.0048, t: 0.0011, tw: 0.07, sw: 0.0088 },
  ];

  function buildProp(spin) {
    const g = new THREE.Group();
    const hub = put(g, cyl(0.0118, 0.0128, 0.0054, 24), M.plastic, [0, 0, 0]);
    hub.castShadow = true;
    put(g, cyl(0.0092, 0.0118, 0.0024, 24), M.prop, [0, 0.0036, 0]);
    put(g, new THREE.TorusGeometry(0.009, 0.0007, 6, 24), M.orange, [0, 0.0048, 0], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.0058, 0.0075, 0.0055, 16), M.aluDark, [0, 0.009, 0]);
    put(g, cyl(0.003, 0.004, 0.0035, 12), M.darkAlu, [0, 0.0132, 0]);

    for (let k = 0; k < 2; k++) {
      const rot = new THREE.Group();
      rot.rotation.y = k * Math.PI;
      const blade = new THREE.Mesh(bladeGeo(spin, MOTOR_STATIONS, true, false), M.prop);
      blade.position.y = 0.0016;
      blade.castShadow = true;
      rot.add(blade);
      const tip = new THREE.Mesh(bladeGeo(spin, MOTOR_TIP, false, true), M.propTip);
      tip.position.y = 0.0016;
      rot.add(tip);
      g.add(rot);
    }
    return g;
  }

  function buildPowerUnit(p) {
    const g = new THREE.Group();

    // 电机固定座
    const mount = put(g, cyl(0.0195, 0.0195, 0.0062, 28), M.alu, [0, -0.0004, 0]);
    mount.castShadow = true;
    put(g, cyl(0.0168, 0.0168, 0.0012, 28), M.darkAlu, [0, 0.0032, 0]);
    [[0.012, 0.012], [-0.012, 0.012], [0.012, -0.012], [-0.012, -0.012]].forEach(([x, z]) => {
      screwAt(g, x, 0.0036, z, 0.0024, M.screw);
    });

    // 定子座
    put(g, cyl(0.0148, 0.0158, 0.0048, 32), M.motorDark, [0, 0.0062, 0]);

    // 外转子壳（车削）
    const bellPts = [
      [0.0062, 0], [0.0142, 0], [0.0157, 0.0013], [0.016, 0.003],
      [0.016, 0.0122], [0.0156, 0.0135], [0.0142, 0.0144], [0.0106, 0.0149], [0.0064, 0.0149],
    ].map(v => new THREE.Vector2(v[0], v[1]));
    const bell = put(g, new THREE.LatheGeometry(bellPts, 48), M.gunmetal, [0, 0.0086, 0]);
    bell.castShadow = true;
    put(g, new THREE.TorusGeometry(0.0158, 0.0006, 6, 40), M.alu, [0, 0.0118, 0], [Math.PI / 2, 0, 0]);
    put(g, new THREE.TorusGeometry(0.0154, 0.0005, 6, 40), M.darkAlu, [0, 0.0206, 0], [Math.PI / 2, 0, 0]);
    // 顶部散热槽
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      put(g, new THREE.BoxGeometry(0.0032, 0.0009, 0.0075), M.motorDark,
        [Math.cos(a) * 0.0108, 0.0236, Math.sin(a) * 0.0108], [0, -a, 0]);
    }

    // 轴与桨夹
    put(g, cyl(0.0032, 0.0032, 0.011, 16), M.alu, [0, 0.0245, 0]);

    // LED 环
    const ledColor = p.front ? 0xd8f7ff : 0xff2f24;
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x0a0d10, emissive: ledColor, emissiveIntensity: 2.4, roughness: 0.4, metalness: 0.2,
    });
    put(g, new THREE.TorusGeometry(0.0173, 0.0012, 8, 44), ledMat, [0, 0.0048, 0], [Math.PI / 2, 0, 0]);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: textures.glow, color: ledColor, transparent: true, opacity: 0.32,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(0.055, 0.055, 1);
    glow.position.set(0, 0.004, 0);
    glow.userData.noPick = true;
    g.add(glow);

    // 螺旋桨
    const prop = buildProp(p.spin);
    prop.position.y = 0.0254;
    g.add(prop);

    // 桨盘模糊
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.1285, 64),
      new THREE.MeshBasicMaterial({
        map: textures.disc, color: 0xbfe0f2, transparent: true, opacity: 0,
        depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.0026;
    disc.renderOrder = 2;
    disc.userData.noPick = true;
    prop.add(disc);

    // 电调（机臂下方）
    const esc = new THREE.Group();
    const board = put(esc, new THREE.BoxGeometry(0.046, 0.0034, 0.019), M.pcb, [0, 0, 0]);
    board.castShadow = true;
    put(esc, new THREE.BoxGeometry(0.009, 0.0026, 0.007), M.chip, [0.006, 0.003, 0]);
    put(esc, new THREE.BoxGeometry(0.007, 0.0026, 0.005), M.chip, [-0.008, 0.003, 0.002]);
    put(esc, cyl(0.0034, 0.0034, 0.0085, 12), M.darkAlu, [0.016, -0.0035, 0.004], [0, 0, Math.PI / 2]);
    put(esc, cyl(0.0034, 0.0034, 0.0085, 12), M.darkAlu, [0.001, -0.0035, 0.004], [0, 0, Math.PI / 2]);
    put(esc, new THREE.BoxGeometry(0.006, 0.0028, 0.012), M.gold, [-0.021, 0.0024, 0]);
    esc.traverse(function (o) { if (o.isMesh) o.userData.noBox = true; });
    esc.position.set(-0.043, -0.0092, 0);
    g.add(esc);

    // 电调出线
    const wirePts = [
      new THREE.Vector3(-0.03, -0.013, 0.004),
      new THREE.Vector3(-0.055, -0.016, 0.01),
      new THREE.Vector3(-0.078, -0.014, 0.006),
      new THREE.Vector3(-0.1, -0.009, 0),
    ];
    const escWire = put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 20, 0.0024, 6, false), M.rubber);
    escWire.userData.noBox = true;

    return { group: g, prop: prop, disc: disc, spin: p.spin };
  }

  /* ============================================================
     07 · 电池
     ============================================================ */
  function buildBattery() {
    const g = new THREE.Group();
    const body = put(g, softBox(0.058, 0.03, 0.105, 0.006), M.batt, [0, 0, 0]);
    body.castShadow = true;

    put(g, new THREE.PlaneGeometry(0.05, 0.094), M.battTop, [0, 0.0154, 0], [-Math.PI / 2, 0, 0]);
    put(g, new THREE.PlaneGeometry(0.098, 0.026), M.battSide, [0.0294, 0.001, 0], [0, Math.PI / 2, 0]);
    put(g, new THREE.PlaneGeometry(0.098, 0.026), M.battSide, [-0.0294, 0.001, 0], [0, -Math.PI / 2, 0]);

    // 绑带
    [-0.03, 0.03].forEach(z => {
      put(g, new THREE.BoxGeometry(0.064, 0.0016, 0.013), M.strap, [0, 0.0155, z]);
      put(g, new THREE.BoxGeometry(0.064, 0.0016, 0.013), M.strap, [0, -0.0155, z]);
      put(g, new THREE.BoxGeometry(0.0016, 0.031, 0.013), M.strap, [0.0325, 0, z]);
      put(g, new THREE.BoxGeometry(0.0016, 0.031, 0.013), M.strap, [-0.0325, 0, z]);
      put(g, new THREE.BoxGeometry(0.007, 0.0026, 0.015), M.aluDark, [0.0335, 0.004, z]);
    });

    // XT60
    const xt = new THREE.Group();
    put(xt, new THREE.BoxGeometry(0.014, 0.009, 0.011), M.orange, [0, 0, 0]);
    put(xt, cyl(0.0022, 0.0022, 0.007, 10), M.gold, [-0.0035, 0, -0.007], [Math.PI / 2, 0, 0]);
    put(xt, cyl(0.0022, 0.0022, 0.007, 10), M.gold, [0.0035, 0, -0.007], [Math.PI / 2, 0, 0]);
    xt.position.set(0, 0.001, -0.0575);
    g.add(xt);

    // 平衡头
    const bal = new THREE.Group();
    put(bal, new THREE.BoxGeometry(0.013, 0.0055, 0.007), M.plastic, [0, 0, 0]);
    put(bal, new THREE.BoxGeometry(0.0115, 0.0035, 0.0015), M.screw, [0, 0, -0.0042]);
    const bpts = [
      new THREE.Vector3(0.002, 0.004, -0.056),
      new THREE.Vector3(0.014, 0.011, -0.062),
      new THREE.Vector3(0.022, 0.014, -0.066),
    ];
    put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bpts), 16, 0.0011, 5, false), M.rubber);
    bal.position.set(0.023, 0.014, -0.067);
    g.add(bal);

    return g;
  }

  /* ============================================================
     08 · 飞控堆栈
     ============================================================ */
  function buildStack() {
    const g = new THREE.Group();
    const s = new THREE.Group();
    s.position.z = 0.048;
    g.add(s);

    // 安装底板
    const deck = put(s, flatPlateGeo(0.044, 0.042, 0.008, 0.0022), M.carbonSmall, [0, 0.0298, 0]);
    deck.receiveShadow = true;

    // 电调板
    const esc = put(s, new THREE.BoxGeometry(0.036, 0.0022, 0.036), M.pcb, [0, 0.0335, 0]);
    esc.castShadow = true;
    // 飞控板
    const fc = put(s, new THREE.BoxGeometry(0.036, 0.0022, 0.036), M.pcb, [0, 0.0445, 0]);
    fc.castShadow = true;

    // 减振柱
    [[0.0145, 0.0145], [-0.0145, 0.0145], [0.0145, -0.0145], [-0.0145, -0.0145]].forEach(([x, z]) => {
      put(s, cyl(0.0024, 0.0024, 0.0088, 12), M.rubber, [x, 0.039, z]);
      put(s, cyl(0.0036, 0.0036, 0.0012, 12), M.aluDark, [x, 0.046, z]);
      put(s, cyl(0.0036, 0.0036, 0.0012, 12), M.aluDark, [x, 0.0324, z]);
    });

    // 飞控元件
    put(s, new THREE.BoxGeometry(0.011, 0.0024, 0.011), M.chip, [-0.004, 0.0462, 0.002]);
    put(s, new THREE.BoxGeometry(0.006, 0.0018, 0.006), M.chip, [0.009, 0.0459, -0.006]);
    put(s, new THREE.BoxGeometry(0.009, 0.0028, 0.0065), M.screw, [0.0, 0.0464, 0.0125]);
    put(s, new THREE.BoxGeometry(0.005, 0.0016, 0.005), M.chip, [-0.012, 0.0458, -0.011]);
    put(s, new THREE.BoxGeometry(0.0022, 0.0022, 0.0022), M.lensRing, [0.0135, 0.0464, 0.0122]);
    put(s, new THREE.BoxGeometry(0.002, 0.002, 0.002), M.orange, [-0.0138, 0.0462, 0.0128]);
    // 排针
    for (let i = 0; i < 6; i++) {
      put(s, new THREE.BoxGeometry(0.0012, 0.003, 0.0012), M.gold, [-0.011 + i * 0.0044, 0.0465, -0.0142]);
    }

    // 电调元件 + 电容
    put(s, new THREE.BoxGeometry(0.012, 0.0026, 0.008), M.chip, [-0.007, 0.0355, -0.004]);
    put(s, cyl(0.0042, 0.0042, 0.013, 14), M.darkAlu, [0.011, 0.0405, 0.012]);
    put(s, cyl(0.0042, 0.0042, 0.013, 14), M.darkAlu, [0.011, 0.0405, 0.002]);
    // 电机焊盘
    for (let i = 0; i < 3; i++) {
      put(s, new THREE.BoxGeometry(0.004, 0.0012, 0.005), M.gold, [-0.014 + i * 0.0045, 0.0355, 0.0145]);
    }

    // 线束
    const wirePts = [
      new THREE.Vector3(-0.008, 0.034, 0.018),
      new THREE.Vector3(-0.014, 0.024, 0.008),
      new THREE.Vector3(-0.008, 0.016, -0.006),
      new THREE.Vector3(0.0, 0.012, -0.018),
    ];
    put(s, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 24, 0.0026, 6, false), M.rubber);
    put(s, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts.map(p => p.clone().add(new THREE.Vector3(0.005, 0.001, 0)))), 24, 0.0011, 5, false), M.orange);

    return g;
  }

  /* ============================================================
     09 · 云台相机
     ============================================================ */
  function buildGimbal() {
    const g = new THREE.Group();

    // 前置挂架
    const boom = put(g, flatPlateGeo(0.038, 0.062, 0.008, 0.004), M.carbonSmall, [0, -0.0045, 0.052]);
    boom.castShadow = true;
    [-0.019, 0.019].forEach(x => {
      put(g, new THREE.BoxGeometry(0.005, 0.026, 0.022), M.alu, [x, -0.018, 0.066]);
      put(g, new THREE.BoxGeometry(0.011, 0.003, 0.011), M.darkAlu, [x, -0.0065, 0.066]);
    });
    put(g, new THREE.BoxGeometry(0.044, 0.005, 0.02), M.carbonSmall, [0, -0.0315, 0.068]);

    // 航向电机
    const yawM = put(g, cyl(0.016, 0.016, 0.014, 30), M.alu, [0, -0.0405, 0.07]);
    yawM.castShadow = true;
    put(g, cyl(0.0138, 0.0138, 0.0026, 30), M.darkAlu, [0, -0.0326, 0.07]);
    put(g, new THREE.TorusGeometry(0.0142, 0.0009, 6, 34), M.orange, [0, -0.0405, 0.07], [Math.PI / 2, 0, 0]);

    // 云台臂（碳板）
    const arm = put(g, new THREE.BoxGeometry(0.007, 0.03, 0.026), M.carbonSmall, [-0.024, -0.0535, 0.083]);
    arm.castShadow = true;
    put(g, new THREE.BoxGeometry(0.012, 0.008, 0.012), M.aluDark, [-0.012, -0.046, 0.075]);

    // 横滚电机
    const roll = put(g, cyl(0.0138, 0.0138, 0.016, 28), M.alu, [-0.024, -0.064, 0.104], [Math.PI / 2, 0, 0]);
    roll.castShadow = true;
    put(g, new THREE.TorusGeometry(0.0122, 0.0009, 6, 32), M.orange, [-0.024, -0.064, 0.1122], [0, 0, 0]);

    // 相机机身
    const cam = new THREE.Group();
    const cb = put(cam, softBox(0.038, 0.036, 0.034, 0.006), M.camBody, [0, 0, 0]);
    cb.castShadow = true;
    put(cam, new THREE.BoxGeometry(0.04, 0.009, 0.031), M.aluDark, [0, 0.014, -0.001]);
    put(cam, new THREE.BoxGeometry(0.018, 0.006, 0.004), M.chip, [0, -0.005, -0.0172]);
    // 镜头
    put(cam, cyl(0.0152, 0.016, 0.017, 32), M.darkAlu, [0, 0, 0.021], [Math.PI / 2, 0, 0]);
    put(cam, cyl(0.0142, 0.0142, 0.004, 32), M.alu, [0, 0, 0.0305], [Math.PI / 2, 0, 0]);
    put(cam, new THREE.TorusGeometry(0.0134, 0.001, 8, 36), M.aluDark, [0, 0, 0.0326]);
    put(cam, new THREE.CircleGeometry(0.0124, 36), M.glass, [0, 0, 0.0321]);
    put(cam, new THREE.TorusGeometry(0.0126, 0.0005, 6, 36), M.orange, [0, 0, 0.0332]);
    // 状态灯
    put(cam, new THREE.BoxGeometry(0.0024, 0.0024, 0.0014), M.lensRing, [0.0125, 0.0115, 0.0168]);
    cam.position.set(0, -0.064, 0.127);
    cam.rotation.x = 0.13;
    g.add(cam);

    // 俯仰电机（侧挂）
    put(g, cyl(0.0095, 0.0095, 0.009, 22), M.alu, [0.025, -0.064, 0.118], [0, 0, Math.PI / 2]);
    put(g, new THREE.TorusGeometry(0.0084, 0.0006, 6, 24), M.orange, [0.0295, -0.064, 0.118], [0, Math.PI / 2, 0]);
    put(g, new THREE.BoxGeometry(0.005, 0.014, 0.012), M.carbonSmall, [0.0195, -0.064, 0.118]);

    // 减振球
    [[0.018, 0.03], [-0.018, 0.03]].forEach(([x, z]) => {
      put(g, new THREE.SphereGeometry(0.0042, 12, 10), M.rubber, [x, -0.0075, z]);
    });

    return g;
  }

  /* ============================================================
     10 · 起落架
     ============================================================ */
  function buildGear() {
    const g = new THREE.Group();
    const pts = [
      [0.05, -0.002, 0.038], [0.064, -0.022, 0.05], [0.08, -0.055, 0.07],
      [0.09, -0.09, 0.095], [0.094, -0.106, 0.107], [0.094, -0.112, 0.07],
      [0.094, -0.112, 0.0], [0.094, -0.112, -0.06], [0.092, -0.106, -0.09],
      [0.084, -0.086, -0.078], [0.068, -0.048, -0.058], [0.05, -0.002, -0.038],
    ];
    [1, -1].forEach(sx => {
      const curvePts = pts.map(p => new THREE.Vector3(sx * p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(curvePts);
      const tube = put(g, new THREE.TubeGeometry(curve, 120, 0.0064, 12, false), M.carbonTube);
      tube.castShadow = true;

      // 锁付座
      [0.038, -0.038].forEach(z => {
        put(g, new THREE.BoxGeometry(0.016, 0.008, 0.016), M.aluDark, [sx * 0.05, -0.004, z]);
        put(g, new THREE.BoxGeometry(0.02, 0.002, 0.02), M.alu, [sx * 0.05, 0.0, z]);
        screwAt(g, sx * 0.05, 0.0012, z, 0.0032, M.screw);
      });
      // TPU 防滑垫
      [0.082, 0.03, -0.03].forEach(z => {
        const pad = put(g, new THREE.BoxGeometry(0.014, 0.005, 0.03), M.rubber, [sx * 0.094, -0.1165, z]);
        pad.castShadow = true;
      });
    });
    return g;
  }

  /* ============================================================
     11 · 导航 / 天线
     ============================================================ */
  function buildNav() {
    const g = new THREE.Group();

    // GNSS 桅杆
    put(g, cyl(0.008, 0.009, 0.007, 20), M.darkAlu, [0, 0.0745, -0.104]);
    const mast = tubeBetween(g, new THREE.Vector3(0, 0.078, -0.105),
      new THREE.Vector3(0, 0.124, -0.115), 0.0040, M.carbonTube, 14);
    mast.castShadow = true;

    // 蘑菇头
    const puckProfile = [
      [0.006, 0], [0.024, 0], [0.03, 0.002], [0.0312, 0.005], [0.0308, 0.0105],
      [0.028, 0.0145], [0.018, 0.0172], [0.006, 0.018],
    ].map(v => new THREE.Vector2(v[0], v[1]));
    const puck = put(g, new THREE.LatheGeometry(puckProfile, 48), M.gnss, [0, 0.1275, -0.116]);
    puck.castShadow = true;
    put(g, new THREE.TorusGeometry(0.0308, 0.0012, 6, 48), M.darkAlu, [0, 0.1285, -0.116], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.0045, 0.0045, 0.003, 12), M.plastic, [0, 0.1455, -0.116]);

    // 双天线
    [1, -1].forEach(sx => {
      const base = new THREE.Vector3(sx * 0.037, 0.0695, -0.09);
      const tip = new THREE.Vector3(sx * 0.067, 0.11, -0.126);
      put(g, cyl(0.0084, 0.0092, 0.009, 18), M.darkAlu, [base.x, base.y - 0.002, base.z]);
      put(g, new THREE.TorusGeometry(0.0088, 0.0009, 6, 24), M.orange, [base.x, base.y + 0.0015, base.z], [Math.PI / 2, 0, 0]);
      const stem = tubeBetween(g, base, tip, 0.0055, M.plastic, 16);
      stem.castShadow = true;
      const dir = tip.clone().sub(base).normalize();
      const capEnd = tip.clone().addScaledVector(dir, 0.012);
      tubeBetween(g, tip, capEnd, 0.0055, M.plastic, 16);
      put(g, new THREE.SphereGeometry(0.0055, 14, 10), M.plastic, [capEnd.x, capEnd.y, capEnd.z]);
      // 天线根部色环
      tubeBetween(g, base.clone().addScaledVector(dir, 0.004), base.clone().addScaledVector(dir, 0.010),
        0.0068, M.orange, 14);
    });

    // 航标灯
    put(g, new THREE.BoxGeometry(0.005, 0.003, 0.003), M.lensRing, [0.038, 0.079, -0.088]);
    return g;
  }

  /* ============================================================
     12 · 场景初始化
     ============================================================ */
  function initScene() {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(W, H) < 720 ? 1.5 : 2));
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, W / H, 0.02, 12);
    clock = new THREE.Clock();
    raycaster = new THREE.Raycaster();

    initMaterials();

    initEnvironment();
    initLights();
    initFloor();

    camera.position.set(0.9, 0.7, 1.2);
    camera.lookAt(0, 0, 0);
  }

  function initEnvironment() {
    const cc = document.createElement('canvas');
    cc.width = 1024; cc.height = 512;
    const x = cc.getContext('2d');
    const lg = x.createLinearGradient(0, 0, 0, 512);
    lg.addColorStop(0, '#334353');
    lg.addColorStop(.38, '#111a23');
    lg.addColorStop(.62, '#0a1016');
    lg.addColorStop(1, '#05070a');
    x.fillStyle = lg; x.fillRect(0, 0, 1024, 512);

    const blob = (cx, cy, r, color, alpha, sy) => {
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(.45, color.replace('rgb', 'rgba').replace(')', ',' + (alpha * 0.45) + ')'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.save();
      x.globalAlpha = alpha;
      x.translate(cx, cy);
      x.scale(1, sy || 1);
      x.translate(-cx, -cy);
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
      x.restore();
    };
    blob(300, 150, 230, 'rgb(255,255,255)', .95, .8);
    blob(720, 200, 190, 'rgb(205,228,242)', .55, 1.1);
    blob(520, 380, 260, 'rgb(255,206,172)', .18, .5);
    blob(100, 260, 130, 'rgb(110,170,210)', .4, 1.4);

    // 顶部条灯（形成长条高光）
    const sg = x.createLinearGradient(0, 70, 0, 120);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(.5, 'rgba(230,248,255,.65)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = sg; x.fillRect(0, 70, 1024, 50);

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
    scene.add(new THREE.HemisphereLight(0x9fb8ca, 0x070a0e, 0.8));

    const key = new THREE.DirectionalLight(0xffffff, 3.3);
    key.position.set(0.72, 1.5, 0.95);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -0.62;
    key.shadow.camera.right = 0.62;
    key.shadow.camera.top = 0.62;
    key.shadow.camera.bottom = -0.62;
    key.shadow.camera.near = 0.3;
    key.shadow.camera.far = 3.6;
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.0015;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xcfe8ff, 1.35);
    fill.position.set(-1.5, 0.85, -0.35);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffd2b0, 2.4);
    rim.position.set(0.15, 0.55, -1.6);
    scene.add(rim);

    const top = new THREE.DirectionalLight(0xd8ecff, 0.6);
    top.position.set(-0.4, 1.8, -0.6);
    scene.add(top);

    const under = new THREE.DirectionalLight(0x93a8b8, 0.55);
    under.position.set(0.25, -1.2, 0.7);
    scene.add(under);

    const front = new THREE.DirectionalLight(0xf2f8ff, 1.05);
    front.position.set(0.35, 0.35, 1.5);
    scene.add(front);
  }

  const FLOOR_Y = -0.132;

  function initFloor() {
    const gridMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(0x2d5d76) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'varying vec2 vUv; uniform vec3 uColor;',
        'void main(){',
        '  vec2 p = (vUv - 0.5) * 2.0;',
        '  float r = length(p);',
        '  float mask = smoothstep(1.0, 0.22, r);',
        '  vec2 uv = vUv * 88.0;',
        '  vec2 g = abs(fract(uv + 0.5) - 0.5);',
        '  float l = 1.0 - smoothstep(0.0, 0.055, min(g.x, g.y));',
        '  vec2 g2 = abs(fract(vUv * 11.0 + 0.5) - 0.5);',
        '  float l2 = 1.0 - smoothstep(0.0, 0.0035, min(g2.x, g2.y));',
        '  float a = (l * 0.22 + l2 * 0.5) * mask;',
        '  gl_FragColor = vec4(uColor, a * 0.7);',
        '}',
      ].join('\n'),
    });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = FLOOR_Y;
    grid.renderOrder = 0;
    scene.add(grid);
    scene.userData.grid = grid;

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.5, transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = FLOOR_Y + 0.0004;
    shadowPlane.receiveShadow = true;
    shadowPlane.renderOrder = 1;
    scene.add(shadowPlane);

    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 1.05),
      new THREE.MeshBasicMaterial({
        map: textures.contact, transparent: true, opacity: 0.75, depthWrite: false, color: 0x000000,
      })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = FLOOR_Y + 0.0008;
    blob.renderOrder = 2;
    scene.add(blob);

    const ringMat = new THREE.MeshBasicMaterial({
      color: ACCENT, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.63, 0.6315, 128), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = FLOOR_Y + 0.001;
    ring.renderOrder = 3;
    scene.add(ring);

    const ring2 = new THREE.Mesh(
      new THREE.RingGeometry(0.755, 0.756, 128, 1, 0, TAU * 0.72),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false })
    );
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = FLOOR_Y + 0.001;
    ring2.renderOrder = 3;
    scene.add(ring2);
    scene.userData.ring = ring2;
  }

  function buildModel() {
    PARTS.forEach((part, idx) => {
      let built;
      if (part.id === 'frame') built = buildFrame();
      else if (part.id === 'battery') built = buildBattery();
      else if (part.id === 'stack') built = buildStack();
      else if (part.id === 'gimbal') built = buildGimbal();
      else if (part.id === 'gear') built = buildGear();
      else if (part.id === 'nav') built = buildNav();
      else built = buildPowerUnit(part);

      const group = built.isObject3D ? built : built.group;
      const base = new THREE.Vector3(0, 0, 0);
      if (part.offset) base.set(part.offset[0], part.offset[1], part.offset[2]);
      if (part.sx !== undefined) {
        base.set(part.sx * 0.159, 0, part.sz * 0.159);
        group.rotation.y = Math.atan2(-part.sz, part.sx);
      }
      group.position.copy(base);
      group.userData.order = idx;
      scene.add(group);

      const mod = {
        ...part,
        group: group,
        base: base,
        dir: new THREE.Vector3(part.explode[0], part.explode[1], part.explode[2]),
        dist: new THREE.Vector3(part.explode[0], part.explode[1], part.explode[2]).length(),
        anchorLocal: new THREE.Vector3(part.anchor[0], part.anchor[1], part.anchor[2]),
      };
      if (mod.dist > 0) mod.dir.normalize();

      if (built.prop) {
        propUnits.push({ prop: built.prop, disc: built.disc, spin: built.spin, phase: Math.random() * TAU });
        mod.propUnit = built;
      }
      registerModule(mod);
      modules.push(mod);
      partsById.set(mod.id, mod);
    });

    // 让圆环和灯光有层次
    scene.userData.ring.rotation.z = 0.4;
  }

  function registerModule(mod) {
    const cache = new Map();
    mod.group.traverse(o => {
      if (!o.isMesh) return;
      o.userData.pid = mod.id;
      if (!o.userData.noPick) pickables.push(o);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      matLoop:
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || !mat.isMaterial) continue matLoop;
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
      if (o.castShadow === undefined) o.castShadow = false;
    });
    mod.mats = Array.from(cache.values());
  }

  /* ============================================================
     13 · 相机控制
     ============================================================ */
  /* LAB-SMOOTH v1 */
  const __labExpVel = { v: 0 };

  const cam = {
    theta: 0.66, phi: 1.19, radius: 1.75,
    tTheta: 0.66, tPhi: 1.19, tRadius: 1.1,
    target: new THREE.Vector3(0, 0.005, 0),
    tTarget: new THREE.Vector3(0, 0.005, 0),
    auto: true,
  };

  function updateCamera(dt) {
    LAB.stepCamera(cam, camera, dt, { dragging: dragging, explode: explode, selected: selected, W: W, H: H });
  }

  /* ============================================================
     14 · 交互
     ============================================================ */
  let dragging = false, panning = false, dragMode = null;
  let lastX = 0, lastY = 0, downX = 0, downY = 0, downT = 0, moved = 0;
  let hovered = null, selected = null;
  let labelsOn = true, gridOn = true;
  let explode = 0, explodeTarget = 0;
  let motorBoost = 0, motorBoostTarget = 0, motorTimer = 0;
  let fps = 60, fpsAcc = 0, fpsCount = 0, hudT = 0;
  let bracket, bracketPulse = 0;
  const pointers = new Map();

  function initInteraction() {
    const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    bracket = new THREE.LineSegments(boxGeo, new THREE.LineBasicMaterial({
      color: ACCENT, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false,
    }));
    bracket.material.transparent = true;
    bracket.material.opacity = 0.85;
    bracket.material.depthTest = false;
    bracket.material.depthWrite = false;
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
    if (e.button === 2 || e.shiftKey) {
      dragMode = 'pan';
      panning = true;
    } else {
      dragMode = 'orbit';
      panning = false;
    }
    dragging = true;
    moved = 0;
    lastX = downX = e.clientX;
    lastY = downY = e.clientY;
    downT = performance.now();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件容错 */ }
    canvas.classList.add('dragging');
  }

  function onPointerMove(e) {
    const p = pointers.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }

    if (pointers.size === 2) {
      const arr = Array.from(pointers.values());
      const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (lastPinch) cam.tRadius = clamp(cam.tRadius * (lastPinch / d), 0.6, 3.2);
      lastPinch = d;
      return;
    }

    if (!dragging) {
      updateHover(e);
      return;
    }
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);

    if (dragMode === 'orbit') {
      cam.tTheta -= dx * 0.0062;
      cam.tPhi = clamp(cam.tPhi - dy * 0.0052, 0.18, 1.5);
    } else {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      const sc = cam.radius * 0.0017;
      cam.tTarget.addScaledVector(right, -dx * sc).addScaledVector(up, dy * sc);
      cam.tTarget.x = clamp(cam.tTarget.x, -0.4, 0.4);
      cam.tTarget.y = clamp(cam.tTarget.y, -0.35, 0.35);
      cam.tTarget.z = clamp(cam.tTarget.z, -0.4, 0.4);
    }
  }

  let lastPinch = 0;

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinch = 0;
    const wasDrag = moved > 6 || performance.now() - downT > 420;
    dragging = false;
    canvas.classList.remove('dragging');
    try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    if (!wasDrag && e.button !== 2) {
      const hit = pickAt(e.clientX, e.clientY);
      if (hit) select(hit.id); else select(null);
    }
    if (pointers.size === 0) dragMode = null;
  }

  function onWheel(e) {
    e.preventDefault();
    cam.tRadius = clamp(cam.tRadius * Math.pow(1.0016, e.deltaY), 0.62, 3.2);
    cam.auto = false;
    syncToggles();
  }

  function onDblClick(e) {
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) { select(hit.id, true, true); }
  }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'e') { setExplode(explodeTarget > 0.5 ? 0 : 1); return; }
    if (k === 'r') { resetView(); return; }
    if (k === 'a') { cam.auto = !cam.auto; syncToggles(); return; }
    if (k === 'l') { labelsOn = !labelsOn; if (!labelsOn) showLabels(false); syncToggles(); return; }
    if (k === 'g') { gridOn = !gridOn; scene.userData.grid.visible = gridOn; syncToggles(); return; }
    if (k === 't') { triggerMotor(); return; }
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
      if (id) return partsById.get(id);
    }
    return null;
  }

  function setHover(mod) {
    hovered = mod;
    refreshHighlight();
  }

  function refreshHighlight() {
    for (const m of modules) {
      const on = m === selected || m === hovered;
      for (const r of m.mats) {
        if (r.baseE !== 0 || !r.mat.emissive) continue;
        if (!on) {
          if (r.mat.emissive) { r.mat.emissive.setHex(0x000000); r.mat.emissiveIntensity = r.baseI; }
          continue;
        }
        const lv = m === selected && m === hovered ? 0.075 : m === selected ? 0.022 : 0.06;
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
      cam.tTarget.set(0, 0.005, 0);
      cam.tRadius = 1.1;
      renderDetail(null);
      document.getElementById('detail').classList.remove('show');
      return;
    }
    renderDetail(mod);
    document.getElementById('detail').classList.add('show');
    if ((mod.id === 'battery' || mod.id === 'gimbal') && explodeTarget < 0.35) {
      setExplode(0.55);
      const fp = mod.base.clone().addScaledVector(mod.dir, mod.dist * 0.55);
      cam.tTarget.copy(fp);
      cam.tRadius = mod.id === 'gimbal' ? 0.72 : 0.82;
    } else if (focus !== false) {
      focusOn(mod);
    }
    if (!keepAuto) { cam.auto = false; syncToggles(); }
    bracket.visible = true;
  }

  function focusOn(mod) {
    const box = new THREE.Box3().setFromObject(mod.group);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const len = Math.max(size.x, size.y, size.z);
    cam.tTarget.copy(c);
    cam.tRadius = clamp(len * 3.1, 0.7, 1.9);
    if (mod.id === 'frame' || mod.group === undefined) cam.tRadius = 1.12;
    if (mod.dist > 0) cam.tRadius = clamp(len * 2.4, 0.6, 1.4);
  }

  function resetView() {
    cam.tTheta = 0.66;
    cam.tPhi = 1.19;
    cam.tRadius = 1.1;
    cam.tTarget.set(0, 0.005, 0);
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
    if (explodeTarget > 0.02 && labelsOn) showLabels(true);
  }

  function triggerMotor() {
    if (motorBoostTarget > 0) {
      motorBoostTarget = 0;
      clearTimeout(motorTimer);
    } else {
      motorBoostTarget = 1;
      motorTimer = setTimeout(() => { motorBoostTarget = 0; syncToggles(); }, 4200);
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
      if (act === 'motor') b.classList.toggle('on', motorBoostTarget > 0);
    });
  }

  /* ============================================================
     15 · UI
     ============================================================ */
  function initUI() {
    const list = document.getElementById('list');
    PARTS.forEach(p => {
      const b = document.createElement('button');
      b.className = 'mod';
      b.dataset.id = p.id;
      b.innerHTML = '<span class="ix">' + p.code + '</span>' +
        '<span class="tx"><span class="n">' + p.name + '</span><span class="e">' + p.en + '</span></span>' +
        '<span class="m">' + p.mass + '<em>g</em></span>';
      b.addEventListener('click', () => select(p.id));
      b.addEventListener('mouseenter', () => {
        if (!dragging) { setHover(partsById.get(p.id)); }
      });
      b.addEventListener('mouseleave', () => setHover(null));
      list.appendChild(b);
    });

    // 标注层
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
        if (act === 'rotate') { cam.auto = !cam.auto; }
        if (act === 'labels') { labelsOn = !labelsOn; if (!labelsOn) showLabels(false); }
        if (act === 'grid') { gridOn = !gridOn; scene.userData.grid.visible = gridOn; }
        if (act === 'motor') { triggerMotor(); }
        if (act === 'reset') { resetView(); }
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
        '<div class="dt-code">QX</div>' +
        '<div class="dt-ttl"><h2>整机概览</h2><p>QX-450 / CARBON QUAD</p></div>' +
        '</div>' +
        '<div class="dt-chips"><span class="pill acc">10 模块</span><span class="pill">1288 g</span><span class="pill">450 mm</span></div>' +
        '<div class="ovgrid">' +
        '<div><span>轴距</span><b>450<i>mm</i></b></div>' +
        '<div><span>起飞重量</span><b>1288<i>g</i></b></div>' +
        '<div><span>推重比</span><b>4.4<i>:1</i></b></div>' +
        '<div><span>悬停时间</span><b>16<i>min</i></b></div>' +
        '</div>' +
        '<div class="dt-sec"><span>平台参数</span><span class="mono">PLATFORM</span></div>' +
        '<div class="specs">' +
        '<div class="k">构型</div><div class="v">X4 · 10 inch</div>' +
        '<div class="k">电机</div><div class="v">2812 · 900KV ×4</div>' +
        '<div class="k">电池</div><div class="v">4S 5000mAh</div>' +
        '<div class="k">最大拉力</div><div class="v">5.68 kg</div>' +
        '<div class="k">图传</div><div class="v">5.8 GHz · 10 km</div>' +
        '<div class="k">工作温度</div><div class="v">−10 ℃ ~ 45 ℃</div>' +
        '</div>' +
        '<div class="hintbox">拖动旋转视角，滚轮缩放。<br>点击机体部件或左侧模块查看参数；按 <b>E</b> 展开拆解。</div>';
      return;
    }
    const pct = (mod.mass / TOTAL_MASS * 100).toFixed(1);
    el.innerHTML =
      '<div class="dt-head">' +
      '<div class="dt-code">' + mod.code + '</div>' +
      '<div class="dt-ttl"><h2>' + mod.name + '</h2><p>' + mod.en + '</p></div>' +
      '<button class="dt-x" id="dtClose" aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="dt-chips"><span class="pill acc">' + mod.mass + ' g</span><span class="pill">' + mod.tag + '</span></div>' +
      '<div class="dt-sec"><span>技术参数</span><span class="mono">SPEC</span></div>' +
      '<div class="specs">' + mod.specs.map(s => '<div class="k">' + s[0] + '</div><div class="v">' + s[1] + '</div>').join('') + '</div>' +
      '<div class="dt-sec"><span>结构说明</span><span class="mono">NOTE</span></div>' +
      '<p class="note">' + mod.note + '</p>' +
      '<div class="massrow"><div class="mline"><span>整机质量占比</span><b>' + pct + '%</b></div>' +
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
        el.classList.remove('show');
        ln.classList.remove('show');
        dot.classList.remove('show');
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
      if (i > 0 && it.ly - items[i - 1].ly < 25) it.ly = items[i - 1].ly + 22;
      it.ly = clamp(it.ly, 94, H - 104);
      it.lx = clamp(it.lx, mx + (it.side < 0 ? 88 : 0), W - mxr - (it.side > 0 ? 8 : 0));
    }
    for (const it of items) {
      const el = it.el, ln = it.ln, dot = it.dot;
      el.style.transform = 'translate3d(' + it.lx.toFixed(1) + 'px,' + it.ly.toFixed(1) + 'px,0) translate(' +
        (it.side < 0 ? '-100%' : '0') + ',-50%)';
      el.classList.add('show');
      el.classList.toggle('sel', it.mod === selected);
      ln.setAttribute('x1', it.ax.toFixed(1));
      ln.setAttribute('y1', it.ay.toFixed(1));
      ln.setAttribute('x2', (it.lx + it.side * -8).toFixed(1));
      ln.setAttribute('y2', it.ly.toFixed(1));
      ln.classList.add('show');
      dot.setAttribute('cx', it.ax.toFixed(1));
      dot.setAttribute('cy', it.ay.toFixed(1));
      dot.classList.add('show');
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
      bracket.scale.set(_brkSize.x + 0.014, _brkSize.y + 0.014, _brkSize.z + 0.014);
    }
    bracketPulse += dt;
    bracket.material.opacity = 0.5 + Math.sin(bracketPulse * 2.4) * 0.18;
  }

  function updateHUD(dt) {
    fpsAcc += dt; fpsCount++;
    hudT += dt;
    if (fpsAcc > 0.4) {
      fps = Math.round(fpsCount / fpsAcc);
      fpsAcc = 0; fpsCount = 0;
    }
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
     16 · 主循环
     ============================================================ */
  function animate() {
    requestAnimationFrame(animate);
    if (window.__LAB_ACTIVE === false) return; /* LAB-SMOOTH v1 */
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // 拆解插值
    explode = LAB.smoothDamp(explode, explodeTarget, __labExpVel, 0.22, dt);
    for (const m of modules) {
      m.group.position.copy(m.base).addScaledVector(m.dir, m.dist * explode);
    }

    // 电机
    motorBoost += ((motorBoostTarget > 0 ? 1 : 0) - motorBoost) * (1 - Math.exp(-dt * 2.2));
    for (const u of propUnits) {
      const speed = 1.6 + motorBoost * 52;
      u.prop.rotation.y += dt * speed * u.spin;
      u.disc.material.opacity = motorBoost * 0.4;
      u.disc.rotation.z += dt * 3.2;
      u.disc.position.y = 0.0026 + Math.sin(t * 2 + u.phase) * 0.0002;
    }

    updateCamera(dt);
    updateBracket(dt);
    updateLabels();
    updateHUD(dt);
    if (scene.userData.ring) scene.userData.ring.rotation.z += dt * 0.05;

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
     17 · 启动
     ============================================================ */
  function boot() {
    initScene();
    buildModel();
    initUI();
    initInteraction();
    /* LAB-SMOOTH v1 */
    LAB.bindCamera(cam, canvas, { syncToggles: syncToggles, minRadius: 0.62, maxRadius: 3.2, rotTheta: 0.0062, rotPhi: 0.0052 });
    animate();

    // 联调参数：?explode=100&select=03&still=1
    const q = new URLSearchParams(location.search);
    if (q.has('still') || q.has('explode') || q.has('select')) {
      cam.auto = false;
      syncToggles();
      setTimeout(() => {
        if (q.has('explode')) setExplode((parseFloat(q.get('explode')) || 0) / 100);
        if (q.has('select')) {
          const p = PARTS.find(x => x.code === q.get('select') || x.id === q.get('select'));
          if (p) select(p.id, true);
        }
        if (q.has('still')) {
          explode = explodeTarget;
          for (const m of modules) m.group.position.copy(m.base).addScaledVector(m.dir, m.dist * explode);
          cam.theta = cam.tTheta; cam.phi = cam.tPhi; cam.radius = cam.tRadius;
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
