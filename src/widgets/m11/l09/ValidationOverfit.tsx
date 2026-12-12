import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, SvgText, logScaleOf, scaleOf, linearTicks, makeRng, panelTitle, permutation, unpackBits, expectedMaxNormal, type Tick } from './lib';
import { HITS_B64, HITS_ROWS, HITS_COLS, HITS_ROW_BYTES } from './data';

/*
  Interactivo 3 de m11-l09: sobreajustar la validación.
  Datos reales: aciertos de 200 configuraciones de SGD (pérdida logística, alpha en [1e−5, 1e−3], eta0 en
  [0.03, 0.3], 27 épocas) sobre los 797 ejemplos reservados, calculados en la celda «Sobreajustar la validación».
  En cada repetición se sortean n_val ejemplos de validación y el resto hace de test intocable; la búsqueda
  prueba las N primeras configuraciones de un orden aleatorio, elige la de menor error de validación y se anotan
  su error de validación y su error de test. Se promedian 150 repeticiones.
  Modelo «errores independientes»: misma tasa de error de cada configuración, pero sus fallos son Bernoulli
  independientes entre configuraciones y ejemplos (el caso de configuraciones que no se parecen en nada).
  Predicción: aproximación normal equicorrelacionada, brecha ≈ sqrt(d / (2 n_val)) · E[máx de N normales],
  con d el desacuerdo medio entre dos configuraciones.
*/

const REPS = 150;
const NS = [1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 70, 100, 150, 200];
type Mode = 'real' | 'indep';

const REAL = unpackBits(HITS_B64, HITS_ROWS, HITS_COLS, HITS_ROW_BYTES);

function independent(seed: number): Uint8Array {
  const g = makeRng(900 + seed);
  const out = new Uint8Array(HITS_ROWS * HITS_COLS);
  for (let c = 0; c < HITS_ROWS; c++) {
    let s = 0;
    for (let i = 0; i < HITS_COLS; i++) s += REAL[c * HITS_COLS + i];
    const p = s / HITS_COLS;
    for (let i = 0; i < HITS_COLS; i++) out[c * HITS_COLS + i] = g.uniform() < p ? 1 : 0;
  }
  return out;
}

function stats(M: Uint8Array) {
  // desacuerdo medio entre pares, patrones distintos y ejemplos con desacuerdo
  const rows = HITS_ROWS;
  const cols = HITS_COLS;
  const acc = new Float64Array(rows);
  for (let c = 0; c < rows; c++) {
    let s = 0;
    for (let i = 0; i < cols; i++) s += M[c * cols + i];
    acc[c] = s / cols;
  }
  let dis = 0;
  let pairs = 0;
  for (let a = 0; a < rows; a++)
    for (let b = a + 1; b < rows; b++) {
      let d = 0;
      for (let i = 0; i < cols; i++) d += M[a * cols + i] ^ M[b * cols + i];
      dis += d / cols;
      pairs++;
    }
  const patterns = new Set<string>();
  for (let c = 0; c < rows; c++) patterns.add(M.subarray(c * cols, (c + 1) * cols).join(''));
  let contested = 0;
  for (let i = 0; i < cols; i++) {
    let s = 0;
    for (let c = 0; c < rows; c++) s += M[c * cols + i];
    if (s > 0 && s < rows) contested++;
  }
  let meanErr = 0;
  for (let c = 0; c < rows; c++) meanErr += 1 - acc[c];
  return { d: dis / pairs, patterns: patterns.size, contested, meanErr: meanErr / rows };
}

function simulate(M: Uint8Array, nVal: number, seed: number) {
  const g = makeRng(31 + 7 * seed + nVal);
  const rows = HITS_ROWS;
  const cols = HITS_COLS;
  const bestVal = new Float64Array(NS.length);
  const testOf = new Float64Array(NS.length);
  const total = new Float64Array(rows);
  for (let c = 0; c < rows; c++) {
    let s = 0;
    for (let i = 0; i < cols; i++) s += M[c * cols + i];
    total[c] = s;
  }
  const ve = new Float64Array(rows);
  for (let rep = 0; rep < REPS; rep++) {
    const perm = permutation(g, cols);
    for (let c = 0; c < rows; c++) {
      let s = 0;
      const base = c * cols;
      for (let k = 0; k < nVal; k++) s += M[base + perm[k]];
      ve[c] = s;
    }
    const conf = permutation(g, rows);
    let best = -1;
    let bestHits = -1;
    let q = 0;
    for (let n = 1; n <= rows && q < NS.length; n++) {
      const c = conf[n - 1];
      if (ve[c] > bestHits) {
        bestHits = ve[c];
        best = c;
      }
      if (n === NS[q]) {
        bestVal[q] += 1 - bestHits / nVal;
        testOf[q] += 1 - (total[best] - bestHits) / (cols - nVal);
        q++;
      }
    }
  }
  for (let q = 0; q < NS.length; q++) {
    bestVal[q] /= REPS;
    testOf[q] /= REPS;
  }
  return { bestVal: Array.from(bestVal), testOf: Array.from(testOf) };
}

