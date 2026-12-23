// 7体の GLB と control.json をゲーム用に変換する。使い方は NOTES.md 参照。
// 単一の親、固定の材質、線形補間のクリップだけを扱う。形状キーは最大6個。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const src = process.argv[2], out = new URL('../stars/', import.meta.url);
assert(src, 'node tools/pack-stars.mjs <A〜Gの親フォルダ>');
mkdirSync(out, { recursive: true });

function pack(id) {
  const read = name => readFileSync(join(src, id, name));
  const ctl = JSON.parse(read('control.json')), glb = read('model.glb');
  assert.equal(ctl.id, id);
  const end = 20 + glb.readUInt32LE(12), g = JSON.parse(glb.subarray(20, end)), bin = glb.subarray(end + 8);
  const root = g.nodes[g.scenes[g.scene].nodes[0]];
  assert.equal(root.name, 'Giri_' + id);
  assert.equal(root.children.length, g.nodes.length - 1);

  function view(a, type, n) {
    const v = g.bufferViews[a.bufferView];
    assert(!v.byteStride);
    const T = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }[type];
    return new T(bin.buffer, bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), n);
  }
  function values(index) {
    const a = g.accessors[index], size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], n = a.count * size;
    assert(size && !a.normalized);
    const data = a.bufferView == null ? new Float32Array(n) : view(a, a.componentType, n);
    if (!a.sparse) return data;
    const s = a.sparse, offsets = view(s.indices, s.indices.componentType, s.count);
    const delta = view(s.values, a.componentType, s.count * size), result = data.slice();
    offsets.forEach((j, i) => result.set(delta.subarray(i * size, (i + 1) * size), j * size));
    return result;
  }

  const materials = g.materials.map(m => {
    const p = m.pbrMetallicRoughness, ext = m.extensions || {}, name = m.name.slice(2);
    return { color: p.baseColorFactor || [1, 1, 1, 1], emit: m.emissiveFactor || [0, 0, 0],
      rough: p.roughnessFactor ?? 1, metal: p.metallicFactor ?? 1, unlit: !!ext.KHR_materials_unlit,
      spec: ext.KHR_materials_specular?.specularFactor ?? 1, coat: ext.KHR_materials_clearcoat?.clearcoatFactor || 0,
      glow: ctl.glow?.[name] };
  });
  const nodes = root.children.map(i => {
    const n = g.nodes[i];
    assert(!n.children && !n.matrix && !n.rotation);
    // 選択画面だけ、輪郭線と描き込まれたハイライトを照明に置き換える。
    const ink = /_(outline|line|glints)$/.test(n.name);
    return { round: ctl.keep_round.includes(n.name), ink: ink || undefined, pos: n.translation, show: ctl.show[n.name], tracks: {} };
  });
  for (const clip of g.animations) {
    assert(ctl.clips[clip.name]);
    for (const { sampler, target } of clip.channels) {
      const { input, output, interpolation } = clip.samplers[sampler];
      assert.equal(interpolation, 'LINEAR');
      if (target.path === 'scale') continue; // 表情の表示切替には show を使う
      assert(['weights', 'translation', 'rotation'].includes(target.path));
      const node = nodes[root.children.indexOf(target.node)];
      const tracks = node.tracks[clip.name] ||= {};
      tracks[target.path] = [Array.from(values(input)), Array.from(values(output))];
    }
  }
  assert.equal(g.animations.length, 5);

  // 位置は符号付き16ビット、法線と頂点色は8ビット。差分にも同じ精度を使う。
  const chunks = [], draws = [], indices = [];
  let vertices = 0;
  root.children.forEach((node, part) => {
    for (const p of g.meshes[g.nodes[node].mesh].primitives) {
      const targets = p.targets || [];
      assert(targets.length <= 6 && (p.mode ?? 4) === 4);
      const xyz = values(p.attributes.POSITION), count = xyz.length / 3;
      const buf = Buffer.alloc(count * 72);
      function write(attr, offset, bytes, scale) {
        const a = values(attr);
        assert.equal(a.length, xyz.length);
        for (let i = 0; i < a.length; i++) {
          const j = Math.floor(i / 3) * 72 + offset + i % 3 * bytes, v = Math.round(a[i] * scale);
          if (bytes === 2) buf.writeInt16LE(v, j);
          else if (scale === 255) buf.writeUInt8(v, j);
          else buf.writeInt8(v, j);
        }
      }
      write(p.attributes.POSITION, 0, 2, 16383);
      write(p.attributes.NORMAL, 6, 1, 127);
      write(p.attributes.COLOR_0, 9, 1, 255);
      targets.forEach((t, i) => {
        write(t.POSITION, 12 + i * 10, 2, 16383);
        write(t.NORMAL, 18 + i * 10, 1, 63);
      });
      const ids = values(p.indices);
      draws.push({ part, mat: p.material, offset: indices.length * 2, count: ids.length });
      for (const j of ids) indices.push(vertices + j);
      chunks.push(buf);
      vertices += count;
    }
  });
  assert(vertices < 65536);
  draws.sort((a, b) => materials[b.mat].color[3] - materials[a.mat].color[3]);
  const meta = { nodes, materials, draws, vertices, clips: ctl.clips };
  const header = Buffer.from(JSON.stringify(meta, (_, x) => typeof x === 'number' ? +x.toFixed(6) : x) + '\n');
  const data = gzipSync(Buffer.concat([header, ...chunks, Buffer.from(new Uint16Array(indices).buffer)]), { level: 9 });
  const script = 'GK.Stars.unpack("' + id + '","' + data.toString('base64') + '");\n';
  writeFileSync(new URL(id + '.js', out), script);
  console.log(id, indices.length / 3, '三角形', script.length, 'バイト');
}
for (const id of 'ABCDEFG') pack(id);
