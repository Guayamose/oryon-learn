import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { regin, binaryNeqAC, type EdgeClass } from './lib';

/*
  Interactivo 2 de m10-l10: alldifferent como emparejamiento.
  Pregunta: ¿qué valores puede eliminar alldifferent que la consistencia de arco sobre las ≠ binarias no ve?
  Grafo de valores (variables arriba, valores abajo). Se calcula en vivo un emparejamiento máximo (caminos de
  aumento), las componentes fuertemente conexas del grafo orientado (Tarjan) y lo alcanzable desde los valores
  libres; las aristas que no están en ningún emparejamiento que cubra las variables se podan (Régin, 1994).
  El lector edita los dominios en la tabla y compara con lo que poda la consistencia de arco binaria.
  Datos: el ejemplo por defecto es el de la figura 2 de Régin (1994); el resto son casos pequeños construidos
  para mostrar un conjunto de Hall, el principio del palomar y un candidato oculto de sudoku.
*/

type Preset = 'regin' | 'hall' | 'pigeon' | 'sudoku';
const PRESETS: Record<Preset, { label: string; nVals: number; doms: number[][] }> = {
  regin: { label: 'Régin (1994)', nVals: 7, doms: [[1, 2], [2, 3], [1, 3], [2, 4], [3, 4, 5, 6], [6, 7]] },
  hall: { label: 'Conjunto de Hall', nVals: 4, doms: [[1, 2], [1, 2], [1, 2, 3], [1, 2, 3, 4]] },
  pigeon: { label: 'Palomar', nVals: 4, doms: [[1, 2, 3], [1, 2, 3], [1, 2, 3], [1, 2, 3], [1, 2, 3, 4]] },
  sudoku: { label: 'Fila de sudoku', nVals: 5, doms: [[1, 2], [1, 2, 3], [1, 2], [3, 4, 5], [3, 4]] },
};
const toGrid = (doms: number[][], nVals: number) => doms.map((d) => Array.from({ length: nVals }, (_, v) => d.includes(v + 1)));
const sub = (i: number) => String.fromCharCode(0x2081 + i);

const STYLE: Record<EdgeClass, { color: string; width: number; dash?: string; label: string }> = {
  matched: { color: 'var(--accent)', width: 3.4, label: 'en el emparejamiento' },
  cycle: { color: VIZ(3), width: 1.8, label: 'en un ciclo alternante par (misma componente fuerte)' },
  path: { color: VIZ(2), width: 1.8, label: 'en un camino alternante par desde un valor libre' },
  pruned: { color: VIZ(8), width: 1.6, dash: '5 4', label: 'en ningún emparejamiento que cubra las variables: se poda' },
};

