import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, ControlGroup, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { num, r2, useElementWidth } from './lib';

/*
  Interactivo 3 de m00-l13: tijeras sobre el grafo.
  Pregunta: ¿qué corta exactamente cada herramienta (detach, no_grad, requires_grad_(False)) y qué parámetros dejan
  de recibir gradiente?
  Tres grafos escalares con dos ramas: un ajuste fino con un regularizador sobre las características, el objetivo de
  una actualización TD y una actualización del actor en actor-crítico. El lector pulsa una arista para cortarla con
  .detach() (el corte es de ese uso, no del tensor), un bloque para envolverlo en torch.no_grad() o un parámetro para
  quitarle requires_grad. Las aristas por las que fluye gradiente se iluminan con su valor; las lecturas dan .grad
  de cada parámetro, los nodos registrados, los tensores guardados y los que se construyen para nada.
*/

const mono = 'var(--font-mono)';
const C_PARAM = 'var(--viz-1)';
const C_GRAD = 'var(--viz-5)';
const C_CUT = 'var(--viz-8)';
const C_OFF = 'var(--ink-3)';

type Kind = 'param' | 'data' | 'op';

interface GNode {
  id: string;
  label: string; // texto en la figura
  py: string; // nombre en el código
  kind: Kind;
  col: number;
  row: number;
  value?: number;
  inputs?: string[];
  f?: (v: number[]) => number;
  /** derivadas parciales respecto a cada entrada */
  d?: (v: number[], out: number) => number[];
  /** tensores que guarda, según qué entradas requieren grad (sin contar los números de Python envueltos) */
  saves?: (rgIn: boolean[]) => number;
  /** nodos grad_fn que crea la línea de código de esta caja (comprobado con torch 2.11) */
  ops?: (rgIn: boolean[]) => number;
  gradFn?: string;
  block?: string;
}

interface Scenario {
  key: string;
  label: string;
  goal: string;
  nodes: GNode[];
  loss: string;
  /** tab: dónde va la pestaña del bloque en la disposición horizontal */
  blocks: { id: string; label: string; tab?: 'tl' | 'tr' | 'br' }[];
  /** código de cada nodo op, en función de cómo se usan sus entradas */
  code: (use: (from: string, to: string) => string) => string[];
  check: (res: Result) => { tone: 'good' | 'warn' | 'info'; text: string };
}

interface State {
  rg: Record<string, boolean>;
  cut: Record<string, boolean>; // clave `${from}>${to}`
  noGrad: Record<string, boolean>;
}

interface Result {
  values: Record<string, number>;
  req: Record<string, boolean>;
  flows: Record<string, boolean>; // arista por la que viaja gradiente en el backward
  edgeGrad: Record<string, number>;
  grad: Record<string, number | null>;
  error: string | null;
  recorded: number;
  saved: number;
  wasted: number;
  state: State;
}

const tanhD = (v: number[], out: number) => [(1 - out * out) * v[1], (1 - out * out) * v[0]];

