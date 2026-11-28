import { useMemo, useState, useId, type CSSProperties } from 'react';
import { Widget, Plot, Curve, Select, Readout, Callout, Legend, RichText, LiveTex, num, type Vec2 } from '@/widgets/kit';
import { linspace } from './lib';

/*
  Interactivo 4 de m06-l03: constructor de funciones convexas.
  Pregunta: ¿qué reglas de composición certifican la convexidad de una expresión, y cuándo se quedan cortas?
  El lector compone bloques en un árbol (hasta profundidad 3) y cada nodo muestra su curvatura certificada y la regla
  que se ha usado (convexa, cóncava, afín o «sin certificado»), propagando monotonías y signos como hace la
  programación convexa disciplinada. Al lado, una comprobación numérica sobre [−3, 3] dice la verdad: las reglas son
  suficientes, no necesarias (√(x²+1), x·x, log(1+eˣ)).
*/

type Op = 'x' | 'one' | 'zero' | 'neg' | 'sq' | 'abs' | 'exp' | 'log' | 'sqrt' | 'inv' | 'hyp' | 'add' | 'max' | 'min' | 'lse' | 'mul';
interface Node {
  op: Op;
  kids: Node[];
}
const ARITY: Record<Op, number> = { x: 0, one: 0, zero: 0, neg: 1, sq: 1, abs: 1, exp: 1, log: 1, sqrt: 1, inv: 1, hyp: 1, add: 2, max: 2, min: 2, lse: 2, mul: 2 };
const OP_LABEL: Record<Op, string> = {
  x: 'x',
  one: '1',
  zero: '0',
  neg: '− ( · )',
  sq: '( · )²',
  abs: '| · |',
  exp: 'exp( · )',
  log: 'log( · )',
  sqrt: '√( · )',
  inv: '1 / ( · )',
  hyp: '√( ·² + 1 )',
  add: '( · ) + ( · )',
  max: 'máx( · , · )',
  min: 'mín( · , · )',
  lse: 'log(e^· + e^·)',
  mul: '( · ) · ( · )',
};
const LEAF_OPS: Op[] = ['x', 'one', 'zero'];
const ALL_OPS: Op[] = ['x', 'one', 'zero', 'neg', 'sq', 'abs', 'exp', 'log', 'sqrt', 'inv', 'hyp', 'add', 'max', 'min', 'lse', 'mul'];
const MAX_DEPTH = 3;

const leaf = (op: Op = 'x'): Node => ({ op, kids: [] });
const un = (op: Op, a: Node): Node => ({ op, kids: [a] });
const bin = (op: Op, a: Node, b: Node): Node => ({ op, kids: [a, b] });
const X = leaf('x');

/* ---------------- análisis de curvatura ---------------- */

type Curv = 'affine' | 'convex' | 'concave' | 'unknown';
interface Info {
  curv: Curv;
  ge0: boolean;
  le0: boolean;
  isConst: boolean;
  why: string;
}
const cvx = (c: Curv) => c === 'affine' || c === 'convex';
const ccv = (c: Curv) => c === 'affine' || c === 'concave';

