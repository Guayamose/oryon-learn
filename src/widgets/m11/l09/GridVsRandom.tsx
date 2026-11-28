import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, scaleOf, decadeTicks, linearTicks, ramp, makeRng, panelTitle, r2 } from './lib';
import { SURF_VAL, SURF_LOG_ALPHA, SURF_LOG_ETA0 } from './data';

/*
  Interactivo 1 de m11-l09: rejilla frente a búsqueda aleatoria.
  Pregunta: con el mismo número de evaluaciones, ¿qué diseño encuentra antes la zona buena cuando solo un
  hiperparámetro importa? Superficie real: entropía cruzada de validación de 24 x 24 configuraciones de SGD
  (pérdida logística, tasa constante) tras 9 épocas, calculada en la celda «Rejilla frente a aleatoria» de la
  lección; casi toda su varianza la explica eta0. Ambos diseños eligen celdas de esa rejilla fina: la rejilla
  s x s toma los índices round(linspace(0, 23, s)) en cada eje y la aleatoria, s² celdas distintas al azar
  (exactamente como la celda). La superficie alternativa es un modelo explícito en el que los dos ejes pesan
  igual: f = 0.22 + 0.9[(u − 0.71)² + (v − 0.37)²], con u y v las coordenadas normalizadas a [0, 1].
  Debajo, la proyección sobre el eje de eta0: el mínimo de cada columna y los valores de eta0 que prueba cada diseño.
*/

const G = 24;
type SurfKey = 'real' | 'both';

const MODEL: number[][] = Array.from({ length: G }, (_, i) =>
  Array.from({ length: G }, (_, j) => {
    const u = j / (G - 1);
    const v = i / (G - 1);
    return 0.22 + 0.9 * ((u - 0.71) ** 2 + (v - 0.37) ** 2);
  }),
);

const gridIdx = (s: number) => Array.from({ length: s }, (_, k) => Math.round((k * (G - 1)) / (s - 1)));

/** s² celdas distintas al azar (índice plano i·G + j). */
function randomCells(seed: number, m: number): number[] {
  const g = makeRng(seed);
  const all = Array.from({ length: G * G }, (_, k) => k);
  for (let k = 0; k < m; k++) {
    const j = k + Math.floor(g.uniform() * (G * G - k));
    [all[k], all[j]] = [all[j], all[k]];
  }
  return all.slice(0, m);
}

function bestOf(S: number[][], cells: number[]) {
  let b = cells[0];
  for (const c of cells) if (S[Math.floor(c / G)][c % G] < S[Math.floor(b / G)][b % G]) b = c;
  return b;
}

