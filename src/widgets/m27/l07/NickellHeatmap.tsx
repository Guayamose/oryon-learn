import { useMemo, useState } from 'react';
import { Legend, Readout, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

const PERIODS = [3, 4, 6, 8, 12];
const PERSISTENCE = [-.4, 0, .4, .7, .9];
const N = 80, REPS = 160, SEED = 270703;

type Experiment = { within: number[]; bond: number[]; singular: number };
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

// Resuelve una matriz simétrica tridiagonal mediante eliminación sin pivote.
// S = Σ Zᵢᵀ H Zᵢ es semidefinida positiva; un pivote pequeño marca singularidad.
function solveTridiagonal(diag: number[], off: number[], rhs: number[]): number[] | null {
  const d = [...diag], b = [...rhs], k = d.length;
  const scale = Math.max(...diag);
  if (!(scale > 0)) return null;
  for (let j = 1; j < k; j++) {
    if (!(d[j - 1] > 1e-12 * scale)) return null;
    const factor = off[j - 1] / d[j - 1];
    d[j] -= factor * off[j - 1];
    b[j] -= factor * b[j - 1];
  }
  if (!(d[k - 1] > 1e-12 * scale)) return null;
  const x = Array(k).fill(0);
  x[k - 1] = b[k - 1] / d[k - 1];
  for (let j = k - 2; j >= 0; j--) x[j] = (b[j] - off[j] * x[j + 1]) / d[j];
  return x;
}

/** Un experimento reproducible, con condición inicial estacionaria dada la unidad. */
export function simulateNickell(T: number, rho: number, seed: number, withBond = true): Experiment {
  const random = rng(seed), within: number[] = [], bond: number[] = [];
  let singular = 0;
  for (let rep = 0; rep < REPS; rep++) {
    let xx = 0, xy = 0;
    const k = T - 1;
    const diag = Array(k).fill(0), off = Array(k - 1).fill(0);
    const zx = Array(k).fill(0), zy = Array(k).fill(0);
    for (let i = 0; i < N; i++) {
      const alpha = random.normal();
      const y = [alpha / (1 - rho) + random.normal() / Math.sqrt(1 - rho * rho)];
      for (let t = 1; t <= T; t++) y.push(alpha + rho * y[t - 1] + random.normal());
      const mx = y.slice(0, T).reduce((a, b) => a + b, 0) / T;
      const my = y.slice(1).reduce((a, b) => a + b, 0) / T;
      for (let t = 1; t <= T; t++) {
        const x = y[t - 1] - mx;
        xx += x * x;
        xy += x * (y[t] - my);
      }
      if (withBond) {
        for (let j = 0; j < k; j++) {
          const t = j + 2, z = y[t - 2];
          zx[j] += z * (y[t - 1] - y[t - 2]);
          zy[j] += z * (y[t] - y[t - 1]);
          diag[j] += 2 * z * z;
          if (j + 1 < k) off[j] -= z * y[t - 1];
        }
      }
    }
    within.push(xy / xx);
    if (withBond) {
      const wx = solveTridiagonal(diag, off, zx), wy = solveTridiagonal(diag, off, zy);
      const denominator = wx ? dot(zx, wx) : 0;
      if (!wx || !wy || !(denominator > 1e-14) || !Number.isFinite(denominator)) {
        singular++;
      } else {
        const estimate = dot(zx, wy) / denominator;
        if (Number.isFinite(estimate)) bond.push(estimate); else singular++;
      }
    }
  }
  return { within, bond, singular };
}

const average = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
function median(values: number[]) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b), m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}
const seedFor = (row: number, column: number) => SEED + row * 100 + column;