const SCENARIOS: Scenario[] = [
  {
    key: 'ft',
    label: 'Ajuste fino',
    goal: 'Congela el encoder: solo $\\theta_h$ debe recibir gradiente, y sin construir el grafo del encoder.',
    loss: 'L',
    blocks: [{ id: 'enc', label: 'encoder' }],
    nodes: [
      { id: 'x', label: 'x = 1.5', py: 'x', kind: 'data', col: 0, row: 0, value: 1.5 },
      { id: 'te', label: 'θₑ', py: 'theta_e', kind: 'param', col: 0, row: 1.25, value: 0.8 },
      { id: 'h', label: 'h = tanh(θₑ x)', py: 'h', kind: 'op', col: 1, row: 0.6, inputs: ['te', 'x'], f: (v) => Math.tanh(v[0] * v[1]), d: tanhD, saves: () => 2, ops: () => 2, gradFn: 'TanhBackward0', block: 'enc' },
      { id: 'th', label: 'θₕ', py: 'theta_h', kind: 'param', col: 1, row: 2.1, value: 1.2 },
      { id: 'lr', label: 'R = 0.1 h²', py: 'reg', kind: 'op', col: 2, row: 0, inputs: ['h'], f: (v) => 0.1 * v[0] * v[0], d: (v) => [0.2 * v[0]], saves: () => 1, ops: () => 2, gradFn: 'MulBackward0' },
      { id: 'lt', label: 'E = (θₕ h − 0.5)²', py: 'err', kind: 'op', col: 2, row: 1.55, inputs: ['th', 'h'], f: (v) => (v[0] * v[1] - 0.5) ** 2, d: (v) => [2 * (v[0] * v[1] - 0.5) * v[1], 2 * (v[0] * v[1] - 0.5) * v[0]], saves: (r) => 1 + (r[0] ? 1 : 0) + (r[1] ? 1 : 0), ops: () => 3, gradFn: 'PowBackward0' },
      { id: 'L', label: 'L = E + R', py: 'L', kind: 'op', col: 3, row: 0.8, inputs: ['lt', 'lr'], f: (v) => v[0] + v[1], d: () => [1, 1], saves: () => 0, ops: () => 1, gradFn: 'AddBackward0' },
    ],
    code: (use) => [
      `h = torch.tanh(${use('te', 'h')} * x)`,
      `reg = 0.1 * ${use('h', 'lr')} ** 2`,
      `err = (${use('th', 'lt')} * ${use('h', 'lt')} - 0.5) ** 2`,
      `L = ${use('lt', 'L')} + ${use('lr', 'L')}`,
    ],
    check: (r) => {
      if (r.error) return { tone: 'warn', text: 'La pérdida ya no requiere gradiente: has cortado todos los caminos.' };
      const okH = r.grad.th !== null;
      const okE = r.grad.te === null;
      if (okH && okE && r.wasted === 0) return { tone: 'good', text: 'Conseguido: $\\theta_h$ recibe gradiente, $\\theta_e$ no, y el encoder no registra nada. Es lo que hace un ajuste fino con el encoder congelado.' };
      if (okH && okE) return { tone: 'info', text: `Gradientes correctos, pero el encoder sigue registrando su grafo (${r.wasted} ${r.wasted === 1 ? 'nodo' : 'nodos'} \`grad_fn\`) y guardando tensores que ningún backward usará. Con \`no_grad\` o \`requires_grad_(False)\` no se construiría.` };
      if (!okH) return { tone: 'warn', text: '$\\theta_h$ no recibe gradiente: el corte está en su camino.' };
      if (r.state.cut['h>lt'] || r.state.cut['h>lr']) return { tone: 'warn', text: '$\\theta_e$ todavía recibe gradiente. Fíjate en que $h$ se usa dos veces: un `detach` corta un uso, no el tensor.' };
      return { tone: 'warn', text: '$\\theta_e$ recibe gradiente por las dos ramas que salen de $h$: la del error y la del regularizador.' };
    },
  },
  {
    key: 'td',
    label: 'Objetivo TD',
    goal: 'Semigradiente TD: el objetivo $y = r + \\gamma\\,\\theta\\,\\phi(s\')$ debe contar como constante. $\\theta$ solo recibe gradiente por la rama de $q$ (con $\\delta = q - y$, el semigradiente es $\\delta\\,\\phi(s)$).',
    loss: 'L',
    blocks: [{ id: 'tgt', label: 'objetivo', tab: 'br' }],
    nodes: [
      { id: 'f', label: 'φ(s) = 1', py: 'phi_s', kind: 'data', col: 0, row: 0, value: 1 },
      { id: 't', label: 'θ', py: 'theta', kind: 'param', col: 0, row: 1, value: 0.7 },
      { id: 'f2', label: "φ(s') = 0.6", py: 'phi_s2', kind: 'data', col: 0, row: 2, value: 0.6 },
      { id: 'q', label: 'q = θ φ(s)', py: 'q', kind: 'op', col: 1, row: 0.3, inputs: ['t', 'f'], f: (v) => v[0] * v[1], d: (v) => [v[1], v[0]], saves: (r) => (r[0] ? 1 : 0) + (r[1] ? 1 : 0), ops: () => 1, gradFn: 'MulBackward0' },
      { id: 'q2', label: "q' = θ φ(s')", py: 'q_next', kind: 'op', col: 1, row: 1.8, inputs: ['t', 'f2'], f: (v) => v[0] * v[1], d: (v) => [v[1], v[0]], saves: (r) => (r[0] ? 1 : 0) + (r[1] ? 1 : 0), ops: () => 1, gradFn: 'MulBackward0', block: 'tgt' },
      { id: 'y', label: "y = 0.5 + 0.9 q'", py: 'y', kind: 'op', col: 2, row: 1.8, inputs: ['q2'], f: (v) => 0.5 + 0.9 * v[0], d: () => [0.9], saves: () => 0, ops: () => 2, gradFn: 'AddBackward0', block: 'tgt' },
      { id: 'L', label: 'L = ½ (q − y)²', py: 'L', kind: 'op', col: 3, row: 0.9, inputs: ['q', 'y'], f: (v) => 0.5 * (v[0] - v[1]) ** 2, d: (v) => [v[0] - v[1], v[1] - v[0]], saves: () => 1, ops: () => 3, gradFn: 'MulBackward0' },
    ],
    code: (use) => [`q = ${use('t', 'q')} * phi_s`, `q_next = ${use('t', 'q2')} * phi_s2`, `y = 0.5 + 0.9 * ${use('q2', 'y')}`, `L = 0.5 * (${use('q', 'L')} - ${use('y', 'L')}) ** 2`],
    check: (r) => {
      if (r.error) return { tone: 'warn', text: 'La pérdida no requiere gradiente: $\\theta$ no aprendería nada.' };
      const semi = (r.values.q - r.values.y) * 1;
      const throughTarget = r.flows['y>L'];
      if (r.grad.t === null) return { tone: 'warn', text: '$\\theta$ no recibe gradiente: has cortado también la rama de $q$.' };
      if (throughTarget) return { tone: 'warn', text: `El gradiente también atraviesa el objetivo: $\\partial L/\\partial\\theta = \\delta\\,(\\phi(s) - \\gamma\\phi(s')) = ${num(r.grad.t!, 4)}$. Es el gradiente residual, no la actualización TD; el semigradiente sería $\\delta\\,\\phi(s) = ${num(semi, 4)}$.` };
      if (r.wasted > 0) return { tone: 'info', text: `Semigradiente correcto, $\\delta\\,\\phi(s) = ${num(r.grad.t!, 4)}$, pero el objetivo registra ${r.wasted} ${r.wasted === 1 ? 'nodo' : 'nodos'} \`grad_fn\` para nada. Calcularlo dentro de \`torch.no_grad()\` ahorra el grafo.` };
      return { tone: 'good', text: `Conseguido: $\\partial L/\\partial\\theta = \\delta\\,\\phi(s) = ${num(r.grad.t!, 4)}$, el semigradiente que usan TD y DQN, y el objetivo no registra nada.` };
    },
  },
  {
    key: 'ac',
    label: 'Actor-crítico',
    goal: 'Actualiza solo el actor con $L = -Q_\\psi(s, a)$: $\\phi$ debe recibir gradiente a través del crítico, y $\\psi$ no debe recibir nada.',
    loss: 'L',
    blocks: [
      { id: 'actor', label: 'actor', tab: 'tr' },
      { id: 'critic', label: 'crítico', tab: 'tr' },
    ],
    nodes: [
      { id: 's', label: 's = 1', py: 's', kind: 'data', col: 0, row: 0, value: 1 },
      { id: 'p', label: 'φ', py: 'phi', kind: 'param', col: 0, row: 1, value: 0.4 },
      { id: 'a', label: 'a = tanh(φ s)', py: 'a', kind: 'op', col: 1, row: 0.5, inputs: ['p', 's'], f: (v) => Math.tanh(v[0] * v[1]), d: tanhD, saves: () => 2, ops: () => 2, gradFn: 'TanhBackward0', block: 'actor' },
      { id: 'ps', label: 'ψ', py: 'psi', kind: 'param', col: 1, row: 1.9, value: 0.9 },
      { id: 'Q', label: 'Q = ψ a − ½ a²', py: 'Q', kind: 'op', col: 2, row: 1.2, inputs: ['ps', 'a'], f: (v) => v[0] * v[1] - 0.5 * v[1] * v[1], d: (v) => [v[1], v[0] - v[1]], saves: (r) => (r[0] ? 1 : 0) + (r[1] ? 2 : 0), ops: (r) => (r[0] || r[1] ? 2 : 0) + (r[1] ? 2 : 0), gradFn: 'SubBackward0', block: 'critic' },
      { id: 'L', label: 'L = −Q', py: 'L', kind: 'op', col: 3, row: 1.2, inputs: ['Q'], f: (v) => -v[0], d: () => [-1], saves: () => 0, ops: () => 1, gradFn: 'NegBackward0' },
    ],
    code: (use) => [`a = torch.tanh(${use('p', 'a')} * s)`, `Q = ${use('ps', 'Q')} * ${use('a', 'Q')} - 0.5 * ${use('a', 'Q')} ** 2`, `L = -${use('Q', 'L')}`],
    check: (r) => {
      if (r.error) return { tone: 'warn', text: 'Con el crítico dentro de `no_grad`, $L$ no tiene grafo y `L.backward()` falla. Congelar el crítico no es dejar de diferenciarlo: el gradiente tiene que atravesarlo para llegar a $a$.' };
      if (r.grad.p === null) return { tone: 'warn', text: 'El actor no recibe gradiente: cortar $a$ (o no registrar el actor) separa a $\\phi$ de la pérdida. La acción tiene que seguir conectada al crítico.' };
      if (r.grad.ps !== null) return { tone: 'warn', text: `$\\psi$ recibe $\\partial L/\\partial\\psi = ${num(r.grad.ps, 4)}$: este backward ensucia el \`.grad\` del crítico, que su optimizador sumaría a su propia pérdida si no se pone a cero antes.` };
      return { tone: 'good', text: `Conseguido: $\\partial L/\\partial\\phi = -(\\psi - a)(1 - a^2)s = ${num(r.grad.p!, 4)}$ atraviesa el crítico y $\\psi$ queda sin \`.grad\`. Es la actualización del actor de DDPG o SAC.` };
    },
  },
];

