import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Button, Readout, Legend, Callout, RichText, Player, useStepper } from '@/widgets/kit';
import {
  Chart,
  curvePath,
  densityBars,
  binDensity,
  catalan,
  haloStyle,
  ksDistance,
  moment,
  num,
  px,
  runChunked,
  semicircleCdf,
  semicircleDensity,
  symEig,
  useNarrow,
  wignerMatrix,
  wignerTridiag,
} from './lib';

/*
  Interactivo 3 de m02-l24: nace un semicírculo.
  Pregunta: ¿qué pasa con el espectro de una matriz simétrica aleatoria cuando n crece?
  El tamaño sube de 10 a 2000 (animación o barra de tiempo). Para n ≤ 320 se diagonaliza la matriz completa
  (se ve una esquina de ella); para n mayor se usa el modelo tridiagonal de Dumitriu y Edelman, que tiene
  exactamente la misma distribución de autovalores y cuesta O(n) en memoria. Se puede promediar sobre varias
  matrices (a n pequeño el histograma de una sola matriz es ruidoso; a n grande una sola basta: autopromedio)
  y se ven los momentos empíricos acercarse a los números de Catalan.
*/

const SIZES = [10, 20, 40, 80, 160, 320, 640, 1280, 2000];
const FULL_MAX = 320;
const MAX_REPS: Record<number, number> = { 10: 50, 20: 50, 40: 50, 80: 50, 160: 20, 320: 5, 640: 5, 1280: 2, 2000: 1 };
const KMAX = 8;
const DOM = 3;

type View = 'hist' | 'moments';
type Reps = '1' | '10' | '50';

interface Rec {
  ks: number;
  /** m_k, k = 1..8 */
  m: number[];
}

function sample(n: number, reps: number, seed: number) {
  const r = Math.min(reps, MAX_REPS[n] ?? 1);
  const full = n <= FULL_MAX;
  const all = new Float64Array(n * r);
  let corner: number[][] | null = null;
  for (let k = 0; k < r; k++) {
    const sd = seed * 1000 + k;
    let ev: Float64Array;
    if (full) {
      const W = wignerMatrix(n, sd);
      if (k === 0) {
        const b = Math.min(n, 40);
        corner = Array.from({ length: b }, (_, i) => Array.from({ length: b }, (_, j) => W[i * n + j] * Math.sqrt(n)));
      }
      ev = symEig(W, n).values;
    } else {
      ev = wignerTridiag(n, sd);
    }
    all.set(ev, k * n);
  }
  const sorted = Float64Array.from(all).sort();
  const m = Array.from({ length: KMAX }, (_, i) => moment(all, i + 1));
  return { used: r, full, corner, eig: sorted, ks: ksDistance(sorted, semicircleCdf), m };
}

