import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Curve,
  Segment,
  InfiniteLine,
  PointMark,
  Polygon,
  Slider,
  Segmented,
  Select,
  Readout,
  Callout,
  Legend,
  RichText,
  num,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, linspace, clamp } from './lib';

/*
  Interactivo 2 de m06-l03: el sándwich μ-L.
  Pregunta: ¿entre qué dos parábolas queda atrapada una función, y cómo se leen μ y L en su curvatura?
  El lector fija un punto x₀ (arrastrándolo) y ve la tangente, la parábola inferior de curvatura μ y la superior de
  curvatura L. Las mejores constantes se calculan sobre la ventana visible (inf y sup de f''); en modo manual puede
  probar valores propios y ver en qué momento la parábola cruza la función. μ = 0 (convexa pero no fuertemente) y
  L = ∞ (no suave) aparecen como casos concretos.
*/

type FKey = 'quad' | 'logreg' | 'quartic' | 'huber' | 'abspq' | 'abs' | 'wavy';
interface Fn {
  label: string;
  f: (x: number) => number;
  d1: (x: number) => number;
  d2: (x: number) => number;
  /** f no es diferenciable en 0 (salto de f′): L = ∞ */
  kink?: boolean;
  note: string;
}

const LAM = 0.1;
const sigma = (x: number) => 1 / (1 + Math.exp(-x));
const softplus = (x: number) => (x > 30 ? x : Math.log1p(Math.exp(x)));

const FUNCS: Record<FKey, Fn> = {
  quad: {
    label: 'Cuadrática $x^2$',
    f: (x) => x * x,
    d1: (x) => 2 * x,
    d2: () => 2,
    note: 'Cuando $\\mu = L$ las dos parábolas coinciden con la función: $\\kappa = 1$.',
  },
  logreg: {
    label: 'Logística regularizada',
    f: (x) => softplus(x) + 0.5 * LAM * x * x,
    d1: (x) => sigma(x) + LAM * x,
    d2: (x) => sigma(x) * (1 - sigma(x)) + LAM,
    note: "$f(x) = \\log(1 + e^x) + \\tfrac{\\lambda}{2}x^2$ con $\\lambda = 0.1$: $f'' \\in (\\lambda,\\ \\lambda + 1/4]$ en toda la recta.",
  },
  quartic: {
    label: 'Cuártica $x^4/8$',
    f: (x) => x ** 4 / 8,
    d1: (x) => x ** 3 / 2,
    d2: (x) => 1.5 * x * x,
    note: "Estrictamente convexa, pero $f''(0) = 0$: $\\mu = 0$. Y $L$ crece con la ventana: no hay constante global.",
  },
  huber: {
    label: 'Huber',
    f: (x) => (Math.abs(x) <= 1 ? 0.5 * x * x : Math.abs(x) - 0.5),
    d1: (x) => clamp(x, -1, 1),
    d2: (x) => (Math.abs(x) < 1 ? 1 : 0),
    note: 'Suave ($L = 1$) pero con tramos rectos: con ventana mayor que 1, $\\mu = 0$.',
  },
  abspq: {
    label: '$|x| + x^2/2$',
    f: (x) => Math.abs(x) + 0.5 * x * x,
    d1: (x) => Math.sign(x) + x,
    d2: () => 1,
    kink: true,
    note: 'Fuertemente convexa ($\\mu = 1$) pero no suave: el pico en $0$ hace $L = \\infty$.',
  },
  abs: {
    label: 'Valor absoluto $|x|$',
    f: (x) => Math.abs(x),
    d1: (x) => Math.sign(x),
    d2: () => 0,
    kink: true,
    note: 'Convexa, ni fuertemente convexa ($\\mu = 0$) ni suave ($L = \\infty$). Su tratamiento es la lección de subgradientes.',
  },
  wavy: {
    label: 'No convexa: $x^2/2 + 1.2\\cos 2x$',
    f: (x) => 0.5 * x * x + 1.2 * Math.cos(2 * x),
    d1: (x) => x - 2.4 * Math.sin(2 * x),
    d2: (x) => 1 - 4.8 * Math.cos(2 * x),
    note: 'Aquí $\\mu < 0$: la cota inferior cuadrática sigue valiendo con una «curvatura» negativa, pero ya no es convexa.',
  },
};

const C_F = 'var(--viz-1)';
const C_LO = 'var(--viz-3)';
const C_UP = 'var(--viz-8)';
const C_TAN = 'var(--ink-2)';

