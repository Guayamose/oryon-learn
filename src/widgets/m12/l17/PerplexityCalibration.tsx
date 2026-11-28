import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend } from '@/widgets/kit';
import { useWidth, num, SvgText, linearTicks, minus, PanelTitle } from './lib';
import { sqDists, calibrateRow, rowAt } from './tsne';
import { calibCloud } from './data';

/*
  Interactivo 1 de m12-l17: calibración de anchos de banda por perplejidad.
  Pregunta: ¿qué significa «perplejidad 15» y por qué cada punto necesita su propio σ_i?
  Modelo explícito: 110 puntos 2D (calibCloud: un grupo denso, uno disperso y 15 de fondo). Para el punto elegido i,
  p_{j|i} ∝ exp(−‖x_i − x_j‖² / (2σ_i²)) y la perplejidad es exp(H(p_{·|i})). El modo calibrado ejecuta la misma
  búsqueda binaria sobre β = 1/(2σ²) que el laboratorio (calibrateRow); el modo común fija un σ para todos.
*/

const X = calibCloud();
const N = X.length;
const D2 = sqDists(X);
const SIG_GRID = Array.from({ length: 70 }, (_, k) => Math.pow(10, -1.7 + (k / 69) * 2.7)); // 0.02 a 10

const calibAll = new Map<number, Float64Array>();
function sigmasFor(perp: number): Float64Array {
  let s = calibAll.get(perp);
  if (!s) {
    s = new Float64Array(N);
    for (let i = 0; i < N; i++) s[i] = Math.sqrt(1 / (2 * calibrateRow(D2, N, i, perp).beta));
    calibAll.set(perp, s);
  }
  return s;
}

