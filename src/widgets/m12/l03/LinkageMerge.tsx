import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, num, scaleOf, linearTicks, fitScales, mergePath, SvgText, panelTitle, TXT, CLUSTER_COLORS, NEUTRAL } from './lib';
import { euclid, linkage, layout, members, labelsAfter, METHOD_LABEL, ENGLISH_METHOD_LABEL, methodName, type Method, type Merge } from './core';
import { twoCloudsBridge, threeBlobs, triangle, type Dataset } from './data';

/*
  Interactivo 1 de m12-l03: fusiones y dendrograma en paralelo.
  Pregunta: ¿qué mide cada criterio de enlace al decidir quién se fusiona con quién, y qué le hace el puente de puntos al enlace simple?
  Modelo explícito: tres conjuntos sintéticos (data.ts): dos nubes gaussianas unidas por una cadena de ocho puntos, tres nubes de
  distinto tamaño y un triángulo casi equilátero de tres puntos. El aglomerativo ingenuo con Lance-Williams de core.ts (igual que
  la celda de la lección, comprobado contra scipy) se ejecuta completo en el navegador; la línea de tiempo muestra el estado tras
  las primeras s fusiones, así que cambiar de enlace con la línea en s enseña dónde estaría esa jerarquía en el mismo paso.
  Segmento de la última fusión: pareja de puntos más próxima (simple), más lejana (completo) o centroide con centroide (el resto).
*/

type DsKey = 'puente' | 'tres' | 'triangulo';
const DATA: Record<DsKey, Dataset> = { puente: twoCloudsBridge(), tres: threeBlobs(), triangulo: triangle() };
const METHODS: Method[] = ['single', 'complete', 'average', 'ward', 'centroid'];
const MCOLORS = CLUSTER_COLORS.length;

/** Color de cada cluster vivo tras cada paso: el hijo mayor hereda el color; los clusters grandes sin color toman los libres. */
function colorPlan(merges: Merge[], n: number): Map<number, number>[] {
  const size = new Map<number, number>();
  for (let i = 0; i < n; i++) size.set(i, 1);
  const alive = new Set<number>(Array.from({ length: n }, (_, i) => i));
  const col = new Map<number, number>();
  const plan: Map<number, number>[] = [new Map(col)];
  merges.forEach((m, s) => {
    const id = n + s;
    size.set(id, m.size);
    const ca = col.get(m.a);
    const cb = col.get(m.b);
    const sa = size.get(m.a)!;
    const sb = size.get(m.b)!;
    const keep = ca !== undefined && (cb === undefined || sa >= sb) ? ca : cb;
    col.delete(m.a);
    col.delete(m.b);
    alive.delete(m.a);
    alive.delete(m.b);
    alive.add(id);
    if (keep !== undefined) col.set(id, keep);
    const used = new Set(col.values());
    const free = Array.from({ length: MCOLORS }, (_, i) => i).filter((i) => !used.has(i));
    const cand = [...alive].filter((v) => !col.has(v) && size.get(v)! >= 2).sort((p, q) => size.get(q)! - size.get(p)! || p - q);
    for (let i = 0; i < Math.min(free.length, cand.length); i++) col.set(cand[i], free[i]);
    plan.push(new Map(col));
  });
  return plan;
}

function witness(pts: Dataset['pts'], A: number[], B: number[], method: Method): [number[], number[]] {
  if (method === 'single' || method === 'complete') {
    let best = method === 'single' ? Infinity : -Infinity;
    let pair: [number, number] = [A[0], B[0]];
    for (const i of A)
      for (const j of B) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        if (method === 'single' ? d < best : d > best) {
          best = d;
          pair = [i, j];
        }
      }
    return [pts[pair[0]], pts[pair[1]]];
  }
  const c = (S: number[]) => [S.reduce((a, i) => a + pts[i][0], 0) / S.length, S.reduce((a, i) => a + pts[i][1], 0) / S.length];
  return [c(A), c(B)];
}

const ENGLISH_WHAT: Record<Method, string> = {
  single: 'the distance between the closest two points, one per cluster',
  complete: 'the distance between the farthest two points, one per cluster',
  average: 'the mean distance over all cross-cluster pairs',
  ward: 'the increase in inertia (height is √(2·increase))',
  centroid: 'the distance between the two cluster centroids',
};

