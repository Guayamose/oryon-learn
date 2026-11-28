import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, num, sn, Frame, SvgText, scaleOf, linearTicks, panelTitle, r2 } from './lib';

/*
  Interactivo 2 de m11-l10: del vecino al kernel (k-NN, Nadaraya-Watson y regresión lineal local).
  Pregunta: ¿por qué el promedio local se equivoca en los bordes y cómo lo arregla el ajuste lineal local?
  Modelo explícito (el mismo de la celda de la lección): x_i ~ U[0, 1], y_i = f(x_i) + ε_i con f(x) = sin(2πx) + x
  y ε_i ~ N(0, 0.35²), n = 50. Kernel gaussiano de ancho h. El lector arrastra el punto de consulta x₀ y ve los
  pesos equivalentes l_i(x₀) (el tamaño de cada dato; hueco si el peso es negativo, cosa que solo ocurre con el
  ajuste lineal local), la recta local, y la lectura Σ l_i(x₀)(x_i − x₀) que decide el sesgo de primer orden.
  Con «Media de 200 conjuntos» se dibuja E[f̂(x)] estimada por Monte Carlo con 200 conjuntos de la misma ley: en
  los bordes, Nadaraya-Watson se separa de f en O(h) y el lineal local no.
*/

type Mode = 'knn' | 'nw' | 'll';
const N = 50;
const SIG = 0.35;
const R = 200;
const f = (x: number) => Math.sin(2 * Math.PI * x) + x;
const GRID = 121;

function dataset(seed: number) {
  const g = makeRng(seed);
  const x = new Float64Array(N);
  const y = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    x[i] = g.uniform();
    y[i] = f(x[i]) + SIG * g.normal();
  }
  return { x, y };
}

/** Pesos equivalentes l_i(x0): f̂(x0) = Σ l_i y_i. */
function weights(x: Float64Array, x0: number, mode: Mode, h: number, k: number, out: Float64Array) {
  const n = x.length;
  if (mode === 'knn') {
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(x[a] - x0) - Math.abs(x[b] - x0) || a - b);
    out.fill(0);
    for (let j = 0; j < Math.min(k, n); j++) out[idx[j]] = 1 / Math.min(k, n);
    return;
  }
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const u = x[i] - x0;
    const kw = Math.exp(-(u * u) / (2 * h * h));
    out[i] = kw;
    s0 += kw;
    s1 += kw * u;
    s2 += kw * u * u;
  }
  if (s0 < 1e-300) {
    out.fill(1 / n);
    return;
  }
  if (mode === 'nw') {
    for (let i = 0; i < n; i++) out[i] /= s0;
    return;
  }
  // lineal local: l_i = K_i (s2 − u_i s1) / (s0 s2 − s1²)
  const det = s0 * s2 - s1 * s1;
  if (det < 1e-14 * s0 * s0) {
    for (let i = 0; i < n; i++) out[i] /= s0;
    return;
  }
  for (let i = 0; i < n; i++) out[i] = (out[i] * (s2 - (x[i] - x0) * s1)) / det;
}

function fitCurve(x: Float64Array, y: Float64Array, mode: Mode, h: number, k: number) {
  const l = new Float64Array(x.length);
  const out = new Float64Array(GRID);
  for (let g = 0; g < GRID; g++) {
    weights(x, g / (GRID - 1), mode, h, k, l);
    let s = 0;
    for (let i = 0; i < x.length; i++) s += l[i] * y[i];
    out[g] = s;
  }
  return out;
}