export default function WignerSemicircle({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const stepper = useStepper(SIZES.length, { interval: 1300 });
  const [view, setView] = useState<View>('hist');
  const [repsSel, setRepsSel] = useState<Reps>('1');
  const [seed, setSeed] = useState(3);
  // registro de convergencia: una entrada por (semilla, matrices promediadas, tamaño)
  const [store, setStore] = useState<Record<string, Rec>>({});
  const [filling, setFilling] = useState(false);
  const cancel = useRef<(() => void) | null>(null);
  const narrow = useNarrow();

  const n = SIZES[stepper.step];
  const smp = useMemo(() => sample(n, Number(repsSel), seed), [n, repsSel, seed]);
  const keyOf = (size: number, sd = seed, rp = repsSel) => `${sd}|${rp}|${size}`;
  const records: Record<number, Rec> = {};
  for (const s of SIZES) {
    const r = store[keyOf(s)];
    if (r) records[s] = r;
  }

  useEffect(() => {
    const k = keyOf(n);
    setStore((prev) => (prev[k]?.ks === smp.ks ? prev : { ...prev, [k]: { ks: smp.ks, m: smp.m } }));
  }, [n, smp]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cancel.current?.(), []);

  /** calcula de una vez todos los tamaños con la semilla y el promedio actuales */
  const fillAll = () => {
    cancel.current?.();
    setFilling(true);
    cancel.current = runChunked(
      SIZES.length,
      (i) => {
        const s = sample(SIZES[i], Number(repsSel), seed);
        setStore((prev) => ({ ...prev, [keyOf(SIZES[i])]: { ks: s.ks, m: s.m } }));
      },
      () => setFilling(false),
    );
  };

  const total = smp.eig.length;
  const nb = Math.max(14, Math.min(60, Math.round(2.2 * Math.sqrt(total))));
  const hist = useMemo(() => binDensity(smp.eig, -DOM, DOM, nb, total), [smp, nb, total]);
  const barMax = Math.max(...hist.dens);
  const ymax = Math.max(0.36, barMax * 1.08);
  const outside = smp.eig.filter((v) => Math.abs(v) > DOM).length;
  const lmax = smp.eig[total - 1];

  const reset = () => {
    stepper.reset();
    setRepsSel('1');
    setSeed(3);
    setView('hist');
    setStore({});
  };

  // gráfico de convergencia
  const visited = SIZES.filter((s) => records[s]);
  const lg = Math.log10;
  const convPoints = (f: (r: Rec) => number) => visited.map((s) => [lg(s), lg(Math.max(1e-6, f(records[s])))] as [number, number]);
  const ksPts = convPoints((r) => r.ks);
  const relErr = (k: number) => convPoints((r) => Math.abs(r.m[k - 1] / catalan(k / 2) - 1));
  const convSeries = view === 'hist' ? [{ name: (en ? 'Kolmogorov distance' : 'distancia de Kolmogorov'), color: 'var(--viz-1)', pts: ksPts }] : [
    { name: '$m_2$', color: 'var(--viz-1)', pts: relErr(2) },
    { name: '$m_4$', color: 'var(--viz-3)', pts: relErr(4) },
    { name: '$m_6$', color: 'var(--viz-7)', pts: relErr(6) },
    { name: '$m_8$', color: 'var(--viz-2)', pts: relErr(8) },
  ];

  const corner = smp.corner;
  const cell = corner ? 112 / corner.length : 2.8;

  const ylabelTexts = view === 'hist' ? (en ? 'distance to limiting law' : 'distancia a la ley límite') : (en ? 'relative moment error' : 'error relativo del momento');

  return (
    <Widget
      onReset={reset}
      hint={en ? "Play the animation or drag the timeline. At small $n$, average 10 or 50 matrices: one histogram is noisy, but the average already follows the curve." : "Reproduce la animación o arrastra la línea de tiempo. A $n$ pequeño, promedia 10 o 50 matrices: el histograma de una sola es ruidoso, pero el promedio ya está sobre la curva."}
      controls={
        <>
          <Segmented<View>
            label={en ? "View" : "Vista"}
            value={view}
            options={[
              { value: 'hist', label: (en ? 'Histogram' : 'Histograma') },
              { value: 'moments', label: (en ? 'Moments' : 'Momentos') },
            ]}
            onChange={setView}
          />
          <Segmented<Reps>
            label={en ? "Matrices averaged" : "Matrices promediadas"}
            value={repsSel}
            options={[
              { value: '1', label: '1' },
              { value: '10', label: '10' },
              { value: '50', label: '50' },
            ]}
            onChange={setRepsSel}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another matrix" : "Otra matriz"}</Button>
            <Button onClick={fillAll} disabled={filling}>
              {filling ? (en ? 'Calculating' : 'Calculando') : (en ? 'Plot convergence' : 'Trazar la convergencia')}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Size $n$" : "Tamaño $n$"} value={String(n)} emphasis />
          <Readout label={en ? "Matrices used" : "Matrices usadas"} value={String(smp.used)} />
          <Readout label={en ? "Kolmogorov distance" : "Distancia de Kolmogorov"} value={num(smp.ks, 4)} />
          <Readout label={en ? "Largest eigenvalue" : "Mayor autovalor"} value={num(lmax, 3)} />
          <Readout label="$m_2$ (→ 1)" value={num(smp.m[1], 3)} />
          <Readout label="$m_4$ (→ 2)" value={num(smp.m[3], 3)} />
          {!smp.full && (
            <Callout tone="info">
              <RichText text={en ? "For $n > 320$, the Dumitriu–Edelman **tridiagonal** model gives eigenvalues with the same distribution without forming the matrix." : "Para $n > 320$ se usa el modelo **tridiagonal** de Dumitriu y Edelman: mismos autovalores en distribución, sin formar la matriz."} />
            </Callout>
          )}
          {Number(repsSel) > smp.used && (
            <Callout tone="info">
              <RichText text={en ? `At this size only ${smp.used} matrices are averaged to keep the screen responsive.` : `A este tamaño solo se promedian ${smp.used} matrices para que la pantalla no se bloquee.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center', marginBottom: '0.5rem' }}>
        <div>
          {corner ? (
            <svg width={px(corner.length * cell)} height={px(corner.length * cell)} role="img" aria-label={en ? `Corner of ${corner.length} by ${corner.length} of the Wigner matrix of size ${n}` : `Esquina de ${corner.length} por ${corner.length} de la matriz de Wigner de tamaño ${n}`} style={{ display: 'block', borderRadius: 4, border: '1px solid var(--viz-grid)' }}>
              {corner.map((row, i) =>
                row.map((v, j) => (
                  <rect
                    key={`${i}-${j}`}
                    x={px(j * cell)}
                    y={px(i * cell)}
                    width={px(cell + 0.2)}
                    height={px(cell + 0.2)}
                    fill={v >= 0 ? 'var(--viz-8)' : 'var(--viz-1)'}
                    opacity={Math.round(Math.min(1, Math.abs(v) / 2.6) * 100) / 100}
                  />
                )),
              )}
            </svg>
          ) : (
            <div style={{ width: 112, height: 112, border: '1px dashed var(--viz-axis)', borderRadius: 4, display: 'grid', placeItems: 'center', font: '600 0.7rem var(--font-sans)', color: 'var(--ink-3)', textAlign: 'center', padding: 6 }}>
              {en ? "tridiagonal model" : "modelo tridiagonal"}
            </div>
          )}
        </div>
        <div style={{ font: '400 0.82rem/1.45 var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
          <RichText
            text={
              corner
                ? (en ? `${corner.length}×${corner.length} corner of $\\mat{W}_{${n}}$: red positive, blue negative. Entries $\\Normal(0,1)$ off diagonal, symmetric, divided by $\\sqrt{n}$ before diagonalization.` : `Esquina de ${corner.length}×${corner.length} de $\\mat{W}_{${n}}$: rojo positivo, azul negativo. Entradas $\\Normal(0,1)$ fuera de la diagonal, simétricas, y se divide entre $\\sqrt{n}$ antes de diagonalizar.`)
                : (en ? `At this size we do not form $\\mat{W}$ (it would have ${(n * n / 1e6).toFixed(1)} million entries): its spectrum is sampled using the equivalent tridiagonal model.` : `A este tamaño no se forma $\\mat{W}$ (tendría ${(n * n / 1e6).toFixed(1)} millones de entradas): se muestrea su espectro con la tridiagonal equivalente.`)
            }
          />
        </div>
      </div>

      {view === 'hist' ? (
        <Chart
          height={narrow ? 260 : 300}
          x={[-DOM, DOM]}
          y={[0, ymax]}
          xTicks={[-3, -2, -1, 0, 1, 2, 3]}
          xLabel={en ? "eigenvalue of W/√n" : "autovalor de W/√n"}
          yLabel={en ? "density" : "densidad"}
          ariaLabel={en ? `Histogram of eigenvalues of ${smp.used} Wigner matrices of size ${n} and semicircle` : `Histograma de los autovalores de ${smp.used} matrices de Wigner de tamaño ${n} y semicírculo`}
        >
          {(s) => (
            <g>
              {densityBars(s, hist)}
              <path d={curvePath(s, semicircleDensity, -2, 2, 240)} fill="none" stroke="var(--ink)" strokeWidth={2.25} />
              {[-2, 2].map((e) => (
                <line key={e} x1={px(s.sx(e))} x2={px(s.sx(e))} y1={px(s.y1)} y2={px(s.y0)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
              ))}
              <text x={px(s.sx(2) + 4)} y={px(s.y1 + 12)} style={haloStyle}>
                {en ? "edge 2" : "borde 2"}
              </text>
              {outside > 0 && (
                <text x={px(s.x1)} y={px(s.y0 - 8)} textAnchor="end" style={haloStyle}>
                  {outside}{en ? " outside [−3, 3]" : " fuera de [−3, 3]"}
                </text>
              )}
            </g>
          )}
        </Chart>
      ) : (
        <Chart
          height={narrow ? 240 : 270}
          x={[0, KMAX + 1]}
          y={[0, Math.max(16, Math.max(...smp.m) * 1.12)]}
          xTicks={[1, 2, 3, 4, 5, 6, 7, 8]}
          yTicks={[0, 2, 5, 14]}
          xLabel={en ? "moment order k" : "orden del momento k"}
          yLabel={en ? "moment" : "momento"}
          grid
          ariaLabel={en ? "Empirical moments of orders 1 to 8 and Catalan numbers" : "Momentos empíricos de orden 1 a 8 y números de Catalan"}
        >
          {(s) => (
            <g>
              {Array.from({ length: KMAX }, (_, i) => {
                const k = i + 1;
                const cat = k % 2 === 0 ? catalan(k / 2) : 0;
                const bw = Math.min(26, (s.x1 - s.x0) / (KMAX + 2) * 0.55);
                const xc = s.sx(k);
                const top = s.sy(Math.max(0, smp.m[i]));
                return (
                  <g key={k}>
                    <rect x={px(xc - bw / 2)} y={px(top)} width={px(bw)} height={px(Math.max(0, s.y0 - top))} rx={3} fill="var(--viz-1)" opacity={0.82} />
                    <line x1={px(xc - bw / 2 - 5)} x2={px(xc + bw / 2 + 5)} y1={px(s.sy(cat))} y2={px(s.sy(cat))} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" strokeDasharray={cat === 0 ? '1 6' : undefined} />
                    <text x={px(xc)} y={px(Math.min(top, s.sy(cat)) - 6)} textAnchor="middle" style={haloStyle}>
                      {num(smp.m[i], k >= 6 ? 1 : 2)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </Chart>
      )}
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={
            view === 'hist'
              ? [
                  { label: (en ? 'eigenvalues of $\\mat{W}/\\sqrt{n}$' : 'autovalores de $\\mat{W}/\\sqrt{n}$'), color: 'var(--viz-1)', kind: 'area' },
                  { label: (en ? 'semicircle $\\sqrt{4-x^2}/(2\\pi)$' : 'semicírculo $\\sqrt{4-x^2}/(2\\pi)$'), color: 'var(--ink)', kind: 'line' },
                ]
              : [
                  { label: (en ? 'empirical moment $m_k = \\frac1n\\sum\\lambda_i^k$' : 'momento empírico $m_k = \\frac1n\\sum\\lambda_i^k$'), color: 'var(--viz-1)', kind: 'area' },
                  { label: (en ? 'limit: Catalan $C_{k/2}$ if $k$ is even, 0 if odd' : 'límite: Catalan $C_{k/2}$ si $k$ es par, 0 si es impar'), color: 'var(--ink)', kind: 'line' },
                ]
          }
        />
      </div>

      <div style={{ marginTop: '0.6rem' }}>
        <Player stepper={stepper} label={(st) => `n = ${SIZES[st]}`} />
      </div>

      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={view === 'hist' ? (en ? 'Kolmogorov distance to the semicircle versus $n$ (log-log)' : 'Distancia de Kolmogorov al semicírculo según $n$ (escala log-log)') : (en ? 'Relative error of each moment versus its limit and $n$ (log-log)' : 'Error relativo de cada momento respecto a su límite según $n$ (log-log)')} />
        </div>
        <Chart
          height={narrow ? 170 : 190}
          x={[lg(SIZES[0]) - 0.08, lg(SIZES[SIZES.length - 1]) + 0.08]}
          y={view === 'hist' ? [-3.4, -0.6] : [-4, 0.6]}
          xTicks={[1, 2, 3]}
          yTicks={view === 'hist' ? [-3, -2, -1] : [-4, -3, -2, -1, 0]}
          xFormat={(v) => String(10 ** v)}
          yFormat={(v) => (v === 0 ? '1' : `10${superscript(v)}`)}
          xLabel={en ? "size n" : "tamaño n"}
          yLabel={ylabelTexts}
          margin={{ left: 52 }}
          ariaLabel={en ? "Convergence to the limiting law versus size" : "Convergencia hacia la ley límite según el tamaño"}
        >
          {(s) => (
            <g>
              {view === 'hist' && (
                <path
                  d={`M${px(s.sx(1))},${px(s.sy(-0.2 - 1))}L${px(s.sx(3.2))},${px(s.sy(-0.2 - 3.2))}`}
                  stroke="var(--ink-3)"
                  strokeWidth={1.25}
                  strokeDasharray="5 4"
                  fill="none"
                />
              )}
              {view === 'hist' && (
                <text x={px(s.sx(3.25))} y={px(s.sy(-3.4) - 8)} textAnchor="end" style={haloStyle}>
                  {en ? "slope −1" : "pendiente −1"}
                </text>
              )}
              {convSeries.map((se) => (
                <g key={se.name}>
                  <path d={se.pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(s.sx(p[0]))},${px(s.sy(p[1]))}`).join('')} fill="none" stroke={se.color} strokeWidth={2} />
                  {se.pts.map((p, i) => (
                    <circle key={i} cx={px(s.sx(p[0]))} cy={px(s.sy(p[1]))} r={3.5} fill={se.color} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  ))}
                </g>
              ))}
              <line x1={px(s.sx(lg(n)))} x2={px(s.sx(lg(n)))} y1={px(s.y1)} y2={px(s.y0)} stroke="var(--ink-3)" strokeWidth={1} />
            </g>
          )}
        </Chart>
        {view === 'moments' && (
          <div style={{ marginTop: '0.25rem' }}>
            <Legend items={convSeries.map((se) => ({ label: se.name, color: se.color, kind: 'line' as const }))} />
          </div>
        )}
      </div>
    </Widget>
  );
}

function superscript(v: number): string {
  const map: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(Math.round(v))
    .split('')
    .map((c) => map[c] ?? c)
    .join('');
}
