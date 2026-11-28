import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num, pct, type Vec2 } from '@/widgets/kit';

const HORIZON = 2;
const STEPS = 100;
const MAX_SAMPLES = 4000;
const LEVEL = 2.5;
const SHIFTS = Array.from({ length: 9 }, (_, i) => i * 0.5);
const BUDGETS = [125, 250, 500, 1000, 2000, 3000, 4000];
type Prefix = { sums: Float64Array; squares: Float64Array; hits: Uint32Array };
type Stats = { mean: number; se: number | null; relative: number | null; hits: number };

/** OU exacto en nodos y cociente de las densidades de transición, detenido al cruzar. */
function simulate(shift: number, seed: number): Prefix {
  const random = rng(seed), h = HORIZON / STEPS;
  const alpha = Math.exp(-h), variance = -Math.expm1(-2 * h) / 2;
  const root = Math.sqrt(variance), delta = shift * (1 - alpha), u = delta / root;
  const sums = new Float64Array(MAX_SAMPLES + 1);
  const squares = new Float64Array(MAX_SAMPLES + 1);
  const hits = new Uint32Array(MAX_SAMPLES + 1);
  for (let i = 1; i <= MAX_SAMPLES; i++) {
    let x = 0, logWeight = 0, hit = false;
    for (let step = 0; step < STEPS; step++) {
      const z = random.normal();
      x = alpha * x + delta + root * z;
      logWeight += -u * z - u * u / 2;
      if (x >= LEVEL) { hit = true; break; }
    }
    const contribution = hit ? Math.exp(logWeight) : 0;
    sums[i] = sums[i - 1] + contribution;
    squares[i] = squares[i - 1] + contribution * contribution;
    hits[i] = hits[i - 1] + Number(hit);
  }
  return { sums, squares, hits };
}

function stats(prefix: Prefix, count: number): Stats {
  const sum = prefix.sums[count], mean = sum / count, hits = prefix.hits[count];
  if (!hits) return { mean, se: null, relative: null, hits };
  const sampleVariance = Math.max(0, (prefix.squares[count] - sum * sum / count) / (count - 1));
  const se = Math.sqrt(sampleVariance / count);
  return { mean, se, relative: se / mean, hits };
}

function points(prefix: Prefix, count: number): Vec2[] {
  return BUDGETS.filter((n) => n <= count).map((n) => [n, stats(prefix, n).relative ?? NaN]);
}

/** Compara la incertidumbre de una primera llegada observada en una malla. */
export default function RareEventOU({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [shift, setShift] = useState(1.5);
  const [samples, setSamples] = useState(4000);
  const [seed, setSeed] = useState(1);
  const runs = useMemo(() => SHIFTS.map((theta, i) => simulate(theta, 262900 + seed * 100 + i)), [seed]);
  const direct = stats(runs[0], samples);
  const selectedIndex = Math.round(shift * 2);
  const selected = stats(runs[selectedIndex], samples);
  const byShift: Vec2[] = SHIFTS.map((theta, i) => [theta, stats(runs[i], samples).relative ?? NaN]);
  const show = (value: number | null, digits: number) => value === null ? tr("Sin cruces") : num(value, digits);
  return <Widget locale={locale} layout="bottom" hint={tr("Busca una deriva que reduzca el error estimado.")}
    onReset={() => { setShift(1.5); setSamples(4000); setSeed(1); }}
    controls={<><Slider label={tr("Deriva añadida θ")} value={shift} min={0} max={4} step={0.5} onChange={setShift} format={(x) => num(x, 1)} />
      <Slider label={tr("Trayectorias por propuesta")} value={samples} min={1000} max={4000} step={1000} onChange={setSamples} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} /></>}
    readouts={<><Readout label={tr("Directo: probabilidad")} value={show(direct.hits ? direct.mean : null, 6)} />
      <Readout label={tr("Directo: cruces en malla")} value={`${direct.hits} / ${samples}`} />
      <Readout label={tr("Importancia: probabilidad")} value={show(selected.hits ? selected.mean : null, 6)} emphasis />
      <Readout label={tr("Importancia: error estándar")} value={show(selected.se, 6)} />
      <Readout label={tr("Importancia: error relativo")} value={selected.relative === null ? tr("Sin cruces") : pct(selected.relative, 1)} />
      <Readout label={tr("Importancia: cruces en malla")} value={`${selected.hits} / ${samples}`} /></>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El error relativo estimado es el error estándar dividido por la estimación. Cada punto usa el prefijo indicado de una simulación; si no hubo cruces no se dibuja.")}{""}</p>
    <LineChart series={[
      { name: tr("Monte Carlo directo"), points: points(runs[0], samples), color: 'var(--viz-1)' },
      { name: tr("Muestreo por importancia"), points: points(runs[selectedIndex], samples), color: 'var(--viz-2)' },
    ]} x={{ label: tr("Trayectorias") }} y={{ label: tr("Error relativo") }} height={220} hover={false} />
    <p style={{ margin: '0.7rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("A igual presupuesto, compara las nueve derivas. La línea vertical señala la propuesta elegida.")}{""}</p>
    <LineChart series={[{ name: tr("Error relativo estimado"), points: byShift, color: 'var(--viz-2)' }]}
      x={{ label: tr("Deriva θ"), domain: [0, 4] }} y={{ label: tr("Error relativo") }} marker={shift} height={210} hover={false} />
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Objetivo: OU dX=−Xdt+dB, X₀=0; buscamos X≥2,5 antes de T=2. Bajo la propuesta se añade θ a la deriva. Las 100 transiciones gaussianas son exactas en los nodos y cada peso es el producto de las razones de transición objetivo/propuesta hasta el primer cruce observado.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La media ponderada estima sin sesgo la probabilidad de cruce en esos nodos. Las trayectorias sin cruce observado se detienen en T y aportan cero: podrían haber cruzado entre nodos. La probabilidad de primera llegada continua puede ser mayor. El error estándar mide solo variación de muestreo, no ese sesgo de monitorización.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Cada propuesta usa una muestra reproducible distinta. Pocos cruces o pesos muy desiguales pueden hacer poco fiable el error estándar; sin cruces no se informa como cero. El mínimo observado depende de la muestra y no garantiza una propuesta óptima.")}{""}</p>
  </Widget>;
}