export default function GridVsRandom({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [surf, setSurf] = useState<SurfKey>('real');
  const [s, setS] = useState(3);
  const [seed, setSeed] = useState(3);
  const [showGrid, setShowGrid] = useState(true);
  const [showRand, setShowRand] = useState(true);
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);

  const S = surf === 'real' ? SURF_VAL : MODEL;
  const flat = useMemo(() => S.flat(), [S]);
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const colMin = useMemo(() => Array.from({ length: G }, (_, j) => Math.min(...S.map((row) => row[j]))), [S]);

  const gIdx = gridIdx(s);
  const gridCells = gIdx.flatMap((i) => gIdx.map((j) => i * G + j));
  const randCells = useMemo(() => randomCells(1000 + seed, s * s), [seed, s]);
  const val = (c: number) => S[Math.floor(c / G)][c % G];
  const gBest = bestOf(S, gridCells);
  const rBest = bestOf(S, randCells);
  const distinct = (cells: number[]) => new Set(cells.map((c) => c % G)).size;

  // media del mejor valor en 2000 búsquedas aleatorias (Monte Carlo con semilla fija)
  const mc = useMemo(() => {
    let acc = 0;
    let accD = 0;
    for (let k = 0; k < 2000; k++) {
      const cells = randomCells(7 + k * 7919, s * s);
      acc += val(bestOf(S, cells));
      accD += distinct(cells);
    }
    return { best: acc / 2000, distinct: accD / 2000 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, s]);

  // geometría
  const mg = { l: narrow ? 40 : 46, r: 10, t: 20, b: 34 };
  const W = w;
  const H = Math.round(Math.min(narrow ? 300 : 330, Math.max(220, (W - mg.l - mg.r) * 0.62)) + mg.t + mg.b);
  const [e0, e1] = [SURF_LOG_ETA0[0], SURF_LOG_ETA0[G - 1]];
  const [a0, a1] = [SURF_LOG_ALPHA[0], SURF_LOG_ALPHA[G - 1]];
  const hx = (e1 - e0) / (G - 1) / 2;
  const hy = (a1 - a0) / (G - 1) / 2;
  const sx = scaleOf(e0 - hx, e1 + hx, mg.l, W - mg.r);
  const sy = scaleOf(a0 - hy, a1 + hy, H - mg.b, mg.t);
  const cw = r2(sx(SURF_LOG_ETA0[1]) - sx(SURF_LOG_ETA0[0]) + 0.6);
  const ch = r2(sy(SURF_LOG_ALPHA[0]) - sy(SURF_LOG_ALPHA[1]) + 0.6);
  const cx = (c: number) => sx(SURF_LOG_ETA0[c % G]);
  const cy = (c: number) => sy(SURF_LOG_ALPHA[Math.floor(c / G)]);
  const tcol = (v: number) => ramp(Math.sqrt((v - lo) / (hi - lo)));

  // proyección
  const PH = narrow ? 120 : 130;
  const pm = { l: mg.l, r: mg.r, t: 10, b: 30 };
  const py0 = Math.min(...colMin);
  const py1 = Math.max(...colMin);
  const psy = scaleOf(py0 - 0.06 * (py1 - py0), py1 + 0.12 * (py1 - py0), PH - pm.b, pm.t);
  const gCols = [...new Set(gridCells.map((c) => c % G))];
  const rCols = [...new Set(randCells.map((c) => c % G))];

  const opt = Math.min(...flat);
  const reset = () => {
    setSurf('real');
    setS(3);
    setSeed(3);
    setShowGrid(true);
    setShowRand(true);
  };

  const C_GRID = 'var(--viz-2)';
  const C_RAND = 'var(--viz-5)';

  return (
    <Widget
      onReset={reset}
      hint={en ? "Compare how many distinct columns the two designs reach. Draw another random sample several times and switch to the surface where both axes matter." : "Compara cuántas columnas distintas tocan los dos diseños. Pide otra muestra aleatoria varias veces y cambia a la superficie en la que importan los dos ejes."}
      controls={
        <>
          <Segmented
            label={en ? "Surface" : "Superficie"}
            value={surf}
            onChange={(v) => setSurf(v as SurfKey)}
            options={[
              { value: 'real', label: 'SGD real' },
              { value: 'both', label: en ? 'Both matter' : 'Importan los dos' },
            ]}
          />
          <Segmented
            label={en ? "Evaluations" : "Evaluaciones"}
            value={String(s)}
            onChange={(v) => setS(Number(v))}
            options={[
              { value: '3', label: '9' },
              { value: '4', label: '16' },
              { value: '5', label: '25' },
            ]}
          />
          <Toggle label={en ? "Grid" : "Rejilla"} checked={showGrid} onChange={setShowGrid} />
          <Toggle label={en ? "Random" : "Aleatoria"} checked={showRand} onChange={setShowRand} />
          <Button onClick={() => setSeed((x) => x + 1)}>{en ? 'Another random sample' : 'Otra muestra aleatoria'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Optimum over all 576 cells" : "Óptimo de las 576 celdas"} value={num(opt, 4)} />
          <Readout label={en ? "Values of $\\eta_0$: grid / random" : "Valores de $\\eta_0$: rejilla / aleatoria"} value={`${distinct(gridCells)} / ${distinct(randCells)}`} />
          <Readout label={en ? "Best grid result" : "Mejor de la rejilla"} value={num(val(gBest), 4)} color={C_GRID} emphasis />
          <Readout label={en ? "Best in this random sample" : "Mejor de esta muestra aleatoria"} value={num(val(rBest), 4)} color={C_RAND} emphasis />
          <Readout label={en ? "Mean of 2000 random samples" : "Media de 2000 muestras aleatorias"} value={num(mc.best, 4)} />
          <Readout label={en ? "Excess: grid / random mean" : "Exceso: rejilla / media aleatoria"} value={`${num(val(gBest) - opt, 4)} / ${num(mc.best - opt, 4)}`} />
          <Callout tone={surf === 'real' ? (mc.best < val(gBest) ? 'good' : 'info') : 'info'}>
            <RichText
              text={
                surf === 'real'
                  ? (en ? `The ${s * s}-point grid tests only ${s} values of $\\eta_0$, the only one that matters: each column repeats nearly the same loss ${s} times. Random search tests ${num(mc.distinct, 1)} distinct values on average and its mean best result, ${num(mc.best, 4)}, ${mc.best < val(gBest) ? 'improves on' : 'matches'} the grid result, ${num(val(gBest), 4)}.` : `La rejilla de ${s * s} puntos solo prueba ${s} valores de $\\eta_0$, el único que importa: cada columna repite ${s} veces casi la misma pérdida. La aleatoria prueba de media ${num(mc.distinct, 1)} valores distintos y su mejor resultado medio, ${num(mc.best, 4)}, ${mc.best < val(gBest) ? 'mejora' : 'iguala'} al de la rejilla, ${num(val(gBest), 4)}.`)
                  : (en ? `When both axes matter equally, the grid no longer wastes evaluations: its best value, ${num(val(gBest), 4)}, is comparable to the random mean, ${num(mc.best, 4)}. Random search gains its advantage from low effective dimensionality.` : `Si los dos ejes pesan lo mismo, la rejilla deja de malgastar evaluaciones: su mejor valor, ${num(val(gBest), 4)}, es comparable a la media aleatoria, ${num(mc.best, 4)}. La ventaja de la aleatoria nace de la baja dimensionalidad efectiva.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={surf === 'real' ? (en ? 'Validation cross-entropy (darker blue is better)' : 'Entropía cruzada de validación (azul más intenso, mejor)') : (en ? 'Model with both axes equally important (darker blue is better)' : 'Modelo con los dos ejes igual de importantes (azul más intenso, mejor)')} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={W}
          height={H}
          m={mg}
          sx={sx}
          sy={sy}
          grid={false}
          xTicks={decadeTicks(e0, e1)}
          yTicks={decadeTicks(a0, a1)}
          xLabel={en ? "learning rate η₀ (log scale)" : "tasa de aprendizaje η₀ (escala log)"}
          yLabel={en ? "regularization α" : "regularización α"}
          ariaLabel={en ? "Validation loss heatmap with grid and random search points" : "Mapa de calor de la pérdida de validación con los puntos de la rejilla y de la búsqueda aleatoria"}
        >
          {S.map((row, i) =>
            row.map((v, j) => (
              <rect key={`${i}-${j}`} x={r2(sx(SURF_LOG_ETA0[j]) - cw / 2)} y={r2(sy(SURF_LOG_ALPHA[i]) - ch / 2)} width={cw} height={ch} fill={tcol(v)} />
            )),
          )}
          {showGrid &&
            gridCells.map((c) => (
              <rect key={`g${c}`} x={r2(cx(c) - 5.5)} y={r2(cy(c) - 5.5)} width={11} height={11} fill={C_GRID} stroke="var(--viz-surface)" strokeWidth={1.5} />
            ))}
          {showRand && randCells.map((c) => <circle key={`r${c}`} cx={cx(c)} cy={cy(c)} r={5.5} fill={C_RAND} stroke="var(--viz-surface)" strokeWidth={1.5} />)}
          {showGrid && <circle cx={cx(gBest)} cy={cy(gBest)} r={10} fill="none" stroke={C_GRID} strokeWidth={2.2} />}
          {showRand && <circle cx={cx(rBest)} cy={cy(rBest)} r={10} fill="none" stroke={C_RAND} strokeWidth={2.2} />}
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
        <RichText text={en ? "Projection onto $\\eta_0$: the best loss in each column and the values tested by each design" : "Proyección sobre $\\eta_0$: la mejor pérdida de cada columna y los valores que prueba cada diseño"} />
      </div>
      <Frame
        width={W}
        height={PH}
        m={pm}
        sx={sx}
        sy={psy}
        xTicks={decadeTicks(e0, e1)}
        yTicks={linearTicks(py0, py1, 3).map((t) => ({ v: t.v, label: narrow ? undefined : t.label }))}
        ariaLabel={en ? "Projection of evaluations onto the learning-rate axis" : "Proyección de las evaluaciones sobre el eje de la tasa de aprendizaje"}
      >
        <path
          d={colMin.map((v, j) => `${j ? 'L' : 'M'}${sx(SURF_LOG_ETA0[j])},${psy(v)}`).join('')}
          fill="none"
          stroke="var(--ink-2)"
          strokeWidth={1.6}
        />
        {showGrid &&
          gCols.map((j) => (
            <g key={`pg${j}`}>
              <line x1={sx(SURF_LOG_ETA0[j])} x2={sx(SURF_LOG_ETA0[j])} y1={PH - pm.b} y2={PH - pm.b - 16} stroke={C_GRID} strokeWidth={3} />
              <circle cx={sx(SURF_LOG_ETA0[j])} cy={psy(colMin[j])} r={4} fill={C_GRID} />
            </g>
          ))}
        {showRand &&
          rCols.map((j) => (
            <g key={`pr${j}`}>
              <line x1={sx(SURF_LOG_ETA0[j])} x2={sx(SURF_LOG_ETA0[j])} y1={PH - pm.b - 18} y2={PH - pm.b - 32} stroke={C_RAND} strokeWidth={2} />
              <circle cx={sx(SURF_LOG_ETA0[j])} cy={psy(colMin[j])} r={3} fill={C_RAND} />
            </g>
          ))}
      </Frame>
      <Legend
        items={[
          { label: `${en ? 'grid' : 'rejilla'} (${s} x ${s})`, color: C_GRID, kind: 'dot' },
          { label: `${en ? 'random' : 'aleatoria'} (${s * s} ${en ? 'points' : 'puntos'})`, color: C_RAND, kind: 'dot' },
          { label: en ? 'best loss in each column' : 'mejor pérdida de cada columna', color: 'var(--ink-2)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
