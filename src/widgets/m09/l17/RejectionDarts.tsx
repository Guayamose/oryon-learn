import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Polygon, Curve, PointMark, FunctionGraph, Select, Slider, Button, Readout, Callout, RichText, Legend, ControlGroup, useAnimationFrame, useNarrow, rng, num, pct } from '@/widgets/kit';
import { betaDensity, lgamma } from './lib';
import { Dots } from './PlotText';

const B25 = betaDensity(2, 5);
const B210 = betaDensity(2, 10);
const B93 = betaDensity(9, 3);
const B153 = betaDensity(1.5, 3);

/*
  Interactivo 3 de m09-l17: dardos de rechazo.
  Pregunta: ¿cuántas propuestas cuesta cada muestra y qué pasa si la envolvente no cubre?
  Panel 1: se propone X ~ g y se lanza el dardo (X, U·M·g(X)); se acepta si cae bajo f. La tasa teórica es 1/M si
  M ≥ M* = sup f/g; si M < M*, las aceptadas siguen min(f, Mg) normalizada (no f) y la tasa es ∫min(f, Mg)/M.
  M* se calcula en una rejilla de 4000 puntos. Panel 2: aceptación al muestrear la bola unidad de ℝ^d desde el cubo
  [−1, 1]^d, exacta (V_d/2^d con V_d = π^{d/2}/Γ(d/2 + 1)) y estimada con 20 000 puntos de rng(semilla).
*/

type T = 'beta25' | 'bimodal';
type G = 'unif' | 'beta';
const TARGETS: Record<T, { label: string; f: (x: number) => number }> = {
  beta25: { label: 'Beta(2, 5)', f: B25 },
  bimodal: { label: 'Bimodal (mezcla de betas)', f: (x) => 0.5 * B210(x) + 0.5 * B93(x) },
};
const PROPS: Record<G, { label: string; g: (x: number) => number; sample: (U: () => number) => number }> = {
  unif: { label: 'Uniforme en [0, 1]', g: () => 1, sample: (U) => U() },
  // Beta(1.5, 3) por rechazo exacto desde la uniforme (solo para generar las propuestas del dibujo)
  beta: {
    label: 'Beta(1.5, 3)',
    g: B153,
    sample: (U) => {
      const top = B153(1 / 5) * 1.001; // moda de Beta(1.5, 3) en x = 0.5/2.5
      for (;;) {
        const x = U();
        if (U() * top <= B153(x)) return x;
      }
    },
  },
};
const GRID = 4000;
const HB = 20;

const logVd = (d: number) => (d / 2) * Math.log(Math.PI) - lgamma(d / 2 + 1);

