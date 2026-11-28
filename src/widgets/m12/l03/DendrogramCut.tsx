import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, clamp, scaleOf, linearTicks, fitScales, mergePath, SvgText, panelTitle, TXT, CLUSTER_COLORS, NEUTRAL } from './lib';
import { euclid, linkage, layout, cutHeight, cophenetic, copheneticCorr, METHOD_LABEL, ENGLISH_METHOD_LABEL, methodName, type Method } from './core';
import { threeBlobs, twoMoons, twoBars, type Dataset } from './data';

/*
  Interactivo 2 de m12-l03: cortar el dendrograma.
  Pregunta: ¿qué partición sale de cortar la jerarquía a cada altura, qué cortes son estables y cuánto se parece la jerarquía a las distancias originales?
  Modelo explícito: tres conjuntos sintéticos (data.ts), distancia euclídea, aglomerativo con Lance-Williams (core.ts, comprobado contra
  scipy). El corte es una línea horizontal que se arrastra sobre el dendrograma o se mueve con el deslizador. Panel inferior: distancia
  cofenética (altura de la fusión que junta cada par) frente a la distancia original de ese par; su correlación de Pearson es la
  correlación cofenética de Sokal y Rohlf. Para el enlace simple todos los puntos quedan por debajo de la diagonal y para el completo, por encima.
*/

type DsKey = 'tres' | 'lunas' | 'barras';
const DATA: Record<DsKey, Dataset> = { tres: threeBlobs(), lunas: twoMoons(1401, 70), barras: twoBars(1402, 80) };
const ENGLISH_NAME: Record<DsKey, string> = { tres: 'Three blobs', lunas: 'Two moons', barras: 'Two bars' };
const NAME: Record<DsKey, string> = { tres: 'Tres nubes', lunas: 'Dos lunas', barras: 'Dos barras' };
const METHODS: Method[] = ['single', 'complete', 'average', 'ward'];

