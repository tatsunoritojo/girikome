// 配布元の 2k JPEG をそのまま埋め込む。file: でも WebGL に渡せる形にする。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const dir = process.argv[2];
assert(dir, 'node tools/pack-maps.mjs <2k_*.jpg のあるフォルダ>');
const credit = '// Solar System Scope | https://www.solarsystemscope.com/textures/ | CC BY 4.0 https://creativecommons.org/licenses/by/4.0/';
for (const name of ['mars','earth_daymap','earth_clouds','mercury','jupiter','neptune','stars_milky_way']) {
  const data = readFileSync(join(dir, '2k_' + name + '.jpg'));
  assert(data.readUInt16BE(0) === 0xffd8 && data.readUInt16BE(data.length - 2) === 0xffd9);
  writeFileSync(new URL('../art/' + name + '.js', import.meta.url),
    credit + '\nGK.X.map("' + name + '","data:image/jpeg;base64,' + data.toString('base64') + '");\n');
}
