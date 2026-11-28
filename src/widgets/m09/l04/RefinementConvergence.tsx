import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, PointMark, Slider, Readout, Legend, Callout, RichText, rng, num, useNarrow, type Vec2 } from '@/widgets/kit';
import { matrixWithCond, lu32, solve32, referenceSolve, eliminate, ident, f32, normInf, PlotText, pow10, sci, U32, U64, useMounted, type Mat } from './lib';

/*
  Interactivo 5 de m09-l04 (añadido al diseño): refinamiento iterativo en precisión mixta.
  Pregunta: ¿cuándo convierte el refinamiento una factorización en float32 en una solución con precisión de float64?
  A = U diag(s) Vᵀ de 40×40 con κ₂(A) = κ elegido (valores singulares logarítmicamente espaciados), b = A x₀ en doble.
  Referencia: la solución exacta de los datos almacenados (eliminación en doble refinada con residuos doble-doble).
  Dos esquemas, ambos con la LU con pivoteo calculada en float32 exacto (Math.fround tras cada operación):
  - mixto (como LAPACK dsgesv): residuo r = b − A x y actualización x ← x + d en doble; corrección d en float32;
  - todo en float32: residuo, corrección y actualización en float32.
  Se dibuja el error relativo ‖x_k − x‖∞/‖x‖∞ en cada iteración, junto a u₆₄, κu₆₄ (lo que da una eliminación en
  doble) y κu₃₂. Lectura: el factor de contracción observado frente a κ u₃₂.
*/

const N = 40;
const ITERS = 10;

function run(logK: number) {
  const A: Mat = matrixWithCond(N, 10 ** logK, 4242);
  const R = rng(77);
  const x0 = Array.from({ length: N }, () => R.normal());
  const b = A.map((row) => row.reduce((s, v, j) => s + v * x0[j], 0));
  const x = referenceSolve(A, b);
  const nx = normInf(x);
  const err = (y: number[]) => (y.some((v) => !Number.isFinite(v)) ? Infinity : normInf(y.map((v, i) => v - x[i])) / nx);
  const F = lu32(A);
  // mixto
  const mixed: number[] = [];
  let xm = solve32(F, b).map((v) => v);
  mixed.push(err(xm));
  for (let k = 0; k < ITERS; k++) {
    const r = A.map((row, i) => b[i] - row.reduce((s, v, j) => s + v * xm[j], 0));
    const d = solve32(F, r);
    xm = xm.map((v, i) => v + d[i]);
    mixed.push(err(xm));
  }
  // todo en float32
  const single: number[] = [];
  const A32 = A.map((row) => row.map(f32));
  const b32 = b.map(f32);
  let xs = solve32(F, b);
  single.push(err(xs));
  for (let k = 0; k < ITERS; k++) {
    const r = A32.map((row, i) => {
      let s = b32[i];
      for (let j = 0; j < N; j++) s = f32(s - f32(row[j] * xs[j]));
      return s;
    });
    const d = solve32(F, r);
    xs = xs.map((v, i) => f32(v + d[i]));
    single.push(err(xs));
  }
  const e64 = err(eliminate(A, b, true, ident).x);
  return { mixed, single, e64 };
}