/** Mapa Monte Carlo de Nickell y distribución de FE y GMM en diferencias. */
export default function NickellHeatmap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [row, setRow] = useState(3), [column, setColumn] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>(650, 260);
  const map = useMemo(() => PERSISTENCE.map((rho, r) => PERIODS.map((T, c) =>
    average(simulateNickell(T, rho, seedFor(r, c), false).within) - rho)), []);
  const rho = PERSISTENCE[row], T = PERIODS[column];
  const result = useMemo(() => simulateNickell(T, rho, seedFor(row, column)), [T, rho, row, column]);
  const lower = -1.5, upper = 2, bins = 28;
  const histogram = (values: number[]) => Array.from({ length: bins }, (_, i) =>
    values.filter(x => x >= lower + i * (upper - lower) / bins && x < lower + (i + 1) * (upper - lower) / bins).length / REPS);
  const hFE = histogram(result.within), hAB = histogram(result.bond);
  const ymax = Math.max(.02, ...hFE, ...hAB) * 1.12;
  const left = 38, right = width - 15, top = 18, bottom = 180;
  const sx = (x: number) => left + (x - lower) / (upper - lower) * (right - left);
  const sy = (y: number) => bottom - y / ymax * (bottom - top);
  const path = (h: number[]) => h.map((v, i) => (i ? 'L' : 'M') + r2(sx(lower + (i + .5) * (upper - lower) / bins)) + ' ' + r2(sy(v))).join(' ');
  const outside = (values: number[]) => values.filter(x => x < lower || x >= upper).length;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.6rem 0' };
  return <Widget layout="bottom" hint={english ? "Select a cell and compare the distribution with the true value." : "Elige una celda y compara la distribución con el valor verdadero."}
    onReset={() => { setRow(3); setColumn(1); }}
    readouts={<>
      <Readout label={english ? "T regressions per unit" : "T regresiones por unidad"} value={String(T)} />
      <Readout label={english ? "True ρ" : "ρ verdadero"} value={num(rho, 1)} />
      <Readout label={english ? "Mean FE bias" : "Sesgo medio FE"} value={num(map[row][column], 3)} emphasis />
      <Readout label={english ? "FE median" : "Mediana FE"} value={num(median(result.within), 3)} />
      <Readout label={english ? "GMM median" : "Mediana GMM"} value={result.bond.length ? num(median(result.bond), 3) : (english ? 'No estimate' : 'Sin estimación')} />
    </>}>
    <p style={paragraph}>{english ? <> Monte Carlo bias: mean FE minus ρ. Each cell is an independent simulation with {REPS} replicates of {N} units. Select a cell to see distributions; greater intensity means larger bias magnitude.</> : <> Sesgo Monte Carlo: media de FE menos ρ. Cada celda es una simulación independiente con {REPS} réplicas de {N} unidades. Pulsa una celda para ver las distribuciones; más intensidad indica mayor magnitud del sesgo.</>}</p>
    <div style={{display:'grid',gridTemplateColumns:'3.4rem repeat(5, minmax(0, 1fr))',gap:'.2rem',alignItems:'stretch',minWidth:0}} aria-label={english ? "Bias by persistence and number of periods" : "Sesgo por persistencia y número de periodos"}>
      <div style={{fontSize:'.75rem',color:'var(--ink-2)',alignSelf:'center'}}>ρ / T</div>
      {PERIODS.map(t => <div key={t} style={{textAlign:'center',fontSize:'.8rem',color:'var(--ink-2)'}}>{t}</div>)}
      {PERSISTENCE.map((r, i) => [
        <div key={'r' + i} style={{fontSize:'.8rem',color:'var(--ink-2)',alignSelf:'center'}}>{num(r, 1)}</div>,
        ...PERIODS.map((t, j) => {
          const bias = map[i][j], selected = i === row && j === column;
          const color = bias < 0 ? 'var(--viz-2)' : 'var(--viz-1)';
          const intensity = r2(Math.min(35, 6 + Math.abs(bias) * 75));
          return <button key={t} type="button" aria-pressed={selected} aria-label={'T ' + t + ', rho ' + num(r, 1) + (english ? ', bias ' : ', sesgo ') + num(bias, 3)}
            onClick={() => { setRow(i); setColumn(j); }}
            style={{minWidth:0,padding:'.48rem 0',fontSize:'.75rem',cursor:'pointer',color:'var(--ink)',background:`color-mix(in srgb, ${color} ${intensity}%, transparent)`,border:selected?'2px solid var(--ink)':'1px solid var(--line)',borderRadius:'.25rem'}}>{num(bias, 2)}</button>;
        })
      ])}
    </div>
    <p style={paragraph}>{english ? <> Curves: fraction of {REPS} replicates per interval. Dashed line marks ρ. Outside axis [{num(lower,1)}, {num(upper,1)}]: FE {outside(result.within)} and GMM {outside(result.bond)}. GMM replicates unresolved due to numerical singularity: {result.singular}; they are reported and excluded from medians.</> : <> Curvas: fracción de las {REPS} réplicas por intervalo. La línea discontinua marca ρ. Fuera del eje [{num(lower,1)}, {num(upper,1)}]: FE {outside(result.within)} y GMM {outside(result.bond)}. Réplicas GMM sin resolver por singularidad numérica: {result.singular}; no se ocultan ni se incluyen en las medianas.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="220" viewBox={'0 0 ' + width + ' 220'} role="img" aria-label={english ? "Simulated fixed-effects and Arellano–Bond distributions" : "Distribuciones simuladas de efectos fijos y Arellano Bond"}>
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)" />
        <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--line)" />
        <line x1={r2(sx(rho))} x2={r2(sx(rho))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="5 4" />
        <path d={path(hFE)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
        <path d={path(hAB)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" />
        <text x={left-4} y={top+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(ymax,2)}</text>
        <text x={left-4} y={bottom} textAnchor="end" fontSize="10" fill="var(--ink-2)">0</text>
        {[lower,0,1,upper].map(v => <text key={v} x={r2(sx(v))} y={bottom+16} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(v,1)}</text>)}
        <text x={r2((left+right)/2)} y="216" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{english ? 'Estimate of ρ' : 'Estimación de ρ'}</text>
      </svg>
    </div>
    <Legend items={[{label:english ? 'Fixed effects' : 'Efectos fijos',color:'var(--viz-1)'},{label:english ? 'One-step Arellano–Bond' : 'Arellano-Bond, una etapa',color:'var(--viz-2)'}]} />
    <p style={paragraph}>{english ? "Simulated model: yᵢₜ = αᵢ + ρyᵢ,ₜ₋₁ + uᵢₜ, with independent standard normal αᵢ and errors. Initialize yᵢ₀ = αᵢ/(1−ρ) + vᵢ/√(1−ρ²), with independent standard normal vᵢ. FE uses t=1,…,T. Each difference at t=2,…,T uses instrument yᵢ,ₜ₋₂, with a column for each period." : <> Modelo simulado: yᵢₜ = αᵢ + ρyᵢ,ₜ₋₁ + uᵢₜ, con αᵢ y errores normales estándar independientes. Se inicia en yᵢ₀ = αᵢ/(1−ρ) + vᵢ/√(1−ρ²), con vᵢ normal estándar independiente. FE usa t=1,…,T. Cada diferencia de t=2,…,T emplea como instrumento yᵢ,ₜ₋₂, con una columna específica por periodo.</>}</p>
    <p style={paragraph}>{english ? "One-step GMM uses weight [ΣZᵢᵀHZᵢ]⁻¹, where H has 2 on the diagonal and −1 on adjacent diagonals, the covariance of differenced errors under this model. Independent disturbances ensure population moments, but instruments can be weak with short T or high ρ. Finite-sample variance and tails can be large; these results do not guarantee absence of bias in a particular sample." : <> GMM de una etapa usa el peso [ΣZᵢᵀHZᵢ]⁻¹, donde H tiene 2 en la diagonal y −1 en las adyacentes, la covarianza de los errores diferenciados bajo este modelo. Las perturbaciones independientes garantizan los momentos en población, pero con T corto o ρ alto los instrumentos pueden ser débiles. La varianza finita y las colas pueden ser grandes; estos resultados no garantizan ausencia de sesgo en una muestra concreta.</>}</p>
  </Widget>;
}
