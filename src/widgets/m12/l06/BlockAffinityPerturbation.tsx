import { useEffect, useMemo } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, panelTitle, scaleOf, linearTicks, CLUSTER_COLORS, SvgText, TXT } from './lib';
import { eigSym, column, njwRows, kmeans, ari, sinThetaF, opNormSym, procrustes } from './core';
import { blockAffinity, BLOCK_SIZES } from './data';

/*
  Interactivo 4 de m12-l06: perturbar una matriz por bloques.
  Pregunta: ¿por qué los autovectores de una afinidad casi diagonal por bloques siguen separando los grupos, y cuánto
  ruido aguantan?
  Modelo explícito: W(t) = (1 - t) W0 + t E (data.ts), con W0 diagonal por bloques (20, 15 y 10 nodos) y E ruido simétrico
  uniforme. Para cada t: M = D^{-1/2} W D^{-1/2}, L_sym = I - M, los tres autovectores de los menores autovalores de L_sym,
  ||sin Θ||_F frente a los de t = 0, la cota de Davis-Kahan en la versión de Yu, Wang y Samworth (2015),
  2 min(sqrt(3) ||Δ||_op, ||Δ||_F) / (λ4 - λ3), con Δ = L_sym(t) - L_sym(0) y el hueco de L_sym(0), y el ARI del algoritmo
  de Ng, Jordan y Weiss. Las filas normalizadas se alinean por Procrustes con las direcciones ideales e_1, e_2, e_3 y se
  proyectan sobre el plano ortogonal a (1, 1, 1).
*/

const BA = blockAffinity();
const n = BA.n;
const K = 3;
const STEPS = 51;
const T_GRID = Array.from({ length: STEPS }, (_, i) => i / (STEPS - 1));

function lsymOf(t: number) {
  const W = BA.W0.map((x, i) => (1 - t) * x + t * BA.E[i]);
  const d = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d[i] += W[i * n + j];
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) L[i * n + j] = (i === j ? 1 : 0) - W[i * n + j] / Math.sqrt(d[i] * d[j]);
  return { W, L };
}

const L0 = lsymOf(0).L;
const E0 = eigSym(L0, n);
const U0 = [0, 1, 2].map((j) => column(E0.V, j));
const DELTA0 = E0.values[3] - E0.values[2];
const TARGET = BA.group.map((g) => [0, 1, 2].map((j) => (j === g ? 1 : 0)));
const B1 = [1 / Math.SQRT2, -1 / Math.SQRT2, 0];
const B2 = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)];

function analyse(t: number) {
  const { W, L } = lsymOf(t);
  const e = eigSym(L, n);
  const U = [0, 1, 2].map((j) => column(e.V, j));
  const D = L.map((x, i) => x - L0[i]);
  const op = opNormSym(D, n);
  let fro = 0;
  D.forEach((x) => (fro += x * x));
  fro = Math.sqrt(fro);
  const s = sinThetaF(U0, U);
  const bound = (2 * Math.min(Math.sqrt(K) * op, fro)) / DELTA0;
  const Y = njwRows(U, K);
  const lab = kmeans(Y, K, rng(7).uniform).labels;
  const Q = procrustes(Y, TARGET);
  const YQ = Y.map((r) => [0, 1, 2].map((b) => r.reduce((acc, x, a) => acc + x * Q[a][b], 0)));
  const xy = YQ.map((r) => [r[0] * B1[0] + r[1] * B1[1] + r[2] * B1[2], r[0] * B2[0] + r[1] * B2[1] + r[2] * B2[2]] as [number, number]);
  return { W, lam: Array.from(e.values.slice(0, 5)), op, s, bound, ari: ari(lab, BA.group), xy, gapT: e.values[3] - e.values[2] };
}

// curvas sobre la rejilla de t (se calculan una vez)
const CURVES = T_GRID.map((t) => {
  const a = analyse(t);
  return { t, s: a.s, bound: a.bound, ari: a.ari };
});