export default function ValidationOverfit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('real');
  const [nVal, setNVal] = useState(100);
  const [nIdx, setNIdx] = useState(NS.indexOf(100));
  const [seed, setSeed] = useState(1);
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [sim, setSim] = useState<ReturnType<typeof simulate> | null>(null);
  const [busy, setBusy] = useState(true);

  const M = useMemo(() => (mode === 'real' ? REAL : independent(seed)), [mode, seed]);
  const st = useMemo(() => stats(M), [M]);

  useEffect(() => {
    setBusy(true);
    const id = window.setTimeout(() => {
      setSim(simulate(M, nVal, seed));
      setBusy(false);
    }, 20);
    return () => window.clearTimeout(id);
  }, [M, nVal, seed]);

  const N = NS[nIdx];
  const pred = (n: number) => Math.sqrt(st.d / (2 * nVal)) * expectedMaxNormal(n);
  const H = narrow ? 250 : 290;
  const m = { l: 44, r: 12, t: 12, b: 36 };
  const sx = logScaleOf(1, 200, m.l, w - m.r);
  const vals = sim ? [...sim.bestVal, ...sim.testOf, st.meanErr] : [st.meanErr];
  const yLo = Math.max(0, Math.min(...vals, st.meanErr - pred(200)) - 0.005);
  const yHi = Math.max(...vals) + 0.006;
  const sy = scaleOf(yLo, yHi, H - m.b, m.t);
  const xTicks: Tick[] = [1, 3, 10, 30, 100, 200].map((v) => ({ v, label: String(v) }));
  const line = (ys: number[]) => ys.map((v, q) => `${q ? 'L' : 'M'}${sx(NS[q])},${sy(v)}`).join('');
  const predLine = NS.map((n, q) => `${q ? 'L' : 'M'}${sx(n)},${sy(st.meanErr - pred(n))}`).join('');

  const gap = sim ? sim.testOf[nIdx] - sim.bestVal[nIdx] : NaN;
  const reset = () => {
    setMode('real');
    setNVal(100);
    setNIdx(NS.indexOf(100));
    setSeed(1);
  };
  const C_VAL = 'var(--viz-2)';
  const C_TEST = 'var(--viz-1)';

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase the number of configurations tested and watch the two curves separate; increase validation size and they move closer. Then switch to independent errors." : "Sube el número de configuraciones probadas y mira cómo se separan las dos curvas; agranda la validación y se juntan. Después cambia a errores independientes."}
      controls={
        <>
          <Segmented
            label={en ? "Configurations" : "Configuraciones"}
            value={mode}
            onChange={(v) => setMode(v as Mode)}
            options={[
              { value: 'real', label: en ? 'All 200 real' : 'Las 200 reales' },
              { value: 'indep', label: en ? 'Independent errors' : 'Errores independientes' },
            ]}
          />
          <Slider label={en ? "Validation examples $n_{\\text{val}}$" : "Ejemplos de validación $n_{\\text{val}}$"} value={nVal} min={25} max={600} step={25} onChange={setNVal} format={(v) => String(v)} />
          <Slider label={en ? "Configurations tested $N$" : "Configuraciones probadas $N$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={setNIdx} format={(v) => String(NS[v])} color={C_VAL} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Repeat the draws' : 'Repetir los sorteos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Best validation with $N = ${N}$` : `Mejor validación con $N = ${N}$`} value={sim ? num(sim.bestVal[nIdx], 4) : '…'} color={C_VAL} />
          <Readout label={en ? "Untouched test for the chosen configuration" : "Test intocable de la elegida"} value={sim ? num(sim.testOf[nIdx], 4) : '…'} color={C_TEST} />
          <Readout label={en ? "Test minus validation gap" : "Brecha test menos validación"} value={sim ? `${num(100 * gap, 2)} ${en ? 'points' : 'puntos'}` : '…'} emphasis />
          <Readout label={en ? "Predicted gap for equicorrelated normals" : "Brecha predicha si fueran normales equicorrelacionadas"} value={`${num(100 * pred(N), 2)} ${en ? 'points' : 'puntos'}`} />
          <Readout label={en ? "Mean disagreement $d$ between two configurations" : "Desacuerdo medio $d$ entre dos configuraciones"} value={num(st.d, 4)} />
          <Readout label={en ? "Distinct classifiers" : "Clasificadores distintos"} value={`${st.patterns} ${en ? 'of' : 'de'} 200`} />
          <Readout label={en ? "Examples where they disagree" : "Ejemplos en los que discrepan"} value={`${st.contested} ${en ? 'of' : 'de'} 797`} />
          <Callout tone={mode === 'real' ? 'info' : 'warn'}>
            <RichText
              text={
                mode === 'real'
                  ? (en ? `The 200 configurations produce only ${st.patterns} distinct classifiers and disagree on ${st.contested} examples: the maximum plateaus early because there are not many independent bets. The chosen model’s test stays near the mean error on this finite sample, ${num(st.meanErr, 4)}: this diagnostic shows little gain while validation appears optimistic.` : `Las 200 configuraciones solo producen ${st.patterns} clasificadores distintos y discrepan en ${st.contested} ejemplos: el máximo se estanca pronto porque no hay muchas apuestas independientes. El test de la elegida queda cerca del error medio de este conjunto finito, ${num(st.meanErr, 4)}: este diagnóstico muestra poca mejora mientras la validación parece optimista.`)
                  : (en ? `With independent errors, each configuration is a new bet on validation and the minimum keeps decreasing with $N$: optimism is much greater than with the real configurations.` : `Con fallos independientes, cada configuración es una apuesta nueva sobre la validación y el mínimo sigue bajando con $N$: el optimismo es mucho mayor que con las configuraciones reales.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Mean of ${REPS} searches with randomly drawn validation and test splits${busy ? ' · calculating…' : ''}` : `Media de ${REPS} búsquedas con particiones validación y test sorteadas${busy ? ' · calculando…' : ''}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, opacity: busy ? 0.55 : 1, transition: 'opacity 120ms' }}>
        <Frame width={w} height={H} m={m} sx={sx} sy={sy} xTicks={xTicks} yTicks={linearTicks(yLo, yHi, 5)} xLabel={en ? "configurations tested N (log scale)" : "configuraciones probadas N (escala log)"} yLabel="error" ariaLabel={en ? "Best validation error and test error of the selected configuration versus number of configurations tested" : "Mejor error de validación y error de test de la configuración elegida frente al número de configuraciones probadas"}>
          <line x1={m.l} x2={w - m.r} y1={sy(st.meanErr)} y2={sy(st.meanErr)} stroke="var(--ink)" strokeWidth={1.4} />
          <SvgText x={w - m.r - 4} y={sy(st.meanErr) - 6} anchor="end" size={10.5} color="var(--ink)">
            {`${en ? 'mean error on sample' : 'error medio del conjunto'} ${num(st.meanErr, 4)}`}
          </SvgText>
          <path d={predLine} fill="none" stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="5 4" />
          {sim && <path d={line(sim.testOf)} fill="none" stroke={C_TEST} strokeWidth={2.4} />}
          {sim && <path d={line(sim.bestVal)} fill="none" stroke={C_VAL} strokeWidth={2.4} />}
          {sim &&
            NS.map((n, q) => (
              <g key={n}>
                <circle cx={sx(n)} cy={sy(sim.testOf[q])} r={2.6} fill={C_TEST} />
                <circle cx={sx(n)} cy={sy(sim.bestVal[q])} r={2.6} fill={C_VAL} />
              </g>
            ))}
          <line x1={sx(N)} x2={sx(N)} y1={m.t} y2={H - m.b} stroke="var(--viz-axis)" strokeWidth={1} strokeDasharray="3 3" />
          {sim && <line x1={sx(N)} x2={sx(N)} y1={sy(sim.testOf[nIdx])} y2={sy(sim.bestVal[nIdx])} stroke="var(--ink)" strokeWidth={3} opacity={0.5} />}
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? "best validation error" : "mejor error de validación", color: C_VAL, kind: 'line' },
          { label: en ? "test of the chosen configuration" : "test de la configuración elegida", color: C_TEST, kind: 'line' },
          { label: en ? "mean error on sample" : "error medio del conjunto", color: 'var(--ink)', kind: 'line' },
          { label: en ? "equicorrelated normal prediction" : "predicción normal equicorrelacionada", color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
