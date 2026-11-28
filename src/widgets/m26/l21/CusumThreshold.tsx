import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Draggable, Legend, Plot, PointMark, Readout, Segment, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const SAMPLE_LENGTH = 180;
const REPS = 220;
const HORIZON = 5000;
const INITIAL_SEED = 2621;
const THRESHOLDS = Array.from({ length: 9 }, (_, i) => 1 + i * 0.5);

type CurvePoint = { h: number; arlRestricted: number; nullCensored: number; delayRestricted: number | null; eligible: number; early: number; changedCensored: number };
type NoiseSet = { paths: Float64Array; nullHits: number[][] };

/** Tiempo del primer cruce de cada umbral por una misma trayectoria CUSUM. */
export function firstHits(noise: Float64Array, offset: number, tau: number | null): number[] {
  const hits = Array(THRESHOLDS.length).fill(0);
  let statistic = 0, next = 0;
  for (let t = 1; t <= HORIZON && next < THRESHOLDS.length; t++) {
    const value = noise[offset + t - 1] + (tau !== null && t >= tau ? 1 : 0);
    statistic = Math.max(0, statistic + value - 0.5);
    while (next < THRESHOLDS.length && statistic >= THRESHOLDS[next]) hits[next++] = t;
  }
  return hits;
}

/** Sortea las innovaciones una sola vez y conserva primeras alarmas bajo la nula. */
export function generateNoise(seed: number): NoiseSet {
  const random = rng(seed + 10000), paths = new Float64Array(REPS * HORIZON);
  for (let i = 0; i < paths.length; i++) paths[i] = random.normal();
  const nullHits = Array.from({ length: REPS }, (_, i) => firstHits(paths, i * HORIZON, null));
  return { paths, nullHits };
}

export function metrics(noise: NoiseSet, tau: number): CurvePoint[] {
  const changedHits = Array.from({ length: REPS }, (_, i) => firstHits(noise.paths, i * HORIZON, tau));
  return THRESHOLDS.map((h, i) => {
    let nullSum = 0, nullCensored = 0, delaySum = 0, eligible = 0, early = 0, changedCensored = 0;
    for (let j = 0; j < REPS; j++) {
      const n = noise.nullHits[j][i], a = changedHits[j][i];
      nullSum += n || HORIZON;
      if (!n) nullCensored++;
      if (a && a < tau) { early++; continue; }
      eligible++;
      if (!a) changedCensored++;
      delaySum += (a || HORIZON) - tau + 1;
    }
    return { h, arlRestricted: nullSum / REPS, nullCensored, delayRestricted: eligible ? delaySum / eligible : null, eligible, early, changedCensored };
  });
}

function example(seed: number, tau: number, h: number) {
  const random = rng(seed), values: number[] = [], statistic: number[] = [];
  let g = 0, first = 0;
  for (let t = 1; t <= SAMPLE_LENGTH; t++) {
    const x = random.normal() + (t >= tau ? 1 : 0);
    g = Math.max(0, g + x - 0.5);
    if (!first && g >= h) first = t;
    values.push(x); statistic.push(g);
  }
  return { values, statistic, first };
}

function Axes({ low, high, bottom, horizontal }: { low: number; high: number; bottom: number; horizontal: number[] }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[low, 0, high].filter((v, i, a) => a.indexOf(v) === i).map((v) => <text key={v} x={r2(sx(-2))} y={r2(sy(v) + 3)} textAnchor="end">{num(v, 1)}</text>)}
    {horizontal.map((v) => <text key={v} x={r2(sx(v))} y={r2(sy(bottom))} textAnchor="middle">{v}</text>)}
  </g>;
}

function TradeLabels({ maxX, maxY }: { maxX: number; maxY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[0, maxX / 2, maxX].map((value, i) => <text key={`x${i}`} x={r2(sx(value))} y={r2(sy(-0.12 * maxY))} textAnchor="middle">{num(value, 0)}</text>)}
    {[0, maxY / 2, maxY].map((value, i) => <text key={`y${i}`} x={r2(sx(-0.025 * maxX))} y={r2(sy(value) + 3)} textAnchor="end">{num(value, 1)}</text>)}
  </g>;
}

