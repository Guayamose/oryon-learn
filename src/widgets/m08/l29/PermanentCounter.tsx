import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, Callout, Player, useStepper, RichText, useWidth, useNarrow, rng, VIZ, r2 } from '@/widgets/kit';
import { ryser, detInt, permSign, perfectMatchings, kuhn, factorial, intFmt } from './lib';

/*
  Interactivo 4 de m08-l29: contar frente a decidir.
  Pregunta: si decidir si hay un emparejamiento perfecto es fácil, ¿por qué contarlos es #P-completo?
  Matriz 0/1 editable (biadyacencia de un grafo bipartito). Se recorren uno a uno los emparejamientos perfectos con su
  signo: la permanente los suma todos con +1, el determinante con el signo de la permutación, y las cancelaciones hacen
  que el determinante (polinómico) no sirva para contar. El estimador de Godsil-Gutman, det(A∘S)² con signos aleatorios,
  es insesgado para la permanente, pero su varianza delata por qué aproximar también es delicado.
*/

type Preset = 'banda' | 'completo' | 'azar' | 'sin';

function makeMatrix(p: Preset, n: number, seed: number): number[][] {
  const A = Array.from({ length: n }, () => new Array(n).fill(0));
  if (p === 'banda') for (let i = 0; i < n; i++) for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) A[i][j] = 1;
  if (p === 'completo') for (let i = 0; i < n; i++) A[i].fill(1);
  if (p === 'azar') {
    const r = rng(seed);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) A[i][j] = r.uniform() < 0.5 ? 1 : 0;
  }
  if (p === 'sin') {
    // las filas 1 y 2 solo pueden ir a la columna 1: Hall falla
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) A[i][j] = i < 2 ? (j === 0 ? 1 : 0) : (i + j) % 2 === 0 || j === i ? 1 : 0;
  }
  return A;
}

