import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import {
  useWidth,
  useNarrow,
  num,
  pct,
  r2,
  sampleModel,
  makeNode,
  splitNode,
  sweepNode,
  bestSplit,
  growBestFirst,
  treeStats,
  leafAt,
  coord,
  giniImp,
  panelTitle,
  SvgText,
  CLASS_COLOR,
  type ModelKey,
  type TNode,
  type Pt,
} from './lib';
import { TreeDiagram, Partition } from './ui';

/*
  Interactivo 1 de m11-l14: construye el árbol a mano.
  Pregunta: ¿qué hace CART en cada nodo y cuánto se gana con cada corte?
  El lector elige la orientación del corte y hace clic dentro de una hoja: el corte parte esa hoja (y solo esa). Al
  pasar el puntero ve una vista previa del corte con su ganancia de Gini. El árbol se dibuja al lado con n y la Gini
  de cada hoja. «Mostrar la elección de CART» revela, para la hoja seleccionada, la curva de ganancia a lo largo del
  eje elegido (escalonada: solo cambia al cruzar un punto) y el mejor corte de las dos variables.
  Descubre: CART no tiene nada de mágico, es el máximo de esa curva; y en el o exclusivo, la curva de la raíz es casi
  plana (ningún corte aislado ayuda), así que el CART voraz con 4 hojas puede ser peor que tu árbol.
  Datos: modelos explícitos de lib.ts (ETA) con semilla fija; el CART de comparación crece por el mejor primero con el
  mismo número de hojas que el árbol del lector.
*/

type Split = { k: number; f: 0 | 1; t: number };

const N_PTS: Record<ModelKey, number> = { L: 90, xor: 80, diag: 90 };
const SEED: Record<ModelKey, number> = { L: 7, xor: 11, diag: 5 };
const INIT: Record<ModelKey, Split[]> = { L: [{ k: 0, f: 0, t: 0.25 }], xor: [], diag: [] };
const MAX_LEAVES = 12;

function rebuild(pts: Pt[], splits: Split[]): TNode[] {
  const nodes: TNode[] = [makeNode(pts, pts.map((_, i) => i), 0, [0, 1, 0, 1])];
  for (const s of splits) splitNode(nodes, pts, s.k, s.f, s.t);
  return nodes;
}

/** Ganancia de Gini (en el nodo) de cortar la hoja nd por x_f ≤ t; null si deja un hijo vacío. */
function cutGain(nd: TNode, pts: Pt[], f: 0 | 1, t: number) {
  let nl = 0;
  let n1l = 0;
  for (const i of nd.idx)
    if (coord(pts[i], f) <= t) {
      nl++;
      n1l += pts[i].c;
    }
  const nr = nd.n - nl;
  if (nl === 0 || nr === 0) return null;
  return { gain: nd.imp - (nl * giniImp(n1l / nl) + nr * giniImp((nd.n1 - n1l) / nr)) / nd.n, nl, nr };
}

