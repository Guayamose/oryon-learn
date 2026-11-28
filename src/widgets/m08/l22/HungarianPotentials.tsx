import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { hungarianFrames, assignmentCost, sum, prng, px, fmtInt, type HFrame } from './lib';

/*
  Interactivo 2 de m08-l22: el algoritmo húngaro como dualidad.
  Matriz de costes de 5×5 con los potenciales u (filas) y v (columnas). Cada paso hace crecer el árbol alternante
  por una arista ajustada; si no la hay, sube los potenciales lo justo (δ) para crearla. Una barra compara el valor
  dual Σu + Σv, que nunca baja y acota el óptimo por debajo, con el coste del emparejamiento parcial.
*/

type Preset = 'texto' | 'azar';
const N = 5;
const TEXT_MATRIX = [
  [1, 9, 1, 4, 8],
  [3, 9, 1, 7, 4],
  [6, 2, 4, 7, 4],
  [8, 2, 7, 5, 9],
  [8, 1, 6, 7, 5],
];

function randomMatrix(seed: number) {
  const r = prng(seed * 2654435761);
  return Array.from({ length: N }, () => Array.from({ length: N }, () => 1 + Math.floor(r() * 9)));
}

function bruteOpt(C: number[][]) {
  let best = Infinity;
  const used = new Array(N).fill(false);
  const rec = (i: number, acc: number) => {
    if (acc >= best) return;
    if (i === N) {
      best = acc;
      return;
    }
    for (let j = 0; j < N; j++)
      if (!used[j]) {
        used[j] = true;
        rec(i + 1, acc + C[i][j]);
        used[j] = false;
      }
  };
  rec(0, 0);
  return best;
}

const cellName = (c: [number, number]) => `(${c[0] + 1}, ${c[1] + 1})`;

function explain(f: HFrame, C: number[][], k: number, en = false): string {
  const D = sum(f.u) + sum(f.v);
  if (en) {
    if (f.kind === 'start') return 'All potentials are 0. Since costs are nonnegative, $u_i + v_j \\le c_{ij}$ holds in every cell, and $\\sum u + \\sum v = 0$ is a (trivial) lower bound on the optimum. The algorithm inserts rows one at a time.';
    if (f.kind === 'row') return `Row ${f.row + 1} is inserted and forms the alternating tree by itself. We must reach a free column using only **tight** cells with reduced cost $\\bar c_{ij} = c_{ij} - u_i - v_j = 0$ (shaded).`;
    if (f.kind === 'grow') {
      const c = f.cell!;
      const tail = f.free ? `Column ${f.col + 1} is free: there is an augmenting path.` : `Column ${f.col + 1} is already matched to row ${f.colRow[f.col] + 1}, which also enters the tree.`;
      return f.delta > 0 ? `No tight cell leaves the tree. The smallest slack between its rows and outside columns is at ${cellName(c)}, equal to $\\delta = ${f.delta}$. Add $\\delta$ to $u$ on tree rows and subtract it from $v$ on tree columns: tree cells remain tight, no constraint is violated, and ${cellName(c)} becomes tight. The dual value increases by ${f.delta} to ${D}. ${tail}` : `Cell ${cellName(c)} is already tight ($\\delta = 0$): column ${f.col + 1} enters the tree without changing potentials. ${tail}`;
    }
    if (f.kind === 'augment') return `The alternating path (magenta borders) is flipped: ${k} rows are now assigned. Matching cost ${assignmentCost(C, f.colRow)} equals dual value ${D}: it is the optimal assignment of these ${k} rows, certified by the potentials.`;
    return `Complete assignment with cost ${assignmentCost(C, f.colRow)}, equal to $\\sum u + \\sum v = ${D}$. Chosen cells are tight (complementary slackness) and all have $\\bar c_{ij} \\ge 0$ (dual feasibility): by weak duality, no assignment costs less.`;
  }
  if (f.kind === 'start')
    return 'Todos los potenciales valen 0. Como los costes son no negativos, $u_i + v_j \\le c_{ij}$ se cumple en todas las celdas y $\\sum u + \\sum v = 0$ es una cota inferior (trivial) del óptimo. El algoritmo inserta las filas de una en una.';
  if (f.kind === 'row')
    return `Se inserta la fila ${f.row + 1}. Ella sola forma el árbol alternante. Hay que llegar a una columna libre usando solo celdas **ajustadas**, las de coste reducido $\\bar c_{ij} = c_{ij} - u_i - v_j = 0$ (sombreadas).`;
  if (f.kind === 'grow') {
    const c = f.cell!;
    const tail = f.free
      ? `La columna ${f.col + 1} está libre: hay camino aumentante.`
      : `La columna ${f.col + 1} ya está emparejada con la fila ${f.colRow[f.col] + 1}, que entra también en el árbol.`;
    if (f.delta > 0)
      return `Ninguna celda ajustada sale del árbol. La menor holgura entre sus filas y las columnas de fuera está en la celda ${cellName(c)} y vale $\\delta = ${f.delta}$. Se suma $\\delta$ a $u$ en las filas del árbol y se resta a $v$ en sus columnas: las celdas del árbol siguen ajustadas, ninguna restricción se viola y ${cellName(c)} pasa a ajustada. El valor dual sube ${f.delta}, hasta ${D}. ${tail}`;
    return `La celda ${cellName(c)} ya está ajustada ($\\delta = 0$): la columna ${f.col + 1} entra en el árbol sin tocar los potenciales. ${tail}`;
  }
  if (f.kind === 'augment')
    return `Se invierte el camino alternante (celdas con borde magenta): ahora hay ${k} filas asignadas. El coste del emparejamiento, ${assignmentCost(C, f.colRow)}, coincide con el valor dual, ${D}: es la asignación óptima de esas ${k} filas, y los potenciales lo certifican.`;
  return `Asignación completa de coste ${assignmentCost(C, f.colRow)}, igual a $\\sum u + \\sum v = ${D}$. Las celdas elegidas están ajustadas (holgura complementaria) y todas tienen $\\bar c_{ij} \\ge 0$ (factibilidad dual): por dualidad débil, ninguna asignación cuesta menos.`;
}