const LABELS_EN: Record<string, string> = { ft: 'Fine-tuning', td: 'TD target', ac: 'Actor-critic' };
const GOALS_EN: Record<string, string> = {
  ft: String.raw`Freeze the encoder: only $\theta_h$ should receive gradients, without building the encoder graph.`,
  td: String.raw`TD semi-gradient: target $y = r + \gamma\,\theta\,\phi(s')$ must count as constant. $\theta$ receives gradients only through $q$ (with $\delta = q - y$, the semi-gradient is $\delta\,\phi(s)$).`,
  ac: String.raw`Update only the actor with $L = -Q_\psi(s, a)$: $\phi$ must receive a gradient through the critic, while $\psi$ receives none.`,
};
const blockEn = (id: string) => ({ enc: 'encoder', tgt: 'target', actor: 'actor', critic: 'critic' } as Record<string, string>)[id] ?? id;
function checkEnglish(key: string, r: Result): { tone: 'good' | 'warn' | 'info'; text: string } {
  if (key === 'ft') {
    if (r.error) return { tone: 'warn', text: 'The loss no longer requires gradients: all paths have been cut.' };
    const okH = r.grad.th !== null, okE = r.grad.te === null;
    if (okH && okE && r.wasted === 0) return { tone: 'good', text: String.raw`Done: $\theta_h$ receives a gradient, $\theta_e$ does not, and the encoder records nothing. This is fine-tuning with a frozen encoder.` };
    if (okH && okE) return { tone: 'info', text: `Gradients are correct, but the encoder still records ${r.wasted} \`grad_fn\` nodes and saves tensors no backward uses. \`no_grad\` or \`requires_grad_(False)\` avoids building the graph.` };
    if (!okH) return { tone: 'warn', text: String.raw`$\theta_h$ receives no gradient: its path is cut.` };
    if (r.state.cut['h>lt'] || r.state.cut['h>lr']) return { tone: 'warn', text: String.raw`$\theta_e$ still receives a gradient. $h$ is used twice: ` + '`detach`' + ' cuts one use, not the tensor.' };
    return { tone: 'warn', text: String.raw`$\theta_e$ receives gradients along both branches from $h$: error and regularizer.` };
  }
  if (key === 'td') {
    if (r.error) return { tone: 'warn', text: String.raw`Loss requires no gradient: $\theta$ would learn nothing.` };
    const semi = (r.values.q - r.values.y) * 1;
    if (r.grad.t === null) return { tone: 'warn', text: String.raw`$\theta$ receives no gradient: the $q$ branch is also cut.` };
    if (r.flows['y>L']) return { tone: 'warn', text: String.raw`Gradient also passes through the target: $\partial L/\partial\theta = \delta\,(\phi(s) - \gamma\phi(s')) = ${num(r.grad.t!, 4)}$. This is the residual gradient; the TD semi-gradient would be $\delta\,\phi(s) = ${num(semi, 4)}$.` };
    if (r.wasted > 0) return { tone: 'info', text: String.raw`Correct semi-gradient $\delta\,\phi(s) = ${num(r.grad.t!, 4)}$, but the target needlessly records ${r.wasted} ` + '`grad_fn`' + ' nodes. Computing it inside `torch.no_grad()` saves the graph.' };
    return { tone: 'good', text: String.raw`Done: $\partial L/\partial\theta = \delta\,\phi(s) = ${num(r.grad.t!, 4)}$, the TD and DQN semi-gradient, and the target records nothing.` };
  }
  if (r.error) return { tone: 'warn', text: 'With the critic inside `no_grad`, $L$ has no graph and `L.backward()` fails. Freezing the critic does not mean stopping differentiation through it: the gradient must reach $a$.' };
  if (r.grad.p === null) return { tone: 'warn', text: String.raw`The actor receives no gradient: cutting $a$ (or not recording the actor) separates $\phi$ from loss. The action must stay connected to the critic.` };
  if (r.grad.ps !== null) return { tone: 'warn', text: String.raw`$\psi$ receives $\partial L/\partial\psi = ${num(r.grad.ps, 4)}$: this backward pollutes the critic's ` + '`.grad`' + ', which its optimizer would add to its own loss unless cleared first.' };
  return { tone: 'good', text: String.raw`Done: $\partial L/\partial\phi = -(\psi - a)(1 - a^2)s = ${num(r.grad.p!, 4)}$ passes through the critic and $\psi$ has no ` + '`.grad`' + '. This is the DDPG or SAC actor update.' };
}

