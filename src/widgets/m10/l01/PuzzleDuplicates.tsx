import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, LineChart, Callout, RichText, useWidth, useNarrow, r2, fmtCount, pct, VIZ } from '@/widgets/kit';
import { puzzleTree, walkCounts, bfsLayers, annulus, type TreeMode, type PNode } from './lib';

/*
  Interactivo 3 de m10-l01: duplicados en el 8-puzzle.
  Pregunta: ¿cuántos nodos del árbol de búsqueda son estados repetidos y cuándo compensa guardar los explorados?
  El árbol de búsqueda desde el estado con el hueco en el centro se dibuja en anillos (profundidad = radio; cada
  nodo ocupa un ángulo proporcional a sus hojas). Color: estado nuevo, repetición de un estado menos profundo
  (ciclo) o de uno de la misma profundidad alcanzado por otro camino (transposición). Al pasar el ratón por un nodo
  se resaltan todas sus copias. Tres modos: árbol completo, sin deshacer el último movimiento y grafo (explorados).
  Debajo, recuentos exactos hasta profundidad 30: caminos del hueco (programación dinámica) frente a estados
  distintos (anchura sobre los 181 440 estados alcanzables).
*/

const ROOT = '123405678';
const KMAX = 30;
const COL = { new: VIZ(1), cycle: VIZ(8), transposition: VIZ(2) } as const;

