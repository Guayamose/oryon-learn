import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, r2, rng } from '@/widgets/kit';

type Matrix = number[][];
const D = 4;
const Q: Matrix = [[1, 1, 1, 1], [1, -1, 1, -1], [1, 1, -1, -1], [1, -1, -1, 1]].map((row) => row.map((x) => x / 2));
// c_sjt(4-r, -1), percentil asintótico 95 %, sin términos deterministas.
const TRACE_CRITICAL = [40.1749, 24.2761, 12.3212, 4.1296];

const zeros = () => Array.from({ length: D }, () => Array<number>(D).fill(0));

/** VECM sin deterministas con q=1. Los modos con índice menor que rank son estacionarios. */
export function simulateJohansen(rank: number, n: number, seed: number): Matrix {
  const random = rng(seed);
  let previous = Array<number>(D).fill(0);
  let current = Array<number>(D).fill(0);
  const observations: Matrix = [Array<number>(D).fill(0), Array<number>(D).fill(0)];
  for (let t = 2; t < n; t++) {
    const next = current.map((value, i) => value + 0.2 * (value - previous[i]) - (i < rank ? 0.3 * value : 0) + random.normal());
    observations.push(Q.map((row) => row.reduce((sum, coefficient, i) => sum + coefficient * next[i], 0)));
    previous = current;
    current = next;
  }
  return observations;
}

function cholesky(matrix: Matrix): Matrix {
  const lower = zeros();
  for (let i = 0; i < D; i++) for (let j = 0; j <= i; j++) {
    let value = matrix[i][j];
    for (let k = 0; k < j; k++) value -= lower[i][k] * lower[j][k];
    if (i === j) {
      if (!(value > 1e-12)) throw new Error('Matriz singular: genera otra muestra.');
      lower[i][j] = Math.sqrt(value);
    } else lower[i][j] = value / lower[j][j];
  }
  return lower;
}

function solveLower(lower: Matrix, vector: number[]): number[] {
  const answer = Array<number>(D).fill(0);
  for (let i = 0; i < D; i++) {
    let value = vector[i];
    for (let j = 0; j < i; j++) value -= lower[i][j] * answer[j];
    answer[i] = value / lower[i][i];
  }
  return answer;
}

function solvePositive(lower: Matrix, vector: number[]): number[] {
  const forward = solveLower(lower, vector);
  const answer = Array<number>(D).fill(0);
  for (let i = D - 1; i >= 0; i--) {
    let value = forward[i];
    for (let j = i + 1; j < D; j++) value -= lower[j][i] * answer[j];
    answer[i] = value / lower[i][i];
  }
  return answer;
}

/** Autovalores de matriz simétrica por rotaciones de Jacobi. */
function symmetricEigenvalues(matrix: Matrix): number[] {
  const a = matrix.map((row) => [...row]);
  let converged = false;
  for (let iteration = 0; iteration < 120; iteration++) {
    let p = 0; let q = 1;
    for (let i = 0; i < D; i++) for (let j = i + 1; j < D; j++) if (Math.abs(a[i][j]) > Math.abs(a[p][q])) { p = i; q = j; }
    if (Math.abs(a[p][q]) < 1e-13) { converged = true; break; }
    const theta = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
    const c = Math.cos(theta); const s = Math.sin(theta);
    const app = a[p][p]; const aqq = a[q][q]; const apq = a[p][q];
    a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    a[p][q] = 0; a[q][p] = 0;
    for (let i = 0; i < D; i++) if (i !== p && i !== q) {
      const aip = a[i][p]; const aiq = a[i][q];
      a[i][p] = a[p][i] = c * aip - s * aiq;
      a[i][q] = a[q][i] = s * aip + c * aiq;
    }
  }
  if (!converged) throw new Error('El cálculo de autovalores no ha convergido.');
  return a.map((row, i) => row[i]).sort((a0, b0) => b0 - a0).map((value) => {
    if (value < -1e-10 || value >= 1) throw new Error('Correlación canónica fuera de rango; genera otra muestra.');
    return Math.max(0, value);
  });
}

