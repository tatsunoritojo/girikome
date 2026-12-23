'use strict';
/* ギリギリコメット : 調整用パラメーター
   プログラムが骨格、パラメーターが筋肉（#046 #068）。ここだけ触れば手触りが変わる。
   実行中は F2 でデバッグパネルが開き、主な値をその場で動かせる（#193）。
   #番号 は YouTube「桜井政博のゲーム作るには」の動画番号。 */
(function () {
  const P = GK.P = {
    // ── 自機 ──
    player: {
      hitR: 0.55,            // 【当たり判定の半径】体はこれより少し大きい（#223）
      size: 1.75,            // 【自機の大きさ】とがった先まで約0.9
      follow: 13,            // 【追従の固さ】大きいほど軽い（#019）
      followHold: 8.5,       // 【ギュッ中の固さ】ためている間は重い＝リスク（#065 相反する要素）
      followBurst: 10,
      keySpeed: 21,          // 【キー操作の速さ】m/s
      hp: 3, hpMax: 6,
      invDamage: 1.7,        // 【被弾後の無敵】秒
      invRespawn: 1.6,
      accel: 5.5             // 【前進速度の戻りの早さ】
    },
    // ── ギュッ：ブレーキしながらため、離して解放する（#057）。長押しだけでは遊びになりにくい（#051）ので、重さと危険をセットにする ──
    hold: {
      speedMul: 0.66,        // 【ため中の速度倍率】速さは遅くなる条件があるから効く（#065）
      rate: 0.44,            // 【ためる速さ】/秒。初めての人は長押しだけで突進できる（#146 #157）
      grazeMul: 1.7,         // 【ため中のかすめ倍率】うまい人は危険に寄ってためる（#133）
      minRelease: 0.26       // 【突進になる最低ため量】未満は小さな宙返り（#104 無反応にしない）
    },
    // ── パッ：突進 ──
    burst: {
      dur0: 0.42, dur1: 1.0, // 【突進時間】ため 0 → 1
      speedAdd: 58,          // 【突進の加速】
      reach: 2.3,            // 【突進の判定の広さ】見た目より広め（#223）
      extend: 0.16,          // 【くだくと延びる時間】
      refund: 0.13           // 【くだくと戻るため量】
    },
    // ── ギリ：近いほど得（#006 #191） ──
    graze: {
      dist: [2.9, 1.65, 0.8],     // 【かすり / ギリ / ギリギリ】の距離 m
      gain: [0.06, 0.2, 1],       // 【たまる量】ギリギリなら、一発でまんたん
      days: [1, 3, 20],           // 【ちぢむ寿命】日。これに倍率がかかる
      comboTime: 3.2              // 【れんぞくが切れるまで】秒。切れると倍率が下がりはじめる
    },
    // ── 倍率：危ないことをした分だけ上がる。かすりでは上がらない（#006 #236 どれぐらい良いことをした？） ──
    mult: {
      up: [0, 0.1, 0.5], thin: 1, // 【上がる量】かすり / ギリ / ギリギリ、かみひとえ
      max: 10,
      hit: 0.5,              // 【ぶつかったときに残る割合】
      fade: 0.5              // 【れんぞくが切れてから下がる速さ】/秒
    },
    smashDays: 5, noteDays: 3, starDays: 1,
    // ── ヒットストップ（#003 #047） ──
    stop: { just: 0.03, smash: 0.07, wall: 0.12, damage: 0.15, core: 0.26, final: 0.9 },
    // ── はやさ：自分で選ぶ危険。「パッ」で上がり、「ギュッ」を続けると落ち着く。速いほど避けづらく、点が高い（#065 #133 #191） ──
    heat: {
      burst: 0.22,           // 【パッで上がる量】ため具合をかける
      graze: [0, 0.015, 0.06], smash: 0.02,
      hold: 0.22, fade: 0.035, // 【ギュッ中に下がる速さ】【ふだん下がる速さ】/秒
      damage: -0.4,
      speed: 0.75,           // 【いちばん速いときの速さの増し分】
      score: 1.0             // 【いちばん速いときの点の増し分】倍率にかかる
    },
    // ── 大きな壁：よけられないので、力がなくても詰まないようにする（#211） ──
    wall: { near: 1.8, fill: 1.3 },   // 【何秒前から力がたまるか】【たまる速さ】/秒
    // ── やり直し（#116） ──
    retry: { wait: 0.62, assistAfter: 3 },
    // ── 当たる所の予告：先の障害物の、このまま進むと当たる所を赤、ギリギリになる所をオレンジに光らせる（#030） ──
    warn: { sec: 1.25, min: 45, show: 3 },   // 【何秒先まで】【短くても何 m 先まで】【この近さを通る障害物だけ印を出す】
    // ── カメラ（#061 くっつけない） ──
    cam: { back: 11.5, up: 2.3, stickX: 0.6, stickY: 0.52, look: 34, fov: 64, fovBurst: 24, fovHold: -9, lead: 0.16, roll: 0.0115 },
    heartEvery: 40,          // 【ハートが戻る星の数】
    // ── 星：磁石にたよらず、自分で通って取る。全部取ると強化3枚、点も増える（#236 どれぐらい良いことをした？） ──
    star: { take: 1.5, burst: 3, pull: 4.2, pullK: 5 },   // 【取れる近さ】ふだん / 「パッ」の間、【「星の引力」が効く近さ】【寄ってくる速さ】
    cardStars: 0.65,         // 【強化を2枚選べる星の割合】
    full: { star: 1.25, gem: 1.1 },   // 【1回で全部とったときの点の倍率】星 / 宝石
    // ── 宝石をはじめてこわすまでの教え方：本編を止めず、手前で速さだけ落とす（#085 #017） ──
    teach: { see: 165, near: 55, k: 0.55, floor: 10 },   // 【何 m 先から教えるか】【「はなせ」を出す近さ】【残りの距離に対する速さ】【いちばん遅い速さ】
    // ── 4面のバー：「行けそう」に見えたら、行ける。輪の半径はすき間と同じにしてあり、輪の内側を通れば当たらない ──
    // 当たりはやさしく（#254）、「ギリ」「ギリギリ」の段階はきびしいまま残す（#026 ゆるい判定だけだと薄まる）
    beat: {
      gap: [2.6, 2.2],       // 【すき間の半分＝輪の半径】前半 / 後半。まん中で「ギリ」が出はじめ、柱へ寄せるほど「ギリギリ」になる（#006）
      take: 3.25,            // 【音符を取れる広さ】輪が小さくなっても、取りやすさは変えない
      slack: 0.55,           // 【かすり許容】この深さまでは被弾にせず「かみひとえ！」にする。hitR と同じなら、星の中心が触れたときだけ当たる
      close: [1.5, 1.02]     // 【閉じはじめ / 閉じおわり】何拍前か。通る1拍前には、最後のすき間が見えている
    },
    // ── スマホをかたむけて動かす ──
    gyro: { roll: 20, pitch: 15, smooth: 16 },   // 【端まで動く角度（左右）】【同（上下）】【なめらかさ】
    se: { star: 0.09 }       // 【星を取った音の大きさ】
  };

  // ───────── 5つのテーマ ─────────
  // light: 素材ではなく光を描く（#010）。sun=光の向き、sky/gnd=上下の照り返し、fog=空気遠近
  GK.STAGES = [
    {
      id: 'graze', kanji: '掠', yomi: 'かすめる', theme: 'ちかいほど、つよくなる。', memo: '危険のすぐとなりに、ごほうびを置く', ref: '#006 リスクとリターン',
      color: '#ff9a4d', bpm: 144, speed: 47, length: 3080, bounds: [13, 0.5, 14.5], mode: 0, sky: 0, water: 1,
      bend: [0.00042, -0.0001], exposure: 0.8, comet: 0.7,
      sun: [0.12, 0.13, -1], sunCol: ['#ffb066', 2.6], skyCol: ['#6f8fd0', 0.62], gndCol: ['#ff8a70', 0.34],
      fog: ['#e0866c', 0.6], fogSun: ['#ffb870', 0.85], fogDens: 0.0036, rim: ['#ffb27a', 1.5], edge: ['#ffb98a', 0.5],
      rank: [0, 300, 900, 2500, 5500],
      planet: 'あさやけ星', skin: ['あさやけ', '#ff8a6a', '#ff7a9a']
    },
    {
      id: 'fall', kanji: '落', yomi: 'おちる', theme: 'おちるから、とべる。', memo: '気持ちよさには、反対のものをまぜる', ref: '#065 浮遊感は落ちてこそ生まれる',
      color: '#5cc8ff', bpm: 156, speed: 50, length: 4300, bounds: [13.5, -10, 10], mode: 0, sky: 1, water: 0,
      gravity: 3.0, vmax: 92, vbrake: 36,         // 【重力】【終端速度】【ギュッ中の速度】思ったより下げる（#254）
      bend: [0.00016, 0.00012], exposure: 0.8, comet: 0.7,
      sun: [0.45, 0.55, 0.7], sunCol: ['#fff1d8', 2.5], skyCol: ['#9fd4ff', 0.95], gndCol: ['#6fa8e8', 0.55],
      fog: ['#5f9fd6', 0.5], fogSun: ['#8fc2ea', 0.55], fogDens: 0.0030, rim: ['#ffffff', 0.8], edge: ['#ffffff', 0.35],
      // 雲を抜けたあとの夜の街
      night: {
        at: 1500, sunCol: ['#8a7bff', 0.7], skyCol: ['#3a4fae', 0.5], gndCol: ['#ff5fa8', 0.5],
        fog: ['#2a1f58', 0.6], fogSun: ['#a04a90', 0.9], fogDens: 0.0034, rim: ['#ff7ac0', 0.9], edge: ['#7ad8ff', 0.8]
      },
      rank: [0, 300, 1200, 3500, 8000],
      planet: 'そらおち星', skin: ['そらいろ', '#7fd4ff', '#5cc8ff']
    },
    {
      id: 'dark', kanji: '闇', yomi: 'やみ', theme: 'こわいほうへ、よると見える。', memo: 'ギュッとさせて、パッとほどく', ref: '#009 ギュッとしてパッと解消',
      color: '#bfe9ff', bpm: 104, speed: 40, length: 2560, bounds: [12.5, -8, 8], mode: 1, sky: 2, water: 0,
      bend: [0.0004, 0.0002], exposure: 0.95, comet: 0.6, aura: 20,
      sun: [0.3, 0.8, 0.4], sunCol: ['#9fdcff', 0.0], skyCol: ['#20344a', 0.02], gndCol: ['#101820', 0.02],
      fog: ['#020409', 1], fogSun: ['#020409', 1], fogDens: 0.0052, rim: ['#8fdcff', 0.25], edge: ['#8fe0ff', 1.0],
      rank: [0, 250, 800, 2000, 4000],
      planet: 'やみよ星', skin: ['やみよ', '#3f5a86', '#7fe8ff']
    },
    {
      id: 'beat', kanji: '拍', yomi: 'はく', theme: 'あなたが、メロディになる。', memo: 'リズムに乗る。それだけで、楽しい', ref: '#026 ゲーム性以外の面白さ',
      color: '#ff5fc4', bpm: 150, speed: 65, beats: 140, length: 140 * 26, bounds: [10, -6.5, 6.5], mode: 2, sky: 3, water: 0,
      bend: [0.0005, 0.0003], exposure: 0.85, comet: 0.6, perBeat: 26,
      sun: [0.2, 0.7, 0.6], sunCol: ['#ff9ae0', 0.35], skyCol: ['#5a3aff', 0.18], gndCol: ['#ff2f9a', 0.14],
      fog: ['#14062e', 0.9], fogSun: ['#5a1470', 1.0], fogDens: 0.0046, rim: ['#ff7ad8', 0.6], edge: ['#ff5fc4', 2.2],
      rank: [0, 600, 2500, 6000, 11000],
      planet: 'はくどう星', skin: ['ネオン', '#ff6fd0', '#a86bff']
    },
    {
      id: 'giant', kanji: '巨', yomi: 'でかい', theme: 'ぜんぶで、ぶつかれ。', memo: '難所のあとに、いちばんのごほうび', ref: '#105 単調な坂は山登りにならない',
      color: '#ffd76a', bpm: 168, speed: 54, length: 4460, bounds: [13, -8.5, 8.5], mode: 0, sky: 4, water: 0,
      bend: [0.0002, -0.00008], exposure: 0.9, comet: 0.65,
      sun: [-0.5, 0.45, -0.6], sunCol: ['#a8b4ff', 1.25], skyCol: ['#3d4fae', 0.5], gndCol: ['#7a4fc0', 0.35],
      fog: ['#1a1c4a', 0.8], fogSun: ['#4a56b0', 1.0], fogDens: 0.0026, rim: ['#a8c4ff', 1.1], edge: ['#a8c0ff', 0.6],
      rank: [0, 1000, 4000, 11000, 18000],
      planet: 'くじら星', skin: ['くじら', '#8fa4ff', '#ffd76a']
    }
  ];

  // 評価：順位ではなく、だれでも上を見られる段階にする（#168）。しきい値は自動チェックで決めた：「ふじみ」は、ギリギリへ寄り、速さを保った走りだけが届く所（#236）
  GK.RANKS = ['へいおん', 'ヒヤリ', 'ハラハラ', 'ギリギリ', 'ふじみ'];

  // ───────── ごほうび：純粋に強くなる（#149 #075） ─────────
  GK.CARDS = [
    { id: 'tail', icon: '尾', name: 'ながい尾', text: 'もっと遠くからでも「ギリ」になる', col: '#ff9a4d', apply: m => { m.graze *= 1.24; } },
    { id: 'core', icon: '芯', name: 'もえる芯', text: 'たまるのが、とても早くなる', col: '#ff5f5f', apply: m => { m.rate *= 1.4; } },
    { id: 'horn', icon: '角', name: 'ふとい突進', text: '突進が太く、長くなる', col: '#5cc8ff', apply: m => { m.reach *= 1.35; m.dur *= 1.18; } },
    { id: 'heart', icon: '心', name: '心のうつわ', text: 'ハートが 1つ ふえる', col: '#ff7ab0', apply: m => { m.hp += 1; } },
    { id: 'pull', icon: '引', name: '星の引力', text: '近くの星が、すこし寄ってくる', col: '#ffe36a', apply: m => { m.magnet += 1; } },
    { id: 'feather', icon: '羽', name: 'かるい体', text: 'きびきび動ける', col: '#9affc8', apply: m => { m.follow *= 1.3; } },
    { id: 'will', icon: '根', name: 'ねばり', text: 'ぶつかっても、倍率が あまり へらない', col: '#c79bff', apply: m => { m.keep = Math.min(0.9, m.keep + 0.5); } }
  ];

  // ───────── 実績：報酬というより「目的」を渡す（#149 #059） ─────────
  // x,y はタイトルの夜空での位置。全部そろうと彗星座になる
  GK.ACH = [
    { id: 'c0', name: '掠をこえた', hint: 'ステージ1をクリア', x: 0.86, y: 0.30 },
    { id: 'c1', name: '落をこえた', hint: 'ステージ2をクリア', x: 0.905, y: 0.255 },
    { id: 'c2', name: '闇をこえた', hint: 'ステージ3をクリア', x: 0.945, y: 0.31 },
    { id: 'c3', name: '拍をこえた', hint: 'ステージ4をクリア', x: 0.925, y: 0.395 },
    { id: 'c4', name: '巨をこえた', hint: 'ステージ5をクリア', x: 0.87, y: 0.40 },
    { id: 'just5', name: '紙いちまい', hint: '「ギリギリ」を5回つづける', x: 0.815, y: 0.375 },
    { id: 'water', name: '水きり', hint: '水面すれすれを4秒つづける', x: 0.775, y: 0.42 },
    { id: 'combo40', name: 'とぎれない', hint: '40コンボ', x: 0.735, y: 0.485 },
    { id: 'smash', name: 'こなみじん', hint: '1ステージで40個くだく', x: 0.79, y: 0.475 },
    { id: 'stars', name: 'ひろいもの上手', hint: '星を90%あつめる', x: 0.70, y: 0.54 },
    { id: 'nohit', name: 'むきず', hint: '1度もぶつからずにクリア', x: 0.755, y: 0.55 },
    { id: 'vmax', name: 'まっさかさま', hint: 'ステージ2で最高速に達する', x: 0.665, y: 0.61 },
    { id: 'eye', name: '目があった', hint: '闇の中で、なにかと目があう', x: 0.72, y: 0.615 },
    { id: 'melody', name: '名演奏', hint: 'メロディを90%かなでる', x: 0.63, y: 0.675 },
    { id: 'whale', name: 'くじらのほっぺ', hint: 'くじらをギリギリでかすめる', x: 0.685, y: 0.69 },
    { id: 'fujimi', name: 'ふじみ', hint: 'どれかで「ふじみ」をとる', x: 0.60, y: 0.745 }
  ];
  GK.ACH_LINES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 9], [9, 11], [11, 13], [13, 15], [4, 8], [8, 10], [10, 12], [12, 14]];

  // ───────── 惑星：面ごとに4つのかけらを集めると完成する（#075 #149） ─────────
  // 取った星と宝石は、何回とんでも残る。1個ごとに惑星のどこかが埋まるので、どの1回も前に進む（#248）
  GK.PARTS = [
    { name: '核', how: i => 'この面を クリア' },
    { name: '大地', how: i => i === 3 ? '星と音' : '星' },
    { name: '輪', how: i => '宝石' },
    { name: '月', how: i => '「ギリギリ」の評価' }
  ];
  const count = s => { let n = 0; for (const c of s || '') if (c === '1') n++; return n; };
  GK.planet = i => {
    const sv = GK.U.save, a = sv.land[i] || '', b = sv.ring[i] || '', q = { core: !!(sv.best[i] > 0 || sv.ach['c' + i]), landN: count(a), landT: a.length, ringN: count(b), ringT: b.length, moon: GK.rankOf(i, sv.best[i]) >= 3 };
    q.land = q.landT ? q.landN / q.landT : 0; q.ring = q.ringT ? q.ringN / q.ringT : 0;
    q.has = [q.core, q.land >= 1, q.ring >= 1, q.moon]; q.n = q.has.filter(Boolean).length; return q;
  };
  // ───────── すがた：集めたごほうび。強さは変えない（記録どうしを比べられるように）。見た目だけでも成り立つ（#149 #180） ─────────
  GK.SKINS = [{ name: 'ギリ', body: '#ffbe3c', open: () => true }]
    .concat(GK.STAGES.map((s, i) => ({ name: s.skin[0], body: s.skin[1], tail: s.skin[2], how: s.planet + 'を 完成', open: () => GK.planet(i).n === 4 })))
    .concat([
      { name: 'すいせいの王', body: '#fff0c0', tail: '#ffd24a', how: '彗星座を 完成', open: () => GK.ACH.every(a => GK.U.save.ach[a.id]) },
      { name: 'にじ', body: '#ffffff', tail: 'rainbow', how: '惑星を 5つとも 完成', open: () => GK.STAGES.every((s, i) => GK.planet(i).n === 4) }]);

  // スコアは現実の尺度に置きかえる（#198）。ギリギリ＝寿命がちぢむ
  GK.lifeText = d => {
    d = Math.floor(d);
    const y = Math.floor(d / 365), m = Math.floor((d % 365) / 30.42), r = Math.min(30, Math.floor(d % 365 - Math.floor(m * 30.42)));
    if (y > 0) return y + '年' + Math.min(11, m) + 'ヶ月';
    if (m > 0) return Math.min(11, m) + 'ヶ月' + r + '日';
    return r + '日';
  };
  GK.rankOf = (stage, d) => { const r = GK.STAGES[stage].rank; let k = 0; for (let i = 0; i < r.length; i++) if (d >= r[i]) k = i; return k; };
})();
