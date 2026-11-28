import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, num } from '@/widgets/kit';
import {
  cascadeLength,
  fibDecrease,
  fibExtract,
  fibInitial,
  fibInsert,
  fibLayout,
  fibM,
  fibMaxDegreeBound,
  fibPhi,
  fibSize,
  fibT,
  px,
  suggestNode,
  type FFrame,
  type FHeap,
  type FOp,
} from './lib';

/*
  Interactivo 3 de m08-l06: cortes en cascada y potencial del montículo de Fibonacci.
  Se parte de un bosque binomial (4 árboles, 15 nodos). El usuario elige un nodo y baja su clave: se ve el corte, el marcado del padre
  y los cortes en cascada. Con extract-min se ve la consolidación (un enlace por fotograma). El contador de potencial Φ = t + 2m
  muestra cómo el ahorro acumulado paga las operaciones caras: el coste amortizado de cada operación sale de coste real + ΔΦ.
*/

const START_KEYS = [7, 3, 12, 1, 15, 9, 5, 14, 2, 11, 8, 16, 4, 13, 6, 10];
const startHeap = () => fibInitial(START_KEYS);
const KEY_MIN = -5;
const KEY_MAX = 60;

interface LogRow {
  name: string;
  actual: number;
  dPhi: number;
  amortized: number;
  summary: string;
}

