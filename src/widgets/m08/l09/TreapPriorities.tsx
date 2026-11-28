import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, num, rng } from '@/widgets/kit';
import { avgDepth, expectedAvgDepth, heapViolations, height, layoutTree, size, treapDeleteFrames, treapFrom, treapInsertFrames, findKey, px, type Frame, type Tree } from './lib';
import { TreeSvg, useTween, soft } from './parts';
import { englishFrameMessage } from './englishFrameMessage';

/*
  Interactivo 1 de m08-l09: el treap como montículo de prioridades.
  Cada operación se descompone en fotogramas (inserción como hoja y una rotación por fotograma) que gobierna un useStepper;
  las posiciones se interpolan para que la rotación se vea como un giro continuo. Las aristas que violan el orden de
  montículo (hijo con prioridad menor que el padre) se pintan en rojo discontinuo.
*/

type Mode = 'azar' | 'llegada' | 'manual';
const MAXN = 24;
const START_KEYS = [50, 30, 72, 18, 41, 63, 85, 9, 35, 56, 91, 46];

function startTree(): { tree: Tree; next: number } {
  const g = rng(9);
  const used = new Set<number>();
  const items = START_KEYS.map((key) => {
    let p = 1 + Math.floor(g.uniform() * 99);
    while (used.has(p)) p = 1 + Math.floor(g.uniform() * 99);
    used.add(p);
    return { key, pri: p };
  });
  return { tree: treapFrom(items), next: items.length + 1 };
}

