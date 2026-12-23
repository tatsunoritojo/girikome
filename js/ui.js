'use strict';
/* ギリギリコメット : HUD・メニュー・リザルト（文字はすべて DOM） */
(function () {
  const U = GK.U, I = GK.Input, A = GK.A;
  const UI = GK.UI = { menu: null };
  const $ = id => document.getElementById(id);
  const cache = {};
  const text = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
  const css = (id, k, v) => { const c = id + k; if (cache[c] !== v) { cache[c] = v; $(id).style.setProperty(k, v); } };
  const cls = (id, c, on) => { const k = id + '.' + c; if (cache[k] !== !!on) { cache[k] = !!on; $(id).classList.toggle(c, !!on); } };

  // ───────── 文字ポップ ─────────
  const pops = []; let pi = 0;
  UI.init = () => {
    for (let i = 0; i < 14; i++) { const d = document.createElement('div'); d.className = 'pop'; $('pops').appendChild(d); pops.push(d); }
    const sc = $('screen');
    const idx = e => { const li = e.target.closest && e.target.closest('[data-i]'); return li ? +li.dataset.i : -1; };
    sc.addEventListener('pointermove', U.safe(e => { const m = UI.menu, k = idx(e); if (e.pointerType !== 'touch' && m && m.items && k >= 0 && k !== m.sel) { pick(m, k); } }));
    sc.addEventListener('click', U.safe(e => {
      const m = UI.menu, k = idx(e), b = e.target.closest && e.target.closest('[data-do]'); if (!m || !m.items) return;
      if (b?.dataset.do === 'stars') { A.sfx.ui('ok'); UI.stars(); return; }
      if (b?.dataset.do === 'turn') { m.rear = !m.rear; mark(); A.sfx.ui('move'); return; }
      if (b) { GK.wake(); if (b.dataset.do === 'back') { A.sfx.ui('back'); m.back(); } else decide(true); return; }
      if (k < 0) return; GK.wake();
      if (m.look && k !== m.sel) { pick(m, k); return; }   // 中身を読む画面では、1回目のタッチは選ぶだけ
      m.sel = k; mark(); decide(true);
    }));
    $('btn-pause').addEventListener('click', U.safe(() => GK.pause()));
  };
  UI.graze = (p, thin, sub) => {
    // 横画面では自機と反対側に、縦画面では進路より上に出す（#035）。
    const X = GK.X, q = X.project(p.x, p.y, 0);
    if (!q) return;
    const wide = X.W > X.H;
    const x = wide ? X.W * (q[0] < X.W / 2 ? .78 : .22) : X.W / 2;
    const y = wide ? U.clamp(q[1], X.H * .42, X.H * .55) : X.H * .34;
    UI.pop(thin ? 'かみひとえ！' : sub ? 'ギリギリ！' : 'ギリ', sub ? 'just' : 'near', x, y, sub);
  };
  UI.pop = (t, c, x, y, sub) => {
    const group = c === 'near' ? 'just' : c;
    const same = pops.find(q => q.dataset.group === group), d = same || pops[pi++ % pops.length];
    d.dataset.group = group; d.className = 'pop';   // 同じ種類の文字は重ねず、置きかえる
    d.textContent = t; if (sub) { const e = document.createElement('small'); e.textContent = sub; d.appendChild(e); } d.style.left = x.toFixed(0) + 'px'; d.style.top = y.toFixed(0) + 'px';
    void d.offsetWidth; d.className = 'pop on ' + c;
  };
  UI.toast = (t, s) => {
    const d = document.createElement('div'); d.className = 'toast'; const b = document.createElement('b'), q = document.createElement('span'); b.textContent = t; q.textContent = s || ''; d.append(b, q);
    $('toasts').appendChild(d); setTimeout(() => d.remove(), 3600);
  };
  UI.accent = c => document.documentElement.style.setProperty('--ac', c);

  // ───────── HUD：遊びやすく、面白くなる物だけを出す（#252） ─────────
  UI.hud = G => {
    const on = G.mode === 'play' || G.mode === 'dead'; cls('hud', 'on', on);
    cls('toasts', 'low', G.mode === 'clear' || G.mode === 'ending');
    // タイトルの星はコース上を飛ぶ。タップ領域だけを投影位置に追従させる。
    if (UI.menu?.cls === 'title') {
      const q = GK.X.project(G.p.x, G.p.y, 0);
      if (q) $('flying-star').style.transform = 'translate(' + q[0] + 'px,' + q[1] + 'px) translate(-50%,-50%)';
    }
    if (!on) return;
    const p = G.p, st = G.st;
    text('hearts', '♥'.repeat(Math.max(0, p.hp)) + '♡'.repeat(Math.max(0, p.hpMax - p.hp))); cls('hearts', 'low', p.hp === 1);
    css('prog-fill', 'width', (U.sat(p.s / GK.W.len) * 100).toFixed(1) + '%');
    text('score-v', GK.lifeText(G.score));
    const m = G.mult * G.rate(); cls('combo', 'on', m > 1.04); text('mul-n', '×' + m.toFixed(1)); cls('combo', 'hot', m >= 4); cls('combo', 'max', m >= 9);
    text('combo-n', 'ギリギリ ×' + G.mult.toFixed(1) + (st.id === 'beat' ? '' : '　はやさ ×' + G.rate().toFixed(1))); css('combo-bar', 'width', (U.sat(G.comboT / GK.P.graze.comboTime) * 100).toFixed(0) + '%');
    // 手の届く目標：つぎの評価。いちばん上まで行ったら、自己ベスト（#023）
    const best = U.save.best[G.stage], R = st.rank, k = GK.rankOf(G.stage, G.score), top = k >= R.length - 1, a = R[k], b = top ? Math.max(best, a + 1) : R[k + 1];
    css('goal-bar', 'width', (U.sat((G.score - a) / (b - a)) * 100).toFixed(0) + '%');
    text('goal-t', !top ? 'つぎの「' + GK.RANKS[k + 1] + '」まで ' + GK.lifeText(b - G.score) : G.score < best ? '自己ベストまで ' + GK.lifeText(best - G.score) : '「' + GK.RANKS[k] + '」 たっせい！');
    const q = G.pace; text('pace', q === null || q === undefined ? '' : 'ベストより ' + (q >= 0 ? '＋' : '−') + GK.lifeText(Math.abs(q))); cls('pace', 'behind', q < 0);
    text('star-n', String(G.starN)); text('star-a', ' / ' + GK.W.starTotal); text('gem-n', '◆ ' + G.gemN + ' / ' + GK.W.gemTotal);
    if (st.id === 'beat') { text('star-t', 'かなでた音 ' + G.noteN + ' / ' + GK.W.noteTotal); }
    else {                                                                  // 手の届く目標を目の前に吊るす（#023）
      const need = Math.ceil(GK.W.starTotal * GK.P.cardStars) - G.starN;
      text('star-t', G.fullS ? 'ぜんぶ とった！' : need > 0 && G.stage < 4 ? '強化2枚まで あと' + need : !G.missS ? 'とりこぼし なし！' : G.stage < 4 ? '強化2枚 かくとく！' : '');
    }
  };
  UI.bump = () => { const e = $('mul-n'); e.className = ''; void e.offsetWidth; e.className = 'bump'; };   // ギリギリで上がった瞬間を見せる
  UI.stage = (i, st) => {
    text('prog-k', st.kanji); UI.accent(st.color);
    $('scard').innerHTML = '<span>' + (i + 1) + '</span><b>' + st.kanji + '</b><div><em>' + st.yomi + '</em><p>' + st.theme + '</p></div>';
    const d = $('scard'); d.className = ''; void d.offsetWidth; d.className = 'on';
  };
  const dev = () => I.gyro.on ? 4 : I.touch ? 3 : I.padSeen && !I.pointer ? 2 : I.pointer ? 1 : 0;
  const btn = () => [I.keyName(I.binds.act[0] || 'Space'), 'クリック', 'ボタン', '画面の右がわ', '画面'][dev()];
  const HINT = {
    move: () => ['矢印キー か WASD で うごく', 'マウスで うごく', 'スティックで うごく', '画面の左がわを なぞって うごく', 'スマホを かたむけて うごく'][dev()],
    graze: () => '<b class="hit">赤</b>は ぶつかる。<b class="near">オレンジ</b>は 高得点',
    mult: () => '<b>ギリギリ</b>なら 一発で まんたん。<b>倍率</b>も ぐんと上がる',
    gem1: () => '<b class="gem">宝石</b>を こわそう！　<b>' + btn() + '</b> を ながおし',
    gem2: () => 'そのまま <b>ギュッ</b>… 宝石に むかって',
    gem3: () => 'いま！　<b>はなして パッ！</b>',
    brake: () => 'おちるほど速くなる。<b>' + btn() + '</b> の ながおしが ブレーキ',
    glass: () => 'ガラスの床！　ためて、<b>パッ</b> で つきやぶれ',
    dark: () => '<b>かすめる</b>と 光がひろがる。<b>パッ</b> なら、もっと',
    beat: () => '輪をくぐると 音がなる。<b>あなたがメロディ</b>',
    beatgem: () => '拍にあわせて <b>パッ！</b>',
    wall: () => '<b>' + btn() + '</b> を おして はなせ！　<b>パッ</b>で つきやぶれ',
    lunge: () => '突っこんでくる！　ひきつけて <b>パッ！</b>',
    final1: () => '<b class="big">ギュッ！</b><br>' + btn() + ' を ながおし',
    final2: () => '<b class="big">はなせ！！</b>'
  };
  UI.hint = id => { if (cache.hint === id) return; cache.hint = id; const h = $('hint'); if (id) h.innerHTML = HINT[id](); h.className = id ? 'on ' + id : ''; };

  // ───────── メニューの土台 ─────────
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function draw() {
    const m = UI.menu, s = $('screen'); document.body.classList.toggle('menu', !!m);   // カーソルはメニュー中だけ出す
    if (!m) { s.className = ''; s.innerHTML = ''; document.body.dataset.m = ''; return; }
    s.className = 'on ' + (m.cls || ''); document.body.dataset.m = m.cls || '';
    s.innerHTML = (m.head || '') + '<ul class="' + (m.row ? 'row' : 'list') + '">' + (m.pre || '') + m.items.map((q, i) =>
      '<li data-ui data-i="' + i + '" class="' + (q.off ? 'off' : '') + '"' + ' style="' + (q.col ? '--c:' + q.col + ';' : '') + (q.at ? 'left:' + q.at[0] + '%;top:' + q.at[1] + '%' : '') + '">' + (q.html || '<span>' + esc(q.label) + '</span>') + (q.val ? '<em>' + esc(q.val()) + '</em>' : '') + '</li>').join('') + '</ul>' + (m.look ? '<div class="info"></div>' : '<p class="help"></p>') + (m.foot || '');
    mark();
  }
  function mark() {
    const m = UI.menu; if (!m || !m.items) return; const s = $('screen'); if (m.look) m.look(m.sel);
    s.querySelectorAll('[data-i]').forEach((e, i) => e.classList.toggle('sel', i === m.sel));
    const h = s.querySelector('.help'), q = m.items[m.sel]; if (h && q) h.textContent = q.help || '';
  }
  function pick(m, i) {
    m.sel = i;
    if (m.cls === 'stars' || m.cls === 'select') m.arrival = 0;
    if (m.cls === 'stars') A.sfx.chooseStar(i, false);
    else A.sfx.ui('move');
    mark();
  }
  function decide(click) {
    const m = UI.menu, q = m && m.items[m.sel]; if (!q) return;
    if (q.off) { A.sfx.ui('back'); return; }
    if (q.adj && !q.act) { q.adj(1, true); A.sfx.ui('move'); draw(); return; }
    if (m.cls === 'stars') { A.sfx.chooseStar(m.sel, true); I.rumble(.1, .32, 48); }
    else A.sfx.ui('ok');
    q.act();
  }
  UI.open = m => { m.sel = m.sel || 0; UI.menu = m; I.capture = null; draw(); I.release(); };
  UI.close = () => { UI.menu = null; draw(); };
  UI.redraw = draw;
  // 戻り値 true ＝ メニューが入力を使った
  UI.update = dt => {
    const m = UI.menu, h = I.hit; if (!m) return false;
    if (m.arrival !== undefined) m.arrival = Math.min(1, m.arrival + dt * 2.5);
    if (m.cls === 'stars') {
      if (h.up || h.down) { m.rear = !m.rear; mark(); A.sfx.ui('move'); }
      m.turn = U.damp(m.turn, m.rear ? Math.PI : 0, 10, dt);
    }
    if (m.update) { m.update(dt, h); return true; }
    const n = m.items.length, prev = m.row ? 'left' : 'up', next = m.row ? 'right' : 'down';
    let d = 0; if (h[prev]) d = -1; if (h[next]) d = 1;
    if (m.row && !d && m.cls !== 'stars') { if (h.up) d = -1; if (h.down) d = 1; }
    if (m.items[0].at) d = step2(m, (h.right ? 1 : 0) - (h.left ? 1 : 0), (h.down ? 1 : 0) - (h.up ? 1 : 0));
    if (d) pick(m, (m.sel + d + n) % n);
    const q = m.items[m.sel];
    if (!m.row && q && q.adj && (h.left || h.right)) { q.adj(h.right ? 1 : -1); A.sfx.ui('move'); draw(); }
    if (h.pause || h.back || (h.padB && m.back)) { A.sfx.ui('back'); if (m.back) m.back(); else decide(); }
    else if (h.act ? !h.click || m.cls === 'title' : h.click && m.cls === 'title') decide();   // 余白を押して決定になるのはタイトルだけ
    return true;
  };

  // 星図の上を、押した向きにいちばん近い星へ移る
  const step2 = (m, x, y) => {
    if (!x && !y) return 0; const a = m.items[m.sel].at; let best = 1e9, k = m.sel;
    m.items.forEach((q, i) => { const dx = q.at[0] - a[0], dy = (q.at[1] - a[1]) * 0.55, f = dx * x + dy * y; if (i === m.sel || f <= 0.01) return; const v = f + Math.abs(dx * y - dy * x) * 2.2; if (v < best) { best = v; k = i; } });
    return k - m.sel;
  };

  // ───────── 惑星を置く場所 ─────────
  UI.dim = () => UI.menu && UI.menu.dim || 0;
  const orb = (i, x, y, r, a, q) => { q = q || GK.planet(i); return { x, y, r, a, type: i, land: q.land, ring: q.ring, moon: q.moon, core: q.core, glow: q.glow || 0, col: U.col(GK.STAGES[i].color) }; };
  UI.orbs = () => {
    const m = UI.menu; if (!m) return [];
    return [...$('screen').querySelectorAll('.orb')].map(e => {
      const b = e.getBoundingClientRect(), i = +e.dataset.s;
      const entry = e.classList.contains('globe') ? 1 - .09 * (1 - m.arrival) ** 3 : 1;
      const radius = b.width * (m.cls === 'select' ? .5 : .4) * entry;
      return orb(i, b.left + b.width / 2, b.top + b.height / 2, radius, +e.dataset.a || 1, m.orb && m.orb());
    });
  };

  // スマホの設定にだけ出す。
  const how = () => ({ label: 'うごかしかた', val: () => U.save.opt.gyro ? 'かたむける' : 'ゆびで なぞる', adj: () => I.setGyro(!U.save.opt.gyro), help: '「かたむける」なら、ギュッは 画面の どこを押しても できます' });
  // 外から持ってきた曲の作者（ライセンスの条件なので、必ず出す）
  const credit = () => GK.B.credits().map(q => '<p>' + (q.t.length ? esc(q.t.join('、')) + '<br>' : '') + esc(q.by) + '<br><small>' + esc(q.u + (q.l ? '　' + q.l : '')) + '</small></p>').join('');

  // ───────── タイトル ─────────
  UI.title = () => {
    $('scard').className = '';
    const sv = U.save, st = GK.STAGES, first = sv.plays === 0;
    const items = [{ label: first ? 'はじめる' : sv.reached > 0 && sv.reached < 5 ? '続きから　' + (sv.reached + 1) + '面' : 'はじめから', help: first ? '1面「掠」からスタート' : sv.reached > 0 && sv.reached < 5 ? (sv.reached + 1) + '面「' + st[sv.reached].kanji + '」から再開' : '1面「掠」からスタート', act: () => GK.go(sv.reached < 5 ? sv.reached : 0) }];
    const parts = st.reduce((a, s, i) => a + GK.planet(i).n, 0), open = GK.SKINS.map((s, i) => s.open() ? i : -1).filter(i => i >= 0);
    items.push({ label: '星を選ぶ', help: '選択中　' + GK.Stars.current().name, act: UI.stars });
    items.push({ label: 'ステージを選ぶ', help: '惑星のかけら　' + parts + ' / 20', act: UI.select });
    if (!first) items.push({ label: '彗星座', help: '灯した星　' + GK.ACH.filter(a => sv.ach[a.id]).length + ' / ' + GK.ACH.length, act: UI.ach });
    if (open.length > 1) items.push({ label: 'すがた', val: () => GK.SKINS[sv.skin].name, adj: d => { sv.skin = open[(open.indexOf(sv.skin) + d + open.length) % open.length]; U.store(); GK.dress(); GK.G.p.spinV = 26; }, help: '左右で きがえます（' + open.length + ' / ' + GK.SKINS.length + '）' });
    items.push({ label: '設定', help: '音量・画質・振動・操作方法', act: () => UI.options(UI.title) });
    const by = GK.B.credits().map(q => q.by);
    UI.open({ cls: 'title', items, head: '<div class="logo"><small lang="en">GIRI GIRI COMET</small><h1><span>ギリギリ</span><span>コメット</span></h1><p>' + st[0].theme + '</p></div><div id="flying-star" data-ui data-do="stars" title="星を選ぶ"></div>', foot: by.length ? '<p class="cred">音楽　' + esc(by.join('、')) + '</p>' : '', back: () => { UI.menu.sel = 0; mark(); } });
  };
  // 顔を描く領域もほかのメニューと同じ単位でレイアウトする。
  UI.portrait = el => {
    if (!UI.menu || UI.menu.cls === 'title') return null;
    el ||= $('screen').querySelector('.portrait');
    if (!el) return null;
    const b = el.getBoundingClientRect(), { W, H } = GK.X;
    return [(2 * b.left + b.width) / W - 1, 1 - (2 * b.top + b.height) / H, b.width / W, b.width / H];
  };

  // 星の列もゲーム本編のモデルで描く。選択画面を初めて開いたときに残りを読み込む。
  const lock = '<svg class="lock" viewBox="0 0 32 36" aria-label="未解放"><path d="M7 16V12a9 9 0 0 1 18 0v4" fill="none" stroke="currentColor" stroke-width="5"/><rect x="2" y="14" width="28" height="20" rx="5" fill="currentColor"/><circle cx="16" cy="23" r="4" fill="#14244c"/><path d="M16 23v6" stroke="#14244c" stroke-width="3"/></svg>';
  const turn = '<svg viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5C-5 6 0 20 16 19S36 7 22 6M8 1l6 4-4 6"/></svg>';
  const section = (name, label) => '<h2>' + name + '<small lang="en">' + label + '</small></h2><b class="back" data-ui data-do="back">戻る</b>';
  const serial = i => String(i + 1).padStart(2, '0');
  UI.stars = () => {
    const S = GK.Stars, sel = S.list.indexOf(S.current());
    UI.open({
      cls: 'stars', row: true, sel, back: UI.title, turn: 0, rear: false, arrival: 0,
      head: section('星を選ぶ', 'COMET') + '<div class="portrait" data-ui data-do="turn" title="回転"></div>',
      items: S.list.map((s, i) => ({
        off: !s.open(), col: s.color, html: '<i class="face" aria-label="' + s.name + '"></i>' + (s.open() ? '' : lock),
        act() { if (S.choose(s)) { GK.dress(); UI.title(); } }
      })),
      look(i) {
        const s = S.list[i];
        S.load(s);
        const status = S.status(s), ready = status === 'ready' && GK.X.canStar;
        this.items[i].off = !s.open() || !ready;
        const hint = !GK.X.canStar || status === 'failed' ? '星を読み込めませんでした。再読み込みしてください'
          : !ready ? '読み込み中…' : s.open() ? s.desc : s.how + 'で解放';
        $('screen').querySelector('.info').innerHTML =
          '<small class="index">' + serial(i) + '<span> / ' + serial(S.list.length - 1) + '</span></small>'
          + '<h3>' + s.name + '</h3><p>' + hint + '</p>'
          + '<div class="do"><b data-ui data-do="turn">' + turn + (this.rear ? '正面を見る' : '背面を見る') + '</b>'
          + (s.open() && ready ? '<b data-ui data-do="go">この星にする</b>' : '') + '</div>';
      }
    });
    S.list.forEach(S.load);
  };
  UI.faces = () => $('screen').querySelectorAll('.face');

  const foot = (go, back) => '<div class="do">' + (go ? '<b data-ui data-do="go">' + go + '</b>' : '') + '<b data-ui data-do="back">' + back + '</b></div>';
  UI.select = () => {
    const sv = U.save, st = GK.STAGES, pl = st.map((s, i) => GK.planet(i));
    UI.open({
      cls: 'select', row: true, arrival: 0, sel: Math.min(GK.G.lastStage ?? sv.reached, 4), back: UI.title,
      head: section('ステージを選ぶ', 'STAGE') + '<i class="orb globe"></i>',
      items: st.map((s, i) => ({
        off: i > sv.reached, act: () => GK.go(i, false, true),
        html: '<i class="orb" data-s="' + i + '" data-a="' + (i <= sv.reached ? 1 : .48) + '"></i>'
          + '<span>' + serial(i) + (i <= sv.reached ? '　' + s.kanji : lock) + '</span>'
          + '<i class="progress" style="--done:' + 25 * pl[i].n + '%"></i>'
      })),
      look(i) {
        const s = st[i], q = pl[i], k = GK.rankOf(i, sv.best[i]), nx = s.rank[k + 1], sk = GK.SKINS[i + 1];
        const root = $('screen'), info = root.querySelector('.info'), globe = root.querySelector('.globe');
        globe.dataset.s = i;
        const num = '<small class="index">' + serial(i) + '<span> / ' + serial(st.length - 1) + '</span></small>';
        if (i > sv.reached) {
          info.innerHTML = num + '<h3>未解放</h3><p>' + i + '面「' + st[i - 1].kanji + '」をクリアすると解放</p>';
          return;
        }
        const record = sv.best[i] > 0 ? '<span>自己ベスト　' + GK.lifeText(sv.best[i]) + '（' + GK.RANKS[k] + '）</span>' + (nx ? '<span>次の評価まで ' + GK.lifeText(nx - sv.best[i]) + '</span>' : '') : '記録なし';
        const values = [q.core ? '達成' : '未達成', q.landN + ' / ' + q.landT, q.ringN + ' / ' + q.ringT, q.moon ? '達成' : '未達成'];
        info.innerHTML = num + '<h3>' + esc(s.planet) + '<small>' + s.kanji + '　' + s.yomi + '</small></h3><p class="record">' + record + '</p>'
          + '<dl class="parts">' + GK.PARTS.map((r, n) => '<div' + (q.has[n] ? ' class="on"' : '') + '><dt>' + r.name + '</dt><dd>' + r.how(i) + '</dd><dd>' + values[n] + '</dd></div>').join('') + '</dl>'
          + '<p class="reward">' + (q.n === 4 ? '惑星完成　すがた「' + sk.name + '」を獲得' : '4つ集めて、すがた「' + sk.name + '」を解放') + '</p>'
          + '<div class="do"><b data-ui data-do="go">この惑星へ</b></div>';
      }
    });
  };
  // 彗星座：線がつながり、頭と尾がそろうと、彗星の絵が浮かびあがる
  UI.ach = () => {
    const sv = U.save, A0 = GK.ACH, on = a => !!sv.ach[a.id], xy = a => [(a.x - 0.585) / 0.375 * 100, (a.y - 0.235) / 0.53 * 100], n = A0.filter(on).length;
    const HEAD = [0, 1, 2, 3, 4], TAIL = [0, 5, 6, 7, 9, 11, 13, 15, 14, 12, 10, 8, 4], done = l => l.filter(i => on(A0[i])).length, poly = (l, c) => '<polygon class="' + c + (done(l) === l.length ? ' on' : '') + '" points="' + l.map(i => xy(A0[i]).join(',')).join(' ') + '"/>';
    const tn = TAIL.slice(1, -1), all = n === A0.length;
    UI.open({
      cls: 'ach', dim: 0.965, back: UI.title, head: '<h2>彗星座<small>' + n + ' / ' + A0.length + '　頭 ' + done(HEAD) + ' / 5　尾 ' + done(tn) + ' / 11</small></h2>',
      pre: '<svg viewBox="0 0 100 100" preserveAspectRatio="none">' + poly(TAIL, 'tail') + poly(HEAD, 'head') + GK.ACH_LINES.map(([a, b]) => { const p = xy(A0[a]), q = xy(A0[b]); return '<line class="' + (on(A0[a]) && on(A0[b]) ? 'on' : '') + '" x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '"/>'; }).join('') + '</svg>',
      items: A0.map(a => ({ at: xy(a), html: '<i class="' + (on(a) ? 'on' : '') + '"></i>', act: () => { } })),
      look(i) { const a = A0[i]; $('screen').querySelector('.info').innerHTML = '<p class="lead"><b>' + a.name + '</b>　' + a.hint + '<span>' + (on(a) ? 'できた' : 'まだ') + '</span></p><p>' + (all ? '彗星座が 完成！　すがた「すいせいの王」を つかえます' : 'ぜんぶ ともすと 彗星が完成し、すがた「すいせいの王」を もらえる') + '</p>' + foot('', 'もどる'); }
    });
  };
  UI.options = back => {
    const o = U.save.opt, cyc = (k, n, f) => (d, wrap) => { o[k] = wrap ? (o[k] + 1) % n : U.clamp(o[k] + d, 0, n - 1); U.store(); if (f) f(); };
    const keep = UI.menu && UI.menu.cls === 'opt' ? UI.menu.sel : 0;
    UI.open({
      cls: 'opt', sel: keep, head: '<h2>音・画面・キー</h2>', back, items: [
        ...(I.phone() ? [how(), { label: 'かたむきの ききめ', val: () => ['よわい', 'ふつう', 'つよい'][o.tilt], adj: cyc('tilt', 3), help: '「つよい」ほど、少し かたむけるだけで 大きく動きます' }] : []),
        { label: '音楽', val: () => '■'.repeat(o.bgm) + '□'.repeat(10 - o.bgm), adj: cyc('bgm', 11, A.volume), help: '左右で 大きさをかえます' },
        { label: '効果音', val: () => '■'.repeat(o.se) + '□'.repeat(10 - o.se), adj: cyc('se', 11, A.volume), help: 'かすめた音や くだいた音の大きさ' },
        { label: 'ゆれ・振動', val: () => ['なし', 'ひかえめ', 'ふつう'][o.shake], adj: cyc('shake', 3), help: '「なし」で画面のゆれと操作時の振動を止めます' },
        { label: 'つよい光', val: () => ['ひかえめ', 'ふつう'][o.flash], adj: cyc('flash', 2), help: 'まぶしい点滅を よわめられます' },
        { label: '上下のうごき', val: () => ['ふつう', 'さかさま'][o.invert], adj: cyc('invert', 2), help: I.phone() ? '上下が 逆に感じるときは「さかさま」にしてください' : '「さかさま」は 飛行機のような操作です' },
        { label: '画質', val: () => ['自動', 'きれい', 'かるい'][o.quality], adj: cyc('quality', 3, GK.quality), help: '動きが カクカクするときは「かるい」に' },
        { label: 'ハートをふやす', val: () => ['しない', '＋3'][o.assist], adj: cyc('assist', 2), help: 'つぎに始めた面から、ハートが3つ多くなります' },
        { label: 'キーをかえる', help: 'どのキーで動かすかを 決めなおせます', act: () => UI.keys(back) },
        { label: 'もどる', help: '', act: back }]
    });
  };
  // 変えたい項目をカーソルで選び、割り当てたいキーを押す方式（#195）
  UI.keys = (back, sel) => {
    const N = { up: '上へ', down: '下へ', left: '左へ', right: '右へ', act: 'ギュッ／決定', pause: 'ひとやすみ' };
    const items = Object.keys(N).map((a, i) => ({
      label: N[a], val: () => I.binds[a].map(I.keyName).join('　'), help: '決定してから、つかいたいキーを押してください',
      act: () => {
        const h = $('screen').querySelector('.help'); if (h) h.textContent = '「' + N[a] + '」に つかうキーを押してください（Esc で やめる）';
        I.capture = code => {
          if (code !== 'Escape' || a === 'pause') {
            const old = I.binds[a][0];
            for (const b in I.binds) if (b !== a && I.binds[b].includes(code)) { I.binds[b] = I.binds[b].filter(c => c !== code); if (!I.binds[b].length) I.binds[b] = [old]; }
            I.binds[a] = [code].concat(I.binds[a].filter(c => c !== code && !Object.keys(I.binds).some(b => b !== a && I.binds[b].includes(c)))).slice(0, 3);
            U.save.binds = I.binds; U.store(); A.sfx.ui('ok');
          } else A.sfx.ui('back');
          UI.keys(back, i);
        };
      }
    }));
    items.push({ label: '最初の設定にもどす', help: 'ぜんぶ 元のキーに もどします', act: () => { I.resetBinds(); UI.keys(back, 6); } });
    items.push({ label: 'もどる', help: 'ゲームパッドは、どのボタンでも「ギュッ」になります', act: () => UI.options(back) });
    UI.open({ cls: 'opt', sel: sel || 0, head: '<h2>キーをかえる</h2>', back: () => UI.options(back), items });
  };
  // ゲームをしていない場面は、必ず止められるように（#178）
  UI.pause = () => {
    A.sfx.ui('back'); A.pause();
    const resume = () => { UI.close(); A.resume(); };
    UI.open({
      cls: 'pause', head: '<h2>ひとやすみ</h2>', back: resume, items: [
        { label: 'つづける', help: 'そのまま 再開します', act: resume },
        { label: 'この面を はじめから', help: '強化は そのままです', act: () => { UI.close(); A.resume(); GK.go(GK.G.stage, true); } },
        { label: '音・画面・キー', help: '音の大きさ、ゆれや点滅、操作のキーを かえられます', act: () => { A.resume(); UI.options(UI.pause); } },
        { label: 'タイトルへ', help: 'たどりついた面は きろくされています', act: () => { UI.close(); A.resume(); GK.toTitle(); } }]
    });
  };

  // ───────── リザルト ─────────
  UI.result = (d, done, again) => {
    const st = GK.STAGES[d.stage], nx = st.rank[d.rank + 1], life = GK.lifeText;
    const row = (n, id) => '<tr><th>' + n + '</th><td id="' + id + '"></td></tr>', ok = fn => () => { UI.menu.update = () => { }; UI.menu.items = null; fn(); };
    const next = { label: d.stage === 4 ? 'つぎへ' : 'つぎの面へ', act: ok(done) }, retry = { label: 'もう一度 ねらう', act: ok(again) };
    const items = d.attack ? [retry, { label: '面をえらぶ', act: ok(() => { GK.toTitle(); UI.select(); }) }, next] : [next, retry];
    const m = {
      cls: 'result', t: 0, shown: false, sel: 0,
      // 今回あつめた分が、その場で惑星に埋まっていく
      orb: () => { const k = U.smooth(0.1, 1.6, m.age = (m.age || 0) + 1 / 60), a = d.p0, b = d.p1, late = k > 0.6; return { core: b.core, land: U.lerp(a.land, b.land, k), ring: U.lerp(a.ring, b.ring, k), moon: late ? b.moon : a.moon, glow: b.land > a.land ? 1.4 * Math.sin(k * Math.PI) : 0 }; },
      update(dt, h) {
        m.t += dt;
        if (!m.shown && (h.act || h.pause || h.back || h.click)) m.t = 9;
        const k = 1 - Math.pow(1 - U.sat(m.t / 0.9), 3);
        const q = (id, v) => { const e = $(id); if (e) e.textContent = v; };
        q('r1', life(d.score * k)); q('r2', life(d.risk * k) + '（' + Math.floor(d.just * k) + '回）'); q('r3', '×' + (1 + (d.mul - 1) * k).toFixed(1)); q('r4', Math.floor(d.stars * k) + ' / ' + d.starTotal + (d.fs && k >= 1 ? '　×' + GK.P.full.star : '')); q('r6', Math.floor(d.gems * k) + ' / ' + d.gemTotal + (d.fg && k >= 1 ? '　×' + GK.P.full.gem : '')); q('r5', d.hits === 0 ? 'むきず！' : d.hits + ' 回');
        if (!m.shown) { if (m.t > 1.0) { m.shown = true; m.t = 1; m.items = items; $('screen').classList.add('done'); $('screen').querySelector('.rank').classList.add('on'); mark(); A.sfx.smash(true); if (d.rank >= 2) A.sfx.cheer(1.4); if (GK.onRank) GK.onRank(); } return; }
        const v = h.left || h.up ? -1 : h.right || h.down ? 1 : 0; if (v) { m.sel = (m.sel + v + items.length) % items.length; mark(); A.sfx.ui('move'); }
        if (m.t > 1.25 && h.act && !h.click) decide();
      }
    };
    UI.menu = m; document.body.dataset.m = 'result'; const s = $('screen'); s.className = 'on result';
    s.innerHTML = '<div class="portrait"></div><div class="rbox"><div class="rk"><i class="orb" data-s="' + d.stage + '"></i><b>' + esc(st.planet) + '</b><small>' + (d.p1.n > d.p0.n ? 'あたらしい かけら：' + GK.PARTS.filter((r, i) => d.p1.has[i] && !d.p0.has[i]).map(r => r.name).join('、') : 'かけら ' + d.p1.n + ' / 4') + '</small></div><table>' + row('ちぢんだ寿命', 'r1') + row('ギリギリの かせぎ', 'r2') + row('さいこう倍率', 'r3') + row('星', 'r4') + row('宝石', 'r6') + row('ぶつかった', 'r5') + '</table><div class="rank" data-r="' + d.rank + '">' + GK.RANKS[d.rank]
      + '<small>' + (d.best ? '自己ベスト こうしん！　＋' + life(d.score - d.old) : d.old > 0 ? '自己ベスト ' + life(d.old) + ' まで あと ' + life(d.old - d.score) : 'はじめての 記録！') + (nx ? '<br>つぎの「' + GK.RANKS[d.rank + 1] + '」まで あと ' + life(nx - d.score) : '') + '</small></div></div><p class="memo">' + esc(st.memo) + '<small>' + esc(st.ref) + '</small></p><ul class="go">'
      + items.map((q, i) => '<li data-ui data-i="' + i + '">' + q.label + '</li>').join('') + '</ul>';
    I.release();
  };
  // ごほうび：3枚から選ぶ。選べることがゲーム性になる（#009）
  UI.cards = (list, left, pick) => {
    UI.open({
      cls: 'cards', row: true, sel: 1, head: '<h2>つよくなろう' + (left > 1 ? '<small>星をたくさん集めたので、2枚えらべます</small>' : '') + '</h2>',
      items: list.map(c => ({ col: c.col, help: c.text, html: '<b>' + c.icon + '</b><span>' + c.name + '</span>', act: () => pick(c) }))
    });
  };
  UI.ending = (total, done) => {
    const m = { cls: 'ending', t: 0, update(dt, h) { m.t += dt; if (m.t > 1.2 && (h.act || h.pause || h.back || h.click)) { A.sfx.ui('ok'); m.update = () => { }; done(); } } };
    UI.menu = m; const s = $('screen'), cr = credit(); s.className = 'on ending';
    s.innerHTML = '<div class="roll"><p>夜をのみこんだ くじらは、</p><p>あさまで のみこんでいたのです。</p><h2>あさが、きました。</h2><p class="gap">きょう ちぢんだ寿命</p><h1>' + GK.lifeText(total) + '</h1><p>彗星の寿命は とても長いので、だいじょうぶ。</p><p class="gap">ギリギリコメット</p><p>' + (cr ? '効果音・4面の曲は<br>その場で計算しています</p><p class="gap">音楽</p>' + cr : '音はその場で計算しています</p>') + '<p class="gap">惑星と天の川の地図<br>Solar System Scope<br><small>www.solarsystemscope.com/textures/<br>CC BY 4.0　色・光・回転をゲーム用に調整<br>creativecommons.org/licenses/by/4.0/</small></p><p class="gap">考え方の参考<br>YouTube「桜井政博のゲーム作るには」<br><small>非公式の個人制作です</small></p><h2 class="gap">あそんでくれて、ありがとう！</h2></div><p class="press">おして タイトルへ</p>';
  };

  // ───────── デバッグ（F2）：動かしながら数値を変える（#046 #193） ─────────
  let dbg = false, note = '';
  const DB = P => [['当たり判定', P.player, 'hitR', 0.1, 1.2], ['4面 かすり許容', P.beat, 'slack', 0, 1.2], ['音:星', P.se, 'star', 0, 0.3], ['追従の固さ', P.player, 'follow', 4, 26], ['ためる速さ', P.hold, 'rate', 0.1, 1.5], ['ため中の速度倍率', P.hold, 'speedMul', 0.3, 1], ['突進の加速', P.burst, 'speedAdd', 10, 120], ['突進の広さ', P.burst, 'reach', 0.5, 5], ['停止:くだく', P.stop, 'smash', 0, 0.3], ['停止:被弾', P.stop, 'damage', 0, 0.5], ['カメラ距離', P.cam, 'back', 6, 22], ['カメラ追従X', P.cam, 'stickX', 0, 1], ['視野角', P.cam, 'fov', 40, 95], ['はやさの幅', P.heat, 'speed', 0, 1.5], ['パッで上がる速さ', P.heat, 'burst', 0, 0.6], ['ギリギリの倍率', P.mult.up, 2, 0, 2]];
  UI.debug = () => {
    dbg = !dbg; const d = $('debug'); d.className = dbg ? 'on' : ''; if (!dbg) return;
    d.innerHTML = '<b>調整</b> 1〜5:面 / 0:つぎの地点 / 9:無敵 / 8:自動チェック / 7:曲の聞きくらべ<div id="dinfo"></div>'; d.setAttribute('data-ui', '');
    for (const [n, o, k, a, b] of DB(GK.P)) {
      const l = document.createElement('label'), r = document.createElement('input'), v = document.createElement('i');
      r.type = 'range'; r.min = a; r.max = b; r.step = (b - a) / 200; r.value = o[k]; v.textContent = (+o[k]).toFixed(2);
      r.addEventListener('input', () => { o[k] = +r.value; v.textContent = o[k].toFixed(2); }); l.append(n, r, v); d.appendChild(l);
    }
    UI.dlog(note || GK.X.missing.join('\n\n'));
  };
  UI.dlog = t => { note = t; if (!dbg) return; let q = $('dlog'); if (!q) { q = document.createElement('pre'); q.id = 'dlog'; $('debug').appendChild(q); } q.textContent = t; };
  UI.debugOn = () => dbg;
  UI.dinfo = t => { if (dbg) { const e = $('dinfo'); if (e) e.textContent = t; } };
})();
