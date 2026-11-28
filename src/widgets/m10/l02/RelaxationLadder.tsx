import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, LineChart, useWidth, useNarrow, r2, num, VIZ } from '@/widgets/kit';

/** entero exacto con separador de miles fino (181 440), en lugar de la abreviatura de fmtCount */
const fmtCount = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
import { parseBoard, misplacedTiles, manhattanPerCell, sum, gaschnig, linearConflicts, permutationCycles, bStar, GOAL } from './lib';
import data from './ladder-data.json';

/*
  Interactivo 3 de m10-l02: la escalera de relajaciones del 8-puzzle.
  Pregunta: ¿de dónde salen las heurísticas admisibles y cómo se comparan?
  El lector quita reglas del enunciado («la ficha va a una casilla adyacente», «la casilla de destino está vacía»)
  y obtiene la heurística del problema relajado: Manhattan, Gaschnig o fichas descolocadas; puede además «criticar»
  la relajación de Manhattan con los conflictos lineales. El tablero desglosa h en una de las 100 instancias, el
  diagrama de Hasse muestra la dominancia comprobada en los 181 440 estados y la gráfica, los nodos expandidos.
  Datos: ladder-data.json, generado con exactamente el código de las celdas de la lección (A* con desempate por
  mayor g, 10 instancias por profundidad óptima d = 6, 8, ..., 24 elegidas con random.Random(2024)); las celdas
  reproducen en el navegador las filas d ≤ 18. La serie h* no es una medida: con h = h* y ese desempate, A*
  expande exactamente los d nodos de un camino óptimo.
*/

type Key = 'h0' | 'mis' | 'gas' | 'man' | 'lc' | 'star';
interface Row {
  s: string;
  d: number;
  h: Record<string, number>;
  n: Record<string, number>;
}
const ROWS = (data as { instances: Row[] }).instances;
const MEAN = (data as { meanRatio: Record<string, number> }).meanRatio;
const GREATER = (data as { greater: Record<string, number> }).greater;
const STATES = (data as { states: number }).states;
const DEPTHS = [...new Set(ROWS.map((r) => r.d))].sort((a, b) => a - b);

const INFO: Record<Key, { name: string; sub: string; color: string }> = {
  star: { name: 'Problema original', sub: '$h^*$: calcularla es resolverlo', color: 'var(--ink-2)' },
  lc: { name: 'Conflictos lineales', sub: 'Manhattan + conflictos', color: VIZ(5) },
  gas: { name: 'Gaschnig', sub: 'sin «adyacente»', color: VIZ(3) },
  man: { name: 'Manhattan', sub: 'sin «vacía»', color: VIZ(1) },
  mis: { name: 'Fichas descolocadas', sub: 'sin las dos reglas', color: VIZ(2) },
  h0: { name: '$h = 0$', sub: 'coste uniforme', color: VIZ(7) },
};

// diagrama de Hasse de la dominancia (posiciones normalizadas)
const NODES: Record<Key, [number, number]> = {
  star: [0.5, 0.07],
  lc: [0.5, 0.28],
  gas: [0.2, 0.5],
  man: [0.8, 0.5],
  mis: [0.5, 0.72],
  h0: [0.5, 0.93],
};
const LINKS: [Key, Key][] = [
  ['star', 'lc'],
  ['lc', 'gas'],
  ['lc', 'man'],
  ['gas', 'mis'],
  ['man', 'mis'],
  ['mis', 'h0'],
];

function hOf(k: Key, s: number[], d: number) {
  if (k === 'h0') return 0;
  if (k === 'mis') return misplacedTiles(s).length;
  if (k === 'man') return sum(manhattanPerCell(s));
  if (k === 'gas') return gaschnig(s);
  if (k === 'lc') return sum(manhattanPerCell(s)) + linearConflicts(s).extra;
  return d;
}

