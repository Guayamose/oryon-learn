import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, panelTitle, fitScales, scaleOf, linearTicks, CLUSTER_COLORS, matchLabels, SvgText, TXT } from './lib';
import { sqDists, buildGraph, normalizedSpectrum, njwRows, kmeans, ari, type GraphKind } from './core';
import { threeBlobsNoise, threeBlobs } from './data';

/*
  Interactivo 3 de m12-l06: el eigengap se cierra.
  Pregunta: ¿cuándo dice el espectro cuántos grupos hay, y cuándo deja de decirlo?
  Modelo explícito: tres nubes gaussianas de desviación 1 y 50 puntos (data.ts) con centros en un triángulo equilátero de
  lado s. Grafo completo con sigma = 1 o de 10 vecinos (simétrico) con los mismos pesos gaussianos. Se calculan los 10
  primeros autovalores de L_sym (core.ts) y la heurística elige k en {1, ..., 6} con el mayor salto lambda_{k+1} - lambda_k.
  El agrupamiento es el de Ng, Jordan y Weiss con k = 3.
*/

const Z = threeBlobsNoise();
const KMAX = 6;
const NB = 10;
const INIT = { side: 6, kind: 'full' as GraphKind };

export default function EigengapSpectrum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [side, setSide] = useState(INIT.side);
  const [kind, setKind] = useState<GraphKind>(INIT.kind);

  const r = useMemo(() => {
    const ds = threeBlobs(Z, side);
    const n = ds.pts.length;
    const G = buildGraph(sqDists(ds.pts), n, kind, { k: 10, eps: 0, sigma: 1 });
    const sp = normalizedSpectrum(G.W, n, 3);
    const lam = Array.from(sp.values.slice(0, NB + 1), (x) => Math.max(0, x));
    let kh = 1;
    let g = -1;
    for (let j = 1; j <= KMAX; j++) {
      const gg = lam[j] - lam[j - 1];
      if (gg > g) {
        g = gg;
        kh = j;
      }
    }
    const lab = kmeans(njwRows(sp.U, 3), 3, rng(7).uniform).labels;
    return { ds, lam, kh, gap: g, ari: ari(lab, ds.group), lab: matchLabels(lab, ds.group, 3) };
  }, [side, kind]);

  const gap = 12;
  const Wa = narrow ? Math.max(240, w) : Math.floor((Math.max(240, w) - gap) * 0.45);
  const Wb = narrow ? Math.max(240, w) : Math.max(200, Math.max(240, w) - gap - Wa);
  const H = narrow ? 220 : 260;
  // marco fijo para los puntos: el del triángulo más separado, así se ve cómo se acercan las nubes
  const frame = useMemo(() => threeBlobs(Z, 10).pts, []);
  const { sx, sy } = useMemo(() => fitScales(frame, Wa, H, 10), [frame, Wa, H]);

  const mg = { l: 40, r: 10, t: 14, b: 30 };
  const yMax = Math.max(0.2, Math.min(2, r.lam[NB - 1] * 1.12));
  const bx = scaleOf(0.5, NB + 0.5, mg.l, Wb - mg.r);
  const by = scaleOf(0, yMax, H - mg.b, mg.t);
  const ticks = linearTicks(0, yMax, 4);
  const bw = Math.max(4, (bx(2) - bx(1)) * 0.56);

  const reset = () => {
    setSide(INIT.side);
    setKind(INIT.kind);
  };

  const msg =
    r.kh === 3
      ? (en ? `The first three eigenvalues are small and the gap $\\lambda_4 - \\lambda_3 = ${num(r.lam[3] - r.lam[2], 3)}$ is the largest candidate: the heuristic succeeds, $\\hat k = 3$.` : `Los tres primeros autovalores son pequeños y el salto $\\lambda_4 - \\lambda_3 = ${num(r.lam[3] - r.lam[2], 3)}$ es el mayor de los candidatos: la heurística acierta, $\\hat k = 3$.`)
      : (en ? `The largest gap between $k = 1$ and ${KMAX} is now after $\\lambda_{${r.kh}}$: the heuristic proposes $\\hat k = ${r.kh}$ and no longer identifies the three groups. ${r.ari > 0.8 ? (en ? "Clustering with $k = 3$ fixed by hand still works: selecting $k$ fails before clustering." : 'El agrupamiento con $k = 3$ fijado a mano todavía funciona: elegir $k$ falla antes que agrupar.') : (en ? "Even fixing $k = 3$ does not recover the groups." : 'Y ni siquiera fijando $k = 3$ se recuperan los grupos.')}` : `El mayor salto entre $k = 1$ y ${KMAX} está ahora tras $\\lambda_{${r.kh}}$: la heurística propone $\\hat k = ${r.kh}$ y ya no identifica los tres grupos. ${r.ari > 0.8 ? (en ? "Clustering with $k = 3$ fixed by hand still works: selecting $k$ fails before clustering." : 'El agrupamiento con $k = 3$ fijado a mano todavía funciona: elegir $k$ falla antes que agrupar.') : (en ? "Even fixing $k = 3$ does not recover the groups." : 'Y ni siquiera fijando $k = 3$ se recuperan los grupos.')}`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Slowly bring the three clouds closer and watch both the gap after $\\lambda_3$ and ARI: which fails first? Then switch to 10 neighbors and inspect deeper spectral gaps." : "Acerca las tres nubes despacio y vigila a la vez el hueco tras $\\lambda_3$ y el ARI: ¿qué se estropea antes? Después cambia a 10 vecinos y fíjate en los saltos más profundos del espectro."}
      controls={
        <>
          <Slider label={en ? "Side length of the triangle of centers $s$ (in standard deviations)" : "Lado del triángulo de centros $s$ (en desviaciones)"} value={side} min={0.5} max={10} step={0.1} onChange={setSide} format={(v) => num(v, 1)} color="var(--viz-5)" />
          <Segmented
            label={en ? "Graph" : "Grafo"}
            value={kind}
            options={[
              { value: 'full', label: (en ? "full, $\\sigma = 1$" : 'completo, $\\sigma = 1$') },
              { value: 'knn', label: (en ? "10 neighbors" : '10 vecinos') },
            ]}
            onChange={(v) => setKind(v as GraphKind)}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda_2,\ \lambda_3,\ \lambda_4$" value={`${num(r.lam[1], 3)}, ${num(r.lam[2], 3)}, ${num(r.lam[3], 3)}`} />
          <Readout label="Eigengap $\lambda_4 - \lambda_3$" value={num(r.lam[3] - r.lam[2], 3)} color="var(--viz-3)" />
          <Readout label={(en ? `$\\hat k$ (largest gap, $k \\le ${KMAX}$)` : `$\\hat k$ (mayor salto, $k \\le ${KMAX}$)`)} value={String(r.kh)} color={r.kh === 3 ? 'var(--viz-3)' : 'var(--viz-8)'} emphasis />
          <Readout label={en ? "NJW ARI with $k = 3$" : "ARI de NJW con $k = 3$"} value={num(r.ari, 3)} />
          <Callout tone={r.kh === 3 ? 'good' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${Wa}fr) minmax(0, ${Wb}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Three clouds; color: NJW clusters with $k = 3$" : "Tres nubes; color: clusters de NJW con $k = 3$"} />
          </div>
          <svg viewBox={`0 0 ${Wa} ${H}`} width={Wa} height={H} role="img" aria-label={en ? "Three Gaussian clouds colored by cluster" : "Tres nubes gaussianas coloreadas por cluster"} style={{ display: 'block', maxWidth: '100%' }}>
            {r.ds.pts.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3} fill={CLUSTER_COLORS[r.lab[i]]} fillOpacity={0.8} stroke="var(--viz-surface)" strokeWidth={0.5} />
            ))}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `The first ${NB} eigenvalues of $L_{\\mathrm{sym}}$; green: largest gap with $k \\le ${KMAX}$` : `Los ${NB} primeros autovalores de $L_{\\mathrm{sym}}$; en verde, el mayor salto con $k \\le ${KMAX}$`)} />
          </div>
          <svg viewBox={`0 0 ${Wb} ${H}`} width={Wb} height={H} role="img" aria-label={en ? "Laplacian spectrum" : "Espectro del Laplaciano"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {ticks.map((t, i) => (
                <g key={i}>
                  <line x1={mg.l} x2={Wb - mg.r} y1={by(t.v)} y2={by(t.v)} stroke="var(--viz-grid)" />
                  <text x={mg.l - 5} y={by(t.v) + 3.8} textAnchor="end" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={Wb - mg.r} y1={H - mg.b} y2={H - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {Array.from({ length: NB }, (_, j) => (
                <text key={j} x={bx(j + 1)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                  {j + 1}
                </text>
              ))}
              <text x={(mg.l + Wb - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                índice j del autovalor λⱼ
              </text>
            </g>
            {r.lam.slice(0, NB).map((v, j) => (
              <rect key={j} x={bx(j + 1) - bw / 2} y={by(Math.min(v, yMax))} width={bw} height={Math.max(0.5, H - mg.b - by(Math.min(v, yMax)))} fill={j < r.kh ? 'var(--viz-1)' : 'var(--ink-3)'} opacity={j < r.kh ? 0.9 : 0.5} />
            ))}
            {/* salto elegido */}
            <line x1={bx(r.kh + 0.5)} x2={bx(r.kh + 0.5)} y1={by(r.lam[r.kh - 1])} y2={by(Math.min(r.lam[r.kh], yMax))} stroke="var(--viz-3)" strokeWidth={3} />
            <line x1={bx(r.kh) - bw / 2} x2={bx(r.kh + 1) + bw / 2} y1={by(r.lam[r.kh - 1])} y2={by(r.lam[r.kh - 1])} stroke="var(--viz-3)" strokeWidth={1} strokeDasharray="3 3" />
            <SvgText x={bx(r.kh + 0.5)} y={Math.max(mg.t + 10, by(Math.min(r.lam[r.kh], yMax)) - 8)} anchor="middle" color="var(--viz-3)">
              {`k̂ = ${r.kh}`}
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "eigenvalues $\\lambda_1, \\dots, \\lambda_{\\hat k}$" : 'autovalores $\\lambda_1, \\dots, \\lambda_{\\hat k}$'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? "rest of spectrum" : 'resto del espectro'), color: 'var(--ink-3)', kind: 'area' },
          { label: (en ? "largest gap (eigengap)" : 'mayor salto (eigengap)'), color: 'var(--viz-3)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
