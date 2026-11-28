import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, PointMark, Segment, Slider, Toggle, Segmented, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf } from './chart';
import { eigSym, fx, panelTitle, useNarrow } from './lib';

/*
  Interactivo 2 de m12-l14: la actualización multiplicativa como algoritmo MM.
  Modelo explícito: F(h) = ½‖v − W h‖² con W ∈ R^{3×2} no negativa fija y v ≥ 0 (dos casos: óptimo interior y óptimo en el borde h₂ = 0).
  En h^t > 0, la función auxiliar de Lee y Seung es G(h, h^t) = F(h^t) + ∇F(h^t)ᵀ(h − h^t) + ½ Σ_a K_a (h_a − h^t_a)²,
  con K_a = (WᵀW h^t)_a / h^t_a. Su minimizador es exactamente la actualización h_a ← h_a (Wᵀv)_a / (WᵀW h)_a.
*/

type V2 = [number, number];
const W = [
  [1.0, 0.3],
  [0.5, 1.0],
  [0.2, 0.6],
];
const WtW = [0, 1].map((a) => [0, 1].map((b) => W.reduce((s, r) => s + r[a] * r[b], 0)));
const CASES = {
  interior: { label: 'óptimo interior', hTrue: [1.4, 0.9] as V2 },
  borde: { label: 'óptimo en el borde', hTrue: [1.6, -0.3] as V2 },
};
type CaseKey = keyof typeof CASES;
const vOf = (h: V2) => W.map((r) => r[0] * h[0] + r[1] * h[1]);
const q4 = (x: number) => Math.round(x * 1e4) / 1e4;

function model(c: CaseKey) {
  const v = vOf(CASES[c].hTrue);
  const Wtv = [0, 1].map((a) => W.reduce((s, r, i) => s + r[a] * v[i], 0));
  const F = (h: V2) => 0.5 * W.reduce((s, r, i) => s + (v[i] - r[0] * h[0] - r[1] * h[1]) ** 2, 0);
  const grad = (h: V2): V2 => [WtW[0][0] * h[0] + WtW[0][1] * h[1] - Wtv[0], WtW[1][0] * h[0] + WtW[1][1] * h[1] - Wtv[1]];
  const mu = (h: V2): V2 => [0, 1].map((a) => (h[a] * Wtv[a]) / (WtW[a][0] * h[0] + WtW[a][1] * h[1])) as V2;
  return { v, Wtv, F, grad, mu };
}

const EIG = eigSym(WtW);
const L = EIG.values[0];

/** Elipse {h : (h − c)ᵀ A (h − c) = r2} para A simétrica 2x2 definida positiva (puntos redondeados). */
function ellipse(c: V2, A: number[][], r2: number, n = 120): V2[] {
  const { values, vectors } = eigSym(A);
  const pts: V2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    const a = Math.sqrt(Math.max(r2, 0) / values[0]) * Math.cos(t);
    const b = Math.sqrt(Math.max(r2, 0) / values[1]) * Math.sin(t);
    pts.push([q4(c[0] + a * vectors[0][0] + b * vectors[1][0]), q4(c[1] + a * vectors[0][1] + b * vectors[1][1])]);
  }
  return pts;
}

