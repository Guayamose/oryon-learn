import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  PointMark,
  Curve,
  Draggable,
  Label,
  Slider,
  Toggle,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  ControlGroup,
  useNarrow,
  num,
  rng,
  type Vec2,
} from '@/widgets/kit';
import { jsRiskExact } from './lib';

/*
  Interactivo 2 de m05-l23: la paradoja de Stein en directo.
  Pregunta: ¿cómo puede un estimador que mezcla medias sin relación entre sí ganar a la media muestral?
  Se generan p medias verdaderas μᵢ = m + τ zᵢ y una observación Xᵢ = μᵢ + εᵢ, εᵢ ~ N(0, 1), de cada una. James-Stein
  contrae cada Xᵢ hacia el punto ν (arrastrable) por el factor común 1 − (p − 2)/‖X − ν‖². Arriba, una fila por
  componente (ordenadas por μᵢ): el anillo es la verdad, el punto la observación y la flecha lleva de Xᵢ a la estimación
  de James-Stein, aguamarina si se acerca a μᵢ y roja si se aleja. Abajo, el riesgo exacto de James-Stein en función de
  ‖μ − ν‖ frente al riesgo constante p de X, con las pérdidas de esta realización y la media en 1000 repeticiones.
  Con p ≥ 3 la curva de James-Stein queda siempre por debajo de p, aunque algunas componentes empeoren.
*/

const C_X = 'var(--viz-1)';
const C_JS = 'var(--viz-5)';
const C_PP = 'var(--viz-7)';
const C_GOOD = 'var(--viz-3)';
const C_BAD = 'var(--viz-8)';
const C_TRUE = 'var(--ink-2)';
const REPS = 1000;

interface Sample {
  mu: number[];
  x: number[];
}

function draw(p: number, m: number, tau: number, seedMu: number, seedNoise: number): Sample {
  const gm = rng(1000 + seedMu * 7919);
  const gn = rng(5000 + seedNoise * 104729);
  const mu: number[] = [];
  const x: number[] = [];
  for (let i = 0; i < 50; i++) {
    const z = gm.normal();
    const e = gn.normal();
    if (i < p) {
      mu.push(m + tau * z);
      x.push(m + tau * z + e);
    }
  }
  return { mu, x };
}

/** Para p < 3 la figura usa X como alternativa; para p ≥ 3 aplica James-Stein. */
function shrinkFactor(x: number[], nu: number, plus: boolean): number {
  const p = x.length;
  if (p < 3) return 1;
  let S = 0;
  for (const v of x) S += (v - nu) ** 2;
  const f = 1 - (p - 2) / S;
  return plus ? Math.max(0, f) : f;
}

