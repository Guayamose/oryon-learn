import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Readout, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const CELLS = 48;
const PARTICLES = 1200;
const SNAPSHOTS = 40;
const T = 4;
const DX = 2 * Math.PI / CELLS;
const INITIAL_SEED = 2628;
type Potential = 'simple' | 'doble';
type Initial = 'izquierda' | 'centro' | 'derecha';
type Snapshot = { density: number[]; histogram: number[]; mass: number; min: number; discrepancy: number };

function wrap(x: number) { return ((x + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; }
function drift(x: number, strength: number, potential: Potential) { return -strength * Math.sin(potential === 'simple' ? x : 2 * x); }
function potentialValue(x: number, strength: number, potential: Potential) {
  return potential === 'simple' ? strength * (1 - Math.cos(x)) : strength * (1 - Math.cos(2 * x)) / 2;
}
function normalize(values: number[]) {
  const mass = values.reduce((sum, v) => sum + v, 0) * DX;
  return values.map((v) => v / mass);
}

/** Volúmenes finitos periódicos con flujo ascendente y difusión central. */
export function simulateFokkerPlanck(seed: number, strength: number, diffusion: number, potential: Potential, initial: Initial) {
  const center = initial === 'izquierda' ? -2 : initial === 'derecha' ? 2 : 0;
  const random = rng(seed), points = Array.from({ length: PARTICLES }, () => wrap(center + 0.45 * random.normal()));
  const centers = Array.from({ length: CELLS }, (_, i) => -Math.PI + (i + 0.5) * DX);
  let p = normalize(centers.map((x) => [-2, -1, 0, 1, 2].reduce((s, k) => s + Math.exp(-0.5 * ((x - center + 2 * Math.PI * k) / 0.45) ** 2), 0)));
  const stationary = normalize(centers.map((x) => Math.exp(-potentialValue(x, strength, potential) / diffusion)));
  const faceDrift = centers.map((_, i) => drift(-Math.PI + (i + 1) * DX, strength, potential));
  const interval = T / SNAPSHOTS;
  const rateBound = 2 * diffusion / (DX * DX) + 2 * strength / DX;
  const substeps = Math.max(1, Math.ceil(interval * rateBound / 0.8));
  const dt = interval / substeps;
  const records: Snapshot[] = [];
  const save = () => {
    const hist = Array(CELLS).fill(0) as number[];
    for (const x of points) hist[Math.min(CELLS - 1, Math.floor((x + Math.PI) / DX))]++;
    const histogram = hist.map((n) => n / (PARTICLES * DX));
    const mass = p.reduce((sum, v) => sum + v, 0) * DX;
    const discrepancy = p.reduce((sum, v, i) => sum + Math.abs(v - histogram[i]), 0) * DX / 2;
    records.push({ density: [...p], histogram, mass, min: Math.min(...p), discrepancy });
  };
  save();
  for (let frame = 1; frame <= SNAPSHOTS; frame++) {
    for (let s = 0; s < substeps; s++) {
      const flux = p.map((left, i) => {
        const right = p[(i + 1) % CELLS], velocity = faceDrift[i];
        return Math.max(velocity, 0) * left + Math.min(velocity, 0) * right - diffusion * (right - left) / DX;
      });
      p = p.map((v, i) => v - dt / DX * (flux[i] - flux[(i + CELLS - 1) % CELLS]));
      const noise = Math.sqrt(2 * diffusion * dt);
      for (let i = 0; i < PARTICLES; i++) points[i] = wrap(points[i] + drift(points[i], strength, potential) * dt + noise * random.normal());
    }
    save();
  }
  return { centers, stationary, records, dt, substeps };
}

/** Contrasta Fokker-Planck conservativo y partículas para dos potenciales periódicos. */
export default function FokkerPlanckParticles({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [potential, setPotential] = useState<Potential>('simple');
  const [initial, setInitial] = useState<Initial>('izquierda');
  const [strength, setStrength] = useState(1);
  const [diffusion, setDiffusion] = useState(0.35);
  const [frame, setFrame] = useState(20);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const result = useMemo(() => simulateFokkerPlanck(seed, strength, diffusion, potential, initial), [seed, strength, diffusion, potential, initial]);
  const current = result.records[frame];
  const toPoints = (values: number[]): Vec2[] => result.centers.map((x, i) => [x, values[i]]);
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia potencial, difusión y posición inicial; después mueve la fecha y observa la conservación y la aproximación a la estacionaria.")}
    onReset={() => { setPotential('simple'); setInitial('izquierda'); setStrength(1); setDiffusion(0.35); setFrame(20); setSeed(INITIAL_SEED); }}
    controls={<>
      <Segmented label={tr("Potencial")} value={potential} onChange={setPotential} options={[{ value: 'simple', label: tr("Un pozo") }, { value: 'doble', label: tr("Dos pozos") }]} />
      <Segmented label={tr("Distribución inicial")} value={initial} onChange={setInitial} options={[{ value: 'izquierda', label: tr("Izquierda") }, { value: 'centro', label: tr("Centro") }, { value: 'derecha', label: tr("Derecha") }]} />
      <Slider label={tr("Intensidad de deriva κ")} value={strength} min={0.4} max={1.6} step={0.1} onChange={setStrength} format={(v) => num(v, 1)} />
      <Slider label={tr("Difusión D")} value={diffusion} min={0.15} max={0.75} step={0.05} onChange={setDiffusion} format={(v) => num(v, 2)} />
      <Slider label={tr("Fecha t")} value={frame} min={0} max={SNAPSHOTS} step={1} onChange={setFrame} format={(v) => num(T * v / SNAPSHOTS, 1)} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevas partículas")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Tiempo")} value={num(T * frame / SNAPSHOTS, 1)} />
      <Readout label={tr("Masa de Fokker-Planck")} value={num(current.mass, 6)} />
      <Readout label={tr("Densidad mínima")} value={num(current.min, 6)} />
      <Readout label={tr("Distancia entre masas por celda")} value={num(current.discrepancy, 3)} />
      <Readout label={tr("Paso numérico")} value={num(result.dt, 5)} />
      <Readout label={tr("Partículas")} value={String(PARTICLES)} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Comparamos")}{" "}{PARTICLES} {""}{tr("partículas con una densidad en")}{" "}{CELLS} {""}{tr("celdas sobre un círculo: −π y π son el mismo punto. Ambas comienzan con una gaussiana envuelta de desviación 0,45 y evolucionan hasta T=4. Las líneas del histograma conectan alturas de celdas, no representan una densidad suavizada.")}{""}</p>
    <LineChart series={[
      { name: tr("Fokker-Planck por volúmenes finitos"), points: toPoints(current.density), color: 'var(--viz-1)' },
      { name: tr("Histograma de partículas"), points: toPoints(current.histogram), color: 'var(--viz-2)' },
      { name: tr("Estacionaria continua"), points: toPoints(result.stationary), color: 'var(--ink-2)', dashed: true },
    ]} x={{ label: tr("Posición angular x"), domain: [-Math.PI, Math.PI] }} y={{ label: tr("Densidad") }} height={270} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo: dX=b(X)dt+√(2D)dB, con posición reducida módulo 2π.")}{" "}{potential === 'simple' ? tr("Para un pozo, b(x)=−κ sen(x) y U(x)=κ(1−cos x).") : tr("Para dos pozos, b(x)=−κ sen(2x) y U(x)=κ(1−cos 2x)/2.")} {""}{tr("La densidad continua estacionaria es proporcional a exp(−U/D), normalizada aquí en la malla; el esquema discreto tiene su propia estacionaria aproximada.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Fokker-Planck cumple ∂ₜp=−∂ₓ(bp)+D∂ₓ²p. Cada flujo entre celdas usa transporte ascendente y difusión centrada; el flujo que sale de una celda entra en su vecina, también en la unión periódica. La condición de paso elegida mantiene los coeficientes no negativos. Las partículas usan Euler-Maruyama con el mismo paso temporal y envoltura periódica: hay error de discretización y ruido de muestreo.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La distancia mostrada es la mitad de la suma de diferencias absolutas entre masas por celda. No tiene por qué ser cero con una muestra finita. La masa numérica y la densidad mínima permiten comprobar conservación y positividad; ni la coincidencia visual ni un tiempo finito demuestran el equilibrio.")}{""}</p>
  </Widget>;
}
