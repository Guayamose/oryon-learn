import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Button, Legend, Plot, Segment, PointMark, usePlot, rng, num, r2 } from '@/widgets/kit';

const MAX_LAG = 12;
const BURN = 200;
type Model = { p: number; q: number; ar: number[]; ma: number[] };
type Attempt = { n: number; correct: boolean };

/** Raíces inversas dentro del círculo unidad para que los modelos sean causales e invertibles. */
function hiddenModel(round: number): Model {
  const random = rng(261100 + round);
  const family = Math.floor(random.uniform() * 6);
  const root = () => (random.uniform() < 0.5 ? -1 : 1) * (0.3 + 0.4 * random.uniform());
  if (family === 0) return { p: 0, q: 0, ar: [], ma: [] };
  if (family === 1) return { p: 1, q: 0, ar: [root()], ma: [] };
  if (family === 2) { const a = root(), b = root(); return { p: 2, q: 0, ar: [a + b, -a * b], ma: [] }; }
  if (family === 3) return { p: 0, q: 1, ar: [], ma: [root()] };
  if (family === 4) { const a = root(), b = root(); return { p: 0, q: 2, ar: [], ma: [a + b, a * b] }; }
  const phi = root();
  // Evita la cancelación exacta, sin impedir que modelos cercanos resulten difíciles de distinguir.
  let theta = root();
  if (Math.abs(phi + theta) < 0.02) theta = -theta;
  return { p: 1, q: 1, ar: [phi], ma: [theta] };
}

/** Ecuación X_t = Σ φ_j X_{t−j} + ε_t + Σ θ_j ε_{t−j}; arranque nulo y quemado. */
function simulate(model: Model, n: number, round: number): number[] {
  const random = rng(26110000 + round);
  const x: number[] = [], e: number[] = [];
  for (let t = 0; t < n + BURN; t++) {
    e.push(random.normal());
    let value = e[t];
    model.ar.forEach((a, j) => { if (t > j) value += a * x[t - j - 1]; });
    model.ma.forEach((a, j) => { if (t > j) value += a * e[t - j - 1]; });
    x.push(value);
  }
  return x.slice(BURN);
}

/** Autocovarianzas centradas con divisor n en todos los retardos. */
function sampleAcf(x: number[], maxLag: number): number[] | null {
  const n = x.length;
  const mean = x.reduce((a, b) => a + b, 0) / n;
  const centered = x.map((v) => v - mean);
  const sumSquares = centered.reduce((sum, v) => sum + v * v, 0);
  if (!(sumSquares > 0)) return null;
  return Array.from({ length: maxLag + 1 }, (_, lag) => {
    let sum = 0;
    for (let t = lag; t < n; t++) sum += centered[t] * centered[t - lag];
    return sum / sumSquares;
  });
}

/** Recursión de Durbin-Levinson sobre la ACF: la reflexión de orden k es PACF(k). */
function samplePacf(acf: number[]): (number | null)[] {
  const pacf: (number | null)[] = [1];
  let previous: number[] = [];
  let error = 1;
  for (let k = 1; k < acf.length; k++) {
    if (!(error > 1e-12)) { pacf.push(null); continue; }
    let numerator = acf[k];
    for (let j = 1; j < k; j++) numerator -= previous[j - 1] * acf[k - j];
    const reflection = numerator / error;
    const next = previous.map((a, j) => a - reflection * previous[k - 2 - j]);
    next.push(reflection);
    previous = next;
    error *= 1 - reflection * reflection;
    pacf.push(reflection);
  }
  return pacf;
}

function Ticks() {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
    {[2, 4, 6, 8, 10, 12].map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(-1.12))} textAnchor="middle">{x}</text>)}
    {[-1, -0.5, 0, 0.5, 1].map((y) => <text key={y} x={r2(sx(-0.35))} y={r2(sy(y) + 4)} textAnchor="end">{num(y, y % 1 ? 1 : 0)}</text>)}
  </g>;
}

