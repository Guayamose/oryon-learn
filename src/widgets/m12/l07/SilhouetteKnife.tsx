import { useMemo, useState, type PointerEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, panelTitle, fitScales, scaleOf, linearTicks, CLUSTER_COLORS, SvgText, TXT, minus } from './lib';
import { pairDist, kmeans, silhouette, daviesBouldin, calinskiHarabasz, ari, relabel, type SilhouetteResult } from './core';
import { polygonBlobs, moons, rings, type Dataset } from './data';

/*
  Interactivo 1 de m12-l07: el diagrama de silhouette.
  Pregunta: ¿qué mide la silhouette, y qué partición prefiere cuando los grupos no son convexos?
  Modelo explícito: tres conjuntos con semilla (data.ts). Para cada k entre 2 y 8 se ejecuta k-means (k-means++, 6
  arranques, core.ts) sobre las coordenadas originales; se calculan a(i), b(i), s(i) (Rousseeuw, 1987), Davies-Bouldin y
  Calinski-Harabasz, y el ARI con los grupos que generaron los datos. También se puntúa la partición verdadera.
  Todo es cálculo en vivo con las definiciones de la lección, verificado contra scikit-learn.
*/

type DsKey = 'blobs' | 'moons' | 'rings';
type Mode = 'kmeans' | 'truth';

const DATASETS: Record<DsKey, Dataset> = { blobs: polygonBlobs(3, 5, 60, 7001), moons: moons(200, 0.08, 7101), rings: rings(200, 0.05, 7102) };
const KS = [2, 3, 4, 5, 6, 7, 8];

interface Part {
  labels: number[];
  sil: SilhouetteResult;
  db: number;
  ch: number;
  ari: number;
}

interface DsCache {
  X: number[][];
  D: Float64Array;
  truth: Part;
  km: Record<number, Part>;
}

