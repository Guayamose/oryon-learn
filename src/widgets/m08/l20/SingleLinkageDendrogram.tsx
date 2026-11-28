import { useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, useWidth, VIZ } from '@/widgets/kit';
import { slPoints, euclideanMst, dendrogram, clustersAt, SL_LABEL, px, num, type SLKind, type DendroNode } from './lib';

/*
  Interactivo 3 de m08-l20: del árbol generador mínimo al dendrograma de enlace simple.
  Un umbral h corta las aristas del árbol mínimo euclídeo más largas que h; las componentes que quedan son los clusters
  de enlace simple. El dendrograma es el árbol de fusiones de Kruskal sobre esas aristas, y su altura de corte es h.
*/

// sin --viz-2 (umbral) ni --viz-8 (aristas cortadas), para que ningún cluster se confunda con ellos
const PAL = [1, 3, 7, 4, 5, 6];
const clusterColor = (label: number) => VIZ(PAL[label % PAL.length]);
const SCALE = 100; // distancia del cuadrado unidad -> unidades de lectura

function firstLeaf(nd: DendroNode): number {
  return nd.leaf ? nd.id : firstLeaf(nd.left!);
}

export default function SingleLinkageDendrogram({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [kind, setKind] = useState<SLKind>('tres');
  const [seed, setSeed] = useState(1);
  const [hOverride, setH] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const dRef = useRef<SVGSVGElement | null>(null);
  const wide = W >= 600;

  const pts = useMemo(() => slPoints(kind, seed), [kind, seed]);
  const n = pts.length;
  const mst = useMemo(() => euclideanMst(pts), [pts]);
  const heights = mst.map((e) => e.w * SCALE);
  const maxH = heights[heights.length - 1];
  const dg = useMemo(() => dendrogram(n, mst), [n, mst]);

  // mayor salto entre alturas de fusión consecutivas: sugiere el número de clusters
  // (solo entre las últimas 10 fusiones: a pocos clusters es donde un salto grande tiene sentido)
  const gaps = heights.slice(1).map((v, i) => ({ i: i + 1, gap: v - heights[i], mid: (v + heights[i]) / 2 })).filter((g) => n - g.i <= 10);
  const bestGap = gaps.reduce((a, b) => (b.gap > a.gap ? b : a), gaps[0]);
  const bestH = bestGap.mid;
  // redondeado a décimas: servidor y navegador deben producir el mismo HTML (el deslizador escribe su porcentaje)
  const hUnits = Math.round((hOverride ?? bestH) * 10) / 10;
  const hMax = Math.round(maxH * 1.03 * 10) / 10;
  const h = hUnits / SCALE;
  const { label, sizes } = clustersAt(n, mst, h);
  const k = sizes.length;

  const reset = () => {
    setKind('tres');
    setSeed(1);
    setH(null);
  };
  const changeKind = (nk: SLKind) => {
    setKind(nk);
    setH(null);
  };

  // ---------- geometría ----------
  const gapPx = 14;
  const pw = wide ? Math.floor((W - gapPx) * 0.46) : W;
  const dw = wide ? W - gapPx - pw : W;
  const ph = wide ? Math.round(pw * 0.92) : Math.round(W * 0.78);
  const dh = wide ? ph : Math.round(Math.min(300, W * 0.8));

  // dendrograma
  const dx0 = 34;
  const dx1 = dw - 10;
  const dTop = 14;
  const dBot = dh - 14;
  const leafX = (pos: number) => px(dx0 + ((pos + 0.5) / n) * (dx1 - dx0));
  const Yh = (hh: number) => px(dBot - (hh / (maxH * 1.06)) * (dBot - dTop));
  const paths: { d: string; color: string; below: boolean }[] = [];
  const walk = (nd: DendroNode) => {
    if (nd.leaf) return;
    walk(nd.left!);
    walk(nd.right!);
    const y = Yh(nd.height * SCALE);
    const l = nd.left!;
    const r = nd.right!;
    const d = `M ${leafX(l.pos)} ${Yh(l.height * SCALE)} V ${y} H ${leafX(r.pos)} V ${Yh(r.height * SCALE)}`;
    const below = nd.height * SCALE <= hUnits;
    paths.push({ d, color: below ? clusterColor(label[firstLeaf(nd)]) : 'var(--ink-3)', below });
  };
  walk(dg.root);
  const setFromPointer = (e: { clientY: number }) => {
    const r = dRef.current!.getBoundingClientRect();
    const y = (e.clientY - r.top) * (dh / r.height);
    const v = ((dBot - y) / (dBot - dTop)) * (maxH * 1.06);
    setH(Math.min(maxH * 1.03, Math.max(0, v)));
  };

  // dispersión
  const sp = 12;
  const SX = (x: number) => px(sp + x * (pw - 2 * sp));
  const SY = (y: number) => px(sp + y * (ph - 2 * sp));

  const sizeText = sizes.length <= 6 ? sizes.join(' + ') : `${sizes.slice(0, 5).join(' + ')} + …`;
  const tickStep = maxH > 30 ? 10 : 5;
  const ticks = Array.from({ length: Math.floor(maxH / tickStep) + 1 }, (_, i) => i * tickStep);

  let explain: string;
  if (en) {
    explain = `With h = ${num(hUnits)}, ${k} clusters remain: ${sizeText}. ${k - 1 === 1 ? 'One tree edge is cut' : `${k - 1} tree edges are cut`}.`;
    if (kind === 'puente') explain += k === 1 ? ` Everything merges at height ${num(maxH)}, even though the two group centers are 60 apart: the row of points, with gaps of about 6 units, chains them together.` : k === 2 ? (Math.min(...sizes) === 1 ? ' With two clusters, the cut isolates a single point: the longest tree edge is not between groups because the bridge leaves no large gap.' : ' With two clusters, the cut falls on the longest tree edge, another chain link rather than a clear gap between groups.') : ' While h is below the bridge gaps (about 6 units), its points remain separate; raising h attaches them to one group or the other and the bridge eventually joins both well below 60, the distance between their centers.';
    else if (kind === 'lunas') explain += ' Single linkage follows the elongated shape of each moon; a center-based method could not.';
  } else {
  explain = `Con h = ${num(hUnits)} quedan ${k} clusters: ${sizeText}. Se ${k - 1 === 1 ? 'ha cortado 1 arista' : `han cortado ${k - 1} aristas`} del árbol.`;
  if (kind === 'puente')
    explain +=
      k === 1
        ? ` Todo se ha fundido a la altura ${num(maxH)}, aunque los centros de los dos grupos están a 60: la fila de puntos, con saltos de unas 6 unidades, los encadena.`
        : k === 2
          ? Math.min(...sizes) === 1
            ? ' Con dos clusters, el corte aísla un punto suelto: la arista más larga del árbol no está entre los grupos, porque el puente no deja ningún hueco grande.'
            : ' Con dos clusters, el corte cae en la arista más larga del árbol, que es un salto más de la cadena y no un hueco claro entre los grupos.'
          : ' Mientras h sea menor que los saltos del puente (unas 6 unidades), sus puntos quedan sueltos; al subir h se pegan a un grupo u otro y el puente acaba uniendo los dos grupos muy por debajo de 60, la distancia entre sus centros.';
  else if (kind === 'lunas') explain += ' El enlace simple sigue la forma alargada de cada luna; un método de centros no podría.';


  }

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en?"Move the threshold with the slider or by dragging on the dendrogram. “Best cut” finds the largest gap between consecutive merges. Choose “Bridge between groups” to see chaining.":"Mueve el umbral con el deslizador o arrastrando sobre el dendrograma. «Mejor corte» busca el mayor salto entre dos fusiones consecutivas. Cambia a «Puente entre grupos» para ver el efecto cadena."}
      controls={
        <>
          <Segmented<SLKind>
            label={en?"Data":"Datos"}
            value={kind}
            onChange={changeKind}
            options={(['tres', 'lunas', 'puente'] as SLKind[]).map((v) => ({ value: v, label: en ? ({tres:"Three groups",lunas:"Two moons",puente:"Bridge between groups"} as Record<SLKind,string>)[v] : SL_LABEL[v] }))}
          />
          <Slider label={en?"Threshold $h$":"Umbral $h$"} value={Math.min(hUnits, hMax)} min={0} max={hMax} step={0.1} onChange={(v) => setH(v)} format={(v) => num(v)} color={VIZ(2)} />
          <Button onClick={() => setH(bestH)}>{en?"Best cut":"Mejor corte"}</Button>
          <Button onClick={() => { setSeed((s) => s + 1); setH(null); }}>{en?"Another sample":"Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Clusters" value={String(k)} emphasis color={VIZ(1)} />
          <Readout label={en?"Sizes":"Tamaños"} value={sizeText} />
          <Readout label={en?"Cut edges":"Aristas cortadas"} value={String(k - 1)} color={VIZ(8)} />
          <Readout label={en?"Largest gap between merges":"Mayor salto entre fusiones"} value={en ? `${num(bestGap.gap)} (at ${n - bestGap.i} clusters)` : `${num(bestGap.gap)} (a ${n - bestGap.i} clusters)`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? `${pw}px ${dw}px` : 'minmax(0, 1fr)', gap: `0.8rem ${gapPx}px` }}>
          <svg width={pw} height={ph} role="img" aria-label={en?"Points in the plane and their minimum spanning tree":"Puntos en el plano con su árbol generador mínimo"} style={{ display: 'block', maxWidth: '100%', background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--viz-grid)' }}>
            {mst.map((e, i) => {
              const kept = e.w * SCALE <= hUnits;
              return (
                <line
                  key={i}
                  x1={SX(pts[e.u].x)}
                  y1={SY(pts[e.u].y)}
                  x2={SX(pts[e.v].x)}
                  y2={SY(pts[e.v].y)}
                  stroke={kept ? clusterColor(label[e.u]) : VIZ(8)}
                  strokeWidth={kept ? 2.6 : 1.8}
                  strokeDasharray={kept ? undefined : '4 4'}
                  strokeLinecap="round"
                  opacity={kept ? 1 : 0.85}
                />
              );
            })}
            {pts.map((p, i) => (
              <circle key={i} cx={SX(p.x)} cy={SY(p.y)} r={4.6} fill={sizes[label[i]] === 1 ? 'var(--surface-3)' : clusterColor(label[i])} stroke={sizes[label[i]] === 1 ? 'var(--ink-3)' : 'var(--viz-surface)'} strokeWidth={1.4} />
            ))}
          </svg>
          <svg
            ref={dRef}
            width={dw}
            height={dh}
            role="img"
            aria-label={en?"Single-linkage dendrogram with cut threshold":"Dendrograma de enlace simple con el umbral de corte"}
            style={{ display: 'block', maxWidth: '100%', background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--viz-grid)', cursor: 'ns-resize', touchAction: 'none' }}
            onPointerDown={(e) => {
              dRef.current?.setPointerCapture(e.pointerId);
              setDrag(true);
              setFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (drag) setFromPointer(e);
            }}
            onPointerUp={() => setDrag(false)}
            onPointerCancel={() => setDrag(false)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={dx0 - 4} x2={dx1} y1={Yh(t)} y2={Yh(t)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={dx0 - 8} y={Yh(t)} textAnchor="end" dominantBaseline="central" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                  {t}
                </text>
              </g>
            ))}
            {paths.map((p, i) => (
              <path key={i} d={p.d} fill="none" stroke={p.color} strokeWidth={p.below ? 2 : 1.5} strokeLinejoin="round" opacity={p.below ? 1 : 0.8} />
            ))}
            <line x1={dx0 - 4} x2={dx1} y1={Yh(hUnits)} y2={Yh(hUnits)} stroke={VIZ(2)} strokeWidth={2} strokeDasharray="6 4" />
            <g style={{ pointerEvents: 'none' }}>
              <rect x={dx1 - 56} y={Yh(hUnits) - 20} width={56} height={17} rx={5} fill="var(--viz-surface)" stroke={VIZ(2)} strokeWidth={1.2} />
              <text x={dx1 - 28} y={Yh(hUnits) - 11.5} textAnchor="middle" dominantBaseline="central" style={{ font: '700 10.5px var(--font-sans)', fill: 'var(--ink)' }}>
                {`h = ${num(hUnits)}`}
              </text>
            </g>
            <text x={dx0 - 8} y={dTop - 3} textAnchor="end" style={{ font: '500 9.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
              {en ? "height" : "altura"}
            </text>
          </svg>
        </div>
        <Legend
          items={[
            { label: (en?"cluster (color) below the cut":"cluster (color) por debajo del corte"), color: VIZ(1), kind: 'line' },
            { label: (en?"cut tree edge":"arista del árbol cortada"), color: VIZ(8), kind: 'dash' },
            { label: (en?"threshold $h$":"umbral $h$"), color: VIZ(2), kind: 'dash' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '3.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          {explain}
        </div>
      </div>
    </Widget>
  );
}
