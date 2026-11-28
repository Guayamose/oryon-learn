import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Curve,
  Polygon,
  Segment,
  PointMark,
  Select,
  Slider,
  Readout,
  Callout,
  RichText,
  Legend,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { num, short, PlotText } from './lib';

/*
  Interactivo 2 de m06-l01 (diseño: coercivity-explorer): ¿existe el mínimo?
  Pregunta: ¿qué hipótesis del teorema de existencia falla en cada ejemplo?
  El lector elige una función (en ℝ o en un intervalo), mueve el nivel c y ve el conjunto de subnivel {f ≤ c}
  sobre el eje x: si es acotado, si es cerrado y por tanto compacto. Descubre ejemplos con ínfimo finito y sin
  minimizador, y que la compacidad del subnivel basta cuando f es continua.
*/

type Kind = 'closed' | 'open' | 'inf';
interface Interval {
  a: number;
  b: number;
  aKind: Kind;
  bKind: Kind;
}
type FnId = 'exp' | 'quadsin' | 'arctan' | 'open' | 'barrier' | 'compact' | 'jump';

interface FnDef {
  id: FnId;
  label: string;
  tex: string;
  f: (x: number, p: { a: number; b: number }) => number;
  /* dominio de definición */
  dom: { a: number; b: number; aOpen: boolean; bOpen: boolean };
  view: { x: [number, number]; y: [number, number] };
  /* rango del deslizador de nivel */
  cRange: [number, number];
  cInit: number;
  sub: (c: number, p: { a: number; b: number }) => Interval[];
  inf: (p: { a: number; b: number }) => { value: number; x: number | null; at: 'attained' | 'limit' | 'infinity' | 'hole'; xAt?: number };
  why: string;
  params?: boolean;
}

/* Subnivel numérico en [lo, hi]. */
function numericSub(f: (x: number) => number, lo: number, hi: number, c: number, loKind: Kind, hiKind: Kind, n = 2400): Interval[] {
  const out: Interval[] = [];
  const xs = (i: number) => lo + ((hi - lo) * i) / n;
  let start = -1;
  const inSet = (i: number) => f(xs(i)) <= c;
  const cross = (xin: number, xout: number) => {
    let a = xin;
    let b = xout;
    for (let k = 0; k < 40; k++) {
      const m = (a + b) / 2;
      if (f(m) <= c) a = m;
      else b = m;
    }
    return a;
  };
  for (let i = 0; i <= n; i++) {
    const s = inSet(i);
    if (s && start < 0) start = i;
    if ((!s || i === n) && start >= 0) {
      const end = s ? i : i - 1;
      const a = start === 0 ? lo : cross(xs(start), xs(start - 1));
      const b = end === n ? hi : cross(xs(end), xs(end + 1));
      out.push({ a, b, aKind: start === 0 ? loKind : 'closed', bKind: end === n ? hiKind : 'closed' });
      start = -1;
    }
  }
  return out;
}

function argminGrid(f: (x: number) => number, lo: number, hi: number, n = 16000) {
  let best = Infinity;
  let bx = lo;
  for (let i = 0; i <= n; i++) {
    const x = lo + ((hi - lo) * i) / n;
    const v = f(x);
    if (v < best) {
      best = v;
      bx = x;
    }
  }
  return { value: best, x: bx };
}