export default function JamesSteinShrinkage({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [p, setP] = useState(10);
  const [tau, setTau] = useState(1);
  const [m, setM] = useState(0.8);
  const [nu, setNu] = useState(0);
  const [plus, setPlus] = useState(false);
  const [seedMu, setSeedMu] = useState(2);
  const [seedNoise, setSeedNoise] = useState(11);

  const S = useMemo(() => draw(p, m, tau, seedMu, seedNoise), [p, m, tau, seedMu, seedNoise]);
  const f = shrinkFactor(S.x, nu, plus);
  const est = S.x.map((v) => nu + f * (v - nu));
  const lossX = S.x.reduce((s, v, i) => s + (v - S.mu[i]) ** 2, 0);
  const lossJS = est.reduce((s, v, i) => s + (v - S.mu[i]) ** 2, 0);
  const worse = est.filter((v, i) => Math.abs(v - S.mu[i]) > Math.abs(S.x[i] - S.mu[i]) + 1e-12).length;
  const dist = Math.sqrt(S.mu.reduce((s, v) => s + (v - nu) ** 2, 0));

  // Monte Carlo con las mismas μ: riesgo de X, de James-Stein y frecuencia con la que gana
  const mc = useMemo(() => {
    const g = rng(424242 + p * 31);
    let sx = 0;
    let sj = 0;
    let wins = 0;
    const xs = new Array<number>(p);
    for (let r = 0; r < REPS; r++) {
      let lx = 0;
      for (let i = 0; i < p; i++) {
        xs[i] = S.mu[i] + g.normal();
        lx += (xs[i] - S.mu[i]) ** 2;
      }
      const fr = shrinkFactor(xs, nu, plus);
      let lj = 0;
      for (let i = 0; i < p; i++) lj += (nu + fr * (xs[i] - nu) - S.mu[i]) ** 2;
      sx += lx;
      sj += lj;
      if (lj < lx) wins++;
    }
    // rj: estimación del riesgo de James-Stein con variable de control. Como E‖X − μ‖² = p exactamente,
    // p + media(pérdida JS − pérdida X) es insesgado y mucho menos ruidoso que la media cruda de la pérdida de JS
    // (con ν lejos de las medias, la diferencia es diminuta y la media cruda podría quedar por encima de p).
    return { rx: sx / REPS, rj: p + (sj - sx) / REPS, win: wins / REPS };
  }, [S, nu, plus, p]);

  // curva de riesgo de la versión positive-part por Monte Carlo con números aleatorios comunes (solo depende de ‖μ − ν‖)
  const ppCurve = useMemo(() => {
    if (!plus || p < 3) return null;
    const N = 1500;
    const g = rng(77 + p);
    const z1 = new Float64Array(N);
    const w = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      z1[k] = g.normal();
      let s = 0;
      for (let i = 1; i < p; i++) s += g.normal() ** 2;
      w[k] = s;
    }
    return (r: number) => {
      let acc = 0;
      for (let k = 0; k < N; k++) {
        const x1 = r + z1[k];
        const n2 = x1 * x1 + w[k];
        const sf = Math.max(0, 1 - (p - 2) / n2);
        acc += sf * sf * n2 - 2 * sf * r * x1 + r * r;
      }
      return acc / N;
    };
  }, [plus, p]);

  const xmaxR = Math.max(3, 2.5 * Math.sqrt(p), dist * 1.15);
  const curvePts = useMemo(() => {
    const pts: Vec2[] = [];
    const pp: Vec2[] = [];
    for (let i = 0; i <= 120; i++) {
      const r = (xmaxR * i) / 120;
      pts.push([r, jsRiskExact(p, r * r)]);
      if (ppCurve && i % 3 === 0) pp.push([r, ppCurve(r)]);
    }
    return { pts, pp };
  }, [p, xmaxR, ppCurve]);

  // dominio horizontal estable: depende de los controles, no de la realización
  const lo = Math.min(m - 2 * tau - 2.2, nu - 0.5);
  const hi = Math.max(m + 2 * tau + 2.2, nu + 0.5);
  const order = S.mu.map((_, i) => i).sort((i, j) => S.mu[i] - S.mu[j]);
  const rowH = p + 1;
  const topH = narrow ? 250 : 290;
  const yTop = rowH + 0.9;

  const reset = () => {
    setP(10);
    setTau(1);
    setM(0.8);
    setNu(0);
    setPlus(false);
    setSeedMu(2);
    setSeedNoise(11);
  };

  const status =
    p < 3
      ? { tone: 'warn' as const, text: `Con $p = ${p}$ la figura muestra $X$ en lugar de aplicar James-Stein. Para $p = 2$ la fórmula ordinaria coincide con $X$; para $p = 1$ expandiría. En ambas dimensiones, $X$ es admisible.` }
      : lossJS > lossX
        ? { tone: 'warn' as const, text: `En esta realización James-Stein pierde (${num(lossJS, 2)} frente a ${num(lossX, 2)}). Con estas $\\mu$ gana en el ${num(mc.win * 100, 1)} % de las repeticiones y el riesgo estimado es ${num(mc.rj, 2)}; el riesgo teórico es menor que $p = ${p}$. La estimación puede fluctuar.` }
        : worse > 0
          ? { tone: 'info' as const, text: `James-Stein gana en el total aunque ${worse} de ${p} componentes empeoran (flechas rojas).` }
          : { tone: 'good' as const, text: 'James-Stein gana en el total y en esta realización ninguna componente empeora.' };
  const statusEn = p < 3
    ? `With $p = ${p}$ the figure shows $X$ instead of applying James–Stein. At $p = 2$ the ordinary formula equals $X$; at $p = 1$ it would expand. In both dimensions, $X$ is admissible.`
    : lossJS > lossX
      ? `In this realization James–Stein loses (${num(lossJS, 2)} versus ${num(lossX, 2)}). For these $\\mu$ it wins in ${num(mc.win * 100, 1)}% of repetitions and estimated risk is ${num(mc.rj, 2)}; theoretical risk is below $p = ${p}$. The estimate can fluctuate.`
      : worse > 0 ? `James–Stein wins overall although ${worse} of ${p} components worsen (red arrows).`
        : 'James–Stein wins overall and no component worsens in this realization.';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Drag the shrinkage target $\\nu$ or move it with the slider. Change $p$ and spread $\\tau$; request new noise several times and inspect the risk curve.' : 'Arrastra el punto de contracción $\\nu$ o muévelo con el deslizador. Cambia $p$ y la dispersión $\\tau$; pide ruido nuevo varias veces y mira la curva de riesgo.'}
      controls={
        <>
          <Slider label={en ? 'Dimension $p$' : 'Dimensión $p$'} value={p} min={1} max={50} step={1} onChange={(v) => setP(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? 'Spread of means $\\tau$' : 'Dispersión de las medias $\\tau$'} value={tau} min={0} max={3} step={0.05} onChange={setTau} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Center of means $m$' : 'Centro de las medias $m$'} value={m} min={-3} max={3} step={0.05} onChange={setM} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Shrinkage target $\\nu$' : 'Punto de contracción $\\nu$'} value={nu} min={-4} max={4} step={0.05} onChange={setNu} format={(v) => num(v, 2)} color={C_JS} />
          <Toggle label={en ? 'Positive-part version (p ≥ 3)' : 'Versión positive-part (p ≥ 3)'} checked={plus} onChange={setPlus} color={C_PP} />
          <ControlGroup title={en ? 'New realization' : 'Nueva realización'}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={() => setSeedNoise(seedNoise + 1)}>
                {en ? 'New noise' : 'Nuevo ruido'}
              </Button>
              <Button onClick={() => setSeedMu(seedMu + 1)}>{en ? 'New means' : 'Nuevas medias'}</Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={p < 3 ? (en ? 'Factor used to show X' : 'Factor usado para mostrar X') : (en ? 'Common shrinkage factor' : 'Factor de contracción común')} value={num(f, 3)} emphasis />
          <Readout label={en ? 'Loss of $X$, $\\|X - \\mu\\|^2$' : 'Pérdida de $X$, $\\|X - \\mu\\|^2$'} value={num(lossX, 2)} color={C_X} />
          {p >= 3 && <Readout label={en ? 'James–Stein loss' : 'Pérdida de James-Stein'} value={num(lossJS, 2)} color={C_JS} />}
          {p >= 3 && <Readout label={en ? 'Components that worsen' : 'Componentes que empeoran'} value={`${worse} ${en ? 'of' : 'de'} ${p}`} />}
          {p >= 3 && <Readout label={en ? 'JS risk (1000 reps)' : 'Riesgo de JS (1000 rep.)'} value={`${num(mc.rj, 2)} (p = ${p})`} color={plus ? C_PP : C_JS} />}
          {p >= 3 && <Readout label={en ? 'James–Stein wins in' : 'James-Stein gana en'} value={`${num(mc.win * 100, 1)} %`} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={en ? statusEn : status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
        <RichText text={en ? 'Each row is a component $i$, ordered by $\\mu_i$' : 'Cada fila es una componente $i$, ordenadas por $\\mu_i$'} />
      </div>
      <Plot x={[lo, hi]} y={[-0.4, yTop + 0.3]} equal={false} height={topH} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 4, bottom: 18 }} ariaLabel={p < 3 ? (en ? 'Observations and true means by component' : 'Observaciones y medias verdaderas por componente') : (en ? 'Observations, true means and James–Stein estimates by component' : 'Observaciones, medias verdaderas y estimaciones de James-Stein por componente')}>
        {Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, k) => Math.ceil(lo) + k).map((t) => (
          <g key={t}>
            <Segment from={[t, 0]} to={[t, rowH]} color="var(--viz-grid)" width={1} />
            <Label at={[t, -0.4]} text={num(t, 0)} offset={[0, 2]} size={11} color="var(--viz-text)" />
          </g>
        ))}
        <Segment from={[nu, 0]} to={[nu, yTop]} color={C_JS} width={1.5} dashed />
        {order.map((i, r) => {
          const y = r + 1;
          const better = Math.abs(est[i] - S.mu[i]) <= Math.abs(S.x[i] - S.mu[i]);
          return (
            <g key={i}>
              <Segment from={[S.mu[i], y]} to={[S.x[i], y]} color="var(--viz-grid)" width={1} />
              <PointMark at={[S.mu[i], y]} color={C_TRUE} r={p > 30 ? 3 : 4.5} hollow />
              <PointMark at={[S.x[i], y]} color={C_X} r={p > 30 ? 2.5 : 3.5} />
              {p >= 3 && <Arrow from={[S.x[i], y]} to={[est[i], y]} color={better ? C_GOOD : C_BAD} width={p > 30 ? 1.4 : 2} headSize={p > 30 ? 5 : 7} />}
            </g>
          );
        })}
        <Draggable value={[nu, yTop]} onChange={(q) => setNu(Math.max(-4, Math.min(4, Math.round(q[0] * 20) / 20)))} constrain={(q) => [q[0], yTop]} color={C_JS} r={7} label="\nu" labelOffset={[10, 4]} name={en ? 'shrinkage target ν' : 'punto de contracción ν'} />
      </Plot>
      <div style={{ marginTop: '0.2rem' }}>
        <Legend
          items={[
            { label: en ? 'true mean $\\mu_i$' : 'media verdadera $\\mu_i$', color: C_TRUE, kind: 'dot' },
            { label: en ? 'observation $X_i$' : 'observación $X_i$', color: C_X, kind: 'dot' },
            ...(p >= 3 ? [
              { label: en ? 'James–Stein approaches $\\mu_i$' : 'James-Stein se acerca a $\\mu_i$', color: C_GOOD, kind: 'arrow' as const },
              { label: en ? 'moves away' : 'se aleja', color: C_BAD, kind: 'arrow' as const },
            ] : []),
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.15rem 0.25rem' }}>
        <RichText text={en ? 'Total risk versus distance $\\|\\mu - \\nu\\|$ (with $\\sigma = 1$)' : 'Riesgo total en función de la distancia $\\|\\mu - \\nu\\|$ (con $\\sigma = 1$)'} />
      </div>
      <Plot
        x={[0, xmaxR]}
        y={[0, p * 1.12 + 0.5]}
        equal={false}
        height={narrow ? 170 : 200}
        grid
        margin={{ left: 34, bottom: 20, top: 6, right: 10 }}
        xLabel="‖μ − ν‖"
        yLabel={en ? 'risk' : 'riesgo'}
        ariaLabel={p < 3 ? (en ? 'Constant risk of X' : 'Riesgo constante de X') : (en ? 'Exact James–Stein risk versus constant risk of X' : 'Riesgo exacto de James-Stein frente al riesgo constante de X')}
      >
        <Segment from={[0, p]} to={[xmaxR, p]} color={C_X} width={2.25} />
        {p >= 3 && <Curve points={curvePts.pts} color={C_JS} width={2.5} />}
        {curvePts.pp.length > 1 && <Curve points={curvePts.pp} color={C_PP} width={2} dashed />}
        <Segment from={[dist, 0]} to={[dist, p * 1.12 + 0.5]} color="var(--ink-3)" width={1} dashed />
        <PointMark at={[dist, Math.min(lossX, p * 1.12 + 0.4)]} color={C_X} r={4} hollow />
        {p >= 3 && <PointMark at={[dist, Math.min(lossJS, p * 1.12 + 0.4)]} color={C_JS} r={4} hollow />}
        {p >= 3 && <PointMark at={[dist, mc.rj]} color={plus ? C_PP : C_JS} r={5} />}
      </Plot>
      <div style={{ marginTop: '0.2rem' }}>
        <Legend
          items={[
            { label: en ? 'risk of $X$: $p$' : 'riesgo de $X$: $p$', color: C_X, kind: 'line' },
            ...(p >= 3 ? [{ label: en ? 'exact James–Stein risk' : 'riesgo exacto de James-Stein', color: C_JS, kind: 'line' as const }] : []),
            ...(plus && p >= 3 ? [{ label: 'positive-part (Monte Carlo)', color: C_PP, kind: 'dash' as const }] : []),
            { label: p < 3 ? (en ? 'loss of X in this realization' : 'pérdida de X en esta realización') : (en ? 'losses in this realization (open) and risk estimated with 1000 (filled)' : 'pérdidas de esta realización (huecos) y riesgo estimado con 1000 (lleno)'), color: 'var(--ink-3)', kind: 'dot' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
