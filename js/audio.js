'use strict';
/* ギリギリコメット : 音。効果音と4面の曲は、その場で合成する
   ・ほかの面の曲は bgm/ フォルダのものを鳴らす（調べるのは bgm.js）。無い面は、ここで合成した曲を鳴らす
   ・合成する曲の主旋律はひとつ。各ステージはそのアレンジ（#069 #126）
   ・テンポは操作の速さに合わせる（#025）
   ・効果音は出だしを強く、残響はほどほど（#165）。勝敗に関わる音ほど大きく（#032） */
(function () {
  const U = GK.U;
  const A = GK.A = { ctx: null, level: 0, name: '' };
  let c, master, musIn, musF, duckG, musV, sfx, sfxV, rev, revM, noiseB, T0 = 0, step = 0, song = null;
  let windG, windF, watG, chg = null;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // ───────── 曲データ ─────────
  const CH = { F: [41, [57, 60, 64, 65]], G: [43, [55, 59, 62, 67]], Em: [40, [55, 59, 62, 64]], Am: [45, [57, 60, 64, 69]], Dm: [38, [57, 60, 62, 65]], E7: [40, [56, 59, 62, 64]], C: [36, [55, 60, 64, 67]] };
  const PROG = [['F'], ['G'], ['Em'], ['Am'], ['F'], ['G'], ['Dm', 'E7'], ['Am'], ['Am'], ['F'], ['C'], ['G'], ['Am'], ['F'], ['Dm'], ['E7']];
  const MA = [[0, 3, 76], [3, 1, 77], [4, 2, 76], [6, 2, 72], [8, 3, 74], [11, 1, 76], [12, 2, 74], [14, 2, 71], [16, 2, 71], [18, 2, 74], [20, 3, 79], [23, 1, 76], [24, 6, 76], [30, 1, 69], [31, 1, 71],
    [32, 3, 72], [35, 1, 74], [36, 2, 76], [38, 2, 81], [40, 3, 79], [43, 1, 76], [44, 2, 74], [46, 2, 67], [48, 3, 76], [51, 1, 74], [52, 2, 72], [54, 2, 71], [56, 6, 69]];
  const MB = [[0, 4, 81], [4, 2, 79], [6, 2, 76], [8, 6, 77], [14, 1, 76], [15, 1, 74], [16, 4, 76], [20, 2, 74], [22, 2, 72], [24, 6, 74], [30, 2, 71],
    [32, 3, 72], [35, 3, 74], [38, 2, 76], [40, 3, 77], [43, 3, 76], [46, 2, 72], [48, 3, 74], [51, 3, 76], [54, 2, 77], [56, 4, 76], [60, 4, 80]];
  A.MA = MA; A.MB = MB;
  const MEL = {};
  MA.forEach(n => { MEL[n[0] * 2] = n; });
  MB.forEach(n => { MEL[128 + n[0] * 2] = n; });

  const SONGS = {
    graze: { bpm: 144, key: 0, kick: 'x...x...x...x.x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: '1.1.1.1.1.1.5.o.', arp: '0.1.2.3.2.1.2.3.', lead: 'hero', bv: 0.2, av: 0.045 },
    fall: { bpm: 156, key: 2, kick: 'x..x..x...x..x..', snare: '....x.......x..x', hat: 'x.xxx.xxx.xxx.xx', bass: '1..1..1.o..1..5.', arp: '0123012301230123', lead: 'air', bv: 0.2, av: 0.04 },
    dark: { bpm: 104, key: -3, kick: 'x..x............', kv: 0.5, bass: '1...............', arp: '0.......2.......', lead: 'bell', bv: 0.2, av: 0.05, minLead: 1, slow: true },
    beat: { bpm: 150, key: 0, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: '..1...1...1.1.o.', arp: '................', stab: 'x..x..x...x..x..', lead: '', bv: 0.24, av: 0.05 },
    giant: { bpm: 168, key: -2, kick: 'x..xx.x.x..xx.x.', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', tom: '..........x.x.xx', bass: '1.111.111.111.5o', arp: '0.2.1.3.0.2.1.3.', lead: 'brass', bv: 0.2, av: 0.035 },
    end: { bpm: 112, key: 0, kick: 'x.......x.......', kv: 0.55, snare: '....x.......x...', sv: 0.35, hat: '..x...x...x...x.', bass: '1.....1.5.......', arp: '0.1.2.3.2.1.2.3.', lead: 'air', bv: 0.17, av: 0.05, minLead: 1 }
  };
  const chordAt = st => { const b = PROG[Math.floor(st / 16) % 16]; return CH[b[b.length > 1 && st % 16 >= 8 ? 1 : 0]]; };
  const SAFE = [57, 60, 64, 67];                                            // 外の曲は和音の進みが分からないので、その調のどこで鳴っても にごりにくい4音を使う
  A.chord = () => { const q = song && song.ext ? SAFE : chordAt(Math.max(0, Math.floor(A.songTime() / A.stepDur())))[1]; return q.map(n => n + (song ? song.key : 0)); };
  A.stepDur = () => 60 / (song ? song.bpm : 120) / 4;

  // ───────── 音の部品 ─────────
  function tone(o) {
    const t = o.t, dur = o.dur, g = c.createGain(), a = o.a || 0.003;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol, t + a);
    if (o.sus) { g.gain.setValueAtTime(o.vol, t + Math.max(a, dur * 0.35)); g.gain.linearRampToValueAtTime(o.vol * 0.6, t + Math.max(a + 0.001, dur * 0.9)); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.08); }
    else g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
    let n = g;
    if (o.cut) {
      n = c.createBiquadFilter(); n.type = o.ft || 'lowpass'; n.Q.value = o.q || 0.8; n.frequency.setValueAtTime(o.cut, t);
      if (o.cut2) n.frequency.exponentialRampToValueAtTime(o.cut2, t + (o.cutT || dur));
      g.connect(n);
    }
    n.connect(o.out || sfx);
    if (o.send) { const s = c.createGain(); s.gain.value = o.send; n.connect(s); s.connect(o.out === musIn ? revM : rev); }
    const end = t + dur + 0.12;
    for (const d of o.det || [0]) {
      const w = c.createOscillator(); w.type = o.type || 'sine'; w.detune.value = d;
      w.frequency.setValueAtTime(o.f, t);
      if (o.f2) w.frequency.exponentialRampToValueAtTime(o.f2, t + (o.slide || dur));
      if (o.fm) {
        const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = o.f * o.fm; mg.gain.setValueAtTime(o.f * (o.fmA || 1), t);
        mg.gain.exponentialRampToValueAtTime(0.5, t + dur * 0.6); m.connect(mg); mg.connect(w.frequency); m.start(t); m.stop(end);
      }
      if (o.vib) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = o.vibF || 5.6; mg.gain.setValueAtTime(0, t); mg.gain.linearRampToValueAtTime(o.f * o.vib, t + Math.min(0.25, dur * 0.6)); m.connect(mg); mg.connect(w.frequency); m.start(t); m.stop(end); }
      w.connect(g); w.start(t); w.stop(end);
    }
  }
  function noise(o) {
    const t = o.t, s = c.createBufferSource(), g = c.createGain(), n = c.createBiquadFilter(), a = o.a || 0.002;
    s.buffer = noiseB; s.loop = true;
    n.type = o.type || 'highpass'; n.Q.value = o.q || 0.7; n.frequency.setValueAtTime(o.f, t); if (o.f2) n.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(o.dur, a + 0.01));
    s.connect(n); n.connect(g); g.connect(o.out || sfx);
    if (o.send) { const q = c.createGain(); q.gain.value = o.send; g.connect(q); q.connect(o.out === musIn ? revM : rev); }
    s.start(t, Math.random() * 1.5); s.stop(t + o.dur + 0.05);
  }
  const kick = (t, v, out) => { tone({ t, f: 155, f2: 44, slide: 0.09, dur: 0.24, vol: 0.62 * v, out }); noise({ t, dur: 0.018, vol: 0.16 * v, f: 1800, out }); };
  const snare = (t, v, out) => { noise({ t, dur: 0.15, vol: 0.24 * v, f: 1700, out, send: 0.12 }); tone({ t, f: 205, f2: 130, dur: 0.1, vol: 0.2 * v, type: 'triangle', out }); };
  const hat = (t, v, out) => noise({ t, dur: 0.045, vol: 0.075 * v, f: 8200, out });
  const crash = (t, v, out) => noise({ t, dur: 1.5, vol: 0.13 * v, f: 5200, out, send: 0.2 });

  function lead(kind, t, m, dur, v) {
    const f = hz(m), out = musIn;
    if (kind === 'hero') { tone({ t, f, type: 'sawtooth', det: [-7, 6], dur, vol: 0.062 * v, a: 0.012, sus: true, cut: 2900, q: 1.2, out, send: 0.3, vib: 0.006 }); tone({ t, f: f / 2, type: 'square', dur, vol: 0.022 * v, sus: true, cut: 1500, out }); }
    else if (kind === 'air') { tone({ t, f, type: 'triangle', dur, vol: 0.15 * v, a: 0.02, sus: true, out, send: 0.42, vib: 0.007 }); tone({ t, f: f * 2, dur: dur * 0.8, vol: 0.035 * v, a: 0.01, out, send: 0.4 }); }
    else if (kind === 'bell') tone({ t, f, dur: Math.max(1.5, dur * 1.6), vol: 0.12 * v, fm: 3.5, fmA: 1.3, out, send: 0.7 });
    else if (kind === 'brass') { tone({ t, f: f / 2, type: 'sawtooth', det: [-10, 0, 9], dur, vol: 0.055 * v, a: 0.022, sus: true, cut: 700, cut2: 3000, cutT: 0.12, q: 1, out, send: 0.3 }); tone({ t, f, type: 'sawtooth', det: [-5, 5], dur, vol: 0.036 * v, a: 0.015, sus: true, cut: 3200, out, send: 0.3, vib: 0.006 }); }
  }

  function play(sg, st, t) {
    const L = A.level, d = 60 / sg.bpm / 4, s = st % 16, bar = Math.floor(st / 16) % 16, q = chordAt(st), root = q[0] + sg.key, ch = q[1].map(n => n + sg.key), out = musIn;
    const on = (p, i) => !!p && p[i] !== undefined && p[i] !== '.';
    const dual = PROG[bar].length > 1;
    if (s === 0 || (dual && s === 8)) {
      const dur = (dual ? 8 : 16) * d;
      for (const n of ch) tone({ t, f: hz(n), type: 'sawtooth', det: [-6, 7], dur, vol: sg.slow ? 0.017 : 0.0125, a: 0.18, sus: true, cut: sg.slow ? 620 : 1050, out, send: 0.35 });
    }
    if (on(sg.arp, s)) { const n = ch[+sg.arp[s] % ch.length] + 12; tone({ t, f: hz(n), type: sg.slow ? 'sine' : 'square', dur: sg.slow ? 1.4 : 0.16, vol: sg.av * (L < 1 ? 1.25 : 1), cut: 2600, cut2: 800, out, send: sg.slow ? 0.7 : 0.28 }); }
    if (on(sg.stab, s) && L >= 1) for (const n of ch) tone({ t, f: hz(n + 12), type: 'sawtooth', dur: 0.13, vol: 0.026, cut: 3600, cut2: 700, out, send: 0.2 });
    if (L >= 1) {
      if (on(sg.bass, s)) { const b = root + (sg.bass[s] === '5' ? 7 : sg.bass[s] === 'o' ? 12 : 0); tone({ t, f: hz(b), type: 'sawtooth', dur: sg.slow ? 2.6 : d * 1.9, vol: sg.bv, cut: 900, cut2: 260, q: 2, out }); tone({ t, f: hz(b), dur: sg.slow ? 2.6 : d * 1.9, vol: sg.bv * 0.7, out }); }
      if (on(sg.kick, s)) kick(t, sg.kv || 0.85, out);
      if (on(sg.hat, s)) hat(t, s % 4 === 2 ? 1 : 0.6, out);
    }
    if (L >= 2) {
      if (on(sg.snare, s)) snare(t, sg.sv || 0.8, out);
      if (on(sg.tom, s) && bar % 2 === 1) tone({ t, f: 170 - s * 5, f2: 62, dur: 0.26, vol: 0.32, out, send: 0.15 });
      if (s === 0 && bar % 8 === 0 && !sg.slow) crash(t, 1, out);
      if (bar % 8 === 7 && s >= 12 && sg.snare && !sg.sv) snare(t, 0.35 + (s - 12) * 0.13, out);
    }
    if (sg.lead && L >= (sg.minLead || 2)) { const n = MEL[st % 256]; if (n) lead(sg.lead, t, n[2] + sg.key, n[1] * 2 * d, 1); }
    if (sg.lead && L >= 3) { const n = MEL[st % 256]; if (n) lead(sg.lead, t, n[2] + sg.key + (sg.lead === 'brass' ? -12 : 12), n[1] * 2 * d, 0.4); }
  }

  // ───────── 初期化・進行 ─────────
  A.start = () => {
    if (c) { if (c.state !== 'running') c.resume(); return; }               // iPhone は、電話などのあとに 'interrupted' という状態で止まる
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { c = A.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { c = null; return; }
    const G = v => { const g = c.createGain(); g.gain.value = v; return g; };
    master = G(0.9); const comp = c.createDynamicsCompressor();
    comp.threshold.value = -13; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.16;
    master.connect(comp); comp.connect(c.destination);
    musIn = G(1); musF = c.createBiquadFilter(); musF.type = 'lowpass'; musF.frequency.value = 20000; musF.Q.value = 0.8; duckG = G(1); musV = G(0.6);
    musIn.connect(musF); musF.connect(duckG); duckG.connect(musV); musV.connect(master);
    sfx = G(1); sfxV = G(0.8); sfx.connect(sfxV); sfxV.connect(master);
    noiseB = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = noiseB.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // 残響も計算で作る
    const len = Math.floor(c.sampleRate * 1.7), ir = c.createBuffer(2, len, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    // 残響も、音楽と効果音それぞれの音量に従わせる（音量0なのに、響きだけ残らないように）
    const hall = (v, out) => { const g = G(v), q = c.createConvolver(); q.buffer = ir; g.connect(q); q.connect(out); return g; };
    rev = hall(0.65, sfxV); revM = hall(0.87, musV);
    // 環境音：優先度は最も低いが、無音にはしない（#202）
    const loop = (type, fr, q) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = G(0); s.buffer = noiseB; s.loop = true; f.type = type; f.frequency.value = fr; f.Q.value = q; s.connect(f); f.connect(g); g.connect(sfxV); s.start(); return [g, f]; };
    [windG, windF] = loop('bandpass', 500, 0.5); watG = loop('highpass', 2600, 0.4)[0];
    A.volume();
    if (A.pending) { const p = A.pending; A.pending = null; A.music(p[0], p[1]); }
  };
  A.running = () => !!c && c.state === 'running';
  A.volume = () => {
    if (!c) return; const o = U.save.opt;
    musV.gain.setTargetAtTime(Math.pow(o.bgm / 10, 1.4) * 0.95, c.currentTime, 0.03);
    sfxV.gain.setTargetAtTime(Math.pow(o.se / 10, 1.4) * 0.9, c.currentTime, 0.03);
  };
  // ───────── 外の曲（bgm/ フォルダ） ─────────
  // ext：いま使う外の曲（読み込み中も含む）　src：鳴っている音源
  let ext = null, src = null;
  const LV = [1.3, 0.86, 0.86, 0.96], FAR = 1500, NEAR = 20000;             // 【盛り上がりごとの音量】【遠くで鳴る感じ】タイトルとリザルトはこもらせ、本編で開く。変えるのは音色で、聞こえる大きさはそろえる。FAR を下げすぎると、小さいスピーカーで消える（#054）
  function extStop(sec) {
    if (!src) return; const q = src, n = c.currentTime; src = null;
    q.g.gain.cancelScheduledValues(n); q.g.gain.setTargetAtTime(0, n, sec / 3); q.s.stop(n + sec * 2);
  }
  function extPlay() {                                                      // いまの曲の位置から鳴らす
    const a = ext.an, n = c.currentTime, at = A.songTime(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = at < 0 ? n - at : n;
    s.buffer = ext.buf; s.loop = true; s.loopStart = a.from; s.loopEnd = a.to;
    f.type = 'lowpass'; f.Q.value = 0.6; f.frequency.value = A.level < 1 ? FAR : NEAR;
    g.gain.setValueAtTime(0, n); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a.gain * LV[A.level], t + (at > 0.4 ? 0.5 : 0.02));
    s.connect(f); f.connect(g); g.connect(musIn); s.start(t, a.from + Math.max(0, at) % (a.to - a.from));
    src = { s, f, g, lv: A.level };
  }
  function extUpdate() {
    if (ext.state === 'fail') { ext = null; song = SONGS[A.name] || null; A.bpm = song ? song.bpm : 120; step = Math.max(0, Math.ceil(A.songTime() / A.stepDur())); return; }   // 読めなければ、合成した曲に替える
    if (ext.state !== 'ready') return;
    if (!src) { song = { ext: true, bpm: ext.an.bpm, key: ext.an.key }; A.bpm = song.bpm; extPlay(); return; }
    if (src.lv === A.level) return;
    const n = c.currentTime, far = A.level < 1; src.lv = A.level;
    src.f.frequency.cancelScheduledValues(n); src.f.frequency.setTargetAtTime(far ? FAR : NEAR, n, far ? 0.12 : 0.05);
    src.g.gain.cancelScheduledValues(n); src.g.gain.setTargetAtTime(ext.an.gain * LV[A.level], n, 0.08);
  }
  A.track = () => ext;
  A.nextTrack = () => { const e = GK.B.next(A.name); if (e) { if (held) { GK.B.get(A.name); ext = e; } else A.music(A.name, {}); } return e; };   // 聞きくらべ（F2 のあと 7）
  A.synth = false;                                                          // true の間は、外の曲を使わない（自動チェック用）

  A.music = (name, o) => {
    o = o || {};
    if (o.level !== undefined) A.level = o.level;
    if (c) extStop(0.06);
    A.name = name; ext = A.synth || name === 'beat' ? null : GK.B.get(name);   // 4面は、輪の並びと主旋律が同じデータなので、いつも合成した曲を使う
    song = ext ? { ext: true, bpm: ext.an ? ext.an.bpm : SONGS[name].bpm, key: ext.an ? ext.an.key : 0 } : SONGS[name] || null; A.bpm = song ? song.bpm : 120;
    if (!c) { A.pending = [name, o]; return; }
    const d = o.delay === undefined ? 0.08 : o.delay;
    T0 = c.currentTime + d - (o.bar || 0) * 16 * A.stepDur(); step = (o.bar || 0) * 16;
    musF.frequency.cancelScheduledValues(c.currentTime); musF.frequency.setTargetAtTime(20000, c.currentTime, 0.05);
  };
  A.stop = () => { if (c) extStop(0.08); ext = null; song = null; A.name = ''; };
  // 曲の位置を合わせ直す（中断から戻ったとき、拍ステージの輪と曲がずれないように）
  A.seek = t => { if (!c || !song) return; T0 = c.currentTime - t; step = Math.ceil(t / A.stepDur()); extStop(0.05); };
  let held = 0;                                                            // ひとやすみ中の時刻（0 = 進行中）
  A.songTime = () => c ? (held || c.currentTime) - T0 : 0;
  A.update = () => {
    if (!c || !song || held || c.state !== 'running') return;
    if (ext) { extUpdate(); if (ext || !song) return; }
    const d = A.stepDur(), now = c.currentTime;
    if (T0 + step * d < now - 0.12) step = Math.ceil((now - T0) / d);     // 止まっていた分は飛ばす
    let guard = 0;
    while (T0 + step * d < now + 0.16 && guard++ < 24) {
      const t = Math.max(now, T0 + step * d);
      if (step >= 0) play(song, step, t);
      else if (step % 4 === 0) { kick(t, 0.7, musIn); hat(t, 1.4, musIn); if (step >= -16) tone({ t, f: hz(step === -4 ? 81 : 69), dur: 0.12, vol: 0.12, type: 'square', cut: 3000, out: musIn, send: 0.3 }); }   // 頭出しの予告
      step++;
    }
  };
  // ひとやすみ：曲と風だけ止める。メニューの音は鳴らしたいので、全体は止めない
  A.pause = () => { if (!c || held) return; const n = held = c.currentTime; musIn.gain.setTargetAtTime(0, n, 0.02); extStop(0.1); windG.gain.setTargetAtTime(0, n, 0.03); watG.gain.setTargetAtTime(0, n, 0.03); };
  A.resume = () => { if (!c || !held) return; const n = c.currentTime; T0 += n - held; held = 0; musIn.gain.cancelScheduledValues(n); musIn.gain.setTargetAtTime(1, n, 0.02); };
  // 別のタブに移ったときは、丸ごと止める
  A.sleep = on => { if (!c) return; if (on) c.suspend(); else c.resume(); };
  // ギュッの間は音楽もこもり、パッで開く
  A.squeeze = (on, k) => { if (c) musF.frequency.setTargetAtTime(on ? 1500 - 1050 * (k || 0) : 20000, c.currentTime, on ? 0.07 : 0.025); };
  A.duck = (v, sec) => { if (!c) return; const g = duckG.gain, n = c.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(v, n); g.linearRampToValueAtTime(1, n + sec); };
  A.wind = (v, f) => { if (!c) return; windG.gain.setTargetAtTime(v, c.currentTime, 0.08); windF.frequency.setTargetAtTime(f, c.currentTime, 0.1); };
  A.water = v => { if (c) watG.gain.setTargetAtTime(v, c.currentTime, 0.05); };

  // ───────── 効果音 ─────────
  const S = A.sfx = {}, on = fn => (...a) => { if (c && c.state === 'running') fn(c.currentTime + 0.001, ...a); };
  S.graze = on((t, tier, combo) => {                       // いま鳴っている和音の音で上がっていく
    const ch = A.chord(), n = ch[combo % ch.length] + 12 * (1 + Math.floor(combo / ch.length) % 2) + (tier === 2 ? 12 : 0);
    tone({ t, f: hz(n), type: tier ? 'square' : 'triangle', dur: 0.09 + tier * 0.06, vol: 0.055 + tier * 0.03, cut: 5200, cut2: 1400, send: 0.2 });
    noise({ t, dur: 0.05 + tier * 0.03, vol: 0.05 + tier * 0.05, f: 3000 + tier * 1500, type: 'bandpass', q: 1.2 });
    if (tier === 2) tone({ t: t + 0.03, f: hz(n + 7), dur: 0.22, vol: 0.09, send: 0.3 });
  });
  S.chargeOn = on(t => {
    S.chargeOff();
    const g = c.createGain(), f = c.createBiquadFilter(), a = c.createOscillator(), b = c.createOscillator();
    a.type = 'triangle'; b.type = 'sine'; f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 1.6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.075, t + .085);
    a.connect(f); b.connect(f); f.connect(g); g.connect(sfx); a.frequency.value = 90; b.frequency.value = 91; a.start(t); b.start(t); chg = { g, f, a, b };
    tone({ t, f: 480, f2: 98, slide: .085, dur: .22, vol: .23, type: 'triangle', fm: 2, fmA: .46 });
    noise({ t, dur: .15, vol: .055, f: 2300, f2: 600, type: 'bandpass' });
  });
  S.charge = v => {
    if (!chg || !c) return;
    const t = c.currentTime, f = 105 + 245 * v * v;
    chg.a.frequency.setTargetAtTime(f, t, .032);
    chg.b.frequency.setTargetAtTime(f * 1.5 + 3 + 4 * v, t, .03);
    chg.f.frequency.setTargetAtTime(450 + 1950 * v, t, .04);
    chg.g.gain.setTargetAtTime(v >= 1 ? .035 : .058 + v * .035, t, .07);
    // 最低ため量を超えた瞬間を耳でも知らせる。満タンへの飛び越しでは鳴らさない。
    if (!chg.ready && v >= GK.P.hold.minRelease) {
      chg.ready = true;
      if (v < 1) tone({ t, f: 660, f2: 990, slide: .04, dur: .22, vol: .089, send: .2 });
    }
  };
  S.chargeOff = () => { if (!chg || !c) return; const q = chg, t = c.currentTime; chg = null; q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, 0.015); q.a.stop(t + 0.12); q.b.stop(t + 0.12); };
  S.full = on(t => { tone({ t, f: 1568, dur: 0.16, vol: 0.09, send: 0.3 }); tone({ t: t + 0.05, f: 2093, dur: 0.24, vol: 0.09, send: 0.3 }); });
  S.burst = on((t, p) => {
    tone({ t, f: 1180, f2: 310, slide: .055, dur: .135, vol: .15, fm: 1.5, fmA: .7 });
    noise({ t, dur: 0.42 + p * 0.35, vol: 0.34 + p * 0.16, f: 700, f2: 5200, type: 'bandpass', q: 0.6, send: 0.15 });
    tone({ t, f: 90 + 60 * p, f2: 420 + 420 * p, slide: 0.16, dur: 0.3, vol: 0.24, type: 'sawtooth', cut: 2600, cut2: 500 });
    tone({ t, f: 130, f2: 38, dur: 0.34, vol: 0.5 });
  });
  S.dud = on(t => { tone({ t, f: 520, f2: 880, dur: 0.12, vol: 0.1, type: 'triangle' }); noise({ t, dur: 0.12, vol: 0.07, f: 2400, type: 'bandpass' }); });
  S.smash = on((t, big) => {
    A.duck(big ? 0.35 : 0.6, big ? 0.35 : 0.16);
    noise({ t, dur: big ? 0.5 : 0.2, vol: big ? 0.75 : 0.5, f: 2600, f2: 700, type: 'bandpass', q: 0.5, send: big ? 0.3 : 0.1 });
    tone({ t, f: big ? 190 : 230, f2: big ? 32 : 60, dur: big ? 0.5 : 0.2, vol: big ? 0.85 : 0.55 });
    const ch = A.chord(); for (let i = 0; i < (big ? 7 : 4); i++) tone({ t: t + 0.012 + i * 0.024, f: hz(ch[i % ch.length] + 24 + 12 * Math.floor(i / ch.length)), dur: 0.24, vol: 0.055, type: 'triangle', send: 0.3 });
  });
  S.hurt = on(t => {
    A.duck(0.15, 0.8);
    noise({ t, dur: 0.3, vol: 0.7, f: 1300, f2: 220, type: 'lowpass', q: 1 });
    tone({ t, f: 310, f2: 58, dur: 0.42, vol: 0.5, type: 'sawtooth', cut: 1900, cut2: 240 }); tone({ t, f: 120, f2: 30, dur: 0.45, vol: 0.7 });
  });
  S.down = on(t => { A.duck(0.05, 1.0); tone({ t, f: 700, f2: 70, dur: 0.55, vol: 0.3, type: 'square', cut: 2200, cut2: 300, send: 0.3 }); noise({ t, dur: 0.6, vol: 0.5, f: 2400, f2: 200, type: 'lowpass', send: 0.3 }); });
  S.star = on((t, n) => {                                  // ごほうびの音なので、曲にうもれさせない。出だしに短い「キラッ」を足す（#032 #165）
    const P = [0, 2, 4, 7, 9], v = GK.P.se.star, m = 84 + (song ? song.key : 0) + P[n % 5] + 12 * (Math.floor(n / 5) % 2);
    tone({ t, f: hz(m), dur: 0.15, vol: v, type: 'triangle', send: 0.2 }); tone({ t, f: hz(m + 12), dur: 0.05, vol: v * 0.5, a: 0.001 });
  });
  S.heart = on(t => [72, 76, 79, 84].forEach((m, i) => tone({ t: t + i * 0.055, f: hz(m + (song ? song.key : 0)), dur: 0.3, vol: 0.11, type: 'triangle', send: 0.4 })));
  S.check = on(t => [79, 84, 88].forEach((m, i) => tone({ t: t + i * 0.05, f: hz(m + (song ? song.key : 0)), dur: 0.32, vol: 0.075, send: 0.5 })));
  // 星を順にめくると一つのフレーズになる。決定は同じ音から和音に開く。
  S.chooseStar = on((t, i, choose) => {
    const key = [72, 74, 76, 79, 81, 84, 86][i] + (song ? song.key : 0);
    const notes = choose ? [0, 7, 12] : [0];
    notes.forEach((k, j) => tone({ t: t + j * .052, f: hz(key + k), dur: choose ? .52 : .26,
      vol: .14 - .025 * j, fm: 2, fmA: .34, send: .22 }));
    if (choose) tone({ t, f: hz(key - 12), f2: hz(key), slide: .09, type: 'triangle', vol: .09, dur: .42 });
  });
  S.ui = on((t, k) => {
    if (k === 'ok') { tone({ t, f: 880, dur: 0.09, vol: 0.14, type: 'triangle' }); tone({ t: t + 0.05, f: 1318, dur: 0.2, vol: 0.14, type: 'triangle', send: 0.3 }); }
    else if (k === 'back') tone({ t, f: 660, f2: 420, dur: 0.12, vol: 0.13, type: 'triangle' });
    else tone({ t, f: 1046, dur: 0.045, vol: 0.09, type: 'triangle' });
  });
  S.go = on(t => { crash(t, 1.5, sfx); tone({ t, f: 65, f2: 32, dur: 0.7, vol: 0.6 }); [72, 79, 84, 88].forEach((m, i) => tone({ t: t + i * 0.045, f: hz(m + (song ? song.key : 0)), dur: 0.5, vol: 0.09, type: 'triangle', send: 0.5 })); });
  S.wave = on((t, big) => { tone({ t, f: big ? 1500 : 1150, f2: big ? 380 : 700, dur: big ? 1.4 : 0.6, vol: big ? 0.13 : 0.06, send: 0.9 }); });
  S.splash = on((t, v) => { noise({ t, dur: 0.55, vol: 0.42 * v, f: 900, f2: 3800, type: 'bandpass', q: 0.4, send: 0.15 }); });
  S.whale = on((t, v) => {
    const k = v || 1;
    tone({ t, f: 74, f2: 168, slide: 0.9, dur: 2.5, vol: 0.42 * k, a: 0.35, type: 'sawtooth', det: [-9, 8], cut: 520, cut2: 210, q: 4, send: 0.8, vib: 0.03, vibF: 4.2 });
    tone({ t: t + 0.55, f: 330, f2: 118, dur: 1.9, vol: 0.13 * k, a: 0.3, send: 0.9, vib: 0.02 });
    noise({ t, dur: 2.0, vol: 0.13 * k, a: 0.4, f: 240, type: 'lowpass', send: 0.4 });
  });
  S.thump = on((t, v) => { tone({ t, f: 78, f2: 36, dur: 0.24, vol: 0.62 * v }); tone({ t: t + 0.17, f: 64, f2: 32, dur: 0.22, vol: 0.42 * v }); });
  S.warn = on(t => { tone({ t, f: 740, dur: 0.07, vol: 0.1, type: 'square', cut: 3000 }); tone({ t: t + 0.1, f: 740, dur: 0.07, vol: 0.1, type: 'square', cut: 3000 }); });
  S.pass = on((t, v) => noise({ t, dur: 0.2, vol: 0.13 * v, f: 500, f2: 1500, type: 'bandpass', q: 0.8 }));
  // 星たちの歓声：よい行いは必ずほめる（#095）
  S.cheer = on((t, v) => { for (let i = 0; i < 18; i++) { const d = Math.random() * 0.45, f = U.R(620, 1250); tone({ t: t + d, f, f2: f * U.R(1.25, 1.7), dur: U.R(0.25, 0.6), vol: 0.024 * v, a: 0.03, type: 'triangle', send: 0.4, vib: 0.02, vibF: U.R(6, 10) }); } noise({ t, dur: 1.2, vol: 0.05 * v, a: 0.12, f: 1500, type: 'bandpass', q: 0.5 }); });
  S.fanfare = on(t => {
    A.duck(0.25, 2.2); crash(t, 2, sfx);
    const k = song ? song.key : 0;
    [[0, 72], [0.11, 74], [0.22, 76], [0.33, 79], [0.5, 84], [0.5, 79], [0.5, 76], [0.72, 86], [0.86, 88], [0.86, 84], [0.86, 79]].forEach(([d, m], i) => tone({ t: t + d, f: hz(m + k), type: 'sawtooth', det: [-6, 6], dur: i > 7 ? 1.1 : 0.24, vol: 0.075, cut: 3400, sus: i > 7, send: 0.4 }));
  });
  // 拍ステージ：プレイヤーが通った輪が、主旋律を鳴らす
  A.note = (time, m, len, good, edge) => {
    if (!c || c.state !== 'running') return;
    const t = Math.max(c.currentTime, T0 + time), f = hz(m + (song ? song.key : 0)), dur = len * 2 * A.stepDur();
    tone({ t, f, type: 'sawtooth', det: [-8, 8], dur, vol: good ? 0.1 : 0.075, a: 0.006, sus: true, cut: good ? 5200 : 3000, q: 1.2, out: musIn, send: 0.35, vib: 0.006 });
    tone({ t, f: f * 2, dur: 0.18, vol: 0.09, type: 'triangle', out: musIn, send: 0.4 });
    if (good) tone({ t, f: f * 1.5, type: 'sawtooth', dur: dur * 0.8, vol: 0.032, sus: true, cut: 3000, out: musIn, send: 0.3 });
    if (edge) tone({ t: t + 0.03, f: f * 4, type: 'triangle', dur: 0.32, vol: 0.05, out: musIn, send: 0.6 });
  };
})();
