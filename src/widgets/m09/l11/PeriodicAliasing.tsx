import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, FunctionGraph, Segment, PointMark, Label, Slider, Readout, LiveTex, Legend, useNarrow, num } from '@/widgets/kit';

/*
  Interactivo extra de m09-l11: por qué el trapecio periódico converge exponencialmente.
  Pregunta: ¿qué parte de f ve la regla del trapecio con N puntos y cuál se le escapa?
  Modelo explícito: el núcleo de Poisson f(θ) = (1 − ρ²)/(1 − 2ρ cos θ + ρ²) tiene coeficientes de Fourier
  c_k = ρ^|k| e integral 2π. La regla con N puntos suma exactamente los c_k con k múltiplo de N, así que su
  error es 2π Σ_{j≠0} ρ^{|j|N} = 4π ρ^N / (1 − ρ^N). El widget calcula T_N sumando f en los nodos y lo compara
  con esa fórmula; los tallos de abajo son los c_k exactos.
*/

const KMAX = 40;

export default function PeriodicAliasing({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.5);
  const [N, setN] = useState(8);
  const f = (t: number) => (1 - rho * rho) / (1 - 2 * rho * Math.cos(t) + rho * rho);
  let T = 0;
  for (let j = 0; j < N; j++) T += f((2 * Math.PI * j) / N);
  T *= (2 * Math.PI) / N;
  const err = Math.abs(T - 2 * Math.PI);
  const formula = (4 * Math.PI * rho ** N) / (1 - rho ** N);
  const ymax = (1 + rho) / (1 - rho);
  const lo = -16;
  const kmax = narrow ? 24 : KMAX;

  return (
    <Widget locale={locale}
      onReset={() => {
        setRho(0.5);
        setN(8);
      }}
      hint={tr("Sube N: los tallos naranjas (las frecuencias que se confunden con la constante) se alejan del centro y su altura cae como ρᴺ. Acerca ρ a 1 y mira cuántos puntos hacen falta.", "Increase N: the orange stems (frequencies aliased with the constant) move away from the center and their height falls as ρᴺ. Move ρ toward 1 and see how many points are needed.")}
      controls={
        <>
          <LiveTex tex={String.raw`f(\theta) = \frac{1 - \rho^2}{1 - 2\rho\cos\theta + \rho^2} = \sum_{k} \rho^{\abs{k}} e^{ik\theta}`} />
          <Slider label={tr("$\\rho$ (polos en $\\abs{\\operatorname{Im}\\theta} = -\\ln\\rho$)", "$\\rho$ (poles at $\\abs{\\operatorname{Im}\\theta} = -\\ln\\rho$)")} value={rho} min={0.1} max={0.95} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />
          <Slider label={tr("Puntos $N$", "Points $N$")} value={N} min={1} max={40} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Error medido $\\abs{T_N - 2\\pi}$", "Measured error $\\abs{T_N - 2\\pi}$")} value={err < 1e-15 ? '< 1e−15' : err.toExponential(2).replace('-', '−')} emphasis />
          <Readout label={tr("Fórmula $4\\pi\\rho^N/(1 - \\rho^N)$", "Formula $4\\pi\\rho^N/(1 - \\rho^N)$")} value={formula.toExponential(2).replace('-', '−')} />
          <Readout label={tr("Cifras ganadas por punto, $-\\log_{10}\\rho$", "Digits gained per point, $-\\log_{10}\\rho$")} value={num(-Math.log10(rho), 3)} />
        </>
      }
    >
      <Plot x={[-0.25, 2 * Math.PI]} y={[-0.16 * ymax, ymax * 1.05]} equal={false} height={narrow ? 150 : 170} grid={false} ticks={false} axes={false} ariaLabel={tr("Integrando periódico y nodos del trapecio", "Periodic integrand and trapezoid nodes")}>
        <Segment from={[0, 0]} to={[2 * Math.PI, 0]} color="var(--viz-axis)" width={1.25} />
        {[0, 1, 2, 3, 4].map((q) => (
          <Label key={q} at={[(q * Math.PI) / 2, -0.09 * ymax]} tex={['0', String.raw`\pi/2`, String.raw`\pi`, String.raw`3\pi/2`, String.raw`2\pi`][q]} size={11} />
        ))}
        <FunctionGraph f={f} color="var(--ink-2)" width={2} samples={500} />
        {Array.from({ length: N }, (_, j) => {
          const t = (2 * Math.PI * j) / N;
          return <PointMark key={j} at={[t, f(t)]} color="var(--viz-1)" r={N > 24 ? 2.6 : 3.6} />;
        })}
      </Plot>
      <div style={{ font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem' }}>{tr("|c_k| en escala logarítmica frente a la frecuencia k", "|c_k| on a log scale versus frequency k")}</div>
      <Plot x={[-kmax - 6, kmax + 1]} y={[-2.4, -lo + 1]} equal={false} height={narrow ? 150 : 170} grid={false} ticks={false} axes={false} ariaLabel={tr("Coeficientes de Fourier y frecuencias que se confunden con la constante", "Fourier coefficients and frequencies aliased with the constant")}>
        {[0, 8, 16].map((y) => (
          <g key={y}>
            <Segment from={[-kmax - 1, y]} to={[kmax + 1, y]} color="var(--ink-3)" width={1} dashed opacity={0.45} />
            <Label at={[-kmax - 3.5, y]} text={y === 16 ? '1' : y === 8 ? '1e−8' : '1e−16'} size={10} />
          </g>
        ))}
        {[-kmax, -kmax / 2, 0, kmax / 2, kmax].map((k) => (
          <Label key={`k${k}`} at={[k, -1.4]} text={String(k).replace('-', '−')} size={10} />
        ))}
        {Array.from({ length: 2 * kmax + 1 }, (_, i) => {
          const k = i - kmax;
          const v = Math.max(lo, Math.abs(k) * Math.log10(rho)) - lo;
          const alias = k !== 0 && k % N === 0;
          const col = k === 0 ? 'var(--viz-3)' : alias ? 'var(--viz-2)' : 'var(--ink-3)';
          return (
            <g key={k}>
              <Segment from={[k, 0]} to={[k, v]} color={col} width={alias || k === 0 ? 2.2 : 1} opacity={alias || k === 0 ? 1 : 0.6} />
              {(alias || k === 0) && <PointMark at={[k, v]} color={col} r={3} />}
            </g>
          );
        })}
      </Plot>
      <Legend
        items={[
          { label: tr('$c_0$: la integral es $2\\pi c_0$', '$c_0$: the integral is $2\\pi c_0$'), color: 'var(--viz-3)', kind: 'dot' },
          { label: tr("$c_{jN}$: se suman a $c_0$ (aliasing), son el error", "$c_{jN}$: added to $c_0$ (aliasing), forming the error"), color: 'var(--viz-2)', kind: 'dot' },
          { label: tr("el resto: la regla los integra exactamente a 0", "the rest: the rule integrates them exactly to 0"), color: 'var(--ink-3)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
