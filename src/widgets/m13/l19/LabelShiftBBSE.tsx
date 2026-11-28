import type { Locale } from '@/lib/i18n';
import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Plot, Draggable, PointMark, Segment, Label, Slider, Button, Readout, Legend, LineChart, Player, useStepper, RichText, num, pct, r2, useNarrow, useWidth, type Vec2 } from '@/widgets/kit';
import { normals, uniforms, solveN } from './lib';

/*
  Interactivo 4 de m13-l19: BBSE paso a paso.
  Modelo: tres clases con x | y ~ N(mu_y, I_2), mu = (-1.3, -0.5), (1.3, -0.5), (0, 1.2); priors de origen p = (0.5, 0.3, 0.2).
  Caja negra: el clasificador de Bayes de origen, argmax_y p_y N(x; mu_y, I) (sus posteriores están calibrados en origen).
  1. Validación de origen (n = 1500): matriz de confusión conjunta C_ij = P_S(yhat = i, y = j).
  2. m puntos de destino SIN etiquetas, generados con priors q y el mismo P(x|y): distribución mu_i = P_T(yhat = i).
  3. Se resuelve C w = mu y se recortan los negativos: q_hat = p * w. EM de Saerens et al. con los posteriores exactos.
  4. Se reponderan los posteriores w_y P_S(y|x) y se mide la exactitud con las etiquetas (ocultas) de destino.
  Abajo, el error L1 de q_hat frente a m (mediana de 12 repeticiones por m) para BBSE y EM.
*/

const K = 3;
const MU: Vec2[] = [
  [-1.3, -0.5],
  [1.3, -0.5],
  [0, 1.2],
];
const P = [0.5, 0.3, 0.2];
const NVAL = 1500;
const MMAX = 10000;
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];

function posterior(x1: number, x2: number, pri: number[]): number[] {
  const l = MU.map((m, y) => Math.log(pri[y]) - 0.5 * ((x1 - m[0]) ** 2 + (x2 - m[1]) ** 2));
  const mx = Math.max(...l);
  const e = l.map((v) => Math.exp(v - mx));
  const s = e[0] + e[1] + e[2];
  return e.map((v) => v / s);
}
const argmax = (v: number[]) => (v[0] >= v[1] && v[0] >= v[2] ? 0 : v[1] >= v[2] ? 1 : 2);
const pickClass = (u: number, pri: number[]) => (u < pri[0] ? 0 : u < pri[0] + pri[1] ? 1 : 2);

/** Matriz de confusión conjunta en la validación de origen (fija). */
const VAL = (() => {
  const z = normals(71, 2 * NVAL);
  const u = uniforms(73, NVAL);
  const C = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < NVAL; i++) {
    const y = pickClass(u[i], P);
    const yh = argmax(posterior(MU[y][0] + z[2 * i], MU[y][1] + z[2 * i + 1], P));
    C[yh][y] += 1 / NVAL;
  }
  return C;
})();

interface Sample {
  y: Int8Array;
  post: number[][];
}
function drawTarget(seed: number, m: number, q: number[]): Sample {
  const z = normals(1000 + seed, 2 * m);
  const u = uniforms(2000 + seed, m);
  const y = new Int8Array(m);
  const post: number[][] = [];
  for (let i = 0; i < m; i++) {
    y[i] = pickClass(u[i], q);
    post.push(posterior(MU[y[i]][0] + z[2 * i], MU[y[i]][1] + z[2 * i + 1], P));
  }
  return { y, post };
}

function bbse(s: Sample): { mu: number[]; w: number[]; q: number[] } {
  const m = s.y.length;
  const mu = [0, 0, 0];
  for (const p of s.post) mu[argmax(p)] += 1 / m;
  const sol = solveN(VAL, mu) ?? [1, 1, 1];
  const w = sol.map((v) => Math.max(0, v));
  return { mu, w, q: w.map((v, k) => v * P[k]) };
}
function em(s: Sample): number[] {
  let q = [...P];
  for (let it = 0; it < 300; it++) {
    const acc = [0, 0, 0];
    for (const p of s.post) {
      const a = [p[0] * (q[0] / P[0]), p[1] * (q[1] / P[1]), p[2] * (q[2] / P[2])];
      const t = a[0] + a[1] + a[2];
      for (let k = 0; k < K; k++) acc[k] += a[k] / t;
    }
    const qn = acc.map((v) => v / s.post.length);
    const d = Math.max(...qn.map((v, k) => Math.abs(v - q[k])));
    q = qn;
    if (d < 1e-7) break;
  }
  return q;
}
function accuracy(s: Sample, w: number[]): number {
  let c = 0;
  for (let i = 0; i < s.post.length; i++) {
    const p = s.post[i];
    if (argmax([p[0] * w[0], p[1] * w[1], p[2] * w[2]]) === s.y[i]) c++;
  }
  return c / s.post.length;
}
const l1 = (a: number[], b: number[]) => a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0);
const normalize = (v: number[]) => {
  const s = v[0] + v[1] + v[2];
  return v.map((x) => x / s);
};

