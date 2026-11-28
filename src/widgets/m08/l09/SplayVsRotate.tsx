import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Player, Legend, RichText, useStepper, useWidth, useNarrow, num, rng } from '@/widgets/kit';
import { bstFrom, depths, findKey, height, layoutTree, leftPath, potential, px, splayFrames, type Frame, type SplayKind, type Tree } from './lib';
import { TreeSvg, useTween, soft } from './parts';
import { englishFrameMessage } from './englishFrameMessage';

/*
  Interactivo extra de m08-l09: splay frente a «rotar a la raíz».
  Los dos árboles parten del mismo y reciben los mismos accesos. A la izquierda, splay (zig, zig-zig, zig-zag); a la derecha,
  rotaciones simples del nodo con su padre hasta la raíz. Cada rotación es un fotograma. Las lecturas muestran el coste real
  (nodos recorridos), el acumulado, la altura y el potencial Φ = Σ log₂ s(x).
*/

const N = 15;
type Start = 'camino' | 'azar';

function startTree(kind: Start): Tree {
  if (kind === 'camino') return leftPath(N);
  const g = rng(31);
  const keys = Array.from({ length: N }, (_, i) => i + 1);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return bstFrom(keys);
}

type Side = { base: Tree; frames: Frame[]; total: number; last: number | null };
const fresh = (t: Tree): Side => ({ base: t, frames: [], total: 0, last: null });

function Panel({ side, step, kind, w, narrow, target, locale }: { side: Side; step: number; kind: SplayKind; w: number; narrow: boolean; target: number; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const fr = side.frames.length ? side.frames[Math.min(step, side.frames.length - 1)] : null;
  const tree = fr ? fr.tree : side.base;
  const R = narrow ? 10 : 11;
  const hMax = Math.max(4, height(side.base), ...side.frames.map((f) => height(f.tree)));
  const dy = Math.min(42, (narrow ? 250 : 290) / hMax);
  const top = R + 4;
  const Hsvg = px(top + hMax * dy + R + 6);
  const pos = useMemo(() => layoutTree(tree, 4, w - 8, top, dy), [tree, w, top, dy]);
  const anim = useTween(pos, 420);
  const focus = new Set(fr ? fr.focus : []);
  const color = kind === 'splay' ? 'var(--viz-1)' : 'var(--viz-2)';
  const tid = findKey(tree, target);
  const msg = fr ? (en ? englishFrameMessage(fr.msg) : fr.msg) : kind === 'splay' ? (en ? 'Splay: rotation pairs depend on the shape of the path.' : 'Splay: pares de rotaciones según la forma del camino.') : (en ? 'Move to root: one single rotation after another.' : 'Rotar a la raíz: una rotación simple tras otra.');
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.8rem var(--font-sans)', color, marginBottom: 2 }}>{kind === 'splay' ? (en ? 'Splay (zig-zig and zig-zag)' : 'Splay (zig-zig y zig-zag)') : (en ? 'Move to root (single rotations)' : 'Rotar a la raíz (rotaciones simples)')}</div>
      <svg width={w} height={Hsvg} role="img" aria-label={kind === 'splay' ? (en ? 'Splay tree' : 'Árbol con splay') : (en ? 'Tree with single rotations to the root' : 'Árbol con rotaciones simples hasta la raíz')} style={{ display: 'block', maxWidth: '100%' }}>
        <TreeSvg
          tree={tree}
          pos={anim}
          R={R}
          fontSize={narrow ? 9.5 : 11}
          look={(id) => ({
            fill: id === tid ? soft(color, 55) : focus.has(id) ? soft('var(--viz-5)', 22) : 'var(--viz-surface)',
            stroke: focus.has(id) ? 'var(--viz-5)' : 'var(--ink-3)',
            strokeWidth: focus.has(id) ? 2.4 : 1.3,
          })}
        />
      </svg>
      <div style={{ minHeight: '4.4em', font: '0.8rem/1.4 var(--font-sans)', color: 'var(--ink-2)' }}>
        <RichText text={msg} />
      </div>
    </div>
  );
}

