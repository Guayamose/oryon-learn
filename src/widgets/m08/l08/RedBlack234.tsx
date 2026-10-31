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

export default function RedBlack234() {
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
    ? { rb: frame.msg, t234: frame.msg234 }
    : {
        rb: `Árbol rojinegro con ${n} claves. Inserta una clave y mira cómo se descompone: cada paso se lee a la vez como una regla rojinegra y como una operación sobre un nodo 2-3-4. La clave 1 del control provoca un recoloreo.`,
        t234: 'El 2-3-4 de abajo tiene todas las hojas a la misma profundidad: eso es lo que garantiza la altura logarítmica.',
      };

  return (
    <Widget
      onReset={reset}
      hint="Inserta claves y avanza paso a paso. Fíjate en qué pasa en el 2-3-4 cada vez que el tío es rojo (el nodo desborda y se divide) y cada vez que el tío es negro (las mismas claves cambian de forma)."
      controls={
        <>
          <Segmented<Mode>
            label="Claves a insertar"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'manual', label: 'Manual' },
              { value: 'asc', label: 'Ascendentes' },
              { value: 'rand', label: 'Aleatorias' },
            ]}
          />
          {mode === 'manual' && <Slider label="Clave" value={key} min={1} max={99} step={1} onChange={setKey} format={(v) => String(v)} color="var(--viz-1)" />}
          <Button variant="primary" onClick={() => insert(upcoming)} disabled={!canInsert}>
            {`Insertar ${upcoming}`}
          </Button>
          <Button onClick={clear} title="Empezar con el árbol vacío">
            Vaciar el árbol
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="Claves $n$" value={String(n)} />
          <Readout label="Altura rojinegra (aristas)" value={String(Math.max(stats.height, 0))} color="var(--viz-1)" emphasis />
          <Readout label="Cota $2\log_2(n+1) - 1$" value={n > 0 ? (bound - 1).toFixed(1) : '0'} />
          <Readout label="Niveles del 2-3-4" value={String(levels234)} color="var(--viz-3)" emphasis />
          <Readout label="Altura negra" value={String(stats.blackHeight)} />
          <Readout label="Divisiones (recoloreos)" value={String(tot.split + (frame ? frame.split : 0))} color="var(--viz-5)" />
          <Readout label="Rotaciones" value={String(tot.rot + (frame ? frame.rot : 0))} color="var(--viz-2)" />
          <Readout label="Reglas rojinegras" value={statusOk ? 'cumplidas' : 'en reparación'} color={statusOk ? undefined : 'var(--viz-8)'} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label="Árbol rojinegro y su lectura como árbol 2-3-4" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={m.l} y={14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            Árbol rojinegro (binario)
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
            El mismo árbol leído como 2-3-4
          </text>
          {boxEls}
        </svg>
        <Legend
          items={[
            // el anillo exterior reproduce el borde de los nodos, para que el punto negro se vea también en el tema oscuro
            { label: 'nodo negro', color: `radial-gradient(circle closest-side, ${BLACK_FILL} 62%, var(--ink-3) 70%)`, kind: 'dot' },
            { label: 'nodo rojo', color: 'var(--viz-8)', kind: 'dot' },
            { label: 'nodo 2-3-4 (negro con sus hijos rojos)', color: 'var(--viz-3)', kind: 'area' },
            { label: 'tocado en este paso', color: 'var(--viz-1)', kind: 'line' },
            { label: 'desbordado (4 claves)', color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
        {frames.length > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player stepper={stepper} label={(s) => `paso ${s + 1} / ${frames.length}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '5.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <div>
            <strong style={{ color: 'var(--ink)' }}>Rojinegro. </strong>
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
