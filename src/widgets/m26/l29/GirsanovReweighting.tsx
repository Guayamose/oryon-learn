import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, LineChart, Plot, Readout, Slider, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const REPLICAS = 1200;
const STEPS = 48;
const INITIAL_SEED = 2629;

function PathAxes({ horizon, lower, upper }: { horizon: number; lower: number; upper: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    <line x1={r2(sx(0))} x2={r2(sx(horizon))} y1={r2(sy(lower))} y2={r2(sy(lower))} stroke="var(--viz-axis)" />
    {[0, horizon / 2, horizon].map((t, i) => <text key={t} x={r2(sx(t))} y={r2(sy(lower) - 4)} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{num(t, 1)}</text>)}
    {[0, upper].map((v) => <text key={v} x={r2(sx(0) + 4)} y={r2(sy(v) + (v === upper ? 12 : -4))} textAnchor="start">{num(v, 1)}</text>)}
  </g>;
}

/** Mallas de brownianos independientes en [0,1], reutilizadas al variar parámetros. */
export function generateBrownian(seed: number): Float64Array[] {
  const random = rng(seed);
  return Array.from({ length: REPLICAS }, () => {
    const path = new Float64Array(STEPS + 1);
    for (let i = 1; i <= STEPS; i++) path[i] = path[i - 1] + random.normal() / Math.sqrt(STEPS);
    return path;
  });
}

/** Pondera cada trayectoria bajo P por dQ/dP en el horizonte completo. */
export function reweight(paths: Float64Array[], theta: number, horizon: number) {
  const root = Math.sqrt(horizon);
  const logs = paths.map((p) => theta * root * p[STEPS] - theta * theta * horizon / 2);
  const maxLog = Math.max(...logs);
  const weights = logs.map((v) => Math.exp(v - maxLog));
  const sum = weights.reduce((a, b) => a + b, 0);
  const squared = weights.reduce((a, b) => a + b * b, 0);
  const normalized = weights.map((v) => v / sum);
  const weighted: Vec2[] = [], unweighted: Vec2[] = [], target: Vec2[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = horizon * i / STEPS;
    let wmean = 0, pmean = 0;
    for (let j = 0; j < paths.length; j++) {
      const x = root * paths[j][i];
      wmean += normalized[j] * x;
      pmean += x / paths.length;
    }
    weighted.push([t, wmean]); unweighted.push([t, pmean]); target.push([t, theta * t]);
  }
  const rank = paths.map((_, i) => i).sort((a, b) => normalized[b] - normalized[a]);
  const visible = Array.from(new Set([...Array.from({ length: 12 }, (_, i) => i), ...rank.slice(0, 8)]));
  const examples = visible.map((i) => ({
    weight: normalized[i],
    points: Array.from(paths[i], (v, j): Vec2 => [horizon * j / STEPS, root * v]),
  }));
  return {
    examples, weighted, unweighted, target,
    ess: sum * sum / squared,
    meanWeight: Math.exp(maxLog + Math.log(sum) - Math.log(paths.length)),
    maxWeight: Math.max(...normalized),
    theoreticalVariance: Math.expm1(theta * theta * horizon),
  };
}

/** Muestra el cambio de deriva y la degeneración de los pesos de Girsanov. */
export default function GirsanovReweighting({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [theta, setTheta] = useState(0.6);
  const [horizon, setHorizon] = useState(2);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const paths = useMemo(() => generateBrownian(seed), [seed]);
  const result = useMemo(() => reweight(paths, theta, horizon), [paths, theta, horizon]);
  const allValues = result.examples.flatMap((path) => path.points.map((p) => p[1]));
  const lo = Math.min(0, ...allValues), hi = Math.max(0, ...allValues);
  const pad = Math.max(0.4, (hi - lo) * 0.08);
  return <Widget locale={locale} layout="bottom" hint={tr("Mueve θ y el horizonte: observa la media ponderada y cuántas trayectorias sostienen los pesos.")}
    onReset={() => { setTheta(0.6); setHorizon(2); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label={tr("Deriva objetivo θ")} value={theta} min={-2} max={2} step={0.1} onChange={setTheta} format={(v) => num(v, 1)} />
      <Slider label={tr("Horizonte T")} value={horizon} min={0.5} max={5} step={0.5} onChange={setHorizon} format={(v) => num(v, 1)} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Media muestral de Z(T)")} value={num(result.meanWeight, 4)} />
      <Readout label={tr("Media teórica de Z(T)")} value="1" />
      <Readout label={tr("Tamaño efectivo ESS")} value={num(result.ess, 1)} />
      <Readout label={tr("ESS / trayectorias")} value={pct(result.ess / REPLICAS)} />
      <Readout label={tr("Mayor peso normalizado")} value={pct(result.maxWeight)} />
      <Readout label={tr("Varianza teórica de Z(T)")} value={num(result.theoreticalVariance, 2)} />
      <Readout label={tr("Media ponderada final")} value={num(result.weighted[STEPS][1], 3)} />
      <Readout label={tr("Media objetivo θT")} value={num(theta * horizon, 3)} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Generamos")}{" "}{REPLICAS} {""}{tr("caminos brownianos bajo P en")}{" "}{STEPS} {""}{tr("intervalos. El gráfico muestra las primeras 12 trayectorias y las ocho de mayor peso, sin duplicados. El grosor crece con el peso terminal, con un mínimo visual para que las más ligeras sigan visibles; las líneas entre nodos son interpolaciones.")}{""}</p>
    <Legend items={[{ label: tr("Caminos bajo P frente al tiempo, grosor según peso"), color: 'var(--viz-1)', kind: 'line' }]} />
    <Plot x={[0, horizon]} y={[lo - pad, hi + pad]} equal={false} height={220} axes={false} grid={false} margin={{ left: 50, right: 18, top: 10, bottom: 28 }} ariaLabel={tr("Trayectorias brownianas con grosor según peso de Girsanov")}>
      <PathAxes horizon={horizon} lower={lo - pad} upper={hi + pad} />
      {result.examples.map((p, i) => <Curve key={i} points={p.points} color="var(--viz-1)" width={r2(Math.max(0.4, 4 * p.weight / result.maxWeight))} opacity={0.65} />)}
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La media usa las")}{" "}{REPLICAS} {""}{tr("trayectorias, no solo las que se dibujan. La recta es la media exacta bajo la medida objetivo.")}{""}</p>
    <LineChart series={[
      { name: tr("Media ponderada en la muestra"), points: result.weighted, color: 'var(--viz-1)' },
      { name: tr("Media de P sin ponderar"), points: result.unweighted, color: 'var(--ink-2)' },
      { name: tr("Media teórica θt"), points: result.target, color: 'var(--viz-2)', dashed: true },
    ]} x={{ label: tr("Tiempo"), domain: [0, horizon] }} height={240} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tomamos Z(T)=exp(θB(T)−θ²T/2) y dQ/dP=Z(T). Bajo Q, B(t)−θt es browniano y E_Q[B(t)]=θt. Se aplica el peso terminal a todo el camino: condicionado a la información hasta t, su esperanza es Z(t)=exp(θB(t)−θ²t/2).")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La media de Z(T) es 1 y su varianza teórica es exp(θ²T)−1. Los pesos se calculan en logaritmos y se normalizan antes de obtener ESS=1/Σwᵢ². La media ponderada es un cociente de sumas aleatorias: con muestra finita puede ser sesgada y alejarse de θt, en especial cuando pocos caminos concentran el peso. Un ESS alto no garantiza por sí solo precisión para cualquier función.")}{""}</p>
  </Widget>;
}