export default function MuLSandwich({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names: Record<FKey, string> = { quad: 'Quadratic $x^2$', logreg: 'Regularized logistic', quartic: 'Quartic $x^4/8$', huber: 'Huber', abspq: '$|x| + x^2/2$', abs: 'Absolute value $|x|$', wavy: 'Nonconvex: $x^2/2 + 1.2\\cos 2x$' };
  const notes: Record<FKey, string> = {
    quad: 'When $\\mu = L$ both parabolas coincide with the function: $\\kappa = 1$.',
    logreg: "$f(x) = \\log(1 + e^x) + \\tfrac{\\lambda}{2}x^2$ with $\\lambda = 0.1$: $f'' \\in (\\lambda,\\ \\lambda + 1/4]$ on the whole line.",
    quartic: "Strictly convex, but $f''(0) = 0$: $\\mu = 0$. And $L$ grows with the window: there is no global constant.",
    huber: 'Smooth ($L = 1$) but with straight segments: for a window larger than 1, $\\mu = 0$.',
    abspq: 'Strongly convex ($\\mu = 1$) but not smooth: the kink at $0$ makes $L = \\infty$.',
    abs: 'Convex, neither strongly convex ($\\mu = 0$) nor smooth ($L = \\infty$). It is treated in the subgradients lesson.',
    wavy: 'Here $\\mu < 0$: the quadratic lower bound remains valid with negative “curvature”, but the function is no longer convex.',
  };
  const [fk, setFk] = useState<FKey>('logreg');
  const [R, setR] = useState(3);
  const [x0, setX0] = useState(1.2);
  const [mode, setMode] = useState<'opt' | 'manual'>('opt');
  const [muM, setMuM] = useState(0.3);
  const [LM, setLM] = useState(0.3);

  const fn = FUNCS[fk];

  /* mejores constantes en la ventana [-R, R] */
  const opt = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const x of linspace(-R, R, 801)) {
      const v = fn.d2(x);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return { mu: lo, L: fn.kink ? Infinity : hi };
  }, [fn, R]);

  const mu = mode === 'opt' ? opt.mu : muM;
  const L = mode === 'opt' ? opt.L : LM;
  const Lfinite = Number.isFinite(L);

  const view = useMemo(() => {
    const ys = linspace(-R, R, 121).map(fn.f);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = Math.max(0.3, 0.18 * (hi - lo));
    return { lo: lo - pad, hi: hi + pad * 1.4 };
  }, [fn, R]);

  const f0 = fn.f(x0);
  const g0 = fn.d1(x0);
  const lower = (x: number) => f0 + g0 * (x - x0) + 0.5 * mu * (x - x0) ** 2;
  const upper = (x: number) => f0 + g0 * (x - x0) + 0.5 * L * (x - x0) ** 2;

  const clampY = (y: number) => clamp(y, view.lo - 3 * (view.hi - view.lo), view.hi + 3 * (view.hi - view.lo));

  const checks = useMemo(() => {
    const grid = linspace(-R, R, 241);
    const test = (xp: number, kind: 'lo' | 'up') => {
      const fp = fn.f(xp);
      const gp = fn.d1(xp);
      let worst = Infinity;
      for (const x of grid) {
        const q = fp + gp * (x - xp) + 0.5 * (kind === 'lo' ? mu : L) * (x - xp) ** 2;
        const gap = kind === 'lo' ? fn.f(x) - q : q - fn.f(x);
        worst = Math.min(worst, gap);
      }
      return worst;
    };
    const tol = -1e-6 * (1 + (view.hi - view.lo));
    const lowHere = test(x0, 'lo');
    const upHere = Lfinite ? test(x0, 'up') : -Infinity;
    let lowAll = true;
    let upAll = Lfinite;
    for (const xp of linspace(-R, R, 41)) {
      if (test(xp, 'lo') < tol) lowAll = false;
      if (Lfinite && test(xp, 'up') < tol) upAll = false;
    }
    return { lowHere, upHere, lowOK: lowHere >= tol, upOK: upHere >= tol, lowAll, upAll };
  }, [fn, R, x0, mu, L, Lfinite, view]);

  const kappaText = !Number.isFinite(L) ? '∞' : opt.mu <= 1e-9 ? '∞  (μ = 0)' : num(opt.L / opt.mu, 2);

  const pickFn = (k: FKey) => {
    setFk(k);
    setMode('opt');
    if (k === 'quartic' || k === 'wavy') setR(2);
    else setR(3);
  };

  const switchMode = (m: 'opt' | 'manual') => {
    if (m === 'manual') {
      setMuM(Math.round(opt.mu * 100) / 100);
      setLM(Number.isFinite(opt.L) ? Math.round(opt.L * 100) / 100 : 5);
    }
    setMode(m);
  };

  const sandwich: Vec2[] = useMemo(() => {
    if (!Lfinite) return [];
    const xs = linspace(-R, R, 80);
    return [...xs.map((x) => [x, clampY(upper(x))] as Vec2), ...xs.map((x) => [x, clampY(lower(x))] as Vec2).reverse()];
  }, [R, x0, mu, L, Lfinite, fn]); // eslint-disable-line react-hooks/exhaustive-deps

  const xsC = linspace(-R, R, 241);
  const d2lo = Math.min(-0.5, opt.mu - 0.4, mu - 0.4);
  const d2hiBase = Number.isFinite(opt.L) ? opt.L : Math.max(2, opt.mu + 1);
  const d2hi = Math.max(1, d2hiBase * 1.25, Lfinite ? L * 1.15 : 0);
  const d2show = (x: number) => (Math.abs(x) < 1e-9 && fn.kink ? NaN : fn.d2(x));

  const MARGIN = { left: 30, right: 12, top: 10, bottom: 22 };
  const MARGIN_S = { left: 30, right: 12, top: 6, bottom: 20 };

  const status = (() => {
    if (en) {
      if (opt.mu < -1e-9) return { tone: 'warn' as const, text: `$f''$ reaches ${num(opt.mu, 2)}: the function is not convex. The lower bound with $\\mu = ${num(opt.mu, 2)} < 0$ still holds, but gives no useful guarantee.` };
      if (mode === 'manual' && (!checks.lowAll || !checks.upAll)) {
        const which = [!checks.lowAll ? `$\\mu = ${num(mu, 2)}$ is too large` : '', !checks.upAll ? (Lfinite ? `$L = ${num(L, 2)}$ is too small` : '$L = \\infty$ is not a bound') : ''].filter(Boolean).join(' and ');
        return { tone: 'warn' as const, text: `${which}: a parabola crosses the function. Constants valid for every $x_0$ satisfy $\\mu \\le \\inf f''$ and $L \\ge \\sup f''$.` };
      }
      return { tone: 'info' as const, text: notes[fk] };
    }
    if (opt.mu < -1e-9) return { tone: 'warn' as const, text: `$f''$ llega a ${num(opt.mu, 2)}: la función no es convexa. La cota inferior con $\\mu = ${num(opt.mu, 2)} < 0$ sí vale, pero no garantiza nada bueno.` };
    if (mode === 'manual' && (!checks.lowAll || !checks.upAll)) {
      const which = [!checks.lowAll ? `$\\mu = ${num(mu, 2)}$ es demasiado grande` : '', !checks.upAll ? (Lfinite ? `$L = ${num(L, 2)}$ es demasiado pequeña` : '$L = \\infty$ no es una cota') : ''].filter(Boolean).join(' y ');
      return { tone: 'warn' as const, text: `${which}: alguna parábola cruza a la función. Las constantes válidas para todo $x_0$ son $\\mu \\le \\inf f''$ y $L \\ge \\sup f''$.` };
    }
    return { tone: 'info' as const, text: fn.note };
  })();

  return (
    <Widget
      onReset={() => {
        setFk('logreg');
        setR(3);
        setX0(1.2);
        setMode('opt');
      }}
      hint={en ? String.raw`Drag $x_0$ along the curve. In “Manual”, increase $\mu$ or decrease $L$ until a parabola crosses the function.` : String.raw`Arrastra el punto $x_0$ por la curva. En «Manual» sube $\mu$ o baja $L$ hasta que una parábola cruce a la función.`}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={fk} options={(Object.keys(FUNCS) as FKey[]).map((k) => ({ value: k, label: en ? names[k] : FUNCS[k].label }))} onChange={pickFn} />
          <Slider label={en ? 'Window $[-R, R]$' : 'Ventana $[-R, R]$'} value={R} min={1} max={4} step={0.1} onChange={setR} format={(v) => num(v, 1)} />
          <Segmented<'opt' | 'manual'>
            label={en ? 'Constants' : 'Constantes'}
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'opt', label: en ? 'Optimal' : 'Óptimas' },
              { value: 'manual', label: 'Manual' },
            ]}
          />
          {mode === 'manual' && (
            <>
              <Slider label={en ? String.raw`$\mu$ (lower)` : String.raw`$\mu$ (inferior)`} value={muM} min={-4} max={8} step={0.05} onChange={setMuM} color={C_LO} format={(v) => num(v, 2)} />
              <Slider label={en ? '$L$ (upper)' : '$L$ (superior)'} value={LM} min={0} max={Math.max(10, Number.isFinite(opt.L) ? Math.ceil(opt.L * 1.4) : 10)} step={0.05} onChange={setLM} color={C_UP} format={(v) => num(v, 2)} />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="$\mu = \inf f''$" value={num(opt.mu, 3)} color={C_LO} />
          <Readout label="$L = \sup f''$" value={Number.isFinite(opt.L) ? num(opt.L, 3) : '∞'} color={C_UP} />
          <Readout label="$\kappa = L/\mu$" value={kappaText} emphasis />
          <Readout label="$f'(x_0)$" value={num(g0, 3)} />
          <Readout label={en ? 'Lower bound at $x_0$' : 'Cota inferior en $x_0$'} value={checks.lowOK ? (en ? 'holds' : 'se cumple') : (en ? 'violated' : 'se viola')} emphasis={!checks.lowOK} />
          <Readout label={en ? 'Upper bound at $x_0$' : 'Cota superior en $x_0$'} value={!Lfinite ? (en ? 'does not exist' : 'no existe') : checks.upOK ? (en ? 'holds' : 'se cumple') : (en ? 'violated' : 'se viola')} emphasis={!checks.upOK} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-R, R]} y={[view.lo, view.hi]} equal={false} height={320} grid="major" margin={MARGIN} ariaLabel={en ? 'Function between its lower parabola of curvature mu and upper parabola of curvature L' : 'Función entre su parábola inferior de curvatura mu y su parábola superior de curvatura L'} xStep={1}>
        {Lfinite && <Polygon points={sandwich} fill="var(--viz-4)" fillOpacity={0.14} stroke="none" width={0} />}
        <Curve points={xsC.map((x) => [x, clampY(lower(x))] as Vec2)} color={C_LO} width={2.25} />
        {Lfinite && <Curve points={xsC.map((x) => [x, clampY(upper(x))] as Vec2)} color={C_UP} width={2.25} />}
        <InfiniteLine point={[x0, f0]} direction={[1, g0]} color={C_TAN} width={1.25} dashed opacity={0.8} />
        <Curve points={xsC.map((x) => [x, fn.f(x)] as Vec2)} color={C_F} width={3.25} />
        <Draggable
          value={[x0, f0]}
          onChange={(p) => setX0(clamp(p[0], -R, R))}
          constrain={(p) => {
            const x = clamp(p[0], -R, R);
            return [x, fn.f(x)];
          }}
          color="var(--accent)"
          r={7}
          label="x_0"
          labelOffset={[0, 18]}
          name={en ? 'tangency point x0' : 'punto de tangencia x0'}
        />
        {!Lfinite && (
          <PlotText at={[0, view.hi - 0.08 * (view.hi - view.lo)]} style={{ fill: C_UP }}>
            {en ? (mode === 'opt' ? 'no upper parabola: L = ∞' : 'L = ∞: no upper parabola') : (mode === 'opt' ? 'sin parábola superior: L = ∞' : 'L = ∞: sin parábola superior')}
          </PlotText>
        )}
      </Plot>

      <div style={{ margin: '0.35rem 0' }}>
        <Legend
          items={[
            { label: '$f$', color: C_F, kind: 'line' },
            { label: en ? 'lower parabola (curvature $\\mu$)' : 'parábola inferior (curvatura $\\mu$)', color: C_LO, kind: 'line' },
            { label: en ? 'upper parabola (curvature $L$)' : 'parábola superior (curvatura $L$)', color: C_UP, kind: 'line' },
            { label: en ? 'tangent' : 'tangente', color: C_TAN, kind: 'dash' },
          ]}
        />
      </div>

      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0 0.25rem' }}>
        <RichText text={en ? String.raw`Curvature $f''(x)$ between $\mu$ and $L$` : String.raw`Curvatura $f''(x)$ entre $\mu$ y $L$`} />
      </div>
      <Plot x={[-R, R]} y={[d2lo, d2hi]} equal={false} height={118} grid="major" xStep={1} yStep={Math.max(1, Math.round((d2hi - d2lo) / 3))} margin={MARGIN_S} ariaLabel={en ? 'Second derivative and constants mu and L' : 'Segunda derivada y las constantes mu y L'}>
        {Lfinite && <Polygon points={[[-R, mu], [R, mu], [R, L], [-R, L]]} fill="var(--viz-4)" fillOpacity={0.14} stroke="none" width={0} />}
        <Segment from={[-R, 0]} to={[R, 0]} color="var(--viz-axis)" width={1.25} />
        <Segment from={[-R, mu]} to={[R, mu]} color={C_LO} width={2} />
        {Lfinite && <Segment from={[-R, L]} to={[R, L]} color={C_UP} width={2} />}
        <Curve points={xsC.map((x) => [x, d2show(x)] as Vec2)} color={C_F} width={2.5} />
        {fn.kink && (
          <>
            <Segment from={[0, d2lo]} to={[0, d2hi]} color={C_UP} width={1.5} dashed />
            <PlotText at={[0, d2hi - 0.35 * (d2hi - d2lo) * 0.3]} anchor="start" offset={[6, 0]} style={{ fill: C_UP, fontSize: 11 }}>
              {'pico: f′ salta'}
            </PlotText>
          </>
        )}
        <PointMark at={[x0, d2show(x0) || 0]} color="var(--accent)" r={4.5} />
      </Plot>
    </Widget>
  );
}
