import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Toggle, Readout, Legend, Player, useStepper, RichText, useWidth, VIZ } from '@/widgets/kit';
import { editTable, hirschbergFrames, pathCost, px } from './lib';

/*
  Interactivo 4 de m08-l15: Hirschberg divide la tabla.
  Solo se guardan filas sueltas. Para el rectángulo actual se calcula la fila central hacia delante (F) y hacia atrás (B);
  la columna que minimiza F + B es el punto por el que pasa un camino óptimo. Se recursa en los dos subrectángulos,
  de la mitad de alto, y los casos base (una sola fila) completan el camino. Se cuentan las celdas calculadas y la memoria.
*/

const PRESETS: Record<string, { a: string; b: string; label: string }> = {
  agtacgca: { a: 'AGTACGCA', b: 'TATGC', label: 'AGTACGCA / TATGC' },
  intention: { a: 'intention', b: 'execution', label: 'intention / execution' },
  dna: { a: 'ACGTTGCAAT', b: 'AGTCGTACAT', label: 'ACGTTGCAAT / AGTCGTACAT' },
  kitten: { a: 'kitten', b: 'sitting', label: 'kitten / sitting' },
  custom: { a: '', b: '', label: 'Escribir las mías' },
};

const clean = (s: string) => [...s].filter((ch) => ch.charCodeAt(0) >= 32).slice(0, 12).join('');
const HOME_STEP = 4;
const COL_F = VIZ(1);
const COL_B = VIZ(2);
const COL_SUM = VIZ(5);
// colores por profundidad que no chocan con F (azul), B y el camino (naranja) ni el punto de corte (magenta)
const DEPTH_COLORS = [7, 3, 8, 6, 4];
const depthColor = (d: number) => VIZ(DEPTH_COLORS[d % DEPTH_COLORS.length]);

