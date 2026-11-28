import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Readout, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const STEPS = 256;
const REPLICAS = 1200;
const MU = 0.2;
const INITIAL_SEED = 2627;
const POWERS = [3, 4, 5, 6, 7, 8];
type MeshResult = { n: number; euler: number; milstein: number; eulerSe: number; milsteinSe: number; exampleEuler: Vec2[]; exampleMilstein: Vec2[] };

/** Incrementos finos independientes; todas las mallas se obtienen sumando bloques. */
export function nestedBrownian(seed: number): Float64Array {
  const random = rng(seed);
  const increments = new Float64Array(REPLICAS * STEPS);
  for (let i = 0; i < increments.length; i++) increments[i] = random.normal() / Math.sqrt(STEPS);
  return increments;
}

/** GBM exacto y métodos discretos acoplados mediante el mismo ruido. */
export function compareSchemes(increments: Float64Array, sigma: number) {
  const exact: number[] = [];
  const exampleExact: Vec2[] = [[0, 1]];
  for (let r = 0; r < REPLICAS; r++) {
    let w = 0;
    for (let j = 0; j < STEPS; j++) {
      w += increments[r * STEPS + j];
      if (r === 0) {
        const t = (j + 1) / STEPS;
        exampleExact.push([t, Math.exp((MU - sigma * sigma / 2) * t + sigma * w)]);
      }
    }
    exact.push(Math.exp(MU - sigma * sigma / 2 + sigma * w));
  }
  const meshes: MeshResult[] = POWERS.map((power) => {
    const n = 2 ** power, h = 1 / n, block = STEPS / n;
    let e2 = 0, e4 = 0, m2 = 0, m4 = 0;
    const exampleEuler: Vec2[] = [[0, 1]], exampleMilstein: Vec2[] = [[0, 1]];
    for (let r = 0; r < REPLICAS; r++) {
      let e = 1, m = 1;
      for (let i = 0; i < n; i++) {
        let dw = 0;
        for (let j = 0; j < block; j++) dw += increments[r * STEPS + i * block + j];
        const factor = 1 + MU * h + sigma * dw;
        e *= factor;
        m *= factor + sigma * sigma * (dw * dw - h) / 2;
        if (r === 0) { exampleEuler.push([(i + 1) / n, e]); exampleMilstein.push([(i + 1) / n, m]); }
      }
      const de = (e - exact[r]) ** 2, dm = (m - exact[r]) ** 2;
      e2 += de; e4 += de * de; m2 += dm; m4 += dm * dm;
    }
    const euler = Math.sqrt(e2 / REPLICAS), milstein = Math.sqrt(m2 / REPLICAS);
    const eulerSe = Math.sqrt(Math.max(0, (e4 - e2 * e2 / REPLICAS) / (REPLICAS - 1)) / REPLICAS) / (2 * euler);
    const milsteinSe = Math.sqrt(Math.max(0, (m4 - m2 * m2 / REPLICAS) / (REPLICAS - 1)) / REPLICAS) / (2 * milstein);
    return { n, euler, milstein, eulerSe, milsteinSe, exampleEuler, exampleMilstein };
  });
  return { meshes, exampleExact };
}

function slope(meshes: MeshResult[], method: 'euler' | 'milstein') {
  const xs = meshes.map((m) => Math.log(1 / m.n));
  const ys = meshes.map((m) => Math.log(m[method]));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  return xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i] - my), 0) / xs.reduce((sum, x) => sum + (x - mx) ** 2, 0);
}

/** Compara errores fuertes de Euler y Milstein sobre brownianos anidados. */
export default function EulerMilsteinPaths({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [power, setPower] = useState(4);
  const [sigma, setSigma] = useState(0.5);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const increments = useMemo(() => nestedBrownian(seed), [seed]);
  const result = useMemo(() => compareSchemes(increments, sigma), [increments, sigma]);
  const mesh = result.meshes[power - 3];
  const slopes = { euler: slope(result.meshes, 'euler'), milstein: slope(result.meshes, 'milstein') };
  const errorSeries = (key: 'euler' | 'milstein'): Vec2[] => result.meshes.map((m) => [Math.log10(1 / m.n), Math.log10(m[key])]);
  return <Widget locale={locale} layout="bottom" hint={tr("Refina la misma trayectoria y compara la raíz del error cuadrático medio de ambos métodos en las seis mallas.")}
    onReset={() => { setPower(4); setSigma(0.5); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label={tr("Resolución: n=2ᵏ")} value={power} min={3} max={8} step={1} onChange={setPower} />
      <Slider label={tr("Volatilidad σ")} value={sigma} min={0.2} max={0.8} step={0.1} onChange={setSigma} format={(v) => num(v, 1)} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevos brownianos")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Intervalos n")} value={String(mesh.n)} />
      <Readout label={tr("Paso Δt")} value={num(1 / mesh.n, 5)} />
      <Readout label={tr("RMS Euler")} value={num(mesh.euler, 5)} />
      <Readout label={tr("Error estándar RMS Euler")} value={num(mesh.eulerSe, 5)} />
      <Readout label={tr("RMS Milstein")} value={num(mesh.milstein, 5)} />
      <Readout label={tr("Error estándar RMS Milstein")} value={num(mesh.milsteinSe, 5)} />
      <Readout label={tr("Pendiente Euler observada")} value={num(slopes.euler, 3)} />
      <Readout label={tr("Pendiente Milstein observada")} value={num(slopes.milstein, 3)} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("GBM con X₀=1, dX=0,2Xdt+σXdB y horizonte T=1. La solución exacta es X(t)=exp[(0,2−σ²/2)t+σB(t)]. Las tres curvas usan el mismo browniano; la exacta se dibuja en 256 intervalos y los métodos en la malla seleccionada. Los segmentos entre nodos son interpolaciones.")}{""}</p>
    <LineChart series={[{ name: tr("GBM exacto en nodos"), points: result.exampleExact, color: 'var(--ink-2)' }, { name: 'Euler-Maruyama', points: mesh.exampleEuler, color: 'var(--viz-1)' }, { name: 'Milstein', points: mesh.exampleMilstein, color: 'var(--viz-2)' }]} x={{ label: tr("Tiempo"), domain: [0, 1] }} height={240} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Errores finales sobre")}{" "}{REPLICAS} {""}{tr("trayectorias: cada valor es √(media de |X aproximado − X exacto|²). Ambas coordenadas son logaritmos decimales; la pendiente de la recta de regresión aproxima el orden fuerte.")}{""}</p>
    <LineChart series={[{ name: tr("RMS Euler"), points: errorSeries('euler'), color: 'var(--viz-1)' }, { name: tr("RMS Milstein"), points: errorSeries('milstein'), color: 'var(--viz-2)' }]} x={{ label: 'log₁₀(Δt)' }} y={{ label: 'log₁₀(RMS)' }} height={230} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Euler multiplica el estado por 1+0,2Δt+σΔB. Milstein añade σ²((ΔB)²−Δt)/2 al factor. Los incrementos de cada malla gruesa son sumas de los mismos incrementos finos; el error se calcula contra la solución con ese mismo camino, no contra un browniano independiente.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("En este modelo los órdenes fuertes teóricos son 1/2 para Euler y 1 para Milstein. Las pendientes de seis puntos y los errores estándar aproximados por método delta fluctúan con la muestra y no garantizan esos valores en cada ejecución. Una trayectoria aislada no demuestra convergencia. Véase")}{" "}<a href="https://doi.org/10.1137/S0036144500378302" target="_blank" rel="noopener noreferrer">Higham, 2001</a>.</p>
  </Widget>;
}
