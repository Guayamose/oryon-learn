import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Select, Readout, Callout, RichText, LineChart, useStepper, Player, num, type Vec2 } from '@/widgets/kit';
import { usePlot } from '@/widgets/kit/Plot';
import { PlotText, clamp, linspace, gdPath, softplus, sigmoid, gPL } from './lib';

/*
  Interactivo 2 de m06-l08: el lema de descenso, paso a paso.
  Pregunta: ¿cuánto baja GD en un paso, como mínimo, y de dónde sale esa garantía?
  En cada iteración se dibuja la parábola superior de curvatura L tangente en x_k; el iterado siguiente está sobre ella
  (en su mínimo si η = 1/L). La flecha roja es la bajada que la parábola garantiza, η(1 − Lη/2)f'(x_k)², y la azul la
  bajada real; la real nunca es menor. El lector puede romper la garantía subiendo η·L por encima de 2 o fingiendo una L
  menor que la verdadera. Debajo, la misma cuenta acumulada: la suma de las bajadas garantizadas está acotada por
  f(x_0) − f*, que es la semilla de la tasa para funciones no convexas.
*/

type FKey = 'logreg' | 'pl' | 'wavy';

function DottedTangent({ a, b, x, f, slope }: { a: number; b: number; x: number; f: number; slope: number }) {
  const { sx, sy } = usePlot();
  return <line x1={sx(a)} y1={sy(f + slope * (a - x))} x2={sx(b)} y2={sy(f + slope * (b - x))} stroke={C_TAN} strokeWidth="1.5" strokeDasharray="1 4" strokeLinecap="round" opacity={0.8} />;
}

interface Fn {
  label: string;
  f: (x: number) => number;
  d1: (x: number) => number;
  /** constante de suavidad verdadera (sup |f''|) */
  L: number;
  dom: [number, number];
  x0: number;
  note: string;
}

const FUNCS: Record<FKey, Fn> = {
  logreg: {
    label: 'Logística regularizada (convexa)',
    f: (x) => softplus(x) + 0.05 * x * x,
    d1: (x) => sigmoid(x) + 0.1 * x,
    L: 0.35,
    dom: [-6, 8],
    x0: 6.4,
    note: "$f(x) = \\log(1 + e^x) + 0.05x^2$, con $f'' \\in (0.1,\\, 0.35]$.",
  },
  pl: {
    label: 'x² + 3 sin² x (no convexa)',
    f: gPL.f,
    d1: gPL.d1,
    L: gPL.L,
    dom: [-5, 5],
    x0: 3.9,
    note: "$f(x) = x^2 + 3\\sin^2 x$, con $f'' = 2 + 6\\cos 2x \\in [-4, 8]$: no es convexa y aun así el lema vale.",
  },
  wavy: {
    label: 'x²/2 + 1.2 cos 2x (no convexa, varios mínimos)',
    f: (x) => 0.5 * x * x + 1.2 * Math.cos(2 * x),
    d1: (x) => x - 2.4 * Math.sin(2 * x),
    L: 5.8,
    dom: [-4, 4],
    x0: 3.1,
    note: "$f(x) = \\tfrac12x^2 + 1.2\\cos 2x$, con $f'' = 1 - 4.8\\cos 2x \\in [-3.8, 5.8]$: GD puede quedarse en un mínimo local, pero cada paso respeta el lema.",
  },
};

const C_F = 'var(--viz-1)';
const C_PAR = 'var(--viz-8)';
const C_TAN = 'var(--ink-3)';
const T_STEPS = 24;