export default function HirschbergSplit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('agtacgca');
  const [a, setA] = useState(PRESETS.agtacgca.a);
  const [b, setB] = useState(PRESETS.agtacgca.b);
  const [showFull, setShowFull] = useState(false);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);

  const m = a.length;
  const n = b.length;
  const H = useMemo(() => hirschbergFrames(a, b), [a, b]);
  const table = useMemo(() => editTable(a, b, { ins: 1, del: 1, sub: 1 }), [a, b]);
  const stepper = useStepper(H.frames.length, { interval: 900 });
  const s = Math.min(stepper.step, H.frames.length - 1);
  const f = H.frames[s];
  const [i0, i1, j0, j1] = f.rect;
  const len = j1 - j0;

  const pickPreset = (k: string) => {
    setPreset(k);
    if (k !== 'custom') {
      setA(PRESETS[k].a);
      setB(PRESETS[k].b);
      stepper.reset();
    }
  };
  const edit = (which: 'a' | 'b', v: string) => {
    setPreset('custom');
    if (which === 'a') setA(clean(v));
    else setB(clean(v));
    stepper.reset();
  };
  const reset = () => {
    setPreset('agtacgca');
    setA(PRESETS.agtacgca.a);
    setB(PRESETS.agtacgca.b);
    setShowFull(false);
    stepper.setPlaying(false);
    stepper.setStep(HOME_STEP);
  };
  // estado inicial que ya enseña algo: la fila central del rectángulo completo, con F, B y el punto de corte
  useEffect(() => {
    stepper.setStep(HOME_STEP);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- geometría ----------
  const cs = Math.max(22, Math.min(38, Math.floor((w - 6) / (n + 2))));
  const W = (n + 2) * cs + 4;
  const tableH = (m + 2) * cs + 4;
  const stripH = 78;
  const Ht = tableH + stripH + 8;
  const cx = (j: number) => px(2 + (j + 1) * cs + cs / 2);
  const cy = (i: number) => px(2 + (i + 1) * cs + cs / 2);
  const gx = (j: number) => px(2 + (j + 1) * cs); // borde izquierdo de la columna j
  const gy = (i: number) => px(2 + (i + 1) * cs);
  const small = cs < 30;

  const showRow = f.mid >= 0 && (f.kind === 'call' || f.kind === 'forward' || f.kind === 'backward' || f.kind === 'cut');
  const nCalls = f.rects.length;
  const done = f.kind === 'done';
  const finalCost = pathCost(a, b, H.path, { ins: 1, del: 1, sub: 1 });
  const classic = (m + 1) * (n + 1);
  const ratio = m * n > 0 ? f.cells / (m * n) : 0;

  let explain: string;
  const sub = `$[${i0}, ${i1}] \\times [${j0}, ${j1}]$`;
  if (f.kind === 'start') {
    explain = en ? `The classical table has ${classic} cells and reconstruction must store them all. Hirschberg stores only a few rows: each step solves **one rectangle** and splits it in two. Press play.` : `La tabla clásica tiene ${classic} celdas y la reconstrucción necesita guardarlas todas. Hirschberg guardará solo unas pocas filas: cada paso resuelve **un rectángulo** y lo parte en dos. Pulsa reproducir.`;
  } else if (f.kind === 'call') {
    explain = en ? `Rectangle ${sub} (depth ${f.depth}). Take the middle row $i = ${f.mid}$ and calculate the distance from each prefix of $b$ to prefixes of $a$ up to that row, storing only the last row.` : `Rectángulo ${sub} (profundidad ${f.depth}). Se toma la fila central $i = ${f.mid}$ y se calcula la distancia de cada prefijo de $b$ a los prefijos de $a$ hasta esa fila, guardando solo la última fila.`;
  } else if (f.kind === 'forward') {
    explain = en ? `Forward: $F[j]$ is the distance between $a_{${i0 + 1}..${f.mid}}$ and the first $j$ characters in the range of $b$. These ${len + 1} numbers use two working rows.` : `Hacia delante: $F[j]$ es la distancia entre $a_{${i0 + 1}..${f.mid}}$ y los primeros $j$ caracteres del rango de $b$. Son ${len + 1} números, calculados con dos filas de trabajo.`;
  } else if (f.kind === 'backward') {
    explain = en ? `Backward: $B[j]$ is the distance between $a_{${f.mid + 1}..${i1}}$ and the characters of $b$ from $j$ to the end of the range. It is calculated the same way with reversed strings.` : `Hacia atrás: $B[j]$ es la distancia entre $a_{${f.mid + 1}..${i1}}$ y los caracteres de $b$ desde $j$ hasta el final del rango. Se calcula igual, con las cadenas invertidas.`;
  } else if (f.kind === 'cut') {
    explain = en ? `An optimal path crosses row ${f.mid} at column $j = ${j0 + f.k}$, where $F + B$ is minimal (**${f.fwd[f.k] + f.bwd[f.k]}**). Two rectangles remain, each with half the rows, solved separately.` : `Un camino óptimo atraviesa la fila ${f.mid} en la columna $j = ${j0 + f.k}$: es donde $F + B$ es mínimo (**${f.fwd[f.k] + f.bwd[f.k]}**). Quedan dos rectángulos, cada uno con la mitad de filas, y se resuelven por separado.`;
  } else if (f.kind === 'base') {
    explain = en ? `Base case in ${sub}. ${i1 === i0 ? 'Rectangle without rows: only insertions remain.' : len === 0 ? 'Rectangle without columns: only deletions remain.' : 'One row: solve directly with a one-row table.'}` : `Caso base en ${sub}. ${f.note}`;
  } else {
    explain = en ? `Complete path with ${nCalls} rectangles. Its cost is **${finalCost}**, equal to the full table distance (**${table.D[m][n]}**); ${f.cells} cells were calculated (${ratio.toFixed(2)} times $m \\cdot n$), with a conceptual peak of ${f.mem} row cells versus ${classic} table cells.` : `Camino completo con ${nCalls} rectángulos. Su coste es **${finalCost}**, igual a la distancia de la tabla completa (**${table.D[m][n]}**), y se calcularon ${f.cells} celdas (${ratio.toFixed(2)} veces $m \\cdot n$) con un máximo conceptual de ${f.mem} celdas de filas, frente a las ${classic} de la tabla.`;
  }

  // barras de la franja F+B
  const sums = f.fwd.length > 0 && f.bwd.length > 0 ? f.fwd.map((v, j) => v + f.bwd[j]) : [];
  const sumMax = sums.length ? Math.max(...sums) : 1;
  const barY = tableH + 8;
  const barH = stripH - 28;

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Play step by step: forward middle row (blue), backward (orange), split point (magenta) and the two subrectangles. The visualizer stores the full table for comparison; enable “Show full table” to see what the conceptual algorithm avoids storing.' : 'Reproduce paso a paso: fila central hacia delante (azul), hacia atrás (naranja), punto de corte (magenta) y los dos subrectángulos. El visualizador guarda la tabla completa para comparar; activa «Mostrar la tabla completa» para ver lo que evita guardar el algoritmo conceptual.'}
      controls={
        <>
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} onChange={pickPreset} options={Object.entries(PRESETS).map(([value, v]) => ({ value, label: en && value === 'custom' ? 'Enter my own' : v.label }))} />
          <label style={{ display: 'grid', gap: 3, font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>
            {en ? 'FIRST STRING (ROWS)' : 'PRIMERA CADENA (FILAS)'}
            <input value={a} onChange={(e) => edit('a', e.target.value)} spellCheck={false} maxLength={12} aria-label={en ? 'Row string' : 'Cadena de las filas'} style={{ font: '0.92rem var(--font-mono)', padding: '0.3rem 0.45rem', border: '1px solid var(--viz-axis)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', minWidth: 0 }} />
          </label>
          <label style={{ display: 'grid', gap: 3, font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>
            {en ? 'SECOND STRING (COLUMNS)' : 'SEGUNDA CADENA (COLUMNAS)'}
            <input value={b} onChange={(e) => edit('b', e.target.value)} spellCheck={false} maxLength={12} aria-label={en ? 'Column string' : 'Cadena de las columnas'} style={{ font: '0.92rem var(--font-mono)', padding: '0.3rem 0.45rem', border: '1px solid var(--viz-axis)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', minWidth: 0 }} />
          </label>
          <Toggle label={en ? 'Show full table (stored for comparison)' : 'Mostrar la tabla completa (guardada para comparar)'} checked={showFull} onChange={setShowFull} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Cells calculated so far' : 'Celdas calculadas hasta ahora'} value={String(f.cells)} color={VIZ(2)} emphasis />
          <Readout label={en ? 'Work / (m·n)' : 'Trabajo / (m·n)'} value={m * n > 0 ? ratio.toFixed(2) : '0'} />
          <Readout label={en ? 'Conceptual peak row cells' : 'Máximo conceptual de celdas de filas'} value={String(f.mem)} color={VIZ(1)} />
          <Readout label={en ? 'Classical table memory (cells)' : 'Memoria de la tabla clásica (celdas)'} value={String(classic)} />
          <Readout label={en ? 'Rectangles solved or opened' : 'Rectángulos resueltos o abiertos'} value={String(nCalls)} />
          {done && <Readout label={en ? 'Path cost / distance' : 'Coste del camino / distancia'} value={`${finalCost} / ${table.D[m][n]}`} color={VIZ(3)} />}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={Ht} role="img" aria-label={en ? 'Alignment table with nested Hirschberg rectangles, middle row and split point' : 'Tabla de alineamiento con los rectángulos anidados de Hirschberg, la fila central y el punto de corte'} style={{ display: 'block', maxWidth: '100%', margin: '0 auto' }}>
          {Array.from({ length: n + 1 }, (_, j) => (
            <text key={`t${j}`} x={cx(j)} y={cy(-1)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${small ? 12 : 14}px var(--font-mono)`, fill: j === 0 ? 'var(--ink-3)' : VIZ(5) }}>
              {j === 0 ? 'ε' : b[j - 1]}
            </text>
          ))}
          {Array.from({ length: m + 1 }, (_, i) => (
            <text key={`l${i}`} x={cx(-1)} y={cy(i)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${small ? 12 : 14}px var(--font-mono)`, fill: i === 0 ? 'var(--ink-3)' : VIZ(1) }}>
              {i === 0 ? 'ε' : a[i - 1]}
            </text>
          ))}
          {/* celdas */}
          {Array.from({ length: m + 1 }, (_, i) =>
            Array.from({ length: n + 1 }, (_, j) => {
              const inCur = i >= i0 && i <= i1 && j >= j0 && j <= j1;
              const onMid = showRow && i === f.mid && j >= j0 && j <= j1;
              return (
                <g key={`${i}-${j}`}>
                  <rect
                    x={gx(j) + 1}
                    y={gy(i) + 1}
                    width={cs - 2}
                    height={cs - 2}
                    rx={3}
                    fill={onMid ? `color-mix(in srgb, ${VIZ(4)} 24%, var(--viz-surface))` : inCur && !done ? `color-mix(in srgb, ${VIZ(1)} 9%, var(--viz-surface))` : 'var(--surface-2)'}
                    stroke="var(--viz-grid)"
                    strokeWidth={1}
                  />
                  {showFull && !onMid && (
                    <text x={cx(j)} y={cy(i) + 1} textAnchor="middle" dominantBaseline="central" style={{ font: `500 ${small ? 9.5 : 11}px var(--font-sans)`, fill: 'var(--ink-muted)' }}>
                      {table.D[i][j]}
                    </text>
                  )}
                </g>
              );
            }),
          )}
          {/* valores de la fila central */}
          {showRow &&
            Array.from({ length: len + 1 }, (_, t) => {
              const j = j0 + t;
              const chosen = f.kind === 'cut' && t === f.k;
              return (
                <g key={`fb${t}`}>
                  {f.fwd.length > 0 && (
                    <text x={cx(j)} y={cy(f.mid) - (f.bwd.length > 0 ? cs * 0.24 : 0)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${small ? 9.5 : 11.5}px var(--font-sans)`, fill: COL_F }}>
                      {f.fwd[t]}
                    </text>
                  )}
                  {f.bwd.length > 0 && (
                    <text x={cx(j)} y={cy(f.mid) + cs * 0.26} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${small ? 9.5 : 11.5}px var(--font-sans)`, fill: COL_B }}>
                      {f.bwd[t]}
                    </text>
                  )}
                  {chosen && <rect x={gx(j) + 1} y={gy(f.mid) + 1} width={cs - 2} height={cs - 2} rx={3} fill="none" stroke={COL_SUM} strokeWidth={3} />}
                </g>
              );
            })}
          {/* rectángulos anidados */}
          {f.rects.map((r, t) => {
            const inset = Math.min(6, r.depth * 1.6);
            const cur = r.rect[0] === i0 && r.rect[1] === i1 && r.rect[2] === j0 && r.rect[3] === j1 && !done;
            return (
              <rect
                key={`r${t}`}
                x={gx(r.rect[2]) + 1 + inset}
                y={gy(r.rect[0]) + 1 + inset}
                width={Math.max(2, gx(r.rect[3]) + cs - 2 - gx(r.rect[2]) - 2 * inset)}
                height={Math.max(2, gy(r.rect[1]) + cs - 2 - gy(r.rect[0]) - 2 * inset)}
                rx={5}
                fill="none"
                stroke={depthColor(r.depth)}
                strokeWidth={cur ? 3 : 1.5}
                strokeDasharray={cur ? undefined : '5 3'}
                opacity={cur ? 1 : 0.75}
              />
            );
          })}
          {/* trozos de camino resueltos */}
          {f.segs.map((sg, t) => (
            <polyline key={`sg${t}`} points={sg.map(([i, j]) => `${cx(j)},${cy(i)}`).join(' ')} fill="none" stroke={VIZ(2)} strokeWidth={3.4} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
          ))}
          {/* puntos de corte */}
          {f.cuts.map(([i, j], t) => (
            <circle key={`cut${t}`} cx={cx(j)} cy={cy(i)} r={t === f.cuts.length - 1 && f.kind === 'cut' ? 5.5 : 4.5} fill={COL_SUM} stroke="var(--viz-surface)" strokeWidth={1.6} />
          ))}
          {/* franja de F + B */}
          <text x={2} y={barY + 8} style={{ font: '600 0.72rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? (sums.length ? 'F + B by column (minimum marks the split)' : 'F + B by column (shown after both rows are calculated)') : (sums.length ? 'F + B por columna (el mínimo marca el punto de corte)' : 'F + B por columna (aparece al calcular las dos filas)')}
          </text>
          {sums.map((v, t) => {
            const j = j0 + t;
            const bh = Math.max(3, (v / Math.max(1, sumMax)) * (barH - 12));
            const chosen = f.kind === 'cut' && t === f.k;
            return (
              <g key={`bar${t}`}>
                <rect x={gx(j) + 4} y={barY + 14 + (barH - 12 - bh)} width={cs - 8} height={bh} rx={3} fill={chosen ? COL_SUM : `color-mix(in srgb, ${COL_SUM} 28%, var(--viz-surface))`} stroke={chosen ? 'var(--ink)' : 'none'} strokeWidth={1.4} />
                <text x={cx(j)} y={barY + barH + 14} textAnchor="middle" style={{ font: `${chosen ? 700 : 500} ${small ? 9.5 : 11}px var(--font-sans)`, fill: chosen ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {v}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? '$F$: forward' : '$F$: hacia delante', color: COL_F, kind: 'dot' },
            { label: en ? '$B$: backward' : '$B$: hacia atrás', color: COL_B, kind: 'dot' },
            { label: en ? 'split point' : 'punto de corte', color: COL_SUM, kind: 'dot' },
            { label: en ? 'solved path' : 'camino ya resuelto', color: VIZ(2), kind: 'line' },
            { label: en ? 'nested rectangles (one color per depth)' : 'rectángulos anidados (un color por profundidad)', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Player stepper={stepper} label={(k) => `${en ? 'step' : 'paso'} ${k + 1} / ${H.frames.length}`} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '4.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