export default function RejectionDarts({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [tk, setTk] = useState<T>('beta25');
  const [gk, setGk] = useState<G>('unif');
  const [c, setC] = useState(1);
  const [count, setCount] = useState(1500);
  const [running, setRunning] = useState(false);
  const [dim, setDim] = useState(5);

  const f = TARGETS[tk].f;
  const g = PROPS[gk].g;

  const { Mstar, cover } = useMemo(() => {
    let m = 0;
    for (let i = 1; i < GRID; i++) {
      const x = i / GRID;
      const gx = g(x);
      if (gx > 0) m = Math.max(m, f(x) / gx);
    }
    return { Mstar: m, cover: (M: number) => {
      let s = 0;
      for (let i = 0; i < GRID; i++) {
        const x = (i + 0.5) / GRID;
        s += Math.min(f(x), M * g(x));
      }
      return s / GRID;
    } };
  }, [f, g]);
  const M = c * Mstar;
  const acceptTheory = useMemo(() => cover(M) / M, [cover, M]);

  const darts = useMemo(() => {
    const R = rng(11);
    const out: { x: number; y: number; acc: boolean }[] = [];
    for (let i = 0; i < count; i++) {
      const x = PROPS[gk].sample(R.uniform);
      const y = R.uniform() * M * g(x);
      out.push({ x, y, acc: y <= f(x) });
    }
    return out;
  }, [count, gk, M, f, g]);

  useAnimationFrame(() => {
    setCount((k) => {
      const next = k + Math.max(2, Math.round(k * 0.025));
      if (next >= 30000) {
        setRunning(false);
        return 30000;
      }
      return next;
    });
  }, running);

  const accepted = darts.filter((d) => d.acc);
  const rate = darts.length ? accepted.length / darts.length : 0;
  const hist = useMemo(() => {
    const h = new Array(HB).fill(0);
    for (const d of accepted) h[Math.min(HB - 1, Math.floor(d.x * HB))]++;
    return h.map((k) => (accepted.length ? (k * HB) / accepted.length : 0));
  }, [accepted]);

  const fmax = useMemo(() => {
    let m = 0;
    for (let i = 1; i < 400; i++) m = Math.max(m, f(i / 400), Math.min(M * g(i / 400), 12));
    return m;
  }, [f, g, M]);
  const ytop = fmax * 1.08;

  // regiones donde la envolvente no cubre
  const uncovered = useMemo(() => {
    if (c >= 1) return [] as [number, number][][];
    const polys: [number, number][][] = [];
    let cur: [number, number][] = [];
    for (let i = 0; i <= 400; i++) {
      const x = i / 400;
      const fx = f(x);
      const mg = M * g(x);
      if (fx > mg) cur.push([x, fx]);
      else if (cur.length) {
        polys.push(cur);
        cur = [];
      }
    }
    if (cur.length) polys.push(cur);
    return polys.map((pts) => [...pts, ...pts.slice().reverse().map(([x]) => [x, Math.min(M * g(x), 1e9)] as [number, number])]);
  }, [f, g, M, c]);

  // panel 2: bola en el cubo
  const ball = useMemo(() => {
    const R = rng(5 + dim);
    const N = 20000;
    let inside = 0;
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = 0; j < dim && s <= 1; j++) {
        const z = 2 * R.uniform() - 1;
        s += z * z;
      }
      if (s <= 1) inside++;
    }
    return { N, inside, exact: Math.exp(logVd(dim) - dim * Math.LN2) };
  }, [dim]);
  const curve = Array.from({ length: 20 }, (_, i) => [i + 1, (logVd(i + 1) - (i + 1) * Math.LN2) / Math.LN10] as [number, number]);

  const show = darts.slice(-700);
  const reset = () => {
    setTk('beta25');
    setGk('unif');
    setC(1);
    setCount(1500);
    setRunning(false);
    setDim(5);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Lanza dardos y compara la tasa de aceptación con $1/M$. Baja $M$ por debajo de $M^*$ y mira qué le pasa al histograma; después, sube la dimensión del panel inferior.", "Throw darts and compare the acceptance rate to $1/M$. Lower $M$ below $M^*$ and see what happens to the histogram; then increase the dimension in the lower panel.")}
      controls={
        <>
          <Select label={tr("Objetivo $f$", "Target $f$")} value={tk} options={(Object.keys(TARGETS) as T[]).map((k) => ({ value: k, label: locale === 'en' && k === 'bimodal' ? 'Bimodal (beta mixture)' : TARGETS[k].label }))} onChange={(v) => { setTk(v); setCount(1500); }} />
          <Select label={tr("Propuesta $g$", "Proposal $g$")} value={gk} options={(Object.keys(PROPS) as G[]).map((k) => ({ value: k, label: locale === 'en' && k === 'unif' ? 'Uniform on [0, 1]' : PROPS[k].label }))} onChange={(v) => { setGk(v); setCount(1500); }} />
          <Slider label="$M / M^*$" value={c} min={0.5} max={3} step={0.05} onChange={(v) => { setC(v); }} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setRunning((r) => !r)}>{running ? tr("Parar", "Stop") : tr("Lanzar dardos", "Throw darts")}</Button>
            <Button onClick={() => setCount((k) => Math.min(30000, k + 2000))}>+2000</Button>
          </div>
          <ControlGroup title={tr("Panel inferior: bola desde el cubo", "Lower panel: ball from cube")}>
            <Slider label={tr("Dimensión $d$", "Dimension $d$")} value={dim} min={1} max={20} step={1} onChange={(v) => setDim(Math.round(v))} format={(v) => String(Math.round(v))} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$M^* = \sup_x f(x)/g(x)$" value={num(Mstar, 3)} />
          <Readout label="$M$" value={num(M, 3)} />
          <Readout label={c >= 1 ? tr("Aceptación teórica $1/M$", "Theoretical acceptance $1/M$") : tr("Aceptación teórica $\\int \\min(f, Mg)/M$", "Theoretical acceptance $\\int \\min(f, Mg)/M$")} value={pct(acceptTheory, 1)} />
          <Readout label={`${tr('Aceptación observada', 'Observed acceptance')} (${accepted.length} ${tr('de', 'of')} ${darts.length})`} value={pct(rate, 1)} emphasis />
          <Readout label={`${tr('Bola en', 'Ball in')} $[-1, 1]^{${dim}}$: ${tr('aceptación exacta', 'exact acceptance')}`} value={ball.exact < 1e-3 ? ball.exact.toExponential(2).replace('-', '−') : num(ball.exact, 4)} />
          <Readout label={tr("Propuestas por muestra, $2^d/V_d$", "Proposals per sample, $2^d/V_d$")} value={num(1 / ball.exact, 1 / ball.exact < 100 ? 2 : 0)} />
          <Readout label={tr("Observado con 20 000 puntos", "Observed with 20,000 points")} value={`${ball.inside} ${tr('dentro', 'inside')}`} />
          {c < 1 && (
            <Callout tone="warn">
              <RichText text={tr("La envolvente no cubre a $f$ (zona roja): ahí se acepta todo lo que se propone, pero se propone demasiado poco. Las muestras siguen $\\min(f, Mg)$ normalizada, no $f$, y nada avisa del error.", "The envelope does not cover $f$ (red area): all proposals there are accepted, but too few are proposed. Samples follow normalized $\\min(f, Mg)$, not $f$, and nothing warns of the error.")} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-0.07, 1.01]} y={[0, ytop]} equal={false} height={narrow ? 210 : 260} grid ticks={!narrow} xStep={0.2} ariaLabel={tr("Densidad objetivo, envolvente y dardos", "Target density, envelope and darts")}>
        {uncovered.map((pts, i) => (
          <Polygon key={i} points={pts} fill="var(--viz-8)" fillOpacity={0.3} width={0} />
        ))}
        {hist.map((h, i) => (h > 0 ? <Polygon key={`h${i}`} points={[[i / HB + 0.003, 0], [(i + 1) / HB - 0.003, 0], [(i + 1) / HB - 0.003, Math.min(h, ytop)], [i / HB + 0.003, Math.min(h, ytop)]]} fill="var(--viz-1)" fillOpacity={0.18} width={0} /> : null))}
        <Dots pts={show.map((d) => ({ x: d.x, y: Math.min(d.y, ytop), color: d.acc ? 'var(--viz-3)' : 'var(--viz-8)' }))} r={narrow ? 1.6 : 2} />
        <FunctionGraph f={(x) => Math.min(M * g(x), ytop * 1.2)} domain={[0.0005, 0.9995]} color="var(--ink-2)" width={2} dashed />
        <FunctionGraph f={f} domain={[0.0005, 0.9995]} color="var(--viz-2)" width={2.5} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("objetivo $f$", "target $f$"), color: 'var(--viz-2)', kind: 'line' },
            { label: tr("envolvente $M g$", "envelope $M g$"), color: 'var(--ink-2)', kind: 'dash' },
            { label: tr("dardo aceptado", "accepted dart"), color: 'var(--viz-3)', kind: 'dot' },
            { label: tr("dardo rechazado", "rejected dart"), color: 'var(--viz-8)', kind: 'dot' },
            { label: tr("histograma de las aceptadas", "histogram of accepted darts"), color: 'var(--viz-1)', kind: 'area' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.15rem 0.25rem' }}>
        <RichText text={tr("Propuestas por muestra aceptada, $2^d/V_d$, en escala $\\log_{10}$, según la dimensión $d$", "Proposals per accepted sample, $2^d/V_d$, on a $\\log_{10}$ scale versus dimension $d$")} />
      </div>
      <Plot x={[-0.6, 20.6]} y={[-0.4, 8.2]} equal={false} height={narrow ? 150 : 170} grid ticks xStep={2} yStep={2} ariaLabel={tr("Propuestas por muestra al muestrear la bola desde el cubo, frente a la dimensión", "Proposals per sample when sampling the ball from the cube, versus dimension")}>
        <Curve points={curve.map(([d, y]) => [d, -y] as [number, number])} color="var(--ink-3)" width={1.25} />
        {curve.map(([d, y]) => (
          <PointMark key={d} at={[d, -y]} r={d === dim ? 6 : 3} color={d === dim ? 'var(--viz-5)' : 'var(--ink-2)'} />
        ))}
        {ball.inside > 0 && <PointMark at={[dim, Math.log10(ball.N / ball.inside)]} r={4} color="var(--viz-1)" hollow />}
        <Segment from={[0.5, Math.log10(20000)]} to={[20.5, Math.log10(20000)]} color="var(--viz-8)" width={1} dashed opacity={0.7} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("exacto $2^d/V_d$", "exact $2^d/V_d$"), color: 'var(--ink-2)', kind: 'dot' },
            { label: tr("estimado con 20 000 puntos", "estimated with 20,000 points"), color: 'var(--viz-1)', kind: 'dot' },
            { label: tr("límite de 20 000 puntos: por encima, casi nunca se acepta ninguno", "20,000 point limit: above it, almost none are accepted"), color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