function analyze(n: Node): Info {
  const k = n.kids.map(analyze);
  const [a, b] = k;
  switch (n.op) {
    case 'x':
      return { curv: 'affine', ge0: false, le0: false, isConst: false, why: 'La variable es afín.' };
    case 'one':
      return { curv: 'affine', ge0: true, le0: false, isConst: true, why: 'Una constante es afín y positiva.' };
    case 'zero':
      return { curv: 'affine', ge0: true, le0: true, isConst: true, why: 'Una constante es afín.' };
    case 'neg': {
      const curv: Curv = a.curv === 'convex' ? 'concave' : a.curv === 'concave' ? 'convex' : a.curv;
      return { curv, ge0: a.le0, le0: a.ge0, isConst: a.isConst, why: a.curv === 'unknown' ? 'Sin certificado en el argumento: no se puede cambiar de signo.' : 'Cambiar de signo intercambia convexa y cóncava.' };
    }
    case 'sq':
    case 'abs':
    case 'hyp': {
      const name = n.op === 'sq' ? 't²' : n.op === 'abs' ? '|t|' : '√(t²+1)';
      let curv: Curv = 'unknown';
      let why = `${name} es convexa pero ni creciente ni decreciente en todo ℝ: hace falta el signo del argumento.`;
      if (a.curv === 'affine') {
        curv = 'convex';
        why = `${name} es convexa y el argumento es afín: la composición afín conserva la convexidad.`;
      } else if (a.curv === 'convex' && a.ge0) {
        curv = 'convex';
        why = `${name} es convexa y creciente para t ≥ 0, y el argumento es convexo y no negativo.`;
      } else if (a.curv === 'concave' && a.le0) {
        curv = 'convex';
        why = `${name} es convexa y decreciente para t ≤ 0, y el argumento es cóncavo y no positivo.`;
      }
      return { curv, ge0: true, le0: false, isConst: a.isConst, why };
    }
    case 'exp': {
      const ok = cvx(a.curv);
      return {
        curv: ok ? 'convex' : 'unknown',
        ge0: true,
        le0: false,
        isConst: a.isConst,
        why: ok ? 'exp es convexa y creciente, y el argumento es convexo: se certifica.' : a.curv === 'concave' ? 'exp es creciente pero el argumento es cóncavo: la regla no concluye (exp(−x²) no es convexa).' : 'Sin certificado en el argumento.',
      };
    }
    case 'log': {
      const ok = ccv(a.curv);
      return {
        curv: ok ? 'concave' : 'unknown',
        ge0: false,
        le0: false,
        isConst: a.isConst,
        why: ok ? 'log es cóncava y creciente, y el argumento es cóncavo: se certifica (si el argumento es positivo).' : a.curv === 'convex' ? 'log es creciente pero el argumento es convexo: la regla no concluye.' : 'Sin certificado en el argumento.',
      };
    }
    case 'sqrt': {
      const ok = ccv(a.curv);
      return {
        curv: ok ? 'concave' : 'unknown',
        ge0: true,
        le0: false,
        isConst: a.isConst,
        why: ok ? '√ es cóncava y creciente, y el argumento es cóncavo: se certifica (si el argumento es no negativo).' : a.curv === 'convex' ? '√ es creciente pero el argumento es convexo: la regla no concluye (√(x²+1) sí es convexa, pero no por esta vía).' : 'Sin certificado en el argumento.',
      };
    }
    case 'inv': {
      const ok = ccv(a.curv);
      return {
        curv: ok ? 'convex' : 'unknown',
        ge0: true,
        le0: false,
        isConst: a.isConst,
        why: ok ? '1/t es convexa y decreciente en t > 0, y el argumento es cóncavo: se certifica.' : a.curv === 'convex' ? '1/t es decreciente pero el argumento es convexo: la regla no concluye.' : 'Sin certificado en el argumento.',
      };
    }
    case 'add': {
      let curv: Curv = 'unknown';
      let why = 'Convexa + cóncava (o sin certificar): la suma no se puede decidir con las reglas.';
      if (a.curv === 'affine' && b.curv === 'affine') {
        curv = 'affine';
        why = 'La suma de afines es afín.';
      } else if (cvx(a.curv) && cvx(b.curv)) {
        curv = 'convex';
        why = 'La suma de funciones convexas es convexa.';
      } else if (ccv(a.curv) && ccv(b.curv)) {
        curv = 'concave';
        why = 'La suma de funciones cóncavas es cóncava.';
      }
      return { curv, ge0: a.ge0 && b.ge0, le0: a.le0 && b.le0, isConst: a.isConst && b.isConst, why };
    }
    case 'max': {
      const ok = cvx(a.curv) && cvx(b.curv);
      return { curv: ok ? 'convex' : 'unknown', ge0: a.ge0 || b.ge0, le0: a.le0 && b.le0, isConst: a.isConst && b.isConst, why: ok ? 'El máximo puntual de funciones convexas es convexo.' : 'El máximo solo conserva la convexidad si los dos argumentos son convexos.' };
    }
    case 'min': {
      const ok = ccv(a.curv) && ccv(b.curv);
      return { curv: ok ? 'concave' : 'unknown', ge0: a.ge0 && b.ge0, le0: a.le0 || b.le0, isConst: a.isConst && b.isConst, why: ok ? 'El mínimo puntual de funciones cóncavas es cóncavo.' : 'El mínimo solo conserva la concavidad si los dos argumentos son cóncavos.' };
    }
    case 'lse': {
      const ok = cvx(a.curv) && cvx(b.curv);
      return { curv: ok ? 'convex' : 'unknown', ge0: false, le0: false, isConst: a.isConst && b.isConst, why: ok ? 'log-sum-exp es convexa y creciente en cada argumento, y los dos son convexos.' : 'log-sum-exp es creciente: necesita argumentos convexos.' };
    }
    case 'mul': {
      let curv: Curv = 'unknown';
      let why = 'El producto de dos funciones no constantes no se certifica con estas reglas (x·x = x² sí es convexa).';
      if (a.isConst && a.ge0 && !a.le0) {
        curv = b.curv;
        why = 'Multiplicar por una constante positiva no cambia la curvatura.';
      } else if (b.isConst && b.ge0 && !b.le0) {
        curv = a.curv;
        why = 'Multiplicar por una constante positiva no cambia la curvatura.';
      } else if (a.isConst && b.isConst) {
        curv = 'affine';
        why = 'Producto de constantes.';
      }
      return {
        curv,
        ge0: (a.ge0 && b.ge0) || (a.le0 && b.le0),
        le0: (a.ge0 && b.le0) || (a.le0 && b.ge0),
        isConst: a.isConst && b.isConst,
        why,
      };
    }
  }
}

