import { Fragment, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Segmented, Legend, num, pct, r2 } from '@/widgets/kit';

// Peso efectivo de cada parametrización expresado en unidades del objetivo normalizado de EDM:
// w(σ)·c_out(σ)², donde w es el peso que la pérdida simple da a un error en x₀.
const D = 0.5;
const NAMES = ['Datos (x₀)', 'Ruido (ε)', 'v', 'EDM'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)'];
function effectiveWeight(kind: number, s: number) {
  const s2 = s * s, d2 = D * D;
  if (kind === 0) return (s2 * d2) / (s2 + d2);
  if (kind === 1) return d2 / (s2 + d2);
  if (kind === 2) return (d2 * (1 + s2)) / (s2 + d2);
  return 1;
}

// Rejilla amplia para las integrales; la gráfica muestra solo [XMIN, XMAX].
const LMIN = -12, LMAX = 8, N = 2001;
const GRID = Array.from({ length: N }, (_, i) => LMIN + ((LMAX - LMIN) * i) / (N - 1));
const XMIN = -5, XMAX = 5.5;

// Calendario lineal de DDPM (β de 1e-4 a 0.02, 1000 pasos) con t uniforme:
// densidad de log σ como 1/(T−1) dividido por el salto de log σ entre tiempos consecutivos.
const DDPM = (() => {
  const T = 1000;
  let abar = 1;
  const logS: number[] = [];
  for (let i = 0; i < T; i++) {
    abar *= 1 - (1e-4 + ((0.02 - 1e-4) * i) / (T - 1));
    logS.push(0.5 * Math.log((1 - abar) / abar));
  }
  const mid: number[] = [], dens: number[] = [];
  for (let i = 0; i < T - 1; i++) {
    mid.push((logS[i] + logS[i + 1]) / 2);
    dens.push(1 / (T - 1) / (logS[i + 1] - logS[i]));
  }
  return { mid, dens };
})();
function ddpmDensity(l: number) {
  const { mid, dens } = DDPM;
  if (l < mid[0] || l > mid[mid.length - 1]) return 0;
  let lo = 0, hi = mid.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (mid[m] <= l) lo = m; else hi = m; }
  const f = (l - mid[lo]) / (mid[hi] - mid[lo]);
  return dens[lo] + f * (dens[hi] - dens[lo]);
}
const lognormal = (l: number, mu: number, sd: number) =>
  Math.exp(-0.5 * ((l - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

type Dist = 'lognormal' | 'ddpm';
function analyse(dist: Dist, mu: number, sd: number) {
  const p = GRID.map((l) => (dist === 'ddpm' ? ddpmDensity(l) : lognormal(l, mu, sd)));
  return NAMES.map((_, k) => {
    const f = GRID.map((l, i) => p[i] * effectiveWeight(k, Math.exp(l)));
    let area = 0, high = 0;
    for (let i = 1; i < N; i++) {
      const piece = ((f[i] + f[i - 1]) / 2) * (GRID[i] - GRID[i - 1]);
      area += piece;
      const cut = Math.log(D);
      if (GRID[i - 1] >= cut) high += piece;
      else if (GRID[i] > cut) high += (piece * (GRID[i] - cut)) / (GRID[i] - GRID[i - 1]);
    }
    const points = GRID.map((l, i) => ({ x: l, y: f[i] / area })).filter((q) => q.x >= XMIN - 1e-9 && q.x <= XMAX + 1e-9);
    return { area, share: high / area, points };
  });
}

const W = 480, H = 290, L = 44, R = 466, T0 = 28, B = 238;
const px = (x: number) => L + ((x - XMIN) / (XMAX - XMIN)) * (R - L);
const SIGMA_TICKS = [0.01, 0.1, 1, 10, 100];

export default function LossWeighting({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names = en ? ['Data (x₀)', 'Noise (ε)', 'v', 'EDM'] : NAMES;
  const [dist, setDist] = useState<Dist>('lognormal');
  const [mu, setMu] = useState(-1.2);
  const [sd, setSd] = useState(1.2);
  const [logS, setLogS] = useState(0.7);
  const curves = useMemo(() => analyse(dist, mu, sd), [dist, mu, sd]);
  const ymaxRaw = Math.max(...curves.map((c) => Math.max(...c.points.map((q) => q.y))));
  const ystep = ymaxRaw > 1.2 ? 0.5 : ymaxRaw > 0.6 ? 0.2 : 0.1;
  const ymax = Math.ceil((ymaxRaw * 1.05) / ystep) * ystep;
  const py = (y: number) => B - (y / ymax) * (B - T0);
  const yticks = Array.from({ length: Math.round(ymax / ystep) + 1 }, (_, i) => r2(i * ystep));
  const s = Math.exp(logS);
  const density = dist === 'ddpm' ? ddpmDensity(logS) : lognormal(logS, mu, sd);

  return (
    <Widget
      hint={en ? "Each curve integrates to 1: it shows the fraction of learning at each noise level. Switch to uniform t to see the DDPM distribution." : "Cada curva integra 1: muestra qué fracción del aprendizaje cae en cada nivel de ruido. Cambia a «t uniforme» para ver la distribución del DDPM."}
      onReset={() => { setDist('lognormal'); setMu(-1.2); setSd(1.2); setLogS(0.7); }}
      controls={<>
        <Segmented label={en ? "Training distribution of σ" : "Distribución de σ en entrenamiento"} value={dist} onChange={setDist}
          options={[{ value: 'lognormal', label: 'Lognormal' }, { value: 'ddpm', label: en ? 'uniform t (DDPM)' : 't uniforme (DDPM)' }]} />
        {dist === 'lognormal' && <>
          <Slider label={en ? "Mean of log σ" : "Media de log σ"} value={mu} min={-2} max={0} step={0.1} onChange={setMu} format={(v) => num(v, 1)} />
          <Slider label={en ? "Deviation of log σ" : "Desviación de log σ"} value={sd} min={0.5} max={2} step={0.1} onChange={setSd} format={(v) => num(v, 1)} />
        </>}
        <Slider label={en ? "Selected log σ" : "log σ seleccionado"} value={logS} min={-4.6} max={5} step={0.1} onChange={setLogS} format={(v) => num(v, 1)} />
      </>}
      readouts={<>
        <Readout label={en ? "Selected σ" : "σ seleccionado"} value={num(s, s < 1 ? 3 : 1)} emphasis />
        <Readout label={en ? "Density of log σ" : "Densidad de log σ"} value={num(density, 3)} />
      </>}
    >
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "Normalized effective weight of each parameterization versus noise level" : "Peso efectivo normalizado de cada parametrización frente al nivel de ruido"} style={{ width: '100%', maxHeight: 340 }}>
        {yticks.map((y) => (
          <g key={y}>
            <line x1={L} x2={R} y1={r2(py(y))} y2={r2(py(y))} stroke="var(--line)" strokeWidth={y === 0 ? 1.2 : 0.6} />
            <text x={L - 6} y={r2(py(y) + 4)} textAnchor="end" fontSize="12" fill="var(--ink-2)">{num(y, 1)}</text>
          </g>
        ))}
        {SIGMA_TICKS.map((t) => (
          <g key={t}>
            <line x1={r2(px(Math.log(t)))} x2={r2(px(Math.log(t)))} y1={B} y2={B + 5} stroke="var(--ink-2)" />
            <text x={r2(px(Math.log(t)))} y={B + 18} textAnchor="middle" fontSize="12" fill="var(--ink-2)">{t < 1 ? num(t, t < 0.1 ? 2 : 1) : String(t)}</text>
          </g>
        ))}
        <text x={r2((L + R) / 2)} y={H - 6} textAnchor="middle" fontSize="13" fill="var(--ink-2)">{en ? 'σ (logarithmic scale)' : 'σ (escala logarítmica)'}</text>
        <line x1={r2(px(Math.log(D)))} x2={r2(px(Math.log(D)))} y1={T0} y2={B} stroke="var(--ink-2)" strokeDasharray="2 4" />
        <text x={r2(px(Math.log(D)) - 4)} y={B - 6} textAnchor="end" fontSize="11" fill="var(--ink-2)">σ_data</text>
        <text x={L + 4} y={T0 - 6} fontSize="12" fill="var(--ink-2)">{en ? 'effective weight × density, normalized (area 1 in log σ)' : 'peso efectivo × densidad, normalizado (área 1 en log σ)'}</text>
        {curves.map((c, k) => (
          <polyline key={NAMES[k]} fill="none" stroke={COLORS[k]} strokeWidth={k === 3 ? 3 : 2.4} strokeLinejoin="round"
            points={c.points.filter((_, i) => i % 2 === 0).map((q) => `${r2(px(q.x))},${r2(py(q.y))}`).join(' ')} />
        ))}
        <line x1={r2(px(logS))} x2={r2(px(logS))} y1={T0} y2={B} stroke="var(--ink)" strokeDasharray="5 3" />
        {curves.map((c, k) => {
          const area = c.area;
          const y = (density * effectiveWeight(k, s)) / area;
          return y <= ymax ? <circle key={k} cx={r2(px(logS))} cy={r2(py(y))} r="4" fill={COLORS[k]} stroke="var(--surface)" strokeWidth="1.5" /> : null;
        })}
      </svg>
      <Legend items={names.map((n, k) => ({ label: n, color: COLORS[k] }))} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.25rem 0.75rem', fontSize: 'var(--text-sm)', marginTop: '0.5rem' }}>
        <span style={{ color: 'var(--ink-2)', minWidth: 0 }}>{en ? 'Parameterization' : 'Parametrización'}</span>
        <span style={{ color: 'var(--ink-2)', minWidth: 0 }}>{en ? 'Effective weight at σ' : 'Peso efectivo en σ'}</span>
        <span style={{ color: 'var(--ink-2)', minWidth: 0 }}>{en ? 'Mass with σ > σ_data' : 'Masa con σ > σ_data'}</span>
        {curves.map((c, k) => (
          <Fragment key={NAMES[k]}>
            <span style={{ color: COLORS[k], fontWeight: 600, minWidth: 0 }}>{names[k]}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 0 }}>{num(effectiveWeight(k, s), 3)}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 0 }}>{pct(c.share)}</span>
          </Fragment>
        ))}
      </div>
    </Widget>
  );
}