export default function HungarianPotentials({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('texto');
  const [seed, setSeed] = useState(5);
  const [C, setC] = useState<number[][]>(TEXT_MATRIX);
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const frames = useMemo(() => hungarianFrames(C), [C]);
  const opt = useMemo(() => bruteOpt(C), [C]);
  const stepper = useStepper(frames.length, { interval: 1600 });
  const s = Math.min(stepper.step, frames.length - 1);
  const f = frames[s];
  const D = sum(f.u) + sum(f.v);
  const k = f.colRow.filter((r) => r >= 0).length;
  const cost = assignmentCost(C, f.colRow);

  const load = (p: Preset, sd: number) => {
    setPreset(p);
    setSeed(sd);
    setC(p === 'texto' ? TEXT_MATRIX : randomMatrix(sd));
    setSel(null);
    stepper.reset();
  };
  const setCell = (val: number) => {
    if (!sel) return;
    const next = C.map((row) => [...row]);
    next[sel[0]][sel[1]] = val;
    setC(next);
    stepper.setPlaying(false);
    stepper.setStep(10000); // se ajusta al último fotograma: se ve el nuevo certificado
  };

  // ---------- geometría ----------
  const cs = narrow ? 46 : 56;
  const labW = narrow ? 50 : 66;
  const topH = narrow ? 44 : 48;
  const gridW = labW + N * cs;
  const x0 = px(Math.max(4, (W - gridW) / 2));
  const y0 = 6;
  const cx = (j: number) => px(x0 + labW + j * cs);
  const cy = (i: number) => px(y0 + topH + i * cs);
  const barTop = y0 + topH + N * cs + 26;
  const barH = 15;
  const Hsvg = barTop + 2 * (barH + 22) + 18;
  const barX0 = narrow ? 8 : x0;
  const barW = (narrow ? W - 16 : gridW) - 0;
  const vmax = Math.max(opt, D, cost, 1) * 1.12;
  const bx = (val: number) => px(barX0 + (Math.max(0, val) / vmax) * barW);

  const pathSet = new Set(f.path.map(([i, j]) => `${i}-${j}`));
  const isNew = (i: number, j: number) => f.cell && f.cell[0] === i && f.cell[1] === j;

  return (
    <Widget
      locale={locale}
      onReset={() => load('texto', 5)}
      hint={en ? 'Play the algorithm or advance step by step. Click a cell and change its cost with the slider to see the new optimum and its certifying potentials.' : 'Reproduce el algoritmo o avanza paso a paso. Pulsa una celda y cambia su coste con el deslizador: verás el nuevo óptimo y los potenciales que lo certifican.'}
      controls={
        <>
          <Segmented<Preset>
            label={en ? 'Matrix' : 'Matriz'}
            value={preset}
            onChange={(p) => load(p, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'texto', label: en ? 'Text example' : 'La del texto' },
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
            ]}
          />
          {preset === 'azar' && <Button onClick={() => load('azar', seed + 1)}>{en ? 'Another matrix' : 'Otra matriz'}</Button>}
          <Slider
            label={sel ? (en ? `Cost of cell ${cellName(sel)}` : `Coste de la celda ${cellName(sel)}`) : (en ? 'Cost (choose a cell)' : 'Coste (elige una celda)')}
            value={sel ? C[sel[0]][sel[1]] : 0}
            min={0}
            max={12}
            step={1}
            onChange={setCell}
            disabled={!sel}
            format={(x) => String(Math.round(x))}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Dual value $\\sum u + \\sum v$' : 'Valor dual $\\sum u + \\sum v$'} value={fmtInt(D)} color={VIZ(3)} emphasis />
          <Readout label={en ? 'Cost of $M$' : 'Coste de $M$'} value={String(cost)} color={VIZ(1)} />
          <Readout label={en ? 'Optimum (brute force)' : 'Óptimo (fuerza bruta)'} value={String(opt)} color="var(--ink-2)" />
          <Readout label={en ? 'Assigned rows' : 'Filas asignadas'} value={`${k} ${en ? 'of' : 'de'} ${N}`} />
          <Readout label={en ? '$\\delta$ for this step' : '$\\delta$ de este paso'} value={f.kind === 'grow' ? String(f.delta) : '·'} color={VIZ(5)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={Hsvg} role="img" aria-label={en ? 'Cost matrix with row and column potentials, tight cells, matching, and dual-value versus cost bars' : 'Matriz de costes con potenciales de filas y columnas, celdas ajustadas, emparejamiento y barra de valor dual frente a coste'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* cabecera de columnas: v_j */}
          {Array.from({ length: N }, (_, j) => (
            <g key={`cv${j}`}>
              <rect x={cx(j) + 3} y={y0} width={cs - 6} height={topH - 8} rx={6} fill={f.T[j] ? `color-mix(in srgb, ${VIZ(2)} 24%, var(--viz-surface))` : 'var(--surface-2)'} stroke={f.T[j] ? VIZ(2) : 'none'} strokeWidth={1.4} />
              <text x={px(cx(j) + cs / 2)} y={y0 + 14} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {`col ${j + 1}`}
              </text>
              <text x={px(cx(j) + cs / 2)} y={y0 + 30} textAnchor="middle" style={{ font: `700 ${narrow ? 12 : 13}px var(--font-sans)`, fill: 'var(--ink)' }}>
                {`v = ${fmtInt(f.v[j])}`}
              </text>
            </g>
          ))}
          {/* filas: u_i */}
          {Array.from({ length: N }, (_, i) => (
            <g key={`ru${i}`}>
              <rect x={x0} y={cy(i) + 3} width={labW - 6} height={cs - 6} rx={6} fill={f.S[i] ? `color-mix(in srgb, ${VIZ(2)} 24%, var(--viz-surface))` : 'var(--surface-2)'} stroke={f.row === i ? VIZ(5) : f.S[i] ? VIZ(2) : 'none'} strokeWidth={f.row === i ? 2.2 : 1.4} />
              <text x={px(x0 + (labW - 6) / 2)} y={px(cy(i) + cs / 2 - 7)} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {`${en ? 'row' : 'fila'} ${i + 1}`}
              </text>
              <text x={px(x0 + (labW - 6) / 2)} y={px(cy(i) + cs / 2 + 9)} textAnchor="middle" style={{ font: `700 ${narrow ? 12 : 13}px var(--font-sans)`, fill: 'var(--ink)' }}>
                {`u = ${fmtInt(f.u[i])}`}
              </text>
            </g>
          ))}
          {/* celdas */}
          {C.map((row, i) =>
            row.map((c, j) => {
              const red = c - f.u[i] - f.v[j];
              const tight = red === 0;
              const matched = f.colRow[j] === i;
              const onPath = pathSet.has(`${i}-${j}`);
              const isSel = sel && sel[0] === i && sel[1] === j;
              const fresh = isNew(i, j);
              const x = cx(j);
              const y = cy(i);
              return (
                <g
                  key={`c${i}${j}`}
                  onClick={() => setSel(isSel ? null : [i, j])}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  aria-label={en ? `Cell row ${i + 1}, column ${j + 1}: cost ${c}, reduced cost ${red}` : `Celda fila ${i + 1}, columna ${j + 1}: coste ${c}, coste reducido ${red}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSel(isSel ? null : [i, j]);
                    }
                  }}
                >
                  <rect x={x + 2} y={y + 2} width={cs - 4} height={cs - 4} rx={5} fill={tight ? `color-mix(in srgb, ${VIZ(3)} 26%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={onPath || fresh ? VIZ(5) : isSel ? 'var(--ink)' : 'var(--viz-grid)'} strokeWidth={onPath || fresh ? 3 : isSel ? 2 : 1} strokeDasharray={isSel && !onPath && !fresh ? '4 3' : undefined} />
                  {matched && <circle cx={px(x + cs / 2)} cy={px(y + cs / 2 + 1)} r={narrow ? 13 : 15} fill={`color-mix(in srgb, ${VIZ(1)} 22%, var(--viz-surface))`} stroke={VIZ(1)} strokeWidth={2.4} />}
                  <text x={px(x + cs / 2)} y={px(y + cs / 2 + 1)} textAnchor="middle" dominantBaseline="central" style={{ font: `${matched ? 800 : 600} ${narrow ? 14 : 16}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                    {c}
                  </text>
                  <text x={px(x + cs - 7)} y={px(y + 12)} textAnchor="end" style={{ font: '600 9.5px var(--font-sans)', fill: tight ? VIZ(6) : 'var(--ink-3)', pointerEvents: 'none' }}>
                    {fmtInt(red)}
                  </text>
                </g>
              );
            }),
          )}
          {/* barra primal frente a dual */}
          <text x={barX0} y={barTop - 9} style={{ font: '600 0.76rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Dual value versus matching cost' : 'Valor dual frente a coste del emparejamiento'}
          </text>
          {[
            { label: 'dual', val: D, color: VIZ(3) },
            { label: en ? 'cost of M' : 'coste de M', val: cost, color: VIZ(1) },
          ].map((b, r) => {
            const y = barTop + r * (barH + 22);
            return (
              <g key={b.label}>
                <rect x={barX0} y={y} width={barW} height={barH} rx={4} fill="var(--surface-2)" />
                <rect x={barX0} y={y} width={px(Math.max(0, bx(b.val) - barX0))} height={barH} rx={4} fill={b.color} opacity={0.85} style={{ transition: 'width 0.45s' }} />
                <text x={barX0 + 6} y={y + barH + 13} style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                  {`${b.label}: ${fmtInt(b.val)}`}
                </text>
              </g>
            );
          })}
          <line x1={bx(opt)} x2={bx(opt)} y1={barTop - 4} y2={barTop + 2 * barH + 26} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="4 3" />
          <text x={bx(opt) - 4} y={barTop + 2 * barH + 38} textAnchor="end" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {`${en ? 'optimum' : 'óptimo'} ${opt}`}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? 'tight cell ($\\bar c_{ij} = 0$)' : 'celda ajustada ($\\bar c_{ij} = 0$)', color: VIZ(3), kind: 'area' },
            { label: en ? 'matched' : 'emparejada', color: VIZ(1), kind: 'dot' },
            { label: en ? 'alternating tree' : 'árbol alternante', color: VIZ(2), kind: 'area' },
            { label: en ? 'new edge or path' : 'arista nueva o camino', color: VIZ(5), kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }}>
          <Player
            locale={locale}
            stepper={stepper}
            label={() => en ? (f.kind === 'start' ? 'start' : f.kind === 'done' ? 'end' : `row ${f.row + 1}: ${f.kind === 'row' ? 'enters' : f.kind === 'grow' ? 'grows' : 'augments'}`) : (f.kind === 'start' ? 'inicio' : f.kind === 'done' ? 'fin' : `fila ${f.row + 1}: ${f.kind === 'row' ? 'entra' : f.kind === 'grow' ? 'crece' : 'aumenta'}`)}
          />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '6.2em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain(f, C, k, en)} />
        </div>
      </div>
    </Widget>
  );
}
