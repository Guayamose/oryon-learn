const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, 'diracMath.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleExports = { exports: {} };
new Function('module', 'exports', code)(moduleExports, moduleExports.exports);
const { field, update, linearization, eigenvalues, trajectory } = moduleExports.exports;
const h = 1e-6;
function close(x, y) { assert(Math.abs(x - y) < 1e-7, `${x} != ${y}`); }
function derivative(fun, x, coordinate) {
  const a = [...x], b = [...x]; a[coordinate] += h; b[coordinate] -= h;
  return (fun(a) - fun(b)) / (2 * h);
}
const softplus = (z) => Math.max(z, 0) + Math.log1p(Math.exp(-Math.abs(z)));
const gamma = 0.7, point = [0.8, -1.2];
for (const method of ['simultaneous', 'alternating', 'extragradient', 'r1', 'wgan-gp']) {
  const gp = method === 'wgan-gp';
  const gLoss = ([theta, psi]) => gp ? -theta * psi : softplus(-theta * psi);
  const dObjective = ([theta, psi]) => gp
    ? -theta * psi - gamma * (Math.abs(psi) - 1) ** 2 / 2
    : -softplus(theta * psi) - (method === 'r1' ? gamma * psi * psi / 2 : 0);
  const v = field(point, method, gamma);
  close(v[0], -derivative(gLoss, point, 0));
  close(v[1], derivative(dObjective, point, 1));
  const matrices = linearization(method, 0.3, gamma);
  if (!matrices) continue;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const f = (x) => field(x, method, gamma)[i];
    const m = (x) => update(x, method, 0.3, gamma)[i];
    close(matrices.field[i][j], derivative(f, [0, 0], j));
    close(matrices.step[i][j], derivative(m, [0, 0], j));
  }
  const eig = eigenvalues(matrices.field);
  const rho = Math.max(...eigenvalues(matrices.step).map(({ re, im }) => Math.hypot(re, im)));
  const end = trajectory([1.2, 0.8], method, 0.3, gamma, 200).points.at(-1);
  console.log(method, 'λ campo:', eig, 'radio paso:', rho.toFixed(6), 'fin:', end.map((v) => v.toFixed(4)));
}
assert(field([0, h], 'wgan-gp', gamma)[1] > 0);
assert(field([0, -h], 'wgan-gp', gamma)[1] < 0);
assert.strictEqual(linearization('wgan-gp', 0.3, gamma), null);
console.log('Gradientes y jacobianos comprobados; WGAN-GP tiene límites laterales distintos en ψ=0.');
