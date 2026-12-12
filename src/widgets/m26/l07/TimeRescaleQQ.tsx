import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Polygon, Readout, Segment, Slider, Toggle, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const INITIAL_SEED = 2607;
const TRAIN_TIME = 300;
const TEST_EVENTS = 200;
const TRUE_MU = 0.4;
const BETA = 1;

/**
 * Ogata: la intensidad justo tras el último candidato domina hasta el siguiente,
 * pues entre sucesos la excitación exponencial decrece. Cada llamada comienza
 * con historia vacía; el entrenamiento termina en un horizonte fijo y la
 * validación en un número fijo de sucesos.
 */
function simulate(mu: number, alpha: number, beta: number, random: ReturnType<typeof rng>, horizon: number | null, count: number | null): number[] {
  const times: number[] = [];
  let time = 0;
  let excitation = 0;
  while (count === null || times.length < count) {
    const bound = mu + excitation;
    const dt = -Math.log1p(-random.uniform()) / bound;
    time += dt;
    if (horizon !== null && time > horizon) break;
    excitation *= Math.exp(-beta * dt);
    if (random.uniform() * bound <= mu + excitation) {
      times.push(time);
      excitation += alpha;
    }
  }
  return times;
}

/**
 * Ajuste de máxima verosimilitud con beta fijado. Para r=alpha/mu se perfila
 * mu=N/(T+rK), K=Σ(1-exp(-beta(T-ti)))/beta. Una búsqueda de malla y
 * refinamiento numérico optimiza r en [0,100], restringiendo alpha/beta≤0.98.
 * La integral hasta T incluye el intervalo censurado tras el último evento.
 */
function fitHawkes(times: number[], horizon: number, beta: number): { mu: number; alpha: number } {
  if (!times.length) return { mu: 0, alpha: 0 };
  const history: number[] = [];
  let previous = 0;
  let h = 0;
  let integral = 0;
  times.forEach((time, i) => {
    h = (h + (i ? 1 : 0)) * Math.exp(-beta * (time - previous));
    history.push(h);
    integral += -Math.expm1(-beta * (horizon - time)) / beta;
    previous = time;
  });
  const alphaMax = 0.98 * beta;
  const denominator = times.length - alphaMax * integral;
  const maxRatio = Math.min(100, denominator > 0 ? alphaMax * horizon / denominator : 100);
  const score = (ratio: number) => {
    const mu = times.length / (horizon + ratio * integral);
    return times.length * Math.log(mu) + history.reduce((sum, value) => sum + Math.log1p(ratio * value), 0) - times.length;
  };
  const steps = 120;
  let best = 0;
  let bestScore = score(0);
  for (let i = 1; i <= steps; i++) {
    const value = score(maxRatio * i / steps);
    if (value > bestScore) { best = i; bestScore = value; }
  }
  let lo = maxRatio * Math.max(0, best - 1) / steps;
  let hi = maxRatio * Math.min(steps, best + 1) / steps;
  for (let i = 0; i < 45; i++) {
    const left = lo + (hi - lo) / 3;
    const right = hi - (hi - lo) / 3;
    if (score(left) < score(right)) lo = left;
    else hi = right;
  }
  const refined = (lo + hi) / 2;
  const ratio = score(refined) > bestScore ? refined : maxRatio * best / steps;
  const mu = times.length / (horizon + ratio * integral);
  return { mu, alpha: ratio * mu };
}

/** Integral de la intensidad en cada intervalo completo, usando historia vacía al inicio. */
function rescale(times: number[], mu: number, alpha: number, beta: number): number[] {
  const result: number[] = [];
  let previous = 0;
  let excitation = 0;
  for (const time of times) {
    const dt = time - previous;
    const decay = Math.exp(-beta * dt);
    result.push(mu * dt + excitation * (-Math.expm1(-beta * dt)) / beta);
    excitation = excitation * decay + alpha;
    previous = time;
  }
  return result;
}

function qq(values: number[]): Vec2[] {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.map((value, i) => [-Math.log1p(-(i + 0.5) / sorted.length), value]);
}

