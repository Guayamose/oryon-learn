import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, clamp, scaleOf, linearTicks, fitScales, scatterHeight, panelTitle, TXT, colorOfLabel, CLUSTER_COLORS, NEUTRAL } from './lib';
import { SvgText, PointMarks } from './parts';
import { distMatrix, sortRows, coreDist, dbscan, bySize, kneeIndex } from './core';
import { threeEqual, variableDensity, type Dataset } from './data';

/*
  Interactivo 2 de m12-l05: el codo del gráfico de k-distancias.
  Pregunta: ¿qué eps sugiere el gráfico de k-distancias ordenadas y por qué, con densidades variables, no hay un solo codo?
  Modelo explícito: «Tres nubes iguales» (sigma 0.35, 45 puntos cada una, 15 puntos de ruido uniforme) y «Densidades distintas»
  (grupo denso sigma 0.2 pegado al borde de uno difuso sigma 0.75, más ruido), de data.ts. La k-distancia de un punto es la
  distancia a su k-ésimo vecino contando al propio punto como el primero (la misma que usa minPts = k en DBSCAN: p es núcleo si y
  solo si su k-distancia es <= eps). El codo es el punto de la curva ordenada más alejado de la cuerda (core.ts, kneeIndex).
  Al activar «colorear por grupo» se ve de qué grupo generador es cada punto de la curva.
*/

type Key = 'tres' | 'dens';
const SETS: Record<Key, { ds: Dataset; D: Float64Array; S: Float64Array; n: number }> = (() => {
  const mk = (ds: Dataset) => {
    const D = distMatrix(ds.pts);
    const n = ds.pts.length;
    return { ds, D, S: sortRows(D, n), n };
  };
  return { tres: mk(threeEqual()), dens: mk(variableDensity()) };
})();

const kneeEps = (key: Key, k: number) => {
  const { S, n } = SETS[key];
  const y = Array.from(coreDist(S, n, k)).sort((a, b) => a - b);
  return y[kneeIndex(y)];
};