/** Residuos de ΔY_t e Y_{t-1} frente a ΔY_{t-1}; no se ajusta constante. */
export function johansenNoDeterministics(data: Matrix) {
  const tCount = data.length - 2;
  const z: Matrix = []; const delta: Matrix = []; const level: Matrix = [];
  for (let t = 2; t < data.length; t++) {
    z.push(data[t - 1].map((value, i) => value - data[t - 2][i]));
    delta.push(data[t].map((value, i) => value - data[t - 1][i]));
    level.push([...data[t - 1]]);
  }
  const zz = zeros(); const zd = zeros(); const zl = zeros();
  for (let t = 0; t < tCount; t++) for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) {
    zz[i][j] += z[t][i] * z[t][j];
    zd[i][j] += z[t][i] * delta[t][j];
    zl[i][j] += z[t][i] * level[t][j];
  }
  const lz = cholesky(zz);
  const bd = Array.from({ length: D }, (_, j) => solvePositive(lz, zd.map((row) => row[j])));
  const bl = Array.from({ length: D }, (_, j) => solvePositive(lz, zl.map((row) => row[j])));
  const s00 = zeros(); const s11 = zeros(); const s10 = zeros();
  for (let t = 0; t < tCount; t++) {
    const r0 = delta[t].map((value, j) => value - z[t].reduce((sum, item, i) => sum + item * bd[j][i], 0));
    const r1 = level[t].map((value, j) => value - z[t].reduce((sum, item, i) => sum + item * bl[j][i], 0));
    for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) {
      s00[i][j] += r0[i] * r0[j] / tCount;
      s11[i][j] += r1[i] * r1[j] / tCount;
      s10[i][j] += r1[i] * r0[j] / tCount;
    }
  }
  const l0 = cholesky(s00); const l1 = cholesky(s11);
  const leftColumns = Array.from({ length: D }, (_, j) => solveLower(l1, s10.map((row) => row[j])));
  const whitened = Array.from({ length: D }, (_, i) => solveLower(l0, leftColumns.map((column) => column[i])));
  const product = Array.from({ length: D }, (_, i) => Array.from({ length: D }, (_, j) => whitened[i].reduce((sum, value, k) => sum + value * whitened[j][k], 0)));
  const eigenvalues = symmetricEigenvalues(product);
  const trace = eigenvalues.map((_, rank) => -tCount * eigenvalues.slice(rank).reduce((sum, value) => sum + Math.log1p(-value), 0));
  const firstNonReject = trace.findIndex((value, i) => value <= TRACE_CRITICAL[i]);
  return { eigenvalues, trace, effectiveN: tCount, estimatedRank: firstNonReject < 0 ? D : firstNonReject };
}

