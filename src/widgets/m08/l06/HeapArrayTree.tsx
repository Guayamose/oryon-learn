import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, num } from '@/widgets/kit';
import { decreaseOp, extractOp, heapifyValues, insertOp, isHeap, log2floor, px, type HeapFrame, type Item } from './lib';

/*
  Interactivo 1 de m08-l06: el montículo como árbol y como array a la vez.
  Las fichas (una por elemento) se desplazan entre posiciones con una transición CSS: el mismo intercambio se ve en el árbol
  y en el array. Las aristas son fijas (dependen solo de n) y se pintan en rojo cuando violan el orden de montículo.
  Cada operación se descompone en fotogramas (uno por comparación) que gobierna un useStepper.
*/

const START = heapifyValues([37, 12, 25, 8, 41, 19, 30, 5, 22, 16, 33, 9, 27, 14, 44]);
const initialItems = (): Item[] => START.map((v, i) => ({ id: i + 1, v }));
const MAXN = 31;
const PER_ROW = 16;

const parentOf = (i: number) => (i - 1) >> 1;

export default function HeapArrayTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [base, setBase] = useState<Item[]>(initialItems);
  const [frames, setFrames] = useState<HeapFrame[]>([]);
  const [nextId, setNextId] = useState(100);
  const [val, setVal] = useState(6);
  const [newKey, setNewKey] = useState(3);
  const [selId, setSelId] = useState<number | null>(15);
  const stepper = useStepper(Math.max(1, frames.length), { interval: 900 });
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const frame: HeapFrame | null = frames.length ? frames[Math.min(stepper.step, frames.length - 1)] : null;
  const arr: Item[] = frame ? frame.arr : base;
  const n = arr.length;
  const finalArr: Item[] = frames.length ? frames[frames.length - 1].arr : base;

  const selSlot = selId === null ? -1 : arr.findIndex((x) => x.id === selId);
  const selItem = selSlot >= 0 ? arr[selSlot] : null;

  const run = (op: { frames: HeapFrame[] }) => {
    setBase(finalArr);
    setFrames(op.frames);
    stepper.setStep(0);
    stepper.setPlaying(op.frames.length > 1);
  };

  const doInsert = () => {
    if (finalArr.length >= MAXN) return;
    const it: Item = { id: nextId, v: val };
    setNextId((x) => x + 1);
    run(insertOp(finalArr, it));
  };
  const doExtract = () => {
    if (!finalArr.length) return;
    const dead = finalArr[0].id;
    run(extractOp(finalArr));
    if (selId === dead) setSelId(null);
  };
  const doDecrease = () => {
    const cur = finalArr.findIndex((x) => x.id === selId);
    if (cur < 0 || newKey >= finalArr[cur].v) return;
    run(decreaseOp(finalArr, cur, newKey));
  };
  const reset = () => {
    setBase(initialItems());
    setFrames([]);
    stepper.reset();
    setSelId(initialItems()[14].id);
    setVal(6);
    setNewKey(3);
  };

  // ---------- geometría ----------
  const m = { l: 14, r: 14 };
  const plotW = w - m.l - m.r;
  const R = narrow ? 11 : 14;
  const dy = narrow ? 40 : 48;
  const topT = 34;
  const treeBottom = topT + 4 * dy + R + 8;
  const cw = Math.min(40, plotW / PER_ROW);
  const rowH = narrow ? 30 : 34;
  const arrTop = treeBottom + 26;
  const arrRows = Math.max(n, finalArr.length) > PER_ROW ? 2 : 1;
  const Hsvg = arrTop + arrRows * (rowH + 16) + 6;

  const slotXY = (i: number) => {
    const d = log2floor(i + 1);
    const k = i + 1 - 2 ** d;
    return { x: px(m.l + ((k + 0.5) / 2 ** d) * plotW), y: px(topT + d * dy) };
  };
  const cellXY = (i: number) => {
    const row = Math.floor(i / PER_ROW);
    const col = i % PER_ROW;
    const rowW = cw * PER_ROW;
    return { x: px(m.l + (plotW - rowW) / 2 + col * cw), y: px(arrTop + row * (rowH + 16)) };
  };

  const violated = useMemo(() => {
    const set = new Set<number>();
    for (let i = 1; i < arr.length; i++) if (arr[i].v < arr[parentOf(i)].v) set.add(i);
    return set;
  }, [arr]);

  // ruta de la raíz a la última posición
  const pathSlots: number[] = [];
  for (let i = n - 1; i >= 0; i = i === 0 ? -1 : parentOf(i)) pathSlots.push(i);
  const pathSet = new Set(pathSlots);
  const h = n > 0 ? log2floor(n) : 0;

  const moved = new Set(frame ? frame.moved : []);
  const cmpS = new Set(frame ? frame.cmpSlots : []);
  const out = frame ? frame.out : null;

  const tokStyle = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)`, transition: 'transform 0.55s cubic-bezier(0.4, 0, 0.2, 1)' }) as const;
  const fillOf = (slot: number) => (moved.has(slot) ? 'color-mix(in srgb, var(--viz-2) 38%, var(--viz-surface))' : 'var(--viz-surface)');
  const strokeOf = (slot: number, id: number) => (id === selId ? 'var(--viz-1)' : cmpS.has(slot) ? 'var(--viz-5)' : 'var(--ink-3)');
  const strokeW = (slot: number, id: number) => (id === selId ? 3 : cmpS.has(slot) ? 2.5 : 1.5);

  const nRead = frame ? frame.cmp : 0;
  const sRead = frame ? frame.swp : 0;
  const msg = frame
    ? (en ? frame.msgEn ?? frame.msg : frame.msg)
    : (en ? `Min-heap with ${n} elements. Select a leaf (click a node or cell), decrease its key and watch it rise step by step. You can also insert or extract the minimum.` : `Montículo de mínimo con ${n} elementos. Elige una hoja (clic en un nodo o en una celda), baja su clave con decrease-key y mira la subida paso a paso. También puedes insertar o extraer el mínimo.`);
  const ruta = n > 0 ? `${h} ${en ? 'edge' : 'arista'}${h === 1 ? '' : 's'}` : '0';
  const okNow = isHeap(arr);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Click a node (or its cell) to select it and decrease its key: the element moves up the parent path. Each swap moves the same token in the tree and array." : "Haz clic en un nodo (o en su celda) para elegirlo y baja su clave: el elemento sube por la ruta de padres. Fíjate en que cada intercambio mueve la misma ficha en el árbol y en el array."}
      controls={
        <>
          <Slider label={en ? "Value to insert" : "Valor a insertar"} value={val} min={1} max={99} step={1} onChange={setVal} format={(v) => String(v)} color="var(--viz-1)" />
          <Button variant="primary" onClick={doInsert} disabled={finalArr.length >= MAXN}>
            {en ? 'Insert' : 'Insertar'}
          </Button>
          <Button onClick={doExtract} disabled={finalArr.length === 0}>
            {en ? 'Extract minimum' : 'Extraer mínimo'}
          </Button>
          <Slider label={en ? "New key" : "Nueva clave"} value={newKey} min={0} max={98} step={1} onChange={setNewKey} format={(v) => String(v)} color="var(--viz-2)" />
          <Button onClick={doDecrease} disabled={!selItem || newKey >= selItem.v} title={en ? "Decrease the selected node's key" : "Baja la clave del nodo elegido"}>
            {selItem ? `decrease-key: ${selItem.v} → ${Math.min(newKey, Math.max(0, selItem.v))}` : (en ? 'decrease-key (select a node)' : 'decrease-key (elige un nodo)')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Elements $n$" : "Elementos $n$"} value={String(n)} />
          <Readout label={en ? "Height $\\lfloor \\log_2 n \\rfloor$" : "Altura $\\lfloor \\log_2 n \\rfloor$"} value={String(n > 0 ? h : 0)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Path to last leaf" : "Ruta a la última hoja"} value={ruta} color="var(--viz-1)" />
          <Readout label={en ? "Comparisons (operation)" : "Comparaciones (operación)"} value={String(nRead)} color="var(--viz-5)" />
          <Readout label={en ? "Swaps (operation)" : "Intercambios (operación)"} value={String(sRead)} color="var(--viz-2)" />
          <Readout label={en ? "Heap order" : "Orden de montículo"} value={okNow ? (en ? 'satisfied' : 'cumplido') : (en ? `violated on ${violated.size} edge${violated.size === 1 ? '' : 's'}` : `roto en ${violated.size} arista${violated.size === 1 ? '' : 's'}`)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Binary heap as a tree and array, with tokens moving on each swap" : "Montículo binario como árbol y como array, con las fichas moviéndose en cada intercambio"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={m.l} y={14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Complete tree' : 'Árbol completo'}
          </text>
          {/* aristas fijas */}
          {Array.from({ length: Math.max(0, n - 1) }, (_, k) => k + 1).map((i) => {
            const a = slotXY(parentOf(i));
            const b = slotXY(i);
            const bad = violated.has(i);
            const onPath = pathSet.has(i) && pathSet.has(parentOf(i));
            return (
              <g key={`e${i}`}>
                {onPath && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--viz-1)" strokeWidth={9} strokeLinecap="round" opacity={0.16} />}
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={bad ? 'var(--viz-8)' : 'var(--ink-3)'} strokeWidth={bad ? 3 : 1.4} strokeDasharray={bad ? '5 3' : undefined} opacity={bad ? 1 : 0.7} />
              </g>
            );
          })}
          {/* fichas del árbol */}
          {arr.map((it, i) => {
            const { x, y } = slotXY(i);
            return (
              <g key={`t${it.id}`} style={{ ...tokStyle(x, y), cursor: 'pointer' }} onClick={() => setSelId(it.id)} role="button" aria-label={en ? `Element ${it.v} at position ${i}` : `Elemento ${it.v} en la posición ${i}`}>
                <circle r={R} fill={fillOf(i)} stroke={strokeOf(i, it.id)} strokeWidth={strokeW(i, it.id)} style={{ transition: 'fill 0.3s' }} />
                <text textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? 10 : 12, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                  {it.v}
                </text>
              </g>
            );
          })}
          {/* extraído */}
          {out && (
            <g>
              <rect x={m.l} y={24} width={narrow ? 62 : 74} height={42} rx={8} fill="none" stroke="var(--viz-8)" strokeWidth={1.4} strokeDasharray="4 3" />
              <text x={m.l + (narrow ? 31 : 37)} y={37} textAnchor="middle" style={{ font: '600 9.5px var(--font-sans)', fill: 'var(--viz-8)' }}>
                {en ? 'extracted' : 'extraído'}
              </text>
              <text x={m.l + (narrow ? 31 : 37)} y={59} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 15, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                {out.v}
              </text>
            </g>
          )}

          <text x={m.l} y={arrTop - 12} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Array (the same structure in contiguous memory)' : 'Array (la misma estructura, en memoria contigua)'}
          </text>
          {/* ranuras del array */}
          {Array.from({ length: Math.min(MAXN, Math.max(n, 1)) }, (_, i) => i).map((i) => {
            const { x, y } = cellXY(i);
            return (
              <g key={`s${i}`}>
                <rect x={x + 1} y={y} width={px(cw - 2)} height={rowH} rx={4} fill="var(--surface-sunken)" stroke="var(--viz-grid)" />
                <text x={px(x + cw / 2)} y={y + rowH + 11} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
                  {i}
                </text>
              </g>
            );
          })}
          {/* fichas del array */}
          {arr.map((it, i) => {
            const { x, y } = cellXY(i);
            return (
              <g key={`a${it.id}`} style={{ ...tokStyle(x, y), cursor: 'pointer' }} onClick={() => setSelId(it.id)} role="button" aria-label={`${en ? 'Cell' : 'Celda'} ${i}: ${it.v}`}>
                <rect x={1} y={0} width={px(cw - 2)} height={rowH} rx={4} fill={fillOf(i)} stroke={strokeOf(i, it.id)} strokeWidth={strokeW(i, it.id)} style={{ transition: 'fill 0.3s' }} />
                <text x={px(cw / 2)} y={rowH / 2} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? 10 : 12, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                  {it.v}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'token just moved' : 'ficha que se acaba de mover', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'compared in this step' : 'comparada en este paso', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'selected for decrease-key' : 'elegida para decrease-key', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'edge violating heap order' : 'arista que viola el orden', color: 'var(--viz-8)', kind: 'dash' },
            { label: en ? 'path from root to last leaf' : 'ruta raíz a la última hoja', color: 'var(--viz-1)', kind: 'area' },
          ]}
        />
        {frames.length > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${frames.length}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '3.1em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
          {frame && frame.cmp > 0 && stepper.step === frames.length - 1 && <span style={{ color: 'var(--ink-3)' }}>{en ? ` Total: ${num(frame.cmp, 0)} comparisons and ${num(frame.swp, 0)} swaps.` : ` Total: ${num(frame.cmp, 0)} comparaciones y ${num(frame.swp, 0)} intercambios.`}</span>}
        </div>
      </div>
    </Widget>
  );
}