export default function KDistanceKnee({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const groupName = (name: string) => en ? name.replace('nube', 'cloud').replace('grupo denso', 'dense group').replace('grupo difuso', 'diffuse group') : name;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [key, setKey] = useState<Key>('tres');
  const [k, setK] = useState(5);
  const [eps, setEps] = useState(() => Math.round(kneeEps('tres', 5) * 100) / 100);
  const [byGroup, setByGroup] = useState(false);
  const drag = useRef(false);
  const { ds, D, S, n } = SETS[key];

  const kd = useMemo(() => coreDist(S, n, k), [S, n, k]);
  const order = useMemo(() => Array.from({ length: n }, (_, i) => i).sort((a, b) => kd[a] - kd[b]), [kd, n]);
  const ys = useMemo(() => order.map((i) => kd[i]), [order, kd]);
  const knee = kneeIndex(ys);
  const ymax = ys[n - 1] * 1.06;
  const res = useMemo(() => dbscan(D, n, eps, k), [D, n, eps, k]);
  const sized = useMemo(() => bySize(res.labels), [res]);
  const nNoise = res.kind.filter((x) => x === 'noise').length;

  const groupStats = ds.names.map((name, g) => {
    const idx = ds.group.map((gg, i) => (gg === g ? i : -1)).filter((i) => i >= 0);
    const v = idx.map((i) => kd[i]).sort((a, b) => a - b);
    return { name, g, median: v[Math.floor(v.length / 2)], noise: idx.filter((i) => res.labels[i] < 0).length / idx.length };
  });
  const noiseIdx = ds.group.map((gg, i) => (gg < 0 ? i : -1)).filter((i) => i >= 0);
  const noiseMed = noiseIdx.map((i) => kd[i]).sort((a, b) => a - b)[Math.floor(noiseIdx.length / 2)];

  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor(((Math.max(240, w) - gap) * 5) / 11);
  const Wq = narrow ? Math.max(240, w) : Math.max(200, Math.max(240, w) - gap - Wp);
  const Hp = scatterHeight(ds.pts, Wp, 14, 200, narrow ? 260 : 330);
  const { sx, sy } = useMemo(() => fitScales(ds.pts, Wp, Hp, 14), [ds, Wp, Hp]);

  const Hq = narrow ? 240 : Math.max(240, Math.min(Hp, 330));
  const mg = { l: 38, r: 12, t: 14, b: 30 };
  const bx = scaleOf(0, n - 1, mg.l, Wq - mg.r);
  const by = scaleOf(0, ymax, Hq - mg.b, mg.t);

  const setFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const py = ((e.clientY - r.top) * Wq) / r.width;
    const v = ((Hq - mg.b - py) / (Hq - mg.b - mg.t)) * ymax;
    setEps(Math.round(clamp(v, 0.02, ymax) * 100) / 100);
  };

  const changeKey = (v: Key) => {
    setKey(v);
    setEps(Math.round(kneeEps(v, k) * 100) / 100);
  };
  const reset = () => {
    setKey('tres');
    setK(5);
    setEps(Math.round(kneeEps('tres', 5) * 100) / 100);
    setByGroup(false);
  };

  const groupCol = (g: number) => (g < 0 ? NEUTRAL : CLUSTER_COLORS[g % CLUSTER_COLORS.length]);
  const ptCol = (i: number) => (byGroup ? groupCol(ds.group[i]) : 'var(--viz-1)');

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the horizontal line (or use the ε slider) to see how clustering changes. Enable “color by group” to see the generating group of each curve segment." : "Arrastra la línea horizontal (o usa el deslizador de ε) y mira cómo cambia el clustering. Activa «colorear por grupo» para ver a qué grupo pertenece cada tramo de la curva."}
      controls={
        <>
          <Segmented<Key>
            label={en ? "Data" : "Datos"}
            value={key}
            onChange={changeKey}
            options={[
              { value: 'tres', label: (en ? "Three equal clouds" : 'Tres nubes iguales') },
              { value: 'dens', label: (en ? "Different densities" : 'Densidades distintas') },
            ]}
          />
          <Slider label="$k = \text{minPts}$" value={k} min={2} max={12} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "Radius $\\varepsilon$" : "Radio $\\varepsilon$"} value={eps} min={0.02} max={Math.round(ymax * 100) / 100} step={0.01} onChange={setEps} format={(v) => num(v, 2)} color="var(--viz-5)" />
          <Toggle label={en ? "Color curve by group" : "Colorear la curva por grupo"} checked={byGroup} onChange={setByGroup} />
          <Button onClick={() => setEps(Math.round(ys[knee] * 100) / 100)}>{en ? "Go to knee" : "Ir al codo"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Plot knee (suggested ε)" : "Codo del gráfico (ε sugerido)"} value={num(ys[knee], 2)} emphasis />
          <Readout label={en ? "Clusters / noise" : "Clusters / ruido"} value={`${res.count} / ${nNoise} ${en ? "points" : "puntos"}`} />
          {groupStats.map((s) => (
            <Readout key={s.g} label={`${groupName(s.name)}: ${en ? "median" : "mediana de la"} ${k}-dist. · ${en ? "noise" : "ruido"}`} value={`${num(s.median, 2)} · ${num(100 * s.noise, 0)} %`} color={groupCol(s.g)} />
          ))}
          <Readout label={`${en ? "Uniform noise: median" : "Ruido uniforme: mediana de la"} ${k}-dist.`} value={num(noiseMed, 2)} color={NEUTRAL} />
          <Callout tone="info">
            <RichText text={(en ? `A point’s $k$-distance is the smallest $\\varepsilon$ at which it would be core. A point with $k$-distance above the line is noise or border.` : `La $k$-distancia de un punto es el menor $\\varepsilon$ con el que sería núcleo. Un punto con $k$-distancia por encima de la línea es ruido o frontera.`)} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 5fr) minmax(0, 6fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={byGroup ? (en ? "Groups that generated the data (ground truth)" : 'Grupos que generaron los datos (verdad)') : (en ? `DBSCAN with $\\varepsilon = ${num(eps, 2)}$ and $\\text{minPts} = ${k}$` : `DBSCAN con $\\varepsilon = ${num(eps, 2)}$ y $\\text{minPts} = ${k}$`)} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "DBSCAN result with selected epsilon" : "Resultado de DBSCAN con el epsilon elegido"} style={{ display: 'block', maxWidth: '100%' }}>
            {byGroup ? <PointMarks pts={ds.pts} sx={sx} sy={sy} labels={ds.group} colors={groupCol} /> : <PointMarks pts={ds.pts} sx={sx} sy={sy} labels={sized.labels} kinds={res.kind} colors={colorOfLabel} />}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Plot of $${k}$-distances, sorted ascending` : `Gráfico de $${k}$-distancias, de menor a mayor`)} />
          </div>
          <svg
            viewBox={`0 0 ${Wq} ${Hq}`}
            width={Wq}
            height={Hq}
            role="img"
            aria-label={en ? "Sorted k-distance plot with a draggable horizontal line" : "Gráfico de k-distancias ordenadas con una línea horizontal arrastrable"}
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
              {linearTicks(0, ymax, 5).map((tk) => (
                <g key={tk.v}>
                  <line x1={mg.l} x2={Wq - mg.r} y1={by(tk.v)} y2={by(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={by(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={Wq - mg.r} y1={Hq - mg.b} y2={Hq - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <text x={(mg.l + Wq - mg.r) / 2} y={Hq - 6} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
                puntos ordenados por {k}-distancia
              </text>
            </g>
            {order.map((i, r) => (
              <circle key={i} cx={bx(r)} cy={by(ys[r])} r={2.7} fill={ptCol(i)} opacity={ys[r] <= eps ? 0.95 : 0.55} />
            ))}
            <line x1={mg.l} x2={Wq - mg.r} y1={by(eps)} y2={by(eps)} stroke="var(--viz-5)" strokeWidth={2.2} />
            <circle cx={Wq - mg.r - 8} cy={by(eps)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <SvgText x={mg.l + 6} y={by(eps) - 6} color="var(--viz-5)">
              {`ε = ${num(eps, 2)}`}
            </SvgText>
            <path d={`M${bx(knee)},${by(ys[knee]) - 9}l6,9l-6,9l-6,-9z`} fill="none" stroke="var(--ink)" strokeWidth={1.6} />
            <SvgText x={bx(knee) - 10} y={by(ys[knee]) - 10} anchor="end" color="var(--ink)">
              {en ? "knee" : "codo"}
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={
          byGroup
            ? [
                ...ds.names.map((nm, g) => ({ label: groupName(nm), color: groupCol(g), kind: 'dot' as const })),
                { label: (en ? "uniform noise" : 'ruido uniforme'), color: NEUTRAL, kind: 'dot' as const },
                { label: (en ? "ε (drag)" : 'ε (arrastra)'), color: 'var(--viz-5)', kind: 'line' as const },
              ]
            : [
                { label: `${k}-${en ? "distance of each point" : "distancia de cada punto"}`, color: 'var(--viz-1)', kind: 'dot' },
                { label: (en ? "ε (drag)" : 'ε (arrastra)'), color: 'var(--viz-5)', kind: 'line' },
                { label: (en ? "knee (maximum distance from chord)" : 'codo (máxima distancia a la cuerda)'), color: 'var(--ink)', kind: 'line' },
              ]
        }
      />
    </Widget>
  );
}