export default function TreeBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [model, setModel] = useState<ModelKey>('L');
  const [splits, setSplits] = useState<Split[]>(INIT.L);
  const [orient, setOrient] = useState<'0' | '1'>('0');
  const [reveal, setReveal] = useState(false);
  const [sel, setSel] = useState(2);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const pts = useMemo(() => sampleModel(model, N_PTS[model], SEED[model]), [model]);
  const nodes = useMemo(() => rebuild(pts, splits), [pts, splits]);
  const f = Number(orient) as 0 | 1;
  const stats = treeStats(nodes);
  const all = useMemo(() => pts.map((_, i) => i), [pts]);
  const cart = useMemo(() => treeStats(growBestFirst(pts, all, stats.leaves)), [pts, all, stats.leaves]);

  const selK = sel < nodes.length && nodes[sel].f === -1 ? sel : 0 < nodes.length && nodes[0].f === -1 ? 0 : -1;
  const hoverK = hover ? leafAt(nodes, hover.x, hover.y) : -1;
  const curK = hoverK >= 0 ? hoverK : selK;
  const cur = curK >= 0 ? nodes[curK] : null;

  // vista previa del corte del lector
  const prevT = hover ? (f === 0 ? hover.x : hover.y) : NaN;
  const prev = cur && hover ? cutGain(cur, pts, f, prevT) : null;

  // elección de CART en la hoja actual
  const sweep = useMemo(() => (cur ? sweepNode(pts, cur.idx, f) : null), [cur, pts, f]);
  const best = useMemo(() => (cur && cur.n >= 2 && cur.n1 > 0 && cur.n1 < cur.n ? bestSplit(pts, cur.idx) : null), [cur, pts]);

  // geometría
  const twoCol = w >= 600;
  const P = r2(twoCol ? Math.min(380, w * 0.55) : Math.min(w, 420));
  const diagW = twoCol ? r2(w - P - 16) : r2(w);
  const curveH = narrow ? 104 : 116;

  const toData = (e: RPointerEvent | RMouseEvent) => {
    const rc = svgRef.current!.getBoundingClientRect();
    const x = (e.clientX - rc.left) / rc.width;
    const y = 1 - (e.clientY - rc.top) / rc.height;
    return { x: Math.min(0.999, Math.max(0.001, x)), y: Math.min(0.999, Math.max(0.001, y)) };
  };

  const commit = (k: number, ff: 0 | 1, t: number) => {
    if (stats.leaves >= MAX_LEAVES) return;
    const nd = nodes[k];
    if (!nd || nd.f !== -1 || !cutGain(nd, pts, ff, t)) return;
    const next = [...splits, { k, f: ff, t }];
    setSplits(next);
    // selecciona el hijo más impuro, que es donde suele interesar seguir
    const nn = rebuild(pts, next);
    const [l, r] = [nn[k].l, nn[k].r];
    setSel(nn[l].imp * nn[l].n >= nn[r].imp * nn[r].n ? l : r);
  };

  const onClick = (e: RMouseEvent<SVGRectElement>) => {
    const p = toData(e);
    const k = leafAt(nodes, p.x, p.y);
    commit(k, f, f === 0 ? p.x : p.y);
  };

  const loadModel = (m: ModelKey) => {
    setModel(m);
    setSplits(INIT[m]);
    setSel(INIT[m].length ? 2 : 0);
    setHover(null);
  };
  const reset = () => {
    loadModel('L');
    setOrient('0');
    setReveal(false);
  };

  // curva de ganancia escalonada a lo largo del eje f dentro de la hoja actual
  const curve = useMemo(() => {
    if (!cur) return null;
    const lo = cur.box[f === 0 ? 0 : 2];
    const hi = cur.box[f === 0 ? 1 : 3];
    const vals = cur.idx.map((i) => ({ v: coord(pts[i], f), c: pts[i].c })).sort((a, b) => a.v - b.v);
    const segs: { a: number; b: number; g: number }[] = [];
    let nl = 0;
    let n1l = 0;
    for (let j = 0; j < vals.length - 1; j++) {
      nl++;
      n1l += vals[j].c;
      if (!(vals[j + 1].v > vals[j].v)) continue;
      const nr = cur.n - nl;
      const g = cur.imp - (nl * giniImp(n1l / nl) + nr * giniImp((cur.n1 - n1l) / nr)) / cur.n;
      segs.push({ a: vals[j].v, b: vals[j + 1].v, g });
    }
    const gmax = Math.max(0.02, ...segs.map((s) => s.g));
    return { lo, hi, vals, segs, gmax };
  }, [cur, pts, f]);

  const N = pts.length;
  const beat = stats.leaves > 1 && stats.gini <= cart.gini + 1e-9;
  const rootFlat = model === 'xor' && splits.length === 0 && reveal && best !== null && best.gain < 0.05;

  const msg = (() => {
    if (rootFlat)
      return (en ? `At the root, the best gain is only ${num(best!.gain, 3)}: with XOR no single split separates the classes. Split in the middle and then each half: with 4 leaves you will beat greedy CART.` : `En la raíz, la mejor ganancia es solo ${num(best!.gain, 3)}: con el o exclusivo ningún corte aislado separa las clases. Corta tú en el centro y después cada mitad: con 4 hojas superarás al CART voraz.`);
    if (stats.leaves === 1) return (en ? 'Choose an orientation and click inside the square to make the first split.' : 'Elige la orientación y haz clic dentro del cuadrado para hacer el primer corte.');
    if (beat) return (en ? `Your ${stats.leaves}-leaf tree matches or improves greedy CART weighted Gini with the same leaves (${num(cart.gini, 3)}). Greediness does not guarantee the optimum.` : `Tu árbol de ${stats.leaves} hojas iguala o mejora la Gini ponderada del CART voraz con las mismas hojas (${num(cart.gini, 3)}). La voracidad no garantiza el óptimo.`);
    return (en ? `Greedy CART with ${stats.leaves} leaves has weighted Gini ${num(cart.gini, 3)}; yours is ${num(stats.gini, 3)}. Enable “Show CART choice” to see where it splits.` : `El CART voraz con ${stats.leaves} hojas deja una Gini ponderada de ${num(cart.gini, 3)}; la tuya es ${num(stats.gini, 3)}. Activa «Mostrar la elección de CART» para ver dónde corta.`);
  })();

  // escalas del panel de la curva
  const cw = twoCol ? diagW : P;
  const cx = (v: number) => (curve ? r2(8 + ((v - curve.lo) / Math.max(1e-9, curve.hi - curve.lo)) * (cw - 16)) : 0);
  const cy = (g: number) => (curve ? r2(curveH - 22 - (Math.max(0, g) / curve.gmax) * (curveH - 40)) : 0);

  const curvePanel = curve && cur && (
      <div style={{ marginTop: 6 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Gini gain when splitting ${curK === selK && hoverK < 0 ? 'the selected leaf' : 'the leaf under the pointer'} by $x_${f + 1} \\le t$` : `Ganancia de Gini al cortar ${curK === selK && hoverK < 0 ? 'la hoja seleccionada' : 'la hoja bajo el puntero'} por $x_${f + 1} \\le t$`} />
        </div>
        <svg viewBox={`0 0 ${cw} ${curveH}`} width={cw} height={curveH} role="img" aria-label={en ? "Gain curve along the axis" : "Curva de ganancia a lo largo del eje"} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={8} x2={r2(cw - 8)} y1={cy(0)} y2={cy(0)} stroke="var(--viz-axis)" strokeWidth={1.2} />
          {/* posiciones de los puntos de la hoja a lo largo del eje, por clase */}
          {curve.vals.map((v, i) => (
            <line key={i} x1={cx(v.v)} x2={cx(v.v)} y1={r2(curveH - 16)} y2={r2(curveH - 6)} stroke={CLASS_COLOR[v.c]} strokeWidth={1.6} />
          ))}
          {reveal ? (
            <>
              {curve.segs.map((s, i) => (
                <line key={`s${i}`} x1={cx(s.a)} x2={cx(s.b)} y1={cy(s.g)} y2={cy(s.g)} stroke="var(--ink-2)" strokeWidth={2} />
              ))}
              {sweep && isFinite(sweep.gain) && (
                <>
                  <circle cx={cx(sweep.t)} cy={cy(sweep.gain)} r={4.5} fill="var(--viz-6)" stroke="var(--viz-surface)" strokeWidth={1.2} />
                  <SvgText x={Math.min(cx(sweep.t) + 7, cw - 70)} y={Math.max(12, cy(sweep.gain) - 6)} size={10.5} color="var(--viz-6)">
                    {`${en ? 'max' : 'máx'} ${sweep.gain.toFixed(3)}`}
                  </SvgText>
                </>
              )}
            </>
          ) : (
            <SvgText x={cw / 2} y={curveH / 2 - 4} anchor="middle" size={11} weight={500} color="var(--ink-3)">
              {en ? 'Enable “Show CART choice” to see the curve' : 'Activa «Mostrar la elección de CART» para ver la curva'}
            </SvgText>
          )}
          {prev && (
            <>
              <line x1={cx(prevT)} x2={cx(prevT)} y1={8} y2={r2(curveH - 18)} stroke="var(--viz-5)" strokeWidth={1.6} strokeDasharray="4 3" />
              {reveal && <circle cx={cx(prevT)} cy={cy(prev.gain)} r={4} fill="var(--viz-5)" />}
            </>
          )}
        </svg>
      </div>
  );

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Click inside a leaf to split it in the selected orientation. Hover to preview gain before splitting." : "Haz clic dentro de una hoja para cortarla con la orientación elegida. Pasa el puntero para ver la ganancia antes de cortar."}
      controls={
        <>
          <Segmented
            label={en ? "Data" : "Datos"}
            value={model}
            onChange={loadModel}
            options={[
              { value: 'L', label: en ? "L-shaped" : "En L" },
              { value: 'xor', label: en ? "Exclusive OR" : "O exclusivo" },
              { value: 'diag', label: 'Diagonal' },
            ]}
          />
          <Segmented
            label={en ? "Split orientation" : "Orientación del corte"}
            value={orient}
            onChange={setOrient}
            options={[
              { value: '0', label: en ? "Vertical (x₁)" : "Vertical (x₁)" },
              { value: '1', label: en ? "Horizontal (x₂)" : "Horizontal (x₂)" },
            ]}
          />
          <Toggle label={en ? "Show CART choice" : "Mostrar la elección de CART"} checked={reveal} onChange={setReveal} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => best && selK >= 0 && commit(selK, best.f, best.t)} disabled={!best || selK < 0 || stats.leaves >= MAX_LEAVES}>
              {en ? 'Let CART split this leaf' : 'Que CART corte esta hoja'}
            </Button>
            <Button onClick={() => setSplits(splits.slice(0, -1))} disabled={!splits.length}>
              {en ? 'Undo' : 'Deshacer'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Leaves in your tree" : "Hojas de tu árbol"} value={`${stats.leaves}${stats.leaves >= MAX_LEAVES ? (en ? ' (maximum)' : ' (máximo)') : ''}`} />
          <Readout label={en ? "Weighted Gini $\\sum_m \\tfrac{n_m}{n} G_m$" : "Gini ponderada $\\sum_m \\tfrac{n_m}{n} G_m$"} value={num(stats.gini, 3)} emphasis />
          <Readout label={en ? "Training error" : "Error de entrenamiento"} value={pct(stats.err, 1)} />
          <Readout label={en ? "Greedy CART with same leaf count" : "CART voraz con las mismas hojas"} value={`${num(cart.gini, 3)} · error ${pct(cart.err, 1)}`} color="var(--ink-2)" />
          {cur && <Readout label={hoverK >= 0 ? (en ? 'Leaf under pointer' : 'Hoja bajo el puntero') : (en ? 'Selected leaf' : 'Hoja seleccionada')} value={`n = ${cur.n} (${cur.n - cur.n1} ${en ? 'and' : 'y'} ${cur.n1}) · G = ${num(cur.imp, 3)}`} />}
          <Readout label={en ? "Your split: gain in leaf" : "Tu corte: ganancia en la hoja"} value={prev ? `${num(prev.gain, 3)}  (${en ? 'overall' : 'en total'} ${num((cur!.n / N) * prev.gain, 3)})` : '−'} color="var(--viz-5)" />
          {reveal && best && cur && <Readout label={en ? "CART in this leaf" : "CART en esta hoja"} value={`x${best.f === 0 ? '₁' : '₂'} ≤ ${num(best.t, 3)} · ${en ? 'gain' : 'ganancia'} ${num(best.gain, 3)}`} color="var(--viz-6)" />}
          <Callout tone={beat || rootFlat ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: twoCol ? `${P}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 16, alignItems: 'start', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Data and partition (shading: majority class of each leaf)' : 'Datos y partición (sombra: clase mayoritaria de cada hoja)'}</div>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${P} ${P}`}
            width={P}
            height={P}
            role="img"
            aria-label={en ? "Partition of the plane by the tree" : "Partición del plano por el árbol"}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation', border: '1px solid var(--viz-grid)', borderRadius: 6 }}
          >
            <Partition nodes={nodes} pts={pts} W={P} H={P} selected={curK} pointR={narrow ? 3.4 : 3.8}>
              {cur && hover && prev && (
                <line
                  x1={f === 0 ? r2(prevT * P) : r2(cur.box[0] * P)}
                  x2={f === 0 ? r2(prevT * P) : r2(cur.box[1] * P)}
                  y1={f === 0 ? r2((1 - cur.box[2]) * P) : r2((1 - prevT) * P)}
                  y2={f === 0 ? r2((1 - cur.box[3]) * P) : r2((1 - prevT) * P)}
                  stroke="var(--viz-5)"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  pointerEvents="none"
                />
              )}
              {reveal && best && cur && (
                <line
                  x1={best.f === 0 ? r2(best.t * P) : r2(cur.box[0] * P)}
                  x2={best.f === 0 ? r2(best.t * P) : r2(cur.box[1] * P)}
                  y1={best.f === 0 ? r2((1 - cur.box[2]) * P) : r2((1 - best.t) * P)}
                  y2={best.f === 0 ? r2((1 - cur.box[3]) * P) : r2((1 - best.t) * P)}
                  stroke="var(--viz-6)"
                  strokeWidth={2.6}
                  strokeOpacity={0.85}
                  pointerEvents="none"
                />
              )}
            </Partition>
            <rect
              x={0}
              y={0}
              width={P}
              height={P}
              fill="transparent"
              style={{ cursor: f === 0 ? 'col-resize' : 'row-resize' }}
              onPointerMove={(e) => {
                const p = toData(e);
                setHover(p);
                setSel(leafAt(nodes, p.x, p.y));
              }}
              onPointerLeave={() => setHover(null)}
              onClick={onClick}
            />
          </svg>
          {!twoCol && curvePanel}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'The tree (click a leaf to select it)' : 'El árbol (toca una hoja para seleccionarla)'}</div>
          <TreeDiagram locale={locale} nodes={nodes} width={diagW} selected={curK} onSelect={(k) => setSel(k)} />
          {twoCol && curvePanel}
          <div style={{ marginTop: 8 }}>
            <Legend
              items={[
                { label: en ? "class 0" : "clase 0", color: CLASS_COLOR[0], kind: 'dot' },
                { label: en ? "class 1" : "clase 1", color: CLASS_COLOR[1], kind: 'dot' },
                { label: en ? "your split (preview)" : "tu corte (vista previa)", color: 'var(--viz-5)', kind: 'dash' },
                { label: en ? "best CART split" : "mejor corte de CART", color: 'var(--viz-6)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