const FNS: FnDef[] = [
  {
    id: 'exp',
    label: 'eˣ en ℝ',
    tex: 'f(x)=e^{x},\\ x\\in\\R',
    f: (x) => Math.exp(x),
    dom: { a: -Infinity, b: Infinity, aOpen: true, bOpen: true },
    view: { x: [-4, 3], y: [-0.6, 8] },
    cRange: [-0.5, 7],
    cInit: 2,
    sub: (c) => (c > 0 ? [{ a: -Infinity, b: Math.log(c), aKind: 'inf', bKind: 'closed' }] : []),
    inf: () => ({ value: 0, x: null, at: 'infinity' }),
    why: 'Falla la coercividad: $f(x) \\to 0$ cuando $x \\to -\\infty$, no a $+\\infty$. Los subniveles $(-\\infty, \\ln c]$ son cerrados pero no acotados, así que no son compactos. El ínfimo $0$ se "alcanza en el infinito".',
  },
  {
    id: 'quadsin',
    label: 'x² + a·sen(bx)',
    tex: 'f(x)=x^2+a\\sin(bx)',
    f: (x, p) => x * x + p.a * Math.sin(p.b * x),
    dom: { a: -Infinity, b: Infinity, aOpen: true, bOpen: true },
    view: { x: [-4, 4], y: [-6.5, 18] },
    cRange: [-6, 16],
    cInit: 6,
    params: true,
    sub: (c, p) => numericSub((x) => x * x + p.a * Math.sin(p.b * x), -8, 8, c, 'inf', 'inf'),
    inf: (p) => {
      const r = argminGrid((x) => x * x + p.a * Math.sin(p.b * x), -8, 8);
      return { value: r.value, x: r.x, at: 'attained' };
    },
    why: 'Es coerciva ($x^2$ domina a $a\\sin(bx)$, que está acotado) y continua: todos los subniveles son compactos y el mínimo global existe. Pero con $a$ grande hay varios mínimos locales: coerciva garantiza que existe el global, no que sea el único ni que el descenso lo encuentre.',
  },
  {
    id: 'arctan',
    label: 'arctan x en ℝ',
    tex: 'f(x)=\\arctan x,\\ x\\in\\R',
    f: (x) => Math.atan(x),
    dom: { a: -Infinity, b: Infinity, aOpen: true, bOpen: true },
    view: { x: [-6, 6], y: [-2, 2] },
    cRange: [-1.7, 1.7],
    cInit: 0.4,
    sub: (c) => {
      if (c <= -Math.PI / 2) return [];
      if (c >= Math.PI / 2) return [{ a: -Infinity, b: Infinity, aKind: 'inf', bKind: 'inf' }];
      return [{ a: -Infinity, b: Math.tan(c), aKind: 'inf', bKind: 'closed' }];
    },
    inf: () => ({ value: -Math.PI / 2, x: null, at: 'infinity' }),
    why: 'Es continua y acotada inferiormente, y aun así no tiene mínimo: falla la coercividad (los subniveles no están acotados). El ínfimo $-\\pi/2$ solo se alcanza "en $-\\infty$".',
  },
  {
    id: 'open',
    label: 'x en (0, 2)',
    tex: 'f(x)=x,\\ x\\in(0,2)',
    f: (x) => x,
    dom: { a: 0, b: 2, aOpen: true, bOpen: true },
    view: { x: [-0.5, 2.5], y: [-0.5, 2.6] },
    cRange: [-0.3, 2.3],
    cInit: 0.9,
    sub: (c) => {
      if (c <= 0) return [];
      if (c >= 2) return [{ a: 0, b: 2, aKind: 'open', bKind: 'open' }];
      return [{ a: 0, b: c, aKind: 'open', bKind: 'closed' }];
    },
    inf: () => ({ value: 0, x: 0, at: 'limit', xAt: 0 }),
    why: 'La función es continua y el dominio, acotado, pero no es cerrado: el candidato $x = 0$ queda fuera. Los subniveles $(0, c]$ son acotados y no cerrados, luego no son compactos. Falla la compacidad.',
  },
  {
    id: 'barrier',
    label: 'x + 1/x en (0, ∞)',
    tex: 'f(x)=x+\\tfrac1x,\\ x>0',
    f: (x) => x + 1 / x,
    dom: { a: 0, b: Infinity, aOpen: true, bOpen: true },
    view: { x: [-0.4, 6], y: [-0.6, 8.5] },
    cRange: [1.5, 8],
    cInit: 4,
    sub: (c) => {
      if (c < 2) return [];
      const d = Math.sqrt(c * c - 4);
      return [{ a: (c - d) / 2, b: (c + d) / 2, aKind: 'closed', bKind: 'closed' }];
    },
    inf: () => ({ value: 2, x: 1, at: 'attained' }),
    why: 'El dominio es abierto, y sin embargo hay mínimo (en $x = 1$, con valor $2$): $f \\to +\\infty$ al acercarse a la frontera $x = 0$ y también cuando $x \\to \\infty$. Los subniveles $[x_1, x_2]$ son compactos. Es el mecanismo de las funciones barrera.',
  },
  {
    id: 'compact',
    label: 'sen 3x + x/2 en [−2, 2]',
    tex: 'f(x)=\\sin 3x+\\tfrac{x}{2},\\ x\\in[-2,2]',
    f: (x) => Math.sin(3 * x) + x / 2,
    dom: { a: -2, b: 2, aOpen: false, bOpen: false },
    view: { x: [-2.4, 2.4], y: [-2.6, 2.6] },
    cRange: [-2.2, 2.2],
    cInit: -0.2,
    sub: (c) => numericSub((x) => Math.sin(3 * x) + x / 2, -2, 2, c, 'closed', 'closed'),
    inf: () => {
      const r = argminGrid((x) => Math.sin(3 * x) + x / 2, -2, 2);
      return { value: r.value, x: r.x, at: 'attained' };
    },
    why: 'Es el caso clásico de Weierstrass: función continua sobre un compacto. Alcanza su mínimo global (y su máximo). Fíjate en los mínimos locales de la gráfica: Weierstrass da existencia del global, no unicidad.',
  },
  {
    id: 'jump',
    label: 'x² con f(0) = 1, en [−1, 1]',
    tex: 'f(x)=x^2\\ (x\\ne0),\\ f(0)=1',
    f: (x) => (Math.abs(x) < 1e-12 ? 1 : x * x),
    dom: { a: -1, b: 1, aOpen: false, bOpen: false },
    view: { x: [-1.35, 1.35], y: [-0.25, 1.6] },
    cRange: [-0.1, 1.4],
    cInit: 0.5,
    sub: (c) => {
      if (c <= 1e-9) return [];
      if (c >= 1) return [{ a: -1, b: 1, aKind: 'closed', bKind: 'closed' }];
      const r = Math.sqrt(c);
      return [
        { a: -r, b: 0, aKind: 'closed', bKind: 'open' },
        { a: 0, b: r, aKind: 'open', bKind: 'closed' },
      ];
    },
    inf: () => ({ value: 0, x: 0, at: 'hole', xAt: 0 }),
    why: 'El dominio es compacto, pero $f$ no es continua en $0$ (ni siquiera semicontinua inferiormente: $f(0) = 1 > \\liminf = 0$). Para $c < 1$ los subniveles tienen un agujero en $0$ y no son cerrados. Para $c \\ge 1$ sí son compactos, y aun así no hay mínimo: la compacidad del subnivel solo basta si $f$ es continua.',
  },
];