export default function FibonacciCascade({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [heap, setHeap] = useState<FHeap>(startHeap);
  const [frames, setFrames] = useState<FFrame[]>([]);
  const [log, setLog] = useState<LogRow[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [newKey, setNewKey] = useState(1);
  const [counter, setCounter] = useState(0);
  const stepper = useStepper(Math.max(1, frames.length), { interval: 1100 });
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const phi0 = useMemo(() => fibPhi(startHeap()), []);
  const frame = frames.length ? frames[Math.min(stepper.step, frames.length - 1)] : null;
  const shown: FHeap = frame ? frame.heap : heap;
  const final: FHeap = frames.length ? frames[frames.length - 1].heap : heap;
  const atEnd = !frame || stepper.step >= frames.length - 1;
  const last = log.length ? log[log.length - 1] : null;

  const selNode = sel !== null ? final.nodes[sel] : undefined;
  const selParent = selNode && selNode.parent !== null ? final.nodes[selNode.parent] : null;
  const preview = selNode ? cascadeLength(final, selNode.id) : 0;

  const commit = (op: FOp) => {
    setHeap(final);
    setFrames(op.frames);
    setLog((l) => [...l, { name: op.name, actual: op.actual, dPhi: op.dPhi, amortized: op.amortized, summary: op.summary }]);
    stepper.setStep(0);
    stepper.setPlaying(op.frames.length > 1);
    return op;
  };

  const doInsert = () => {
    if (fibSize(final) >= 24) return;
    const key = 18 + ((counter * 11 + 5) % 40);
    setCounter((c) => c + 1);
    commit(fibInsert(final, key, en));
  };
  const doExtract = () => {
    const op = fibExtract(final, en);
    if (!op) return;
    commit(op);
    if (sel !== null && !op.heap.nodes[sel]) setSel(null);
  };
  const doDecrease = () => {
    if (!selNode || newKey >= selNode.key) return;
    commit(fibDecrease(final, selNode.id, newKey, en));
  };
  const suggest = () => {
    const id = suggestNode(final);
    if (id === null) return;
    const p = final.nodes[id].parent;
    setSel(id);
    if (p !== null) setNewKey(Math.max(KEY_MIN, final.nodes[p].key - 1));
  };
  const reset = () => {
    setHeap(startHeap());
    setFrames([]);
    setLog([]);
    setSel(null);
    setNewKey(1);
    setCounter(0);
    stepper.reset();
  };

  // ---------- geometría ----------
  const lay = useMemo(() => fibLayout(shown), [shown]);
  const unit = narrow ? 30 : 36;
  const R = narrow ? 11 : 13;
  const dy = 52;
  const padX = 16;
  const needed = Math.ceil(lay.width * unit + 2 * padX);
  const W = Math.max(w, needed);
  const x0 = (W - lay.width * unit) / 2;
  const levelsShown = Math.max(4, lay.depth + 1);
  const topY = 44;
  const H = topY + (levelsShown - 1) * dy + R + 14;
  const P = (id: number) => ({ x: px(x0 + lay.pos[id].x * unit), y: px(topY + lay.pos[id].y * dy) });

  const t = fibT(shown);
  const mk = fibM(shown);
  const phi = t + 2 * mk;
  const n = fibSize(shown);
  const D = fibMaxDegreeBound(n);
  const hl = new Set(frame ? frame.hl : []);
  const rootsLine = shown.roots.length > 1 ? shown.roots.map((r) => P(r)) : [];

  const sumReal = log.reduce((s, r) => s + r.actual, 0);
  const sumAm = log.reduce((s, r) => s + r.amortized, 0);
  const barMax = Math.max(24, phi);

  const msg = frame
    ? frame.msg
    : (en ? 'Binomial forest: 4 trees (degrees 0, 1, 2 and 3) and no marked nodes. Try “Suggest node” and decrease keys two or three times: the first cut marks the parent; the second cuts it too.' : 'Bosque binomial: 4 árboles (grados 0, 1, 2 y 3) y ningún nodo marcado. Prueba el botón «Sugerir nodo» y baja su clave dos o tres veces seguidas: el primer corte marca al padre; el segundo lo corta a él también.');

  return (
    <Widget
      onReset={reset}
      hint={en ? "Click a node and decrease its key below its parent's. Repeat with another child of the same parent: the second cut triggers a cascade. Then extract the minimum and watch the roots consolidate." : "Elige un nodo con un clic y baja su clave por debajo de la de su padre. Repite sobre otro hijo del mismo padre: el segundo corte desencadena la cascada. Después extrae el mínimo y mira cómo se consolidan las raíces."}
      controls={
        <>
          <Button onClick={suggest}>{en ? 'Suggest node' : 'Sugerir nodo'}</Button>
          <Slider label={en ? "New key" : "Nueva clave"} value={newKey} min={KEY_MIN} max={KEY_MAX} step={1} onChange={setNewKey} format={(v) => num(v, 0)} color="var(--viz-2)" />
          <Button
            variant="primary"
            onClick={doDecrease}
            disabled={!selNode || newKey >= selNode.key}
            title={en ? "Decrease the selected node's key" : "Baja la clave del nodo elegido"}
          >
            {selNode ? `decrease-key: ${selNode.key} → ${num(Math.min(newKey, selNode.key), 0)}` : (en ? 'decrease-key (select a node)' : 'decrease-key (elige un nodo)')}
          </Button>
          <Button
            onClick={() => selParent && setNewKey(Math.max(KEY_MIN, selParent.key - 1))}
            disabled={!selParent}
            title={en ? "Set the new key just below its parent's" : "Pone la nueva clave justo por debajo de la de su padre"}
          >
            {en ? 'Just below its parent' : 'Justo bajo su padre'}
          </Button>
          <Button onClick={doExtract} disabled={final.min === null}>
            {en ? 'Extract minimum' : 'Extraer mínimo'}
          </Button>
          <Button onClick={doInsert} disabled={fibSize(final) >= 24}>
            {en ? 'Insert' : 'Insertar'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Trees $t$" : "Árboles $t$"} value={String(t)} color="var(--viz-1)" />
          <Readout label={en ? "Marked nodes $m$" : "Nodos marcados $m$"} value={String(mk)} color="var(--ink)" />
          <Readout label={en ? "Potential $\\Phi = t + 2m$" : "Potencial $\\Phi = t + 2m$"} value={String(phi)} emphasis />
          <div aria-hidden="true" style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', background: 'var(--surface-sunken)', margin: '0.1rem 0 0.35rem' }}>
            <div style={{ width: `${(100 * t) / barMax}%`, background: 'var(--viz-1)', transition: 'width .3s' }} />
            <div style={{ width: `${(100 * 2 * mk) / barMax}%`, background: 'var(--ink)', transition: 'width .3s' }} />
          </div>
          <Readout label={en ? "Cuts if decreased below parent" : "Cortes si baja bajo su padre"} value={selNode ? String(preview) : '-'} color="var(--viz-2)" />
          <Readout label={en ? "Last operation: actual cost" : "Última op.: coste real"} value={atEnd && last ? String(last.actual) : '…'} />
          <Readout label={en ? "Potential change $\\Delta\\Phi$" : "Variación de potencial $\\Delta\\Phi$"} value={atEnd && last ? `${last.dPhi >= 0 ? '+' : '−'}${Math.abs(last.dPhi)}` : '…'} />
          <Readout label={en ? "Amortized cost" : "Coste amortizado"} value={atEnd && last ? String(last.amortized) : '…'} emphasis />
          <Readout label={en ? "Degree bound $\\lfloor \\log_\\varphi n \\rfloor$" : "Cota del grado $\\lfloor \\log_\\varphi n \\rfloor$"} value={`${D}  (n = ${n})`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
          <svg width={W} height={H} role="img" aria-label={en ? "Fibonacci heap forest with marked nodes and cascading cuts" : "Bosque de un montículo de Fibonacci con nodos marcados y cortes en cascada"} style={{ display: 'block' }}>
            <text x={padX} y={14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
              {en ? 'Root list (dashed line) and trees' : 'Lista de raíces (línea discontinua) y árboles'}
            </text>
            {/* lista de raíces */}
            {rootsLine.length > 1 && <polyline points={rootsLine.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="4 4" opacity={0.7} />}
            {/* aristas */}
            {Object.values(shown.nodes).map((nd) => {
              if (nd.parent === null) return null;
              const a = P(nd.parent);
              const b = P(nd.id);
              return <line key={`e${nd.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--ink-3)" strokeWidth={1.5} />;
            })}
            {/* nodos */}
            {Object.values(shown.nodes).map((nd) => {
              const p = P(nd.id);
              const isMin = shown.min === nd.id;
              const isRoot = nd.parent === null;
              const selected = sel === nd.id;
              return (
                <g key={nd.id} transform={`translate(${p.x} ${p.y})`} style={{ cursor: 'pointer' }} onClick={() => setSel(nd.id)} role="button" aria-label={`${en ? 'Node' : 'Nodo'} ${nd.key}${nd.mark ? (en ? ', marked' : ', marcado') : ''}`}>
                  {hl.has(nd.id) && <circle r={R + 6} fill="var(--viz-4)" opacity={0.42} />}
                  <circle r={R} fill={nd.mark ? 'var(--ink)' : 'var(--viz-surface)'} stroke={selected ? 'var(--viz-1)' : isMin ? 'var(--viz-5)' : 'var(--ink-3)'} strokeWidth={selected ? 3.2 : isMin ? 2.6 : 1.6} />
                  <text textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? 10 : 12, fill: nd.mark ? 'var(--viz-surface)' : 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                    {num(nd.key, 0)}
                  </text>
                  {isRoot && (
                    <text y={-R - 6} textAnchor="middle" style={{ font: '600 9.5px var(--font-sans)', fill: isMin ? 'var(--viz-5)' : 'var(--ink-3)' }}>
                      {isMin ? `${en ? 'min' : 'mín'} · g${nd.children.length}` : `g${nd.children.length}`}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
        <Legend
          items={[
            { label: en ? 'marked node (lost a child)' : 'nodo marcado (perdió un hijo)', color: 'var(--ink)', kind: 'dot' },
            { label: en ? 'minimum' : 'mínimo', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'selected' : 'elegido', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'involved in this step' : 'implicado en este paso', color: 'var(--viz-4)', kind: 'area' },
            { label: en ? 'root list (gk above each root = its degree k)' : 'lista de raíces (gk sobre cada raíz = su grado k)', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
        {frames.length > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${frames.length}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '3.1em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
        </div>
        {log.length > 0 && (
          <div style={{ marginTop: '0.4rem', overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontFamily: 'var(--font-sans)', fontSize: '0.76rem', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-2)' }}>
              <thead>
                <tr style={{ color: 'var(--ink-3)', textAlign: 'right' }}>
                  <th style={{ textAlign: 'left', fontWeight: 600, padding: '2px 6px' }}>{en ? 'Operation' : 'Operación'}</th>
                  <th style={{ fontWeight: 600, padding: '2px 6px' }}>{en ? 'actual' : 'real'}</th>
                  <th style={{ fontWeight: 600, padding: '2px 6px' }}>ΔΦ</th>
                  <th style={{ fontWeight: 600, padding: '2px 6px' }}>{en ? 'amortized' : 'amortizado'}</th>
                </tr>
              </thead>
              <tbody>
                {log.slice(-6).map((r, i) => (
                  <tr key={i} style={{ borderTop: '1px solid var(--line)', textAlign: 'right', opacity: i === Math.min(log.length, 6) - 1 && !atEnd ? 0.45 : 1 }}>
                    <td style={{ textAlign: 'left', padding: '2px 6px' }}>
                      {r.name} <span style={{ color: 'var(--ink-3)' }}>({r.summary})</span>
                    </td>
                    <td style={{ padding: '2px 6px' }}>{r.actual}</td>
                    <td style={{ padding: '2px 6px' }}>{r.dPhi >= 0 ? `+${r.dPhi}` : `−${Math.abs(r.dPhi)}`}</td>
                    <td style={{ padding: '2px 6px', fontWeight: 600 }}>{r.amortized}</td>
                  </tr>
                ))}
                <tr style={{ borderTop: '2px solid var(--line-strong)', textAlign: 'right', color: 'var(--ink)' }}>
                  <td style={{ textAlign: 'left', padding: '2px 6px', fontWeight: 600 }}>{en ? 'Totals' : 'Totales'}</td>
                  <td style={{ padding: '2px 6px', fontWeight: 600 }}>{sumReal}</td>
                  <td style={{ padding: '2px 6px' }}>Φ − Φ₀ = {fibPhi(final) - phi0 >= 0 ? '+' : '−'}{Math.abs(fibPhi(final) - phi0)}</td>
                  <td style={{ padding: '2px 6px', fontWeight: 600 }}>{sumAm}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Widget>
  );
}