// símplex: vértices de las tres clases
const V: Vec2[] = [
  [0, 0],
  [1, 0],
  [0.5, Math.sqrt(3) / 2],
];
const toXY = (q: number[]): Vec2 => [q[0] * V[0][0] + q[1] * V[1][0] + q[2] * V[2][0], q[0] * V[0][1] + q[1] * V[1][1] + q[2] * V[2][1]];
function fromXY(p: Vec2): number[] {
  const q2 = p[1] / V[2][1];
  const q1 = p[0] - 0.5 * q2;
  const raw = [1 - q1 - q2, q1, q2].map((v) => Math.max(0.03, v));
  return normalize(raw);
}

const MS = [100, 316, 1000, 3162, 10000];
const REPS = 12;

function Stage({ step, mu, w, qb, locale }: { step: number; mu: number[]; w: number[]; qb: number[]; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useWidth<HTMLDivElement>(300);
  const cell = Math.min(46, (width - 70) / 4);
  const maxC = Math.max(...VAL.flat());
  const nu = VAL.map((r) => r[0] + r[1] + r[2]);
  const H = 3 * cell + 46;
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "BBSE calculation" : "Cálculo de BBSE"}>
        {step === 0 && (
          <g>
            <text x={44} y={12} fontSize={11} fill="var(--ink-2)">{(en ? "true y →" : 'y real →')}</text>
            {[0, 1, 2].map((i) =>
              [0, 1, 2].map((j) => (
                <g key={`${i}${j}`}>
                  <rect x={r2(44 + j * cell)} y={r2(18 + i * cell)} width={r2(cell - 3)} height={r2(cell - 3)} rx={4} fill="var(--viz-1)" fillOpacity={0.12 + 0.75 * (VAL[i][j] / maxC)} />
                  <text x={r2(44 + j * cell + (cell - 3) / 2)} y={r2(18 + i * cell + cell / 2 + 2)} fontSize={11} textAnchor="middle" fill="var(--ink)">{num(VAL[i][j], 3)}</text>
                </g>
              )),
            )}
            {[0, 1, 2].map((i) => (
              <text key={i} x={36} y={r2(18 + i * cell + cell / 2 + 2)} fontSize={11} textAnchor="end" fill={COLORS[i]}>{`ŷ=${i + 1}`}</text>
            ))}
            {[0, 1, 2].map((j) => (
              <text key={j} x={r2(44 + j * cell + (cell - 3) / 2)} y={r2(18 + 3 * cell + 12)} fontSize={11} textAnchor="middle" fill={COLORS[j]}>{`y=${j + 1}`}</text>
            ))}
          </g>
        )}
        {step === 1 && (
          <g>
            {[0, 1, 2].map((i) => {
              const bw = (width - 40) / 3;
              const x0 = 30 + i * bw;
              const sc = (H - 50) / 0.8;
              return (
                <g key={i}>
                  <rect x={r2(x0 + 4)} y={r2(H - 26 - nu[i] * sc)} width={r2(bw / 2 - 6)} height={r2(nu[i] * sc)} fill="var(--viz-1)" opacity={0.45} />
                  <rect x={r2(x0 + bw / 2)} y={r2(H - 26 - mu[i] * sc)} width={r2(bw / 2 - 6)} height={r2(mu[i] * sc)} fill="var(--viz-2)" />
                  <text x={r2(x0 + bw / 2)} y={H - 10} fontSize={11} textAnchor="middle" fill={COLORS[i]}>{`ŷ=${i + 1}`}</text>
                  <text x={r2(x0 + bw / 2 + (bw / 2 - 6) / 2)} y={r2(H - 30 - mu[i] * sc)} fontSize={10} textAnchor="middle" fill="var(--ink-2)">{num(mu[i], 2)}</text>
                </g>
              );
            })}
            <line x1={26} x2={width - 6} y1={H - 26} y2={H - 26} stroke="var(--viz-axis)" />
          </g>
        )}
        {step >= 2 && (
          <g>
            {[0, 1, 2].map((k) => (
              <g key={k}>
                <text x={8} y={r2(26 + k * 30)} fontSize={12} fill={COLORS[k]}>{(en ? `class ${k + 1}` : `clase ${k + 1}`)}</text>
                <text x={78} y={r2(26 + k * 30)} fontSize={12} fill="var(--ink)">{`ŵ = ${num(w[k], 3)}`}</text>
                <text x={r2(Math.min(width - 90, 170))} y={r2(26 + k * 30)} fontSize={12} fill="var(--ink-2)">{`q̂ = ${num(qb[k], 3)}`}</text>
              </g>
            ))}
            <text x={8} y={r2(26 + 3 * 30)} fontSize={11} fill="var(--ink-3)">{step === 2 ? (en ? "ŵ = Ĉ⁻¹ μ̂, clip at 0, q̂ = p ⊙ ŵ" : 'ŵ = Ĉ⁻¹ μ̂, negativos a 0; q̂ = p ⊙ ŵ') : (en ? "updated prediction: argmax ŵ_y P_S(y | x)" : 'predicción corregida: argmax ŵ_y P_S(y | x)')}</text>
          </g>
        )}
      </svg>
    </div>
  );
}

