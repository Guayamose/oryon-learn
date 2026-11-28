import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, RichText, Player, useStepper, ControlGroup } from '@/widgets/kit';
import { PyCode, joinEs, r2 } from './lib';

/* ------------------------------------------------------------------ */
/* El notebook: lecturas y escrituras de cada celda                     */
/* (las mismas que calcula el analizador con ast del laboratorio)       */
/* ------------------------------------------------------------------ */

interface GCell {
  n: number;
  src: string;
  reads: string[];
  writes: string[];
}

const BASE: GCell[] = [
  { n: 1, src: 'import numpy as np', reads: [], writes: ['np'] },
  { n: 2, src: 'datos = np.loadtxt("medidas.csv")', reads: ['np'], writes: ['datos'] },
  { n: 3, src: 'X, y = datos[:, :-1], datos[:, -1]', reads: ['datos'], writes: ['X', 'y'] },
  { n: 4, src: 'mu, sd = X.mean(0), X.std(0)', reads: ['X'], writes: ['mu', 'sd'] },
  { n: 5, src: 'Z = (X - mu) / sd', reads: ['X', 'mu', 'sd'], writes: ['Z'] },
  { n: 6, src: 'w = np.linalg.lstsq(Z, y)[0]', reads: ['np', 'Z', 'y'], writes: ['w'] },
  { n: 7, src: 'print("pesos:", w)', reads: ['w'], writes: [] },
];
const EXTRA: GCell = { n: 8, src: 'X = X[:100]  # submuestra', reads: ['X'], writes: ['X'] };

interface Edge {
  from: number; // índice de fila
  to: number;
  vars: string[];
  hidden: boolean; // dependencia hacia arriba: solo existe si se ejecutó fuera de orden
}

/** Aristas de definición alcanzante en orden de documento y, si `hiddenToo`, las que apuntan hacia arriba. */
function buildEdges(cells: GCell[], hiddenToo: boolean): Edge[] {
  const map = new Map<string, Edge>();
  const add = (from: number, to: number, x: string, hidden: boolean) => {
    const key = `${from}-${to}-${hidden}`;
    const e = map.get(key) ?? { from, to, vars: [], hidden };
    if (!e.vars.includes(x)) e.vars.push(x);
    map.set(key, e);
  };
  cells.forEach((c, j) => {
    for (const x of c.reads) {
      for (let i = j - 1; i >= 0; i--) {
        if (cells[i].writes.includes(x)) {
          add(i, j, x, false);
          break;
        }
      }
      if (hiddenToo) for (let k = j + 1; k < cells.length; k++) if (cells[k].writes.includes(x)) add(k, j, x, true);
    }
  });
  return [...map.values()];
}

function closure(start: number, edges: Edge[], dir: 'down' | 'up'): number[] {
  const seen = new Set<number>();
  const stack = [start];
  while (stack.length) {
    const v = stack.pop()!;
    for (const e of edges) {
      if (e.hidden) continue;
      const [a, b] = dir === 'down' ? [e.from, e.to] : [e.to, e.from];
      if (a === v && !seen.has(b)) {
        seen.add(b);
        stack.push(b);
      }
    }
  }
  return [...seen].sort((p, q) => p - q);
}

/* ------------------------------------------------------------------ */
/* Dibujo                                                               */
/* ------------------------------------------------------------------ */

const ROW = 46;
const ARC_W_WIDE = 116;
const ARC_W_NARROW = 88;
const C_ANC = 'var(--viz-1)';
const C_DESC = 'var(--viz-7)';
const C_STALE = 'var(--viz-4)';
const C_OK = 'var(--viz-3)';
const C_ERR = 'var(--danger-ink)';

type Mode = 'jupyter' | 'marimo';

/**
 * Interactivo 3 de m00-l02: el grafo de dependencias entre celdas.
 * Cada celda lee y escribe nombres; las aristas van de quien escribe a quien lee (definición alcanzante en orden de
 * documento). Al seleccionar una celda se ven sus lecturas, escrituras, antepasados y descendientes. Al editarla,
 * en modo Jupyter sus descendientes quedan obsoletos; en modo reactivo se recalculan en orden topológico.
 * Con la celda 8, que redefine X, aparecen dependencias que solo existen según el orden de ejecución.
 */
