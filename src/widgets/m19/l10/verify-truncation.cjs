const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');
function load(file, dependencies = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', 'require', compiled)(module, module.exports, (name) => name in dependencies ? dependencies[name] : require(name));
  return module.exports;
}
const kit = load(path.join(__dirname, '../../kit/math.ts'));
const t = load(path.join(__dirname, 'truncationMath.ts'), { '@/widgets/kit': kit });
const real = t.sample(191001).map((s) => s.point);
const generated = t.sample(191002);
const point = generated[0];
assert.deepStrictEqual(t.truncate(point, 1, 'global'), point.point);
assert.deepStrictEqual(t.truncate(point, 0, 'global'), t.MEAN);
assert.deepStrictEqual(t.truncate(point, 0, 'component'), t.CENTERS[point.component]);
assert.deepStrictEqual(t.sample(191002), generated);
assert.deepStrictEqual(t.metrics([[0, 0], [1, 0]], [[0, 0], [0.1, 0]], 0.2), { precision: 1, coverage: 0.5 });
for (const mode of ['global', 'component']) {
  const data = t.curves(real, generated, mode);
  assert(data.every(({ precision, coverage }) => precision >= 0 && precision <= 1 && coverage >= 0 && coverage <= 1));
  for (const i of [0, 10, 20]) console.log(mode, 'psi', data[i].psi, 'precisión', data[i].precision.toFixed(4), 'cobertura', data[i].coverage.toFixed(4));
}