export default function RefinementConvergence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [logK, setLogK] = useState(4);
  const data = useMemo(() => (mounted ? run(logK) : null), [logK, mounted]);

  const yMin = -17;
  const yMax = 5;
  const ly = (v: number) => Math.max(yMin, Math.min(yMax, Math.log10(Math.max(v, 1e-30))));
  const kappa = 10 ** logK;
  const contraction = kappa * U32;

  // factor de contracción observado: media geométrica de e_{k+1}/e_k en los pasos que aún no han llegado al suelo
  // (el suelo es el menor error alcanzado; se cuentan los pasos cuyo error de llegada lo supera en más de 20 veces)
  const observed = (() => {
    if (!data) return NaN;
    const e = data.mixed.map((v) => (Number.isFinite(v) ? v : 1e30));
    const floor = Math.min(...e);
    const ratios: number[] = [];
    for (let k = 0; k < e.length - 1; k++) if (e[k + 1] > 20 * floor && e[k] > 0) ratios.push(e[k + 1] / e[k]);
    if (!ratios.length) ratios.push(e[1] / e[0]);
    return Math.exp(ratios.reduce((s, r) => s + Math.log(r), 0) / ratios.length);
  })();
  const final = data ? data.mixed[ITERS] : NaN;
  const reached = data ? data.mixed.findIndex((v) => v <= 10 * Math.max(data.e64, U64)) : -1;

  const pts = (arr: number[]): Vec2[] => arr.map((v, k) => [k, ly(v)]);
  const axisText = { fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' };

  return (
    <Widget
      locale={locale}
      onReset={() => setLogK(4)}
      hint={english ? 'Increase κ slowly and watch the blue curve slow until it stops converging.' : 'Sube κ despacio y mira cómo se frena la curva azul hasta que deja de converger.'}
      controls={
        <>
          <Slider label={english ? 'Condition number $\\kappa_2(\\mat{A})$' : 'Número de condición $\\kappa_2(\\mat{A})$'} value={logK} min={0} max={9} step={0.25} onChange={setLogK} format={(v) => sci(10 ** v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Predicted contraction $\\approx \\kappa\\, u_{32}$' : 'Contracción predicha $\\approx \\kappa\\, u_{32}$'} value={sci(contraction, 2)} />
          <Readout label={english ? 'Observed contraction (average per iteration)' : 'Contracción observada (media por iteración)'} value={Number.isFinite(observed) ? sci(observed, 2) : '…'} emphasis />
          <Readout label={english ? 'Error after 10 iterations (mixed)' : 'Error tras 10 iteraciones (mixto)'} value={data ? sci(final, 2) : '…'} />
          <Readout label={english ? 'Pivoted elimination in float64' : 'Eliminación con pivoteo en float64'} value={data ? sci(data.e64, 2) : '…'} />
          <Readout label={english ? 'Iterations to float64 level' : 'Iteraciones hasta el nivel de float64'} value={data ? (reached >= 0 ? String(reached) : (english ? 'not reached' : 'no lo alcanza')) : '…'} />
          {data && reached < 0 && (
            <Callout tone="warn">
              <RichText text={english ? 'In 10 steps it does not reach float64 level: the float32 LU is no longer a useful approximation of $\\mat{A}$ and iteration stagnates or diverges.' : 'En 10 pasos no llega al nivel de float64: la LU de float32 ya no es una aproximación útil de $\\mat{A}$ y la iteración se estanca o diverge.'} />
            </Callout>
          )}
          {data && reached >= 0 && contraction > 1 && (
            <Callout tone="info">
              <RichText text={english ? String.raw`$\kappa u_{32} > 1$ and it still converges: $\kappa u_{32}$ is a worst-case bound, and for these matrices the real contraction is about ${Math.round(contraction / observed)} times smaller.` : String.raw`$\kappa u_{32} > 1$ y aun así converge: $\kappa u_{32}$ es una cota de peor caso, y en estas matrices la contracción real es unas ${Math.round(contraction / observed)} veces menor.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={english ? 'Relative error $\\norm{\\vb{x}_k - \\vb{x}}_\\infty/\\norm{\\vb{x}}_\\infty$ at each iteration ($n = 40$)' : 'Error relativo $\\norm{\\vb{x}_k - \\vb{x}}_\\infty/\\norm{\\vb{x}}_\\infty$ en cada iteración ($n = 40$)'} />
      </div>
      <Plot x={[narrow ? -1.8 : -0.9, ITERS + 0.4]} y={[yMin - 2.8, yMax + 0.4]} equal={false} height={narrow ? 280 : 340} grid={false} axes={false} ticks={false} margin={{ left: 36, right: 8, top: 6, bottom: 4 }} ariaLabel={english ? 'Iterative refinement convergence' : 'Convergencia del refinamiento iterativo'}>
        {[-16, -12, -8, -4, 0, 4].map((e) => (
          <g key={e}>
            <Segment from={[0, e]} to={[ITERS, e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0, e]} anchor="end" offset={[-5, 0]} style={axisText}>
              {pow10(e)}
            </PlotText>
          </g>
        ))}
        {Array.from({ length: ITERS + 1 }, (_, k) => k).map((k) => (
          <PlotText key={k} at={[k, yMin - 0.8]} style={axisText}>
            {String(k)}
          </PlotText>
        ))}
        <Segment from={[0, Math.log10(U64)]} to={[ITERS, Math.log10(U64)]} color="var(--ink-3)" width={1.25} dashed />
        <PlotText at={[ITERS, Math.log10(U64)]} anchor="end" offset={[0, -9]} style={axisText}>
          u₆₄
        </PlotText>
        <Segment from={[0, ly(kappa * U32)]} to={[ITERS, ly(kappa * U32)]} color="var(--viz-2)" width={1} dashed opacity={0.7} />
        <PlotText at={[ITERS, ly(kappa * U32)]} anchor="end" offset={[0, -9]} style={{ ...axisText, fill: 'var(--viz-2)' }}>
          κ·u₃₂
        </PlotText>
        <Segment from={[0, ly(kappa * U64)]} to={[ITERS, ly(kappa * U64)]} color="var(--ink-2)" width={1} dashed opacity={0.7} />
        <PlotText at={[ITERS, ly(kappa * U64)]} anchor="end" offset={[0, -9]} style={axisText}>
          κ·u₆₄
        </PlotText>
        {data && (
          <>
            <Curve points={pts(data.single)} color="var(--viz-2)" width={2} />
            {pts(data.single).map((p, i) => (
              <PointMark key={`s${i}`} at={p} r={3} color="var(--viz-2)" hollow />
            ))}
            <Curve points={pts(data.mixed)} color="var(--viz-1)" width={2.5} />
            {pts(data.mixed).map((p, i) => (
              <PointMark key={`m${i}`} at={p} r={3.5} color="var(--viz-1)" />
            ))}
          </>
        )}
        {!data && <PlotText at={[ITERS / 2, -8]}>{english ? 'calculating…' : 'calculando…'}</PlotText>}
        <PlotText at={[ITERS / 2, yMin - 2.2]} style={{ ...axisText, fontSize: 10 }}>
          {english ? 'iteration k' : 'iteración k'}
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'LU in float32, residual and update in float64 (mixed)' : 'LU en float32, residuo y suma en float64 (mixto)', color: 'var(--viz-1)', kind: 'dot' },
            { label: english ? 'all in float32' : 'todo en float32', color: 'var(--viz-2)', kind: 'line' },
            { label: english ? '$u_{64}$ and $\\kappa u_{64}$' : '$u_{64}$ y $\\kappa u_{64}$', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