export default function KernelSmoother({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [mode, setMode] = useState<Mode>('nw');
  const [logh, setLogh] = useState(Math.log10(0.08));
  const [k, setK] = useState(8);
  const [x0, setX0] = useState(0.03);
  const [showMean, setShowMean] = useState(true);
  const [seed, setSeed] = useState(1);
  const [drag, setDrag] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const h = 10 ** logh;

  const data = useMemo(() => dataset(100 + seed), [seed]);
  const curve = useMemo(() => fitCurve(data.x, data.y, mode, h, k), [data, mode, h, k]);
  const meanCurve = useMemo(() => {
    if (!showMean) return null;
    const acc = new Float64Array(GRID);
    for (let r = 0; r < R; r++) {
      const d = dataset(5000 + r);
      const c = fitCurve(d.x, d.y, mode, h, k);
      for (let g = 0; g < GRID; g++) acc[g] += c[g] / R;
    }
    return acc;
  }, [showMean, mode, h, k]);

  const l0 = useMemo(() => {
    const l = new Float64Array(N);
    weights(data.x, x0, mode, h, k, l);
    return l;
  }, [data, x0, mode, h, k]);
  let fhat0 = 0;
  let m0 = 0;
  let m1 = 0;
  let lmax = 0;
  for (let i = 0; i < N; i++) {
    fhat0 += l0[i] * data.y[i];
    m0 += l0[i];
    m1 += l0[i] * (data.x[i] - x0);
    lmax = Math.max(lmax, Math.abs(l0[i]));
  }
  // pendiente de la recta local (solo modo lineal local)
  let slope = 0;
  if (mode === 'll') {
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let t0 = 0;
    let t1 = 0;
    for (let i = 0; i < N; i++) {
      const u = data.x[i] - x0;
      const kw = Math.exp(-(u * u) / (2 * h * h));
      s0 += kw;
      s1 += kw * u;
      s2 += kw * u * u;
      t0 += kw * data.y[i];
      t1 += kw * u * data.y[i];
    }
    const det = s0 * s2 - s1 * s1;
    if (det > 1e-14 * s0 * s0) slope = (s0 * t1 - s1 * t0) / det;
  }
  // traza de la matriz de suavizado y error cuadrático integrado
  const { df, ise } = useMemo(() => {
    const l = new Float64Array(N);
    let tr = 0;
    for (let i = 0; i < N; i++) {
      weights(data.x, data.x[i], mode, h, k, l);
      tr += l[i];
    }
    let s = 0;
    for (let g = 0; g < GRID; g++) s += (curve[g] - f(g / (GRID - 1))) ** 2;
    return { df: tr, ise: s / GRID };
  }, [data, mode, h, k, curve]);

  const W = Math.max(240, w);
  const H = narrow ? 300 : 340;
  const mg = { l: 34, r: 10, t: 12, b: 30 };
  const YD: [number, number] = [-1.4, 2.4];
  const sx = scaleOf(0, 1, mg.l, W - mg.r);
  const sy = scaleOf(YD[0], YD[1], H - mg.b, mg.t);
  const path = (vals: ArrayLike<number>) =>
    Array.from({ length: GRID }, (_, g) => `${g ? 'L' : 'M'}${sx(g / (GRID - 1))},${sy(Math.max(YD[0] - 1, Math.min(YD[1] + 1, vals[g])))}`).join('');
  const truthPath = Array.from({ length: GRID }, (_, g) => `${g ? 'L' : 'M'}${sx(g / (GRID - 1))},${sy(f(g / (GRID - 1)))}`).join('');

  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drag || !svgRef.current) return;
    const rc = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - rc.left) * W) / rc.width;
    setX0(Math.min(1, Math.max(0, (px - mg.l) / (W - mg.l - mg.r))));
  };

  const meanAt0 = meanCurve ? meanCurve[Math.round(x0 * (GRID - 1))] : NaN;
  const bias0 = meanAt0 - f(Math.round(x0 * (GRID - 1)) / (GRID - 1));

  const reset = () => {
    setMode('nw');
    setLogh(Math.log10(0.08));
    setK(8);
    setX0(0.03);
    setShowMean(true);
    setSeed(1);
  };

  const modeName = mode === 'knn' ? (en ? 'mean of k neighbors' : 'media de los k vecinos') : mode === 'nw' ? 'Nadaraya-Watson' : (en ? 'local linear' : 'lineal local');

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the query point $x_0$ (or click the plot). Move $x_0$ to the left edge and compare Nadaraya–Watson with local linear regression." : "Arrastra el punto de consulta $x_0$ (o pulsa sobre la gráfica). Lleva $x_0$ al borde izquierdo y compara Nadaraya-Watson con el lineal local."}
      controls={
        <>
          <Segmented
            label={en ? "Estimator" : "Estimador"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'knn', label: 'k-NN' },
              { value: 'nw', label: 'N-W' },
              { value: 'll', label: en ? 'Local linear' : 'Lineal local' },
            ]}
          />
          {mode === 'knn' ? (
            <Slider label={en ? "Neighbors $k$" : "Vecinos $k$"} value={k} min={1} max={N} step={1} onChange={setK} format={(v) => String(v)} />
          ) : (
            <Slider label={en ? "Bandwidth $h$" : "Ancho de banda $h$"} value={logh} min={-2} max={-0.3} step={0.01} onChange={setLogh} format={(v) => num(10 ** v, 3)} />
          )}
          <Toggle label={en ? "Mean over 200 datasets, $\\E[\\hat f(x)]$" : "Media de 200 conjuntos, $\\E[\\hat f(x)]$"} checked={showMean} onChange={setShowMean} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\hat f(x_0)$ and $f(x_0)$" : "$\\hat f(x_0)$ y $f(x_0)$"} value={`${sn(fhat0, 3)} ${en ? 'and' : 'y'} ${sn(f(x0), 3)}`} color="var(--viz-1)" />
          {meanCurve && <Readout label={en ? "Bias at $x_0$, $\\E[\\hat f(x_0)] - f(x_0)$" : "Sesgo en $x_0$, $\\E[\\hat f(x_0)] - f(x_0)$"} value={sn(bias0, 3)} color="var(--viz-5)" emphasis />}
          <Readout label="$\sum_i l_i(x_0)$" value={num(m0, 3)} />
          <Readout label="$\sum_i l_i(x_0)(x_i - x_0)$" value={sn(m1, 4)} emphasis={mode !== 'll' && Math.abs(m1) > 0.01} />
          <Readout label={en ? "Degrees of freedom $\\operatorname{tr}\\mat{S}$" : "Grados de libertad $\\operatorname{tr}\\mat{S}$"} value={num(df, 1)} />
          <Readout label={en ? "Integrated squared error of this sample" : "Error cuadrático integrado de esta muestra"} value={num(ise, 4)} />
          <Callout tone={mode === 'll' ? 'good' : Math.abs(m1) > 0.01 ? 'warn' : 'info'}>
            <RichText
              text={
                mode === 'll'
                  ? (en ? 'The local linear fit forces $\\sum_i l_i(x_0)(x_i - x_0) = 0$ at any $x_0$: first-order bias also vanishes at the boundary. The cost: some weights are negative (hollow circles).' : 'El ajuste lineal local fuerza $\\sum_i l_i(x_0)(x_i - x_0) = 0$ en cualquier $x_0$: el término de primer orden del sesgo desaparece también en el borde. El precio: algunos pesos son negativos (círculos huecos).')
                  : Math.abs(m1) > 0.01
                    ? (en ? `The weights’ center of mass is ${sn(m1, 3)} from $x_0$: the average looks to one side and inherits bias $\\approx f'(x_0)\\sum_i l_i(x_i - x_0)$.` : `El centro de masa de los pesos está a ${sn(m1, 3)} de $x_0$: el promedio mira hacia un solo lado y hereda un sesgo $\\approx f'(x_0)\\sum_i l_i(x_i - x_0)$.`)
                    : (en ? 'Away from the boundary the weights are nearly centered at $x_0$ and first-order bias almost cancels.' : 'Lejos del borde los pesos están casi centrados en $x_0$ y el sesgo de primer orden casi se cancela.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `${modeName[0].toUpperCase()}${modeName.slice(1)}: estimate from this sample (blue), truth $f$ (gray) and weights $l_i(x_0)$ (point size)` : `${modeName[0].toUpperCase()}${modeName.slice(1)}: estimación con esta muestra (azul), verdad $f$ (gris) y pesos $l_i(x_0)$ (tamaño de cada dato)`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, touchAction: 'none' }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          style={{ display: 'block', maxWidth: '100%', cursor: drag ? 'grabbing' : 'default' }}
          onPointerMove={onMove}
          onPointerUp={() => setDrag(false)}
          onPointerLeave={() => setDrag(false)}
          role="img"
          aria-label={en ? "Local smoothing: data, estimate and truth" : "Suavizado local: datos, estimación y verdad"}
        >
          <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(-1, 2, 3)} ariaLabel={en ? "axes" : "ejes"} xLabel="x">
            {mode !== 'knn' && (
              <path
                d={Array.from({ length: GRID }, (_, g) => {
                  const xx = g / (GRID - 1);
                  const kw = Math.exp(-((xx - x0) ** 2) / (2 * h * h));
                  return `${g ? 'L' : 'M'}${sx(xx)},${r2(sy(YD[0]) - kw * 46)}`;
                }).join('') + `L${sx(1)},${sy(YD[0])}L${sx(0)},${sy(YD[0])}Z`}
                fill="var(--viz-4)"
                opacity={0.18}
              />
            )}
            <path d={truthPath} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
            {meanCurve && <path d={path(meanCurve)} fill="none" stroke="var(--viz-5)" strokeWidth={2} strokeDasharray="6 4" />}
            <path d={path(curve)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
            {Array.from({ length: N }, (_, i) => {
              const wi = l0[i];
              const rr = r2(2 + (7 * Math.sqrt(Math.abs(wi))) / Math.sqrt(lmax || 1));
              const neg = wi < -1e-6;
              return (
                <circle
                  key={i}
                  cx={sx(data.x[i])}
                  cy={sy(data.y[i])}
                  r={rr}
                  fill={neg ? 'none' : 'var(--viz-2)'}
                  fillOpacity={neg ? 0 : Math.abs(wi) > 1e-3 * lmax ? 0.75 : 0.25}
                  stroke={neg ? 'var(--viz-8)' : 'var(--viz-surface)'}
                  strokeWidth={neg ? 1.6 : 1}
                />
              );
            })}
            {mode === 'll' && (
              <line
                x1={sx(Math.max(0, x0 - 2.2 * h))}
                y1={sy(fhat0 + slope * (Math.max(0, x0 - 2.2 * h) - x0))}
                x2={sx(Math.min(1, x0 + 2.2 * h))}
                y2={sy(fhat0 + slope * (Math.min(1, x0 + 2.2 * h) - x0))}
                stroke="var(--viz-7)"
                strokeWidth={2}
              />
            )}
            <line x1={sx(x0)} x2={sx(x0)} y1={mg.t} y2={H - mg.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
          </Frame>
          <rect
            x={mg.l}
            y={mg.t}
            width={W - mg.l - mg.r}
            height={H - mg.t - mg.b}
            fill="transparent"
            onPointerDown={(e) => {
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
              setDrag(true);
              const rc = svgRef.current!.getBoundingClientRect();
              const px = ((e.clientX - rc.left) * W) / rc.width;
              setX0(Math.min(1, Math.max(0, (px - mg.l) / (W - mg.l - mg.r))));
            }}
            style={{ cursor: 'ew-resize' }}
          />
          <g
            tabIndex={0}
            role="slider"
            aria-label={`${en ? 'query point' : 'punto de consulta'} x0 = ${x0.toFixed(2)}`}
            aria-valuenow={Number(x0.toFixed(2))}
            aria-valuemin={0}
            aria-valuemax={1}
            onKeyDown={(e) => {
              const s = e.shiftKey ? 0.005 : 0.02;
              if (e.key === 'ArrowLeft') setX0((v) => Math.max(0, v - s));
              if (e.key === 'ArrowRight') setX0((v) => Math.min(1, v + s));
            }}
            pointerEvents="none"
          >
            <circle cx={sx(x0)} cy={sy(Math.max(YD[0], Math.min(YD[1], fhat0)))} r={7} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2.5} />
          </g>
          <SvgText x={Math.min(W - mg.r - 30, sx(x0) + 6)} y={H - mg.b - 6} size={11}>
            x₀
          </SvgText>
        </svg>
      </div>
      <Legend
        items={[
          { label: en ? "truth $f(x) = \\sin 2\\pi x + x$" : 'verdad $f(x) = \\sin 2\\pi x + x$', color: 'var(--ink-2)', kind: 'line' },
          { label: en ? "estimate $\\hat f$ from this sample" : 'estimación $\\hat f$ con esta muestra', color: 'var(--viz-1)', kind: 'line' },
          ...(showMean ? [{ label: en ? "mean $\\E[\\hat f]$ over 200 samples" : 'media $\\E[\\hat f]$ de 200 muestras', color: 'var(--viz-5)', kind: 'dash' as const }] : []),
          { label: en ? "data point, size by $\\lvert l_i(x_0)\\rvert$" : 'dato, tamaño según $\\lvert l_i(x_0)\\rvert$', color: 'var(--viz-2)', kind: 'dot' as const },
          ...(mode === 'll' ? [{ label: en ? "negative weight" : 'peso negativo', color: 'var(--viz-8)', kind: 'dot' as const }, { label: en ? "local line at $x_0$" : 'recta local en $x_0$', color: 'var(--viz-7)', kind: 'line' as const }] : []),
          ...(mode !== 'knn' ? [{ label: 'kernel $K_h(x - x_0)$', color: 'var(--viz-4)', kind: 'area' as const }] : []),
        ]}
      />
    </Widget>
  );
}
