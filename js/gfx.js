'use strict';
/* ギリギリコメット : WebGL2 描画エンジン（外部ライブラリなし） */
(function () {
  const U = GK.U, SH = GK.SH;
  const X = GK.X = {
    K: { BOX: 0, SPIRE: 1, ROCK: 2, CRYSTAL: 3, BALL: 4, RING: 5, STAR: 6, SHARD: 7, RIB: 8, HEX: 9, POST: 10, BOULDER: 11, PICKUP: 12 },   // POST・BOULDER は当たる物用。凸凹を小さくして、判定と形をそろえてある
    NK: 13,
    q: 1, view: 600, back: 40, W: 0, H: 0,
    missing: [], frames: 0        // 表示できなかった絵の記録（F2 のパネルに出す）
  };
  const MUST = ['sky', 'solid', 'down', 'up', 'post'];   // これが無いと遊べない。ほかは失敗しても飛ばして続ける
  const NK = X.NK, ST = U.STRIDE, BYTES = ST * 4;
  let gl, cv, hdr = false, cur = null, VP = new Float32Array(16), lastE = null;
  const progs = {}, meshes = [], dyn = [], stat = [];
  let vaoEmpty, vaoQuad, vaoWater, waterN = 0, vaoPart, bufPart, vaoRib, bufRib, whale = null;
  let rt = null;
  X.parts = { a: new Float32Array(3600 * 14), n: 0, cap: 3600 };
  X.ribbons = [];

  // ───────── シェーダー ─────────
  function compile(type, src, name) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src.replace(/\/\/.*$/gm, '')); gl.compileShader(s);   // 日本語のコメントは渡さない（行番号は保たれる）
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(s) || '', m = /\d+:(\d+)/.exec(log), ln = m ? +m[1] : 0, L = src.split('\n');
      throw new Error('shader ' + name + '\n' + log + '\n> ' + L.slice(Math.max(0, ln - 2), ln + 1).join('\n> '));
    }
    return s;
  }
  function build(name) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, SH[name][0], name + '.vs'));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, SH[name][1], name + '.fs'));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link ' + name + '\n' + gl.getProgramInfoLog(p));
    return { p, L: new Map() };
  }
  const use = n => { cur = progs[n]; gl.useProgram(cur.p); };
  const loc = n => { let l = cur.L.get(n); if (l === undefined) { l = gl.getUniformLocation(cur.p, n); cur.L.set(n, l); } return l; };
  const i1 = (n, v) => { const l = loc(n); if (l !== null) gl.uniform1i(l, v); };
  const f1 = (n, v) => { const l = loc(n); if (l !== null) gl.uniform1f(l, v); };
  const f2 = (n, a, b) => { const l = loc(n); if (l !== null) gl.uniform2f(l, a, b); };
  const f3 = (n, v) => { const l = loc(n); if (l !== null) gl.uniform3f(l, v[0], v[1], v[2]); };
  const f4 = (n, a, b, c, d) => { const l = loc(n); if (l !== null) gl.uniform4f(l, a, b, c, d); };
  const m4 = (n, v) => { const l = loc(n); if (l !== null) gl.uniformMatrix4fv(l, false, v); };

  // ───────── メッシュ ─────────
  // 原点から見て外向きの法線を付けるので、頂点の並び順を気にしなくてよい
  function tri(o, a, b, c, n) {
    if (!n) {
      n = U.norm(U.cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
      if (n[0] * (a[0] + b[0] + c[0]) + n[1] * (a[1] + b[1] + c[1]) + n[2] * (a[2] + b[2] + c[2]) < 0) n = [-n[0], -n[1], -n[2]];
    }
    o.push(a[0], a[1], a[2], n[0], n[1], n[2], b[0], b[1], b[2], n[0], n[1], n[2], c[0], c[1], c[2], n[0], n[1], n[2]);
  }
  const quad = (o, a, b, c, d, n) => { tri(o, a, b, c, n); tri(o, a, c, d, n); };
  function mBox() {
    const o = [], h = 0.5;
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      const n = [0, 0, 0]; n[ax] = sg;
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      const pt = (a, b) => { const p = [0, 0, 0]; p[ax] = sg * h; p[u] = a * h; p[v] = b * h; return p; };
      quad(o, pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), n);
    }
    return o;
  }
  function mPrism(sides, levels, jit, taper, seed) {
    const o = [], r = U.rng(seed), rings = [];
    for (let i = 0; i <= levels; i++) {
      const t = i / levels, ring = [], y = t - 0.5 + (i > 0 && i < levels ? r.range(-0.03, 0.03) : 0);
      for (let j = 0; j < sides; j++) {
        const a = (j + (jit ? r.range(-0.18, 0.18) : 0)) / sides * U.TAU;
        const rad = 0.5 * (1 - taper * t) * (1 - jit * r());
        ring.push([Math.cos(a) * rad, y, Math.sin(a) * rad]);
      }
      rings.push(ring);
    }
    for (let i = 0; i < levels; i++) for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides, a = rings[i][j], b = rings[i][k], c = rings[i + 1][k], d = rings[i + 1][j];
      tri(o, a, b, c); tri(o, a, c, d);
    }
    for (let j = 1; j < sides - 1; j++) {
      tri(o, rings[levels][0], rings[levels][j], rings[levels][j + 1], [0, 1, 0]);
      tri(o, rings[0][0], rings[0][j], rings[0][j + 1], [0, -1, 0]);
    }
    return o;
  }
  function icoTris(n) {
    const t = (1 + Math.sqrt(5)) / 2;
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(U.norm);
    let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
      .map(a => a.map(i => v[i]));
    const mid = (a, b) => U.norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
    for (let i = 0; i < n; i++) {
      const g = [];
      for (const [a, b, c] of f) { const p = mid(a, b), q = mid(b, c), r = mid(c, a); g.push([a, p, r], [p, b, q], [r, q, c], [p, q, r]); }
      f = g;
    }
    return f;
  }
  function mBall() {
    const o = [];
    for (const f of icoTris(3)) for (const p of f) o.push(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5, p[0], p[1], p[2]);
    return o;
  }
  function mRock(j) {
    const o = [], jit = p => {
      const h = Math.sin(p[0] * 12.9 + p[1] * 78.2 + p[2] * 37.7) * 43758.5, k = 0.5 * (1 - j + j * (h - Math.floor(h)));
      return [p[0] * k, p[1] * k, p[2] * k];
    };
    for (const f of icoTris(1)) tri(o, jit(f[0]), jit(f[1]), jit(f[2]));
    return o;
  }
  // 小さくても縁が残るよう、表裏に面を取り、中央を一段盛り上げる。
  function mPickup() {
    const o = [];
    const pt = (i, k, z) => {
      const a = i * Math.PI / 5, r = (i % 2 ? .264 : .535) * k;
      return [Math.sin(a) * r, Math.cos(a) * r, z];
    };
    for (let i = 0; i < 10; i++) {
      const j = i + 1;
      quad(o, pt(i, 1, -.07), pt(j, 1, -.07), pt(j, 1, .07), pt(i, 1, .07));
      for (const dir of [-1, 1]) {
        const a = pt(i, .83, dir * .124), b = pt(j, .83, dir * .124);
        quad(o, pt(i, 1, dir * .07), pt(j, 1, dir * .07), b, a);
        tri(o, a, b, [0, 0, dir * .206]);
      }
    }
    return o;
  }
  function mCrystal() {
    const o = [], n = 10;
    const cut = (y, r, offset = 0) => Array.from({length: n}, (_, i) => {
      const a = (i + offset) / n * U.TAU;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
    const crown = cut(.315, .29, .5), edge = cut(.10, .466), lower = cut(.045, .466);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(o, crown[i], crown[j], [0, .5, 0]);
      quad(o, crown[i], crown[j], edge[j], edge[i]);
      quad(o, edge[i], edge[j], lower[j], lower[i]);
      tri(o, lower[i], lower[j], [0, -.5, 0]);
    }
    return o;
  }
  // 格子状の曲面（法線は差分で求める）
  function mGrid(fn, nu, nv, center) {
    const o = [], P = (i, j) => fn(i / nu, j / nv), e = 1e-3;
    const Nn = (i, j) => {
      const u = i / nu, v = j / nv, p = fn(u, v), a = fn(Math.min(1, u + e), v), a0 = fn(Math.max(0, u - e), v), b = fn(u, v + e), b0 = fn(u, v - e);
      let n = U.cross([a[0] - a0[0], a[1] - a0[1], a[2] - a0[2]], [b[0] - b0[0], b[1] - b0[1], b[2] - b0[2]]);
      const c = center ? center(u, v) : [0, 0, 0], d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
      if (Math.hypot(n[0], n[1], n[2]) < 1e-12) n = d;
      n = U.norm(n);
      return U.dot(n, d) < 0 ? [-n[0], -n[1], -n[2]] : n;
    };
    const vs = [];
    for (let i = 0; i <= nu; i++) { vs.push([]); for (let j = 0; j <= nv; j++) vs[i].push([P(i, j), Nn(i, j)]); }
    const put = q => o.push(q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2]);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = vs[i][j], b = vs[i + 1][j], c = vs[i + 1][j + 1], d = vs[i][j + 1];
      put(a); put(b); put(c); put(a); put(c); put(d);
    }
    return o;
  }
  const mTorus = (R, r, nu, nv) => mGrid((u, v) => {
    const a = u * U.TAU, b = v * U.TAU, q = R + Math.cos(b) * r;
    return [Math.cos(a) * q, Math.sin(a) * q, Math.sin(b) * r];
  }, nu, nv, u => [Math.cos(u * U.TAU) * R, Math.sin(u * U.TAU) * R, 0]);
  const mRib = () => mGrid((u, v) => {
    const a = -0.75 + u * (Math.PI + 1.5), b = v * U.TAU, r = 0.085 * (0.25 + 0.75 * Math.sin(U.clamp(u, 0.02, 0.98) * Math.PI)), q = 1 + Math.cos(b) * r;
    return [Math.cos(a) * q, Math.sin(a) * q, Math.sin(b) * r * 1.5];
  }, 30, 6, u => { const a = -0.75 + u * (Math.PI + 1.5); return [Math.cos(a), Math.sin(a), 0]; });
  // 自機と星：黒く塗っても分かる形（#241）
  const mStar = () => mGrid((u, v) => {
    const th = u * Math.PI, ph = v * U.TAU, s = Math.sin(th), k = 0.5 * U.lerp(0.8, 0.70 + 0.31 * Math.cos(5 * (ph - Math.PI / 2)), s);
    return [Math.cos(ph) * s * k, Math.sin(ph) * s * k, Math.cos(th) * 0.24];
  }, 14, 50);
  function mShard() {
    const o = [], a = [0, 0.5, 0], b = [-0.36, -0.42, 0.08], c = [0.4, -0.3, -0.06], d = [0.02, -0.06, 0.2];
    tri(o, a, b, c, [0, 0, -1]); tri(o, a, b, d); tri(o, b, c, d); tri(o, c, a, d);
    return o;
  }
  // くじら：長さ100、いちばん太い所で半径11
  const PROF = [[0, 0], [0.012, 0.3], [0.04, 0.55], [0.09, 0.76], [0.16, 0.91], [0.27, 1], [0.4, 0.95], [0.54, 0.75], [0.68, 0.49], [0.8, 0.28], [0.9, 0.15], [1, 0.06]];
  const prof = u => {
    let i = 0; while (i < PROF.length - 2 && u > PROF[i + 1][0]) i++;
    const t = U.sat((u - PROF[i][0]) / (PROF[i + 1][0] - PROF[i][0]));
    return U.lerp(PROF[i][1], PROF[i + 1][1], t);
  };
  const profS = u => (prof(Math.max(0, u - 0.012)) + prof(u) * 2 + prof(Math.min(1, u + 0.012))) / 4 * (u < 0.004 ? 0 : 1);
  X.whaleRadius = z => 11 * profS(U.sat(z / 100));
  function mWhale() {
    const o = [], NU = 80, NV = 30, vs = [];
    for (let i = 0; i <= NU; i++) {
      const u = Math.pow(i / NU, 1.25), r = 11 * profS(u), dr = 11 * (profS(Math.min(1, u + 0.01)) - profS(Math.max(0, u - 0.01))) / 2; vs.push([]);
      for (let j = 0; j <= NV; j++) {
        const a = j / NV * U.TAU, c = Math.cos(a), s = Math.sin(a);
        vs[i].push([[c * r * 1.05, s * r * 0.92, u * 100], U.norm([c, s, -dr])]);
      }
    }
    const put = q => o.push(q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2]);
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = vs[i][j], b = vs[i + 1][j], c = vs[i + 1][j + 1], d = vs[i][j + 1];
      put(a); put(b); put(c); put(a); put(c); put(d);
    }
    // ひれ：断面が菱形の板をつなぐ
    const loft = secs => {
      for (let i = 0; i < secs.length - 1; i++) {
        const A = secs[i], B = secs[i + 1], cen = [0, 0, 0];
        for (const p of A) for (let k = 0; k < 3; k++) cen[k] += p[k] / 4;
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4, a = A[j], b = A[k], c = B[k], d = B[j];
          let n = U.norm(U.cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]));
          const m = [(a[0] + b[0]) / 2 - cen[0], (a[1] + b[1]) / 2 - cen[1], (a[2] + b[2]) / 2 - cen[2]];
          if (U.dot(n, m) < 0) n = [-n[0], -n[1], -n[2]];
          quad(o, a, b, c, d, n);
        }
      }
    };
    const N = 10;
    for (const sd of [-1, 1]) {
      const fl = [], pe = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        let x = sd * (0.6 + 18 * t), y = 1.6 * Math.sin(t * 1.7), l = 92.5 + 3 * t + 8 * t * t, c = 8 * Math.pow(1 - t, 0.65) + 0.2, h = 0.6 * (1 - t) + 0.08;
        fl.push([[x, y, l], [x, y + h, l + c * 0.35], [x, y, l + c], [x, y - h, l + c * 0.35]]);
        x = sd * (7.5 + 17 * t); y = -5 - 7.5 * t + 2 * t * t; l = 23 + 13 * t + 5 * t * t; c = 9.5 * Math.pow(1 - t, 0.55) + 0.5; h = 0.85 * (1 - t) + 0.1;
        pe.push([[x, y, l], [x, y + h, l + c * 0.35], [x, y, l + c], [x, y - h, l + c * 0.35]]);
      }
      loft(fl); loft(pe);
    }
    const df = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6, y = 5 + 5.4 * t, l = 60 + 6 * t, c = 8.5 * (1 - t) + 0.3, h = 0.55 * (1 - t) + 0.06; df.push([[0, y, l], [h, y, l + c * 0.4], [0, y, l + c], [-h, y, l + c * 0.4]]); }
    loft(df);
    return o;
  }
  function upload(data, inst) {
    const vao = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    if (inst) for (let i = 2; i < 7; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    return { vao, n: data.length / 6 };
  }
  const setInst = (buf, off) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < 5; i++) gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, BYTES, off + i * 16); };

  // ───────── 初期化 ─────────
  // 天体の地図は表示した時だけ取得する。小さな惑星には縮小したテクスチャを使う。
  const worlds = ['mars', 'earth_daymap', 'mercury', 'jupiter', 'neptune'];
  const maps = new Map();
  X.mapReady = name => !!maps.get(name);
  const bindMap = (name, unit, sampler) => {
    if (!maps.has(name)) {
      maps.set(name, null);
      const script = document.createElement('script');
      script.src = 'art/' + name + '.js';
      script.onload = () => script.remove();
      script.onerror = () => { X.missing.push(script.src); script.remove(); };
      document.head.appendChild(script);
    }
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, maps.get(name));
    i1(sampler, unit); gl.activeTexture(gl.TEXTURE0);
    return X.mapReady(name);
  };
  X.map = (name, url) => {
    const img = new Image();
    img.onload = () => {
      const src = document.createElement('canvas');
      src.width = name === 'stars_milky_way' ? 2048 : name === 'earth_daymap' || name === 'earth_clouds' ? 1024 : 512;
      src.height = src.width / 2;
      src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
      const m = gl.createTexture(), target = gl.TEXTURE_2D;
      gl.bindTexture(target, m);
      gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(target);
      maps.set(name, m);
    };
    img.onerror = () => X.missing.push('地図 ' + name);
    img.src = url;
  };
  X.init = canvas => {
    cv = canvas;
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return false;
    X.gl = gl;
    hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    for (const n of Object.keys(SH)) {
      try { progs[n] = build(n); }
      catch (e) { if (MUST.includes(n)) throw e; X.missing.push(e.message); if (window.console) console.error(e); }
    }
    X.canStar = !!progs.star;
    [mBox(), mPrism(7, 5, 0.3, 0.22, 7), mRock(0.26), mCrystal(), mBall(), mTorus(0.5, 0.03, 60, 8), mStar(), mShard(), mRib(), mPrism(6, 1, 0, 0, 1), mPrism(10, 6, 0.09, 0, 7), mRock(0.09), mPickup()]
      .forEach((d, i) => {
        meshes[i] = upload(d, true);
        dyn[i] = { a: new Float32Array(ST * 64), n: 0, buf: gl.createBuffer() };
        stat[i] = { buf: gl.createBuffer(), n: 0, ss: new Float32Array(0), half: 0 };
      });
    whale = upload(mWhale(), false);
    vaoEmpty = gl.createVertexArray();
    // 板ポリゴン
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    vaoQuad = gl.createVertexArray(); gl.bindVertexArray(vaoQuad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // 粒
    vaoPart = gl.createVertexArray(); gl.bindVertexArray(vaoPart);
    gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    bufPart = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufPart);
    gl.bufferData(gl.ARRAY_BUFFER, X.parts.a.byteLength, gl.DYNAMIC_DRAW);
    [[1, 4, 0], [2, 4, 16], [3, 4, 32], [4, 2, 48]].forEach(([l, n, of]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 56, of); gl.vertexAttribDivisor(l, 1); });
    // しっぽ
    vaoRib = gl.createVertexArray(); gl.bindVertexArray(vaoRib);
    bufRib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufRib);
    [[0, 3, 0], [1, 4, 12], [2, 1, 28]].forEach(([l, n, of]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, of); });
    // 水面
    const w = [-1500, 900, 1500, 900, -1500, 300, 1500, 300];
    for (let i = 0; i <= 80; i++) { const z = 70 - 900 * Math.pow(i / 80, 1.5); w.push(-1500, z, 1500, z); }
    waterN = w.length / 2;
    vaoWater = gl.createVertexArray(); gl.bindVertexArray(vaoWater);
    const wb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, wb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(w), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (GK.fatal) GK.fatal('グラフィックの接続が切れました。ページを再読み込みしてください。'); });
    return true;
  };

  // ───────── 描画先 ─────────
  function target(w, h) {
    const t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  function freeRt() {
    if (!rt) return;
    for (const q of [rt.scene, rt.ray].concat(rt.bl)) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); }
    if (rt.ms) { gl.deleteFramebuffer(rt.ms.f); gl.deleteRenderbuffer(rt.ms.c); }
    gl.deleteRenderbuffer(rt.depth);
    rt = null;
  }
  function allocRt(w, h) {
    freeRt();
    const okFb = () => gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    let scene = target(w, h);
    if (hdr && !okFb()) { hdr = false; gl.deleteTexture(scene.t); gl.deleteFramebuffer(scene.f); scene = target(w, h); }
    let ms = null, depth = gl.createRenderbuffer();
    const fmt = hdr ? gl.RGBA16F : gl.RGBA8;
    let samples = 0;
    if (X.msaa !== false) {
      const s = gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES);
      samples = s && s.length ? Math.min(4, s[0]) : 0;
    }
    if (samples > 1) {
      const f = gl.createFramebuffer(), c = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      if (okFb()) ms = { f, c };
      else { gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(depth); depth = gl.createRenderbuffer(); }
    }
    if (!ms) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    const bl = []; let bw = w, bh = h;
    for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); bl.push(target(bw, bh)); }
    const ray = target(Math.max(2, w >> 2), Math.max(2, h >> 2));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    rt = { w, h, scene, ms, depth, bl, ray };
  }
  X.resize = () => {
    const cw = Math.max(2, cv.clientWidth || innerWidth), ch = Math.max(2, cv.clientHeight || innerHeight);
    let k = Math.min(devicePixelRatio || 1, 2);
    const cap = 3.0e6; k = Math.min(k, Math.sqrt(cap / (cw * ch))) * X.q;
    const w = Math.max(16, Math.round(cw * k)), h = Math.max(16, Math.round(ch * k));
    X.W = cw; X.H = ch;
    if (!rt || rt.w !== w || rt.h !== h || X.dirty) { X.dirty = false; cv.width = w; cv.height = h; allocRt(w, h); }
  };
  // 60fps を守るため、重いときは解像度を下げる（#005）
  let slow = 0, stable = 0;
  X.adapt = ms => {
    if (ms > 200 || ms <= 0) return;
    slow = ms > 21.5 ? slow + 1 : Math.max(0, slow - 1.5);
    // 上げ下げを繰り返さないよう、戻すときだけ約6秒の余裕を見る。
    stable = X.q < 1 && ms < 18.5 ? stable + ms : Math.max(0, stable - 250);
    if (slow > 50 && X.q > .5) X.q = Math.max(.5, X.q * .85);
    else if (stable > 6000) X.q = Math.min(1, X.q + .15);
    else return;
    X.msaa = X.q >= .75;
    X.dirty = true; slow = -60; stable = 0;
  };

  // ───────── 登録 ─────────
  X.clearDyn = () => { for (const d of dyn) d.n = 0; };
  X.add = (k, x, y, s, sx, sy, sz, rx, ry, rz, c, e, pat, seed, flash, ext) => {
    const d = dyn[k];
    if ((d.n + 1) * ST > d.a.length) { const b = new Float32Array(d.a.length * 2); b.set(d.a); d.a = b; }
    U.put(d.a, d.n * ST, x, y, s, sx, sy, sz, rx, ry, rz, c[0], c[1], c[2], e || 0, pat || 0, seed || 0, flash || 0, ext || 0);
    d.n++;
  };
  // lists[k] = [{s, a:[20個]}]：動かない景色は最初に GPU へ送っておく
  X.setStatic = lists => {
    for (let k = 0; k < NK; k++) {
      const L = (lists[k] || []).slice().sort((a, b) => a.s - b.s), S = stat[k];
      const f = new Float32Array(L.length * ST); S.ss = new Float32Array(L.length); S.half = 0;
      L.forEach((q, i) => { f.set(q.a, i * ST); S.ss[i] = q.s; S.half = Math.max(S.half, Math.hypot(q.a[8], q.a[9], q.a[10]) * 0.6); });
      S.n = L.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, S.buf); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    }
  };
  const lower = (a, v) => { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (a[m] < v) l = m + 1; else h = m; } return l; };

  const glyphs = {};
  X.glyph = ch => {
    if (glyphs[ch]) return glyphs[ch];
    const S = 280, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 236px "Hiragino Mincho ProN","Hiragino Mincho Pro","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP","MS PMincho",serif';
    g.fillText(ch, S / 2, S / 2 + 6);
    const d = g.getImageData(0, 0, S, S).data, pts = [];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (d[(y * S + x) * 4 + 3] > 110) pts.push(x, y);
    const n = pts.length ? 7000 : 0, f = new Float32Array(n * 7);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Math.random() * pts.length / 2) * 2;
      f[i * 7] = (pts[k] + Math.random()) / S - 0.5; f[i * 7 + 1] = 0.5 - (pts[k + 1] + Math.random()) / S; f[i * 7 + 2] = U.R(-0.025, 0.025);
      for (let j = 3; j < 7; j++) f[i * 7 + j] = Math.random();
    }
    const vao = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
    return (glyphs[ch] = { vao, n });
  };

  // くじらの体の上の点（シェーダーと同じ式）。戻り値は [x, y, 自機からの z]
  X.whalePoint = (w, ox, oy, zl, s0) => {
    const k = w.scale, u = zl * 0.01, A = w.amp * u * u * k, cr = Math.cos(w.roll || 0), sr = Math.sin(w.roll || 0);
    const ax = (ox * cr - oy * sr) * k, ay = (ox * sr + oy * cr) * k;
    return [ax * w.dir + A * 0.35 * Math.sin(u * 3 - w.phase * 0.6) + w.x, ay + A * Math.sin(u * 5 - w.phase) + w.y, zl * k * w.dir - (w.s - s0)];
  };
  // 画面上の位置（文字を出す場所に使う）
  X.project = (x, y, z) => {
    if (!lastE) return null;
    const d = Math.max(0, -z), a = x + lastE.bend[0] * d * d, b = y + lastE.bend[1] * d * d;
    const w = VP[3] * a + VP[7] * b + VP[11] * z + VP[15];
    if (w < 0.1) return null;
    return [((VP[0] * a + VP[4] * b + VP[8] * z + VP[12]) / w * 0.5 + 0.5) * X.W, (0.5 - (VP[1] * a + VP[5] * b + VP[9] * z + VP[13]) / w * 0.5) * X.H];
  };

  // ───────── 1フレームの描画 ─────────
  X.render = E => {
    if (!rt || gl.isContextLost()) return;
    lastE = E;
    const W = rt.w, H = rt.h, asp = W / H, env = E.env;
    const tanY = Math.tan(E.fov * Math.PI / 360) * Math.max(1, 1.15 / asp), fovy = 2 * Math.atan(tanY);
    const C = U.camera(E.eye, E.target, E.roll);
    VP = U.mul4(U.perspective(fovy, asp, 0.35, 1700), C.V);
    const common = () => {
      m4('uVP', VP); f2('uBend', E.bend[0], E.bend[1]); f1('uTime', E.time); f1('uS0', E.s0); f3('uEye', E.eye);
      f3('uSun', env.sun); f3('uSunC', env.sunC); f3('uSkyC', env.skyC); f3('uGndC', env.gndC); f3('uFog', env.fog); f3('uFogSun', env.fogSun);
      f1('uFogD', env.fogD); f3('uRim', env.rim); f3('uEdge', env.edge); f3('uUp', E.up); f1('uBeat', E.beat); f1('uMirror', 0);
      f4('uComet', E.comet[0], E.comet[1], E.comet[2], E.cometI); f3('uCometC', E.cometC);
      f3('uCR', C.R); f3('uCU', C.U);
    };
    const skyU = () => { i1('uSky', E.sky); f1('uMix', E.mix); f1('uDawn', E.dawn); f1('uRun', E.run); f1('uCity', E.city); f3('uHue', E.hue); };

    for (const d of dyn) if (d.n) { gl.bindBuffer(gl.ARRAY_BUFFER, d.buf); gl.bufferData(gl.ARRAY_BUFFER, d.a.subarray(0, d.n * ST), gl.DYNAMIC_DRAW); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms ? rt.ms.f : rt.scene.f);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 空
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    if (!E.gallery || !progs.showcase) {
      use('sky'); common(); skyU();
      if (E.sky === 4) {
        f1('uNeptune', +bindMap('neptune', 4, 'tNeptune'));
        bindMap('stars_milky_way', 3, 'tGalaxy');
      }
      f3('uR', C.R); f3('uU', C.U); f3('uF', C.F); f2('uTan', tanY * asp, tanY);
      gl.bindVertexArray(vaoEmpty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 惑星は仕上げの後に重ねて、地図の色を保つ。
    const orbs = () => {
      if (!progs.planet || !E.orbs.length) return;
      use('planet'); gl.bindVertexArray(vaoQuad); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      f1('uChart', +(E.scene === 4));
      for (const q of E.orbs) {
        const k = q.r * 1.95;
        f1('uMapOn', +bindMap(worlds[q.type], 3, 'tMap'));
        if (q.type === 1) f1('uCloudOn', +bindMap('earth_clouds', 4, 'tCloud'));
        f4('uB', q.x / X.W * 2 - 1, 1 - q.y / X.H * 2, k / X.W * 2, k / X.H * 2); i1('uT', q.type); f4('uK', q.land, q.ring, q.moon ? 1 : 0, q.core ? 1 : 0); f4('uM', E.time + q.type * 7, E.beat, q.a, q.glow || 0); f3('uC', q.col);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.BLEND);
    };

    const solids = mirror => {
      use('solid'); common();
      f1('uRock', +(E.sky === 4 && bindMap('mercury', 5, 'tRock')));
      f1('uMirror', mirror ? 1 : 0); i1('uMode', E.mode); f1('uAura', E.aura); f4('uHit', E.hit[0], E.hit[1], E.hit[2], E.hit[3]); f1('uSlack', E.slack); f4('uMark', E.mark[0], E.mark[1], E.mark[2], E.mark[3]); f4('uNext', E.next[0], E.next[1], E.next[2], E.next[3]); f1('uNight', E.mix);
      for (let i = 0; i < 6; i++) {
        const p = E.pulses[i];
        if (p) { f4('uPulse[' + i + ']', p.x, p.y, E.s0 - p.s, p.r); f3('uPulseA[' + i + ']', [p.amp, p.tail, p.hue]); }
        else f4('uPulse[' + i + ']', 0, 0, 0, 0);
      }
      for (let k = 0; k < NK; k++) {
        const S = stat[k], d = dyn[k]; let lo = 0, cnt = 0;
        if (S.n) { lo = lower(S.ss, E.s0 - X.back - S.half); cnt = lower(S.ss, E.s0 + X.view + S.half) - lo; }
        if (cnt <= 0 && !d.n) continue;
        i1('uKind', k === 0 ? 0 : 1);
        gl.bindVertexArray(meshes[k].vao);
        if (cnt > 0) { setInst(S.buf, lo * BYTES); gl.drawArraysInstanced(gl.TRIANGLES, 0, meshes[k].n, cnt); }
        if (d.n) { setInst(d.buf, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, meshes[k].n, d.n); }
      }
    };
    // 本編では地形と同じ深度で描く。タイトルと結果の顔は専用の正投影。
    const star = (mirror, s = E.star) => {
      if (!s || (mirror && s.hero)) return;
      const model = s.model;
      use('star'); common(); gl.bindVertexArray(model.vao);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      if (s.hero && s === E.star) gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE); gl.frontFace(mirror ? gl.CW : gl.CCW);
      if (!mirror) gl.disable(gl.BLEND);
      f1('uMirror', +mirror); f3('uPos', s.pos); f3('uScale', s.scale); f3('uAngles', s.angles);
      f4('uTint', ...s.tint); f4('uHero', ...(s.hero || [0, 0, 0, 0]));
      f1('uStudio', +(E.scene === 2));
      f1('uLocked', s.locked ? 1 : 0); f1('uFlash', s.flash); f1('uPower', s.power); f3('uFlex', s.flex || [0, 0, 0]);
      let last = -1;
      for (const d of model.draws) {
        const n = model.nodes[d.part], m = model.materials[d.mat];
        if (!n.visible || (E.scene === 2 && n.ink)) continue;
        if (last !== d.part) {
          gl.uniform1fv(loc('uWeights[0]'), n.weights); gl.uniform4fv(loc('uRot'), n.rotation);
          f3('uMove', n.translation); f1('uRound', +n.round); last = d.part;
        }
        if (m.color[3] < 1) {
          gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        }
        f4('uBase', ...m.color); f4('uMat', m.unlit ? -1 : m.rough, m.metal, m.spec, m.coat);
        f3('uEmit', m.gain === 1 ? m.emit : m.emit.map(v => v * m.gain));
        gl.drawElements(gl.TRIANGLES, d.count, gl.UNSIGNED_SHORT, d.offset);
      }
      gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW);
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };
    const ribbons = mirror => {
      if (!X.ribbons.length || !progs.ribbon) return;
      use('ribbon'); common(); f1('uMirror', mirror ? 1 : 0); gl.bindVertexArray(vaoRib);
      for (const r of X.ribbons) {
        if (r.n < 2) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, bufRib); gl.bufferData(gl.ARRAY_BUFFER, r.a.subarray(0, r.n * 16), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, r.n * 2);
      }
    };

    // 水面：映り込みは上下反転でもう一度描く
    if (!E.gallery && E.water && progs.water) {
      use('water'); common(); skyU(); gl.bindVertexArray(vaoWater); gl.drawArrays(gl.TRIANGLE_STRIP, 0, waterN);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      solids(true); star(true);
      gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); ribbons(true);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.colorMask(false, false, false, false); gl.depthFunc(gl.ALWAYS);
      use('water'); common(); skyU(); gl.bindVertexArray(vaoWater); gl.drawArrays(gl.TRIANGLE_STRIP, 0, waterN);
      gl.colorMask(true, true, true, true);
    }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    if (!E.gallery) solids(false);

    if (!E.gallery && E.whales.length && progs.whale) {
      use('whale'); common(); bindMap('stars_milky_way', 3, 'tSky'); gl.bindVertexArray(whale.vao);
      for (const w of E.whales) {
        f4('uWPos', w.x, w.y, E.s0 - w.s, w.scale); i1('uWMode', w.mode); f1('uWRoll', w.roll || 0);
        if (w.mode === 0) f4('uWA', w.dir, w.amp, w.phase, 0); else f4('uWA', w.radius, w.angle, 0, 0);
        f3('uWCol', w.col); f1('uWGlow', w.glow); f1('uWHeart', w.heart); f1('uWFlash', w.flash || 0); f1('uWMouth', w.mouth || 0);
        gl.drawArrays(gl.TRIANGLES, 0, whale.n);
      }
    }

    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (E.sheets.length && progs.cloud) {
      use('cloud'); common(); gl.bindVertexArray(vaoQuad); f3('uCC', E.cloudC); f3('uCS', E.cloudS);
      for (const c of E.sheets) { f4('uCP', E.s0 - c.s, c.seed, c.a, c.th); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    }
    if (E.glyph && E.glyph.n && progs.glyph) {
      const g = E.glyph; use('glyph'); common(); f4('uGP', g.x, g.y, E.s0 - g.s, g.size); f1('uGT', g.t); f1('uGA', g.a); f1('uPix', H * 0.5 / tanY); f3('uGC', g.col);
      gl.bindVertexArray(g.vao); gl.drawArrays(gl.POINTS, 0, g.n);
    }
    ribbons(false);
    if (X.parts.n && progs.part) {
      use('part'); common(); gl.bindVertexArray(vaoPart); gl.bindBuffer(gl.ARRAY_BUFFER, bufPart);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, X.parts.a.subarray(0, X.parts.n * 14));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, X.parts.n);
    }
    if (E.hero && progs.showcase) {
      gl.disable(gl.DEPTH_TEST);
      use('showcase'); gl.bindVertexArray(vaoEmpty);
      if (E.scene !== 3) bindMap('stars_milky_way', 3, 'tSky');
      if (E.scene === 1) {
        bindMap('earth_daymap', 4, 'tEarth');
        bindMap('earth_clouds', 5, 'tCloud');
      }
      f1('uArrival', E.arrival);
      i1('uScene', E.scene); f4('uHero', ...E.hero); f1('uTime', E.time); f3('uAccent', E.accent);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    star(false);
    for (const face of E.faces) star(false, face);
    if (E.gauge && E.gauge.a > 0.01 && progs.gauge) {
      const g = E.gauge; gl.disable(gl.DEPTH_TEST);
      use('gauge'); common(); f4('uQ', g.x, g.y, 0, g.r); f4('uV', g.v, g.tick, g.a, E.time); f3('uC', g.col);
      gl.bindVertexArray(vaoQuad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // ── 仕上げ ──
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (rt.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rt.scene.f);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindVertexArray(vaoEmpty); gl.activeTexture(gl.TEXTURE0);
    use('down'); i1('tA', 0);
    let src = rt.scene;
    rt.bl.forEach((b, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.bindTexture(gl.TEXTURE_2D, src.t);
      f2('uPx', 1 / src.w, 1 / src.h); f1('uFirst', i === 0 ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); src = b;
    });
    use('up'); i1('tA', 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = rt.bl.length - 1; i > 0; i--) {
      const a = rt.bl[i], b = rt.bl[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.bindTexture(gl.TEXTURE_2D, a.t);
      f2('uPx', 1 / a.w, 1 / a.h); f1('uK', 0.82); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    // 光の筋：太陽（または正面）へ向かってにじませる
    const po = E.post, sd = env.sun, sf = U.dot(sd, C.F);
    let rx = 0.5, ry = 0.5, rk = po.ray;
    if (E.sky === 0 || E.dawn > 0.5) {
      if (sf > 0.05) { rx = 0.5 + U.dot(sd, C.R) / sf / (tanY * asp) * 0.5; ry = 0.5 + U.dot(sd, C.U) / sf / tanY * 0.5; } else rk = 0;
      rk *= U.sat((sf - 0.05) * 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ray.f); gl.viewport(0, 0, rt.ray.w, rt.ray.h);
    if (rk > 0.01 && progs.rays) { use('rays'); i1('tA', 0); gl.bindTexture(gl.TEXTURE_2D, rt.bl[1].t); f2('uC', rx, ry); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
    use('post');
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rt.scene.t); i1('tS', 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rt.bl[0].t); i1('tB', 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rt.ray.t); i1('tR', 2);
    f1('uEx', po.ex); f1('uBloom', po.bloom); f1('uRay', rk); f1('uBlur', po.blur); f1('uCA', po.ca); f1('uVig', po.vig);
    f1('uFlash', po.flash); f3('uFlashC', po.flashC); f1('uInv', po.inv); f1('uSat', po.sat); f1('uTime', E.time); f1('uDim', po.dim); f1('uAsp', asp); f2('uCen', 0.5, 0.5);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0); orbs(); gl.bindVertexArray(null);
    if (X.frames < 40) {                                                    // 描画の失敗は例外にならないので、はじめの間だけ調べる（毎回調べると重い）
      X.frames++; const er = gl.getError();
      if (er && !X.missing.some(q => q.startsWith('GL '))) X.missing.push('GL エラー 0x' + er.toString(16) + '（' + X.frames + 'コマ目）');
    }
  };
})();