/** Un CUSUM unilateral y el compromiso medido con tiempos de primera alarma. */
export default function CusumThreshold({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [threshold, setThreshold] = useState(2.5);
  const [tau, setTau] = useState(70);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const noise = useMemo(() => generateNoise(seed), [seed]);
  const results = useMemo(() => metrics(noise, tau), [noise, tau]);
  const selected = results[Math.round((threshold - 1) / 0.5)];
  const sample = useMemo(() => example(seed, tau, threshold), [seed, tau, threshold]);
  const observedExtent = Math.max(2, ...sample.values.map(Math.abs)) * 1.1;
  const statMax = Math.max(threshold, ...sample.statistic) * 1.1 + 0.1;
  const points = (values: number[]): Vec2[] => values.map((v, i) => [i + 1, v]);
  const tradeoff = results.filter((result) => result.delayRestricted !== null);
  const maxX = Math.max(1, ...tradeoff.map((result) => result.arlRestricted));
  const maxY = Math.max(1, ...tradeoff.map((result) => result.delayRestricted!));
  const alert = !sample.first ? tr("Sin alarma en la muestra") : sample.first < tau ? `${en ? "Early alarm at" : "Alarma previa en"} t=${sample.first}` : `${en ? "Alarm at" : "Alarma en"} t=${sample.first}, ${en ? "delay" : "retardo"} ${sample.first - tau + 1}`;
  return <Widget locale={locale} layout="bottom" hint={tr("Arrastra el cambio en la primera gráfica y mueve el umbral para comparar alarmas tempranas y retardos.")}
    onReset={() => { setThreshold(2.5); setTau(70); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label={tr("Umbral h")} value={threshold} min={1} max={5} step={0.5} onChange={setThreshold} />
      <Slider label={tr("Primer dato tras el cambio τ")} value={tau} min={10} max={150} step={1} onChange={setTau} />
      <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Primera alarma del ejemplo")} value={alert} />
      <Readout label={tr("Tiempo medio nulo restringido")} value={num(selected.arlRestricted, 1)} />
      <Readout label={tr("Nulos sin alarma al horizonte")} value={`${selected.nullCensored} / ${REPS}`} />
      <Readout label={tr("Retardo medio restringido")} value={selected.delayRestricted === null ? tr("Sin trayectorias elegibles") : num(selected.delayRestricted, 1)} />
      <Readout label={tr("Alarmas antes del cambio")} value={`${selected.early} / ${REPS}`} />
      <Readout label={tr("Elegibles sin detectar al horizonte")} value={`${selected.changedCensored} / ${selected.eligible}`} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Antes de τ, Xₜ es normal N(0,1); desde τ, N(1,1), con observaciones independientes. El log cociente entre ambas densidades es Xₜ−0,5. CUSUM reinicia en cero: Sₜ=max(0,Sₜ₋₁+Xₜ−0,5), con S₀=0. La primera alarma ocurre cuando Sₜ≥h.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("En la trayectoria de ejemplo, mueve la marca del cambio con ratón, tacto o flechas del teclado. Se conservan los mismos choques normales al desplazarla; no se reinicia el detector tras una alarma.")}{""}</p>
    <Plot x={[-20, SAMPLE_LENGTH + 4]} y={[-observedExtent * 1.4, observedExtent * 1.3]} equal={false} axes={false} grid="major" height={210} margin={{ left: 8, right: 10, top: 8, bottom: 8 }} ariaLabel={tr("Observaciones y fecha del cambio")}>
      <Axes low={-observedExtent} high={observedExtent} bottom={-observedExtent * 1.25} horizontal={[0, 50, 100, 150]} />
      <Segment from={[tau, -observedExtent]} to={[tau, observedExtent]} color="var(--viz-3)" width={1.5} dashed />
      <Curve points={points(sample.values)} color="var(--viz-1)" width={1.5} />
      <Draggable value={[tau, observedExtent]} snap={1} onChange={([x]) => setTau(Math.max(10, Math.min(150, Math.round(x))))} color="var(--viz-3)" name={tr("Fecha del cambio")} />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo t; cambio desde τ=")}{""}{tau}</div>
    <Plot x={[-20, SAMPLE_LENGTH + 4]} y={[-0.27 * statMax, 1.1 * statMax]} equal={false} axes={false} grid="major" height={200} margin={{ left: 8, right: 10, top: 8, bottom: 8 }} ariaLabel={tr("CUSUM y umbral de primera alarma")}>
      <Axes low={0} high={statMax} bottom={-0.18 * statMax} horizontal={[0, 50, 100, 150]} />
      <Segment from={[1, threshold]} to={[SAMPLE_LENGTH, threshold]} color="var(--viz-2)" width={1.7} dashed />
      <Segment from={[tau, 0]} to={[tau, statMax * 0.9]} color="var(--viz-3)" width={1} dashed />
      <Curve points={points(sample.statistic)} color="var(--viz-1)" width={1.8} />
      {sample.first > 0 && <PointMark at={[sample.first, sample.statistic[sample.first - 1]]} color="var(--viz-2)" r={4} />}
    </Plot>
    <Legend items={[{ label: tr("Datos y CUSUM"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Umbral y primera alarma"), color: 'var(--viz-2)', kind: 'dash' }, { label: tr("Cambio verdadero τ"), color: 'var(--viz-3)', kind: 'dash' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Curva de compromiso calculada con")}{" "}{REPS} {""}{tr("trayectorias simuladas, horizonte")}{" "}{HORIZON} {""}{tr("y los mismos choques para todos los umbrales. El eje horizontal estima E[min(T,")}{""}{HORIZON}{en ? ')] under no change. This restricted expectation is at most ARL₀, but its sample estimate fluctuates and does not identify full ARL₀ under censoring.' : ')] bajo ausencia de cambio. Esa esperanza restringida es menor o igual que el ARL₀, pero su estimación muestral fluctúa y no identifica el ARL₀ completo cuando hay censura.'}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El eje vertical promedia min(T−τ+1,")}{" "}{HORIZON - tau + 1}{""}{tr(") entre trayectorias sin alarma antes de τ. Se excluyen las alarmas anteriores y se declara cuántas rachas elegibles siguen sin alarma al horizonte. Este retardo condicional no es el peor caso de Lorden; con pocas trayectorias elegibles puede fluctuar mucho.")}{""}</p>
    <Plot x={[-0.2 * maxX, 1.08 * maxX]} y={[-0.25 * maxY, 1.12 * maxY]} equal={false} axes={false} grid="major" height={210} margin={{ left: 8, right: 12, top: 8, bottom: 8 }} ariaLabel={tr("Compromiso estimado entre tiempo hasta falsa alarma y retardo de detección")}>
      <TradeLabels maxX={maxX} maxY={maxY} />
      <Curve points={tradeoff.map((result) => [result.arlRestricted, result.delayRestricted!] as Vec2)} color="var(--viz-1)" width={2} />
      {tradeoff.map((result) => <PointMark key={result.h} at={[result.arlRestricted, result.delayRestricted!]} color={result.h === threshold ? 'var(--viz-2)' : 'var(--viz-1)'} r={result.h === threshold ? 5 : 3} />)}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Horizontal: tiempo nulo restringido; vertical: retardo condicional restringido.")}{" "}{selected.delayRestricted === null ? en ? `No point for h=${num(threshold, 1)}: no path survived until the change.` : `No hay punto para h=${num(threshold, 1)}: ninguna trayectoria sobrevivió hasta el cambio.` : `${en ? "Highlighted point" : "Punto destacado"}: h=${num(threshold, 1)}.`}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El umbral se elige en una rejilla de")}{" "}{THRESHOLDS.length} {""}{tr("valores; moverlo no vuelve a sortear las trayectorias. Las mismas innovaciones se usan para comparar umbrales y los escenarios con y sin cambio. Los resultados son estimaciones Monte Carlo, no valores exactos.")}{""}</p>
  </Widget>;
}