/** Reordena las etiquetas por la coordenada x media de cada cluster: los colores quedan estables al cambiar k. */
function byX(X: number[][], labels: number[]): number[] {
  const { labels: l, k } = relabel(labels);
  const sx = new Array<number>(k).fill(0);
  const c = new Array<number>(k).fill(0);
  l.forEach((j, i) => {
    sx[j] += X[i][0];
    c[j]++;
  });
  const order = sx.map((s, j) => [s / c[j], j]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const rank = new Array<number>(k);
  order.forEach((j, r) => (rank[j] = r));
  return l.map((j) => rank[j]);
}

const CACHE: Partial<Record<DsKey, DsCache>> = {};
function cacheOf(key: DsKey): DsCache {
  const hit = CACHE[key];
  if (hit) return hit;
  const ds = DATASETS[key];
  const X = ds.pts.map((p) => [p[0], p[1]]);
  const n = X.length;
  const D = pairDist(X);
  const part = (labels: number[]): Part => ({ labels, sil: silhouette(D, n, labels), db: daviesBouldin(X, labels), ch: calinskiHarabasz(X, labels), ari: ari(labels, ds.group) });
  const km: Record<number, Part> = {};
  for (const k of KS) km[k] = part(byX(X, kmeans(X, k, rng(11).uniform, 6).labels));
  const out = { X, D, truth: part(byX(X, ds.group)), km };
  CACHE[key] = out;
  return out;
}

/* punto fijado al empezar: el de menor s(i) en la partición verdadera de las lunas (la punta de una luna) */
const INIT_SEL = (() => {
  const s = cacheOf('moons').truth.sil.s;
  let b = 0;
  for (let i = 1; i < s.length; i++) if (s[i] < s[b]) b = i;
  return b;
})();
const INIT = { ds: 'moons' as DsKey, mode: 'kmeans' as Mode, k: 2, sel: INIT_SEL };
const NAMES: Record<DsKey, string> = { blobs: 'tres nubes', moons: 'lunas', rings: 'anillos' };

export default function SilhouetteKnife({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const dataName = (key: DsKey) => en ? ({ blobs: 'three clouds', moons: 'moons', rings: 'rings' })[key] : NAMES[key];
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [ds, setDs] = useState<DsKey>(INIT.ds);
  const [mode, setMode] = useState<Mode>(INIT.mode);
  const [k, setK] = useState(INIT.k);
  const [hov, setHov] = useState<number | null>(null);
  const [sel, setSel] = useState<number | null>(INIT.sel);

  const data = DATASETS[ds];
  const c = cacheOf(ds);
  const n = data.pts.length;
  const part = mode === 'truth' ? c.truth : c.km[k];
  const kk = mode === 'truth' ? data.k : k;
  const act = hov ?? sel;

  const gap = 12;
  const W1 = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) * 0.46);
  const W2 = narrow ? Math.max(240, w) : Math.max(220, Math.max(240, w) - gap - W1);
  const H1 = narrow ? 260 : 330;
  const H2 = narrow ? 200 : 190;
  const H3 = narrow ? 150 : 128;
  const { sx, sy } = useMemo(() => fitScales(data.pts, W1, H1, 12), [data, W1, H1]);

  /* bandas del diagrama de silhouette: clusters apilados, puntos ordenados por s decreciente */
  const sm = { l: 30, r: 10, t: 6, b: 24 };
  const xs = scaleOf(-0.6, 1, sm.l, W2 - sm.r);
  const bars = useMemo(() => {
    const groups: number[][] = Array.from({ length: kk }, () => []);
    part.labels.forEach((l, i) => groups[l].push(i));
    groups.forEach((g) => g.sort((a, b) => part.sil.s[b] - part.sil.s[a]));
    const gapC = 5;
    const avail = H2 - sm.t - sm.b - gapC * (kk - 1);
    const rowH = avail / n;
    let y = sm.t;
    const rects: { i: number; y: number; h: number; cl: number }[] = [];
    const labels: { cl: number; y: number; size: number; mean: number }[] = [];
    groups.forEach((g, cl) => {
      const y0 = y;
      g.forEach((i) => {
        rects.push({ i, y, h: rowH, cl });
        y += rowH;
      });
      const mean = g.reduce((s, i) => s + part.sil.s[i], 0) / Math.max(1, g.length);
      labels.push({ cl, y: (y0 + y) / 2, size: g.length, mean });
      y += gapC;
    });
    return { rects, labels, rowH };
  }, [part, kk, n, H2, sm.t, sm.b]);
  const rectOf = useMemo(() => {
    const m = new Map<number, { y: number; h: number }>();
    bars.rects.forEach((r) => m.set(r.i, r));
    return m;
  }, [bars]);

  /* curva de la silhouette media frente a k */
  const cm = { l: 30, r: 10, t: 8, b: 22 };
  const cx = scaleOf(1.6, 8.4, cm.l, W2 - cm.r);
  const cy = scaleOf(0, 0.8, H3 - cm.b, cm.t);
  const curve = KS.map((kv) => [kv, c.km[kv].sil.mean] as const);
  const sTruth = c.truth.sil.mean;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W1;
    const py = ((e.clientY - r.top) / r.height) * H1;
    let best = -1;
    let bd = 18 * 18;
    data.pts.forEach((p, i) => {
      const d = (sx(p[0]) - px) ** 2 + (sy(p[1]) - py) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setHov(best >= 0 ? best : null);
  };
  const onClick = () => setSel(hov === null ? null : hov === sel ? null : hov);

  const reset = () => {
    setDs(INIT.ds);
    setMode(INIT.mode);
    setK(INIT.k);
    setHov(null);
    setSel(INIT.sel);
  };

  const si = act !== null ? { a: part.sil.a[act], b: part.sil.b[act], s: part.sil.s[act], own: part.labels[act], near: part.sil.nearest[act] } : null;
  // clusters: la silhouette de la partición que se muestra frente a la de la verdad
  const sMean = part.sil.mean;
  const msg =
    ds === 'blobs'
      ? mode === 'truth' || k === 3
        ? (en ? `For the three clouds, mean silhouette peaks at $k = 3$: ${num(c.km[3].sil.mean, 3)} with k-means and ${num(sTruth, 3)} with ground truth, versus ${num(c.km[2].sil.mean, 3)} with $k = 2$ and ${num(c.km[4].sil.mean, 3)} with $k = 4$. The index and ground truth agree because groups are compact and convex.` : `En las tres nubes la silhouette media es máxima con $k = 3$: ${num(c.km[3].sil.mean, 3)} con k-means y ${num(sTruth, 3)} con la partición verdadera, frente a ${num(c.km[2].sil.mean, 3)} con $k = 2$ y ${num(c.km[4].sil.mean, 3)} con $k = 4$. Aquí el índice y la verdad coinciden porque los grupos son compactos y convexos.`)
        : (en ? `With $k = ${k}$ mean silhouette is ${num(sMean, 3)}, below the ${num(c.km[3].sil.mean, 3)} at $k = 3$: splitting a compact cloud (or merging two) leaves points more similar to the neighboring cluster, with small $s$.` : `Con $k = ${k}$ la silhouette media es ${num(sMean, 3)}, menos que los ${num(c.km[3].sil.mean, 3)} de $k = 3$: partir una nube compacta en dos trozos (o fundir dos nubes) deja puntos que se parecen más a los del cluster vecino, y esos puntos tienen $s$ pequeña.`)
      : mode === 'truth'
        ? (en ? `The ground-truth partition of the ${dataName(ds)} scores only ${num(sTruth, 3)}: points within a moon or ring can be far apart (large a(i)), while the other shape comes close (small b(i)). Compare with ${num(c.km[2].sil.mean, 3)} de k-means with $k = 2$, which partitions the data incorrectly.` : `La partición verdadera de las ${dataName(ds)} puntúa solo ${num(sTruth, 3)}: dentro de una luna o un anillo hay puntos muy lejanos entre sí (a(i) grande), y la otra forma pasa cerca (b(i) pequeño). Compara con los ${num(c.km[2].sil.mean, 3)} de k-means con $k = 2$, que parte los datos mal.`)
        : (en ? `k-means with $k = ${k}$ scores ${num(sMean, 3)} and its ARI against ground truth is ${num(part.ari, 2)}; la partición verdadera scores ${num(sTruth, 3)}. ${sMean > sTruth ? (en ? 'The index prefers the wrong partition because it rewards compact convex clusters.' : 'El índice prefiere la partición equivocada, porque premia clusters compactos y convexos.') : (en ? 'Here the index is not wrong.' : 'Aquí el índice no se equivoca.')}` : `k-means con $k = ${k}$ puntúa ${num(sMean, 3)} y su ARI con la verdad es ${num(part.ari, 2)}; la partición verdadera puntúa ${num(sTruth, 3)}. ${sMean > sTruth ? (en ? 'The index prefers the wrong partition because it rewards compact convex clusters.' : 'El índice prefiere la partición equivocada, porque premia clusters compactos y convexos.') : (en ? 'Here the index is not wrong.' : 'Aquí el índice no se equivoca.')}`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "A point at the tip of a moon is pinned: switch to “ground truth” and see what happens to its $s$. Hover or tap another point to inspect $a(i)$ and $b(i)$; click to pin it." : "Hay un punto fijado, la punta de una luna: cambia a «verdad» y mira qué pasa con su $s$. Pasa el ratón (o toca) por otro punto para ver su $a(i)$ y su $b(i)$; púlsalo para fijarlo."}
      controls={
        <>
          <Segmented
            label={en ? "Data" : "Datos"}
            value={ds}
            options={[
              { value: 'blobs', label: (en ? 'three clouds' : 'tres nubes') },
              { value: 'moons', label: (en ? 'moons' : 'lunas') },
              { value: 'rings', label: (en ? 'rings' : 'anillos') },
            ]}
            onChange={(v) => {
              setDs(v as DsKey);
              setHov(null);
              setSel(null);
              if (v === 'blobs') setK(3);
              else setK(2);
            }}
          />
          <Segmented
            label={en ? "Partition" : "Partición"}
            value={mode}
            options={[
              { value: 'kmeans', label: 'k-means' },
              { value: 'truth', label: (en ? 'ground truth' : 'verdad') },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          <Slider label={en ? "Number of k-means clusters $k$" : "Número de clusters $k$ de k-means"} value={k} min={2} max={8} step={1} onChange={setK} format={(v) => String(v)} disabled={mode === 'truth'} color="var(--viz-1)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean silhouette $\\bar s$" : "Silhouette media $\\bar s$"} value={num(sMean, 3)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "$\\bar s$ of ground truth" : "$\\bar s$ de la verdad"} value={num(sTruth, 3)} color="var(--ink-2)" />
          <Readout label={en ? "ARI against ground truth" : "ARI con la verdad"} value={num(part.ari, 3)} />
          <Readout label={en ? "Davies-Bouldin (lower is better)" : "Davies-Bouldin (menor es mejor)"} value={num(part.db, 2)} />
          <Readout label={en ? "Calinski-Harabasz (higher is better)" : "Calinski-Harabasz (mayor es mejor)"} value={num(part.ch, 0)} />
          {si ? (
            <Readout label={`${en ? "point" : "punto"} ${act! + 1}: $a$, $b$, $s$`} value={`${num(si.a, 2)}, ${num(si.b, 2)}, ${num(si.s, 2)}`} color="var(--viz-5)" />
          ) : null}
          <Callout tone={ds === 'blobs' || sMean <= sTruth ? 'info' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${W1}fr) minmax(0, ${W2}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={mode === 'truth' ? `${en ? "Ground-truth partition" : "Partición verdadera"} (${dataName(ds)})` : `k-means ${en ? "with" : "con"} $k = ${k}$ (${dataName(ds)})`} />
          </div>
          <svg
            viewBox={`0 0 ${W1} ${H1}`}
            width={W1}
            height={H1}
            role="img"
            aria-label={en ? "Scatterplot of points colored by cluster" : "Dispersión de los puntos coloreados por cluster"}
            style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation', cursor: 'crosshair' }}
            onPointerMove={onMove}
            onPointerLeave={() => setHov(null)}
            onClick={onClick}
          >
            {si && act !== null
              ? data.pts.map((p, j) => {
                  if (j === act) return null;
                  const cl = part.labels[j];
                  const own = cl === si.own;
                  const nr = cl === si.near;
                  if (!own && !nr) return null;
                  return (
                    <line
                      key={`l${j}`}
                      x1={sx(data.pts[act][0])}
                      y1={sy(data.pts[act][1])}
                      x2={sx(p[0])}
                      y2={sy(p[1])}
                      stroke={own ? 'var(--ink-2)' : 'var(--viz-5)'}
                      strokeOpacity={own ? 0.3 : 0.55}
                      strokeWidth={own ? 0.8 : 1}
                      strokeDasharray={own ? undefined : '3 2'}
                    />
                  );
                })
              : null}
            {data.pts.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i === act ? 5 : 3.2} fill={CLUSTER_COLORS[part.labels[i] % CLUSTER_COLORS.length]} fillOpacity={0.85} stroke={i === act ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={i === act ? 2 : 0.5} />
            ))}
            {si && act !== null ? (
              <SvgText x={sx(data.pts[act][0]) + 8} y={sy(data.pts[act][1]) - 8} color="var(--ink)">
                {`s = ${minus(num(si.s, 2))}`}
              </SvgText>
            ) : null}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Silhouette plot: one bar per point, grouped by cluster" : "Diagrama de silhouette: una barra por punto, por cluster"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H2}`} width={W2} height={H2} role="img" aria-label={en ? "Silhouette plot" : "Diagrama de silhouette"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {[-0.5, 0, 0.5, 1].map((v) => (
                <g key={v}>
                  <line x1={xs(v)} x2={xs(v)} y1={sm.t} y2={H2 - sm.b} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={v === 0 ? 1.25 : 1} />
                  <text x={xs(v)} y={H2 - sm.b + 13} textAnchor="middle" style={TXT}>
                    {minus(String(v))}
                  </text>
                </g>
              ))}
              <text x={(sm.l + W2 - sm.r) / 2} y={H2 - 1} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                s(i)
              </text>
            </g>
            {bars.rects.map((r) => {
              const s = part.sil.s[r.i];
              const x0 = xs(0);
              const x1 = xs(s);
              return (
                <rect
                  key={r.i}
                  x={Math.min(x0, x1)}
                  y={r.y}
                  width={Math.max(0.5, Math.abs(x1 - x0))}
                  height={Math.max(0.7, r.h)}
                  fill={CLUSTER_COLORS[r.cl % CLUSTER_COLORS.length]}
                  opacity={act === null || act === r.i ? (s < 0 ? 1 : 0.85) : 0.45}
                />
              );
            })}
            {act !== null && rectOf.get(act) ? (
              <rect x={sm.l} y={rectOf.get(act)!.y - 1} width={W2 - sm.l - sm.r} height={Math.max(2.4, rectOf.get(act)!.h + 2)} fill="none" stroke="var(--ink)" strokeWidth={1.2} />
            ) : null}
            <line x1={xs(sMean)} x2={xs(sMean)} y1={sm.t} y2={H2 - sm.b} stroke="var(--ink)" strokeWidth={1.25} strokeDasharray="4 3" />
            <SvgText x={xs(sMean) + 4} y={sm.t + 10} color="var(--ink)">
              {`s̄ = ${num(sMean, 3)}`}
            </SvgText>
            {bars.labels.map((l) => (
              <text key={l.cl} x={sm.l - 6} y={l.y + 3.5} textAnchor="end" style={{ ...TXT, fontWeight: 700, fill: CLUSTER_COLORS[l.cl % CLUSTER_COLORS.length] }}>
                {l.cl + 1}
              </text>
            ))}
          </svg>
          <div style={panelTitle}>
            <RichText text={en ? "Mean k-means silhouette versus $k$" : "Silhouette media de k-means frente a $k$"} />
          </div>
          <svg viewBox={`0 0 ${W2} ${H3}`} width={W2} height={H3} role="img" aria-label={en ? "Mean silhouette versus number of clusters" : "Silhouette media frente al número de clusters"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(0, 0.8, 4).map((t) => (
                <g key={t.v}>
                  <line x1={cm.l} x2={W2 - cm.r} y1={cy(t.v)} y2={cy(t.v)} stroke="var(--viz-grid)" />
                  <text x={cm.l - 5} y={cy(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              <line x1={cm.l} x2={W2 - cm.r} y1={H3 - cm.b} y2={H3 - cm.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {KS.map((kv) => (
                <text key={kv} x={cx(kv)} y={H3 - cm.b + 13} textAnchor="middle" style={TXT}>
                  {kv}
                </text>
              ))}
            </g>
            <line x1={cm.l} x2={W2 - cm.r} y1={cy(sTruth)} y2={cy(sTruth)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 3" />
            <SvgText x={W2 - cm.r - 2} y={cy(sTruth) - 5} anchor="end" color="var(--ink-2)">
              {`${en ? "truth" : "verdad"} ${num(sTruth, 2)}`}
            </SvgText>
            <polyline points={curve.map(([kv, s]) => `${cx(kv)},${cy(s)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            {curve.map(([kv, s]) => (
              <circle key={kv} cx={cx(kv)} cy={cy(s)} r={mode === 'kmeans' && kv === k ? 5.5 : 3.5} fill={mode === 'kmeans' && kv === k ? 'var(--viz-5)' : 'var(--viz-1)'} stroke="var(--viz-surface)" strokeWidth={1.5} />
            ))}
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'distances to own cluster ($a$)' : 'distancias a su propio cluster ($a$)'), color: 'var(--ink-2)', kind: 'line' },
          { label: (en ? 'distances to neighboring cluster ($b$)' : 'distancias al cluster vecino ($b$)'), color: 'var(--viz-5)', kind: 'dash' },
          { label: (en ? 'ground-truth partition silhouette (below)' : 'silhouette de la partición verdadera (abajo)'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