export default function DescentLemmaParabola({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fk, setFk] = useState<FKey>('pl');
  const [c, setC] = useState(1);
  const [ratio, setRatio] = useState(1);
  const [x0, setX0] = useState(FUNCS.pl.x0);

  const fn = FUNCS[fk];
  const La = ratio * fn.L;
  const eta = c / La;

  const traj = useMemo(() => gdPath((v) => [fn.d1(v[0])], [x0], eta, T_STEPS + 1, 60).map((v) => v[0]), [fn, x0, eta]);
  const total = Math.max(1, traj.length - 1);
  const st = useStepper(total, { interval: 700 });
  const k = Math.min(st.step, total - 1);

  const xk = traj[k];
  const xn = traj[k + 1] ?? xk;
  const fk0 = fn.f(xk);
  const gk = fn.d1(xk);
  const fn1 = fn.f(xn);
  const Q = (x: number) => fk0 + gk * (x - xk) + 0.5 * La * (x - xk) ** 2;
  const guar = eta * (1 - (La * eta) / 2) * gk * gk; // bajada garantizada: f_k - Q(x⁺)
  const real = fk0 - fn1;

  const [a, b] = fn.dom;
  const xs = useMemo(() => linspace(a, b, 301), [a, b]);
  const { fmin, fmax } = useMemo(() => {
    const ys = xs.map(fn.f);
    return { fmin: Math.min(...ys), fmax: Math.max(...ys) };
  }, [xs, fn]);
  const span = fmax - fmin;
  const yLo = fmin - 0.1 * span;
  const yHi = fmax + 0.18 * span;
  const clampY = (y: number) => clamp(y, yLo - span, yHi + span);

  /* ¿la parábola está de verdad por encima de f en toda la ventana? (falla si se supone una L demasiado pequeña) */
  const valid = useMemo(() => {
    let worst = Infinity;
    for (const x of xs) worst = Math.min(worst, Q(x) - fn.f(x));
    return worst >= -1e-9 * (1 + span);
  }, [xs, fn, xk, La]); // eslint-disable-line react-hooks/exhaustive-deps
  const boundHolds = fn1 <= Q(xn) + 1e-9;

  /* bajada acumulada: f_k ≤ f_0 − Σ garantizadas */
  const series = useMemo(() => {
    const real: [number, number][] = [];
    const env: [number, number][] = [];
    let acc = fn.f(traj[0]);
    const f0 = acc;
    for (let i = 0; i < traj.length; i++) {
      real.push([i, fn.f(traj[i])]);
      env.push([i, acc]);
      const gi = fn.d1(traj[i]);
      acc -= eta * (1 - (La * eta) / 2) * gi * gi;
    }
    void f0;
    return { real, env };
  }, [traj, fn, eta, La]);

  const pickFn = (key: FKey) => {
    setFk(key);
    setX0(FUNCS[key].x0);
    setC(1);
    setRatio(1);
    st.reset();
  };

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (en) {
  if (ratio < 0.999 && !valid) {
    tone = 'warn';
    msg = `You assumed $L = ${num(La, 2)}$, lower than the true value ($${num(fn.L, 2)}$): the parabola crosses $f$ and ceases to be an upper bound. The lemma cannot be used with this $L$.`;
  } else if (c >= 2) {
    tone = 'warn';
    msg = `With $\\eta L = ${num(c, 2)} \\ge 2$ the point $x^+$ is no longer below the level of $f(x_k)$ on the parabola: guaranteed descent disappears and GD can increase or diverge.`;
  } else if (Math.abs(c - 1) < 0.026) {
    tone = 'good';
    msg = '$\\eta = 1/L$: the next iterate is exactly the minimum of the parabola. This step maximizes the guaranteed decrease, $\\norm{\\nabla f}^2/(2L)$.';
  } else if (c > 1) {
    msg = `$\\eta L = ${num(c, 2)}$: you overshoot the parabola minimum, but while $\\eta L < 2$ you remain below the starting level, and the guaranteed decrease $\\eta(1 - L\\eta/2)\\norm{\\nabla f}^2$ is smaller than with $1/L$.`;
  } else {
    msg = `$\\eta L = ${num(c, 2)}$: a short step. The guarantee $\\eta(1 - L\\eta/2)\\norm{\\nabla f}^2$ is positive but smaller than the maximum, attained with $\\eta = 1/L$.`;
  }

  } else {
  if (ratio < 0.999 && !valid) {
    tone = 'warn';
    msg = `Has supuesto $L = ${num(La, 2)}$, menor que la verdadera ($${num(fn.L, 2)}$): la parábola corta a $f$ y deja de ser cota superior. Con una $L$ así el lema no se puede usar.`;
  } else if (c >= 2) {
    tone = 'warn';
    msg = `Con $\\eta L = ${num(c, 2)} \\ge 2$ el punto $x^+$ ya no queda por debajo del nivel de $f(x_k)$ en la parábola: la garantía de bajada desaparece y GD puede subir o diverger.`;
  } else if (Math.abs(c - 1) < 0.026) {
    tone = 'good';
    msg = '$\\eta = 1/L$: el iterado siguiente es exactamente el mínimo de la parábola. Es el paso que maximiza la bajada garantizada, $\\norm{\\nabla f}^2/(2L)$.';
  } else if (c > 1) {
    msg = `$\\eta L = ${num(c, 2)}$: te pasas del mínimo de la parábola, pero mientras $\\eta L < 2$ sigues por debajo del nivel de partida, y la bajada garantizada $\\eta(1 - L\\eta/2)\\norm{\\nabla f}^2$ es menor que con $1/L$.`;
  } else {
    msg = `$\\eta L = ${num(c, 2)}$: un paso corto. La garantía $\\eta(1 - L\\eta/2)\\norm{\\nabla f}^2$ es positiva pero menor que la máxima, que se alcanza con $\\eta = 1/L$.`;
  }

  }
  if (tone === 'info') msg += ' ' + (en ? ({logreg: "$f(x) = \\log(1 + e^x) + 0.05x^2$, with $f'' \\in (0.1,\\, 0.35]$.", pl: "$f(x) = x^2 + 3\\sin^2 x$, with $f'' = 2 + 6\\cos 2x \\in [-4, 8]$: it is not convex, yet the lemma holds.", wavy: "$f(x) = \\tfrac12x^2 + 1.2\\cos 2x$, with $f'' = 1 - 4.8\\cos 2x \\in [-3.8, 5.8]$: GD may stop at a local minimum, but each step respects the lemma."} as Record<FKey, string>)[fk] : fn.note);

  const dX = 0.012 * (b - a);
  const atEnd = k >= total - 1;

  return (
    <Widget
      locale={locale}
      onReset={() => pickFn(fk)}
      hint={en ? "Advance step by step and compare the red bar (the guaranteed decrease) with the blue one (the actual decrease). Try η·L = 1, 2 and 2.2, and assume an L smaller than the true value." : "Avanza paso a paso y compara la barra roja (lo que garantiza la parábola) con la azul (lo que baja de verdad). Prueba η·L = 1, 2 y 2.2, y finge una L menor que la verdadera."}
      controls={
        <>
          <Select label={en ? "Function" : "Función"} value={fk} options={(Object.keys(FUNCS) as FKey[]).map((kk) => ({ value: kk, label: en ? ({logreg: 'Regularized logistic (convex)', pl: 'x² + 3 sin² x (nonconvex)', wavy: 'x²/2 + 1.2 cos 2x (nonconvex, multiple minima)'} as Record<FKey, string>)[kk] : FUNCS[kk].label }))} onChange={pickFn} />
          <Slider label={en ? "Step η, in units of 1/L" : "Paso η, en unidades de 1/L"} value={c} min={0.1} max={2.3} step={0.05} onChange={setC} format={(v) => num(v, 2)} />
          <Slider label={en ? "Assumed L (× true value)" : "L supuesta (× la verdadera)"} value={ratio} min={0.3} max={1.6} step={0.05} onChange={setRatio} color={C_PAR} format={(v) => num(v, 2)} />
          <Slider label={en ? "Starting point" : "Punto inicial"} value={x0} min={a + 0.2} max={b - 0.2} step={0.1} onChange={(v) => { setX0(v); st.reset(); }} format={(v) => num(v, 1)} />
        </>
      }
      readouts={
        <>
          <Readout label="$f(x_k)$" value={num(fk0, 3)} color={C_F} />
          <Readout label="$f'(x_k)^2$" value={num(gk * gk, 3)} />
          <Readout label={en ? "Guaranteed decrease" : "Bajada garantizada"} value={num(guar, 4)} color={C_PAR} emphasis />
          <Readout label={en ? "Actual decrease" : "Bajada real"} value={num(real, 4)} color={C_F} emphasis />
          <Readout label={en ? "actual / guaranteed" : "real / garantizada"} value={Math.abs(guar) < 1e-12 ? (en ? 'n/a' : 'n/d') : num(real / guar, 2)} />
          <Readout label={en ? "Bound at $x^+$" : "Cota en $x^+$"} value={atEnd && total < T_STEPS + 1 ? (en ? 'end: leaves the window' : 'fin: sale de la ventana') : boundHolds ? (en ? 'holds' : 'se cumple') : (en ? 'violated' : 'se viola')} emphasis={!boundHolds} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <Plot x={[a, b]} y={[yLo, yHi]} equal={false} height={300} grid="major" margin={{ left: 34, right: 12, top: 10, bottom: 22 }} ariaLabel={en ? "Function, tangent upper parabola and next gradient-descent iterate" : "Función, parábola superior tangente y siguiente iterado del descenso por gradiente"}>
        <DottedTangent a={a} b={b} x={xk} f={fk0} slope={gk} />
        <Segment from={[a, fk0]} to={[b, fk0]} color="var(--ink-3)" width={1} dashed opacity={0.5} />
        <Curve points={xs.map((x) => [x, clampY(Q(x))] as Vec2)} color={C_PAR} width={2.25} dashed />
        <Curve points={xs.map((x) => [x, fn.f(x)] as Vec2)} color={C_F} width={3.25} />
        {traj.slice(0, k).map((xi, i) => (
          <PointMark key={i} at={[xi, fn.f(xi)]} color={C_F} r={3.5} />
        ))}
        {/* bajada garantizada (roja) y bajada real (azul) en x⁺ */}
        <Segment from={[xn - dX, fk0]} to={[xn - dX, Q(xn)]} color={C_PAR} width={5} opacity={0.55} />
        <Segment from={[xn + dX, fk0]} to={[xn + dX, fn1]} color={C_F} width={5} opacity={0.55} />
        <PointMark at={[xn, Q(xn)]} color={C_PAR} r={5} hollow />
        <PointMark at={[xn, fn1]} color={C_F} r={5} hollow />
        <PointMark at={[xk, fk0]} color="var(--accent)" r={7} />
        <PlotText at={[xk, fk0]} offset={[0, -16]}>{'xₖ'}</PlotText>
        <PlotText at={[xn, fn1]} offset={[0, 17]}>{'x⁺'}</PlotText>
      </Plot>
      <Player locale={locale} stepper={st} label={(s) => `k = ${s}`} />
      <div style={{ margin: '0.35rem 0' }}>
        <ul style={{display:'flex',flexWrap:'wrap',gap:'0.4rem 1rem',listStyle:'none',padding:0}}>{[
          {label:'$f$',color:C_F,dash:undefined},
          {label:en?'parabola $Q_k$ with curvature $L$':'parábola $Q_k$ de curvatura $L$',color:C_PAR,dash:'5 5'},
          {label:en?'tangent at $x_k$':'tangente en $x_k$',color:C_TAN,dash:'1 4'},
        ].map(item=><li key={item.label}><svg aria-hidden="true" width="28" height="10" viewBox="0 0 28 10" style={{verticalAlign:'middle',marginRight:'0.3rem'}}><line x1="1" y1="5" x2="27" y2="5" stroke={item.color} strokeWidth="2" strokeDasharray={item.dash} strokeLinecap="round"/></svg><RichText text={item.label}/></li>)}</ul>
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.15rem 0.25rem' }}>
        <RichText text={String.raw`${en ? 'Function value by iteration and cumulative bound' : 'Valor de la función por iteración y cota acumulada'} $f(x_0) - \sum_{i<k}\eta(1 - L\eta/2)f'(x_i)^2$`} />
      </div>
      <LineChart
        height={170}
        marker={k}
        endDots={false}
        hover={false}
        x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, Math.max(1, traj.length - 1)] }}
        y={{ domain: [fmin - 0.05 * span, Math.max(fn.f(traj[0]), fmin + 0.1) + 0.08 * span], format: (v) => num(v, v >= 10 ? 0 : 1) }}
        series={[
          { name: en ? 'actual $f(x_k)$' : '$f(x_k)$ real', points: series.real, color: C_F },
          { name: en ? 'cumulative bound' : 'cota acumulada', points: series.env, color: C_PAR, dashed: true },
        ]}
      />
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.15rem 0.25rem' }}>
        {en ? 'Function value and minimum, on the same axes' : 'Valor de la función y mínimo, con los mismos ejes'}
      </div>
      <LineChart
        height={170}
        marker={k}
        endDots={false}
        hover={false}
        x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, Math.max(1, traj.length - 1)] }}
        y={{ domain: [fmin - 0.05 * span, Math.max(fn.f(traj[0]), fmin + 0.1) + 0.08 * span], format: (v) => num(v, v >= 10 ? 0 : 1) }}
        series={[
          { name: en ? 'actual $f(x_k)$' : '$f(x_k)$ real', points: series.real, color: C_F },
          { name: '$\\min f$', points: [[0, fmin], [Math.max(1, traj.length - 1), fmin]], color: 'var(--ink-3)', dashed: true },
        ]}
      />
    </Widget>
  );
}
