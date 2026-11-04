import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, ControlGroup } from '@/widgets/kit';
import { useNarrow, useWidth, num, r2, rng, panelTitle, fitScales, fitScalesFree, CLUSTER_COLORS, divergingFill, matchLabels, SvgText } from './lib';
import { sqDists, buildGraph, components, normalizedSpectrum, njwRows, kmeans, ari, type GraphKind, type Pt } from './core';
import { moons, rings, ringBlobs, type Dataset } from './data';

/*
  Interactivo 1 de m12-l06: de lunas a nubes separables.
  Pregunta: ¿qué ven los autovectores del Laplaciano normalizado que k-means no ve en las coordenadas originales?
  Modelo explícito: tres conjuntos con semilla (data.ts). Se construye el grafo de similitud elegido con pesos gaussianos
  exp(-d^2 / (2 sigma^2)), se calcula el espectro completo de L_sym = I - D^{-1/2} W D^{-1/2} (core.ts, tred2/tql2), se
  pintan los autovectores de L_rw (v = D^{-1/2} u) sobre los puntos y la incrustación (v_2, v_3), y se agrupa con el
  algoritmo de Ng, Jordan y Weiss (filas de [u_1 ... u_k] normalizadas y k-means). Todo se recalcula en vivo.
*/

type DsKey = 'moons' | 'rings' | 'ringblobs';
type ColorMode = 'v2' | 'v3' | 'spec' | 'km';

const DATASETS: Record<DsKey, Dataset> = { moons: moons(), rings: rings(), ringblobs: ringBlobs() };
const D2S: Record<DsKey, Float64Array> = { moons: sqDists(DATASETS.moons.pts), rings: sqDists(DATASETS.rings.pts), ringblobs: sqDists(DATASETS.ringblobs.pts) };
const KM_RAW: Record<DsKey, number[]> = Object.fromEntries(
  (Object.keys(DATASETS) as DsKey[]).map((key) => [key, kmeans(DATASETS[key].pts.map((p) => [p[0], p[1]]), DATASETS[key].k, rng(11).uniform).labels]),
) as Record<DsKey, number[]>;

const INIT = { ds: 'moons' as DsKey, kind: 'knn' as GraphKind, k: 8, eps: 0.2, logSigma: Math.log10(0.3), color: 'v2' as ColorMode };
const MAX_EDGES = 2500;

