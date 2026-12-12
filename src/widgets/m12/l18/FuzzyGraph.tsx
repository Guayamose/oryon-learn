import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, sqDists, fuzzyGraph, tsneConditional, fitScales, SvgText, panelTitle, TXT } from './lib';

/*
  Interactivo «El grafo difuso por dentro» de m12-l18.
  Pregunta: ¿qué pesos pone UMAP en el grafo de vecinos y en qué se diferencian de las afinidades de t-SNE?
  Modelo explícito: 80 puntos en el plano generados con rng(7): una nube densa (40 puntos, desviación 0.25), una dispersa
  (28 puntos, desviación 1.1) y un puente de 12 puntos entre ambas. Con n_neighbors = k, UMAP toma los k − 1 vecinos de
  cada punto, ρ_i = distancia al más cercano y σ_i por bisección hasta Σ_j exp(−(d_ij − ρ_i)/σ_i) = log2 k (como
  umap-learn); simetriza con la unión difusa μ = a + b − ab. t-SNE usa núcleos gaussianos sobre todos los puntos con
  perplejidad igual a k y simetriza con la media (p_{j|i} + p_{i|j})/2.
  El lector elige un punto (pasando por encima o tocando) y ve sus pesos; las barras comparan, vecino a vecino, los dos
  pesos dirigidos con su simetrización.
*/

const N_DENSE = 40;
const N_SPARSE = 28;
const N_BRIDGE = 12;
const PTS: [number, number][] = (() => {
  const r = rng(7);
  const out: [number, number][] = [];
  for (let i = 0; i < N_DENSE; i++) out.push([-2.2 + 0.25 * r.normal(), 0.2 * r.normal()]);
  for (let i = 0; i < N_SPARSE; i++) out.push([2.6 + 1.1 * r.normal(), 0.3 + 1.1 * r.normal()]);
  for (let i = 0; i < N_BRIDGE; i++) out.push([-1.6 + (3.2 * (i + 0.5)) / N_BRIDGE + 0.08 * r.normal(), -0.1 + 0.08 * r.normal()]);
  return out;
})();
const N = PTS.length;
const D2 = sqDists(PTS);

type Mode = 'dir' | 'union' | 'tsne';
const MODES: { value: Mode; label: string }[] = [
  { value: 'dir', label: 'UMAP dirigido' },
  { value: 'union', label: 'UMAP unión difusa' },
  { value: 'tsne', label: 't-SNE' },
];

const C_A = 'var(--viz-1)';
const C_B = 'var(--viz-2)';
const C_S = 'var(--viz-5)';

