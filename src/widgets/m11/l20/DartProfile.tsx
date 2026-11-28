import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, Frame, SvgText, panelTitle, scaleOf, logScaleOf, linearTicks, logTicks, pathOf, quantileEdges, binCodes, fitTree, treeCols, type Cols } from './lib';

/*
  Interactivo 4 de m11-l20: DART frente a MART.
  Modelo explícito: Friedman #1, x ~ U[0, 1]^10, y = 10 sin(π x1 x2) + 20 (x3 − 0.5)² + 10 x4 + 5 x5 + N(0, 1);
  500 ejemplos de entrenamiento y 2000 de prueba. Pérdida cuadrática, árboles de Newton de profundidad 3 con λ = 1 y
  32 contenedores (lib.ts). MART: F ← F + η f_t. DART (Rashmi y Gilad-Bachrach, 2015, algoritmo 1): cada árbol anterior
  se descarta con probabilidad p (y al menos uno, «binomial más uno»), el árbol nuevo se ajusta al gradiente del
  modelo sin los descartados, entra con peso 1/(k + 1) y los k descartados se multiplican por k/(k + 1).
  Se dibuja la contribución media de cada árbol, E_x |w_t f_t(x)| en el conjunto de prueba, como la figura 1 del
  artículo, y el error cuadrático medio de prueba frente al número de árboles. El ruido tiene varianza 1.
*/

const T = 200;
const NTR = 500;
const NTE = 2000;

function friedman(n: number, seed: number): { X: Cols; y: Float64Array } {
  const r = rng(seed);
  const X: Cols = Array.from({ length: 10 }, () => new Float64Array(n));
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 10; k++) X[k][i] = r.uniform();
    y[i] = 10 * Math.sin(Math.PI * X[0][i] * X[1][i]) + 20 * (X[2][i] - 0.5) ** 2 + 10 * X[3][i] + 5 * X[4][i] + r.normal();
  }
  return { X, y };
}

interface Run {
  contrib: number[];
  mse: number[];
}

function boost(tr: { X: Cols; y: Float64Array }, te: { X: Cols; y: Float64Array }, mode: 'mart' | 'dart', eta: number, pDrop: number, seed: number): Run {
  const edges = quantileEdges(tr.X, 32);
  const B = binCodes(tr.X, edges);
  const r = rng(seed);
  let F0 = 0;
  for (let i = 0; i < NTR; i++) F0 += tr.y[i] / NTR;
  const P: Float64Array[] = [];
  const Pt: Float64Array[] = [];
  const w: number[] = [];
  const g = new Float64Array(NTR);
  const hs = new Float64Array(NTR).fill(1);
  const idx = Int32Array.from({ length: NTR }, (_, i) => i);
  const mse: number[] = [];
  for (let t = 0; t < T; t++) {
    const drop = new Array(t).fill(false);
    if (mode === 'dart' && t > 0) {
      let any = false;
      for (let s = 0; s < t; s++) if (r.uniform() < pDrop) drop[s] = any = true;
      if (!any) drop[Math.min(t - 1, Math.floor(r.uniform() * t))] = true;
    }
    for (let i = 0; i < NTR; i++) {
      let F = F0;
      for (let s = 0; s < t; s++) if (!drop[s]) F += w[s] * P[s][i];
      g[i] = F - tr.y[i];
    }
    const tree = fitTree(B, edges, g, hs, idx, { depth: 3, lambda: 1, minChild: 1 });
    P.push(treeCols(tree, tr.X));
    Pt.push(treeCols(tree, te.X));
    if (mode === 'dart') {
      const k = drop.filter(Boolean).length;
      for (let s = 0; s < t; s++) if (drop[s]) w[s] *= k / (k + 1);
      w.push(t === 0 ? 1 : 1 / (k + 1));
    } else w.push(eta);
    let se = 0;
    for (let i = 0; i < NTE; i++) {
      let F = F0;
      for (let s = 0; s <= t; s++) F += w[s] * Pt[s][i];
      se += (te.y[i] - F) ** 2;
    }
    mse.push(se / NTE);
  }
  const contrib = w.map((ws, s) => {
    let a = 0;
    for (let i = 0; i < NTE; i++) a += Math.abs(ws * Pt[s][i]);
    return a / NTE;
  });
  return { contrib, mse };
}

