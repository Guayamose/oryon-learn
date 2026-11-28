import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Legend, LineChart, Player, Readout, Slider, Widget, num, r2, rng, useStepper } from '@/widgets/kit';

const HORIZON = 36;
const INITIAL_SEED = 2617;
type Observation = { x: number; y: number; z: number };

/** La misma secuencia de innovaciones permite comparar los coeficientes. */
function simulate(a1: number, a2: number, seed: number): Observation[] {
  const random = rng(seed);
  let x = 3;
  let y = 0;
  const result: Observation[] = [{ x, y, z: x - y }];
  for (let t = 1; t <= HORIZON; t++) {
    const z = x - y;
    const nx = x + a1 * z + random.normal();
    const ny = y + a2 * z + random.normal();
    x = nx;
    y = ny;
    result.push({ x, y, z: x - y });
  }
  return result;
}

function display(value: number): string {
  return Math.abs(value) >= 1e6 ? value.toExponential(2).replace('-', '−') : num(value, 2);
}

/** Esquema del muelle entre los niveles en el instante seleccionado. */
function Spring({ x, y, active, locale }: { x: number; y: number; active: boolean; locale: Locale }) {
  const lo = Math.min(x, y);
  const hi = Math.max(x, y);
  const span = Math.max(1, hi - lo);
  const sx = (value: number) => 200 + (value - (lo + hi) / 2) / span * 250;
  const x1 = sx(x), x2 = sx(y), y1 = 35, y2 = 78;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const px = -(y2 - y1) / length;
  const py = (x2 - x1) / length;
  const spring = Array.from({ length: 15 }, (_, i) => {
    const f = i / 14;
    const offset = i === 0 || i === 14 ? 0 : (i % 2 ? 5 : -5);
    return `${r2(x1 + f * (x2 - x1) + offset * px)},${r2(y1 + f * (y2 - y1) + offset * py)}`;
  }).join(' ');
  return <svg viewBox="0 0 400 110" style={{ display: 'block', width: '100%', maxWidth: 540, height: 125, margin: '0 auto' }} role="img" aria-label={locale === 'en' ? `At the current time X=${display(x)} and Y=${display(y)}. ${active ? 'The spring represents adjustment.' : 'Both coefficients are zero.'}` : `En el instante actual X=${display(x)} e Y=${display(y)}. ${active ? 'El muelle representa el ajuste.' : 'Ambos coeficientes son cero.'}`}>
    {active && <polyline points={spring} fill="none" stroke="var(--ink-2)" strokeWidth="2" />}
    <circle cx={r2(x1)} cy={y1} r="7" fill="var(--viz-1)" />
    <circle cx={r2(x2)} cy={y2} r="7" fill="var(--viz-2)" />
    <text x={r2(x1)} y="17" textAnchor="middle" fill="var(--ink-2)" fontSize="13">X</text>
    <text x={r2(x2)} y="103" textAnchor="middle" fill="var(--ink-2)" fontSize="13">Y</text>
  </svg>;
}