export default function CoercivityExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<FnId, string> = { exp: 'eˣ on ℝ', quadsin: 'x² + a·sin(bx)', arctan: 'arctan x on ℝ', open: 'x on (0, 2)', barrier: 'x + 1/x on (0, ∞)', compact: 'sin 3x + x/2 on [−2, 2]', jump: 'x² with f(0) = 1, on [−1, 1]' };
  const why: Record<FnId, string> = {
    exp: 'Coercivity fails: $f(x) \\to 0$ as $x \\to -\\infty$, not to $+\\infty$. The sublevel sets $(-\\infty, \\ln c]$ are closed but unbounded, hence not compact. The infimum $0$ is “attained at infinity”.',
    quadsin: 'It is coercive ($x^2$ dominates bounded $a\\sin(bx)$) and continuous: every sublevel set is compact and a global minimum exists. For large $a$ there are multiple local minima: coercivity guarantees existence, not uniqueness or that descent finds the global minimum.',
    arctan: 'It is continuous and bounded below, yet has no minimum: coercivity fails (sublevel sets are unbounded). The infimum $-\\pi/2$ is reached only “at $-\\infty$”.',
    open: 'The function is continuous and its domain bounded, but the domain is not closed: the candidate $x = 0$ lies outside. Sublevel sets $(0, c]$ are bounded but not closed, hence not compact. Compactness fails.',
    barrier: 'The domain is open, yet a minimum exists (at $x = 1$, with value $2$): $f \\to +\\infty$ both near the boundary $x = 0$ and as $x \\to \\infty$. The sublevel sets $[x_1, x_2]$ are compact. This is the mechanism of barrier functions.',
    compact: 'This is the classic Weierstrass case: a continuous function on a compact set attains its global minimum (and maximum). Notice the local minima: Weierstrass guarantees existence, not uniqueness.',
    jump: 'The domain is compact, but $f$ is not continuous at $0$ (nor lower semicontinuous: $f(0) = 1 > \\liminf = 0$). For $c < 1$ sublevel sets have a hole at $0$ and are not closed. For $c \\ge 1$ they are compact, yet there is no minimum: compactness of a sublevel set suffices only if $f$ is continuous.',
  };
  const [fid, setFid] = useState<FnId>('exp');
  const [c, setC] = useState(FNS[0].cInit);
  const [a, setA] = useState(3);
  const [b, setB] = useState(2);
  const narrow = useNarrow();

  const fn = FNS.find((q) => q.id === fid)!;
  const p = { a, b };
  const f = (x: number) => fn.f(x, p);

  const pick = (id: FnId) => {
    setFid(id);
    setC(FNS.find((q) => q.id === id)!.cInit);
  };

  const sub = useMemo(() => fn.sub(c, p), [fn, c, a, b]); // eslint-disable-line react-hooks/exhaustive-deps
  const inf = useMemo(() => fn.inf(p), [fn, a, b]); // eslint-disable-line react-hooks/exhaustive-deps

  const empty = sub.length === 0;
  const bounded = !sub.some((s) => s.aKind === 'inf' || s.bKind === 'inf');
  const closed = !sub.some((s) => s.aKind === 'open' || s.bKind === 'open');
  const compact = !empty && bounded && closed;
  const attained = inf.at === 'attained';

  // mínimos locales (solo para x² + a sen(bx))
  const locals = useMemo(() => {
    if (fid !== 'quadsin') return [] as Vec2[];
    const out: Vec2[] = [];
    const h = 0.004;
    // todo punto crítico cumple 2|x| = ab|cos(bx)| ≤ ab: basta buscar en |x| ≤ ab/2
    const L = (a * b) / 2 + 0.5;
    for (let x = -L; x <= L; x += h) {
      const y0 = f(x - h);
      const y1 = f(x);
      const y2 = f(x + h);
      if (y1 < y0 && y1 <= y2) out.push([x, y1]);
    }
    return out;
  }, [fid, a, b]); // eslint-disable-line react-hooks/exhaustive-deps

  const vx = fn.view.x;
  const vy0 = fn.view.y;
  const band = (vy0[1] - vy0[0]) * 0.13;
  const vy: [number, number] = [vy0[0] - band, vy0[1]]; // franja inferior reservada al subnivel
  const dom = fn.dom;
  const x0 = Math.max(dom.a, vx[0]);
  const x1 = Math.min(dom.b, vx[1]);
  const edge = (vx[1] - vx[0]) * 0.012;
  const gx0 = dom.aOpen && Number.isFinite(dom.a) ? x0 + edge * 0.01 : x0;
  const gx1 = dom.bOpen && Number.isFinite(dom.b) ? x1 - edge * 0.01 : x1;

  // tramos de la gráfica con f ≤ c (resaltados)
  const lowPieces = useMemo(() => {
    const pieces: Vec2[][] = [];
    let cur: Vec2[] = [];
    const n = 700;
    for (let i = 0; i <= n; i++) {
      const x = gx0 + ((gx1 - gx0) * i) / n;
      const y = f(x);
      if (Number.isFinite(y) && y <= c && !(fid === 'jump' && Math.abs(x) < 1e-12)) cur.push([x, y]);
      else if (cur.length) {
        pieces.push(cur);
        cur = [];
      }
    }
    if (cur.length) pieces.push(cur);
    return pieces;
  }, [fid, c, a, b, gx0, gx1]); // eslint-disable-line react-hooks/exhaustive-deps

  const yAxis = vy[0] + band * 0.5; // altura a la que se dibuja el subnivel
  const clipX = (x: number) => Math.max(vx[0], Math.min(vx[1], x));

  const reset = () => {
    pick('exp');
    setA(3);
    setB(2);
  };

  const mark = (s: Interval, side: 'a' | 'b') => {
    const kind = side === 'a' ? s.aKind : s.bKind;
    const x = side === 'a' ? s.a : s.b;
    if (kind === 'inf') return null;
    return <PointMark key={`${side}${x}`} at={[x, yAxis]} color="var(--viz-2)" r={5.5} hollow={kind === 'open'} />;
  };

  const verdict = (() => {
    if (attained) return { tone: 'good' as const, text: (en ? `A minimizer exists: $f(x^\\star) = ${short(inf.value, 3)}$ at $x^\\star \\approx ${short(inf.x!, 3)}$. ` : `Hay minimizador: $f(x^\\star) = ${short(inf.value, 3)}$ en $x^\\star \\approx ${short(inf.x!, 3)}$. `) + (en ? why[fid] : fn.why) };
    return { tone: 'warn' as const, text: (en ? `The infimum is ${short(inf.value, 3)} and is not attained. ` : `El ínfimo es ${short(inf.value, 3)} y no se alcanza. `) + (en ? why[fid] : fn.why) };
  })();

  const plotH = narrow ? 300 : 400;

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Move level $c$: the thick segment in the lower band is the sublevel set $\{f \le c\}$. A hollow circle is an endpoint outside the set.` : String.raw`Mueve el nivel $c$: el segmento grueso de la franja inferior es el conjunto de subnivel $\{f \le c\}$. Un círculo vacío es un extremo que no pertenece al conjunto.`}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={fid} options={FNS.map((q) => ({ value: q.id, label: en ? labels[q.id] : q.label }))} onChange={pick} />
          <Slider label={en ? 'Level $c$' : 'Nivel $c$'} value={c} min={fn.cRange[0]} max={fn.cRange[1]} step={0.02} onChange={setC} format={(v) => num(v, 2)} color="var(--viz-2)" />
          {fid === 'quadsin' && (
            <>
              <Slider label={en ? 'Amplitude $a$' : 'Amplitud $a$'} value={a} min={0} max={8} step={0.1} onChange={setA} format={(v) => num(v, 1)} color="var(--viz-1)" />
              <Slider label={en ? 'Frequency $b$' : 'Frecuencia $b$'} value={b} min={0.5} max={5} step={0.1} onChange={setB} format={(v) => num(v, 1)} color="var(--viz-3)" />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="$\inf f$" value={num(inf.value, 3)} emphasis />
          <Readout label={en ? 'Attained?' : '¿Se alcanza?'} value={attained ? `${en ? 'yes, at' : 'sí, en'} x = ${num(inf.x!, 3)}` : 'no'} color={attained ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label={en ? String.raw`Sublevel $\{f \le c\}$` : String.raw`Subnivel $\{f \le c\}$`} value={empty ? (en ? 'empty' : 'vacío') : sub.map((s) => `${s.aKind === 'open' ? '(' : '['}${Number.isFinite(s.a) ? num(s.a, 2) : '−∞'}, ${Number.isFinite(s.b) ? num(s.b, 2) : '∞'}${s.bKind === 'open' ? ')' : ']'}`).join(' ∪ ')} />
          <Readout label={en ? 'Bounded' : 'Acotado'} value={empty ? '·' : bounded ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label={en ? 'Closed' : 'Cerrado'} value={empty ? '·' : closed ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label={en ? 'Compact' : 'Compacto'} value={empty ? '·' : compact ? (en ? 'yes' : 'sí') : 'no'} emphasis={compact} />
          {fid === 'quadsin' && <Readout label={en ? 'Local minima' : 'Mínimos locales'} value={String(locals.length)} />}
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <Plot x={vx} y={vy} equal={false} height={plotH} grid="major" ticks={!narrow} margin={{ left: 26, right: 10, top: 10, bottom: 22 }} ariaLabel={en ? `Graph of ${labels[fid]} with the sublevel set and infimum` : `Gráfica de ${fn.label} con el conjunto de subnivel y el ínfimo`}>
        {/* franja inferior propia para el subnivel: tapa la rejilla y las marcas que caen en ella */}
        <Polygon points={[[vx[0], vy[0]], [vx[1], vy[0]], [vx[1], vy0[0]], [vx[0], vy0[0]]]} fill="var(--viz-surface)" fillOpacity={1} stroke="none" />
        <Segment from={[vx[0], vy0[0]]} to={[vx[1], vy0[0]]} color="var(--ink-3)" width={0.75} opacity={0.5} />
        {/* nivel c y nivel del ínfimo */}
        <Segment from={[vx[0], c]} to={[vx[1], c]} color="var(--viz-2)" width={1.5} dashed />
        <Segment from={[vx[0], inf.value]} to={[vx[1], inf.value]} color="var(--ink-2)" width={1.25} dashed opacity={0.8} />
        <PlotText at={[vx[1], inf.value]} anchor="end" offset={[-4, -8]}>{en ? 'infimum' : 'ínfimo'}</PlotText>
        {/* dominio */}
        {Number.isFinite(dom.a) && <Segment from={[dom.a, vy[0]]} to={[dom.a, vy[1]]} color="var(--ink-3)" width={1} dashed opacity={0.6} />}
        {Number.isFinite(dom.b) && <Segment from={[dom.b, vy[0]]} to={[dom.b, vy[1]]} color="var(--ink-3)" width={1} dashed opacity={0.6} />}
        {/* gráfica de f y tramo por debajo del nivel */}
        {fid === 'jump' ? (
          <>
            <FunctionGraph f={f} domain={[-1, -1e-6]} color="var(--viz-1)" width={2.5} samples={160} />
            <FunctionGraph f={f} domain={[1e-6, 1]} color="var(--viz-1)" width={2.5} samples={160} />
          </>
        ) : (
          <FunctionGraph f={f} domain={[gx0, gx1]} color="var(--viz-1)" width={2.5} samples={500} />
        )}
        {lowPieces.map((pc, i) => (
          <Curve key={i} points={pc} color="var(--viz-2)" width={4.5} opacity={0.85} />
        ))}
        {/* puntos especiales de la gráfica */}
        {fid === 'open' && (
          <>
            <PointMark at={[0, 0]} color="var(--viz-1)" r={5} hollow />
            <PointMark at={[2, 2]} color="var(--viz-1)" r={5} hollow />
          </>
        )}
        {fid === 'jump' && (
          <>
            <PointMark at={[0, 1]} color="var(--viz-1)" r={5} />
            <PointMark at={[0, 0]} color="var(--viz-1)" r={5} hollow />
          </>
        )}
        {fid === 'compact' && (
          <>
            <PointMark at={[-2, f(-2)]} color="var(--viz-1)" r={4.5} />
            <PointMark at={[2, f(2)]} color="var(--viz-1)" r={4.5} />
          </>
        )}
        {locals.filter((q) => q[0] >= vx[0] && q[0] <= vx[1] && q[1] <= vy[1]).map((q, i) => (
          <PointMark key={i} at={q} color="var(--viz-3)" r={4} hollow={Math.abs(q[1] - inf.value) > 1e-3} />
        ))}
        {/* minimizador o ínfimo sin alcanzar */}
        {attained && <PointMark at={[inf.x!, inf.value]} color="var(--viz-3)" r={7} />}
        {!attained && inf.at === 'infinity' && (
          <PlotText at={[vx[0], inf.value]} anchor="start" offset={[6, 10]} style={{ fill: 'var(--viz-8)' }}>
            {'← f se acerca sin llegar'}
          </PlotText>
        )}
        {!attained && (inf.at === 'limit' || inf.at === 'hole') && <PointMark at={[inf.xAt ?? 0, inf.value]} color="var(--viz-8)" r={6} hollow />}
        {/* subnivel sobre el eje x */}
        {sub.map((s, i) => (
          <g key={i}>
            <Segment from={[clipX(s.a), yAxis]} to={[clipX(s.b), yAxis]} color="var(--viz-2)" width={7} opacity={0.9} />
            {mark(s, 'a')}
            {mark(s, 'b')}
            {s.aKind === 'inf' && <PlotText at={[vx[0], yAxis]} anchor="start" offset={[4, -12]} style={{ fill: 'var(--viz-2)' }}>{'← sin cota'}</PlotText>}
            {s.bKind === 'inf' && <PlotText at={[vx[1], yAxis]} anchor="end" offset={[-4, -12]} style={{ fill: 'var(--viz-2)' }}>{'sin cota →'}</PlotText>}
          </g>
        ))}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: `$${fn.tex}$`, color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'level $c$ and sublevel $\\{f \\le c\\}$' : 'nivel $c$ y subnivel $\\{f \\le c\\}$', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'infimum' : 'ínfimo', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'minimizer' : 'minimizador', color: 'var(--viz-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
