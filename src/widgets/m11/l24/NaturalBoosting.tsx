import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, rng, Frame, SvgText, panelTitle, scaleOf, linearTicks, pathOf, quantileEdges, binCodes, fitRegTree, treeAt, crpsNormal, type Cols, type TNode } from './lib';

/*
  Interactivo extra de m11-l24: NGBoost con gradiente natural frente a gradiente ordinario.
  Modelo explícito (el mismo de la celda «NGBoost mínimo desde cero»): x ~ U[0, 1], y | x ~ N(mu(x), sigma(x)²) con
  mu(x) = 2 sin(2πx) + x y sigma(x) = 0.1 + 0.9 x². 1000 ejemplos de entrenamiento, 500 de validación y 2000 de prueba.
  Distribución normal con parámetros (mu, s = log sigma), pérdida NLL, un árbol de regresión de profundidad 3 con al
  menos 20 ejemplos por hoja para cada parámetro, búsqueda lineal de rho por mitades y tasa eta = 0.1 (Duan et al.,
  2020, algoritmo 1). Gradiente natural: I(θ)⁻¹ ∇NLL = (−(y − mu), (1 − (y − mu)²/sigma²)/2).
  Referencia: GBDT de mínimos cuadrados con los mismos árboles y sigma constante estimada con los residuos de validación.
*/

const M = 200;
const ETA = 0.1;
const NG = 121;
const mu = (x: number) => 2 * Math.sin(2 * Math.PI * x) + x;
const sd = (x: number) => 0.1 + 0.9 * x * x;
const Z90 = 1.6448536;

function sample(n: number, seed: number) {
  const r = rng(seed);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = r.uniform();
    y[i] = mu(x[i]) + sd(x[i]) * r.normal();
  }
  return { x, y };
}

const nll = (y: number, m: number, s: number) => s + 0.9189385332 + 0.5 * ((y - m) / Math.exp(s)) ** 2;

interface Run {
  grid: Float64Array[]; // por etapa: [mu(g_0..), s(g_0..)] concatenados
  test: { nll: number; crps: number; cov: number }[];
  val: number[];
}

function ngboost(tr: { x: Float64Array; y: Float64Array }, va: { x: Float64Array; y: Float64Array }, te: { x: Float64Array; y: Float64Array }, natural: boolean): Run {
  const n = tr.y.length;
  const X: Cols = [tr.x];
  const edges = quantileEdges(X, 1000);
  const B = binCodes(X, edges);
  const idx = Int32Array.from({ length: n }, (_, i) => i);
  let m0 = 0;
  for (let i = 0; i < n; i++) m0 += tr.y[i] / n;
  let v0 = 0;
  for (let i = 0; i < n; i++) v0 += (tr.y[i] - m0) ** 2 / n;
  const s0 = 0.5 * Math.log(v0);
  const th = [new Float64Array(n).fill(m0), new Float64Array(n).fill(s0)];
  const thV = [new Float64Array(va.y.length).fill(m0), new Float64Array(va.y.length).fill(s0)];
  const thT = [new Float64Array(te.y.length).fill(m0), new Float64Array(te.y.length).fill(s0)];
  const gx = Float64Array.from({ length: NG }, (_, i) => i / (NG - 1));
  const thG = [new Float64Array(NG).fill(m0), new Float64Array(NG).fill(s0)];
  const out: Run = { grid: [], test: [], val: [] };
  const g0 = new Float64Array(n);
  const g1 = new Float64Array(n);
  const pt = [new Float64Array(n), new Float64Array(n)];
  for (let t = 0; t < M; t++) {
    for (let i = 0; i < n; i++) {
      const r = tr.y[i] - th[0][i];
      const v = Math.exp(2 * th[1][i]);
      if (natural) {
        g0[i] = -r;
        g1[i] = 0.5 * (1 - (r * r) / v);
      } else {
        g0[i] = -r / v;
        g1[i] = 1 - (r * r) / v;
      }
    }
    const trees: TNode[][] = [fitRegTree(B, edges, g0, idx, 3, 20), fitRegTree(B, edges, g1, idx, 3, 20)];
    let L0 = 0;
    for (let i = 0; i < n; i++) {
      pt[0][i] = treeAt(trees[0], [tr.x[i]]);
      pt[1][i] = treeAt(trees[1], [tr.x[i]]);
      L0 += nll(tr.y[i], th[0][i], th[1][i]);
    }
    let rho = 1;
    for (;;) {
      let L = 0;
      for (let i = 0; i < n; i++) L += nll(tr.y[i], th[0][i] - rho * pt[0][i], th[1][i] - rho * pt[1][i]);
      if (L <= L0 || rho <= 1e-4) break;
      rho /= 2;
    }
    const step = ETA * rho;
    for (let i = 0; i < n; i++) {
      th[0][i] -= step * pt[0][i];
      th[1][i] -= step * pt[1][i];
    }
    const upd = (xs: Float64Array, T: Float64Array[]) => {
      for (let i = 0; i < xs.length; i++) {
        T[0][i] -= step * treeAt(trees[0], [xs[i]]);
        T[1][i] -= step * treeAt(trees[1], [xs[i]]);
      }
    };
    upd(va.x, thV);
    upd(te.x, thT);
    upd(gx, thG);
    let lv = 0;
    for (let i = 0; i < va.y.length; i++) lv += nll(va.y[i], thV[0][i], thV[1][i]) / va.y.length;
    let lt = 0;
    let cr = 0;
    let cov = 0;
    for (let i = 0; i < te.y.length; i++) {
      const sg = Math.exp(thT[1][i]);
      lt += nll(te.y[i], thT[0][i], thT[1][i]);
      cr += crpsNormal(te.y[i], thT[0][i], sg);
      if (Math.abs(te.y[i] - thT[0][i]) <= Z90 * sg) cov++;
    }
    const k = te.y.length;
    out.val.push(lv);
    out.test.push({ nll: lt / k, crps: cr / k, cov: cov / k });
    const snap = new Float64Array(2 * NG);
    snap.set(thG[0], 0);
    snap.set(thG[1], NG);
    out.grid.push(snap);
  }
  return out;
}

