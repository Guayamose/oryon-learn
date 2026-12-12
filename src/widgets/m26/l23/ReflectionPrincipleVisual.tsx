import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Player, Readout, Slider, Widget, num, pct, rng, useStepper, type Series } from '@/widgets/kit';

const FINE_STEPS = 128;
const PATHS = 1200;
const INITIAL_SEED = 2623;
const INITIAL_LEVEL = 1;
const INITIAL_POWER = 5;
const SQRT_2PI = Math.sqrt(2 * Math.PI);
type Simulation = { paths: number[][]; seed: number };
type Summary = { grid: number; bridge: number; gridSe: number; bridgeSe: number; example: number[] | null; hitIndex: number };

/** Aproximación de Φ con error absoluto inferior a 7,5e-8. */
export function normalCdf(x: number): number {
  const a = Math.abs(x), t = 1 / (1 + 0.2316419 * a);
  const tail = Math.exp(-a * a / 2) / SQRT_2PI * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - tail : tail;
}

/** Valores en una malla común: pasos gaussianos de varianza 1/128. */
export function simulateBrownian(seed: number): Simulation {
  const random = rng(seed);
  const paths = Array.from({ length: PATHS }, () => {
    const path = [0];
    for (let i = 1; i <= FINE_STEPS; i++) path.push(path[i - 1] + random.normal() / Math.sqrt(FINE_STEPS));
    return path;
  });
  return { paths, seed };
}

/** Probabilidad condicional de cruce en [0,1], dados sus nodos brownianos. */
export function bridgeCrossingProbability(nodes: number[], level: number): number {
  const h = 1 / (nodes.length - 1);
  let logSurvival = 0;
  for (let i = 1; i < nodes.length; i++) {
    const x = nodes[i - 1], y = nodes[i];
    if (x >= level || y >= level) return 1;
    const intervalCrossing = Math.exp(-2 * (level - x) * (level - y) / h);
    if (intervalCrossing >= 1) return 1;
    logSurvival += Math.log1p(-intervalCrossing);
  }
  return -Math.expm1(logSurvival);
}

export function summarize(sim: Simulation, level: number, steps: number): Summary {
  const stride = FINE_STEPS / steps;
  let gridSum = 0, bridgeSum = 0, bridgeSquares = 0;
  let example: number[] | null = null, hitIndex = -1;
  for (const finePath of sim.paths) {
    const nodes = Array.from({ length: steps + 1 }, (_, i) => finePath[i * stride]);
    const hit = nodes.findIndex((y) => y >= level);
    const gridCrossing = hit >= 0 ? 1 : 0;
    const bridge = bridgeCrossingProbability(nodes, level);
    gridSum += gridCrossing; bridgeSum += bridge; bridgeSquares += bridge * bridge;
    if (hit >= 0 && example === null) { example = nodes; hitIndex = hit; }
  }
  const grid = gridSum / PATHS, bridge = bridgeSum / PATHS;
  return { grid, bridge, gridSe: Math.sqrt(grid * (1 - grid) / (PATHS - 1)), bridgeSe: Math.sqrt(Math.max(0, bridgeSquares / PATHS - bridge * bridge) / (PATHS - 1)), example, hitIndex };
}

