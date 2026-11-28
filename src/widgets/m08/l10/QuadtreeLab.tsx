import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { barnesHut, buildQuad, exactForce, makePoints, px, quadStats, rangeQuery, type QNode, type Rect } from './lib';

/*
  Interactivo 4 de m08-l10: árbol cuaternario, consultas de rango y Barnes-Hut.
  Pregunta: ¿cómo se generaliza «agregar por bloques» al plano?
  Los puntos se subdividen en cuadrantes hasta que cada hoja tiene como mucho c puntos. En modo rango se arrastra un
  rectángulo: las celdas contenidas aportan su cuenta sin bajar, las disjuntas se podan y solo se examinan puntos en
  las hojas del borde. En modo Barnes-Hut se elige un punto y un umbral θ: las celdas lejanas (lado/distancia < θ)
  se sustituyen por su centro de masas, y se compara la fuerza aproximada con la exacta.
*/

type Mode = 'range' | 'bh';
const PTS = makePoints(180, 7);
const R0: Rect = { x0: 0.12, y0: 0.52, x1: 0.47, y1: 0.86 };
const T0 = 120;

export default function QuadtreeLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('range');
  const [cap, setCap] = useState(4);
  const [rect, setRect] = useState<Rect>(R0);
  const [target, setTarget] = useState(T0);
  const [theta, setTheta] = useState(0.5);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const drag = useRef<null | { kind: 'c0' | 'c1' | 'body'; dx: number; dy: number }>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const root = useMemo(() => buildQuad(PTS, cap), [cap]);
  const stats = useMemo(() => quadStats(root), [root]);
  const leaves = useMemo(() => {
    const out: QNode[] = [];
    const go = (q: QNode) => (q.kids ? q.kids.forEach(go) : out.push(q));
    go(root);
    return out;
  }, [root]);

  const S = px(Math.min(w, narrow ? w : 520));
  const pad = 2;
  const sc = S - 2 * pad;
  const X = (x: number) => px(pad + x * sc);
  const fromClient = (e: { clientX: number; clientY: number }) => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - box.left - pad) / sc)), y: Math.min(1, Math.max(0, (e.clientY - box.top - pad) / sc)) };
  };

  const rq = useMemo(() => (mode === 'range' ? rangeQuery(root, PTS, rect) : null), [mode, root, rect]);
  const bh = useMemo(() => {
    if (mode !== 'bh') return null;
    const out = barnesHut(root, PTS, target, theta);
    const ex = exactForce(PTS, target);
    const err = Math.hypot(out.f[0] - ex[0], out.f[1] - ex[1]) / Math.hypot(ex[0], ex[1]);
    return { ...out, err };
  }, [mode, root, target, theta]);

  const reset = () => {
    setMode('range');
    setCap(4);
    setRect(R0);
    setTarget(T0);
    setTheta(0.5);
  };

  const onDown = (kind: 'c0' | 'c1' | 'body') => (e: React.PointerEvent) => {
    e.stopPropagation();
    const p = fromClient(e);
    drag.current = { kind, dx: p.x - rect.x0, dy: p.y - rect.y0 };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = fromClient(e);
    setRect((r) => {
      if (d.kind === 'c0') return { ...r, x0: Math.min(p.x, r.x1 - 0.03), y0: Math.min(p.y, r.y1 - 0.03) };
      if (d.kind === 'c1') return { ...r, x1: Math.max(p.x, r.x0 + 0.03), y1: Math.max(p.y, r.y0 + 0.03) };
      const ww = r.x1 - r.x0;
      const hh = r.y1 - r.y0;
      const x0 = Math.min(1 - ww, Math.max(0, p.x - d.dx));
      const y0 = Math.min(1 - hh, Math.max(0, p.y - d.dy));
      return { x0, y0, x1: x0 + ww, y1: y0 + hh };
    });
  };
  const onUp = () => {
    drag.current = null;
  };
  const onClickSvg = (e: React.MouseEvent) => {
    if (mode !== 'bh') return;
    const p = fromClient(e);
    let best = 0;
    let bd = Infinity;
    PTS.forEach((q, i) => {
      const dd = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    setTarget(best);
  };

  const hitSet = new Set(rq ? rq.hits : []);
  const scanned = new Set<number>();
  if (rq) rq.cells.forEach((c) => c.use === 'scan' && c.n.idx.forEach((i) => scanned.add(i)));
  const directSet = new Set(bh ? bh.direct : []);
  const tp = PTS[target];
  const hs = narrow ? 11 : 9;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={mode === 'range' ? (en ? 'Drag the rectangle or its corners. Increase or decrease leaf capacity.' : 'Arrastra el rectángulo o sus esquinas. Sube y baja la capacidad de las hojas.') : (en ? 'Click a point to select it and move $\\theta$: magenta cells are replaced by their center of mass.' : 'Haz clic en un punto para elegirlo y mueve $\\theta$: las celdas en magenta se sustituyen por su centro de masas.')}
      controls={
        <>
          <Segmented
            label={en ? "Query" : "Consulta"}
            value={mode}
            options={[
              { value: 'range', label: en ? 'Range' : 'Rango' },
              { value: 'bh', label: 'Barnes-Hut' },
            ]}
            onChange={setMode}
          />
          <Slider label={en ? "Leaf capacity $c$" : "Capacidad de una hoja $c$"} value={cap} min={1} max={12} step={1} onChange={setCap} format={(v) => String(v)} color="var(--viz-1)" />
          {mode === 'bh' && <Slider label={en ? "Threshold $\\theta$" : "Umbral $\\theta$"} value={theta} min={0} max={1.5} step={0.05} onChange={setTheta} format={(v) => v.toFixed(2)} color="var(--viz-5)" />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Nodes / leaves / height" : "Nodos / hojas / altura"} value={`${stats.nodes} / ${stats.leaves} / ${stats.depth}`} />
          {rq && (
            <>
              <Readout label={en ? "Points in rectangle" : "Puntos en el rectángulo"} value={String(rq.count)} color="var(--viz-1)" emphasis />
              <Readout label={en ? "Nodes visited" : "Nodos visitados"} value={String(rq.cells.length)} />
              <Readout label={en ? "Cells counted whole" : "Celdas contadas enteras"} value={String(rq.cells.filter((c) => c.use === 'inside').length)} color="var(--viz-3)" />
              <Readout label={en ? "Points examined" : "Puntos examinados"} value={`${rq.tested} ${en ? 'of' : 'de'} ${PTS.length}`} color="var(--viz-2)" />
            </>
          )}
          {bh && (
            <>
              <Readout label={en ? "Interactions" : "Interacciones"} value={`${bh.used.length + bh.direct.length} ${en ? 'of' : 'de'} ${PTS.length - 1}`} color="var(--viz-5)" emphasis />
              <Readout label={en ? "Aggregated cells / direct points" : "Celdas agregadas / puntos directos"} value={`${bh.used.length} / ${bh.direct.length}`} />
              <Readout label={en ? "Relative force error" : "Error relativo de la fuerza"} value={`${(100 * bh.err).toFixed(bh.err < 0.001 ? 3 : 2)} %`} />
            </>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <svg
          ref={svgRef}
          width={S}
          height={S}
          role="img"
          aria-label={mode === 'range' ? (en ? 'Quadtree with query rectangle' : 'Árbol cuaternario con un rectángulo de consulta') : (en ? 'Quadtree with Barnes–Hut approximation for a point' : 'Árbol cuaternario con la aproximación de Barnes-Hut para un punto')}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: mode === 'bh' ? 'crosshair' : 'default' }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onClick={onClickSvg}
        >
          <rect x={pad} y={pad} width={sc} height={sc} fill="var(--viz-surface)" stroke="var(--ink-3)" strokeWidth={1} />
          {/* celdas resaltadas */}
          {rq &&
            rq.cells.map((c, i) =>
              c.use === 'inside' || c.use === 'scan' ? (
                <rect key={`c${i}`} x={X(c.n.x0)} y={X(c.n.y0)} width={px(c.n.s * sc)} height={px(c.n.s * sc)} fill={c.use === 'inside' ? 'color-mix(in srgb, var(--viz-3) 30%, transparent)' : 'color-mix(in srgb, var(--viz-2) 20%, transparent)'} />
              ) : null,
            )}
          {bh &&
            bh.used.map((c, i) => (
              <rect key={`u${i}`} x={X(c.x0)} y={X(c.y0)} width={px(c.s * sc)} height={px(c.s * sc)} fill="color-mix(in srgb, var(--viz-5) 14%, transparent)" stroke="var(--viz-5)" strokeWidth={1.2} />
            ))}
          {/* hojas */}
          {leaves.map((q, i) => (
            <rect key={`l${i}`} x={X(q.x0)} y={X(q.y0)} width={px(q.s * sc)} height={px(q.s * sc)} fill="none" stroke="var(--ink-3)" strokeWidth={0.7} opacity={0.55} />
          ))}
          {/* Barnes-Hut: centros de masas usados */}
          {bh &&
            bh.used.map((c, i) => (
              <g key={`cm${i}`}>
                <line x1={X(tp.x)} y1={X(tp.y)} x2={X(c.cx)} y2={X(c.cy)} stroke="var(--viz-5)" strokeWidth={1} opacity={0.5} />
                <circle cx={X(c.cx)} cy={X(c.cy)} r={px(2.5 + 1.1 * Math.sqrt(c.count))} fill="var(--viz-5)" opacity={0.85} />
              </g>
            ))}
          {/* puntos */}
          {PTS.map((p, i) => {
            let fill = 'var(--ink-3)';
            let r = 2.4;
            let stroke: string | undefined;
            if (rq && hitSet.has(i)) {
              fill = 'var(--viz-1)';
              r = 3;
            } else if (rq && scanned.has(i)) {
              fill = 'var(--viz-surface)';
              stroke = 'var(--viz-2)';
              r = 3;
            }
            if (bh && directSet.has(i)) {
              fill = 'var(--viz-1)';
              r = 3;
            }
            return <circle key={`p${i}`} cx={X(p.x)} cy={X(p.y)} r={r} fill={fill} stroke={stroke} strokeWidth={stroke ? 1.3 : 0} />;
          })}
          {bh && (
            <g>
              <circle cx={X(tp.x)} cy={X(tp.y)} r={9} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
              <circle cx={X(tp.x)} cy={X(tp.y)} r={4} fill="var(--viz-8)" />
            </g>
          )}
          {/* rectángulo de consulta */}
          {mode === 'range' && (
            <g>
              <rect
                x={X(rect.x0)}
                y={X(rect.y0)}
                width={px((rect.x1 - rect.x0) * sc)}
                height={px((rect.y1 - rect.y0) * sc)}
                fill="color-mix(in srgb, var(--viz-1) 6%, transparent)"
                stroke="var(--viz-1)"
                strokeWidth={2}
                style={{ cursor: 'move' }}
                onPointerDown={onDown('body')}
              />
              {(['c0', 'c1'] as const).map((k) => {
                const cx = X(k === 'c0' ? rect.x0 : rect.x1);
                const cy = X(k === 'c0' ? rect.y0 : rect.y1);
                return <rect key={k} x={px(cx - hs / 2)} y={px(cy - hs / 2)} width={hs} height={hs} rx={2} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} style={{ cursor: 'nwse-resize' }} onPointerDown={onDown(k)} />;
              })}
            </g>
          )}
        </svg>
        <div style={{ alignSelf: 'stretch', marginTop: '0.4rem' }}>
          <Legend
            items={
              mode === 'range'
                ? [
                    { label: en ? 'contained cell: add its count' : 'celda contenida: suma su cuenta', color: 'var(--viz-3)', kind: 'area' },
                    { label: en ? 'boundary leaf: examine its points' : 'hoja del borde: se examinan sus puntos', color: 'var(--viz-2)', kind: 'area' },
                    { label: en ? 'point inside' : 'punto dentro', color: 'var(--viz-1)', kind: 'dot' },
                  ]
                : [
                    { label: en ? 'cell aggregated at its center of mass' : 'celda agregada en su centro de masas', color: 'var(--viz-5)', kind: 'area' },
                    { label: en ? 'direct interaction' : 'interacción directa', color: 'var(--viz-1)', kind: 'dot' },
                    { label: en ? 'selected point' : 'punto elegido', color: 'var(--viz-8)', kind: 'dot' },
                  ]
            }
          />
          <div style={{ marginTop: '0.35rem', font: '0.84rem/1.45 var(--font-sans)', color: 'var(--ink-2)', minHeight: '2.8em' }} aria-live="polite">
            <RichText
              text={
                rq
                  ? (en ? `The count uses ${rq.cells.filter((c) => c.use === 'inside').length} whole cells and ${rq.tested} individual points in boundary leaves: the work grows with the rectangle’s perimeter, not its area.` : `La cuenta sale de ${rq.cells.filter((c) => c.use === 'inside').length} celdas enteras y de ${rq.tested} puntos sueltos en las hojas del borde: el trabajo crece con el perímetro del rectángulo, no con su área.`)
                  : bh
                    ? (en ? `With $\\theta = ${theta.toFixed(2)}$ the force on the red point uses ${bh.used.length + bh.direct.length} terms instead of ${PTS.length - 1}${theta === 0 ? ': with $\\theta = 0$ nothing is aggregated and the calculation is exact.' : '.'}` : `Con $\\theta = ${theta.toFixed(2)}$ la fuerza sobre el punto rojo usa ${bh.used.length + bh.direct.length} términos en lugar de ${PTS.length - 1}${theta === 0 ? ': con $\\theta = 0$ no se agrega nada y el cálculo es exacto.' : '.'}`)
                    : ''
              }
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