/* ---------------- evaluación y texto ---------------- */

function ev(n: Node, x: number): number {
  const [a, b] = n.kids.map((k) => k);
  switch (n.op) {
    case 'x':
      return x;
    case 'one':
      return 1;
    case 'zero':
      return 0;
    case 'neg':
      return -ev(a, x);
    case 'sq': {
      const u = ev(a, x);
      return u * u;
    }
    case 'abs':
      return Math.abs(ev(a, x));
    case 'exp':
      return Math.exp(ev(a, x));
    case 'log': {
      const u = ev(a, x);
      return u > 0 ? Math.log(u) : NaN;
    }
    case 'sqrt': {
      const u = ev(a, x);
      return u >= 0 ? Math.sqrt(u) : NaN;
    }
    case 'inv': {
      const u = ev(a, x);
      return u > 0 ? 1 / u : NaN;
    }
    case 'hyp': {
      const u = ev(a, x);
      return Math.sqrt(u * u + 1);
    }
    case 'add':
      return ev(a, x) + ev(b, x);
    case 'max':
      return Math.max(ev(a, x), ev(b, x));
    case 'min':
      return Math.min(ev(a, x), ev(b, x));
    case 'lse': {
      const u = ev(a, x);
      const v = ev(b, x);
      const m = Math.max(u, v);
      return m + Math.log(Math.exp(u - m) + Math.exp(v - m));
    }
    case 'mul':
      return ev(a, x) * ev(b, x);
  }
}

function tex(n: Node): string {
  const [a, b] = n.kids;
  const wrap = (c: Node) => (['add', 'neg', 'mul'].includes(c.op) ? `\\left(${tex(c)}\\right)` : tex(c));
  switch (n.op) {
    case 'x':
      return 'x';
    case 'one':
      return '1';
    case 'zero':
      return '0';
    case 'neg':
      return `-${wrap(a)}`;
    case 'sq':
      return `${['x', 'one', 'zero'].includes(a.op) || ['exp', 'sqrt', 'abs'].includes(a.op) ? tex(a) : `\\left(${tex(a)}\\right)`}^{2}`;
    case 'abs':
      return `\\left|${tex(a)}\\right|`;
    case 'exp':
      return `e^{${tex(a)}}`;
    case 'log':
      return `\\log\\left(${tex(a)}\\right)`;
    case 'sqrt':
      return `\\sqrt{${tex(a)}}`;
    case 'inv':
      return `\\frac{1}{${tex(a)}}`;
    case 'hyp':
      return `\\sqrt{\\left(${tex(a)}\\right)^{2}+1}`;
    case 'add':
      return `${tex(a)} + ${tex(b)}`;
    case 'max':
      return `\\max\\{${tex(a)},\\,${tex(b)}\\}`;
    case 'min':
      return `\\min\\{${tex(a)},\\,${tex(b)}\\}`;
    case 'lse':
      return `\\log\\left(e^{${tex(a)}}+e^{${tex(b)}}\\right)`;
    case 'mul':
      return `${wrap(a)}\\cdot ${wrap(b)}`;
  }
}

type Truth = 'affine' | 'convex' | 'concave' | 'neither' | 'empty';
const A0 = -3;
const A1 = 3;
const NG = 241;