export default function DendrogramCut({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const names = en ? ENGLISH_NAME : NAME;
  const labels = en ? ENGLISH_METHOD_LABEL : METHOD_LABEL;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [ds, setDs] = useState<DsKey>('tres');
  const [method, setMethod] = useState<Method>('ward');
  const [f, setF] = useState(0.55); // altura del corte como fracción de la altura máxima del dendrograma
  const data = DATA[ds];
  const n = data.pts.length;

  const D = useMemo(() => euclid(data.pts), [data]);
  const merges = useMemo(() => linkage(D, n, method), [D, n, method]);
  const lay = useMemo(() => layout(merges, n), [merges, n]);
  const C = useMemo(() => cophenetic(merges, n), [merges, n]);
  const cc = useMemo(() => copheneticCorr(D, C, n), [D, C, n]);
  const hs = useMemo(() => merges.map((m) => m.h).sort((a, b) => a - b), [merges]);
  const hmax = hs[hs.length - 1];
  const ymax = hmax * 1.08;
  const t = f * ymax;
  const cut = useMemo(() => cutHeight(merges, n, t), [merges, n, t]);
  const k = cut.count;

  // salto máximo entre alturas consecutivas: cortar dentro de él da una partición muy estable
  const jump = useMemo(() => {
    let best = 1;
    for (let j = 1; j < hs.length; j++) if (hs[j] - hs[j - 1] > hs[best] - hs[best - 1]) best = j;
    return { j: best, k: n - best, lo: hs[best - 1], hi: hs[best] };
  }, [hs, n]);
  const lo = k >= n ? 0 : hs[n - k - 1];
  const hi = k <= 1 ? Infinity : hs[n - k];
  const margin = k <= 1 || k >= n ? NaN : hi - lo;

  // colores por tamaño de cluster (los 8 mayores)
  const colorOf = useMemo(() => {
    const cnt = new Map<number, number>();
    cut.labels.forEach((l) => cnt.set(l, (cnt.get(l) ?? 0) + 1));
    const order = [...cnt.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const m = new Map<number, string>();
    order.slice(0, CLUSTER_COLORS.length).forEach(([l], i) => m.set(l, CLUSTER_COLORS[i]));
    return m;
  }, [cut]);
  const ptColor = (i: number) => colorOf.get(cut.labels[i]) ?? NEUTRAL;

  // geometría
  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) / 2);
  const Hs = narrow ? 240 : 250;
  const Hd = narrow ? 290 : 2 * Hs + 52;
  const { sx: px, sy: py } = useMemo(() => fitScales(data.pts, Wp, Hs, 14), [data, Wp, Hs]);
  const mg = { l: 36, r: 10, t: 12, b: 10 };
  const dsx = scaleOf(-0.5, n - 0.5, mg.l, Wp - mg.r);
  const dsy = scaleOf(0, ymax, Hd - mg.b, mg.t);
  const yNode = useMemo(() => [...new Array<number>(n).fill(0), ...merges.map((m) => m.h)], [merges, n]);
  const geom = { x: lay.x, y: yNode, sx: dsx, sy: dsy };
  const yTicks = linearTicks(0, ymax, 5);

  // cofenética frente a original
  const Hc = narrow ? 230 : Hs;
  const mc = { l: 36, r: 10, t: 10, b: 30 };
  const dmax = useMemo(() => {
    let m = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) m = Math.max(m, D[i * n + j], C[i * n + j]);
    return m * 1.04;
  }, [D, C, n]);
  const csx = scaleOf(0, dmax, mc.l, Wp - mc.r);
  const csy = scaleOf(0, dmax, Hc - mc.b, mc.t);
  const pairs = useMemo(() => {
    const out: [number, number][] = [];
    const stride = Math.max(1, Math.floor((n * (n - 1)) / 2 / 900));
    let c = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) if (c++ % stride === 0) out.push([D[i * n + j], C[i * n + j]]);
    return out;
  }, [D, C, n]);
  const cTicks = linearTicks(0, dmax, 4);

  const setFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const y = ((e.clientY - r.top) / r.height) * Hd;
    const tt = ((Hd - mg.b - y) / (Hd - mg.b - mg.t)) * ymax;
    setF(clamp(tt / ymax, 0.004, 1));
  };

  const goJump = () => setF(((jump.lo + jump.hi) / 2) / ymax);
  const reset = () => {
    setDs('tres');
    setMethod('ward');
    setF(0.55);
  };

  const sizes = (() => {
    const cnt = new Map<number, number>();
    cut.labels.forEach((l) => cnt.set(l, (cnt.get(l) ?? 0) + 1));
    return [...cnt.values()].sort((a, b) => b - a);
  })();
  const atJump = k === jump.k;
  const msg = atJump
    ? (en ? `This cut lies in the largest gap in the hierarchy, from ${num(jump.lo, 2)} to ${num(jump.hi, 2)}. It gives ${k} clusters with a height margin of ${num(jump.hi - jump.lo, 2)}.` : `Este corte cae en el mayor salto de la jerarquía (de ${num(jump.lo, 2)} a ${num(jump.hi, 2)}): ${k} clusters con un margen de ${num(jump.hi - jump.lo, 2)} en altura.`)
    : (en ? `The largest gap suggests ${jump.k} clusters between heights ${num(jump.lo, 2)} and ${num(jump.hi, 2)}. This cut gives ${k}${Number.isFinite(margin) ? ` and stays the same from height ${num(lo, 2)} to ${num(hi, 2)}` : ""}.` : `El mayor salto sugeriría ${jump.k} clusters (entre las alturas ${num(jump.lo, 2)} y ${num(jump.hi, 2)}); este corte da ${k}${Number.isFinite(margin) ? ` y se mantiene mientras la altura esté entre ${num(lo, 2)} y ${num(hi, 2)}` : ''}.`);

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Drag the dendrogram’s cut line or use the slider. Change linkage for the moons and bars to compare cophenetic correlation and group recovery." : "Arrastra la línea del dendrograma (o usa el deslizador). Cambia de enlace en las lunas y en las barras, y compara qué enlace da correlación cofenética mayor y cuál recupera los grupos."}
      controls={
        <>
          <Segmented<DsKey> label={en ? "Data" : "Datos"} value={ds} onChange={setDs} options={(Object.keys(NAME) as DsKey[]).map((v) => ({ value: v, label: names[v] }))} />
          <Segmented<Method> label={en ? "Linkage" : "Enlace"} value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m, label: labels[m] }))} />
          <Slider label={en ? "Cut height $t$" : "Altura del corte $t$"} value={f} min={0.004} max={1} step={0.002} onChange={setF} format={(v) => num(v * ymax, 2)} color="var(--viz-5)" />
          <Button onClick={goJump}>{en ? 'Go to largest gap' : 'Ir al mayor salto'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Clusters at cut height $t$" : "Clusters al cortar a la altura $t$"} value={String(k)} emphasis />
          <Readout label={en ? "Cluster sizes" : "Tamaños"} value={sizes.slice(0, 6).join(', ') + (sizes.length > 6 ? ', ...' : '')} />
          <Readout label={en ? "Cut margin (height)" : "Margen del corte (en altura)"} value={Number.isFinite(margin) ? num(margin, 2) : '-'} color="var(--viz-5)" />
          <Readout label={en ? "Cophenetic correlation" : "Correlación cofenética"} value={num(cc, 3)} color="var(--viz-1)" />
          <Callout tone={atJump ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.5rem' }}>
          <div>
            <div style={panelTitle}>
              <RichText text={(en ? `Data: ${k} clusters with ${methodName(method, locale)} linkage` : `Datos: ${k} clusters con el enlace ${methodName(method, locale)}`)} />
            </div>
            <svg viewBox={`0 0 ${Wp} ${Hs}`} width={Wp} height={Hs} role="img" aria-label={en ? "Scatter plot of the partition at the selected cut" : "Diagrama de dispersión con la partición del corte"} style={{ display: 'block', maxWidth: '100%' }}>
              {data.pts.map((p, i) => {
                const c = colorOf.get(cut.labels[i]);
                return <circle key={i} cx={px(p[0])} cy={py(p[1])} r={4.2} fill={c ?? 'var(--viz-surface)'} stroke={c ? 'var(--viz-surface)' : NEUTRAL} strokeWidth={c ? 1 : 1.6} />;
              })}
            </svg>
          </div>
          {!narrow && <CophPanel Wp={Wp} Hc={Hc} mc={mc} csx={csx} csy={csy} cTicks={cTicks} pairs={pairs} cc={cc} method={method} dmax={dmax} locale={locale} />}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Dendrogram with a draggable cut line" : "Dendrograma: arrastra la línea de corte"} />
          </div>
          <svg
            viewBox={`0 0 ${Wp} ${Hd}`}
            width={Wp}
            height={Hd}
            role="img"
            aria-label={en ? "Dendrogram with a draggable cut line" : "Dendrograma con línea de corte arrastrable"}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'ns-resize' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons) setFromPointer(e);
            }}
          >
            <g aria-hidden="true">
              {yTicks.map((tk, i) => (
                <g key={i}>
                  <line x1={mg.l} x2={Wp - mg.r} y1={dsy(tk.v)} y2={dsy(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={dsy(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={mg.l} y1={mg.t} y2={Hd - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
            </g>
            {/* banda del mayor salto */}
            <rect x={mg.l} width={Wp - mg.l - mg.r} y={dsy(jump.hi)} height={Math.max(1, dsy(jump.lo) - dsy(jump.hi))} fill="var(--viz-3)" opacity={0.13} />
            {merges.map((m, s) => {
              const below = m.h <= t;
              const col = below ? (colorOf.get(cut.labels[firstLeaf(merges, n, n + s)]) ?? NEUTRAL) : 'var(--ink-3)';
              return <path key={s} d={mergePath(geom, merges, s)} fill="none" stroke={col} strokeWidth={below ? 1.8 : 1.4} strokeLinejoin="round" />;
            })}
            <line x1={mg.l} x2={Wp - mg.r} y1={dsy(t)} y2={dsy(t)} stroke="var(--viz-5)" strokeWidth={2.4} />
            <circle cx={Wp - mg.r - 10} cy={dsy(t)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} />
            <SvgText x={mg.l + 6} y={dsy(t) - 6} color="var(--viz-5)" size={11}>
              {`t = ${num(t, 2)}`}
            </SvgText>
            <SvgText x={Wp - mg.r - 2} y={dsy(jump.lo) - 6} anchor="end" size={10.5} color="var(--ink-3)">
              {en ? 'largest gap' : 'mayor salto'}
            </SvgText>
          </svg>
        </div>
        {narrow && <CophPanel Wp={Wp} Hc={Hc} mc={mc} csx={csx} csy={csy} cTicks={cTicks} pairs={pairs} cc={cc} method={method} dmax={dmax} locale={locale} />}
      </div>
      <Legend
        items={[
          { label: (en ? "cluster below the cut" : 'cluster bajo el corte'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "merge above the cut" : 'fusión sobre el corte'), color: 'var(--ink-3)', kind: 'line' },
          { label: (en ? "cut line" : 'línea de corte'), color: 'var(--viz-5)', kind: 'line' },
          { label: (en ? "largest height gap" : 'mayor salto de alturas'), color: 'var(--viz-3)', kind: 'area' },
        ]}
      />
    </Widget>
  );

}

/** Primera hoja de un nodo: sirve para colorear un trazo con el cluster que lo contiene. */
function firstLeaf(ms: { a: number }[], nn: number, node: number): number {
  let v = node;
  while (v >= nn) v = ms[v - nn].a;
  return v;
}

function CophPanel({
  Wp,
  Hc,
  mc,
  csx,
  csy,
  cTicks,
  pairs,
  cc,
  method,
  dmax,
  locale,
}: {
  Wp: number;
  Hc: number;
  mc: { l: number; r: number; t: number; b: number };
  csx: (v: number) => number;
  csy: (v: number) => number;
  cTicks: { v: number; label: string }[];
  pairs: [number, number][];
  cc: number;
  method: Method;
  dmax: number;
  locale: Locale;
}) {
  const en = locale === 'en';
  const side = method === 'single' ? (en ? "all pairs lie on or below the diagonal because cophenetic distance never exceeds original distance" : 'todos los pares quedan bajo la diagonal: la cofenética nunca supera a la distancia') : method === 'complete' ? (en ? "all pairs lie on or above the diagonal because cophenetic distance is never smaller than original distance" : 'todos los pares quedan sobre la diagonal: la cofenética nunca es menor que la distancia') : (en ? "pairs appear on both sides of the diagonal" : 'los pares quedan a ambos lados de la diagonal');
  return (
    <div>
      <div style={panelTitle}>
        <RichText text={(en ? `Cophenetic versus original distance (correlation ${num(cc, 3)}): ${side}${method === "ward" ? " (Ward heights use a different scale: the square root of twice the increase in inertia)" : ""}` : `Cofenética frente a distancia original (correlación ${num(cc, 3)}): ${side}${method === 'ward' ? (en ? " (Ward heights are on a different scale, the square root of twice the increase in inertia)" : ' (las alturas de Ward están en otra escala: la raíz de dos veces el aumento de inercia)') : ''}`)} />
      </div>
      <svg viewBox={`0 0 ${Wp} ${Hc}`} width={Wp} height={Hc} role="img" aria-label={en ? "Cophenetic versus original distance for each pair" : "Distancia cofenética frente a distancia original de cada par"} style={{ display: 'block', maxWidth: '100%' }}>
        <g aria-hidden="true">
          {cTicks.map((tk, i) => (
            <g key={i}>
              <line x1={csx(tk.v)} x2={csx(tk.v)} y1={mc.t} y2={Hc - mc.b} stroke="var(--viz-grid)" strokeWidth={1} />
              <line x1={mc.l} x2={Wp - mc.r} y1={csy(tk.v)} y2={csy(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={csx(tk.v)} y={Hc - mc.b + 14} textAnchor="middle" style={TXT}>
                {tk.label}
              </text>
              <text x={mc.l - 5} y={csy(tk.v) + 3.8} textAnchor="end" style={TXT}>
                {tk.label}
              </text>
            </g>
          ))}
          <line x1={mc.l} x2={Wp - mc.r} y1={Hc - mc.b} y2={Hc - mc.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <line x1={mc.l} x2={mc.l} y1={mc.t} y2={Hc - mc.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <text x={(mc.l + Wp - mc.r) / 2} y={Hc - 3} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
            {en ? 'original distance d(i, j)' : 'distancia original d(i, j)'}
          </text>
          <text x={0} y={0} transform={`translate(10, ${Math.round((mc.t + Hc - mc.b) / 2)}) rotate(-90)`} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
            {en ? 'cophenetic u(i, j)' : 'cofenética u(i, j)'}
          </text>
        </g>
        <line x1={csx(0)} y1={csy(0)} x2={csx(dmax)} y2={csy(dmax)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
        {pairs.map((p, i) => (
          <circle key={i} cx={csx(p[0])} cy={csy(p[1])} r={1.9} fill="var(--viz-1)" opacity={0.4} />
        ))}
      </svg>
    </div>
  );
}