/** Explora la corrección del spread en un VECM bivariante de rango uno. */
export default function ErrorCorrectionSpring({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [a1, setA1] = useState(-0.15);
  const [a2, setA2] = useState(0.1);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const stepper = useStepper(HORIZON + 1, { startAtEnd: true, interval: 350 });
  const data = useMemo(() => simulate(a1, a2, seed), [a1, a2, seed]);
  const current = data[stepper.step];
  const phi = 1 + a1 - a2;
  const stable = Math.abs(phi) < 1 - 1e-10;
  const boundary = Math.abs(Math.abs(phi) - 1) < 1e-10;
  const category = stable ? phi < 0 ? tr("Estable, oscilante") : tr("Estable") : boundary ? tr("Frontera") : tr("Explosivo");
  const halfLife = stable ? Math.abs(phi) < 1e-10 ? tr("Un paso") : `${num(Math.log(0.5) / Math.log(Math.abs(phi)), 2)} ${en ? "steps" : "pasos"}` : tr("No definida");
  const all = data.flatMap(({ x, y, z }) => [Math.abs(x), Math.abs(y), Math.abs(z)]);
  const maxValue = Math.max(...all);
  const exponent = maxValue >= 1e4 ? Math.floor(Math.log10(maxValue)) : 0;
  const scale = 10 ** exponent;
  const points = (field: 'x' | 'y' | 'z'): [number, number][] => data.map((entry, t) => [t, entry[field] / scale]);
  const active = a1 !== 0 || a2 !== 0;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia los dos ajustes y reproduce la misma muestra para comparar el spread con la tendencia común.")}
    onReset={() => { setA1(-0.15); setA2(0.1); setSeed(INITIAL_SEED); stepper.reset(); }}
    controls={<>
      <Slider label={tr("Ajuste de X: α₁")} value={a1} min={-0.6} max={0.6} step={0.05} onChange={setA1} />
      <Slider label={tr("Ajuste de Y: α₂")} value={a2} min={-0.6} max={0.6} step={0.05} onChange={setA2} />
      <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nuevas innovaciones")}{""}</Button>
      <Player locale={locale} stepper={stepper} label={(step) => `${en ? "Step" : "Paso"} ${step} ${en ? "of" : "de"} ${HORIZON}`} />
    </>}
    readouts={<>
      <Readout label={tr("Persistencia φ = 1 + α₁ − α₂")} value={num(phi, 2)} />
      <Readout label={tr("Dinámica del spread")} value={category} />
      <Readout label={tr("Semivida de la desviación esperada")} value={halfLife} />
      <Readout label={tr("Spread en el paso")} value={display(current.z)} />
      <Readout label={tr("Ajustes esperados de X y de Y")} value={`${display(a1 * current.z)}; ${display(a2 * current.z)}`} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La relación de equilibrio es X=Y. Con zₜ=Xₜ−Yₜ, el modelo es ΔXₜ₊₁=α₁zₜ+ε₁ₜ₊₁ y ΔYₜ₊₁=α₂zₜ+ε₂ₜ₊₁. Las innovaciones son normales estándar independientes; la muestra comienza en X₀=3, Y₀=0 y usa semilla")}{" "}{seed}{""}{tr(". Los dos ajustes esperados se calculan sin los próximos choques.")}{""}</p>
    <Spring locale={locale} x={current.x} y={current.y} active={active} />
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Paso")}{" "}{stepper.step}: X={display(current.x)}, Y={display(current.y)}{""}{tr(". La longitud se reescala en cada paso; la separación exacta aparece en las lecturas.")}{""}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))', gap: '1rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Dos niveles con tendencia común")}{""}{exponent ? `${en ? ", divided by" : ", divididos por"} 10^${exponent}` : ''}</p>
        <LineChart series={[{ name: 'X', points: points('x'), color: 'var(--viz-1)' }, { name: 'Y', points: points('y'), color: 'var(--viz-2)' }]} x={{ label: tr("Paso"), domain: [0, HORIZON] }} marker={stepper.step} height={225} hover={false} endDots={false} />
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Spread X−Y")}{""}{exponent ? `${en ? ", divided by" : ", dividido por"} 10^${exponent}` : ''}</p>
        <LineChart series={[{ name: 'Spread', points: points('z'), color: 'var(--viz-3)' }, { name: tr("Equilibrio"), points: [[0, 0], [HORIZON, 0]], color: 'var(--ink-2)', dashed: true }]} x={{ label: tr("Paso"), domain: [0, HORIZON] }} marker={stepper.step} height={225} hover={false} endDots={false} />
      </div>
    </div>
    <Legend items={[{ label: 'X', color: 'var(--viz-1)', kind: 'line' }, { label: 'Y', color: 'var(--viz-2)', kind: 'line' }, { label: 'Spread', color: 'var(--viz-3)', kind: 'line' }, { label: tr("Equilibrio"), color: 'var(--ink-2)', kind: 'dash' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Al restar las ecuaciones, zₜ₊₁=φzₜ+ε₁ₜ₊₁−ε₂ₜ₊₁. La corrección del spread es estable exactamente cuando −2<α₁−α₂<0; si φ<0, la desviación esperada alterna de signo. La semivida describe la amplitud de la desviación esperada sin nuevos choques, no la trayectoria ruidosa.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("En régimen estable, la varianza teórica del spread es 2/(1−φ²), pero la muestra empieza fuera del régimen. Los niveles conservan una tendencia común con raíz unitaria. Si ambos ajustes son cero, el spread también es un paseo aleatorio: su varianza crece 2 por paso, aunque una trayectoria no se aleje monótonamente. Si α₁=α₂, los ajustes se cancelan en la diferencia aunque no sean cero.")}{""}</p>
  </Widget>;
}
