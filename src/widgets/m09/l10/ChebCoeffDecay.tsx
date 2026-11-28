import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Curve, Segment, PointMark, Parametric, Polygon, Select, Slider, Readout, Callout, RichText, Legend, useNarrow, num, r2 } from '@/widgets/kit';
import { chebCoeffs, clenshaw, sci, PlotText, AxisText, useMounted } from './lib';

/*
  Interactivo 1 de m09-l10: el decaimiento de los coeficientes delata la suavidad.
  Pregunta: ¿qué dice la velocidad a la que caen los coeficientes de Chebyshev sobre la función?
  El lector elige f (con un par de polos ±iδ cuya distancia al intervalo controla, entera, |x|³, |x| o un salto)
  y el grado de truncado n. Arriba a la izquierda, f y f_n; a la derecha, el plano complejo con [−1, 1], los polos
  y la elipse de Bernstein E_ρ que pasa por ellos; abajo, log₁₀|a_k| frente a k con la recta de pendiente teórica
  (ρ^{−k} o k^{−ν−1}). Los coeficientes se calculan en vivo con la DCT en 512 puntos de Chebyshev (chebCoeffs en
  lib.ts), igual que la celda «Mini Chebfun» de la lección; la recta teórica sale de los teoremas del texto.
*/

type Key = 'pole' | 'entire' | 'abs3' | 'abs' | 'sign';
const N = 512;
const KMAX = 250;
const FLOOR = -17.5;

const FUNCS: Record<Key, { label: string; tex: string; nu?: number; note: string }> = {
  pole: { label: 'Polos en ±iδ', tex: String.raw`f(x) = \dfrac{1}{1 + (x/\delta)^2}`, note: 'analítica en el interior de la elipse que pasa por los polos' },
  entire: { label: 'Entera: eˣ sen 5x', tex: String.raw`f(x) = e^{x}\sin 5x`, note: 'entera: ninguna elipse la limita' },
  abs3: { label: '|x|³', tex: String.raw`f(x) = \abs{x}^3`, nu: 3, note: "f''' tiene un salto en 0" },
  abs: { label: '|x|', tex: String.raw`f(x) = \abs{x}`, nu: 1, note: "f' tiene un salto en 0" },
  sign: { label: 'Salto: sign(x)', tex: String.raw`f(x) = \operatorname{sign}(x)`, nu: 0, note: 'la propia f salta en 0' },
};

const fOf = (key: Key, d: number) => {
  switch (key) {
    case 'pole':
      return (x: number) => 1 / (1 + (x / d) * (x / d));
    case 'entire':
      return (x: number) => Math.exp(x) * Math.sin(5 * x);
    case 'abs3':
      return (x: number) => Math.abs(x) ** 3;
    case 'abs':
      return (x: number) => Math.abs(x);
    default:
      return (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);
  }
};

