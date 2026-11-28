import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, RichText, Legend, useWidth, r2, num } from '@/widgets/kit';
import { kleeMinty, perturb, dantzig, pivotStats, cubeVertices3, type LP } from './lib';

/*
  Interactivo 1 de m08-l33: peor caso frente a suavizado.
  Pregunta: ¿el comportamiento exponencial del símplex en el cubo de Klee-Minty sobrevive a un poco de ruido?
  Arriba, el cubo de Klee-Minty de dimensión 3 sin ruido y con ruido σ: el camino del símplex (regla de Dantzig,
  desde el origen) recorre los 8 vértices en el primero y se acorta en el segundo. Abajo, pivotes frente a la dimensión
  n (escala logarítmica) para σ = 0 (2^n − 1) y para el σ elegido (media y rango de 24 sorteos), y pivotes frente a σ
  para el n elegido. Todo se calcula en vivo con el mismo modelo de perturbación que la celda de Python de la lección.
*/

const C_KM = 'var(--viz-8)';
const C_SM = 'var(--viz-1)';
const C_EDGE = 'var(--ink-3)';
const REPS = 24;
const SIGMAS = Array.from({ length: 15 }, (_, i) => 10 ** (-5 + (4.5 * i) / 14));
const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };

function CubePanel({ lp, x0, y0, s, color, title, en }: { lp: LP; x0: number; y0: number; s: number; color: string; title: string; en: boolean }) {
  const verts = cubeVertices3(lp);
  const run = dantzig(lp, 100, true);
  // cada coordenada se divide por su máximo sobre los vértices del poliedro dibujado (5^i sin ruido)
  const scale = [0, 1, 2].map((i) => Math.max(1e-9, ...verts.filter((v): v is number[] => !!v).map((v) => v[i])));
  const proj = (x: number[]) => {
    const u = x.map((v, i) => Math.min(1.05, Math.max(-0.05, v / scale[i])));
    return [r2(x0 + s * (u[0] - u[1]) * 0.866), r2(y0 - s * (u[2] - 0.5 * (u[0] + u[1])))] as const;
  };
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (let k = 0; k < 3; k++) if (!(a & (1 << k))) edges.push([a, a | (1 << k)]);
  const pts = run.path.map(proj);
  return (
    <g>
      <text x={r2(x0)} y={r2(y0 - s * 1.32)} textAnchor="middle" style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
        {title}
      </text>
      {edges.map(([a, b]) => {
        const va = verts[a];
        const vb = verts[b];
        if (!va || !vb) return null;
        const pa = proj(va);
        const pb = proj(vb);
        return <line key={`${a}-${b}`} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} stroke={C_EDGE} strokeWidth={1} strokeDasharray="3 3" />;
      })}
      {verts.map((v, k) => {
        if (!v) return null;
        const p = proj(v);
        return <circle key={k} cx={p[0]} cy={p[1]} r={3} fill="var(--viz-surface)" stroke={C_EDGE} />;
      })}
      {pts.length > 1 && (
        <polyline points={pts.map((p) => `${p[0]},${p[1]}`).join(' ')} fill="none" stroke={color} strokeWidth={2.6} strokeLinejoin="round" opacity={0.9} />
      )}
      {pts.map((p, k) => (
        <g key={k}>
          <circle cx={p[0]} cy={p[1]} r={k === pts.length - 1 ? 8 : 7} fill={k === pts.length - 1 ? color : 'var(--viz-surface)'} stroke={color} strokeWidth={1.6} />
          <text x={p[0]} y={r2(p[1] + 3.5)} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fontWeight: 700, fill: k === pts.length - 1 ? 'var(--viz-surface)' : color }}>
            {k}
          </text>
        </g>
      ))}
      <text x={r2(x0)} y={r2(y0 + s * 1.2)} textAnchor="middle" style={{ ...txt, fill: color, fontWeight: 600 }}>
        {run.pivots} {en ? 'pivots' : 'pivotes'}
      </text>
    </g>
  );
}