export default function BlockAffinityPerturbation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const stepper = useStepper(STEPS, { interval: 160 });
  const INIT_STEP = 15; // t = 0.3
  const { setStep } = stepper;
  useEffect(() => {
    setStep(INIT_STEP);
  }, [setStep]);
  const t = T_GRID[stepper.step];

  const r = useMemo(() => analyse(t), [t]);

  const gap = 12;
  const Wf = Math.max(240, w);
  const side = narrow ? Math.min(Wf, 300) : Math.floor((Wf - gap) / 2);
  const Hc = narrow ? 170 : 180;

  // mapa de calor
  const cell = (side - 8) / n;
  const wMax = Math.max(1, ...Array.from(r.W));
  // incrustación: las direcciones ideales proyectadas forman un triángulo de radio sqrt(2/3)
  const ext = 1.05;
  const ex = scaleOf(-ext, ext, 12, side - 12);
  const ey = scaleOf(-ext, ext, side - 12, 12);
  const ideal = [0, 1, 2].map((g) => {
    const v = [0, 1, 2].map((j) => (j === g ? 1 : 0));
    return [v[0] * B1[0] + v[1] * B1[1] + v[2] * B1[2], v[0] * B2[0] + v[1] * B2[1] + v[2] * B2[2]];
  });

  // gráfica de curvas
  const mg = { l: 36, r: 12, t: 12, b: 28 };
  const cx = scaleOf(0, 1, mg.l, Wf - mg.r);
  const yTop = 2;
  const cy = scaleOf(0, yTop, Hc - mg.b, mg.t);
  const path = (f: (c: (typeof CURVES)[number]) => number) => CURVES.map((c, i) => `${i ? 'L' : 'M'}${cx(c.t)},${cy(Math.max(0, Math.min(yTop, f(c))))}`).join('');

  const reset = () => {
    stepper.setPlaying(false);
    stepper.setStep(INIT_STEP);
  };

  const msg =
    t === 0
      ? (en ? 'Ideal case: $L_{\\mathrm{sym}}$ is block diagonal, $\\lambda_1 = \\lambda_2 = \\lambda_3 = 0$, and each normalized row falls exactly on one of the three vertices.' : 'Caso ideal: $L_{\\mathrm{sym}}$ es diagonal por bloques, $\\lambda_1 = \\lambda_2 = \\lambda_3 = 0$ y cada fila normalizada cae exactamente en uno de los tres vértices.')
      : r.ari > 0.99
        ? (en ? `The subspace barely rotates, $\\|\\sin\\Theta\\|_F = ${num(r.s, 3)}$, and rows form three clouds around the vertices: the partition is perfect.${r.bound >= 1 ? (en ? ' The Davis–Kahan bound already exceeds 1: it is a worst-case guarantee, very pessimistic here.' : ' La cota de Davis-Kahan ya es mayor que 1: es una garantía de peor caso, muy pesimista aquí.') : ''}` : `El subespacio apenas gira, $\\|\\sin\\Theta\\|_F = ${num(r.s, 3)}$, y las filas forman tres nubes alrededor de los vértices: la partición es perfecta.${r.bound >= 1 ? (en ? ' The Davis–Kahan bound already exceeds 1: it is a worst-case guarantee, very pessimistic here.' : ' La cota de Davis-Kahan ya es mayor que 1: es una garantía de peor caso, muy pesimista aquí.') : ''}`)
        : (en ? `The gap $\\lambda_4 - \\lambda_3$ has closed (${num(r.gapT, 3)}): the leading-three-eigenvector subspace rotates toward noise directions, clouds mix, and ARI falls to ${num(r.ari, 2)}.` : `El hueco $\\lambda_4 - \\lambda_3$ se ha cerrado (${num(r.gapT, 3)}): el subespacio de los tres primeros autovectores gira hacia direcciones de ruido, las nubes se mezclan y el ARI cae a ${num(r.ari, 2)}.`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Adjust mixture $t$ or press play. Affinity loses its blocks, normalized rows scatter around vertices, and curves compare actual rotation with the bound." : "Mueve la mezcla $t$ o pulsa reproducir. La afinidad pierde los bloques, las filas normalizadas se dispersan alrededor de los vértices y las curvas comparan el giro real con la cota."}
      controls={
        <>
          <Slider
            label={en ? "Noise mixture $t$ en $W = (1 - t)\\,W_0 + t\\,E$" : "Mezcla de ruido $t$ en $W = (1 - t)\\,W_0 + t\\,E$"}
            value={t}
            min={0}
            max={1}
            step={0.02}
            onChange={(v) => {
              stepper.setPlaying(false);
              stepper.setStep(Math.round(v * (STEPS - 1)));
            }}
            format={(v) => num(v, 2)}
            color="var(--viz-5)"
          />
          <Player stepper={stepper} label={(s) => `t = ${num(T_GRID[s], 2)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Gap of $L_{\\mathrm{sym}}(t)$: $\\lambda_4 - \\lambda_3$" : "Hueco de $L_{\\mathrm{sym}}(t)$: $\\lambda_4 - \\lambda_3$"} value={num(r.gapT, 3)} />
          <Readout label={en ? "$\\|\\Delta\\|_{\\mathrm{op}}$, perturbation of $L_{\\mathrm{sym}}$" : "$\\|\\Delta\\|_{\\mathrm{op}}$, perturbación de $L_{\\mathrm{sym}}$"} value={num(r.op, 3)} />
          <Readout label={en ? "$\\|\\sin\\Theta\\|_F$ actual (maximum $\\sqrt{3} \\approx 1.73$)" : "$\\|\\sin\\Theta\\|_F$ real (máximo $\\sqrt{3} \\approx 1.73$)"} value={num(r.s, 3)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Davis–Kahan bound" : "Cota de Davis-Kahan"} value={num(r.bound, 3)} color="var(--viz-8)" />
          <Readout label={en ? "NJW ARI" : "ARI de NJW"} value={num(r.ari, 3)} color="var(--viz-3)" />
          <Callout tone={r.ari > 0.99 ? 'info' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap, alignItems: 'start', justifyItems: narrow ? 'center' : 'stretch' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={(en ? `Affinity $W$ (${n} × ${n}, nodes ordered by block)` : `Afinidad $W$ (${n} × ${n}, nodos ordenados por bloque)`)} />
            </div>
            <svg viewBox={`0 0 ${side} ${side}`} width={side} height={side} role="img" aria-label={en ? "Affinity matrix heat map" : "Mapa de calor de la matriz de afinidad"} style={{ display: 'block', maxWidth: '100%' }}>
              {Array.from({ length: n * n }, (_, idx) => {
                const i = Math.floor(idx / n);
                const j = idx % n;
                const v = r.W[idx];
                if (v <= 0) return null;
                return <rect key={idx} x={Math.round((4 + j * cell) * 100) / 100} y={Math.round((4 + i * cell) * 100) / 100} width={Math.round((cell + 0.3) * 100) / 100} height={Math.round((cell + 0.3) * 100) / 100} fill="var(--viz-1)" opacity={Math.round((v / wMax) * 100) / 100} />;
              })}
              {(() => {
                let o = 0;
                return BLOCK_SIZES.map((s, b) => {
                  const x = 4 + o * cell;
                  o += s;
                  return <rect key={b} x={x} y={x} width={s * cell} height={s * cell} fill="none" stroke={CLUSTER_COLORS[b]} strokeWidth={1.6} />;
                });
              })()}
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "Normalized rows of $[u_1\\ u_2\\ u_3]$, aligned and projected; color: true block" : "Filas normalizadas de $[u_1\\ u_2\\ u_3]$, alineadas y proyectadas; color: bloque verdadero"} />
            </div>
            <svg viewBox={`0 0 ${side} ${side}`} width={side} height={side} role="img" aria-label={en ? "Normalized rows of eigenvectors" : "Filas normalizadas de los autovectores"} style={{ display: 'block', maxWidth: '100%' }}>
              <rect x={0.5} y={0.5} width={side - 1} height={side - 1} fill="none" stroke="var(--viz-grid)" />
              <polygon points={ideal.map((p) => `${ex(p[0])},${ey(p[1])}`).join(' ')} fill="none" stroke="var(--viz-axis)" strokeDasharray="4 4" />
              {r.xy.map((p, i) => (
                <circle key={i} cx={ex(p[0])} cy={ey(p[1])} r={3.6} fill={CLUSTER_COLORS[BA.group[i]]} fillOpacity={0.7} stroke="var(--viz-surface)" strokeWidth={0.6} />
              ))}
              {ideal.map((p, g) => (
                <g key={g}>
                  <circle cx={ex(p[0])} cy={ey(p[1])} r={6.5} fill="none" stroke={CLUSTER_COLORS[g]} strokeWidth={2} />
                  <SvgText x={ex(p[0]) + (p[0] > 0.1 ? -10 : 10)} y={ey(p[1]) + (p[1] > 0 ? -10 : 18)} anchor={p[0] > 0.1 ? 'end' : 'start'} color={CLUSTER_COLORS[g]}>
                    {`e${['₁', '₂', '₃'][g]}`}
                  </SvgText>
                </g>
              ))}
            </svg>
          </div>
        </div>
        <div style={panelTitle}>
          <RichText text={en ? "Subspace rotation $\\|\\sin\\Theta\\|_F$ (blue), Davis–Kahan bound (red, clipped at 2) and ARI (green) versus $t$" : "Giro del subespacio $\\|\\sin\\Theta\\|_F$ (azul), cota de Davis-Kahan (rojo, recortada en 2) y ARI (verde) frente a $t$"} />
        </div>
        <svg viewBox={`0 0 ${Wf} ${Hc}`} width={Wf} height={Hc} role="img" aria-label={en ? "Rotation, bound and ARI curves versus noise mixture" : "Curvas de giro, cota y ARI frente a la mezcla de ruido"} style={{ display: 'block', maxWidth: '100%' }}>
          <g aria-hidden="true">
            {linearTicks(0, yTop, 4).map((tk, i) => (
              <g key={i}>
                <line x1={mg.l} x2={Wf - mg.r} y1={cy(tk.v)} y2={cy(tk.v)} stroke="var(--viz-grid)" />
                <text x={mg.l - 5} y={cy(tk.v) + 3.8} textAnchor="end" style={TXT}>
                  {tk.label}
                </text>
              </g>
            ))}
            {linearTicks(0, 1, 5).map((tk, i) => (
              <text key={i} x={cx(tk.v)} y={Hc - mg.b + 14} textAnchor="middle" style={TXT}>
                {tk.label}
              </text>
            ))}
            <line x1={mg.l} x2={Wf - mg.r} y1={Hc - mg.b} y2={Hc - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
            <text x={(mg.l + Wf - mg.r) / 2} y={Hc - 2} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              mezcla t
            </text>
          </g>
          <path d={path((c) => c.bound)} fill="none" stroke="var(--viz-8)" strokeWidth={2} strokeDasharray="6 4" />
          <path d={path((c) => c.s)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
          <path d={path((c) => c.ari)} fill="none" stroke="var(--viz-3)" strokeWidth={2.2} />
          <line x1={cx(t)} x2={cx(t)} y1={mg.t} y2={Hc - mg.b} stroke="var(--viz-5)" strokeWidth={1.8} />
          <circle cx={cx(t)} cy={cy(Math.min(yTop, r.s))} r={4} fill="var(--viz-1)" />
          <circle cx={cx(t)} cy={cy(Math.max(0, r.ari))} r={4} fill="var(--viz-3)" />
        </svg>
      </div>
      <Legend
        items={[
          { label: (en ? 'actual $\\|\\sin\\Theta\\|_F$' : '$\\|\\sin\\Theta\\|_F$ real'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? 'bound $2\\min(\\sqrt{3}\\|\\Delta\\|_{\\mathrm{op}}, \\|\\Delta\\|_F)/(\\lambda_4 - \\lambda_3)$' : 'cota $2\\min(\\sqrt{3}\\|\\Delta\\|_{\\mathrm{op}}, \\|\\Delta\\|_F)/(\\lambda_4 - \\lambda_3)$'), color: 'var(--viz-8)', kind: 'dash' },
          { label: (en ? 'NJW ARI' : 'ARI de NJW'), color: 'var(--viz-3)', kind: 'line' },
          { label: (en ? 'ideal vertex $e_g$ of each block' : 'vértice ideal $e_g$ de cada bloque'), color: 'var(--ink-3)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