export default function AlldiffMatching() {
  const [preset, setPreset] = useState<Preset>('regin');
  const [grid, setGrid] = useState<boolean[][]>(() => toGrid(PRESETS.regin.doms, PRESETS.regin.nVals));
  const [arrows, setArrows] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const nVals = grid[0]?.length ?? 0;
  const n = grid.length;

  const res = useMemo(() => regin(grid, nVals), [grid, nVals]);
  const bin = useMemo(() => binaryNeqAC(grid), [grid]);

  const load = (p: Preset) => {
    setPreset(p);
    setGrid(toGrid(PRESETS[p].doms, PRESETS[p].nVals));
  };
  const toggle = (x: number, v: number) => setGrid(grid.map((row, i) => (i === x ? row.map((b, j) => (j === v ? !b : b)) : row)));

  const W = Math.max(280, width);
  const H = narrow ? 190 : 210;
  const yX = 34;
  const yV = H - 34;
  const pad = 26;
  const xOf = (i: number, k: number) => r2(pad + ((i + 0.5) * (W - 2 * pad)) / k);
  const R = narrow ? 13 : 15;

  const edges: { x: number; v: number; c: EdgeClass }[] = [];
  grid.forEach((row, x) => row.forEach((b, v) => b && edges.push({ x, v, c: res.cls[x][v]! })));
  const order: EdgeClass[] = ['pruned', 'cycle', 'path', 'matched'];
  edges.sort((a, b) => order.indexOf(a.c) - order.indexOf(b.c));

  const prunedList = grid
    .map((row, x) => {
      const vals = row.map((b, v) => (b && res.cls[x][v] === 'pruned' ? v + 1 : 0)).filter(Boolean);
      return vals.length ? `$x_${x + 1}$: ${vals.join(', ')}` : '';
    })
    .filter(Boolean);

  const message = !res.feasible
    ? `No existe un emparejamiento que cubra las ${n} variables (el máximo tiene ${res.size}). Las variables ${res.hall!.map((x) => `$x_${x + 1}$`).join(', ')} solo pueden tomar ${new Set(res.hall!.flatMap((x) => grid[x].map((b, v) => (b ? v : -1)).filter((v) => v >= 0))).size} valores distintos entre todas: es un conjunto de Hall violado y la restricción falla sin buscar. La consistencia de arco binaria ${bin.wipe ? 'también lo detecta aquí' : 'no detecta nada'}.`
    : res.prunedCount === 0
      ? 'Todas las aristas están en algún emparejamiento que cubre las variables: alldifferent es arco-consistente y no poda nada.'
      : `Régin poda ${res.prunedCount} valor${res.prunedCount > 1 ? 'es' : ''} (${prunedList.join('; ')}). La consistencia de arco sobre las ≠ binarias poda ${bin.removed}.`;

  const cellSize = narrow ? 26 : 28;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        load('regin');
        setArrows(false);
      }}
      hint="Pulsa las casillas de la tabla, bajo el grafo, para quitar o devolver valores a los dominios. Prueba también los otros ejemplos."
      controls={
        <>
          <Segmented<Preset> label="Ejemplo" value={preset} onChange={load} options={(Object.keys(PRESETS) as Preset[]).map((k) => ({ value: k, label: PRESETS[k].label }))} />
          <Toggle label="Orientar las aristas (emparejamiento: variable → valor; resto: valor → variable)" checked={arrows} onChange={setArrows} />
        </>
      }
      readouts={
        <>
          <Readout label="Emparejamiento máximo" value={`${res.size} de ${n} variables`} />
          <Readout label="Valores podados por alldifferent (Régin)" value={res.feasible ? String(res.prunedCount) : 'falla'} emphasis />
          <Readout label="Valores podados por AC sobre las ≠ binarias" value={bin.wipe ? `${bin.removed} y falla` : String(bin.removed)} />
          <Readout label="Valores libres (sin emparejar)" value={res.freeVals.length ? res.freeVals.map((v) => v + 1).join(', ') : 'ninguno'} />
          <Callout tone={!res.feasible ? 'warn' : res.prunedCount > bin.removed ? 'good' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label="Grafo bipartito entre variables y valores">
          <defs>
            {(Object.keys(STYLE) as EdgeClass[]).map((k) => (
              <marker key={k} id={`ad-arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={STYLE[k].color} />
              </marker>
            ))}
          </defs>
          {edges.map(({ x, v, c }) => {
            const s = c === 'pruned' && !res.feasible ? { color: 'var(--ink-3)', width: 1.2, dash: undefined } : STYLE[c];
            const x1 = xOf(x, n);
            const x2 = xOf(v, nVals);
            // recortar en los círculos
            const dx = x2 - x1;
            const dy = yV - yX;
            const L = Math.hypot(dx, dy);
            const ax = r2(x1 + (dx * (R + 1)) / L);
            const ay = r2(yX + (dy * (R + 1)) / L);
            const bx = r2(x2 - (dx * (R + 3)) / L);
            const by = r2(yV - (dy * (R + 3)) / L);
            const toVal = c === 'matched';
            return (
              <line
                key={`${x}-${v}`}
                x1={toVal || !arrows ? ax : bx}
                y1={toVal || !arrows ? ay : by}
                x2={toVal || !arrows ? bx : ax}
                y2={toVal || !arrows ? by : ay}
                stroke={s.color}
                strokeWidth={s.width}
                strokeDasharray={s.dash}
                opacity={c === 'pruned' ? 0.85 : 1}
                markerEnd={arrows ? `url(#ad-arrow-${c})` : undefined}
              />
            );
          })}
          {grid.map((_, x) => (
            <g key={`x${x}`}>
              <circle cx={xOf(x, n)} cy={yX} r={R} fill="var(--viz-surface)" stroke={res.hall?.includes(x) ? VIZ(8) : VIZ(1)} strokeWidth={res.hall?.includes(x) ? 2.6 : 1.6} />
              <text x={xOf(x, n)} y={r2(yX + 4)} textAnchor="middle" style={{ font: `650 ${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--ink)' }}>
                {`x${sub(x)}`}
              </text>
            </g>
          ))}
          {Array.from({ length: nVals }, (_, v) => {
            const free = res.freeVals.includes(v);
            return (
              <g key={`v${v}`}>
                <rect x={r2(xOf(v, nVals) - R)} y={r2(yV - R)} width={2 * R} height={2 * R} rx={5} fill={free ? `color-mix(in srgb, ${VIZ(2)} 22%, var(--viz-surface))` : 'var(--viz-surface)'} stroke="var(--ink-3)" strokeWidth={1.2} />
                <text x={xOf(v, nVals)} y={r2(yV + 4)} textAnchor="middle" style={{ font: `650 ${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {v + 1}
                </text>
              </g>
            );
          })}
        </svg>
          <div style={{ minWidth: 0, overflowX: 'auto', margin: '0.2rem 0 0.4rem' }}>
            <table style={{ margin: '0 auto', borderCollapse: 'collapse', font: '500 12px var(--font-sans)', color: 'var(--ink-2)' }} aria-label="Dominios: filas variables, columnas valores">
              <thead>
                <tr>
                  <th style={{ padding: '0 6px 0 0', textAlign: 'left', fontWeight: 600 }}>D</th>
                  {Array.from({ length: nVals }, (_, v) => (
                    <th key={v} style={{ width: cellSize, textAlign: 'center', fontWeight: 600 }}>
                      {v + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.map((row, x) => (
                  <tr key={x}>
                    <td style={{ padding: '0 6px 0 0', fontWeight: 600, color: 'var(--ink)' }}>{`x${sub(x)}`}</td>
                    {row.map((b, v) => {
                      const c = b ? (res.feasible || res.cls[x][v] === 'matched' ? res.cls[x][v] : null) : null;
                      return (
                        <td key={v} style={{ padding: 1 }}>
                          <button
                            type="button"
                            onClick={() => toggle(x, v)}
                            aria-pressed={b}
                            aria-label={`x${x + 1} = ${v + 1}`}
                            style={{
                              width: cellSize,
                              height: cellSize - 4,
                              borderRadius: 4,
                              cursor: 'pointer',
                              border: `1.5px solid ${b ? (c === 'pruned' ? VIZ(8) : 'var(--ink-3)') : 'var(--viz-grid)'}`,
                              background: b ? (c === 'matched' ? 'color-mix(in srgb, var(--accent) 30%, var(--viz-surface))' : c === 'pruned' ? `color-mix(in srgb, ${VIZ(8)} 16%, var(--viz-surface))` : 'var(--viz-surface)') : 'transparent',
                              color: b ? 'var(--ink)' : 'var(--ink-3)',
                              font: '600 11px var(--font-sans)',
                              textDecoration: c === 'pruned' ? 'line-through' : undefined,
                            }}
                          >
                            {b ? v + 1 : '·'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              ...(Object.keys(STYLE) as EdgeClass[]).map((k) => ({ label: STYLE[k].label, color: STYLE[k].color, kind: (k === 'pruned' ? 'dash' : 'line') as 'dash' | 'line' })),
              { label: 'valor libre', color: `color-mix(in srgb, ${VIZ(2)} 22%, var(--viz-surface))`, kind: 'area' as const },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
