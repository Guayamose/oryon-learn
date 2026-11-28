import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Curve, Draggable, Histogram, Legend, LineChart, Plot, Readout, Select, Segment, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const STEPS = 240, REPS = 256, T = 3, DT = T / STEPS;
type Model = 'browniano' | 'ou' | 'gbm' | 'cir' | 'doble';
type Result = { paths: number[][]; projections: number };

function drift(model: Model, x: number, center: number): number {
  if (model === 'browniano') return center;
  if (model === 'ou') return center - x;
  if (model === 'gbm') return center * x;
  if (model === 'cir') return (0.25 + 0.5 * (center + 1)) - x;
  return x - x ** 3 + center;
}

function simulate(model: Model, center: number, sigma: number, seed: number): Result {
  const random = rng(262600 + seed), paths: number[][] = [];
  let projections = 0;
  for (let j = 0; j < REPS; j++) {
    const y = [1];
    for (let i = 0; i < STEPS; i++) {
      const x = y[i], z = random.normal();
      let next: number;
      if (model === 'browniano') next = x + center * DT + sigma * Math.sqrt(DT) * z;
      else if (model === 'ou') next = center + (x - center) * Math.exp(-DT) + sigma * Math.sqrt(-Math.expm1(-2 * DT) / 2) * z;
      else if (model === 'gbm') next = x * Math.exp((center - sigma * sigma / 2) * DT + sigma * Math.sqrt(DT) * z);
      else if (model === 'cir') {
        const raw = x + drift(model, x, center) * DT + sigma * Math.sqrt(Math.max(x, 0) * DT) * z;
        if (raw < 0) projections++;
        next = Math.max(0, raw);
      } else {
        const b = drift(model, x, center);
        next = x + b * DT / (1 + DT * Math.abs(b)) + sigma * Math.sqrt(DT) * z;
      }
      y.push(next);
    }
    paths.push(y);
  }
  return { paths, projections };
}

function TimeLabels({ min, max }: { min: number; max: number }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    {[0, 1, 2, 3].map(t => <text key={t} x={r2(sx(t))} y={r2(sy(min - 0.12 * (max - min)))} textAnchor={t === 0 ? 'start' : t === 3 ? 'end' : 'middle'}>{t}</text>)}
    <text x={r2(sx(-0.16))} y={r2(sy(max) + 3)} textAnchor="middle">{num(max, 1)}</text>
    <text x={r2(sx(-0.16))} y={r2(sy(min) + 3)} textAnchor="middle">{num(min, 1)}</text>
  </g>;
}

