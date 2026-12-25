/* ============================================================
   FERRARI 458 SPIDER · 整车三维拆解工作台
   Three.js r155 / 车身取自公开 3D 模型（离线转为内置 CARM 数据）
   / 内部总成全部程序化生成 / 本地运行，零联网
   ------------------------------------------------------------
   数据来源：法拉利官方 458 Spider 技术资料、auto-data.net、
   Road & Track / Car and Driver 实测，以及 F136 F 发动机公开参数。
   分总成质量为按整车干重 1430 kg 的工程分解估算。
   ============================================================ */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const ACCENT = 0xd8a96e;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ============================================================
     00 · 车型表
     ------------------------------------------------------------
     三台车共用同一套渲染 / 拆解 / 赛道代码，差异全部收敛到这张表：
     尺寸、质量、动力、传动比、轮胎半径、侧向抓地、车身姿态系数，
     以及（可选的）十总成拆解清单。
     数据来源：厂家技术资料与公开实测（见各车 note）。
     ============================================================ */
  const CARS = {
    /* ---------------- 法拉利 458 Spider ----------------
       注意：外部 GLB 是敞篷版（无车顶网格），所以车型按 458 Spider 标注，
       干重 / 极速 / 车重也换成 Spider 的官方值，避免"敞篷车挂硬顶参数"。 */
    ferrari: {
      id: 'ferrari', key: 'CAR_MODEL', chip: '458',
      brand: 'FERRARI', name: '458 SPIDER', tag: 'TEARDOWN',
      sub: '法拉利 458 Spider · 4.5 L V8 自然吸气 · 折叠硬顶敞篷',
      title: 'FERRARI 458 SPIDER · 整车三维拆解工作台',
      L: 4.527, W: 1.937, H: 1.211, WB: 2.650,
      TRACK_F: 1.672 / 2, TRACK_R: 1.606 / 2,
      mass: 1430, massTxt: '1.43', power: 419, torque: 540,
      disp: 4.5, dispU: 'L V8', layout: '中置后驱',
      teardown: true,
      /* 敞篷车：座舱是敞开的，装配态也必须显示座舱总成，否则从外面看进去
         是一个空壳 —— 座椅"消失"就出在这里（内部总成在装配态默认隐藏）。 */
      openTop: true,
      gears: [3.30, 2.20, 1.60, 1.25, 1.02, 0.86, 0.72], final: 4.30,
      rRear: 0.357, rFront: 0.343, redline: 9000, idle: 900, vmaxKmh: 325,
      /* powerW 是**曲轴功率**，不是界面上的标称值随便打个折：
         原来写 340 kW，可这台车标称就是 419 kW，高速段整整少 19%。
         功率项只在 v > powerW/(m·accMax) ≈ 95 km/h 以上起作用，
         所以低速试不出来，一上到高速就"提不上速"。 */
      sim: { aLat: 15.6, powerW: 419000, massKg: 1430, topMs: 88.9, accMax: 9.6, decelMax: 16.5, rollK: 0.0455, pitchK: 0.0225 },
      overview: [
        ['车身形式', '2 门 2 座 Spider · 折叠硬顶 · 中后置 V8'],
        ['发动机', '4.5 L F136 F V8 自然吸气'],
        ['变速箱', '7 速 F1 双离合（DCT）'],
        ['驱动形式', '中置后驱'],
        ['0-100 km/h', '3.4 s'],
        ['最高车速', '320 km/h'],
        ['干重 / 油箱', '1 430 kg / 86 L'],
        ['车顶开合', '14 s · 可在 45 km/h 以下操作'],
      ],
      intro: '拖动旋转视角，滚轮缩放。<br>点击车身部件或左侧总成查看参数；按 <b>E</b> 展开拆解。',
    },

    /* ---------------- 布加迪 Chiron ---------------- */
    chiron: {
      id: 'chiron', key: 'CAR_MODEL_CHIRON', chip: 'Chiron',
      brand: 'BUGATTI', name: 'CHIRON', tag: 'W16 QUAD-TURBO',
      sub: '布加迪 Chiron · 8.0 L W16 四涡轮 · 1500 PS · 420 km/h',
      title: 'BUGATTI CHIRON · 整车三维拆解工作台',
      L: 4.544, W: 2.038, H: 1.212, WB: 2.711,
      TRACK_F: 1.749 / 2, TRACK_R: 1.661 / 2,
      mass: 1995, massTxt: '2.00', power: 1103, torque: 1600,
      disp: 8.0, dispU: 'L W16', layout: '中置四驱',
      teardown: false, paint: 'Orange',
      engine: 'w16', drive: 'awd',
      inner: ['engine', 'drive', 'susp', 'brake', 'cool', 'cabin'],
      brake: { xF: 0.8745, xR: 0.8305, zF: 1.3555, zR: 1.3555,
        yF: 0.340, yR: 0.355, rF: 0.210, rR: 0.200, calF: 8, calR: 6 },
      gears: [3.36, 2.15, 1.56, 1.20, 0.96, 0.79, 0.55], final: 3.90,
      rRear: 0.355, rFront: 0.340, redline: 6700, idle: 800, vmaxKmh: 420,
      sim: { aLat: 15.2, powerW: 1103000, massKg: 1995, topMs: 116.7, accMax: 12.4, decelMax: 16.2, rollK: 0.0400, pitchK: 0.0195 },
      overview: [
        ['车身形式', '2 门 2 座 Coupé · 中置 W16 四驱'],
        ['发动机', '8.0 L W16 四涡轮 · 7 993 cc'],
        ['变速箱', '7 速 DSG 双离合'],
        ['驱动形式', '永久四轮驱动'],
        ['0-100 km/h', '2.4 s'],
        ['0-300 km/h', '13.1 s'],
        ['最高车速', '420 km/h（限速模式）/ 380 km/h'],
        ['干重 / 油箱', '1 995 kg / 100 L'],
        ['制动盘 前 / 后', 'Ø420 / Ø400 mm · 碳陶'],
      ],
      intro: '车身、空力件、玻璃座舱与四只车轮来自真实 GLB 模型；W16 发动机、DSG 四驱、碳陶制动、前后悬架、排气冷却与座舱内饰按实车尺寸程序化重建。<br>拖动旋转，滚轮缩放；按 <b>E</b> 看这 12 个总成如何在空间里展开。',
      parts: [
        { id: 'body', code: '01', name: '车身壳体与覆盖件', en: 'BODY SHELL & PANELS',
          label: '车身覆盖件', mass: 820, tag: '碳纤维单体壳 · 4 544 mm', labelOff: [96, -30],
          explode: [0, 1.05, 0], anchor: [0, 0.62, 0.85],
          specs: [
            ['车身长度', '4 544 mm'],
            ['车身宽度', '2 038 mm（含镜 2 183 mm）'],
            ['车身高度', '1 212 mm'],
            ['轴距', '2 711 mm'],
            ['结构', '碳纤维单体壳 + 后副车架'],
            ['干重', '1 995 kg'],
            ['质量分布 前 / 后', '约 44% / 56%'],
            ['风阻系数 Cd', '0.38（Top Speed 模式 0.35）'],
          ],
          note: 'Chiron 的壳体是一整块碳纤维单体壳，前后各接一段铝合金吸能结构。车身侧面那道 C 形线条不是装饰——它把气流引进发动机舱，全车一共 15 个散热器，靠这条通道喂饱那台 8.0 L W16。',
        },
        { id: 'glass', code: '02', name: '玻璃座舱与风挡', en: 'GLAZING & CANOPY',
          label: '玻璃座舱', mass: 90, tag: '双层夹胶 · 低风阻舱盖', labelOff: [-98, -18],
          explode: [0, 1.84, -0.88], anchor: [0, 0.60, -0.15],
          specs: [
            ['风挡', '双层夹胶 · 大倾角'],
            ['侧窗', '固定式 · 与舱盖一体'],
            ['后视', '车顶后视镜 + 影像'],
            ['座舱', '2 座 · 碳纤维座椅'],
            ['雨刷', '单臂式'],
          ],
          note: '为了让 420 km/h 下的舱内仍然可交流，Chiron 的座舱被压得很低、风挡倾角极大；侧窗是固定的，因为升降机构会破坏 C 形进气道的密封。',
        },
        { id: 'aero', code: '03', name: '空气动力学与外部饰件', en: 'AERO & EXTERIOR TRIM',
          label: '空力与饰件', mass: 330, tag: '主动尾翼 · 扩散器 · 马蹄格栅', labelOff: [-104, 26],
          explode: [0, 0.96, -1.58], anchor: [0, 0.46, -1.70],
          specs: [
            ['主动尾翼', '液压升降 · 兼作空气刹车'],
            ['前脸', '马蹄形格栅 · 进气主导'],
            ['底部', '全平底板 + 多级扩散器'],
            ['灯组', '四眼 LED · 一字尾灯'],
          ],
          note: '尾部那条贯穿式尾灯同时是尾翼的扰流唇；制动时尾翼会立起来当空气刹车用。马蹄形格栅是布加迪从 Type 57 传下来的家族符号，在这里它首先是一个进气口。',
        },
        { id: 'under', code: '04', name: '底盘与舱壁结构', en: 'CHASSIS & BULKHEAD',
          label: '底盘结构', mass: 480, tag: '碳纤维 · 中置发动机舱', labelOff: [-96, 30],
          explode: [0, -0.58, 0.12], anchor: [0, 0.24, 0.10],
          specs: [
            ['底盘', '碳纤维单体壳 · 前后铝副车架'],
            ['悬架 前 / 后', '双叉臂 · 自适应减振'],
            ['离地间隙', '80–125 mm（五段可调）'],
            ['制动', '碳陶 Ø420 / Ø400 mm · 前 8 后 6 活塞'],
            ['轮胎 前 / 后', '285/30 R20 · 355/25 R21'],
          ],
          note: '五段可调的离地间隙是这个级别的必需品：Top Speed 模式下整车降到 80 mm，只为把空气阻力压到最低；过减速带时又能抬到 125 mm。',
        },
        { id: 'cool', code: '05', name: '排气与冷却系统', en: 'EXHAUST & COOLING',
          label: '排气与冷却', mass: 95, tag: '15 个散热器 · 四元催化 · 中置双出', labelOff: [-106, -6],
          explode: [0, 0.46, 0], anchor: [0, 0.50, -1.32],
          specs: [
            ['散热器', '全车 15 个 · 水冷 / 油冷 / 中冷'],
            ['布置', '车头主水箱 → 两侧油冷 → 尾部散热器'],
            ['中冷', '左右各一 · 增压空气两级冷却'],
            ['催化器', '四支三元催化 · 每列缸一支'],
            ['排气', '中置双出 · 钛合金'],
            ['风扇', '主水箱单风扇 + 两侧电子扇'],
            ['热管理', '尾部散热器专供变速箱油'],
          ],
          note: '8.0 L W16 在 2.8 bar 增压下发出的热量，靠一个水箱是排不掉的——所以 Chiron 全车塞了 15 个散热器：车头主水箱管发动机冷却液，两侧进气口后面是机油与变速箱油冷，尾部还有一组给增压空气和差速器。尾段四支三元催化分别挂在四列缸下面，排气最后收成中置双出。',
        },
        { id: 'cabin', code: '06', name: '座舱内饰与安全件', en: 'CABIN & SAFETY',
          label: '座舱内饰', mass: 120, tag: '碳纤维座椅 · 四点式安全带', labelOff: [-98, 20],
          explode: [0, -0.78, 0.98], anchor: [0, 0.46, 0.18],
          specs: [
            ['座椅', '2 座 · 碳纤维壳体桶形座椅'],
            ['安全带', '四点式 · 可选六点式'],
            ['方向盘', '碳纤维三辐 · 集成换挡拨片'],
            ['座舱结构', '碳纤维单体壳 · 内置防滚结构'],
            ['隔热', '发动机舱与座舱之间双层隔热板'],
            ['仪表', '中央机械车速表 + 液晶辅助'],
            ['重量', '座椅与内衬合计约 120 kg'],
          ],
          note: 'W16 就在座椅背后二十几厘米，所以座舱和发动机舱之间夹了两层隔热板与一层隔音棉——这也是 Chiron 干重接近两吨的原因之一。座椅壳体用碳纤维是为了在 420 km/h 下把人稳稳压住，而不只是减重。',
        },
        { id: 'fwheel', code: '07', name: '前轮总成（285/30 R20）', en: 'FRONT WHEELS 10J × 20',
          label: '前轮总成', mass: 125, tag: '285/30 R20 · 10J × 20', labelOff: [-92, -28],
          explode: [0, 0, 0], anchor: [0.72, 0.34, 1.36],
          specs: [
            ['轮胎规格', '285/30 R20 ZR'],
            ['轮辋', '10J × 20 ET55'],
            ['胎压', '2.8 bar（极速 3.0 bar）'],
            ['数量', '2（左前 / 右前）'],
          ],
          note: '前轮只负责转向与一小部分驱动。285 的胎宽在这个级别算"窄"，因为前轴不需要更宽的接地面积，宽了反而增加滚阻与升力。',
        },
        { id: 'rwheel', code: '08', name: '后轮总成（355/25 R21）', en: 'REAR WHEELS 13.5J × 21',
          label: '后轮总成', mass: 150, tag: '355/25 R21 · 13.5J × 21', labelOff: [96, 28],
          explode: [0, 0, 0], anchor: [0.76, 0.34, -1.36],
          specs: [
            ['轮胎规格', '355/25 R21 ZR'],
            ['轮辋', '13.5J × 21 ET71.5'],
            ['宽度', '355 mm（量产车最宽之一）'],
            ['数量', '2（左后 / 右后）'],
            ['驱动', '四驱 · 后轴带轮间锁止'],
          ],
          note: '355 mm 的胎宽是为了让 1 600 N·m 有地方落地。后轮同时承担驱动与主要的加速载荷转移，所以它比前轮宽了 70 mm、直径大了 21 mm。',
        },
        { id: 'engine', code: '09', name: '8.0 L W16 四涡轮发动机', en: '8.0 L W16 QUAD-TURBO',
          label: 'W16 发动机', mass: 400, tag: '1 103 kW · 1 600 N·m · 6 700 rpm', labelOff: [104, -20],
          explode: [-0.72, -0.30, -0.30], anchor: [0, 0.58, -0.66],
          specs: [
            ['型式', 'W16 – 每缸 4 气门 · 四涡轮增压'],
            ['排量', '7 993 cc（8.0 L）'],
            ['缸径 × 行程', '86.0 × 86.0 mm（方形）'],
            ['压缩比', '9.3 : 1'],
            ['最大功率', '1 103 kW（1 500 PS）@ 6 700 rpm'],
            ['最大扭矩', '1 600 N·m @ 2 000–6 000 rpm'],
            ['增压值', '约 2.8 bar'],
            ['润滑 / 冷却', '干式油底壳 · 全车 15 个散热器'],
          ],
          note: 'W16 不是"两台 V8 拼起来"：它把两个 VR8 以 90° 相对，每个 VR8 内部的两列缸只夹 15°，所以四列缸的倾角是 ±37.5° / ±52.5°，整台机器又宽又扁。四涡轮是两级并联：低速先用两个小涡轮，转速上来后两个大的接力，把 1 600 N·m 从 2 000 rpm 一路顶到 6 000 rpm。',
        },
        { id: 'drive', code: '10', name: '7 速 DSG 与全时四驱', en: '7-SPEED DSG · AWD',
          label: '变速箱与四驱', mass: 300, tag: '7 速双离合 · 前传动轴', labelOff: [100, -42],
          explode: [0.62, -0.34, -1.72], anchor: [0, 0.44, -1.42],
          specs: [
            ['变速箱', '7 速 DSG 双离合 · 湿式'],
            ['驱动形式', '全时四驱（多片离合前桥）'],
            ['质量分布', '前 44% / 后 56%'],
            ['0–100 km/h', '2.4 s'],
            ['0–300 km/h', '13.1 s'],
            ['最高车速', '420 km/h（Top Speed 模式）'],
            ['传动轴', '碳纤维管 · 3 个中间支撑'],
          ],
          note: '发动机纵置在中部、变速箱压在后轴上，前轮只能靠一根贯穿全车的碳纤维传动轴驱动——这根轴要穿过发动机下方，转速与曲轴一样高（6 700 rpm），所以不能用钢。前桥的多片离合器平时只传 10% 的扭矩，需要抓地时能在几十毫秒内压到 50%。',
        },
        { id: 'brake', code: '11', name: '碳陶制动系统', en: 'CARBON-CERAMIC BRAKES',
          label: '制动系统', mass: 62, tag: '前 Ø420 / 后 Ø400 mm', labelOff: [92, 34],
          explode: [0, 0, 0], anchor: [0.62, 0.34, 1.30],
          specs: [
            ['制动器类型', '碳陶通风盘（钻孔 · 内通风）'],
            ['前盘 / 厚度', 'Ø420 × 38 mm'],
            ['后盘 / 厚度', 'Ø400 × 36 mm'],
            ['卡钳', '前 8 活塞 · 后 6 活塞 铝制单体'],
            ['100–0 km/h', '31.4 m'],
            ['轮胎', '前 285/30 R20 · 后 355/25 R21'],
            ['电子系统', 'ABS · ESC · 制动预增压'],
          ],
          note: '420 mm 的盘是量产车里最大的之一：同样制动力下盘径越大，卡钳夹紧力可以越小，热负荷也更低。碳陶盘比同尺寸铸铁轻约 50%，四只盘加起来省下的 20 多公斤全是簧下质量。',
        },
        { id: 'susp', code: '12', name: '悬架与转向系统', en: 'SUSPENSION & STEERING',
          label: '悬架转向', mass: 210, tag: '双叉臂 · 自适应减振', labelOff: [-92, 44],
          explode: [0, -0.86, 0.44], anchor: [0, 0.30, 1.30],
          specs: [
            ['前 / 后悬架', '双叉臂式独立 · 铝制摆臂'],
            ['减振器', '自适应阻尼 · 五段离地间隙'],
            ['离地间隙', '80–125 mm'],
            ['转向', '电动助力 · 可变齿比'],
            ['轮距 前 / 后', '1 749 / 1 661 mm'],
            ['副车架', '前铝制 · 后钢铝混合'],
          ],
          note: 'Chiron 的悬架要同时满足两件相反的事：420 km/h 时把车身压到 80 mm、把车轮牢牢按在路面上；日常又要能抬到 125 mm 过减速带。四根减振器的阻尼由 ECU 按车速、转向角、加速度每秒调整上百次。',
        },
      ],
    },

    /* ---------------- 阿斯顿·马丁 Valkyrie ---------------- */
    valkyrie: {
      id: 'valkyrie', key: 'CAR_MODEL_VALKYRIE', chip: 'Valkyrie',
      brand: 'ASTON MARTIN', name: 'VALKYRIE', tag: '6.5 V12 · 11 100 rpm',
      sub: '阿斯顿·马丁 Valkyrie · 6.5 L V12 自吸 + 混动 · 11 100 rpm',
      title: 'ASTON MARTIN VALKYRIE · 整车三维拆解工作台',
      L: 4.500, W: 1.965, H: 1.070, WB: 2.770,
      TRACK_F: 1.700 / 2, TRACK_R: 1.650 / 2,
      mass: 1030, massTxt: '1.03', power: 865, torque: 900,
      disp: 6.5, dispU: 'L V12', layout: '中置后驱',
      teardown: false,
      engine: 'v12', drive: 'seq',
      inner: ['engine', 'drive', 'susp', 'brake', 'cool', 'cabin'],
      brake: { xF: 0.8500, xR: 0.8250, zF: 1.3850, zR: 1.3850,
        yF: 0.330, yR: 0.339, rF: 0.195, rR: 0.190, calF: 6, calR: 4 },
      gears: [3.05, 2.10, 1.62, 1.30, 1.08, 0.94, 0.82], final: 4.00,
      rRear: 0.339, rFront: 0.330, redline: 11100, idle: 1200, vmaxKmh: 360,
      sim: { aLat: 19.5, powerW: 865000, massKg: 1100, topMs: 100.0, accMax: 11.2, decelMax: 18.0, rollK: 0.0300, pitchK: 0.0165 },
      overview: [
        ['车身形式', '2 门 2 座 · 碳纤维单体壳'],
        ['发动机', '6.5 L V12 自然吸气（Cosworth）'],
        ['红线转速', '11 100 rpm'],
        ['混动', 'KERS 式 · +160 bhp'],
        ['综合输出', '1 160 bhp / 900 N·m'],
        ['变速箱', '7 速序列式 · 后驱'],
        ['0-100 km/h', '约 2.8 s'],
        ['最高车速', '约 350–360 km/h'],
        ['干重', '1 030 kg'],
      ],
      intro: '这是三台车里唯一按 F1 思路造的量产车：碳纤维单体壳、V12 作为受力构件、红线 11 100 rpm。<br>车身与车轮来自真实 GLB，V12、序列箱、推杆悬架、排气冷却与座舱按实车尺寸程序化重建；按 <b>E</b> 展开这 10 个总成。',
      buckets: { paint: 'body', trim: 'body', chrome: 'body', light: 'body',
        dark: 'body', rubber: 'body', rim: 'body', glass: 'glass' },
      /* 这台免费模型没有贴图，材质名就是唯一线索。按名字逐个纠正角色：
         车身/套件给烤漆与亮面碳，轮辋给金属，灯组给自发光，只剩真轮胎才是哑黑。 */
      roleMap: {
        'AstonMartinValkyrieMainBody': 'paint',
        'AstonMartinValkyrieSecondMain': 'paint',
        'AstonMartinValkyrieThirdMain': 'paint',
        'AstonMartinValkyrie1': 'paint',
        'AstonMartinValkyrie2': 'paint',
        'AstonMartinValkyrie6': 'carbon',
        'AstonMartinValkyrieBack1': 'paint',
        'AstonMartinValkyrieFrontLightsInside': 'carbon',
        'AstonMartinValkyrieWheel2': 'rim',
        'AstonMartinValkyrieWheel1': 'dark',
        'AstonMartinValkyrieWheel3': 'dark',
        'AstonMartinValkyrieTires': 'rubber',
        'AstonMartinValkyrieWheel4': 'rubber',
        'AstonMartinValkyrieWheel5': 'rubber',
        'AstonMartinValkyrieFronLights2': 'light',
        'AstonMartinValkyrieFrontLights3': 'light',
        'AstonMartinValkyrieBackLights': 'light',
        'AstonMartinValkyrieLightsCover': 'glass',
        'AstonMartinValkyrieWindows': 'glass',
      },
      parts: [
        { id: 'body', code: '01', name: '碳纤维车身与空力套件', en: 'CARBON BODY & AERO',
          label: '车身与空力', mass: 820, tag: '全碳纤维 · 1 030 kg 干重', labelOff: [-108, -46],
          explode: [0, 1.05, 0], anchor: [0, 0.74, 2.06],
          specs: [
            ['车身长度', '约 4 500 mm'],
            ['车身宽度', '约 1 965 mm'],
            ['车身高度', '约 1 070 mm'],
            ['轴距', '约 2 770 mm'],
            ['结构', '100% 碳纤维单体壳 + 铝嵌件'],
            ['空力', 'F1 式多层前翼 · 全平底板 · 大扩散器 · 主动尾翼'],
            ['下压力', '赛道模式下接近 1 800 kg'],
            ['悬架', '前后双叉臂推杆式 · Multimatic DSSV'],
            ['干重 / 推重比', '1 030 kg · 约 1:1（bhp : kg）'],
          ],
          note: 'Valkyrie 的车身不是"包在车架上"，它本身就是车架：碳纤维单体壳前接铝制吸能结构、后接铝制后防撞结构，覆盖件（翼子板、发动机盖、扩散器）全部裸碳，不再喷漆。空力是红牛先进技术第一次把 F1 的整套方法搬到量产车上——底板与扩散器贡献的下压力远大于翼片本身，所以它在低速弯并不夸张，速度越高越"粘"。',
        },
        { id: 'glass', code: '02', name: '座舱盖与玻璃', en: 'CANOPY & GLAZING',
          label: '玻璃座舱', mass: 45, tag: '水滴形舱盖 · 极低迎风面积', labelOff: [-98, -18],
          explode: [0, 1.74, -1.26], anchor: [0, 0.52, -0.10],
          specs: [
            ['风挡', '单曲面 · 轻量化夹胶'],
            ['侧窗', '固定式 · 聚碳酸酯'],
            ['座舱', '2 座 · 四点式安全带'],
            ['进出', '鸥翼式舱盖'],
          ],
          note: '座舱被压成一个水滴：迎风面积越小，同样的功率就能推到更高的速度。为了让两位乘员在 1 070 mm 的车高里坐得下，座椅是直接成型在单体壳上的。',
        },
        { id: 'cool', code: '03', name: '排气与冷却系统', en: 'EXHAUST & COOLING',
          label: '排气与冷却', mass: 62, tag: '车头主水箱 · 等长头段 · 中置双出', labelOff: [-106, -6],
          explode: [0, 0.44, 0], anchor: [0, 0.48, -1.30],
          specs: [
            ['散热器', '车头主水箱 + 两侧机油冷却器'],
            ['进气', '车顶进气口 → 可变进气歧管'],
            ['排气', '等长头段 · 中置双出 · 钛合金'],
            ['催化器', '两支三元催化 · 每列缸一支'],
            ['尾管位置', '尾部中央偏上 · 扩散器上方'],
            ['风扇', '主水箱双风扇'],
          ],
          note: '自然吸气的 V12 不需要中冷，但 11 100 rpm 下的排气脉冲非常敏感：六合一等长头段把每一列缸的排气按点火顺序排好，靠脉冲本身把废气抽出去。尾管被抬到扩散器上方，是为了不打断尾部气流。',
        },
        { id: 'cabin', code: '04', name: '座舱内饰与安全件', en: 'CABIN & SAFETY',
          label: '座舱内饰', mass: 74, tag: '固定靠背座椅 · 四点式安全带 · 防滚环', labelOff: [-98, 20],
          explode: [0, -0.76, 0.94], anchor: [0, 0.44, 0.16],
          specs: [
            ['座椅', '2 座 · 碳纤维壳体 · 靠背固定'],
            ['安全带', '四点式 · 织带固定于单体壳'],
            ['方向盘', '赛车式小直径 · 无助力转向'],
            ['防滚结构', '单体壳内置防滚环 + 后撑'],
            ['隔热', '发动机舱与座舱之间双层隔热'],
            ['进出', '鸥翼门 · 门槛即单体壳边梁'],
          ],
          note: '为了在 1 070 mm 的车高里塞下两个人，座椅靠背是固定在单体壳上的、不可调，靠加厚坐垫垫片适配不同身高。座椅后方那道防滚环不是后加的赛部件，它直接长在碳纤维单体壳里。',
        },
        { id: 'fwheel', code: '05', name: '前轮总成（265/35 R18）', en: 'FRONT WHEELS',
          label: '前轮总成', mass: 70, tag: '265/35 R18 · 中央锁止', labelOff: [-92, -28],
          explode: [0, 0, 0], anchor: [0.68, 0.33, 1.34],
          specs: [
            ['轮胎规格', '265/35 R18'],
            ['轮辋', '锻造镁合金 · 中央锁止'],
            ['数量', '2（左前 / 右前）'],
          ],
          note: '18 寸的轮辋是为轮胎配方服务的：更小的轮辋意味着更厚的胎壁、更好的形变余量，这在只有 1 030 kg 的下压力机器上是必要的缓冲。',
        },
        { id: 'rwheel', code: '06', name: '后轮总成（325/30 R19）', en: 'REAR WHEELS',
          label: '后轮总成', mass: 95, tag: '325/30 R19 · 锻造镁合金', labelOff: [96, 28],
          explode: [0, 0, 0], anchor: [0.72, 0.33, -1.34],
          specs: [
            ['轮胎规格', '325/30 R19'],
            ['轮辋', '锻造镁合金 · 中央锁止'],
            ['数量', '2（左后 / 右后）'],
            ['驱动', '后轮驱动'],
          ],
          note: '后轮要同时承受 900 N·m 与巨大的下压力，所以用 325 的宽度；锻造镁合金轮辋把非簧载质量压到最低，让 DSSV 减振器能真的跟上路面。',
        },
        { id: 'engine', code: '07', name: '6.5 L V12 自然吸气', en: '6.5 L V12 NA · COSWORTH',
          label: 'V12 发动机', mass: 206, tag: '865 kW · 11 100 rpm', labelOff: [104, -22],
          explode: [-0.66, -0.28, -0.30], anchor: [0, 0.56, -0.62],
          specs: [
            ['型式', 'V12 – 65° 夹角 · 自然吸气'],
            ['排量', '6 498 cc（6.5 L）'],
            ['缸径 × 行程', '98.0 × 71.9 mm（超短行程）'],
            ['最大功率', '746 kW（1 000 PS）@ 10 500 rpm'],
            ['最大扭矩', '740 N·m @ 7 000 rpm'],
            ['红线转速', '11 100 rpm'],
            ['混动', 'KERS 式 · +160 bhp'],
            ['润滑', '干式油底壳 · 发动机作为受力构件'],
          ],
          note: '98 × 71.9 mm 是极端 oversquare：行程比缸径短 26 mm，活塞平均速度才 26 m/s，这是它能拉到 11 100 rpm 的原因。整台发动机直接作为后副车架的受力构件——后悬架不挂在车身上，挂在缸体与变速箱上，省掉了一整段副车架的重量。',
        },
        { id: 'drive', code: '08', name: '7 速序列式变速箱', en: '7-SPEED SEQUENTIAL',
          label: '序列式变速箱', mass: 88, tag: '换挡 < 50 ms · 后驱', labelOff: [98, -44],
          explode: [0.58, -0.32, -1.62], anchor: [0, 0.42, -1.34],
          specs: [
            ['变速箱', '7 速序列式（Ricardo）'],
            ['驱动形式', '后轮驱动 · 机械式限滑差速器'],
            ['换挡时间', '小于 50 ms'],
            ['离合器', '碳纤维三片式'],
            ['控制', '气动换挡鼓 + 方向盘拨片'],
          ],
          note: '序列箱没有 H 型挡槽，换挡鼓转一个角度就完成一次换挡——所以它比双离合还轻，也更快。代价是必须按顺序升降挡，不能跳挡；在赛道上是优点，在堵车时是酷刑。',
        },
        { id: 'brake', code: '09', name: '碳陶制动系统', en: 'CARBON-CERAMIC BRAKES',
          label: '制动系统', mass: 46, tag: '前 Ø390 / 后 Ø380 mm', labelOff: [92, 34],
          explode: [0, 0, 0], anchor: [0.60, 0.33, 1.30],
          specs: [
            ['制动器类型', '碳陶通风盘'],
            ['前盘 / 后盘', 'Ø390 mm / Ø380 mm'],
            ['卡钳', '前 6 活塞 · 后 4 活塞 单体'],
            ['100–0 km/h', '约 30 m'],
            ['质量', '四角合计 46 kg（含卡钳）'],
          ],
          note: 'Valkyrie 只有 1 030 kg，却要反复从 300 km/h 减到 80 km/h，制动系统的热负荷按整车动能算并不比 GT3 赛车低。碳陶盘在这里不只是减重，更是为了在连续重刹下不出现热衰退。',
        },
        { id: 'susp', code: '10', name: '推杆式悬架与转向', en: 'PUSHROD SUSPENSION',
          label: '推杆悬架', mass: 96, tag: '前后双叉臂 · Multimatic DSSV', labelOff: [-92, 44],
          explode: [0, -0.82, 0.42], anchor: [0, 0.28, 1.32],
          specs: [
            ['前 / 后悬架', '双叉臂 · 推杆式（pushrod）'],
            ['减振器', 'Multimatic DSSV（动态阻尼阀）'],
            ['布置', '减振器内置，不进入气流'],
            ['转向', '电动助力 · 赛车式齿条'],
            ['轮距 前 / 后', '1 700 / 1 650 mm'],
          ],
          note: '推杆式的意义不在"高级"，而在把减振器从轮边挪进车身：簧下质量更小、减振器不再挡在气流里。DSSV 用两组机械阀代替电磁阀，没有电控延迟，响应是纯液压的。',
        },
      ],
    },

    /* ---------------- 迈凯伦 P1 ----------------
       "hypercar 三杰"里唯一用液压主动悬架 + 可 DRS 尾翼的：
       916 PS 里只有 737 PS 来自内燃机，剩下 179 PS 是 IPAS 电机补的，
       所以它的加速曲线在中低速段比同等马力的纯燃油车更"顶"。
       数据来源：McLaren 官方规格页（干重 1 395 kg / 整备 1 490 kg）。 */
    p1: {
      id: 'p1', key: 'CAR_MODEL_P1', chip: 'P1',
      brand: 'MCLAREN', name: 'P1', tag: '3.8 V8 HYBRID · 916 PS',
      sub: '迈凯伦 P1 · 3.8 L V8 双涡轮 + IPAS 电机 · 916 PS / 900 N·m',
      title: 'MCLAREN P1 · 整车三维拆解工作台',
      L: 4.588, W: 1.946, H: 1.188, WB: 2.670,
      TRACK_F: 1.658 / 2, TRACK_R: 1.604 / 2,
      mass: 1490, massTxt: '1.49', power: 674, torque: 900,
      disp: 3.8, dispU: 'L V8 双涡轮 + 电机', layout: '中置后驱',
      teardown: false, paint: 'Carpaint', paintColor: 0xF2C21B,
      engine: 'v8', turbo: true, drive: 'seq',
      inner: ['engine', 'drive', 'susp', 'brake', 'cool', 'cabin'],
      brake: { xF: 0.829, xR: 0.802, zF: 1.335, zR: 1.335,
        yF: 0.330, yR: 0.345, rF: 0.327, rR: 0.349, calF: 6, calR: 4 },
      gears: [3.29, 2.16, 1.58, 1.23, 1.00, 0.84, 0.70], final: 3.90,
      rRear: 0.349, rFront: 0.327, redline: 8500, idle: 900, vmaxKmh: 350,
      sim: { aLat: 17.6, powerW: 680000, massKg: 1490, topMs: 97.2, accMax: 11.2, decelMax: 17.2, rollK: 0.0355, pitchK: 0.0195 },
      overview: [
        ['车身形式', '2 门 2 座 Coupé · 蝴蝶门 · 中置后驱'],
        ['结构', '碳纤维 MonoCage 单体壳（含车顶与电池舱）'],
        ['发动机', '3.8 L M838TQ V8 双涡轮 · 737 PS / 720 N·m'],
        ['电机', 'IPAS · 179 PS / 260 N·m · 4.7 kWh 电池'],
        ['综合输出', '916 PS / 900 N·m'],
        ['变速箱', '7 速 SSG 双离合'],
        ['0-100 / 0-300 km/h', '2.8 s / 16.5 s'],
        ['最高车速', '350 km/h（电子限速）'],
        ['干重 / 整备', '1 395 kg / 1 490 kg'],
        ['最大下压力', '约 600 kg（尾翼 DRS 收起时）'],
      ],
      intro: 'P1 是三台车里唯一把"赛道模式"做成一套完整机械动作的：液压悬架降低 50 mm、尾翼抬起、减振器变硬，同时电机把扭矩空洞填掉。<br>车身、车轮、玻璃来自真实 GLB；V8 双涡轮、7 速 SSG、碳陶制动、主动悬架、座舱与排气冷却按实车尺寸程序化重建。按 <b>E</b> 展开。',
      buckets: { paint: 'body', trim: 'body', chrome: 'body', light: 'body',
        dark: 'body', rubber: 'body', rim: 'body', glass: 'glass' },
      roleMap: {
        'Carpaint': 'paint',
        'Carpaint_Black': 'paint',
        'Carbon_Mult50': 'carbon',
        'INT_carbon': 'carbon',
        'Matte_Black': 'dark',
        'Plastics': 'dark',
        'INT_PLASTIC_Black': 'dark',
        'Tyre': 'rubber',
        'Mechanicals': 'dark',
        'Brake_Disk': 'dark',
        'Brake_Caliper': 'chrome',
        'Details': 'chrome',
        'Chrome': 'chrome',
        'Windows': 'glass',
        'Windows_alpha': 'glass',
        'Clear_Glass': 'glass',
        'Headlights': 'light',
        'Taillights': 'light',
        'Mirror': 'paint',
        'INT_Velvet': 'dark',
        'INT_Carpet': 'dark',
        'INT_Skin_A': 'dark',
        'INT_METAL_Aluminium': 'chrome',
        'INT_DISPLAY': 'light',
      },
      parts: [
        { id: 'body', code: '01', name: '碳纤维 MonoCage 与主动空力', en: 'MONOCAGE & ACTIVE AERO',
          label: '单体壳与空力', mass: 690, tag: 'MonoCage · 600 kg 下压力', labelOff: [-110, -48],
          explode: [0, 1.06, 0], anchor: [0, 0.72, 2.02],
          specs: [
            ['车身长度', '4 588 mm'],
            ['车身宽度', '1 946 mm（含镜 2 144 mm）'],
            ['车身高度', '1 188 mm'],
            ['轴距', '2 670 mm'],
            ['结构', '碳纤维 MonoCage，含车顶与电池舱'],
            ['主动尾翼', '液压驱动 · 可当 DRS 用'],
            ['最大下压力', '约 600 kg'],
            ['车门', '蝴蝶门（dihedral）'],
          ],
          note: 'MonoCage 和普通"碳纤维浴盆"的区别，是它把车顶、A 柱和电池舱一起做成了一个受力壳：整车扭转刚度来自这一件，而不是焊接起来的白车身。所以 P1 的车门可以做成蝴蝶式——门洞不是结构件。尾翼的液压作动有两套逻辑：刹车时立起来当空气刹车，直线全开减阻。',
        },
        { id: 'glass', code: '02', name: '座舱盖与玻璃', en: 'CANOPY & GLAZING',
          label: '玻璃座舱', mass: 42, tag: '单体壳一体式车顶', labelOff: [-96, -20],
          explode: [0, 1.70, -1.22], anchor: [0, 0.50, -0.08],
          specs: [
            ['风挡', '大曲面 · 轻量化夹胶'],
            ['侧窗', '固定式 · 深色'],
            ['后视', '无传统后窗 · 靠摄像头'],
            ['进出', '蝴蝶门'],
          ],
          note: '',
        },
        { id: 'cool', code: '03', name: '排气与冷却系统', en: 'EXHAUST & COOLING',
          label: '排气与冷却', mass: 96, tag: '中置排气 · 双中冷', labelOff: [104, -34],
          explode: [0, 0.28, -1.92], anchor: [0, 0.42, -1.60],
          specs: [
            ['排气', '不锈钢 · 中央双出（位于尾翼下方）'],
            ['中冷', '两侧进气 · 水冷中冷'],
            ['散热器', '前部双散热器 + 车顶进气'],
            ['电池冷却', '独立回路'],
          ],
          note: 'P1 把中冷做成水冷，是为了缩短进气管路：空气走的路越短，涡轮迟滞越小。代价是多一套水泵和水箱，这也是它干重比 12C 多了近 200 kg 的原因之一。',
        },
        { id: 'cabin', code: '04', name: '座舱内饰与安全件', en: 'CABIN & SAFETY',
          label: '座舱内饰', mass: 78, tag: '碳纤维桶椅 · 极简中控', labelOff: [-100, 22],
          explode: [0, 0.60, 0.58], anchor: [0, 0.48, -0.10],
          specs: [
            ['座椅', '碳纤维壳体桶椅 · 一体式头枕'],
            ['安全带', '四点式（赛道选装）'],
            ['仪表', 'TFT 数字仪表'],
            ['减重', '无隔音 · 无地毯 · 裸露碳纤维'],
          ],
          note: '',
        },
        { id: 'fwheel', code: '05', name: '前轮总成（245/35 R19）', en: 'FRONT WHEELS 9J × 19',
          label: '前轮', mass: 22, tag: '19 寸锻造 · 中心锁', labelOff: [-70, -56],
          explode: [0, 0.05, 2.02], anchor: [0, 0.34, 1.33],
          specs: [
            ['轮胎', '245/35 ZR19 Pirelli P Zero Corsa'],
            ['轮辋', '9J × 19 锻造铝 · 中心锁'],
            ['制动盘', 'Ø 390 mm 碳陶'],
            ['卡钳', '6 活塞 monobloc'],
          ],
          note: '',
        },
        { id: 'rwheel', code: '06', name: '后轮总成（315/30 R20）', en: 'REAR WHEELS 11.5J × 20',
          label: '后轮', mass: 24, tag: '315 宽胎 · 后驱', labelOff: [76, -54],
          explode: [0, 0.05, -2.02], anchor: [0, 0.35, -1.33],
          specs: [
            ['轮胎', '315/30 ZR20 Pirelli P Zero Corsa'],
            ['轮辋', '11.5J × 20 锻造铝 · 中心锁'],
            ['制动盘', 'Ø 380 mm 碳陶'],
            ['卡钳', '4 活塞 monobloc'],
          ],
          note: '',
        },
        { id: 'engine', code: '07', name: '3.8 L V8 双涡轮（M838TQ）', en: '3.8 L V8 TWIN-TURBO',
          label: 'V8 双涡轮', mass: 199, tag: '737 PS / 720 N·m', labelOff: [-96, -40],
          explode: [0, 0.56, -0.94], anchor: [0, 0.40, -0.60],
          specs: [
            ['排量', '3 799 cc · V8 90°'],
            ['缸径 × 行程', '93 × 69.9 mm'],
            ['增压', '双涡轮 · 1.4 bar'],
            ['功率', '737 PS @ 7 300 rpm'],
            ['扭矩', '720 N·m @ 4 000 rpm'],
            ['干式油底壳', '是 · 降低重心'],
            ['红线', '8 500 rpm'],
          ],
          note: '这台机器是迈凯伦自研的第一台量产发动机，缸体来自日产 GT-R 的 VR38 设计血统（Ricardo 代工），但缸头、曲轴、润滑全部重做。短行程（69.9 mm）是它能拉到 8500 rpm 的原因，代价是低转扭矩薄——所以需要 IPAS 电机在 2000 rpm 以下补扭矩。',
        },
        { id: 'drive', code: '08', name: '7 速 SSG 与 IPAS 混动模块', en: '7-SPEED SSG + IPAS',
          label: '变速箱与电机', mass: 132, tag: '双离合 · 179 PS 电机', labelOff: [98, -30],
          explode: [0, 0.34, -1.86], anchor: [0, 0.34, -1.02],
          specs: [
            ['变速箱', '7 速 SSG 双离合 · 换挡 < 50 ms'],
            ['电机', 'IPAS · 179 PS / 260 N·m'],
            ['电池', '4.7 kWh 锂离子 · 324 节'],
            ['纯电续航', '约 11 km'],
            ['驱动', '后驱'],
          ],
          note: 'IPAS 的电机直接接在变速箱输入端，不经过离合器：所以它可以在换挡的 50 ms 里继续输出扭矩，把涡轮泄压的那一下填平。这也是 P1 在出弯时"没有涡轮车那种空档"的原因。',
        },
        { id: 'brake', code: '09', name: '碳陶制动系统', en: 'CARBON-CERAMIC BRAKES',
          label: '碳陶制动', mass: 38, tag: 'Akebono · 100-0 30.2 m', labelOff: [86, 26],
          explode: [0, 0.82, 0.06], anchor: [0, 0.36, 1.33],
          specs: [
            ['前盘', 'Ø 390 mm × 36 mm 碳陶'],
            ['后盘', 'Ø 380 mm × 34 mm 碳陶'],
            ['前卡钳', '6 活塞 monobloc'],
            ['后卡钳', '4 活塞 monobloc'],
            ['100-0 km/h', '30.2 m'],
            ['冷却', '前保险杠导风管'],
          ],
          note: '',
        },
        { id: 'susp', code: '10', name: 'RaceActive 液压主动悬架', en: 'RACEACTIVE HYDRAULIC',
          label: '主动悬架', mass: 88, tag: '赛道模式降低 50 mm', labelOff: [-88, 30],
          explode: [0, 0.92, 0.02], anchor: [0, 0.32, 1.34],
          specs: [
            ['形式', '前后双叉臂 · 液压互联'],
            ['主动功能', '侧倾/俯仰刚度实时可调'],
            ['赛道模式', '车身降低 50 mm · 刚度 + 300%'],
            ['转向', '电液助力 · 液压齿条'],
            ['轮胎', 'P Zero Corsa 定制'],
          ],
          note: 'RaceActive 和普通自适应减振器的区别在于它是"液压互联"：四个轮的压力腔通过阀块连通，弯道里外侧的压力直接被导到内侧，等于用液压做了一根可变的防倾杆。赛道模式把车身压到离地 50 mm，下压力才吃得满。',
        },
      ],
    },

    /* ---------------- 科尼赛克 Jesko ----------------
       瑞典人的思路和布加迪相反：不求绝对马力，求"每一项都轻"。
       干重 1 320 kg 拖 1 600 PS（E85），推重比 0.83 kg/PS；
       9 速 LST 用多离合代替同步器，换挡是"接通下一个离合器"而不是"拨叉换挡"。 */
    jesko: {
      id: 'jesko', key: 'CAR_MODEL_JESKO', chip: 'Jesko',
      brand: 'KOENIGSEGG', name: 'JESKO', tag: '5.0 V8 TT · 1600 PS',
      sub: '科尼赛克 Jesko · 5.0 L V8 双涡轮 · 1 600 PS（E85）· 9 速 LST',
      title: 'KOENIGSEGG JESKO · 整车三维拆解工作台',
      L: 4.610, W: 2.030, H: 1.210, WB: 2.700,
      TRACK_F: 1.700 / 2, TRACK_R: 1.680 / 2,
      mass: 1420, massTxt: '1.42', power: 1177, torque: 1500,
      disp: 5.0, dispU: 'L V8 双涡轮', layout: '中置后驱',
      teardown: false, paint: 'paint1Mtlgreen', paintColor: 0x2F6B4F,
      flatBody: true,   /* 9 层重叠整车壳，拆解时整壳刚性平移，散开就成碎渣 */
      engine: 'v8', turbo: true, drive: 'seq',
      inner: ['engine', 'drive', 'susp', 'brake', 'cool', 'cabin'],
      brake: { xF: 0.850, xR: 0.840, zF: 1.350, zR: 1.350,
        yF: 0.345, yR: 0.360, rF: 0.347, rR: 0.364, calF: 6, calR: 4 },
      gears: [3.10, 2.20, 1.68, 1.32, 1.08, 0.90, 0.76, 0.64, 0.54], final: 3.60,
      rRear: 0.364, rFront: 0.347, redline: 8500, idle: 950, vmaxKmh: 480,
      sim: { aLat: 20.4, powerW: 1193000, massKg: 1420, topMs: 133.3, accMax: 13.8, decelMax: 18.2, rollK: 0.0320, pitchK: 0.0175 },
      overview: [
        ['车身形式', '2 门 2 座 Targa · 中置后驱'],
        ['结构', '碳纤维单体壳 + 铝蜂窝 · 65 000 N·m/°'],
        ['发动机', '5.0 L V8 双涡轮 · 平面曲轴'],
        ['输出', '1 280 hp（汽油）/ 1 600 hp（E85）· 1 500 N·m'],
        ['变速箱', '9 速 LST 多离合 · 90 kg'],
        ['干重 / 整备', '1 320 kg / 1 420 kg'],
        ['下压力', '250 km/h 时 800 kg · 最大 1 400 kg'],
        ['极速', '480 km/h 以上（Absolut 目标 500+）'],
        ['后轮转向', '主动式'],
      ],
      intro: 'Jesko 是"轻量化原教旨"的极端样本：同样 1 600 马力，布加迪要 1 995 kg，它只要 1 320 kg。9 速 LST 没有同步器，靠多组离合器直接接通目标挡位——所以它可以从 7 挡直接跳到 3 挡。<br>车身与车轮来自真实 GLB，V8 双涡轮、LST、碳陶制动、Triplex 悬架按实车重建。按 <b>E</b> 展开。',
      buckets: { paint: 'body', trim: 'body', chrome: 'body', light: 'body',
        dark: 'body', rubber: 'body', rim: 'body', glass: 'glass' },
      roleMap: {
        'paint1Mtlgreen': 'paint',
        'body1': 'paint',
        'body3': 'carbon',
        'body4': 'carbon',
        'body5': 'carbon',
        'body2': 'dark',
        'Carbon1': 'carbon',
        'Carbon1M': 'carbon',
        'EXT_WHEEL': 'rim',
        'rim1': 'rim',
        'rim_chrome': 'chrome',
        'rim_gold': 'chrome',
        'EXT_Disc': 'dark',
        'Coloured': 'dark',
        'Base': 'dark',
        'black': 'dark',
        'GlassMtl': 'glass',
        'GlassRedMtl': 'glass',
        'win_int': 'glass',
        'Lights': 'light',
        'light_ref': 'light',
        'lcd2': 'light',
        'lcd_cifra': 'light',
        'engine': 'chrome',
        'engine_o': 'dark',
        'eng_chrome': 'chrome',
        'eng_misc': 'dark',
        'ex_chrome': 'chrome',
        'radiator': 'dark',
        'Grille1A': 'dark',
        'Grille2A': 'dark',
        'Grille3A': 'dark',
        'Grille4A': 'dark',
        'Grille5A': 'dark',
        'Grille6A': 'dark',
        'Grille7A': 'dark',
        'alca': 'dark',
        'alca_steer': 'dark',
        'interior': 'dark',
        'interior_o': 'dark',
        'white_leather': 'dark',
        'wiper': 'dark',
        'mirrors': 'paint',
        'BadgeA': 'chrome',
        'BadgeB': 'chrome',
        'CalliperBadgeBMtl': 'chrome',
        'SpecularTintA': 'carbon',   /* 原模型把大片覆盖件刷成 0.8 灰 + 镜面金属 = 一块白板 */
        'InteriorTilling': 'dark',
      },
      parts: [
        { id: 'body', code: '01', name: '碳纤维单体壳与空力套件', en: 'CARBON MONOCOQUE & AERO',
          label: '单体壳与空力', mass: 660, tag: '65 000 N·m/° · 1 400 kg 下压力', labelOff: [-112, -48],
          explode: [0, 1.06, 0], anchor: [0, 0.72, 2.04],
          specs: [
            ['车身长度', '4 610 mm'],
            ['车身宽度', '2 030 mm'],
            ['车身高度', '1 210 mm'],
            ['轴距', '2 700 mm'],
            ['结构', '碳纤维单体壳 + 铝蜂窝夹层'],
            ['扭转刚度', '65 000 N·m/deg'],
            ['尾翼', '顶置双段式 · 主动'],
            ['下压力', '250 km/h 800 kg · 最大 1 400 kg'],
          ],
          note: 'Jesko 的尾翼没有装在车尾，而是架在车顶后方、由两根立柱吊着——这样翼面能吃到最干净的气流，还顺手当了后视镜支架。1 400 kg 下压力在 2 吨级的车里不算夸张，但它的车重只有 1.32 吨，所以下压力/车重比接近 1:1，弯里几乎不靠机械抓地。',
        },
        { id: 'glass', code: '02', name: '座舱盖与玻璃', en: 'CANOPY & GLAZING',
          label: '玻璃座舱', mass: 44, tag: '可拆硬顶 · Targa', labelOff: [-98, -20],
          explode: [0, 1.72, -1.24], anchor: [0, 0.50, -0.06],
          specs: [
            ['车顶', '可拆卸碳纤维硬顶'],
            ['风挡', '大倾角 · 轻量化夹胶'],
            ['侧窗', '固定式'],
            ['车门', 'dihedral synchro-helix（外旋 90°）'],
          ],
          note: 'Jesko 的车门是科尼赛克标志性的"螺旋门"：先向外推 90°，再向前转，占用的横向空间比剪刀门还小。代价是每扇门要两组铰链和一套补偿连杆，但门洞完整、上下车不用扭腰。',
        },
        { id: 'cool', code: '03', name: '排气与冷却系统', en: 'EXHAUST & COOLING',
          label: '排气与冷却', mass: 104, tag: 'Inconel 排气 · 顶置中冷', labelOff: [108, -34],
          explode: [0, 0.28, -1.94], anchor: [0, 0.42, -1.62],
          specs: [
            ['排气', 'Inconel 625 · 0.8 mm 壁厚'],
            ['排气歧管', '等长 · 陶瓷涂层'],
            ['中冷', '顶置空空中冷'],
            ['散热', '两侧大开口 + 车顶进气'],
          ],
          note: '0.8 mm 壁厚的 Inconel 排气管是这台车最"不讲成本"的地方：钛太脆、不锈钢太重，只有镍基合金能在 900°C 下做到这么薄。整段排气焊完不到 8 kg。',
        },
        { id: 'cabin', code: '04', name: '座舱内饰与安全件', en: 'CABIN & SAFETY',
          label: '座舱内饰', mass: 72, tag: 'Alcantara · 数字仪表', labelOff: [-102, 22],
          explode: [0, 0.60, 0.56], anchor: [0, 0.48, -0.12],
          specs: [
            ['座椅', '碳纤维壳体 · Alcantara 包覆'],
            ['方向盘', '平底 · 集成换挡与模式旋钮'],
            ['仪表', '5 英寸智能数显 + 9 英寸中控'],
            ['空调', '保留（唯一"不赛道"的配置）'],
          ],
          note: '',
        },
        { id: 'fwheel', code: '05', name: '前轮总成（265/35 R20）', en: 'FRONT WHEELS 9.5J × 20',
          label: '前轮', mass: 23, tag: '20 寸锻造 · 中心锁', labelOff: [-72, -56],
          explode: [0, 0.05, 2.04], anchor: [0, 0.35, 1.35],
          specs: [
            ['轮胎', '265/35 R20 Michelin Pilot Sport Cup 2'],
            ['轮辋', '9.5J × 20 锻造铝 · 中心锁'],
            ['可选', 'Aircore 碳纤维轮毂（减重 40%）'],
            ['卡钳', '6 活塞 · 碳陶盘'],
          ],
          note: '',
        },
        { id: 'rwheel', code: '06', name: '后轮总成（325/30 R21）', en: 'REAR WHEELS 12J × 21',
          label: '后轮', mass: 26, tag: '21 寸 · 325 宽胎', labelOff: [78, -54],
          explode: [0, 0.05, -2.04], anchor: [0, 0.36, -1.35],
          specs: [
            ['轮胎', '325/30 R21 Michelin Pilot Sport Cup 2'],
            ['轮辋', '12J × 21 锻造铝 · 中心锁'],
            ['后轮转向', '主动式 · 低速反相 / 高速同相'],
            ['卡钳', '4 活塞 · 碳陶盘'],
          ],
          note: '',
        },
        { id: 'engine', code: '07', name: '5.0 L V8 双涡轮', en: '5.0 L V8 TWIN-TURBO',
          label: 'V8 双涡轮', mass: 189, tag: '1 600 PS（E85）· 8 500 rpm', labelOff: [-98, -40],
          explode: [0, 0.56, -0.96], anchor: [0, 0.40, -0.62],
          specs: [
            ['排量', '5 065 cc · V8 90°'],
            ['缸径 × 行程', '92 × 95.25 mm'],
            ['曲轴', '平面曲轴 · 12.5 kg（全球最轻 V8 曲轴之一）'],
            ['增压', '双涡轮 · 1.7 bar（E85 2.2 bar）'],
            ['功率', '1 280 hp 汽油 / 1 600 hp E85 @ 7 800 rpm'],
            ['扭矩', '1 500 N·m @ 5 100 rpm'],
            ['红线', '8 500 rpm'],
            ['干重', '189 kg'],
          ],
          note: '平面曲轴（flat-plane）是它和布加迪 W16 最大的理念差别：平面曲轴让两列缸均匀交替点火，排气脉冲不打架，才能用大涡轮又不迟滞，同时能拉到 8500 rpm。代价是振动大、声浪尖——所以它听上去像两台四缸串在一起，而不是"咕噜咕噜"的十字曲轴声。',
        },
        { id: 'drive', code: '08', name: '9 速 Light Speed Transmission', en: '9-SPEED LST',
          label: '9 速 LST', mass: 90, tag: '多离合 · 无同步器', labelOff: [100, -30],
          explode: [0, 0.34, -1.88], anchor: [0, 0.34, -1.04],
          specs: [
            ['结构', '9 速多离合 · 无同步器'],
            ['重量', '90 kg'],
            ['长度', '比 7 速 DCT 短约 50%'],
            ['换挡', '任意挡位直跳（7→3 无需逐挡）'],
            ['驱动', '后驱'],
          ],
          note: 'LST 的核心不是"更快"，而是"没有挡位顺序"：每个挡位都有自己的离合器片组，换挡等于松开一组、压紧另一组，不需要拨叉在轴上滑动。所以它能 7 挡直接跳 3 挡——赛道里刹车区末尾最常用的一下。',
        },
        { id: 'brake', code: '09', name: '碳陶制动系统', en: 'CARBON-CERAMIC BRAKES',
          label: '碳陶制动', mass: 40, tag: '前 6 后 4 活塞', labelOff: [88, 26],
          explode: [0, 0.84, 0.06], anchor: [0, 0.37, 1.35],
          specs: [
            ['前盘', 'Ø 397 mm 碳陶 · 通风'],
            ['后盘', 'Ø 380 mm 碳陶 · 通风'],
            ['前卡钳', '6 活塞 monobloc'],
            ['后卡钳', '4 活塞 monobloc'],
            ['冷却', '轮拱内导风 + 轮毂散热槽'],
          ],
          note: '',
        },
        { id: 'susp', code: '10', name: 'Triplex 悬架与主动后轮转向', en: 'TRIPLEX & ACTIVE RWS',
          label: 'Triplex 悬架', mass: 92, tag: '第三阻尼器 · 主动后转', labelOff: [-90, 30],
          explode: [0, 0.92, 0.02], anchor: [0, 0.33, 1.35],
          specs: [
            ['形式', '前后双叉臂'],
            ['Triplex', '后悬架多一只第三阻尼器，抑制加速下沉'],
            ['后轮转向', '主动式 · 最大 ±3°'],
            ['离地间隙', '70-100 mm（前举升 +50 mm）'],
          ],
          note: 'Triplex 是科尼赛克用了几代的老配方：在后悬架左右之间再串一只阻尼器，专门管"加速时车尾往下坐"这一个自由度。主动后轮转向在低速时反相（缩小转弯直径到 11 m），高速时同相（变相延长轴距）。',
        },
      ],
    },
  };

  /* LAB-CARS v2 · 参数自洽 + 3 台真实新车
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
        const side = (parseInt(code, 10) % 2 === 0) ? -1 : 1;
        return { id: id, code: code, name: name, en: en, label: label, mass: 0,
          tag: tag, labelOff: [side * 94, -22], explode: ex, anchor: an,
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
      engine: 'v16', drive: 'awd',   /* LAB-AUDIO-ENGINE v1: 8.3 L V16 自吸 */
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

  let ACTIVE = 'ferrari';
  let CAR = CARS[ACTIVE];

  /* 外部 GLB 的零件 → 总成映射（仅法拉利模型提供这套材质命名） */
  const GLB_BODY = ['body', 'trim', 'plastic_gray', 'carbon fibre', 'yellow_trim', 'blue', 'grills', 'wipers', 'metal'];
  const GLB_EXTER = ['glass', 'chrome', 'lights', 'leds', 'lights_red'];
  const GLB_CABIN = ['leather', 'interior_dark', 'interior_light', 'carpet', 'carbon_fibre_trim',
    'steering_carbon', 'steering_leather', 'steering_metal', 'steering_centre', 'steering_column',
    'steering_trim', 'steering_red_lights'];
  const GLB_BRAKE = ['brakes', 'brake', 'nuts'];

  let W = window.innerWidth, H = window.innerHeight;
  let renderer, scene, camera, clock, raycaster;
  /* 赛道模式：整车挂到 carRoot 下，carTilt 只负责俯仰/侧倾 */
  let carRoot, carTilt, studio, studioLights, mode = 'studio';
  const pointerNDC = new THREE.Vector2();
  const canvas = document.getElementById('c');

  const M = {};
  const textures = {};
  const modules = [];
  const partsById = new Map();
  const pickables = [];
  let engineModule = null;
  /* 装配状态下被车身壳体完全包住的总成：拆解时才显示。
     Chiron / Valkyrie 的制动盘也藏在轮辋里，所以按车型给不同的清单。 */
  const INNER = ['engine', 'drive', 'susp', 'elec', 'cool', 'cabin'];
  function isInner(id) {
    const c = CARS[ACTIVE];
    return (c.inner || INNER).indexOf(id) >= 0;
  }

  /* ============================================================
     01 · 总成数据
     ============================================================ */
  const PARTS = [
    {
      id: 'body', code: '01', name: '车身壳体与覆盖件', en: 'BODY SHELL & PANELS',
      label: '车身壳体', mass: 285, tag: '4527 × 1937 × 1211', labelOff: [92, -34],
      explode: [0, 0.85, 0], anchor: [0, 0.55, 0],
      specs: [
        ['车身形式', '2 门 2 座 Spider · 折叠硬顶 · 中后置 V8'],
        ['长 × 宽 × 高', '4527 × 1937 × 1211 mm'],
        ['轴距', '2650 mm'],
        ['轮距 前 / 后', '1672 / 1606 mm'],
        ['干重', '1430 kg（Spider 敞篷结构 +50 kg）'],
        ['质量分布 前 / 后', '42% / 58%'],
        ['风阻系数 Cd', '0.33'],
        ['下压力', '140 kg @ 200 km/h · 360 kg @ 极速'],
        ['结构', '模块化铝合金底盘 · 新合金 + 热成型'],
        ['油箱 / 行李厢', '86 L / 230 L'],
      ],
      note: '458 的底盘是在传统铝合金之外加入新合金与航空级高电阻铝合金，并用热成型工艺制造；扭转刚性比 F430 提升 15%，车身刚性提升 5%。尾部的三道导流片与底部的气动弹性小翼负责在极速下把下压力推到 360 kg。',
    },
    {
      id: 'exter', code: '02', name: '玻璃、镀铬与灯组', en: 'GLAZING · CHROME · LIGHTS',
      label: '外饰与灯组', mass: 95, tag: 'LED · 双氙气 · 气动组件', labelOff: [96, -8],
      explode: [0, 2.95, 0], anchor: [0, 0.70, 0.30],
      specs: [
        ['风挡与侧窗', '夹层玻璃 · 前后风挡 + 侧窗'],
        ['外后视镜', '电动调节 · 车身同色壳体'],
        ['镀铬饰件', '排气尾喉 · 侧进气口饰框'],
        ['前灯组', '双氙气主灯 + LED 日间行车灯'],
        ['尾灯组', 'LED 尾灯 + 高位制动灯'],
        ['气动组件', '气动弹性小翼 · 尾部三道导流片'],
      ],
      note: '458 的外形由 Pininfarina 与 Centro Stile Ferrari 共同完成，几乎所有开口都是气动需求的结果：前脸两侧的进气口给散热器，尾部的导流片负责导出发动机舱热气并产生下压力。',
    },
    {
      id: 'cabin', code: '03', name: '座舱与内饰', en: 'COCKPIT & INTERIOR',
      label: '座舱内饰', mass: 145, tag: '2 座 · 碳纤维 · Manettino', labelOff: [100, 14],
      explode: [0, 2.15, -0.20], anchor: [0, 0.70, 0.10],
      specs: [
        ['座位', '2 座 · 真皮运动座椅'],
        ['方向盘', '集成全部控制 · 含 Manettino 旋钮'],
        ['中控', '铝铸件 F1 换挡面板'],
        ['饰件', '碳纤维内饰件'],
        ['空调', '双区自动空调'],
        ['仪表', '中央大转速表 · 铝制结构'],
      ],
      note: '458 把方向灯与雨刷拨杆全部挪到方向盘上，驾驶员双手不用离开方向盘即可完成所有操作；仪表板分为两层贝壳形结构，中央铝制结构容纳主要仪表，副驾侧有一块独立显示屏。',
    },
    {
      id: 'fwheel', code: '04', name: '前轮总成（235/35 ZR20）', en: 'FRONT WHEELS 8.5J × 20',
      label: '前轮总成', mass: 62, tag: '235/35 ZR20 · Ø672 mm', labelOff: [-92, -26],
      explode: [0, 0, 0], anchor: [0.62, 0.32, 1.30],
      specs: [
        ['轮胎规格', '235/35 ZR20'],
        ['轮辋', '8.5J × 20 铝合金锻造'],
        ['轮胎外径', '约 672 mm'],
        ['数量', '2（左前 / 右前）'],
        ['转向节', '铝合金双叉臂安装座'],
      ],
      note: '前轮比后轮窄 60 mm，是为了让转向更轻快、减少前轴的水滑倾向；锻造轮辋把非簧载质量压到最低，让 SCM2 减振器对路面细节的响应更快。',
    },
    {
      id: 'rwheel', code: '05', name: '后轮总成（295/35 ZR20）', en: 'REAR WHEELS 10.5J × 20',
      label: '后轮总成', mass: 76, tag: '295/35 ZR20 · Ø714 mm', labelOff: [-96, 26],
      explode: [0, 0, 0], anchor: [0.66, 0.32, -1.30],
      specs: [
        ['轮胎规格', '295/35 ZR20'],
        ['轮辋', '10.5J × 20 铝合金锻造'],
        ['轮胎外径', '约 714 mm'],
        ['数量', '2（左后 / 右后）'],
        ['驱动', '后轮驱动 · 经 E-Diff3 电子差速器'],
      ],
      note: '295 的后胎宽用来把 540 N·m 落到地面；后轮外径比前轮大约 42 mm，是原厂设定的前后滚动半径差，配合质量分布 42/58 让车在极限时呈现轻微转向过度而非推头。',
    },
    {
      id: 'brake', code: '06', name: 'CCM 碳陶制动系统', en: 'CARBON-CERAMIC BRAKES',
      label: '制动系统', mass: 58, tag: '前 Ø398 · 后 Ø360 mm', labelOff: [92, 34],
      explode: [0, 0, 0], anchor: [0.62, 0.32, 1.30],
      specs: [
        ['制动器类型', 'CCM 碳陶通风盘（钻孔）'],
        ['前盘 / 厚度', 'Ø398 × 36 mm'],
        ['后盘 / 厚度', 'Ø360 × 32 mm'],
        ['卡钳', '前 6 活塞 · 后 4 活塞 铝制单体'],
        ['100–0 km/h', '32.5 m'],
        ['200–0 km/h', '128 m'],
        ['电子系统', '高性能 ABS · E-Diff3 · F1-Trac'],
      ],
      note: '碳陶盘比同尺寸铸铁盘轻约 50%，且几乎不存在热衰减——连续高强度制动下踏板行程与制动力保持稳定，这对一台可以反复做 200–0 km/h 制动的车是硬指标。',
    },
    {
      id: 'engine', code: '07', name: '4.5 L F136 F V8 自然吸气发动机', en: '4.5 L F136 F V8 NA',
      label: 'V8 发动机', mass: 218, tag: '419 kW · 540 N·m · 9000 rpm', labelOff: [104, -18],
      explode: [0, -0.45, -0.28], anchor: [0, 0.66, -0.62],
      specs: [
        ['型式', 'V8 – 90° · 平面曲轴 · 自然吸气'],
        ['排量', '4499 cc（4.5 L）'],
        ['缸径 × 行程', '94.0 × 81.0 mm'],
        ['压缩比', '12.5 : 1'],
        ['配气', 'DOHC · 每缸 4 气门'],
        ['供油', '缸内直喷（GDI）'],
        ['最大功率', '570 CV / 419 kW @ 9000 rpm'],
        ['最大扭矩', '540 N·m @ 6000 rpm'],
        ['扭矩平台', '3250 rpm 起输出 80% 扭矩'],
        ['比功率 / 红线', '127 CV/L · 9000 rpm'],
      ],
      note: '这台 F136 F 是最后一批大排量自然吸气 V8 之一。94 × 81 mm 的短行程配 12.5 压缩比，让它可以拉到 9000 rpm；平面曲轴带来独特的排气脉冲与声浪，代价是需要更精细的减振。它拿过 2011 年「最佳性能发动机」和「4 L 以上排量组最佳发动机」两项大奖。',
    },
    {
      id: 'drive', code: '08', name: '7 速 F1 双离合变速箱', en: '7-SPEED F1 DCT',
      label: '变速箱', mass: 132, tag: '0–100 3.4 s · >320 km/h', labelOff: [96, -46],
      explode: [0, -0.45, -1.50], anchor: [0, 0.55, -1.42],
      specs: [
        ['变速箱', '7 速 F1 双离合（DCT）'],
        ['驱动形式', '中置后驱'],
        ['0–100 km/h', '< 3.4 s'],
        ['最高车速', '> 320 km/h'],
        ['综合油耗', '13.3 L/100 km'],
        ['CO₂ 排放', '320 g/km'],
        ['质量功率比', '2.42 kg/CV'],
      ],
      note: '双离合的换挡间隙只有几十毫秒，动力几乎不中断，这是 458 能把 570 CV 全部用在加速上的关键；7 个挡位也让高速巡航转速压低，把一台 4.5 L 自然吸气机器的综合油耗降到 13.3 L/100 km。',
    },
    {
      id: 'susp', code: '09', name: '悬架与转向系统', en: 'SUSPENSION & STEERING',
      label: '悬架转向', mass: 118, tag: '前双叉臂 · 后多连杆 · SCM2', labelOff: [-88, 44],
      explode: [0, -0.35, 0], anchor: [0, 0.28, 1.30],
      specs: [
        ['前悬架', '双叉臂式独立悬架'],
        ['后悬架', '多连杆式独立悬架'],
        ['减振', 'SCM2 磁流变减振器'],
        ['稳定杆', '前后横向稳定杆'],
        ['转向', '齿条齿轮式'],
      ],
      note: 'SCM2 磁流变减振器里的液体含磁性颗粒，磁场改变时黏度在毫秒级变化，所以同一套硬件既能在街道上柔软，也能在赛道上把车身牢牢按住——这是 458 在舒适与极限之间取得平衡的核心。',
    },
    {
      id: 'elec', code: '10', name: '电气、散热与排气', en: 'ELECTRICAL · COOLING · EXHAUST',
      label: '电气排气', mass: 191, tag: 'E-Diff3 · F1-Trac · 中置三出', labelOff: [-92, -46],
      explode: [0, -0.20, 0], anchor: [0, 0.35, -1.90],
      specs: [
        ['电子差速器', 'E-Diff3'],
        ['牵引力控制', 'F1-Trac'],
        ['制动辅助', '高性能 ABS'],
        ['散热', '前散热器 + 左右侧散热器'],
        ['排气', '不锈钢中段 + 中置三出尾段'],
        ['电池 / ECU', '12 V 蓄电池 · 双 ECU 模块'],
      ],
      note: 'E-Diff3 与 F1-Trac 是同一套控制逻辑的两端：前者在出弯时主动分配左右后轮扭矩，后者在打滑初期就介入而不是等到完全失控。前散热器负责水温，左右两个侧散热器负责机油与变速箱油——中置布局把散热面积摊到了三个位置。',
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
    const brakeMap = tex(discCanvas(), 1, 1);
    textures.contact = tex(contactCanvas(), 1, 1);

    /* — 金属饰件 / 排气 / 碳纤维 — */
    M.chrome = new THREE.MeshStandardMaterial({ color: 0xdde4ea, metalness: 1, roughness: 0.05, envMapIntensity: 2.6 });
    M.chromeDark = new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 1, roughness: 0.18 });
    M.trim = new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.5, roughness: 0.45 });
    M.exhaust = new THREE.MeshStandardMaterial({ color: 0x7a6f63, metalness: 0.82, roughness: 0.50, envMapIntensity: 0.6 });
    M.carbon = new THREE.MeshPhysicalMaterial({ map: carbon, roughness: 0.5, metalness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    /* 大面积碳件：加密织纹重复，避免 UV 拉伸成灰板 */
    const carbonFine = tex(carbonCanvas(), 26, 26);
    M.diffCarbon = new THREE.MeshPhysicalMaterial({ map: carbonFine, color: 0xffffff, roughness: 0.58, metalness: 0.12, clearcoat: 0.12, clearcoatRoughness: 0.5 });

    M.radiator = new THREE.MeshStandardMaterial({ color: 0x1b1e22, metalness: 0.85, roughness: 0.5 });
    M.radCore = new THREE.MeshStandardMaterial({ color: 0x33383e, metalness: 0.78, roughness: 0.55 });
    M.battBox = new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.35, roughness: 0.62 });
    M.shaft = new THREE.MeshStandardMaterial({ color: 0x50565e, metalness: 1, roughness: 0.3 });

    /* 内部总成专用：铸铝 / 红色皱漆 / 线束 / 隔热板 / 接插件 */
    M.castAlu = new THREE.MeshStandardMaterial({ color: 0x767d85, metalness: 0.52, roughness: 0.68 });
    M.castAlu2 = new THREE.MeshStandardMaterial({ color: 0x535a62, metalness: 0.45, roughness: 0.72, side: THREE.DoubleSide });
    M.alu = new THREE.MeshStandardMaterial({ color: 0xa8afb7, metalness: 0.82, roughness: 0.40, envMapIntensity: 1.0 });
    M.redCrackle = new THREE.MeshStandardMaterial({ color: 0x8d1a12, metalness: 0.22, roughness: 0.74 });
    M.coil = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.4, roughness: 0.55 });
    M.shield = new THREE.MeshStandardMaterial({ color: 0x9ba2a9, metalness: 0.96, roughness: 0.40, side: THREE.DoubleSide });
    M.hose = new THREE.MeshStandardMaterial({ color: 0x121316, metalness: 0.05, roughness: 0.88 });
    M.braid = new THREE.MeshStandardMaterial({ color: 0x8a8378, metalness: 0.9, roughness: 0.46 });
    M.ecu = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.55, roughness: 0.46 });
    M.connector = new THREE.MeshStandardMaterial({ color: 0x191b1f, metalness: 0.3, roughness: 0.62 });

    /* 轮胎兜底材质：模型贴图丢失后 baseColorFactor 变成近白，胎面会渲染成白圈 */
    M.tire = new THREE.MeshStandardMaterial({ color: 0x121316, metalness: 0.02, roughness: 0.94, side: THREE.DoubleSide });

    M.susp = new THREE.MeshStandardMaterial({ color: 0x565c64, metalness: 0.95, roughness: 0.38 });
    M.suspDark = new THREE.MeshStandardMaterial({ color: 0x2a2e34, metalness: 0.8, roughness: 0.45 });

    M.brakeDisc = new THREE.MeshStandardMaterial({ map: brakeMap, metalness: 0.9, roughness: 0.42 });
    /* 碳陶盘：比铸铁/钢盘暗得多，金属度也要低，否则会被影棚灯打成白盘 */
    M.carbonDisc = new THREE.MeshStandardMaterial({ map: brakeMap, color: 0x303338, metalness: 0.22, roughness: 0.74 });



    M.sensor = new THREE.MeshStandardMaterial({ color: 0x1c2026, metalness: 0.7, roughness: 0.35 });

    /* 座舱内饰专用：皮革 / 麂皮 / 安全带织带 / 防滚结构钢管 */
    M.leather = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.12, roughness: 0.64 });
    M.alcantara = new THREE.MeshStandardMaterial({ color: 0x1a1d22, metalness: 0.04, roughness: 0.95 });
    /* 全黑的座舱在暗场影棚里会糊成一团，坐垫与靠背中心用一张浅色蒙皮拉开层次 */
    M.leatherTan = new THREE.MeshStandardMaterial({ color: 0x8a7a63, metalness: 0.06, roughness: 0.72 });
    M.webbing = new THREE.MeshStandardMaterial({ color: 0x8f2019, metalness: 0.06, roughness: 0.86, side: THREE.DoubleSide });
    M.cage = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, metalness: 0.92, roughness: 0.34 });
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

  /* ============================================================
     05 · 外部 GLB 模型：解析 → 按零件名分组 → 自适应归一
     不依赖 GLTFLoader（file:// 下 ES module 会被 CORS 拦），
     自己解 GLB 的 header / JSON chunk / BIN chunk。
     ============================================================ */

  function b64ToBytes(b64) {
    const bin = atob(b64), n = bin.length;
    const u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  function nearDefault(c) {
    return Math.abs(c[0] - 0.8) < 0.03 && Math.abs(c[1] - 0.8) < 0.03 && Math.abs(c[2] - 0.8) < 0.03;
  }

  /* 材质：GLB 原 PBR 值 + 按名称做车漆 / 镀铬 / 玻璃增强
     新模型（Chiron / Valkyrie）没有语义化材质名，改用打包时算出的 role */
  function makeMat(m, spec) {
    const p = m.pbrMetallicRoughness || {};
    const c = p.baseColorFactor || [0.8, 0.8, 0.8, 1];
    let role = m.role || '';
    /* 打包时的车漆判定按面积投票，双色车身上会投给面积更大的那块黑色。
       车型表里给了权威材质名就以它为准，原来的 paint 降级为普通饰件。 */
    if (spec && spec.paint) {
      if (m.name === spec.paint) role = 'paint';
      else if (role === 'paint') role = 'carbon';   // 双色车身的另一半通常是亮面碳纤维
    }
    /* 按材质名直接指定角色：面积投票对"大面积纯黑件"几乎必错，
       Valkyrie 的车身覆盖件全被判成 rubber（哑黑、无反射），整车糊成一团 */
    if (spec && spec.roleMap && spec.roleMap[m.name]) role = spec.roleMap[m.name];
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(c[0], c[1], c[2]).convertSRGBToLinear(),
      metalness: p.metallicFactor === undefined ? 0.2 : p.metallicFactor,
      roughness: p.roughnessFactor === undefined ? 0.8 : p.roughnessFactor,
      transparent: c[3] < 1,
      opacity: c[3],
      side: THREE.DoubleSide,
    });
    mat.userData.role = role;
    mat.userData.srcName = m.name || '';
    mat.userData.glbKey = (m.name || '').toLowerCase().replace(/[\s\-]+/g, '_');

    if (role === 'paint') {
      /* 金属度别拉到 0.8 以上：影棚 HDRI 下会变成一面镜子，
         深色车漆（Valkyrie 的深蓝）会碎成一块块反光斑 */
      /* 车型表可以强制车漆色：P1 的原模型是紫色、Jesko 是白身绿漆，
         与官方配色对不上。贴图丢了以后颜色是唯一能"说清这是哪台车"的线索。 */
      if (spec && spec.paintColor) mat.color.setHex(spec.paintColor);
      mat.metalness = 0.42; mat.roughness = 0.36;
      mat.clearcoat = 0.45; mat.clearcoatRoughness = 0.16; mat.envMapIntensity = 0.75;
      if (Math.max(c[0], c[1], c[2]) < 0.16) {
        /* 近黑车漆（Valkyrie 的深蓝裸碳）：金属度一高就成了镜子，
           影棚 HDRI 会在车身上打出一片银灰斑。改成"深色清漆"——
           金属度压到 0.1 让颜色沉下去，靠 clearcoat 给锐利高光 */
        mat.metalness = 0.12; mat.roughness = 0.26;
        mat.clearcoat = 0.90; mat.clearcoatRoughness = 0.10;
        mat.envMapIntensity = 0.85;
      }
    } else if (role === 'glass') {
      /* 有些模型把玻璃刷成不透明纯黑（Valkyrie 的侧窗就是 a=1），
         直接按 alpha 渲染会出现一块黑板，所以统一给一层薄透明 */
      mat.metalness = 0.10; mat.roughness = 0.055; mat.envMapIntensity = 1.05;
      mat.transparent = true; mat.opacity = clamp(c[3] * 0.72, 0.20, 0.52);
      mat.depthWrite = false;
    } else if (role === 'carbon') {
      /* GLB 里这类件常见 metalness 0.77 / roughness 0.0 ——在影棚里就是一面纯镜子，
         车顶和尾翼会反射成一块白板。给亮面碳纤维的真实参数。 */
      mat.metalness = 0.14; mat.roughness = 0.40;
      mat.clearcoat = 0.22; mat.clearcoatRoughness = 0.28; mat.envMapIntensity = 0.40;
      mat.color.setHex(0x1b1e23);
    } else if (role === 'chrome' || role === 'rim') {
      mat.metalness = 0.98; mat.roughness = role === 'rim' ? 0.26 : 0.09;
      mat.envMapIntensity = 1.9;
    } else if (role === 'rubber') {
      mat.metalness = 0.02; mat.roughness = 0.94;
      mat.color.setHex(0x131417);
    } else if (role === 'dark') {
      mat.metalness = Math.min(mat.metalness, 0.55); mat.roughness = Math.max(mat.roughness, 0.42);
    } else if (role === 'trim' && nearDefault(c)) {
      if (m._wheel) {
        /* 轮辋 / 辐条也常被导成 0.8 默认灰、roughness 0。压深会变成一块黑饼，
           保留金属中灰并给一个粗糙度下限，辐条才读得出来。 */
        mat.color.setHex(0xa2a7ad);
        mat.metalness = 0.66;
        mat.roughness = Math.max(0.26, mat.roughness);
      } else {
        /* 0.8 灰是 glTF 的默认底色：这些件本来靠贴图给色，贴图丢了就是一片惨白 */
        mat.color.setHex(0x24262a); mat.metalness = 0.35; mat.roughness = 0.46;
      }
    } else if (role === 'light') {
      mat.metalness = 0.30; mat.roughness = 0.14;
      mat.emissive = new THREE.Color(0x140604);
      mat.emissiveIntensity = 1;
    }

    const nm = m.name || '';
    /* 材质名归一：法拉利 458 的 GLB 用小写下划线（leather / interior_light /
       carbon_fibre_trim），Chiron / Valkyrie 用大驼峰（Interior_light / Carpet）。
       下面原来那串 `nm === 'Carpet'`、`/Leather|Interior/` 全是大小写敏感的，
       对法拉利一条都不命中 —— 结果皮革、地毯、碳纤维饰条全按原始 baseColorFactor
       渲染，深色内饰被影棚 HDRI 照成一片均匀中灰，座椅糊在灰壳里看不出来。 */
    const key = mat.userData.glbKey;
    if (key === 'leather' || key === 'steering_leather') {
      /* 真皮：压深到近黑棕，环境反射降到 0.4 —— 全反射会把深棕提亮成灰 */
      mat.color.setHex(0x3a332c);
      mat.metalness = 0.0; mat.roughness = 0.72; mat.envMapIntensity = 0.45;
    } else if (key === 'interior_light') {
      /* 458 内饰的浅色蒙皮（坐垫中心、门板内衬）：真车是棕褐。素材里它是 0.14 的
         中灰，跟碳纤维饰条同色 → 整座舱读起来就是"没上色的灰模"。
         取暗驼而非米白：这层在 GLB 里覆盖了整片门板与顶棚内衬，提太亮会变成
         一块塑料驼色大板，反而更假 */
      mat.color.setHex(0x4a4038);
      mat.metalness = 0.0; mat.roughness = 0.82; mat.envMapIntensity = 0.32;
    } else if (key === 'interior_dark') {
      mat.color.setHex(0x2a2d33);
      mat.metalness = 0.0; mat.roughness = 0.88; mat.envMapIntensity = 0.42;
    } else if (key === 'carpet') {
      mat.color.setHex(0x1e2126);
      mat.metalness = 0.0; mat.roughness = 0.96; mat.envMapIntensity = 0.34;
    } else if (key === 'carbon_fibre_trim' || key === 'steering_carbon' || key === 'carbon_fibre') {
      /* 碳纤维饰条在素材里是 0.80 亮灰（颜色本该由编织贴图给，而 CARM 只留
         baseColorFactor）—— 不压深就是一根根浅灰塑料条 */
      mat.color.setHex(0x1b1e23);
      mat.metalness = 0.30; mat.roughness = 0.42;
      mat.clearcoat = 0.25; mat.clearcoatRoughness = 0.30; mat.envMapIntensity = 0.55;
    } else if (key === 'plastic_gray') {
      mat.color.setHex(0x2c2f33);
      mat.metalness = 0.10; mat.roughness = 0.86; mat.envMapIntensity = 0.45;
    } else if (nm === 'Body_Color') {
      /* 原先 metalness 0.88 + envMap 2.1 + clearcoat 1 在影棚里严重过曝，
         右后翼子板会糊成一片白。真实的 458 车漆是"带清漆的金属漆"：
         底色承担颜色、清漆层只负责一道窄高光。 */
      mat.metalness = 0.46; mat.roughness = 0.30;
      mat.clearcoat = 0.62; mat.clearcoatRoughness = 0.09; mat.envMapIntensity = 0.80;
    } else if (nm === 'metal_chrome') {
      mat.metalness = 0.95; mat.roughness = 0.11; mat.envMapIntensity = 1.7;
    } else if (nm === 'Glass_Gray') {
      /* 原来 metalness 0.32 + envMap 2.8，在影棚 HDRI 下全反射成一块白板：
         装配态风挡发雾、拆解态整层玻璃像第二台车。按真实玻璃给参数。 */
      mat.metalness = 0.10; mat.roughness = 0.055; mat.envMapIntensity = 1.05;
      mat.transparent = true; mat.opacity = 0.34;
      mat.color.setHex(0x1b2830); mat.depthWrite = false;
    } else if (nm === 'Tires') {
      mat.metalness = 0.02; mat.roughness = 0.93; mat.color.setHex(0x141518);
    } else if (/Taillight|Projector|Turn_Signal/.test(nm)) {
      mat.transparent = true; mat.metalness = 0.3; mat.roughness = 0.12;
    } else if (nm === 'Interior_light') {
      /* 内饰桶体的外表面：装配时被车身挡住，拆解时却像一台白车。
         真车这层是深色内饰板，压深后座舱才读得出是“内饰”。 */
      mat.color.setHex(0x262a2e); mat.metalness = 0.0; mat.roughness = 0.9;
    } else if (nm === 'Carpet') {
      /* 素材把地毯刷成了 0.80 亮灰，装配态倒看不出，拆解态整层座舱像一台白车 */
      mat.color.setHex(0x191a1c); mat.metalness = 0.0; mat.roughness = 0.96;
    } else if (/Leather|Interior/.test(nm)) {
      mat.metalness = 0.0; mat.roughness = 0.86;
    } else if (nm === 'Carbon_Fiber') {
      mat.metalness = 0.55; mat.roughness = 0.28; mat.clearcoat = 1; mat.clearcoatRoughness = 0.08;
    }
    return mat;
  }

  /* CARM 格式解包：int16 位置（0.2 mm 量化）+ uint16 索引 */
  /* 连通分量拆块（等价 Blender 的 Separate by Loose Parts）。
     源模型是按材质合并的：一个 Black 网格里同时塞着前唇、侧裙、扩散器、轮拱内衬，
     于是"车身/空力/底盘"三个总成的包围盒都接近整车，拆开只是三块壳叠着。
     这里按三角形连通性把它们切成真实零件——共享 position/normal，只重建 index。 */
  function splitLoose(geo, vCount) {
    if (vCount < 1400) return null;
    const pos = geo.attributes.position.array, idx = geo.index.array;
    const triCount = idx.length / 3;
    if (triCount < 400) return null;
    const parent = new Int32Array(vCount);
    for (let i = 0; i < vCount; i++) parent[i] = i;
    const find = function (a) {
      while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; }
      return a;
    };
    const uni = function (a, b) { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
    /* 同位置顶点视为同一顶点：1 mm 量化，避免法线/UV 拆分出的重复顶点把零件切碎 */
    const Q = 1000, OFF = 20000, SPAN = 40001, seen = new Map();
    for (let i = 0; i < vCount; i++) {
      const k = ((Math.round(pos[i * 3] * Q) + OFF) * SPAN + Math.round(pos[i * 3 + 1] * Q) + OFF)
        * SPAN + Math.round(pos[i * 3 + 2] * Q) + OFF;
      const q = seen.get(k);
      if (q === undefined) seen.set(k, i); else uni(q, i);
    }
    seen.clear();
    for (let t = 0; t < triCount; t++) {
      uni(idx[t * 3], idx[t * 3 + 1]); uni(idx[t * 3 + 1], idx[t * 3 + 2]);
    }
    const cnt = new Map();
    for (let t = 0; t < triCount; t++) {
      const r = find(idx[t * 3]); cnt.set(r, (cnt.get(r) || 0) + 1);
    }
    if (cnt.size < 2) return null;
    const roots = [...cnt.entries()].sort(function (a, b) { return b[1] - a[1]; });
    const main = roots[0][0], keep = new Set([main]);
    const floor = Math.max(300, triCount * 0.012);
    let kept = roots[0][1];
    for (let i = 1; i < roots.length && keep.size < 8; i++) {
      if (roots[i][1] >= floor) { keep.add(roots[i][0]); kept += roots[i][1]; }
    }
    /* 岛数多不等于该切：尾部导流板那种"左右两半 + 26 片碎翼梢"是 28 个岛，
       两半各占 99% 的三角形，切出来的正是扩散器左右件；而编织网、格栅
       是几十个小岛摊在整块面上，最大的岛也只占十几个百分点，切开就是一把渣。
       判据改成"够大的岛合起来能不能覆盖整块面的 60%"，而不是死数岛数。 */
    if (kept < triCount * 0.6) return null;
    const bins = new Map();
    keep.forEach(function (r) { bins.set(r, []); });
    for (let t = 0; t < triCount; t++) {
      const r0 = find(idx[t * 3]);
      bins.get(keep.has(r0) ? r0 : main).push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
    }
    const list = [];
    bins.forEach(function (a) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', geo.attributes.position);
      g.setAttribute('normal', geo.attributes.normal);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(a), 1));
      chunkBounds(g, a);
      list.push(g);
    });
    return list.length > 1 ? list : null;
  }

  /* 分块的包围盒只能按自己的索引算：three 的 computeBoundingBox 会遍历整份
     position 属性，而各分块共享同一份 position —— 直接调用会让所有分块都拿到
     整块网格的包围盒，散开方向、标签锚点随之全部错位（左右两半会朝同一方向飞）。 */
  function chunkBounds(g, idx) {
    const p = g.attributes.position.array;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < idx.length; i++) {
      const k = idx[i] * 3;
      const x = p[k], y = p[k + 1], z = p[k + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const bb = new THREE.Box3(
      new THREE.Vector3(minX, minY, minZ),
      new THREE.Vector3(maxX, maxY, maxZ)
    );
    g.boundingBox = bb;
    g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
  }

  function decodeMetaJson(u8, start, len) {
    const slice = u8.subarray(start, start + len);
    if (typeof TextDecoder !== 'undefined') {
      return JSON.parse(new TextDecoder('utf-8').decode(slice));
    }
    let s = '';
    for (let i = 0; i < slice.length; i++) s += String.fromCharCode(slice[i]);
    return JSON.parse(s);
  }

  function decodeCarModel(b64, spec) {
    const u8 = b64ToBytes(b64);
    const dv = new DataView(u8.buffer);
    if (!(u8[0] === 67 && u8[1] === 65 && u8[2] === 82 && u8[3] === 77)) throw new Error('bad CARM header');
    const metaLen = dv.getUint32(8, true);
    const meta = decodeMetaJson(u8, 16, metaLen);
    let p = 16 + metaLen;
    const invQs = 1 / meta.qs, cx = meta.c[0], cy = meta.c[1], cz = meta.c[2];
    /* 标出只服务轮组的材质：轮辋、辐条、中心盖。它们不能用"默认灰→深色饰件"
       的兜底规则，否则整个轮子会变成一块黑饼。 */
    {
      const tops = {};
      (meta.mesh || []).forEach(function (mm) {
        const t = mm.t || '';
        const isWheel = t.indexOf('wheel_') === 0;
        tops[mm.m] = (tops[mm.m] === undefined ? isWheel : (tops[mm.m] && isWheel));
      });
      (meta.mats || []).forEach(function (mm, i) { mm._wheel = !!tops[i]; });
    }
    const mats = (meta.mats || []).map(function (x) { return makeMat(x, spec); });
    /* 分桶要用"最终角色"而不是打包时的原始 role：makeMat 里按车型 spec.paint / roleMap
       做过纠正（Chiron 的 Orange 车漆、Valkyrie 的整车覆盖件都在这里被改判），
       拿原始 role 分桶会把车漆面板塞进"空力饰件"、把黑漆件当成车身。 */
    const roles = (meta.mats || []).map(function (x, i) {
      return (mats[i] && mats[i].userData.role) || x.role || '';
    });
    const items = [];
    for (const m of meta.mesh) {
      const v = m.v, ic = m.i;
      const pos = new Float32Array(v * 3);
      for (let vi = 0, o = 0, pp = p; vi < v; vi++, o += 3, pp += 6) {
        pos[o]     = dv.getInt16(pp, true) * invQs + cx;
        pos[o + 1] = dv.getInt16(pp + 2, true) * invQs + cy;
        pos[o + 2] = dv.getInt16(pp + 4, true) * invQs + cz;
      }
      p += v * 6;
      const idx = v <= 65535 ? new Uint16Array(ic) : new Uint32Array(ic);
      for (let k = 0, pp = p; k < ic; k++, pp += 2) idx[k] = dv.getUint16(pp, true);
      p += ic * 2;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeVertexNormals();
      g.computeBoundingBox();
      const mm = new THREE.Matrix4().set(m.x[0], m.x[1], m.x[2], m.x[3], m.x[4], m.x[5], m.x[6], m.x[7], m.x[8], m.x[9], m.x[10], m.x[11], m.x[12], m.x[13], m.x[14], m.x[15]);
      const mt = mats[m.m] || mats[0];
      /* 轮组合理性校验。打包器按"节点名前缀 Cylinder"或"材质名含 rim/wheel/brake"
         判定车轮，遇到某些 GLB 会误伤：Jesko 的整条侧裙、侧饰条被打了 wheel_*，
         挂上轮心枢轴后跟着轮子一起转，就成了两片横扫的大圆盘悬在车尾。
         车轮的纵向/高度/横向跨度都有物理上限（≥1.35 m 长的"轮子"不存在），
         超限的一律退回普通车身件，原地摆着不参与转动。 */
      let top = m.t;
      if (top && top.indexOf('wheel_') === 0 && g.boundingBox) {
        const bs = g.boundingBox.getSize(new THREE.Vector3());
        const limZ = (meta.len || 4.5) * 0.30;
        const limY = (meta.hgt || 1.2) * 0.92;
        const limX = (meta.wid || 2.0) * 0.28;
        if (bs.z > limZ || bs.y > limY || bs.x > limX) top = 'body';
      }
      const chunks = (!spec || spec.teardown !== true) ? splitLoose(g, v) : null;
      (chunks || [g]).forEach(function (gg, ci) {
        items.push({
          name: chunks ? m.n + '#' + ci : m.n, top: top,
          role: roles[m.m] || '',
          matrix: mm,
          geo: gg,
          mat: mt,
          center: gg.boundingBox ? gg.boundingBox.getCenter(new THREE.Vector3()) : null,
        });
      });
    }
    return { items: items, meta: meta };
  }

  /* 归一：自动轴对齐（车长→z、车宽→x、车高→y）、缩放到 CAR.L、
     车头朝 +z（用前轮位置判断；模型自带朝向时用 spec.nose 指定）、轮胎接地、左右居中 */
  function normaliseCarModel(parsed, spec) {
    const items = parsed.items;
    let box = new THREE.Box3();
    const tmp = new THREE.Matrix4();
    for (const it of items) box.union(it.geo.boundingBox.clone().applyMatrix4(it.matrix));
    const size = box.getSize(new THREE.Vector3());
    const arr = [size.x, size.y, size.z];
    const order = [0, 1, 2].sort(function (x, y) { return arr[y] - arr[x]; });
    const srcLen = order[0], srcWid = order[1], srcHgt = order[2];

    const rows = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 1]];
    rows[0][srcWid] = 1; rows[1][srcHgt] = 1; rows[2][srcLen] = 1;
    const A = new THREE.Matrix4().set(
      rows[0][0], rows[0][1], rows[0][2], rows[0][3],
      rows[1][0], rows[1][1], rows[1][2], rows[1][3],
      rows[2][0], rows[2][1], rows[2][2], rows[2][3],
      rows[3][0], rows[3][1], rows[3][2], rows[3][3]);
    if (A.determinant() < 0) {                       // 修正镜像
      rows[0][srcWid] = -1;
      A.set(rows[0][0], rows[0][1], rows[0][2], rows[0][3],
        rows[1][0], rows[1][1], rows[1][2], rows[1][3],
        rows[2][0], rows[2][1], rows[2][2], rows[2][3],
        rows[3][0], rows[3][1], rows[3][2], rows[3][3]);
    }

    const box2 = new THREE.Box3();
    for (const it of items) {
      box2.union(it.geo.boundingBox.clone().applyMatrix4(tmp.multiplyMatrices(A, it.matrix)));
    }
    const s2 = box2.getSize(new THREE.Vector3());
    const targetL = (spec && spec.L) || CAR.L;
    const scale = targetL / Math.max(s2.z, 1e-6);

    // 车头方向：前轮组（wheel_f*）的平均 z
    let flip = 1, zsum = 0, cnt = 0;
    for (const it of items) {
      if (!/^wheel_f/.test(it.top)) continue;
      const v = new THREE.Vector3().setFromMatrixPosition(tmp.multiplyMatrices(A, it.matrix));
      zsum += v.z; cnt++;
    }
    if (cnt && zsum / cnt < 0) flip = -1;
    if (spec && spec.nose) flip = spec.nose;      // 模型自带朝向权威值

    const c2 = box2.getCenter(new THREE.Vector3());
    const root = new THREE.Matrix4()
      .makeTranslation(-c2.x * scale * flip, -box2.min.y * scale, -c2.z * scale * flip)
      .multiply(new THREE.Matrix4().makeScale(flip * scale, scale, flip * scale))
      .multiply(A);

    return { items: items, root: root, scale: scale };
  }

  /* 分件散开方向：按"离爆心最远的那个轴向"取整轴方向（±x / ±y / ±z）。
     车身件是焊接成几大块网格导进来的，连通分量拆不动，能做的只是让
     "前段 / 中段 / 尾段 / 车顶 / 左右侧"各自沿整车轴向滑开；
     沿斜向散开时相邻件会互相插进去，观感反而像碎渣。 */
  const BLAST = new THREE.Vector3(0, 0.58, 0);
  function panelDir(d) {
    const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z);
    if (ay > ax * 0.85 && ay > az * 0.85) return new THREE.Vector3(0, d.y >= 0 ? 1 : -1, 0);
    if (az >= ax) return new THREE.Vector3(0, 0, d.z >= 0 ? 1 : -1);
    return new THREE.Vector3(d.x >= 0 ? 1 : -1, 0, 0);
  }

  /* 把一批 item 装成一个 Group
     scatter=true（Chiron / Valkyrie 的材质分桶）时，给每个网格单独一个爆开方向：
     源模型按材质合并，一个桶里既有一整块车身壳体、也有饰条/灯组/格栅这种小件，
     整桶平移只会得到"整壳挪位置"。逐件按自身包围盒中心径向错开，
     位移量随尺寸反向缩放——壳体几乎不动，小件散得开，才是分件的观感。 */
  function glbGroup(items, root, scatter) {
    const g = new THREE.Group();
    const blocks = [];
    for (const it of items) {
      const m = new THREE.Mesh(it.geo, it.mat);
      const wm = new THREE.Matrix4().multiplyMatrices(root, it.matrix);
      m.applyMatrix4(wm);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.src = it.name;
      const chunk = it.name.indexOf('#') > 0;
      if (scatter) {
        const bb = it.geo.boundingBox.clone().applyMatrix4(m.matrix);
        const c = bb.getCenter(new THREE.Vector3());
        const sz = bb.getSize(new THREE.Vector3());
        const len = sz.length();
        m.userData.center = c;
        m.userData.home = m.position.clone();
        const d = c.clone().sub(BLAST);
        m.userData.dirV = panelDir(d);
        /* 位移量随离爆心的距离递增（0.24~0.62 m）：同一轴向上的前后两块
           位移不同，接缝才会真的张开；全都挪一样多等于没散。
           上一轮取 45~130 mm，整车 4.5 m 长，100% 拆解时这点量肉眼几乎为零，
           车身组看起来还是一整壳 —— 提到分米级才读得出"分件"。
           薄片小件（饰条、翼片端板）按尺寸打折，免得飞到半空当一根孤岛细条。 */
        const bulk = Math.min(1, Math.max(0.42, len / 0.9));
        const thin = Math.min(sz.x, sz.y, sz.z);
        const thinK = thin < 0.02 ? 0.40 : thin < 0.05 ? 0.58 : 1;
        m.userData.amt = (0.24 + 0.38 * Math.min(d.length() / 2.4, 1)) * bulk * thinK;
        blocks.push(m);
      } else if (it.center && chunk) {
        m.userData.center = it.center.clone().applyMatrix4(wm);
        m.userData.home = m.position.clone();
        blocks.push(m);
      }
      g.add(m);
    }
    if (blocks.length > 2) g.userData.blocks = blocks;
    return g;
  }

  /* 已解码模型缓存：切回旧车时不重新解包（458 有 33.7 万顶点，重解一次 200 ms 以上） */
  const PARSED = {};
  let GLB = null;

  function getParsed(id) {
    if (PARSED[id]) return PARSED[id];
    const spec = CARS[id];
    const raw = window[spec.key];
    if (!raw || !raw.b64) throw new Error('缺少模型数据：' + spec.key);
    PARSED[id] = normaliseCarModel(decodeCarModel(raw.b64, spec), spec);
    return PARSED[id];
  }

  /* 没有十总成清单的车型（Chiron / Valkyrie）：
     几何只按"网格归属 + 材质角色"分组，保证每个网格都有去处，不会凭空消失 */
  function bucketOf(it) {
    if (it.top === 'wheel_fl' || it.top === 'wheel_fr') return 'fwheel';
    if (it.top === 'wheel_rl' || it.top === 'wheel_rr') return 'rwheel';
    const map = CARS[ACTIVE].buckets;
    if (map) return map[it.role] || 'body';      // 角色不可靠的车：除玻璃外一律归车身
    const r = it.role;
    if (r === 'paint' || r === 'carbon') return 'body';
    if (r === 'glass') return 'glass';
    if (r === 'trim' || r === 'chrome' || r === 'light') return 'aero';
    return 'under';
  }

  function buildBucket(name) {
    const list = GLB.items.filter(function (it) { return bucketOf(it) === name; });
    const g = glbGroup(list, GLB.root, true);
    /* 有些源模型是"多层整车壳"叠出来的：Jesko 的 GLB 把同一副车壳按材质重复导了
       9 遍（碳纤层/漆面层/内衬层各一整套）。逐块径向散开时每层壳各飞一处，
       拆解态看上去就像被打碎了。给它整壳刚性平移（只跟总成一起升降），
       其余九大总成自己飞——图纸反而更清楚。 */
    if (CARS[ACTIVE].flatBody && (name === 'body' || name === 'glass')) delete g.userData.blocks;
    return g;
  }

  function partsOf(id) { return CARS[id].teardown ? PARTS : CARS[id].parts; }

  function buildBody() { return glbGroup(GLB.items.filter(function (it) { return GLB_BODY.indexOf(it.name) >= 0; }), GLB.root); }
  function buildExter() { return glbGroup(GLB.items.filter(function (it) { return GLB_EXTER.indexOf(it.name) >= 0; }), GLB.root); }
  function buildCabinGLB() { return glbGroup(GLB.items.filter(function (it) { return GLB_CABIN.indexOf(it.name) >= 0; }), GLB.root); }
  function buildBrakesGLB() {
    /* 四角分组：拆解时每片盘跟着自己的轮子一起向外飞，而不是四片叠在一起往下掉 */
    const g = new THREE.Group();
    const corners = {};
    const list = GLB.items.filter(function (it) { return GLB_BRAKE.indexOf(it.name) >= 0; });
    for (const it of list) {
      const m = new THREE.Mesh(it.geo, it.mat);
      m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(GLB.root, it.matrix));
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.src = it.name;
      m.updateWorldMatrix(true, false);
      const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
      const key = (p.x >= 0 ? 'R' : 'L') + (p.z >= 0 ? 'F' : 'R');
      let cg = corners[key];
      if (!cg) {
        cg = corners[key] = new THREE.Group();
        cg.userData.home = new THREE.Vector3(0, 0, 0);
        cg.userData.out = new THREE.Vector3(Math.sign(p.x) * 0.62, -0.24, Math.sign(p.z) * 0.30);
        g.add(cg);
      }
      cg.add(m);
    }
    g.userData.spread = Object.keys(corners).map(function (k) { return corners[k]; });
    g.userData.anchorCorner = corners.RF || g.userData.spread[0];
    return g;
  }
  /* 有些素材把轮胎颜色放在贴图里，CARM 只保留 baseColorFactor，
     胎面就变成近白的一圈——远看像四个白色圆盘。
     几何上轮胎一定是轮组里半径最大的那层，据此补上橡胶材质。 */
  function fixTireMats(per) {
    Object.keys(per).forEach(function (k) {
      const grp = per[k], c = grp.userData.home;
      let best = null, bestR = -1;
      grp.children.forEach(function (sub) {
        sub.updateWorldMatrix(true, false);
        const b = new THREE.Box3().setFromObject(sub);
        let r = 0;
        for (let i = 0; i < 8; i++) {
          const y = (i & 1) ? b.max.y : b.min.y;
          const z = (i & 2) ? b.max.z : b.min.z;
          r = Math.max(r, Math.hypot(y - c.y, z - c.z));
        }
        if (r > bestR) { bestR = r; best = sub; }
      });
      if (!best) return;
      const mat = Array.isArray(best.material) ? best.material[0] : best.material;
      if (!mat || !mat.color) return;
      const lum = Math.max(mat.color.r, mat.color.g, mat.color.b);
      if (lum > 0.22) {
        best.material = M.tire;
        best.userData.tireFixed = true;
      }
    });
  }

  function buildWheelsGLB(front) {
    const want = front ? ['wheel_fl', 'wheel_fr'] : ['wheel_rl', 'wheel_rr'];
    /* 轮组只取轮辋/轮胎/轮心盖：制动盘与轮毂螺母归 06 制动总成，
       否则同一份几何会在两个总成里各放一次（装配态还会 z-fighting） */
    const list = GLB.items.filter(function (it) {
      return want.indexOf(it.top) >= 0 && it.name !== 'brake' && it.name !== 'nuts';
    });
    const g = new THREE.Group();
    const spread = [];
    const per = {};
    for (const it of list) {
      const sub = new THREE.Mesh(it.geo, it.mat);
      sub.applyMatrix4(new THREE.Matrix4().multiplyMatrices(GLB.root, it.matrix));
      sub.castShadow = true;
      sub.userData.src = it.name;
      sub.updateWorldMatrix(true, false);
      const p = new THREE.Vector3().setFromMatrixPosition(sub.matrixWorld);
      const key = it.top;
      if (!per[key]) {
        per[key] = new THREE.Group();
        per[key].userData.home = p.clone();
        per[key].userData.out = new THREE.Vector3(Math.sign(p.x) * 1.0, -0.05, Math.sign(p.z) * 0.40).normalize().multiplyScalar(1.18);
        g.add(per[key]);
        spread.push(per[key]);
      }
      sub.position.sub(per[key].userData.home);
      per[key].add(sub);
    }
    fixTireMats(per);
    g.userData.spread = spread;
    return g;
  }

  /* ============================================================
     06 · 程序化内部总成（中置 V8 / DCT / 悬架 / 电气排气）
     布局按 458 Spider 实车比例建立：
     · F136 F 90° V8，缸心距 150 mm，曲轴中心 y=0.44，发动机中心 z=-0.62
     · 7 速 DCT 横置于后轴之后（transaxle），差速器输出与轮心对齐
     · 前后双叉臂 / 多连杆，轮心 x=±0.836 / ±0.803，y=0.343
     ============================================================ */

  /* --- 细节工具 ------------------------------------------------- */

  /* 螺栓组：一个 InstancedMesh 画完，避免上百个 draw call */
  function bolts(parent, pts, r, h, mat) {
    if (!pts || !pts.length) return null;
    const geo = new THREE.CylinderGeometry(r, r, h, 6, 1, false);
    const im = new THREE.InstancedMesh(geo, mat || M.chromeDark, pts.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < pts.length; i++) {
      const b = pts[i];
      p.set(b[0], b[1], b[2]);
      e.set(b[3] || 0, b[4] || 0, b[5] || 0);
      q.setFromEuler(e);
      m4.compose(p, q, one);
      im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false;
    im.receiveShadow = true;
    parent.add(im);
    return im;
  }

  /* 环形螺栓：axis = 'x' | 'y' | 'z' 表示螺栓轴向 */
  function boltCircle(parent, n, R, cx, cy, cz, axis, r, h, mat) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.2;
      const u = Math.cos(a) * R, v = Math.sin(a) * R;
      if (axis === 'z') pts.push([cx + u, cy + v, cz, Math.PI / 2, 0, 0]);
      else if (axis === 'x') pts.push([cx, cy + v, cz + u, 0, 0, Math.PI / 2]);
      else pts.push([cx + u, cy, cz + v, 0, 0, 0]);
    }
    return bolts(parent, pts, r, h, mat);
  }

  /* 任意走向的管路（排气歧管、油管、线束） */
  function tubePath(parent, pts, r, mat, closed, seg) {
    const vs = pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); });
    const curve = new THREE.CatmullRomCurve3(vs, !!closed, 'catmullrom', 0.35);
    const geo = new THREE.TubeGeometry(curve, seg || 22, r, 8, !!closed);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* 螺旋弹簧：真按螺旋线扫出，圈数与线径可调 */
  function springGeo(R, h, coils, wire) {
    const pts = [], N = Math.max(64, Math.round(coils * 20));
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = t * coils * TAU;
      pts.push(new THREE.Vector3(Math.cos(a) * R, t * h, Math.sin(a) * R));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, wire, 5, false);
  }

  function spring(parent, a, b, R, coils, wire, mat) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(springGeo(R, dir.length(), coils, wire), mat);
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  /* 波纹防尘套（等速万向节 / 转向机拉杆） */
  function bellows(parent, p, len, r, axis, ribs) {
    const pts = [], N = (ribs || 6) * 6;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push(new THREE.Vector2(r * (1 + 0.15 * Math.sin(t * (ribs || 6) * TAU)), t * len));
    }
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), M.hose);
    m.position.set(p[0], p[1], p[2]);
    if (axis === 'x') m.rotation.z = -Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  /* 07 · 4.5 L F136 F V8（90° 平面曲轴 · 缸内直喷） */
  function buildEngineV8(opt) {
    const g = new THREE.Group();
    const CY = 0.44, CZ = -0.62, BL = 0.62;
    const PZ = [-0.225, -0.075, 0.075, 0.225];
    const RAD = Math.PI / 4;

    /* — 曲轴箱 · 缸体 · 干式油底壳 — */
    put(g, softBox(0.300, 0.240, BL, 0.05), M.castAlu, [0, CY - 0.02, CZ]);
    put(g, softBox(0.335, 0.050, BL + 0.015, 0.02), M.castAlu, [0, CY - 0.150, CZ]);
    put(g, softBox(0.280, 0.070, BL - 0.08, 0.03), M.castAlu, [0, CY - 0.210, CZ]);
    for (let i = 0; i < 5; i++) {
      put(g, new THREE.BoxGeometry(0.310, 0.032, 0.020), M.castAlu, [0, CY - 0.108, CZ - 0.24 + i * 0.12]);
    }
    /* 机油泵 · 滤清器 · 回油管 */
    put(g, cyl(0.042, 0.042, 0.095, 16), M.trim, [-0.190, CY - 0.125, CZ + 0.255], [0, 0, Math.PI / 2]);
    put(g, cyl(0.050, 0.050, 0.030, 16), M.chromeDark, [-0.245, CY - 0.125, CZ + 0.255], [0, 0, Math.PI / 2]);
    tubePath(g, [[-0.150, CY - 0.245, CZ + 0.10], [-0.230, CY - 0.215, CZ - 0.05],
      [-0.265, CY - 0.060, CZ - 0.30], [-0.250, CY + 0.140, CZ - 0.34]], 0.012, M.braid, false, 20);

    /* — 两组四缸缸体（90° V，每组 45°） — */
    [1, -1].forEach(function (s) {
      const b = new THREE.Group();
      /* 缸体 + 外侧散热筋 */
      put(b, softBox(0.195, 0.205, BL, 0.02), M.castAlu, [0, 0, 0]);
      for (let i = 0; i < 5; i++) {
        put(b, new THREE.BoxGeometry(0.204, 0.026, 0.016), M.castAlu, [0, -0.030, -0.24 + i * 0.12]);
      }
      /* 缸盖 + 缸盖螺栓 */
      put(b, softBox(0.205, 0.100, BL - 0.012, 0.015), M.alu, [0, 0.152, 0]);
      const hb = [];
      for (let i = 0; i < 5; i++) {
        hb.push([0.083, 0.108, -0.245 + i * 0.1225, 0, 0, 0]);
        hb.push([-0.083, 0.108, -0.245 + i * 0.1225, 0, 0, 0]);
      }
      bolts(b, hb, 0.0085, 0.022, M.chromeDark);
      /* 红色皱漆凸轮轴盖（F136 的标志） */
      put(b, softBox(0.180, 0.078, BL - 0.055, 0.020), M.redCrackle, [0, 0.242, 0]);
      for (let k = -1; k <= 1; k++) {
        put(b, new THREE.BoxGeometry(0.012, 0.012, BL - 0.10), M.redCrackle, [k * 0.052, 0.281, 0]);
      }
      /* 点火线圈 + 插头 */
      for (let i = 0; i < 4; i++) {
        put(b, cyl(0.017, 0.017, 0.086, 10), M.coil, [0.030, 0.310, PZ[i]]);
        put(b, cyl(0.021, 0.021, 0.016, 12), M.connector, [0.030, 0.352, PZ[i]]);
        put(b, new THREE.BoxGeometry(0.026, 0.014, 0.020), M.connector, [0.030, 0.362, PZ[i] + 0.012]);
      }
      /* 凸轮轴盖周边螺栓 */
      const cvb = [];
      for (let i = 0; i < 5; i++) {
        cvb.push([0.072, 0.284, -0.235 + i * 0.1175, 0, 0, 0]);
        cvb.push([-0.072, 0.284, -0.235 + i * 0.1175, 0, 0, 0]);
      }
      bolts(b, cvb, 0.0072, 0.012, M.chromeDark);
      /* 缸体水堵（freeze plugs） */
      for (let i = 0; i < 4; i++) {
        put(b, cyl(0.019, 0.019, 0.008, 12), M.chromeDark, [0.100, -0.028, -0.205 + i * 0.137], [0, 0, Math.PI / 2]);
      }
      /* 爆震传感器 + 机油压力开关 */
      put(b, cyl(0.014, 0.014, 0.020, 10), M.sensor, [0.100, 0.060, -0.070], [0, 0, Math.PI / 2]);
      put(b, cyl(0.012, 0.012, 0.026, 10), M.sensor, [-0.100, -0.060, 0.230], [0, 0, Math.PI / 2]);
      /* 加机油盖 + 凸轮轴位置传感器 */
      put(b, cyl(0.020, 0.020, 0.016, 14), M.chromeDark, [-0.048, 0.288, -0.235]);
      put(b, cyl(0.011, 0.011, 0.030, 10), M.sensor, [-0.060, 0.240, 0.262], [0, 0, Math.PI / 2]);
      /* 缸盖侧面的排气法兰（4 个） */
      for (let i = 0; i < 4; i++) {
        put(b, new THREE.BoxGeometry(0.022, 0.058, 0.058), M.exhaust, [0.100, 0.090, PZ[i]]);
      }
      b.rotation.z = -s * RAD;
      b.position.set(s * 0.105, CY + 0.130, CZ);
      g.add(b);
    });

    /* — 进气系统：V 谷中的铸造谐振腔 + 8 根弧形歧管 — */
    put(g, softBox(0.190, 0.115, 0.500, 0.045), M.alu, [0, 0.802, CZ]);
    put(g, softBox(0.140, 0.016, 0.440, 0.03), M.alu, [0, 0.864, CZ]);
    put(g, new THREE.BoxGeometry(0.030, 0.022, 0.400), M.alu, [0, 0.876, CZ]);
    put(g, new THREE.BoxGeometry(0.160, 0.010, 0.026), M.chromeDark, [0, 0.870, CZ + 0.180]);
    /* 腔体加强筋 + 顶盖螺栓 */
    for (let i = 0; i < 5; i++) {
      put(g, new THREE.BoxGeometry(0.196, 0.008, 0.014), M.alu, [0, 0.840, CZ - 0.20 + i * 0.10]);
    }
    const pb = [];
    for (let i = 0; i < 8; i++) {
      const s = i < 4 ? -1 : 1, k = i % 4;
      pb.push([s * 0.070, 0.872, CZ + PZ[k], 0, 0, 0]);
    }
    bolts(g, pb, 0.007, 0.014, M.chromeDark);
    /* 8 根进气歧管 */
    [1, -1].forEach(function (s) {
      for (let i = 0; i < 4; i++) {
        const zp = CZ + PZ[i];
        tubePath(g, [
          [s * 0.080, 0.795, zp],
          [s * 0.150, 0.792, zp],
          [s * 0.176, 0.762, zp],
          [s * 0.148, 0.742, zp],
        ], 0.026, M.alu, false, 12);
        /* 接口胶套 + 卡箍 */
        put(g, cyl(0.030, 0.030, 0.024, 14), M.hose, [s * 0.140, 0.740, zp], [0, 0, Math.PI / 2]);
        put(g, new THREE.TorusGeometry(0.030, 0.0045, 5, 14), M.chromeDark, [s * 0.140, 0.740, zp], [0, Math.PI / 2, 0]);
        /* 喷油器 + 燃油轨 */
        put(g, cyl(0.010, 0.012, 0.050, 10), M.chromeDark, [s * 0.168, 0.700, zp], [0, 0, s * 0.55]);
      }
      tubePath(g, [[s * 0.192, 0.705, CZ - 0.26], [s * 0.196, 0.712, CZ],
        [s * 0.192, 0.705, CZ + 0.26]], 0.012, M.chromeDark, false, 10);
      /* 燃油进油管 */
      tubePath(g, [[s * 0.192, 0.705, CZ + 0.26], [s * 0.230, 0.700, CZ + 0.34],
        [s * 0.250, 0.650, CZ + 0.40]], 0.007, M.braid, false, 10);
    });
    /* 节气门体（前置，双孔） */
    put(g, cyl(0.050, 0.050, 0.062, 20), M.alu, [0, 0.790, CZ + 0.278], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.058, 0.046, 0.045, 20), M.alu, [0, 0.790, CZ + 0.332], [Math.PI / 2, 0, 0]);
    put(g, new THREE.TorusGeometry(0.058, 0.006, 6, 20), M.chromeDark, [0, 0.790, CZ + 0.352], [0, 0, 0]);
    put(g, cyl(0.050, 0.050, 0.004, 18), M.connector, [0, 0.790, CZ + 0.348], [Math.PI / 2, 0, 0]);
    put(g, new THREE.BoxGeometry(0.052, 0.040, 0.048), M.connector, [0.056, 0.790, CZ + 0.268]);
    /* 进气温度/压力传感器 */
    put(g, cyl(0.010, 0.010, 0.026, 10), M.sensor, [0, 0.845, CZ + 0.200]);

    /* — 排气歧管：4-1 等长一次弯，汇入集气锥与三元催化 — */
    [1, -1].forEach(function (s) {
      for (let i = 0; i < 4; i++) {
        const zp = CZ + PZ[i];
        const bend = 0.018 * (i - 1.5);
        tubePath(g, [
          [s * 0.250, 0.585, zp],
          [s * 0.334, 0.566, zp - 0.008],
          [s * 0.354, 0.512, zp - 0.045],
          [s * 0.348, 0.468, -0.930 + bend],
          [s * 0.328, 0.444, -0.988],
        ], 0.019, M.exhaust, false, 20);
      }
      put(g, cyl(0.052, 0.028, 0.085, 18), M.exhaust, [s * 0.322, 0.444, -1.022], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.056, 0.056, 0.230, 18), M.exhaust, [s * 0.322, 0.444, -1.160], [Math.PI / 2, 0, 0]);
      /* 催化器隔热罩 */
      put(g, new THREE.CylinderGeometry(0.070, 0.070, 0.180, 14, 1, true, 0, Math.PI), M.shield,
        [s * 0.322, 0.452, -1.160], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.056, 0.062, 0.070, 16), M.exhaust, [s * 0.322, 0.444, -1.300], [Math.PI / 2, 0, 0]);
      /* 氧传感器 ×2 */
      put(g, cyl(0.012, 0.012, 0.040, 10), M.sensor, [s * 0.322, 0.500, -1.115]);
      put(g, cyl(0.012, 0.012, 0.040, 10), M.sensor, [s * 0.322, 0.500, -1.245]);
    });

    /* — 正时盖 · 曲轴油封座 · 飞轮 — */
    put(g, softBox(0.268, 0.276, 0.032, 0.034), M.castAlu, [0, 0.468, CZ + 0.304]);
    put(g, softBox(0.150, 0.088, 0.020, 0.020), M.castAlu, [0.050, 0.360, CZ + 0.320]);
    put(g, cyl(0.054, 0.054, 0.032, 18), M.castAlu, [0, CY, CZ + 0.330], [Math.PI / 2, 0, 0]);
    boltCircle(g, 9, 0.111, 0, 0.468, CZ + 0.322, 'z', 0.0062, 0.012, M.chromeDark);
    for (let i = 0; i < 3; i++) {
      put(g, new THREE.BoxGeometry(0.014, 0.230, 0.010), M.castAlu, [-0.080 + i * 0.080, 0.472, CZ + 0.326]);
    }
    put(g, cyl(0.128, 0.128, 0.024, 28), M.shaft, [0, CY, CZ - 0.370], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      put(g, new THREE.BoxGeometry(0.014, 0.014, 0.022), M.chromeDark,
        [Math.cos(a) * 0.132, CY + Math.sin(a) * 0.132, CZ - 0.370], [0, 0, a]);
    }
    boltCircle(g, 6, 0.060, 0, CY, CZ - 0.360, 'z', 0.008, 0.016, M.chrome);

    /* — 前端附件驱动（皮带轮系 · 皮带 · 张紧器） — */
    const AZ = CZ + 0.345;
    put(g, cyl(0.072, 0.072, 0.038, 24), M.chromeDark, [0, CY, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.030, 0.030, 0.046, 16), M.chrome, [0, CY, AZ], [Math.PI / 2, 0, 0]);
    /* 水泵 */
    put(g, cyl(0.050, 0.050, 0.040, 20), M.chromeDark, [-0.118, 0.545, AZ], [Math.PI / 2, 0, 0]);
    /* 发电机 */
    put(g, cyl(0.062, 0.062, 0.105, 18), M.alu, [0.168, 0.520, AZ + 0.010], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.043, 0.043, 0.030, 16), M.chromeDark, [0.168, 0.520, AZ - 0.040], [Math.PI / 2, 0, 0]);
    /* 空调压缩机 */
    put(g, softBox(0.110, 0.100, 0.090, 0.02), M.trim, [-0.200, 0.455, AZ], null);
    put(g, cyl(0.045, 0.045, 0.030, 16), M.chromeDark, [-0.200, 0.455, AZ - 0.045], [Math.PI / 2, 0, 0]);
    /* 张紧轮 + 惰轮 */
    put(g, cyl(0.034, 0.034, 0.028, 14), M.chromeDark, [0.092, 0.610, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.028, 0.028, 0.026, 14), M.chromeDark, [-0.048, 0.398, AZ], [Math.PI / 2, 0, 0]);
    /* 多楔带：绕所有轮外缘一圈 */
    const belt = tubePath(g, [
      [0.078, CY, 0], [0.168, 0.562, 0], [0.126, 0.612, 0],
      [0.020, 0.620, 0], [-0.080, 0.590, 0], [-0.118, 0.598, 0],
      [-0.168, 0.548, 0], [-0.248, 0.498, 0], [-0.248, 0.410, 0],
      [-0.200, 0.398, 0], [-0.100, 0.386, 0], [0.000, 0.380, 0],
      [0.050, 0.398, 0],
    ], 0.0105, M.hose, true, 44);
    /* 把圆管沿轴向压成扁带，才是多楔带的样子 */
    belt.position.z = AZ - 0.004;
    belt.scale.z = 2.6;
    /* 曲轴位置传感器 + 线束 */
    put(g, cyl(0.011, 0.011, 0.034, 10), M.sensor, [0.060, CY - 0.150, AZ + 0.030], [Math.PI / 2, 0, 0]);
    tubePath(g, [[0.060, CY - 0.150, AZ + 0.048], [0.120, CY - 0.100, AZ + 0.10],
      [0.190, CY + 0.050, AZ + 0.16], [0.200, CY + 0.240, CZ + 0.10]], 0.006, M.hose, false, 14);

    /* — 干式油底壳油箱 · 机油冷却 · 冷却水管 — */
    put(g, cyl(0.066, 0.066, 0.260, 18), M.alu, [0.300, 0.585, CZ + 0.230]);
    put(g, cyl(0.070, 0.070, 0.014, 18), M.chromeDark, [0.300, 0.722, CZ + 0.230]);
    tubePath(g, [[0.300, 0.470, CZ + 0.230], [0.310, 0.400, CZ + 0.140],
      [0.300, 0.330, CZ - 0.020], [0.250, 0.330, CZ - 0.180]], 0.016, M.braid, false, 20);
    /* 机油-水热交换器 */
    put(g, cyl(0.048, 0.048, 0.100, 16), M.chromeDark, [-0.190, 0.405, CZ - 0.180], [0, 0, Math.PI / 2]);
    /* 节温器座 + 主冷却水管（在发动机总成内闭合，不甩在半空） */
    put(g, softBox(0.120, 0.080, 0.070, 0.018), M.castAlu, [0, 0.560, CZ + 0.395]);
    put(g, cyl(0.030, 0.030, 0.040, 14), M.hose, [0, 0.600, CZ + 0.395]);
    tubePath(g, [[-0.120, 0.545, AZ - 0.05], [-0.150, 0.560, CZ + 0.30],
      [-0.080, 0.570, CZ + 0.40], [-0.020, 0.566, CZ + 0.398]], 0.026, M.hose, false, 20);
    tubePath(g, [[0.120, 0.520, AZ - 0.05], [0.150, 0.540, CZ + 0.30],
      [0.080, 0.550, CZ + 0.40], [0.020, 0.552, CZ + 0.398]], 0.024, M.hose, false, 20);
    tubePath(g, [[0.000, 0.545, CZ + 0.395], [-0.040, 0.470, CZ + 0.420],
      [-0.060, 0.400, CZ + 0.400], [-0.060, 0.360, CZ + 0.340]], 0.020, M.hose, false, 16);

    /* — 发动机悬置 — */
    [1, -1].forEach(function (s) {
      put(g, softBox(0.075, 0.120, 0.100, 0.02), M.castAlu, [s * 0.255, 0.395, CZ - 0.240]);
      put(g, cyl(0.042, 0.042, 0.055, 14), M.suspDark, [s * 0.300, 0.372, CZ - 0.240], [0, 0, Math.PI / 2]);
      bolts(g, [[s * 0.336, 0.372, CZ - 0.240, 0, 0, Math.PI / 2]], 0.008, 0.012, M.chrome);
    });

    /* — 线束与真空管 — */
    tubePath(g, [[-0.150, 0.800, CZ + 0.20], [-0.230, 0.760, CZ + 0.10],
      [-0.280, 0.680, CZ - 0.05], [-0.290, 0.560, CZ - 0.20]], 0.008, M.hose, false, 16);

    /* — 双涡轮（P1 / Jesko 的增压车型才挂） —
       两枚蜗壳布置在缸体后外侧，压气机在前、涡轮壳在后，
       中间一根粗管回 V 谷的中冷进气箱 —— 这是中置双涡轮最好认的形态。 */
    if (opt && opt.turbo) {
      const tz = CZ - BL * 0.50;
      [1, -1].forEach(function (s) {
        const tx = s * 0.316;
        put(g, new THREE.TorusGeometry(0.092, 0.034, 9, 22), M.exhaust, [tx, 0.480, tz]);
        put(g, cyl(0.086, 0.086, 0.056, 20), M.alu, [tx, 0.480, tz + 0.034], [Math.PI / 2, 0, 0]);
        put(g, cyl(0.052, 0.052, 0.030, 16), M.chromeDark, [tx, 0.480, tz + 0.072], [Math.PI / 2, 0, 0]);
        put(g, cyl(0.030, 0.030, 0.120, 12), M.exhaust, [tx, 0.480, tz - 0.076], [Math.PI / 2, 0, 0]);
        /* 压气机 → 中冷 → V 谷 */
        tubePath(g, [[tx, 0.500, tz + 0.090], [s * 0.300, 0.610, tz + 0.150],
          [s * 0.220, 0.690, CZ - 0.02], [s * 0.090, 0.740, CZ + 0.06]], 0.024, M.hose, false, 14);
        /* 排气歧管 → 涡轮壳 */
        tubePath(g, [[s * 0.250, 0.560, CZ - 0.16], [s * 0.300, 0.530, tz + 0.06],
          [tx, 0.505, tz + 0.02]], 0.019, M.exhaust, false, 14);
      });
    }
    return g;
  }

  /* 07b · 6.5 L V12 自然吸气（65° · Cosworth · 11 100 rpm）
     Valkyrie 把发动机当受力构件用：后副车架直接吊在缸体与变速箱上，
     所以缸体比 V8 更长（6 缸/列）、进气箱整个压进 V 谷，气门室盖是裸碳不喷漆。 */
  function buildEngineV12() {
    const g = new THREE.Group();
    const CY = 0.415, CZ = -0.66, BL = 0.660;
    const N = 6, PZ = [];
    for (let i = 0; i < N; i++) PZ.push(-0.275 + i * 0.110);
    const RAD = 32.5 * Math.PI / 180;          /* 65° 夹角 */

    /* — 曲轴箱 · 主轴承座 · 干式油底壳 — */
    put(g, softBox(0.298, 0.238, BL, 0.048), M.castAlu, [0, CY - 0.018, CZ]);
    put(g, softBox(0.334, 0.048, BL + 0.014, 0.020), M.castAlu, [0, CY - 0.150, CZ]);
    put(g, softBox(0.272, 0.080, BL - 0.056, 0.030), M.castAlu2, [0, CY - 0.216, CZ]);
    for (let i = 0; i < 7; i++) {
      put(g, new THREE.BoxGeometry(0.306, 0.028, 0.017), M.castAlu, [0, CY - 0.104, CZ - 0.300 + i * 0.100]);
    }
    put(g, cyl(0.040, 0.040, 0.090, 16), M.trim, [-0.186, CY - 0.128, CZ + 0.272], [0, 0, Math.PI / 2]);
    put(g, cyl(0.048, 0.048, 0.028, 16), M.chromeDark, [-0.238, CY - 0.128, CZ + 0.272], [0, 0, Math.PI / 2]);
    tubePath(g, [[-0.150, CY - 0.250, CZ + 0.120], [-0.228, CY - 0.220, CZ - 0.040],
      [-0.262, CY - 0.060, CZ - 0.310], [-0.246, CY + 0.140, CZ - 0.350]], 0.012, M.braid, false, 20);

    /* — 两组六缸缸体（65° V，每侧偏 32.5°） — */
    [1, -1].forEach(function (s) {
      const b = new THREE.Group();
      put(b, softBox(0.192, 0.200, BL, 0.020), M.castAlu, [0, 0, 0]);
      for (let i = 0; i < N; i++) {
        put(b, new THREE.BoxGeometry(0.200, 0.024, 0.015), M.castAlu, [0, -0.030, PZ[i] - 0.032]);
      }
      /* 缸盖 + 裸碳气门室盖（Valkyrie 全车不喷漆） */
      put(b, softBox(0.202, 0.098, BL - 0.010, 0.015), M.alu, [0, 0.148, 0]);
      put(b, softBox(0.178, 0.076, BL - 0.050, 0.018), M.carbon, [0, 0.236, 0]);
      for (let k = -1; k <= 1; k++) {
        put(b, new THREE.BoxGeometry(0.010, 0.010, BL - 0.095), M.carbon, [k * 0.050, 0.274, 0]);
      }
      const hb = [];
      for (let i = 0; i <= N; i++) {
        hb.push([0.080, 0.104, -0.278 + i * 0.111, 0, 0, 0]);
        hb.push([-0.080, 0.104, -0.278 + i * 0.111, 0, 0, 0]);
      }
      bolts(b, hb, 0.0082, 0.020, M.chromeDark);
      /* 点火线圈 + 插头：一列 6 个，这是 V12 最好认的特征 */
      for (let i = 0; i < N; i++) {
        put(b, cyl(0.016, 0.016, 0.082, 10), M.coil, [0.028, 0.306, PZ[i]]);
        put(b, cyl(0.020, 0.020, 0.014, 12), M.connector, [0.028, 0.346, PZ[i]]);
      }
      /* 凸轮轴盖螺栓 */
      const cvb = [];
      for (let i = 0; i <= N; i++) {
        cvb.push([0.070, 0.276, -0.268 + i * 0.107, 0, 0, 0]);
        cvb.push([-0.070, 0.276, -0.268 + i * 0.107, 0, 0, 0]);
      }
      bolts(b, cvb, 0.0070, 0.011, M.chromeDark);
      /* 排气法兰 */
      for (let i = 0; i < N; i++) {
        put(b, new THREE.BoxGeometry(0.020, 0.056, 0.054), M.exhaust, [0.098, 0.088, PZ[i]]);
      }
      b.rotation.z = -s * RAD;
      b.position.set(s * 0.146, CY + 0.126, CZ);
      g.add(b);
    });

    /* — V 谷进气箱（碳纤维） + 12 根弧形歧管 + 双节气门 — */
    put(g, softBox(0.170, 0.112, 0.560, 0.038), M.carbon, [0, 0.690, CZ]);
    put(g, softBox(0.132, 0.016, 0.500, 0.028), M.carbon, [0, 0.750, CZ]);
    for (let i = 0; i < 6; i++) {
      put(g, new THREE.BoxGeometry(0.176, 0.008, 0.012), M.carbon, [0, 0.722, CZ - 0.230 + i * 0.092]);
    }
    [1, -1].forEach(function (s) {
      for (let i = 0; i < N; i++) {
        const zp = CZ + PZ[i];
        tubePath(g, [
          [s * 0.072, 0.686, zp],
          [s * 0.132, 0.682, zp],
          [s * 0.156, 0.648, zp],
          [s * 0.130, 0.626, zp],
        ], 0.024, M.carbon, false, 12);
        put(g, cyl(0.028, 0.028, 0.022, 14), M.hose, [s * 0.124, 0.624, zp], [0, 0, Math.PI / 2]);
        put(g, new THREE.TorusGeometry(0.028, 0.0042, 5, 14), M.chromeDark, [s * 0.124, 0.624, zp], [0, Math.PI / 2, 0]);
        put(g, cyl(0.009, 0.011, 0.046, 10), M.chromeDark, [s * 0.150, 0.588, zp], [0, 0, s * 0.55]);
      }
      /* 燃油轨 */
      tubePath(g, [[s * 0.170, 0.596, CZ - 0.278], [s * 0.174, 0.602, CZ],
        [s * 0.170, 0.596, CZ + 0.278]], 0.011, M.chromeDark, false, 10);
    });
    /* 双节气门（前置，V12 每列一个） */
    [1, -1].forEach(function (s) {
      put(g, cyl(0.046, 0.046, 0.056, 20), M.alu, [s * 0.100, 0.700, CZ + 0.300], [Math.PI / 2, 0, 0]);
      put(g, new THREE.TorusGeometry(0.048, 0.0055, 6, 20), M.chromeDark, [s * 0.100, 0.700, CZ + 0.330], [0, 0, 0]);
      put(g, new THREE.BoxGeometry(0.046, 0.036, 0.044), M.connector, [s * 0.128, 0.700, CZ + 0.288]);
      tubePath(g, [[s * 0.100, 0.700, CZ + 0.336], [s * 0.130, 0.752, CZ + 0.372],
        [s * 0.070, 0.800, CZ + 0.392], [0, 0.806, CZ + 0.396]], 0.030, M.carbon, false, 14);
    });

    /* — 排气：6 根/侧等长弯管，汇入尾部两级催化 — */
    [1, -1].forEach(function (s) {
      for (let i = 0; i < N; i++) {
        const zp = CZ + PZ[i];
        const bend = 0.014 * (i - 2.5);
        tubePath(g, [
          [s * 0.244, 0.548, zp],
          [s * 0.324, 0.528, zp - 0.006],
          [s * 0.344, 0.478, zp - 0.040],
          [s * 0.336, 0.436, -1.000 + bend],
          [s * 0.318, 0.414, -1.060],
        ], 0.018, M.exhaust, false, 20);
      }
      put(g, cyl(0.050, 0.026, 0.082, 18), M.exhaust, [s * 0.312, 0.414, -1.092], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.054, 0.054, 0.220, 18), M.exhaust, [s * 0.312, 0.414, -1.226], [Math.PI / 2, 0, 0]);
      put(g, new THREE.CylinderGeometry(0.068, 0.068, 0.170, 14, 1, true, 0, Math.PI), M.shield,
        [s * 0.312, 0.422, -1.226], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.012, 0.012, 0.038, 10), M.sensor, [s * 0.312, 0.470, -1.180]);
    });

    /* — 正时盖 · 曲轴油封 · 飞轮 — */
    put(g, softBox(0.266, 0.274, 0.030, 0.032), M.castAlu, [0, 0.442, CZ + 0.332]);
    put(g, cyl(0.052, 0.052, 0.030, 18), M.castAlu, [0, CY, CZ + 0.356], [Math.PI / 2, 0, 0]);
    boltCircle(g, 9, 0.108, 0, 0.442, CZ + 0.348, 'z', 0.006, 0.012, M.chromeDark);
    put(g, cyl(0.126, 0.126, 0.022, 28), M.shaft, [0, CY, CZ - 0.396], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      put(g, new THREE.BoxGeometry(0.013, 0.013, 0.020), M.chromeDark,
        [Math.cos(a) * 0.130, CY + Math.sin(a) * 0.130, CZ - 0.396], [0, 0, a]);
    }
    boltCircle(g, 6, 0.058, 0, CY, CZ - 0.386, 'z', 0.008, 0.016, M.chrome);

    /* — 前端轮系（简化成三只轮 + 一条多楔带） — */
    const AZ = CZ + 0.372;
    put(g, cyl(0.070, 0.070, 0.036, 24), M.chromeDark, [0, CY, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.028, 0.028, 0.044, 16), M.chrome, [0, CY, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.058, 0.058, 0.100, 18), M.alu, [0.166, 0.500, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.044, 0.044, 0.030, 16), M.chromeDark, [0.166, 0.500, AZ - 0.040], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.034, 0.034, 0.026, 14), M.chromeDark, [-0.126, 0.560, AZ], [Math.PI / 2, 0, 0]);
    const belt = tubePath(g, [
      [0.076, CY, 0], [0.166, 0.540, 0], [0.104, 0.594, 0],
      [-0.070, 0.600, 0], [-0.126, 0.564, 0], [-0.130, 0.470, 0],
      [0.000, 0.398, 0], [0.060, 0.408, 0],
    ], 0.010, M.hose, true, 40);
    belt.position.z = AZ - 0.004;
    belt.scale.z = 2.4;

    /* — 机油箱 · 冷却水 · 发动机悬置（Valkyrie 直接吊在单体壳上） — */
    put(g, cyl(0.062, 0.062, 0.240, 18), M.carbon, [0.286, 0.560, CZ + 0.210]);
    put(g, cyl(0.066, 0.066, 0.012, 18), M.chromeDark, [0.286, 0.684, CZ + 0.210]);
    tubePath(g, [[0.286, 0.450, CZ + 0.210], [0.296, 0.386, CZ + 0.120],
      [0.286, 0.330, CZ - 0.020], [0.240, 0.330, CZ - 0.170]], 0.015, M.braid, false, 18);
    tubePath(g, [[-0.120, 0.520, AZ - 0.05], [-0.150, 0.540, CZ + 0.320],
      [-0.080, 0.552, CZ + 0.400], [-0.020, 0.548, CZ + 0.398]], 0.024, M.hose, false, 20);
    [1, -1].forEach(function (s) {
      put(g, softBox(0.070, 0.110, 0.092, 0.018), M.castAlu, [s * 0.248, 0.372, CZ - 0.250]);
      put(g, cyl(0.040, 0.040, 0.052, 14), M.suspDark, [s * 0.292, 0.350, CZ - 0.250], [0, 0, Math.PI / 2]);
    });
    return g;
  }

  /* 07c · 8.0 L W16 四涡轮（Bugatti Chiron）
     W16 不是"两台 V8 拼起来"：它是两个 VR8 以 90° 相对，每个 VR8 内部两列只夹 15°，
     所以四列缸的倾角是 ±37.5° / ±52.5°，从车头看是一个扁而宽的 W。
     四个涡轮两两布置在发动机两侧后方，这是 Chiron 机舱最显眼的东西。 */
  function buildEngineW16() {
    const g = new THREE.Group();
    const CY = 0.435, CZ = -0.72, BL = 0.440;
    const N = 4, PZ = [];
    for (let i = 0; i < N; i++) PZ.push(-0.160 + i * 0.107);
    const ANG = [-52.5, -37.5, 37.5, 52.5];

    /* — 曲轴箱 · 主轴承座 · 干式油底壳 — */
    put(g, softBox(0.352, 0.232, BL, 0.045), M.castAlu, [0, CY - 0.018, CZ]);
    put(g, softBox(0.386, 0.046, BL + 0.014, 0.020), M.castAlu, [0, CY - 0.146, CZ]);
    put(g, softBox(0.322, 0.080, BL - 0.050, 0.030), M.castAlu2, [0, CY - 0.210, CZ]);
    for (let i = 0; i < 5; i++) {
      put(g, new THREE.BoxGeometry(0.356, 0.026, 0.016), M.castAlu, [0, CY - 0.100, CZ - 0.200 + i * 0.100]);
    }

    /* — 四列缸体（±37.5° / ±52.5°） — */
    ANG.forEach(function (deg, bi) {
      const a = deg * Math.PI / 180;
      const b = new THREE.Group();
      const outer = Math.abs(deg) > 45;              /* 外侧那一列属于同一个 VR8 的另一半 */
      put(b, softBox(0.150, 0.196, BL, 0.018), M.castAlu, [0, 0, 0]);
      for (let i = 0; i < N; i++) {
        put(b, new THREE.BoxGeometry(0.158, 0.022, 0.014), M.castAlu, [0, -0.028, PZ[i] - 0.030]);
      }
      put(b, softBox(0.160, 0.094, BL - 0.008, 0.014), M.alu, [0, 0.146, 0]);
      /* 气门室盖：外侧两列是亮铝，内侧两列是黑漆（原厂就是两种表面） */
      put(b, softBox(0.138, 0.072, BL - 0.044, 0.016), outer ? M.alu : M.trim, [0, 0.230, 0]);
      for (let k = -1; k <= 1; k++) {
        put(b, new THREE.BoxGeometry(0.009, 0.009, BL - 0.085), outer ? M.alu : M.trim, [k * 0.039, 0.266, 0]);
      }
      const hb = [];
      for (let i = 0; i <= N; i++) {
        hb.push([0.062, 0.100, -0.162 + i * 0.108, 0, 0, 0]);
        hb.push([-0.062, 0.100, -0.162 + i * 0.108, 0, 0, 0]);
      }
      bolts(b, hb, 0.0075, 0.018, M.chromeDark);
      for (let i = 0; i < N; i++) {
        put(b, cyl(0.015, 0.015, 0.074, 10), M.coil, [0.022, 0.296, PZ[i]]);
        put(b, cyl(0.019, 0.019, 0.013, 12), M.connector, [0.022, 0.332, PZ[i]]);
      }
      for (let i = 0; i < N; i++) {
        put(b, new THREE.BoxGeometry(0.018, 0.052, 0.050), M.exhaust, [(outer ? 0.078 : -0.078), 0.086, PZ[i]]);
      }
      b.rotation.z = -a;
      b.position.set(Math.sin(a) * 0.168, CY + 0.130, CZ);
      g.add(b);
    });

    /* — 两套进气箱（每个 VR8 一个）+ 16 根歧管 — */
    [1, -1].forEach(function (s) {
      const xc = s * 0.150;
      put(g, softBox(0.132, 0.108, 0.500, 0.034), M.castAlu2, [xc, 0.690, CZ]);
      put(g, softBox(0.104, 0.014, 0.450, 0.026), M.alu, [xc, 0.748, CZ]);
      for (let i = 0; i < 5; i++) {
        put(g, new THREE.BoxGeometry(0.136, 0.007, 0.011), M.castAlu2, [xc, 0.724, CZ - 0.200 + i * 0.100]);
      }
      /* 每套进气箱供 8 缸：向内外两列各引 4 根 */
      [1, -1].forEach(function (d) {
        for (let i = 0; i < N; i++) {
          const zp = CZ + PZ[i];
          tubePath(g, [
            [xc + d * 0.058, 0.686, zp],
            [xc + d * 0.108, 0.678, zp],
            [xc + d * 0.130, 0.640, zp],
            [xc + d * 0.106, 0.614, zp],
          ], 0.021, M.castAlu, false, 12);
          put(g, cyl(0.025, 0.025, 0.020, 12), M.hose, [xc + d * 0.100, 0.612, zp], [0, 0, Math.PI / 2]);
        }
      });
      /* 节气门 + 进气总管 */
      put(g, cyl(0.052, 0.052, 0.060, 20), M.alu, [xc, 0.700, CZ + 0.278], [Math.PI / 2, 0, 0]);
      put(g, new THREE.TorusGeometry(0.054, 0.006, 6, 20), M.chromeDark, [xc, 0.700, CZ + 0.310], [0, 0, 0]);
      tubePath(g, [[xc, 0.700, CZ + 0.312], [xc * 0.85, 0.760, CZ + 0.360],
        [s * 0.110, 0.800, CZ + 0.420], [s * 0.140, 0.812, CZ + 0.480]], 0.034, M.castAlu2, false, 14);
    });

    /* — 排气 + 四涡轮：外侧一对大、内侧一对小（Chiron 的串并联方案） — */
    [1, -1].forEach(function (s) {
      for (let i = 0; i < N; i++) {
        const zp = CZ + PZ[i];
        tubePath(g, [
          [s * 0.216, 0.548, zp],
          [s * 0.286, 0.532, zp - 0.005],
          [s * 0.306, 0.492, zp - 0.030],
          [s * 0.310, 0.452, CZ - 0.240],
        ], 0.017, M.exhaust, false, 18);
      }
      /* 排气总管（集气） */
      put(g, cyl(0.048, 0.036, 0.180, 16), M.exhaust, [s * 0.310, 0.452, CZ - 0.330], [Math.PI / 2, 0, 0]);
      [{ x: 0.318, z: CZ - 0.430, r: 0.082, h: 0.150 }, { x: 0.250, z: CZ - 0.560, r: 0.064, h: 0.118 }]
        .forEach(function (tb, k) {
          /* 蜗壳（半圈）+ 叶轮壳 + 中心轴 */
          put(g, new THREE.TorusGeometry(tb.r, tb.r * 0.34, 8, 22, Math.PI * 1.45), M.alu,
            [s * tb.x, 0.452 + (k ? -0.055 : 0.020), tb.z], [0, 0, s * 0.4]);
          put(g, cyl(tb.r * 0.72, tb.r * 0.72, tb.h, 22), M.alu,
            [s * tb.x, 0.452 + (k ? -0.055 : 0.020), tb.z], [0, 0, Math.PI / 2]);
          put(g, cyl(tb.r * 0.40, tb.r * 0.40, tb.h + 0.014, 18), M.castAlu2,
            [s * (tb.x + 0.014), 0.452 + (k ? -0.055 : 0.020), tb.z], [0, 0, Math.PI / 2]);
          /* 压气机出口 → 中冷管路 */
          tubePath(g, [[s * (tb.x + 0.02), 0.452 + (k ? -0.055 : 0.020), tb.z + tb.r * 0.9],
            [s * (tb.x - 0.06), 0.560 + (k ? -0.04 : 0.02), tb.z + 0.120],
            [s * 0.150, 0.640, CZ + 0.150]], 0.026, M.alu, false, 16);
          /* 涡轮隔热罩 */
          put(g, new THREE.CylinderGeometry(tb.r * 1.10, tb.r * 1.10, tb.h * 0.86, 16, 1, true, 0, Math.PI), M.shield,
            [s * tb.x, 0.452 + (k ? -0.048 : 0.027), tb.z], [0, 0, 0]);
        });
      /* 排气尾段 */
      put(g, cyl(0.054, 0.054, 0.200, 18), M.exhaust, [s * 0.250, 0.398, CZ - 0.680], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.012, 0.012, 0.036, 10), M.sensor, [s * 0.250, 0.452, CZ - 0.640]);
    });

    /* — 正时链盖 · 飞轮 · 前端轮系 — */
    put(g, softBox(0.320, 0.268, 0.028, 0.030), M.castAlu, [0, 0.452, CZ + 0.236]);
    boltCircle(g, 10, 0.126, 0, 0.452, CZ + 0.252, 'z', 0.006, 0.012, M.chromeDark);
    put(g, cyl(0.132, 0.132, 0.024, 28), M.shaft, [0, CY, CZ - 0.268], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      put(g, new THREE.BoxGeometry(0.013, 0.013, 0.020), M.chromeDark,
        [Math.cos(a) * 0.136, CY + Math.sin(a) * 0.136, CZ - 0.268], [0, 0, a]);
    }
    const AZ = CZ + 0.266;
    put(g, cyl(0.078, 0.078, 0.038, 24), M.chromeDark, [0, CY, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.032, 0.032, 0.046, 16), M.chrome, [0, CY, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.060, 0.060, 0.098, 18), M.alu, [0.184, 0.512, AZ], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.036, 0.036, 0.026, 14), M.chromeDark, [-0.150, 0.560, AZ], [Math.PI / 2, 0, 0]);
    const belt = tubePath(g, [
      [0.084, CY, 0], [0.184, 0.552, 0], [0.120, 0.606, 0],
      [-0.090, 0.606, 0], [-0.150, 0.570, 0], [-0.150, 0.470, 0],
      [0.000, 0.392, 0], [0.066, 0.402, 0],
    ], 0.011, M.hose, true, 40);
    belt.position.z = AZ - 0.004;
    belt.scale.z = 2.4;

    /* — 机油箱 / 冷却水管 / 发动机悬置 — */
    put(g, cyl(0.064, 0.064, 0.250, 18), M.castAlu2, [0.318, 0.575, CZ + 0.150]);
    put(g, cyl(0.068, 0.068, 0.012, 18), M.chromeDark, [0.318, 0.702, CZ + 0.150]);
    tubePath(g, [[0.318, 0.455, CZ + 0.150], [0.330, 0.392, CZ + 0.060],
      [0.312, 0.338, CZ - 0.080], [0.262, 0.338, CZ - 0.200]], 0.016, M.braid, false, 18);
    [1, -1].forEach(function (s) {
      put(g, softBox(0.072, 0.114, 0.094, 0.018), M.castAlu, [s * 0.276, 0.368, CZ - 0.190]);
      put(g, cyl(0.042, 0.042, 0.054, 14), M.suspDark, [s * 0.322, 0.346, CZ - 0.190], [0, 0, Math.PI / 2]);
    });
    return g;
  }

  /* 08 · 7 速 F1 双离合变速箱（后置 transaxle） + 半轴 */
  function buildDCT() {
    const g = new THREE.Group();
    const DY = 0.465, DZ = -1.420;

    /* — 钟形壳 / 主箱体 / 后端盖 — */
    put(g, new THREE.CylinderGeometry(0.245, 0.195, 0.155, 30, 1, true), M.castAlu2, [0, DY + 0.02, -1.115], [Math.PI / 2, 0, 0]);
    put(g, new THREE.TorusGeometry(0.246, 0.013, 8, 30), M.castAlu, [0, DY + 0.02, -1.038], [0, 0, 0]);
    /* 钟形壳内的双离合片组 */
    for (let i = 0; i < 7; i++) {
      const r = 0.116 + (i % 2) * 0.016;
      put(g, cyl(r, r, 0.008, 26), i % 2 ? M.chromeDark : M.brakeDisc, [0, DY + 0.02, -1.160 + i * 0.0115], [Math.PI / 2, 0, 0]);
    }
    put(g, cyl(0.098, 0.098, 0.016, 24), M.castAlu, [0, DY + 0.02, -1.072], [Math.PI / 2, 0, 0]);
    put(g, new THREE.TorusGeometry(0.104, 0.008, 6, 24), M.chromeDark, [0, DY + 0.02, -1.068], [0, 0, 0]);
    put(g, cyl(0.030, 0.030, 0.026, 14), M.chrome, [0, DY + 0.02, -1.060], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.046, 0.046, 0.135, 16), M.shaft, [0, DY + 0.02, -1.115], [Math.PI / 2, 0, 0]);
    boltCircle(g, 6, 0.126, 0, DY + 0.02, -1.062, 'z', 0.008, 0.014, M.chrome);
    put(g, softBox(0.360, 0.330, 0.450, 0.055), M.castAlu, [0, DY, DZ]);
    put(g, softBox(0.300, 0.275, 0.095, 0.040), M.castAlu, [0, DY, -1.680]);
    /* 箱体加强筋 */
    for (let i = 0; i < 5; i++) {
      put(g, new THREE.BoxGeometry(0.018, 0.026, 0.430), M.castAlu, [-0.140 + i * 0.070, DY + 0.168, DZ]);
      put(g, new THREE.BoxGeometry(0.018, 0.024, 0.420), M.castAlu, [-0.140 + i * 0.070, DY - 0.168, DZ]);
    }
    [1, -1].forEach(function (sx) {
      for (let i = 0; i < 3; i++) {
        put(g, new THREE.BoxGeometry(0.026, 0.320, 0.020), M.castAlu, [sx * 0.182, DY, DZ - 0.15 + i * 0.15]);
      }
    });
    /* 合箱面螺栓 */
    const cb = [];
    for (let i = 0; i < 7; i++) {
      const z = DZ - 0.19 + i * 0.063;
      cb.push([0.183, DY + 0.120, z, 0, 0, Math.PI / 2]);
      cb.push([0.183, DY - 0.120, z, 0, 0, Math.PI / 2]);
      cb.push([-0.183, DY + 0.120, z, 0, 0, Math.PI / 2]);
      cb.push([-0.183, DY - 0.120, z, 0, 0, Math.PI / 2]);
    }
    bolts(g, cb, 0.0075, 0.014, M.chromeDark);
    boltCircle(g, 10, 0.205, 0, DY + 0.02, -1.192, 'z', 0.008, 0.016, M.chromeDark);
    boltCircle(g, 8, 0.130, 0, DY, -1.729, 'z', 0.008, 0.016, M.chromeDark);

    /* — 差速器鼓包 + 输出法兰 + 半轴 — */
    put(g, new THREE.SphereGeometry(0.130, 20, 14), M.castAlu, [0, DY - 0.075, -1.520]);
    [1, -1].forEach(function (sx) {
      put(g, cyl(0.062, 0.062, 0.030, 18), M.chromeDark, [sx * 0.185, DY - 0.075, -1.520], [0, 0, Math.PI / 2]);
      boltCircle(g, 6, 0.042, sx * 0.202, DY - 0.075, -1.520, 'x', 0.007, 0.012, M.chrome);
      /* 内侧三球销 + 防尘套 */
      put(g, cyl(0.058, 0.052, 0.075, 16), M.chromeDark, [sx * 0.255, DY - 0.075, -1.520], [0, 0, Math.PI / 2]);
      bellows(g, [sx * 0.292, DY - 0.075, -1.520], 0.085, 0.036, 'x', 5);
      /* 半轴杆 */
      put(g, cyl(0.025, 0.025, 0.300, 14), M.shaft, [sx * 0.470, DY - 0.085, -1.520], [0, 0, Math.PI / 2]);
      /* 外侧防尘套 + 轮端接头 */
      bellows(g, [sx * 0.618, DY - 0.095, -1.520], 0.075, 0.039, 'x', 5);
      put(g, cyl(0.052, 0.048, 0.070, 16), M.chromeDark, [sx * 0.705, DY - 0.105, -1.520], [0, 0, Math.PI / 2]);
      put(g, cyl(0.022, 0.022, 0.060, 12), M.shaft, [sx * 0.752, DY - 0.110, -1.520], [0, 0, Math.PI / 2]);
    });
    /* 半轴中间支撑 */
    put(g, new THREE.BoxGeometry(0.050, 0.090, 0.070), M.castAlu, [0.330, DY - 0.020, -1.520]);

    /* — 机电单元（液压换挡机构） — */
    put(g, softBox(0.235, 0.075, 0.250, 0.020), M.alu, [0, DY + 0.212, DZ + 0.045]);
    for (let i = 0; i < 3; i++) {
      put(g, new THREE.BoxGeometry(0.048, 0.032, 0.040), M.connector, [-0.070 + i * 0.070, DY + 0.258, DZ + 0.120]);
    }
    put(g, cyl(0.048, 0.048, 0.110, 16), M.trim, [0.155, DY + 0.180, DZ + 0.090], [0, 0, Math.PI / 2]);
    tubePath(g, [[0.060, DY + 0.215, DZ - 0.060], [0.100, DY + 0.180, DZ - 0.130],
      [0.150, DY + 0.100, DZ - 0.150], [0.168, DY + 0.020, DZ - 0.140]], 0.008, M.braid, false, 14);
    tubePath(g, [[-0.060, DY + 0.215, DZ - 0.060], [-0.110, DY + 0.170, DZ - 0.120],
      [-0.150, DY + 0.090, DZ - 0.140], [-0.166, DY + 0.010, DZ - 0.130]], 0.008, M.braid, false, 14);

    /* — 变速箱油冷却器 + 油管 — */
    put(g, softBox(0.150, 0.075, 0.200, 0.015), M.radiator, [0, DY + 0.228, DZ - 0.210]);
    for (let i = 0; i < 6; i++) {
      put(g, new THREE.BoxGeometry(0.148, 0.003, 0.196), M.chromeDark, [0, DY + 0.198 + i * 0.011, DZ - 0.210]);
    }
    tubePath(g, [[0.060, DY + 0.230, DZ - 0.300], [0.120, DY + 0.190, DZ - 0.340],
      [0.170, DY + 0.080, DZ - 0.300], [0.180, DY + 0.020, DZ - 0.240]], 0.009, M.braid, false, 14);
    tubePath(g, [[-0.060, DY + 0.230, DZ - 0.300], [-0.120, DY + 0.190, DZ - 0.340],
      [-0.170, DY + 0.080, DZ - 0.300], [-0.180, DY + 0.020, DZ - 0.240]], 0.009, M.braid, false, 14);

    /* — 传感器 · 通气帽 · 放油塞 · 后悬置 — */
    put(g, cyl(0.011, 0.011, 0.036, 10), M.sensor, [0.185, DY + 0.060, DZ + 0.150], [0, 0, Math.PI / 2]);
    put(g, cyl(0.011, 0.011, 0.036, 10), M.sensor, [0.185, DY - 0.020, DZ - 0.120], [0, 0, Math.PI / 2]);
    put(g, cyl(0.014, 0.014, 0.030, 10), M.connector, [0.130, DY + 0.185, DZ - 0.030]);
    put(g, cyl(0.016, 0.016, 0.014, 10), M.chromeDark, [0, DY - 0.170, DZ + 0.140]);
    put(g, softBox(0.120, 0.055, 0.090, 0.015), M.castAlu, [0, DY - 0.190, DZ - 0.130]);
    put(g, cyl(0.038, 0.038, 0.050, 14), M.suspDark, [0, DY - 0.225, DZ - 0.130]);
    /* 线束 */
    tubePath(g, [[0.185, 0.560, DZ + 0.150], [0.230, 0.620, DZ + 0.050],
      [0.250, 0.660, DZ - 0.120], [0.200, 0.680, DZ - 0.230]], 0.007, M.hose, false, 14);
    return g;
  }

  /* 08b · 7 速双离合 + 全时四驱（Chiron）
     W16 纵置在中部、变速箱压在后轴上，前轮靠一根贯穿全车的传动轴驱动。
     拆解时最直观的就是这根 2.4 m 长的碳纤维传动轴和它的三个支撑轴承。 */
  function buildDSG4WD() {
    const g = new THREE.Group();
    const DY = 0.432;

    /* — 钟形壳 + 双离合片组 — */
    put(g, new THREE.CylinderGeometry(0.258, 0.204, 0.150, 30, 1, true), M.castAlu2, [0, DY + 0.02, -1.090], [Math.PI / 2, 0, 0]);
    put(g, new THREE.TorusGeometry(0.260, 0.013, 8, 30), M.castAlu, [0, DY + 0.02, -1.014], [0, 0, 0]);
    for (let i = 0; i < 8; i++) {
      const r = 0.118 + (i % 2) * 0.016;
      put(g, cyl(r, r, 0.008, 26), i % 2 ? M.chromeDark : M.brakeDisc, [0, DY + 0.02, -1.140 + i * 0.0115], [Math.PI / 2, 0, 0]);
    }
    put(g, cyl(0.100, 0.100, 0.016, 24), M.castAlu, [0, DY + 0.02, -1.046], [Math.PI / 2, 0, 0]);
    boltCircle(g, 8, 0.130, 0, DY + 0.02, -1.038, 'z', 0.008, 0.014, M.chrome);
    put(g, cyl(0.048, 0.048, 0.140, 16), M.shaft, [0, DY + 0.02, -1.090], [Math.PI / 2, 0, 0]);

    /* — 主箱体 / 后端盖 / 加强筋 — */
    put(g, softBox(0.372, 0.336, 0.470, 0.055), M.castAlu, [0, DY, -1.400]);
    put(g, softBox(0.306, 0.282, 0.096, 0.040), M.castAlu, [0, DY, -1.668]);
    for (let i = 0; i < 5; i++) {
      put(g, new THREE.BoxGeometry(0.018, 0.026, 0.450), M.castAlu, [-0.146 + i * 0.073, DY + 0.172, -1.400]);
      put(g, new THREE.BoxGeometry(0.018, 0.024, 0.440), M.castAlu, [-0.146 + i * 0.073, DY - 0.172, -1.400]);
    }
    [1, -1].forEach(function (sx) {
      for (let i = 0; i < 3; i++) {
        put(g, new THREE.BoxGeometry(0.026, 0.326, 0.020), M.castAlu, [sx * 0.188, DY, -1.550 + i * 0.150]);
      }
    });
    const cb = [];
    for (let i = 0; i < 7; i++) {
      const z = -1.600 + i * 0.064;
      cb.push([0.189, DY + 0.122, z, 0, 0, Math.PI / 2]);
      cb.push([0.189, DY - 0.122, z, 0, 0, Math.PI / 2]);
      cb.push([-0.189, DY + 0.122, z, 0, 0, Math.PI / 2]);
      cb.push([-0.189, DY - 0.122, z, 0, 0, Math.PI / 2]);
    }
    bolts(g, cb, 0.0075, 0.014, M.chromeDark);
    boltCircle(g, 10, 0.212, 0, DY + 0.02, -1.156, 'z', 0.008, 0.016, M.chromeDark);
    boltCircle(g, 8, 0.134, 0, DY, -1.716, 'z', 0.008, 0.016, M.chromeDark);

    /* — 后差速器 + 输出法兰 + 两根后半年轴 — */
    put(g, new THREE.SphereGeometry(0.136, 20, 14), M.castAlu, [0, DY - 0.078, -1.520]);
    [1, -1].forEach(function (sx) {
      put(g, cyl(0.064, 0.064, 0.030, 18), M.chromeDark, [sx * 0.190, DY - 0.078, -1.520], [0, 0, Math.PI / 2]);
      boltCircle(g, 6, 0.044, sx * 0.208, DY - 0.078, -1.520, 'x', 0.007, 0.012, M.chrome);
      put(g, cyl(0.060, 0.054, 0.076, 16), M.chromeDark, [sx * 0.262, DY - 0.078, -1.520], [0, 0, Math.PI / 2]);
      bellows(g, [sx * 0.300, DY - 0.078, -1.520], 0.086, 0.037, 'x', 5);
      put(g, cyl(0.026, 0.026, 0.300, 14), M.shaft, [sx * 0.478, DY - 0.088, -1.520], [0, 0, Math.PI / 2]);
      bellows(g, [sx * 0.626, DY - 0.098, -1.520], 0.076, 0.040, 'x', 5);
      put(g, cyl(0.052, 0.048, 0.070, 16), M.chromeDark, [sx * 0.712, DY - 0.108, -1.520], [0, 0, Math.PI / 2]);
      put(g, cyl(0.022, 0.022, 0.060, 12), M.shaft, [sx * 0.758, DY - 0.112, -1.520], [0, 0, Math.PI / 2]);
    });
    put(g, new THREE.BoxGeometry(0.052, 0.092, 0.072), M.castAlu, [0.334, DY - 0.022, -1.520]);

    /* — 分动箱（前输出）+ 传动轴 → 前差速器 — */
    put(g, softBox(0.230, 0.210, 0.210, 0.030), M.castAlu, [0, DY - 0.030, -1.060]);
    put(g, cyl(0.058, 0.058, 0.046, 16), M.chromeDark, [0, DY - 0.086, -0.962], [Math.PI / 2, 0, 0]);
    boltCircle(g, 6, 0.040, 0, DY - 0.086, -0.938, 'z', 0.007, 0.012, M.chrome);
    /* 传动轴：碳纤维管 + 两端万向节 + 三个中间支撑 */
    const SY = 0.246;
    put(g, cyl(0.042, 0.042, 2.130, 16), M.carbon, [0, SY, -0.020], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.052, 0.052, 0.040, 16), M.chromeDark, [0, SY, -0.940], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.052, 0.052, 0.040, 16), M.chromeDark, [0, SY, 1.010], [Math.PI / 2, 0, 0]);
    [-0.520, 0.080, 0.680].forEach(function (z) {
      put(g, new THREE.TorusGeometry(0.046, 0.012, 6, 16), M.suspDark, [0, SY, z], [0, 0, 0]);
      put(g, new THREE.BoxGeometry(0.070, 0.026, 0.052), M.suspDark, [0, SY - 0.062, z]);
      put(g, new THREE.BoxGeometry(0.026, 0.062, 0.052), M.suspDark, [0, SY - 0.032, z]);
    });
    /* 前差速器 */
    put(g, new THREE.SphereGeometry(0.108, 18, 12), M.castAlu, [0, 0.318, 1.150]);
    put(g, cyl(0.044, 0.044, 0.048, 14), M.chromeDark, [0, SY - 0.030, 1.070], [Math.PI / 2, 0, 0]);
    [1, -1].forEach(function (sx) {
      put(g, cyl(0.036, 0.036, 0.290, 12), M.shaft, [sx * 0.230, 0.322, 1.150], [0, 0, Math.PI / 2]);
      bellows(g, [sx * 0.386, 0.322, 1.150], 0.070, 0.034, 'x', 4);
      put(g, cyl(0.044, 0.040, 0.058, 14), M.chromeDark, [sx * 0.462, 0.328, 1.150], [0, 0, Math.PI / 2]);
    });

    /* — 机电单元 + 油冷 — */
    put(g, softBox(0.238, 0.078, 0.250, 0.020), M.alu, [0, DY + 0.220, -1.340]);
    for (let i = 0; i < 3; i++) {
      put(g, new THREE.BoxGeometry(0.048, 0.032, 0.040), M.connector, [-0.070 + i * 0.070, DY + 0.266, -1.230]);
    }
    put(g, softBox(0.154, 0.076, 0.200, 0.015), M.radiator, [0, DY + 0.236, -1.590]);
    for (let i = 0; i < 6; i++) {
      put(g, new THREE.BoxGeometry(0.150, 0.003, 0.196), M.chromeDark, [0, DY + 0.206 + i * 0.011, -1.590]);
    }
    put(g, cyl(0.012, 0.012, 0.036, 10), M.sensor, [0.192, DY + 0.060, -1.320], [0, 0, Math.PI / 2]);
    put(g, cyl(0.014, 0.014, 0.030, 10), M.connector, [0.132, DY + 0.190, -1.420]);
    put(g, softBox(0.124, 0.056, 0.092, 0.015), M.castAlu, [0, DY - 0.194, -1.500]);
    put(g, cyl(0.040, 0.040, 0.052, 14), M.suspDark, [0, DY - 0.228, -1.500]);
    return g;
  }

  /* 08c · 7 速序列式（Valkyrie 的 Ricardo 横置序列箱）
     没有液力变矩器、没有双离合，只有一根换挡鼓和一套气动执行器 —— 又轻又窄。 */
  function buildSeqBox() {
    const g = new THREE.Group();
    const DY = 0.420;

    /* — 主箱体：窄而长，用镁合金（颜色偏暗） — */
    put(g, softBox(0.262, 0.280, 0.520, 0.040), M.castAlu2, [0, DY, -1.320]);
    put(g, softBox(0.220, 0.230, 0.080, 0.030), M.castAlu2, [0, DY, -1.606]);
    for (let i = 0; i < 4; i++) {
      put(g, new THREE.BoxGeometry(0.016, 0.022, 0.500), M.castAlu, [-0.098 + i * 0.066, DY + 0.142, -1.320]);
    }
    const cb = [];
    for (let i = 0; i < 8; i++) {
      const z = -1.540 + i * 0.062;
      cb.push([0.133, DY + 0.096, z, 0, 0, Math.PI / 2]);
      cb.push([0.133, DY - 0.096, z, 0, 0, Math.PI / 2]);
      cb.push([-0.133, DY + 0.096, z, 0, 0, Math.PI / 2]);
      cb.push([-0.133, DY - 0.096, z, 0, 0, Math.PI / 2]);
    }
    bolts(g, cb, 0.0068, 0.012, M.chromeDark);
    /* 输入轴 + 离合器（碳纤维三片式） */
    put(g, new THREE.CylinderGeometry(0.186, 0.156, 0.120, 26, 1, true), M.castAlu, [0, DY + 0.010, -1.028], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) {
      put(g, cyl(0.150, 0.150, 0.010, 26), M.carbon, [0, DY + 0.010, -1.062 + i * 0.022], [Math.PI / 2, 0, 0]);
    }
    put(g, cyl(0.080, 0.080, 0.030, 20), M.alu, [0, DY + 0.010, -1.000], [Math.PI / 2, 0, 0]);
    boltCircle(g, 8, 0.104, 0, DY + 0.010, -1.002, 'z', 0.007, 0.012, M.chrome);

    /* — 换挡鼓 + 气动执行器（序列箱最标志性的外挂件） — */
    put(g, cyl(0.062, 0.062, 0.330, 20), M.alu, [0.164, DY + 0.060, -1.290], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) {
      put(g, new THREE.TorusGeometry(0.062, 0.006, 5, 16), M.chromeDark, [0.164, DY + 0.060, -1.420 + i * 0.052], [0, 0, 0]);
    }
    put(g, cyl(0.046, 0.046, 0.090, 16), M.trim, [0.164, DY + 0.060, -1.078], [Math.PI / 2, 0, 0]);
    put(g, softBox(0.062, 0.070, 0.110, 0.014), M.alu, [0.164, DY + 0.142, -1.140]);
    tubePath(g, [[0.170, DY + 0.160, -1.120], [0.210, DY + 0.190, -1.060],
      [0.190, DY + 0.210, -0.980]], 0.008, M.braid, false, 12);
    put(g, softBox(0.080, 0.062, 0.120, 0.012), M.ecu, [-0.150, DY + 0.120, -1.220]);

    /* — 后差速器 + 半轴 — */
    put(g, new THREE.SphereGeometry(0.112, 18, 12), M.castAlu, [0, DY - 0.070, -1.420]);
    [1, -1].forEach(function (sx) {
      put(g, cyl(0.052, 0.052, 0.028, 16), M.chromeDark, [sx * 0.158, DY - 0.070, -1.420], [0, 0, Math.PI / 2]);
      put(g, cyl(0.050, 0.046, 0.070, 14), M.chromeDark, [sx * 0.224, DY - 0.070, -1.420], [0, 0, Math.PI / 2]);
      bellows(g, [sx * 0.260, DY - 0.070, -1.420], 0.078, 0.034, 'x', 4);
      put(g, cyl(0.024, 0.024, 0.290, 12), M.shaft, [sx * 0.420, DY - 0.080, -1.420], [0, 0, Math.PI / 2]);
      bellows(g, [sx * 0.562, DY - 0.090, -1.420], 0.070, 0.037, 'x', 4);
      put(g, cyl(0.048, 0.044, 0.066, 14), M.chromeDark, [sx * 0.644, DY - 0.100, -1.420], [0, 0, Math.PI / 2]);
      put(g, cyl(0.020, 0.020, 0.056, 10), M.shaft, [sx * 0.688, DY - 0.104, -1.420], [0, 0, Math.PI / 2]);
    });

    /* — 变速箱油泵 / 冷却 / 传感器 — */
    put(g, cyl(0.048, 0.048, 0.110, 16), M.trim, [-0.160, DY + 0.150, -1.420], [0, 0, Math.PI / 2]);
    tubePath(g, [[-0.190, DY + 0.150, -1.470], [-0.210, DY + 0.100, -1.560],
      [-0.180, DY - 0.010, -1.600]], 0.008, M.braid, false, 12);
    put(g, cyl(0.010, 0.010, 0.032, 10), M.sensor, [0.136, DY + 0.020, -1.480], [0, 0, Math.PI / 2]);
    put(g, cyl(0.013, 0.013, 0.026, 10), M.connector, [0.100, DY - 0.144, -1.240]);
    put(g, softBox(0.100, 0.050, 0.080, 0.012), M.castAlu, [0, DY - 0.176, -1.380]);
    put(g, cyl(0.036, 0.036, 0.048, 12), M.suspDark, [0, DY - 0.206, -1.380]);
    return g;
  }

  /* 09 · 悬架与转向：前双叉臂 / 后多连杆 + SCM2 磁流变减振 */
  function buildSuspGLB(front) {
    const g = new THREE.Group();
    const z = front ? CAR.WB / 2 : -CAR.WB / 2;
    const XW = front ? CAR.TRACK_F : CAR.TRACK_R;
    const dy = 0.343;

    function joint(p, r) {
      put(g, new THREE.SphereGeometry(r || 0.024, 12, 10), M.suspDark, p);
    }

    [1, -1].forEach(function (sx) {
      const x = sx * XW;
      const xOut = sx * (XW - 0.055);

      /* — 上叉臂：两根锥形摆臂 + 球头 — */
      const uf = [sx * 0.315, 0.505, z + 0.140];
      const ur = [sx * 0.315, 0.505, z - 0.140];
      const uj = [sx * 0.690, 0.452, z + 0.018];
      tubeBetween(g, new THREE.Vector3(uf[0], uf[1], uf[2]), new THREE.Vector3(uj[0], uj[1], uj[2]), 0.0165, M.susp, 10);
      tubeBetween(g, new THREE.Vector3(ur[0], ur[1], ur[2]), new THREE.Vector3(uj[0], uj[1], uj[2]), 0.0165, M.susp, 10);
      joint(uf, 0.020); joint(ur, 0.020); joint(uj, 0.026);
      /* 上臂加强板 */
      put(g, new THREE.BoxGeometry(0.13, 0.010, 0.085), M.susp, [sx * 0.470, 0.487, z], [0, 0, sx * 0.145]);

      /* — 下叉臂：两根摆臂 + 球头 — */
      const lf = [sx * 0.300, 0.212, z + 0.175];
      const lr = [sx * 0.300, 0.212, z - 0.175];
      const lj = [sx * 0.700, 0.248, z + 0.020];
      tubeBetween(g, new THREE.Vector3(lf[0], lf[1], lf[2]), new THREE.Vector3(lj[0], lj[1], lj[2]), 0.0195, M.susp, 10);
      tubeBetween(g, new THREE.Vector3(lr[0], lr[1], lr[2]), new THREE.Vector3(lj[0], lj[1], lj[2]), 0.0195, M.susp, 10);
      joint(lf, 0.023); joint(lr, 0.023); joint(lj, 0.028);
      /* 下臂三角加强板 */
      put(g, new THREE.BoxGeometry(0.20, 0.010, 0.105), M.susp, [sx * 0.470, 0.228, z], [0, 0, sx * 0.075]);

      /* — 转向节 / 轮毂座 — */
      put(g, cyl(0.080, 0.080, 0.062, 20), M.susp, [xOut, dy, z], [0, 0, Math.PI / 2]);
      put(g, cyl(0.050, 0.050, 0.040, 16), M.suspDark, [xOut + sx * 0.042, dy, z], [0, 0, Math.PI / 2]);
      put(g, cyl(0.030, 0.030, 0.060, 14), M.shaft, [xOut + sx * 0.062, dy, z], [0, 0, Math.PI / 2]);
      put(g, new THREE.BoxGeometry(0.086, 0.088, 0.100), M.susp, [sx * 0.742, 0.432, z], [0, 0, sx * 0.10]);
      put(g, new THREE.BoxGeometry(0.086, 0.078, 0.092), M.susp, [sx * 0.748, 0.278, z], [0, 0, -sx * 0.08]);
      put(g, new THREE.BoxGeometry(0.062, 0.170, 0.056), M.susp, [sx * 0.738, 0.356, z], [0, 0, sx * 0.06]);
      put(g, new THREE.BoxGeometry(0.062, 0.030, 0.120), M.susp, [sx * 0.735, 0.356, z]);
      /* 轮速传感器 + 线 */
      put(g, cyl(0.010, 0.010, 0.028, 8), M.sensor, [sx * 0.700, dy + 0.050, z - 0.010], [0, 0, Math.PI / 2]);
      tubePath(g, [[sx * 0.700, dy + 0.064, z - 0.010], [sx * 0.640, dy + 0.110, z - 0.030],
        [sx * 0.560, dy + 0.170, z - 0.050]], 0.005, M.hose, false, 10);
      /* 制动卡钳安装凸耳 */
      put(g, new THREE.BoxGeometry(0.045, 0.070, 0.055), M.castAlu, [sx * 0.720, 0.430, z - 0.085]);
      put(g, new THREE.BoxGeometry(0.045, 0.070, 0.055), M.castAlu, [sx * 0.720, 0.270, z - 0.085]);

      /* — SCM2 减振器 + 螺旋弹簧 — */
      const lo = new THREE.Vector3(sx * 0.585, 0.245, z - 0.055);
      const hi = new THREE.Vector3(sx * 0.470, 0.720, z - 0.105);
      const axis = new THREE.Vector3().subVectors(hi, lo).normalize();
      const mid = lo.clone().addScaledVector(axis, 0.175);
      /* 下吊耳 */
      put(g, new THREE.BoxGeometry(0.045, 0.055, 0.050), M.suspDark, [lo.x, lo.y, lo.z]);
      /* 减振筒 */
      const body = put(g, cyl(0.036, 0.036, 0.260, 18), M.suspDark, [0, 0, 0]);
      body.position.copy(lo).addScaledVector(axis, 0.150);
      body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      /* 活塞杆 */
      tubeBetween(g, mid, hi, 0.0125, M.chrome, 12);
      /* 弹簧（上段密、下段疏的等刚度视觉近似） */
      spring(g, lo.clone().addScaledVector(axis, 0.062), hi.clone().addScaledVector(axis, -0.040), 0.053, 9, 0.0115, M.susp);
      /* 弹簧座 + 顶胶 + 塔顶螺栓 */
      const seat = put(g, cyl(0.060, 0.060, 0.012, 18), M.suspDark, [0, 0, 0]);
      seat.position.copy(lo).addScaledVector(axis, 0.065);
      seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      const top = put(g, cyl(0.058, 0.058, 0.018, 18), M.castAlu, [0, 0, 0]);
      top.position.copy(hi).addScaledVector(axis, -0.010);
      top.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      bolts(g, [[hi.x + 0.048, hi.y + 0.014, hi.z, 0, 0, 0],
        [hi.x - 0.048, hi.y + 0.014, hi.z, 0, 0, 0],
        [hi.x, hi.y + 0.014, hi.z + 0.048, 0, 0, 0]], 0.008, 0.016, M.chrome);
      /* 磁流变线圈（筒身上部） */
      put(g, new THREE.TorusGeometry(0.036, 0.008, 6, 16), M.connector, [lo.x + axis.x * 0.205, lo.y + axis.y * 0.205, lo.z + axis.z * 0.205],
        [Math.PI / 2, 0, 0]);
      /* 减振器线束 */
      tubePath(g, [[lo.x + axis.x * 0.210, lo.y + axis.y * 0.210, lo.z + axis.z * 0.210],
        [sx * 0.520, 0.600, z - 0.160], [sx * 0.470, 0.700, z - 0.200]], 0.005, M.hose, false, 10);

      if (!front) {
        /* 后多连杆：前束连杆 + 纵臂 */
        tubeBetween(g, new THREE.Vector3(sx * 0.330, 0.300, z - 0.215),
          new THREE.Vector3(sx * 0.690, 0.300, z - 0.070), 0.0155, M.susp, 10);
        joint([sx * 0.330, 0.300, z - 0.215], 0.020);
        joint([sx * 0.690, 0.300, z - 0.070], 0.022);
        tubeBetween(g, new THREE.Vector3(sx * 0.365, 0.330, z + 0.240),
          new THREE.Vector3(sx * 0.660, 0.345, z + 0.075), 0.0175, M.susp, 10);
        joint([sx * 0.365, 0.330, z + 0.240], 0.021);
      }
    });

    /* — 横置副车架 — */
    [1, -1].forEach(function (sx) {
      put(g, new THREE.BoxGeometry(0.055, 0.075, 0.640), M.suspDark, [sx * 0.395, 0.245, z]);
      put(g, new THREE.BoxGeometry(0.055, 0.060, 0.030), M.susp, [sx * 0.395, 0.300, z + 0.315]);
      put(g, new THREE.BoxGeometry(0.055, 0.060, 0.030), M.susp, [sx * 0.395, 0.300, z - 0.315]);
    });
    put(g, new THREE.BoxGeometry(0.760, 0.060, 0.055), M.suspDark, [0, 0.245, z + 0.300]);
    put(g, new THREE.BoxGeometry(0.760, 0.060, 0.055), M.suspDark, [0, 0.245, z - 0.290]);

    /* — 横向稳定杆 + 连接杆 — */
    const arbZ = z - 0.235;
    tubePath(g, [
      [-XW * 0.760, 0.268, z - 0.030], [-XW * 0.700, 0.238, arbZ + 0.030],
      [-0.300, 0.222, arbZ], [0, 0.220, arbZ - 0.010], [0.300, 0.222, arbZ],
      [XW * 0.700, 0.238, arbZ + 0.030], [XW * 0.760, 0.268, z - 0.030],
    ], 0.0145, M.suspDark, false, 30);
    [1, -1].forEach(function (sx) {
      tubeBetween(g, new THREE.Vector3(sx * XW * 0.745, 0.262, z - 0.030),
        new THREE.Vector3(sx * 0.640, 0.238, z - 0.140), 0.0095, M.chromeDark, 8);
      joint([sx * XW * 0.745, 0.262, z - 0.030], 0.016);
    });

    if (front) {
      /* — 齿条齿轮转向机 — */
      put(g, cyl(0.036, 0.036, 0.400, 16), M.castAlu, [0, 0.300, z + 0.175], [0, 0, Math.PI / 2]);
      put(g, cyl(0.048, 0.048, 0.085, 16), M.castAlu, [-0.210, 0.335, z + 0.175]);
      put(g, cyl(0.042, 0.042, 0.030, 12), M.connector, [-0.210, 0.380, z + 0.175]);
      put(g, cyl(0.016, 0.016, 0.070, 8), M.shaft, [-0.210, 0.415, z + 0.175]);
      [1, -1].forEach(function (sx) {
        bellows(g, [sx * 0.205, 0.300, z + 0.175], 0.105, 0.030, 'x', 5);
        tubeBetween(g, new THREE.Vector3(sx * 0.310, 0.300, z + 0.175),
          new THREE.Vector3(sx * 0.655, 0.302, z + 0.110), 0.013, M.chrome, 8);
        joint([sx * 0.310, 0.300, z + 0.175], 0.019);
        joint([sx * 0.655, 0.302, z + 0.110], 0.019);
        put(g, new THREE.BoxGeometry(0.060, 0.028, 0.030), M.suspDark, [sx * 0.700, 0.315, z + 0.075], [0, sx * 0.30, 0]);
      });
    }
    return g;
  }

  /* 11b · 碳陶制动系统（程序化版本）
     Chiron / Valkyrie 的轮组网格里，制动盘、卡钳和轮辋是同一批材质、焊在一起的片，
     抽不出来；这里按实车尺寸重建四个角：通风盘 + 单体卡钳 + 油管 + 后桥手刹。 */
  function buildBrakesProc(o) {
    const g = new THREE.Group();
    const corners = [];
    const C = [
      { sx: 1, z: o.zF, y: o.yF, R: o.rF, pist: o.calF, x: o.xF, th: o.thF || 0.038, front: true },
      { sx: -1, z: o.zF, y: o.yF, R: o.rF, pist: o.calF, x: o.xF, th: o.thF || 0.038, front: true },
      { sx: 1, z: -o.zR, y: o.yR, R: o.rR, pist: o.calR, x: o.xR, th: o.thR || 0.036, front: false },
      { sx: -1, z: -o.zR, y: o.yR, R: o.rR, pist: o.calR, x: o.xR, th: o.thR || 0.036, front: false },
    ];
    C.forEach(function (c) {
      const cg = new THREE.Group();
      cg.userData.home = new THREE.Vector3(0, 0, 0);
      cg.userData.out = new THREE.Vector3(c.sx * 0.95, -0.30, c.front ? 0.30 : -0.34);
      g.add(cg);
      corners.push(cg);

      const xd = c.sx * (c.x - 0.045);            /* 盘面略微缩进轮辋内 */
      const ro = c.R, ri = c.R * 0.585;

      /* — 盘环：打孔碳陶，外侧一圈通风槽 — */
      put(cg, cyl(ro, ro, c.th, 48), M.carbonDisc, [xd, c.y, c.z], [0, 0, Math.PI / 2]);
      /* 内外端面各压一道浅环，避免整块圆盘看起来像塑料 */
      put(cg, new THREE.TorusGeometry(ro - 0.004, 0.006, 5, 48), M.chromeDark, [xd + c.sx * c.th / 2, c.y, c.z], [0, Math.PI / 2, 0]);
      put(cg, new THREE.TorusGeometry(ro - 0.004, 0.006, 5, 48), M.chromeDark, [xd - c.sx * c.th / 2, c.y, c.z], [0, Math.PI / 2, 0]);
      /* — 铝合金中心盘（bell）+ 浮动铆钉 — */
      put(cg, cyl(ri + 0.012, ri + 0.012, 0.012, 32), M.castAlu, [xd, c.y, c.z], [0, 0, Math.PI / 2]);
      put(cg, cyl(ri * 0.52, ri * 0.52, 0.062, 24), M.alu, [xd - c.sx * 0.018, c.y, c.z], [0, 0, Math.PI / 2]);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.3;
        put(cg, cyl(0.011, 0.011, 0.020, 8), M.chrome,
          [xd + c.sx * 0.004, c.y + Math.sin(a) * (ri + 0.004), c.z + Math.cos(a) * (ri + 0.004)],
          [0, 0, Math.PI / 2]);
      }
      boltCircle(cg, 6, ri * 0.30, xd - c.sx * 0.050, c.y, c.z, 'x', 0.008, 0.014, M.chromeDark);

      /* — 单体卡钳：跨在盘缘上，位于盘的后上/后下方 — */
      const xc = xd - c.sx * 0.082;
      const cz = c.z + (c.front ? 0.174 : -0.166);
      put(cg, softBox(0.104, 0.178, 0.216, 0.022), M.castAlu, [xc, c.y, cz]);
      /* 卡钳加强筋 + 放气螺钉 + 油管接口 */
      for (let i = -1; i <= 1; i++) {
        put(cg, new THREE.BoxGeometry(0.112, 0.012, 0.034), M.chromeDark, [xc, c.y + i * 0.042, cz]);
      }
      put(cg, cyl(0.010, 0.010, 0.026, 8), M.chromeDark, [xc, c.y + 0.092, cz + 0.052]);
      put(cg, cyl(0.012, 0.012, 0.030, 8), M.sensor, [xc, c.y - 0.092, cz + 0.040]);
      /* 活塞背板（从轮辐一侧能看到） */
      put(cg, new THREE.BoxGeometry(0.022, 0.130, 0.176), M.chromeDark, [xc + c.sx * 0.056, c.y, cz]);
      /* 制动油管：卡钳 → 车身纵梁（弯两道，不直插） */
      tubePath(cg, [
        [xc + c.sx * 0.030, c.y + 0.070, cz - 0.020],
        [c.sx * (c.x - 0.235), c.y + 0.115, cz - 0.055],
        [c.sx * (c.x - 0.330), c.y + 0.180, c.z - 0.090],
        [c.sx * (c.x - 0.410), c.y + 0.215, c.z - 0.060],
      ], 0.0065, M.braid, false, 16);
      put(cg, cyl(0.011, 0.011, 0.024, 10), M.castAlu, [c.sx * (c.x - 0.410), c.y + 0.222, c.z - 0.060]);

      if (!c.front) {
        /* 后桥驻车制动：盘内的小鼓 + 拉索 */
        put(cg, cyl(c.R * 0.44, c.R * 0.44, 0.030, 26), M.castAlu, [xd - c.sx * 0.030, c.y, c.z], [0, 0, Math.PI / 2]);
        tubePath(cg, [
          [xd - c.sx * 0.030, c.y - 0.100, c.z],
          [c.sx * (c.x - 0.300), c.y - 0.120, c.z + 0.070],
          [c.sx * (c.x - 0.430), c.y - 0.060, c.z + 0.130],
        ], 0.0055, M.hose, false, 14);
      }
    });
    g.userData.spread = corners;
    g.userData.anchorCorner = corners[0];
    return g;
  }

  /* 前后悬架配对：两个子组各自朝车头/车尾散开，避免整组平移撞上发动机 */
  function buildSuspPair() {
    const sf = buildSuspGLB(true), sr = buildSuspGLB(false);
    sf.userData.home = new THREE.Vector3(); sf.userData.out = new THREE.Vector3(0, -0.05, 0.34);
    sr.userData.home = new THREE.Vector3(); sr.userData.out = new THREE.Vector3(0, -0.05, -0.34);
    const g = new THREE.Group();
    g.add(sf); g.add(sr);
    g.userData.spread = [sf, sr];
    return g;
  }

  /* 10 · 电气、散热与排气 */
  function buildElec() {
    /* 这一个总成横跨整车前后：前部散热、中部电气、后部排气。
       拆解时三段各自朝相反方向散开，否则整组平移一定会压到别的总成。 */
    const root = new THREE.Group();
    const gFront = new THREE.Group(), gMid = new THREE.Group(), gRear = new THREE.Group();
    let g = gFront;

    /* — 前散热器：芯体 + 端水室 + 散热片 + 双风扇 — */
    put(g, softBox(0.660, 0.440, 0.026, 0.012), M.radCore, [0, 0.455, 1.848]);
    for (let i = 0; i < 34; i++) {
      put(g, new THREE.BoxGeometry(0.646, 0.0026, 0.030), M.chromeDark, [0, 0.242 + i * 0.0126, 1.872]);
    }
    for (let i = 0; i < 7; i++) {
      put(g, new THREE.BoxGeometry(0.012, 0.436, 0.034), M.chromeDark, [-0.270 + i * 0.090, 0.455, 1.870]);
    }
    [1, -1].forEach(function (sx) {
      put(g, softBox(0.060, 0.452, 0.075, 0.018), M.alu, [sx * 0.352, 0.455, 1.855]);
      put(g, cyl(0.026, 0.026, 0.055, 12), M.alu, [sx * 0.352, 0.690, 1.855], [0, 0, 0]);
    });
    put(g, cyl(0.028, 0.028, 0.045, 12), M.chromeDark, [0.140, 0.700, 1.855]);
    /* 风扇导风罩 + 双风扇 */
    [1, -1].forEach(function (sx) {
      put(g, new THREE.CylinderGeometry(0.175, 0.175, 0.030, 24, 1, true), M.ecu, [sx * 0.150, 0.430, 1.800], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.048, 0.048, 0.045, 16), M.ecu, [sx * 0.150, 0.430, 1.796], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        put(g, new THREE.BoxGeometry(0.105, 0.052, 0.006), M.connector,
          [sx * 0.150 + Math.cos(a) * 0.098, 0.430 + Math.sin(a) * 0.098, 1.794],
          [0.55, 0, a]);
      }
      /* 冷却水管：散热器 → 膨胀水壶 / 水泵接口 */
      tubePath(g, [[sx * 0.352, 0.680, 1.855], [sx * 0.420, 0.700, 1.760],
        [sx * 0.430, 0.660, 1.600], [sx * 0.420, 0.616, 1.470],
        [sx * 0.372, 0.590, 1.395]], 0.027, M.hose, false, 24);
      tubePath(g, [[sx * 0.352, 0.250, 1.855], [sx * 0.400, 0.245, 1.740],
        [sx * 0.405, 0.260, 1.600], [sx * 0.386, 0.286, 1.470]], 0.024, M.hose, false, 20);
      put(g, cyl(0.030, 0.030, 0.050, 12), M.alu, [sx * 0.386, 0.286, 1.455], [Math.PI / 2, 0, 0]);
      put(g, softBox(0.095, 0.085, 0.095, 0.018), M.ecu, [sx * 0.400, 0.282, 1.432]);
    });

    /* — 侧散热器（机油 / 变速箱油） — */
    g = gMid;
    [1, -1].forEach(function (sx) {
      const grp = new THREE.Group();
      put(grp, softBox(0.030, 0.330, 0.420, 0.010), M.radCore, [0, 0, 0]);
      for (let i = 0; i < 24; i++) {
        put(grp, new THREE.BoxGeometry(0.026, 0.0026, 0.408), M.chromeDark, [0.020, -0.150 + i * 0.0130, 0]);
      }
      put(grp, softBox(0.070, 0.050, 0.440, 0.015), M.trim, [0, 0.170, 0]);
      put(grp, softBox(0.070, 0.050, 0.440, 0.015), M.trim, [0, -0.170, 0]);
      put(grp, cyl(0.020, 0.020, 0.040, 10), M.trim, [0, 0.200, 0.140]);
      put(grp, cyl(0.020, 0.020, 0.040, 10), M.trim, [0, -0.200, -0.140]);
      grp.position.set(sx * 0.760, 0.430, -0.090);
      grp.rotation.y = sx * 0.32;
      g.add(grp);
      /* 导风管 */
      put(g, softBox(0.090, 0.300, 0.240, 0.02), M.carbon, [sx * 0.700, 0.430, 0.130], [0, sx * 0.32, 0]);
      tubePath(g, [[sx * 0.720, 0.560, -0.180], [sx * 0.640, 0.600, -0.320],
        [sx * 0.480, 0.580, -0.520], [sx * 0.370, 0.545, -0.640]], 0.014, M.braid, false, 18);
      put(g, softBox(0.080, 0.075, 0.090, 0.014), M.castAlu, [sx * 0.345, 0.540, -0.665]);
      put(g, cyl(0.018, 0.018, 0.030, 10), M.chromeDark, [sx * 0.345, 0.585, -0.665]);
    });

    /* — 12 V 蓄电池 + 主保险丝盒 + 电缆 — */
    g = gFront;
    put(g, softBox(0.210, 0.165, 0.150, 0.020), M.battBox, [0.345, 0.375, 1.320]);
    put(g, new THREE.BoxGeometry(0.190, 0.012, 0.130), M.trim, [0.345, 0.462, 1.320]);
    [1, -1].forEach(function (sx) {
      put(g, cyl(0.014, 0.014, 0.022, 10), M.chrome, [0.345 + sx * 0.075, 0.470, 1.320]);
      put(g, new THREE.BoxGeometry(0.036, 0.016, 0.040), M.chromeDark, [0.345 + sx * 0.075, 0.478, 1.320]);
    });
    bolts(g, [[0.255, 0.465, 1.300], [0.435, 0.465, 1.300]], 0.007, 0.014, M.chromeDark);
    tubePath(g, [[0.270, 0.480, 1.320], [0.230, 0.520, 1.220], [0.240, 0.560, 0.980],
      [0.260, 0.600, 0.700]], 0.011, M.hose, false, 20);
    tubePath(g, [[0.270, 0.480, 1.320], [0.230, 0.500, 1.180], [0.200, 0.520, 0.900],
      [0.230, 0.530, 0.400], [0.290, 0.530, -0.200], [0.320, 0.525, -0.900],
      [0.320, 0.520, -1.060]], 0.009, M.braid, false, 36);
    put(g, softBox(0.130, 0.070, 0.110, 0.015), M.ecu, [0.255, 0.520, 0.640]);
    /* 膨胀水壶 + ABS 液压单元：给水管与制动管一个落点 */
    put(g, softBox(0.150, 0.130, 0.110, 0.022), M.trim, [-0.360, 0.560, 1.395]);
    put(g, cyl(0.026, 0.026, 0.030, 12), M.chromeDark, [-0.360, 0.632, 1.395]);
    for (let i = 0; i < 2; i++) {
      put(g, cyl(0.024, 0.024, 0.040, 12), M.alu, [-0.360 + (i ? 0.045 : -0.045), 0.500, 1.352], [Math.PI / 2, 0, 0]);
    }
    put(g, softBox(0.150, 0.110, 0.135, 0.018), M.alu, [0.380, 0.560, 1.520]);
    put(g, cyl(0.020, 0.020, 0.055, 12), M.castAlu, [0.300, 0.560, 1.520], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.030, 0.030, 0.045, 14), M.trim, [0.380, 0.628, 1.520]);

    /* — 双 ECU + 接插件 + 线束 — */
    g = gMid;
    [0, 1].forEach(function (i) {
      put(g, softBox(0.240, 0.075, 0.175, 0.012), M.ecu, [-0.320, 0.600 - i * 0.095, 0.080]);
      for (let k = 0; k < 3; k++) {
        put(g, new THREE.BoxGeometry(0.040, 0.032, 0.036), M.connector, [-0.320 - 0.070 + k * 0.070, 0.640 - i * 0.095, 0.010]);
      }
      tubePath(g, [[-0.320, 0.640 - i * 0.095, 0.010], [-0.360, 0.620 - i * 0.095, -0.150],
        [-0.330, 0.560 - i * 0.095, -0.400], [-0.300, 0.520 - i * 0.095, -0.700]], 0.010, M.hose, false, 20);
    });

    /* — 制动主缸 + 储液罐 + 制动管路 — */
    put(g, cyl(0.036, 0.036, 0.160, 16), M.castAlu, [0.340, 0.620, 1.060], [Math.PI / 2, 0, 0]);
    put(g, softBox(0.130, 0.075, 0.100, 0.015), M.trim, [0.340, 0.690, 1.030]);
    put(g, cyl(0.018, 0.018, 0.020, 10), M.chromeDark, [0.340, 0.735, 1.030]);
    [1, -1].forEach(function (sx) {
      tubePath(g, [[0.340 + sx * 0.020, 0.620, 1.140], [0.360 + sx * 0.040, 0.600, 1.300],
        [0.380 + sx * 0.055, 0.575, 1.430], [0.380 + sx * 0.045, 0.560, 1.500]], 0.007, M.braid, false, 16);
    });

    /* — 排气：中段 → 消声器 → 中置三出尾管 — */
    g = gRear;
    [1, -1].forEach(function (sx) {
      tubePath(g, [[sx * 0.322, 0.444, -1.290], [sx * 0.300, 0.420, -1.420],
        [sx * 0.240, 0.380, -1.560], [sx * 0.150, 0.360, -1.700]], 0.050, M.exhaust, false, 20);
      /* 柔性节 */
      put(g, cyl(0.056, 0.056, 0.070, 14), M.braid, [sx * 0.306, 0.432, -1.380], [Math.PI / 2, 0.22 * sx, 0]);
    });
    put(g, softBox(0.540, 0.230, 0.400, 0.055), M.exhaust, [0, 0.350, -1.900]);
    [-0.180, 0.000, 0.180].forEach(function (x) {
      put(g, new THREE.BoxGeometry(0.012, 0.240, 0.410), M.exhaust, [x, 0.350, -1.900]);
    });
    [1, -1].forEach(function (sx) {
      put(g, softBox(0.070, 0.200, 0.360, 0.020), M.exhaust, [sx * 0.300, 0.350, -1.900]);
      /* 吊耳 */
      put(g, new THREE.BoxGeometry(0.030, 0.055, 0.030), M.suspDark, [sx * 0.250, 0.490, -1.860]);
    });
    /* 尾管：中央大管 + 两侧小管（458 车系标志性三出） */
    put(g, cyl(0.060, 0.060, 0.110, 20), M.exhaust, [0, 0.345, -2.160], [Math.PI / 2, 0, 0]);
    put(g, cyl(0.050, 0.050, 0.120, 18), M.chromeDark, [0, 0.345, -2.168], [Math.PI / 2, 0, 0]);
    [1, -1].forEach(function (sx) {
      put(g, cyl(0.041, 0.041, 0.100, 18), M.exhaust, [sx * 0.118, 0.345, -2.152], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.033, 0.033, 0.110, 16), M.chromeDark, [sx * 0.118, 0.345, -2.160], [Math.PI / 2, 0, 0]);
    });
    /* 排气隔热罩（贴着消声器上沿与中段） */
    put(g, new THREE.BoxGeometry(0.470, 0.004, 0.190), M.shield, [0, 0.474, -1.905]);
    put(g, new THREE.BoxGeometry(0.470, 0.004, 0.045), M.shield, [0, 0.455, -2.010], [-0.55, 0, 0]);
    put(g, new THREE.BoxGeometry(0.300, 0.004, 0.070), M.shield, [0, 0.492, -1.635], [0.22, 0, 0]);

    /* — 尾部扩散器：碳纤维底板 + 五道导流片 — */
    put(g, softBox(1.160, 0.032, 0.320, 0.03), M.diffCarbon, [0, 0.205, -2.060], [-0.10, 0, 0]);
    for (let i = -1; i <= 1; i++) {
      put(g, new THREE.BoxGeometry(0.016, 0.098, 0.300), M.diffCarbon, [i * 0.205, 0.252, -2.060], [-0.10, 0, 0]);
    }
    put(g, new THREE.BoxGeometry(1.150, 0.010, 0.030), M.carbon, [0, 0.300, -1.930]);

    /* — 主线束（右侧门槛） — */
    g = gMid;
    tubePath(g, [[0.330, 0.500, 1.150], [0.360, 0.470, 0.700], [0.360, 0.440, 0.200],
      [0.330, 0.430, -0.300], [0.320, 0.460, -0.800], [0.320, 0.505, -1.060]], 0.013, M.hose, false, 30);
    put(g, softBox(0.110, 0.085, 0.090, 0.015), M.ecu, [0.320, 0.515, -1.090]);
    for (let i = 0; i < 2; i++) {
      put(g, new THREE.BoxGeometry(0.036, 0.028, 0.030), M.connector, [0.320 + (i ? 0.030 : -0.030), 0.560, -1.090]);
    }
    gFront.userData.home = new THREE.Vector3(); gFront.userData.out = new THREE.Vector3(0, 0.06, 1.05);
    gMid.userData.home = new THREE.Vector3(); gMid.userData.out = new THREE.Vector3(0, -0.34, 0.06);
    gRear.userData.home = new THREE.Vector3(); gRear.userData.out = new THREE.Vector3(0, 0.26, -0.58);
    root.add(gFront, gMid, gRear);
    root.userData.spread = [gFront, gMid, gRear];
    return root;
  }

  /* ============================================================
     13b · 程序化补充总成（Chiron / Valkyrie）
     ============================================================ */
  /* 散热器芯体：一片薄芯 + 若干翅片，法线朝 +z */
  function radCore(w, h, d) {
    const grp = new THREE.Group();
    put(grp, softBox(w, h, d, 0.008), M.radCore, [0, 0, 0]);
    const n = Math.max(5, Math.round(h / 0.062));
    for (let i = 0; i < n; i++) {
      put(grp, new THREE.BoxGeometry(w * 0.97, 0.0055, d * 1.12), M.chromeDark,
        [0, -h / 2 + (i + 0.5) * (h / n), 0]);
    }
    return grp;
  }

  /* 风扇：导风罩 + 轮毂 + 7 片叶，轴线朝 +z */
  function fanUnit(rad, hub, blades) {
    const grp = new THREE.Group();
    put(grp, new THREE.CylinderGeometry(rad, rad, 0.024, 22, 1, true), M.ecu, [0, 0, 0], [Math.PI / 2, 0, 0]);
    put(grp, cyl(hub, hub, 0.036, 14), M.ecu, [0, 0, 0.004], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      put(grp, new THREE.BoxGeometry(rad * 0.62, rad * 0.30, 0.005), M.connector,
        [Math.cos(a) * rad * 0.58, Math.sin(a) * rad * 0.58, 0.008], [0, 0, a + 0.55]);
    }
    return grp;
  }

  /* 排气与冷却：中置发动机把散热器摊在车头、两侧和尾部三处，
     排气从两侧缸排下来，经三元催化、消音器，从中置尾管排出。
     拆解时"冷却"朝前、"排气"朝后各自散开，避免整组平移压到别的总成。 */
  function buildExhaustCool(spec) {
    const root = new THREE.Group();
    const gCool = new THREE.Group(), gExh = new THREE.Group();
    const w16 = spec.engine === 'w16';
    let g = gCool;

    /* — 前散热器（主水箱）+ 风扇 — */
    const fr = radCore(0.780, 0.400, 0.028);
    fr.position.set(0, 0.470, 1.640);
    fr.rotation.x = -0.40;
    g.add(fr);
    [1, -1].forEach(function (sx) {
      put(g, softBox(0.056, 0.420, 0.080, 0.016), M.alu, [sx * 0.418, 0.455, 1.632], [-0.40, 0, 0]);
    });
    const fFan = fanUnit(0.170, 0.045, 7);
    fFan.position.set(0, 0.455, 1.575);
    fFan.rotation.x = -0.40;
    g.add(fFan);

    /* — 侧散热器（机油 / 变速箱油冷） — */
    [1, -1].forEach(function (sx) {
      const sr = radCore(0.300, 0.330, 0.026);
      sr.position.set(sx * 0.855, 0.450, -0.060);
      sr.rotation.y = sx * Math.PI / 2;
      sr.rotation.z = 0.10 * sx;
      g.add(sr);
      put(g, softBox(0.062, 0.048, 0.340, 0.014), M.alu, [sx * 0.800, 0.632, -0.060]);
      put(g, softBox(0.062, 0.048, 0.340, 0.014), M.alu, [sx * 0.800, 0.268, -0.060]);
    });

    /* — 中冷器（增压空气冷却）：压在发动机上方，两侧各一 — */
    [1, -1].forEach(function (sx) {
      const ic = radCore(0.360, 0.120, 0.300);
      ic.position.set(sx * 0.330, 0.760, -1.020);
      ic.rotation.x = -Math.PI / 2;
      g.add(ic);
      put(g, softBox(0.060, 0.130, 0.300, 0.016), M.castAlu, [sx * 0.520, 0.760, -1.020]);
      /* 增压管：中冷器 → 节气门 */
      tubePath(g, [[sx * 0.470, 0.790, -1.020], [sx * 0.400, 0.840, -0.900],
        [sx * 0.230, 0.860, -0.780], [sx * 0.120, 0.850, -0.700]], 0.030, M.braid, false, 18);
    });

    /* — 尾部散热器（W16 的 15 个散热器里，尾部这组给增压空气与变速箱油） — */
    [1, -1].forEach(function (sx) {
      const rr = radCore(0.320, 0.300, 0.026);
      rr.position.set(sx * 0.470, 0.430, -1.820);
      rr.rotation.x = 0.30;
      g.add(rr);
    });

    /* — 冷却水管：车头水箱 → 中置发动机 — */
    [1, -1].forEach(function (sx) {
      tubePath(g, [[sx * 0.300, 0.500, 1.640], [sx * 0.430, 0.545, 1.360],
        [sx * 0.445, 0.540, 0.760], [sx * 0.420, 0.520, 0.060],
        [sx * 0.380, 0.545, -0.560], [sx * 0.330, 0.560, -0.760]], 0.026, M.hose, false, 26);
    });

    /* — 三元催化：W16 四支（每列缸一支），V12 两支 — */
    g = gExh;
    const nCat = w16 ? 4 : 2;
    const catX = w16 ? [-0.470, -0.200, 0.200, 0.470] : [-0.270, 0.270];
    for (let i = 0; i < nCat; i++) {
      const x = catX[i];
      put(g, cyl(0.062, 0.062, 0.300, 16), M.exhaust, [x, 0.330, -1.330], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.070, 0.062, 0.055, 16), M.chromeDark, [x, 0.330, -1.170], [Math.PI / 2, 0, 0]);
      put(g, cyl(0.062, 0.070, 0.050, 16), M.chromeDark, [x, 0.330, -1.480], [Math.PI / 2, 0, 0]);
      /* 上游头段：从缸盖下来 */
      tubePath(g, [[x * 0.72, 0.560, -1.060], [x * 0.86, 0.470, -1.140],
        [x, 0.360, -1.180]], 0.040, M.exhaust, false, 16);
    }

    /* — 消音器 + 中段 + 中置尾管 — */
    [1, -1].forEach(function (sx) {
      put(g, softBox(0.290, 0.190, 0.360, 0.055), M.exhaust, [sx * 0.270, 0.340, -1.870]);
      [-0.100, 0.020, 0.140].forEach(function (z) {
        put(g, new THREE.BoxGeometry(0.300, 0.150, 0.010), M.chromeDark, [sx * 0.270, 0.340, -1.870 + z]);
      });
      /* 催化 → 消音器 */
      tubePath(g, [[sx * 0.330, 0.330, -1.500], [sx * 0.300, 0.335, -1.650],
        [sx * 0.272, 0.340, -1.690]], 0.042, M.exhaust, false, 14);
      /* 消音器 → 尾管 */
      tubePath(g, [[sx * 0.270, 0.345, -2.050], [sx * 0.200, 0.350, -2.110],
        [sx * 0.100, 0.352, -2.140]], 0.038, M.exhaust, false, 14);
      /* 隔热罩 */
      put(g, new THREE.BoxGeometry(0.330, 0.004, 0.400), M.shield, [sx * 0.270, 0.448, -1.870]);
      put(g, new THREE.BoxGeometry(0.330, 0.004, 0.120), M.shield, [sx * 0.270, 0.415, -2.100], [0.45, 0, 0]);
    });
    /* 尾管：布加迪是中置双出，阿斯顿·马丁把两根管抬到尾部中央偏上 */
    const tipY = w16 ? 0.360 : 0.560, tipZ = w16 ? -2.150 : -2.010, tipR = w16 ? 0.060 : 0.050;
    [1, -1].forEach(function (sx) {
      put(g, cyl(tipR, tipR * 1.06, 0.120, 20), M.exhaust, [sx * 0.098, tipY, tipZ], [Math.PI / 2, 0, 0]);
      put(g, cyl(tipR * 0.80, tipR * 0.80, 0.130, 18), M.chromeDark, [sx * 0.098, tipY, tipZ - 0.012], [Math.PI / 2, 0, 0]);
    });

    gCool.userData.home = new THREE.Vector3(); gCool.userData.out = new THREE.Vector3(0, 0.20, 0.72);
    gExh.userData.home = new THREE.Vector3(); gExh.userData.out = new THREE.Vector3(0, -0.10, -0.62);
    root.add(gCool, gExh);
    root.userData.spread = [gCool, gExh];
    return root;
  }

  /* 座舱内饰：桶形座椅 + 方向盘 + 多点式安全带（Valkyrie 另加座椅后防滚环）。
     这套件在装配态被车身完全包住，只在拆解时出现。 */
  function buildInterior(spec) {
    const root = new THREE.Group();
    const cage = spec.interiorCage === true;
    const SEAT_X = 0.360;

    [1, -1].forEach(function (sx) {
      const s = new THREE.Group();
      /* 坐垫 + 靠背 + 两侧包裹 */
      put(s, softBox(0.420, 0.110, 0.480, 0.045), M.alcantara, [0, 0.300, 0.070]);
      put(s, softBox(0.360, 0.060, 0.400, 0.030), M.leatherTan, [0, 0.362, 0.090]);
      const back = put(s, softBox(0.400, 0.640, 0.120, 0.048), M.leather, [0, 0.610, -0.150]);
      back.rotation.x = -0.20;
      put(s, softBox(0.290, 0.470, 0.028, 0.020), M.leatherTan, [0, 0.606, -0.086], [-0.20, 0, 0]);
      /* 靠背两侧的包夹与安全带穿孔 */
      put(s, softBox(0.070, 0.520, 0.110, 0.030), M.alcantara, [sx * -0.190, 0.620, -0.130], [-0.20, 0, 0]);
      put(s, softBox(0.070, 0.520, 0.110, 0.030), M.alcantara, [sx * 0.190, 0.620, -0.130], [-0.20, 0, 0]);
      put(s, new THREE.BoxGeometry(0.048, 0.030, 0.014), M.carbon, [sx * -0.076, 0.845, -0.212]);
      put(s, new THREE.BoxGeometry(0.048, 0.030, 0.014), M.carbon, [sx * 0.076, 0.845, -0.212]);
      /* 滑轨 */
      put(s, new THREE.BoxGeometry(0.340, 0.026, 0.030), M.suspDark, [0, 0.232, 0.230]);
      put(s, new THREE.BoxGeometry(0.340, 0.026, 0.030), M.suspDark, [0, 0.232, -0.080]);
      s.position.set(sx * SEAT_X, 0, 0.120);
      root.add(s);
    });

    /* — 方向盘：三辐 + 轮毂 + 转向柱 — */
    const wheel = new THREE.Group();
    put(wheel, new THREE.TorusGeometry(0.170, 0.023, 12, 28), M.leather, [0, 0, 0]);
    put(wheel, softBox(0.150, 0.055, 0.050, 0.020), M.carbon, [0, 0, -0.010]);
    [0, 1, -1].forEach(function (k) {
      const a = k === 0 ? -Math.PI / 2 : (k > 0 ? -Math.PI / 6 : -Math.PI * 5 / 6);
      put(wheel, new THREE.BoxGeometry(0.140, 0.040, 0.020), M.carbon,
        [Math.cos(a) * 0.085, Math.sin(a) * 0.085, -0.004], [0, 0, a]);
    });
    [1, -1].forEach(function (sx) {
      put(wheel, new THREE.BoxGeometry(0.030, 0.090, 0.014), M.castAlu, [sx * 0.190, 0.060, 0.010], [0, 0, sx * 0.25]);
    });
    wheel.position.set(-SEAT_X, 0.590, 0.560);
    wheel.rotation.x = -0.42;
    root.add(wheel);
    put(root, cyl(0.036, 0.036, 0.220, 14), M.suspDark, [-SEAT_X, 0.545, 0.680], [Math.PI / 2 - 0.42, 0, 0]);

    /* — 多点式安全带：肩带 / 腰带 + 锁扣 — */
    [1, -1].forEach(function (sx) {
      [-1, 1].forEach(function (k) {
        put(root, new THREE.BoxGeometry(0.062, 0.520, 0.008), M.webbing,
          [sx * SEAT_X + k * 0.090, 0.640, -0.070], [0.34, 0, k * 0.16]);
      });
      put(root, new THREE.BoxGeometry(0.300, 0.058, 0.008), M.webbing, [sx * SEAT_X, 0.372, 0.190], [0, 0, 0]);
      put(root, softBox(0.070, 0.055, 0.026, 0.010), M.castAlu, [sx * SEAT_X, 0.372, 0.196]);
    });

    /* — 踏板与中控台（给驾驶位一个落点，避免"方向盘悬空"） — */
    put(root, new THREE.BoxGeometry(0.090, 0.012, 0.150), M.castAlu, [-SEAT_X - 0.020, 0.226, 0.760], [0.30, 0, 0]);
    put(root, new THREE.BoxGeometry(0.090, 0.012, 0.150), M.castAlu, [-SEAT_X + 0.090, 0.222, 0.760], [0.34, 0, 0]);
    put(root, softBox(0.260, 0.110, 0.520, 0.030), M.carbon, [0, 0.400, 0.360]);

    /* — 座椅后防滚环（Valkyrie：单体壳内建的防滚结构） — */
    if (cage) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * (i / 10);
        pts.push(new THREE.Vector3(Math.cos(a) * 0.640, 0.300 + Math.sin(a) * 0.470, -0.300));
      }
      tubePath(root, pts, 0.030, M.cage, false, 12);
      [1, -1].forEach(function (sx) {
        tubeBetween(root, new THREE.Vector3(sx * 0.640, 0.300, -0.300),
          new THREE.Vector3(sx * 0.520, 0.060, -0.520), 0.026, M.cage, 12);
      });
    }

    root.userData.home = new THREE.Vector3();
    root.userData.out = new THREE.Vector3();
    return root;
  }

  /* ============================================================
     13b · 自适应分辨率
     赛道模式是持续满屏的负载：1440p + 2×DPR + MSAA 在核显/移动端
     会把帧时间顶到 25~40 ms，表现为"一顿一顿"。
     这里只看"掉帧"：连续 3 个 45 帧窗口平均 > 21.5 ms 才降一档
     （0.25 一档，最低 0.75），**只降不升** —— 双向调节会在
     "降了→变快→又升"之间来回摆，那本身就是新的顿挫。
     降到底后帧时间仍 > 21 ms，说明瓶颈不在填充率，交给 CPU 逻辑去优化。
     ?adapt=0 关掉它，便于画质对照与截图复现。
     ============================================================ */
  let dprCap = 1, dprNow = 1, dprCool = 0, dprAcc = 0, dprN = 0, dprSlow = 0;
  let shadowLo = false;
  /* 像素预算：4K 屏 × 2 倍 DPR = 8.3 M 像素，核显必然掉帧。
     上限锁在约 1440p（2.07 M）—— 超过这个数，画质提升人眼几乎看不出来，
     帧时间却是线性上涨的。 */
  const PIX_BUDGET = window.__QLEVEL === 'high' ? 4.2e6
    : window.__QLEVEL === 'low' ? 1.4e6 : 2.35e6;
  function dprInit() {
    const want = window.devicePixelRatio || 1;
    /* 预算下限 0.7：1440p 屏按预算算到 0.8，4K 算到 0.53 —— 后者太糊，
       而且 4K 屏基本都配了独显，瓶颈不在填充率，宁可少降。 */
    const budget = Math.max(0.7, Math.sqrt(PIX_BUDGET / Math.max(1, W * H)));
    dprCap = Math.min(want, Math.min(W, H) < 720 ? 1.5 : 2, budget);
    dprNow = dprCap;
    dprCool = 1.2; dprAcc = 0; dprN = 0; dprSlow = 0;
  }
  function dprApply() {
    renderer.setPixelRatio(dprNow);
    dprCool = 1.2;
  }
  function adaptRes(dt) {
    if (location.search.indexOf('adapt=0') >= 0) return;
    if (dprCool > 0) { dprCool -= dt; return; }
    dprAcc += Math.min(dt, 0.1); dprN++;
    if (dprN < 30) return;
    const avg = dprAcc / dprN;
    dprAcc = 0; dprN = 0;
    /* 阈值压在 19.6 ms（≈51 fps）：60 Hz 屏上只要平均落在 20 ms 以外，
       体感就是"隔几帧卡一下"，而不是"稳定地慢"。宁可早降一档。 */
    if (avg > 0.0196 && dprNow > 0.851) {
      if (++dprSlow >= 2) {
        dprNow = Math.max(0.85, dprNow - 0.15);
        dprSlow = 0;
        dprApply();
      }
    } else if (avg > 0.0215 && dprNow <= 0.851 && !shadowLo) {
      /* DPR 已经降到底仍然 > 21.5 ms：瓶颈不在填充率，而在每帧多渲染一遍
         全场景的阴影通道。最后一步直接关掉实时阴影（车身改由贴地软影表现），
         只做一次，不会来回切。 */
      shadowLo = true;
      const k = scene.userData.keyLight;
      if (k && k.shadow) {
        k.shadow.mapSize.set(1024, 1024);
        if (k.shadow.map) { k.shadow.map.dispose(); k.shadow.map = null; }
      }
      if (window.TRACK && window.TRACK.setShadow) window.TRACK.setShadow(0);
    } else if (avg < 0.0182) {
      dprSlow = 0;
    }
  }

  /* ============================================================
     13c · 性能诊断（?stats=1）
     帧率一个数字看不出"顿挫"：平均 60 fps 但每 5 帧卡一次（p95 40 ms）
     体感就是一顿一顿。这里显示 avg 与 p95 两个值，以及真实的
     draw call / 三角形数——判断瓶颈在 CPU 提交、填充率还是几何量。
     ============================================================ */
  const PERF = { on: false, el: null, ema: 16.7, buf: [], i: 0, acc: 0 };
  function perfInit() {
    PERF.on = location.search.indexOf('stats=1') >= 0;
    if (!PERF.on) return;
    const d = document.createElement('div');
    /* 放右下角上方：右上角是顶栏参数区，赛道模式的 HUD 也在右上，
       叠上去会互相看不清 */
    d.style.cssText = 'position:fixed;right:14px;bottom:132px;z-index:9999;'
      + 'font:11px/1.55 ui-monospace,Consolas,monospace;color:#cfe3f5;'
      + 'background:rgba(8,12,18,.62);border:1px solid rgba(150,190,225,.22);'
      + 'border-radius:6px;padding:6px 9px;pointer-events:none;white-space:pre;';
    document.body.appendChild(d);
    PERF.el = d;
  }
  function perfTick(dt) {
    if (!PERF.on || !PERF.el) return;
    const ms = Math.min(dt, 0.25) * 1000;
    PERF.ema += (ms - PERF.ema) * 0.06;
    if (PERF.buf.length < 60) PERF.buf.push(ms);
    else PERF.buf[PERF.i % 60] = ms;
    PERF.i++;
    PERF.acc += dt;
    if (PERF.acc < 0.25) return;
    PERF.acc = 0;
    const q = PERF.buf.slice().sort(function (a, b) { return a - b; });
    const p95 = q[Math.min(q.length - 1, Math.floor(q.length * 0.95))] || 0;
    const inf = renderer.info.render;
    PERF.el.textContent =
      'fps ' + (1000 / Math.max(PERF.ema, 0.01)).toFixed(0)
      + '   avg ' + PERF.ema.toFixed(1) + '   p95 ' + p95.toFixed(1) + ' ms\n'
      + 'draw ' + inf.calls + '   tri ' + (inf.triangles / 1000).toFixed(0)
      + 'k   dpr ' + dprNow.toFixed(2);
  }

  /* ============================================================
     14 · 场景
     ============================================================ */
  function initScene() {
    /* 高像素密度屏本来就靠超采样抗锯齿，再叠 4×MSAA 只是白烧填充率（集显上
       是 30% 量级的开销）；低 DPR 屏保留 MSAA，否则边缘明显发毛。
       阈值从 1.5 收到 1.25：1440p/2.3 M 像素这一档，MSAA 4× 的填充率代价
       远比它换来的边缘质量值钱，弯道里那些贴地的护栏与草叶最先牺牲它。

       high 档反过来：用户明确说显卡扛得住，高 DPR 屏也开 MSAA —— 护栏、
       灯杆、网格栅这些细结构在 2× DPR 下依然有阶梯，MSAA 补的正是这些。 */
    const msaa = window.__QLEVEL === 'high' ? true : (window.devicePixelRatio || 1) < 1.25;
    renderer = new THREE.WebGLRenderer({
      canvas: canvas, antialias: msaa, alpha: true, powerPreference: 'high-performance',
    });
    dprInit();
    renderer.setPixelRatio(dprNow);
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

    studio = new THREE.Group();
    studioLights = new THREE.Group();
    scene.add(studio);
    scene.add(studioLights);

    carRoot = new THREE.Group();
    carTilt = new THREE.Group();
    carRoot.add(carTilt);
    scene.add(carRoot);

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
    const HDRI = window.STUDIO_HDRI;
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
    studioLights.add(new THREE.HemisphereLight(0xb4bcc8, 0x0a0a0c, 0.25));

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
    scene.userData.keyLight = key;   /* 自适应降载要能改它的阴影分辨率 */
    key.shadow.normalBias = 0.012;
    studioLights.add(key);

    const fill = new THREE.DirectionalLight(0xd8e4f0, 0.35);
    fill.position.set(-6.5, 3.2, -2.5);
    studioLights.add(fill);

    const rim = new THREE.DirectionalLight(0xc6d6ec, 0.65);
    rim.position.set(1.2, 1.8, -7.5);
    studioLights.add(rim);

    const top = new THREE.DirectionalLight(0xf2f4f8, 0.25);
    top.position.set(-2.0, 8.5, -2.5);
    studioLights.add(top);

    const front = new THREE.DirectionalLight(0xeef2f8, 0.35);
    front.position.set(1.6, 1.6, 8.0);
    studioLights.add(front);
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
    studio.add(grid);
    scene.userData.grid = grid;

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.55, transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.receiveShadow = true;
    shadowPlane.renderOrder = 1;
    studio.add(shadowPlane);

    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(7.4, 3.4),
      new THREE.MeshBasicMaterial({ map: textures.contact, transparent: true, opacity: 0.8, depthWrite: false, color: 0x000000 })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.004;
    blob.renderOrder = 2;
    studio.add(blob);

    const ringMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.215, 128), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.006;
    ring.renderOrder = 3;
    studio.add(ring);
    const ring2 = new THREE.Mesh(
      new THREE.RingGeometry(5.0, 5.012, 128, 1, 0, TAU * 0.72),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false })
    );
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.006;
    ring2.renderOrder = 3;
    studio.add(ring2);
    scene.userData.ring = ring2;
  }

  /* ============================================================
     15 · 装配
     ============================================================ */
  function buildModel() {
    const spec = CARS[ACTIVE];
    const parts = partsOf(ACTIVE);
    GLB = getParsed(ACTIVE);
    let meshes = 0, tris = 0;
    parts.forEach((part) => {
      let built;
      if (spec.teardown) {
        if (part.id === 'body') built = buildBody();
        else if (part.id === 'exter') built = buildExter();
        else if (part.id === 'cabin') built = buildCabinGLB();
        else if (part.id === 'fwheel') built = buildWheelsGLB(true);
        else if (part.id === 'rwheel') built = buildWheelsGLB(false);
        else if (part.id === 'brake') built = buildBrakesGLB();
        else if (part.id === 'engine') built = buildEngineV8();
        else if (part.id === 'drive') built = buildDCT();
        else if (part.id === 'susp') {
          const sf = buildSuspGLB(true), sr = buildSuspGLB(false);
          sf.userData.home = new THREE.Vector3(); sf.userData.out = new THREE.Vector3(0, -0.05, 0.32);
          sr.userData.home = new THREE.Vector3(); sr.userData.out = new THREE.Vector3(0, -0.05, -0.32);
          built = new THREE.Group();
          built.add(sf); built.add(sr);
          built.userData.spread = [sf, sr];
        }
        else built = buildElec();
      } else {
        if (part.id === 'fwheel') built = buildWheelsGLB(true);
        else if (part.id === 'rwheel') built = buildWheelsGLB(false);
        else if (part.id === 'engine') {
          built = spec.engine === 'w16' ? buildEngineW16()
            : (spec.engine === 'v8' ? buildEngineV8({ turbo: !!spec.turbo }) : buildEngineV12());
        }
        else if (part.id === 'drive') built = spec.drive === 'awd' ? buildDSG4WD() : buildSeqBox();
        else if (part.id === 'brake') built = buildBrakesProc(spec.brake);
        else if (part.id === 'cool') built = buildExhaustCool(spec);
        else if (part.id === 'cabin') built = buildInterior(spec);
        else if (part.id === 'susp') built = buildSuspPair();
        else built = buildBucket(part.id);
      }

      const group = built.isObject3D ? built : built.group;
      group.userData.isPart = true;
      group.traverse(function (o) { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : 0) / 3; } });
      const base = new THREE.Vector3(0, 0, 0);
      group.position.copy(base);
      carTilt.add(group);

      const mod = {
        ...part, group: group, base: base,
        dir: new THREE.Vector3(part.explode[0], part.explode[1], part.explode[2]),
        dist: new THREE.Vector3(part.explode[0], part.explode[1], part.explode[2]).length(),
        anchorLocal: new THREE.Vector3(part.anchor[0], part.anchor[1], part.anchor[2]),
      };
      if (mod.dist > 0) mod.dir.normalize();
      if (mod.id === 'engine') engineModule = mod;
      /* 这几个总成内部会再散开，标签要挂在具体子组上，否则引线指向空处 */
      if (part.id === 'elec') { mod.anchorNode = group.children[0]; mod.anchorLocal.set(0, 0.45, 1.86); }
      if (part.id === 'susp') { mod.anchorNode = group.children[0]; mod.anchorLocal.set(0, 0.30, 1.65); }
      if (part.id === 'brake' && group.userData.anchorCorner) {
        mod.anchorNode = group.userData.anchorCorner;
        mod.anchorLocal.set(0.836, 0.34, 1.325);
      }
      {
        const list = group.userData.spread || [];
        const blocks = group.userData.blocks || [];
        if (blocks.length) {
          /* 分件总成的标签不能挂在总成原点：散开以后那里是个空洞，引线指向空气。
             挂到离爆心最远的那块（必然是最外侧的覆盖件）上，引线才始终落在实体上。 */
          const blast = new THREE.Vector3(0, 0.58, 0);
          let pick = null, far = -1;
          for (const m of blocks) {
            const c = m.userData.center;
            if (!c) continue;
            const dd = c.distanceTo(blast);
            if (dd > far) { far = dd; pick = m; }
          }
          if (pick) {
            mod.anchorNode = pick;
            mod.anchorLocal.copy(pick.userData.center);
          }
        }
        if (list.length || blocks.length) {
          mod.spread = function (e) {
            for (const o of list) o.position.copy(o.userData.home).addScaledVector(o.userData.out, e);
            for (const m of blocks) {
              /* dirV/amt 已由 glbGroup 按自身包围盒算好（材质分桶的车型）；
                 没算过的按整车质心兜底一次，只算一次，之后复用 */
              if (!m.userData.dirV) {
                /* 以整车质心为爆心，离得越远飞得越多——零件才散得开 */
                const d = m.userData.center.clone().sub(new THREE.Vector3(0, 0.58, 0));
                const len = d.length();
                m.userData.dirV = len > 0.03 ? d.normalize() : new THREE.Vector3(0, 1, 0);
                m.userData.amt = 0.24 + 0.38 * Math.min(len / 2.4, 1);
              }
              m.position.copy(m.userData.home).addScaledVector(m.userData.dirV, m.userData.amt * e);
            }
          };
        }
      }

      registerModule(mod);
      modules.push(mod);
      partsById.set(mod.id, mod);
    });
    console.log('MODEL ' + ACTIVE + ' parts=' + parts.length + ' meshes=' + meshes + ' tris=' + Math.round(tris));
  }

  /* 拆掉当前车型的全部网格与 UI 挂点，为切换车型让路 */
  function clearModel() {
    if (selected) select(null, false);
    setHover(null);
    for (const m of modules) {
      if (m._lbl) m._lbl.remove();
      if (m._line) m._line.remove();
      if (m._dot) m._dot.remove();
    }
    modules.length = 0;
    pickables.length = 0;
    partsById.clear();
    engineModule = null;
    /* 换车后这两个缓存都指向上一台车的材质/光源，不清掉的话新车的
       座舱内衬不会透视、补光还停在旧位置 */
    cabinShell = null; cabinShellOp = -1;
    if (cabinFill) {
      scene.remove(cabinFill);
      if (cabinFill.dispose) cabinFill.dispose();
      cabinFill = null;
    }
    for (let i = carTilt.children.length - 1; i >= 0; i--) {
      const c = carTilt.children[i];
      if (c.userData && (c.userData.isPart || c.userData.isPartRoot)) {
        carTilt.remove(c);
        /* registerModule 为了逐车调 emissive/透明度，给每个网格 clone 了一份材质，
           这些 clone 只属于这一台车。不在这里 dispose，切几次车就攒下几百个材质实例
           和它们编译出来的 shader 变体，越切越慢（几何不能 dispose：它属于
           PARSED 缓存，切回同一台车要复用）。 */
        c.traverse(function (o) {
          if (!o.isMesh || !o.material) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const mm of ms) {
            if (!mm || !mm.isMaterial || mm.userData._dead) continue;
            mm.userData._dead = true;      /* 同一材质被多个网格引用，只销毁一次 */
            mm.dispose();
          }
        });
      }
    }
    carTilt.position.y = 0;
  }

  function registerModule(mod) {
    const cache = new Map();
    mod.group.traverse(o => {
      if (!o.isMesh) return;
      o.userData.pid = mod.id;
      o.userData.cs0 = o.castShadow;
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
    /* 拆解后整体重心上移，视野中心跟着抬，否则上面三层壳体被顶出画面 */
    if (!selected) cam.tTarget.y = 0.78 + 1.05 * explode;
    LAB.stepCamera(cam, camera, dt, { dragging: dragging, explode: explode, selected: selected, W: W, H: H });
  }

  /* ============================================================
     17 · 交互
     ============================================================ */
  let dragging = false, dragMode = null;
  let lastX = 0, lastY = 0, moved = 0, downT = 0;
  let hovered = null, selected = null;
  let labelsOn = true, gridOn = true;
  let explode = 0, explodeTarget = 0, onlyId = null;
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
    if (mode === 'track') return;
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
    if (mode === 'track') return;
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
    if (mode === 'track') { e.preventDefault(); return; }
    e.preventDefault();
    cam.tRadius = clamp(cam.tRadius * Math.pow(1.0016, e.deltaY), 4.5, 40);
    cam.auto = false;
    syncToggles();
  }

  function onDblClick(e) {
    if (mode === 'track') return;
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) select(hit.id, true, true);
  }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (mode === 'track') {
      if (k === 'c' && window.TRACK) { window.TRACK.dirStop(); window.TRACK.setCam((window.TRACK.camIndex() + 1) % 5); }
      else if (k === 'd' && window.TRACK) window.TRACK.dirToggle();
      else if (k === 'h') { document.body.classList.toggle('hud-min'); }
      else if (k === ' ') { if (window.TRACK) window.TRACK.togglePause(); e.preventDefault(); }
      else if (k === 'escape' || k === 'q') setMode('studio');
      return;
    }
    if (k === 't' && !e.shiftKey) { setMode('track'); return; }
    if (k === 'e') { setExplode(explodeTarget > 0.5 ? 0 : 1); return; }
    if (k === 'o') { toggleIsolate(); return; }
    if (k === 'r') { resetView(); return; }
    if (k === 'a') { cam.auto = !cam.auto; syncToggles(); return; }
    if (k === 'l') { labelsOn = !labelsOn; if (!labelsOn) showLabels(false); syncToggles(); return; }
    if (k === 'g') { gridOn = !gridOn; scene.userData.grid.visible = gridOn; syncToggles(); return; }
    if (k === 'i') { triggerEngine(); return; }
    if (k === 'escape') {
      if (onlyId) { onlyId = null; renderDetail(selected); }
      else select(null);
      return;
    }
    if (/^[0-9]$/.test(k)) {
      const parts = partsOf(ACTIVE);
      /* 数字键 1–9 依次选中，0 接第十个；再多的总成用列表点选 */
      const idx = k === '0' ? 9 : (parseInt(k, 10) - 1);
      if (parts[idx]) select(parts[idx].id);
    }
  }

  /* 悬停拾取节流：高回报率鼠标下每帧最多执行一次 35 万面射线检测，避免移动鼠标掉帧 */
  let hoverRaf = 0, hoverX = 0, hoverY = 0;
  function updateHover(e) {
    hoverX = e.clientX; hoverY = e.clientY;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(function () {
      hoverRaf = 0;
      if (dragging || mode === 'track') return;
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

  /* 选中内部总成时把车身壳体淡成半透明：
     否则相机拉近后是贴着壳体内壁看，根本看不到里面选中的零件 */
  function setGhost(mod, on) {
    if (!mod || mod.ghosted === on) return;
    mod.ghosted = on;
    for (const r of mod.mats) {
      const m = r.mat;
      if (!m.userData.g0) {
        m.userData.g0 = {
          tr: m.transparent, op: m.opacity, dw: m.depthWrite,
          env: m.envMapIntensity, rough: m.roughness, metal: m.metalness,
          cc: m.clearcoat, ccr: m.clearcoatRoughness,
        };
      }
      if (on) {
        /* 只保留轮廓：镜面高光不压掉的话，几层壳体叠起来会把里面的零件糊成白雾 */
        m.transparent = true;
        m.opacity = Math.min(m.userData.g0.op, 0.10);
        m.depthWrite = false;
        m.envMapIntensity = 0;
        m.roughness = 1;
        m.metalness = 0;
        if (m.clearcoat !== undefined) { m.clearcoat = 0; m.clearcoatRoughness = 1; }
      } else {
        const g = m.userData.g0;
        m.transparent = g.tr; m.opacity = g.op; m.depthWrite = g.dw;
        m.envMapIntensity = g.env; m.roughness = g.rough; m.metalness = g.metal;
        if (g.cc !== undefined) { m.clearcoat = g.cc; m.clearcoatRoughness = g.ccr; }
      }
    }
    mod.group.traverse(function (o) {
      if (o.isMesh) o.castShadow = on ? false : o.userData.cs0 !== false;
    });
  }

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

  /* 座舱内衬透视：GLB 把门板、顶棚、地毯刷成了一整壳（材质名 interior_light /
     interior_dark / carpet），座椅和方向盘被严严实实包在里面 —— 拆解到再开，
     看到的也只是一块内衬壳，"座椅像丢了"就是这么来的。
     拆到 30% 以上时把这层壳打到 26% 不透明，里面的座椅才露出来；
     回到装配态（<12%）补回不透明，车才不透。 */
  let cabinShell = null, cabinShellOp = -1;
  function applyCabinShell(a) {
    if (!cabinShell) {
      const c = partsById.get('cabin');
      if (!c || !c.group) return;
      const set = new Set();
      c.group.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        const k = (o.material.userData && o.material.userData.glbKey) || '';
        if (k === 'interior_light' || k === 'interior_dark' || k === 'carpet') set.add(o.material);
      });
      cabinShell = Array.from(set);
      if (!cabinShell.length) cabinShell = null;
      if (!cabinShell) return;
    }
    const op = a > 0.30 ? 0.17 : (a < 0.12 ? 1 : -1);
    if (op < 0 || op === cabinShellOp) return;   /* 0.12~0.30 之间保持原状，避免来回跳 */
    cabinShellOp = op;
    for (const m of cabinShell) {
      m.transparent = op < 1;
      m.opacity = op;
      m.depthWrite = op >= 1;
    }
  }

  /* 座舱补光：影棚主光从斜上方打，敞篷座舱是个半封闭的口袋，光进不去，
     内饰又都是近黑材质 —— 装配态从外面看进去就是一片黑，座椅读不出来。
     在座舱中心放一盏短距离暖光（2.2 m 衰减），只照亮内饰件，
     对车外几乎无影响。拆解态跟着 cabin 总成一起移动，顺带当展台光。
     ?nointeriorlight=1 可关掉做对照。 */
  let cabinFill = null;
  function addCabinFill() {
    const c = partsById.get('cabin');
    if (!c || !c.group || cabinFill) return;
    if (location.search.indexOf('nointeriorlight=1') >= 0) return;
    /* 灯不能挂在 cabin 组里：装配态内部总成是 visible=false，整棵子树
       （包括灯）都会被跳过 —— 那正是最需要它的时候。挂到场景根，
       每帧按 cabin 总成位置跟随。 */
    const l = new THREE.PointLight(0xffe9cf, 3.4, 2.6, 2.0);
    l.position.set(0, 0.72, 0.10);
    scene.add(l);
    cabinFill = l;
  }

  function select(id, focus, keepAuto) {
    const mod = id ? partsById.get(id) : null;
    selected = mod || null;
    /* 先恢复上一次淡化的壳体 */
    for (const m of modules) setGhost(m, false);
    if (mod && isInner(mod.id)) {
      /* 只淡化这台车真的有的壳体总成（Chiron / Valkyrie 没有 exter / cabin）。
         必须跳过被选中的总成本身：法拉利的 cabin 列表里就有 'cabin'，
         点"座舱内饰"时把它自己也淡化了 → 座椅变半透明，看起来像丢了件。 */
      /* cabin 不在列表里：它在 GLB 中是一整壳内衬，整组淡化会把座椅一起做掉。
         座舱内部的透视交给 applyCabinShell 按零件层级处理。 */
      for (const sid of ['body', 'exter', 'fwheel', 'rwheel']) {
        if (mod.id === sid) continue;
        const t = partsById.get(sid);
        if (t) setGhost(t, true);
      }
    } else if (mod && mod.id === 'brake' && !isInner('brake')) {
      for (const sid of ['fwheel', 'rwheel']) setGhost(partsById.get(sid), true);
    }
    refreshHighlight();
    updateListActive();
    if (!mod) {
      onlyId = null;
      bracket.visible = false;
      cam.tTarget.set(0, 0.78, 0);
      cam.tRadius = 9.2;
      renderDetail(null);
      document.getElementById('detail').classList.remove('show');
      return;
    }
    if (onlyId && onlyId !== mod.id) onlyId = mod.id;
    renderDetail(mod);
    document.getElementById('detail').classList.add('show');
    // 内部总成被车身包住，选中时自动拉开一段
    if (['cabin', 'engine', 'drive', 'susp', 'elec', 'brake', 'fwheel', 'rwheel'].indexOf(mod.id) >= 0 && explodeTarget < 0.35) {
      setExplode(0.55);
      /* 总成要等拆解动画走完才到位，稍后再对一次焦 */
      setTimeout(function () { if (selected === mod) focusOn(mod); }, 640);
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

  function toggleIsolate() {
    if (onlyId) {
      onlyId = null;
      const showInner = explode > 0.015;
      for (const m of modules) {
        if (isInner(m.id)) {
          const stay = CAR.openTop === true && m.id === 'cabin';
          m.group.visible = stay ? true : showInner;
        } else {
          m.group.visible = true;
        }
      }
      if (selected) select(selected.id, false, true);
      return;
    }
    if (!selected) return;
    onlyId = selected.id;
    for (const m of modules) setGhost(m, false);
    focusOn(selected);
    renderDetail(selected);
  }

  function setCameraView(view) {
    const presets = {
      iso:   { theta: 0.62, phi: 1.17 },
      front: { theta: 0.00, phi: 1.38 },
      side:  { theta: Math.PI * 0.5, phi: 1.38 },
      rear:  { theta: Math.PI, phi: 1.34 },
      top:   { theta: 0.00, phi: 0.28 },
    };
    const p = presets[view];
    if (!p) return;
    /* 取最短角位移，避免相机绕大半圈甩过去 */
    const cur = cam.tTheta;
    let diff = (p.theta - cur) % TAU;
    if (diff > Math.PI) diff -= TAU;
    if (diff < -Math.PI) diff += TAU;
    cam.tTheta = cur + diff;
    cam.tPhi = p.phi;
    cam.auto = false;
    syncToggles();
  }

  function resetView() {
    onlyId = null;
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

  let studioAudioOn = false, studioAudioStart = 0, studioAudioAcc = 0, studioPopDone = false;
  function stopStudioAudio() {
    if (!studioAudioOn) return;
    studioAudioOn = false;
    if (window.ENGINE_AUDIO && mode !== 'track') ENGINE_AUDIO.stop();
  }

  function triggerEngine() {
    if (engineTarget > 0) {
      engineTarget = 0;
      clearTimeout(engineTimer);
      stopStudioAudio();
    } else {
      engineTarget = 1;
      if (mode !== 'track' && window.ENGINE_AUDIO) {
        ENGINE_AUDIO.setEngine(CAR.engine || 'v8');
        if (ENGINE_AUDIO.start()) {
          ENGINE_AUDIO.setMuted(false);
          ENGINE_AUDIO.setVolume(0.42);
          studioAudioOn = true;
          studioAudioStart = performance.now();
          studioAudioAcc = 0;
          studioPopDone = false;
        }
      }
      engineTimer = setTimeout(function () {
        engineTarget = 0;
        stopStudioAudio();
        syncToggles();
      }, 4600);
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
  /* 零件列表：随车型重建 */
  function buildList() {
    const list = document.getElementById('list');
    list.innerHTML = '';
    const parts = partsOf(ACTIVE);
    parts.forEach(p => {
      const b = document.createElement('button');
      b.className = 'mod';
      b.dataset.id = p.id;
      b.innerHTML = '<span class="ix">' + p.code + '</span>' +
        '<span class="tx"><span class="n">' + p.name + '</span><span class="e">' + p.en + '</span></span>' +
        '<span class="m">' + (p.mass > 0 ? p.mass + '<em>kg</em>' : '—') + '</span>';
      b.addEventListener('click', () => select(p.id));
      b.addEventListener('mouseenter', () => { if (!dragging) setHover(partsById.get(p.id)); });
      b.addEventListener('mouseleave', () => setHover(null));
      list.appendChild(b);
    });
    const pc = document.getElementById('pcount');
    if (pc) pc.textContent = parts.length + ' ASSEMBLIES';
    if (document.getElementById('pfoot')) {
      const hi = Math.min(parts.length, 9);
      document.getElementById('pfoot').innerHTML = '点击选择 · <kbd>1</kbd>–<kbd>' + hi + '</kbd>' +
        (parts.length > 9 ? ' · <kbd>0</kbd> 第 10 项' : '') + ' 快捷切换';
    }
  }

  /* 引线标签：随车型重建 */
  function buildLabels() {
    const ly = document.getElementById('labels');
    const lsv = document.getElementById('leaders');
    while (ly.firstChild) ly.removeChild(ly.firstChild);
    while (lsv.firstChild) lsv.removeChild(lsv.firstChild);
    const NS = 'http://www.w3.org/2000/svg';
    partsOf(ACTIVE).forEach(p => {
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
  }

  /* 顶栏：车型名 + 五个静态参数 */
  function refreshTopbar() {
    const c = CARS[ACTIVE];
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('bTitle', c.brand + ' ' + c.name);
    set('bTag', c.tag);
    set('bSub', c.sub);
    set('sWb', (c.WB * 1000).toFixed(0));
    set('sMass', c.massTxt);
    set('sPow', c.power);
    set('sTq', c.torque);
    /* LAB-CARS v3: EV header stat has no displacement. */
    if (c.dispTxt) {
      set('sDisLab', '\u52a8\u529b');
      set('sDis', '4');
      set('sDisU', '\u7535\u673a \u00b7 1200 V');
    } else {
      set('sDisLab', '\u5f15\u64ce');
      set('sDis', c.disp.toFixed(1));
      set('sDisU', c.dispU);
    }
    document.title = c.title;
  }

  function syncCarChips() {
    document.querySelectorAll('[data-car]').forEach(b => {
      b.classList.toggle('on', b.dataset.car === ACTIVE);
      b.setAttribute('aria-selected', b.dataset.car === ACTIVE ? 'true' : 'false');
    });
  }

  /* 赛道用的动力学参数（track.js 不懂车型，只认这份 spec） */
  function trackSpec(id) {
    const c = CARS[id] || CARS[ACTIVE];
    return {
      id: c.id,
      gears: c.gears, final: c.final, rRear: c.rRear, rFront: c.rFront,
      redline: c.redline, idle: c.idle,
      aLat: c.sim.aLat, powerW: c.sim.powerW, massKg: c.sim.massKg, topMs: c.sim.topMs,
      accMax: c.sim.accMax, decelMax: c.sim.decelMax,
      rollK: c.sim.rollK, pitchK: c.sim.pitchK,
      wb: c.WB, len: c.L, hgt: c.H, vmaxKmh: c.vmaxKmh,
      engine: c.engine || 'v8',   /* LAB-AUDIO-ENGINE v1 */
    };
  }

  /* 按需加载车型数据（首次只加载当前车型 5.6 MB，而非阻塞加载全部 41.3 MB）；
     首帧渲染完成后在空闲时静默预热其余车型，兼顾极速首屏与无感切车。 */
  const MODEL_LOADING = {};
  function ensureCarModel(id) {
    const spec = CARS[id];
    if (!spec) return Promise.reject(new Error('未知车型：' + id));
    if (window[spec.key] && window[spec.key].b64) return Promise.resolve();
    if (MODEL_LOADING[id]) return MODEL_LOADING[id];
    const urls = window.__CAR_MODEL_URLS || {};
    const url = urls[id];
    if (!url) return Promise.reject(new Error('缺少模型地址：' + id));
    MODEL_LOADING[id] = new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = url;
      s.async = true;
      s.onload = function () {
        if (window[spec.key] && window[spec.key].b64) resolve();
        else reject(new Error('模型脚本未提供数据：' + spec.key));
      };
      s.onerror = function () {
        delete MODEL_LOADING[id];
        reject(new Error('模型加载失败：' + url));
      };
      document.head.appendChild(s);
    });
    return MODEL_LOADING[id];
  }

  let prefetchRunning = false;
  function scheduleModelPrefetch() {
    if (prefetchRunning) return;
    prefetchRunning = true;
    const queue = Object.keys(CARS).filter(function (id) {
      return !(window[CARS[id].key] && window[CARS[id].key].b64);
    });
    let idx = 0;
    function next() {
      if (idx >= queue.length) return;
      if (window.__LAB_ACTIVE === false) { setTimeout(next, 400); return; }
      const id = queue[idx++];
      if (window[CARS[id].key] && window[CARS[id].key].b64) { setTimeout(next, 10); return; }
      ensureCarModel(id).catch(function () {}).finally(function () {
        if (typeof requestIdleCallback === 'function') {
          requestIdleCallback(function () { setTimeout(next, 35); }, { timeout: 220 });
        } else {
          setTimeout(next, 50);
        }
      });
    }
    setTimeout(next, 180);
  }

  let switchSeq = 0;
  function applyCarSwitch(id) {
    stopStudioAudio();
    engineTarget = 0;
    clearTimeout(engineTimer);
    ACTIVE = id;
    CAR = CARS[id];
    onlyId = null;
    clearModel();
    buildModel();
    addCabinFill();
    buildList();
    buildLabels();
    refreshTopbar();
    syncCarChips();
    renderDetail(null);
    for (const m of modules) {
      m.group.position.copy(m.base).addScaledVector(m.dir, m.dist * explode);
      if (m.spread) m.spread(explode);
    }
    if (window.TRACK && window.TRACK.setCar) window.TRACK.setCar(trackSpec(id));
    if (mode !== 'track') resetView();
    syncToggles();
    document.querySelectorAll('[data-car="' + id + '"]').forEach(function (b) {
      if (b.scrollIntoView) {
        try { b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' }); } catch (e) { /* noop */ }
      }
    });
    console.log('SWITCH → ' + id + ' parts=' + modules.length);
  }

  /* 换车：已加载时同步切换；未加载时按需拉取模型脚本再挂载 */
  function switchCar(id) {
    if (!CARS[id] || id === ACTIVE) return;
    const spec = CARS[id];
    const token = ++switchSeq;
    if (window[spec.key] && window[spec.key].b64) {
      applyCarSwitch(id);
      return;
    }
    document.querySelectorAll('[data-car="' + id + '"]').forEach(function (b) { b.classList.add('loading'); });
    ensureCarModel(id).then(function () {
      document.querySelectorAll('[data-car="' + id + '"]').forEach(function (b) { b.classList.remove('loading'); });
      if (token !== switchSeq) return;
      applyCarSwitch(id);
    }).catch(function (err) {
      document.querySelectorAll('[data-car="' + id + '"]').forEach(function (b) { b.classList.remove('loading'); });
      console.warn(err && err.message ? err.message : err);
    });
  }

  function initUI() {
    buildList();
    buildLabels();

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

    document.querySelectorAll('[data-car]').forEach(b => {
      b.addEventListener('click', () => switchCar(b.dataset.car));
    });

    document.querySelectorAll('[data-view]').forEach(b => {
      b.addEventListener('click', () => setCameraView(b.dataset.view));
    });

    /* 车型横向条支持滚轮左右滑动，窄屏切车更顺手 */
    ['carpick', 'tcars'].forEach(id => {
      const bar = document.getElementById(id);
      if (!bar) return;
      bar.addEventListener('wheel', e => {
        if (bar.scrollWidth <= bar.clientWidth) return;
        e.preventDefault();
        bar.scrollLeft += (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * 0.9;
      }, { passive: false });
    });

    document.querySelectorAll('.mbtn').forEach(b => {
      b.addEventListener('click', () => setMode(b.dataset.mode));
    });

    refreshTopbar();
    syncCarChips();
    renderDetail(null);
    setExplode(0);
    syncToggles();
  }

  /* ============================================================
     20.5 · 模式切换（拆解台 ⇄ 赛道）
     ============================================================ */
  let labelsBefore = true;

  function setMode(next) {
    if (next === mode) return;
    if (!window.TRACK || !window.TRACK.ready) return;
    mode = next;
    document.querySelectorAll('.mbtn').forEach(b => {
      const on = b.dataset.mode === next;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    if (next === 'track') {
      stopStudioAudio();
      engineTarget = 0;
      clearTimeout(engineTimer);
      onlyId = null;
      if (selected) select(null, false);
      if (hovered) setHover(null);
      explodeTarget = 0; explode = 0;
      /* 赛道里 animate 走的是 track 分支，不会跑座舱内衬的透视与显隐逻辑：
         若从"拆解到一半"直接进赛道，内衬还停在 26% 透明上，车身会透。
         这里显式复位一次。 */
      applyCabinShell(0);
      for (const m of modules) {
        m.group.position.copy(m.base);
        if (m.spread) m.spread(0);
        const hideInner = isInner(m.id) && !(CAR.openTop === true && m.id === 'cabin');
        m.group.visible = !hideInner;
      }
      cam.auto = false;
      if (bracket) bracket.visible = false;
      labelsBefore = labelsOn;
      labelsOn = false;
      showLabels(false);
      studio.visible = false;
      studioLights.visible = false;
      /* 静止起步：赛道日从维修区出来就该是 0 km/h。
         给 34 m/s（122 km/h）的话，玩家永远错过"第一脚油门"那一下 ——
         那一脚才是加速度最有戏的地方。 */
      window.TRACK.enter({ s: 0, v: 0, cam: 0 });
      canvas.classList.add('tkmode');
    } else {
      window.TRACK.exit();
      document.body.classList.remove('hud-min');
      studio.visible = true;
      studioLights.visible = true;
      labelsOn = labelsBefore;
      showLabels(labelsOn);
      resetView();
      syncToggles();
      canvas.classList.remove('tkmode');
    }
  }

  function renderDetail(mod) {
    const el = document.getElementById('detail');
    if (!mod) {
      const c = CARS[ACTIVE];
      el.innerHTML =
        '<div class="dt-head">' +
        '<div class="dt-code">00</div>' +
        '<div class="dt-ttl"><h2>' + c.brand + ' ' + c.name + '</h2><p>' + c.tag + '</p></div>' +
        '</div>' +
        '<div class="dt-chips"><span class="pill acc">' + partsOf(ACTIVE).length + ' 总成</span>' +
        '<span class="pill">' + c.mass + ' kg</span><span class="pill">' + (c.WB * 1000).toFixed(0) + ' mm</span></div>' +
        '<div class="ovgrid">' +
        '<div><span>车长</span><b>' + (c.L * 1000).toFixed(0) + '<i>mm</i></b></div>' +
        '<div><span>轴距</span><b>' + (c.WB * 1000).toFixed(0) + '<i>mm</i></b></div>' +
        '<div><span>最大功率</span><b>' + c.power + '<i>kW</i></b></div>' +
        '<div><span>峰值扭矩</span><b>' + c.torque + '<i>N·m</i></b></div>' +
        '</div>' +
        '<div class="dt-sec"><span>整车参数</span><span class="mono">VEHICLE</span></div>' +
        '<div class="specs">' +
        c.overview.map(s => '<div class="k">' + s[0] + '</div><div class="v">' + s[1] + '</div>').join('') +
        '</div>' +
        '<div class="hintbox">' + c.intro + '</div>';
      return;
    }
    const hasMass = mod.mass > 0;
    const pct = hasMass ? (mod.mass / CAR.mass * 100).toFixed(1) : '0.0';
    const isSolo = onlyId === mod.id;
    el.innerHTML =
      '<div class="dt-head">' +
      '<div class="dt-code">' + mod.code + '</div>' +
      '<div class="dt-ttl"><h2>' + mod.name + '</h2><p>' + mod.en + '</p></div>' +
      '<button class="dt-x" id="dtClose" aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="dt-chips">' +
      (hasMass ? '<span class="pill acc">' + mod.mass + ' kg</span>' : '') +
      (mod.tag ? '<span class="pill">' + mod.tag + '</span>' : '') +
      '</div>' +
      '<div class="dt-actions">' +
      '<button class="dt-act' + (isSolo ? ' on' : '') + '" id="dtSolo" title="隐藏其余部件，单独检视当前总成 (O)">' +
      (isSolo ? '退出隔离' : '单独查看') + '</button>' +
      '<button class="dt-act" id="dtFocus" title="将相机聚焦到当前总成">聚焦部件</button>' +
      '</div>' +
      '<div class="dt-sec"><span>技术参数</span><span class="mono">SPEC</span></div>' +
      '<div class="specs">' + mod.specs.map(s => '<div class="k">' + s[0] + '</div><div class="v">' + s[1] + '</div>').join('') + '</div>' +
      (mod.note ? '<div class="dt-sec"><span>结构说明</span><span class="mono">NOTE</span></div><p class="note">' + mod.note + '</p>' : '') +
      (hasMass ? '<div class="massrow"><div class="mline"><span>整车质量占比</span><b>' + pct + '%</b></div><div class="mbar"><i style="width:' + pct + '%"></i></div></div>' : '');
    const close = document.getElementById('dtClose');
    if (close) close.onclick = () => select(null);
    const solo = document.getElementById('dtSolo');
    if (solo) solo.onclick = () => toggleIsolate();
    const foc = document.getElementById('dtFocus');
    if (foc) foc.onclick = () => focusOn(mod);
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
      /* 总成被隐藏时（?only= 单件调试）它的引线必须一起收掉，否则满屏引线指向空处 */
      const on = (showAll || mod === selected) && mod.group.visible !== false;
      const el = mod._lbl, ln = mod._line, dot = mod._dot;
      if (!el || !ln || !dot) continue;
      if (!on) {
        el.classList.remove('show'); ln.classList.remove('show'); dot.classList.remove('show');
        continue;
      }
      _lblAnchor.copy(mod.anchorLocal);
      (mod.anchorNode || mod.group).localToWorld(_lblAnchor);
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
      it.ly = clamp(it.ly, 94, H - 134);
      if (i > 0 && it.ly - items[i - 1].ly < 25) it.ly = items[i - 1].ly + 25;
      it.ly = clamp(it.ly, 94, H - 134);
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
    perfTick(dt);

    if (mode === 'track' && window.TRACK) {
      window.TRACK.update(dt, t);
      adaptRes(dt);
      if (window.TRACK.profOn) {
        const _r0 = performance.now();
        renderer.render(scene, camera);
        window.TRACK.profRender(performance.now() - _r0, renderer.info.render);
      } else {
        renderer.render(scene, camera);
      }
      return;
    }

    explode = LAB.smoothDamp(explode, explodeTarget, __labExpVel, 0.22, dt);
    const showInner = explode > 0.015;
    for (const m of modules) {
      m.group.position.copy(m.base).addScaledVector(m.dir, m.dist * explode);
      if (m.spread) m.spread(explode);
      if (onlyId) {
        const want = m.id === onlyId;
        if (m.group.visible !== want) m.group.visible = want;
      } else if (isInner(m.id)) {
        /* 敞篷车的座舱总成常显：其余内部总成在装配态该藏（被车身包住），
           但敞篷座舱从外面就能看见，藏了就是一个空壳、座椅直接消失。 */
        const stay = CAR.openTop === true && m.id === 'cabin';
        const want = stay ? true : showInner;
        if (m.group.visible !== want) m.group.visible = want;
      } else if (!m.group.visible) {
        m.group.visible = true;
      }
    }

    applyCabinShell(explode);
    if (cabinFill) {
      const c = partsById.get('cabin');
      if (c) cabinFill.position.set(c.group.position.x, c.group.position.y + 0.72, c.group.position.z + 0.10);
    }
    engineBoost += (engineTarget - engineBoost) * (1 - Math.exp(-dt * 3));
    if (engineModule && engineBoost > 0.005) {
      engineModule.group.position.y += Math.sin(t * 62) * 0.0018 * engineBoost;
    }
    if (studioAudioOn && window.ENGINE_AUDIO) {
      studioAudioAcc += dt;
      if (studioAudioAcc >= 0.033) {
        studioAudioAcc = 0;
        const el = (performance.now() - studioAudioStart) / 1000;
        const idle = CAR.idle || 900;
        const red = CAR.redline || 8500;
        let rpm = idle, thr = 0.08, boost = 0, hit = 0;
        if (el < 0.45) {
          const u = el / 0.45;
          rpm = idle + (red * 0.42 - idle) * Math.sin(u * Math.PI * 0.5);
          thr = 0.65; boost = 0.35;
        } else if (el < 1.15) {
          const u = (el - 0.45) / 0.70;
          rpm = red * 0.42 - (red * 0.18) * u;
          thr = 0.16;
        } else if (el < 2.45) {
          const u = (el - 1.15) / 1.30;
          rpm = red * 0.24 + (red * 0.62) * (u * u * (3 - 2 * u));
          thr = 0.96; boost = 0.82;
        } else {
          const u = clamp((el - 2.45) / 2.0, 0, 1);
          rpm = red * 0.86 * (1 - u * 0.82) + idle * u * 0.82;
          thr = 0.04;
          if (!studioPopDone && el > 2.52) { studioPopDone = true; hit = 1; }
        }
        ENGINE_AUDIO.update({
          rpm: rpm, thr: thr, brk: 0, v: 0, gear: 1, slip: 0,
          hit: hit, paused: false, boost: boost, engine: CAR.engine || 'v8',
        });
      }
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
    dprInit();
    renderer.setPixelRatio(dprNow);
  }

  /* ============================================================
     20 · 启动
     ============================================================ */
  function boot() {
    const q = new URLSearchParams(location.search);
    /* 深链车型：?car=chiron */
    if (q.get('car') && CARS[q.get('car')]) ACTIVE = q.get('car');
    CAR = CARS[ACTIVE];

    if (!window[CAR.key] || !window[CAR.key].b64) {
      ensureCarModel(ACTIVE).then(bootStart).catch(function (err) {
        const l = document.getElementById('loader');
        if (l) {
          l.classList.add('err');
          const tx = l.querySelector('.ltx');
          if (tx) tx.innerHTML = '初始化失败：' + (err && err.message ? err.message : err);
        }
        console.error(err);
      });
      return;
    }
    bootStart();
  }

  function bootStart() {
    const q = new URLSearchParams(location.search);
    initScene();
    buildModel();
    initUI();
    addCabinFill();
    perfInit();
    if (location.search.indexOf('matdump') >= 0) {
      for (const m of modules) {
        if (location.search.indexOf('matdump=' + m.id) < 0 && location.search.indexOf('matdump=1') < 0) continue;
        m.group.traverse(function (o) {
          if (!o.isMesh || !o.material) return;
          const mt = o.material;
          console.log('MD ' + m.id + ' src=' + (o.userData.src || '-') + ' ' + mt.type +
            ' #' + (mt.color ? mt.color.getHexString() : '?') +
            ' op=' + mt.opacity + ' tr=' + mt.transparent + ' dw=' + mt.depthWrite +
            ' m=' + mt.metalness + ' r=' + mt.roughness +
            ' em=#' + (mt.emissive ? mt.emissive.getHexString() : '?') + '/' + mt.emissiveIntensity);
        });
      }
    }
    {
      const bb = new THREE.Box3();
      const verbose = location.search.indexOf('dbg=1') >= 0;
      for (const m of modules) {
        const b = new THREE.Box3().setFromObject(m.group);
        bb.union(b);
        if (!verbose) continue;
        const sz = b.getSize(new THREE.Vector3());
        console.log('BB ' + m.id + ' ' + sz.toArray().map(function (v) { return v.toFixed(2); }).join('x') +
          ' @' + b.getCenter(new THREE.Vector3()).toArray().map(function (v) { return v.toFixed(2); }).join(','));
      }
      console.log('SCENE car bb=' + (bb.isEmpty() ? 'EMPTY' : bb.min.toArray().map(function(v){return v.toFixed(2);}).join(',') + ' .. ' + bb.max.toArray().map(function(v){return v.toFixed(2);}).join(',')));
      /* ?blockdump=1 —— 联调：把每个总成内部的拆块（连通分量）尺寸打出来，
         用来判断 splitLoose 的阈值是否切出了可辨识的车身分件 */
      if (location.search.indexOf('blockdump=1') >= 0) {
        for (const m of modules) {
          const bl = m.group.userData.blocks || [];
          if (!bl.length) { console.log('BLK ' + m.id + ' none'); continue; }
          console.log('BLK ' + m.id + ' n=' + bl.length + ' ' + bl.map(function (o) {
            const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
            return o.userData.src + '[t' + Math.round(o.geometry.index.count / 3) + '|' +
              s.x.toFixed(2) + 'x' + s.y.toFixed(2) + 'x' + s.z.toFixed(2) + ']';
          }).join(' '));
        }
      }
    }
    initInteraction();
    /* LAB-SMOOTH v1 */
    LAB.bindCamera(cam, canvas, { syncToggles: syncToggles, minRadius: 4.5, maxRadius: 40, rotTheta: 0.0062, rotPhi: 0.0052 });
    LAB.onCar = function (id) { switchCar(id); };
    LAB.onMode = function (m) { setMode(m); };
    LAB.onActive = function (on) {
      if (!on) {
        stopStudioAudio();
        if (window.ENGINE_AUDIO) ENGINE_AUDIO.stop();
      } else if (mode === 'track' && window.TRACK && window.TRACK.resumeAudio) {
        window.TRACK.resumeAudio();
      }
    };
    if (window.TRACK) {
      window.TRACK.init({
        scene: scene, camera: camera, renderer: renderer,
        carRoot: carRoot, carTilt: carTilt, partsById: partsById,
      });
      window.TRACK.setCar(trackSpec(ACTIVE));
      window.TRACK.onExit = function () { setMode('studio'); };
    }
    animate();
    scheduleModelPrefetch();

    /* 联调：?sw=jesko,p1,chiron —— 依次切车。
       切车路径上有"拆旧模型 → 释放材质 → 建新模型 → 重建轮组"四步，
       单页里跑一遍才知道有没有把还活着的材质 dispose 掉。 */
    if (q.get('sw')) {
      const list = q.get('sw').split(',').filter(Boolean);
      let si = 0;
      const stepSw = function () {
        if (si >= list.length) { console.log('SW done cars=' + list.length); return; }
        const id = list[si++];
        try { switchCar(id); } catch (err) { console.log('SW FAIL ' + id + ' ' + err.message); }
        setTimeout(stepSw, 300);
      };
      setTimeout(stepSw, 700);
    }
    // 联调 / 深链参数：?explode=100&select=02&still=1&az=1.57&el=1.45&dist=11
    if (q.get('track')) {
      setTimeout(function () {
        setMode('track');
        if (window.TRACK) {
          window.TRACK.enter({
            s: parseFloat(q.get('s') || '0') || 0,
            v: q.has('v') ? parseFloat(q.get('v')) : 72,
            cam: parseInt(q.get('cam') || '0', 10) || 0,
            paused: q.get('paused') === '1',
            pre: parseInt(q.get('pre') || '0', 10) || 0,
            run: parseInt(q.get('run') || '0', 10) || 0,
            dir: q.get('dir') === '1',
          });
        }
      }, 120);
    }
    if (q.has('still') || q.has('explode') || q.has('select') || q.has('az')) {
      cam.auto = false;
      syncToggles();
      setTimeout(() => {
        if (q.has('explode')) setExplode((parseFloat(q.get('explode')) || 0) / 100);
        if (q.has('select')) {
          const p = partsOf(ACTIVE).find(x => x.code === q.get('select') || x.id === q.get('select'));
          if (p) select(p.id, true);
        }
        if (q.has('az')) { cam.tTheta = parseFloat(q.get('az')); cam.theta = cam.tTheta; }
        if (q.has('el')) { cam.tPhi = parseFloat(q.get('el')); cam.phi = cam.tPhi; }
        if (q.has('dist')) { cam.tRadius = parseFloat(q.get('dist')); cam.radius = cam.tRadius; }
        if (q.has('only')) {
          const ov = q.get('only');
          onlyId = (ov === '1' || ov === '' || ov === 'true') ? (selected && selected.id) || null : ov;
        }
        if (q.has('still')) {
          explode = explodeTarget;
          for (const m of modules) {
            m.group.position.copy(m.base).addScaledVector(m.dir, m.dist * explode);
            if (m.spread) m.spread(explode);
            m.group.updateWorldMatrix(true, true);
          }
          /* 拆解后重新按实际位置聚焦，静态截图才能对准被选总成 */
          if (selected) focusOn(selected);
          if (q.has('at')) {
            const a = q.get('at').split(',').map(Number);
            if (a.length === 3 && a.every(function (v) { return isFinite(v); })) cam.tTarget.set(a[0], a[1], a[2]);
          }
          if (q.has('dist')) { cam.tRadius = parseFloat(q.get('dist')); cam.radius = cam.tRadius; }
          cam.target.copy(cam.tTarget);
          updateCamera(0.016);
        }
      }, 80);
    }

    /* 联调：?probe=1 —— 打印 HUD 各块的盒子与视口，越界会标 OVERFLOW。
       "HUD 看不见 / 被裁 / 互相压住" 这类问题先看这一行，别靠猜。
       注：headless 的虚拟时钟不推进 CSS transition，op 可能读到 0，以截图为准。 */
    if (q.get('probe')) {
      setTimeout(function () {
        const vw = innerWidth, vh = innerHeight;
        const list = [
          ['gauge', '.tgauge'], ['pedals', '.tpedals'], ['panel', '.tpanel'],
          ['dock', '#tdock'], ['strip', '.tstrip'], ['corner', '.tcorner'],
          ['drive', '#tDrive'], ['hud', '.hud'], ['modebar', '.modebar'],
          ['padL', '.tpad .tpL'], ['padR', '.tpad .tpR'],
        ];
        const box = {};
        const rows = list.map(function (it) {
          const el = document.querySelector(it[1]);
          if (!el) return it[0] + '=MISSING';
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (r.width > 0 && r.height > 0) box[it[0]] = r;
          const bad = (r.bottom > vh + 1 || r.right > vw + 1 || r.top < -1 || r.left < -1) ? ' OVERFLOW' : '';
          return it[0] + '={' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' +
            Math.round(r.width) + 'x' + Math.round(r.height) + '} vis=' + cs.visibility +
            ' op=' + (+cs.opacity).toFixed(2) + bad;
        });
        /* 互相压住比越界更难发现：截图里看起来"只是有点满"，其实按钮已经盖住读数了 */
        const pairs = [['gauge', 'dock'], ['panel', 'dock'], ['gauge', 'panel'],
          ['pedals', 'dock'], ['pedals', 'panel'], ['corner', 'strip'], ['drive', 'gauge'],
          ['pedals', 'gauge'], ['strip', 'modebar'],
          ['padL', 'gauge'], ['padR', 'panel'], ['padL', 'dock'], ['padR', 'dock']];
        const hits = pairs.filter(function (p) {
          const a = box[p[0]], b = box[p[1]];
          return a && b && a.left < b.right - 2 && b.left < a.right - 2 &&
            a.top < b.bottom - 2 && b.top < a.bottom - 2;
        }).map(function (p) { return 'OVERLAP ' + p[0] + '×' + p[1]; });
        console.log('PROBE vp=' + vw + 'x' + vh + ' body=' + document.body.className + ' ' + rows.join(' | ') +
          (hits.length ? ' !! ' + hits.join(' ') : ' overlaps=none'));
      }, 1600);
    }

    if (q.get('cycle')) {
      q.get('cycle').split(',').forEach(function (id, i) {
        setTimeout(function () { switchCar(id); }, 700 + i * 700);
      });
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
