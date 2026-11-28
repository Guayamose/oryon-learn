import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, clamp, scaleOf, linearTicks, fitScales, scatterHeight, panelTitle, TXT, colorOfLabel, NEUTRAL, p2 } from './lib';
import { SvgText, PointMarks } from './parts';
import { distMatrix, sortRows, optics, extractDbscan, dbscan, bySize, samePartition } from './core';
import { threeDensities } from './data';

/*
  Interactivo 4 de m12-l05: el gráfico de alcanzabilidad de OPTICS.
  Pregunta: ¿cómo resume un único orden de los puntos la estructura de densidad para todos los eps a la vez, y por qué cortarlo con una
  horizontal reproduce DBSCAN?
  Modelo explícito: tres nubes gaussianas de densidades muy distintas (sigma 0.2, 0.5 y 0.3) y 14 puntos de ruido uniforme (data.ts).
  OPTICS con eps_max = infinito (core.ts): la alcanzabilidad de q desde p es max(c_k(p), d(p, q)) y se visita siempre el punto no
  visitado de menor alcanzabilidad. El corte con eps' es la extracción de scikit-learn (cluster_optics_dbscan). La lectura de abajo
  compara, en vivo, esa extracción con DBSCAN(eps', minPts) ejecutado de forma independiente sobre los puntos núcleo.
*/

const DS = threeDensities();
const N = DS.pts.length;
const D = distMatrix(DS.pts);
const S = sortRows(D, N);