export default function MmAuxiliary({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [cs, setCs] = useState<CaseKey>('interior');
  const [h0, setH0] = useState<V2>([0.25, 1.8]);
  const [t, setT] = useState(1);
  const [zero2, setZero2] = useState(false);
  const [showGd, setShowGd] = useState(false);
  const narrow = useNarrow();
  const M = useMemo(() => model(cs), [cs]);
  const start: V2 = zero2 ? [h0[0], 0] : h0;

  const path = useMemo(() => {
    const p: V2[] = [start];
    for (let i = 0; i < 60; i++) p.push(M.mu(p[p.length - 1]));
    return p;
  }, [M, start[0], start[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const gd = useMemo(() => {
    const p: V2[] = [start];
    for (let i = 0; i < 60; i++) {
      const h = p[p.length - 1];
      const g = M.grad(h);
      p.push([Math.max(0, h[0] - g[0] / L), Math.max(0, h[1] - g[1] / L)]);
    }
    return p;
  }, [M, start[0], start[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const ht = path[t - 1];
  const hn = path[t];
  const g = M.grad(ht);
  const K = [0, 1].map((a) => (ht[a] > 0 ? (WtW[a][0] * ht[0] + WtW[a][1] * ht[1]) / ht[a] : Infinity));
  const Ft = M.F(ht);
  const G = (h: V2) => Ft + g[0] * (h[0] - ht[0]) + g[1] * (h[1] - ht[1]) + 0.5 * (K[0] * (h[0] - ht[0]) ** 2 + K[1] * (h[1] - ht[1]) ** 2);
  const finiteK = K.every(Number.isFinite);
  // conjunto de nivel de F por h^t: centro en el minimizador sin restricciones
  const hu: V2 = CASES[cs].hTrue;
  const Fmin = M.F(hu);
  const levF = ellipse(hu, WtW, 2 * (Ft - Fmin));
  const levG = finiteK ? ellipse(hn, [[K[0], 0], [0, K[1]]], K[0] * (ht[0] - hn[0]) ** 2 + K[1] * (ht[1] - hn[1]) ** 2) : [];
  const bg = [0.02, 0.08, 0.2, 0.4, 0.7].map((lv) => ellipse(hu, WtW, 2 * lv, 90));

  // corte 1D a lo largo del paso: h(s) = h^t + s (h^{t+1} − h^t)
  const dir: V2 = [hn[0] - ht[0], hn[1] - ht[1]];
  const at = (s: number): V2 => [ht[0] + s * dir[0], ht[1] + s * dir[1]];
  const ss = Array.from({ length: 81 }, (_, i) => -0.5 + (2.5 * i) / 80);
  const fS = ss.map((s) => [s, M.F(at(s))] as [number, number]);
  const gS = finiteK ? ss.map((s) => [s, G(at(s))] as [number, number]) : [];
  const yHi = Math.max(...fS.map((p) => p[1]), ...(gS.length ? [G(at(-0.5)), G(at(2))] : [1])) * 1.02;
  const yLo = Math.min(...fS.map((p) => p[1]), ...(gS.length ? [G(hn)] : [0]));
  const pad = (yHi - yLo) * 0.08 || 0.01;
  const c1 = useChart([-0.5, 2], [yLo - pad, Math.min(yHi, Ft + 4 * (Ft - yLo + 1e-9))], narrow ? 190 : 210, { l: 50, r: 10, t: 10, b: 30 });

  const stuck = start[1] === 0;
  const Fn = M.F(hn);
  const Gn = finiteK ? G(hn) : NaN;

  return (
    <Widget locale={locale}
      onReset={() => {
        setCs('interior');
        setH0([0.25, 1.8]);
        setT(1);
        setZero2(false);
        setShowGd(false);
      }}
      hint={en ? "Advance iteration t. The G ellipse (magenta) always fits inside the F ellipse (blue), touching it at hᵗ. The update jumps to its center. Drag h⁰ and try starting at h₂ = 0." : "Avanza la iteración t: la elipse de G (magenta) siempre cabe dentro de la de F (azul) y toca en hᵗ; el paso salta a su centro. Arrastra h⁰ y prueba a arrancar con h₂ = 0."}
      controls={
        <>
          <Segmented label={en ? "Case" : "Caso"} value={cs} options={(Object.keys(CASES) as CaseKey[]).map((k) => ({ value: k, label: en ? (k === 'interior' ? 'Interior optimum' : 'Boundary optimum') : CASES[k].label }))} onChange={(v) => { setCs(v); setT(1); }} />
          <Slider label={en ? "Iteration $t$" : "Iteración $t$"} value={t} min={1} max={40} step={1} onChange={setT} format={(v) => String(v)} color="var(--viz-5)" />
          <Toggle label={en ? "Start at $h_2^{(0)} = 0$" : "Arrancar con $h_2^{(0)} = 0$"} checked={zero2} onChange={setZero2} />
          <Toggle label={en ? "Compare with projected gradient (step $1/L$)" : "Comparar con gradiente proyectado (paso $1/L$)"} checked={showGd} onChange={setShowGd} />
        </>
      }
      readouts={
        <>
          <Readout label="$F(\mathbf{h}^{t-1})$" value={fx(Ft, 4)} />
          <Readout label="$G(\mathbf{h}^{t}, \mathbf{h}^{t-1})$" value={finiteK ? fx(Gn, 4) : (en ? "n/a" : 'n/d')} color="var(--viz-5)" />
          <Readout label="$F(\mathbf{h}^{t})$" value={fx(Fn, 4)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Diagonal of $\\mathbf{K}$ versus $\\lambda_{\\max}(\\mathbf{W}^\\top\\mathbf{W})$" : "Diagonal de $\\mathbf{K}$ frente a $\\lambda_{\\max}(\\mathbf{W}^\\top\\mathbf{W})$"} value={finiteK ? `${fx(K[0], 2)}, ${fx(K[1], 2)}  |  ${fx(L, 2)}` : (en ? "n/a" : 'n/d')} />
          <Readout label="$\mathbf{h}^{t}$" value={`(${fx(hn[0], 3)}, ${fx(hn[1], 3)})`} />
          {stuck && (
            <Callout tone="warn">
              <RichText text={en ? "At $h_2 = 0$, the update multiplies by zero. The coordinate $h_2$ stays fixed, so the algorithm only optimizes $h_1$." : "Con $h_2 = 0$ la actualización multiplica por cero: $h_2$ ya no se mueve nunca y el algoritmo solo optimiza $h_1$."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Plane $(h_1, h_2)$ with $\\mathbf{h} \\ge 0$" : "Plano $(h_1, h_2)$ con $\\mathbf{h} \\ge 0$"} />
          </div>
          <Plot x={[-0.1, 2.4]} y={[-0.1, 2.1]} height={narrow ? 300 : 330} xLabel="h₁" yLabel="h₂">
            {bg.map((e, i) => (
              <Curve key={i} points={e} color="var(--ink-3)" width={0.8} opacity={0.5} />
            ))}
            <Curve points={levF} color="var(--viz-1)" width={2} />
            {finiteK && <Curve points={levG} color="var(--viz-5)" width={2} dashed />}
            {showGd && <Curve points={gd.slice(0, t + 1).map((p) => [q4(p[0]), q4(p[1])] as V2)} color="var(--ink-2)" width={1.5} dashed />}
            <Curve points={path.slice(0, t + 1).map((p) => [q4(p[0]), q4(p[1])] as V2)} color="var(--viz-3)" width={2} />
            {path.slice(1, t).map((p, i) => (
              <PointMark key={i} at={[q4(p[0]), q4(p[1])]} color="var(--viz-3)" r={3} />
            ))}
            <Segment from={[q4(ht[0]), q4(ht[1])]} to={[q4(hn[0]), q4(hn[1])]} color="var(--viz-5)" width={2.5} />
            <PointMark at={[q4(hn[0]), q4(hn[1])]} color="var(--viz-5)" r={5} />
            {cs === 'interior' && <PointMark at={hu} color="var(--ink-2)" r={4} hollow />}
            <Draggable value={start} onChange={(p) => setH0([Math.min(2.3, Math.max(0.02, p[0])), Math.min(2, Math.max(0.02, p[1]))])} color="var(--viz-3)" label="h⁰" name={en ? "starting point h⁰" : "punto inicial h⁰"} />
          </Plot>
          <Legend
            items={[
              { label: (en ? "F contour through hᵗ⁻¹" : 'nivel de F por hᵗ⁻¹'), color: 'var(--viz-1)' },
              { label: (en ? "G(·, hᵗ⁻¹) contour through hᵗ⁻¹" : 'nivel de G(·, hᵗ⁻¹) por hᵗ⁻¹'), color: 'var(--viz-5)', kind: 'dash' },
              { label: (en ? "MU iterates" : 'iterados MU'), color: 'var(--viz-3)' },
              ...(showGd ? [{ label: (en ? "projected gradient" : 'gradiente proyectado'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Slice along the update line $\\mathbf{h}(s) = \\mathbf{h}^{t-1} + s\\,(\\mathbf{h}^{t} - \\mathbf{h}^{t-1})$" : "Corte por la recta del paso: $\\mathbf{h}(s) = \\mathbf{h}^{t-1} + s\\,(\\mathbf{h}^{t} - \\mathbf{h}^{t-1})$"} />
          </div>
          <ChartFrame c={c1} xLabel="s" xTicks={[-0.5, 0, 0.5, 1, 1.5, 2]} ariaLabel={en ? "F and G along the update line" : "F y G a lo largo de la recta del paso"} fmtY={(v) => v.toPrecision(3)}>
            <path d={pathOf(fS, c1.sx, c1.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            {finiteK && <path d={pathOf(gS, c1.sx, c1.sy)} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} strokeDasharray="6 4" />}
            <circle cx={c1.sx(0)} cy={c1.sy(Ft)} r={4.5} fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <circle cx={c1.sx(1)} cy={c1.sy(Fn)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            {finiteK && <circle cx={c1.sx(1)} cy={c1.sy(Gn)} r={4.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
          </ChartFrame>
          <Legend
            items={[
              { label: 'F', color: 'var(--viz-1)' },
              { label: 'G(·, hᵗ⁻¹)', color: 'var(--viz-5)', kind: 'dash' },
            ]}
          />
          <div style={{ ...panelTitle, fontWeight: 400 }}>
            <RichText text={en ? "The curves touch at $s = 0$. The upper curve $G$ reaches its minimum at the new iterate $s = 1$. Thus $F(\\mathbf{h}^{t}) \\le G(\\mathbf{h}^{t}, \\mathbf{h}^{t-1}) \\le F(\\mathbf{h}^{t-1})$." : "En $s = 0$ las dos curvas se tocan; $G$ queda siempre encima y su mínimo está en $s = 1$, el nuevo iterado. Por eso $F(\\mathbf{h}^{t}) \\le G(\\mathbf{h}^{t}, \\mathbf{h}^{t-1}) \\le F(\\mathbf{h}^{t-1})$."} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