export default function PerplexityCalibration({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [sel, setSel] = useState(70);
  const [perp, setPerp] = useState(15);
  const [adaptive, setAdaptive] = useState(true);
  const [logSig, setLogSig] = useState(-0.3);

  const W = Math.max(280, w);
  const two = W >= 560;
  const colW = two ? Math.floor((W - 12) / 2) : W;
  const hSc = two ? Math.round(colW * 0.86) : Math.round(W * 0.8);

  const model = useMemo(() => {
    const trace: { beta: number; perp: number }[] = [];
    const cal = calibrateRow(D2, N, sel, perp, 1e-5, 100, trace);
    const beta = adaptive ? cal.beta : 1 / (2 * Math.pow(10, 2 * logSig));
    const p = new Float64Array(N);
    const pp = rowAt(D2, N, sel, beta, p);
    const H = Math.log2(pp);
    // perplejidad de todos los puntos en el modo común
    const allPerp: number[] = [];
    if (!adaptive) {
      const tmp = new Float64Array(N);
      for (let i = 0; i < N; i++) allPerp.push(rowAt(D2, N, i, beta, tmp));
      allPerp.sort((a, b) => a - b);
    }
    const sigAll = adaptive ? sigmasFor(perp) : null;
    // curva perplejidad(σ) del punto elegido
    const tmp = new Float64Array(N);
    const curve = SIG_GRID.map((s) => rowAt(D2, N, sel, 1 / (2 * s * s), tmp));
    const order = Array.from({ length: N }, (_, j) => j).filter((j) => j !== sel).sort((a, b) => D2[sel * N + a] - D2[sel * N + b]);
    return { beta, sigma: Math.sqrt(1 / (2 * beta)), p, pp, H, allPerp, sigAll, curve, trace, order, steps: cal.steps };
  }, [sel, perp, adaptive, logSig]);

  // Panel de puntos
  const xs = X.map((p) => p[0]);
  const ys = X.map((p) => p[1]);
  const x0 = Math.min(...xs) - 0.3;
  const x1 = Math.max(...xs) + 0.3;
  const y0 = Math.min(...ys) - 0.3;
  const y1 = Math.max(...ys) + 0.3;
  const k = Math.min(colW / (x1 - x0), hSc / (y1 - y0));
  const sx = (v: number) => Math.round(((v - x0) * k + (colW - (x1 - x0) * k) / 2) * 100) / 100;
  const sy = (v: number) => Math.round((hSc - ((v - y0) * k + (hSc - (y1 - y0) * k) / 2)) * 100) / 100;
  const pmax = Math.max(...Array.from(model.p));

  // Panel de la curva
  const cw = two ? colW : W;
  const ch = Math.round(Math.min(230, cw * 0.55));
  const mL = 36;
  const mB = 28;
  const lx = (s: number) => Math.round((mL + ((Math.log10(s) + 1.7) / 2.7) * (cw - mL - 10)) * 100) / 100;
  const ymax = Math.max(8, Math.ceil(Math.max(...model.curve) / 10) * 10);
  const ly = (v: number) => Math.round((ch - mB - (v / ymax) * (ch - mB - 8)) * 100) / 100;
  const curvePath = model.curve.map((v, i) => `${i ? 'L' : 'M'}${lx(SIG_GRID[i])},${ly(v)}`).join('');
  const sigTicks = [0.05, 0.1, 0.3, 1, 3, 10];
  const yT = linearTicks(0, ymax, 4);

  // Barras
  const nb = 36;
  const bw = cw;
  const bh = 120;
  const near = model.order.slice(0, nb);
  const bmax = Math.max(1e-9, ...near.map((j) => model.p[j]));
  const bx = (r: number) => Math.round((mL + (r / nb) * (bw - mL - 8)) * 100) / 100;
  const by = (v: number) => Math.round((bh - 22 - (v / bmax) * (bh - 34)) * 100) / 100;

  const ppAll = model.allPerp;
  const spread = !adaptive && ppAll.length ? `${num(ppAll[0], 1)} a ${num(ppAll[ppAll.length - 1], 1)}` : null;

  return (
    <Widget
      onReset={() => {
        setSel(70);
        setPerp(15);
        setAdaptive(true);
        setLogSig(-0.3);
      }}
      hint={en ? "Click a point to select it. Perplexity is the effective number of neighbors: $2^{H}$ with $H$ the entropy of $p_{\\cdot\\mid i}$ in bits." : "Pulsa un punto para elegirlo. La perplejidad es el número efectivo de vecinos: $2^{H}$ con $H$ la entropía de $p_{\\cdot\\mid i}$ en bits."}
      controls={
        <>
          <Toggle label={en ? "Calibrate each point’s $\\sigma_i$ using perplexity" : "Calibrar $\\sigma_i$ de cada punto con la perplejidad"} checked={adaptive} onChange={setAdaptive} />
          {adaptive ? (
            <Slider label={en ? "Target perplexity" : "Perplejidad objetivo"} value={perp} min={2} max={60} step={1} onChange={setPerp} format={(v) => String(v)} />
          ) : (
            <Slider label={en ? "$\\sigma$ shared by all points" : "$\\sigma$ común a todos los puntos"} value={logSig} min={-1.5} max={0.8} step={0.01} onChange={setLogSig} format={(v) => num(Math.pow(10, v), 2)} />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\sigma_i$ of selected point" : "$\\sigma_i$ del punto elegido"} value={num(model.sigma, 3)} color="var(--viz-2)" />
          <Readout label={en ? "Perplexity $2^{H}$" : "Perplejidad $2^{H}$"} value={num(model.pp, 2)} emphasis />
          <Readout label={en ? "Entropy $H$ (bits)" : "Entropía $H$ (bits)"} value={num(model.H, 3)} />
          {adaptive ? (
            <Readout label={en ? "Bisection steps to 1e-5" : "Pasos de bisección hasta 1e-5"} value={String(model.steps)} />
          ) : (
            <Readout label={en ? "Perplexity over 110 points (min to max)" : "Perplejidad en los 110 puntos (mín a máx)"} value={spread ?? ''} />
          )}
        </>
      }
      layout="bottom"
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: two ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Neighbors of selected point: size $\\propto p_{j\\mid i}$" : "Vecinos del punto elegido: tamaño $\\propto p_{j\\mid i}$"} />
          <svg viewBox={`0 0 ${colW} ${hSc}`} width={colW} height={hSc} role="img" aria-label={en ? "Point cloud with selected point and Gaussian width" : "Nube de puntos con el punto elegido y su anchura gaussiana"} style={{ display: 'block', maxWidth: '100%' }}>
            <rect x={0.5} y={0.5} width={colW - 1} height={hSc - 1} fill="none" stroke="var(--viz-grid)" />
            <circle cx={sx(X[sel][0])} cy={sy(X[sel][1])} r={Math.round(2 * model.sigma * k * 100) / 100} fill="none" stroke="var(--viz-2)" strokeWidth={1} strokeDasharray="4 3" opacity={0.8} />
            <circle cx={sx(X[sel][0])} cy={sy(X[sel][1])} r={Math.round(model.sigma * k * 100) / 100} fill="var(--viz-2)" fillOpacity={0.12} stroke="var(--viz-2)" strokeWidth={1.4} />
            {X.map((p, j) => {
              if (j === sel) return null;
              const f = Math.sqrt(model.p[j] / pmax);
              return <circle key={j} cx={sx(p[0])} cy={sy(p[1])} r={Math.round((1.8 + 6.5 * f) * 100) / 100} fill="var(--viz-1)" fillOpacity={Math.round((0.25 + 0.6 * f) * 100) / 100} stroke="none" onClick={() => setSel(j)} style={{ cursor: 'pointer' }} />;
            })}
            <circle cx={sx(X[sel][0])} cy={sy(X[sel][1])} r={5} fill="var(--viz-2)" stroke="var(--ink)" strokeWidth={1.5} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Perplexity of $p_{\\cdot\\mid i}$ versus $\\sigma$ (bisection finds the intersection with the line)" : "Perplejidad de $p_{\\cdot\\mid i}$ frente a $\\sigma$ (la bisección busca el corte con la recta)"} />
          <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" aria-label={en ? "Perplexity versus sigma with bisection steps" : "Perplejidad en función de sigma con los pasos de la bisección"} style={{ display: 'block', maxWidth: '100%' }}>
            {yT.map((t) => (
              <g key={t.v}>
                <line x1={mL} x2={cw - 10} y1={ly(t.v)} y2={ly(t.v)} stroke="var(--viz-grid)" />
                <SvgText x={mL - 5} y={ly(t.v) + 3.5} anchor="end" weight={500} size={10.5}>{t.label}</SvgText>
              </g>
            ))}
            {sigTicks.map((s) => (
              <g key={s}>
                <line x1={lx(s)} x2={lx(s)} y1={ch - mB} y2={ch - mB + 4} stroke="var(--viz-axis)" />
                <SvgText x={lx(s)} y={ch - mB + 15} anchor="middle" weight={500} size={10.5}>{minus(String(s))}</SvgText>
              </g>
            ))}
            <SvgText x={cw - 10} y={ch - 3} anchor="end" weight={500} size={10.5}>{en ? "σ (log scale)" : "σ (escala log)"}</SvgText>
            <line x1={mL} x2={cw - 10} y1={ly(adaptive ? perp : model.pp)} y2={ly(adaptive ? perp : model.pp)} stroke="var(--ink-2)" strokeDasharray="5 4" />
            <path d={curvePath} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            {adaptive &&
              model.trace.slice(0, 9).map((t, i) => {
                const s = Math.sqrt(1 / (2 * t.beta));
                if (s < 0.02 || s > 10) return null;
                return (
                  <g key={i}>
                    <circle cx={lx(s)} cy={ly(Math.min(ymax, t.perp))} r={3.4} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1} />
                    <SvgText x={lx(s) + 5} y={ly(Math.min(ymax, t.perp)) - 5} size={10}>{String(i)}</SvgText>
                  </g>
                );
              })}
            <circle cx={lx(Math.min(10, Math.max(0.02, model.sigma)))} cy={ly(model.pp)} r={5} fill="var(--viz-2)" stroke="var(--ink)" strokeWidth={1.4} />
          </svg>
        <div style={{ minWidth: 0, marginTop: 10 }}>
            <PanelTitle text={en ? "The 36 nearest neighbors, sorted by distance: $p_{j\\mid i}$ (own scale)" : "Los 36 vecinos más cercanos, ordenados por distancia: $p_{j\\mid i}$ (escala propia)"} />
            <svg viewBox={`0 0 ${bw} ${bh}`} width={bw} height={bh} role="img" aria-label={en ? "Neighbor probabilities sorted by distance" : "Probabilidades de vecindad ordenadas por distancia"} style={{ display: 'block', maxWidth: '100%' }}>
              <line x1={mL} x2={bw - 8} y1={bh - 22} y2={bh - 22} stroke="var(--viz-axis)" />
              {near.map((j, r) => (
                <rect key={j} x={Math.round((bx(r) + 0.5) * 100) / 100} y={by(model.p[j])} width={Math.max(1, Math.round(((bw - mL - 8) / nb - 1.5) * 100) / 100)} height={Math.round((bh - 22 - by(model.p[j])) * 100) / 100} fill="var(--viz-1)" opacity={0.85} />
              ))}
              <SvgText x={mL - 5} y={14} anchor="end" weight={500} size={10.5}>{num(bmax, 3)}</SvgText>
              <SvgText x={bw - 8} y={bh - 5} anchor="end" weight={500} size={10.5}>{en ? "distance rank (1 = nearest)" : "rango de distancia (1 = más cercano)"}</SvgText>
            </svg>
          </div>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? 'selected point and its $\\sigma_i$ (circle) and $2\\sigma_i$ (dashed)' : 'punto elegido y su $\\sigma_i$ (círculo) y $2\\sigma_i$ (discontinuo)'), color: 'var(--viz-2)', kind: 'dot' },
          { label: (en ? 'other points' : 'resto de puntos'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? 'bisection steps (0 is the seed)' : 'pasos de la bisección (0 es la semilla)'), color: 'var(--viz-5)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
