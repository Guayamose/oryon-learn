// Verificación independiente de las funciones numéricas de los widgets, sin navegador.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const assert = require('assert');
function compile(file, expose = '') {
  const source = fs.readFileSync(file, 'utf8') + '\n' + expose;
  return ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
}
function run(file, expose, dependencies) {
  const module = { exports: {} };
  const customRequire = (name) => name in dependencies ? dependencies[name] : require(name);
  new Function('module', 'exports', 'require', compile(file, expose))(module, module.exports, customRequire);
  return module.exports;
}
const kit = run(path.join(__dirname, '../../kit/math.ts'), '', {});
const codebook = run(path.join(__dirname, 'CodebookDynamics.tsx'), 'export const probe = { initial, assign, advance, cells, DATA };', { '@/widgets/kit': kit });
const { initial, assign, advance, cells, DATA } = codebook.probe;
for (const mode of ['gradient', 'ema']) {
  for (const restart of [false, true]) {
    let state = initial();
    const before = assign(state.codes);
    for (let i = 0; i < 80; i++) {
      const next = advance(state, mode, restart);
      if (mode === 'gradient' && !restart) assert(assign(next.codes).mse <= assign(state.codes).mse + 1e-12);
      state = next;
    }
    const after = assign(state.codes);
    assert(after.perplexity >= 1 && after.perplexity <= 16 + 1e-12);
    assert.strictEqual(after.count.reduce((a, b) => a + b, 0), DATA.length);
    const used = after.count.filter((n) => n).length;
    if (restart) assert(used > before.count.filter((n) => n).length);
    console.log(mode, 'reinicio:', restart, 'uso:', used, 'perplejidad:', after.perplexity.toFixed(3), 'error:', after.mse.toFixed(4), 'reinicios:', state.resets);
    for (const [i, poly] of cells(state.codes).entries()) for (const point of poly) {
      const d = (p) => (p[0] - point[0]) ** 2 + (p[1] - point[1]) ** 2;
      assert(state.codes.every((other) => d(state.codes[i]) <= d(other) + 1e-7));
    }
  }
}
const fsq = run(path.join(__dirname, 'FsqGrid.tsx'), 'export const probe = { bound, roundEven, lattice };', { '@/widgets/kit': kit, '@/widgets/kit/Scene3D': {} });
const { bound, roundEven, lattice } = fsq.probe;
for (const levels of [8, 5]) {
  const values = new Set();
  assert(Math.abs(bound(0, levels)) < 0.001);
  for (let i = -35000; i <= 35000; i++) values.add(roundEven(bound(i / 10000, levels)));
  assert.strictEqual(values.size, levels);
  assert.strictEqual(Math.min(...values), -Math.floor(levels / 2));
  assert.strictEqual(Math.max(...values), Math.ceil(levels / 2) - 1);
  console.log('niveles FSQ', levels, ':', [...values].sort((a, b) => a - b));
}
assert.deepStrictEqual([-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map(roundEven), [-2, -2, 0, 0, 2, 2]);
assert.strictEqual(lattice.length, 200);
const indices = new Set();
for (let x = -4; x <= 3; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) indices.add(x + 4 + 8 * (y + 2) + 40 * (z + 2));
assert.strictEqual(indices.size, 200);
assert.strictEqual(Math.min(...indices), 0);
assert.strictEqual(Math.max(...indices), 199);
console.log('índices FSQ: 0 a 199 sin repeticiones');