export default function FuzzyGraph({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [k, setK] = useState(8);
  const [mode, setMode] = useState<Mode>('dir');
  const [sel, setSel] = useState(N_DENSE + 3);

  const G = useMemo(() => fuzzyGraph(D2, N, k), [k]);
  const T = useMemo(() => tsneConditional(D2, N, k), [k]);

  const W = Math.max(260, w);
  const H = narrow ? 250 : 300;
  const { sx, sy, k: unit } = fitScales(PTS, W, H, 18);

  const row = G.rows[sel];
  // vecinos a mostrar en las barras: los k − 1 de i, más los que eligieron a i sin ser elegidos (unión)
  const incoming = useMemo(() => {
    const out: number[] = [];
    for (let j = 0; j < N; j++) if (j !== sel && G.A[j * N + sel] > 0 && G.A[sel * N + j] === 0) out.push(j);
    return out.sort((a, b) => D2[sel * N + a] - D2[sel * N + b]);
  }, [G, sel]);

  const bars = useMemo(() => {
    const js = mode === 'dir' ? row.nbr : mode === 'union' ? [...row.nbr, ...incoming] : row.nbr;
    return js.map((j) => {
      if (mode === 'tsne') {
        const a = T.Pc[sel * N + j];
        const b = T.Pc[j * N + sel];
        return { j, a, b, s: (a + b) / 2 };
      }
      const a = G.A[sel * N + j];
      const b = G.A[j * N + sel];
      return { j, a, b, s: a + b - a * b };
    });
  }, [mode, row, incoming, G, T, sel]);

  const degFuzzy = useMemo(() => {
    let s = 0;
    for (let j = 0; j < N; j++) s += G.Mu[sel * N + j];
    return s;
  }, [G, sel]);
  const nEdges = useMemo(() => {
    let c = 0;
    for (let j = 0; j < N; j++) if (G.Mu[sel * N + j] > 0) c++;
    return c;
  }, [G, sel]);
  const comps = useMemo(() => {
    const seen = new Int32Array(N).fill(-1);
    let c = 0;
    for (let s = 0; s < N; s++) {
      if (seen[s] >= 0) continue;
      const st = [s];
      seen[s] = c;
      while (st.length) {
        const u = st.pop()!;
        for (let v = 0; v < N; v++)
          if (seen[v] < 0 && G.Mu[u * N + v] > 0) {
            seen[v] = c;
            st.push(v);
          }
      }
      c++;
    }
    return c;
  }, [G]);
  const tsneMass = useMemo(() => {
    // fracción de la masa p_{·|i} que cae en los k − 1 vecinos de UMAP
    let s = 0;
    for (const j of row.nbr) s += T.Pc[sel * N + j];
    return s;
  }, [T, row, sel]);

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const py = ((e.clientY - box.top) / box.height) * H;
    let best = sel;
    let bd = Infinity;
    PTS.forEach((p, i) => {
      const d = (sx(p[0]) - px) ** 2 + (sy(p[1]) - py) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (bd < 30 * 30 && best !== sel) setSel(best);
  };

  // aristas de i según el modo
  const edges: { j: number; wt: number; color: string; dashed?: boolean }[] = [];
  if (mode === 'dir') row.nbr.forEach((j, t) => edges.push({ j, wt: row.w[t], color: C_A }));
  else if (mode === 'union') {
    for (let j = 0; j < N; j++) {
      const m = G.Mu[sel * N + j];
      if (m > 0) edges.push({ j, wt: m, color: G.A[sel * N + j] > 0 ? C_S : C_B, dashed: G.A[sel * N + j] === 0 });
    }
  } else {
    let mx = 0;
    for (let j = 0; j < N; j++) mx = Math.max(mx, T.Pc[sel * N + j] + T.Pc[j * N + sel]);
    for (let j = 0; j < N; j++) {
      const p = (T.Pc[sel * N + j] + T.Pc[j * N + sel]) / mx;
      if (p > 0.02) edges.push({ j, wt: p, color: C_S });
    }
  }

  const bg = mode === 'union' || mode === 'dir';
  const pi = PTS[sel];

  // barras
  const bw = W;
  const bh = narrow ? 150 : 160;
  const padL = 34;
  const padB = 22;
  const nb = bars.length;
  const slot = (bw - padL - 6) / Math.max(1, nb);
  const yMax = mode === 'tsne' ? Math.max(1e-9, ...bars.map((b) => Math.max(b.a, b.b, b.s))) * 1.1 : 1;
  const by = (v: number) => Math.round((bh - padB - (v / yMax) * (bh - padB - 10)) * 100) / 100;
  const barW = Math.max(2, Math.min(14, slot / 3.6));

  const sumW = row.w.reduce((s, x) => s + x, 0);

  return (
    <Widget
      onReset={() => {
        setK(8);
        setMode('dir');
        setSel(N_DENSE + 3);
      }}
      hint={en ? "Hover over or touch a point to see its weights. Compare a point in the dense cloud with one in the sparse cloud and change mode." : "Pasa por encima de un punto (o tócalo) para ver sus pesos. Compara un punto de la nube densa con uno de la dispersa y cambia de modo."}
      controls={
        <>
          <Segmented label={en ? "Weights" : "Pesos"} value={mode} options={en ? MODES.map((o) => ({ ...o, label: o.value === 'dir' ? 'UMAP directed' : o.value === 'union' ? 'UMAP fuzzy union' : o.label })) : MODES} onChange={setMode} />
          <Slider label={en ? "n_neighbors $k$ (and perplexity in t-SNE)" : "n_neighbors $k$ (y perplejidad en t-SNE)"} value={k} min={3} max={20} step={1} onChange={setK} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          {mode !== 'tsne' ? (
            <>
              <Readout label={en ? "$\\rho_i$ (distance to nearest neighbor)" : "$\\rho_i$ (distancia al vecino más cercano)"} value={num(row.rho, 3)} />
              <Readout label="$\sigma_i$" value={num(row.sigma, 3)} />
              <Readout label="$\sum_j w_{j\mid i}$ y $\log_2 k$" value={`${num(sumW, 3)} = ${num(Math.log2(k), 3)}`} />
              <Readout label={en ? "Edges of $i$ after union and degree $d_i = \\sum_j \\mu_{ij}$" : "Aristas de $i$ tras la unión y grado $d_i = \\sum_j \\mu_{ij}$"} value={`${nEdges}, ${num(degFuzzy, 2)}`} />
              <Readout label={en ? "Connected graph components" : "Componentes conexas del grafo"} value={String(comps)} emphasis={comps > 1} />
            </>
          ) : (
            <>
              <Readout label={en ? "Gaussian width $s_i$" : "Ancho gaussiano $s_i$"} value={num(T.s[sel], 3)} />
              <Readout label="$\sum_j p_{j\mid i}$" value="1" />
              <Readout label={`${en ? "Mass of" : "Masa de"} $p_{\\cdot\\mid i}$ ${en ? "in the" : "en los"} ${k - 1} ${en ? "UMAP neighbors" : "vecinos de UMAP"}`} value={`${num(100 * tsneMass, 1)} %`} />
            </>
          )}
          <Callout tone="info">
            <RichText
              text={
                mode === 'dir'
                  ? (en ? 'The nearest neighbor gets weight 1 (local connectivity). Each point measures distances on its own scale; when calibration reaches its target, weights sum to $\\log_2 k$. Ties or numerical limits can prevent exact calibration.' : 'El vecino más cercano recibe peso 1 (conectividad local). Cada punto mide distancias con su propia escala; cuando la calibración alcanza su objetivo, los pesos suman $\\log_2 k$. Los empates o límites numéricos pueden impedir la igualdad exacta.')
                  : mode === 'union'
                    ? (en ? 'Pink: $i$ chose $j$. Dashed orange: only $j$ chose $i$, and the union gives it weight $b$. Since $a + b - ab \\ge \\max(a, b)$, one choice suffices for the edge to exist. Lower $k$ to 3 and count components.' : 'Rosa: $i$ eligió a $j$. Naranja discontinuo: solo $j$ eligió a $i$, y la unión le da su peso $b$. Como $a + b - ab \\ge \\max(a, b)$, basta que uno de los dos se elija para que la arista exista. Baja $k$ a 3 y cuenta componentes.')
                    : (en ? 't-SNE distributes probability over all points (sum 1 per row) and symmetrizes by averaging, between $a$ and $b$. The nearest neighbor gets no fixed weight: in the dense cloud mass is spread across similar neighbors.' : 't-SNE reparte una probabilidad entre todos los puntos (suma 1 por fila) y simetriza con la media, que queda entre $a$ y $b$. El vecino más cercano no recibe un peso fijo: en la nube densa la masa se reparte entre muchos vecinos parecidos.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Point cloud with selected point’s weights" : "Nube de puntos con los pesos del punto elegido"} style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'pointer' }} onPointerMove={pick} onPointerDown={pick}>
          {bg &&
            mode === 'union' &&
            Array.from({ length: N }, (_, a) =>
              Array.from({ length: N - a - 1 }, (_, t) => {
                const b = a + 1 + t;
                const m = G.Mu[a * N + b];
                return m > 0 ? <line key={`${a}-${b}`} x1={sx(PTS[a][0])} y1={sy(PTS[a][1])} x2={sx(PTS[b][0])} y2={sy(PTS[b][1])} stroke="var(--ink-3)" strokeWidth={0.8} opacity={Math.round((0.12 + 0.35 * m) * 100) / 100} /> : null;
              }),
            )}
          {mode === 'dir' && (
            <>
              <circle cx={sx(pi[0])} cy={sy(pi[1])} r={Math.round(row.rho * unit * 100) / 100} fill="none" stroke="var(--ink-2)" strokeDasharray="3 3" />
              <circle cx={sx(pi[0])} cy={sy(pi[1])} r={Math.round((row.rho + row.sigma) * unit * 100) / 100} fill="none" stroke={C_A} strokeDasharray="6 4" opacity={0.7} />
            </>
          )}
          {edges.map((e) => (
            <line key={e.j} x1={sx(pi[0])} y1={sy(pi[1])} x2={sx(PTS[e.j][0])} y2={sy(PTS[e.j][1])} stroke={e.color} strokeWidth={Math.round((0.8 + 3.2 * e.wt) * 100) / 100} opacity={Math.round((0.25 + 0.7 * e.wt) * 100) / 100} strokeDasharray={e.dashed ? '4 3' : undefined} />
          ))}
          {PTS.map((p, i) => (
            <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i === sel ? 6 : 3.2} fill={i === sel ? 'var(--accent)' : 'var(--ink-2)'} opacity={i === sel ? 1 : 0.75} />
          ))}
          {mode === 'dir' && (
            <SvgText x={sx(pi[0]) + 8} y={sy(pi[1]) - Math.min(H / 2 - 20, (row.rho + row.sigma) * unit) - 4} color={C_A} size={10.5}>
              ρ + σ
            </SvgText>
          )}
        </svg>
        <div style={panelTitle}>
          <RichText
            text={
              mode === 'tsne'
                ? (en ? 'Neighbors of $i$ (nearest to farthest): $p_{j\\mid i}$, $p_{i\\mid j}$ and their mean $n\\,p_{ij}$' : 'Vecinos de $i$ (de más cercano a más lejano): $p_{j\\mid i}$, $p_{i\\mid j}$ y su media $n\\,p_{ij}$')
                : mode === 'union'
                  ? (en ? 'Neighbors of $i$ after union: $a = w_{j\\mid i}$, $b = w_{i\\mid j}$ and $\\mu_{ij} = a + b - ab$' : 'Vecinos de $i$ tras la unión: $a = w_{j\\mid i}$, $b = w_{i\\mid j}$ y $\\mu_{ij} = a + b - ab$')
                  : (en ? 'Directed weights $w_{j\\mid i} = \\exp(-(d_{ij} - \\rho_i)/\\sigma_i)$ for the $k - 1$ neighbors of $i$' : 'Pesos dirigidos $w_{j\\mid i} = \\exp(-(d_{ij} - \\rho_i)/\\sigma_i)$ de los $k - 1$ vecinos de $i$')
            }
          />
        </div>
        <svg viewBox={`0 0 ${bw} ${bh}`} width={bw} height={bh} role="img" aria-label={en ? "Weights of selected point’s neighbors" : "Pesos de los vecinos del punto elegido"} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={padL} x2={bw - 4} y1={by(f * yMax)} y2={by(f * yMax)} stroke="var(--viz-grid)" />
              <text x={padL - 4} y={by(f * yMax) + 3.5} textAnchor="end" style={TXT}>
                {mode === 'tsne' ? num(f * yMax, 2) : num(f, 1)}
              </text>
            </g>
          ))}
          {bars.map((b, t) => {
            const x0 = padL + t * slot + slot / 2;
            const isIn = mode === 'union' && t >= row.nbr.length;
            return (
              <g key={b.j}>
                {mode !== 'dir' && <rect x={Math.round((x0 - 1.5 * barW) * 100) / 100} y={by(b.a)} width={barW} height={Math.round((bh - padB - by(b.a)) * 100) / 100} fill={C_A} opacity={0.85} />}
                {mode !== 'dir' && <rect x={Math.round((x0 - 0.5 * barW) * 100) / 100} y={by(b.b)} width={barW} height={Math.round((bh - padB - by(b.b)) * 100) / 100} fill={C_B} opacity={0.85} />}
                <rect x={Math.round((x0 + (mode === 'dir' ? -barW : 0.5 * barW)) * 100) / 100} y={by(mode === 'dir' ? b.a : b.s)} width={mode === 'dir' ? 2 * barW : barW} height={Math.round((bh - padB - by(mode === 'dir' ? b.a : b.s)) * 100) / 100} fill={mode === 'dir' ? C_A : C_S} />
                {(!narrow || t % 2 === 0) && (
                  <text x={x0} y={bh - 7} textAnchor="middle" style={{ ...TXT, fontSize: 9.5, fill: isIn ? C_B : 'var(--viz-text)' }}>
                    {num(Math.sqrt(D2[sel * N + b.j]), 2)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={
            mode === 'dir'
              ? [
                  { label: '$w_{j\\mid i}$', color: C_A, kind: 'area' },
                  { label: (en ? 'circle $\\rho_i$ (weight 1) and $\\rho_i + \\sigma_i$ (weight $e^{-1}$)' : 'círculo $\\rho_i$ (peso 1) y $\\rho_i + \\sigma_i$ (peso $e^{-1}$)'), color: 'var(--ink-2)', kind: 'dash' },
                ]
              : mode === 'union'
                ? [
                    { label: '$a = w_{j\\mid i}$', color: C_A, kind: 'area' },
                    { label: '$b = w_{i\\mid j}$', color: C_B, kind: 'area' },
                    { label: '$\\mu_{ij} = a + b - ab$', color: C_S, kind: 'area' },
                  ]
                : [
                    { label: '$p_{j\\mid i}$', color: C_A, kind: 'area' },
                    { label: '$p_{i\\mid j}$', color: C_B, kind: 'area' },
                    { label: (en ? 'mean $(p_{j\\mid i} + p_{i\\mid j})/2$' : 'media $(p_{j\\mid i} + p_{i\\mid j})/2$'), color: C_S, kind: 'area' },
                  ]
          }
        />
        <div style={{ ...panelTitle, fontWeight: 400, color: 'var(--ink-3)' }}>
          <RichText text={mode === 'union' ? (en ? 'Below each bar, distance $d_{ij}$ in the plane; orange marks neighbors that only chose $i$.' : 'Bajo cada barra, la distancia $d_{ij}$ en el plano; en naranja, los vecinos que solo eligieron a $i$.') : (en ? 'Below each bar, distance $d_{ij}$ in the plane.' : 'Bajo cada barra, la distancia $d_{ij}$ en el plano.')} />
        </div>
      </div>
    </Widget>
  );
}