const ek = (a: string, b: string) => `${a}>${b}`;

function evaluate(sc: Scenario, st: State): Result {
  const values: Record<string, number> = {};
  const req: Record<string, boolean> = {};
  const byId: Record<string, GNode> = Object.fromEntries(sc.nodes.map((n) => [n.id, n]));
  let recorded = 0;
  let saved = 0;
  const opsOf: Record<string, number> = {};
  for (const n of sc.nodes) {
    if (n.kind !== 'op') {
      values[n.id] = n.value!;
      req[n.id] = n.kind === 'param' && st.rg[n.id];
      continue;
    }
    const v = n.inputs!.map((i) => values[i]);
    values[n.id] = n.f!(v);
    const inReq = n.inputs!.map((i) => req[i] && !st.cut[ek(i, n.id)]);
    req[n.id] = !(n.block && st.noGrad[n.block]) && inReq.some(Boolean);
    opsOf[n.id] = req[n.id] ? n.ops!(inReq) : 0;
    if (req[n.id]) {
      recorded += opsOf[n.id];
      saved += n.saves!(inReq);
    }
  }
  const flows: Record<string, boolean> = {};
  const edgeGrad: Record<string, number> = {};
  const grad: Record<string, number | null> = {};
  for (const n of sc.nodes) if (n.kind === 'param') grad[n.id] = null;
  if (!req[sc.loss]) return { values, req, flows, edgeGrad, grad, error: 'RuntimeError: element 0 of tensors does not require grad and does not have a grad_fn', recorded, saved, wasted: recorded, state: st };
  const adj: Record<string, number> = { [sc.loss]: 1 };
  const visited = new Set<string>();
  for (const n of [...sc.nodes].reverse()) {
    if (n.kind !== 'op' || !req[n.id] || adj[n.id] === undefined) continue;
    visited.add(n.id);
    const d = n.d!(n.inputs!.map((i) => values[i]), values[n.id]);
    n.inputs!.forEach((i, k) => {
      const e = ek(i, n.id);
      if (!req[i] || st.cut[e]) return;
      flows[e] = true;
      const g = adj[n.id] * d[k];
      edgeGrad[e] = (edgeGrad[e] ?? 0) + g;
      adj[i] = (adj[i] ?? 0) + g;
    });
  }
  for (const n of sc.nodes) if (n.kind === 'param' && req[n.id] && adj[n.id] !== undefined) grad[n.id] = adj[n.id];
  const wasted = sc.nodes.filter((n) => n.kind === 'op' && req[n.id] && !visited.has(n.id)).reduce((s, n) => s + opsOf[n.id], 0);
  void byId;
  return { values, req, flows, edgeGrad, grad, error: null, recorded, saved, wasted, state: st };
}

