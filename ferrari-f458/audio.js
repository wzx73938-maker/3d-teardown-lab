/* ============================================================
   ENGINE AUDIO · 程序化发动机声浪（Web Audio，零音频文件）
   ------------------------------------------------------------
   参考的公开实现思路（均为开源/公开技术资料）：
     · velocity-rush/audio.js —— 引擎声用 OscillatorNode 实时合成，
       基频随 RPM 缩放，经 BiquadFilter 低通，轮胎尖叫用滤波白噪
     · gameaudiotools.dev Engine Sound Generator —— 波导/物理建模思路：
       进气、排气、缸体振动三层叠加，而不是单一振荡器
     · Web Audio 通用实践：必须在用户手势里 resume AudioContext，
       参数一律 setTargetAtTime 平滑（否则每帧改 frequency 会有 zipper noise）

   本文件把它做成四层：
     ① 点火阶次   sawtooth 基频 = rpm/60 × 点火次数，叠 4 阶谐波堆
     ② 缸体噪声   白噪 + 带通，随负载移动中心频率（进气的"嘶"）
     ③ 风噪       白噪 + 高通，∝ 速度²
     ④ 轮胎尖叫   白噪 + 窄带通，∝ 滑移量
   换挡瞬间断油 + 排气回火，是"有挡位"这件事最重要的听觉线索。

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

  const E = {};
  let ctx = null, ready = false, running = false;
  let master = null, engBus = null, lp = null, shaper = null;
  let noiseBuf = null;
  let oscs = [], gains = [];
  let engineType = 'v8';
  let blockGain = null, intakeGain = null, intakeBp = null;
  let windGain = null, windHp = null, squealGain = null, squealBp = null;
  let lastGear = 0, lastRpm = 900, cutT = 0;
  let vol = 0.5, muted = false;
  let pendingPop = 0;

  /* 软削波曲线：让锯齿的棱角变得像排气管而不是电子琴。
     tanh 归一化后输入 1 也只到 1，不会因为 waveshaper 把音量放大。 */
  function softCurve(amount) {
    const n = 1024, c = new Float32Array(n), k = Math.max(0.2, amount);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(x * k) / Math.tanh(k);
    }
    return c;
  }

  function noiseBuffer(sec) {
    const n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    /* 简单一阶差分白噪：听起来更接近"气流"而不是"电视雪花" */
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      d[i] = w * 0.85 + prev * 0.15;
      prev = w;
    }
    return b;
  }

  function build() {
    if (ready) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return false; }
    if (!ctx) return false;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : vol;
    master.connect(ctx.destination);

    /* 排气主链：锯齿堆 → 软削波 → 低通 → 总线 */
    shaper = ctx.createWaveShaper();
    shaper.curve = softCurve(1.8);
    shaper.oversample = '2x';

    lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    lp.Q.value = 1.15;

    engBus = ctx.createGain();
    engBus.gain.value = 0.34;

    shaper.connect(lp);
    lp.connect(engBus);
    engBus.connect(master);

    /* 初始阶次取兜底配方；运行期每帧由 ENGINE_PROFILES 的目标值接管 */
    for (let i = 0; i < DEFAULT_PROFILE.harm.length; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 60 * DEFAULT_PROFILE.harm[i];
      /* 每阶的增益是"配方"：基阶最厚，二阶给亮度，三阶只做边缘 */
      const g = ctx.createGain();
      g.gain.value = DEFAULT_PROFILE.base[i];
      o.connect(g);
      g.connect(shaper);
      o.start();
      oscs.push(o); gains.push(g);
    }

    noiseBuf = noiseBuffer(2.0);

    /* 进气嘶声 */
    const intakeSrc = ctx.createBufferSource();
    intakeSrc.buffer = noiseBuf;
    intakeSrc.loop = true;
    intakeBp = ctx.createBiquadFilter();
    intakeBp.type = 'bandpass';
    intakeBp.frequency.value = 900;
    intakeBp.Q.value = 0.75;
    intakeGain = ctx.createGain();
    intakeGain.gain.value = 0;
    intakeSrc.connect(intakeBp);
    intakeBp.connect(intakeGain);
    intakeGain.connect(master);
    intakeSrc.start();

    /* 风噪 */
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windHp = ctx.createBiquadFilter();
    windHp.type = 'highpass';
    windHp.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windHp);
    windHp.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    /* 轮胎尖叫 */
    const sqSrc = ctx.createBufferSource();
    sqSrc.buffer = noiseBuf;
    sqSrc.loop = true;
    squealBp = ctx.createBiquadFilter();
    squealBp.type = 'bandpass';
    squealBp.frequency.value = 1750;
    squealBp.Q.value = 7.5;
    squealGain = ctx.createGain();
    squealGain.gain.value = 0;
    sqSrc.connect(squealBp);
    squealBp.connect(squealGain);
    squealGain.connect(master);
    sqSrc.start();

    /* 换挡断油用的"闸门"：单独一级增益，短促归零比改所有参数便宜 */
    ready = true;
    return true;
  }

  /* 排气回火：一小段带通噪声爆，法拉的换挡"啪" */
  function pop(strength) {
    if (!ready || !running) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420 + Math.random() * 260, t);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.30 * strength, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t);
    src.stop(t + 0.2);
  }

  E.start = function () {
    if (!build()) return false;
    if (ctx.state === 'suspended') { ctx.resume().catch(function () {}); }
    running = true;
    return true;
  };

  E.stop = function () {
    running = false;
    if (!ready) return;
    const t = ctx.currentTime;
    /* 不要直接 stop 振荡器：退出赛道后还可能再进来，节点要复用 */
    engBus.gain.setTargetAtTime(0, t, 0.08);
    intakeGain.gain.setTargetAtTime(0, t, 0.08);
    windGain.gain.setTargetAtTime(0, t, 0.08);
    squealGain.gain.setTargetAtTime(0, t, 0.05);
  };

  E.setMuted = function (m) {
    muted = !!m;
    if (!ready) return;
    master.gain.setTargetAtTime(muted ? 0 : vol, ctx.currentTime, 0.06);
  };
  E.muted = function () { return muted; };

  E.setVolume = function (v) {
    vol = Math.max(0, Math.min(1, v));
    if (!ready || muted) return;
    master.gain.setTargetAtTime(vol, ctx.currentTime, 0.08);
  };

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
    if (!ready || !running || !st) return;
    const t = ctx.currentTime;
    const TAU = 0.035;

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

    /* 断油：换挡 / 松油门滑行 */
    if (st.gear !== lastGear && lastGear !== 0) {
      cutT = 0.085;
      pendingPop = 0.7 + Math.random() * 0.4;
    }
    lastGear = st.gear;
    if (cutT > 0) cutT -= 1 / 30;

    /* LAB-AUDIO v1: the acceleration surge opens intake/exhaust too,
       so a hard pull is audible as well as visible. */
    const boost = Math.max(0, Math.min(1, st.boost || 0));
    const load = Math.max(0, Math.min(1, (st.thr || 0) * 0.82 + boost * 0.38));
    const off = st.paused ? 0 : 1;

    for (let i = 0; i < oscs.length; i++) {
      const f = fIgn * P.harm[i];
      oscs[i].frequency.setTargetAtTime(Math.min(P.fCap, f), t, TAU);
      /* 高转时高阶谐波衰减得更快，避免变成刺耳的蜂鸣 */
      const tilt = i === 0 ? 1 : Math.pow(rpmN, i * 0.55);
      const base = P.base[i];
      const gv = base * (0.55 + 0.45 * load) * (i >= 2 ? tilt : 1) * (cutT > 0 ? 0.25 : 1);
      gains[i].gain.setTargetAtTime(gv * off, t, TAU);
    }

    const cut = cutT > 0 ? 0.18 : 1;
    /* 负载项从 0.16 提到 0.30：油门到底时的音量抬升要听得出来，
       否则"给油"和"滑行"只差一点音色，加速就没什么劲。 */
    engBus.gain.setTargetAtTime((0.26 + 0.30 * load) * cut * off, t, 0.05);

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

    const vN = Math.min(1, Math.max(0, st.v || 0) / 88.9);
    windHp.frequency.setTargetAtTime(600 + 900 * vN, t, 0.1);
    windGain.gain.setTargetAtTime(0.055 * vN * vN * off, t, 0.1);

    const sl = Math.min(1, Math.max(0, st.slip || 0));
    squealBp.frequency.setTargetAtTime(1500 + 700 * sl, t, 0.05);
    squealGain.gain.setTargetAtTime(0.18 * Math.pow(sl, 1.6) * off, t, 0.04);

    if (pendingPop > 0) { pop(pendingPop); pendingPop = 0; }
    if (st.hit > 0) pop(1.4);
    lastRpm = rpm;
  };

  E.ready = function () { return ready; };
  E.state = function () { return { ready: ready, running: running, muted: muted, vol: vol, engine: engineType }; };
  E.ctx = function () { return ctx; };
  E.lastRpm = function () { return lastRpm; };

  window.ENGINE_AUDIO = E;
})();
