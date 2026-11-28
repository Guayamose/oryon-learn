import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, useWidth, useNarrow, num } from '@/widgets/kit';
import { distinctNodes, height, layoutTree, pContains, pInsert, pSize, pToTree, px, type PNode } from './lib';
import { TreeSvg, useTween, soft } from './parts';

/*
  Interactivo extra de m08-l09: persistencia por copia de caminos.
  Cada inserción crea una versión nueva copiando solo los nodos del camino de búsqueda; el resto se comparte con la versión
  de la que procede. Se puede insertar en cualquier versión (persistencia total: las versiones forman un árbol).
  Los nodos llevan la versión en la que se crearon; los de la versión mostrada se resaltan.
*/

type Version = { root: PNode | null; from: number; key: number | null };
const START = [50, 25, 75, 12, 37, 62, 88, 6, 30, 44, 70];

function initial(nextId: () => number): Version[] {
  let r: PNode | null = null;
  for (const k of START) r = pInsert(r, k, 0, nextId);
  const v1 = pInsert(r, 40, 1, nextId);
  const v2 = pInsert(v1, 80, 2, nextId);
  return [
    { root: r, from: -1, key: null },
    { root: v1, from: 0, key: 40 },
    { root: v2, from: 1, key: 80 },
  ];
}

export default function PathCopying({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const idRef = useRef(0);
  const nextId = () => ++idRef.current;
  const [versions, setVersions] = useState<Version[]>(() => initial(nextId));
  const [sel, setSel] = useState(2);
  const [keyVal, setKeyVal] = useState(33);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const cur = versions[sel];
  const tree = useMemo(() => pToTree(cur.root), [cur]);
  const exists = pContains(cur.root, keyVal);
  const insert = () => {
    if (exists || versions.length >= 14) return;
    const root = pInsert(cur.root, keyVal, versions.length, nextId);
    setVersions((vs) => [...vs, { root, from: sel, key: keyVal }]);
    setSel(versions.length);
  };
  const reset = () => {
    idRef.current = 0;
    setVersions(initial(nextId));
    setSel(2);
    setKeyVal(33);
  };

  const R = narrow ? 11 : 13;
  const h = Math.max(4, height(tree));
  const dy = narrow ? 40 : 46;
  const top = R + 6;
  const Hsvg = px(top + h * dy + R + 20);
  const pos = useMemo(() => layoutTree(tree, 8, w - 16, top, dy), [tree, w, top, dy]);
  const anim = useTween(pos, 420);

  const sizeHere = pSize(cur.root);
  const newHere = Object.values(tree.nodes).filter((nd) => nd.pri === sel).length;
  const mem = distinctNodes(versions.map((v) => v.root));
  const naive = versions.reduce((a, v) => a + pSize(v.root), 0);

  const desc = cur.key === null ? (en ? `Version 0: the original tree, with ${sizeHere} nodes.` : `Versión 0: el árbol original, con ${sizeHere} nodos.`) : (en ? `Version ${sel} = version ${cur.from} + insertion of ${cur.key}. Only ${newHere} new nodes were created (the path from root to the new leaf); the other ${sizeHere - newHere} are shared with earlier versions.` : `Versión ${sel} = versión ${cur.from} + inserción de ${cur.key}. Solo se han creado ${newHere} nodos nuevos (el camino de la raíz a la hoja nueva); los otros ${sizeHere - newHere} se comparten con versiones anteriores.`);

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Choose an older version and insert into it: the new version branches from it and the others stay unchanged. Each insertion adds only the nodes on one path to memory." : "Elige una versión antigua e inserta en ella: la versión nueva sale de ahí y las demás no cambian. Cada inserción solo añade a la memoria los nodos de un camino."}
      controls={
        <>
          <Slider label={en ? "Key to insert" : "Clave a insertar"} value={keyVal} min={1} max={99} step={1} onChange={setKeyVal} format={(v) => String(v)} color="var(--viz-2)" />
          <Button variant="primary" onClick={insert} disabled={exists || versions.length >= 14}>
            {exists ? (en ? `${keyVal} is already in v${sel}` : `${keyVal} ya está en v${sel}`) : (en ? `Insert ${keyVal} into v${sel}` : `Insertar ${keyVal} en v${sel}`)}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Nodes in the displayed version" : "Nodos de la versión mostrada"} value={String(sizeHere)} />
          <Readout label={en ? "Nodes created by this version" : "Nodos creados por esta versión"} value={String(newHere)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Nodes in memory (all versions)" : "Nodos en memoria (todas las versiones)"} value={String(mem)} color="var(--viz-1)" />
          <Readout label={en ? "If each version were a complete copy" : "Si cada versión fuera una copia entera"} value={String(naive)} />
          <Readout label={en ? "Savings" : "Ahorro"} value={`${num(naive / mem, 2)}×`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div role="group" aria-label={en ? "Versions" : "Versiones"} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {versions.map((v, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSel(i)}
              style={{
                font: '600 0.78rem var(--font-sans)',
                padding: '3px 8px',
                borderRadius: 6,
                border: `1.5px solid ${i === sel ? 'var(--viz-2)' : 'var(--viz-grid)'}`,
                background: i === sel ? soft('var(--viz-2)', 22) : 'var(--surface-sunken)',
                color: 'var(--ink)',
                cursor: 'pointer',
              }}
            >
              {v.key === null ? 'v0' : `v${i}: v${v.from} + ${v.key}`}
            </button>
          ))}
        </div>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Tree of the selected version, with new nodes highlighted and shared nodes in gray" : "Árbol de la versión elegida, con los nodos nuevos resaltados y los compartidos en gris"} style={{ display: 'block', maxWidth: '100%' }}>
          <TreeSvg
            tree={tree}
            pos={anim}
            R={R}
            fontSize={narrow ? 10 : 12}
            look={(id) => {
              const isNew = tree.nodes[id].pri === sel;
              return { fill: isNew ? soft('var(--viz-2)', 50) : 'var(--viz-surface)', stroke: isNew ? 'var(--viz-2)' : 'var(--ink-3)', strokeWidth: isNew ? 2.4 : 1.3 };
            }}
            sub={(id) => `v${tree.nodes[id].pri}`}
            edgeColor={(a, b) => (tree.nodes[a].pri === sel && tree.nodes[b].pri === sel ? 'var(--viz-2)' : null)}
          />
        </svg>
        <Legend
          items={[
            { label: en ? 'node copied or created in this version' : 'nodo copiado o creado en esta versión', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'shared node (label shows the version in which it was created)' : 'nodo compartido (su etiqueta dice en qué versión nació)', color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '2.9em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={desc} />
        </div>
      </div>
    </Widget>
  );
}
