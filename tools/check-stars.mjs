// 隔離した Chromium でメニューの操作、セーブ、全形状、既存の自動走行を確認する。
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM, args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader']
});
const url = new URL('../index.html', import.meta.url).href;
const dir = process.env.SHOTS;
if (dir) mkdirSync(dir, { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const shot = name => dir && page.screenshot({ path: join(dir, name + '.png') });
  const ready = id => page.waitForFunction(id => GK.Stars.status(GK.Stars.list.find(s => s.id === id)) === 'ready', id);
  const pick = i => page.locator('.stars [data-i="' + i + '"]');
  const open = () => page.locator('.title [data-i="1"]').click();
  const visible = async selector => {
    const item = page.locator(selector);
    await item.waitFor();
    assert.equal(await item.evaluate(e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', '選択中の模型を背景色で隠さない');
  };
  const save = () => page.evaluate(() => localStorage.getItem('girikome.v1'));
  const usable = () => page.evaluate(() => GK.Stars.list.filter(s => s.open()).map(s => s.id).join(''));
  await page.goto(url);
  await ready('A');
  assert.equal(await page.locator('.logo h1').textContent(), 'ギリギリコメット');
  await page.waitForFunction(() => GK.G.p.s > 8);
  assert.ok(await page.evaluate(() => GK.G.stage === 0 && GK.F.water && !GK.UI.portrait() && GK.X.ribbons[0].n > 1));
  await shot('title');
  assert.equal(await usable(), 'ABCD');
  assert.equal(await page.evaluate(() => GK.Stars.status(GK.Stars.list[1])), undefined);
  await open();
  await page.keyboard.press('ArrowRight');
  await ready('B');
  await visible('.stars .row li.sel');
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => GK.UI.menu.turn > 3);
  await page.keyboard.press('Space');
  await page.locator('.title').waitFor();
  assert.equal(await page.evaluate(() => GK.Stars.current().id), 'B');
  await page.reload();
  await ready('B');
  await open();
  await pick(5).hover();
  await ready('F');
  await pick(5).click();
  assert.equal(await page.locator('.stars [data-do=go]').count(), 0);
  await page.locator('[data-do=back]').click();
  assert.equal(await page.evaluate(() => GK.Stars.current().id), 'B');

  // 旧版と同じ形式のテスト用記録。クリアと名演奏はどちらが先でもよい。
  await page.evaluate(() => {
    const s = GK.U.save;
    s.ach.melody = 1; s.best[0] = 4567; s.land[0] = '10101'; s.ring[0] = '10'; s.plays = 2;
    GK.U.store();
    localStorage.setItem('girikome.star', 'G');
  });
  await page.reload(); await ready('A');
  assert.equal(await usable(), 'ABCD');
  await page.evaluate(() => { GK.U.save.cleared = 1; });
  assert.equal(await usable(), 'ABCDEF');
  await page.evaluate(() => { delete GK.U.save.ach.melody; });
  assert.equal(await usable(), 'ABCDE');
  await page.evaluate(() => { GK.U.save.ach.melody = 1; });
  assert.equal(await usable(), 'ABCDEF');
  await page.evaluate(() => {
    for (const a of GK.ACH) GK.U.save.ach[a.id] = 1;
    GK.U.store();
    GK.toTitle();
  });
  const before = await save();
  assert.equal(await usable(), 'ABCDEFG');
  for (const [i, id] of Array.from('ABCDEFG').entries()) {
    await open();
    await pick(i).hover();
    await ready(id);
    await page.locator('.do [data-do=turn]').click();
    await page.waitForFunction(() => GK.UI.menu.turn > 3);
    await shot(id + '-rear');
    await page.locator('.do [data-do=go]').click();
    assert.equal(await page.evaluate(() => GK.Stars.current().id), id);
    assert.equal(await save(), before);
    await shot(id + '-front');
    const result = await page.evaluate(() => {
      const { X, Stars, G, V } = GK;
      const states = ['idle', 'charge', 'burst', 'hurt', 'clear'];
      const player = { ...G.p }, mode = G.mode;
      try {
        return states.map(state => {
          G.mode = state === 'clear' ? 'clear' : 'play';
          Object.assign(G.p, { hold: state === 'charge', burst: +(state === 'burst'), hurtT: +(state === 'hurt') });
          V.render(.12, 0);
          const m = Stars.pose(Stars.current(), state, 0);
          const valid = m.nodes.every(n => [...n.weights, ...n.rotation, ...n.translation].every(Number.isFinite));
          return valid && m.time > 0 && m.nodes.some(n => n.visible && n.show) && X.gl.getError() === 0;
        });
      } finally {
        G.mode = mode; Object.assign(G.p, player);
      }
    });
    assert.ok(result.every(Boolean), id + ' の動作');
  }
  console.log('7体の選択・背面・表情、解放順、旧記録の保持、再読込を確認');
  assert.deepEqual(await page.evaluate(() => {
    const { X } = GK;
    GK.quality();
    for (let i = 0; i < 600; i++) X.adapt(35);
    const down = [X.q, X.msaa];
    for (let i = 0; i < 1600; i++) X.adapt(16.67);
    return [...down, X.q, X.msaa];
  }), [.5, false, 1, true]);
  await page.locator('.title [data-i="2"]').click();
  await visible('.select .row li.sel');
  assert.equal(await page.locator('.select .row .orb').count(), 5);
  await page.waitForFunction(() => ['earth_daymap', 'earth_clouds', 'mars', 'mercury', 'jupiter', 'neptune', 'stars_milky_way'].every(GK.X.mapReady));
  await shot('planets');
  const globe = page.locator('.select .globe');
  for (let i = 0; i < 5; i++) {
    await page.locator('.select [data-i="' + i + '"]').hover();
    assert.equal(await globe.getAttribute('data-s'), String(i));
    assert.equal(await page.locator('.select [data-do="go"]').count(), i === 0 ? 1 : 0);
  }
  await page.keyboard.press('Escape');
  await page.locator('.title [data-i="0"]').click();
  // F2 の自動走行は音を消す。この区間では音を有効にし、進路だけを補助する。
  await page.waitForFunction(() => GK.A.running());
  await page.evaluate(() => { GK.G.bot = { err: 0 }; });
  await page.waitForFunction(() => GK.G.mode === 'play' && GK.G.p.s > 80);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => GK.G.p.hold && GK.G.p.charge === 1);
  await shot('hold');
  await page.keyboard.up('Space');
  await page.waitForFunction(() => GK.G.p.burst > 0);
  await shot('burst');
  await page.waitForFunction(() => GK.G.starRun >= 8 || document.querySelector('#fatal pre').textContent);
  assert.equal(await page.locator('#fatal pre').textContent(), '');
  await page.evaluate(() => { GK.G.bot = null; });
  console.log('地図7枚、音ありの満タン・突進・星の連続取得を確認');
  await page.keyboard.press('Escape');
  await page.locator('.pause').waitFor();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.evaluate(() => { GK.toTitle(); GK.debugKey('F2'); GK.debugKey('Digit8'); });
  await page.waitForFunction(() => document.querySelector('#dlog')?.textContent.includes('秒でしらべました'), null, { timeout: 120000 });
  const log = await page.locator('#dlog').textContent();
  console.log(log);
  assert.equal(log.match(/^[1-5]面 /gm)?.length, 20);
  assert.doesNotMatch(log, /エラー|時間切れ/);
  assert.deepEqual(await page.evaluate(() => [GK.X.gl.getError(), GK.X.missing, document.querySelector('#fatal pre').textContent]), [0, [], '']);
  assert.deepEqual(errors, []);
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await phone.goto(url);
  await phone.locator('.title [data-i="0"]').tap();
  await phone.locator('#hint.move').waitFor();
  assert.match(await phone.locator('#hint').textContent(), /左がわ/);
  await phone.locator('#btn-pause').tap();
  await phone.locator('.pause').waitFor();
  console.log('タップで始めた直後の操作説明と一時停止を確認');
} finally { await browser.close(); }