function numeric(n: Node): { truth: Truth; xs: number[]; fs: number[]; bad: boolean[]; valid: number } {
  const xs = linspace(A0, A1, NG);
  const fs = xs.map((x) => {
    const v = ev(n, x);
    return Number.isFinite(v) ? v : NaN;
  });
  const bad = new Array(NG).fill(false);
  let minD = Infinity;
  let maxD = -Infinity;
  let any = false;
  let neg = false;
  let pos = false;
  for (let i = 1; i < NG - 1; i++) {
    const f0 = fs[i - 1];
    const f1 = fs[i];
    const f2 = fs[i + 1];
    if (![f0, f1, f2].every(Number.isFinite)) continue;
    const tol = 1e-9 * (Math.abs(f0) + 2 * Math.abs(f1) + Math.abs(f2)) + 1e-12;
    const d = f0 - 2 * f1 + f2;
    any = true;
    minD = Math.min(minD, d);
    maxD = Math.max(maxD, d);
    if (d < -tol) {
      neg = true;
      bad[i] = true;
    }
    if (d > tol) pos = true;
  }
  const valid = fs.filter(Number.isFinite).length / NG;
  if (!any) return { truth: 'empty', xs, fs, bad, valid };
  const truth: Truth = !neg && !pos ? 'affine' : !neg ? 'convex' : !pos ? 'concave' : 'neither';
  return { truth, xs, fs, bad, valid };
}

/* ---------------- ejemplos ---------------- */

const PRESETS: { key: string; label: string; tree: Node }[] = [
  { key: 'expneg', label: 'e^(−x²): exp de una cóncava', tree: un('exp', un('neg', un('sq', X))) },
  { key: 'expsq', label: 'e^(x²): exp de una convexa', tree: un('exp', un('sq', X)) },
  { key: 'x4', label: '(x²)²', tree: un('sq', un('sq', X)) },
  { key: 'sqrtx', label: '√(x² + 1) con √ y +', tree: un('sqrt', bin('add', un('sq', X), leaf('one'))) },
  { key: 'hyp', label: '√(x² + 1) con el bloque √(·²+1)', tree: un('hyp', X) },
  { key: 'softplus', label: 'log(1 + eˣ) con log y +', tree: un('log', bin('add', leaf('one'), un('exp', X))) },
  { key: 'lse', label: 'log(eˣ + e⁰) con log-sum-exp', tree: bin('lse', X, leaf('zero')) },
  { key: 'xx', label: 'x · x', tree: bin('mul', X, X) },
  { key: 'hinge', label: 'máx(0, 1 − x) + x²', tree: bin('add', bin('max', leaf('zero'), bin('add', leaf('one'), un('neg', X))), un('sq', X)) },
  { key: 'neglog', label: '−log(x² + 1)', tree: un('neg', un('log', bin('add', un('sq', X), leaf('one')))) },
];

/* ---------------- edición del árbol ---------------- */

type Path = number[];
function getAt(n: Node, p: Path): Node {
  return p.reduce((acc, i) => acc.kids[i], n);
}
function setAt(n: Node, p: Path, f: (old: Node) => Node): Node {
  if (p.length === 0) return f(n);
  const [i, ...rest] = p;
  return { ...n, kids: n.kids.map((k, j) => (j === i ? setAt(k, rest, f) : k)) };
}
function retype(old: Node, op: Op): Node {
  const kids: Node[] = [];
  for (let i = 0; i < ARITY[op]; i++) kids.push(old.kids[i] ?? leaf('x'));
  return { op, kids };
}