/** GBDT de mínimos cuadrados con los mismos árboles y sigma constante (residuos de validación), en su mejor etapa. */
function gbdtConst(tr: { x: Float64Array; y: Float64Array }, va: { x: Float64Array; y: Float64Array }, te: { x: Float64Array; y: Float64Array }) {
  const n = tr.y.length;
  const edges = quantileEdges([tr.x], 1000);
  const B = binCodes([tr.x], edges);
  const idx = Int32Array.from({ length: n }, (_, i) => i);
  let m0 = 0;
  for (let i = 0; i < n; i++) m0 += tr.y[i] / n;
  const F = new Float64Array(n).fill(m0);
  const FV = new Float64Array(va.y.length).fill(m0);
  const FT = new Float64Array(te.y.length).fill(m0);
  const res = new Float64Array(n);
  let best = { mse: Infinity, FT: FT.slice(), FV: FV.slice() };
  for (let t = 0; t < M; t++) {
    for (let i = 0; i < n; i++) res[i] = tr.y[i] - F[i];
    const tree = fitRegTree(B, edges, res, idx, 3, 20);
    for (let i = 0; i < n; i++) F[i] += ETA * treeAt(tree, [tr.x[i]]);
    for (let i = 0; i < va.y.length; i++) FV[i] += ETA * treeAt(tree, [va.x[i]]);
    for (let i = 0; i < te.y.length; i++) FT[i] += ETA * treeAt(tree, [te.x[i]]);
    let mse = 0;
    for (let i = 0; i < va.y.length; i++) mse += (va.y[i] - FV[i]) ** 2 / va.y.length;
    if (mse < best.mse) best = { mse, FT: FT.slice(), FV: FV.slice() };
  }
  const sg = Math.sqrt(best.mse);
  let l = 0;
  let c = 0;
  for (let i = 0; i < te.y.length; i++) {
    l += nll(te.y[i], best.FT[i], Math.log(sg)) / te.y.length;
    c += crpsNormal(te.y[i], best.FT[i], sg) / te.y.length;
  }
  return { nll: l, crps: c, sigma: sg };
}

const argmin = (a: number[]) => a.reduce((b, v, i) => (v < a[b] ? i : b), 0);