export default function LabelShiftBBSE({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [q, setQ] = useState<number[]>([0.2, 0.2, 0.6]);
  const [logM, setLogM] = useState(Math.log10(2000));
  const [seed, setSeed] = useState(1);
  const stepper = useStepper(4, { interval: 1600 });
  const m = Math.round(10 ** logM);

  const res = useMemo(() => {
    const s = drawTarget(seed, m, q);
    const b = bbse(s);
    const qe = em(s);
    return {
      ...b,
      qe,
      acc0: accuracy(s, [1, 1, 1]),
      accB: accuracy(s, b.w),
      accE: accuracy(s, qe.map((v, k) => v / P[k])),
      accO: accuracy(s, q.map((v, k) => v / P[k])),
    };
  }, [seed, m, q]);

  const qD = useDeferredValue(q);
  const curve = useMemo(() => {
    const eb: [number, number][] = [];
    const ee: [number, number][] = [];
    for (const mm of MS) {
      const vb: number[] = [];
      const ve: number[] = [];
      for (let r = 0; r < REPS; r++) {
        const s = drawTarget(500 + r * 7, mm, qD);
        vb.push(l1(bbse(s).q, qD));
        ve.push(l1(em(s), qD));
      }
      vb.sort((a, b) => a - b);
      ve.sort((a, b) => a - b);
      eb.push([mm, 0.5 * (vb[REPS / 2 - 1] + vb[REPS / 2])]);
      ee.push([mm, 0.5 * (ve[REPS / 2 - 1] + ve[REPS / 2])]);
    }
    return { eb, ee };
  }, [qD]);

  const step = stepper.step;
  const titles = [(en ? "1. Source confusion matrix" : '1. Matriz de confusión en origen'), (en ? "2. Target predictions" : '2. Predicciones en destino'), (en ? "3. Solve the system" : '3. Resolver el sistema'), (en ? "4. Reweight" : '4. Reponderar')];

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setQ([0.2, 0.2, 0.6]);
        setLogM(Math.log10(2000));
        setSeed(1);
        stepper.reset();
      }}
      hint={en ? "Play the four steps. Drag the true target proportions inside the triangle and vary the target sample size." : "Reproduce los cuatro pasos. Después arrastra las proporciones verdaderas del destino en el triángulo y cambia el tamaño del destino."}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => titles[s]} />
          <Slider label={en ? "Target sample size $m$" : "Tamaño del destino $m$"} value={logM} min={2} max={Math.log10(MMAX)} step={0.01} onChange={setLogM} format={(v) => String(Math.round(10 ** v))} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New target sample" : "Nueva muestra de destino"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "True $q$" : "$q$ verdadero"} value={q.map((v) => num(v, 2)).join(' · ')} />
          <Readout label={en ? "BBSE $\\hat q$" : "$\\hat q$ de BBSE"} value={res.q.map((v) => num(v, 2)).join(' · ')} color="var(--viz-5)" emphasis={step >= 2} />
          <Readout label={en ? "EM $\\hat q$" : "$\\hat q$ de EM"} value={res.qe.map((v) => num(v, 2)).join(' · ')} color="var(--viz-3)" />
          <Readout label={en ? "Uncorrected target accuracy" : "Exactitud en destino sin corregir"} value={pct(res.acc0)} />
          <Readout label={en ? "Accuracy with BBSE / EM" : "Corregida con BBSE / EM"} value={`${pct(res.accB)} / ${pct(res.accE)}`} emphasis={step >= 3} />
          <Readout label={en ? "With true $q$ (oracle)" : "Con el $q$ verdadero (oráculo)"} value={pct(res.accO)} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-0.12, 1.12]} y={[-0.12, 0.98]} height={narrow ? 260 : 300} grid={false} axes={false} ticks={false} ariaLabel={en ? "Class proportion simplex" : "Símplex de proporciones de clase"}>
            <Segment from={V[0]} to={V[1]} color="var(--ink-3)" width={1.25} />
            <Segment from={V[1]} to={V[2]} color="var(--ink-3)" width={1.25} />
            <Segment from={V[2]} to={V[0]} color="var(--ink-3)" width={1.25} />
            <Label at={V[0]} text={en ? "class 1" : "clase 1"} offset={[-6, 16]} color={COLORS[0]} />
            <Label at={V[1]} text={en ? "class 2" : "clase 2"} offset={[6, 16]} color={COLORS[1]} />
            <Label at={V[2]} text={en ? "class 3" : "clase 3"} offset={[0, -14]} color={COLORS[2]} />
            <PointMark at={toXY(P)} r={6} color="var(--viz-1)" hollow />
            <Segment from={toXY(P)} to={toXY(q)} color="var(--ink-3)" width={1} dashed />
            {step >= 2 && <PointMark at={toXY(normalize(res.q))} r={5} color="var(--viz-5)" />}
            {step >= 2 && <PointMark at={toXY(res.qe)} r={4} color="var(--viz-3)" />}
            <Draggable value={toXY(q)} onChange={(p) => setQ(fromXY(p))} color="var(--ink)" r={7} name={en ? "true target proportions" : "proporciones verdaderas en destino"} />
          </Plot>
          <Legend
            items={[
              { label: (en ? "source priors $p$" : 'priors de origen $p$'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? "true $q$ (drag)" : '$q$ verdadero (arrástralo)'), color: 'var(--ink)', kind: 'dot' },
              { label: '$\\hat q$ BBSE', color: 'var(--viz-5)', kind: 'dot' },
              { label: '$\\hat q$ EM', color: 'var(--viz-3)', kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.85rem var(--font-sans)', color: 'var(--ink)', marginBottom: '0.3rem' }}>{titles[step]}</div>
          <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.4rem' }}>
            <RichText
              text={
                [
                  (en ? `Across ${NVAL} held-out source examples, $\\hat C_{ij} = \\hat P_S(\\hat y = i, y = j)$. The estimated matrix is invertible.` : `En ${NVAL} ejemplos de validación de origen, $\\hat C_{ij} = \\hat P_S(\\hat y = i, y = j)$. Su inversa existe: el clasificador acierta más que se confunde.`),
                  (en ? `Light blue: $\\hat P_S(\\hat y)$, the row totals of $\\hat C$. Orange: $\\hat\\mu_i = \\hat P_T(\\hat y = i)$ from ${m} unlabeled target points.` : `Azul claro: $\\hat P_S(\\hat y)$, sumas por filas de $\\hat C$. Naranja: $\\hat\\mu_i = \\hat P_T(\\hat y = i)$ en ${m} puntos de destino sin etiquetas.`),
                  (en ? "Because $P(\\hat y \\mid y)$ stays fixed, $\\mu = C w$ with $w_y = q_y / p_y$. Solve the $3\\times 3$ system." : 'Como $P(\\hat y \\mid y)$ no cambia, $\\mu = C w$ con $w_y = q_y / p_y$. Se resuelve el sistema $3\\times 3$.'),
                  (en ? "Multiply each source posterior by $\\hat w_y$ and renormalize to apply the Bayes decision rule with the new priors." : 'Cada posterior de origen se multiplica por $\\hat w_y$ y se renormaliza: es la regla de Bayes con los nuevos priors.'),
                ][step]
              }
            />
          </div>
          <Stage step={step} mu={res.mu} w={res.w} qb={res.q} locale={locale} />
        </div>
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <LineChart
          height={narrow ? 200 : 220}
          endDots={false}
          marker={m}
          series={[
            { name: 'BBSE', points: curve.eb, color: 'var(--viz-5)' },
            { name: 'EM', points: curve.ee, color: 'var(--viz-3)' },
          ]}
          x={{ label: (en ? "target sample size m" : 'tamaño del destino m'), log: true, domain: [100, 10000] }}
          y={{ label: (en ? "‖q̂ − q‖₁ (median of 12)" : '‖q̂ − q‖₁ (mediana de 12)'), log: true, domain: [0.005, 0.5] }}
        />
      </div>
    </Widget>
  );
}
