import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, fitScales, panelTitle, GROUP_COLORS, TXT } from './lib';
import { UmapFullRun, decodeDigits, sqDists, fuzzyGraph, pca2, knnFromD2, knnRecall, separation, nuStar } from './umapMath';
import { DIGITS, LABELS } from './spectrumData';
import { EDGES, N_POINTS, DEG_MEDIAN } from './effData';

/*
  Interactivo «La pérdida que realmente se optimiza» de m12-l18.
  Pregunta: ¿cuánto repele UMAP de verdad, comparado con lo que dice su pérdida nominal?
  Modo «Simulación» (modelo explícito): 500 dígitos (50 por clase), grafo difuso de UMAP con n_neighbors = 15 calculado
  aquí (umapMath.fuzzyGraph), inicialización PCA escalada a coordenada máxima 10 y 500 iteraciones de descenso por
  gradiente completo (UmapFullRun, a = b = 1) de Σ_{i<j} μ_ij(−log Φ) + r_ij(−log(1 − Φ)), con la repulsión nominal
  r = 1 − μ o la efectiva de Damrich y Hamprecht (2021), r = (d_i + d_j) m/(2n), que es lo que el muestreo negativo de
  umap-learn aplica en esperanza. Lecturas: pesos totales, separación entre clases (distancia media entre centroides /
  radio medio) y fracción de los 10 vecinos conservados.
  Modo «Medido en umap-learn»: 700 aristas (μ_ij, ν_ij) de una ejecución real sobre los 1797 dígitos (effData.ts), con la
  diagonal ν = μ (óptimo de la pérdida nominal) y la curva ν* = μ/(μ + r) del óptimo de la pérdida efectiva para el grado
  mediano medido.
*/

const MS = [1, 2, 5, 10, 20, 50, 100];
type Rep = 'nominal' | 'eff';
type View = 'sim' | 'real';

let prepCache: ReturnType<typeof prepare> | null = null;
function prepare() {
  const X = decodeDigits(DIGITS);
  const n = X.length;
  const D2 = sqDists(X);
  const G = fuzzyGraph(D2, n, 15);
  const deg = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) deg[i] += G.Mu[i * n + j];
  let att = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) att += G.Mu[i * n + j];
  const pc = pca2(X);
  const mx = Math.max(...pc.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
  const init = pc.map((p) => [(10 * p[0]) / mx, (10 * p[1]) / mx] as [number, number]);
  return { n, Mu: G.Mu, deg, att, init, nb: knnFromD2(D2, n, 10) };
}
const getPrep = () => (prepCache ??= prepare());