export default function SpectralEmbeddingExplorer() {
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [ds, setDs] = useState<DsKey>(INIT.ds);
  const [kind, setKind] = useState<GraphKind>(INIT.kind);
  const [k, setK] = useState(INIT.k);
  const [eps, setEps] = useState(INIT.eps);
  const [logSigma, setLogSigma] = useState(INIT.logSigma);
  const [color, setColor] = useState<ColorMode>(INIT.color);
  const sigma = 10 ** logSigma;
  const data = DATASETS[ds];
  const n = data.pts.length;

  const res = useMemo(() => {
    const G = buildGraph(D2S[ds], n, kind, { k, eps, sigma });
    const comp = components(G.W, n);
    const sp = normalizedSpectrum(G.W, n, Math.max(3, data.k));
    const Y = njwRows(sp.U, data.k);
    const lab = kmeans(Y, data.k, rng(7).uniform).labels;
    const drawn = G.edges.length > MAX_EDGES ? [...G.edges].sort((a, b) => b[2] - a[2]).slice(0, MAX_EDGES) : G.edges;
    return { G, comp, sp, lab: matchLabels(lab, data.group, data.k), ariSpec: ari(lab, data.group), drawn };
  }, [ds, kind, k, eps, sigma, n, data]);

  const ariKm = ari(KM_RAW[ds], data.group);
  const kmLab = matchLabels(KM_RAW[ds], data.group, data.k);

  const gap = 12;
  const W1 = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) / 2);
  const H = narrow ? 230 : 270;
  const { sx, sy } = useMemo(() => fitScales(data.pts, W1, H, 12), [data, W1, H]);
  const emb: Pt[] = useMemo(() => Array.from({ length: n }, (_, i) => [res.sp.Vrw[1][i], res.sp.Vrw[2][i]] as Pt), [res, n]);
  const es = useMemo(() => fitScalesFree(emb, W1, H, 16), [emb, W1, H]);

  const vShow = color === 'v3' ? res.sp.Vrw[2] : res.sp.Vrw[1];
  const vScale = Math.max(...Array.from(vShow, Math.abs));
  const fillOf = (i: number): { fill: string; opacity: number } => {
    if (color === 'spec') return { fill: CLUSTER_COLORS[res.lab[i]], opacity: 1 };
    if (color === 'km') return { fill: CLUSTER_COLORS[kmLab[i]], opacity: 1 };
    return divergingFill(vShow[i], vScale);
  };

  const lam = res.sp.values;
  const c = res.comp.count;
  let msg: string;
  if (c > data.k)
    msg = `El grafo se ha roto en ${c} componentes: hay ${c} autovalores nulos y los primeros autovectores son indicadoras de trozos, no de los ${data.k} grupos. Sube $k$, $\\varepsilon$ o $\\sigma$.`;
  else if (c === data.k)
    msg = `El grafo tiene exactamente ${c} componentes, una por grupo: $\\lambda_1 = \\dots = \\lambda_{${c}} = 0$ y los autovectores son constantes a trozos. Es el caso ideal.`;
  else if (res.ariSpec > 0.95)
    msg = `Grafo conexo, pero las aristas entre grupos son pocas o débiles: $\\lambda_2$ es pequeño y $v_2$ casi constante en cada grupo. En la incrustación, los grupos son nubes separadas.`;
  else
    msg = `Demasiadas aristas fuertes entre grupos: $v_2$ ya no es constante en cada grupo y el corte espectral mezcla los grupos (ARI ${num(res.ariSpec, 2)}). Baja $\\sigma$ o usa un grafo de vecinos.`;

  const reset = () => {
    setDs(INIT.ds);
    setKind(INIT.kind);
    setK(INIT.k);
    setEps(INIT.eps);
    setLogSigma(INIT.logSigma);
    setColor(INIT.color);
  };

  const colorLabel = color === 'v2' ? 'v_2' : color === 'v3' ? 'v_3' : color === 'spec' ? '' : '';

  return (
    <Widget
      onReset={reset}
      hint="Cambia el grafo y su escala y mira tres cosas a la vez: cuántas componentes tiene, cómo se pinta $v_2$ sobre los puntos y si las nubes de la derecha siguen separadas."
      controls={
        <>
          <Segmented
            label="Datos"
            value={ds}
            options={[
              { value: 'moons', label: 'Lunas' },
              { value: 'rings', label: 'Anillos' },
              { value: 'ringblobs', label: 'Anillo y nubes' },
            ]}
            onChange={(v) => setDs(v as DsKey)}
          />
          <ControlGroup title="Grafo de similitud">
            <Segmented
              label="Construcción"
              value={kind}
              options={[
                { value: 'knn', label: 'k vecinos' },
                { value: 'mutual', label: 'mutuos' },
                { value: 'eps', label: 'ε' },
                { value: 'full', label: 'completo' },
              ]}
              onChange={(v) => setKind(v as GraphKind)}
            />
            {(kind === 'knn' || kind === 'mutual') && <Slider label="Vecinos $k$" value={k} min={2} max={20} step={1} onChange={setK} format={(v) => String(v)} />}
            {kind === 'eps' && <Slider label="Radio $\varepsilon$" value={eps} min={0.05} max={0.6} step={0.01} onChange={setEps} format={(v) => num(v, 2)} />}
            <Slider label="Escala $\sigma$ de los pesos" value={logSigma} min={-1.7} max={0.5} step={0.02} onChange={setLogSigma} format={(v) => num(10 ** v, 3)} color="var(--viz-5)" />
          </ControlGroup>
          <Segmented
            label="Color de los puntos"
            value={color}
            options={[
              { value: 'v2', label: 'v₂' },
              { value: 'v3', label: 'v₃' },
              { value: 'spec', label: 'espectral' },
              { value: 'km', label: 'k-means' },
            ]}
            onChange={(v) => setColor(v as ColorMode)}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Aristas / componentes conexas" value={`${res.G.edges.length} / ${c}`} />
          <Readout label="$\lambda_2$ de $L_{\mathrm{sym}}$" value={num(Math.max(0, lam[1]), 4)} />
          <Readout label="$\lambda_3$ y $\lambda_4$" value={`${num(Math.max(0, lam[2]), 4)}  ${num(Math.max(0, lam[3]), 4)}`} />
          <Readout label={`ARI espectral (NJW, $k = ${data.k}$)`} value={num(res.ariSpec, 3)} color="var(--viz-3)" emphasis />
          <Readout label="ARI de k-means sobre los puntos" value={num(ariKm, 3)} color="var(--viz-8)" />
          <Callout tone={res.ariSpec > 0.95 ? 'info' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText
              text={
                color === 'spec'
                  ? 'Puntos y grafo; color: clusters espectrales'
                  : color === 'km'
                    ? 'Puntos y grafo; color: k-means sobre las coordenadas'
                    : `Puntos y grafo; color: valor de $${colorLabel}$`
              }
            />
          </div>
          <svg viewBox={`0 0 ${W1} ${H}`} width={W1} height={H} role="img" aria-label="Datos con el grafo de similitud y los puntos coloreados" style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {res.drawn.map(([i, j, wt], e) => (
                <line key={e} x1={sx(data.pts[i][0])} y1={sy(data.pts[i][1])} x2={sx(data.pts[j][0])} y2={sy(data.pts[j][1])} stroke="var(--ink-3)" strokeWidth={0.8} opacity={r2(0.08 + 0.32 * wt)} />
              ))}
            </g>
            {data.pts.map((p, i) => {
              const f = fillOf(i);
              return <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3.4} fill={f.fill} fillOpacity={f.opacity} stroke="var(--ink-3)" strokeWidth={0.5} strokeOpacity={0.6} />;
            })}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text="Incrustación espectral $(v_2, v_3)$; color: clusters espectrales" />
          </div>
          <svg viewBox={`0 0 ${W1} ${H}`} width={W1} height={H} role="img" aria-label="Incrustación espectral en los autovectores segundo y tercero" style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              <rect x={0.5} y={0.5} width={W1 - 1} height={H - 1} fill="none" stroke="var(--viz-grid)" />
              <line x1={es.sx(0)} x2={es.sx(0)} y1={6} y2={H - 6} stroke="var(--viz-axis)" strokeWidth={1} strokeDasharray="3 3" />
              <line x1={6} x2={W1 - 6} y1={es.sy(0)} y2={es.sy(0)} stroke="var(--viz-axis)" strokeWidth={1} strokeDasharray="3 3" />
            </g>
            {emb.map((p, i) => (
              <circle key={i} cx={es.sx(p[0])} cy={es.sy(p[1])} r={3.2} fill={CLUSTER_COLORS[res.lab[i]]} fillOpacity={0.75} stroke="var(--viz-surface)" strokeWidth={0.6} />
            ))}
            <SvgText x={W1 - 8} y={H - 8} anchor="end" color="var(--ink-2)">
              v₂ →
            </SvgText>
            <SvgText x={8} y={16} color="var(--ink-2)">
              ↑ v₃
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={
          color === 'v2' || color === 'v3'
            ? [
                { label: `valor positivo de $${colorLabel}$`, color: 'var(--viz-2)', kind: 'dot' },
                { label: `valor negativo de $${colorLabel}$ (intensidad: magnitud)`, color: 'var(--viz-1)', kind: 'dot' },
                { label: 'arista del grafo (opacidad: peso)', color: 'var(--ink-3)', kind: 'line' },
              ]
            : [
                { label: 'cluster 1', color: CLUSTER_COLORS[0], kind: 'dot' },
                { label: 'cluster 2', color: CLUSTER_COLORS[1], kind: 'dot' },
                ...(data.k > 2 ? [{ label: 'cluster 3', color: CLUSTER_COLORS[2], kind: 'dot' as const }] : []),
                { label: 'arista del grafo (opacidad: peso)', color: 'var(--ink-3)', kind: 'line' },
              ]
        }
      />
    </Widget>
  );
}
