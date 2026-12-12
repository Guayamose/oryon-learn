import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Widget, Button, Readout, Callout, RichText, Tex, rng } from '@/widgets/kit';
import { gradientGameEnglish } from './gradient-game-en';
import { type Mat, matmul, transpose, add, sub, scale, hadamard, mapM, inner, frob, colVec, diagM, randn, sci, useMounted } from './lib';

/*
  El juego de las formas.
  Pregunta: ¿cómo se compone el gradiente de una pérdida respecto a una matriz, y por qué la forma no basta?
  Para cada reto se dan fichas (matrices, vectores, escalares, ⊙, +, paréntesis). El lector las arrastra (o pulsa) para
  componer ∇L. Cada ficha muestra su forma; un producto imposible se marca en rojo en la junta exacta. Si la forma es
  la de la variable, se valida numéricamente frente al gradiente verdadero y frente a diferencias finitas: una expresión
  con la forma correcta puede seguir siendo falsa (2Ax con A no simétrica, σ en lugar de σ').
*/

type Kind = 'm' | 's' | '+' | 'had' | '(' | ')';
interface Tok {
  id: string;
  tex: string;
  kind: Kind;
  val?: Mat | number;
}
interface Level {
  title: string;
  loss: string;
  defs: string;
  wrt: string;
  varShape: [number, number];
  toks: Tok[];
  solution: string[];
  target: Mat;
  /** pérdida como función de la variable (para diferencias finitas) */
  L: (V: Mat) => number;
  V0: Mat;
  mistakes: { seq: string[]; msg: string }[];
  hints: string[];
}

const sig = Math.tanh;
const dsig = (z: number) => 1 - Math.tanh(z) ** 2;
const sumsq = (A: Mat) => inner(A, A);

const OP: Record<string, Tok> = {
  plus: { id: 'plus', tex: '+', kind: '+' },
  had: { id: 'had', tex: '\\odot', kind: 'had' },
  lp: { id: 'lp', tex: '(', kind: '(' },
  rp: { id: 'rp', tex: ')', kind: ')' },
};