export default function JohansenEigenvalues({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [rank, setRank] = useState(2);
  const [n, setN] = useState(200);
  const [seed, setSeed] = useState(2617);
  const result = useMemo(() => {
    try { return { value: johansenNoDeterministics(simulateJohansen(rank, n, seed)), error: '' }; }
    catch (error) { return { value: null, error: error instanceof Error ? error.message : 'No se ha podido calcular la muestra.' }; }
  }, [rank, n, seed]);
  const value = result.value;
  const maxTrace = value ? Math.max(...value.trace, ...TRACE_CRITICAL) * 1.05 : 1;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el rango y el tamaño muestral. Genera otra muestra y observa cuándo el contraste secuencial se equivoca.")} onReset={() => { setRank(2); setN(200); setSeed(2617); }} controls={<>
    <Slider label={tr("Rango verdadero de Π")} value={rank} min={0} max={4} step={1} onChange={setRank} />
    <Slider label={tr("Observaciones n")} value={n} min={80} max={800} step={20} onChange={setN} />
    <button type="button" onClick={() => setSeed((previous) => previous + 1)} style={{ color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: '0.35rem', padding: '0.5rem 0.8rem', cursor: 'pointer' }}>{""}{tr("Generar otra muestra")}{""}</button>
  </>} readouts={<>
    <Readout label={tr("Rango verdadero")} value={String(rank)} />
    <Readout label={tr("Rango estimado por traza")} value={value ? String(value.estimatedRank) : tr("No disponible")} />
    <Readout label={tr("Filas efectivas T")} value={value ? String(value.effectiveN) : tr("No disponible")} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    {!value ? <p style={paragraph}>{tr(result.error)}</p> : <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.2rem', padding: '0.3rem' }}>
        <section aria-label={tr("Correlaciones canónicas al cuadrado")}>
          <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 700, margin: '0 0 0.7rem' }}>{""}{tr("Autovalores λ: correlaciones canónicas al cuadrado")}{""}</p>
          {value.eigenvalues.map((eigen, i) => <div key={i} style={{ marginBottom: '0.65rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}><span>λ{i + 1}</span><span>{num(eigen, 3)}</span></div>
            <div role="img" aria-label={`${en ? "Eigenvalue" : "Autovalor"} ${i + 1}: ${num(eigen, 3)}, ${en ? "scale from zero to one" : "escala de cero a uno"}`} style={{ height: '0.7rem', background: 'var(--line)', borderRadius: '0.25rem', overflow: 'hidden' }}><div style={{ height: '100%', width: `${r2(100 * eigen)}%`, background: 'var(--viz-1)' }} /></div>
          </div>)}
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Las barras comparten la escala de 0 a 1.")}{""}</div>
        </section>
        <section aria-label={tr("Pruebas de traza")}>
          <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 700, margin: '0 0 0.7rem' }}>{""}{tr("Traza frente al valor crítico asintótico del 5 %")}{""}</p>
          {value.trace.map((statistic, i) => <div key={i} style={{ marginBottom: '0.65rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: '0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}><span>{""}{tr("H₀: rango ≤")}{" "}{i}{i > value.estimatedRank ? tr(" · fuera de secuencia") : ''}</span><span>{num(statistic, 2)} / {num(TRACE_CRITICAL[i], 2)}</span></div>
            <div role="img" aria-label={`${en ? "Rank up to" : "Rango hasta"} ${i}: ${en ? "statistic" : "estadístico"} ${num(statistic, 2)}, ${en ? "critical value" : "valor crítico"} ${num(TRACE_CRITICAL[i], 2)}`} style={{ height: '0.7rem', background: 'var(--line)', borderRadius: '0.25rem', position: 'relative' }}>
              <div style={{ height: '100%', width: `${r2(100 * statistic / maxTrace)}%`, background: 'var(--viz-3)', borderRadius: '0.25rem' }} />
              <div style={{ position: 'absolute', top: '-0.18rem', bottom: '-0.18rem', left: `${r2(100 * TRACE_CRITICAL[i] / maxTrace)}%`, width: '2px', background: 'var(--ink)' }} />
            </div>
          </div>)}
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Barra: estadístico. Marca: crítico. Los números son estadístico / crítico.")}{""}</div>
        </section>
      </div>
      <p style={paragraph}>{""}{tr("Se empieza por rango 0 y se rechaza cuando la barra supera la marca. El rango estimado es el primer valor que no se rechaza; si se rechazan los cuatro, es 4. Las pruebas posteriores a la primera no rechazable se muestran solo como información.")}{" "}{rank === 4 ? tr("Con rango verdadero 4, todos los modos del sistema son estacionarios.") : en ? `With true rank ${rank}, there are ${4 - rank} unit-root modes.` : `Con rango verdadero ${rank}, hay ${4 - rank} modos de raíz unitaria.`}</p>
    </>}
    <p style={paragraph}>{""}{tr("Modelo generado: en cuatro modos independientes, Δzₜ = −0,3 D zₜ₋₁ + 0,2 Δzₜ₋₁ + εₜ, con D diagonal y unos en los primeros r puestos, εₜ normal estándar, z₀ = z₁ = 0. Las series observadas son Yₜ = Qzₜ, donde Q es la matriz de Hadamard de orden cuatro dividida entre 2, con filas (++++) , (+−+−), (++−−), (+−−+). Cada muestra es reproducible por su semilla.")}{""}</p>
    <p style={paragraph}>{""}{tr("Se eliminan de ΔYₜ y Yₜ₋₁ las proyecciones sobre ΔYₜ₋₁, sin constante ni tendencia. Los autovalores proceden de las correlaciones canónicas entre ambos residuos y τ(r) = −T Σᵢ₌ᵣ₊₁⁴ log(1 − λᵢ), con T = n − 2. El rango 4 corresponde a un sistema estacionario; con rango menor hay tendencias estocásticas. Las condiciones iniciales generan un transitorio.")}{""}</p>
    <p style={paragraph}>{""}{tr("Los críticos son asintóticos, para cuatro variables, sin términos deterministas y con un retardo en diferencias. En muestras finitas el nivel real puede diferir del 5 %, y el rango seleccionado puede ser erróneo; cambiar la especificación determinista exige otros críticos. Fuente:")}{" "}<a href="https://github.com/statsmodels/statsmodels/blob/main/statsmodels/tsa/coint_tables.py" target="_blank" rel="noreferrer">{""}{tr("tablas de Johansen de statsmodels")}{""}</a> (c_sjt, det_order = −1).</p>
  </Widget>;
}