/** Compara residuos de dos ajustes y la referencia generadora sobre datos de validación separados. */
export default function TimeRescaleQQ({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [branchingPercent, setBranchingPercent] = useState(75);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [showTruth, setShowTruth] = useState(true);
  const [showBand, setShowBand] = useState(true);
  const alpha = BETA * branchingPercent / 100;
  const data = useMemo(() => {
    const random = rng(seed);
    const training = simulate(TRUE_MU, alpha, BETA, random, TRAIN_TIME, null);
    const validation = simulate(TRUE_MU, alpha, BETA, random, null, TEST_EVENTS);
    const poissonRate = training.length / TRAIN_TIME;
    const fitted = fitHawkes(training, TRAIN_TIME, BETA);
    return {
      trainingCount: training.length,
      poissonRate,
      fitted,
      poisson: qq(rescale(validation, poissonRate, 0, BETA)),
      hawkes: qq(rescale(validation, fitted.mu, fitted.alpha, BETA)),
      truth: qq(rescale(validation, TRUE_MU, alpha, BETA)),
    };
  }, [alpha, seed]);
  const curves = showTruth ? [data.poisson, data.hawkes, data.truth] : [data.poisson, data.hawkes];
  // DKW simultánea: con n intervalos iid Exp(1), sup|F_n-F| ≤ eps con
  // probabilidad al menos 0.95. Al invertirla se obtiene la banda del QQ.
  // Cuando p+eps≥1 el extremo superior es infinito y no se dibuja techo.
  const eps = Math.sqrt(Math.log(2 / 0.05) / (2 * TEST_EVENTS));
  const lower: Vec2[] = [];
  const upper: Vec2[] = [];
  for (let i = 0; i < TEST_EVENTS; i++) {
    const p = (i + 0.5) / TEST_EVENTS;
    // El salto empírico va de i/n a (i+1)/n; el punto medio solo ubica el QQ.
    const pLower = Math.max(0, i / TEST_EVENTS - eps);
    const pUpper = (i + 1) / TEST_EVENTS + eps;
    if (pUpper >= 1) break;
    const x = -Math.log1p(-p);
    lower.push([x, -Math.log1p(-pLower)]);
    upper.push([x, -Math.log1p(-pUpper)]);
  }
  const xMaximum = data.poisson[data.poisson.length - 1][0] * 1.05;
  const yMaximum = Math.max(xMaximum, ...curves.flatMap((points) => points.map((point) => point[1])), ...(showBand ? upper.map((point) => point[1]) : [])) * 1.05;

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Aumenta la autoexcitación y genera otra muestra. Compara los ajustes con la diagonal y con el modelo que generó los datos.")}
      onReset={() => { setBranchingPercent(75); setSeed(INITIAL_SEED); setShowTruth(true); setShowBand(true); }}
      controls={
        <>
          <Slider label={tr("Razón de ramificación verdadera")} value={branchingPercent} min={0} max={85} step={5} onChange={setBranchingPercent} format={(v) => num(v / 100, 2)} />
          <Toggle label={tr("Mostrar referencia generadora")} checked={showTruth} onChange={setShowTruth} />
          <Toggle label={tr("Mostrar banda de referencia")} checked={showBand} onChange={setShowBand} />
          <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevos datos")}{""}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Sucesos de entrenamiento")} value={String(data.trainingCount)} />
          <Readout label={tr("Tasa Poisson ajustada")} value={num(data.poissonRate, 3)} />
          <Readout label={tr("Hawkes ajustado: μ")} value={num(data.fitted.mu, 3)} />
          <Readout label={tr("Hawkes ajustado: α")} value={num(data.fitted.alpha, 3)} />
          <Readout label={tr("Validación")} value={`${TEST_EVENTS}${en ? " events" : " sucesos"}`} />
          <Readout label={tr("Semilla")} value={String(seed)} />
        </>
      }
    >
      <Plot x={[-0.04 * xMaximum, xMaximum]} y={[-0.04 * yMaximum, yMaximum]} equal={false} height={270} margin={{ left: 42, right: 18, top: 12, bottom: 28 }} grid="major" xStep={1} ariaLabel={tr("Cuantiles exponenciales teóricos frente a residuos reescalados de Poisson y Hawkes")}>
        {showBand && <Polygon points={[...lower, ...upper.slice().reverse()]} fill="var(--viz-3)" fillOpacity={0.13} width={0} />}
        <Segment from={[0, 0]} to={[xMaximum, xMaximum]} color="var(--ink-2)" width={1.5} dashed />
        <Curve points={data.poisson} color="var(--viz-8)" width={2.5} />
        {data.poisson.filter((_, i) => i % 12 === 0).map((point, i) => <PointMark key={i} at={point} color="var(--viz-8)" r={3.5} hollow />)}
        <Curve points={data.hawkes} color="var(--viz-1)" width={2.5} />
        {showTruth && <Curve points={data.truth} color="var(--viz-3)" width={2} dashed />}
      </Plot>
      <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Horizontal: cuantiles de Exp(1). Vertical: cuantiles de los intervalos reescalados.")}{""}</div>
      <div style={{display:'flex',alignItems:'center',gap:6,fontSize:'var(--text-sm)'}}><svg width="32" height="14" aria-hidden="true"><line x1="1" y1="7" x2="31" y2="7" stroke="var(--viz-8)" strokeWidth="2"/><circle cx="16" cy="7" r="4" fill="var(--viz-surface)" stroke="var(--viz-8)" strokeWidth="2"/></svg>{en ? 'Fitted Poisson (hollow markers)' : 'Poisson ajustado (marcadores huecos)'}</div>
      <Legend items={[
        { label: tr("Hawkes ajustado"), color: 'var(--viz-1)', kind: 'line' },
        ...(showTruth ? [{ label: tr("Hawkes generador"), color: 'var(--viz-3)', kind: 'dash' as const }] : []),
        ...(showBand ? [{ label: tr("Banda DKW 95 % para referencia conocida"), color: 'var(--viz-3)', kind: 'area' as const }] : []),
        { label: tr("Igualdad de cuantiles"), color: 'var(--ink-2)', kind: 'dash' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.5rem 0' }}>
        {"\n        "}{tr("La trayectoria de entrenamiento dura")}{" "}{TRAIN_TIME} {" "}{tr("unidades y empieza con historia vacía. La validación es otra trayectoria, también sin historia inicial, detenida tras")}{" "}{TEST_EVENTS} {" "}{tr("sucesos completos. Se calcula cada intervalo compensado con la historia observada en esa trayectoria; no se usa un intervalo final censurado.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem 0.5rem 0' }}>
        {"\n        "}{tr("El Poisson ajusta una tasa constante. El Hawkes ajusta numéricamente μ y α con β = 1 fijado, α/β ≤ 0.98 y α/μ ≤ 100; la referencia usa los valores verdaderos μ = 0.4 y α/β elegido. La banda simultánea DKW tiene cobertura de al menos 95 % para 200 intervalos independientes Exp(1) con modelo conocido. En la cola derecha su límite superior es infinito y no se dibuja. No incorpora la incertidumbre de los parámetros estimados, por lo que no calibra un contraste para las curvas ajustadas. Incluso la referencia puede salir de la banda; el QQ solo examina marginales, no independencia temporal.")}{"\n      "}</p>
    </Widget>
  );
}