/** Compara modelos y distribuciones a una fecha de una simulación reproducible. */
export default function SdePhaseExplorer({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [model, setModel] = useState<Model>('ou');
  const [center, setCenter] = useState(0);
  const [sigma, setSigma] = useState(0.6);
  const [step, setStep] = useState(160);
  const [seed, setSeed] = useState(1);
  const result = useMemo(() => simulate(model, center, sigma, seed), [model, center, sigma, seed]);
  const shown = result.paths.slice(0, 8);
  const values = result.paths.map(p => p[step]);
  const avg = values.reduce((a, b) => a + b, 0) / REPS;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - avg) ** 2, 0) / REPS);
  const all = shown.flat(), low = Math.min(...all, 0), high = Math.max(...all, 1);
  const range = Math.max(1, high - low), t = step * DT;
  const xmin = model === 'cir' || model === 'gbm' ? 0 : -2, xmax = model === 'cir' || model === 'gbm' ? 3 : 2;
  const field: Vec2[] = Array.from({ length: 101 }, (_, i) => {
    const x = xmin + i * (xmax - xmin) / 100;
    return [x, drift(model, x, center)];
  });
  const description = model === 'browniano' ? 'dX = c dt + σ dB'
    : model === 'ou' ? 'dX = (c−X) dt + σ dB'
    : model === 'gbm' ? 'dX = cX dt + σX dB'
    : model === 'cir' ? 'dX = (θ−X) dt + σ√X dB, θ = 0,25+0,5(c+1)'
    : 'dX = (X−X³+c) dt + σ dB';
  return <Widget locale={locale} layout="bottom" hint={tr("Elige una dinámica, desplaza la fecha y observa qué formas puede tomar la distribución.")}
    onReset={() => { setModel('ou'); setCenter(0); setSigma(0.6); setStep(160); setSeed(1); }}
    controls={<>
      <Select label={tr("Modelo")} value={model} onChange={setModel} options={[
        { value: 'browniano', label: tr("Browniano con deriva") }, { value: 'ou', label: 'Ornstein-Uhlenbeck' },
        { value: 'gbm', label: tr("Browniano geométrico") }, { value: 'cir', label: tr("CIR aproximado") },
        { value: 'doble', label: tr("Doble pozo") },
      ]} />
      <Slider label={tr("Parámetro c")} value={center} min={-1} max={1} step={0.1} onChange={setCenter} format={v => num(v, 1)} />
      <Slider label={tr("Intensidad σ")} value={sigma} min={0.1} max={1.2} step={0.1} onChange={setSigma} format={v => num(v, 1)} />
      <Slider label={tr("Fecha, índice de malla")} value={step} min={0} max={STEPS} step={1} onChange={setStep} />
      <Slider label={tr("Semilla")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Fecha t")} value={num(t, 3)} />
      <Readout label={tr("Media muestral")} value={num(avg, 3)} />
      <Readout label={tr("Desviación muestral")} value={num(sd, 3)} />
      {model === 'cir' && <Readout label={tr("Proyecciones a cero en toda la simulación")} value={String(result.projections)} />}
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{description}{""}{tr("; X₀=1. Se generan")}{" "}{REPS} {""}{tr("trayectorias con semilla reproducible y")}{" "}{STEPS} {""}{tr("pasos hasta T=")}{""}{T}{""}{tr(". Se muestran ocho; arrastra la marca o usa el control de fecha para cambiar el histograma.")}{""}</p>
    <Legend items={[{ label: tr("Trayectorias mostradas"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Fecha del histograma"), color: 'var(--viz-3)', kind: 'dash' }]} />
    <Plot x={[-0.34, T + 0.06]} y={[low - 0.2 * range, high + 0.12 * range]} height={230} equal={false} axes={false} ticks={false} grid={false} ariaLabel={tr("Trayectorias simuladas y fecha seleccionada")}>
      <TimeLabels min={low} max={high} />
      {shown.map((p, j) => <Curve key={j} points={p.map((x, i): Vec2 => [i * DT, x])} color="var(--viz-1)" width={1.1} opacity={0.7} />)}
      <Segment from={[t, low]} to={[t, high]} color="var(--viz-3)" dashed />
      <Draggable value={[t, high]} onChange={([value]) => setStep(Math.max(0, Math.min(STEPS, Math.round(value / DT))))} color="var(--viz-3)" name={tr("Fecha del histograma")} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Distribución de las")}{" "}{REPS} {""}{tr("trayectorias en la fecha seleccionada; el valor en t=0 es determinista.")}{""}</p>
    <Histogram values={values} bins={20} height={200} x={{ label: tr("Estado X") }} name={tr("Muestra simulada")} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Campo de deriva b(x) para los parámetros actuales")}{""}</p>
    <LineChart series={[{ name: tr("Deriva b(x)"), points: field, color: 'var(--viz-2)' }]} height={190} hover={false} endDots={false} x={{ label: tr("Estado x"), domain: [xmin, xmax] }} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Browniano, OU y geométrico usan transiciones exactas en los nodos. CIR usa Euler con proyección a cero y el doble pozo usa Euler domesticado: ambos son aproximaciones con sesgo dependiente del paso. Las proyecciones no cuentan cruces reales de la frontera. La otra figura de CIR usa transiciones exactas en la malla.")}{""}</p>
  </Widget>;
}
