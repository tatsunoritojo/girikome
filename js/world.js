'use strict';
/* ギリギリコメット : 5つのステージの中身
   先に「進路」を引き、障害物はそこから gap だけ離して置く。
   → かならず通れる道があり、星は危険のすぐ隣を通る（#006 #191）。遠回りの安全な道も残す（#064） */
(function () {
  const U = GK.U, X = GK.X, K = X.K, TAU = U.TAU;
  const W = GK.W = { objs: [], ss: new Float32Array(0), cps: [], evs: [], hints: [], sheets: [], starTotal: 0, noteTotal: 0, gemTotal: 0, len: 1000, stage: 0 };
  const C = W.C = {
    starOld: U.col('#8fa6d8', 0.75), rock: U.col('#a06a68'), rock2: U.col('#7d5a72'), far: U.col('#4a4268'), farther: U.col('#3a3a66'),
    gem: U.col('#4dffb4'), star: U.col('#ffcf3f', 1.25), core: U.col('#ff5f8f', 1.2),
    grass: U.col('#7fd08a'), isle: U.col('#c9e6b0'), tower: U.col('#3a4378'), tower2: U.col('#55406e'), steel: U.col('#6a78b8'), warn: U.col('#ffcc3a'),
    bone: U.col('#c8dcec'), dark: U.col('#9ab8d0'), mag: U.col('#ff4fc0'), vio: U.col('#8a5cff'), blue: U.col('#4a7dff'), white: [1, 1, 1], tip: U.col('#cfd8ff', 0.55),
    gold: U.col('#ffd76a'), aster: U.col('#7f86c8'), lava: U.col('#ff7a3a'), flesh: U.col('#ff9a7a'), eye: U.col('#ffb648')
  };

  // ───────── 距離（障害物の表面まで） ─────────
  W.dist = (o, px, py, ps) => {
    let x = px - o.x, y = py - o.y; const z = ps - o.s;
    if (o.sh === 2) return U.hyp3(x, y, z) - o.r;
    if (o.sh === 5) { const a = o.r * 0.8, b = o.r * 1.05; return (Math.hypot(x, z) * b + Math.abs(y) * a - a * b) / Math.hypot(a, b); }   // 宝石：上下のとがったひし形
    if (o.sh === 4) { const a = Math.hypot(x, y) - o.r, b = Math.abs(z) - o.hz; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0); }   // 進む向きに寝かせた円板
    if (o.rot) { const a = x * o.c + y * o.n; y = -x * o.n + y * o.c; x = a; }
    if (o.sh === 3) { const a = Math.hypot(y, z) - o.r, b = Math.abs(x) - o.hx; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0); }   // 丸い棒
    if (o.sh === 1) return Math.hypot(Math.hypot(x, y) - o.r, z) - o.r2;
    const a = Math.abs(x) - o.hx, b = Math.abs(y) - o.hy, d = Math.abs(z) - o.hz;
    return U.hyp3(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0);
  };
  const setRot = (o, a) => { o.rot = a || 1e-9; o.c = Math.cos(a); o.n = Math.sin(a); };

  // すれちがう瞬間の距離。回る棒・動く隕石・せり出す柱は、その瞬間の姿勢（毎回同じ）にして測る
  W.pass = (o, px, py) => {
    const v = [o.x, o.y, o.s, o.rot, o.c, o.n]; if (o.a0 !== undefined) setRot(o, o.a0); if (o.bx !== undefined) { o.x = o.bx; o.y = o.by; } if (o.bs !== undefined) o.s = o.bs;
    const d = W.dist(o, px, py, o.s); [o.x, o.y, o.s, o.rot, o.c, o.n] = v; return d;
  };

  // ───────── 配置のための道具 ─────────
  let L, r, pts, jobs;
  const vis = (k, x, y, s, sx, sy, sz, rx, ry, rz, c, e, pat, seed, ext) => {
    const a = new Array(20);
    U.put(a, 0, x, y, s, sx, sy, sz, rx, ry, rz, c[0], c[1], c[2], e || 0, pat || 0, seed === undefined ? r() : seed, 0, ext || 0);
    L.vis[k].push({ s, a });
  };
  const obj = o => { o.minD = 99; o.dead = false; o.done = false; o.k = r(); if (o.rot !== undefined) setRot(o, o.rot); L.o.push(o); return o; };
  const at = s => {
    let i = 0; const n = pts.length;
    if (!n) return [0, 0];
    if (s <= pts[0][0]) return [pts[0][1], pts[0][2]];
    if (s >= pts[n - 1][0]) return [pts[n - 1][1], pts[n - 1][2]];
    while (pts[i + 1][0] < s) i++;
    const a = pts[i], b = pts[i + 1], t = (s - a[0]) / (b[0] - a[0]), e = t * t * (3 - 2 * t);
    return [U.lerp(a[1], b[1], e), U.lerp(a[2], b[2], e)];
  };
  W.at = s => at(s);
  const pt = (s, x, y) => pts.push([s, x, y]);
  // 左右に振れる進路をつくり、各点に障害物を置く予約をする
  let sgn = 1;
  const sec = (s0, s1, ds, o, fn) => {
    const n = Math.floor((s1 - s0) / ds);
    for (let i = 0; i <= n; i++) {
      const s = s0 + i * ds; sgn = -sgn;
      pt(s, (o.cx || 0) + sgn * U.lerp(0.45, 1, r()) * o.ax, (o.cy || 0) + (r() * 2 - 1) * o.ay);
      if (fn) jobs.push([fn, i, s]);
    }
  };
  const star = (x, y, s) => { L.stars++; obj({ t: 'star', n: L.land++, sh: 2, r: 0, x, y, s, draw: drawStar }); };
  const stars = (s0, s1, ds) => { for (let s = s0; s <= s1; s += ds) { const p = at(s); star(p[0], p[1], s); } };
  const ringStars = (s, n, rad) => { const p = at(s); for (let i = 0; i < n; i++) star(p[0] + Math.cos(i / n * TAU) * rad, p[1] + Math.sin(i / n * TAU) * rad, s + i * 1.4); };
  const gem = (x, y, s, rad, extra) => obj(Object.assign({ t: 'break', n: L.gems++, sh: 5, r: rad, x, y, s, draw: drawGem }, extra || {}));
  const wall = (s, hx, hy, cols, rows, cx, cy) => obj({ t: 'break', big: true, sh: 0, x: cx || 0, y: cy || 0, s, hx, hy, hz: 0.8, cols, rows, draw: drawWall });
  const cp = s => L.cps.push({ s });
  const ev = (s, id) => L.evs.push({ s, id, done: false });
  const hint = (s, len, text) => L.hints.push({ s, e: s + len, text });

  // 棒の見た目。当たる物は、見た目の太さと判定の太さを必ずそろえる。vis の最後の 1 が「当たる物」のしるし（#030）
  const FIT = 0.47;                                                         // POST・BOULDER の、直径に対する平均の半径
  const LOOK = {
    rock: (x, y, s, len, th, a, id) => vis(K.POST, x, y, s, th, len, th, 0, r() * TAU, a - Math.PI / 2, r() < 0.5 ? C.rock : C.rock2, 0, 0, id, 1),
    steel: (x, y, s, len, th, a, id) => {
      vis(K.BOX, x, y, s, len, th, th, 0, 0, a, C.steel, 0, 0, id, 1);
      const c = Math.cos(a), n = Math.sin(a);
      for (const k of [-0.32, 0, 0.32]) vis(K.BOX, x + c * len * k, y + n * len * k, s, 0.7, th * 1.03, th * 1.03, 0, 0, a, C.warn, 0.9, 8, id, 1);
    },
    ruin: (x, y, s, len, th, a, id) => vis(K.BOX, x, y, s, len, th, th, 0, 0, a, C.bone, 0, 0, id, 1),
    neon: (x, y, s, len, th, a, id) => vis(K.BOX, x, y, s, len, th, th, 0, 0, a, C.mag, 0.4, 0, id, 1),
    flesh: (x, y, s, len, th, a, id) => vis(K.POST, x, y, s, th, len, th, 0, r() * TAU, a - Math.PI / 2, C.bone, 0, 0, id, 1)
  };
  const ROUND = { rock: 1, flesh: 1 }, half = (look, th) => th * (ROUND[look] ? FIT : 0.5);
  const bar = (x, y, s, len, th, a, look) => { const id = r(), q = half(look, th); LOOK[look](x, y, s, len, th, a, id); return obj({ id, t: 'solid', sh: ROUND[look] ? 3 : 0, x, y, s, r: q, hx: len / 2, hy: q, hz: q, rot: a }); };
  // 進路のわき gap の所に棒を置く。sd は棒の法線のどちら側か
  const near = (s, a, sd, gap, th, len, shift, look) => {
    const p = at(s), d = gap + half(look, th);
    return bar(p[0] - Math.sin(a) * sd * d + Math.cos(a) * shift, p[1] + Math.cos(a) * sd * d + Math.sin(a) * shift, s, len, th, a, look);
  };
  // 近づくにつれ回って見える棒。すれちがう瞬間の角度は毎回同じ＝理不尽にしない
  const spin = (s, a, sd, gap, th, len, k, col, pat) => {
    const p = at(s), d = gap + th * 0.5;
    return obj({
      t: 'solid', sh: 0, x: p[0] - Math.sin(a) * sd * d, y: p[1] + Math.cos(a) * sd * d, s, hx: len / 2, hy: th * 0.5, hz: th * 0.5, rot: a, a0: a, col, pat,
      move: (o, G) => setRot(o, o.a0 + k * (o.s - G.p.s)),
      draw: o => X.add(K.BOX, o.x, o.y, o.s, o.hx * 2, o.hy * 2, o.hz * 2, 0, 0, o.rot, o.col, 0.35, o.pat || 0, o.k, 0, 3)
    });
  };

  // ───────── 動くものの描き方 ─────────
  const starEdge = U.col('#57233f'), oldEdge = U.col('#18254e');
  function drawStar(o, G) {
    const z = o.s - G.p.s;
    if (z <= -1.5) return; // 通り過ぎた星で自機を隠さない。取得の判定は collide のまま。
    const y = o.y + Math.sin(G.t * 3 + o.k * 6) * .12, ry = .82 * Math.sin(G.t * 2.9 + o.k * 3);
    const r = 1.25 * U.smooth(-1.5, -.2, z);
    X.add(K.PICKUP, o.x, y, o.s, r, r, r, 0, ry, 0, o.old ? C.starOld : C.star, o.got ? .05 : .25, 4, o.k, 0, 0);
    if (z < 105) X.add(K.PICKUP, o.x, y, o.s, r * 1.14, r * 1.14, r * 1.09, 0, ry, 0, o.old ? oldEdge : starEdge, 0, 10, o.k, 0, 0);
  }
  function drawGem(o, G) {
    const c = o.core ? C.core : C.gem, q = o.r * (1 + 0.05 * Math.sin(G.t * 7 + o.k * 9));
    X.add(K.CRYSTAL, o.x, o.y, o.s, q * 1.95, q * 2.15, q * 1.95, 0, G.t * 0.8 + o.k * 6, Math.sin(o.k * 40) * 0.25, c, o.core ? 0.9 : 0.25, 2, o.k, 0, o.lunge ? 0 : 1);
    if (o.core) for (let i = 0; i < 5; i++) {
      const a = G.t * 1.7 + i / 5 * TAU, R = q * 1.75;
      X.add(K.CRYSTAL, o.x + Math.cos(a) * R, o.y + Math.sin(a) * R, o.s, q * 0.4, q * 0.75, q * 0.4, 0, 0, a - Math.PI / 2, C.core, 0.4, 2, i * 0.2, 0, 0);
    }
  }
  function drawWall(o, G) {
    const w = o.hx * 2 / o.cols, h = o.hy * 2 / o.rows;
    for (let j = 0; j < o.rows; j++) for (let i = 0; i < o.cols; i++) {
      const q = Math.sin(i * 12.9 + j * 78.2 + o.k * 9);
      X.add(K.CRYSTAL, o.x - o.hx + (i + 0.5 + (j % 2 ? 0.22 : -0.22)) * w, o.y - o.hy + (j + 0.5) * h, o.s + q * 0.8, w * 1.2, h * 1.55, w * 0.8, 0, q * 3 + Math.sin(G.t + i) * 0.1, q * 0.3, C.gem, 0.1, 2, q, 0, 0);
    }
  }

  // ───────── 1 掠：かすめる ─────────
  function kasume() {
    const pillar = (s, sd, gap, w) => {
      const id = r(), p = at(s), q = w * 0.38, x = p[0] + sd * (gap + q);
      vis(K.POST, x, 11, s, q / FIT, 38, q / FIT, 0, r() * TAU, 0, r() < 0.5 ? C.rock : C.rock2, 0, 0, id, 1);
      obj({ id, t: 'solid', sh: 3, x, y: 11, s, r: q, hx: 19, rot: Math.PI / 2 });
    };
    const extra = (s, g) => { const p = at(s), x = r.range(-12, 12); if (Math.abs(x - p[0]) > g) pillar(s + r.range(-6, 6), Math.sign(x - p[0]), Math.abs(x - p[0]), r.range(3.4, 5)); };
    pt(0, 0, 6); pt(110, 0, 6);
    sec(156, 420, 50, { ax: 4.2, ay: 1.4, cy: 6 }, (i, s) => pillar(s, -Math.sign(at(s)[0]) || 1, 1.9, 5));
    pt(478, 0, 6);
    // はじめての宝石：正面に大きく置き、こわし損ねても、すぐ後ろにもう1つ。ぶつかってもハートは減らない（#085）
    jobs.push([() => { gem(0, 6, 478, 2.3, { teach: true }); gem(-3.3, 6.5, 481, 1.3, { teach: true }); gem(3.3, 5.5, 481, 1.3, { teach: true }); gem(0, 5.1, 552, 2.3, { teach: true }); }, 0, 0]);
    pt(560, 0, 5);
    sec(640, 860, 55, { ax: 3.5, ay: 1.5, cy: 5 }, (i, s) => pillar(s, i % 2 ? 1 : -1, 5.5, 5));
    // 橋の下くぐり：上を越えれば安全、下をくぐれば星（#064 #065）
    sec(930, 1160, 58, { ax: 2.6, ay: 0.25, cy: 2.0 }, (i, s) => near(s, r.range(-0.05, 0.05), 1, 1.7, 2.8, 40, 0, 'rock'));
    pt(1240, 0, 5);
    sec(1290, 1700, 46, { ax: 6, ay: 2.6, cy: 6.2 }, (i, s) => {
      pillar(s, -Math.sign(at(s)[0]) || 1, 1.7, 4.6); extra(s, 5);
      if (i % 3 === 2) { const p = at(s + 23); gem(p[0], p[1], s + 23, 1.5); }
    });
    sec(1766, 2120, 50, { ax: 3, ay: 4.2, cy: 6.4 }, (i, s) => near(s, r.range(-0.22, 0.22), at(s)[1] > 6.4 ? -1 : 1, 1.65, 2.7, 40, 0, 'rock'));
    pt(2190, 0, 6);
    sec(2240, 2730, 41, { ax: 6.4, ay: 3.2, cy: 5.8 }, (i, s) => {
      const p = at(s);
      if (i % 3 === 0) near(s, r.range(-0.15, 0.15), p[1] > 6 ? -1 : 1, 1.5, 2.6, 40, 0, 'rock');
      else { pillar(s, -Math.sign(p[0]) || 1, 1.45, 4.4); extra(s, 4.6); }
      if (i % 3 === 1) { const q = at(s + 20); gem(q[0], q[1], s + 20, 1.5); }
    });
    sec(2780, 2880, 50, { ax: 4, ay: 2, cy: 5 });
    pt(2965, 0, 6.5); pt(3080, 0, 9);
    run();
    wall(2965, 13.5, 7.5, 9, 4, 0, 7);
    stars(150, 455, 9); stars(640, 860, 9); stars(905, 1190, 8); stars(1290, 1720, 11); stars(1766, 2140, 10); stars(2240, 2740, 12); stars(2780, 2930, 8);
    hint(8, 134, 'move'); hint(150, 165, 'graze'); hint(600, 200, 'mult');
    cp(0); cp(585); cp(1245); cp(2195); ev(600, 'jump');
    // 判定のない景色は、暗く・遠く控えめに（#030）
    for (let s = -60; s < 3700; s += 15) for (const d of [-1, 1]) {
      const bay = s > 655 && s < 850;                                       // くじらが跳ぶ入り江。岩壁をどけて、全身を見せる
      const h = r.range(30, 74), w = r.range(9, 17), x = d * (15.5 + w * 0.5 + r.range(0, 9));
      if (!bay) vis(K.SPIRE, x, h / 2 - 8, s + r.range(-5, 5), w, h, w, 0, r() * TAU, r.range(-0.05, 0.05), C.far, 0, 0);
      if (r() < 0.62) { const h2 = r.range(70, 170), w2 = r.range(20, 40); vis(K.SPIRE, d * (r.range(52, 130) + (bay ? 70 : 0)), h2 / 2 - 10, s, w2, h2, w2, 0, r() * TAU, 0, C.farther, 0, 0); }
    }
    for (let s = 220; s < 3300; s += 260) if (s !== 740) vis(K.SPIRE, r.range(-6, 6), r.range(33, 42), s + r.range(-40, 40), 8, 96, 9, 0, r() * TAU, Math.PI / 2 + r.range(-0.12, 0.12), C.far, 0, 0);
  }

  // ───────── 2 落：おちる ─────────
  function ochiru() {
    const isle = (x, y, s, w, col) => {
      const id = r();
      vis(K.ROCK, x, y, s + w * 0.32, w * 0.94, w * 0.94, w * 0.95, r() * 0.3, r() * 0.3, r() * TAU, col, 0, 9, id, 1);
      vis(K.BOULDER, x, y, s, w * 0.5 / FIT, w * 0.5 / FIT, w * 0.4, 0, 0, r() * TAU, col, 0, 9, id, 1);
      for (let i = 0; i < 3; i++) { const a = r() * TAU, q = w * 0.3 * r(); vis(K.SPIRE, x + Math.cos(a) * q, y + Math.sin(a) * q, s - w * 0.17 - w * 0.1, w * 0.14, w * 0.34, w * 0.14, Math.PI / 2, 0, 0, C.grass, 0, 0); }
      return obj({ id, t: 'solid', sh: 4, r: w * 0.485, hz: w * 0.12, x, y, s });
    };
    const nearIsle = (s, a, gap, w, col) => { const p = at(s), d = gap + w * 0.485; isle(p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d, s, w, col); };
    pt(0, 0, 0); pt(120, 0, 0);
    sec(190, 1330, 76, { ax: 7, ay: 5.5 }, (i, s) => {
      const p = at(s), a = Math.atan2(-p[1], -p[0]) + r.range(-0.6, 0.6), w = r.range(8, 12);
      nearIsle(s, a, 1.9, w, r() < 0.5 ? C.isle : C.grass);
      if (i > 2) nearIsle(s + r.range(-12, 12), a + r.range(1.9, 2.9), r.range(4.5, 8), r.range(5, 9), C.isle);
      if (i % 4 === 3) { const q = at(s + 38); gem(q[0], q[1], s + 38, 1.7); }
    });
    pt(1420, 0, 0); pt(1640, 0, 0);
    const angs = [0, Math.PI / 2, 0.62, -0.62, 0.25, Math.PI / 2 - 0.3];
    sec(1720, 1960, 80, { ax: 6, ay: 5 }, (i, s) => near(s, angs[i % 6], i % 2 ? 1 : -1, 1.9, 3.2, 60, 0, 'steel'));
    pt(2060, 0, 0);
    sec(2160, 2820, 82, { ax: 7, ay: 5.5 }, (i, s) => {
      const a = angs[Math.floor(r() * 6)], p = at(s), sd = (-Math.sin(a) * -p[0] + Math.cos(a) * -p[1]) >= 0 ? 1 : -1;
      near(s, a, sd, 1.75, 3.2, 60, 0, 'steel');
      if (i % 2) near(s + 10, a + Math.PI / 2, r() < 0.5 ? 1 : -1, r.range(5, 7), 2.4, 60, 0, 'steel');
      if (i % 3 === 1) { const q = at(s + 41); gem(q[0], q[1], s + 41, 1.7); }
    });
    pt(2930, 0, 0);
    sec(3030, 3620, 84, { ax: 7.5, ay: 6 }, (i, s) => {
      const a = angs[Math.floor(r() * 6)], p = at(s), sd = (-Math.sin(a) * -p[0] + Math.cos(a) * -p[1]) >= 0 ? 1 : -1;
      near(s, a, sd, 1.6, 3.2, 60, 0, 'steel');
      if (i % 2 === 0) spin(s + 42, r() * Math.PI, 1, 1.9, 1.8, 26, 0.012 * r.sign(), C.warn, 3);
    });
    pt(3730, 0, 0);
    sec(3840, 4060, 74, { ax: 4, ay: 3 }, (i, s) => ringStars(s - 30, 10, 2.4));
    pt(4160, 0, 0); pt(4400, 0, 0);
    run();
    wall(2060, 15, 11.5, 9, 6); wall(2930, 15, 11.5, 9, 6); wall(3730, 15, 11.5, 9, 6); wall(4160, 15, 11.5, 9, 6);
    stars(180, 1360, 15); stars(1690, 1980, 14); stars(2150, 2830, 16); stars(3020, 3640, 17); stars(3780, 4120, 12);
    hint(150, 230, 'brake'); hint(1935, 110, 'glass');
    cp(0); cp(760); cp(1600); cp(2475); cp(3400);
    // 雲
    for (const s of [150, 330, 520, 700, 880, 1040, 1190]) L.sheets.push({ s, seed: r() * 9, a: 0.5, th: 0.56 });
    for (let i = 0; i < 13; i++) L.sheets.push({ s: 1340 + i * 17, seed: i * 0.37, a: 0.92, th: 0.5 - 0.3 * Math.sin(i / 12 * Math.PI) });
    for (const s of [1700, 2300]) L.sheets.push({ s, seed: r() * 9, a: 0.25, th: 0.6 });
    // 街：60m ごとに区切ると、空間が曲がって見える処理と合う
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      if (!i && !j) continue;
      const w = r.range(10, 14), h = r.range(10, 13.5), far = Math.max(Math.abs(i), Math.abs(j));
      const x = i * 21 + Math.sign(i) * 1.5 + r.range(-1, 1), y = j * 18.5 + r.range(-1, 1), top = 1620 + far * 120 + r() * 1150, sd = r(), col = r() < 0.6 ? C.tower : C.tower2;
      for (let s = top; s < 4330; s += 60) vis(K.BOX, x, y, s + 30, w, h, 60, 0, 0, 0, col, 0, 1, sd);
      vis(K.BOX, x, y, top - 9, 0.5, 0.5, 18, 0, 0, 0, C.lava, 1.2, 8);
      vis(K.BOX, x, y, top - 1.5, w * 0.6, h * 0.6, 3, 0, 0, 0, col, 0, 0);
    }
    for (let i = 0; i < 46; i++) { const a = r() * TAU, d = r.range(34, 130), w = r.range(9, 30); vis(K.ROCK, Math.cos(a) * d, Math.sin(a) * d, r.range(80, 1330), w, w, w * 0.45, 0, 0, a, r() < 0.5 ? C.isle : C.grass, 0, 9); }
    // 地面の大穴
    for (const [x, y, w, h] of [[0, 122, 400, 214], [0, -122, 400, 214], [117.5, 0, 200, 30], [-117.5, 0, 200, 30]]) vis(K.BOX, x, y, 4345, w, h, 20, 0, 0, 0, C.tower2, 0, 0);
    for (let i = 0; i < 4; i++) vis(K.RING, 0, 0, 4334 + i * 14, 43 - i * 2, 37 - i * 2, 40, 0, 0, 0, C.mag, 1.6 - i * 0.3, 8);
  }

  // ───────── 3 闇：やみ ─────────
  function yami() {
    pt(0, 0, 0); pt(130, 0, 0);
    const A = [Math.PI / 2, 0, Math.PI / 2 + 0.3, -0.35, Math.PI / 2 - 0.3, 0.35];
    const put = (s, i, gap, th) => {
      const a = A[i % 6], p = at(s), sd = (-Math.sin(a) * -p[0] + Math.cos(a) * -p[1]) >= 0 ? 1 : -1;
      near(s, a, sd, gap, th, 34, 0, 'ruin');
    };
    sec(170, 520, 50, { ax: 4.5, ay: 2.5 }, (i, s) => put(s, i, 2.1, 2.6));
    pt(590, 0, 0);
    sec(650, 1050, 45, { ax: 6, ay: 4 }, (i, s) => {
      put(s, i + 1, 1.8, 2.7);
      if (i % 2) near(s + 8, r() * Math.PI, r.sign(), r.range(5, 7), 2.2, 30, 0, 'ruin');
      if (i % 3 === 2) { const q = at(s + 22); gem(q[0], q[1], s + 22, 1.6); }
    });
    pt(1150, 0, 0); pt(1330, 2, 0);
    sec(1420, 1880, 46, { ax: 6, ay: 4 }, (i, s) => {
      if (i % 2) spin(s, A[i % 6], r.sign(), 1.8, 2, 30, 0.016 * r.sign(), C.bone); else put(s, i, 1.7, 2.8);
      if (i % 3 === 1) { const q = at(s + 23); gem(q[0], q[1], s + 23, 1.6); }
    });
    pt(1950, 0, 0);
    sec(2000, 2370, 41, { ax: 6.4, ay: 4.4 }, (i, s) => {
      if (i % 3 === 1) spin(s, A[i % 6], r.sign(), 1.7, 2, 30, 0.02 * r.sign(), C.bone); else { put(s, i, 1.55, 2.8); near(s + 6, r() * Math.PI, r.sign(), r.range(4.6, 6.5), 2.2, 30, 0, 'ruin'); }
      if (i % 4 === 2) { const q = at(s + 20); gem(q[0], q[1], s + 20, 1.6); }
    });
    pt(2460, 0, 0); pt(2560, 0, 0);
    run();
    wall(1150, 14, 9.5, 8, 5); wall(2460, 14, 9.5, 8, 5);
    stars(120, 560, 11); stars(650, 1110, 12); stars(1200, 1390, 12); stars(1420, 1900, 13); stars(2000, 2430, 12);
    hint(30, 190, 'dark');
    cp(0); cp(600); cp(1200); cp(1960); ev(1168, 'eye');
    for (let s = -40; s < 3000; s += 17) {
      const w = r.range(18, 30);
      vis(K.ROCK, r.range(-14, 14), -13 - w * 0.36, s, w * 1.4, w, w, 0, r() * TAU, 0, C.dark, 0, 0);
      vis(K.ROCK, r.range(-14, 14), 13 + w * 0.36, s + 6, w * 1.4, w, w, 0, r() * TAU, 0, C.dark, 0, 0);
      for (const d of [-1, 1]) { const q = r.range(16, 30); if (!(d < 0 && s > 1215 && s < 1375)) vis(K.ROCK, d * (18 + q * 0.42), r.range(-9, 9), s + r.range(-6, 6), q, q * 1.3, q, 0, r() * TAU, 0, C.dark, 0, 0); }
    }
    for (let s = 90; s < 2900; s += 66) vis(K.RIB, 0, 0, s, 17.5, 13.5, 14, 0, 0, r.range(-0.12, 0.12), C.bone, 0, 0);
  }

  // ───────── 4 拍：はく。旋律の1音ずつを、輪にして置く ─────────
  function haku() {
    const PB = GK.STAGES[3].perBeat, LEAD = 8, notes = [];
    for (let v = 0; v < 2; v++) {
      GK.A.MA.forEach(n => notes.push([LEAD + v * 64 + n[0] / 2, n[1], n[2], v, 0]));
      GK.A.MB.forEach(n => notes.push([LEAD + v * 64 + 32 + n[0] / 2, n[1], n[2], v, 1]));
    }
    const gapAt = b => GK.P.beat.gap[b - LEAD < 64 ? 0 : 1];                  // 柱のすき間と輪の半径を、いつも同じにする
    const px = b => 5 * Math.sin(b * 0.2) + 1.8 * Math.sin(b * 0.083 + 1);
    pt(0, 0, 0); pt(LEAD * PB - 60, 0, 0);
    for (const n of notes) {
      const s = n[0] * PB, x = px(n[0]), y = U.clamp((n[2] - 74.5) * 0.56, -4.2, 4.2);
      pt(s, x, y); L.notes++;
      obj({ t: 'note', n: L.land++, sh: 2, r: 0, x, y, s, beat: n[0], songBeat: n[0] - LEAD, len: n[1], midi: n[2], R: gapAt(n[0]), draw: drawNote });
    }
    pt(notes[notes.length - 1][0] * PB + 40, 0, 0); pt(140 * PB, 0, 0);
    // 通りすぎたら、すぐ引っこむ。カメラの前に残ると、自機と次の輪が隠れる（#035）
    // 拍に合わせてせり出す柱。自機が通る1拍前に閉じおわり、最後のすき間を見せておく（直前に閉じると「行けそう」に見えて当たる）
    const piston = (b, side, gap, w) => {
      const s = b * PB, p = at(s), ho = side < 2, dir = side % 2 ? 1 : -1, len = 13, [c0, c1] = GK.P.beat.close;
      const ex = ho ? p[0] + dir * (gap + len / 2) : p[0], ey = ho ? p[1] : p[1] + dir * (gap + len / 2);
      obj({
        t: 'solid', soft: true, sh: 0, x: ex, y: ey, s, hx: ho ? len / 2 : w / 2, hy: ho ? w / 2 : len / 2, hz: 1.3, bx: ex, by: ey,
        move: (o, G) => { const d = b - LEAD - G.beat, q = d < 0 ? 1 - U.smooth(-0.1, -0.32, d) : d > c0 ? 0.12 * G.pulse : U.smooth(c0, c1, d), k = (1 - q) * 7.5; o.x = o.bx + (ho ? dir * k : 0); o.y = o.by + (ho ? 0 : dir * k); o.hot = q; },
        draw: o => {
          const q = o.hot || 0;
          X.add(K.BOX, o.x, o.y, o.s, o.hx * 2, o.hy * 2, 2.6, 0, 0, 0, o.k < 0.5 ? C.vio : C.mag, 0.25 + 1.1 * q, 0, o.k, 0, 2);
          // 先っぽを白く光らせて、通れるすき間をはっきり見せる（#030）
          X.add(K.BOX, ho ? o.x - dir * (o.hx - 0.25) : o.x, ho ? o.y : o.y - dir * (o.hy - 0.25), o.s, ho ? 0.5 : o.hx * 2.03, ho ? o.hy * 2.03 : 0.5, 2.7, 0, 0, 0, C.tip, 0.2 + 2 * q, 8, o.k, 0, 2);
        }
      });
    };
    run();
    for (let b = LEAD + 16; b < LEAD + 128; b++) {
      const q = b - LEAD, bar4 = Math.floor(q / 4), beat = q % 4, gapK = gapAt(b);
      if (q >= 64 && beat === 0 && bar4 % 4 === 2) { const p = at(b * PB); gem(p[0], p[1], b * PB, 2.2); continue; }
      if (bar4 % 8 === 7) continue;                                         // 段落の終わりは休ませる（#105）
      if (q < 32 ? beat === 0 : q < 64 ? beat % 2 === 0 : beat !== 3) {
        const base = (bar4 % 2) * 2; piston(b, base, gapK, 3.4); piston(b, base + 1, gapK, 3.4);
      }
    }
    for (let b = LEAD + 8; b < LEAD + 128; b += 1) { const p = at((b + 0.25) * PB); if (b % 2 === 0) star(p[0], p[1], (b + 0.25) * PB); }
    hint(20, 230, 'beat'); hint((LEAD + 68) * PB, 130, 'beatgem');
    for (let i = 0; i < 4; i++) L.cps.push({ s: (LEAD + i * 32 - (i ? 4 : 8)) * PB, bar: i * 8 - (i ? 1 : 2) });
    // トンネル
    for (let b = 0; b < 160; b++) {
      const s = b * PB, big = b % 4 === 0, c = Math.floor(b / 32) % 2 ? C.blue : C.vio;
      vis(K.RING, 0, 0, s, big ? 37 : 33, big ? 29 : 25, big ? 60 : 26, 0, 0, 0, big ? C.mag : c, big ? 0.9 : 0.2, big ? 8 : 0);
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * TAU + 0.15 + (b % 2) * 0.31, h = 5 + 13 * Math.pow(Math.abs(Math.sin(b * 0.7 + k * 2.4)), 3);
        vis(K.BOX, Math.cos(a) * (23 + h / 2), Math.sin(a) * (18 + h / 2), s + 13, h, 3.6, 9, 0, 0, a, k % 3 ? c : C.mag, 0, 0);
      }
    }
  }
  function drawNote(o, G) {
    const d = o.s - G.p.s; if (d < -2 || o.done) return;
    const q = 1 + 0.1 * G.pulse, near = 1 - U.sat(d / 130);
    X.add(K.RING, o.x, o.y, o.s, o.R * 2 * q, o.R * 2 * q, o.R * 2.6, 0, 0, G.t * 0.7, C.gold, 0.35 + near * 1.3, 8, o.k, 0, 0);
    for (let i = 0; i < 3; i++) { const a = G.t * 1.5 + i / 3 * TAU; X.add(K.STAR, o.x + Math.cos(a) * o.R * q, o.y + Math.sin(a) * o.R * q, o.s, 0.7, 0.7, 0.7, 0, 0, a, C.star, 0.6, 4, 0, 0, 0); }
  }

  // ───────── 5 巨：でかい ─────────
  const LUNGE = W.LUNGE = [1960, 2400, 2840];
  // くじらの鼻先までの距離。進んだ距離だけで決まるので、やり直しても同じになる
  W.lungeRel = s => {
    for (const q of LUNGE) if (s <= q && q - s < 75) return Math.min(135, (q - s) * 1.9 + 3);
    if (s > LUNGE[2]) return 3 - (s - LUNGE[2]) * 1.5;
    for (const q of LUNGE) if (s > q && s - q < 70) return U.lerp(3, 135, U.smooth(0, 60, s - q));
    return 135;
  };
  function kyo() {
    const meteor = (x, y, s, rad, k, vx, vy) => obj({
      t: 'solid', sh: 2, r: rad * 0.9, x, y, s, bx: x, by: y, bs: s, hot: k > 0,
      move: (o, G) => { const d = Math.max(0, o.bs - G.p.s); o.s = o.bs + k * d; o.x = o.bx + vx * d; o.y = o.by + vy * d; },
      draw: (o, G) => X.add(K.BOULDER, o.x, o.y, o.s, o.r / FIT, o.r / FIT, o.r / FIT, G.t * (0.6 + o.k), G.t * 0.8, o.k * 6, k ? C.lava : C.aster, k ? 0.75 : 0, 11, o.k, 0, k ? 3 : 1)
    });
    const nearM = (s, a, gap, rad, k, v) => { const p = at(s), d = gap + rad * 0.9; meteor(p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d, s, rad, k, Math.cos(a + 1.6) * v, Math.sin(a + 1.6) * v); };
    const toward = p => Math.atan2(-p[1], -p[0]);
    pt(0, 0, 0); pt(140, 0, -1);
    // 前半：腹の下を、尾から頭へ
    sec(200, 1400, 48, { ax: 7, ay: 4.4, cy: -0.5 }, (i, s) => {
      const p = at(s);
      if (i % 8 === 6) { gem(p[0], p[1], s, 2.5, { core: true }); return; }
      nearM(s, toward(p) + r.range(-0.5, 0.5), 1.75, r.range(2.2, 3.4), 0, 0);
      if (i % 2) nearM(s + r.range(-10, 10), toward(p) + r.range(1.8, 3), r.range(4, 7), r.range(1.6, 2.6), 0, 0);
      if (i % 5 === 3) spin(s + 24, r() * Math.PI, r.sign(), 1.9, 1.7, 24, 0.014 * r.sign(), C.steel);
    });
    pt(1500, 0, 0);
    // 中盤：正面。隕石をかすめてため、突っこんでくる口へ放つ
    LUNGE.forEach((q, n) => {
      sec(q - 340 + (n ? 40 : 0), q - 110, 38, { ax: 7, ay: 4.6 }, (i, s) => {
        const p = at(s);
        nearM(s, toward(p) + r.range(-0.7, 0.7), 1.7, r.range(1.7, 2.6), 0.9, 0.05 * r.sign());
        nearM(s + 9, r() * TAU, r.range(4, 6.5), r.range(1.4, 2.2), 0.9, 0.07 * r.sign());
        if (n) nearM(s + 18, toward(p) + Math.PI * 0.5 * r.sign(), 2.4, 1.6, 1.3, 0.04 * r.sign());
      });
      pt(q, 0, 0);
    });
    pt(3000, 0, 0);
    // 後半：体内。鼓動に合わせて壁がせまる
    sec(3060, 3500, 42, { ax: 5.5, ay: 3.6 }, (i, s) => {
      const p = at(s), a = i % 2 ? Math.PI / 2 : 0, sd = (-Math.sin(a) * -p[0] + Math.cos(a) * -p[1]) >= 0 ? 1 : -1;
      near(s, a + r.range(-0.3, 0.3), sd, 1.8, 2.6, 34, 0, 'flesh');
      if (i % 4 === 3) { const q = at(s + 21); gem(q[0], q[1], s + 21, 1.7); }
    });
    pt(3580, 0, 0);
    sec(3640, 4090, 40, { ax: 6, ay: 4 }, (i, s) => {
      const p = at(s), a = r() * Math.PI, sd = (-Math.sin(a) * -p[0] + Math.cos(a) * -p[1]) >= 0 ? 1 : -1;
      if (i % 2) spin(s, a, sd, 1.65, 2, 32, 0.018 * r.sign(), C.bone); else near(s, a, sd, 1.6, 2.7, 34, 0, 'flesh');
      near(s + 8, a + 1.4, r.sign(), r.range(4.6, 6.4), 2, 30, 0, 'flesh');
      if (i % 4 === 1) { const q = at(s + 20); gem(q[0], q[1], s + 20, 1.7); }
    });
    pt(4180, 0, 0); pt(4460, 0, 0);
    run();
    LUNGE.forEach(q => obj({
      t: 'break', core: true, lunge: true, sh: 0, x: 0, y: 0, s: q, bs: q, hx: 15, hy: 10, hz: 1.2, r: 4.2,
      move: (o, G) => { const d = o.bs - G.p.s; o.s = d > 0 && d < 75 ? G.p.s + W.lungeRel(G.p.s) - 3 : o.bs; },
      draw: (o, G) => { if (o.bs - G.p.s < 75) drawGem(o, G); }
    }));
    obj({ t: 'heart', sh: 2, r: 8.5, x: 0, y: 0, s: 4330, draw: drawHeart });
    stars(170, 1440, 16); stars(1600, 1850, 13); stars(2090, 2290, 13); stars(2530, 2730, 13); stars(3050, 3560, 14); stars(3640, 4130, 14);
    hint(1520, 190, 'lunge'); hint(LUNGE[0] - 110, 110, 'lunge');
    LUNGE.forEach(q => ev(q - 80, 'lunge'));
    cp(0); cp(720); cp(1520); cp(2065); cp(2505); cp(3010); cp(3590); cp(4140); ev(1460, 'roar'); ev(2850, 'swallow'); ev(4210, 'finale');
    for (let i = 0; i < 260; i++) {
      const a = r() * TAU, d = r.range(26, 150), w = r.range(3, 15);
      vis(K.ROCK, Math.cos(a) * d, Math.sin(a) * d * 0.78, r.range(60, 2950), w, w, w, r() * TAU, r() * TAU, 0, C.aster, 0, 11);
    }
    for (let s = 2990, n = 0; s < 4400; s += 34, n++) {
      vis(K.RIB, 0, 0, s, 18.5, 14.5, 20, 0, 0, (n % 2) * Math.PI + r.range(-0.2, 0.2), C.bone, 0, 0);
      for (let k = 0; k < 5; k++) { const a = r() * TAU, w = r.range(14, 26); vis(K.ROCK, Math.cos(a) * (19 + w * 0.42), Math.sin(a) * (15 + w * 0.42), s + r.range(-15, 15), w, w, w * 1.5, 0, 0, a, C.flesh, 0, 0); }
    }
  }
  function drawHeart(o, G) {
    const b = 1 + 0.16 * G.pulse, q = o.r * b, fl = o.flash || 0;
    X.add(K.BALL, 0, 0, o.s, q * 1.5, q * 1.5, q * 1.5, 0, 0, 0, C.core, 0.8 + 1.6 * G.pulse, 2, 0, fl, 0);
    for (let i = 0; i < 26; i++) {
      const y = 1 - (i + 0.5) / 13, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + G.t * 0.25, R = q * 0.92;
      const dx = Math.cos(a) * rr, dy = y, dz = Math.sin(a) * rr;
      // 結晶の軸(+y)を外向きに倒す
      X.add(K.CRYSTAL, dx * R, dy * R, o.s - dz * R, q * 0.34, q * (0.8 + 0.3 * Math.sin(i * 7)), q * 0.34, Math.atan2(dz, Math.hypot(dx, dy) || 1e-6), 0, Math.atan2(-dx, dy), i % 3 ? C.core : C.gem, 0.5 + G.pulse, 2, i * 0.13, fl, 0);
    }
  }

  // ───────── 読み込み ─────────
  function run() { pts.sort((a, b) => a[0] - b[0]); for (const [fn, i, s] of jobs) fn(i, s); jobs = []; }
  const BUILD = [kasume, ochiru, yami, haku, kyo];
  const build = i => {
    L = { o: [], cps: [], evs: [], hints: [], sheets: [], vis: Array.from({ length: X.NK }, () => []), stars: 0, notes: 0, land: 0, gems: 0 };
    r = U.rng(4000 + i * 131); pts = []; jobs = []; sgn = 1;
    BUILD[i]();
    // 前に取った分。配置を変えて数が合わなくなったら、数えなおす
    const fit = (k, n) => { let q = U.save[k][i] || ''; if (q.length !== n) q = '0'.repeat(n); U.save[k][i] = q; return q; }, a = fit('land', L.land), b = fit('ring', L.gems);
    for (const o of L.o) if (o.n !== undefined) o.old = (o.t === 'break' ? b : a)[o.n] === '1';
  };
  W.count = () => { for (let i = 0; i < 5; i++) build(i); };                // 起動のときに、面ごとの星と宝石の数を調べておく
  W.load = i => {
    const st = GK.STAGES[i]; build(i);
    L.o.sort((a, b) => a.s - b.s);
    W.stage = i; W.objs = L.o; W.ss = Float32Array.from(L.o, o => o.s); W.cps = L.cps; W.evs = L.evs; W.hints = L.hints;
    W.sheets = L.sheets.sort((a, b) => b.s - a.s); W.starTotal = L.stars; W.noteTotal = L.notes; W.gemTotal = L.gems; W.len = st.length;
    X.setStatic(L.vis);
  };
  // タイトル：300m ごとに同じ景色がくり返すので、いつまでも飛んでいられる
  W.title = () => {
    L = { o: [], cps: [{ s: 0, score: 0 }], evs: [], hints: [], sheets: [], vis: Array.from({ length: X.NK }, () => []), stars: 0, notes: 0 };
    r = U.rng(77); const one = [];
    for (let s = 0; s < 300; s += 15) for (const d of [-1, 1]) {
      const h = r.range(18, 44), w = r.range(9, 17); one.push([d * (17 + w * 0.5 + r.range(0, 12)), h / 2 - 8, s + r.range(-5, 5), w, h, r() * TAU, C.far, r()]);   // 遠くで跳ぶくじらが見える高さに抑える
      if (r() < 0.6) { const h2 = r.range(70, 160), w2 = r.range(20, 40); one.push([d * r.range(56, 130), h2 / 2 - 10, s, w2, h2, r() * TAU, C.farther, r()]); }
    }
    one.push([0, 38, 150, 8, 100, 1, C.far, 0.4, 1.5]);                     // 岩の門
    for (const d of [-1, 1]) one.push([d * 36, 16, 150, 18, 62, 2, C.far, 0.3 + d * 0.1]);
    for (let k = -2; k < 5; k++) for (const q of one) vis(K.SPIRE, q[0], q[1], q[2] + k * 300, q[3], q[4], q[3], 0, q[5], q[8] || 0, q[6], 0, 0, q[7]);
    W.stage = 0; W.objs = []; W.ss = new Float32Array(0); W.cps = L.cps; W.evs = []; W.hints = []; W.sheets = []; W.starTotal = 0; W.noteTotal = 0; W.len = 1e9;
    X.setStatic(L.vis);
  };
  W.empty = () => { W.objs = []; W.ss = new Float32Array(0); W.evs = []; W.hints = []; W.sheets = []; W.len = 1e9; X.setStatic([]); };
  // やり直し地点より先を元に戻す
  W.rewind = s => {
    for (const o of W.objs) if ((o.bs || o.s) >= s - 1) { o.dead = false; o.done = false; o.minD = 99; if (o.ox !== undefined) { o.x = o.ox; o.y = o.oy; } }
    for (const e of W.evs) if (e.s >= s) e.done = false;
  };
  W.range = (a, b) => {
    const lo = v => { let l = 0, h = W.ss.length; while (l < h) { const m = (l + h) >> 1; if (W.ss[m] < v) l = m + 1; else h = m; } return l; };
    return [lo(a), lo(b)];
  };
})();
