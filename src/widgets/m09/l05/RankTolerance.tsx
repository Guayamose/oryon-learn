import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, useNarrow } from '@/widgets/kit';
import LogChart from './LogChart';
import { householderQR, formQ, matmul, transpose, normalGen, svdJacobi, sci, pow10, ClientOnly, type Mat } from './lib';

/*
  Interactivo 5 de m09-l05: la tolerancia de rango frente al ruido.
  Pregunta: ¿qué valores singulares hay que descartar en un problema de rango deficiente y qué tiene que ver
  la tolerancia con el ruido de los datos?
  Modelo explícito: A = U diag(σ) Vᵀ de 40 × 10 con σᵢ = 10^(−4(i−1)/3) (de 1 a 10⁻¹²), x_verdad = V·1/√10
  (componente 1/√10 sobre cada vᵢ), b = A x_verdad + δ e con e normal estándar fijo (semilla 3).
  Así |uᵢᵀb| ≈ σᵢ/√10 + δ|uᵢᵀe|: la señal decae con σᵢ y el ruido no. El lector mueve δ y la tolerancia relativa;
  la gráfica de Picard muestra σᵢ, |uᵢᵀb| y |uᵢᵀb|/σᵢ; la segunda, el error de la SVD truncada frente a la
  tolerancia, con el corte por defecto de np.linalg.lstsq (ε·max(m, n)) marcado.
*/

const M = 40;
const N = 10;
const SIG = Array.from({ length: N }, (_, i) => 10 ** ((-4 * i) / 3));
const C_SIG = 'var(--ink-2)';
const C_UB = 'var(--viz-1)';
const C_X = 'var(--viz-2)';
const DEFAULT_TOL = 2 ** -52 * M;

function orthonormal(m: number, n: number, g: () => number): Mat {
  return formQ(householderQR(Array.from({ length: m }, () => Array.from({ length: n }, () => g()))));
}

const MODEL = (() => {
  const g = normalGen(3);
  const U = orthonormal(M, N, g);
  const V = orthonormal(N, N, g);
  const A = matmul(
    U.map((r) => r.map((v, j) => v * SIG[j])),
    transpose(V),
  );
  const xTrue = V.map((r) => r.reduce((a, v) => a + v / Math.sqrt(N), 0));
  const b0 = A.map((r) => r.reduce((a, v, j) => a + v * xTrue[j], 0));
  const e = Array.from({ length: M }, () => g());
  return { A, xTrue, b0, e };
})();