export default function PermanentCounter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('banda');
  const [n, setN] = useState(5);
  const [seed, setSeed] = useState(3);
  const [A, setA] = useState<number[][]>(() => makeMatrix('banda', 5, 3));
  const [samp, setSamp] = useState({ count: 0, sum: 0, sumsq: 0, seed: 1 });
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const perm = useMemo(() => ryser(A), [A]);
  const det = useMemo(() => detInt(A), [A]);
  const pms = useMemo(() => perfectMatchings(A), [A]);
  const dec = useMemo(() => kuhn(A), [A]);
  const stepper = useStepper(Math.max(1, pms.length), { interval: 1100 });
  const k = Math.min(stepper.step, Math.max(0, pms.length - 1));
  const cur = pms.length ? pms[k] : null;
  const signs = useMemo(() => pms.map((p) => permSign(p)), [pms]);
  const partialSigned = signs.slice(0, k + 1).reduce((a: number, b) => a + b, 0);

  const load = (p: Preset, nn: number, sd: number) => {
    setPreset(p);
    setN(nn);
    setSeed(sd);
    setA(makeMatrix(p, nn, sd));
    setSamp({ count: 0, sum: 0, sumsq: 0, seed: 1 });
    stepper.reset();
  };
  const reset = () => load('banda', 5, 3);
  const toggle = (i: number, j: number) => {
    const B = A.map((r) => r.slice());
    B[i][j] = 1 - B[i][j];
    setA(B);
    setSamp({ count: 0, sum: 0, sumsq: 0, seed: 1 });
    stepper.reset();
  };

  const sample = (m: number) => {
    const r = rng(1000 + samp.seed);
    let { count, sum, sumsq } = samp;
    for (let t = 0; t < m; t++) {
      const B = A.map((row) => row.map((a) => (a ? (r.uniform() < 0.5 ? -1 : 1) : 0)));
      const x = detInt(B) ** 2;
      count++;
      sum += x;
      sumsq += x * x;
    }
    setSamp({ count, sum, sumsq, seed: samp.seed + 1 });
  };
  const mean = samp.count ? samp.sum / samp.count : 0;
  const sd = samp.count > 1 ? Math.sqrt(Math.max(0, samp.sumsq / samp.count - mean * mean)) : 0;
  const se = samp.count > 1 ? sd / Math.sqrt(samp.count) : 0;

  // ---------- geometría ----------
  const twoCol = !narrow && W >= 520;
  const cell = narrow ? 34 : 38;
  const gridW = n * cell;
  const GW = twoCol ? Math.max(200, W - gridW - 40) : W;
  const GH = Math.max(n * (narrow ? 34 : 40) + 30, 170);
  const rowY = (i: number) => r2(28 + (i + 0.5) * ((GH - 34) / n));
  const xL = r2(GW * 0.22);
  const xR = r2(GW * 0.78);
  const matchedCell = (i: number, j: number) => !!cur && cur[i] === j;
  const sgn = cur ? signs[k] : 1;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (perm === 0) status = { tone: 'warn', text: en ? 'There is no perfect matching: the permanent is 0 and the decision algorithm detects this in polynomial time (here Hall’s condition fails).' : 'No hay ningún emparejamiento perfecto: la permanente es 0 y el algoritmo de decisión lo detecta en tiempo polinómico (en este caso falla la condición de Hall).' };
  else if (Math.abs(det) === perm) status = { tone: 'info', text: en ? `Here $|\\det| = \\operatorname{perm} = ${perm}$: all matchings have the same sign. This is the exception rather than the rule: for planar bipartite graphs it can be arranged by changing signs of some entries (Kasteleyn).` : `Aquí $|\\det| = \\operatorname{perm} = ${perm}$: todos los emparejamientos tienen el mismo signo. Es la excepción, no la regla: en grafos bipartitos planares se consigue a propósito cambiando el signo de algunas entradas (Kasteleyn).` };
  else status = { tone: 'good', text: en ? `There are ${perm} perfect matchings, but $\\det = ${det}$: permutation signs cancel. The determinant costs $\\bigO(n^3)$ and the permanent, as far as is known, exponential time.` : `Hay ${perm} emparejamientos perfectos, pero $\\det = ${det}$: los signos de las permutaciones se cancelan. El determinante cuesta $\\bigO(n^3)$ y la permanente, hasta donde se sabe, exponencial.` };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Select cells to add or remove edges. Step through matchings and compare the signed and unsigned sums." : "Pulsa casillas para añadir o quitar aristas. Recorre los emparejamientos y compara la suma con signos con la suma sin signos."}
      controls={
        <>
          <Segmented<Preset>
            label={en ? "Graph" : "Grafo"}
            value={preset}
            onChange={(p) => load(p, n, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'banda', label: en ? 'Band' : 'Banda' },
              { value: 'completo', label: en ? 'Complete' : 'Completo' },
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
              { value: 'sin', label: en ? 'No matching' : 'Sin emparejamiento' },
            ]}
          />
          <Slider label={en ? "Size $n$" : "Tamaño $n$"} value={n} min={3} max={6} step={1} onChange={(v) => load(preset, v, seed)} format={(v) => String(v)} />
          {preset === 'azar' && <Button onClick={() => load('azar', n, seed + 1)}>{en ? 'Another graph' : 'Otro grafo'}</Button>}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => sample(200)} disabled={perm === 0}>
              {en ? 'Sample 200 signs' : 'Muestrear 200 signos'}
            </Button>
            <Button onClick={() => setSamp({ count: 0, sum: 0, sumsq: 0, seed: 1 })} disabled={samp.count === 0}>
              {en ? 'Clear' : 'Borrar'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Perfect matching exists?" : "¿Hay emparejamiento perfecto?"} value={dec.size === n ? (en ? 'yes' : 'sí') : 'no'} color={VIZ(1)} />
          <Readout label={en ? "Search steps (decision)" : "Pasos de la búsqueda (decidir)"} value={String(dec.visits)} />
          <Readout label={en ? "Permanent (Ryser)" : "Permanente (Ryser)"} value={intFmt(perm)} color={VIZ(5)} emphasis />
          <Readout label={en ? "Determinant" : "Determinante"} value={intFmt(det)} color={VIZ(2)} />
          <Readout label={pms.length ? (en ? `Signed sum (${k + 1} of ${pms.length})` : `Suma con signos (${k + 1} de ${pms.length})`) : (en ? 'Signed sum' : 'Suma con signos')} value={pms.length ? intFmt(partialSigned) : '·'} />
          <Readout label={en ? "Products with Ryser" : "Productos con Ryser"} value={intFmt(2 ** n * n)} />
          <Readout label={en ? "Products by brute force" : "Productos por fuerza bruta"} value={intFmt(factorial(n) * n)} />
          <Readout label={samp.count ? `${en ? 'Mean' : 'Media de'} $\\det(\\mat{A}\\circ\\mat{S})^2$ (${samp.count} ${en ? 'samples' : 'muestras'})` : `${en ? 'Mean' : 'Media de'} $\\det(\\mat{A}\\circ\\mat{S})^2$`} value={samp.count ? mean.toFixed(1) : (en ? 'no samples' : 'sin muestras')} color={VIZ(7)} />
          {samp.count > 1 && <Readout label={en ? "Standard error of the mean" : "Error típico de la media"} value={`± ${se.toFixed(1)}`} />}
          {samp.count > 1 && <Readout label={en ? "Standard deviation / permanent" : "Desviación típica / permanente"} value={`${(sd / Math.max(1, perm)).toFixed(2)}`} />}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: twoCol ? `${gridW + 24}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 16, alignItems: 'center' }}>
          <div style={{ justifySelf: 'center' }}>
            <div style={{ display: 'grid', gridTemplateColumns: `22px repeat(${n}, ${cell}px)`, gap: 0 }}>
              <span />
              {Array.from({ length: n }, (_, j) => (
                <span key={`c${j}`} style={{ textAlign: 'center', font: '600 11px var(--font-sans)', color: VIZ(2) }}>{`c${j + 1}`}</span>
              ))}
              {A.map((row, i) => [
                <span key={`r${i}`} style={{ alignSelf: 'center', font: '600 11px var(--font-sans)', color: VIZ(1) }}>{`f${i + 1}`}</span>,
                ...row.map((a, j) => {
                  const m = matchedCell(i, j);
                  return (
                    <button
                      key={`${i}-${j}`}
                      type="button"
                      onClick={() => toggle(i, j)}
                      aria-label={en ? `Row ${i + 1}, column ${j + 1}: ${a ? 'edge' : 'no edge'}. Select to toggle` : `Fila ${i + 1}, columna ${j + 1}: ${a ? 'arista' : 'sin arista'}. Pulsa para cambiarla`}
                      aria-pressed={a === 1}
                      style={{
                        width: cell,
                        height: cell,
                        margin: 0,
                        padding: 0,
                        border: '1px solid var(--line)',
                        background: a ? (m ? `color-mix(in srgb, ${VIZ(5)} 55%, var(--viz-surface))` : `color-mix(in srgb, var(--ink) 14%, var(--viz-surface))`) : 'var(--viz-surface)',
                        outline: m ? `2.5px solid ${VIZ(5)}` : 'none',
                        outlineOffset: -3,
                        font: `600 ${narrow ? 13 : 14}px var(--font-mono)`,
                        color: a ? 'var(--ink)' : 'var(--ink-3)',
                        cursor: 'pointer',
                      }}
                    >
                      {a}
                    </button>
                  );
                }),
              ])}
            </div>
          </div>
          <svg width={GW} height={GH} role="img" aria-label={en ? "Bipartite graph: rows on the left, columns on the right, with current perfect matching" : "Grafo bipartito: filas a la izquierda, columnas a la derecha, con el emparejamiento perfecto en curso"} style={{ display: 'block', maxWidth: '100%' }}>
            <text x={xL} y={14} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: VIZ(1) }}>
              {en ? 'rows' : 'filas'}
            </text>
            <text x={xR} y={14} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: VIZ(2) }}>
              {en ? 'columns' : 'columnas'}
            </text>
            {A.flatMap((row, i) =>
              row.map((a, j) =>
                a ? (
                  <line
                    key={`e${i}-${j}`}
                    x1={xL}
                    y1={rowY(i)}
                    x2={xR}
                    y2={rowY(j)}
                    stroke={matchedCell(i, j) ? VIZ(5) : 'var(--ink-3)'}
                    strokeWidth={matchedCell(i, j) ? 3.6 : 1.2}
                    strokeOpacity={matchedCell(i, j) ? 1 : 0.4}
                  />
                ) : null,
              ),
            )}
            {Array.from({ length: n }, (_, i) => (
              <g key={`vl${i}`} transform={`translate(${xL}, ${rowY(i)})`}>
                <circle r={11} fill="var(--viz-surface)" stroke={VIZ(1)} strokeWidth={2} />
                <text textAnchor="middle" dominantBaseline="central" style={{ font: '700 10.5px var(--font-sans)', fill: 'var(--ink)' }}>{`f${i + 1}`}</text>
              </g>
            ))}
            {Array.from({ length: n }, (_, j) => (
              <g key={`vr${j}`} transform={`translate(${xR}, ${rowY(j)})`}>
                <circle r={11} fill="var(--viz-surface)" stroke={VIZ(2)} strokeWidth={2} />
                <text textAnchor="middle" dominantBaseline="central" style={{ font: '700 10.5px var(--font-sans)', fill: 'var(--ink)' }}>{`c${j + 1}`}</text>
              </g>
            ))}
          </svg>
        </div>
        <Legend
          items={[
            { label: en ? 'edge (entry 1)' : 'arista (entrada 1)', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'current perfect matching' : 'emparejamiento perfecto en curso', color: VIZ(5), kind: 'line' },
          ]}
        />
        {pms.length > 0 && (
          <div style={{ marginTop: '0.45rem' }}>
            <Player stepper={stepper} label={() => `σ ${k + 1} ${en ? 'of' : 'de'} ${pms.length}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '2.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          {cur ? (
            <RichText
              text={en ? `$\\sigma = (${cur.map((j) => j + 1).join(', ')})$: row $i$ with column $\\sigma(i)$. Sign ${sgn > 0 ? '$+1$' : '$-1$'}: add ${sgn > 0 ? '+1' : '−1'} to the determinant and +1 to the permanent.` : `$\\sigma = (${cur.map((j) => j + 1).join(', ')})$: fila $i$ con columna $\\sigma(i)$. Signo ${sgn > 0 ? '$+1$' : '$-1$'}: suma ${sgn > 0 ? '+1' : '−1'} al determinante y +1 a la permanente.`}
            />
          ) : (
            <RichText text={en ? "No perfect matchings to step through." : "Sin emparejamientos perfectos que recorrer."} />
          )}
        </div>
        <div style={{ marginTop: '0.35rem' }}>
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </div>
      </div>
    </Widget>
  );
}