export default function ReachabilityPlot({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [minPts, setMinPts] = useState(5);
  const [eps, setEps] = useState(0.3);
  const [t, setT] = useState(N);
  const [path, setPath] = useState(true);
  const drag = useRef(false);

  const o = useMemo(() => optics(D, N, S, minPts), [minPts]);
  const raw = useMemo(() => extractDbscan(o, N, eps), [o, eps]);
  const sized = useMemo(() => bySize(raw), [raw]);
  const db = useMemo(() => dbscan(D, N, eps, minPts), [eps, minPts]);
  const isCore = db.kind.map((k) => k === 'core');
  const same = samePartition(raw, db.labels, isCore);
  const nNoise = raw.filter((l) => l < 0).length;

  const finite = o.reach.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const cap = Math.max(0.5, finite[Math.floor(0.97 * (finite.length - 1))] * 1.15);

  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor(((Math.max(240, w) - gap) * 2) / 5);
  const Wq = narrow ? Math.max(240, w) : Math.max(220, Math.max(240, w) - gap - Wp);
  const Hp = scatterHeight(DS.pts, Wp, 14, 200, narrow ? 260 : 330);
  const { sx, sy } = useMemo(() => fitScales(DS.pts, Wp, Hp, 14), [Wp, Hp]);
  const Hq = narrow ? 240 : Math.max(250, Math.min(Hp, 330));
  const mg = { l: 36, r: 8, t: 14, b: 30 };
  const bx = scaleOf(0, N, mg.l, Wq - mg.r);
  const by = scaleOf(0, cap, Hq - mg.b, mg.t);
  const bw = Math.max(1, (Wq - mg.l - mg.r) / N - 0.4);

  const emitted = new Array<boolean>(N).fill(false);
  for (let i = 0; i < t; i++) emitted[o.order[i]] = true;
  const faded = emitted.map((e) => !e);
  const cur = o.order[Math.max(0, t - 1)];
  const pathD = o.order
    .slice(0, t)
    .map((p, i) => `${i ? 'L' : 'M'}${sx(DS.pts[p][0])},${sy(DS.pts[p][1])}`)
    .join('');

  const setFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const py = ((e.clientY - r.top) * Wq) / r.width;
    setEps(Math.round(clamp(((Hq - mg.b - py) / (Hq - mg.b - mg.t)) * cap, 0.02, 1.5) * 100) / 100);
  };

  return (
    <Widget
      onReset={() => {
        setMinPts(5);
        setEps(0.3);
        setT(N);
        setPath(true);
      }}
      hint={en ? "Adjust “visited points” to follow the OPTICS order: a valley is a dense region traversed at once, and each jump moves to another. Drag the ε′ line to cut the plot." : "Desliza «puntos visitados» para seguir el orden de OPTICS: un valle es una zona densa que se recorre de una vez, y cada salto es el paso a otra. Arrastra la línea ε′ para cortar el gráfico."}
      controls={
        <>
          <Slider label="$\text{minPts}$" value={minPts} min={2} max={15} step={1} onChange={setMinPts} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "Cut $\\varepsilon'$" : "Corte $\\varepsilon'$"} value={eps} min={0.02} max={1.5} step={0.01} onChange={setEps} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Slider label={en ? "Visited points" : "Puntos visitados"} value={t} min={1} max={N} step={1} onChange={setT} format={(v) => `${v} ${en ? "of" : "de"} ${N}`} />
          <Toggle label={en ? "Draw traversal" : "Dibujar el recorrido"} checked={path} onChange={setPath} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Clusters at cut $\\varepsilon'$" : "Clusters con el corte $\\varepsilon'$"} value={String(sized.sizes.length)} emphasis />
          <Readout label={en ? "Noise" : "Ruido"} value={`${nNoise} ${en ? "points" : "puntos"}`} />
          <Readout label={en ? "Core points: same partition as DBSCAN($\\varepsilon'$, minPts)" : "Núcleos: misma partición que DBSCAN($\\varepsilon'$, minPts)"} value={same ? (en ? "yes" : 'sí') : 'NO'} color={same ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label={en ? "Current point: reachability · core distance" : "Punto actual: alcanzabilidad · distancia núcleo"} value={`${Number.isFinite(o.reach[Math.max(0, t - 1)]) ? num(o.reach[Math.max(0, t - 1)], 2) : '∞'} · ${num(o.core[cur], 2)}`} />
          <Callout tone="info">
            <RichText text={en ? "A deep narrow valley is a dense cluster; a wider higher one is diffuse. Each ε′ gives a different DBSCAN: at a low cut only the deepest valleys appear, then diffuse clusters emerge, and at a higher cut all merge." : "Un valle profundo y estrecho es un cluster denso; uno ancho y más alto, un cluster difuso. Cada ε′ es un DBSCAN distinto: con un corte bajo solo emergen los valles más profundos, al subirlo aparecen los difusos y, más arriba, todo se funde en uno."} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 2fr) minmax(0, 3fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Points and the order OPTICS visits them" : "Los puntos y el orden en que OPTICS los visita"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Points colored by extracted cluster and OPTICS traversal" : "Puntos coloreados por el cluster extraído y recorrido de OPTICS"} style={{ display: 'block', maxWidth: '100%' }}>
            {path && t > 1 && <path d={pathD} fill="none" stroke="var(--ink-3)" strokeWidth={1} opacity={0.45} />}
            <PointMarks pts={DS.pts} sx={sx} sy={sy} labels={sized.labels} faded={faded} colors={colorOfLabel} />
            <circle cx={sx(DS.pts[cur][0])} cy={sy(DS.pts[cur][1])} r={7} fill="none" stroke="var(--ink)" strokeWidth={1.8} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Reachability plot: one valley per cluster" : "Gráfico de alcanzabilidad: un valle por cluster"} />
          </div>
          <svg
            viewBox={`0 0 ${Wq} ${Hq}`}
            width={Wq}
            height={Hq}
            role="img"
            aria-label={en ? "Reachability plot with draggable horizontal cut" : "Gráfico de alcanzabilidad con un corte horizontal arrastrable"}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'ns-resize' }}
            onPointerDown={(e) => {
              drag.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              setFromPointer(e);
            }}
            onPointerMove={(e) => drag.current && setFromPointer(e)}
            onPointerUp={() => (drag.current = false)}
            onPointerCancel={() => (drag.current = false)}
          >
            <g aria-hidden="true">
              {linearTicks(0, cap, 5).map((tk) => (
                <g key={tk.v}>
                  <line x1={mg.l} x2={Wq - mg.r} y1={by(tk.v)} y2={by(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={by(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={Wq - mg.r} y1={Hq - mg.b} y2={Hq - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <text x={(mg.l + Wq - mg.r) / 2} y={Hq - 6} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
                puntos en el orden de OPTICS
              </text>
            </g>
            {o.order.map((p, i) => {
              const r = o.reach[i];
              const clipped = !Number.isFinite(r) || r > cap;
              const top = by(clipped ? cap : r);
              return (
                <g key={i} opacity={i < t ? 1 : 0.22}>
                  <rect x={p2(bx(i) + 0.2)} y={top} width={p2(bw)} height={p2(Hq - mg.b - top)} fill={colorOfLabel(sized.labels[p])} />
                  {clipped && <rect x={p2(bx(i) + 0.2)} y={mg.t - 2} width={p2(bw)} height={3} fill="var(--ink)" />}
                </g>
              );
            })}
            <line x1={mg.l} x2={Wq - mg.r} y1={by(eps)} y2={by(eps)} stroke="var(--viz-5)" strokeWidth={2.2} />
            <circle cx={Wq - mg.r - 6} cy={by(eps)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <SvgText x={mg.l + 6} y={by(eps) - 6} color="var(--viz-5)">
              {`ε′ = ${num(eps, 2)}`}
            </SvgText>
            <line x1={bx(Math.max(0, t - 1)) + bw / 2} x2={bx(Math.max(0, t - 1)) + bw / 2} y1={mg.t} y2={Hq - mg.b} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="3 3" />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "cluster extracted at cut ε′ (color)" : 'cluster extraído con el corte ε′ (color)'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? "noise" : 'ruido'), color: NEUTRAL, kind: 'area' },
          { label: (en ? "cut ε′ (drag)" : 'corte ε′ (arrastra)'), color: 'var(--viz-5)', kind: 'line' },
          { label: (en ? "clipped bar: reachability above axis or infinite" : 'barra recortada: alcanzabilidad mayor que el eje o infinita'), color: 'var(--ink)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
