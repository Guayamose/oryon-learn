import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Histogram, LineChart, num, useNarrow } from '@/widgets/kit';
import { gaussianSingularValues, mpSingularDensity } from './lib';

/*
  Interactivo 2 de m13-l16: el valor singular que se desploma.
  Pregunta: ¿por qué la varianza del interpolador de mínima norma explota exactamente en p = n?
  Se muestrea X ∈ R^{n×p} con entradas N(0, 1) (n = 200, p = γn) y se calculan sus min(n, p) valores singulares.
  Izquierda: histograma de s/√n con la densidad de Marchenko-Pastur trasladada a valores singulares,
  g(u) = 2u f_MP(u²), de soporte [|1 − √γ|, 1 + √γ]. Derecha: Σ 1/sᵢ², que es E‖ŵ − w‖²/σ² (parte de varianza
  del estimador de mínimos cuadrados o de mínima norma), frente a γ: curva asintótica γ/(1 − γ) y 1/(γ − 1),
  y los valores de las matrices muestreadas.
*/

const N = 200;
const C_HIST = 'var(--viz-1)';
const C_MP = 'var(--viz-2)';
const C_SAMPLE = 'var(--viz-5)';

export default function SmallestSingularValue({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const narrow = useNarrow();
  const [lg, setLg] = useState(Math.log10(0.5));
  const [seed, setSeed] = useState(1);
  const [visited, setVisited] = useState<[number, number][]>([]);
  const [sv, setSv] = useState<Float64Array | null>(null);
  const gamma = 10 ** lg;
  const p = Math.max(1, Math.round(gamma * N));
  const g = p / N;

  useEffect(() => {
    // en el cliente (la descomposición de una gramiana 200 × 200 tarda unos milisegundos)
    setSv(gaussianSingularValues(N, p, 7919 * seed + p));
  }, [p, seed]);

  const stats = useMemo(() => {
    if (!sv) return null;
    const m = sv.length;
    const smin = sv[0];
    const smax = sv[m - 1];
    let inv = 0;
    for (const s of sv) inv += 1 / (s * s);
    inv /= N; // Σ 1/s_raw² con s_raw = √n · s
    return { smin, smax, inv, share: 1 / (smin * smin) / N / inv };
  }, [sv]);

  useEffect(() => {
    if (!stats) return;
    setVisited((v) => [...v.filter((q) => Math.abs(q[0] - g) > 1e-9), [g, stats.inv] as [number, number]].slice(-150));
  }, [stats, g]);

  const lo = Math.abs(1 - Math.sqrt(g));
  const hi = 1 + Math.sqrt(g);
  const theory: [number, number][] = [];
  const theory2: [number, number][] = [];
  for (let i = 0; i <= 200; i++) {
    const x = 10 ** (-1 + (2 * i) / 200);
    if (x < 0.985) theory.push([x, x / (1 - x)]);
    if (x > 1.015) theory2.push([x, 1 / (x - 1)]);
  }
  const sorted = [...visited].sort((a, b) => a[0] - b[0]);
  const exactVal = p <= N - 2 ? p / (N - p - 1) : p >= N + 2 ? N / (p - N - 1) : Infinity;
  const kappa = stats ? stats.smax / stats.smin : 0;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setLg(Math.log10(0.5));
        setSeed(1);
        setVisited([]);
      }}
      hint={tr("Lleva $\\gamma = p/n$ hacia 1 desde los dos lados y mira el borde izquierdo del histograma.", "Move $\\gamma = p/n$ toward 1 from both sides and observe the histogram's left edge.")}
      controls={
        <>
          <Slider label="$\gamma = p/n$" value={lg} min={-1} max={1} step={0.005} onChange={setLg} format={() => `${num(g, 3)}  (p = ${p}, n = ${N})`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Nueva matriz", "New matrix")}</Button>
        </>
      }
      readouts={
        stats ? (
          <>
            <Readout label={tr("Menor $s/\\sqrt{n}$ medido  /  borde $|1 - \\sqrt{\\gamma}|$", "Smallest measured $s/\\sqrt{n}$ / edge $|1 - \\sqrt{\\gamma}|$")} value={`${num(stats.smin, 4)}  /  ${num(lo, 4)}`} emphasis />
            <Readout label={tr("Número de condición $\\kappa(\\mat{X}) = s_{\\max}/s_{\\min}$", "Condition number $\\kappa(\\mat{X}) = s_{\\max}/s_{\\min}$")} value={kappa > 1e4 ? kappa.toExponential(1).replace('+', '') : num(kappa, 1)} />
            <Readout label={tr("$\\sum_i 1/s_i^2$ (varianza con $\\sigma = 1$)", "$\\sum_i 1/s_i^2$ (variance with $\\sigma = 1$)")} value={stats.inv > 1e4 ? stats.inv.toExponential(1).replace('+', '') : num(stats.inv, 3)} color={C_SAMPLE} />
            <Readout label={tr("Esperanza exacta en $n = 200$", "Exact expectation at $n = 200$")} value={Number.isFinite(exactVal) ? num(exactVal, 3) : '∞'} />
            <Readout label={tr("Parte de la suma que aporta $s_{\\min}$", "Fraction of sum contributed by $s_{\\min}$")} value={`${num(100 * stats.share, 1)} %`} />
            {Math.abs(p - N) <= 3 && (
              <Callout tone="warn">
                <RichText text={tr("En $p \\approx n$ el soporte toca el cero: el menor valor singular es del orden de $n^{-1/2}$ (en unidades de $\\sqrt{n}$, de $1/n$) y él solo domina la varianza.", "At $p \\approx n$ the support touches zero: the smallest singular value is of order $n^{-1/2}$ (in units of $\\sqrt{n}$, of order $1/n$) and alone dominates variance.")} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label={tr("Estado", "Status")} value={tr("calculando…", "computing…")} />
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start', minHeight: 280 }}>
        <div style={{ minWidth: 0 }}>
          {sv && (
            <Histogram
              values={Array.from(sv)}
              bins={30}
              density
              domain={[0, hi + 0.15]}
              color={C_HIST}
              name={`${sv.length}${tr(" valores singulares / √n", " singular values / √n")}`}
              overlay={{ f: (u) => mpSingularDensity(u, g), name: 'Marchenko-Pastur', color: C_MP }}
              x={{ label: 's / √n' }}
              height={narrow ? 230 : 270}
            />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 230 : 270}
            marker={g}
            endDots={false}
            series={[
              { name: 'γ/(1 − γ)', points: theory, color: 'var(--ink-2)' },
              { name: '1/(γ − 1)', points: theory2, color: 'var(--ink-2)', dashed: true },
              { name: tr("matrices muestreadas", "sampled matrices"), points: sorted.map(([a, b]) => [a, Math.min(b, 1e3)] as [number, number]), color: C_SAMPLE },
              ...(stats ? [{ name: tr("esta matriz", "this matrix"), points: [[g / 1.18, Math.min(stats.inv, 1e3)], [g * 1.18, Math.min(stats.inv, 1e3)]] as [number, number][], color: 'var(--viz-8)' }] : []),
            ]}
            x={{ label: 'γ = p/n (log)', log: true, domain: [0.1, 10] }}
            y={{ label: 'Σ 1/sᵢ²', log: true, domain: [0.01, 1e3] }}
          />
        </div>
      </div>
    </Widget>
  );
}