export default function SmoothedSimplex({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logSigma, setLogSigma] = useState(-1);
  const [noNoise, setNoNoise] = useState(false);
  const [n, setN] = useState(8);
  const [seed, setSeed] = useState(1);
  const [ref, W] = useWidth<HTMLDivElement>(600, 280);

  const sigma = noNoise ? 0 : 10 ** logSigma;
  const lp3 = useMemo(() => kleeMinty(3), []);
  const lp3s = useMemo(() => perturb(lp3, sigma, 1000 + seed), [lp3, sigma, seed]);

  const ns = useMemo(() => Array.from({ length: 9 }, (_, i) => i + 2), []);
  const vsN = useMemo(() => ns.map((k) => pivotStats(k, sigma, REPS, seed)), [ns, sigma, seed]);
  const vsSigma = useMemo(() => SIGMAS.map((s) => pivotStats(n, s, REPS, seed)), [n, seed]);
  const here = vsN[n - 2];
  const worst = 2 ** n - 1;

  // ---------- geometría ----------
  const narrow = W < 520;
  const cubeS = narrow ? Math.min(78, (W - 30) / 4.2) : 82;
  const cubeH = cubeS * 2.8 + 18;
  const mL = 40;
  const mR = 12;
  const chartW = narrow ? W - mL - mR : (W - 2 * mL - 2 * mR - 18) / 2;
  const chartH = narrow ? 150 : 180;
  const top2 = cubeH + 24;
  const yLog = (p: number, top: number) => top + chartH - (Math.log2(Math.max(1, p)) / 10) * chartH;
  const xN = (k: number, left: number) => left + ((k - 2) / 8) * chartW;
  const xS = (s: number, left: number) => left + ((Math.log10(s) + 5) / 4.5) * chartW;
  const left2 = mL;
  const left3 = narrow ? mL : mL + chartW + mR + 18 + mL;
  const top3 = narrow ? top2 + chartH + 48 : top2;
  const H = top3 + chartH + 34;

  const yTicks = [1, 4, 16, 64, 256, 1024];
  const axis = (left: number, top: number) => (
    <g>
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={left} x2={r2(left + chartW)} y1={r2(yLog(v, top))} y2={r2(yLog(v, top))} stroke="var(--viz-grid)" />
          <text x={left - 5} y={r2(yLog(v, top) + 3.5)} textAnchor="end" style={txt}>
            {v}
          </text>
        </g>
      ))}
    </g>
  );

  const pathOf = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'} ${r2(a)} ${r2(b)}`).join(' ');
  const band = (lo: [number, number][], hi: [number, number][]) => `${pathOf(hi)} ${lo
    .slice()
    .reverse()
    .map(([a, b]) => `L ${r2(a)} ${r2(b)}`)
    .join(' ')} Z`;

  const status = (() => {
    if (sigma === 0) return { tone: 'warn' as const, text: en ? `Without noise, Dantzig’s rule traverses the $2^n - 1 = ${worst}$ pivots of the ${n}-dimensional Klee–Minty cube: each additional dimension doubles the work.` : `Sin ruido, la regla de Dantzig recorre los $2^n - 1 = ${worst}$ pivotes del cubo de Klee-Minty de dimensión ${n}: cada dimensión más duplica el trabajo.` };
    const ratio = worst / here.mean;
    if (ratio > 3) return { tone: 'good' as const, text: en ? `With $\\sigma = ${num(sigma, sigma < 0.01 ? 4 : 3)}$ the mean drops to ${num(here.mean, 1)} pivots in dimension ${n}, ${num(ratio, 0)} times less than the worst case. The blue curve grows slowly with $n$: the exponential path is a fragile balance.` : `Con $\\sigma = ${num(sigma, sigma < 0.01 ? 4 : 3)}$ la media baja a ${num(here.mean, 1)} pivotes en dimensión ${n}, ${num(ratio, 0)} veces menos que el peor caso. La curva azul crece despacio con $n$: el camino exponencial es un equilibrio frágil.` };
    return { tone: 'info' as const, text: en ? `With $\\sigma = ${num(sigma, 5)}$ the noise is still too small to break the structure in dimension ${n}: ${num(here.mean, 1)} pivots on average. Increase $\\sigma$ or lower $n$.` : `Con $\\sigma = ${num(sigma, 5)}$ el ruido todavía es demasiado pequeño para romper la estructura en dimensión ${n}: ${num(here.mean, 1)} pivotes de media. Sube $\\sigma$ o baja $n$.` };
  })();

  return (
    <Widget
      onReset={() => {
        setLogSigma(-1);
        setNoNoise(false);
        setN(8);
        setSeed(1);
      }}
      hint={en ? "Compare the two cubes: the numbers show the order in which simplex visits vertices. Then adjust $\\sigma$ and watch the curves below change." : "Compara los dos cubos: los números son el orden en que el símplex visita los vértices. Después mueve $\\sigma$ y mira cómo cambian las curvas de abajo."}
      controls={
        <>
          <Slider label={en ? "Noise $\\log_{10}\\sigma$" : "Ruido $\\log_{10}\\sigma$"} value={logSigma} min={-5} max={-0.5} step={0.25} onChange={setLogSigma} format={(v) => `σ = ${num(10 ** v, v < -2 ? 5 : 3)}`} disabled={noNoise} color={C_SM} />
          <Toggle label={en ? "No noise ($\\sigma = 0$)" : "Sin ruido ($\\sigma = 0$)"} checked={noNoise} onChange={setNoNoise} color={C_KM} />
          <Slider label={en ? "Dimension $n$ (charts)" : "Dimensión $n$ (gráficas)"} value={n} min={2} max={10} step={1} onChange={setN} format={(v) => String(v)} />
          <Button onClick={() => setSeed(seed + 1)}>{en ? 'Resample noise' : 'Otro sorteo del ruido'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Worst case $2^n - 1$" : "Peor caso $2^n - 1$"} value={String(worst)} color={C_KM} />
          <Readout label={en ? `Mean with noise (${here.count} samples)` : `Media con ruido (${here.count} sorteos)`} value={num(here.mean, 1)} color={C_SM} emphasis />
          <Readout label={en ? "Range with noise" : "Rango con ruido"} value={sigma === 0 ? (en ? 'no sampling' : 'sin sorteo') : `${here.min} ${en ? 'to' : 'a'} ${here.max}`} />
          <Readout label={en ? "Reduction" : "Reducción"} value={sigma === 0 ? '1×' : `${num(worst / here.mean, 1)}×`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Simplex path on the Klee–Minty cube with and without noise, and pivots versus dimension and noise" : "Camino del símplex en el cubo de Klee-Minty con y sin ruido, y pivotes frente a la dimensión y al ruido"} style={{ display: 'block', maxWidth: '100%' }}>
          <CubePanel lp={lp3} x0={r2(W * 0.27)} y0={r2(cubeS * 1.5 + 8)} s={cubeS} color={C_KM} title="Klee-Minty, n = 3" en={en} />
          <CubePanel lp={lp3s} x0={r2(W * 0.73)} y0={r2(cubeS * 1.5 + 8)} s={cubeS} color={C_SM} title={sigma === 0 ? (en ? 'same cube (σ = 0)' : 'mismo cubo (σ = 0)') : `${en ? 'with noise' : 'con ruido'} σ = ${num(sigma, sigma < 0.01 ? 4 : 3)}`} en={en} />

          {/* ---- pivotes frente a n ---- */}
          <text x={left2} y={top2 - 8} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Pivots versus dimension n' : 'Pivotes frente a la dimensión n'}
          </text>
          {axis(left2, top2)}
          {ns.map((k) => (
            <text key={k} x={r2(xN(k, left2))} y={r2(top2 + chartH + 14)} textAnchor="middle" style={txt}>
              {k}
            </text>
          ))}
          <path d={pathOf(ns.map((k) => [xN(k, left2), yLog(2 ** k - 1, top2)]))} fill="none" stroke={C_KM} strokeWidth={2.2} />
          {sigma > 0 && (
            <>
              <path d={band(ns.map((k, i) => [xN(k, left2), yLog(vsN[i].min, top2)]), ns.map((k, i) => [xN(k, left2), yLog(vsN[i].max, top2)]))} fill={C_SM} opacity={0.15} />
              <path d={pathOf(ns.map((k, i) => [xN(k, left2), yLog(vsN[i].mean, top2)]))} fill="none" stroke={C_SM} strokeWidth={2.4} />
            </>
          )}
          <line x1={r2(xN(n, left2))} x2={r2(xN(n, left2))} y1={top2} y2={top2 + chartH} stroke="var(--line-strong)" strokeDasharray="3 3" />
          <circle cx={r2(xN(n, left2))} cy={r2(yLog(here.mean, top2))} r={4.5} fill={sigma === 0 ? C_KM : C_SM} stroke="var(--viz-surface)" strokeWidth={1.5} />

          {/* ---- pivotes frente a σ ---- */}
          <text x={left3} y={top3 - 8} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Pivots versus σ' : 'Pivotes frente a σ'} (n = {n})
          </text>
          {axis(left3, top3)}
          {[-5, -4, -3, -2, -1].map((e) => (
            <text key={e} x={r2(xS(10 ** e, left3))} y={r2(top3 + chartH + 14)} textAnchor="middle" style={txt}>
              {`1e${e}`.replace('-', '−')}
            </text>
          ))}
          <line x1={left3} x2={r2(left3 + chartW)} y1={r2(yLog(worst, top3))} y2={r2(yLog(worst, top3))} stroke={C_KM} strokeWidth={1.6} strokeDasharray="6 4" />
          <path d={band(SIGMAS.map((s, i) => [xS(s, left3), yLog(vsSigma[i].min, top3)]), SIGMAS.map((s, i) => [xS(s, left3), yLog(vsSigma[i].max, top3)]))} fill={C_SM} opacity={0.15} />
          <path d={pathOf(SIGMAS.map((s, i) => [xS(s, left3), yLog(vsSigma[i].mean, top3)]))} fill="none" stroke={C_SM} strokeWidth={2.4} />
          {sigma > 0 && (
            <>
              <line x1={r2(xS(sigma, left3))} x2={r2(xS(sigma, left3))} y1={top3} y2={top3 + chartH} stroke="var(--line-strong)" strokeDasharray="3 3" />
              <circle cx={r2(xS(sigma, left3))} cy={r2(yLog(here.mean, top3))} r={4.5} fill={C_SM} stroke="var(--viz-surface)" strokeWidth={1.5} />
            </>
          )}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'no noise: $2^n - 1$ pivots' : 'sin ruido: $2^n - 1$ pivotes', color: C_KM, kind: 'line' },
              { label: en ? 'with noise: mean of 24 samples (excluding unbounded)' : 'con ruido: media de 24 sorteos (sin los no acotados)', color: C_SM, kind: 'line' },
              { label: en ? 'range (minimum to maximum)' : 'rango (mínimo a máximo)', color: C_SM, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