const CURV_NAME: Record<Curv, string> = { affine: 'afín', convex: 'convexa', concave: 'cóncava', unknown: 'sin certificado' };
const CURV_EN: Record<Curv, string> = { affine: 'affine', convex: 'convex', concave: 'concave', unknown: 'uncertified' };
function explainEn(n: Node): string {
  const [a, b] = n.kids.map(analyze);
  switch (n.op) {
    case 'x': return 'The variable is affine.';
    case 'one': return 'A constant is affine and positive.';
    case 'zero': return 'A constant is affine.';
    case 'neg': return a.curv === 'unknown' ? 'The argument is uncertified: its sign cannot be changed.' : 'Changing sign exchanges convex and concave.';
    case 'sq': case 'abs': case 'hyp': {
      const name = n.op === 'sq' ? 't²' : n.op === 'abs' ? '|t|' : '√(t²+1)';
      if (a.curv === 'affine') return `${name} is convex and the argument is affine: affine composition preserves convexity.`;
      if (a.curv === 'convex' && a.ge0) return `${name} is convex and increasing for t ≥ 0, and its argument is convex and nonnegative.`;
      if (a.curv === 'concave' && a.le0) return `${name} is convex and decreasing for t ≤ 0, and its argument is concave and nonpositive.`;
      return `${name} is convex but neither increasing nor decreasing throughout ℝ: the argument's sign is needed.`;
    }
    case 'exp': return cvx(a.curv) ? 'exp is convex and increasing, and its argument is convex: certified.' : a.curv === 'concave' ? 'exp is increasing but its argument is concave: the rule is inconclusive (exp(−x²) is not convex).' : 'The argument is uncertified.';
    case 'log': return ccv(a.curv) ? 'log is concave and increasing, and its argument is concave: certified if the argument is positive.' : a.curv === 'convex' ? 'log is increasing but its argument is convex: the rule is inconclusive.' : 'The argument is uncertified.';
    case 'sqrt': return ccv(a.curv) ? '√ is concave and increasing, and its argument is concave: certified if the argument is nonnegative.' : a.curv === 'convex' ? '√ is increasing but its argument is convex: the rule is inconclusive (√(x²+1) is convex, but not certified this way).' : 'The argument is uncertified.';
    case 'inv': return ccv(a.curv) ? '1/t is convex and decreasing for t > 0, and its argument is concave: certified.' : a.curv === 'convex' ? '1/t is decreasing but its argument is convex: the rule is inconclusive.' : 'The argument is uncertified.';
    case 'add': return a.curv === 'affine' && b.curv === 'affine' ? 'The sum of affine functions is affine.' : cvx(a.curv) && cvx(b.curv) ? 'The sum of convex functions is convex.' : ccv(a.curv) && ccv(b.curv) ? 'The sum of concave functions is concave.' : 'Convex plus concave (or uncertified): the rules cannot decide the sum.';
    case 'max': return cvx(a.curv) && cvx(b.curv) ? 'The pointwise maximum of convex functions is convex.' : 'Maximum preserves convexity only if both arguments are convex.';
    case 'min': return ccv(a.curv) && ccv(b.curv) ? 'The pointwise minimum of concave functions is concave.' : 'Minimum preserves concavity only if both arguments are concave.';
    case 'lse': return cvx(a.curv) && cvx(b.curv) ? 'log-sum-exp is convex and increasing in each argument, and both are convex.' : 'log-sum-exp is increasing: it needs convex arguments.';
    case 'mul': return (a.isConst && a.ge0 && !a.le0) || (b.isConst && b.ge0 && !b.le0) ? 'Multiplication by a positive constant does not change curvature.' : a.isConst && b.isConst ? 'Product of constants.' : 'The product of two nonconstant functions is not certified by these rules (x·x = x² is convex).';
  }
}
const CURV_COLOR: Record<Curv, string> = { affine: 'var(--ink-2)', convex: 'var(--viz-1)', concave: 'var(--viz-2)', unknown: 'var(--viz-8)' };

const selectStyle: CSSProperties = {
  font: '600 0.9rem var(--font-sans)',
  color: 'var(--ink)',
  background: 'var(--viz-surface)',
  border: '1px solid var(--viz-grid)',
  borderRadius: 8,
  padding: '0.3rem 0.5rem',
  minWidth: 0,
  maxWidth: '100%',
};