function buildLevels(): Level[] {
  const g = rng(21);
  const N = () => g.normal();
  const X = randn(N, 5, 3, 0.8);
  const W = randn(N, 3, 2, 0.7);
  const Y = randn(N, 5, 2);
  const a3 = colVec([N(), N(), N()]);
  const b2 = colVec([N(), N()]);
  const X32 = randn(N, 3, 2);
  const A = randn(N, 3, 3);
  const x3 = colVec([N(), N(), N()]);
  const w = colVec([N(), N(), N()]);
  const y5 = colVec([N(), N(), N(), N(), N()]);
  const a2 = colVec([1.2 * N(), 1.2 * N()]);
  const two: Tok = { id: 'two', tex: '2', kind: 's', val: 2 };

  // Nivel 1: ‖XW − Y‖²
  const R = sub(matmul(X, W), Y);
  // Nivel 4: una neurona
  const z = matmul(X, w);
  const d4 = scale(sub(mapM(z, sig), y5), 2);
  // Nivel 5: capa oculta + lectura
  const Z = matmul(X, W);
  const d5 = scale(sub(matmul(mapM(Z, sig), a2), y5), 2);

  return [
    {
      title: 'Mínimos cuadrados',
      loss: String.raw`L(\mat{W}) = \norm{\mat{X}\mat{W} - \mat{Y}}_F^2`,
      defs: String.raw`\mat{X} \in \R^{5\times 3},\ \mat{W} \in \R^{3\times 2},\ \mat{Y} \in \R^{5\times 2},\ \mat{R} = \mat{X}\mat{W} - \mat{Y}`,
      wrt: String.raw`\grad_{\mat{W}} L`,
      varShape: [3, 2],
      toks: [two, { id: 'X', tex: '\\mat{X}', kind: 'm', val: X }, { id: 'XT', tex: '\\mat{X}\\T', kind: 'm', val: transpose(X) }, { id: 'R', tex: '\\mat{R}', kind: 'm', val: R }, { id: 'RT', tex: '\\mat{R}\\T', kind: 'm', val: transpose(R) }, { id: 'W', tex: '\\mat{W}', kind: 'm', val: W }, { id: 'Y', tex: '\\mat{Y}', kind: 'm', val: Y }],
      solution: ['two', 'XT', 'R'],
      target: scale(matmul(transpose(X), R), 2),
      L: (V) => sumsq(sub(matmul(X, V), Y)),
      V0: W,
      mistakes: [
        { seq: ['XT', 'R'], msg: 'Forma correcta, pero falta el factor $2$: $d\\norm{\\mat{R}}_F^2 = 2\\inner{\\mat{R}}{d\\mat{R}}$. El error relativo es exactamente $0.5$.' },
        { seq: ['two', 'RT', 'X'], msg: 'Es la **traspuesta** del gradiente ($2\\times 3$): lo que da la convención de numerador. El gradiente tiene la forma de $\\mat{W}$.' },
      ],
      hints: ['$dL = 2\\inner{\\mat{R}}{\\mat{X}\\,d\\mat{W}}$.', 'Pasa $\\mat{X}$ al otro lado del producto de Frobenius: $\\inner{\\mat{R}}{\\mat{X}\\,d\\mat{W}} = \\inner{\\mat{X}\\T\\mat{R}}{d\\mat{W}}$.'],
    },
    {
      title: 'Forma bilineal',
      loss: String.raw`L(\mat{X}) = \vb{a}\T\mat{X}\vb{b}`,
      defs: String.raw`\vb{a} \in \R^{3},\ \vb{b} \in \R^{2},\ \mat{X} \in \R^{3\times 2}`,
      wrt: String.raw`\grad_{\mat{X}} L`,
      varShape: [3, 2],
      toks: [{ id: 'a', tex: '\\vb{a}', kind: 'm', val: a3 }, { id: 'aT', tex: '\\vb{a}\\T', kind: 'm', val: transpose(a3) }, { id: 'b', tex: '\\vb{b}', kind: 'm', val: b2 }, { id: 'bT', tex: '\\vb{b}\\T', kind: 'm', val: transpose(b2) }, { id: 'X', tex: '\\mat{X}', kind: 'm', val: X32 }, { id: 'XT', tex: '\\mat{X}\\T', kind: 'm', val: transpose(X32) }],
      solution: ['a', 'bT'],
      target: matmul(a3, transpose(b2)),
      L: (V) => matmul(matmul(transpose(a3), V), b2)[0][0],
      V0: X32,
      mistakes: [
        { seq: ['b', 'aT'], msg: '$\\vb{b}\\vb{a}\\T$ es $2\\times 3$: la traspuesta del gradiente (convención de numerador).' },
        { seq: ['aT', 'X', 'b'], msg: 'Eso es la propia pérdida, un escalar $1\\times 1$. El gradiente es una matriz con la forma de $\\mat{X}$.' },
      ],
      hints: ['$dL = \\vb{a}\\T d\\mat{X}\\,\\vb{b} = \\tr(\\vb{b}\\vb{a}\\T d\\mat{X})$ por la propiedad cíclica.', 'Si $dL = \\tr(\\mat{M}\\,d\\mat{X})$, el gradiente es $\\mat{M}\\T$.'],
    },
    {
      title: 'Cuadrática no simétrica',
      loss: String.raw`L(\vb{x}) = \vb{x}\T\mat{A}\vb{x}`,
      defs: String.raw`\mat{A} \in \R^{3\times 3}\ \text{no simétrica},\ \vb{x} \in \R^{3}`,
      wrt: String.raw`\grad_{\vb{x}} L`,
      varShape: [3, 1],
      toks: [two, { id: 'A', tex: '\\mat{A}', kind: 'm', val: A }, { id: 'AT', tex: '\\mat{A}\\T', kind: 'm', val: transpose(A) }, { id: 'x', tex: '\\vb{x}', kind: 'm', val: x3 }, { id: 'xT', tex: '\\vb{x}\\T', kind: 'm', val: transpose(x3) }, OP.plus, OP.lp, OP.rp],
      solution: ['lp', 'A', 'plus', 'AT', 'rp', 'x'],
      target: matmul(add(A, transpose(A)), x3),
      L: (V) => matmul(matmul(transpose(V), A), V)[0][0],
      V0: x3,
      mistakes: [
        { seq: ['two', 'A', 'x'], msg: 'Forma correcta, valor erróneo: $2\\mat{A}\\vb{x}$ solo es el gradiente si $\\mat{A}$ es simétrica. Esta no lo es.' },
        { seq: ['two', 'AT', 'x'], msg: 'Forma correcta, valor erróneo: $2\\mat{A}\\T\\vb{x}$ tampoco. Las dos apariciones de $\\vb{x}$ aportan un término cada una.' },
        { seq: ['xT', 'lp', 'A', 'plus', 'AT', 'rp'], msg: 'Fila $1\\times 3$: es el jacobiano (convención de numerador). El gradiente es su traspuesta.' },
      ],
      hints: ['$dL = d\\vb{x}\\T\\mat{A}\\vb{x} + \\vb{x}\\T\\mat{A}\\,d\\vb{x}$: dos términos, uno por cada $\\vb{x}$.', 'Un escalar es igual a su traspuesta: $d\\vb{x}\\T\\mat{A}\\vb{x} = \\vb{x}\\T\\mat{A}\\T d\\vb{x}$.'],
    },
    {
      title: 'Una neurona',
      loss: String.raw`L(\vb{w}) = \norm{\sigma(\mat{X}\vb{w}) - \vb{y}}^2`,
      defs: String.raw`\mat{X} \in \R^{5\times 3},\ \vb{w} \in \R^{3},\ \vb{z} = \mat{X}\vb{w},\ \boldsymbol{\delta} = 2(\sigma(\vb{z}) - \vb{y}),\ \sigma = \tanh`,
      wrt: String.raw`\grad_{\vb{w}} L`,
      varShape: [3, 1],
      toks: [
        { id: 'X', tex: '\\mat{X}', kind: 'm', val: X },
        { id: 'XT', tex: '\\mat{X}\\T', kind: 'm', val: transpose(X) },
        { id: 'd', tex: '\\boldsymbol{\\delta}', kind: 'm', val: d4 },
        { id: 'dT', tex: '\\boldsymbol{\\delta}\\T', kind: 'm', val: transpose(d4) },
        { id: 'D', tex: "\\diag(\\sigma'(\\vb{z}))", kind: 'm', val: diagM(z.map((r) => dsig(r[0]))) },
        { id: 'sp', tex: "\\sigma'(\\vb{z})", kind: 'm', val: mapM(z, dsig) },
        { id: 's', tex: '\\sigma(\\vb{z})', kind: 'm', val: mapM(z, sig) },
        OP.had,
        OP.lp,
        OP.rp,
      ],
      solution: ['XT', 'D', 'd'],
      target: matmul(transpose(X), hadamard(mapM(z, dsig), d4)),
      L: (V) => sumsq(sub(mapM(matmul(X, V), sig), y5)),
      V0: w,
      mistakes: [
        { seq: ['XT', 'd'], msg: 'Forma correcta, pero has saltado la derivada de $\\sigma$: entre $\\boldsymbol{\\delta}$ y $\\mat{X}\\T$ hay que pasar por $\\diag(\\sigma\'(\\vb{z}))$.' },
        { seq: ['XT', 'lp', 's', 'had', 'd', 'rp'], msg: 'Has usado $\\sigma(\\vb{z})$ donde va $\\sigma\'(\\vb{z})$: la regla de la cadena multiplica por la **derivada** de la activación.' },
        { seq: ['dT', 'D', 'X'], msg: 'Fila $1\\times 3$: la traspuesta del gradiente.' },
      ],
      hints: ['$dL = \\boldsymbol{\\delta}\\T d\\vb{h}$ con $\\vb{h} = \\sigma(\\vb{z})$, y $d\\vb{h} = \\sigma\'(\\vb{z}) \\odot d\\vb{z} = \\diag(\\sigma\'(\\vb{z}))\\,d\\vb{z}$.', '$d\\vb{z} = \\mat{X}\\,d\\vb{w}$. Traspón el producto para dejar $d\\vb{w}$ solo a la derecha.'],
    },
    {
      title: 'Capa oculta y lectura',
      loss: String.raw`L(\mat{W}) = \norm{\sigma(\mat{X}\mat{W})\vb{a} - \vb{y}}^2`,
      defs: String.raw`\mat{X} \in \R^{5\times 3},\ \mat{W} \in \R^{3\times 2},\ \vb{a} \in \R^{2},\ \mat{Z} = \mat{X}\mat{W},\ \boldsymbol{\delta} = 2(\sigma(\mat{Z})\vb{a} - \vb{y})`,
      wrt: String.raw`\grad_{\mat{W}} L`,
      varShape: [3, 2],
      toks: [
        { id: 'X', tex: '\\mat{X}', kind: 'm', val: X },
        { id: 'XT', tex: '\\mat{X}\\T', kind: 'm', val: transpose(X) },
        { id: 'd', tex: '\\boldsymbol{\\delta}', kind: 'm', val: d5 },
        { id: 'dT', tex: '\\boldsymbol{\\delta}\\T', kind: 'm', val: transpose(d5) },
        { id: 'a', tex: '\\vb{a}', kind: 'm', val: a2 },
        { id: 'aT', tex: '\\vb{a}\\T', kind: 'm', val: transpose(a2) },
        { id: 'SpZ', tex: "\\sigma'(\\mat{Z})", kind: 'm', val: mapM(Z, dsig) },
        { id: 'SZ', tex: '\\sigma(\\mat{Z})', kind: 'm', val: mapM(Z, sig) },
        OP.had,
        OP.lp,
        OP.rp,
      ],
      solution: ['XT', 'lp', 'd', 'aT', 'had', 'SpZ', 'rp'],
      target: matmul(transpose(X), hadamard(matmul(d5, transpose(a2)), mapM(Z, dsig))),
      L: (V) => sumsq(sub(matmul(mapM(matmul(X, V), sig), a2), y5)),
      V0: W,
      mistakes: [
        { seq: ['XT', 'd', 'aT'], msg: 'Forma correcta, pero falta $\\odot\\,\\sigma\'(\\mat{Z})$: así derivas como si $\\sigma$ fuese la identidad.' },
        { seq: ['XT', 'lp', 'd', 'aT', 'had', 'SZ', 'rp'], msg: 'Has usado $\\sigma(\\mat{Z})$ en lugar de $\\sigma\'(\\mat{Z})$.' },
        { seq: ['XT', 'd', 'aT', 'had', 'SpZ'], msg: 'El producto liga más que $\\odot$: esto se lee $(\\mat{X}\\T\\boldsymbol{\\delta}\\vb{a}\\T) \\odot \\sigma\'(\\mat{Z})$. Usa paréntesis.' },
      ],
      hints: ['$dL = \\boldsymbol{\\delta}\\T d\\mat{H}\\,\\vb{a} = \\inner{\\boldsymbol{\\delta}\\vb{a}\\T}{d\\mat{H}}$ con $\\mat{H} = \\sigma(\\mat{Z})$.', '$d\\mat{H} = \\sigma\'(\\mat{Z}) \\odot d\\mat{Z}$ y $\\inner{\\mat{G}}{\\mat{M} \\odot d\\mat{Z}} = \\inner{\\mat{G} \\odot \\mat{M}}{d\\mat{Z}}$.', 'Por último, $d\\mat{Z} = \\mat{X}\\,d\\mat{W}$.'],
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Análisis de la expresión                                            */
/* ------------------------------------------------------------------ */

type Node =
  | { t: 'leaf'; i: number }
  | { t: 'prod'; f: Node[]; s: number; e: number }
  | { t: 'bin'; op: '+' | 'had'; l: Node; r: Node; i: number; s: number; e: number }
  | { t: 'par'; inner: Node; s: number; e: number };
interface Fail {
  msg: string;
  bad: number[];
}
const span = (n: Node): [number, number] => (n.t === 'leaf' ? [n.i, n.i] : [n.s, n.e]);

function parse(toks: Tok[]): Node | Fail {
  let p = 0;
  const fail = (msg: string, bad: number[]): never => {
    throw { msg, bad } as Fail;
  };
  const sum = (): Node => {
    let l = had();
    while (p < toks.length && toks[p].kind === '+') {
      const i = p++;
      if (p >= toks.length || !['m', 's', '('].includes(toks[p].kind)) fail('Falta un operando después de $+$.', [i]);
      const r = had();
      l = { t: 'bin', op: '+', l, r, i, s: span(l)[0], e: span(r)[1] };
    }
    return l;
  };
  const had = (): Node => {
    let l = prod();
    while (p < toks.length && toks[p].kind === 'had') {
      const i = p++;
      if (p >= toks.length || !['m', 's', '('].includes(toks[p].kind)) fail('Falta un operando después de $\\odot$.', [i]);
      const r = prod();
      l = { t: 'bin', op: 'had', l, r, i, s: span(l)[0], e: span(r)[1] };
    }
    return l;
  };
  const prod = (): Node => {
    const f: Node[] = [];
    while (p < toks.length && ['m', 's', '('].includes(toks[p].kind)) f.push(atom());
    if (!f.length) fail(p < toks.length ? 'Aquí falta un operando.' : 'La expresión termina en un operador.', [Math.min(p, toks.length - 1)]);
    return f.length === 1 ? f[0] : { t: 'prod', f, s: span(f[0])[0], e: span(f[f.length - 1])[1] };
  };
  const atom = (): Node => {
    if (toks[p].kind === '(') {
      const s = p++;
      if (p >= toks.length) fail('Paréntesis sin cerrar.', [s]);
      const e = sum();
      if (p >= toks.length || toks[p].kind !== ')') fail('Paréntesis sin cerrar.', [s]);
      return { t: 'par', inner: e, s, e: p++ };
    }
    return { t: 'leaf', i: p++ };
  };
  try {
    const n = sum();
    if (p < toks.length) fail(toks[p].kind === ')' ? 'Paréntesis de cierre sin abrir.' : 'No se puede continuar la expresión aquí.', [p]);
    return n;
  } catch (err) {
    return err as Fail;
  }
}

type Val = { scalar: true; v: number } | { scalar: false; v: Mat };
const shp = (v: Val) => (v.scalar ? 'escalar' : `${v.v.length}×${v.v[0].length}`);

function evaluate(n: Node, toks: Tok[]): Val {
  if (n.t === 'leaf') {
    const t = toks[n.i];
    return typeof t.val === 'number' ? { scalar: true, v: t.val } : { scalar: false, v: t.val as Mat };
  }
  if (n.t === 'par') return evaluate(n.inner, toks);
  if (n.t === 'prod') {
    let acc = evaluate(n.f[0], toks);
    for (let k = 1; k < n.f.length; k++) {
      const nx = evaluate(n.f[k], toks);
      if (acc.scalar && nx.scalar) acc = { scalar: true, v: acc.v * nx.v };
      else if (acc.scalar) acc = { scalar: false, v: scale(nx.v as Mat, acc.v) };
      else if (nx.scalar) acc = { scalar: false, v: scale(acc.v, nx.v) };
      else {
        const [, c] = [acc.v.length, acc.v[0].length];
        const r = nx.v.length;
        if (c !== r) throw { msg: `Producto imposible: $(${shp(acc)})$ por $(${shp(nx)})$, las dimensiones interiores $${c}$ y $${r}$ no coinciden.`, bad: [span(n.f[k - 1])[1], span(n.f[k])[0]] } as Fail;
        acc = { scalar: false, v: matmul(acc.v, nx.v) };
      }
    }
    return acc;
  }
  const l = evaluate(n.l, toks);
  const r = evaluate(n.r, toks);
  if (n.op === '+') {
    if (l.scalar && r.scalar) return { scalar: true, v: l.v + r.v };
    if (l.scalar !== r.scalar || shp(l) !== shp(r)) throw { msg: `Suma imposible: $(${shp(l)}) + (${shp(r)})$.`, bad: [n.i] } as Fail;
    return { scalar: false, v: add(l.v as Mat, r.v as Mat) };
  }
  if (l.scalar || r.scalar || shp(l) !== shp(r)) throw { msg: `$\\odot$ exige dos matrices de la misma forma, y aquí hay $(${shp(l)})$ y $(${shp(r)})$.`, bad: [n.i] } as Fail;
  return { scalar: false, v: hadamard(l.v as Mat, r.v as Mat) };
}

const INITIAL = ['two', 'X', 'R'];

/* ------------------------------------------------------------------ */

/** Interactivo de m02-l21: componer gradientes respecto a matrices con fichas y comprobar forma y valor. */
export default function GradientShapeGame({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 520 }} aria-busy="true" />;
}

interface DragState {
  id: string;
  from: number | null;
  x: number;
  y: number;
  insert: number;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const tr = (text: string) => en ? gradientGameEnglish[text] ?? text : text;
  const errorText = (text: string) => en ? text.replace('Falta un operando después de', 'An operand is missing after').replace('Aquí falta un operando.', 'An operand is missing here.').replace('La expresión termina en un operador.', 'The expression ends with an operator.').replace('Paréntesis sin cerrar.', 'An opening parenthesis is not closed.').replace('Paréntesis de cierre sin abrir.', 'A closing parenthesis has no opening parenthesis.').replace('No se puede continuar la expresión aquí.', 'The expression cannot continue here.').replace('Producto imposible:', 'Impossible product:').replace(' por ', ' by ').replace('las dimensiones interiores', 'the inner dimensions').replace(' no coinciden.', ' do not match.').replace('Suma imposible:', 'Impossible sum:').replace('exige dos matrices de la misma forma, y aquí hay', 'requires two matrices of the same shape, but here there are').replace('escalar', 'scalar') : text;
  const levels = useMemo(() => buildLevels().map(level => ({ ...level, title: tr(level.title), defs: en ? level.defs.replace('no simétrica', 'nonsymmetric') : level.defs, mistakes: level.mistakes.map(m => ({ ...m, msg: tr(m.msg) })), hints: level.hints.map(tr) })), [en]);
  const [li, setLi] = useState(0);
  const [exprs, setExprs] = useState<string[][]>(() => levels.map((_, i) => (i === 0 ? INITIAL : [])));
  const [solved, setSolved] = useState<boolean[]>(() => levels.map(() => false));
  const [hintN, setHintN] = useState(0);
  const [drag, setDrag] = useState<DragState | null>(null);
  const exprRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLElement | null)[]>([]);

  const L = levels[li];
  const byId = useMemo(() => Object.fromEntries(L.toks.map((t) => [t.id, t])), [L]);
  const expr = exprs[li];
  const toks = expr.map((id) => byId[id]);

  const setExpr = (e: string[]) => setExprs((all) => all.map((x, i) => (i === li ? e : x)));

  // análisis
  let bad: number[] = [];
  let status: { tone: 'info' | 'good' | 'warn'; text: string } = { tone: 'info', text: (en ? `Compose $${L.wrt}$ with the tiles. It must have the variable’s shape: $${L.varShape[0]}\\times ${L.varShape[1]}$.` : `Compón $${L.wrt}$ con las fichas. Debe tener la forma de la variable: $${L.varShape[0]}\\times ${L.varShape[1]}$.`) };
  let shapeText = '·';
  let rel = NaN;
  let dirOk = NaN;
  let dirFd = NaN;
  const V = useMemo(() => {
    const g = rng(7 + li);
    return randn(() => g.normal(), L.varShape[0], L.varShape[1]);
  }, [li, L]);
  const fd = useMemo(() => {
    const h = 1e-5;
    return (L.L(add(L.V0, scale(V, h))) - L.L(sub(L.V0, scale(V, h)))) / (2 * h);
  }, [L, V]);

  if (toks.length) {
    const tree = parse(toks);
    if ('msg' in tree) {
      bad = tree.bad;
      status = { tone: 'warn', text: errorText(tree.msg) };
    } else {
      try {
        const val = evaluate(tree, toks);
        shapeText = en ? shp(val).replace('escalar', 'scalar') : shp(val);
        if (val.scalar || val.v.length !== L.varShape[0] || val.v[0].length !== L.varShape[1]) {
          const mm = L.mistakes.find((m) => m.seq.join(' ') === expr.join(' '));
          status = { tone: 'warn', text: mm?.msg ?? (en ? `The expression is valid but has shape $${shapeText.replace('×', '\\times ')}$, and $${L.wrt}$ must have the variable’s shape, $${L.varShape[0]}\\times ${L.varShape[1]}$.` : `La expresión es válida pero tiene forma $${shapeText.replace('×', '\\times ')}$, y $${L.wrt}$ debe tener la forma de la variable, $${L.varShape[0]}\\times ${L.varShape[1]}$.`) };
        } else {
          rel = frob(sub(val.v, L.target)) / frob(L.target);
          dirOk = inner(val.v, V);
          dirFd = fd;
          if (rel < 1e-9) {
            status = { tone: 'good', text: (en ? `Correct. It matches the true gradient (relative error ${sci(rel, 1)}) and finite differences in a random direction.` : `Correcto. Coincide con el gradiente verdadero (error relativo ${sci(rel, 1)}) y con las diferencias finitas en una dirección aleatoria.`) };
          } else {
            const mm = L.mistakes.find((m) => m.seq.join(' ') === expr.join(' '));
            status = { tone: 'warn', text: mm?.msg ?? (en ? `Correct shape, incorrect value (relative error ${sci(rel, 2)}). Matching shapes is necessary but not sufficient.` : `Forma correcta, valor incorrecto (error relativo ${sci(rel, 2)}). Que encajen las formas es necesario, no suficiente.`) };
          }
        }
      } catch (err) {
        const f = err as Fail;
        bad = f.bad;
        // un error típico previsto (por ejemplo, ⊙ sin paréntesis) tiene un mensaje más útil que el genérico de formas
        const mm = L.mistakes.find((m) => m.seq.join(' ') === expr.join(' '));
        status = { tone: 'warn', text: mm ? `${errorText(f.msg)} ${mm.msg}` : errorText(f.msg) };
      }
    }
  }

  const correct = rel < 1e-9;
  useEffect(() => {
    if (correct && !solved[li]) setSolved((sv) => sv.map((x, i) => (i === li ? true : x)));
  }, [correct, li, solved]);

  /* ---------------- arrastre ---------------- */
  const insertAt = (x: number, y: number) => {
    const box = exprRef.current?.getBoundingClientRect();
    if (!box || x < box.left - 24 || x > box.right + 24 || y < box.top - 28 || y > box.bottom + 28) return -1;
    let k = 0;
    tileRefs.current.slice(0, expr.length).forEach((el) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < y || (y >= r.top - 6 && x > r.left + r.width / 2)) k++;
    });
    return k;
  };

  const start = (e: RPointerEvent, id: string, from: number | null) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    let active = false;
    const move = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) active = true;
      if (active) setDrag({ id, from, x: ev.clientX, y: ev.clientY, insert: insertAt(ev.clientX, ev.clientY) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      const cur = exprsRef.current[li];
      if (!active) {
        if (from === null) setExpr([...cur, id]);
        else setExpr(cur.filter((_, i) => i !== from));
        return;
      }
      const ins = insertAt(ev.clientX, ev.clientY);
      const arr = [...cur];
      if (from === null) {
        if (ins >= 0) arr.splice(ins, 0, id);
      } else {
        arr.splice(from, 1);
        if (ins >= 0) arr.splice(ins > from ? ins - 1 : ins, 0, id);
      }
      setExpr(arr);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const exprsRef = useRef(exprs);
  exprsRef.current = exprs;

  const tileStyle = (t: Tok, state: 'normal' | 'bad' | 'ghost' | 'dim'): CSSProperties => ({
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minWidth: t.kind === 'm' || t.kind === 's' ? 44 : 30,
    minHeight: 50,
    padding: '5px 8px 4px',
    borderRadius: 8,
    border: `1.5px solid ${state === 'bad' ? 'var(--viz-8)' : t.kind === 'm' || t.kind === 's' ? 'var(--line-strong)' : 'var(--line)'}`,
    background: state === 'bad' ? 'color-mix(in srgb, var(--viz-8) 12%, var(--surface))' : t.kind === 'm' || t.kind === 's' ? 'var(--surface)' : 'var(--surface-3)',
    color: 'var(--ink)',
    font: 'inherit',
    fontSize: '1rem',
    cursor: 'grab',
    touchAction: 'none',
    opacity: state === 'dim' ? 0.3 : 1,
    boxShadow: state === 'ghost' ? 'var(--shadow-3)' : 'var(--shadow-1)',
  });

  const shapeOf = (t: Tok) => (t.kind === 's' ? (en ? 'scalar' : 'escalar') : t.kind === 'm' ? `${(t.val as Mat).length}×${(t.val as Mat)[0].length}` : '');

  const tile = (t: Tok, state: 'normal' | 'bad' | 'ghost' | 'dim') => (
    <>
      <span style={{ lineHeight: 1.1 }}>
        <Tex>{t.tex}</Tex>
      </span>
      {shapeOf(t) && <span style={{ fontSize: '0.68rem', color: state === 'bad' ? 'var(--danger-ink)' : 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>{shapeOf(t)}</span>}
    </>
  );

  const caret = <span aria-hidden="true" style={{ alignSelf: 'stretch', width: 3, minHeight: 50, borderRadius: 2, background: 'var(--accent)' }} />;
  const items: ReactNode[] = [];
  expr.forEach((id, i) => {
    if (drag && drag.insert === i) items.push(<span key={`c${i}`}>{caret}</span>);
    const t = byId[id];
    items.push(
      <button
        key={`t${i}-${id}`}
        type="button"
        ref={(el) => {
          tileRefs.current[i] = el;
        }}
        aria-label={`${en ? "Remove" : "Quitar"} ${id}`}
        style={tileStyle(t, drag && drag.from === i ? 'dim' : bad.includes(i) ? 'bad' : 'normal')}
        onPointerDown={(e) => start(e, id, i)}
        onClick={(e) => {
          if (e.detail === 0) setExpr(expr.filter((_, k) => k !== i));
        }}
      >
        {tile(t, bad.includes(i) ? 'bad' : 'normal')}
      </button>,
    );
  });
  if (drag && drag.insert === expr.length) items.push(<span key="cend">{caret}</span>);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Tap or drag tiles into the expression row. Tap a tile in the row to remove it, or drag to move it." : "Pulsa o arrastra las fichas a la fila de la expresión. Pulsa una ficha de la fila para quitarla, o arrástrala para moverla."}
      onReset={() => {
        setExprs(levels.map((_, i) => (i === 0 ? INITIAL : [])));
        setSolved(levels.map(() => false));
        setHintN(0);
      }}
      controls={
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
            <Button onClick={() => setExpr(expr.slice(0, -1))} disabled={!expr.length}>
              {en ? "Delete last" : "Borrar última"}</Button>
            <Button onClick={() => setExpr([])} disabled={!expr.length}>
              {en ? "Clear" : "Vaciar"}</Button>
            <Button onClick={() => setHintN((h) => Math.min(L.hints.length, h + 1))} disabled={hintN >= L.hints.length}>
              {en ? "Hint" : "Pista"}</Button>
            <Button onClick={() => setExpr(L.solution)}>{en ? "Show solution" : "Ver solución"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "expression shape" : "forma de la expresión"} value={shapeText} />
          <Readout label={en ? "required shape" : "forma exigida"} value={`${L.varShape[0]}×${L.varShape[1]}`} />
          <Readout label={en ? "relative error versus $\\grad L$" : "error relativo frente a $\\grad L$"} value={Number.isFinite(rel) ? sci(rel, 1) : '·'} emphasis />
          <Readout label={en ? "$\\inner{\\text{your expression}}{\\mat{V}}$" : "$\\inner{\\text{tu expresión}}{\\mat{V}}$"} value={Number.isFinite(dirOk) ? sci(dirOk, 4) : '·'} />
          <Readout label={en ? "finite differences along $\\mat{V}$" : "diferencias finitas en $\\mat{V}$"} value={Number.isFinite(dirFd) ? sci(dirFd, 4) : '·'} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
        <div role="tablist" aria-label={en ? "Challenges" : "Retos"} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {levels.map((l, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === li}
              onClick={() => {
                setLi(i);
                setHintN(0);
              }}
              style={{
                font: 'inherit',
                fontSize: '0.8rem',
                padding: '4px 10px',
                borderRadius: 999,
                cursor: 'pointer',
                border: `1.5px solid ${i === li ? 'var(--accent)' : 'var(--line)'}`,
                background: i === li ? 'var(--accent-soft)' : 'var(--surface)',
                color: i === li ? 'var(--ink)' : 'var(--ink-2)',
                fontWeight: i === li ? 600 : 400,
              }}
            >
              {i + 1}. {l.title}
              {solved[i] && <span style={{ color: 'var(--success-ink)', marginLeft: 4 }}>✓</span>}
            </button>
          ))}
        </div>
        <div style={{ textAlign: 'center', overflowX: 'auto' }}>
          <div style={{ fontSize: '1.1rem' }}>
            <Tex display>{L.loss}</Tex>
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
            <Tex>{L.defs}</Tex>
          </div>
        </div>
        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)' }}>{en ? "Tiles" : "Fichas"}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {L.toks.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={`${en ? "Add" : "Añadir"} ${t.id}`}
              style={tileStyle(t, 'normal')}
              onPointerDown={(e) => start(e, t.id, null)}
              onClick={(e) => {
                if (e.detail === 0) setExpr([...expr, t.id]);
              }}
            >
              {tile(t, 'normal')}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
          <span style={{ fontSize: '1.15rem', whiteSpace: 'nowrap' }}>
            <Tex>{`${L.wrt} =`}</Tex>
          </span>
          <div
            ref={exprRef}
            aria-label={en ? "Expression" : "Expresión"}
            style={{
              flex: '1 1 16rem',
              minWidth: 0,
              minHeight: 66,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              alignItems: 'center',
              padding: 8,
              borderRadius: 10,
              border: `1.5px dashed ${drag && drag.insert >= 0 ? 'var(--accent)' : 'var(--line-strong)'}`,
              background: 'var(--surface-sunken)',
            }}
          >
            {items.length ? items : <span style={{ color: 'var(--ink-3)', fontSize: '0.85rem', padding: '0 6px' }}>{en ? "Drag or tap tiles to compose the gradient" : "Arrastra o pulsa fichas para componer el gradiente"}</span>}
          </div>
        </div>
        <Callout tone={status.tone}>
          <RichText text={status.text} />
        </Callout>
        {hintN > 0 && (
          <div style={{ display: 'grid', gap: 4, fontSize: '0.88rem', color: 'var(--ink-2)' }}>
            {L.hints.slice(0, hintN).map((h, i) => (
              <div key={i}>
                <strong>{en ? "Hint" : "Pista"}{i + 1}.</strong> <RichText text={h} />
              </div>
            ))}
          </div>
        )}
      </div>
      {drag && (
        <div style={{ position: 'fixed', left: drag.x, top: drag.y, transform: 'translate(-50%, -60%)', pointerEvents: 'none', zIndex: 80, ...tileStyle(byId[drag.id], 'ghost'), cursor: 'grabbing' }}>
          {tile(byId[drag.id], 'normal')}
        </div>
      )}
    </Widget>
  );
}