export default function RelaxationLadder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const namesEn: Record<Key, string> = { star: 'Original problem', lc: 'Linear conflicts', gas: 'Gaschnig', man: 'Manhattan', mis: 'Misplaced tiles', h0: '$h = 0$' };
  const subsEn: Record<Key, string> = { star: '$h^*$: computing it solves the puzzle', lc: 'Manhattan + conflicts', gas: 'without “adjacent”', man: 'without “empty”', mis: 'without both rules', h0: 'uniform cost' };
  const name = (k: Key) => en ? namesEn[k] : INFO[k].name;
  const [adj, setAdj] = useState(true); // regla «la ficha se mueve a una casilla adyacente»
  const [empty, setEmpty] = useState(false); // regla «la casilla de destino está vacía»
  const [critic, setCritic] = useState(false);
  const [zero, setZero] = useState(false);
  const [idx, setIdx] = useState(60);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const narrow = useNarrow();

  const sel: Key = zero ? 'h0' : adj && empty ? 'star' : adj ? (critic ? 'lc' : 'man') : empty ? 'gas' : 'mis';
  const row = ROWS[idx];
  const s = useMemo(() => parseBoard(row.s), [row]);
  const hv = hOf(sel, s, row.d);

  const pick = (k: Key) => {
    setZero(k === 'h0');
    if (k === 'h0') return;
    setAdj(k === 'star' || k === 'man' || k === 'lc');
    setEmpty(k === 'star' || k === 'gas');
    setCritic(k === 'lc');
  };

  // desglose en el tablero
  const man = manhattanPerCell(s);
  const mis = new Set(misplacedTiles(s));
  const lc = linearConflicts(s);
  const cycles = permutationCycles(s).filter((c) => !c.blank);
  const cycleOf = new Map<number, number>();
  cycles.forEach((c, k) => c.cells.forEach((i) => cycleOf.set(i, k)));

  const twoCol = width >= 600;
  const boardPx = Math.min(twoCol ? 230 : width - 8, 260);
  const cell = boardPx / 3;

  const tileFill = (i: number): string => {
    const t = s[i];
    if (!t) return 'transparent';
    if (sel === 'mis' && mis.has(t)) return `color-mix(in srgb, ${VIZ(2)} 40%, var(--viz-surface))`;
    if ((sel === 'man' || sel === 'lc') && man[i]) return `color-mix(in srgb, ${VIZ(1)} ${18 + 14 * man[i]}%, var(--viz-surface))`;
    if (sel === 'gas' && mis.has(t)) return cycleOf.has(i) ? `color-mix(in srgb, ${VIZ(3)} 50%, var(--viz-surface))` : `color-mix(in srgb, ${VIZ(3)} 24%, var(--viz-surface))`;
    return 'color-mix(in srgb, var(--ink-3) 10%, var(--viz-surface))';
  };
  const badge = (i: number): string | null => {
    const t = s[i];
    if (!t) return null;
    if (sel === 'mis') return mis.has(t) ? '1' : null;
    if (sel === 'man' || sel === 'lc') return man[i] ? String(man[i]) : null;
    if (sel === 'gas' && cycleOf.has(i)) return `c${cycleOf.get(i)! + 1}`;
    return null;
  };
  const C = (i: number): [number, number] => [r2((i % 3) * cell + cell / 2), r2(Math.floor(i / 3) * cell + cell / 2)];

  const breakdown = (() => {
    if (en) {
      if (sel === 'h0') return 'No information: $h = 0$, so A* becomes uniform-cost search.';
      if (sel === 'mis') return `${mis.size} tiles are misplaced, each one move from its position: $h = ${hv}$.`;
      if (sel === 'man') return `Sum of each tile's row and column distances to its goal: $h = ${man.filter(Boolean).join(' + ')} = ${hv}$.`;
      if (sel === 'lc') return `Manhattan (${sum(man)}) plus 2 per tile that must leave its line to undo ${lc.conflicts.reduce((a, c) => a + c.pairs.length, 0)} inverted pairs: $h = ${sum(man)} + ${lc.extra} = ${hv}$.`;
      if (sel === 'gas') return `${mis.size} misplaced tiles plus ${cycles.length} permutation cycles not containing the blank (the blank must enter each with an extra swap): $h = ${mis.size} + ${cycles.length} = ${hv}$.`;
      return `Optimal cost for this instance, computed by BFS: $h^* = ${row.d}$.`;
    }
    if (sel === 'h0') return 'Sin información: $h = 0$ y A* se reduce a coste uniforme.';
    if (sel === 'mis') return `${mis.size} fichas fuera de su casilla, cada una a un movimiento de su sitio: $h = ${hv}$.`;
    if (sel === 'man') return `Suma de las distancias en filas y columnas de cada ficha a su casilla: $h = ${man.filter(Boolean).join(' + ')} = ${hv}$.`;
    if (sel === 'lc') return `Manhattan (${sum(man)}) más 2 por cada ficha que hay que apartar de su línea para deshacer los ${lc.conflicts.reduce((a, c) => a + c.pairs.length, 0)} pares invertidos: $h = ${sum(man)} + ${lc.extra} = ${hv}$.`;
    if (sel === 'gas') return `${mis.size} fichas descolocadas más ${cycles.length} ciclo${cycles.length === 1 ? '' : 's'} de la permutación que no pasa${cycles.length === 1 ? '' : 'n'} por el hueco (el hueco tiene que entrar en cada uno con un intercambio extra): $h = ${mis.size} + ${cycles.length} = ${hv}$.`;
    return `El coste óptimo de esta instancia, calculado por BFS: $h^* = ${row.d}$.`;
  })();

  // gráfica: nodos expandidos medios por profundidad
  const series = (['h0', 'mis', 'gas', 'man', 'lc'] as Key[]).map((k) => ({
    name: name(k).replace('$h = 0$', 'h = 0'),
    color: INFO[k].color,
    dashed: k !== sel,
    points: DEPTHS.map((d) => {
      const rs = ROWS.filter((r) => r.d === d);
      return [d, sum(rs.map((r) => r.n[k])) / rs.length] as [number, number];
    }),
  }));
  series.push({ name: en ? 'h* (model: d nodes)' : 'h* (modelo: d nodos)', color: 'var(--ink-2)', dashed: sel !== 'star', points: DEPTHS.map((d) => [d, d] as [number, number]) });
  const selSeries = sel === 'star' ? null : series.find((x) => x.name === name(sel).replace('$h = 0$', 'h = 0'))!;
  const N24 = selSeries ? selSeries.points[selSeries.points.length - 1][1] : 24;
  const N12 = selSeries ? selSeries.points.find((p) => p[0] === 12)![1] : 12;

  const compare = (() => {
    if (en) {
      if (sel === 'gas' || sel === 'man') { const other = sel === 'gas' ? 'man' : 'gas'; return `${name(sel)} > ${name(other)} in ${fmtCount(GREATER[`${sel}>${other}`])} of ${fmtCount(STATES)} states, and vice versa in ${fmtCount(GREATER[`${other}>${sel}`])}: neither dominates the other. Their maximum dominates both.`; }
      if (sel === 'lc') return `It dominates Manhattan (strictly greater in ${fmtCount(GREATER['lc>man'])} states) and, in the 8-puzzle, Gaschnig too: never less in any of ${fmtCount(STATES)} states.`;
      if (sel === 'mis') return 'This is the loosest relaxation: Gaschnig and Manhattan dominate it because each retains one rule.';
      if (sel === 'star') return 'With both rules, the relaxed problem is the original: the heuristic would be perfect, but calculating it costs as much as solving the puzzle.';
      return 'Every admissible heuristic dominates $h = 0$.';
    }
    if (sel === 'gas' || sel === 'man') {
      const other = sel === 'gas' ? 'man' : 'gas';
      return `${INFO[sel].name} > ${INFO[other].name} en ${fmtCount(GREATER[`${sel}>${other}`])} de los ${fmtCount(STATES)} estados, y al revés en ${fmtCount(GREATER[`${other}>${sel}`])}: ninguna domina a la otra. Su máximo sí domina a las dos.`;
    }
    if (sel === 'lc') return `Domina a Manhattan (estrictamente mayor en ${fmtCount(GREATER['lc>man'])} estados) y, en el 8-puzzle, también a Gaschnig: nunca es menor en ninguno de los ${fmtCount(STATES)} estados.`;
    if (sel === 'mis') return `Es la relajación más laxa: Gaschnig y Manhattan la dominan, porque cada una conserva una de las dos reglas.`;
    if (sel === 'star') return 'Con las dos reglas el problema relajado es el original: la heurística sería perfecta, pero calcularla cuesta tanto como resolver el puzzle.';
    return 'Toda heurística admisible domina a $h = 0$.';
  })();

  const diagramH = twoCol ? 300 : 280;
  const diagramW = twoCol ? Math.max(260, width - boardPx - 32) : width;
  // en móvil, los nodos laterales más estrechos y más abiertos, para que «incomparables» quepa entre ellos
  const side = (k: Key) => k === 'gas' || k === 'man';
  const nodeWOf = (k: Key) => (narrow ? (side(k) ? 106 : 140) : 150);
  const posOf = (k: Key): [number, number] => (narrow && side(k) ? [k === 'gas' ? 0.17 : 0.83, NODES[k][1]] : NODES[k]);
  const sideW = nodeWOf('gas');

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setAdj(true);
        setEmpty(false);
        setCritic(false);
        setZero(false);
        setIdx(60);
      }}
      hint={en ? 'Remove or add 8-puzzle rules (or select a diagram node) and explore the instances.' : 'Quita o pon reglas del 8-puzzle (o pulsa un nodo del diagrama) y recorre las instancias.'}
      controls={
        <>
          <Toggle label={en ? 'Rule 1: the tile moves to an adjacent cell' : 'Regla 1: la ficha se mueve a una casilla adyacente'} checked={adj} onChange={(v) => { setZero(false); setAdj(v); if (!v) setCritic(false); }} />
          <Toggle label={en ? 'Rule 2: the destination cell is empty' : 'Regla 2: la casilla de destino está vacía'} checked={empty} onChange={(v) => { setZero(false); setEmpty(v); if (v) setCritic(false); }} />
          <Toggle label={en ? 'Critique the relaxation: add linear conflicts' : 'Criticar la relajación: sumar los conflictos lineales'} checked={critic} disabled={!(adj && !empty) || zero} onChange={setCritic} />
          <Slider label={en ? 'Instance' : 'Instancia'} value={idx} min={0} max={ROWS.length - 1} step={1} onChange={setIdx} format={(v) => `${en ? 'no.' : 'n.º'} ${v + 1}, h* = ${ROWS[v].d}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Heuristic' : 'Heurística'} value={name(sel).replace('$h = 0$', 'h = 0')} color={INFO[sel].color} />
          <Readout label={en ? '$h$ for this instance / $h^*$' : '$h$ en esta instancia / $h^*$'} value={`${hv} / ${row.d}`} emphasis />
          <Readout label={en ? `Mean $h/h^*$ across ${fmtCount(STATES)} states` : `$h/h^*$ medio en los ${fmtCount(STATES)} estados`} value={sel === 'star' ? '1' : num(MEAN[sel], 3)} />
          <Readout label={en ? 'Mean expanded at $d = 12$ ($b^*$)' : 'Expandidos de media a $d = 12$ ($b^*$)'} value={`${num(N12, 1)} (${num(bStar(N12, 12), 3)})`} />
          <Readout label={en ? 'Mean expanded at $d = 24$ ($b^*$)' : 'Expandidos de media a $d = 24$ ($b^*$)'} value={`${fmtCount(Math.round(N24))} (${num(bStar(N24, 24), 3)})`} />
          <Callout tone="info">
            <RichText text={compare} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: twoCol ? `${boardPx}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: twoCol ? 24 : 12, alignItems: 'start' } as CSSProperties}>
          <div style={{ minWidth: 0, justifySelf: twoCol ? 'start' : 'center' }}>
            <svg width={boardPx} height={boardPx} viewBox={`0 0 ${r2(boardPx)} ${r2(boardPx)}`} style={{ display: 'block' }} role="img" aria-label={`${en ? 'Board for instance' : 'Tablero de la instancia'} ${idx + 1}: ${breakdown}`}>
              {s.map((t, i) => {
                const [x, y] = [r2((i % 3) * cell), r2(Math.floor(i / 3) * cell)];
                const b = badge(i);
                return (
                  <g key={i}>
                    <rect x={r2(x + 2)} y={r2(y + 2)} width={r2(cell - 4)} height={r2(cell - 4)} rx={6} fill={tileFill(i)} stroke={t ? 'var(--ink-3)' : 'none'} strokeWidth={1} />
                    {t > 0 && (
                      <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 9)} textAnchor="middle" style={{ font: `700 ${r2(cell * 0.36)}px var(--font-sans)`, fill: 'var(--ink)' }}>
                        {t}
                      </text>
                    )}
                    {b && (
                      <text x={r2(x + cell - 9)} y={r2(y + 17)} textAnchor="end" style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink-2)' }}>
                        {b}
                      </text>
                    )}
                  </g>
                );
              })}
              {sel === 'lc' &&
                lc.conflicts.flatMap((c, k) =>
                  c.pairs.map(([a, b], j) => {
                    const [x1, y1] = C(a);
                    const [x2, y2] = C(b);
                    const horiz = c.line === 'fila';
                    const bend = 0.32 * cell * (j % 2 ? -1 : 1);
                    const qx = r2((x1 + x2) / 2 + (horiz ? 0 : bend));
                    const qy = r2((y1 + y2) / 2 + (horiz ? bend : 0));
                    return <path key={`${k}-${j}`} d={`M${x1},${y1} Q${qx},${qy} ${x2},${y2}`} fill="none" stroke={VIZ(8)} strokeWidth={2.6} strokeDasharray="5 3" />;
                  }),
                )}
            </svg>
            <div style={{ font: '400 0.78rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 4, textAlign: 'center' }}>{en ? 'goal' : 'meta'}: {GOAL.slice(0, 3).join(' ')} / {GOAL.slice(3, 6).join(' ')} / {GOAL.slice(6, 8).join(' ')} {en ? 'and blank' : 'y el hueco'}</div>
          </div>
          <div style={{ minWidth: 0 }}>
            <svg width="100%" viewBox={`0 0 ${r2(diagramW)} ${diagramH}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Heuristic dominance diagram' : 'Diagrama de dominancia entre heurísticas'}>
              {LINKS.map(([a, b]) => {
                const [x1, y1] = posOf(a);
                const [x2, y2] = posOf(b);
                return <line key={a + b} x1={r2(x1 * diagramW)} y1={r2(y1 * diagramH)} x2={r2(x2 * diagramW)} y2={r2(y2 * diagramH)} stroke="var(--viz-axis)" strokeWidth={1.4} />;
              })}
              <line x1={r2(posOf('gas')[0] * diagramW + sideW / 2)} y1={r2(0.5 * diagramH)} x2={r2(posOf('man')[0] * diagramW - sideW / 2)} y2={r2(0.5 * diagramH)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 4" />
              <text x={r2(0.5 * diagramW)} y={r2(0.5 * diagramH - 6)} textAnchor="middle" style={{ font: `500 ${narrow ? 9.5 : 10.5}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                {en ? 'incomparable' : 'incomparables'}
              </text>
              {(Object.keys(NODES) as Key[]).map((k) => {
                const [x, y] = posOf(k);
                const cx = r2(x * diagramW);
                const cy = r2(y * diagramH);
                const active = k === sel;
                const nodeW = nodeWOf(k);
                return (
                  <g key={k} style={{ cursor: 'pointer' }} onClick={() => pick(k)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(k); } }} aria-label={`${en ? 'Choose' : 'Elegir'} ${name(k)}`}>
                    <rect x={r2(cx - nodeW / 2)} y={r2(cy - 19)} width={nodeW} height={38} rx={8} fill={active ? `color-mix(in srgb, ${INFO[k].color} 22%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={INFO[k].color} strokeWidth={active ? 2.6 : 1.2} />
                    <text x={cx} y={r2(cy - 3)} textAnchor="middle" style={{ font: `650 ${narrow ? 11 : 12}px var(--font-sans)`, fill: 'var(--ink)' }}>
                      {name(k).replace('$h = 0$', 'h = 0')}
                    </text>
                    <text x={cx} y={r2(cy + 12)} textAnchor="middle" style={{ font: `400 ${narrow ? 9.5 : 10.5}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
                      {(en ? subsEn[k] : INFO[k].sub).replace('$h^*$', 'h*')}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', textAlign: 'center' }}>{en ? `each line connects a heuristic to one it dominates (checked over ${fmtCount(STATES)} states)` : `cada línea une una heurística con otra a la que domina (comprobado en los ${fmtCount(STATES)} estados)`}</div>
          </div>
        </div>
        <div style={{ margin: '0.6rem 0 0.2rem', font: '400 0.85rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <RichText text={breakdown} />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>{en ? 'Nodes expanded by A* (mean of 10 instances per depth, logarithmic scale)' : 'Nodos expandidos por A* (media de 10 instancias por profundidad, escala logarítmica)'}</div>
        <LineChart series={series} x={{ label: en ? 'optimal depth d' : 'profundidad óptima d', domain: [6, 24] }} y={{ label: en ? 'expanded' : 'expandidos', log: true, domain: [4, 200000] }} height={narrow ? 240 : 270} />
      </div>
    </Widget>
  );
}
