const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');
function load(file, dependencies = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', 'require', compiled)(module, module.exports, (key) => key in dependencies ? dependencies[key] : require(key));
  return module.exports;
}
const kit = load(path.join(__dirname, '../../kit/math.ts'));
const gan = load(path.join(__dirname, 'ganMath.ts'), { '@/widgets/kit': kit });
const a = gan.createArena();
const { discriminator: d, generator: g } = a;
const grad = (n) => ({ w1: new Float64Array(n.params.w1.length), b1: new Float64Array(n.params.b1.length), w2: new Float64Array(n.params.w2.length), b2: new Float64Array(n.params.b2.length) });
const epsilon = 1e-5;
function near(a, b) { assert(Math.abs(a - b) < 1e-7 + 1e-5 * Math.abs(b), `${a} != ${b}`); }
for (const net of [g, d]) {
  const x = [0.4, -0.8];
  const u = Array.from({ length: net.outputs }, (_, i) => i ? -0.3 : 0.7);
  const f = gan.forward(net, x), derivatives = grad(net);
  const dx = gan.backward(net, x, f.h, u, derivatives);
  const objective = () => gan.forward(net, x).y.reduce((sum, value, i) => sum + value * u[i], 0);
  for (const key of ['w1', 'b1', 'w2', 'b2']) for (let i = 0; i < net.params[key].length; i++) {
    net.params[key][i] += epsilon; const plus = objective();
    net.params[key][i] -= 2 * epsilon; const minus = objective();
    net.params[key][i] += epsilon;
    near(derivatives[key][i], (plus - minus) / (2 * epsilon));
  }
  for (let i = 0; i < 2; i++) {
    x[i] += epsilon; const plus = objective();
    x[i] -= 2 * epsilon; const minus = objective();
    x[i] += epsilon;
    near(dx[i], (plus - minus) / (2 * epsilon));
  }
}
for (const kind of ['minimax', 'nonSaturating']) for (const logit of [-10, -2, 0, 2, 10]) near(gan.generatorDerivative(logit, kind), (gan.generatorLoss(logit + epsilon, kind) - gan.generatorLoss(logit - epsilon, kind)) / (2 * epsilon));
for (const kind of ['minimax', 'nonSaturating']) {
  const z = [-0.2, 0.8];
  const gf = gan.forward(g, z), point = [gf.y[0], gf.y[1]], df = gan.forward(d, point);
  const dx = gan.backward(d, point, df.h, [gan.generatorDerivative(df.y[0], kind)], null);
  const gradients = grad(g);
  gan.backward(g, z, gf.h, dx, gradients);
  const objective = () => gan.generatorLoss(gan.forward(d, gan.generated(g, z)).y[0], kind);
  for (const key of ['w1', 'b1', 'w2', 'b2']) for (let i = 0; i < g.params[key].length; i++) {
    g.params[key][i] += epsilon; const plus = objective();
    g.params[key][i] -= 2 * epsilon; const minus = objective();
    g.params[key][i] += epsilon;
    near(gradients[key][i], (plus - minus) / (2 * epsilon));
  }
}
console.log('Gradientes de redes, entradas y pérdidas compuestas verificados por diferencias finitas.');
for (const [kind, dr, gr, ds] of [['minimax', .002, .002, 2], ['nonSaturating', .002, .002, 2], ['minimax', .01, .0002, 5]]) {
  const arena = gan.createArena();
  for (let i = 0; i < 1000; i++) gan.trainStep(arena, kind, dr, gr, ds);
  const zs = gan.samples(72, 1024, 'noise');
  const points = zs.map((z) => gan.generated(arena.generator, z));
  const counts = gan.MODES.map((center) => points.filter((p) => Math.hypot(p[0] - center[0], p[1] - center[1]) < 0.45).length);
  assert(points.flat().every(Number.isFinite));
  console.log(kind, 'D:', dr, 'G:', gr, 'pasos D:', ds, '| pasos G:', arena.step, '| puntos a <0.45 de cada modo:', counts.join(','));
}