const ETAS = ['1', '0.3', '0.1', '0.05'];
const best = (m: number[]) => m.reduce((b, v, i) => (v < m[b] ? i : b), 0);

export default function DartProfile({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [etaK, setEtaK] = useState('0.1');
  const [pDrop, setPDrop] = useState(0.1);
  const eta = Number(etaK);

  // El entrenamiento se hace solo en el navegador: en el servidor, diferencias en el último bit de Math.sin o Math.exp
  // pueden cambiar algún desempate entre cortes y el SVG no coincidiría al hidratar.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const EMPTY: Run = { contrib: new Array(T).fill(1e-4), mse: new Array(T).fill(12) };
  const data = useMemo(() => ({ tr: friedman(NTR, 11), te: friedman(NTE, 12) }), []);
  const mart1 = useMemo(() => (ready ? boost(data.tr, data.te, 'mart', 1, 0, 0) : EMPTY), [data, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const mart = useMemo(() => (!ready ? EMPTY : eta === 1 ? mart1 : boost(data.tr, data.te, 'mart', eta, 0, 0)), [data, eta, mart1, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const dart = useMemo(() => (ready ? boost(data.tr, data.te, 'dart', 1, pDrop, 5) : EMPTY), [data, pDrop, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = Math.max(260, w);
  const H1 = narrow ? 210 : 230;
  const H2 = narrow ? 190 : 210;
  const mg = { l: 46, r: 12, t: 12, b: 34 };
  const sx = scaleOf(1, T, mg.l, W - mg.r);
  const cLo = 1e-4;
  const cHi = 10;
  const sy1 = logScaleOf(cLo, cHi, H1 - mg.b, mg.t);
  const clampC = (v: number) => Math.min(cHi, Math.max(cLo, v));
  const eLo = 0;
  const eHi = 12;
  const sy2 = scaleOf(eLo, eHi, H2 - mg.b, mg.t);
  const xTicks = [1, 50, 100, 150, 200].map((v) => ({ v, label: String(v) }));
  const cPath = (c: number[]) => pathOf(c.map((v, i) => [sx(i + 1), sy1(clampC(v))]));
  const ePath = (e: number[]) => pathOf(e.map((v, i) => [sx(i + 1), sy2(Math.min(eHi, Math.max(eLo, v)))]));

  const bm = best(mart.mse);
  const bd = best(dart.mse);
  const b1 = best(mart1.mse);
  const ratio = (c: number[]) => c[0] / c[99];
  const msg = english ? (dart.mse[bd] < mart.mse[bm] ? `With these values, DART beats MART with η = ${eta} at its best point (${num(dart.mse[bd], 3)} versus ${num(mart.mse[bm], 3)}).` : `DART (${num(dart.mse[bd], 3)}) greatly improves on MART without shrinkage (${num(mart1.mse[b1], 3)}), but not MART with η = ${eta} (${num(mart.mse[bm], 3)}). Its contribution profile is nearly flat.`) :
    dart.mse[bd] < mart.mse[bm]
      ? `Con estos valores, DART gana a MART con $\\eta = ${eta}$ en su mejor punto (${num(dart.mse[bd], 3)} frente a ${num(mart.mse[bm], 3)}).`
      : `DART (${num(dart.mse[bd], 3)}) mejora mucho a MART sin encogimiento (${num(mart1.mse[b1], 3)}), pero no a MART con $\\eta = ${eta}$ (${num(mart.mse[bm], 3)}). Su perfil de contribuciones, en cambio, es casi plano.`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setEtaK('0.1');
        setPDrop(0.1);
      }}
      hint={english ? "Compare the decline of MART contributions with DART’s flat profile. Raise $p$ toward 0.3 (more dropout, closer to a forest) and lower it toward 0.01; change $\\eta$ in MART." : "Compara la caída de las contribuciones de MART con el perfil plano de DART. Sube $p$ hacia 0.3 (más descarte, más parecido a un bosque) y bájala hacia 0.01; cambia $\\eta$ en MART."}
      controls={
        <>
          <Segmented label={english ? "MART learning rate $\\eta$" : "Tasa $\\eta$ de MART"} value={etaK} onChange={setEtaK} options={ETAS.map((v) => ({ value: v, label: v }))} />
          <Slider label={english ? "Dropout probability $p$ (DART)" : "Probabilidad de descarte $p$ (DART)"} value={pDrop} min={0.01} max={0.3} step={0.01} onChange={setPDrop} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Best test MSE, MART without shrinkage" : "Mejor ECM de prueba, MART sin encoger"} value={`${num(mart1.mse[b1], 3)} (${b1 + 1} ${english ? "trees" : "árboles"})`} color="var(--ink-2)" />
          <Readout label={english ? `Best test MSE, MART η = ${eta}` : `Mejor ECM de prueba, MART η = ${eta}`} value={`${num(mart.mse[bm], 3)} (${bm + 1} ${english ? "trees" : "árboles"})`} color="var(--viz-8)" />
          <Readout label={english ? "Best test MSE, DART" : "Mejor ECM de prueba, DART"} value={`${num(dart.mse[bd], 3)} (${bd + 1} ${english ? "trees" : "árboles"})`} color="var(--viz-1)" emphasis />
          <Readout label={english ? "Contribution of tree 1 / tree 100" : "Contribución árbol 1 / árbol 100"} value={`MART ${num(ratio(mart.contrib), 0)}×, DART ${num(ratio(dart.contrib), 1)}×`} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? "Mean contribution of each tree, $\\mathbb{E}_x\\lvert w_t f_t(x)\\rvert$ (log scale)" : "Contribución media de cada árbol, $\\mathbb{E}_x\\lvert w_t f_t(x)\\rvert$ (escala logarítmica)"} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy1} xTicks={xTicks} yTicks={logTicks(cLo, cHi, [1])} xLabel={english ? "tree index t" : "índice del árbol t"} ariaLabel={english ? "Mean contribution of each tree against its index" : "Contribución media de cada árbol frente a su índice"}>
          <path d={cPath(mart1.contrib)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
          <path d={cPath(mart.contrib)} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
          <path d={cPath(dart.contrib)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
        </Frame>
        <div style={panelTitle}>
          <RichText text={english ? "Test mean squared error against the number of trees (noise contributes 1)" : "Error cuadrático medio de prueba frente al número de árboles (el ruido aporta 1)"} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={sy2} xTicks={xTicks} yTicks={linearTicks(eLo, eHi, 4)} xLabel={english ? "trees" : "árboles"} ariaLabel={english ? "Test error against the number of trees" : "Error de prueba frente al número de árboles"}>
          <path d={ePath(mart1.mse)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
          <path d={ePath(mart.mse)} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
          <path d={ePath(dart.mse)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
          <circle cx={sx(bd + 1)} cy={sy2(dart.mse[bd])} r={4} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={2} />
          <circle cx={sx(bm + 1)} cy={sy2(Math.min(eHi, mart.mse[bm]))} r={4} fill="var(--viz-surface)" stroke="var(--viz-8)" strokeWidth={2} />
          <line x1={mg.l} x2={W - mg.r} y1={sy2(1)} y2={sy2(1)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
          <SvgText x={W - mg.r - 4} y={sy2(1) - 5} anchor="end" size={10}>
            {english ? 'noise σ² = 1' : 'ruido σ² = 1'}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: 'MART, $\\eta = 1$', color: 'var(--ink-2)', kind: 'dash' },
          { label: `MART, $\\eta = ${eta}$`, color: 'var(--viz-8)', kind: 'line' },
          { label: `DART, $p = ${num(pDrop, 2)}$`, color: 'var(--viz-1)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
