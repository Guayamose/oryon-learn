import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Segment,
  Draggable,
  PointMark,
  Polygon,
  Slider,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  LiveTex,
  LineChart,
  useNarrow,
  num,
  r2,
  usePlot,
} from '@/widgets/kit';
import { sci } from './lib';

/*
  Interactivo 3 de m09-l08: diagrama de telaraña.
  Pregunta: ¿qué decide si x_{k+1} = g(x_k) converge, y cómo?
  Modelo explícito: g(x) = x* + s (x − x*) + c (x − x*)², con x* = 1, s = g'(x*) y c = g''(x*)/2. El lector mueve
  la pendiente s y la curvatura c y arrastra x₀; la telaraña dibuja los iterados y la gráfica inferior el error en
  escala logarítmica. Al cruzar |s| = 1 la convergencia se convierte en divergencia; con s < 0 oscila; con s = 0
  es cuadrática (es lo que hace Newton). El cono gris marca las rectas de pendiente ±1 por el punto fijo.
*/

const XS = 1;
const DOM: [number, number] = [-0.5, 3];
const K = 40;

function CobwebPath({ pts }: { pts: [number, number][] }) {
  const { sx, sy } = usePlot();
  if (pts.length < 2) return null;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${r2(sx(p[0]))},${r2(sy(p[1]))}`).join(' ');
  return <path d={d} fill="none" stroke="var(--viz-1)" strokeWidth={1.6} strokeLinejoin="round" opacity={0.9} />;
}

export default function FixedPointCobweb({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [s, setS] = useState(0.5);
  const [c, setC] = useState(0.3);
  const [x0, setX0] = useState(2.2);
  const narrow = useNarrow();

  const g = (x: number) => XS + s * (x - XS) + c * (x - XS) ** 2;

  const { xs, path, errs } = useMemo(() => {
    const xs: number[] = [x0];
    for (let k = 0; k < K; k++) {
      const xn = XS + s * (xs[k] - XS) + c * (xs[k] - XS) ** 2;
      if (!Number.isFinite(xn) || Math.abs(xn) > 1e6) break;
      xs.push(xn);
    }
    // telaraña: (x0, 0) → (x0, g(x0)) → (g(x0), g(x0)) → (g(x0), g(g(x0))) ...
    const path: [number, number][] = [[xs[0], 0]];
    for (let k = 0; k + 1 < xs.length; k++) {
      path.push([xs[k], xs[k + 1]]);
      path.push([xs[k + 1], xs[k + 1]]);
      if (Math.abs(xs[k + 1]) > 20) break;
    }
    const errs = xs.map((x) => Math.abs(x - XS));
    return { xs, path, errs };
  }, [s, c, x0]);

  const conv = errs.length === K + 1 && errs[K] < 1e-8;
  const k10 = errs.findIndex((e) => e < 1e-10);
  const last = errs.length - 1;
  // cociente con signo e_{k+1}/e_k en el último tramo fiable (errores por encima de 1e-13)
  const signedRatio = (() => {
    for (let k = last - 1; k >= 0; k--) if (errs[k + 1] > 1e-13 && xs[k] !== XS) return (xs[k + 1] - XS) / (xs[k] - XS);
    return null;
  })();

  const regime = (() => {
    const as = Math.abs(s);
    if (locale === 'en') {
      if (as > 1.0001) return { tone: 'warn' as const, text: `$|g'(x^*)| = ${num(as, 2)} > 1$: the fixed point repels. Iterates move away${s < 0 ? ' alternating sides' : ''}, even starting very close.` };
      if (!conv && Math.abs(xs[xs.length - 1]) > 5) return { tone: 'warn' as const, text: '$|g\'(x^*)| < 1$, but $x_0$ is outside the basin: curvature ejects it before contraction takes effect. Convergence is only local.' };
      if (as > 0.9999) return { tone: 'info' as const, text: '$|g\'(x^*)| = 1$: borderline case. Curvature decides, and convergence, if any, is sublinear.' };
      if (as < 0.005) return { tone: 'good' as const, text: `$g'(x^*) = 0$: error is squared each step, $e_{k+1} \\approx ${num(c, 2)}\\, e_k^2$. Quadratic convergence, as in Newton.` };
      if (s > 0) return { tone: 'good' as const, text: `$0 < g'(x^*) < 1$: linear monotone convergence; the cobweb is a staircase. Error is multiplied by $\\approx ${num(s, 2)}$ each step.` };
      return { tone: 'good' as const, text: `$-1 < g'(x^*) < 0$: oscillating linear convergence; the cobweb spirals. Error changes sign and is multiplied by $\\approx ${num(s, 2)}$.` };
    }
    if (as > 1.0001) return { tone: 'warn' as const, text: `$|g'(x^*)| = ${num(as, 2)} > 1$: el punto fijo repele. Los iterados se alejan${s < 0 ? ' alternando de lado' : ''}, aunque empieces muy cerca.` };
    if (!conv && Math.abs(xs[xs.length - 1]) > 5) return { tone: 'warn' as const, text: `$|g'(x^*)| < 1$, pero $x_0$ está fuera de la cuenca: la curvatura lo expulsa antes de que la contracción actúe. La convergencia es solo local.` };
    if (as > 0.9999) return { tone: 'info' as const, text: `$|g'(x^*)| = 1$: caso límite. Lo decide la curvatura, y la convergencia, si la hay, es sublineal.` };
    if (as < 0.005) return { tone: 'good' as const, text: `$g'(x^*) = 0$: el error se eleva al cuadrado en cada paso, $e_{k+1} \\approx ${num(c, 2)}\\, e_k^2$. Convergencia cuadrática, como la de Newton.` };
    if (s > 0) return { tone: 'good' as const, text: `$0 < g'(x^*) < 1$: convergencia lineal y monótona, la telaraña es una escalera. El error se multiplica por $\\approx ${num(s, 2)}$ en cada paso.` };
    return { tone: 'good' as const, text: `$-1 < g'(x^*) < 0$: convergencia lineal oscilante, la telaraña es una espiral. El error cambia de signo y se multiplica por $\\approx ${num(s, 2)}$.` };
  })();

  const errPts: [number, number][] = errs.map((e, k) => [k, e] as [number, number]).filter(([, e]) => e > 1e-16 && e < 1e3);
  const coneW = 1.5;

  return (
    <Widget locale={locale}
      onReset={() => {
        setS(0.5);
        setC(0.3);
        setX0(2.2);
      }}
      hint={tr("Mueve la pendiente $g'(x^*)$ y cruza $\\pm 1$. Arrastra $x_0$ lejos para ver que la convergencia es solo local.", "Move slope $g'(x^*)$ across $\\pm 1$. Drag $x_0$ far away to see convergence is only local.")}
      controls={
        <>
          <Slider label={tr("Pendiente $s = g'(x^*)$", "Slope $s = g'(x^*)$")} value={s} min={-1.5} max={1.5} step={0.01} onChange={setS} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Slider label={tr("Curvatura $c = g''(x^*)/2$", "Curvature $c = g''(x^*)/2$")} value={c} min={-1} max={1} step={0.01} onChange={setC} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <Slider label="$x_0$" value={x0} min={DOM[0]} max={DOM[1]} step={0.01} onChange={setX0} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => { setS(0.5); setC(0.3); setX0(2.2); }}>{tr("Monótona", "Monotone")}</Button>
            <Button onClick={() => { setS(-0.6); setC(0.2); setX0(1.9); }}>{tr("Oscilante", "Oscillating")}</Button>
            <Button onClick={() => { setS(1.15); setC(0); setX0(1.08); }}>{tr("Divergente", "Divergent")}</Button>
            <Button onClick={() => { setS(0); setC(0.6); setX0(2.2); }}>{tr("Cuadrática", "Quadratic")}</Button>
          </div>
          <LiveTex tex={String.raw`g(x) = 1 + s\,(x - 1) + c\,(x - 1)^2`} />
        </>
      }
      readouts={
        <>
          <Readout label="$g'(x^*)$" value={num(s, 2)} emphasis />
          <Readout label={tr("Último cociente $(x_{k+1} - x^*)/(x_k - x^*)$", "Last ratio $(x_{k+1} - x^*)/(x_k - x^*)$")} value={signedRatio === null ? '·' : sci(signedRatio, 3)} />
          <Readout label={tr("Iteraciones hasta $|e_k| < 10^{-10}$", "Iterations until $|e_k| < 10^{-10}$")} value={k10 >= 0 ? String(k10) : `${tr('más de', 'more than')} ${K}`} />
          <Readout label={tr("$|e_k|$ tras la última iteración", "$|e_k|$ after last iteration")} value={sci(errs[errs.length - 1], 2)} />
          <Callout tone={regime.tone}>
            <RichText text={regime.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={DOM} y={DOM} height={narrow ? 320 : 380} grid ticks={!narrow} xStep={0.5} yStep={0.5} ariaLabel={tr("Telaraña de la iteración de punto fijo", "Cobweb of fixed-point iteration")}>
            <Polygon
              points={[
                [XS - coneW, XS - coneW],
                [XS + coneW, XS + coneW],
                [XS + coneW, XS - coneW],
                [XS - coneW, XS + coneW],
              ]}
              fill="var(--ink-3)"
              fillOpacity={0.08}
              width={0}
            />
            <Segment from={[XS - coneW, XS + coneW]} to={[XS + coneW, XS - coneW]} color="var(--ink-3)" width={1} dashed />
            <Segment from={[DOM[0], DOM[0]]} to={[DOM[1], DOM[1]]} color="var(--ink-2)" width={1.5} />
            <FunctionGraph f={g} color="var(--viz-2)" width={2.5} />
            <CobwebPath pts={path} />
            <PointMark at={[XS, XS]} color="var(--ink)" r={4.5} hollow />
            <Draggable value={[x0, 0]} onChange={(p) => setX0(Math.min(DOM[1], Math.max(DOM[0], p[0])))} constrain={(p) => [p[0], 0]} color="var(--viz-1)" r={7} label="x_0" labelOffset={[8, 14]} name={tr("punto inicial x0", "initial point x0")} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 200 : 260}
            series={[{ name: '|xₖ − x*|', points: errPts, color: 'var(--viz-1)' }]}
            x={{ label: tr("iteración k", "iteration k"), domain: [0, K] }}
            y={{ label: '|xₖ − x*|', log: true, domain: [1e-16, 1e2] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$y = g(x)$', color: 'var(--viz-2)', kind: 'line' },
            { label: '$y = x$', color: 'var(--ink-2)', kind: 'line' },
            { label: tr("telaraña de los iterados", "cobweb of iterates"), color: 'var(--viz-1)', kind: 'line' },
            { label: tr("pendientes entre $-1$ y $1$", "slopes between $-1$ and $1$"), color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
