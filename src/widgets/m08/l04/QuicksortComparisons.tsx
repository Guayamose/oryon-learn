import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, ControlGroup, Readout, Callout, RichText, Legend, Player, LineChart, useStepper, useWidth, r2 } from '@/widgets/kit';
import { expectedQuicksort, makeInput, pairCounts, pairProbability, traceQuicksort, type InputKind } from './lib';

const C_CMP = 'var(--viz-1)';
const C_PIVOT = 'var(--viz-2)';
const C_LOW = 'var(--viz-7)';
const C_HIGH = 'var(--viz-3)';
const mono = 'var(--font-mono)';
const RUNS = [10, 30, 100, 300, 1000, 3000, 10000];

const fix = (x: number, d = 2) => x.toFixed(d).replace('-', '−');

/**
 * Interactivo 1 de m08-l04: ¿quién se compara con quién?
 * Quicksort aleatorizado sobre los valores 1..n. Cada pareja de valores se compara como mucho una vez, y la
 * probabilidad de que lo haga es 2/(j-i+1). Triángulo superior: lo observado (una ejecución o la frecuencia sobre
 * muchas); triángulo inferior: la teoría, reflejada.
 */
export default function QuicksortComparisons({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'single' | 'many'>('single');
  const [n, setN] = useState(14);
  const [kind, setKind] = useState<InputKind>('random');
  const [seed, setSeed] = useState(4);
  const [runsIdx, setRunsIdx] = useState(3);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [refBars, W] = useWidth<HTMLDivElement>(560, 240);
  const [refMat, MW] = useWidth<HTMLDivElement>(340, 200);

  const values = useMemo(() => makeInput(n, kind, seed), [n, kind, seed]);
  const steps = useMemo(() => traceQuicksort(values, seed), [values, seed]);
  const stepper = useStepper(steps.length, { interval: 330, startAtEnd: true });
  const st = steps[Math.min(stepper.step, steps.length - 1)];
  const runs = RUNS[runsIdx];
  const many = useMemo(() => (mode === 'many' ? pairCounts(values, runs, seed) : null), [mode, values, runs, seed]);

  // pares comparados hasta el paso actual (una ejecución)
  const seen = useMemo(() => {
    const m = new Set<number>();
    if (mode !== 'single') return m;
    for (let k = 0; k <= Math.min(stepper.step, steps.length - 1); k++) {
      const c = steps[k].cmp;
      if (c) m.add(Math.min(c[0], c[1]) * (n + 1) + Math.max(c[0], c[1]));
    }
    return m;
  }, [mode, steps, stepper.step, n]);

  const restart = () => {
    stepper.setPlaying(false);
    stepper.setStep(Number.MAX_SAFE_INTEGER);
  };

  const finalComps = steps[steps.length - 1].comps;
  const expected = expectedQuicksort(n);

  // frecuencia de la pareja (a<b) en el modo activo
  const freq = (a: number, b: number) => {
    if (mode === 'many' && many) return many.counts[a * (n + 1) + b] / runs;
    return seen.has(a * (n + 1) + b) ? 1 : 0;
  };

  /* ------------------------------ matriz ------------------------------ */
  const MS = Math.max(220, Math.min(MW, 400));
  const ml = 20;
  const mt = 20;
  const cell = (MS - ml - 4) / n;
  const showTicks = cell >= 13;
  const tickEvery = showTicks ? 1 : cell >= 8 ? 2 : 4;
  const curCmp = mode === 'single' ? st.cmp : null;
  const curPivot = mode === 'single' && st.p >= 0 ? st.arr[st.p] : null;

  const matrixCells = [];
  for (let r = 1; r <= n; r++) {
    for (let c = 1; c <= n; c++) {
      if (r === c) continue;
      const a = Math.min(r, c);
      const b = Math.max(r, c);
      const upper = c > r;
      const f = upper ? freq(a, b) : pairProbability(a, b);
      const isCur = !!curCmp && upper && Math.min(curCmp[0], curCmp[1]) === a && Math.max(curCmp[0], curCmp[1]) === b;
      const onPivot = curPivot !== null && (a === curPivot || b === curPivot);
      matrixCells.push(
        <rect
          key={`${r}-${c}`}
          x={r2(ml + (c - 1) * cell + 0.5)}
          y={r2(mt + (r - 1) * cell + 0.5)}
          width={r2(Math.max(1, cell - 1))}
          height={r2(Math.max(1, cell - 1))}
          rx={1.5}
          fill={f > 0 ? C_CMP : 'var(--surface-2)'}
          fillOpacity={f > 0 ? (upper && mode === 'single' ? 0.9 : Math.max(0.1, f)) : 1}
          stroke={isCur ? C_PIVOT : onPivot ? C_PIVOT : 'none'}
          strokeOpacity={isCur ? 1 : 0.55}
          strokeWidth={isCur ? 2.2 : 1}
        />,
      );
    }
  }

  const hoverInfo = (() => {
    if (!hover) return null;
    const [a, b] = hover;
    const th = pairProbability(a, b);
    if (mode === 'many' && many) {
      const f = many.counts[a * (n + 1) + b] / runs;
      return en ? `(${a}, ${b}): compared in ${fix(100 * f, 1)} % of ${runs} runs; theory 2/${b - a + 1} = ${fix(100 * th, 1)} %` : `(${a}, ${b}): comparados en ${fix(100 * f, 1)} % de ${runs} ejecuciones; teoría 2/${b - a + 1} = ${fix(100 * th, 1)} %`;
    }
    return en ? `(${a}, ${b}): ${freq(a, b) ? 'compared in this run' : 'not compared (yet)'}; theory 2/${b - a + 1} = ${fix(100 * th, 1)} %` : `(${a}, ${b}): ${freq(a, b) ? 'comparados en esta ejecución' : 'no comparados (todavía)'}; teoría 2/${b - a + 1} = ${fix(100 * th, 1)} %`;
  })();

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * MS) / rect.width;
    const py = ((e.clientY - rect.top) * MS) / rect.width;
    const c = Math.floor((px - ml) / cell) + 1;
    const r = Math.floor((py - mt) / cell) + 1;
    if (r >= 1 && r <= n && c >= 1 && c <= n && r !== c) setHover([Math.min(r, c), Math.max(r, c)]);
    else setHover(null);
  };

  /* ------------------------------ barras ------------------------------ */
  const bh = 104;
  const bw = (W - 8) / n;
  const barW = Math.max(3, bw - (bw > 14 ? 3 : 1.5));
  const bars = st.arr.map((v, i) => {
    const h = (v / n) * (bh - 20) + 6;
    const inRange = i >= st.lo && i <= st.hi;
    let fill = 'var(--ink-3)';
    let op = inRange ? 0.55 : 0.28;
    if (st.fixed[i]) {
      fill = 'var(--ink-2)';
      op = 0.85;
    } else if (st.p >= 0 && st.kind !== 'place' && inRange) {
      if (i === st.p) {
        fill = C_PIVOT;
        op = 1;
      } else if (i < st.i) {
        fill = C_LOW;
        op = 0.9;
      } else if (i <= st.j) {
        fill = C_HIGH;
        op = 0.9;
      }
    }
    if (st.kind === 'place' && i === st.p) {
      fill = C_PIVOT;
      op = 1;
    }
    // el elemento examinado: si era menor, el intercambio lo dejó en la posición i-1
    const examined = st.kind === 'cmp' && st.cmp ? (st.cmp[0] < st.cmp[1] ? st.i - 1 : st.j) : -1;
    const isCurrent = i === examined;
    return (
      <g key={i}>
        <rect x={r2(4 + i * bw + (bw - barW) / 2)} y={r2(bh - h)} width={r2(barW)} height={r2(h)} rx={1.5} fill={fill} opacity={op} stroke={isCurrent ? 'var(--ink)' : 'none'} strokeWidth={1.4} />
        {bw >= 17 && (
          <text x={r2(4 + i * bw + bw / 2)} y={r2(bh - h - 3)} textAnchor="middle" fontSize={9.5} fontFamily={mono} fill="var(--ink-2)">
            {v}
          </text>
        )}
      </g>
    );
  });
  const rangeX1 = r2(4 + st.lo * bw + 1);
  const rangeX2 = r2(4 + (st.hi + 1) * bw - 1);

  const caption = (() => {
    if (mode !== 'single') return '';
    if (st.kind === 'start') return en ? `Input: ${n} distinct values. A random pivot is chosen for each subproblem.` : `Entrada: ${n} valores distintos. Elegirá el pivote al azar en cada subproblema.`;
    if (st.kind === 'end') return en ? `Finished: ${st.comps} comparisons (${fix(expected, 1)} expected).` : `Terminado: ${st.comps} comparaciones (esperadas ${fix(expected, 1)}).`;
    const pv = st.p >= 0 ? st.arr[st.p] : 0;
    if (st.kind === 'pivot') return en ? `Subproblem with ${st.hi - st.lo + 1} elements: random pivot ${pv} is moved to the end.` : `Subproblema de ${st.hi - st.lo + 1} elementos: pivote al azar, el ${pv}, se coloca al final.`;
    if (st.kind === 'place') return en ? `Pivot ${pv} reaches its final position and splits the subproblem in two.` : `El pivote ${pv} cae en su posición definitiva y parte el subproblema en dos.`;
    const x = st.cmp ? st.cmp[0] : 0;
    return en ? `Compare ${x} with pivot ${st.cmp ? st.cmp[1] : ''}: ${x < (st.cmp ? st.cmp[1] : 0) ? 'smaller, moves left' : 'larger, stays right'}.` : `Compara ${x} con el pivote ${st.cmp ? st.cmp[1] : ''}: ${x < (st.cmp ? st.cmp[1] : 0) ? 'es menor, pasa a la izquierda' : 'es mayor, se queda a la derecha'}.`;
  })();

  /* ------------------------ frecuencia por diagonal ------------------------ */
  const diag = useMemo(() => {
    const emp: [number, number][] = [];
    const th: [number, number][] = [];
    for (let d = 1; d <= n - 1; d++) {
      let s = 0;
      for (let a = 1; a + d <= n; a++) s += mode === 'many' && many ? many.counts[a * (n + 1) + a + d] / runs : seen.has(a * (n + 1) + a + d) ? 1 : 0;
      emp.push([d, s / (n - d)]);
      th.push([d, 2 / (d + 1)]);
    }
    return { emp, th };
  }, [n, mode, many, runs, seen]);

  return (
    <Widget
      layout="bottom"
      hint={mode === 'single' ? (en ? 'Press play and watch the matrix light up. Each pair lights up at most once. Hover over the matrix.' : 'Pulsa reproducir y mira cómo se enciende la matriz. Cada pareja se enciende como mucho una vez. Pasa el cursor por la matriz.') : (en ? 'Increase the number of runs: the upper triangle (observed) approaches the lower one (the formula $2/(j-i+1)$).' : 'Sube el número de ejecuciones: el triángulo superior (lo observado) se parece cada vez más al inferior (la fórmula $2/(j-i+1)$).')}
      onReset={() => {
        setMode('single');
        setN(14);
        setKind('random');
        setSeed(4);
        setRunsIdx(3);
        setHover(null);
        restart();
      }}
      controls={
        <>
          <ControlGroup title={en ? "Experiment" : "Experimento"}>
            <Segmented
              value={mode}
              onChange={(v) => {
                setMode(v);
                restart();
              }}
              options={[
                { value: 'single', label: en ? 'One run' : 'Una ejecución' },
                { value: 'many', label: en ? 'Many runs' : 'Muchas ejecuciones' },
              ]}
            />
            <Segmented
              label={en ? "Input" : "Entrada"}
              value={kind}
              onChange={(v) => {
                setKind(v);
                restart();
              }}
              options={[
                { value: 'random', label: en ? 'Random' : 'Aleatoria' },
                { value: 'sorted', label: en ? 'Sorted' : 'Ordenada' },
                { value: 'reversed', label: en ? 'Reversed' : 'Inversa' },
              ]}
            />
          </ControlGroup>
          <ControlGroup title={en ? "Size" : "Tamaño"}>
            <Slider
              label={en ? "$n$, number of values" : "$n$, número de valores"}
              value={n}
              min={6}
              max={24}
              step={1}
              format={(x) => String(x)}
              onChange={(x) => {
                setN(x);
                setHover(null);
                restart();
              }}
            />
            {mode === 'many' ? (
              <Slider label={en ? "Runs" : "Ejecuciones"} value={runsIdx} min={0} max={RUNS.length - 1} step={1} format={(i) => String(RUNS[Math.round(i)])} onChange={(x) => setRunsIdx(Math.round(x))} />
            ) : (
              <Button
                onClick={() => {
                  setSeed((s) => s + 1);
                  restart();
                }}
              >
                {en ? 'Another seed' : 'Otra semilla'}
              </Button>
            )}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          {mode === 'single' ? (
            <Readout label={en ? "Comparisons so far" : "Comparaciones hasta ahora"} value={`${st.comps} ${en ? 'of' : 'de'} ${finalComps}`} emphasis />
          ) : (
            <Readout label={en ? `Mean of ${runs} runs` : `Media de ${runs} ejecuciones`} value={`${fix(many ? many.mean : 0, 1)}  (${en ? 'sd' : 'desv.'} ${fix(many ? many.sd : 0, 1)})`} emphasis />
          )}
          <Readout label={en ? "Expected $2(n+1)H_n - 4n$" : "Esperado $2(n+1)H_n - 4n$"} value={fix(expected, 1)} />
          <Readout label={en ? "Approximation $2n\\ln n$" : "Aproximación $2n\\ln n$"} value={fix(2 * n * Math.log(n), 1)} />
          <Callout tone="info">
            <RichText text={hoverInfo ?? (en ? 'Hover over the matrix: each cell is a pair of values $(i, j)$.' : 'Pasa el cursor por la matriz: cada celda es una pareja de valores $(i, j)$.')} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ padding: '0 0.1rem 0.35rem' }}>
          <Legend
            items={
              mode === 'single'
                ? [
                    { label: en ? 'pivot' : 'pivote', color: C_PIVOT, kind: 'area' },
                    { label: en ? 'smaller' : 'menores', color: C_LOW, kind: 'area' },
                    { label: en ? 'larger' : 'mayores', color: C_HIGH, kind: 'area' },
                    { label: en ? 'compared' : 'comparados', color: C_CMP, kind: 'area' },
                  ]
                : [
                    { label: en ? 'observed frequency (top right)' : 'frecuencia observada (arriba a la derecha)', color: C_CMP, kind: 'area' },
                    { label: en ? 'theory (bottom left)' : 'teoría (abajo a la izquierda)', color: C_CMP, kind: 'dash' },
                  ]
            }
          />
        </div>
        {mode === 'single' && (
          <div ref={refBars} style={{ minWidth: 0 }}>
            <div style={{ minHeight: '2.6em', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0 0.1rem' }}>{caption}</div>
            <svg width={W} height={bh + 16} role="img" aria-label={en ? "Array state during quicksort" : "Estado del array durante quicksort"} style={{ display: 'block', overflow: 'visible' }}>
              <g>{bars}</g>
              {st.kind !== 'start' && st.kind !== 'end' && st.hi > st.lo && (
                <path d={`M${rangeX1},${bh + 3} V${bh + 8} H${rangeX2} V${bh + 3}`} fill="none" stroke={C_PIVOT} strokeWidth={1.4} />
              )}
            </svg>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '0.5rem 1rem', alignItems: 'start', marginTop: '0.4rem' }}>
          <div ref={refMat} style={{ minWidth: 0 }}>
            <svg
              viewBox={`0 0 ${r2(MS)} ${r2(MS)}`}
              width={r2(MS)}
              height={r2(MS)}
              style={{ display: 'block', maxWidth: '100%', height: 'auto', touchAction: 'none' }}
              role="img"
              aria-label={en ? "Matrix of compared pairs" : "Matriz de parejas comparadas"}
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={() => setHover(null)}
            >
              {Array.from({ length: n }, (_, k) => k + 1)
                .filter((v) => v % tickEvery === 0 || v === 1)
                .map((v) => (
                  <g key={v}>
                    <text x={r2(ml + (v - 1) * cell + cell / 2)} y={13} textAnchor="middle" fontSize={9.5} fontFamily={mono} fill="var(--ink-3)">
                      {v}
                    </text>
                    <text x={ml - 5} y={r2(mt + (v - 1) * cell + cell / 2 + 3)} textAnchor="end" fontSize={9.5} fontFamily={mono} fill="var(--ink-3)">
                      {v}
                    </text>
                  </g>
                ))}
              {matrixCells}
              <line x1={ml} y1={mt} x2={r2(ml + n * cell)} y2={r2(mt + n * cell)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
              {hover && (
                <>
                  <rect x={r2(ml + (hover[1] - 1) * cell)} y={r2(mt + (hover[0] - 1) * cell)} width={r2(cell)} height={r2(cell)} fill="none" stroke="var(--ink)" strokeWidth={1.6} />
                  <rect x={r2(ml + (hover[0] - 1) * cell)} y={r2(mt + (hover[1] - 1) * cell)} width={r2(cell)} height={r2(cell)} fill="none" stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="3 2" />
                </>
              )}
            </svg>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0.1rem 0.2rem' }}>
              <RichText text={mode === 'single' ? (en ? 'Top right: compared pairs. Bottom left: $2/(j-i+1)$.' : 'Arriba a la derecha: parejas comparadas. Abajo a la izquierda: $2/(j-i+1)$.') : (en ? 'Top right: observed frequency. Bottom left: $2/(j-i+1)$.' : 'Arriba a la derecha: frecuencia observada. Abajo a la izquierda: $2/(j-i+1)$.')} />
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <LineChart
              height={Math.round(Math.max(190, Math.min(MS, 300) - 40))}
              x={{ label: en ? 'distance d = j − i' : 'distancia d = j − i', domain: [1, n - 1], ticks: 5, format: (v) => String(Math.round(v)) }}
              y={{ label: en ? 'comparison prob.' : 'prob. de comparar', domain: [0, 1.05], ticks: 5 }}
              endDots={false}
              series={[
                { name: en ? 'theory 2/(d+1)' : 'teoría 2/(d+1)', points: diag.th, color: 'var(--ink-2)', dashed: true },
                { name: mode === 'many' ? (en ? 'observed' : 'observada') : (en ? 'this run' : 'esta ejecución'), points: diag.emp, color: C_CMP },
              ]}
            />
          </div>
        </div>
        {mode === 'single' && <Player stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${steps.length}`} />}
      </div>
    </Widget>
  );
}
