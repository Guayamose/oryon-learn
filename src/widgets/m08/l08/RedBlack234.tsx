import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Button, Segmented, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, rng } from '@/widgets/kit';
import {
  build234,
  emptyRB,
  insertRB,
  layout234,
  px,
  rbLayout,
  rbSize,
  rbStats,
  type Placed234,
  type RBFrame,
  type RBTree,
} from './lib';

/*
  Interactivo 2 de m08-l08: rojinegro y 2-3-4 a la vez.
  Arriba, el árbol rojinegro con una columna por clave (rango en el orden simétrico); las cápsulas verdes agrupan cada nodo
  negro con sus hijos rojos. Abajo, ese mismo árbol leído como un 2-3-4: cada cápsula es un nodo multivía.
  Cada inserción se descompone en fotogramas que gobierna un useStepper.
*/

const MAXN = 22;
const START_KEYS = [10, 5, 15, 3, 7, 12, 18];

const buildStart = (): RBTree => {
  let t = emptyRB();
  for (const k of START_KEYS) t = insertRB(t, k).tree;
  return t;
};

type Mode = 'manual' | 'asc' | 'rand';

const BLACK_FILL = '#2b2b29';
const RED_FILL = 'var(--viz-8)';

// The algorithm emits Spanish frame descriptions; translate only presentation, keeping frames unchanged.
function englishFrameMessage(text: string): string {
  const rules: [RegExp, string][] = [
    [/^La clave (.+) ya está en el árbol: un conjunto no admite duplicados\.$/, 'Key $1 is already in the tree: a set does not allow duplicates.'],
    [/^Nada cambia\.$/, 'Nothing changes.'],
    [/^Primera clave: (.+) es la raíz y se pinta de negro\.$/, 'First key: $1 is the root and is colored black.'],
    [/^Vista 2-3-4: un nodo con una sola clave, (.+)\.$/, '2-3-4 view: a node with one key, $1.'],
    [/^El árbol cumple las tres reglas\.$/, 'The tree satisfies all three rules.'],
    [/^Un 2-3-4 de un nodo\.$/, 'A one-node 2-3-4 tree.'],
    [/^Se inserta (.+) como hoja roja\. Su padre (.+) es negro: no se rompe ninguna regla\.$/, '$1 is inserted as a red leaf. Its parent $2 is black: no rule is broken.'],
    [/^Vista 2-3-4: (.+) entra en el nodo (.+), que pasa a tener (.+) claves \(como mucho 3\): cabe y no hay nada más que hacer\.$/, '2-3-4 view: $1 enters node $2, which now has $3 keys (at most 3): it fits and no further action is needed.'],
    [/^Todos los nodos 2-3-4 tienen entre 1 y 3 claves\.$/, 'All 2-3-4 nodes have between 1 and 3 keys.'],
    [/^Se inserta (.+) como hoja roja, pero su padre (.+) también es rojo: dos rojos seguidos \(regla 2 rota\)\.$/, '$1 is inserted as a red leaf, but its parent $2 is also red: two consecutive red nodes (rule 2 is broken).'],
    [/^Vista 2-3-4: el nodo (.+) tendría 4 claves: desborda\.$/, '2-3-4 view: node $1 would have 4 keys: it overflows.'],
    [/^Vista 2-3-4: el nodo (.+) tiene 3 claves, caben, pero su forma binaria es incorrecta: hay que reorganizarla\.$/, '2-3-4 view: node $1 has 3 keys that fit, but its binary shape is wrong and must be reorganized.'],
    [/^El tío (.+) es rojo: padre (.+) y tío pasan a negro, y el abuelo (.+) a rojo\. Es un recoloreo: si el padre del abuelo también es rojo, la violación ha subido dos niveles y se repite\.$/, 'Uncle $1 is red: parent $2 and uncle turn black, and grandparent $3 turns red. This is a recoloring: if the grandparent’s parent is also red, the violation has moved up two levels and the process repeats.'],
    [/^División: el nodo (.+) desbordado se parte en dos y la clave (.+) sube al nodo de arriba\.$/, 'Split: overflowing node $1 splits in two and key $2 moves to the node above.'],
    [/^(.+) es hijo interior de (.+): rotación a la izquierda sobre (.+) para ponerlo en línea con su abuelo\.$/, '$1 is an inner child of $2: rotate left at $3 to align it with its grandparent.'],
    [/^(.+) es hijo interior de (.+): rotación a la derecha sobre (.+) para ponerlo en línea con su abuelo\.$/, '$1 is an inner child of $2: rotate right at $3 to align it with its grandparent.'],
    [/^Reorganización: las mismas tres claves cambian de forma binaria\. El árbol 2-3-4 no se mueve\.$/, 'Reorganization: the same three keys change binary shape. The 2-3-4 tree does not move.'],
    [/^Rotación sobre el abuelo (.+) y cambio de colores: (.+) queda negro, con (.+) y (.+) como hijos rojos\. Se acabó\.$/, 'Rotate at grandparent $1 and change colors: $2 becomes black, with $3 and $4 as red children. Done.'],
    [/^Reorganización: las tres claves forman un nodo (.+) bien formado \(el negro en el centro\)\. El árbol 2-3-4 es el mismo\.$/, 'Reorganization: the three keys form a well-formed node $1 (black in the center). The 2-3-4 tree is unchanged.'],
    [/^La raíz (.+) quedó roja: se pinta de negro\.$/, 'Root $1 became red: color it black.'],
    [/^La raíz se había dividido: el árbol 2-3-4 gana un nivel y todas las hojas siguen a la misma profundidad\.$/, 'The root had split: the 2-3-4 tree gains a level and all leaves remain at the same depth.'],
    [/^Todos los nodos 2-3-4 tienen entre 1 y 3 claves y todas las hojas están a la misma profundidad\.$/, 'All 2-3-4 nodes have between 1 and 3 keys and all leaves are at the same depth.'],
  ];
  const rule = rules.find(([pattern]) => pattern.test(text));
  return rule ? text.replace(rule[0], rule[1]) : text;
}

