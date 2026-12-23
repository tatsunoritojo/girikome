'use strict';
/* ギリギリコメット : 数学・入力・セーブ */
window.GK = window.GK || {};
(function () {
  const U = GK.U = {};

  // ───────── 数学 ─────────
  U.TAU = Math.PI * 2;
  U.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  U.sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (a, b, v) => { const t = U.sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  // フレームレートに依存しない追従
  U.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  U.hyp3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  U.rng = seed => {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (lo, hi) => lo + (hi - lo) * f();
    f.pick = arr => arr[Math.floor(f() * arr.length) % arr.length];
    f.sign = () => f() < 0.5 ? -1 : 1;
    return f;
  };
  // 演出用の乱数（毎回ちがってよいもの）
  U.R = (lo, hi) => lo + (hi - lo) * Math.random();

  // '#rrggbb' → リニア色。m は明るさ倍率
  U.col = (hex, m) => {
    const n = parseInt(hex.slice(1), 16), k = m === undefined ? 1 : m;
    const f = c => Math.pow(c / 255, 2.2) * k;
    return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
  };
  U.mixCol = (a, b, t) => [U.lerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t)];
  U.norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  U.cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  U.dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // 列優先 4x4
  U.perspective = (fovy, asp, n, f) => {
    const t = 1 / Math.tan(fovy / 2), d = 1 / (n - f);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * d, -1, 0, 0, 2 * f * n * d, 0]);
  };
  U.mul4 = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  };
  // カメラの基底（R:右 U:上 F:前）と視点行列。前は -Z
  U.camera = (eye, target, roll) => {
    const F = U.norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    let up = Math.abs(F[1]) > 0.985 ? [0, 0, -1] : [0, 1, 0];
    let R = U.norm(U.cross(F, up)), Up = U.cross(R, F);
    if (roll) {
      const c = Math.cos(roll), s = Math.sin(roll);
      const R2 = [R[0] * c + Up[0] * s, R[1] * c + Up[1] * s, R[2] * c + Up[2] * s];
      Up = [Up[0] * c - R[0] * s, Up[1] * c - R[1] * s, Up[2] * c - R[2] * s];
      R = R2;
    }
    const V = new Float32Array([
      R[0], Up[0], -F[0], 0, R[1], Up[1], -F[1], 0, R[2], Up[2], -F[2], 0,
      -U.dot(R, eye), -U.dot(Up, eye), U.dot(F, eye), 1]);
    return { R, U: Up, F, V };
  };

  /* インスタンス1個分（20 float）を書き込む
     行0..2 = 回転×拡縮 + 平行移動（z は -s）、色+発光、模様/乱数/白飛び/予備 */
  U.STRIDE = 20;
  U.put = (a, o, x, y, s, sx, sy, sz, rx, ry, rz, r, g, b, e, pat, seed, flash, ext) => {
    const ca = Math.cos(rx), sa = Math.sin(rx), cb = Math.cos(ry), sb = Math.sin(ry), cc = Math.cos(rz), sc = Math.sin(rz);
    a[o] = cc * cb * sx; a[o + 1] = (cc * sb * sa - sc * ca) * sy; a[o + 2] = (cc * sb * ca + sc * sa) * sz; a[o + 3] = x;
    a[o + 4] = sc * cb * sx; a[o + 5] = (sc * sb * sa + cc * ca) * sy; a[o + 6] = (sc * sb * ca - cc * sa) * sz; a[o + 7] = y;
    a[o + 8] = -sb * sx; a[o + 9] = cb * sa * sy; a[o + 10] = cb * ca * sz; a[o + 11] = -s;
    a[o + 12] = r; a[o + 13] = g; a[o + 14] = b; a[o + 15] = e;
    a[o + 16] = pat; a[o + 17] = seed; a[o + 18] = flash; a[o + 19] = ext;
  };

  // ボタンやキーの処理で失敗したときも、画面に文面を出す
  U.safe = fn => e => { try { fn(e); } catch (x) { if (GK.fatal) GK.fatal(x); else throw x; } };

  // ───────── セーブ ─────────
  const KEY = 'girikome.v1';
  const DEF = {
    reached: 0, cleared: 0, best: [0, 0, 0, 0, 0], split: [], rule: 2, ach: {}, total: 0, plays: 0,
    opt: { shake: 2, flash: 1, bgm: 7, se: 8, invert: 0, quality: 0, assist: 0, gyro: 0, tilt: 1 },
    land: [], ring: [], learn: 0, skin: 0,                                  // 面ごとに、取った星・くだいた宝石を '0101…' で残す。learn：宝石のこわし方を覚えたか
    pick: {},                                                               // 曲の聞きくらべで選んだ番号（面の名前 → 番号）
    binds: null, padAct: null
  };
  U.save = JSON.parse(JSON.stringify(DEF));
  U.load = () => {
    try {
      const j = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (j) {
        U.save = Object.assign(JSON.parse(JSON.stringify(DEF)), j);
        U.save.opt = Object.assign({}, DEF.opt, j.opt || {});
        if (!Array.isArray(U.save.best) || U.save.best.length !== 5) U.save.best = [0, 0, 0, 0, 0];
        if (!Array.isArray(U.save.split)) U.save.split = [];
        if (!j.rule) { U.save.best1 = U.save.best; U.moved = U.save.best.some(v => v > 0); U.save.best = [0, 0, 0, 0, 0]; U.save.rule = 2; }   // 点の数え方が変わった。前の記録は best1 に残す
        if (!U.save.ach || typeof U.save.ach !== 'object') U.save.ach = {};
        for (const k of ['land', 'ring']) if (!Array.isArray(U.save[k])) U.save[k] = [];
        if (!U.save.pick || typeof U.save.pick !== 'object') U.save.pick = {};
      }
    } catch (e) { /* 保存できない環境でも遊べるようにする */ }
  };
  U.store = () => { try { localStorage.setItem(KEY, JSON.stringify(U.save)); } catch (e) { /* 同上 */ } };

  // ───────── 入力 ─────────
  // キー設定は必ず付ける・重複割り当て可（#195）。割り当ての無いキーも「ギュッ」になり、無反応を作らない（#104）
  const BINDS = {
    up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
    act: ['Space', 'KeyZ', 'KeyJ', 'Enter'], pause: ['Escape', 'KeyP']
  };
  const I = GK.Input = {
    ax: 0, ay: 0,             // 方向入力 -1..1（y は上が +）
    mx: 0, my: 0,             // ポインター位置 -1..1
    ox: 0, oy: 0,             // ポインターと自機のずれ。動かした分だけ少しずつ消える
    grab: false,              // ほかの操作からマウスに持ちかえた直後
    pointer: false,           // 直近の操作がポインターか
    dragX: 0, dragY: 0,       // タッチの相対移動（読んだら 0 に戻す）
    touch: false,
    hold: false,              // ギュッ
    hit: {},                  // このフレームで押された操作
    capture: null,            // キー設定中の受け取り口
    any: false, click: false, padSeen: false
  };
  I.binds = JSON.parse(JSON.stringify(BINDS));
  I.resetBinds = () => { I.binds = JSON.parse(JSON.stringify(BINDS)); U.save.binds = null; U.store(); };
  const keys = new Set();
  let mouseHold = false, padHold = false, padPrev = [], padDirPrev = '', touchHold = new Set(), steer = null;
  const queue = [];
  const actionOf = code => { for (const k in I.binds) if (I.binds[k].includes(code)) return k; return null; };
  const isFree = code => /^(Key|Digit|Numpad|Space|Enter|Shift|Semicolon|Comma|Slash|Quote|Bracket|Backslash|Minus|Equal|Backquote)/.test(code) || code === 'Period';
  const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Backspace']);

  I.init = el => {
    if (U.save.binds) for (const k in BINDS) if (Array.isArray(U.save.binds[k]) && U.save.binds[k].length) I.binds[k] = U.save.binds[k].slice();
    addEventListener('keydown', U.safe(e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (BLOCK.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (I.capture) { const f = I.capture; I.capture = null; e.preventDefault(); f(e.code); return; }
      if (GK.debugKey && GK.debugKey(e.code)) return;
      I.any = true;
      const a = actionOf(e.code);
      if (a) {
        keys.add(e.code); queue.push(a);
        if (a !== 'act' && a !== 'pause') I.pointer = false;
      } else if (e.code === 'Backspace') queue.push('back');
      else if (isFree(e.code)) { keys.add(e.code); queue.push('act'); }
    }));
    addEventListener('keyup', e => keys.delete(e.code));
    addEventListener('blur', U.safe(() => { keys.clear(); mouseHold = false; touchHold.clear(); steer = null; if (GK.onBlur) GK.onBlur(); }));
    const setM = e => {
      I.mx = U.clamp((e.clientX / innerWidth) * 2 - 1, -1, 1);
      I.my = U.clamp(1 - (e.clientY / innerHeight) * 2, -1, 1);
    };
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') {
        if (steer && steer.id === e.pointerId) {
          I.dragX += (e.clientX - steer.x) / innerHeight; I.dragY -= (e.clientY - steer.y) / innerHeight;
          steer.x = e.clientX; steer.y = e.clientY;
        }
        return;
      }
      if (Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 0) {
        const x0 = I.mx, y0 = I.my; setM(e);
        if (!I.pointer) { I.pointer = true; I.grab = true; }
        const q = (Math.abs(I.mx - x0) + Math.abs(I.my - y0)) * 0.5;
        I.ox -= U.clamp(I.ox, -q, q); I.oy -= U.clamp(I.oy, -q, q);
      }
    });
    addEventListener('pointerdown', e => {
      // メニューをタップして始めたときも、最初からタッチ用の説明と一時停止を出す。
      const touch = e.pointerType === 'touch';
      if (touch) {
        I.touch = true; I.pointer = false;
        if (GK.onTouch) GK.onTouch();
      }
      if (e.target && e.target.closest && e.target.closest('[data-ui]')) return;   // ボタン類は DOM 側で処理
      I.any = true; I.click = true;
      if (touch) {
        if (!Q.on && !steer && e.clientX < innerWidth * 0.62) steer = { id: e.pointerId, x: e.clientX, y: e.clientY };   // かたむき操作のときは、画面のどこを押しても「ギュッ」
        else { touchHold.add(e.pointerId); queue.push('act'); }
        return;
      }
      setM(e);
      if (e.button === 0) { mouseHold = true; queue.push('act'); }
      else if (e.button === 2) { mouseHold = true; queue.push('act'); }
    });
    const up = e => {
      if (steer && steer.id === e.pointerId) steer = null;
      touchHold.delete(e.pointerId);
      if (e.pointerType !== 'touch') mouseHold = false;
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    addEventListener('contextmenu', e => e.preventDefault());
  };

  const dead = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84;
  I.poll = () => {
    const h = I.hit = {};
    while (queue.length) h[queue.shift()] = true;
    h.click = I.click; I.click = false;
    let x = 0, y = 0, act = false;
    keys.forEach(c => {
      const a = actionOf(c);
      if (a === 'left') x -= 1; else if (a === 'right') x += 1;
      else if (a === 'up') y += 1; else if (a === 'down') y -= 1;
      else if (a === 'act' || (!a && isFree(c))) act = true;
    });
    x = U.clamp(x, -1, 1); y = U.clamp(y, -1, 1);
    if (x && y) { x *= 0.78; y *= 0.78; }
    if (x || y) I.pointer = false;                     // キーで動かしながらクリックする人のために、キーを優先する
    // ゲームパッド：移動とポーズ以外は全部「ギュッ」
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
    padHold = false;
    for (const p of pads) {
      if (!p || !p.connected || p.axes.length < 2) continue;
      const gx = dead(p.axes[0]), gy = -dead(p.axes[1]);
      const b = p.buttons.map(q => q.pressed || q.value > 0.5);
      let dx = gx, dy = gy;
      if (b[14]) dx = -1; if (b[15]) dx = 1; if (b[12]) dy = 1; if (b[13]) dy = -1;
      if (dx || dy) { x = U.clamp(x + dx, -1, 1); y = U.clamp(y + dy, -1, 1); I.pointer = false; I.padSeen = true; }
      for (let i = 0; i < b.length; i++) {
        const nav = i >= 12 && i <= 15, ps = i === 8 || i === 9 || i === 16;
        if (b[i] && !nav && !ps) padHold = true;
        if (b[i] && !padPrev[i]) {
          I.any = true; I.padSeen = true;
          if (ps) h.pause = true; else if (!nav) { h.act = true; if (i === 1) h.padB = true; }
        }
      }
      const d = dy > 0.55 ? 'up' : dy < -0.55 ? 'down' : dx < -0.55 ? 'left' : dx > 0.55 ? 'right' : '';
      if (d && d !== padDirPrev) h[d] = true;
      padDirPrev = d; padPrev = b;
      break;
    }
    I.ax = x; I.ay = y;
    I.hold = act || mouseHold || padHold || touchHold.size > 0;
  };
  // ───────── スマホを かたむけて動かす（ジャイロ） ─────────
  // 重力の向きだけを見るので、縦に持っても横に持っても、寝ころんでいても同じように動く
  const RAD = Math.PI / 180;
  const Q = I.gyro = { on: false, live: false, asking: false, roll: 0, pitch: 0, mid: 0, x: 0, y: 0, ox: 0, oy: 0 };   // on:センサーの値が届いている  live:聞き始めた
  I.phone = () => navigator.maxTouchPoints > 0 && !!window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const orient = e => {
    if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;  // センサーの無い端末では、空の知らせだけが届く
    const wo = window.orientation, so = window.screen && screen.orientation, th = (typeof wo === 'number' ? wo : so ? so.angle : 0) * RAD;
    const b = e.beta * RAD, g = e.gamma * RAD, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g);   // 端末から見た「上」の向き
    const r = x * Math.cos(th) - y * Math.sin(th), u = x * Math.sin(th) + y * Math.cos(th);                                      // 画面の右・上から見た向きに直す
    Q.roll = Math.atan2(-r, Math.hypot(u, z)); Q.pitch = Math.atan2(u, z);
    if (!Q.on) { Q.on = true; I.gyroZero(); if (GK.onGyro) GK.onGyro(Q.tell ? 'ok' : ''); Q.tell = false; }
  };
  // いまの持ちかたを、上下の真ん中にする（左右は水平がいつも真ん中）
  I.gyroZero = () => { Q.mid = Q.pitch; };
  // かたむきを、左右・上下の -1..1 に直す
  I.gyroRead = () => {
    const P = GK.P.gyro, k = [1.45, 1, 0.7][U.save.opt.tilt], rp = P.pitch * k * RAD, lim = rp * 1.1; let d = Q.pitch - Q.mid;
    d -= Math.round(d / U.TAU) * U.TAU;
    if (Math.abs(d) > lim) { Q.mid += d - Math.sign(d) * lim; d = Math.sign(d) * lim; }                                        // いっぱいより先へ傾けたら、真ん中もついていく。戻したときに すぐ効く
    return [U.clamp(Q.roll / (P.roll * k * RAD), -1, 1), U.clamp(d / rp, -1, 1)];
  };
  const lose = why => { I.setGyro(false); if (GK.onGyro) GK.onGyro(why); };
  // auto：ページを開いた直後に、前回の設定で始めるとき
  I.gyroStart = auto => {
    const D = window.DeviceOrientationEvent; if (Q.live || Q.asking) return;
    if (!D || window.isSecureContext === false) { lose(window.isSecureContext === false ? 'https' : 'none'); return; }
    const listen = () => {
      Q.live = true; addEventListener('deviceorientation', orient);
      const look = () => { if (!Q.live || Q.on) return; if (document.hidden) setTimeout(look, 1500); else lose('none'); };     // 値が届かなければ、ゆびの操作に戻す
      setTimeout(look, 1500);
    };
    if (typeof D.requestPermission !== 'function') { listen(); return; }
    if (auto) return;                                                       // iPhone は、押した操作の中でしか許可を聞けない（GK.wake から もう一度呼ばれる）
    Q.asking = true;
    D.requestPermission().then(r => { Q.asking = false; if (!U.save.opt.gyro) return; if (r === 'granted') listen(); else lose('deny'); }, () => { Q.asking = false; });   // 聞けなかっただけなら、つぎに押したときに また聞く
  };
  I.setGyro = on => {
    U.save.opt.gyro = on ? 1 : 0; U.store();
    if (on) { Q.tell = true; I.gyroStart(); } else { removeEventListener('deviceorientation', orient); Q.live = Q.on = false; }
  };
  addEventListener('orientationchange', () => setTimeout(I.gyroZero, 400));  // 縦と横を持ちかえたら、真ん中を決めなおす

  I.release = () => { keys.clear(); mouseHold = false; touchHold.clear(); };
  I.rumble = (strong, weak, ms) => {
    if (!U.save.opt.shake || GK.G?.bot) return;
    const strength = U.save.opt.shake === 1 ? .5 : 1;
    try {
      if (I.touch && navigator.vibrate) { navigator.vibrate(Math.round(ms * .32 * strength)); return; }
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) if (p && p.vibrationActuator && p.vibrationActuator.playEffect) {
        p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong * strength, weakMagnitude: weak * strength }).catch(() => { });
        break;
      }
    } catch (e) { /* 振動が無い環境 */ }
  };
  const NAMES = { Space: 'スペース', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', ShiftLeft: '左Shift', ShiftRight: '右Shift', Backspace: 'BackSpace' };
  I.keyName = c => NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'テンキー');
})();