function Correlogram({ values, band, label, color, locale = 'es' }: { values: (number | null)[]; band: number; label: string; color: string; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  return <Plot x={[-1.8, 12.8]} y={[-1.22, 1.15]} equal={false} height={185} axes={false} ariaLabel={`${label}${en ? " sample, lags one through twelve" : " muestral, retardos uno a doce"}`}>
    <Segment from={[0, 0]} to={[12.5, 0]} color="var(--viz-axis)" width={1.2} />
    <Segment from={[0, r2(band)]} to={[12.5, r2(band)]} color="var(--ink-3)" width={1} dashed />
    <Segment from={[0, r2(-band)]} to={[12.5, r2(-band)]} color="var(--ink-3)" width={1} dashed />
    {values.slice(1).map((value, i) => value === null ? null : <g key={i}>
      <Segment from={[i + 1, 0]} to={[i + 1, r2(value)]} color={color} width={2} />
      <PointMark at={[i + 1, r2(value)]} color={color} r={3} />
    </g>)}
    <Ticks />
  </Plot>;
}

export default function AcfPacfSignatures({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [round, setRound] = useState(1);
  const [n, setN] = useState(200);
  const [p, setP] = useState(1);
  const [q, setQ] = useState(1);
  const [revealed, setRevealed] = useState(false);
  const [history, setHistory] = useState<Attempt[]>([]);
  const model = useMemo(() => hiddenModel(round), [round]);
  const sample = useMemo(() => simulate(model, n, round), [model, n, round]);
  const acf = useMemo(() => sampleAcf(sample, MAX_LAG), [sample]);
  const pacf = useMemo(() => acf ? samplePacf(acf) : null, [acf]);
  const band = 1.96 / Math.sqrt(n);
  const subset = history.filter((item) => item.n === n);
  const errors = subset.filter((item) => !item.correct).length;
  const answer = p === model.p && q === model.q;
  const reveal = () => { if (!revealed) { setHistory((old) => [...old, { n, correct: answer }]); setRevealed(true); } };
  const next = () => { setRound((old) => old + 1); setRevealed(false); };
  const coeffs = (values: number[]) => values.length ? values.map((v) => num(v, 3)).join(', ') : tr("ninguno");

  return <Widget locale={locale}
    hint={tr("Elige p y q a partir de las firmas; revela el modelo y prueba otra muestra. Cambia n antes de responder.")}
    onReset={() => { setRound(1); setN(200); setP(1); setQ(1); setRevealed(false); setHistory([]); }}
    controls={<>
      <Slider label={tr("Tamaño de la muestra n")} value={n} min={80} max={600} step={40} onChange={setN} disabled={revealed} />
      <Slider label={tr("Tu orden autorregresivo p")} value={p} min={0} max={2} step={1} onChange={setP} disabled={revealed} />
      <Slider label={tr("Tu orden de media móvil q")} value={q} min={0} max={2} step={1} onChange={setQ} disabled={revealed} />
      <Button onClick={reveal} disabled={revealed} variant="primary">{""}{tr("Revelar y registrar")}{""}</Button>
      <Button onClick={next} disabled={!revealed}>{""}{tr("Otra muestra")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Resultado")} value={revealed ? (answer ? tr("Acierto") : tr("No coincide")) : tr("Modelo oculto")} emphasis />
      <Readout label={tr("Órdenes verdaderos (p, q)")} value={revealed ? `(${model.p}, ${model.q})` : tr("Ocultos")} />
      <Readout label={`${en ? "Decisions recorded with n = " : "Decisiones registradas con n = "}${n}`} value={String(subset.length)} />
      <Readout label={tr("Fracción de errores con este n")} value={subset.length ? `${errors}/${subset.length} = ${num(errors / subset.length, 2)}` : tr("Sin decisiones")} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <Legend items={[
        { label: tr("ACF muestral"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("PACF muestral"), color: 'var(--viz-2)', kind: 'line' },
        { label: tr("Referencia ±1.96/√n"), color: 'var(--ink-3)', kind: 'dash' },
      ]} />
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("ACF muestral")}{""}</p>
      {acf && <Correlogram locale={locale} values={acf} band={band} label="ACF" color="var(--viz-1)" />}
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("PACF muestral")}{""}</p>
      {pacf && <Correlogram locale={locale} values={pacf} band={band} label="PACF" color="var(--viz-2)" />}
      {!acf && <p>{""}{tr("La muestra tiene varianza nula: ACF y PACF no están definidas.")}{""}</p>}
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Eje horizontal: retardo de 1 a 12. Las líneas discontinuas son una referencia aproximada para ruido blanco; no son bandas de confianza generales para un ARMA ni corrigen por mirar varios retardos.")}{"\n      "}</p>
      {revealed && <p style={{ margin: '0.6rem 0 0', color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Modelo generado: ARMA(")}{""}{model.p}, {model.q}{""}{tr("); coeficientes φ:")}{" "}{coeffs(model.ar)}{""}{tr("; coeficientes θ:")}{" "}{coeffs(model.ma)}{""}{tr(". La ecuación usa signo positivo: Xₜ = Σ φⱼXₜ₋ⱼ + εₜ + Σ θⱼεₜ₋ⱼ.")}{"\n      "}</p>}
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("En cada ronda se escoge de forma reproducible entre ruido blanco, AR(1), AR(2), MA(1), MA(2) y ARMA(1,1), con coeficientes variables y raíces inversas de módulo menor que uno. Las innovaciones son normales independientes; se descartan")}{" "}{BURN} {" "}{tr("pasos iniciales. Al cambiar n se conserva el comienzo de la misma realización.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("La ACF centra la muestra por su media y usa divisor n en todas las autocovarianzas. La PACF resulta de Durbin-Levinson aplicada a esa ACF. La frecuencia cuenta solo tus respuestas reveladas con el mismo n: depende de tus decisiones y no estima por sí sola una probabilidad universal de confusión. Una muestra puede sugerir cortes que no existen o esconder los que sí existen.")}{"\n      "}</p>
    </div>
  </Widget>;
}