const WHAT: Record<Method, string> = {
  single: 'la distancia entre los dos puntos más próximos (uno de cada cluster)',
  complete: 'la distancia entre los dos puntos más lejanos (uno de cada cluster)',
  average: 'la media de las distancias entre todos los pares (uno de cada cluster)',
  ward: 'el aumento de inercia que causa la fusión (la altura es √(2·aumento))',
  centroid: 'la distancia entre los centroides de los dos clusters',
};

export default function LinkageMerge({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const labels = en ? ENGLISH_METHOD_LABEL : METHOD_LABEL;
  const criteria = en ? ENGLISH_WHAT : WHAT;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [ds, setDs] = useState<DsKey>('puente');
  const [method, setMethod] = useState<Method>('single');
  const data = DATA[ds];
  const n = data.pts.length;
  const stepper = useStepper(n, { interval: 650 });
  const { step, setStep } = stepper; // step = número de fusiones hechas

  useEffect(() => {
    setStep(Math.max(1, n - 2));
  }, [ds, n, setStep]);

  const D = useMemo(() => euclid(data.pts), [data]);
  const merges = useMemo(() => linkage(D, n, method), [D, n, method]);
  const plan = useMemo(() => colorPlan(merges, n), [merges, n]);
  const mem = useMemo(() => members(merges, n), [merges, n]);
  const lay = useMemo(() => layout(merges, n), [merges, n]);
  const state = useMemo(() => labelsAfter(merges, n, step), [merges, n, step]);
  const colNow = plan[step];

  const mix = useMemo(() => {
    if (ds !== 'puente') return -1;
    for (let s = 0; s < merges.length; s++) {
      const g = new Set(mem[n + s].map((i) => data.group[i]).filter((v) => v < 2));
      if (g.size === 2) return s;
    }
    return -1;
  }, [ds, merges, mem, n, data]);

  // separación real entre las dos nubes (sin el puente): la menor distancia entre un punto de cada una
  const gapReal = useMemo(() => {
    if (ds !== 'puente') return NaN;
    let g = Infinity;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) if (data.group[i] + data.group[j] === 1 && data.group[i] < 2 && data.group[j] < 2) g = Math.min(g, D[i * n + j]);
    return g;
  }, [ds, data, D, n]);

  const last = step > 0 ? merges[step - 1] : null;
  const prev = step > 1 ? merges[step - 2] : null;
  const ymax = Math.max(...merges.map((m) => m.h)) * 1.06;

  // geometría
  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) / 2);
  const Hs = narrow ? 250 : 290;
  // en móvil, el diagrama de dispersión toma la altura que pide la forma de los datos (misma escala en x e y)
  const Hsc = useMemo(() => {
    if (!narrow) return Hs;
    const xs = data.pts.map((p) => p[0]);
    const ys = data.pts.map((p) => p[1]);
    const ratio = (Math.max(...ys) - Math.min(...ys)) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs));
    return Math.round(Math.min(Hs, Math.max(130, ratio * (Wp - 28) + 28)));
  }, [narrow, data, Wp, Hs]);
  const { sx: px, sy: py } = useMemo(() => fitScales(data.pts, Wp, Hsc, 14), [data, Wp, Hsc]);
  const wit = last ? witness(data.pts, mem[last.a], mem[last.b], method) : null;
  const inLast = new Set<number>(last ? mem[last.a].concat(mem[last.b]) : []);

  const mg = { l: 36, r: 10, t: 12, b: 24 };
  const dsx = scaleOf(-0.5, n - 0.5, mg.l, Wp - mg.r);
  const dsy = scaleOf(0, ymax, Hs - mg.b, mg.t);
  const yNode = useMemo(() => [...new Array<number>(n).fill(0), ...merges.map((m) => m.h)], [merges, n]);
  const geom = { x: lay.x, y: yNode, sx: dsx, sy: dsy };
  const yTicks = linearTicks(0, ymax, 4);

  const colorOfNode = (node: number): string => {
    const anc = state.nodeOf[mem[node][0]];
    const c = colNow.get(anc);
    return c === undefined ? NEUTRAL : CLUSTER_COLORS[c];
  };

  const inversion = !!(last && prev && last.h < prev.h - 1e-9);
  let msg = '';
  if (!last) msg = (en ? "Each point starts as a cluster. Press play or move the timeline. At each step, the pair with the lowest criterion value merges." : 'Cada punto es un cluster. Pulsa reproducir o mueve la línea de tiempo: en cada paso se fusiona la pareja con menor valor del criterio.');
  else if (inversion)
    msg = (en ? `Inversion. This merge at height ${num(last.h, 2)} lies below the preceding merge at ${num(prev!.h, 2)}. Centroid linkage is not monotone, so a branch in the dendrogram turns downward.` : `Inversión: esta fusión (altura ${num(last.h, 2)}) queda por debajo de la anterior (${num(prev!.h, 2)}). El enlace por centroides no es monótono, y el dendrograma tiene un brazo que baja.`);
  else
    msg = (en ? `Step ${step}. Clusters with ${mem[last.a].length} and ${mem[last.b].length} points merge at height ${num(last.h, 2)}. The criterion measures ${criteria[method]}.` : `Paso ${step}: se unen clusters de ${mem[last.a].length} y ${mem[last.b].length} puntos a altura ${num(last.h, 2)}. El criterio mide ${criteria[method]}.`);
  if (ds === 'puente' && mix >= 0 && step > mix)
    msg += (en ? ` The two blobs first mixed at step ${mix + 1} of ${n - 1}, at height ${num(merges[mix].h, 2)}. Without the bridge their minimum distance is ${num(gapReal, 2)}.` : ` Las dos nubes ya se han mezclado: lo hicieron en el paso ${mix + 1} de ${n - 1}, a altura ${num(merges[mix].h, 2)} (sin el puente, la menor distancia entre ellas es ${num(gapReal, 2)}).`);

  const reset = () => {
    setDs('puente');
    setMethod('single');
    setStep(Math.max(1, n - 2));
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Compare the height at which the two blobs mix for each linkage. See whether the dendrogram shows two groups. Change linkage while keeping the same timeline position." : "Compara la altura a la que se mezclan las dos nubes con cada enlace, y mira si el dendrograma muestra dos grupos. Cambia de enlace sin mover la línea de tiempo."}
      controls={
        <>
          <Segmented<DsKey>
            label={en ? "Data" : "Datos"}
            value={ds}
            onChange={setDs}
            options={[
              { value: 'puente', label: (en ? "Two blobs and a bridge" : 'Dos nubes y un puente') },
              { value: 'tres', label: (en ? "Three blobs" : 'Tres nubes') },
              { value: 'triangulo', label: (en ? "Triangle" : 'Triángulo') },
            ]}
          />
          <Segmented<Method> label={en ? "Linkage" : "Enlace"} value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m, label: labels[m] }))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Merges completed" : "Fusiones hechas"} value={(en ? `${step} of ${n - 1}` : `${step} de ${n - 1}`)} />
          <Readout label={en ? "Clusters remaining" : "Clusters que quedan"} value={String(n - step)} emphasis />
          <Readout label={en ? "Last merge height" : "Altura de la última fusión"} value={last ? num(last.h, 3) : '0'} color="var(--viz-5)" />
          <Readout label={en ? "Largest cluster (points)" : "Mayor cluster (puntos)"} value={String(Math.max(...Array.from({ length: n }, (_, i) => state.labels.filter((l) => l === i).length)))} />
          {ds === 'puente' && <Readout label={en ? "Height where the blobs mix" : "Altura a la que se mezclan las nubes"} value={mix >= 0 ? num(merges[mix].h, 2) : '-'} emphasis />}
          {ds === 'puente' && <Readout label={en ? "Minimum distance between blobs without the bridge" : "Menor distancia entre las nubes, sin puente"} value={num(gapReal, 2)} />}
          <Callout tone={inversion ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <Player locale={locale} stepper={stepper} label={(s) => (en ? `${s} / ${n - 1} merges` : `${s} / ${n - 1} fusiones`)} />
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap, marginTop: '0.4rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Data with ${methodName(method, locale)} linkage after ${step} merges` : `Datos con el enlace ${methodName(method, locale)} tras ${step} fusiones`)} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hsc}`} width={Wp} height={Hsc} role="img" aria-label={en ? "Scatter plot colored by cluster" : "Diagrama de dispersión coloreado por cluster"} style={{ display: 'block', maxWidth: '100%' }}>
            {wit && (
              <line x1={px(wit[0][0])} y1={py(wit[0][1])} x2={px(wit[1][0])} y2={py(wit[1][1])} stroke="var(--ink)" strokeWidth={2.4} strokeLinecap="round" strokeDasharray={method === 'single' || method === 'complete' ? undefined : '5 4'} />
            )}
            {data.pts.map((p, i) => {
              const c = colNow.get(state.nodeOf[i]);
              return (
                <circle
                  key={i}
                  cx={px(p[0])}
                  cy={py(p[1])}
                  r={inLast.has(i) ? 5.2 : 4.2}
                  fill={c === undefined ? 'var(--viz-surface)' : CLUSTER_COLORS[c]}
                  stroke={c === undefined ? NEUTRAL : inLast.has(i) ? 'var(--ink)' : 'var(--viz-surface)'}
                  strokeWidth={c === undefined ? 1.6 : inLast.has(i) ? 1.6 : 1}
                />
              );
            })}
            {wit && (method === 'average' || method === 'ward' || method === 'centroid') && (
              <>
                <circle cx={px(wit[0][0])} cy={py(wit[0][1])} r={3} fill="var(--ink)" />
                <circle cx={px(wit[1][0])} cy={py(wit[1][1])} r={3} fill="var(--ink)" />
              </>
            )}
            {method === 'average' && wit && (
              <SvgText x={Wp - 8} y={Hsc - 8} anchor="end" size={10.5} color="var(--ink-3)">
                {en ? 'segment between centroids (visual guide)' : 'segmento entre centroides (solo orienta)'}
              </SvgText>
            )}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Dendrogram. The height of each U shows the criterion value at its merge." : "Dendrograma: la altura de cada U es el valor del criterio al fusionar"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hs}`} width={Wp} height={Hs} role="img" aria-label={en ? "Dendrogram growing as clusters merge" : "Dendrograma que crece con las fusiones"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {yTicks.map((t, i) => (
                <g key={i}>
                  <line x1={mg.l} x2={Wp - mg.r} y1={dsy(t.v)} y2={dsy(t.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={dsy(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={Wp - mg.r} y1={Hs - mg.b} y2={Hs - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <line x1={mg.l} x2={mg.l} y1={mg.t} y2={Hs - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
            </g>
            {lay.order.map((leaf, i) => {
              const c = colNow.get(state.nodeOf[leaf]);
              return <circle key={leaf} cx={dsx(i)} cy={Hs - mg.b} r={n > 30 ? 1.8 : 3} fill={c === undefined ? NEUTRAL : CLUSTER_COLORS[c]} />;
            })}
            {merges.slice(0, step).map((_, s) => (
              <path key={s} d={mergePath(geom, merges, s)} fill="none" stroke={colorOfNode(n + s)} strokeWidth={s === step - 1 ? 3 : 1.6} strokeLinejoin="round" opacity={s === step - 1 ? 1 : 0.85} />
            ))}
            {last && <line x1={mg.l} x2={Wp - mg.r} y1={dsy(last.h)} y2={dsy(last.h)} stroke="var(--viz-5)" strokeWidth={1.2} strokeDasharray="4 3" />}
            <text x={Wp - mg.r} y={11} textAnchor="end" style={{ ...TXT, fontSize: 10.5, fill: 'var(--ink-3)' }}>
              el orden de las hojas es arbitrario
            </text>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "cluster (inherits the larger cluster’s color)" : 'cluster (color heredado del mayor)'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "point still alone" : 'punto aún solo'), color: 'var(--ink-3)', kind: 'dot' },
          { label: (en ? "last merge" : 'última fusión'), color: 'var(--ink)', kind: 'line' },
          { label: (en ? "last merge height" : 'altura de la última fusión'), color: 'var(--viz-5)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
