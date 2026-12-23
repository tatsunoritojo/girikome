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
    sc.addEventListener('pointermove', U.safe(e => { const m = UI.menu, k = idx(e); if (m && m.items && k >= 0 && k !== m.sel) { m.sel = k; mark(); A.sfx.ui('move'); } }));
    sc.addEventListener('click', U.safe(e => { const m = UI.menu, k = idx(e); if (m && m.items && k >= 0) { GK.wake(); m.sel = k; mark(); decide(true); } }));
    $('btn-pause').addEventListener('click', U.safe(() => GK.pause()));
  };
  UI.pop = (t, c, x, y, sub) => {
    const d = pops[pi++ % pops.length]; d.className = 'pop'; d.textContent = t; if (sub) { const e = document.createElement('small'); e.textContent = sub; d.appendChild(e); } d.style.left = x.toFixed(0) + 'px'; d.style.top = y.toFixed(0) + 'px';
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
    text('star-n', String(G.starN));
    if (st.id === 'beat') { text('star-t', 'かなでた音 ' + G.noteN + ' / ' + GK.W.noteTotal); }
    else {                                                                  // 手の届く目標を目の前に吊るす（#023）
      const need = Math.ceil(GK.W.starTotal * GK.P.cardStars) - G.starN;
      text('star-t', G.stage === 4 ? '' : need > 0 ? '強化2枚まで あと' + need : '強化2枚 かくとく！');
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
    burst: () => '<b>' + btn() + '</b> を ながおしで <b>ギュッ</b>　はなして <b>パッ！</b>',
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
    if (!m) { s.className = ''; s.innerHTML = ''; return; }
    s.className = 'on ' + (m.cls || '');
    s.innerHTML = (m.head || '') + '<ul class="' + (m.row ? 'row' : 'list') + '">' + m.items.map((q, i) =>
      '<li data-ui data-i="' + i + '" class="' + (q.off ? 'off' : '') + '"' + (q.col ? ' style="--c:' + q.col + '"' : '') + '>' + (q.html || '<span>' + esc(q.label) + '</span>') + (q.val ? '<em>' + esc(q.val()) + '</em>' : '') + '</li>').join('') + '</ul><p class="help"></p>' + (m.foot || '');
    mark();
  }
  function mark() {
    const m = UI.menu; if (!m || !m.items) return; const s = $('screen');
    s.querySelectorAll('[data-i]').forEach((e, i) => e.classList.toggle('sel', i === m.sel));
    const h = s.querySelector('.help'), q = m.items[m.sel]; if (h && q) h.textContent = q.help || '';
  }
  function decide(click) {
    const m = UI.menu, q = m && m.items[m.sel]; if (!q) return;
    if (q.off) { A.sfx.ui('back'); return; }
    if (q.adj && !q.act) { q.adj(1, true); A.sfx.ui('move'); draw(); return; }
    A.sfx.ui('ok'); q.act();
  }
  UI.open = m => { m.sel = m.sel || 0; UI.menu = m; I.capture = null; draw(); I.release(); };
  UI.close = () => { UI.menu = null; draw(); };
  UI.redraw = draw;
  // 戻り値 true ＝ メニューが入力を使った
  UI.update = dt => {
    const m = UI.menu, h = I.hit; if (!m) return false;
    if (m.update) { m.update(dt, h); return true; }
    const n = m.items.length, prev = m.row ? 'left' : 'up', next = m.row ? 'right' : 'down';
    let d = 0; if (h[prev]) d = -1; if (h[next]) d = 1;
    if (m.row && !d) { if (h.up) d = -1; if (h.down) d = 1; }
    if (d) { m.sel = (m.sel + d + n) % n; mark(); A.sfx.ui('move'); }
    const q = m.items[m.sel];
    if (!m.row && q && q.adj && (h.left || h.right)) { q.adj(h.right ? 1 : -1); A.sfx.ui('move'); draw(); }
    if (h.pause || h.back || (h.padB && m.back)) { A.sfx.ui('back'); if (m.back) m.back(); else decide(); }
    else if (h.act ? !h.click || m.cls === 'title' : h.click && m.cls === 'title') decide();   // 余白を押して決定になるのはタイトルだけ
    return true;
  };

  // スマホだけに出す：ゆびで動かすか、かたむけて動かすか
  const how = () => ({ label: 'うごかしかた', val: () => U.save.opt.gyro ? 'かたむける' : 'ゆびで なぞる', adj: () => I.setGyro(!U.save.opt.gyro), help: '「かたむける」なら、ギュッは 画面の どこを押しても できます' });
  // 外から持ってきた曲の作者（ライセンスの条件なので、必ず出す）
  const credit = () => GK.B.credits().map(q => '<p>' + (q.t.length ? esc(q.t.join('、')) + '<br>' : '') + esc(q.by) + '<br><small>' + esc(q.u + (q.l ? '　' + q.l : '')) + '</small></p>').join('');

  // ───────── タイトル ─────────
  UI.title = () => {
    const sv = U.save, st = GK.STAGES, first = sv.plays === 0;
    const items = [{ label: first ? 'はじめる' : sv.reached > 0 && sv.reached < 5 ? 'つづきから　' + (sv.reached + 1) + '面「' + st[sv.reached].kanji + '」' : 'はじめから', help: first ? 'すぐに とびだします' : sv.reached > 0 && sv.reached < 5 ? '前にたどりついた面から' : '1面「掠」から とびだします', act: () => GK.go(sv.reached < 5 ? sv.reached : 0) }];
    if (sv.reached > 0) items.push({ label: 'ハイスコアに いどむ', help: '行ったことのある面をえらんで、自己ベストを ぬりかえます', act: UI.select });
    if (!first) items.push({ label: '彗星座', help: 'できたことが、夜空の星になります（' + Object.keys(sv.ach).length + ' / ' + GK.ACH.length + '）', act: UI.ach });
    if (I.phone()) items.push(how());
    items.push({ label: '音・画面・キー', help: '音の大きさ、ゆれや点滅、操作のキーを かえられます', act: () => UI.options(UI.title) });
    const by = GK.B.credits().map(q => q.by);
    UI.open({ cls: 'title', items, head: '<div class="logo"><i>GIRI GIRI COMET</i><h1><span>ギリギリ</span><span>コメット</span></h1><p>ちかいほど、つよくなる。</p></div>', foot: by.length ? '<p class="cred">音楽　' + esc(by.join('、')) + '</p>' : '', back: () => { UI.menu.sel = 0; mark(); } });
  };
  UI.select = () => {
    const sv = U.save;
    UI.open({
      cls: 'select', row: true, sel: Math.min(sv.reached, 4), head: '<h2>どの面で ハイスコアに いどむ？<small>ギリギリで とおるほど 倍率アップ、<b>パッ</b>で 速くなるほど さらにアップ。ぶつかると 半分</small></h2>', back: UI.title,
      items: GK.STAGES.map((s, i) => {
        const ok = i <= sv.reached, b = sv.best[i];
        const k = GK.rankOf(i, b), n = s.rank[k + 1];
        return { off: !ok, col: s.color, help: !ok ? 'まだ 行ったことがありません' : b <= 0 ? 'まだ 記録がありません' : n ? 'つぎの「' + GK.RANKS[k + 1] + '」まで あと ' + GK.lifeText(n - b) : 'いちばん上の「' + GK.RANKS[k] + '」です。自己ベストを のばそう', act: () => GK.go(i, false, true), html: '<small>' + (i + 1) + '</small><b>' + (ok ? s.kanji : '？') + '</b><span>' + (ok ? s.yomi : '') + '</span><em>' + (b > 0 ? GK.RANKS[GK.rankOf(i, b)] + '<br>' + GK.lifeText(b) : '&nbsp;<br>&nbsp;') + '</em>' };
      })
    });
  };
  UI.ach = () => {
    const sv = U.save;
    UI.open({ cls: 'ach', head: '<h2>彗星座</h2>', back: UI.title, items: GK.ACH.map(a => ({ html: '<span>' + (sv.ach[a.id] ? '★ ' : '☆ ') + a.name + '</span>', help: a.hint + (sv.ach[a.id] ? '（できた！）' : ''), act: UI.title })) });
  };
  UI.options = back => {
    const o = U.save.opt, cyc = (k, n, f) => (d, wrap) => { o[k] = wrap ? (o[k] + 1) % n : U.clamp(o[k] + d, 0, n - 1); U.store(); if (f) f(); };
    const keep = UI.menu && UI.menu.cls === 'opt' ? UI.menu.sel : 0;
    UI.open({
      cls: 'opt', sel: keep, head: '<h2>音・画面・キー</h2>', back, items: [
        ...(I.phone() ? [how(), { label: 'かたむきの ききめ', val: () => ['よわい', 'ふつう', 'つよい'][o.tilt], adj: cyc('tilt', 3), help: '「つよい」ほど、少し かたむけるだけで 大きく動きます' }] : []),
        { label: '音楽', val: () => '■'.repeat(o.bgm) + '□'.repeat(10 - o.bgm), adj: cyc('bgm', 11, A.volume), help: '左右で 大きさをかえます' },
        { label: '効果音', val: () => '■'.repeat(o.se) + '□'.repeat(10 - o.se), adj: cyc('se', 11, A.volume), help: 'かすめた音や くだいた音の大きさ' },
        { label: '画面のゆれ', val: () => ['なし', 'ひかえめ', 'ふつう'][o.shake], adj: cyc('shake', 3), help: '酔いやすい人は「なし」がおすすめです' },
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
      update(dt, h) {
        m.t += dt;
        if (!m.shown && (h.act || h.pause || h.back || h.click)) m.t = 9;
        const k = 1 - Math.pow(1 - U.sat(m.t / 0.9), 3);
        const q = (id, v) => { const e = $(id); if (e) e.textContent = v; };
        q('r1', life(d.score * k)); q('r2', life(d.risk * k) + '（' + Math.floor(d.just * k) + '回）'); q('r3', '×' + (1 + (d.mul - 1) * k).toFixed(1)); q('r4', Math.floor(d.stars * k) + ' / ' + d.starTotal); q('r5', d.hits === 0 ? 'むきず！' : d.hits + ' 回');
        if (!m.shown) { if (m.t > 1.0) { m.shown = true; m.t = 1; m.items = items; $('screen').classList.add('done'); $('screen').querySelector('.rank').classList.add('on'); mark(); A.sfx.smash(true); if (d.rank >= 2) A.sfx.cheer(1.4); if (GK.onRank) GK.onRank(); } return; }
        const v = h.left || h.up ? -1 : h.right || h.down ? 1 : 0; if (v) { m.sel = (m.sel + v + items.length) % items.length; mark(); A.sfx.ui('move'); }
        if (m.t > 1.25 && h.act && !h.click) decide();
      }
    };
    UI.menu = m; const s = $('screen'); s.className = 'on result';
    s.innerHTML = '<div class="rbox"><div class="rk">' + st.kanji + '</div><table>' + row('ちぢんだ寿命', 'r1') + row('ギリギリの かせぎ', 'r2') + row('さいこう倍率', 'r3') + row('星', 'r4') + row('ぶつかった', 'r5') + '</table><div class="rank" data-r="' + d.rank + '">' + GK.RANKS[d.rank]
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
    s.innerHTML = '<div class="roll"><p>夜をのみこんだ くじらは、</p><p>あさまで のみこんでいたのです。</p><h2>あさが、きました。</h2><p class="gap">きょう ちぢんだ寿命</p><h1>' + GK.lifeText(total) + '</h1><p>彗星の寿命は とても長いので、だいじょうぶ。</p><p class="gap">ギリギリコメット</p><p>' + (cr ? '絵・効果音・4面の曲は<br>その場で計算しています</p><p class="gap">音楽</p>' + cr : '企画・絵・音・プログラム<br>すべて その場で計算しています</p>') + '<p class="gap">考え方の参考<br>YouTube「桜井政博のゲーム作るには」<br><small>非公式の個人制作です</small></p><h2 class="gap">あそんでくれて、ありがとう！</h2></div><p class="press">おして タイトルへ</p>';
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