function NodeView({ root, path, onSet, en }: { root: Node; path: Path; onSet: (p: Path, op: Op) => void; en: boolean }) {
  const node = getAt(root, path);
  const info = analyze(node);
  const depth = path.length;
  const id = useId();
  const ops = depth >= MAX_DEPTH ? LEAF_OPS : ALL_OPS;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.6rem' }}>
        <select aria-label={en ? `Block of node ${path.join('.') || 'root'}` : `Bloque del nodo ${path.join('.') || 'raíz'}`} id={id} style={selectStyle} value={node.op} onChange={(e) => onSet(path, e.target.value as Op)}>
          {ops.map((o) => (
            <option key={o} value={o}>
              {en && o === 'max' ? 'max( · , · )' : en && o === 'min' ? 'min( · , · )' : OP_LABEL[o]}
            </option>
          ))}
        </select>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', font: '600 0.8rem var(--font-sans)', color: CURV_COLOR[info.curv] }}>
          <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: info.curv === 'unknown' ? 2 : 9, background: CURV_COLOR[info.curv], display: 'inline-block' }} />
          {en ? CURV_EN[info.curv] : CURV_NAME[info.curv]}
          {info.ge0 && !info.le0 ? <span style={{ color: 'var(--ink-3)', fontWeight: 500 }}>· ≥ 0</span> : null}
        </span>
      </div>
      <div style={{ font: '400 0.78rem/1.35 var(--font-sans)', color: 'var(--ink-3)', margin: '0.15rem 0 0.35rem' }}>{en ? explainEn(node) : info.why}</div>
      {node.kids.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginLeft: '0.5rem', paddingLeft: '0.75rem', borderLeft: '2px solid var(--viz-grid)' }}>
          {node.kids.map((_, i) => (
            <NodeView key={i} root={root} path={[...path, i]} onSet={onSet} en={en} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ConvexityCalculusBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetEn: Record<string, string> = { expneg: 'e^(−x²): exp of a concave function', expsq: 'e^(x²): exp of a convex function', x4: '(x²)²', sqrtx: '√(x² + 1) using √ and +', hyp: '√(x² + 1) using the √(·²+1) block', softplus: 'log(1 + eˣ) using log and +', lse: 'log(eˣ + e⁰) using log-sum-exp', xx: 'x · x', hinge: 'max(0, 1 − x) + x²', neglog: '−log(x² + 1)' };
  const [tree, setTree] = useState<Node>(PRESETS[0].tree);
  const [preset, setPreset] = useState<string>('expneg');

  const info = useMemo(() => analyze(tree), [tree]);
  const num_ = useMemo(() => numeric(tree), [tree]);

  const onSet = (p: Path, op: Op) => {
    setTree((t) => setAt(t, p, (old) => retype(old, op)));
    setPreset('custom');
  };
  const pick = (k: string) => {
    const pr = PRESETS.find((q) => q.key === k);
    if (!pr) return;
    setTree(pr.tree);
    setPreset(k);
  };

  const finite = num_.fs.filter(Number.isFinite);
  const hasPlot = finite.length > 2;
  const sorted = [...finite].sort((a, b) => a - b);
  const q = (t: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(t * (sorted.length - 1))))];
  const lo = hasPlot ? q(0) : -1;
  const hi = hasPlot ? Math.min(q(1), lo + 8 * (q(0.9) - lo + 0.5)) : 1;
  const pad = Math.max(0.3, 0.15 * (hi - lo));
  const truthName: Record<Truth, string> = { affine: 'afín', convex: 'convexa', concave: 'cóncava', neither: 'ni una ni otra', empty: 'sin dominio' };

  const verdict = (() => {
    const t = num_.truth;
    if (en) {
      if (t === 'empty') return { tone: 'warn' as const, text: 'The expression is undefined throughout $[-3, 3]$ (check the domains of $\\log$, $\\sqrt{\\ }$ and $1/\\cdot$).' };
      if (info.curv === 'convex' || info.curv === 'affine') return t === 'convex' || t === 'affine' ? { tone: 'good' as const, text: 'Certified by the rules and confirmed numerically: it is convex.' } : { tone: 'warn' as const, text: 'The rule certifies convexity but the numerical check contradicts it: check the domains (the rules assume every block is defined).' };
      if (info.curv === 'concave') return t === 'concave' || t === 'affine' ? { tone: 'info' as const, text: 'Certified as concave and confirmed numerically: its negative is convex.' } : { tone: 'warn' as const, text: 'Certified as concave, but the numerical check disagrees: check the domains.' };
      if (t === 'convex' || t === 'affine') return { tone: 'info' as const, text: 'Uncertified, yet convex on $[-3, 3]$: the rules are sufficient, not necessary. Try rewriting with another block (for example, $\\sqrt{x^2+1} = \\norm{(x, 1)}_2$ or $\\log(e^x + e^0)$).' };
      if (t === 'concave') return { tone: 'info' as const, text: 'Uncertified and concave: its negative would be convex.' };
      return { tone: 'warn' as const, text: 'Uncertified, as the plot confirms: neither convex nor concave. See the red areas, where the second difference is negative.' };
    }
    if (t === 'empty') return { tone: 'warn' as const, text: 'La expresión no está definida en ningún punto de $[-3, 3]$ (revisa los dominios de $\\log$, $\\sqrt{\\ }$ y $1/\\cdot$).' };
    if (info.curv === 'convex' || info.curv === 'affine') {
      if (t === 'convex' || t === 'affine') return { tone: 'good' as const, text: 'Certificada por las reglas y confirmada por la comprobación numérica: es convexa.' };
      return { tone: 'warn' as const, text: 'La regla certifica convexidad pero la comprobación numérica la contradice: revisa los dominios (las reglas suponen que cada bloque está definido).' };
    }
    if (info.curv === 'concave') {
      if (t === 'concave' || t === 'affine') return { tone: 'info' as const, text: 'Certificada como cóncava y confirmada numéricamente: su opuesta es convexa.' };
      return { tone: 'warn' as const, text: 'Certificada como cóncava, pero la comprobación numérica no coincide: revisa los dominios.' };
    }
    if (t === 'convex' || t === 'affine') return { tone: 'info' as const, text: 'Sin certificado, y sin embargo es convexa en $[-3, 3]$: las reglas son suficientes, no necesarias. Prueba a reescribirla con otro bloque (por ejemplo, $\\sqrt{x^2+1} = \\norm{(x, 1)}_2$ o $\\log(e^x + e^0)$).' };
    if (t === 'concave') return { tone: 'info' as const, text: 'Sin certificado, y es cóncava: su opuesta sí sería convexa.' };
    return { tone: 'warn' as const, text: 'Sin certificado, y la gráfica lo confirma: no es convexa ni cóncava. Mira las zonas rojas, donde la segunda diferencia es negativa.' };
  })();

  const runs: { pts: Vec2[]; bad: boolean }[] = [];
  {
    let cur: Vec2[] = [];
    let curBad = false;
    num_.xs.forEach((x, i) => {
      const v = num_.fs[i];
      if (!Number.isFinite(v)) {
        if (cur.length) runs.push({ pts: cur, bad: curBad });
        cur = [];
        return;
      }
      const b = num_.bad[i] || (i > 0 && num_.bad[i - 1]) || (i < NG - 1 && num_.bad[i + 1]);
      if (cur.length && b !== curBad) {
        runs.push({ pts: cur, bad: curBad });
        cur = [cur[cur.length - 1]];
      }
      curBad = b;
      cur.push([x, v]);
    });
    if (cur.length) runs.push({ pts: cur, bad: curBad });
  }

  return (
    <Widget
      onReset={() => pick('expneg')}
      hint={en ? 'Change any node block with its selector. Compare the rules’ certificate with the numerical plot check.' : 'Cambia el bloque de cualquier nodo con su selector. Compara el certificado de las reglas con la comprobación numérica de la gráfica.'}
      controls={<Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={[...PRESETS.map((p) => ({ value: p.key, label: en ? presetEn[p.key] : p.label })), ...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Custom' : 'Personalizada' }] : [])]} onChange={(k) => (k === 'custom' ? undefined : pick(k))} />}
      readouts={
        <>
          <Readout label={en ? 'Certified by the rules' : 'Certificado por las reglas'} value={en ? CURV_EN[info.curv] : CURV_NAME[info.curv]} color={CURV_COLOR[info.curv]} emphasis={info.curv === 'unknown'} />
          <Readout label={en ? 'Numerical check' : 'Comprobación numérica'} value={en ? ({ affine: 'affine', convex: 'convex', concave: 'concave', neither: 'neither', empty: 'no domain' } as Record<Truth, string>)[num_.truth] : truthName[num_.truth]} />
          <Readout label={en ? 'Valid domain in $[-3, 3]$' : 'Dominio válido en $[-3, 3]$'} value={`${num(100 * num_.valid, 0)} %`} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <LiveTex tex={`f(x) = ${tex(tree)}`} />
          <NodeView root={tree} path={[]} onSet={onSet} en={en} />
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[A0, A1]} y={[lo - pad, hi + pad]} equal={false} height={300} grid="major" xStep={1} margin={{ left: 36, right: 10, top: 10, bottom: 22 }} ariaLabel={en ? 'Plot of the constructed expression' : 'Gráfica de la expresión construida'}>
            {runs.map((r, i) => (
              <Curve key={i} points={r.pts} color={r.bad ? 'var(--viz-8)' : 'var(--viz-1)'} width={3} />
            ))}
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'nonnegative second difference' : 'segunda diferencia no negativa', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'negative second difference (nonconvex here)' : 'segunda diferencia negativa (no convexa aquí)', color: 'var(--viz-8)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