function MiniBoard({ s, size, en }: { s: string; size: number; en: boolean }) {
  const c = size / 3;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${en ? "board" : "tablero"} ${s}`}>
      {[...s].map((ch, i) => {
        const x = (i % 3) * c;
        const y = Math.floor(i / 3) * c;
        return (
          <g key={i}>
            <rect x={r2(x + 1.5)} y={r2(y + 1.5)} width={r2(c - 3)} height={r2(c - 3)} rx={4} fill={ch === '0' ? 'var(--viz-grid)' : 'var(--surface-2)'} stroke="var(--line-strong)" />
            {ch !== '0' && (
              <text x={r2(x + c / 2)} y={r2(y + c / 2 + 5)} textAnchor="middle" fontSize={r2(c * 0.42)} fontWeight={700} fill="var(--ink)">
                {ch}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function PuzzleDuplicates({locale = 'es'}: {locale?: 'es' | 'en'} = {}) {
  const en = locale === 'en';
  const [mode, setMode] = useState<TreeMode>('tree');
  const [D, setD] = useState(7);
  const [hover, setHover] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [layers, setLayers] = useState<number[] | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(620, 260);
  const narrow = useNarrow();

  useEffect(() => {
    setMounted(true);
    // anchura completa sobre el espacio alcanzable, fuera del primer pintado
    const id = window.setTimeout(() => setLayers(bfsLayers(ROOT)), 60);
    return () => window.clearTimeout(id);
  }, []);

  const nodes = useMemo(() => (mounted ? puzzleTree(ROOT, D, mode) : []), [mounted, D, mode]);
  const counts = useMemo(() => {
    const c = { new: 0, cycle: 0, transposition: 0 };
    for (const n of nodes) c[n.kind]++;
    return c;
  }, [nodes]);

  const side = narrow ? Math.min(width, 360) : Math.min(width * 0.62, 430);
  const R = side / 2 - 4;
  const r0 = R * 0.09;
  const ring = (R - r0) / D;
  const cx = side / 2;
  const cy = side / 2;

  const paths = useMemo(
    () =>
      nodes.slice(1).map((n, k) => {
        const i = k + 1;
        const ri = r0 + (n.depth - 1) * ring;
        const arc = (n.a1 - n.a0) * 2 * Math.PI * (ri + ring);
        return (
          <path
            key={i}
            data-i={i}
            d={annulus(cx, cy, ri, ri + ring, n.a0, n.a1)}
            fill={COL[n.kind]}
            fillOpacity={n.kind === 'new' ? 0.75 : 0.85}
            stroke={arc > 3 ? 'var(--viz-surface)' : 'none'}
            strokeWidth={arc > 3 ? 0.7 : 0}
          />
        );
      }),
    [nodes, r0, ring, cx, cy],
  );

  const hovered: PNode | null = hover !== null && nodes[hover] ? nodes[hover] : null;
  const copies = hovered ? nodes.filter((n) => n.state === hovered.state) : [];

  const tree = useMemo(() => walkCounts(4, KMAX, false), []);
  const noundo = useMemo(() => walkCounts(4, KMAX, true), []);
  const cum = (a: number[]) => {
    let s = 0;
    return a.map((x, k) => [k, (s += x)] as [number, number]);
  };
  const series = [
    { name: (en ? "full tree" : "árbol completo"), points: cum(tree), color: VIZ(8) },
    { name: (en ? "tree without undo" : "árbol sin deshacer"), points: cum(noundo), color: VIZ(2) },
    ...(layers ? [{ name: (en ? "graph: distinct states" : "grafo: estados distintos"), points: cum(layers).slice(0, KMAX + 1), color: VIZ(1) }] : []),
    { name: '9!/2 = 181 440', points: [[0, 181440], [KMAX, 181440]] as [number, number][], color: 'var(--ink-2)', dashed: true },
  ];
  const total = nodes.length;
  const distinct = counts.new;
  const dupFrac = total ? 1 - distinct / total : 0;

  return (
    <Widget locale={locale}
      onReset={() => {
        setMode('tree');
        setD(7);
        setHover(null);
      }}
      hint={en ? "Hover over (or tap) a sector to highlight every copy of that state. Change mode and depth." : "Pasa el ratón (o toca) un sector: se resaltan todas las copias de ese estado. Cambia de modo y de profundidad."}
      controls={
        <>
          <Segmented
            label={en ? "Search" : "Búsqueda"}
            value={mode}
            onChange={(v) => {
              setMode(v);
              setHover(null);
            }}
            options={[
              { value: 'tree', label: (en ? "Tree" : "Árbol") },
              { value: 'noundo', label: (en ? "No undo" : "Sin deshacer") },
              { value: 'graph', label: (en ? "Graph" : "Grafo") },
            ]}
          />
          <Slider label={en ? "Drawn depth" : "Profundidad dibujada"} value={D} min={1} max={8} step={1} onChange={(v) => { setD(v); setHover(null); }} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Tree nodes through this depth" : "Nodos del árbol hasta esta profundidad"} value={fmtCount(total)} emphasis />
          <Readout label={en ? "Distinct states" : "Estados distintos"} value={fmtCount(distinct)} color={COL.new} />
          <Readout label={en ? "Repeated: cycles" : "Repetidos: ciclos"} value={fmtCount(counts.cycle)} color={COL.cycle} />
          <Readout label={en ? "Repeated: transpositions" : "Repetidos: transposiciones"} value={fmtCount(counts.transposition)} color={COL.transposition} />
          <Readout label={en ? "Fraction of repeated nodes" : "Fracción de nodos repetidos"} value={pct(dupFrac, 1)} />
          {mode === 'noundo' && D <= 5 && (
            <Callout tone="good">
              <RichText text={en ? "Without undoing the last move, there are no duplicates through depth 5: the shortest 8-puzzle cycle other than going back and forth has 12 moves." : "Sin deshacer el último movimiento, no hay ni un duplicado hasta profundidad 5: el ciclo más corto del 8-puzzle, aparte de ir y volver, tiene 12 movimientos."} />
            </Callout>
          )}
          {mode === 'tree' && D >= 4 && (
            <Callout tone="warn">
              <RichText text={en ? `${pct(dupFrac, 0)} of the tree consists of repeated states, mostly from undoing moves.` : `El ${pct(dupFrac, 0)} del árbol son estados repetidos, casi todos por deshacer movimientos.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ minWidth: 0, display: 'flex', justifyContent: 'center' }}>
            {mounted ? (
              <svg
                width={side}
                height={side}
                viewBox={`0 0 ${r2(side)} ${r2(side)}`}
                role="img"
                aria-label={en ? "8-puzzle search tree in rings" : "Árbol de búsqueda del 8-puzzle en anillos"}
                style={{ display: 'block', touchAction: 'manipulation' }}
                onPointerMove={(e) => {
                  const t = e.target as Element;
                  const i = t.getAttribute('data-i');
                  if (i !== null) setHover(Number(i));
                }}
                onPointerDown={(e) => {
                  const t = e.target as Element;
                  const i = t.getAttribute('data-i');
                  setHover(i !== null ? Number(i) : null);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') setHover(null);
                }}
              >
                <circle cx={cx} cy={cy} r={r2(r0)} fill="var(--ink)" data-i={0} />
                <g opacity={hovered ? 0.3 : 1}>{paths}</g>
                {hovered &&
                  copies.map((n, k) => {
                    const ri = r0 + (n.depth - 1) * ring;
                    if (n.depth === 0) return <circle key={k} cx={cx} cy={cy} r={r2(r0 + 3)} fill="none" stroke="var(--accent)" strokeWidth={2.5} />;
                    return <path key={k} d={annulus(cx, cy, ri, ri + ring, n.a0, n.a1)} fill={COL[n.kind]} stroke="var(--ink)" strokeWidth={1.6} />;
                  })}
                {Array.from({ length: D }, (_, k) => (
                  <circle key={k} cx={cx} cy={cy} r={r2(r0 + (k + 1) * ring)} fill="none" stroke="var(--viz-grid)" strokeWidth={0.6} pointerEvents="none" />
                ))}
              </svg>
            ) : (
              <div style={{ width: side, height: side }} aria-hidden="true" />
            )}
          </div>
          <div style={{ minWidth: 0, font: '400 0.85rem var(--font-sans)', color: 'var(--ink-2)' }}>
            {hovered ? (
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', flexWrap: narrow ? 'nowrap' : 'wrap' }}>
                <MiniBoard en={en} s={hovered.state} size={narrow ? 84 : 104} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                    {hovered.depth === 0 ? (en ? "Initial state" : "Estado inicial") : hovered.kind === 'new' ? (en ? "First occurrence" : "Primera aparición") : hovered.kind === 'cycle' ? (en ? "Repeated: already appeared above" : "Repetido: ya salió más arriba") : (en ? "Repeated: another path of the same length" : "Repetido: otro camino de la misma longitud")}
                  </div>
                  <div>{en ? `Depth ${hovered.depth}. Copies in the drawn tree: ${copies.length}, at depths ${[...new Set(copies.map((c) => c.depth))].join(', ')}.` : `Profundidad ${hovered.depth}. Copias en el árbol dibujado: ${copies.length}, a profundidades ${[...new Set(copies.map((c) => c.depth))].join(', ')}.`}</div>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                <MiniBoard en={en} s={ROOT} size={narrow ? 84 : 104} />
                <div>{en ? 'Root: the blank is in the center. Each ring is one tree level; a sector’s angle is proportional to its descendants in the last ring.' : 'Raíz: el hueco en el centro. Cada anillo es un nivel del árbol; el ángulo de un sector es proporcional a sus descendientes en el último anillo.'}</div>
              </div>
            )}
          </div>
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Legend
            items={[
              { label: (en ? "new state" : "estado nuevo"), color: COL.new, kind: 'area' },
              { label: (en ? "repeated from an earlier level (cycle)" : "repetido de un nivel anterior (ciclo)"), color: COL.cycle, kind: 'area' },
              { label: (en ? "repeated at the same level (transposition)" : "repetido en el mismo nivel (transposición)"), color: COL.transposition, kind: 'area' },
            ]}
          />
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <LineChart
            height={narrow ? 210 : 240}
            marker={D}
            series={series}
            x={{ label: (en ? "maximum depth" : "profundidad máxima"), domain: [0, KMAX] }}
            y={{ label: (en ? "generated nodes (cumulative)" : "nodos generados (acumulado)"), log: true, domain: [1, 1e14] }}
          />
        </div>
      </div>
    </Widget>
  );
}
