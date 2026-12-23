// 配信には生成物だけを使う。OGP は本編の1面ともち星を描画し、動画と同じ書体で組む。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const save = (file, buf) => writeFileSync(new URL(file, root), buf);
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM, args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader']
});

try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = fn => { window.frame = fn; };
  });
  await page.goto(new URL('index.html', root).href);
  await page.waitForFunction(() => GK.Stars.status(GK.Stars.current()) === 'ready', null, { polling: 50 });
  const data = await page.evaluate(() => {
    const { G, X } = GK;
    // 選択画面のポーズを峡谷で使う。撮影時だけ自機をカメラに向ける。
    frame(50);
    G.p.s = 15;
    G.t = 1.2;
    G.titleT = 0;
    X.adapt = () => {};
    const render = X.render;
    X.render = e => {
      if (!e.star) throw Error('もち星を描画できません');
      Object.assign(e.star, { angles: [.05, -.29, .22], scale: [2.94, 2.94, 2.94], flex: [0, 0, 0] });
      e.star.pos[0] += 2;
      e.star.pos[1] += .84;
      e.post.bloom = .108;
      e.post.ray = .066;
      render(e);
    };
    for (let i = 1; i <= 68; ++i) frame(50 + i * 1000 / 30);
    const cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.width = 1200;
    cv.height = 630;
    c.imageSmoothingQuality = 'high';
    c.drawImage(document.getElementById('gl'), 0, 0, cv.width, cv.height);
    const shade = c.createLinearGradient(0, 0, 770, 0);
    shade.addColorStop(0, '#100b23c9');
    shade.addColorStop(.53, '#1c0c2a92');
    shade.addColorStop(1, '#190c2600');
    c.fillStyle = shade;
    c.fillRect(0, 0, 770, 630);
    c.translate(340, 195);
    c.rotate(-.022);
    const text = (str, x, y, font, spacing, color, stroke = false) => {
      c.font = font;
      c.letterSpacing = spacing + 'px';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.shadowColor = '#130920ce';
      c.shadowBlur = 11;
      c.shadowOffsetY = 4;
      c.fillStyle = color;
      if (stroke) {
        c.strokeStyle = color;
        c.lineWidth = 1.8;
        c.strokeText(str, x, y);
        c.shadowColor = 'transparent';
      }
      c.fillText(str, x, y);
    };
    text('GIRI GIRI COMET', -47, -92, '700 22px "Avenir Next", sans-serif', 7.6, '#ffe6b8');
    const face = '900 116px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
    text('ギリギリ', -46, 0, face, -7, '#fffef8', true);
    text('コメット', 46, 113, face, -7, '#fffef8', true);
    const trail = c.createLinearGradient(-260, 0, 308, 0);
    trail.addColorStop(0, '#ffdd7e00');
    trail.addColorStop(.6, '#ffd579');
    trail.addColorStop(1, '#fff6c9');
    c.shadowColor = '#ffac46';
    c.shadowBlur = 13;
    c.shadowOffsetY = 0;
    c.fillStyle = trail;
    c.beginPath();
    c.moveTo(-260, 198);
    c.bezierCurveTo(173, 189, 252, 189, 308, 104);
    c.bezierCurveTo(251, 181, 172, 184, -260, 198);
    c.fill();
    c.save();
    c.translate(308, 104);
    c.rotate(.27);
    c.scale(.71, 1);
    for (const r of [25, 14]) {
      c.fillStyle = r === 25 ? '#ffe98c' : 'white';
      c.beginPath();
      c.moveTo(0, -r);
      for (let j = 0; j < 4; j++) {
        c.quadraticCurveTo(.1 * r, -.1 * r, r, 0);
        c.rotate(Math.PI / 2);
      }
      c.fill();
    }
    c.restore();
    text('縮んだ寿命が、スコア。', 7, 286, '800 36px "Hiragino Sans", sans-serif', 2, '#fff9eb');
    return cv.toDataURL('image/jpeg', .94);
  });
  save('og-canyon.jpg', Buffer.from(data.split(',')[1], 'base64'));

  const icons = await page.evaluate(async svg => {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    return [16, 32, 48, 180, 192, 512, 512].map((n, i) => {
      const cv = document.createElement('canvas'), c = cv.getContext('2d');
      cv.width = cv.height = n;
      c.scale(n, n);
      if (n >= 180) {
        const sky = c.createLinearGradient(.36, 0, .7, 1);
        sky.addColorStop(0, '#15132c');
        sky.addColorStop(.58, '#4b3163');
        sky.addColorStop(1, '#d97451');
        c.fillStyle = sky;
        c.fillRect(0, 0, 1, 1);
        for (const [x, y, w] of [[.16,.25,.035],[.78,.20,.057],[.87,.14,.014],[.14,.67,.017]]) {
          c.fillStyle = '#fff1c5';
          c.beginPath();
          c.moveTo(x, y-w);
          c.quadraticCurveTo(x, y, x+w*.72, y);
          c.quadraticCurveTo(x, y, x, y+w);
          c.quadraticCurveTo(x, y, x-w*.72, y);
          c.quadraticCurveTo(x, y, x, y-w);
          c.fill();
        }
        c.translate(.5, .49);
        c.rotate(-.15);
        const scale = i === 6 ? .65 : .8;
        c.scale(scale, scale);
        c.translate(-.5, -.5);
      }
      c.drawImage(img, 0, 0, 1, 1);
      return cv.toDataURL().split(',')[1];
    });
  }, readFileSync(new URL('favicon.svg', root), 'utf8'));
  const buffers = icons.map(s => Buffer.from(s, 'base64'));
  mkdirSync(new URL('icons/', root), { recursive: true });
  save('apple-touch-icon.png', buffers[3]);
  save('icons/comet-192.png', buffers[4]);
  save('icons/comet-512.png', buffers[5]);
  save('icons/comet-maskable.png', buffers[6]);

  // SVG 非対応のブラウザ用に3サイズの PNG を ICO にまとめる。
  const header = Buffer.alloc(6 + 3 * 16);
  header[2] = 1;
  header[4] = 3;
  let pos = header.length;
  [16, 32, 48].forEach((n, i) => {
    const at = 6 + i * 16;
    header[at] = header[at + 1] = n;
    header[at + 4] = 1;
    header[at + 6] = 32;
    header.writeUInt32LE(buffers[i].length, at + 8);
    header.writeUInt32LE(pos, at + 12);
    pos += buffers[i].length;
  });
  save('favicon.ico', Buffer.concat([header, ...buffers.slice(0, 3)]));
} finally {
  await browser.close();
}
