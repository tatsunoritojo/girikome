'use strict';
/* ギリギリコメット : ゲーム本体（自機・判定・進行） */
(function () {
  const U = GK.U, X = GK.X, A = GK.A, F = GK.F, W = GK.W, V = GK.V, I = GK.Input, UI = GK.UI, P = GK.P, ST = GK.STAGES, S = A.sfx;
  const { clamp, lerp, damp, smooth, sat } = U, TAU = U.TAU;
  const newMods = () => ({ graze: 1, rate: 1, reach: 1, dur: 1, hp: 0, magnet: 0, follow: 1, keep: 0 });
  const G = GK.G = {
    mode: 'boot', view: 'title', t: 0, stage: 0, st: ST[0], song: 0, beat: 0, pulse: 0, stop: 0, slow: 1, heat: 0, combo: 0, comboT: 0, maxCombo: 0, mult: 1, maxMul: 1, risk: 0, split: [], score: 0, total: 0, starN: 0, noteN: 0,
    mods: newMods(), cards: [], waves: [], off: 0, calm: 1, showComet: true, white: 0, dim: 0, whaleHit: 0, jump: null, eye: null, glyph: null, finale: null, final: null, lineCol: [1, 1, 1],
    p: { x: 0, y: 6, s: 0, vx: 0, vy: 0, v: 27, hp: 3, hpMax: 3, inv: 0, burst: 0, burstMax: 1, pressedAt: 0, launchedAt: 0, power: 0, charge: 0, hold: false, full: false, tx: 0, ty: 6, spin: 0, spinV: 0, wob: 0, fall: 50, wet: 0, hurtT: 0 },
    cam: { x: 0, y: 6, tx: 0, ty: 6, back: 11.5, fov: 64, roll: 0, mix: 1, last: 'title' }
  };
  V.init(G);
  const p = G.p;

  // ───────── 小物 ─────────
  const pop = (t, c, dx, dy, sub) => { const q = X.project(p.x + (dx || 0), p.y + 1.7 + (dy || 0), 0); if (q) UI.pop(t, c, clamp(q[0], 70, X.W - 70), clamp(q[1], 60, X.H - 70), sub); };
  const rewards = GK.SKINS.concat(GK.Stars.list);
  const opened = () => rewards.map(s => s.open());
  const announced = new Set();
  function newRewards(was) {
    if (G.bot) return;
    rewards.forEach((s, i) => {
      if (was[i] || !s.open() || announced.has(s)) return;
      announced.add(s);
      UI.toast((s.id ? '星' : 'すがた') + '「' + s.name + '」を てにいれた！', s.id ? 'タイトルの「星をえらぶ」で使えます' : 'タイトルの「すがた」で きがえられます');
      S.fanfare(); S.cheer(1.2);
    });
  }
  const ach = id => { if (U.save.ach[id]) return; const was = opened(); U.save.ach[id] = 1; U.store(); const a = GK.ACH.find(q => q.id === id); if (a) { UI.toast('★ ' + a.name, '彗星座に 星がともった'); S.heart(); } newRewards(was); };
  // 取った物を、その場で記録に残す。途中でやめても消えない
  const keep = (k, o) => { if (o.old || G.bot) return; const i = G.stage, q = U.save[k][i]; U.save[k][i] = q.slice(0, o.n) + '1' + q.slice(o.n + 1); };
  const allStars = () => G.starN >= W.starTotal && (G.stage !== 3 || G.noteN >= W.noteTotal), allGems = () => W.gemTotal > 0 && G.gemN >= W.gemTotal;
  const praise = (t, s) => { UI.toast(t, s); pop('ぜんぶ！', 'full', 0, 1.4); S.fanfare(); S.cheer(1.2); F.confetti(p.x, p.y, p.s + 8, 40, p.v); };   // 良いことをしたら、その場でほめる（#095）
  // はやさ 0〜1。落は落ちる速さそのもの。拍は曲に合わせて進むので、変えられない
  const fast = () => G.st.id === 'beat' ? 0 : G.st.gravity ? sat((p.fall - G.st.speed) / (G.st.vmax - G.st.speed)) : G.heat;
  G.rate = () => 1 + fast() * P.heat.score;
  const gain = d => { const v = d * G.mult * G.rate(); G.score += v; return v; };
  const raise = v => {                                                    // 倍率を上げる。節目ではほめる（#095）
    const a = G.mult, b = G.mult = Math.min(P.mult.max, a + v); if (b > G.maxMul) G.maxMul = b;
    for (const k of [5, 10]) if (a < k && b >= k) { pop('倍率 ×' + k + '！', 'full', 0, 1.4); S.cheer(k / 10); }
  };
  const combo = n => { G.combo += n; G.comboT = P.graze.comboTime; if (G.combo > G.maxCombo) G.maxCombo = G.combo; if (G.combo >= 40) ach('combo40'); };
  const heat = v => { G.heat = sat(G.heat + v); };
  const charge = v => { p.charge = Math.min(1, p.charge + v); };
  const stop = v => { if (v > G.stop) G.stop = v; };
  const inside = () => G.stage === 4 && p.s > 2900;
  const ready = n => { if (A.synth) return; GK.B.keep([A.name, n]); GK.B.get(n); };     // つぎの曲を先に読んでおき、使い終わった曲は手放す
  const music = (n, o) => { A.music(n, o); G.song = ((o && o.bar) || 0) * 16 * A.stepDur() - (o && o.delay !== undefined ? o.delay : 0.08); G.beat = G.song * A.bpm / 60; G.lastBeat = -99; };
  function song(dt) {
    if (A.running() && A.name) {
      const e = A.songTime() - G.song;
      if (Math.abs(e) > 0.2) { if (G.stage === 3 && G.mode !== 'title') { A.seek(G.song); G.song += dt; } else G.song = A.songTime(); }
      else G.song += dt + e * Math.min(1, dt * 7);
    } else G.song += dt;
    G.beat = G.song * (A.bpm || 120) / 60; G.pulse = Math.exp(-(G.beat - Math.floor(G.beat)) * 4.2);
  }

  // ───────── 操作 ─────────
  const area = () => {                                                    // 自機が動ける範囲
    const b = G.st.bounds, title = G.mode === 'title', y0 = title ? 3 : b[1], y1 = title ? 9.5 : b[2];
    return { bx: title ? 7 : b[0], y0, y1, mid: (y0 + y1) / 2, hy: (y1 - y0) / 2, inv: U.save.opt.invert ? -1 : 1 };
  };
  // マウスと自機のずれを覚える。始まりや再開のときに、自機がマウスの位置へ急に飛ばないように
  const anchor = () => {
    const q = area(), g = I.gyro; I.grab = false; I.ox = I.mx - p.tx / q.bx / 1.55; I.oy = I.my - (p.ty - q.mid) / q.hy / 1.5 * q.inv;
    if (g.on) { const r = I.gyroRead(); g.x = r[0]; g.y = r[1]; g.ox = p.tx / q.bx - g.x; g.oy = (p.ty - q.mid) / q.hy - g.y * q.inv; }
  };
  // 自動チェックの「攻める人」：すぐ先の障害物へ、ギリギリの近さまで寄る
  function closeIn() {
    const c = W.at(p.s + p.v * 0.16), [lo, hi] = W.range(p.s, p.s + p.v * 0.5 + 4), os = [];
    for (let k = lo; k < hi; k++) { const o = W.objs[k]; if ((o.t === 'solid' || o.t === 'break') && !o.dead && !o.done && o.s > p.s - 1) os.push(o); }
    let best = 1e9, x = c[0], y = c[1];
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const a = c[0] + i * 0.6, b = c[1] + j * 0.6; let m = 9; for (const o of os) m = Math.min(m, W.dist(o, a, b, o.s) - P.player.hitR);
      const v = (m < 0.3 ? 20 : 0) + Math.abs(m - 0.5) + Math.hypot(a - p.x, b - p.y) * 0.15 + Math.hypot(i, j) * 0.05; if (v < best) { best = v; x = a; y = b; }
    }
    return [x, y];
  }
  function aim(dt) {
    const { bx, y0, y1, mid, hy, inv } = area();
    if (G.bot) {                                                          // 自動チェック中：進路をなぞる。err はわざと入れるずれ
      const q = G.bot.near ? closeIn() : W.at(p.s + p.v * 0.16), e = G.bot.err;
      p.tx = clamp(q[0] + (Math.sin(G.t * 2.3) + Math.sin(G.t * 5.1 + 1) * 0.5) * e, -bx, bx); p.ty = clamp(q[1] + Math.sin(G.t * 1.9 + 2) * e, y0, y1);
      return;
    }
    if (I.gyro.on) {                                                      // かたむけた分が、そのまま位置になる。始まりのずれ(ox, oy)は1秒ほどで消える
      const g = I.gyro, r = I.gyroRead(), k = 1 - Math.exp(-dt * P.gyro.smooth); g.x += (r[0] - g.x) * k; g.y += (r[1] - g.y) * k;
      p.tx = clamp(g.x + g.ox, -1, 1) * bx; p.ty = mid + clamp(g.y * inv + g.oy, -1, 1) * hy; g.ox = damp(g.ox, 0, 1.3, dt); g.oy = damp(g.oy, 0, 1.3, dt);
    } else if (I.pointer) {
      if (I.grab) anchor();
      p.tx = clamp((I.mx - I.ox) * 1.55, -1, 1) * bx; p.ty = mid + clamp((I.my - I.oy) * 1.5 * inv, -1, 1) * hy;
    } else {
      p.tx += I.ax * P.player.keySpeed * dt + I.dragX * bx * 2.8; p.ty += (I.ay * P.player.keySpeed * 0.9 * dt + I.dragY * hy * 3.8) * inv;
      if (!I.touch) {                                                     // 離したらすぐ止まる。すべり続けると避けづらい
        if (!I.ax) p.tx = damp(p.tx, p.x + p.vx * 0.04, 12, dt); if (!I.ay) p.ty = damp(p.ty, p.y + p.vy * 0.04, 12, dt);
        p.tx = clamp(p.tx, p.x - 5, p.x + 5); p.ty = clamp(p.ty, p.y - 4.5, p.y + 4.5);
      }
    }
    I.dragX = I.dragY = 0;
    p.tx = clamp(p.tx, -bx, bx); p.ty = clamp(p.ty, y0, y1);
    if (G.finale) { p.tx *= 0.25; p.ty *= 0.25; }
    if (p.wet > 0) p.ty = Math.max(p.ty, 2.8);
  }
  function follow(h) {
    const b = G.st.bounds, w = (p.burst > 0 ? P.player.followBurst : p.hold ? P.player.followHold : P.player.follow) * G.mods.follow * (G.st.id === 'dark' ? 0.86 : 1);
    p.vx += ((p.tx - p.x) * w * w - 2 * w * p.vx) * h; p.vy += ((p.ty - p.y) * w * w - 2 * w * p.vy) * h;
    p.x += p.vx * h; p.y += p.vy * h;
    if (Math.abs(p.x) > b[0]) { p.x = clamp(p.x, -b[0], b[0]); p.vx = 0; }
    if (p.y < b[1] || p.y > b[2]) { p.y = clamp(p.y, b[1], b[2]); p.vy = 0; }
  }
  const glide = dt => { const n = Math.max(1, Math.ceil(dt * 90)); for (let i = 0; i < n; i++) follow(dt / n); };   // コマ落ちしても手触りを変えない
  function speed(h) {
    const st = G.st; let base = st.speed * (1 + G.heat * P.heat.speed);
    if (st.gravity) {                                                     // 落：放っておくと加速し、ギュッがブレーキ
      if (p.hold) p.fall = damp(p.fall, st.vbrake, 2.4, h);
      else p.fall = Math.min(st.vmax, p.fall + st.gravity * h * (p.fall < st.speed ? 5 : 1));
      if (p.fall > st.vmax - 0.3) ach('vmax');
      base = p.fall;
    } else if (p.hold) base *= P.hold.speedMul;
    if (G.teach && !G.teach.dead && p.burst <= 0) base = Math.min(base, Math.max(P.teach.floor, (G.teach.s - p.s) * P.teach.k));   // はじめての宝石の手前では、ためる時間をつくる
    if (G.finale) base = p.burst > 0 ? 150 : clamp((4312 - p.s) * 0.35, 0, 9);
    const add = p.burst > 0 && !G.finale ? P.burst.speedAdd * (0.55 + 0.45 * p.power) : 0;
    p.v = damp(p.v, base + add, p.burst > 0 ? 18 : P.player.accel, h);
  }
  const dropHold = () => { if (p.hold) { p.hold = false; S.chargeOff(); A.squeeze(false); } };
  function button(h) {
    if (!G.finale && p.burst <= 0 && G.wallD < p.v * P.wall.near + 8) charge(P.wall.fill * h);
    if (p.hold) heat(-P.heat.hold * h); else heat(-P.heat.fade * h);
    if (p.inv > 0) p.inv -= h;
    if (p.burst > 0) p.burst -= h;
    if (I.hold && !p.hold && p.burst <= 0) {
      p.hold = true; p.pressedAt = G.t; p.full = p.charge >= 1; S.chargeOn();
      I.rumble(.05, .22, 36);
    }
    if (!p.hold) return;
    charge(P.hold.rate * G.mods.rate * h * (G.finale ? 1.4 : 1));
    if (p.charge >= 1 && !p.full) {
      p.full = true; S.full(); F.sparkle(p.x, p.y, p.s, [1, .85, .4], 14, p.v);
      F.ring(p.x, p.y, p.s + .6, p.v, 3.7, F.tailCol, .26);
      I.rumble(.17, .52, 74);
    }
    if (!I.hold) { dropHold(); if (p.charge >= P.hold.minRelease) burst(); else dud(); }
  }
  function dud() {                                                        // たまっていなくても、必ず反応する（#104）
    S.dud(); p.spinV = 15; F.sparkle(p.x, p.y, p.s, F.tailCol, 5, p.v); if (p.burst <= 0) p.wob = 0.3;
  }
  function burst() {
    let c = p.charge;
    if (G.st.id === 'beat' && Math.abs(G.beat - Math.round(G.beat)) < 0.17) { c = Math.min(1, c + 0.25); gain(6); pop('ノッた！', 'full', 0, 0.8); }
    heat(P.heat.burst * c); p.power = c; p.burstMax = p.burst = G.finale ? 3 : lerp(P.burst.dur0, P.burst.dur1, c) * G.mods.dur; p.charge = 0; p.full = false;
    p.inv = Math.max(p.inv, p.burst + 0.22); p.launchedAt = G.t;
    if (G.st.id !== 'beat') p.v += P.burst.speedAdd * (0.4 + 0.4 * c);
    S.burst(c); A.duck(0.7, 0.2); F.burst(p.x, p.y, p.s, c, F.tailCol, p.v); F.shake(c > 0.7 ? 1 : 0);
    I.rumble(.18 + .53 * c, .7, 65 + 85 * c);
    if (G.stage === 2 || inside()) { V.wave(p.x, p.y, p.s, 1.1 + 0.8 * c, 46 + 30 * c, inside() ? 1 : 0); S.wave(true); }
  }

  // ───────── 判定の結果 ─────────
  function graze(o, d) {                                                  // 近いほど得（#006 #191）
    const g = P.graze, k = G.mods.graze, t = d < g.dist[2] * k ? 2 : d < g.dist[1] * k ? 1 : 0, nx = o.nx || 0, ny = o.ny || 0, thin = d < 0;   // thin：触れて見えたのに、通れた
    if (t === 2 && !p.hold && p.charge < 1) S.full();
    combo(1); G.grz++; charge(g.gain[t] * (p.hold ? P.hold.grazeMul : 1)); heat(P.heat.graze[t]);
    raise(thin ? P.mult.thin : P.mult.up[t]); const got = gain(g.days[t] * (thin ? 1.5 : 1)); if (t === 2) { G.risk += got; UI.bump(); }
    S.graze(t, G.combo); F.graze(p.x, p.y, p.s, nx, ny, t, p.v);
    if (t === 2) { G.just++; G.justRun++; stop(P.stop.just); F.shake(thin ? 1 : 0); I.rumble(0.2, 0.5, 60); if (G.justRun >= 5) ach('just5'); } else G.justRun = 0;
    if (t) UI.graze(p, thin, t === 2 ? '＋' + GK.lifeText(got) : '');
    if (G.stage === 2 || inside()) { V.wave(p.x, p.y, p.s, 0.5 + 0.35 * t, 22 + 9 * t, inside() ? 1 : 0); S.wave(false); }
    const n = G.combo; if (n === 10 || n === 25 || n === 50 || n % 100 === 0) { pop(n + ' れんぞく！', 'full', 0, 1.2); S.cheer(0.6); }
  }
  function smash(o) {                                                     // くだく：止めて、砕いて、ほめる（#003 #095）
    if (!o.big && !o.lunge) {
      if (!U.save.learn) { U.save.learn = 1; UI.toast('宝石を くだいた！', 'ぜんぶ くだくと、惑星に 輪ができる'); S.cheer(1); }
      keep('ring', o); if (!o.got) { o.got = true; G.gemN++; if (allGems()) praise('◆ 宝石を ぜんぶ くだいた！', '点 ×' + P.full.gem + (G.stage < 4 ? '　つぎの面は ハート＋1' : '')); }
    }
    const big = !!(o.big || o.core), col = o.core ? W.C.core : W.C.gem;
    o.dead = true; G.smashN++; combo(1); gain(P.smashDays * (o.lunge ? 16 : big ? 8 : 1)); heat(P.heat.smash);
    p.burst = Math.min(p.burst + P.burst.extend, 1.6); p.inv = Math.max(p.inv, p.burst + 0.2); charge(P.burst.refund);
    stop(o.lunge ? P.stop.core : big ? P.stop.wall : P.stop.smash);
    if (o.big) { F.smash(p.x, p.y, o.s, col, true, p.v); for (let i = 0; i < 26; i++) F.shards(o.x + U.R(-o.hx, o.hx), o.y + U.R(-o.hy, o.hy), o.s, 2, col, 1.9, 14, p.v, i % 2 ? X.K.CRYSTAL : undefined); }
    else F.smash(o.x, o.y, o.s, col, big, p.v);
    F.shake(big ? 2 : 1); F.flash(big ? 0.55 : 0.14); if (big) F.negative(0.85);
    S.smash(big); I.rumble(big ? 1 : 0.6, 0.6, big ? 260 : 110);
    if (big) { pop(o.lunge ? 'ガツン！！' : 'おみごと！', 'full'); S.cheer(1); }
    if (o.lunge) { G.whaleHit = 1; S.whale(1.2); }
    if (G.stage === 2 || inside()) V.wave(o.x, o.y, o.s, big ? 2.2 : 1.3, big ? 110 : 60, inside() ? 1 : 0);
  }
  function hurt(o) {
    if (G.god) { p.inv = 0.5; return; }
    nearest(o); const hx = p.x + (o.nx || 0) * P.player.hitR, hy = p.y + (o.ny || 0) * P.player.hitR; G.mark = { x: hx, y: hy, s: p.s, t: G.t + 0.7 };   // ぶつかった所を、障害物の側にも残す（#130）
    p.hp--; G.hits++; G.combo = 0; G.mult = 1 + (G.mult - 1) * (1 - (1 - P.mult.hit) * (1 - G.mods.keep)); G.justRun = 0; heat(P.heat.damage); dropHold(); p.burst = 0; p.charge *= 0.5; p.full = false;
    p.inv = P.player.invDamage; p.hurtT = 0.3; p.wob = 0.5; if (G.st.id !== 'beat') p.v *= 0.4; p.fall = Math.max(G.st.vbrake || 0, p.fall * 0.62);
    p.vx -= (o.nx || 0) * 24; p.vy -= (o.ny || 0) * 24;
    stop(P.stop.damage); S.hurt(); F.hurt(hx, hy, p.s, p.v); F.shake(2); F.negative(1); F.flash(0.3, [1, 0.22, 0.18]); I.rumble(1, 1, 260);
    if (p.hp <= 0) { G.mode = 'dead'; G.deadT = P.retry.wait; G.showComet = false; S.down(); F.smash(p.x, p.y, p.s, [1, 0.75, 0.35], true, 14); }
  }
  // 大きな壁に「パッ」なしで当たったとき。ハートは減らさず、倍率と速さを失う
  function bonk(o) {
    o.done = o.dead = true; p.inv = Math.max(p.inv, 1); if (G.god) return;
    if (o.teach) { p.v *= 0.5; p.wob = 0.5; stop(0.05); S.smash(false); F.shake(1); F.shards(o.x, o.y, o.s, 14, W.C.gem, 1.3, 16, p.v); pop('ゴツン… ためて はなそう', 'low'); return; }
    G.hits++; G.combo = 0; G.justRun = 0; G.mult = 1 + (G.mult - 1) * (1 - (1 - P.mult.hit) * (1 - G.mods.keep)); heat(P.heat.damage); p.v *= 0.3; p.fall = Math.max(G.st.vbrake || 0, p.fall * 0.5); p.wob = 0.5;
    stop(P.stop.damage); S.smash(true); S.hurt(); F.shake(2); F.flash(0.3); for (let i = 0; i < 14; i++) F.shards(p.x + U.R(-5, 5), p.y + U.R(-4, 4), o.s, 2, o.core ? W.C.core : W.C.gem, 1.6, 16, p.v); I.rumble(1, 0.6, 220);
    pop('ゴツン… 倍率ダウン', 'low');
  }
  const wallAhead = () => { let d = 1e9; for (const o of G.walls) if (!o.dead && !o.done) { const z = (o.bs || o.s) - p.s; if (z > -2 && z < d) d = z; } return d; };
  const nearest = o => {                                                  // 障害物のある向き
    const e = 0.05, a = W.dist(o, p.x - e, p.y, p.s) - W.dist(o, p.x + e, p.y, p.s), b = W.dist(o, p.x, p.y - e, p.s) - W.dist(o, p.x, p.y + e, p.s), l = Math.hypot(a, b);
    if (l > 1e-6) { o.nx = a / l; o.ny = b / l; }
  };
  function collide(lo, hi, h) {
    const m = G.mods, gz = P.graze.dist[0] * m.graze;
    for (let k = lo; k < hi; k++) {
      const o = W.objs[k]; if (o.dead || o.done) continue;
      if (o.move) o.move(o, G);
      const dz = o.s - p.s;
      if (o.t === 'star') {
        if (dz < -5) { o.done = true; if (!o.got) G.missS++; continue; } if (dz > 34) continue;
        const dx = p.x - o.x, dy = p.y - o.y, q = Math.hypot(dx, dy);
        if (m.magnet && q < P.star.pull * m.magnet) { if (o.ox === undefined) { o.ox = o.x; o.oy = o.y; } const f = Math.min(1, h * P.star.pullK); o.x += dx * f; o.y += dy * f; }
        if (q < (p.burst > 0 ? P.star.burst : P.star.take) && Math.abs(dz) < 1.5 + p.v * h) takeStar(o);
        continue;
      }
      if (o.t === 'note') { if (G.beat >= o.songBeat - 0.04) playNote(o); continue; }
      if (dz > 26) continue; if (dz < -26) { o.done = true; continue; }
      const d = W.dist(o, p.x, p.y, p.s) - P.player.hitR;
      if (o.t === 'heart') { if (p.burst > 0 && d < 3) { finalHit(o); return; } continue; }
      if (o.t === 'break' && p.burst > 0 && d < P.burst.reach * m.reach && dz > -1.5) { smash(o); if (G.stop > 0) return; continue; }
      if (d < o.minD) { o.minD = d; if (d < gz) nearest(o); if (o.soft && d < P.graze.dist[2] * m.graze) p.edgeT = G.t; }
      if (d < (o.soft ? -P.beat.slack : 0)) {                               // 4面のバーは、かすっただけなら当たりにしない（下の graze で「かみひとえ！」になる）
        const brk = o.t === 'break';
        if (p.burst > 0) { o.done = true; p.burst = 0; p.inv = Math.max(p.inv, 0.7); stop(0.05); S.smash(false); F.graze(p.x, p.y, p.s, o.nx || 0, o.ny || 0, 2, p.v); F.shake(1); pop('ゴツン', 'low'); }   // 岩は割れない。1回だけ守られる
        else if (o.big || o.lunge || o.teach) bonk(o);
        else if (p.inv > 0) { o.done = true; if (brk) { o.dead = true; F.shards(o.x, o.y, o.s, 6, W.C.gem, 1, 14, p.v); } }
        else { o.done = true; if (brk) { o.dead = true; F.shards(o.big ? p.x : o.x, o.big ? p.y : o.y, o.s, 14, W.C.gem, 1.3, 16, p.v); } hurt(o); if (brk && G.mode === 'play') { p.charge = 1; p.full = true; S.full(); } }   // 宝石にぶつかったら満タン。つぎは割って進める
        if (G.stop > 0 || G.mode !== 'play') return;
        continue;
      }
      if (dz < -((o.hz || o.r) + 0.5)) { o.done = true; if (o.minD < gz) { graze(o, o.minD); if (G.stop > 0) return; } }
    }
  }
  function takeStar(o) {
    o.dead = true; G.starRun = G.t - (G.starT || 0) < 0.7 ? G.starRun + 1 : 0; G.starT = G.t; S.star(G.starRun); G.score += P.starDays; F.sparkle(o.x, o.y, o.s, [1, 0.8, 0.3], 4, p.v);
    keep('land', o); if (o.got) return; o.got = true; G.starN++;
    if (G.starN % P.heartEvery === 0) { if (p.hp < p.hpMax) { p.hp++; S.heart(); pop('ハート ＋1', 'heart'); } else gain(8); }
    if (G.stage !== 3 && G.stage !== 4 && G.starN === Math.ceil(W.starTotal * P.cardStars)) { pop('強化 2枚！', 'full', 0, 1); S.cheer(0.8); }
    if (allStars()) full();
  }
  const full = () => { if (G.fullS) return; G.fullS = true; praise('★ ' + (G.stage === 3 ? '星と音を' : '星を') + ' ぜんぶ とった！', '点 ×' + P.full.star + (G.stage < 4 ? '　強化が 3枚 えらべる' : '')); };
  function playNote(o) {
    o.done = true; const q = Math.hypot(p.x - o.x, p.y - o.y); if (q > P.beat.take) return;
    const edge = G.t - (p.edgeT || -9) < 0.12, good = edge || q < 1.35; G.noteN++; keep('land', o); if (allStars()) full(); combo(1); gain(P.noteDays * (edge ? 2.4 : good ? 1.7 : 1));   // 柱ぎりぎりで取ると、和音になって点も高い。寄せるほど得（#006）
    charge(0.03); heat(0.006);
    A.note(o.songBeat * 60 / A.bpm, o.midi, o.len, good, edge); F.ring(o.x, o.y, p.s + 1, p.v * 0.7, good ? 7.5 : 5.5, good ? [1, 0.85, 0.4] : [1, 0.4, 0.8], 0.36); F.sparkle(o.x, o.y, p.s + 1, [1, 0.85, 0.4], good ? 7 : 3, p.v);
  }

  // ───────── 区切り・できごと ─────────
  const EV = {
    jump() { G.jump = { t: 0, s: p.s + 200, T: 4.6, k: 1, near: true }; S.whale(1.3); },
    eye() { G.eye = { t: 0 }; V.wave(-20, 2, 1300, 1.6, 90, 0); S.whale(0.8); S.thump(1); ach('eye'); },
    roar() { S.whale(1.6); F.shake(2); },
    lunge() { S.warn(); S.whale(0.8); F.shake(1); },                      // 口が開く合図。よけるのではなく、合わせて撃ってもらう
    swallow() { S.whale(1.5); F.shake(2); ready('end'); },                // 画面が真っ暗になる間に、エンディングの曲を読む
    finale() { G.finale = { t: 0 }; p.burst = Math.min(p.burst, 0.05); S.thump(1); }   // 突進の勢いのまま通りすぎて、見せ場を飛ばさないように
  };
  function onBeat(b) {
    if (G.mode !== 'play') return;
    if (G.stage === 2 && b % 4 === 0) V.wave(p.x, p.y, p.s, 0.5, 30, 0);          // 何もしなくても、ときどき少しだけ見える
    if (inside() && b % 2 === 0) { V.wave(0, 0, Math.min(4330, p.s + 170), 1.0, 60, 1); S.thump(G.finale ? 0.9 : 0.4); if (G.finale) F.shake(0); }
  }
  // ハイスコアの目あて：自己ベストのときの点の伸びと比べる。評価が上がった・ベストをこえた瞬間も知らせる（#023 #095）
  const SP = 20;
  function pace() {
    const i = G.stage, u = sat(p.s / W.len) * SP, k = Math.floor(u), old = U.save.split[i], best = U.save.best[i];
    if (k !== G.spK) { G.spK = k; G.split[k] = Math.floor(G.score); }
    G.pace = best > 0 && old ? G.score - lerp(old[k], old[Math.min(SP, k + 1)], u - k) : null;
    const rk = GK.rankOf(i, G.score);
    if (rk > G.rk) { G.rk = rk; UI.toast('「' + GK.RANKS[rk] + '」に とうたつ', ''); S.cheer(0.5); }
    if (best > 0 && !G.over && G.score > best) { G.over = true; UI.toast('★ 自己ベストを こえた！', 'ここから先は 新記録'); S.cheer(1); }
  }
  function progress(dt) {
    const st = G.st, b = Math.floor(G.beat); if (b !== G.lastBeat) { G.lastBeat = b; onBeat(b); }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) { G.combo = 0; G.justRun = 0; } }
    else G.mult = Math.max(1, G.mult - P.mult.fade * dt);
    pace();
    while (G.cp + 1 < W.cps.length && p.s >= W.cps[G.cp + 1].s) {
      G.cp++; const c = W.cps[G.cp]; c.score = G.score; c.risk = G.risk; c.noteN = G.noteN; c.fall = p.fall; if (p.hp < p.hpMax) p.hp++; S.check(); pop('ここから！', 'heart', 0, 1);
    }
    for (const e of W.evs) if (!e.done && p.s >= e.s) { e.done = true; EV[e.id](); }
    if (st.water) {                                                       // 水面すれすれも「ギリ」
      if (p.wet > 0) p.wet -= dt;
      const low = p.y < 1.75; A.water(low ? 0.2 : 0.012);
      if (low) {
        F.spray(p.x, p.s, p.v, p.y < 1 ? 1 : 0.7); G.skim += dt; G.skimT += dt;
        if (G.skimT > 0.13) { G.skimT = 0; charge(0.03 * (p.hold ? P.hold.grazeMul : 1)); gain(1); heat(0.004); if (G.combo) G.comboT = Math.max(G.comboT, 1.6); }
        if (G.skim > 4) ach('water');
      } else if (p.y > 2.6) G.skim = 0;
      if (p.y < 0.62 && p.wet <= 0) { p.wet = 0.4; p.vy = 13; p.v *= 0.85; S.splash(0.8); F.splash(p.x, p.s, 0.35); F.shake(0); pop('ザブン', 'low'); }
    }
    if (G.stage === 4 && p.s > 240 && p.s < 1400 && p.y > 7.7) { G.belly += dt; if (G.belly > 0.9) ach('whale'); } else G.belly = 0;
    A.level = G.stage === 2 ? 1 : G.stage === 3 ? (G.beat < 32 ? 1 : 2) : G.finale ? 0 : G.heat > 0.6 ? 3 : 2;
    let hid = null; G.wallD = wallAhead();
    if (G.finale) hid = p.burst > 0 ? null : p.hold && p.charge > 0.55 ? 'final2' : 'final1';
    else if (!U.save.best[G.stage]) for (const q of W.hints) if (p.s >= q.s && p.s < q.e) hid = q.text;
    if (hid === 'graze' && G.grz > 3) hid = null;
    G.teach = null;                                                       // こわし方を覚えるまで、宝石が近づくたびに、いまする操作だけを出す（#085）
    if (!U.save.learn && !G.finale) {
      const [lo, hi] = W.range(p.s + 2, p.s + P.teach.see); let g = null;
      for (let k = lo; k < hi && !g; k++) { const o = W.objs[k]; if (o.t === 'break' && !o.big && !o.lunge && !o.dead && !o.done) g = o; }
      if (g) { if (g.teach) G.teach = g; hid = p.burst > 0 ? null : p.hold && p.charge > 0.4 ? (g.s - p.s < P.teach.near ? 'gem3' : 'gem2') : 'gem1'; }
    }
    if (!hid && !G.finale && G.wallD < p.v * P.wall.near + 8 && p.burst <= 0) hid = 'wall';   // 壁の前では、何度目でも必ず知らせる
    UI.hint(hid);
  }
  function respawn() {                                                    // 冷める前に操作を返す（#116）
    const c = W.cps[G.cp], st = G.st, q = W.at(c.s + 24); c.miss = (c.miss || 0) + 1;
    G.mode = 'play'; G.showComet = true; G.score = c.score || 0; G.risk = c.risk || 0; G.noteN = c.noteN || 0; G.combo = 0; G.comboT = 0; G.mult = 1; G.spK = -1; G.heat *= 0.5; G.eye = null; G.jump = null; G.finale = null; G.waves.length = 0; G.stop = 0;
    Object.assign(p, { s: c.s, x: q[0], y: q[1], tx: q[0], ty: q[1], vx: 0, vy: 0, v: st.speed, fall: Math.min(st.speed + 12, c.fall || st.speed), burst: 0, charge: 1, full: true, hold: false, inv: P.player.invRespawn, hurtT: 0, wet: 0, spin: 0, spinV: 9 });
    p.hp = p.hpMax;
    if (c.miss >= P.retry.assistAfter) { p.hp += Math.min(9, c.miss - P.retry.assistAfter + 1); pop('星のおまもり', 'heart', 0, 1.4); }   // 何も聞かずに、そっと助ける。つづくほど手厚くして、必ず先へ進めるようにする（#211）
    if (st.id === 'beat') { music('beat', { bar: c.bar, delay: 0.05 }); p.s = (G.beat + 8) * st.perBeat; }
    W.rewind(c.s); G.missS = W.objs.filter(o => o.t === 'star' && o.done && !o.got && !o.dead).length; F.cutTail(); V.snap(); anchor(); F.flash(0.35, [0.02, 0.02, 0.05]); S.check();
  }

  // ───────── モードごとの1フレーム ─────────
  function play(dt) {
    aim(dt);
    const st = G.st, beat = st.id === 'beat'; let ds = 0;
    if (beat) { ds = clamp((G.beat + 8) * st.perBeat - p.s, 0, st.speed * dt * 2.5); p.v = st.speed; }
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, [lo, hi] = W.range(p.s - 30, p.s + 62 + p.v * dt * 2);
    for (let i = 0; i < n; i++) {
      button(h); follow(h); if (!beat) speed(h);
      p.s += beat ? ds / n : p.v * h;
      collide(lo, hi, h);
      if (G.stop > 0 || G.mode !== 'play') break;
    }
    if (G.mode !== 'play') return;
    if (p.hold) { S.charge(p.charge); A.squeeze(true, p.charge); }
    progress(dt);
    if (p.s >= W.len && G.stage !== 4) clear();
  }
  function record() {
    const i = G.stage, sv = U.save, was = opened(), st0 = G.pl0, fs = allStars(), fg = allGems(); G.score *= (fs ? P.full.star : 1) * (fg ? P.full.gem : 1);
    const rk = GK.rankOf(i, G.score), old = sv.best[i], best = G.score > old && old > 0;
    if (G.score > old) { sv.best[i] = Math.max(1, Math.floor(G.score)); G.split[SP] = sv.best[i]; for (let k = 0; k <= SP; k++) if (G.split[k] === undefined) G.split[k] = k ? G.split[k - 1] : 0; sv.split[i] = G.split.slice(0, SP + 1); }
    if (sv.reached < 5) sv.reached = Math.max(sv.reached, i + 1); if (i === 4) sv.cleared++;
    ach('c' + i); if (!G.hits) ach('nohit'); if (G.smashN >= 40) ach('smash'); if (G.starN >= W.starTotal * 0.9) ach('stars'); if (i === 3 && G.noteN >= W.noteTotal * 0.9) ach('melody'); if (rk >= 4) ach('fujimi');
    G.total += G.score; U.store();
    G.picks = G.stage === 3 ? (G.noteN >= W.noteTotal * P.cardStars ? 2 : 1) : G.starN >= Math.ceil(W.starTotal * P.cardStars) ? 2 : 1; if (fs) G.picks = 3; G.bonusHp = fg;
    G.res = { stage: i, score: G.score, stars: G.starN, starTotal: W.starTotal, just: G.just, risk: G.risk, mul: G.maxMul, hits: G.hits, rank: rk, best, old, attack: G.attack, gems: G.gemN, gemTotal: W.gemTotal, notes: G.noteN, noteTotal: W.noteTotal, fs, fg, p0: st0, p1: GK.planet(i) };
    newRewards(was);
  }
  function clear() {
    G.mode = 'clear'; G.view = 'front'; G.clearT = 0; dropHold(); p.burst = 0; p.charge = 0; p.inv = 0; p.spinV = 26; UI.hint(null); A.water(0);
    record(); S.fanfare(); S.cheer(1.3); A.level = 0; F.confetti(p.x, p.y, p.s + 6, 80, p.v * 0.5); F.flash(0.5); F.shake(1); ready(ST[G.stage + 1].id);
  }
  function coast(dt) {
    const i = G.stage, lim = i === 1 ? 4322 : 1e9, sp = [16, 5, 11, 20, 12][i], b = G.st.bounds;
    G.clearT += dt; p.v = damp(p.v, sp, 3, dt); p.s = Math.min(lim, p.s + p.v * dt);
    p.tx = 0; p.ty = i === 0 ? 5.5 : (b[1] + b[2]) / 2 + Math.sin(G.t * 1.6) * 0.5; glide(dt);
    if (Math.random() < dt * 14) F.sparkle(p.x + U.R(-3, 3), p.y + U.R(-2, 2), p.s - U.R(-2, 3), F.tailCol, 1, p.v);
    if (Math.random() < dt * 0.5) p.spinV = 18;
    if (G.stage === 2 && Math.floor(G.beat) !== G.lastBeat) { G.lastBeat = Math.floor(G.beat); if (G.lastBeat % 4 === 0) V.wave(p.x, p.y, p.s, 1, 60, 0); }
    if (G.clearT > 0.85 && G.res) { const r = G.res; G.res = null; UI.result(r, reward, again); }
  }
  const again = () => { G.total -= G.score; start(G.stage); };                 // 同じ強さのまま、もう一度
  const take = c => { c.apply(G.mods); G.cards.push(c.id); dress(c.col); };
  // しっぽの色：着がえていれば その色、そうでなければ 最後に取った強化の色
  function dress(col) {
    const s = GK.SKINS[U.save.skin] || GK.SKINS[0];
    const c = s.tail && s.tail !== 'rainbow' ? s.tail : col || GK.Stars.current().color;
    F.tailCol = U.col(c, 1.9);
    G.skin = { body: U.col(s.body, 1.1), rainbow: s.tail === 'rainbow' };
  }
  GK.dress = dress;
  function reward() {
    if (G.stage >= 4) { UI.ending(G.total, toTitle); return; }
    if (G.bonusHp) { G.bonusHp = false; G.mods.hp++; UI.toast('ハート ＋1', '宝石を ぜんぶ くだいた ごほうび'); }
    const offer = () => {
      const pool = GK.CARDS.filter(c => !G.cards.includes(c.id)); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      for (const c of GK.CARDS) if (pool.length < 3 && !pool.includes(c)) pool.push(c);
      UI.cards(pool.slice(0, 3), G.picks, c => { take(c); S.heart(); F.confetti(p.x, p.y, p.s, 24, p.v); p.spinV = 26; if (--G.picks > 0) offer(); else start(G.stage + 1); });
    };
    offer();
  }
  // さいごの一撃：いちばんの見せ場は、しっかり止める（#003）
  function finalHit(o) {
    G.mode = 'final'; G.final = { t: 0, next: 0 }; o.flash = 1; G.heart = o; p.burst = 0.01; UI.hint(null);
    G.stop = P.stop.final; F.flash(0.9); F.negative(1); F.shake(2); S.smash(true); S.whale(1.7); A.stop(); I.rumble(1, 1, 700);
    gain(365); G.smashN++;
  }
  function final(dt) {
    const f = G.final; if (dt <= 0) return; f.t += dt; if (G.heart) { G.heart.dead = true; G.heart = null; F.smash(0, 0, 4330, W.C.core, true, 0); }
    if (f.t > f.next) { f.next += 0.14; F.smash(U.R(-10, 10), U.R(-7, 7), 4330 + U.R(-9, 9), Math.random() < 0.5 ? W.C.core : W.C.star, true, -10); F.shake(2); S.smash(true); }
    p.v = damp(p.v, 8, 3, dt); p.s += p.v * dt * 0.3; G.white = smooth(0.4, 1.5, f.t);
    if (f.t > 1.8) ending0();
  }
  function ending0() {
    record(); W.empty(); F.clear(); F.water = false; F.fall = false;
    Object.assign(G, { mode: 'ending', view: 'play', endT: 0, white: 1, finale: null, final: null, showComet: true, waves: [], heat: 0, combo: 0 });
    Object.assign(p, { s: 0, x: 0, y: -2, tx: 0, ty: 0, vx: 0, vy: 0, v: 60, burst: 0, charge: 0, inv: 0, hold: false, hurtT: 0 });
    music('end', { level: 2 }); ready('graze'); G.glyph = mkGlyph('朝', 150, 1.5, 24, U.col('#ffd9a0', 1.5)); V.snap(); anchor(); S.cheer(1.6);
  }
  function ending(dt) {
    G.endT += dt; G.white = sat(1 - G.endT * 0.6); aim(dt); glide(dt); p.v = damp(p.v, 36, 0.8, dt); p.s += p.v * dt;
    if (I.hit.act && !UI.menu) { p.spinV = 24; S.dud(); F.sparkle(p.x, p.y, p.s, F.tailCol, 8, p.v); }   // 終わったあとも、押せば反応する（#104）
    if (Math.random() < dt * 5) F.sparkle(p.x + U.R(-14, 14), p.y + U.R(-6, 10), p.s + U.R(5, 40), [1, 0.85, 0.5], 1, 10);
    if (G.endT > 7 && G.res) { const r = G.res; G.res = null; G.view = 'front'; S.fanfare(); S.cheer(1.6); F.confetti(p.x, p.y, p.s, 90, p.v); UI.result(r, reward, again); }
  }
  function title(dt) {
    aim(dt); glide(dt); p.v = damp(p.v, 27, 2, dt); p.s += p.v * dt; G.dim = 0;
    if (p.s >= 300) { p.s -= 300; G.off = (G.off + 300) % 30000; F.shift(-300); if (G.jump) G.jump.s -= 300; }
    G.titleT = (G.titleT || 0) + dt; if (G.titleT > 5) { G.titleT = -13; G.jump = { t: 0, s: p.s + 330, T: 5.4, k: 1.5, near: false }; }
  }

  // ───────── 面のはじまり ─────────
  const mkGlyph = (ch, s, y, size, col) => ({ d: X.glyph(ch), x: 0, y, s, size, t: 0, a: 0, col, hit: false });
  function start(i) {
    const st = ST[i], fresh = G.mode === 'title', sv = U.save;
    dropHold(); UI.close(); A.resume(); G.off = 0; G.stage = G.lastStage = i; G.st = st; W.load(i); G.walls = W.objs.filter(o => o.big || o.lunge); G.wallD = 1e9; F.clear(); F.water = !!st.water; F.fall = i === 1; A.squeeze(false); A.water(0);
    Object.assign(G, { mode: 'play', view: 'play', stop: 0, slow: 1, heat: 0, combo: 0, comboT: 0, maxCombo: 0, mult: 1, maxMul: 1, risk: 0, split: [], spK: -1, pace: null, rk: 0, over: false, score: 0, starN: 0, starRun: 0, starT: 0, noteN: 0, smashN: 0, just: 0, justRun: 0, grz: 0, hits: 0, cp: 0, jump: null, eye: null, finale: null, final: null, heart: null, res: null, white: 0, dim: 0, mark: null, gemN: 0, missS: 0, teach: null, fullS: false, bonusHp: false, pl0: GK.planet(i), whaleHit: 0, skim: 0, skimT: 0, belly: 0, lastBeat: -99, showComet: true });
    G.waves.length = 0; W.cps[0].score = 0; W.cps[0].noteN = 0;
    const hp = P.player.hp + G.mods.hp + (sv.opt.assist ? 3 : 0), q = W.at(0);
    Object.assign(p, { s: 0, x: q[0], y: fresh ? p.y : q[1], tx: q[0], ty: q[1], vx: 0, vy: 0, v: st.speed, fall: st.speed, hp, hpMax: hp, inv: 0, burst: 0, charge: 0, full: false, hold: false, hurtT: 0, wob: 0, wet: 0, spinV: 18 });
    if (i === 0 && A.name === 'graze') A.level = 2;                        // タイトルから曲を切らずに、そのまま本編へ
    else music(st.id, { bar: i === 3 ? -2 : 0, level: i === 2 || i === 3 ? 1 : 2, delay: 0.08 });
    if (i === 3) p.s = (G.beat + 8) * st.perBeat;
    G.glyph = mkGlyph(st.kanji, i === 3 ? 120 : st.speed * 2.1, q[1] + (i === 0 ? 1.5 : 0.5), 21, U.col(st.color, 1.5));
    if (!A.synth) GK.B.keep([A.name]);
    if (!fresh) { G.cam.mix = 0; V.snap(); }
    I.gyroZero(); anchor();
    F.flash(fresh ? 0.75 : 0.9, [1, 0.97, 0.93]); S.go(); UI.stage(i, st); constel(false);
    sv.plays++; sv.reached = Math.max(sv.reached, i); U.store();
  }
  GK.go = (i, keep, attack) => {                                          // attack：ハイスコアねらい。強さはいつも同じなので、記録どうしを比べられる
    if (!keep) { G.attack = !!attack; G.mods = newMods(); G.cards = []; G.total = 0; dress(); ['tail', 'core', 'horn', 'heart'].slice(0, i).forEach(id => take(GK.CARDS.find(c => c.id === id))); }   // 途中から始めても、強さは同じくらいに
    start(i);
  };
  function toTitle() {
    dropHold(); G.off = 0; G.stage = 0; G.st = ST[0]; W.title(); F.clear(); F.water = true; F.fall = false; dress(); A.squeeze(false); A.water(0.01);
    Object.assign(G, { mode: 'title', view: 'title', stop: 0, heat: 0, combo: 0, jump: null, eye: null, glyph: null, finale: null, final: null, white: 0, dim: 0, whaleHit: 0, showComet: true, titleT: 2 });
    G.waves.length = 0; G.cam.mix = 1; G.cam.last = 'title';
    Object.assign(p, { s: 0, x: 0, y: 6, tx: 0, ty: 6, vx: 0, vy: 0, v: 27, hp: 3, hpMax: 3, inv: 0, burst: 0, charge: 0, hold: false, hurtT: 0, wet: 0, spin: 0, spinV: 0, wob: 0 });
    V.snap(); I.gyroZero(); anchor(); music('graze', { level: 0 }); ready('graze'); UI.hint(null); UI.accent(ST[0].color); UI.title(); constel(true);
  }
  GK.toTitle = toTitle;
  // 彗星座：できたことが、タイトルの空に星として残る
  function constel(on) {
    const d = document.getElementById('constel'); d.className = on && U.save.plays > 0 ? 'on' : ''; if (!on) return;
    const py = a => a.y * 0.62, lit = a => U.save.ach[a.id];
    d.innerHTML = '<svg viewBox="0 0 1000 1000" preserveAspectRatio="none">' + GK.ACH_LINES.map(([a, b]) => { const q = GK.ACH[a], r = GK.ACH[b]; return '<line x1="' + q.x * 1000 + '" y1="' + py(q) * 1000 + '" x2="' + r.x * 1000 + '" y2="' + py(r) * 1000 + '" class="' + (lit(q) && lit(r) ? 'on' : '') + '"/>'; }).join('') + '</svg>' + GK.ACH.map(a => '<i class="' + (lit(a) ? 'on' : '') + '" style="left:' + a.x * 100 + '%;top:' + py(a) * 100 + '%"></i>').join('');
  }

  // ───────── 毎フレーム ─────────
  let last = 0, fps = 60, dn = 0, nf = 0, dead = false;
  function step(dt) {                                                     // 絵と入力を除いた、中身だけの1コマ
    G.t += dt; song(dt);
    let sd = dt * G.slow; if (G.stop > 0) { G.stop -= dt; sd = 0; }        // ヒットストップ中もエフェクトは動かす（#130）
    if (p.hurtT > 0) p.hurtT -= dt; if (p.wob > 0) p.wob -= dt;
    p.spin += p.spinV * dt; p.spinV = damp(p.spinV, 0, 3.4, dt); if (Math.abs(p.spinV) < 3) p.spin = damp(p.spin, Math.round(p.spin / TAU) * TAU, 7, dt);
    G.whaleHit = Math.max(0, G.whaleHit - dt * 1.3);
    if (G.mode === 'final') final(sd);
    else if (sd > 0) {
      if (G.mode === 'play') play(sd);
      else if (G.mode === 'dead') { p.v = damp(p.v, 6, 5, sd); p.s += p.v * sd * (G.st.id === 'beat' ? 0 : 1); G.deadT -= dt; if (G.deadT <= 0) respawn(); }
      else if (G.mode === 'clear') coast(sd); else if (G.mode === 'ending') ending(sd); else if (G.mode === 'title') title(sd);
    }
    const g = G.glyph;
    if (g) { g.a = Math.min(1, g.a + dt * 2.6); if (p.s > g.s - 2) { if (!g.hit) { g.hit = true; S.smash(false); F.shake(1); F.flash(0.35, g.col.map(v => Math.min(1, v))); F.ring(p.x, p.y, p.s + 2, p.v * 0.8, 14, g.col, 0.5); } g.t += dt; if (g.t > 2.4) G.glyph = null; } }
  }
  function tick(now) {
    const ms = now - last; last = now; const dt = clamp(ms / 1000, 0.001, 0.05); fps = lerp(fps, 1000 / Math.max(1, ms), 0.05);
    X.resize(); if (U.save.opt.quality === 0) X.adapt(ms);
    I.poll(); A.update();
    const used = UI.update(dt);
    if (!used && I.hit.pause) GK.pause();
    if (G.mode === 'play' && UI.menu) { G.rest = true; F.flashV = Math.max(0, F.flashV - dt * 4); F.inv = 0; V.render(0, 0); return; }   // ひとやすみ中
    if (G.rest) { G.rest = false; if (G.mode === 'play') { I.gyroZero(); anchor(); p.inv = Math.max(p.inv, 0.8); } }                                   // 再開した直後にぶつからないように、少しだけ待つ
    step(dt);
    const vv = sat((p.v - 30) / 120); A.wind((G.mode === 'title' ? 0.02 : 0.028) + 0.11 * vv * (G.stage === 1 ? 1.5 : 1), 320 + 1500 * vv);
    const fx = G.stop > 0 ? dt * 0.55 : dt; F.update(fx, G); V.render(dt, fx); UI.hud(G);
    const e = A.track();
    if (UI.debugOn() && ++dn % 12 === 0) UI.dinfo((e ? '曲 ' + e.f + '「' + (e.t || '') + '」' + (e.an ? e.an.bpm.toFixed(1) + 'BPM' : '読み込み中') : '曲 その場で合成') + '\n' + fps.toFixed(0) + 'fps  解像度' + X.q.toFixed(2) + '  s=' + p.s.toFixed(0) + '  v=' + p.v.toFixed(0) + '  ノリ=' + G.heat.toFixed(2) + (G.god ? '  無敵' : ''));
  }
  function frame(now) {
    if (dead) return; requestAnimationFrame(frame);
    try { tick(now); GK.alive = true; } catch (e) { GK.fatal(e); }
    if (++nf === 45 && X.missing.length) UI.toast('一部の絵や曲を 出せませんでした', 'F2 で 内容を見られます');
  }

  // ───────── 自動チェック（F2 のあと 8）：機械に全部の面を走らせて、通れるか・何点になるかを一覧にする（#193） ─────────
  const botHold = () => {
    if (G.finale) return p.charge < 0.7 || !p.hold;
    if (G.bot.never) return false;
    if (G.bot.near) return p.charge >= 1 && !p.hold;                       // 攻める人：止まらず、満タンになったらすぐ放つ
    let d = 1e9; for (const o of W.objs) if (o.t === 'break' && !o.dead && !o.done) { const z = (o.bs || o.s) - p.s; if (z > -2 && z < d) d = z; }
    if (d < p.v * 0.3 + 4 && p.charge >= P.hold.minRelease) return false;  // くだく物が目の前：放つ
    return p.charge < 1 || d < p.v * 2.5;                                  // それ以外はためて、満タンで放つ
  };
  function trial(i, err, near, never) {
    G.mode = 'clear'; GK.go(i); G.bot = { err, near, never }; let t = 0, down = 0, prev = 'play', n = 0;
    while (t < 240 && G.mode !== 'clear' && G.mode !== 'ending') {
      I.hold = botHold(); step(1 / 60); t += 1 / 60;
      if (G.mode === 'dead' && prev !== 'dead') down++; prev = G.mode;
      if (++n % 120 === 0) { F.update(1 / 60, G); V.render(1 / 60, 1 / 60); }   // ときどき描いて、絵の側の失敗も見つける
    }
    const r = G.res, ok = G.mode === 'clear' || G.mode === 'ending';
    return (i + 1) + '面 ' + ST[i].kanji + '  ' + (ok ? t.toFixed(0) + '秒' : '時間切れ s=' + p.s.toFixed(0)) + '  点' + Math.floor(G.score) + '  ' + (r ? GK.RANKS[r.rank] : '-') + '  星' + G.starN + '/' + W.starTotal + '  ギリギリ' + G.just + '  倍率' + G.maxMul.toFixed(1) + '  ギリギリの点' + Math.floor(G.risk) + '  宝石' + G.gemN + '/' + W.gemTotal + '  被弾' + G.hits + '  やられ' + down;
  }
  GK.check = () => {
    UI.dlog('しらべています… そのまま お待ちください');
    setTimeout(U.safe(() => {
      const sv = JSON.stringify(U.save), back = [], out = [], t0 = performance.now(), off = (o, ks) => { for (const k of ks) { back.push([o, k, o[k]]); o[k] = () => { }; } };
      A.resume(); dropHold(); A.synth = true;                              // 音・文字・セーブは止めておき、終わったら元に戻す
      off(S, Object.keys(S)); off(A, ['squeeze', 'duck', 'wind', 'water', 'note', 'update', 'seek', 'resume', 'running']); off(UI, ['pop', 'toast', 'hint', 'stage']); off(U, ['store']); off(I, ['rumble']);
      try { for (const [name, err, near, never] of [['安全な人', 0], ['ふつうの人', 1.3], ['攻める人', 0.15, true], ['押さない人', 0, false, true]]) { out.push('― ' + name); for (let i = 0; i < 5; i++) out.push(trial(i, err, near, never)); } }
      catch (e) { out.push('エラー（' + (G.stage + 1) + '面 s=' + p.s.toFixed(0) + '）：' + e.message + '\n' + (e.stack || '')); }
      for (const [o, k, f] of back) o[k] = f;
      U.save = JSON.parse(sv); G.bot = null; I.hold = false; A.synth = false; toTitle();
      UI.dlog(out.concat(X.missing).join('\n') + '\n（' + ((performance.now() - t0) / 1000).toFixed(1) + '秒でしらべました）');
    }), 60);
  };

  // ───────── 外とのつなぎ ─────────
  GK.fatal = e => { dead = true; const d = document.getElementById('fatal'); d.className = 'on'; d.querySelector('pre').textContent = typeof e === 'string' ? e : (e && (e.message + '\n\n' + (e.stack || ''))) || String(e); if (window.console) console.error(e); };
  GK.wake = e => { A.start(); if (e && (e.type === 'click' || e.type === 'touchend') && U.save.opt.gyro) I.gyroStart(); };   // iPhone は、押した操作の中でしか ジャイロの許可を聞けない
  // かたむき操作の結果を知らせる。使えないときは、わけを伝えて ゆびの操作に戻す
  GK.onGyro = why => {
    const t = { ok: ['かたむけて うごかせます', 'いまの持ちかたが まんなかです'], https: ['かたむきは つかえません', 'https のページで ひらくと つかえます'], deny: ['かたむきが 許可されませんでした', 'ブラウザを終了して ひらきなおすと もう一度えらべます'], none: ['この端末では かたむきを つかえません', 'ゆびの操作に もどしました'] }[why];
    if (t) UI.toast(t[0], t[1]); if (I.gyro.on) anchor(); if (UI.menu && UI.menu.items) UI.redraw();
  };
  GK.pause = GK.onBlur = () => { if (G.mode === 'play' && !UI.menu) { dropHold(); UI.pause(); } };   // ためた分は残したまま、手を離したことにする
  GK.onTouch = () => document.body.classList.add('touch');
  GK.onRank = () => { F.confetti(p.x, p.y, p.s - 1, 50, p.v); F.shake(1); p.spinV = 30; };
  GK.quality = () => { const q = U.save.opt.quality; X.q = q === 2 ? 0.6 : 1; X.msaa = q !== 2; X.dirty = true; };
  GK.debugKey = c => {
    if (c === 'F2') { UI.debug(); return true; } if (!UI.debugOn()) return false;
    if (/^Digit[1-5]$/.test(c)) { A.start(); GK.go(+c.slice(5) - 1); return true; }
    if (c === 'Digit7') { const e = A.nextTrack(); UI.toast(e ? '曲 ' + e.f : '聞きくらべる曲が ありません', e ? (e.by || '') + ' ' + (e.t || '') : ''); return true; }
    if (c === 'Digit8') { GK.check(); return true; }
    if (c === 'Digit9') { G.god = !G.god; return true; }
    if (c === 'Digit0' && G.mode === 'play' && G.stage !== 3) { const n = W.cps[G.cp + 1]; p.s = n ? n.s - 1 : G.stage === 4 ? 4200 : W.len - 60; F.cutTail(); return true; }
    return false;
  };
  for (const n of ['keydown', 'pointerdown', 'touchend', 'click']) addEventListener(n, U.safe(GK.wake), { passive: true });
  document.addEventListener('visibilitychange', U.safe(() => { if (document.hidden) GK.pause(); A.sleep(document.hidden); }));

  try {
    U.load(); W.count(); UI.init(); I.init(); GK.quality(); if (U.save.opt.gyro && I.phone()) I.gyroStart(true);
    if (!X.init(document.getElementById('gl'))) GK.fatal('このブラウザでは WebGL2 が使えないため、遊べません。\nChrome / Edge / Safari / Firefox の新しい版で開いてください。');
    else { X.resize(); GK.Stars.init(); toTitle(); if (U.moved) { U.store(); UI.toast('点の数えかたが 変わりました', '記録は 新しく とりなおします'); } if (location.hash === '#debug') UI.debug(); requestAnimationFrame(t => { last = t; frame(t); }); }
  } catch (e) { GK.fatal(e); }
})();