export default function TreapPriorities({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const init = useMemo(startTree, []);
  const [base, setBase] = useState<Tree>(init.tree);
  const [nextId, setNextId] = useState(init.next);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [mode, setMode] = useState<Mode>('azar');
  const [keyVal, setKeyVal] = useState(53);
  const [manualPri, setManualPri] = useState(5);
  const [selId, setSelId] = useState<number | null>(null);
  const [lastRot, setLastRot] = useState<number | null>(null);
  const [batchMsg, setBatchMsg] = useState<string | null>(null);
  // semilla elegida para que la primera inserción (53) haga dos rotaciones
  const gen = useRef(rng(2037));
  const stepper = useStepper(Math.max(1, frames.length), { interval: 1000 });
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const frame: Frame | null = frames.length ? frames[Math.min(stepper.step, frames.length - 1)] : null;
  const tree = frame ? frame.tree : base;
  const finalTree = frames.length ? frames[frames.length - 1].tree : base;
  const n = size(tree);
  const nFinal = size(finalTree);

  const usedPri = () => new Set(Object.values(finalTree.nodes).map((x) => x.pri));
  const maxPri = () => Object.values(finalTree.nodes).reduce((a, x) => Math.max(a, x.pri), 0);
  const nextPri = (): number => {
    if (mode === 'manual') return manualPri;
    if (mode === 'llegada') return Math.max(99, maxPri()) + 1;
    const used = usedPri();
    let p = 1 + Math.floor(gen.current.uniform() * 99);
    let guard = 0;
    while (used.has(p) && guard++ < 500) p = 1 + Math.floor(gen.current.uniform() * 99);
    return p;
  };

  const run = (fr: Frame[], from: Tree, rot: number) => {
    setBase(from);
    setFrames(fr);
    setBatchMsg(null);
    setLastRot(rot);
    stepper.setStep(0);
    stepper.setPlaying(fr.length > 1);
  };

  const keyExists = findKey(finalTree, keyVal) !== -1;
  const doInsert = () => {
    if (keyExists || nFinal >= MAXN) return;
    const pri = nextPri();
    const r = treapInsertFrames(finalTree, nextId, keyVal, pri);
    setNextId((x) => x + 1);
    run(r.frames, finalTree, r.rotations);
    setSelId(null);
  };
  const doDelete = () => {
    if (selId === null || !finalTree.nodes[selId]) return;
    const r = treapDeleteFrames(finalTree, selId);
    run(r.frames, finalTree, r.rotations);
    setSelId(null);
  };
  const doSorted = () => {
    const g = gen.current;
    const used = new Set<number>();
    const items = Array.from({ length: 15 }, (_, i) => {
      if (mode !== 'azar') return { key: 4 * (i + 1), pri: 100 + i };
      let p = 1 + Math.floor(g.uniform() * 99);
      while (used.has(p)) p = 1 + Math.floor(g.uniform() * 99);
      used.add(p);
      return { key: 4 * (i + 1), pri: p };
    });
    const t = treapFrom(items, nextId);
    setNextId((x) => x + 15);
    setBase(t);
    setFrames([]);
    stepper.reset();
    setSelId(null);
    setLastRot(null);
    setBatchMsg(
      mode === 'azar'
        ? en ? 'Keys 4, 8, …, 60 inserted in increasing order with random priorities: the tree is the same as if they had arrived in random order.' : 'Claves 4, 8, …, 60 insertadas en orden creciente, pero con prioridades al azar: el árbol es el mismo que si hubieran llegado en orden aleatorio.'
        : en ? 'Keys 4, 8, …, 60 inserted in increasing order with increasing priorities (each key’s arrival time): no rotations, and the tree is an unbalanced BST, a path.' : 'Claves 4, 8, …, 60 insertadas en orden creciente con prioridades crecientes (la de cada clave es su instante de llegada): ninguna rotación, y el árbol es el BST sin equilibrar, un camino.',
    );
  };
  const reset = () => {
    const s = startTree();
    setBase(s.tree);
    setNextId(s.next);
    setFrames([]);
    stepper.reset();
    setMode('azar');
    setKeyVal(53);
    setManualPri(5);
    setSelId(null);
    setLastRot(null);
    setBatchMsg(null);
    gen.current = rng(2037);
  };

  // ---------- geometría ----------
  const R = narrow ? 11 : 14;
  const hMax = Math.max(3, ...frames.map((f) => height(f.tree)), height(base));
  const top = R + 8;
  const avail = narrow ? 300 : 360;
  const dy = Math.min(narrow ? 44 : 54, avail / hMax);
  const Hsvg = px(top + hMax * dy + R + 22);
  const pos = useMemo(() => layoutTree(tree, 8, w - 16, top, dy), [tree, w, top, dy]);
  const anim = useTween(pos);

  const pris = Object.values(tree.nodes).map((x) => x.pri).sort((a, b) => a - b);
  const rankOf = (p: number) => (pris.length > 1 ? pris.indexOf(p) / (pris.length - 1) : 0);
  const focus = new Set(frame ? frame.focus : []);
  const viol = heapViolations(tree);

  const h = height(tree);
  const ad = avgDepth(tree);
  const ead = expectedAvgDepth(n);
  const msg =
    batchMsg ??
    (frame
      ? (en ? englishFrameMessage(frame.msg) : frame.msg)
      : (en ? 'Treap with keys in search-tree order and priorities (the small number) in min-heap order. Insert a key and watch the rotations; click a node to delete it.' : 'Treap con claves en orden de árbol de búsqueda y prioridades (el número pequeño) en orden de montículo de mínimo. Inserta una clave y mira las rotaciones; haz clic en un nodo para borrarlo.'));
  const selKey = selId !== null && finalTree.nodes[selId] ? finalTree.nodes[selId].key : null;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "With increasing priorities each new key remains a leaf: the BST is unbalanced. Select “Clear and insert in order” in each mode and compare the heights." : "Con prioridades crecientes cada clave nueva se queda como hoja: es un BST sin equilibrar. Pulsa «Vaciar e insertar en orden» en cada modo y compara la altura."}
      controls={
        <>
          <Segmented
            label={en ? "Priority of the new key" : "Prioridad de la clave nueva"}
            value={mode}
            options={[
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
              { value: 'llegada', label: en ? 'Increasing' : 'Creciente' },
              { value: 'manual', label: 'Manual' },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          <Slider label={en ? "Key to insert" : "Clave a insertar"} value={keyVal} min={1} max={99} step={1} onChange={setKeyVal} format={(v) => String(v)} color="var(--viz-1)" />
          {mode === 'manual' && <Slider label={en ? "Priority (smaller rises higher)" : "Prioridad (menor sube más)"} value={manualPri} min={1} max={99} step={1} onChange={setManualPri} format={(v) => String(v)} color="var(--viz-2)" />}
          <Button variant="primary" onClick={doInsert} disabled={keyExists || nFinal >= MAXN} title={keyExists ? (en ? 'That key is already present' : 'Esa clave ya está') : undefined}>
            {keyExists ? (en ? `Key ${keyVal} is already present` : `La clave ${keyVal} ya está`) : (en ? `Insert ${keyVal}` : `Insertar ${keyVal}`)}
          </Button>
          <Button onClick={doDelete} disabled={selKey === null}>
            {selKey === null ? (en ? 'Delete (select a node)' : 'Borrar (elige un nodo)') : (en ? `Delete ${selKey}` : `Borrar ${selKey}`)}
          </Button>
          <Button onClick={doSorted}>{en ? 'Clear and insert in order' : 'Vaciar e insertar en orden'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Keys $n$" : "Claves $n$"} value={String(n)} />
          <Readout label={en ? "Height" : "Altura"} value={String(Math.max(0, h))} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Average depth" : "Profundidad media"} value={num(ad, 2)} color="var(--viz-1)" />
          <Readout label={en ? "Expected average (random)" : "Media esperada (al azar)"} value={num(ead, 2)} />
          <Readout label={en ? "Rotations (last operation)" : "Rotaciones (última operación)"} value={lastRot === null ? '·' : String(frame ? frame.rot : lastRot)} color="var(--viz-5)" />
          <Readout label={en ? "Heap order" : "Orden de montículo"} value={viol === 0 ? (en ? 'satisfied' : 'cumplido') : (en ? `broken at ${viol} edge${viol === 1 ? '' : 's'}` : `roto en ${viol} arista${viol === 1 ? '' : 's'}`)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Treap: search tree by key and heap by priority, with animated rotations" : "Treap: árbol de búsqueda por claves y montículo por prioridades, con rotaciones animadas"} style={{ display: 'block', maxWidth: '100%' }}>
          <TreeSvg
            tree={tree}
            pos={anim}
            R={R}
            fontSize={narrow ? 10 : 12}
            look={(id) => {
              const p = tree.nodes[id].pri;
              const isF = focus.has(id);
              const isSel = id === selId;
              return {
                fill: p >= 100 ? soft('var(--ink-3)', 18) : soft('var(--viz-1)', Math.round(62 - 50 * rankOf(p))),
                stroke: isSel ? 'var(--viz-2)' : isF ? 'var(--viz-5)' : 'var(--ink-3)',
                strokeWidth: isSel || isF ? 3 : 1.4,
              };
            }}
            sub={(id) => String(tree.nodes[id].pri)}
            edgeColor={(a, b) => (tree.nodes[b].pri < tree.nodes[a].pri ? 'var(--viz-8)' : null)}
            onNode={(id) => setSelId((s) => (s === id ? null : id))}
          />
        </svg>
        <Legend
          items={[
            { label: en ? 'darker: lower priority (closer to the root)' : 'más oscuro: menor prioridad (más cerca de la raíz)', color: 'var(--viz-1)', kind: 'area' },
            ...(pris.some((p) => p >= 100) ? [{ label: en ? 'gray: increasing priority (100 or more, arrival time)' : 'gris: prioridad creciente (100 o más, el instante de llegada)', color: 'var(--ink-3)', kind: 'area' as const }] : []),
            { label: en ? 'nodes moving in this step' : 'nodos que se mueven en este paso', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'edge violating heap order' : 'arista que viola el orden de montículo', color: 'var(--viz-8)', kind: 'dash' },
            { label: en ? 'selected for deletion' : 'elegido para borrar', color: 'var(--viz-2)', kind: 'line' },
          ]}
        />
        {frames.length > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${frames.length}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '3.1em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
        </div>
      </div>
    </Widget>
  );
}
