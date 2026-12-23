'use strict';
/* ギリギリコメット : 外から持ってきた曲（bgm/ フォルダ。一覧は bgm/list.js）
   どんな曲でも、光の点滅・かすめた音の高さ・音量が合うように、読み込んだときに
   テンポ・拍の位置・調・大きさ・盛り上がりの始まり を計算で調べる。
   曲が無い面、読み込めなかった面は、audio.js が その場で合成した曲を鳴らす。 */
(function () {
  const U = GK.U, B = GK.B = {}, all = {};
  for (const n of Object.keys(GK.BGM || {})) if (GK.BGM[n].length) all[n] = GK.BGM[n].map(q => Object.assign({}, q, { state: '', buf: null, an: null }));

  // 長い計算で画面が止まらないように、少し進めては休む
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let mark = 0;
  const rest = () => performance.now() - mark < 4 ? null : wait(0).then(() => { mark = performance.now(); });

  // ───────── 使う側の窓口 ─────────
  B.cur = n => { const a = all[n]; return a ? a[(U.save.pick[n] || 0) % a.length] : null; };
  // いま使う曲。まだなら読み込みを始める。無い・失敗なら null
  B.get = n => { const e = B.cur(n); if (!e || e.state === 'fail') return null; if (!e.state) load(e); return e; };
  // 聞きくらべ：つぎの候補に替える
  B.next = n => { const a = all[n]; if (!a || a.length < 2) return null; U.save.pick[n] = ((U.save.pick[n] || 0) + 1) % a.length; U.store(); return B.cur(n); };
  // ここに挙げた面の曲だけを残す。ほどいた曲は1曲で 60MB ほどになるため
  B.keep = names => { for (const n in all) for (const e of all[n]) if (e.state === 'ready' && !(names.includes(n) && e === B.cur(n))) { e.buf = null; e.state = ''; } };
  // 作者の表示（ライセンスの条件）。いま選ばれている曲の分
  B.credits = () => {
    const m = new Map();
    for (const n in all) {
      const e = B.cur(n), k = (e.by || '') + '|' + (e.u || ''); if (!e.by) continue;
      if (!m.has(k)) m.set(k, { by: e.by, u: e.u || '', l: e.l || '', t: [] });
      const q = m.get(k); if (e.t && !q.t.includes(e.t)) q.t.push(e.t);
    }
    return Array.from(m.values());
  };

  // ───────── 読み込み（1曲ずつ順番に） ─────────
  let chain = Promise.resolve();
  function load(e) { e.state = 'loading'; chain = chain.then(() => run(e)); }
  async function run(e) {
    try {
      while (!GK.alive) await wait(60);                                     // 絵が出てから読む
      const buf = await decode(await bytes(e.f));
      if (!e.an) e.an = await analyze(buf, +e.bpm || 0);
      e.buf = buf; e.state = 'ready';
    } catch (x) {
      e.state = 'fail'; if (GK.X) GK.X.missing.push('曲 ' + e.f + ' を読み込めませんでした：' + ((x && x.message) || x)); if (window.console) console.error(x);
    }
  }
  async function bytes(f) {
    if (location.protocol !== 'file:') { const r = await fetch('bgm/' + f + '.mp3'); if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }
    // ダブルクリックで開いたページは fetch が使えないので、文字に直した曲を script として読む
    await new Promise((ok, ng) => {
      const s = document.createElement('script'); s.src = 'bgm/' + f + '.js';
      s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); ng(new Error('bgm/' + f + '.js が開けません')); };
      document.head.appendChild(s);
    });
    const t = (GK.BGMDATA || {})[f]; if (!t) throw new Error('中身がありません');
    delete GK.BGMDATA[f];
    const out = new Uint8Array(Math.floor(t.length / 4) * 3 - (t.endsWith('==') ? 2 : t.endsWith('=') ? 1 : 0)), step = 262144; let o = 0;
    for (let i = 0; i < t.length; i += step) { const q = atob(t.slice(i, i + step)); for (let k = 0; k < q.length; k++) out[o++] = q.charCodeAt(k); await rest(); }
    return out.buffer;
  }
  const decode = ab => new Promise((ok, ng) => {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, r = new C(2, 1, 44100).decodeAudioData(ab, ok, ng);
    if (r && r.catch) r.catch(ng);
  });

  // ───────── 曲を調べる ─────────
  // x の o 番目から n 個を、周波数ごとの強さに直す関数をつくる
  function makeFft(n) {
    const h = n / 2, cs = new Float32Array(h), sn = new Float32Array(h), rev = new Uint16Array(n), w = new Float32Array(n), re = new Float32Array(n), im = new Float32Array(n), mag = new Float32Array(h);
    const bits = Math.round(Math.log2(n));
    for (let i = 0; i < h; i++) { cs[i] = Math.cos(U.TAU * i / n); sn[i] = -Math.sin(U.TAU * i / n); }
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; w[i] = 0.5 - 0.5 * Math.cos(U.TAU * i / n); }
    return (x, o) => {
      for (let i = 0; i < n; i++) { const j = rev[i]; re[j] = (x[o + i] || 0) * w[i]; im[j] = 0; }
      for (let len = 2; len <= n; len *= 2) {
        const half = len / 2, st = n / len;
        for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
          const c = cs[k * st], s = sn[k * st], a = i + k, b = a + half, xr = re[b] * c - im[b] * s, xi = re[b] * s + im[b] * c;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
      for (let i = 0; i < h; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
      return mag;
    };
  }
  // 調を当てるための、長調・短調の音の出やすさ（Krumhansl-Kessler の値）
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const unit = v => { const a = v.reduce((p, q) => p + q, 0) / 12, w = v.map(q => q - a), l = Math.sqrt(w.reduce((p, q) => p + q * q, 0)) || 1; return w.map(q => q / l); };

  // given：一覧に bpm が書いてあれば、そのまわりだけを探す
  async function analyze(buf, given) {
    // 1. 計算を軽くするため、約 11kHz のモノラルにする
    const k = Math.max(1, Math.round(buf.sampleRate / 11025)), sr = buf.sampleRate / k, n = Math.floor(buf.length / k), x = new Float32Array(n);
    const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
    for (let i = 0, o = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++, o++) s += L[o] + R[o]; x[i] = s / (2 * k); if (!(i & 8191)) await rest(); }

    // 2. 0.1秒ごとの大きさから、盛り上がりの始まり(up)と終わり(z)を見つける。静かな前奏は飛ばし、いきなり見せ場から鳴らす（#017）
    const H1 = Math.round(sr / 10), m = Math.floor(n / H1), E = new Float32Array(m);
    for (let i = 0; i < m; i++) { let s = 0; for (let j = i * H1, e = j + H1; j < e; j++) s += x[j] * x[j]; E[i] = Math.sqrt(s / H1); }
    const hi = Float32Array.from(E).sort()[Math.floor(m * 0.85)] || 0.05;
    const avg = i => { let s = 0, c = 0; for (let j = Math.max(0, i); j < Math.min(m, i + 20); j++, c++) s += E[j]; return c ? s / c : 0; };
    let a = 0, z = m - 1, up = 0, best = -1;
    while (a < 450 && a < m * 0.4 && avg(a) < hi * 0.7) a++;
    if (avg(a) < hi * 0.7) a = 0;
    for (let j = a; j < Math.min(m - 2, a + 14); j++) { const d = E[j] + E[j + 1] - (E[j - 1] || 0) - (E[j - 2] || 0); if (d > best) { best = d; up = j; } }
    while (z > up + 100 && avg(z - 19) < hi * 0.5) z--;

    // 3. 音の立ち上がりの強さ y を、約 12ms ごとに求める（最長 70秒ぶん）
    const N = 512, H = 128, a0 = up * H1, cnt = U.clamp(Math.floor((z * H1 - a0 - N) / H), 0, 6000), fl = new Float32Array(cnt + 2), y = new Float32Array(cnt + 2), pv = new Float32Array(N / 2), f1 = makeFft(N);
    if (cnt < 400) return { bpm: given || 120, key: 0, from: 0, to: buf.duration, gain: 0.6 };   // 短すぎて調べられない
    for (let i = 0; i < cnt; i++) {
      const q = f1(x, a0 + i * H); let s = 0;
      for (let b = 2; b < 230; b++) { const v = Math.log(1 + 60 * q[b]); if (v > pv[b]) s += v - pv[b]; pv[b] = v; }
      fl[i] = i ? s : 0; if (!(i & 15)) await rest();
    }
    const ps = new Float64Array(cnt + 1); for (let i = 0; i < cnt; i++) ps[i + 1] = ps[i] + fl[i];
    for (let i = 0; i < cnt; i++) { const p = Math.max(0, i - 30), q = Math.min(cnt, i + 31); y[i] = Math.max(0, fl[i] - (ps[q] - ps[p]) / (q - p)); }
    for (let i = 0, p = 0; i < cnt; i++) { const v = y[i]; y[i] = 0.25 * p + 0.5 * v + 0.25 * y[i + 1]; p = v; }

    // 4. ずらして重ねたときに いちばん合う間隔から、おおよそのテンポを決める
    const fr = sr / H, ac = lag => { const i0 = Math.floor(lag), f = lag - i0, e = cnt - i0 - 1; let s = 0; for (let i = 0; i < e; i++) s += y[i] * (y[i + i0] * (1 - f) + y[i + i0 + 1] * f); return e > 0 ? s / e : 0; };
    let bpm = given, top = -1;
    if (!bpm) for (let q = 80; q <= 190; q += 0.5) {
      const T = fr * 60 / q, v = (ac(T) + 0.6 * ac(T * 2) + 0.4 * ac(T * 4)) * Math.exp(-0.5 * Math.pow(Math.log(q / 138) / 0.42, 2)); if (v > top) { top = v; bpm = q; }
      await rest();
    }
    // 5. 拍の列を細かくずらして、テンポと拍の位置をきっちり合わせる
    const c0 = bpm, span = given ? 0.006 : 0.02; let T = fr * 60 / bpm, ph = 0; top = -1;
    for (let q = c0 * (1 - span); q <= c0 * (1 + span); q += 0.02) {
      const t = fr * 60 / q;
      for (let j = 0; j < 36; j++) {
        let s = 0, c = 0; const o = j / 36 * t;
        for (let v = o; v < cnt - 1; v += t, c++) { const i = Math.floor(v), f = v - i; s += y[i] * (1 - f) + y[i + 1] * f; }
        if (c && s / c > top) { top = s / c; T = t; ph = o; }
      }
      await rest();
    }
    const tb = T * H / sr, b0 = (a0 + ph * H + N * 0.75) / sr, t0 = a0 / sr + 0.05;   // 1拍の長さ、最初の拍、鳴らしたい位置（秒）
    let from = b0 + Math.round((t0 - b0) / tb) * tb - 0.012; while (from < 0) from += tb;     // 少し手前から鳴らし、出だしを欠けさせない
    const beats = Math.max(16, Math.floor((z * H1 / sr - from) / tb / 16) * 16), to = Math.min(buf.duration, from + beats * tb);   // 4小節の倍数でくり返す

    // 6. 調：強く鳴っている音の名前を数え、長調・短調の形と見くらべる
    const M = 4096, f2 = makeFft(M), ch = new Array(12).fill(0);
    for (let o = a0; o + M < Math.min(n, a0 + 60 * sr); o += M) {
      const q = f2(x, o);
      for (let b = 41; b < 740; b++) if (q[b] > q[b - 1] && q[b] >= q[b + 1]) {
        const d = 0.5 * (q[b - 1] - q[b + 1]) / (q[b - 1] - 2 * q[b] + q[b + 1]), p = Math.round(69 + 12 * Math.log2((b + d) * sr / M / 440)); ch[p % 12] += Math.sqrt(q[b]);
      }
      await rest();
    }
    const cc = unit(ch); let key = 0, kb = -9;
    for (const [pf, sh] of [[unit(MAJ), 0], [unit(MIN), 3]]) for (let r = 0; r < 12; r++) { let s = 0; for (let i = 0; i < 12; i++) s += cc[(r + i) % 12] * pf[i]; if (s > kb) { kb = s; key = (r + sh) % 12; } }
    if (key > 6) key -= 12;                                                 // ハ長調（イ短調）から何半音ずれているか

    // 7. 音量：どの曲も同じくらいの大きさにそろえる
    let s2 = 0, c2 = 0; for (let i = up; i < Math.min(z, up + 700); i++, c2++) s2 += E[i] * E[i];
    return { bpm: 60 / tb, key, from, to, gain: U.clamp(0.115 / (Math.sqrt(s2 / Math.max(1, c2)) || 0.2), 0.1, 3) };
  }
})();