const initialState = (sc: Scenario): State => ({
  rg: Object.fromEntries(sc.nodes.filter((n) => n.kind === 'param').map((n) => [n.id, true])),
  cut: {},
  noGrad: {},
});

export default function GraphScissors({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState('ft');
  const sc = SCENARIOS.find((s) => s.key === key)!;
  const [states, setStates] = useState<Record<string, State>>(() => Object.fromEntries(SCENARIOS.map((s) => [s.key, initialState(s)])));
  const st = states[key];
  const set = (next: State) => setStates({ ...states, [key]: next });
  const res = useMemo(() => evaluate(sc, st), [sc, st]);
  const verdict = en ? checkEnglish(key, res) : sc.check(res);
  const [ref, W] = useElementWidth<HTMLDivElement>(640);
  const vertical = W < 560;

  /* ---------- geometría ---------- */
  const maxCol = Math.max(...sc.nodes.map((n) => n.col));
  const maxRow = Math.max(...sc.nodes.map((n) => n.row));
  const nodeW = vertical ? Math.min(118, r2((W - 16) / 3.15)) : Math.min(140, r2(W / 5));
  const nodeH = 50;
  const pad = nodeW / 2 + 4;
  const blockPad = 10;
  const tabH = 20;
  const span = vertical ? 108 : 78;
  const H = vertical ? r2(40 + maxCol * span + nodeH) : r2(40 + maxRow * span + nodeH);
  const pos = (n: GNode) => {
    if (!vertical) return { x: r2(pad + ((W - 2 * pad) * n.col) / maxCol), y: r2(36 + nodeH / 2 + n.row * span) };
    return { x: r2(pad + ((W - 2 * pad) * n.row) / Math.max(1, maxRow)), y: r2(36 + nodeH / 2 + n.col * span) };
  };
  const P: Record<string, { x: number; y: number }> = Object.fromEntries(sc.nodes.map((n) => [n.id, pos(n)]));

  // punto en el borde de la caja en dirección a otro punto
  const border = (c: { x: number; y: number }, to: { x: number; y: number }) => {
    const dx = to.x - c.x;
    const dy = to.y - c.y;
    const sxs = Math.abs(dx) > 1e-9 ? nodeW / 2 / Math.abs(dx) : Infinity;
    const sys = Math.abs(dy) > 1e-9 ? nodeH / 2 / Math.abs(dy) : Infinity;
    const s = Math.min(sxs, sys);
    return { x: r2(c.x + dx * s), y: r2(c.y + dy * s) };
  };

  const toggleCut = (e: string) => set({ ...st, cut: { ...st.cut, [e]: !st.cut[e] } });
  const toggleRg = (id: string) => set({ ...st, rg: { ...st.rg, [id]: !st.rg[id] } });
  const toggleNg = (b: string) => set({ ...st, noGrad: { ...st.noGrad, [b]: !st.noGrad[b] } });

  const edges = sc.nodes.flatMap((n) => (n.inputs ?? []).map((i) => ({ from: i, to: n.id })));
  const params = sc.nodes.filter((n) => n.kind === 'param');
  const byId = Object.fromEntries(sc.nodes.map((n) => [n.id, n]));
  const fs = vertical ? 10.5 : 11.5;

  /* ---------- código generado ---------- */
  const use = (from: string, to: string) => (st.cut[ek(from, to)] ? `${byId[from].py}.detach()` : byId[from].py);
  const codeLines: { text: string; indent: number; hl?: 'cut' | 'ng' | 'rg' }[] = [];
  for (const p of params) if (!st.rg[p.id]) codeLines.push({ text: `${p.py}.requires_grad_(False)`, indent: 0, hl: 'rg' });
  const opNodes = sc.nodes.filter((n) => n.kind === 'op');
  const bodies = sc.code(use);
  let openBlock: string | null = null;
  opNodes.forEach((n, i) => {
    const inNg = n.block && st.noGrad[n.block] ? n.block : null;
    if (inNg && inNg !== openBlock) codeLines.push({ text: `with torch.no_grad():   # ${sc.blocks.find((b) => b.id === inNg)!.label}`, indent: 0, hl: 'ng' });
    openBlock = inNg;
    codeLines.push({ text: bodies[i], indent: inNg ? 1 : 0, hl: bodies[i].includes('.detach()') ? 'cut' : undefined });
  });
  codeLines.push({ text: 'L.backward()', indent: 0 });

  return (
    <Widget
      onReset={() => setStates(Object.fromEntries(SCENARIOS.map((s) => [s.key, initialState(s)])))}
      hint={en ? 'Click an edge (✂) to cut it with `.detach()`, a block tab to wrap it in `torch.no_grad()`, or a parameter to change `requires_grad`.' : 'Pulsa una arista (✂) para cortarla con `.detach()`, la pestaña de un bloque para envolverlo en `torch.no_grad()` o un parámetro para cambiar su `requires_grad`.'}
      controls={
        <>
          <Segmented value={key} onChange={setKey} options={SCENARIOS.map((s) => ({ value: s.key, label: en ? LABELS_EN[s.key] : s.label }))} />
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', lineHeight: 1.4 }}>
            <RichText text={`${en ? '**Goal.**' : '**Objetivo.**'} ${en ? GOALS_EN[key] : sc.goal}`} />
          </div>
          <ControlGroup title="requires_grad">
            {params.map((p) => (
              <Toggle key={p.id} label={`\`${p.py}\``} checked={st.rg[p.id]} onChange={() => toggleRg(p.id)} color={C_PARAM} />
            ))}
          </ControlGroup>
          <ControlGroup title="torch.no_grad()">
            {sc.blocks.map((b) => (
              <Toggle key={b.id} label={en ? `${blockEn(b.id)} block` : `bloque ${b.label}`} checked={!!st.noGrad[b.id]} onChange={() => toggleNg(b.id)} color={C_OFF} />
            ))}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          {params.map((p) => (
            <Readout key={p.id} label={`\`${p.py}.grad\``} value={res.grad[p.id] === null ? 'None' : num(res.grad[p.id]!, 4)} color={C_GRAD} emphasis={res.grad[p.id] !== null} />
          ))}
          <Readout label={en ? 'Recorded grad_fn nodes' : 'Nodos grad_fn registrados'} value={String(res.recorded)} />
          <Readout label={en ? 'Saved tensors' : 'Tensores guardados'} value={String(res.saved)} />
          <Readout label={en ? 'Recorded nodes backward does not visit' : 'Registrados que backward no visita'} value={String(res.wasted)} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? 'Computation graph with cuts' : 'Grafo de cómputo con cortes'} style={{ display: 'block', overflow: 'visible' }}>
          <defs>
            <marker id="gs-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={C_GRAD} />
            </marker>
            <marker id="gs-arrow-fwd" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--line-strong)" />
            </marker>
          </defs>
          {/* bloques */}
          {sc.blocks.map((b) => {
            const ns = sc.nodes.filter((n) => n.block === b.id).map((n) => P[n.id]);
            const x0 = r2(Math.min(...ns.map((p) => p.x)) - nodeW / 2 - blockPad);
            const x1 = r2(Math.max(...ns.map((p) => p.x)) + nodeW / 2 + blockPad);
            const where = vertical ? 'tl' : (b.tab ?? 'tl');
            const bottom = where === 'br';
            const y0 = r2(Math.min(...ns.map((p) => p.y)) - nodeH / 2 - blockPad - (bottom ? 0 : tabH - 4));
            const y1 = r2(Math.max(...ns.map((p) => p.y)) + nodeH / 2 + blockPad + (bottom ? tabH - 4 : 0));
            const on = !!st.noGrad[b.id];
            const tab = on ? (vertical ? 'no_grad()' : 'with torch.no_grad()') : (en ? blockEn(b.id) : b.label);
            const tabW = r2(Math.min(x1 - x0, tab.length * 6.4 + 22));
            const tx = where === 'tl' ? r2(x0 + 6) : r2(x1 - 6 - tabW);
            const ty = bottom ? r2(y1 - tabH + 1) : r2(y0 + 3);
            return (
              <g key={b.id} onClick={() => toggleNg(b.id)} style={{ cursor: 'pointer' }} role="button" aria-label={en ? `toggle no_grad on ${blockEn(b.id)}` : `alternar no_grad en ${b.label}`}>
                <rect x={x0} y={y0} width={r2(x1 - x0)} height={r2(y1 - y0)} rx={10} fill={on ? 'color-mix(in srgb, var(--ink-3) 14%, transparent)' : 'transparent'} stroke={on ? 'var(--ink-2)' : 'var(--line-strong)'} strokeDasharray="5 4" strokeWidth={1.2} />
                <rect x={tx} y={ty} width={tabW} height={tabH - 4} rx={5} fill={on ? 'var(--ink-2)' : 'var(--surface-2)'} stroke="var(--line-strong)" strokeWidth={0.8} />
                <text x={r2(tx + tabW / 2)} y={r2(ty + (tabH - 4) / 2 + 3.6)} textAnchor="middle" fontSize={10} fontFamily={mono} fontWeight={600} fill={on ? 'var(--viz-surface)' : 'var(--ink-2)'}>
                  {tab}
                </text>
              </g>
            );
          })}
          {/* aristas */}
          {edges.map(({ from, to }) => {
            const e = ek(from, to);
            const a0 = P[from];
            const b0 = P[to];
            const a = border(a0, b0);
            const b = border(b0, a0);
            const cut = !!st.cut[e];
            const flow = !!res.flows[e];
            const recordedEdge = res.req[from] && res.req[to] && !cut;
            const isData = byId[from].kind === 'data';
            const mx = r2((a.x + b.x) / 2);
            const my = r2((a.y + b.y) / 2);
            const stroke = cut ? C_CUT : flow ? C_GRAD : recordedEdge ? 'var(--line-strong)' : C_OFF;
            const g = res.edgeGrad[e];
            // dirección para dejar un hueco en el corte
            const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            const ux = (b.x - a.x) / len;
            const uy = (b.y - a.y) / len;
            const gapP = { x: r2(mx - ux * 7), y: r2(my - uy * 7) };
            const gapQ = { x: r2(mx + ux * 7), y: r2(my + uy * 7) };
            // normal a la arista para la etiqueta del gradiente: hacia arriba o, si la arista es casi vertical, a la derecha
            let nx = -uy;
            let ny = ux;
            if (Math.abs(uy) > 0.8 ? nx < 0 : ny > 0) {
              nx = -nx;
              ny = -ny;
            }
            // en el backward la flecha apunta hacia la entrada
            return (
              <g key={e}>
                {cut ? (
                  <>
                    <line x1={a.x} y1={a.y} x2={gapP.x} y2={gapP.y} stroke={stroke} strokeWidth={1.6} />
                    <line x1={gapQ.x} y1={gapQ.y} x2={b.x} y2={b.y} stroke={stroke} strokeWidth={1.6} strokeDasharray="3 3" />
                  </>
                ) : (
                  <line x1={b.x} y1={b.y} x2={a.x} y2={a.y} stroke={stroke} strokeWidth={flow ? 2.6 : 1.4} strokeDasharray={recordedEdge || flow ? undefined : '4 4'} markerEnd={flow ? 'url(#gs-arrow)' : undefined} opacity={isData ? 0.7 : 1} />
                )}
                {flow && g !== undefined && (
                  <text x={r2(mx + nx * (14 + num(g, 3).length * 3.4))} y={r2(my + ny * 19)} textAnchor="middle" dominantBaseline="middle" fontSize={fs - 0.5} fontFamily={mono} fontWeight={650} fill={C_GRAD} style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4 }}>
                    {num(g, 3)}
                  </text>
                )}
                {!isData && (
                  <g onClick={() => toggleCut(e)} style={{ cursor: 'pointer' }} role="button" aria-label={en ? `${cut ? 'remove' : 'add'} detach between ${byId[from].py} and ${byId[to].py}` : `${cut ? 'quitar' : 'poner'} detach entre ${byId[from].py} y ${byId[to].py}`}>
                    <circle cx={mx} cy={my} r={11} fill={cut ? C_CUT : 'var(--viz-surface)'} stroke={cut ? C_CUT : 'var(--line-strong)'} strokeWidth={1.2} />
                    <text x={mx} y={r2(my + 4)} textAnchor="middle" fontSize={11.5} fill={cut ? 'var(--viz-surface)' : 'var(--ink-2)'} style={{ pointerEvents: 'none' }}>
                      ✂
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {/* nodos */}
          {sc.nodes.map((n) => {
            const p = P[n.id];
            const x = r2(p.x - nodeW / 2);
            const y = r2(p.y - nodeH / 2);
            const isParam = n.kind === 'param';
            const rq = res.req[n.id];
            const g = res.grad[n.id];
            const stroke = isParam ? (rq ? C_PARAM : C_OFF) : n.kind === 'op' ? (rq ? C_PARAM : C_OFF) : 'var(--line-strong)';
            const fill = isParam && rq ? `color-mix(in srgb, ${C_PARAM} 16%, var(--viz-surface))` : n.kind === 'op' && rq ? `color-mix(in srgb, ${C_PARAM} 6%, var(--viz-surface))` : 'var(--viz-surface)';
            const l2 = isParam ? `${num(n.value!, 2)} · rg=${rq ? 'True' : 'False'}` : n.kind === 'op' ? (rq ? n.gradFn! : (en ? 'no grad_fn' : 'sin grad_fn')) : (en ? 'data' : 'dato');
            const l3 = isParam ? `.grad = ${g === null ? 'None' : num(g, 3)}` : n.kind === 'op' ? `= ${num(res.values[n.id], 3)}` : '';
            return (
              <g key={n.id} onClick={isParam ? () => toggleRg(n.id) : undefined} style={{ cursor: isParam ? 'pointer' : 'default' }} role={isParam ? 'button' : undefined} aria-label={isParam ? (en ? `toggle requires_grad for ${n.py}` : `alternar requires_grad de ${n.py}`) : undefined}>
                <rect x={x} y={y} width={nodeW} height={nodeH} rx={isParam ? 12 : 7} fill={fill} stroke={stroke} strokeWidth={rq ? 1.6 : 1.1} strokeDasharray={rq || n.kind === 'data' ? undefined : '4 3'} />
                <text x={p.x} y={r2(y + (l3 ? 15 : 20))} textAnchor="middle" fontSize={fs} fontWeight={700} fill={rq || n.kind === 'data' ? 'var(--ink)' : 'var(--ink-3)'} fontFamily="var(--font-sans)">
                  {n.label}
                </text>
                <text x={p.x} y={r2(y + (l3 ? 30 : 36))} textAnchor="middle" fontSize={fs - 1.5} fill="var(--ink-2)" fontFamily={mono}>
                  {l2}
                </text>
                {l3 && (
                  <text x={p.x} y={r2(y + 44)} textAnchor="middle" fontSize={fs - 1.5} fontWeight={isParam ? 700 : 400} fill={isParam && g !== null ? C_GRAD : 'var(--ink-2)'} fontFamily={mono}>
                    {l3}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'gradient flows (with value)' : 'el gradiente fluye (con su valor)', color: C_GRAD, kind: 'arrow' },
              { label: en ? 'recorded, no gradient' : 'registrado, sin gradiente', color: 'var(--line-strong)', kind: 'line' },
              { label: en ? 'outside the graph' : 'fuera del grafo', color: C_OFF, kind: 'dash' },
              { label: en ? '`.detach()` on that use' : '`.detach()` en ese uso', color: C_CUT, kind: 'dot' },
            ]}
          />
        </div>
        <pre
          style={{
            margin: '0.5rem 0 0',
            padding: '0.45rem 0.6rem',
            fontFamily: mono,
            fontSize: vertical ? '0.68rem' : '0.76rem',
            lineHeight: 1.55,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            borderRadius: 8,
            overflowX: 'auto',
            whiteSpace: 'pre',
          }}
        >
          {codeLines.map((l, i) => (
            <div key={i} style={{ color: l.hl === 'cut' ? C_CUT : l.hl === 'ng' || l.hl === 'rg' ? 'var(--syn-keyword)' : 'var(--ink)' }}>
              {'    '.repeat(l.indent) + l.text}
            </div>
          ))}
        </pre>
        {en && <div style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>Generated code retains the original Spanish block comments.</div>}
      </div>
    </Widget>
  );
}
