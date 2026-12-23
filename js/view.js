'use strict';
/* ギリギリコメット : カメラと絵の組み立て */
(function () {
  const U = GK.U, X = GK.X, K = X.K, F = GK.F, W = GK.W, P = GK.P, ST = GK.STAGES, TAU = U.TAU;
  const { lerp, damp, smooth, sat, clamp } = U;
  const V = GK.V = {};
  let G;

  // ───────── 光の設定 ─────────
  const c2 = q => U.col(q[0], q[1]);
  const mk = d => ({ sun: U.norm(d.sun), sunC: c2(d.sunCol), skyC: c2(d.skyCol), gndC: c2(d.gndCol), fog: c2(d.fog), fogSun: c2(d.fogSun), fogD: d.fogDens, rim: c2(d.rim), edge: c2(d.edge) });
  const ENV = ST.map(mk), NIGHT = mk(Object.assign({}, ST[1], ST[1].night));
  const INSIDE = mk(Object.assign({}, ST[2], { fog: ['#1a0509', 1], fogSun: ['#1a0509', 1], fogDens: 0.0056, rim: ['#ff9a7a', 0.3] }));
  const mixE = (a, b, t) => t <= 0 ? a : t >= 1 ? b : { sun: U.norm(U.mixCol(a.sun, b.sun, t)), sunC: U.mixCol(a.sunC, b.sunC, t), skyC: U.mixCol(a.skyC, b.skyC, t), gndC: U.mixCol(a.gndC, b.gndC, t), fog: U.mixCol(a.fog, b.fog, t), fogSun: U.mixCol(a.fogSun, b.fogSun, t), fogD: lerp(a.fogD, b.fogD, t), rim: U.mixCol(a.rim, b.rim, t), edge: U.mixCol(a.edge, b.edge, t) };
  const LINE = [[1, 0.8, 0.6], [0.9, 0.97, 1], [0.35, 0.55, 0.7], [1, 0.55, 0.9], [0.65, 0.78, 1]];

  // 闇を照らす光の波
  V.wave = (x, y, s, amp, tail, hue) => {
    const a = G.waves;
    if (a.length >= 6) { let k = 0; a.forEach((w, i) => { if (w.amp < a[k].amp) k = i; }); a.splice(k, 1); }
    a.push({ x, y, s, r: 0.1, amp, tail, hue: hue || 0 });
  };

  // ───────── カメラ（#061 くっつけない。高さと勢いを画面に残す） ─────────
  V.snap = () => { const p = G.p, c = G.cam; c.x = p.x * P.cam.stickX; c.y = p.y; c.tx = p.x * 0.8; c.ty = p.y; c.back = P.cam.back; c.fov = P.cam.fov; c.roll = c.bank = c.pitch = c.lag = 0; };
  function camera(dt) {
    const p = G.p, c = G.cam, C = P.cam, b = G.st.bounds, mid = (b[1] + b[2]) / 2, wet = G.st.water && G.mode !== 'ending';
    const bk = p.hold ? -1.05 - 1.65 * p.charge : p.burst > 0 ? 1 + 3.2 * p.power : 0;
    c.x = damp(c.x, p.x * C.stickX, 9, dt);
    c.y = damp(c.y, mid + (p.y - mid) * (C.stickY + (wet ? 0.13 : 0)), 7.5, dt);
    c.back = damp(c.back, C.back + bk, p.burst > 0 ? 9 : 6, dt);
    c.tx = damp(c.tx, p.x * 0.8 + p.vx * C.lead * 0.6, 10, dt); c.ty = damp(c.ty, mid + (p.y - mid) * 0.74 + p.vy * 0.05, 9, dt);
    c.roll = damp(c.roll, -p.vx * C.roll, 7, dt);
    const fv = C.fov + (p.burst > 0 ? C.fovBurst * (0.5 + 0.5 * p.power) : p.hold ? C.fovHold * (0.5 + 0.5 * p.charge) : 0) + 10 * sat((p.v - 52) / 60);
    c.fov = damp(c.fov, fv, p.burst > 0 ? 13 : 6, dt);
    // ギュッ（しぼる）はじわっと、パッ（ほどく）は一瞬で
    c.sq = damp(c.sq || 0, p.hold ? 0.4 + 0.6 * p.charge : 0, p.hold ? 12 : 26, dt);
    c.blur = damp(c.blur || 0, p.burst > 0 ? 0.09 * p.power + 0.02 : 0, p.burst > 0 ? 26 : 9, dt);
    let eye = [c.x, c.y + C.up, c.back], tg = [c.tx, c.ty + 0.4, -C.look], fov = c.fov;
    // ギュッで寄ったときも、はしにいる自機を画面の外へ出さない（必要な分だけ、向きを自機のほうへ足す）
    const asp = X.W / X.H, tv = Math.tan(fov * Math.PI / 360) * Math.max(1, 1.15 / asp), dz = c.back + C.look;
    const keep = (v, e, t, lim) => { const a = Math.atan2(v - e, c.back), q = Math.atan(lim); return e + Math.tan(clamp(Math.atan2(t - e, dz), a - q, a + q)) * dz; };
    tg[0] = keep(p.x, eye[0], tg[0], tv * asp * 0.74); tg[1] = keep(p.y, eye[1], tg[1], tv * 0.7);
    if (G.view !== 'play') c.last = G.view;
    c.mix = damp(c.mix, G.view === 'play' ? 0 : 1, G.view === 'play' ? 6 : 3.4, dt);
    if (c.mix > 0.002) {
      const m = c.mix * c.mix * (3 - 2 * c.mix), f = c.last === 'front', a = G.t * 0.12;
      // リザルト：前に回りこんで顔を見せる。タイトル：文字を左、太陽を中央、自機を右に置く
      const e2 = f ? [p.x + 4.3 + Math.sin(a) * 0.8, p.y + 0.9, -6.4] : [c.x * 0.7 - 4.2 + Math.sin(a) * 0.9, c.y * 0.8 + 2.4, 13];
      const t2 = f ? [p.x - 3.2, p.y + 0.3, 0] : [c.x * 0.5 - 4.9, c.y * 0.75 + 2.4, -26];
      if (!f) {
        // 自機の奥行きでの視線との差を保ち、縦画面でも左のメニューに潜らせない。
        const offset = p.x - lerp(e2[0], t2[0], e2[2] / (e2[2] - t2[2]));
        const follow = offset - clamp(offset, asp <= 1 ? 3.7 : 1.8, 5.8);
        e2[0] += follow; t2[0] += follow;
      }
      eye = eye.map((v, i) => lerp(v, e2[i], m)); tg = tg.map((v, i) => lerp(v, t2[i], m)); fov = lerp(fov, f ? 46 : 60, m);
    }
    if (wet) eye[1] = Math.max(1.0, eye[1]);
    eye[0] += F.sx; eye[1] += F.sy; tg[0] += F.sx * 0.6; tg[1] += F.sy * 0.6;
    return { eye, tg, fov, roll: c.roll * (1 - c.mix) + F.sr };
  }

  // ───────── 自機：星のかたちの彗星「ギリ」 ─────────
  const rot = (v, rx, ry, rz) => {
    const ca = Math.cos(rx), sa = Math.sin(rx), cb = Math.cos(ry), sb = Math.sin(ry), cc = Math.cos(rz), sc = Math.sin(rz);
    return [cc * cb * v[0] + (cc * sb * sa - sc * ca) * v[1] + (cc * sb * ca + sc * sa) * v[2], sc * cb * v[0] + (sc * sb * sa + cc * ca) * v[1] + (sc * sb * ca - cc * sa) * v[2], -sb * v[0] + cb * sa * v[1] + cb * ca * v[2]];
  };
  const RIM = U.col('#3a1a4a', 0.35), BLACK = [0.004, 0.004, 0.01], CHEEK = U.col('#ff7a6b', 0.95), HI = [1.6, 1.6, 1.6];
  // 進路は変えずに体だけを先に倒し、左右の先端を一拍遅れて振る。
  function flight(p, dt) {
    const c = G.cam, fast = sat((p.v - 25) / 62);
    c.bank = damp(c.bank || 0, Math.tanh(p.vx * .057), 13, dt);
    c.pitch = damp(c.pitch || 0, Math.tanh(p.vy * .048), 12, dt);
    c.lag = damp(c.lag || 0, c.bank, 6, dt);
    const bank = c.bank, slip = bank - c.lag;
    let pitch = .79 + .25 * fast - c.pitch * .38, roll = -.67 * bank, yaw = -.46 * bank;
    let width = 1.04, height = .96, depth = 1.12, flex = .16 + .16 * fast, bend = -.08;
    if (p.hold) {
      // 初動で身を低くし、中心は厚みを残す。ため切りで先端まで波が伝わる（#120 #148）。
      const h = G.t - p.pressedAt, v = p.charge, k = .18 + .82 * v;
      const press = .16 * Math.sin(h * 32) * Math.exp(-8 * h);
      const beat = Math.sin(h * 13 + 4 * v) * (.023 + .038 * v);
      const squeeze = k + press + beat;
      width = 1.11 + .66 * squeeze;
      height = .88 - .53 * squeeze;
      depth = 1.06 + .19 * k;
      pitch = .36 - .21 * k - .14 * c.pitch;
      roll *= .45 - .23 * k; yaw *= .52;
      bend = -.025 - .06 * k - .48 * press + 1.12 * beat; flex = -.08 * k;
    } else if (p.burst > 0) {
      const h = G.t - p.launchedAt, snap = Math.exp(-8 * h) * Math.cos(23 * h);
      const speed = smooth(0, .24, p.burst);
      width = 1.04 - .17 * speed - .26 * snap;
      height = .96 - .07 * speed + .5 * snap;
      depth = 1.12 + 1.1 * speed + .55 * snap;
      pitch = lerp(pitch, .42 - c.pitch * .22, speed) + .31 * snap;
      flex = .26 + .54 * speed; bend = .12 * snap;
    }
    return { angles: [pitch, Math.PI + yaw, roll], stretch: [width, height, depth], flex: [flex, bend, slip * .46] };
  }
  function comet(dt) {
    const p = G.p, menu = GK.UI.menu, page = menu?.cls;
    if (!G.showComet || (G.mode === 'title' && page !== 'title' && page !== 'stars')) return;
    const hero = GK.UI.portrait();
    const who = page === 'stars' ? GK.Stars.list[menu.sel] : GK.Stars.current();
    const state = G.mode === 'clear' || G.mode === 'ending' ? 'clear'
      : p.hurtT > 0 ? 'hurt' : p.hold ? 'charge' : p.burst > 0 ? 'burst' : 'idle';
    const model = X.canStar && GK.Stars.pose(who, state, dt);
    let sx = 1, sy = 1, sz = 1;
    if (p.hurtT > 0) { const q = sat(p.hurtT * 9); sx = lerp(1, 1.42, q); sy = lerp(1, 0.6, q); sz = lerp(1, 0.8, q); }   // 1フレーム目から、ふだんと全く違う痛そうな形。戻りだけなめらかに（#140）
    else if (p.hold) { const j = Math.sin(G.t * (40 + 34 * p.charge)) * 0.035 * (0.4 + p.charge); sx = 1.12 + 0.12 * p.charge + j; sy = 0.86 - 0.08 * p.charge - j; sz = 0.95; }   // ギュッとつぶれる（#120）
    else if (p.burst > 0) { const q = sat(p.burst / p.burstMax * 1.6); sx = sy = lerp(1, 0.78, q); sz = lerp(1, 2.1, q); }                                                    // パッとのびる
    else if (p.wob > 0) { const q = Math.sin(p.wob * 26) * p.wob * 0.5; sx = 1 + q; sy = 1 - q; }
    const vib = G.stop > 0 ? Math.sin(G.t * 170) * (p.hurtT > 0 ? 0.3 : 0.08) * Math.min(1, G.stop * 9) : 0;   // 受けた側は大きく、当てた側は小さく。大から小へ収束。判定は動かさない（#047）
    const S = P.player.size, x = p.x + vib, y = p.y, rx = clamp(p.vy * 0.022, -0.7, 0.7), ry = clamp(-p.vx * 0.02, -0.7, 0.7), rz = clamp(-p.vx * 0.03, -0.8, 0.8) + p.spin + (p.hurtT > 0 ? 0.5 : 0);
    const fl = p.hurtT > 0 ? 0.7 : p.inv > 0 && p.burst <= 0 ? (Math.sin(G.t * 34) > 0 ? 0.42 : 0) : 0;
    if (model) {
      const t = G.t, wave = Math.sin(t * (page === 'stars' ? .94 : 1.8)), turn = page === 'stars' ? menu.turn : 0;
      const spin = page === 'result' ? 0 : p.spin;
      // 正面が +Z のモデルを飛行時にだけ反転。全体の伸縮は従来の1回分だけ掛ける。
      const t0 = menu?.arrival ?? 1;
      const entry = page === 'stars' ? 1 - .09 * (1 - t0) ** 3 : 1;
      const size = hero ? entry : S * (page === 'title' ? .64 : .5);
      const fly = !hero && (G.mode === 'play' || page === 'title') && p.hurtT <= 0 && p.wob <= 0 ? flight(p, dt) : null;
      if (fly && page === 'title') {
        fly.angles[0] -= .22;
        fly.angles[2] += spin;
      }
      if (fly) [sx, sy, sz] = fly.stretch;
      return {
        model, hero, pos: hero ? [0, .039 * wave, 0] : [x, y, 0],
        angles: hero ? [.07 * wave, turn + .22 + .12 * Math.sin(t * .72) - .46 * (1 - t0) ** 3, -.07 + .04 * wave + spin]
          : fly ? fly.angles : [-rx, ry + Math.PI, rz],
        flex: fly?.flex,
        scale: [size * sx, size * sy, size * sz], flash: fl, power: p.charge + (p.burst > 0 ? 1.2 : 0),
        tint: [...G.skin.body, U.save.skin ? .52 : 0]
      };
    }
    // 読込中・失敗時にも従来の星で遊べる。選択画面では別の星の姿を見せない。
    if (page === 'stars' || (hero && GK.Stars.status(who) === 'loading')) return;
    X.add(K.STAR, x, y, p.s, S * sx, S * sy, S * sz * 1.25, rx, ry, rz, G.skin.body, 0.05 + 0.5 * p.charge + (p.burst > 0 ? 0.7 : 0), 6, 0, fl, 0);
    X.add(K.STAR, x, y, p.s, S * sx * 1.12, S * sy * 1.12, S * sz * 1.3, rx, ry, rz, RIM, 0, 10, 0, 0, 0);   // 明るい空や水面でも溶けないように、暗いふちをつける（#035 #130）
    // 顔（前向き。リザルトで見える）
    const part = (k, ox, oy, oz, a, b, c, col, pat, e) => { const q = rot([ox * S * sx, oy * S * sy, oz * S * sz * 1.25], rx, ry, rz); X.add(k, x + q[0], y + q[1], p.s - q[2], a, b, c, rx, ry, rz, col, e || 0, pat, 0, 0, 0); };
    const happy = G.mode === 'clear' || G.mode === 'ending', shut = p.hold || p.hurtT > 0, bl = !shut && (G.t % 3.1) < 0.1, h = shut || bl ? 0.07 : happy ? 0.17 : 0.4;
    for (const d of [-1, 1]) {
      part(K.BALL, d * 0.125, 0.05, -0.215, 0.24, h, 0.14, BLACK, 7);
      if (h > 0.3) part(K.BALL, d * 0.125 - 0.025, 0.1, -0.245, 0.08, 0.1, 0.06, HI, 8);
      part(K.BALL, d * 0.215, -0.035, -0.185, 0.2, 0.12, 0.08, CHEEK, 8);
    }
    part(K.BALL, 0, -0.055, -0.225, happy ? 0.22 : 0.11, happy ? 0.2 : p.burst > 0 ? 0.22 : 0.07, 0.1, BLACK, 7);
  }
  // つぎに当たる・ギリギリになる障害物をさがす。印は障害物の側にだけ出し、自機には何も重ねない（#030 #035）
  function lookout() {
    const p = G.p; if (!G.showComet || G.mode !== 'play' || G.finale) return null;
    const [lo, hi] = W.range(p.s, p.s + Math.max(P.warn.min, p.v * P.warn.sec));
    for (let k = lo; k < hi; k++) {
      const o = W.objs[k]; if (o.dead || o.done || o.big || o.lunge || (o.t !== 'solid' && o.t !== 'break')) continue;
      const sl = o.soft ? P.beat.slack : 0, d = W.pass(o, p.x, p.y) - P.player.hitR + sl; if (d > P.warn.show) continue;
      return { o, d, st: d < 0 ? 2 : d < P.graze.dist[2] * G.mods.graze + sl ? 1 : 0 };
    }
    return null;
  }
  function glow() {
    const p = G.p; if (!G.showComet) return; const c = F.tailCol, k = 0.34 + 0.55 * p.charge + (p.burst > 0 ? 0.6 : 0) + 0.12 * G.pulse;
    F.emit(p.x, p.y, p.s, 0, 0, 0, 0.0005, 3.1 + 1.3 * p.charge, 3.1, c, k * 0.16, 0, 0, 0, 0, 0);
    if (p.hold && Math.random() < 0.7) { const a = U.R(0, TAU), d = U.R(2.2, 3.6); F.emit(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, p.s, -Math.cos(a) * d * 4.2, -Math.sin(a) * d * 4.2, p.v, 0.22, 0.1, 0.03, c, 2.2, 0, 1, 0, 0, 0.05); }
  }

  // ───────── くじら ─────────
  const lookAt = (dx, dy, dz) => { const l = Math.hypot(dx, dy, dz) || 1; return [Math.asin(clamp(-dy / l, -1, 1)), Math.atan2(dx, dz)]; };
  function whaleEyes(w, lid) {
    for (const d of [-1, 1]) {
      const q = X.whalePoint(w, d * 9.7, 1.4, 15, G.p.s), o = Math.sign(q[0] - w.x) || 1, a = lookAt(o * 0.75, 0.05, 0.85), z = 4.4 * w.scale;
      X.add(K.BALL, q[0], q[1], G.p.s - q[2], z, z, z, a[0], a[1], 0, W.C.eye, 1.0, 5, 0.3, 0, lid);
    }
  }
  const DIP = Math.asin(26 / 62);
  function whales(dt) {
    const a = [], p = G.p, hb = (G.beat * 0.5 % 1 + 1) % 1 * 1.4;
    if (G.jump) {
      const j = G.jump, k = j.k, f = t => Math.PI + 0.4 - t / j.T * (Math.PI + 2.45), a0 = f(j.t), a1 = f(j.t += dt);
      for (const [th, x, z] of [[Math.PI - DIP, -56, 1.1], [DIP, 56, 1.5], [DIP - 1.53, 56, 1.1]]) if (a0 > th && a1 <= th) { F.splash(x * k, j.s, z * k); if (j.near) { GK.A.sfx.splash(z); F.shake(z > 1.2 ? 2 : 1); } }
      if (j.t > j.T) G.jump = null;
      else a.push({ mode: 1, x: 0, y: -26 * k, s: j.s, scale: 0.95 * k, radius: 62 * k, angle: a1, roll: 0, col: [1.5, 0.85, 0.55], glow: 0.6, heart: hb, flash: 0 });
    }
    if (G.mode === 'ending') {
      const w = { mode: 0, dir: 1, s: p.s + 92, x: -34, y: 6 + Math.sin(G.t * 0.7) * 3, scale: 0.9, amp: 5, phase: G.t * 2, roll: Math.sin(G.t * 0.5) * 0.15, col: [1.6, 1.05, 0.7], glow: 0.7, heart: hb, flash: 0 }; a.push(w); whaleEyes(w, 0.62);
    } else if (G.stage === 4 && G.mode !== 'title' && p.s < 2897) {          // 2897：のみこまれて真っ暗になる瞬間
      const s = p.s, col = [0.75, 0.95, 1.9]; let w;
      if (s < 1560) { const u = smooth(1430, 1550, s); w = { mode: 0, dir: 1, s: s + lerp(335, 45, sat(s / 1440)), x: 7 * Math.sin(s * 0.0035), y: 33.5 + 1.2 * Math.sin(G.t * 0.7) + u * u * 170, scale: 2.2, amp: 3.2, phase: G.t * 2.1, roll: 0.06 * Math.sin(G.t * 0.4), col, glow: 0.5 + 0.5 * G.pulse, heart: hb, flash: G.whaleHit }; }
      else { const rel = W.lungeRel(s), u = 1 - smooth(1560, 1660, s), f = sat((rel - 20) / 100); w = { mode: 0, dir: -1, s: s + rel + u * 460, x: 7 * Math.sin(G.t * 0.6) * f, y: 2.5 * Math.sin(G.t * 0.9) * f + u * 40, scale: 1.6, amp: 4, phase: G.t * 2.6, roll: 0.1 * Math.sin(G.t * 0.5) * f, col, glow: 0.7 + 0.6 * G.pulse, heart: hb, flash: G.whaleHit, mouth: 1 - smooth(22, 95, rel) }; }   // 近づくほど、口が大きく開く
      a.push(w); whaleEyes(w, G.whaleHit > 0.05 ? 0.06 : 0.66);
    }
    return a;
  }
  // 闇の中の、だれかの目
  function bigEye(dt) {
    const e = G.eye; if (!e) return; e.t += dt; const p = G.p, x = -27, y = 2, s = 1300; if (p.s > s + 70) { G.eye = null; return; }
    const a = lookAt(p.x - x, p.y - y, s - p.s), bk = Math.abs(e.t - 2.3), lid = Math.min(smooth(0.35, 1.0, e.t) * 0.74, bk < 0.16 ? bk * 4.6 : 1);
    X.add(K.BALL, x, y, s, 25, 25, 25, a[0], a[1], 0, W.C.eye, 0.9, 5, 0.7, 0, Math.max(0.001, lid));
  }

  // ───────── 1フレームの絵 ─────────
  V.init = g => { G = g; };
  V.render = (dt, fx) => {
    const p = G.p, st = G.st, i = G.stage, end = G.mode === 'ending';
    if (G.skin.rainbow) F.tailCol = [0, 1, 2].map(k => 1 + 0.8 * Math.sin(G.t * 2.2 + k * TAU / 3));
    X.back = G.cam.mix > 0.01 ? 420 : 40;
    X.clearDyn();
    const cam = camera(dt);
    let env = ENV[i], mode = st.mode, sky = st.sky, mix = 0, dawn = 0, dim = G.dim;
    if (end) { env = ENV[0]; mode = 0; sky = 4; dawn = 1; }
    else if (i === 1) { mix = smooth(1440, 1580, p.s); env = mixE(ENV[1], NIGHT, mix); }
    else if (i === 4) { const k = smooth(2862, 2932, p.s); dim = Math.max(dim, 1 - Math.abs(k - 0.5) * 2 > 0 && k > 0 && k < 1 ? 1 - Math.abs(k - 0.5) * 2 : 0); if (k > 0.5) { env = INSIDE; mode = 1; sky = 2; } }
    const inside = i === 4 && mode === 1;

    for (let k = G.waves.length - 1; k >= 0; k--) { const w = G.waves[k]; w.r += 125 * fx; w.amp *= Math.exp(-fx * 0.75); if (w.amp < 0.02 || w.r > 480) G.waves.splice(k, 1); }
    const [lo, hi] = W.range(p.s - 24, p.s + X.view);
    for (let k = lo; k < hi; k++) { const o = W.objs[k]; if (o.dead || !o.draw) continue; if (o.move) o.move(o, G); o.draw(o, G); }
    if (end) for (let k = 0; k < 90; k++) {                                                    // 帰ってきた星たち
      const z = ((k * 47.3 - p.s) % 430 + 430) % 430 - 20, a = k * 2.4, d = 5 + (k * 7.7 % 24);
      X.add(K.STAR, Math.cos(a) * d * 1.3, 3 + Math.sin(a + G.t * 0.2) * d * 0.7, p.s + z, 1.3, 1.3, 1.3, 0, G.t * 2 + k, 0, W.C.star, 0.5, 4, k * 0.1, 0, 0);
    }
    const star = comet(dt), nx = G.next = lookout(); bigEye(dt);
    dim = Math.max(dim, GK.UI.dim());                                       // 惑星を見せる画面では、うしろを暗くする
    const wh = whales(G.stop > 0 ? 0 : dt);
    G.lineCol = LINE[end ? 0 : i];
    if (G.stop <= 0 && dt > 0) F.lines(G, (0.1 + 1.0 * sat((p.v - 48) / 70)) * (G.mode === 'title' ? 0.4 : 1));
    F.tailLen = lerp(9, 30, G.cam.mix); F.trail(G, cam.eye);
    if ((G.mode === 'title' && GK.UI.menu?.cls !== 'title') || star?.hero) for (const r of X.ribbons) r.n = 0;
    else if (dt > 0) glow();
    F.write();

    // 空間の曲がり。タイトルは 300m で一周する景色に周期を合わせる
    const title = G.mode === 'title', bx = st.bend[0], by = st.bend[1], calm = G.calm = damp(G.calm, G.finale || end ? 0 : title ? 0.25 : 1, 1.6, dt);
    const bend = title ? [bx * Math.sin(p.s * TAU / 300) * calm, by] : i === 0 || end ? [bx * Math.sin(p.s * 0.0034) * calm, by] : [bx * Math.sin(p.s * 0.0031 + 1) * calm, by * Math.sin(p.s * 0.0023) * calm];
    const lit = (end ? 1 : st.comet) * (0.75 + p.charge * 1.3 + (p.burst > 0 ? 1.4 : 0)) * (G.showComet ? 1 : 0);
    const g = G.glyph, q = Math.floor(G.beat / 16) % 2, vf = sat((p.v - 60) / 110);
    const tc = F.tailCol, full = p.charge >= 1;
    const page = GK.UI.menu?.cls, gallery = page === 'stars';
    const chart = page === 'select';
    const hero = star?.hero || GK.UI.portrait() || (chart ? [0, 0, X.H / X.W, 1] : null);
    const faces = [];
    if (gallery && X.canStar) GK.UI.faces().forEach((el, i) => {
      const s = GK.Stars.list[i], chosen = i === GK.UI.menu.sel;
      const model = chosen ? star?.model : GK.Stars.pose(s, 'idle', dt);
      if (!model) return;
      const a = G.t * 1.22 - i;
      faces.push({ model, hero: GK.UI.portrait(el), pos: [0, .025 * Math.sin(a), 0],
        angles: [0, .06 * Math.sin(a), .04 * Math.cos(a)], scale: [1, 1, 1],
        tint: [1, 1, 1, 0], flash: 0, power: 0, locked: !s.open() });
    });
    X.render({
      gallery: gallery || chart, hero, faces, arrival: GK.UI.menu?.arrival ?? 1, scene: chart ? 4 : gallery ? 2 : 3,
      accent: hero && U.col((gallery ? GK.Stars.list[GK.UI.menu.sel] : GK.Stars.current()).color),
      time: G.t % 3600, s0: p.s, eye: cam.eye, target: cam.tg, roll: cam.roll, fov: cam.fov, bend, env, mode, sky, star,
      water: st.water && !end ? 1 : 0, up: i === 1 && !end ? [0, 0, 1] : [0, 1, 0], mix, dawn, beat: G.pulse, run: p.s + G.off,
      city: lerp(8.5, 1.5, Math.pow(sat((p.s - 1500) / 2800), 0.7)), hue: q ? [0.35, 0.3, 1.2] : [1.2, 0.22, 0.75],
      comet: [p.x, p.y, 0], cometI: lit, cometC: [tc[0] * 1.35, tc[1] * 1.5, tc[2] * 1.6], aura: inside ? 21 : st.aura || 17,
      hit: [P.player.hitR, P.graze.dist[2] * G.mods.graze, p.burst > 0 || p.inv > 0 ? 0 : 1, G.mode === 'play' && G.showComet ? Math.max(P.warn.min, p.v * P.warn.sec) : 0.01], slack: P.beat.slack,
      mark: G.mark ? [G.mark.x, G.mark.y, p.s - G.mark.s, sat((G.mark.t - G.t) * 2.5)] : [0, 0, 0, 0],
      next: nx && nx.st && p.burst <= 0 ? [nx.o.id === undefined ? nx.o.k : nx.o.id, nx.st - 1, 0, 1] : [0, 0, 0, 0],
      orbs: GK.UI.orbs(), pulses: G.waves, whales: wh, sheets: W.sheets.filter(c => c.s > p.s + 1 && c.s < p.s + 600),
      cloudC: U.mixCol([0.37, 0.45, 0.57], [0.34, 0.25, 0.55], mix), cloudS: U.mixCol([0.2, 0.35, 0.62], [0.07, 0.05, 0.18], mix),
      glyph: g ? { vao: g.d.vao, n: g.d.n, x: g.x, y: g.y, s: g.s, size: g.size, t: g.t, a: g.a, col: g.col } : null,
      gauge: { x: p.x, y: p.y, r: 2.3 - (p.hold ? 0.25 : 0), v: p.charge, tick: P.hold.minRelease, a: (G.mode === 'play' || G.finale) && G.showComet ? (p.hold ? 1 : p.burst > 0 ? 0 : p.charge > 0.02 ? 0.55 : 0) : 0, col: full ? [1.6, 1.25, 0.4] : U.col(st.color, 1.3) },
      post: {
        ex: (end ? 0.85 : st.exposure) * (1 - 0.22 * G.cam.sq), bloom: mode === 0 ? 0.07 : 0.13, ray: end || sky === 0 ? 0.03 : sky === 3 ? 0.02 + 0.03 * G.pulse : 0,
        blur: G.cam.blur + 0.02 * vf, ca: G.cam.blur * 0.05 + (p.hurtT > 0 ? 0.04 : 0), vig: 0.42 + 0.5 * G.cam.sq + (p.hp === 1 && G.mode === 'play' ? 0.12 + 0.1 * G.pulse : 0),
        flash: clamp(Math.max(F.flashV, G.white), 0, 1), flashC: G.white > F.flashV ? [1, 0.98, 0.94] : F.flashC, inv: F.inv, sat: gallery || chart ? .96 : 1.1 - .14 * G.cam.sq, dim: clamp(dim, 0, 1)
      }
    });
  };
})();