export default function SplayVsRotate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [start, setStart] = useState<Start>('camino');
  const [A, setA] = useState<Side>(() => fresh(startTree('camino')));
  const [B, setB] = useState<Side>(() => fresh(startTree('camino')));
  const [key, setKey] = useState(1);
  const [count, setCount] = useState(0);
  const total = Math.max(1, A.frames.length, B.frames.length);
  const stepper = useStepper(total, { interval: 950 });
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const panelW = narrow ? w : (w - 16) / 2;

  const finalOf = (s: Side) => (s.frames.length ? s.frames[s.frames.length - 1].tree : s.base);

  const access = (k: number) => {
    const ta = finalOf(A);
    const tb = finalOf(B);
    const ra = splayFrames(ta, findKey(ta, k), 'splay');
    const rb = splayFrames(tb, findKey(tb, k), 'mtr');
    setA({ base: ta, frames: ra.frames, total: A.total + ra.depth + 1, last: ra.depth + 1 });
    setB({ base: tb, frames: rb.frames, total: B.total + rb.depth + 1, last: rb.depth + 1 });
    setCount((c) => c + 1);
    stepper.setStep(0);
    stepper.setPlaying(true);
  };

  const sequential = () => {
    let ta = finalOf(A);
    let tb = finalOf(B);
    let ca = 0;
    let cb = 0;
    for (let k = 1; k <= N; k++) {
      const ra = splayFrames(ta, findKey(ta, k), 'splay');
      const rb = splayFrames(tb, findKey(tb, k), 'mtr');
      ca += ra.depth + 1;
      cb += rb.depth + 1;
      ta = ra.final;
      tb = rb.final;
    }
    setA({ base: ta, frames: [], total: A.total + ca, last: null });
    setB({ base: tb, frames: [], total: B.total + cb, last: null });
    setCount((c) => c + N);
    stepper.reset();
  };

  const restart = (s: Start) => {
    setStart(s);
    setA(fresh(startTree(s)));
    setB(fresh(startTree(s)));
    setCount(0);
    stepper.reset();
  };

  const showA = A.frames.length ? A.frames[Math.min(stepper.step, A.frames.length - 1)].tree : A.base;
  const showB = B.frames.length ? B.frames[Math.min(stepper.step, B.frames.length - 1)].tree : B.base;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        restart('camino');
        setKey(1);
      }}
      hint={en ? "Start with the path and access 1: both use 14 rotations, but splay leaves a tree of height 8 while the other remains at 14. Then traverse 1, 2, …, 15 several times and compare cumulative costs." : "Empieza por el camino y accede a 1: los dos hacen 14 rotaciones, pero el splay deja un árbol de altura 8 y el otro sigue con 14. Después recorre 1, 2, …, 15 varias veces y compara los costes acumulados."}
      controls={
        <>
          <Slider label={en ? "Key to access" : "Clave a la que acceder"} value={key} min={1} max={N} step={1} onChange={setKey} format={(v) => String(v)} color="var(--viz-5)" />
          <Button variant="primary" onClick={() => access(key)}>
            {en ? 'Access' : 'Acceder a'} {key}
          </Button>
          <Button onClick={() => access(deepestKey(finalOf(B)))} title={en ? "Deepest key in the right-hand tree: the worst case for single rotations" : "La clave más profunda del árbol de la derecha: el peor caso para las rotaciones simples"}>
            {en ? 'Access the deepest (right)' : 'Acceder a la más profunda (derecha)'}
          </Button>
          <Button onClick={sequential}>{en ? 'Traverse 1, 2, …, 15' : 'Recorrer 1, 2, …, 15'}</Button>
          <Button onClick={() => restart(start === 'camino' ? 'azar' : 'camino')}>{start === 'camino' ? (en ? 'Start from a random BST' : 'Empezar desde un BST aleatorio') : (en ? 'Start from the path' : 'Empezar desde el camino')}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Accesses" : "Accesos"} value={String(count)} />
          <Readout label={en ? "Last access (nodes): splay / single" : "Último acceso (nodos): splay / simple"} value={`${A.last ?? '·'} / ${B.last ?? '·'}`} />
          <Readout label={en ? "Cumulative cost, splay" : "Coste acumulado, splay"} value={String(A.total)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Cumulative cost, single rotations" : "Coste acumulado, rotaciones simples"} value={String(B.total)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Height: splay / single" : "Altura: splay / simple"} value={`${height(showA)} / ${height(showB)}`} />
          <Readout label={en ? "Potential $\\Phi = \\sum \\log_2 s(x)$" : "Potencial $\\Phi = \\sum \\log_2 s(x)$"} value={`${num(potential(showA), 1)} / ${num(potential(showB), 1)}`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16 }}>
          <Panel locale={locale} side={A} step={stepper.step} kind="splay" w={panelW} narrow={narrow} target={key} />
          <Panel locale={locale} side={B} step={stepper.step} kind="mtr" w={panelW} narrow={narrow} target={key} />
        </div>
        <Legend
          items={[
            { label: en ? 'selected key, splay' : 'clave elegida, splay', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'selected key, single rotations' : 'clave elegida, rotaciones simples', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'nodes rotating in this step' : 'nodos que rotan en este paso', color: 'var(--viz-5)', kind: 'line' },
          ]}
        />
        {total > 1 && <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'rotation' : 'rotación'} ${s} / ${total - 1}`} />}
      </div>
    </Widget>
  );
}

function deepestKey(t: Tree): number {
  let best = -1;
  let key = 1;
  depths(t).forEach((d, id) => {
    if (d > best || (d === best && t.nodes[id].key < key)) {
      best = d;
      key = t.nodes[id].key;
    }
  });
  return key;
}