export default function CellDependencyGraph({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('jupyter');
  const [sel, setSel] = useState(3); // celda 4
  const [extra, setExtra] = useState(false);
  const [edited, setEdited] = useState<number | null>(null);
  const cells = extra ? [...BASE, EXTRA] : BASE;
  const edges = useMemo(() => buildEdges(cells, extra && mode === 'jupyter'), [cells, extra, mode]);
  const anc = closure(sel, edges, 'up');
  const desc = closure(sel, edges, 'down');

  // conjunto afectado por la edición y su orden de recálculo (orden de documento = orden topológico aquí)
  const affected = edited === null ? [] : [edited, ...closure(edited, edges, 'down')].sort((a, b) => a - b);
  const conflict = extra && mode === 'marimo';
  const stepper = useStepper(Math.max(1, affected.length + 1), { interval: 700 });
  const done = stepper.step; // celdas ya recalculadas en modo reactivo

  const statusOf = (i: number): 'ok' | 'stale' | 'edited' | 'running' | 'done' | 'error' => {
    if (conflict && (i === 2 || i === 7)) return 'error';
    if (edited === null || !affected.includes(i)) return 'ok';
    if (mode === 'jupyter') return i === edited ? 'edited' : 'stale';
    const k = affected.indexOf(i);
    return k < done ? 'done' : k === done ? 'running' : 'stale';
  };

  const doEdit = () => {
    setEdited(sel);
    stepper.setStep(0);
    if (mode === 'marimo') stepper.setPlaying(true);
  };
  const reset = () => {
    setMode('jupyter');
    setSel(3);
    setExtra(false);
    setEdited(null);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  const height = cells.length * ROW;
  // en pantallas estrechas: arcos más compactos y código en dos líneas en lugar de la línea de estado
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 440));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ARC_W = narrow ? ARC_W_NARROW : ARC_W_WIDE;
  const yOf = (i: number) => r2(i * ROW + ROW / 2);
  const c = cells[sel];
  const formatCells = (items: string[]) => en ? (items.length ? new Intl.ListFormat('en').format(items) : 'none') : joinEs(items);
  const staleCount = edited === null ? 0 : mode === 'jupyter' ? affected.length - 1 : Math.max(0, affected.length - done);

  return (
    <Widget locale={locale}
      hint={en ? "Select a cell to see what it reads and writes. Then edit it and compare the two modes." : "Toca una celda para ver qué lee y qué escribe. Después edítala y compara los dos modos."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Execution model" : "Modelo de ejecución"}
            value={mode}
            onChange={(v) => {
              setMode(v as Mode);
              setEdited(null);
              stepper.setPlaying(false);
              stepper.setStep(0);
            }}
            options={[
              { value: 'jupyter', label: 'Jupyter' },
              { value: 'marimo', label: (en ? "Reactive" : "Reactivo") },
            ]}
          />
          <ControlGroup title={(en ? `Cell ${c.n}` : `Celda ${c.n}`)}>
            <Button variant="primary" onClick={doEdit} disabled={conflict}>
              {en ? 'Edit this cell' : 'Editar esta celda'}
            </Button>
            {edited !== null && mode === 'jupyter' && (
              <Button onClick={() => setEdited(null)}>{en ? 'Run stale cells' : 'Ejecutar las obsoletas'}</Button>
            )}
          </ControlGroup>
          <Toggle
            label={en ? "Add cell 8, which redefines X" : "Añadir la celda 8, que redefine X"}
            checked={extra}
            onChange={(v) => {
              setExtra(v);
              setEdited(null);
              if (!v && sel === 7) setSel(3);
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Reads" : "Lee"} value={c.reads.length ? c.reads.join(', ') : (en ? "nothing" : "nada")} color={C_ANC} />
          <Readout label={en ? "Writes" : "Escribe"} value={c.writes.length ? c.writes.join(', ') : (en ? "nothing" : "nada")} color={C_DESC} />
          <Readout label={en ? "Depends on cells" : "Depende de las celdas"} value={formatCells(anc.map((i) => String(cells[i].n)))} />
          <Readout label={en ? "Affects cells" : "Afecta a las celdas"} value={formatCells(desc.map((i) => String(cells[i].n)))} />
          {edited !== null && <Readout label={en ? "Recomputation order" : "Orden de recálculo"} value={affected.map((i) => cells[i].n).join(' → ')} emphasis />}
          {conflict ? (
            <Callout tone="warn">
              <RichText text={en ? "A reactive notebook rejects this program. `X` is defined in cells 3 and 8, so the graph would depend on more than the source text." : "Un notebook reactivo rechaza este programa: `X` se define en las celdas 3 y 8, y el grafo dejaría de ser una función del texto."} />
            </Callout>
          ) : edited !== null && mode === 'jupyter' ? (
            <Callout tone="warn">
              <RichText
                text={
                  staleCount === 0
                    ? (en ? "No other cell reads what this cell writes. Only this edited cell stays stale until you run it." : "Ninguna celda lee lo que escribe esta: la edición no deja nada obsoleto, salvo la propia celda hasta que la ejecutes.")
                    : (en ? `Jupyter does not recompute automatically. ${staleCount} ${staleCount === 1 ? 'cell is' : 'cells are'} stale, with state that no longer matches the source and no visible marker.` : `Jupyter no recalcula nada: ${staleCount} celda${staleCount === 1 ? '' : 's'} queda${staleCount === 1 ? '' : 'n'} obsoleta${staleCount === 1 ? '' : 's'}, con un estado que ya no corresponde al texto, y nada lo marca en pantalla.`)
                }
              />
            </Callout>
          ) : edited !== null && mode === 'marimo' ? (
            <Callout tone={staleCount === 0 ? 'good' : 'info'}>
              <RichText text={staleCount === 0 ? (en ? "Recomputed in topological order. State matches the source again." : "Recalculadas en orden topológico: el estado vuelve a coincidir con el texto.") : (en ? "Recomputing descendants in topological order…" : "Recalculando los descendientes en orden topológico…")} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div ref={box} style={{ display: 'grid', gridTemplateColumns: `minmax(0, 1fr) ${ARC_W}px`, alignItems: 'start' }}>
        <div role="listbox" aria-label={en ? "Notebook cells" : "Celdas del notebook"} style={{ minWidth: 0 }}>
          {cells.map((cell, i) => {
            const st = statusOf(i);
            const isSel = i === sel;
            const isAnc = anc.includes(i);
            const isDesc = desc.includes(i);
            const tint = st === 'error' ? C_ERR : st === 'stale' ? C_STALE : st === 'edited' ? C_STALE : st === 'running' ? 'var(--viz-2)' : st === 'done' ? C_OK : isAnc ? C_ANC : isDesc ? C_DESC : null;
            const statusText =
              st === 'error' ? (en ? "multiple definitions of X" : "definición múltiple de X") : st === 'stale' ? (mode === 'jupyter' ? (en ? "stale" : "obsoleta") : (en ? "pending" : "pendiente")) : st === 'edited' ? (en ? "edited but still unrun" : "editada, sin ejecutar") : st === 'running' ? (en ? "running" : "ejecutándose") : st === 'done' ? (en ? "recomputed" : "recalculada") : isAnc ? (en ? "ancestor" : "antepasado") : isDesc ? (en ? "descendant" : "descendiente") : '';
            return (
              <div
                key={cell.n}
                role="option"
                aria-selected={isSel}
                tabIndex={0}
                onClick={() => setSel(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSel(i);
                  }
                }}
                style={{
                  height: ROW - 6,
                  margin: '3px 0',
                  boxSizing: 'border-box',
                  display: 'grid',
                  gridTemplateColumns: '1.6rem minmax(0, 1fr)',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0 0.45rem 0 0.3rem',
                  borderRadius: 7,
                  cursor: 'pointer',
                  border: `1.5px solid ${isSel ? 'var(--accent)' : tint ? `color-mix(in srgb, ${tint} 60%, transparent)` : 'var(--line)'}`,
                  background: tint ? `color-mix(in srgb, ${tint} 11%, var(--surface-2))` : 'var(--surface-2)',
                  boxShadow: isSel ? '0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent)' : 'none',
                  transition: 'background var(--dur-2), border-color var(--dur-2)',
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'right' }}>{cell.n}</span>
                <div style={{ minWidth: 0, lineHeight: 1.25 }}>
                  {narrow ? (
                    <div style={{ overflow: 'hidden', maxHeight: '2.2rem', fontSize: '0.7rem', lineHeight: 1.5 }} title={statusText || undefined}>
                      <PyCode src={cell.src} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} />
                    </div>
                  ) : (
                    <>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.76rem' }}>
                        <PyCode src={cell.src} />
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--ink-3)', height: '0.9rem', overflow: 'hidden', whiteSpace: 'nowrap' }}>{statusText}</div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <svg width={ARC_W} height={height} style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={en ? "Dependency edges from writing cells to reading cells" : "Arcos de dependencia: de la celda que escribe a la que lee"}>
          {edges.map((e, k) => {
            const y1 = yOf(e.from);
            const y2 = yOf(e.to);
            const span = Math.abs(e.to - e.from);
            const bulge = Math.min(ARC_W - 30, 10 + span * 13);
            const x0 = 4;
            const into = e.to === sel;
            const outOf = e.from === sel;
            const active = into || outOf;
            const color = e.hidden ? C_ERR : into ? C_ANC : outOf ? C_DESC : 'var(--ink-3)';
            const d = `M ${x0} ${y1} C ${r2(x0 + bulge)} ${y1}, ${r2(x0 + bulge)} ${y2}, ${x0} ${y2}`;
            const lx = r2(x0 + bulge * 0.75 + 3);
            const ly = r2((y1 + y2) / 2 + 4);
            return (
              <g key={k}>
                <path d={d} fill="none" stroke={color} strokeWidth={active ? 2.2 : 1.2} strokeDasharray={e.hidden ? '5 3' : undefined} opacity={active || e.hidden ? 1 : 0.35} />
                <circle cx={x0} cy={y2} r={active ? 3.2 : 2.2} fill={color} opacity={active || e.hidden ? 1 : 0.5} />
                {(active || e.hidden) && (
                  <text
                    x={lx}
                    y={ly}
                    style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fill: color, paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
                  >
                    {e.vars.join(', ')}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.9rem', margin: '0.5rem 0.2rem 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
        {[
          { c: C_ANC, t: (en ? "cells it reads from (ancestors)" : "lo que lee (antepasados)") },
          { c: C_DESC, t: (en ? "readers of its writes (descendants)" : "quien usa lo que escribe (descendientes)") },
          { c: C_STALE, t: mode === 'jupyter' ? (en ? "stale" : "obsoleta") : (en ? "pending" : "pendiente") },
          ...(mode === 'marimo' ? [{ c: C_OK, t: (en ? "recomputed" : "recalculada") }] : []),
          ...(extra && mode === 'jupyter' ? [{ c: C_ERR, t: (en ? "depends on execution order" : "depende del orden de ejecución") }] : []),
        ].map((l) => (
          <span key={l.t}>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: l.c, marginRight: 4, verticalAlign: '-1px' }} />
            {l.t}
          </span>
        ))}
      </div>
      {mode === 'marimo' && edited !== null && !conflict && (
        <div style={{ marginTop: '0.6rem' }}>
          <Player locale={locale} stepper={stepper} label={(s) => (s >= affected.length ? (en ? "recomputation complete" : "todo recalculado") : (en ? `running cell ${cells[affected[s]].n}` : `ejecutando la celda ${cells[affected[s]].n}`))} />
        </div>
      )}
    </Widget>
  );
}