export default function EffectiveLoss({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [view, setView] = useState<View>('sim');
  const [rep, setRep] = useState<Rep>('eff');
  const [mi, setMi] = useState(2);
  const [pts, setPts] = useState<[number, number][] | null>(null);
  const [iter, setIter] = useState(0);
  const [res, setRes] = useState<{ sep: number; rec: number } | null>(null);
  const runRef = useRef<UmapFullRun | null>(null);
  const m = MS[mi];

  // se prepara después de montar, para que el HTML del servidor y el primer render del cliente coincidan
  const [prep, setPrep] = useState<ReturnType<typeof prepare> | null>(null);
  useEffect(() => setPrep(getPrep()), []);

  const R = useMemo(() => {
    if (!prep) return null;
    const { n, Mu, deg } = prep;
    const out = new Float64Array(n * n);
    let tot = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        out[i * n + j] = rep === 'nominal' ? 1 - Mu[i * n + j] : ((deg[i] + deg[j]) * m) / (2 * n);
        if (j > i) tot += out[i * n + j];
      }
    return { R: out, tot };
  }, [prep, rep, m]);

  useEffect(() => {
    if (!prep || !R || view !== 'sim') return;
    const run = new UmapFullRun(prep.Mu, R.R, prep.n, prep.init);
    runRef.current = run;
    setRes(null);
    let raf = 0;
    const tick = () => {
      if (runRef.current !== run) return;
      run.step(20);
      const Y = run.points();
      setPts(Y);
      setIter(run.it);
      if (run.done) {
        setRes({ sep: separation(Y, LABELS, 10), rec: knnRecall(prep.nb, Y, 10) });
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [prep, R, view]);

  const W = Math.max(260, w);
  const H = narrow ? 290 : 340;

  // modo medido
  const rMed = (DEG_MEDIAN * m) / N_POINTS; // (d_i + d_j) m / (2n) con d_i = d_j = mediana
  const fracNu = EDGES.filter((e) => e[1] > 0.5).length / EDGES.length;
  const fracMu = EDGES.filter((e) => e[0] > 0.5).length / EDGES.length;
  const medOf = (a: number[]) => {
    const s = a.slice().sort((x, y) => x - y);
    return s[Math.floor(s.length / 2)];
  };
  const medMu = medOf(EDGES.map((e) => e[0]));
  const medNu = medOf(EDGES.map((e) => e[1]));
  const medStar = medOf(EDGES.map((e) => nuStar(e[0], (e[2] * m) / N_POINTS)));

  const padL = 46;
  const padB = 30;
  const sxm = (v: number) => Math.round((padL + v * (W - padL - 10)) * 100) / 100;
  const sym = (v: number) => Math.round((H - padB - v * (H - padB - 10)) * 100) / 100;
  const curve = Array.from({ length: 101 }, (_, t) => {
    const mu = t / 100;
    return `${sxm(mu)},${sym(nuStar(mu, rMed))}`;
  }).join(' ');

  return (
    <Widget
      onReset={() => {
        setView('sim');
        setRep('eff');
        setMi(2);
      }}
      hint={en ? "In “Simulation”, switch between nominal and effective repulsion and adjust m. In “Measured”, compare each edge with the diagonal ν = μ." : "En «Simulación», alterna entre la repulsión nominal y la efectiva y mueve m. En «Medido», compara cada arista con la diagonal ν = μ."}
      controls={
        <>
          <Segmented
            label={en ? "View" : "Vista"}
            value={view}
            options={[
              { value: 'sim', label: (en ? 'Simulation' : 'Simulación') },
              { value: 'real', label: (en ? 'Measured in umap-learn' : 'Medido en umap-learn') },
            ]}
            onChange={setView}
          />
          {view === 'sim' && (
            <Segmented
              label={en ? "Repulsion" : "Repulsión"}
              value={rep}
              options={[
                { value: 'nominal', label: 'nominal 1 − μ' },
                { value: 'eff', label: (en ? 'effective' : 'efectiva') },
              ]}
              onChange={setRep}
            />
          )}
          <Slider label={en ? "Negative samples $m$" : "Muestras negativas $m$"} value={mi} min={0} max={MS.length - 1} step={1} onChange={(v) => setMi(Math.round(v))} format={(v) => String(MS[Math.round(v)])} disabled={view === 'sim' && rep === 'nominal'} />
        </>
      }
      readouts={
        view === 'sim' ? (
          <>
            <Readout label={en ? "Total attraction $\\sum_{i<j}\\mu_{ij}$" : "Atracción total $\\sum_{i<j}\\mu_{ij}$"} value={prep ? num(prep.att, 0) : '…'} />
            <Readout label={en ? "Total repulsion $\\sum_{i<j} r_{ij}$" : "Repulsión total $\\sum_{i<j} r_{ij}$"} value={R ? num(R.tot, 0) : '…'} />
            <Readout label={en ? "Repulsion / attraction" : "Repulsión / atracción"} value={R && prep ? num(R.tot / prep.att, 2) : '…'} emphasis />
            <Readout label={en ? "Iteration" : "Iteración"} value={`${iter} / 500`} />
            <Readout label={en ? "Class separation" : "Separación entre clases"} value={res ? num(res.sep, 2) : '…'} />
            <Readout label={en ? "Neighbors preserved (10)" : "Vecinos conservados (10)"} value={res ? num(res.rec, 3) : '…'} />
            <Callout tone="info">
              <RichText
                text={
                  rep === 'nominal'
                    ? (en ? 'Nominal loss distributes repulsion $1 - \\mu_{ij} \\approx 1$ over nearly all pairs: with 500 points, about 16 times more than negative sampling with $m = 5$, and the difference grows with $n$ (nominal as $n^2$, effective as $n$). In this simulation classes are looser and less separated.' : 'La pérdida nominal reparte repulsión $1 - \\mu_{ij} \\approx 1$ entre casi todos los pares: con estos 500 puntos, unas 16 veces más que el muestreo negativo con $m = 5$, y la diferencia crece con $n$ (la nominal crece como $n^2$; la efectiva, como $n$). En esta simulación las clases quedan más sueltas y menos separadas.')
                    : (en ? 'In the symmetric model, total repulsion is almost exactly $m$ times attraction regardless of $n$. In this simulation classes compact with little repulsion; for large $m$ the result becomes closer to nominal.' : 'En el modelo simétrico la repulsión total es casi exactamente $m$ veces la atracción, sea cual sea $n$. En esta simulación las clases se compactan con poca repulsión; con $m$ grande el resultado se acerca al nominal.')
                }
              />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={en ? "Median of $\\mu_{ij}$ on edges" : "Mediana de $\\mu_{ij}$ en las aristas"} value={num(medMu, 3)} />
            <Readout label={en ? "Median of $\\nu_{ij}$ measured" : "Mediana de $\\nu_{ij}$ medida"} value={num(medNu, 3)} emphasis />
            <Readout label={`${en ? "Median of" : "Mediana de"} $\\nu^*_{ij}$ ${en ? "with" : "con"} $m = ${m}$`} value={num(medStar, 3)} />
            <Readout label={en ? "Edges with $\\mu > 0.5$ / with $\\nu > 0.5$" : "Aristas con $\\mu > 0.5$ / con $\\nu > 0.5$"} value={`${num(100 * fracMu, 1)} % / ${num(100 * fracNu, 1)} %`} />
            <Callout tone="info">
              <RichText text={en ? `Nominal loss is minimized at $\\nu_{ij} = \\mu_{ij}$ (the diagonal), and in this run many edges lie above it. The idealized isolated-pair optimum is $\\nu^* = \\mu/(\\mu + r)$, near 1 only when $r \\ll \\mu$ with $r = (d_i + d_j)m/(2n)$, here $\\approx ${num(rMed, 4)}$ for median degree ${num(DEG_MEDIAN, 2)} and $n = ${N_POINTS}$.` : `La pérdida nominal se minimiza con $\\nu_{ij} = \\mu_{ij}$ (la diagonal), y en esta ejecución muchas aristas quedan por encima. El óptimo idealizado por par es $\\nu^* = \\mu/(\\mu + r)$, cercano a 1 solo si $r \\ll \\mu$ con $r = (d_i + d_j)m/(2n)$, aquí $\\approx ${num(rMed, 4)}$ para el grado mediano ${num(DEG_MEDIAN, 2)} y $n = ${N_POINTS}$.`} />
            </Callout>
          </>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        {view === 'sim' ? (
          <>
            <div style={panelTitle}>
              <RichText text={rep === 'nominal' ? (en ? 'Full gradient of nominal loss (500 digits, $a = b = 1$)' : 'Gradiente completo de la pérdida nominal (500 dígitos, $a = b = 1$)') : `${en ? "Full gradient of effective loss with" : "Gradiente completo de la pérdida efectiva con"} $m = ${m}$ (${en ? "500 digits" : "500 dígitos"}, $a = b = 1$)`} />
            </div>
            {pts ? (
              (() => {
                const { sx, sy } = fitScales(pts, W, H, 10);
                return (
                  <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Digit embedding" : "Incrustación de los dígitos"} style={{ display: 'block', maxWidth: '100%' }}>
                    <rect x={0.5} y={0.5} width={W - 1} height={H - 1} fill="none" stroke="var(--viz-grid)" />
                    {pts.map((p, i) => (
                      <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={narrow ? 2.2 : 2.6} fill={GROUP_COLORS[LABELS[i]]} opacity={0.85} />
                    ))}
                  </svg>
                );
              })()
            ) : (
              <div style={{ height: H, border: '1px dashed var(--viz-grid)' }} />
            )}
            <Legend items={Array.from({ length: 10 }, (_, c) => ({ label: String(c), color: GROUP_COLORS[c], kind: 'dot' as const }))} />
          </>
        ) : (
          <>
            <div style={panelTitle}>
              <RichText text={en ? "Each point is an edge in the 1,797-digit graph: high-dimensional weight $\\mu_{ij}$ versus $\\nu_{ij}$ in the final embedding" : "Cada punto es una arista del grafo de los 1797 dígitos: peso $\\mu_{ij}$ en alta dimensión frente a $\\nu_{ij}$ en la incrustación final"} />
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "High-dimensional weights versus embedding similarities" : "Pesos de alta dimensión frente a similitudes en la incrustación"} style={{ display: 'block', maxWidth: '100%' }}>
              {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                <g key={v}>
                  <line x1={padL} x2={W - 10} y1={sym(v)} y2={sym(v)} stroke="var(--viz-grid)" />
                  <line x1={sxm(v)} x2={sxm(v)} y1={10} y2={H - padB} stroke="var(--viz-grid)" />
                  <text x={padL - 4} y={sym(v) + 3.5} textAnchor="end" style={TXT}>
                    {num(v, 2)}
                  </text>
                  <text x={sxm(v)} y={H - padB + 13} textAnchor="middle" style={TXT}>
                    {num(v, 2)}
                  </text>
                </g>
              ))}
              <text x={(W + padL) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fontWeight: 600 }}>
                μ (grafo difuso)
              </text>
              <text x={10} y={(H - padB) / 2} textAnchor="middle" transform={`rotate(-90 10 ${(H - padB) / 2})`} style={{ ...TXT, fontWeight: 600 }}>
                ν (incrustación)
              </text>
              {EDGES.map((e, t) => (
                <circle key={t} cx={sxm(e[0])} cy={sym(e[1])} r={2.2} fill="var(--viz-1)" opacity={0.45} />
              ))}
              <line x1={sxm(0)} y1={sym(0)} x2={sxm(1)} y2={sym(1)} stroke="var(--ink-2)" strokeWidth={1.75} strokeDasharray="5 4" />
              <polyline points={curve} fill="none" stroke="var(--viz-8)" strokeWidth={2.5} />
            </svg>
            <Legend
              items={[
                { label: (en ? 'measured edge $(\\mu_{ij}, \\nu_{ij})$' : 'arista medida $(\\mu_{ij}, \\nu_{ij})$'), color: 'var(--viz-1)', kind: 'dot' },
                { label: (en ? 'nominal optimum $\\nu = \\mu$' : 'óptimo nominal $\\nu = \\mu$'), color: 'var(--ink-2)', kind: 'dash' },
                { label: `${en ? "effective optimum" : "óptimo efectivo"} $\\nu^* = \\mu/(\\mu + r)$, $m = ${m}$`, color: 'var(--viz-8)' },
              ]}
            />
          </>
        )}
      </div>
    </Widget>
  );
}
