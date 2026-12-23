'use strict';
/* ギリギリコメット : エフェクト（粒・破片・しっぽ・画面振動・フラッシュ） */
(function () {
  const U = GK.U, X = GK.X, K = X.K, R = U.R, TAU = U.TAU;
  const F = GK.F = { tailLen: 9, tailCol: [1.7, 0.85, 0.3], sx: 0, sy: 0, sr: 0, flashV: 0, flashC: [1, 1, 1], inv: 0, fall: false, water: false, rv: 0 };
  const MAX = 2600, P = [], WHITE = [1, 1, 1], INK = [0.015, 0.012, 0.04];
  let n = 0;
  for (let i = 0; i < MAX; i++) P.push({ x: 0, y: 0, s: 0, vx: 0, vy: 0, vs: 0, life: 1, age: 0, z0: 1, z1: 1, r: 1, g: 1, b: 1, op: 0, type: 0, drag: 0, grav: 0, st: 0, rot: 0, vr: 0, seed: 0 });
  // op: 0=光（加算） 1=不透明。type: 0光 1火花 2煙 3輪 4星 5紙 6線
  const emit = F.emit = (x, y, s, vx, vy, vs, life, z0, z1, c, m, op, type, drag, grav, st) => {
    if (n >= MAX) return P[0];
    const p = P[n++];
    p.x = x; p.y = y; p.s = s; p.vx = vx; p.vy = vy; p.vs = vs; p.life = life; p.age = 0; p.z0 = z0; p.z1 = z1;
    p.r = c[0] * m; p.g = c[1] * m; p.b = c[2] * m; p.op = op; p.type = type; p.drag = drag || 0; p.grav = grav || 0; p.st = st || 0;
    p.rot = Math.random() * TAU; p.vr = 0; p.seed = Math.random();
    return p;
  };

  // ───────── 破片 ─────────
  const sh = [];
  F.shards = (x, y, s, cnt, col, size, pow, v, kind) => {
    for (let i = 0; i < cnt; i++) {
      if (sh.length > 150) sh.shift();
      const a = R(0, TAU), q = R(0.25, 1) * pow;
      sh.push({ x: x + Math.cos(a) * size * 0.5, y: y + Math.sin(a) * size * 0.5, s: s + R(-1, 1), vx: Math.cos(a) * q, vy: Math.sin(a) * q + pow * 0.12, vs: v * R(0.85, 1.6), a: R(0, 6), b: R(0, 6), c: R(0, 6), wa: R(-9, 9), wb: R(-9, 9), z: size * R(0.35, 1), t: 0, life: R(0.7, 1.5), col, kind: kind === undefined ? K.SHARD : kind });
    }
  };

  // ───────── 組み合わせ ─────────
  F.ring = (x, y, s, v, size, col, life) => {
    emit(x, y, s, 0, 0, v, life * 0.9, size * 0.1, size * 0.92, INK, 1, 0.5, 3, 0, 0, 0);      // 明るい背景でも見えるように暗い輪を敷く（#130）
    emit(x, y, s, 0, 0, v, life, size * 0.12, size, col, 1.5, 0, 3, 0, 0, 0);
  };
  F.smash = (x, y, s, col, big, v) => {
    const k = big ? 1.7 : 1;
    emit(x, y, s, 0, 0, v, 0.11, 2 * k, 4 * k, WHITE, 0.9, 0.3, 0, 0, 0, 0);                    // 閃光
    F.ring(x, y, s, v * 0.9, 5.2 * k * k, col, big ? 0.5 : 0.32);
    for (let i = 0; i < (big ? 46 : 20); i++) {                                               // 火花
      const a = R(0, TAU), q = R(8, 34) * k;
      emit(x, y, s, Math.cos(a) * q, Math.sin(a) * q, v * R(0.7, 1.5), R(0.25, 0.6), R(0.07, 0.17) * k, 0.02, i % 3 ? col : WHITE, 2.6, 0, 1, 2.4, 14, 0.035);
    }
    for (let i = 0; i < (big ? 12 : 4); i++) { const a = R(0, TAU), q = R(2, 9) * k; emit(x, y, s + R(-1, 2), Math.cos(a) * q, Math.sin(a) * q, v * R(0.4, 0.9), R(0.5, 1), 0.7 * k, 2.6 * k, INK, 1.6, 0.42, 2, 2, -3, 0); }   // 残煙
    F.shards(x, y, s, big ? 22 : 8, col, big ? 1.5 : 1.0, big ? 26 : 16, v);
  };
  F.graze = (x, y, s, nx, ny, tier, v) => {
    const c = tier === 2 ? [1, 0.95, 0.75] : [1, 0.72, 0.32], m = 5 + tier * 8;
    for (let i = 0; i < m; i++) {
      const q = R(3, 14 + tier * 6), t = R(-9, 9);
      emit(x + nx * 0.9, y + ny * 0.9, s + R(-0.5, 0.8), -nx * q * 0.4 - ny * t, -ny * q * 0.4 + nx * t, v * R(0.15, 0.6), R(0.16, 0.42), R(0.05, 0.11) + tier * 0.02, 0.01, i % 2 ? c : WHITE, 2.8, 0, 1, 1, 10, 0.03);
    }
    if (tier === 2) { emit(x + nx, y + ny, s, 0, 0, v, 0.13, 1, 2, c, 0.7, 0, 0, 0, 0, 0); }   // 自機を囲む輪は、当たり判定に見えるので出さない
  };
  F.hurt = (x, y, s, v) => {
    emit(x, y, s, 0, 0, v * 0.6, 0.16, 2, 5, WHITE, 0.9, 0.6, 0, 0, 0, 0);
    F.ring(x, y, s, v * 0.6, 7, [1, 0.25, 0.2], 0.42);
    for (let i = 0; i < 26; i++) { const a = R(0, TAU), q = R(6, 26); emit(x, y, s, Math.cos(a) * q, Math.sin(a) * q, v * R(0.2, 0.9), R(0.3, 0.7), R(0.09, 0.2), 0.02, i % 2 ? [1, 0.35, 0.2] : [1, 0.85, 0.5], 2.2, 0, 1, 2, 18, 0.03); }
    for (let i = 0; i < 8; i++) emit(x, y, s, R(-6, 6), R(-4, 7), v * R(0.3, 0.7), R(0.5, 0.9), 0.8, 2.6, INK, 1.5, 0.5, 2, 2, -2, 0);
  };
  F.burst = (x, y, s, p, col, v) => {
    F.ring(x, y, s, v * 0.5, 5 + p * 6, col, 0.4);
    emit(x, y, s, 0, 0, v, 0.14, 1.6, 3 + 2 * p, WHITE, 0.45, 0, 0, 0, 0, 0);
    for (let i = 0; i < 16 + 20 * p; i++) { const a = R(0, TAU), q = R(5, 17); emit(x + Math.cos(a), y + Math.sin(a), s, Math.cos(a) * q, Math.sin(a) * q, v * R(-0.1, 0.5), R(0.25, 0.55), R(0.06, 0.14), 0.01, i % 2 ? col : WHITE, 1.2, 0, 1, 1.5, 0, 0.02); }
  };
  F.spray = (x, s, v, k) => {                                                                  // 水面のしぶき
    for (let i = 0; i < 2; i++) {
      const d = Math.random() < 0.5 ? -1 : 1;
      emit(x + d * 0.3, 0.1, s - R(0, 1.5), d * R(2, 8) * k, R(4, 11) * k, v * R(0.35, 0.7), R(0.3, 0.6), R(0.1, 0.22), R(0.3, 0.6), [1, 0.9, 0.82], 0.75, 0.28, 0, 0.5, 26, 0.02);
    }
    if (Math.random() < 0.35) emit(x, 0.3, s - 1, R(-2, 2), R(1, 4), v * 0.5, R(0.4, 0.8), 0.5, 1.8, [1, 0.88, 0.8], 0.35, 0.2, 2, 1, 6, 0);
  };
  F.splash = (x, s, k) => {                                                                    // 大きな水柱
    for (let i = 0; i < 90 * k; i++) { const a = R(0, TAU), q = R(2, 16) * k; emit(x + Math.cos(a) * R(0, 7) * k, 0.3, s + Math.sin(a) * R(0, 7) * k, Math.cos(a) * q, R(14, 44) * k, Math.sin(a) * q, R(1, 2.1), R(0.4, 1.1) * k, R(1, 2.6) * k, [1, 0.87, 0.78], 0.6, 0.35, i % 3 ? 0 : 2, 0.3, 30, i % 3 ? 0.03 : 0); }
    for (let i = 0; i < 14; i++) emit(x + R(-9, 9) * k, R(1, 5), s + R(-7, 7) * k, R(-5, 5), R(2, 9), R(-5, 5), R(1.2, 2.2), 3 * k, 9 * k, [1, 0.8, 0.72], 0.34, 0.24, 2, 0.8, 4, 0);
  };
  const CONF = ['#ff5f7f', '#ffd34d', '#5cc8ff', '#7dffb4', '#c79bff'].map(h => U.col(h));
  F.confetti = (x, y, s, cnt, v) => {
    for (let i = 0; i < cnt; i++) { const a = R(0, TAU), q = R(4, 24), p = emit(x, y, s + R(0, 6), Math.cos(a) * q, Math.sin(a) * q + 8, v * R(0.95, 1.25), R(1, 2.2), R(0.16, 0.32), R(0.12, 0.2), CONF[i % 5], 1.2, 0.8, i % 4 ? 5 : 4, 1.6, 9, 0); p.vr = R(-12, 12); }
  };
  F.sparkle = (x, y, s, col, cnt, v) => { for (let i = 0; i < cnt; i++) { const a = R(0, TAU), q = R(2, 8); emit(x, y, s, Math.cos(a) * q, Math.sin(a) * q, v * R(0.7, 1.05), R(0.25, 0.5), R(0.16, 0.34), 0.02, col, 1.8, 0, 4, 2, 0, 0); } };
  // 速さの線。画面中央＝自機のまわりは空けて、隠さない（#035）
  F.lines = (G, amount) => {
    const c = G.lineCol || WHITE;
    if (Math.random() < amount) { const a = R(0, TAU), d = R(7, 17), p = emit(G.p.x * 0.6 + Math.cos(a) * d * 1.3, G.p.y * 0.6 + Math.sin(a) * d * 0.85, G.p.s + R(70, 130), 0, 0, -1, 2, 0.022, 0.03, c, 0.09, 0, 6, 0, 0, 0); p.st = R(5, 14); if (F.water && p.y < 0.3) p.y = R(1, 9); }
  };

  // ───────── 画面振動：大中小で揺れ方そのものを変える（#103） ─────────
  const quake = [];
  F.shake = k => { quake.push({ k, t: 0, d: [0.17, 0.32, 0.75][k], a: [0.15, 0.36, 0.85][k], p: R(0, 99) }); if (quake.length > 6) quake.shift(); };
  F.flash = (v, col) => { const w = U.save.opt.flash ? 0.45 : 0.12; if (v * w > F.flashV) { F.flashV = v * w; F.flashC = col || WHITE; } };
  F.negative = v => { F.inv = Math.max(F.inv, U.save.opt.flash ? v * 0.6 : v * 0.1); };

  F.clear = () => { n = 0; sh.length = 0; quake.length = 0; F.flashV = 0; F.inv = 0; H.length = 0; };
  F.update = (dt, G) => {
    F.rv = G.p.v;
    for (let i = 0; i < n;) {
      const p = P[i]; p.age += dt;
      if (p.age >= p.life || p.s < G.p.s - 26) { n--; P[i] = P[n]; P[n] = p; continue; }
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d;
      if (F.fall) p.vs += p.grav * dt; else p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.vs * dt; p.rot += p.vr * dt; i++;
    }
    for (let i = sh.length - 1; i >= 0; i--) {
      const q = sh[i]; q.t += dt; if (q.t > q.life || q.s < G.p.s - 14) { sh.splice(i, 1); continue; }
      if (F.fall) q.vs += 20 * dt; else q.vy -= 20 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.s += q.vs * dt; q.a += q.wa * dt; q.b += q.wb * dt;
    }
    const o = [0, 0.5, 1][U.save.opt.shake]; F.sx = F.sy = F.sr = 0;
    for (let i = quake.length - 1; i >= 0; i--) {
      const q = quake[i]; q.t += dt; if (q.t > q.d) { quake.splice(i, 1); continue; }
      const e = Math.pow(1 - q.t / q.d, 1.8) * q.a * o;                                         // 最初に強く、すばやく収束
      F.sy += Math.sin(q.t * 88 + q.p) * e;
      if (q.k > 0) F.sx += Math.sin(q.t * 67 + q.p * 2) * e * 0.8;
      if (q.k > 1) F.sr += Math.sin(q.t * 49 + q.p * 3) * e * 0.045;
    }
    F.flashV = Math.max(0, F.flashV - dt * (F.flashV > 0.7 ? 2.2 : 4.2)); F.inv = Math.max(0, F.inv - dt * 7);
  };

  // ───────── しっぽ ─────────
  const H = [], NR = 150, ribs = [0, 1, 2].map(() => ({ a: new Float32Array((NR + 2) * 16), n: 0 }));
  X.ribbons = ribs;
  F.cutTail = () => { H.length = 0; };
  F.shift = d => { for (let i = 0; i < n; i++) P[i].s += d; for (const q of sh) q.s += d; for (const h of H) h.s += d; };
  F.trail = (G, eye) => {
    const p = G.p, pull = G.cam.sq || 0, len = F.tailLen * (1 - .6 * pull), gap = len / 44;
    if (!H.length || Math.abs(p.s - H[0].s) > 12) H.length = 0;
    if (!H.length || p.s - H[0].s > gap || G.freeTail) H.unshift({ x: p.x, y: p.y, s: p.s, a: G.t * 7 });
    while (H.length > NR || (H.length && p.s - H[H.length - 1].s > len)) H.pop();
    const w0 = (.46 + .35 * G.heat + (p.burst > 0 ? .56 : 0)) * (1 - .57 * pull), c = F.tailCol, on = G.showComet ? 1 : 0, kk = 0.45 + 0.25 * G.heat + (p.burst > 0 ? 0.3 : 0);
    ribs.forEach((rb, q) => {
      let o = 0, m = 0; const a = rb.a;
      for (let i = -1; i < H.length && m < NR; i++) {
        const h = i < 0 ? { x: p.x, y: p.y, s: p.s, a: G.t * 7 } : H[i], j = H[Math.min(H.length - 1, i + 1)] || h, z = p.s - h.s, t = U.sat(z / len);
        let x = h.x, y = h.y;
        // 星の両肩から二本の細い尾を引き、加速すると後方で束ねる。
        if (q) {
          const side = (q === 1 ? -1 : 1), a = -.65 * (G.cam.bank || 0);
          const span = (.59 + .49 * pull) * (1 - t) * side;
          x += Math.cos(a) * span + .16 * t * Math.sin(h.a);
          y += Math.sin(a) * span - .1 - .36 * t + .08 * Math.cos(h.a + q);
        }
        // 向きと視線に直交する方向へ幅をつける
        const dx = j.x - h.x, dy = j.y - h.y, dz = Math.max(0.02, h.s - j.s), ex = eye[0] - x, ey = eye[1] - y, ez = eye[2] - z;
        let wx = dy * ez - dz * ey, wy = dz * ex - dx * ez, wz = dx * ey - dy * ex; const l = Math.hypot(wx, wy, wz) || 1;
        const w = (q ? 0.09 : w0) * (1 - t * 0.75) * (i < 0 ? 0.4 : 1) / l; wx *= w; wy *= w; wz *= w;
        const f = Math.pow(1 - t, 1.4) * on * (q ? 0.75 : 1), r1 = U.lerp(1.5, c[0], U.sat(t * 3)) * f * kk, g1 = U.lerp(1.3, c[1], U.sat(t * 3)) * f * kk, b1 = U.lerp(1.0, c[2], U.sat(t * 3)) * f * kk;
        for (const e of [-1, 1]) { a[o++] = x + wx * e; a[o++] = y + wy * e; a[o++] = z + wz * e; a[o++] = r1; a[o++] = g1; a[o++] = b1; a[o++] = f * 0.4; a[o++] = e; }
        m++;
      }
      rb.n = m;
    });
  };

  // ───────── 描画データへ ─────────
  F.write = () => {
    const a = X.parts.a, m = Math.min(n, X.parts.cap); let o = 0;
    for (let i = 0; i < m; i++) {
      const p = P[i], t = p.age / p.life, f = p.type === 2 ? (1 - t) * Math.min(1, t * 8) : p.type === 6 ? Math.min(1, t * 9) * Math.min(1, (1 - t) * 4) : 1 - t * t, z = U.lerp(p.z0, p.z1, 1 - (1 - t) * (1 - t));
      a[o++] = p.x; a[o++] = p.y; a[o++] = -p.s; a[o++] = z;
      a[o++] = p.r * f; a[o++] = p.g * f; a[o++] = p.b * f; a[o++] = p.op * f;
      // 火花はカメラから見た向きに伸ばす
      a[o++] = p.vx * p.st; a[o++] = p.vy * p.st; a[o++] = -(p.type === 6 ? p.vs : p.vs - F.rv) * p.st;
      a[o++] = p.rot; a[o++] = p.type; a[o++] = p.seed;
    }
    X.parts.n = m;
    for (const q of sh) { const k = q.z * U.sat((q.life - q.t) * 4); X.add(q.kind, q.x, q.y, q.s, k, k * 1.3, k, q.a, q.b, q.c, q.col, 0.4, 2, q.c, 0, 0); }
  };
})();