export default function RedBlack234({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [base, setBase] = useState<RBTree>(buildStart);
  const [frames, setFrames] = useState<RBFrame[]>([]);
  const [mode, setMode] = useState<Mode>('manual');
  const [key, setKey] = useState(1);
  const [seed, setSeed] = useState(11);
  const [tot, setTot] = useState({ rot: 0, split: 0 });
  const stepper = useStepper(Math.max(1, frames.length), { interval: 1300 });
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const frame: RBFrame | null = frames.length ? frames[Math.min(stepper.step, frames.length - 1)] : null;
  const tree: RBTree = frame ? frame.tree : base;
  const finalTree: RBTree = frames.length ? frames[frames.length - 1].tree : base;
  const n = rbSize(tree);
  const hl = new Set(frame ? frame.hl : []);

  const nextKey = (): number => {
    if (mode === 'manual') return key;
    const used = new Set(Object.values(finalTree.nodes).map((x) => x.key));
    if (mode === 'asc') {
      let m = 0;
      used.forEach((k) => {
        if (k > m) m = k;
      });
      return Math.min(99, m + 1);
    }
    const r = rng(seed);
    for (let i = 0; i < 200; i++) {
      const c = 1 + Math.floor(r.uniform() * 99);
      if (!used.has(c)) return c;
    }
    return 99;
  };
  const upcoming = nextKey();

  const insert = (k: number) => {
    const res = insertRB(finalTree, k);
    // los contadores acumulados incluyen solo las operaciones completas anteriores a la actual
    const prev = frames.length ? frames[frames.length - 1] : null;
    setTot({ rot: tot.rot + (prev ? prev.rot : 0), split: tot.split + (prev ? prev.split : 0) });
    setBase(finalTree);
    setFrames(res.frames);
    stepper.setStep(0);
    stepper.setPlaying(res.frames.length > 1);
    if (mode === 'rand') setSeed((s) => s + 1);
  };

  const canInsert = rbSize(finalTree) < MAXN;
  const clear = () => {
    setBase(emptyRB());
    setFrames([]);
    stepper.reset();
    setTot({ rot: 0, split: 0 });
    setKey(10);
  };
  const reset = () => {
    setBase(buildStart());
    setFrames([]);
    stepper.reset();
    setTot({ rot: 0, split: 0 });
    setKey(1);
    setMode('manual');
    setSeed(11);
  };

  const stats = useMemo(() => rbStats(tree), [tree]);
  const lay = useMemo(() => rbLayout(tree), [tree]);
  const g234 = useMemo(() => build234(tree), [tree]);
  const placed = useMemo(() => layout234(g234), [g234]);

  // ---------- geometría ----------
  const m = { l: 12, r: 12 };
  const plotW = w - m.l - m.r;
  const R = Math.max(7, Math.min(13, (plotW / Math.max(n, 7)) * 0.42));
  const dy = narrow ? 30 : 36;
  const topT = 30;
  const rows = Math.max(5, lay.depth + 1);
  const rbBottom = topT + (rows - 1) * dy + R;
  const t234 = rbBottom + 30;
  const cell0 = narrow ? 20 : 26;
  const unit = Math.min(cell0, placed.width > 0 ? plotW / placed.width : cell0);
  const cellW = px(unit);
  const kr = Math.max(6, Math.min(11, unit * 0.4));
  const dy2 = narrow ? 44 : 50;
  const Hsvg = px(t234 + 20 + Math.max(4, placed.depth + 1) * dy2);

  const colX = (rank: number) => px(m.l + ((rank + 0.5) / Math.max(n, 7)) * plotW);
  const rowY = (d: number) => px(topT + d * dy);

  const fills = (c: 'R' | 'B') => ({ fill: c === 'R' ? RED_FILL : BLACK_FILL, text: '#ffffff' });
  const nodes = Object.values(tree.nodes);

  // posiciones absolutas de la vista 2-3-4
  const offX = px(m.l + (plotW - placed.width * unit) / 2);
  const gx = (cx: number) => px(offX + cx * unit);
  const gy = (d: number) => px(t234 + 20 + d * dy2);

  const drawBox = (p: Placed234, out: ReactElement[], idp: string) => {
    const k = p.g.keys.length;
    const bx = gx(p.x) - (k * cellW) / 2;
    const by = gy(p.depth) - kr - 4;
    const over = k > 3;
    const hot = p.g.keys.some((x) => hl.has(x.id));
    out.push(
      <rect
        key={`${idp}b`}
        x={px(bx - 1)}
        y={px(by)}
        width={px(k * cellW + 2)}
        height={px(2 * kr + 8)}
        rx={px(kr + 4)}
        fill="color-mix(in srgb, var(--viz-3) 14%, var(--viz-surface))"
        stroke={over ? 'var(--viz-8)' : hot ? 'var(--viz-1)' : 'var(--viz-3)'}
        strokeWidth={over || hot ? 2.5 : 1.8}
        strokeDasharray={over ? '5 3' : undefined}
      />,
    );
    p.g.keys.forEach((kk, i) => {
      const cx = px(bx + (i + 0.5) * cellW);
      const f = fills(kk.c);
      out.push(
        <g key={`${idp}k${kk.id}`}>
          <circle cx={cx} cy={gy(p.depth)} r={px(kr)} fill={f.fill} stroke={hl.has(kk.id) ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={hl.has(kk.id) ? 2.5 : 1} />
          <text x={cx} y={gy(p.depth)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? 8.5 : 10, fill: f.text, fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
            {kk.key}
          </text>
        </g>,
      );
    });
    p.kids.forEach((c, i) => {
      const sx = px(bx + i * cellW);
      out.push(<line key={`${idp}l${i}`} x1={sx} y1={px(by + 2 * kr + 8)} x2={gx(c.x)} y2={px(gy(c.depth) - kr - 4)} stroke="var(--ink-3)" strokeWidth={1.3} opacity={0.8} />);
    });
    p.kids.forEach((c, i) => drawBox(c, out, `${idp}${i}.`));
  };
  const boxEls: ReactElement[] = [];
  if (placed.root) drawBox(placed.root, boxEls, 'r');

  const levels234 = placed.root ? placed.depth + 1 : 0;
  const bound = n > 0 ? 2 * Math.log2(n + 1) : 0;
  const statusOk = stats.valid;
  const showMsg = frame
    ? { rb: en ? englishFrameMessage(frame.msg) : frame.msg, t234: en ? englishFrameMessage(frame.msg234) : frame.msg234 }
    : {
        rb: en ? `Red-black tree with ${n} keys. Insert a key and watch the steps: each can be read as both a red-black rule and an operation on a 2-3-4 node. Key 1 triggers recoloring.` : `Árbol rojinegro con ${n} claves. Inserta una clave y mira cómo se descompone: cada paso se lee a la vez como una regla rojinegra y como una operación sobre un nodo 2-3-4. La clave 1 del control provoca un recoloreo.`,
        t234: en ? 'The 2-3-4 tree below has all leaves at the same depth, guaranteeing logarithmic height.' : 'El 2-3-4 de abajo tiene todas las hojas a la misma profundidad: eso es lo que garantiza la altura logarítmica.',
      };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Insert keys and advance step by step. Notice what happens in the 2-3-4 tree when the uncle is red (the node overflows and splits) and when the uncle is black (the same keys change shape)." : "Inserta claves y avanza paso a paso. Fíjate en qué pasa en el 2-3-4 cada vez que el tío es rojo (el nodo desborda y se divide) y cada vez que el tío es negro (las mismas claves cambian de forma)."}
      controls={
        <>
          <Segmented<Mode>
            label={en ? "Keys to insert" : "Claves a insertar"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'manual', label: 'Manual' },
              { value: 'asc', label: en ? 'Ascending' : 'Ascendentes' },
              { value: 'rand', label: en ? 'Random' : 'Aleatorias' },
            ]}
          />
          {mode === 'manual' && <Slider label={en ? "Key" : "Clave"} value={key} min={1} max={99} step={1} onChange={setKey} format={(v) => String(v)} color="var(--viz-1)" />}
          <Button variant="primary" onClick={() => insert(upcoming)} disabled={!canInsert}>
            {en ? `Insert ${upcoming}` : `Insertar ${upcoming}`}
          </Button>
          <Button onClick={clear} title={en ? "Start with an empty tree" : "Empezar con el árbol vacío"}>
            {en ? 'Clear tree' : 'Vaciar el árbol'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Keys $n$" : "Claves $n$"} value={String(n)} />
          <Readout label={en ? "Red-black height (edges)" : "Altura rojinegra (aristas)"} value={String(Math.max(stats.height, 0))} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Bound $2\\log_2(n+1) - 1$" : "Cota $2\\log_2(n+1) - 1$"} value={n > 0 ? (bound - 1).toFixed(1) : '0'} />
          <Readout label={en ? "2-3-4 levels" : "Niveles del 2-3-4"} value={String(levels234)} color="var(--viz-3)" emphasis />
          <Readout label={en ? "Black height" : "Altura negra"} value={String(stats.blackHeight)} />
          <Readout label={en ? "Splits (recolorings)" : "Divisiones (recoloreos)"} value={String(tot.split + (frame ? frame.split : 0))} color="var(--viz-5)" />
          <Readout label={en ? "Rotations" : "Rotaciones"} value={String(tot.rot + (frame ? frame.rot : 0))} color="var(--viz-2)" />
          <Readout label={en ? "Red-black rules" : "Reglas rojinegras"} value={statusOk ? (en ? 'satisfied' : 'cumplidas') : (en ? 'being repaired' : 'en reparación')} color={statusOk ? undefined : 'var(--viz-8)'} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Red-black tree and its interpretation as a 2-3-4 tree" : "Árbol rojinegro y su lectura como árbol 2-3-4"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={m.l} y={14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Red-black tree (binary)' : 'Árbol rojinegro (binario)'}
          </text>
          {/* cápsulas de grupo: cada arista roja une un nodo con su padre */}
          {nodes.map((x) => {
            if (x.c !== 'R' || x.p === null || !lay.pos[x.id] || !lay.pos[x.p]) return null;
            const a = lay.pos[x.p];
            const b = lay.pos[x.id];
            return (
              <line
                key={`c${x.id}`}
                x1={colX(a.rank)}
                y1={rowY(a.depth)}
                x2={colX(b.rank)}
                y2={rowY(b.depth)}
                stroke="var(--viz-3)"
                strokeWidth={px(2 * R + 8)}
                strokeLinecap="round"
                opacity={0.25}
              />
            );
          })}
          {/* aristas */}
          {nodes.map((x) => {
            if (x.p === null || !lay.pos[x.id] || !lay.pos[x.p]) return null;
            const a = lay.pos[x.p];
            const b = lay.pos[x.id];
            return <line key={`e${x.id}`} x1={colX(a.rank)} y1={rowY(a.depth)} x2={colX(b.rank)} y2={rowY(b.depth)} stroke="var(--ink-3)" strokeWidth={1.4} opacity={0.8} />;
          })}
          {nodes.map((x) => {
            const p = lay.pos[x.id];
            if (!p) return null;
            const f = fills(x.c);
            return (
              <g key={`n${x.id}`}>
                <circle cx={colX(p.rank)} cy={rowY(p.depth)} r={px(R)} fill={f.fill} stroke={hl.has(x.id) ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={hl.has(x.id) ? 3 : 1.2} />
                <text x={colX(p.rank)} y={rowY(p.depth)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? 9 : 11, fill: f.text, fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                  {x.key}
                </text>
              </g>
            );
          })}
          <text x={m.l} y={px(t234 - 4)} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'The same tree as a 2-3-4 tree' : 'El mismo árbol leído como 2-3-4'}
          </text>
          {boxEls}
        </svg>
        <Legend
          items={[
            // el anillo exterior reproduce el borde de los nodos, para que el punto negro se vea también en el tema oscuro
            { label: en ? 'black node' : 'nodo negro', color: `radial-gradient(circle closest-side, ${BLACK_FILL} 62%, var(--ink-3) 70%)`, kind: 'dot' },
            { label: en ? 'red node' : 'nodo rojo', color: 'var(--viz-8)', kind: 'dot' },
            { label: en ? '2-3-4 node (black with red children)' : 'nodo 2-3-4 (negro con sus hijos rojos)', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'touched in this step' : 'tocado en este paso', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'overflowing (4 keys)' : 'desbordado (4 claves)', color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
        {frames.length > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${frames.length}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '5.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <div>
            <strong style={{ color: 'var(--ink)' }}>{en ? 'Red-black. ' : 'Rojinegro. '}</strong>
            <RichText text={showMsg.rb} />
          </div>
          <div style={{ marginTop: '0.25rem' }}>
            <strong style={{ color: 'var(--viz-3)' }}>2-3-4. </strong>
            <RichText text={showMsg.t234} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
