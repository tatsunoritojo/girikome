'use strict';
// 自機専用のデータ。取得した順番にかかわらず、表示する星は常に現在の選択から決める。
(function () {
  const U = GK.U, X = GK.X, bank = new Map(), key = 'girikome.star';
  const cleared = () => U.save.cleared > 0 || !!U.save.ach.c4;
  const list = [
    ['もち星', '#ffba52', 'くるんと巻いた星の先と、背中のうずまき。'],
    ['波乗り星', '#49ebdf', '青緑の翼に、朝日をのせて。'],
    ['飛ばし屋', '#ff786a', '赤いベルトと、お気に入りのゴーグル。'],
    ['夜の種', '#c699ff', '琥珀の中に、小さな三日月。'],
    ['プカ', '#7cd4ff', '大くじらの鼓動を、背中のハートに。', cleared, '5面「巨」をクリア'],
    ['カノン', '#ffe2a1', '金の鈴をゆらす、音符の翼。', () => cleared() && U.save.ach.melody, '5面クリアと、4面で「名演奏」（音を90%以上）'],
    ['カイキ', '#ff9757', '燃える炎の中心に、黒い太陽。', () => GK.ACH.every(a => U.save.ach[a.id]), '彗星座の星を16個すべてともす']
  ].map(([name, color, desc, open = () => true, how], i) => ({ id: 'ABCDEFG'[i], name, color, desc, open, how }));

  let chosen = list[0];
  const Stars = GK.Stars = {
    list, current: () => chosen,
    init() {
      try {
        const id = localStorage.getItem(key);
        chosen = list.find(s => s.id === id && s.open()) || list[0];
      } catch { /* 保存できない環境では今回だけ */ }
      load(chosen);
    },
    choose(s) {
      if (!s.open() || !bank.get(s.id)?.vao) return false;
      chosen = s;
      try { localStorage.setItem(key, s.id); } catch { /* 今回だけ */ }
      return true;
    },
    status: s => bank.get(s.id)?.status,
    load
  };

  function refresh(id) {
    const menu = GK.UI.menu;
    if (menu?.cls === 'stars' && list[menu.sel].id === id) menu.look(menu.sel);
  }
  function fail(id, e) {
    bank.set(id, { status: 'failed' });
    X.missing.push('星 ' + id + ' を読み込めませんでした。' + e);
    refresh(id);
  }
  function load(s) {
    if (bank.has(s.id)) return;
    bank.set(s.id, { status: 'loading' });
    const script = document.createElement('script');
    script.src = 'stars/' + s.id + '.js';
    script.onerror = () => { script.remove(); fail(s.id, script.src); };
    script.onload = () => script.remove();
    document.head.appendChild(script);
  }

  // file: でも動くよう、圧縮したデータを1体ずつスクリプトとして読む。
  Stars.unpack = async (id, data) => {
    try {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const raw = new Uint8Array(await new Response(stream).arrayBuffer());
      const start = raw.indexOf(10) + 1;
      const model = JSON.parse(new TextDecoder().decode(raw.subarray(0, start)));
      const end = start + model.vertices * 72;
      const gl = X.gl, vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buffer = (target, b) => {
        gl.bindBuffer(target, gl.createBuffer());
        gl.bufferData(target, b, gl.STATIC_DRAW);
      };
      buffer(gl.ARRAY_BUFFER, raw.subarray(start, end));
      buffer(gl.ELEMENT_ARRAY_BUFFER, raw.subarray(end));
      const attr = (i, type, offset) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, type, true, 72, offset);
      };
      attr(0, gl.SHORT, 0); attr(1, gl.BYTE, 6); attr(2, gl.UNSIGNED_BYTE, 9);
      for (let i = 0; i < 6; i++) {
        attr(3 + i * 2, gl.SHORT, 12 + i * 10);
        attr(4 + i * 2, gl.BYTE, 18 + i * 10);
      }
      gl.bindVertexArray(null);
      for (const n of model.nodes) {
        n.weights = new Float32Array(6);
        n.rotation = new Float32Array([0, 0, 0, 1]);
        n.translation = new Float32Array(n.pos || [0, 0, 0]);
      }
      bank.set(id, Object.assign(model, { vao, status: 'ready' }));
      refresh(id);
    } catch (e) { fail(id, e); }
  };

  // GLB の線形補間。鈴の回転は補間した四元数を頂点側で正規化する。
  function sample(track, t, dst) {
    const [times, values] = track, n = values.length / times.length;
    let j = 0;
    while (j + 1 < times.length && times[j + 1] <= t) j++;
    const k = Math.min(j + 1, times.length - 1);
    const f = j === k ? 0 : U.sat((t - times[j]) / (times[k] - times[j]));
    for (let i = 0; i < n; i++) dst[i] = U.lerp(values[j * n + i], values[k * n + i], f);
  }
  Stars.pose = (s, state, dt) => {
    const m = bank.get(s.id);
    if (!m?.vao) return null;
    if (m.state !== state) { m.time = 0; m.state = state; }
    const clip = m.clips[state];
    m.time = clip.loop ? (m.time + dt) % clip.duration : Math.min(clip.duration, m.time + dt);
    for (const n of m.nodes) {
      n.visible = !n.show || n.show.includes(state);
      if (!n.visible) continue;
      const tracks = n.tracks[state];
      n.weights.fill(0);
      if (tracks) for (const path in tracks) sample(tracks[path], m.time, n[path]);
    }
    for (const mat of m.materials) {
      const g = mat.glow, p = g?.pulse;
      const pulse = p?.state === state ? p.amount * Math.sin(m.time * p.hz * U.TAU) : 0;
      mat.gain = (g?.[state] ?? 1) * (1 + pulse);
    }
    return m;
  };
})();