export default function ReflectionPrincipleVisual({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [level, setLevel] = useState(INITIAL_LEVEL);
  const [power, setPower] = useState(INITIAL_POWER);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const steps = 2 ** power;
  const stepper = useStepper(steps + 1, { interval: 90, startAtEnd: true });
  const simulation = useMemo(() => simulateBrownian(seed), [seed]);
  const result = useMemo(() => summarize(simulation, level, steps), [simulation, level, steps]);
  const theoretical = 2 * (1 - normalCdf(level));
  const path = result.example;
  const hit = result.hitIndex;
  let crossingTime: number | null = null;
  if (path && hit > 0) crossingTime = (hit - 1 + (level - path[hit - 1]) / (path[hit] - path[hit - 1])) / steps;
  const shownOriginal: [number, number][] = path ? path.slice(0, stepper.step + 1).map((y, i) => [i / steps, y]) : [];
  const reflected: [number, number][] = [];
  if (path && crossingTime !== null && stepper.step >= hit) {
    reflected.push([crossingTime, level]);
    for (let i = hit; i <= stepper.step; i++) reflected.push([i / steps, 2 * level - path[i]]);
  }
  const series: Series[] = [
    { name: tr("Trayectoria interpolada"), color: 'var(--viz-1)', points: shownOriginal },
    { name: tr("Reflejo después del cruce interpolado"), color: 'var(--viz-3)', dashed: true, points: reflected },
    { name: tr("Barrera a"), color: 'var(--ink-2)', dashed: true, points: [[0, level], [1, level]] },
  ];
  const allY = path ? [...path, ...path.slice(hit).map((y) => 2 * level - y), level] : [0, level];
  const yMin = Math.min(...allY) - 0.2, yMax = Math.max(...allY) + 0.2;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Reproduce la trayectoria, cambia la barrera y refina la malla. Compara el conteo de nodos con la corrección por puentes.")} onReset={() => { setSeed(INITIAL_SEED); setLevel(INITIAL_LEVEL); setPower(INITIAL_POWER); stepper.setPlaying(false); stepper.setStep(2 ** INITIAL_POWER); }} controls={<>
    <Slider label={tr("Barrera a")} value={level} min={0.3} max={2} step={0.1} onChange={(value) => { setLevel(value); stepper.setPlaying(false); stepper.setStep(steps); }} />
    <Slider label={tr("Número de intervalos, 2ᵏ")} value={power} min={3} max={7} step={1} onChange={(value) => { setPower(value); stepper.setPlaying(false); stepper.setStep(2 ** value); }} format={(value) => String(2 ** value)} />
    <Button onClick={() => { setSeed((previous) => previous + 1); stepper.setPlaying(false); stepper.setStep(steps); }}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Cruzan en nodos")} value={pct(result.grid, 1)} />
    <Readout label={tr("Con puentes")} value={pct(result.bridge, 1)} />
    <Readout label={tr("Teoría continua")} value={pct(theoretical, 1)} />
    <Readout label={tr("Error estándar nodos")} value={pct(result.gridSe, 2)} />
    <Readout label={tr("Error estándar puentes")} value={pct(result.bridgeSe, 2)} />
    <Readout label={tr("Trayectorias")} value={String(PATHS)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("La trayectoria azul es la primera de la muestra que supera la barrera en un nodo. La curva verde refleja su interpolación lineal una vez que esta alcanza a. Su tiempo de cruce es el de esa interpolación, no el primer cruce browniano continuo.")}{""}</p>
    <LineChart series={series} x={{ label: tr("tiempo t"), domain: [0, 1] }} y={{ domain: [yMin, yMax] }} height={260} hover={false} endDots={false} />
    <Player locale={locale} stepper={stepper} label={(step) => `${en ? "node" : "nodo"} ${step} ${en ? "of" : "de"} ${steps}`} />
    <p style={paragraph}>{path && crossingTime !== null ? en ? `In this interpolation crossing occurs at t ≈ ${num(crossingTime, 3)}; its original endpoint is ${num(path[steps], 3)} and reflected endpoint ${num(2 * level - path[steps], 3)}. Selecting this path because it crossed does not represent an unconditional sample.` : `En esta interpolación el cruce ocurre en t ≈ ${num(crossingTime, 3)}; su extremo original es ${num(path[steps], 3)} y el reflejado ${num(2 * level - path[steps], 3)}. La selección de esta trayectoria por haber cruzado no representa una muestra incondicional.` : tr("Ninguna trayectoria de esta muestra cruza en los nodos; genera otra muestra o reduce la barrera.")}</p>
    <p style={paragraph}>{""}{tr("Para el browniano continuo, reflejar después del primer cruce real intercambia las trayectorias que terminan por encima de a con las que han cruzado y terminan por debajo. Así P(máximo hasta 1 ≥ a) = 2[1 − Φ(a)]. La figura muestra solo una aproximación lineal y no demuestra esa biyección continua.")}{""}</p>
    <p style={paragraph}>{""}{tr("Simulamos")}{" "}{PATHS} {""}{tr("trayectorias independientes en [0, 1] con incrementos normales de varianza 1/128; una malla más gruesa usa los mismos nodos. Contar solo nodos omite cruces entre ellos y subestima la probabilidad continua. Dados dos extremos x, y < a separados por h, la probabilidad de cruce del puente es exp[−2(a−x)(a−y)/h]; si un extremo alcanza la barrera es 1. Promediamos la probabilidad condicional de al menos un cruce, combinando los puentes independientes entre nodos. Los errores estándar expresan variación Monte Carlo, no una cota garantizada. Φ se calcula con error absoluto inferior a 0,000000075.")}{""}</p>
    <p style={paragraph}>{""}{tr("Referencia:")}{" "}<a href="https://web.ma.utexas.edu/users/gordanz/notes/brownian_motion.pdf" target="_blank" rel="noreferrer">{""}{tr("notas sobre movimiento browniano, principio de reflexión y puentes")}{""}</a>.</p>
  </Widget>;
}