export default function ChebCoeffDecay({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [key, setKey] = useState<Key>('pole');
  const [delta, setDelta] = useState(0.3);
  const [n, setN] = useState(10);
  const narrow = useNarrow();

  const f = useMemo(() => fOf(key, delta), [key, delta]);
  const c = useMemo(() => chebCoeffs(f, N), [f]);
  const rho = key === 'pole' ? delta + Math.sqrt(1 + delta * delta) : key === 'entire' ? Infinity : 1;
  const info = FUNCS[key];

  // log10 |a_k| con suelo
  const logs = useMemo(() => c.slice(0, KMAX + 1).map((a) => Math.max(FLOOR, Math.log10(Math.abs(a) + 1e-300))), [c]);
  const amax = Math.max(...c.slice(0, 5).map(Math.abs));

  // grado adaptativo al estilo Chebfun (simplificado): último k con |a_k| > 1e−14 · max|a|
  const adaptive = useMemo(() => {
    let last = -1;
    for (let k = 0; k < N / 2; k++) if (Math.abs(c[k]) > 1e-14 * amax) last = k;
    return last;
  }, [c, amax]);
  const plateau = adaptive < N / 2 - 8;

  // error de truncado en una rejilla fina
  const err = useMemo(() => {
    let m = 0;
    for (let i = 0; i <= 1600; i++) {
      const x = -1 + (2 * i) / 1600;
      m = Math.max(m, Math.abs(f(x) - clenshaw(c, x, n)));
    }
    return m;
  }, [f, c, n]);
  const tail = useMemo(() => c.slice(n + 1).reduce((s, a) => s + Math.abs(a), 0), [c, n]);

  // recta teórica anclada en un coeficiente no nulo: las funciones pares solo tienen a_k pares y sign(x), impares
  const guide = useMemo(() => {
    const k0 = key === 'sign' ? 11 : 10;
    const a0 = Math.log10(Math.abs(c[k0]));
    if (key === 'pole') return { pts: [k0, KMAX].map((k) => [k, a0 - (k - k0) * Math.log10(rho)] as [number, number]), label: String.raw`\rho^{-k}` };
    if (info.nu !== undefined)
      return {
        pts: Array.from({ length: 60 }, (_, i) => {
          const k = k0 + ((KMAX - k0) * i) / 59;
          return [k, a0 - (info.nu! + 1) * Math.log10(k / k0)] as [number, number];
        }),
        label: `k^{-${info.nu + 1}}`,
      };
    return null;
  }, [c, key, rho, info.nu]);

  const fr = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i <= 200; i++) {
      const v = f(-1 + i / 100);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const pad = 0.12 * (hi - lo || 1);
    return [lo - pad, hi + pad] as [number, number];
  }, [f]);

  const reset = () => {
    setKey('pole');
    setDelta(0.3);
    setN(10);
  };

  const status = (() => {
    if (locale === 'en') {
      if (key === 'pole') return { tone: 'info' as const, text: `Analytic in $E_\\rho$ with $\\rho = \\delta + \\sqrt{1 + \\delta^2} = ${num(rho, 3)}$: the coefficient envelope is divided by ${num(rho, 2)} per degree (odd coefficients vanish because $f$ is even), until rounding floor.` };
      if (key === 'entire') return { tone: 'good' as const, text: 'Entire: decay is faster than any $\\rho^{-k}$ (the plot bends down), reaching machine precision at degree about 30.' };
      const note = key === 'abs3' ? "f''' jumps at 0" : key === 'abs' ? "f' jumps at 0" : 'f itself jumps at 0';
      return { tone: 'warn' as const, text: `Singular at $x = 0$ (${note}): decay is algebraic, $\\abs{a_k} = \\bigO(k^{-${(info.nu ?? 0) + 1}})$, with no plateau in the first ${N / 2} coefficients.` };
    }
    if (key === 'pole') return { tone: 'info' as const, text: `Analítica en $E_\\rho$ con $\\rho = \\delta + \\sqrt{1 + \\delta^2} = ${num(rho, 3)}$: la envolvente de los coeficientes se divide por ${num(rho, 2)} en cada grado (los impares son nulos: $f$ es par), hasta el suelo del redondeo.` };
    if (key === 'entire') return { tone: 'good' as const, text: 'Entera: la caída es más rápida que cualquier $\\rho^{-k}$ (la gráfica se curva hacia abajo) y con grado ~30 ya se llega a la precisión de la máquina.' };
    return { tone: 'warn' as const, text: `Singular en $x = 0$ (${info.note}): la caída es algebraica, $\\abs{a_k} = \\bigO(k^{-${(info.nu ?? 0) + 1}})$, y no hay meseta en los ${N / 2} primeros coeficientes.` };
  })();

  const topH = narrow ? 170 : 200;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Elige la función y mueve $n$. Con los polos, acerca $\\delta$ al intervalo y mira cómo la elipse encoge y la pendiente se suaviza.", "Choose a function and move $n$. With poles, bring $\\delta$ closer to the interval and see the ellipse shrink and the slope flatten.")}
      controls={
        <>
          <Select label={tr("Función", "Function")} value={key} options={(Object.keys(FUNCS) as Key[]).map((k) => ({ value: k, label: locale === 'en' ? ({ pole: 'Poles at ±iδ', entire: 'Entire: eˣ sin 5x', abs3: '|x|³', abs: '|x|', sign: 'Jump: sign(x)' })[k] : FUNCS[k].label }))} onChange={setKey} />
          {key === 'pole' && <Slider label={tr("Distancia de los polos $\\delta$", "Pole distance $\\delta$")} value={delta} min={0.15} max={1.5} step={0.01} onChange={setDelta} color="var(--viz-8)" />}
          <Slider label={tr("Grado de truncado $n$", "Truncation degree $n$")} value={n} min={0} max={120} step={1} onChange={setN} color="var(--viz-2)" format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("$\\rho$ de la elipse", "Ellipse $\\rho$")} value={isFinite(rho) ? num(rho, 3) : '∞'} />
          <Readout label="$\norm{f - f_n}_\infty$" value={sci(err)} emphasis />
          <Readout label={tr("$\\sum_{k > n}\\abs{a_k}$ (cota)", "$\\sum_{k > n}\\abs{a_k}$ (bound)")} value={sci(tail)} />
          <Readout label={tr("Grado adaptativo (1e−14)", "Adaptive degree (1e−14)")} value={plateau ? String(adaptive) : `> ${N / 2}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: '0.5rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={`$${info.tex}$ ${tr('y su truncada', 'and its truncation')} $f_n$`} />
          </div>
          <Plot x={[-1, 1]} y={fr} equal={false} height={topH} grid="major" xStep={0.5} ticks margin={{ left: 34, bottom: 22 }} ariaLabel={tr("La función y su serie de Chebyshev truncada", "Function and truncated Chebyshev series")}>
            <FunctionGraph f={f} color="var(--ink-2)" width={2.5} samples={500} />
            <FunctionGraph f={(x) => clenshaw(c, x, n)} color="var(--viz-2)" width={1.75} samples={500} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={tr("Plano complejo: $[-1, 1]$, singularidades y $E_\\rho$", "Complex plane: $[-1, 1]$, singularities and $E_\\rho$")} />
          </div>
          <Plot x={[-2.2, 2.2]} y={[-1.7, 1.7]} grid={false} axes ticks={false} ariaLabel={tr("Elipse de Bernstein en el plano complejo", "Bernstein ellipse in the complex plane")}>
            {key === 'pole' && (
              <Polygon
                points={Array.from({ length: 121 }, (_, i) => {
                  const t = (2 * Math.PI * i) / 120;
                  return [r2(((rho + 1 / rho) / 2) * Math.cos(t)), r2(((rho - 1 / rho) / 2) * Math.sin(t))] as [number, number];
                })}
                fill="var(--viz-8)"
                fillOpacity={0.1}
                stroke="var(--viz-8)"
                width={1.75}
              />
            )}
            {key === 'pole' && [1.2, 1.4].filter((s) => s < rho).map((s) => (
              <Parametric key={s} f={(t) => [((s + 1 / s) / 2) * Math.cos(t), ((s - 1 / s) / 2) * Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} dashed />
            ))}
            <Segment from={[-1, 0]} to={[1, 0]} color="var(--ink)" width={4} />
            {key === 'pole' && delta <= 1.65 && <PointMark at={[0, delta]} color="var(--viz-8)" r={5} />}
            {key === 'pole' && delta <= 1.65 && <PointMark at={[0, -delta]} color="var(--viz-8)" r={5} />}
            {key !== 'pole' && key !== 'entire' && <PointMark at={[0, 0]} color="var(--viz-8)" r={5} />}
            <PlotText at={[1, 0]} offset={[4, 10]} anchor="start">1</PlotText>
            <PlotText at={[-1, 0]} offset={[-4, 10]} anchor="end">−1</PlotText>
            {key === 'pole' && <PlotText at={[0, delta]} offset={[8, -8]} anchor="start">{`iδ`}</PlotText>}
            {key === 'entire' && <PlotText at={[0, 1.2]}>{tr("sin singularidades: ρ = ∞", "no singularities: ρ = ∞")}</PlotText>}
            {key !== 'pole' && key !== 'entire' && <PlotText at={[0, 0.5]}>{tr("singularidad en [−1, 1]", "singularity in [−1, 1]")}</PlotText>}
          </Plot>
        </div>
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={tr("$\\log_{10}\\abs{a_k}$ frente a $k$ (los ceros exactos caen al suelo de ruido)", "$\\log_{10}\\abs{a_k}$ versus $k$ (exact zeros fall to the noise floor)")} />
      </div>
      <Plot x={[0, KMAX]} y={[FLOOR, 1]} equal={false} height={narrow ? 210 : 250} grid={false} axes={false} ticks={false} margin={{ left: 40, bottom: 22, top: 6, right: 8 }} ariaLabel={tr("Coeficientes de Chebyshev en escala logarítmica", "Chebyshev coefficients on a log scale")}>
        {[0, -4, -8, -12, -16].map((y) => (
          <g key={y}>
            <Segment from={[0, y]} to={[KMAX, y]} color="var(--viz-grid)" width={1} />
            <AxisText at={[0, y]} offset={[-6, 0]} anchor="end">{y === 0 ? '1' : `1e${y}`.replace('-', '−')}</AxisText>
          </g>
        ))}
        {[0, 50, 100, 150, 200, 250].map((k) => (
          <AxisText key={k} at={[k, FLOOR]} offset={[0, 12]}>{String(k)}</AxisText>
        ))}
        <Segment from={[0, Math.log10(2.2e-16)]} to={[KMAX, Math.log10(2.2e-16)]} color="var(--ink-3)" width={1} dashed />
        <PlotText at={[KMAX, Math.log10(2.2e-16)]} offset={[-2, -8]} anchor="end">{tr("ε de la máquina", "machine ε")}</PlotText>
        {guide && <Curve points={guide.pts} color="var(--viz-8)" width={1.5} dashed />}
        <Dots logs={logs} n={n} />
        <Segment from={[n, FLOOR]} to={[n, 1]} color="var(--viz-2)" width={1.5} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: '$f$', color: 'var(--ink-2)', kind: 'line' },
            { label: tr("$f_n$ (truncada en grado $n$)", "$f_n$ (truncated at degree $n$)"), color: 'var(--viz-2)', kind: 'line' },
            { label: tr('$\\abs{a_k}$ (en gris, los descartados)', '$\\abs{a_k}$ (discarded in grey)'), color: 'var(--viz-1)', kind: 'dot' },
            ...(guide ? [{ label: `${tr('pendiente teórica', 'theoretical slope')} $${guide.label}$`, color: 'var(--viz-8)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}

function Dots({ logs, n }: { logs: number[]; n: number }) {
  // los coeficientes del suelo de ruido dependen del último bit de cos y de la suma: solo en el cliente
  const mounted = useMounted();
  if (!mounted) return null;
  return (
    <>
      {logs.map((y, k) => (
        <PointMark key={k} at={[k, y]} r={k <= n ? 2.4 : 1.8} color={k <= n ? 'var(--viz-1)' : 'var(--ink-3)'} />
      ))}
    </>
  );
}