function RankToleranceInner({ locale }: { locale: 'es' | 'en' }) {
  const english = locale === 'en';
  const [ld, setLd] = useState(-6); // log10 δ
  const [lt, setLt] = useState(Math.log10(DEFAULT_TOL)); // log10 tolerancia relativa
  const narrow = useNarrow();
  const delta = 10 ** ld;
  const tol = 10 ** lt;

  const sv = useMemo(() => {
    const b = MODEL.b0.map((v, i) => v + delta * MODEL.e[i]);
    const { s, U, V } = svdJacobi(MODEL.A, true);
    const Um = U as Mat;
    const Vm = V as Mat;
    const utb = s.map((_, j) => Um.reduce((a, r, i) => a + r[j] * b[i], 0));
    const coef = utb.map((c, j) => c / s[j]);
    // solución truncada para k = 0..N y su error
    const sol = (k: number) => Vm.map((row) => row.reduce((a, v, j) => a + (j < k ? v * coef[j] : 0), 0));
    const nx = Math.hypot(...MODEL.xTrue);
    const errK = Array.from({ length: N + 1 }, (_, k) => {
      const x = sol(k);
      return Math.hypot(...x.map((v, i) => v - MODEL.xTrue[i])) / nx;
    });
    const normK = Array.from({ length: N + 1 }, (_, k) => Math.hypot(...sol(k)));
    const resK = Array.from({ length: N + 1 }, (_, k) => {
      const x = sol(k);
      return Math.hypot(...MODEL.A.map((r, i) => r.reduce((a, v, j) => a + v * x[j], 0) - b[i]));
    });
    return { s, utb, coef, errK, normK, resK };
  }, [delta]);

  const rank = (t: number) => sv.s.filter((x) => x > t * sv.s[0]).length;
  const k = rank(tol);
  const kDef = rank(DEFAULT_TOL);
  const kBest = sv.errK.indexOf(Math.min(...sv.errK.slice(1)));
  const idx = sv.s.map((_, i) => i + 1);
  const errCurve: [number, number][] = [];
  for (let i = 0; i <= 160; i++) {
    const t = 10 ** (-17 + (i * 17) / 160);
    errCurve.push([t, sv.errK[rank(t)]]);
  }

  const status = english
    ? k > kBest
      ? { tone: 'warn' as const, text: `You retain ${k - kBest} singular value${k - kBest > 1 ? 's' : ''} below the noise: each contributes a $\\vb{u}_i\\T\\vb{e}\\,\\delta/\\sigma_i$ term that amplifies noise. Error ${sci(sv.errK[k])}.` }
      : k < kBest
        ? { tone: 'warn' as const, text: `You discard directions the data do determine: the solution loses its component along them (bias). Error ${sci(sv.errK[k])}.` }
        : { tone: 'good' as const, text: `Rank ${k}: you retain exactly the $\\sigma_i$ above the noise. Error ${sci(sv.errK[k])}, the minimum possible for this $\\delta$.` }
    : k > kBest
      ? { tone: 'warn' as const, text: `Conservas ${k - kBest} valor${k - kBest > 1 ? 'es' : ''} singular${k - kBest > 1 ? 'es' : ''} por debajo del ruido: cada uno aporta un término $\\vb{u}_i\\T\\vb{e}\\,\\delta/\\sigma_i$ que amplifica el ruido. Error ${sci(sv.errK[k])}.` }
      : k < kBest
        ? { tone: 'warn' as const, text: `Descartas direcciones que los datos sí determinan: la solución pierde su componente sobre ellas (sesgo). Error ${sci(sv.errK[k])}.` }
        : { tone: 'good' as const, text: `Rango ${k}: conservas justo los $\\sigma_i$ que están por encima del ruido. Error ${sci(sv.errK[k])}, el mínimo posible con este $\\delta$.` };

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setLd(-6);
        setLt(Math.log10(DEFAULT_TOL));
      }}
      hint={english ? 'Start with the default lstsq tolerance and increase it until the cutoff line is at the noise level.' : 'Empieza con la tolerancia por defecto de lstsq y súbela hasta que la línea de corte quede a la altura del ruido.'}
      controls={
        <>
          <Slider label={english ? 'Data noise $\\delta$' : 'Ruido $\\delta$ en los datos'} value={ld} min={-14} max={-1} step={0.25} onChange={setLd} format={(v) => pow10(v)} color={C_UB} />
          <Slider label={english ? 'Relative tolerance (rcond)' : 'Tolerancia relativa (rcond)'} value={lt} min={-17} max={0} step={0.25} onChange={setLt} format={(v) => pow10(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Numerical rank at this tolerance' : 'Rango numérico con esta tolerancia'} value={`${k} ${english ? 'of' : 'de'} ${N}`} emphasis />
          <Readout label={english ? 'Rank at default lstsq tolerance' : 'Rango con la tolerancia por defecto de lstsq'} value={`${kDef} (${english ? 'cutoff' : 'corte'} ${sci(DEFAULT_TOL)})`} />
          <Readout label={english ? 'Best rank for this noise' : 'Mejor rango para este ruido'} value={String(kBest)} />
          <Readout label={english ? 'Error $\\norm{\\hat{\\vb{x}} - \\vb{x}}/\\norm{\\vb{x}}$' : 'Error $\\norm{\\hat{\\vb{x}} - \\vb{x}}/\\norm{\\vb{x}}$'} value={sci(sv.errK[k])} />
          <Readout label={english ? '$\\norm{\\hat{\\vb{x}}}$ · residual' : '$\\norm{\\hat{\\vb{x}}}$ · residuo'} value={`${sci(sv.normK[k])} · ${sci(sv.resK[k])}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>{english ? 'Picard plot' : 'Gráfica de Picard'}</div>
          <LogChart
            height={narrow ? 250 : 290}
            ariaLabel={english ? 'Singular values, b coefficients and ratios versus index' : 'Valores singulares, coeficientes de b y cocientes frente al índice'}
            x={{ domain: [0.5, N + 0.5], label: english ? 'index i' : 'índice i', ticks: idx.filter((i) => !narrow || i % 2 === 1) }}
            y={{ domain: [1e-16, 1e6], label: english ? 'magnitude' : 'magnitud', step: 4 }}
            series={[
              { name: 'σᵢ', points: idx.map((i) => [i, sv.s[i - 1]] as [number, number]), color: C_SIG, kind: 'linedots' },
              { name: '|uᵢᵀb|', points: idx.map((i) => [i, Math.abs(sv.utb[i - 1])] as [number, number]), color: C_UB, kind: 'linedots' },
              { name: '|uᵢᵀb| / σᵢ', points: idx.map((i) => [i, Math.abs(sv.coef[i - 1])] as [number, number]), color: C_X, kind: 'linedots' },
            ]}
            rules={[
              { at: tol * sv.s[0], dir: 'h', label: english ? 'cutoff: tolerance × σ₁' : 'corte: tolerancia × σ₁', color: 'var(--ink)' },
              { at: delta, dir: 'h', label: english ? 'noise δ' : 'ruido δ', color: C_UB },
              { at: k + 0.5, dir: 'v', color: 'var(--ink-3)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>{english ? 'Truncated SVD error by tolerance' : 'Error de la SVD truncada según la tolerancia'}</div>
          <LogChart
            height={narrow ? 230 : 290}
            ariaLabel={english ? 'Relative solution error versus tolerance' : 'Error relativo de la solución frente a la tolerancia'}
            x={{ domain: [1e-17, 1], label: english ? 'relative tolerance' : 'tolerancia relativa', log: true }}
            y={{ domain: [1e-12, 1e10], label: '‖x̂ − x‖ / ‖x‖', step: 4 }}
            marker={tol}
            series={[{ name: 'error', points: errCurve, color: C_X }]}
            rules={[{ at: DEFAULT_TOL, dir: 'v', label: english ? 'default lstsq' : 'lstsq por defecto' }]}
          />
        </div>
      </div>
    </Widget>
  );
}

export default function RankTolerance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return (
    <ClientOnly minHeight={620}>
      <RankToleranceInner locale={locale} />
    </ClientOnly>
  );
}