export default function NaturalBoosting({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [mode, setMode] = useState<'natural' | 'ordinario'>('natural');
  const [stage, setStage] = useState(-1); // −1: la mejor etapa en validación

  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const data = useMemo(() => ({ tr: sample(1000, 1), va: sample(500, 2), te: sample(2000, 3) }), []);
  const runs = useMemo(() => (ready ? { natural: ngboost(data.tr, data.va, data.te, true), ordinario: ngboost(data.tr, data.va, data.te, false), gb: gbdtConst(data.tr, data.va, data.te) } : null), [ready, data]);

  const W = Math.max(260, w);
  const H1 = narrow ? 250 : 290;
  const H2 = narrow ? 170 : 190;
  const mg = { l: 40, r: 12, t: 12, b: 34 };
  const sx = scaleOf(0, 1, mg.l, W - mg.r);
  const sy = scaleOf(-3.5, 5, H1 - mg.b, mg.t);
  const run = runs ? runs[mode] : null;
  const bestN = runs ? argmin(runs.natural.val) : 0;
  const bestO = runs ? argmin(runs.ordinario.val) : 0;
  const best = mode === 'natural' ? bestN : bestO;
  const m = stage < 0 ? best : Math.min(M - 1, stage);
  const snap = run ? run.grid[m] : null;
  const gx = Array.from({ length: NG }, (_, i) => i / (NG - 1));

  const band = (k: number) => {
    if (!snap) return '';
    const up = gx.map((x, i) => [sx(x), sy(snap[i] + k * Z90 * Math.exp(snap[NG + i]))] as [number, number]);
    const lo = gx.map((x, i) => [sx(x), sy(snap[i] - k * Z90 * Math.exp(snap[NG + i]))] as [number, number]).reverse();
    return pathOf([...up, ...lo]) + 'Z';
  };
  const truth = (k: number) => pathOf(gx.map((x) => [sx(x), sy(mu(x) + k * Z90 * sd(x))]));

  const sx2 = scaleOf(1, M, mg.l, W - mg.r);
  const nLo = 0.2;
  const nHi = 1.2;
  const sy2 = scaleOf(nLo, nHi, H2 - mg.b, mg.t);
  const curve = (r: Run) => pathOf(r.test.map((t, i) => [sx2(i + 1), sy2(Math.min(nHi, Math.max(nLo, t.nll)))]));
  const tt = run ? run.test[m] : { nll: NaN, crps: NaN, cov: NaN };
  const truthNll = 0.2516; // NLL esperada de la distribución verdadera: ∫ log σ(x) dx + ½ log(2πe) (celda de la lección)

  const msg = english ? (!runs ? 'Calculating…' : mode === 'natural' ? `At its best validation stage (${bestN + 1}), natural gradient gives NLL ${num(runs.natural.test[bestN].nll, 3)} versus ${num(runs.ordinario.test[bestO].nll, 3)} for ordinary gradient and ${num(runs.gb.nll, 3)} for GBDT with constant σ. Move past that stage: the band narrows where trees have memorized noise and test NLL rises.` : `With ordinary gradient, the μ tree fits (y − μ)/σ²: examples with small σ (on the left) weigh much more than those on the right. Its best validation stage (${bestO + 1}) gives NLL ${num(runs.ordinario.test[bestO].nll, 3)}, versus ${num(runs.natural.test[bestN].nll, 3)} for natural gradient. Compare the bands at x > 0.8.`) : !runs
    ? 'Calculando…'
    : mode === 'natural'
      ? `En su mejor etapa de validación (${bestN + 1}), el gradiente natural da NLL ${num(runs.natural.test[bestN].nll, 3)} frente a ${num(runs.ordinario.test[bestO].nll, 3)} del ordinario y ${num(runs.gb.nll, 3)} del GBDT con $\\sigma$ constante. Avanza más allá: la banda se estrecha donde los árboles ya han memorizado el ruido y la NLL de prueba sube.`
      : `Con el gradiente ordinario, el árbol de $\\mu$ se ajusta a $(y - \\mu)/\\sigma^2$: los ejemplos con $\\sigma$ pequeña (a la izquierda) pesan mucho más que los de la derecha. Su mejor etapa en validación (${bestO + 1}) da NLL ${num(runs.ordinario.test[bestO].nll, 3)}, frente a ${num(runs.natural.test[bestN].nll, 3)} del natural. Compara las dos bandas en $x > 0.8$.`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setMode('natural');
        setStage(-1);
      }}
      hint={english ? "Switch between natural and ordinary gradient and move through stages with the slider. The vertical dotted line below marks the best validation stage." : "Cambia entre gradiente natural y ordinario y recorre las etapas con el deslizador. La línea de puntos vertical abajo marca la mejor etapa en validación."}
      controls={
        <>
          <Segmented label={english ? "Gradient" : "Gradiente"} value={mode} onChange={(v) => setMode(v)} options={[{ value: 'natural', label: 'natural' }, { value: 'ordinario', label: english ? 'ordinary' : 'ordinario' }]} />
          <Slider label={english ? "Boosting stage m" : "Etapa de boosting m"} value={m + 1} min={1} max={M} step={1} onChange={(v) => setStage(v - 1)} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Test NLL" : "NLL de prueba"} value={num(tt.nll, 3)} color={mode === 'natural' ? 'var(--viz-1)' : 'var(--viz-2)'} emphasis />
          <Readout label={english ? "Test CRPS" : "CRPS de prueba"} value={num(tt.crps, 3)} />
          <Readout label={english ? "90% interval coverage" : "Cobertura del intervalo del 90 %"} value={pct(tt.cov, 1)} />
          <Readout label={english ? "GBDT with constant σ: NLL, CRPS" : "GBDT con σ constante: NLL, CRPS"} value={runs ? `${num(runs.gb.nll, 3)}, ${num(runs.gb.crps, 3)}` : '…'} color="var(--ink-2)" />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? `NGBoost prediction at stage ${m + 1}: mean and central 90% interval` : `Predicción de NGBoost en la etapa ${m + 1}: media e intervalo central del 90 %`} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(-3, 5, 4)} xLabel="x" yLabel="y" ariaLabel={english ? "Training data, true distribution and NGBoost prediction" : "Datos de entrenamiento, distribución verdadera y predicción de NGBoost"}>
          {Array.from(data.tr.x).map((x, i) => (
            <circle key={i} cx={sx(x)} cy={sy(data.tr.y[i])} r={1.8} fill="var(--ink-3)" opacity={0.55} />
          ))}
          {snap && <path d={band(1)} fill={mode === 'natural' ? 'var(--viz-1)' : 'var(--viz-2)'} opacity={0.18} />}
          <path d={truth(1)} fill="none" stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
          <path d={truth(-1)} fill="none" stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
          <path d={truth(0)} fill="none" stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="1 3" />
          {snap && <path d={pathOf(gx.map((x, i) => [sx(x), sy(snap[i])]))} fill="none" stroke={mode === 'natural' ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth={2.2} />}
        </Frame>
        <div style={panelTitle}>
          <RichText text={english ? "Mean test NLL versus stage (the true distribution has expected NLL 0.252)" : "NLL media de prueba frente a la etapa (la distribución verdadera tiene NLL esperada 0.252)"} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx2} sy={sy2} xTicks={linearTicks(0, M, 4).filter((t) => t.v >= 1)} yTicks={linearTicks(nLo, nHi, 5)} xLabel={english ? "stage" : "etapa"} ariaLabel={english ? "Test NLL versus stage" : "NLL de prueba frente a la etapa"}>
          {runs && (
            <>
              <line x1={mg.l} x2={W - mg.r} y1={sy2(runs.gb.nll)} y2={sy2(runs.gb.nll)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="5 3" />
              <line x1={mg.l} x2={W - mg.r} y1={sy2(truthNll)} y2={sy2(truthNll)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
              <path d={curve(runs.ordinario)} fill="none" stroke="var(--viz-2)" strokeWidth={mode === 'ordinario' ? 2.4 : 1.4} strokeDasharray="4 3" opacity={mode === 'ordinario' ? 1 : 0.6} />
              <path d={curve(runs.natural)} fill="none" stroke="var(--viz-1)" strokeWidth={mode === 'natural' ? 2.4 : 1.4} opacity={mode === 'natural' ? 1 : 0.6} />
              <line x1={sx2(best + 1)} x2={sx2(best + 1)} y1={mg.t} y2={H2 - mg.b} stroke="var(--ink-3)" strokeDasharray="2 3" />
              <circle cx={sx2(m + 1)} cy={sy2(Math.min(nHi, Math.max(nLo, tt.nll)))} r={4.5} fill="var(--viz-surface)" stroke={mode === 'natural' ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth={2} />
              <SvgText x={W - mg.r - 4} y={sy2(runs.gb.nll) - 5} anchor="end" size={10}>
                {english ? 'GBDT + constant σ' : 'GBDT + σ constante'}
              </SvgText>
            </>
          )}
        </Frame>
      </div>
      <Legend
        items={[
          { label: english ? 'natural gradient' : 'gradiente natural', color: 'var(--viz-1)', kind: 'line' },
          { label: english ? 'ordinary gradient (dashed)' : 'gradiente ordinario (guiones)', color: 'var(--viz-2)', kind: 'dash' },
          { label: english ? 'truth: mean and 5th and 95th percentiles' : 'verdad: media y percentiles 5 y 95', color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
