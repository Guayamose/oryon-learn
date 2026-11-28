import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, usePlot, rng, num, r2 } from '@/widgets/kit';

const REPLICAS = 400;
const HORIZON = 10;
const NOISE = 1.5;
const OVERFLOW_LIMIT = 1e6;
const Y_LIMIT = 5;
type Point = [number, number];
type Result = { euler: Point[]; tamed: Point[]; implicit: Point[]; overflows: number; eulerMeanSquare: number | null; tamedMeanSquare: number; implicitMeanSquare: number };

/** Resuelve y+h y³=r por bisección: la función es estrictamente creciente. */
function implicitStep(r: number, h: number): number {
  let lo = Math.min(r, 0), hi = Math.max(r, 0);
  for (let k = 0; k < 32; k++) {
    const mid = (lo + hi) / 2;
    if (mid + h * mid ** 3 < r) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

function simulate(n: number, seed: number): Result {
  const random = rng(262701 + seed), h = HORIZON / n;
  let overflows = 0, sumE = 0, sumT = 0, sumI = 0;
  let chosenScore = -1, chosen: { euler: Point[]; tamed: Point[]; implicit: Point[] } | null = null;
  for (let rep = 0; rep < REPLICAS; rep++) {
    let e = 0, t = 0, implicit = 0, censored = false, worst = 0;
    const pe: Point[] = [[0, 0]], pt: Point[] = [[0, 0]], pi: Point[] = [[0, 0]];
    for (let j = 1; j <= n; j++) {
      const shock = NOISE * Math.sqrt(h) * random.normal();
      if (!censored) {
        e += -(e ** 3) * h + shock;
        if (!Number.isFinite(e) || Math.abs(e) > OVERFLOW_LIMIT) { censored = true; overflows++; }
        else worst = Math.max(worst, Math.abs(e));
      }
      const drift = -(t ** 3);
      t += h * drift / (1 + h * Math.abs(drift)) + shock;
      implicit = implicitStep(implicit + shock, h);
      const time = j * h;
      pe.push([time, !censored && Math.abs(e) <= Y_LIMIT ? e : NaN]);
      pt.push([time, Math.abs(t) <= Y_LIMIT ? t : NaN]);
      pi.push([time, Math.abs(implicit) <= Y_LIMIT ? implicit : NaN]);
    }
    if (!censored) sumE += e * e;
    sumT += t * t; sumI += implicit * implicit;
    const score = censored ? OVERFLOW_LIMIT + worst : worst;
    if (score > chosenScore) { chosenScore = score; chosen = { euler: pe, tamed: pt, implicit: pi }; }
  }
  return { ...chosen!, overflows, eulerMeanSquare: overflows ? null : sumE / REPLICAS, tamedMeanSquare: sumT / REPLICAS, implicitMeanSquare: sumI / REPLICAS };
}

function Axis() {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(0))} x2={r2(sx(HORIZON))} y1={r2(sy(-Y_LIMIT))} y2={r2(sy(-Y_LIMIT))} stroke="var(--viz-axis)" />
    {[0, 5, 10].map((x, i) => <text key={x} x={r2(sx(x))} y={r2(sy(-5.6))} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{x}</text>)}
    <text x={r2(sx(0) + 3)} y={r2(sy(Y_LIMIT) + 10)}>5</text>
    <text x={r2(sx(0) + 3)} y={r2(sy(-Y_LIMIT) - 4)}>−5</text>
  </g>;
}

/** Compara Euler, Euler domado e implícito usando los mismos incrementos. */
export default function ExplosionTamed({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [steps, setSteps] = useState(40);
  const [seed, setSeed] = useState(1);
  const result = useMemo(() => simulate(steps, seed), [steps, seed]);
  return <Widget locale={locale} layout="bottom" hint={tr("Reduce los pasos y compara los tres esquemas.")}
    onReset={() => { setSteps(40); setSeed(1); }}
    controls={<><Slider label={tr("Pasos en [0, 10]")} value={steps} min={10} max={200} step={10} onChange={setSteps} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} /></>}
    readouts={<><Readout label={tr("Paso Δt")} value={num(HORIZON / steps, 3)} />
      <Readout label={tr("Euler: trayectorias interrumpidas")} value={`${result.overflows} / ${REPLICAS}`} emphasis />
      <Readout label={tr("Media final X², Euler")} value={result.eulerMeanSquare === null ? tr("No evaluable") : num(result.eulerMeanSquare, 3)} />
      <Readout label={tr("Media final X², domado")} value={num(result.tamedMeanSquare, 3)} />
      <Readout label={tr("Media final X², implícito")} value={num(result.implicitMeanSquare, 3)} /></>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>De {REPLICAS} {""}{tr("trayectorias simuladas se dibuja la de mayor amplitud de Euler; si hay una interrumpida se elige una de ellas. Los tres métodos usan sus mismos incrementos de ruido.")}{""}</p>
    <Legend items={[{ label: 'Euler', color: 'var(--viz-1)', kind: 'line' }, { label: tr("Domado"), color: 'var(--viz-2)', kind: 'line' }, { label: tr("Implícito"), color: 'var(--viz-3)', kind: 'line' }]} />
    <Plot x={[0, HORIZON]} y={[-6, Y_LIMIT]} height={240} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Una trayectoria comparada en tres esquemas")}>
      <Curve points={result.euler} color="var(--viz-1)" width={2} /><Curve points={result.tamed} color="var(--viz-2)" width={2} /><Curve points={result.implicit} color="var(--viz-3)" width={2} /><Axis />
    </Plot>
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo dX=−X³dt+1,5 dB, X₀=0. Euler usa X−hX³+1,5ΔB; el domado sustituye la deriva por −X³/(1+h|X³|). El implícito resuelve Y+hY³=X+1,5ΔB por bisección; la raíz es única. La inestabilidad mostrada pertenece al esquema, no significa que esta EDE explote.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Al superar |X|=10⁶ se interrumpe esa trayectoria de Euler y se cuenta: su segundo momento no se calcula. La gráfica omite puntos fuera de [−5,5], por lo que un tramo ausente puede estar fuera de escala. Las otras dos medias utilizan las")}{" "}{REPLICAS} {""}{tr("trayectorias; esta selección visual no representa una muestra típica.")}{""}</p>
  </Widget>;
}
