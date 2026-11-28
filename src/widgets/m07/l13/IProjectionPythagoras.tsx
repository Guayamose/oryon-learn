import { useCallback, useId, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Segment,
  PointMark,
  Draggable,
  Slider,
  Toggle,
  Select,
  Readout,
  Callout,
  RichText,
  Legend,
  usePlot,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { ClientOnly, PlotText, bary, fromBary, gibbs, kl, num, panelTitleStyle, px } from './lib';

/*
  Interactivo 3 de m07-l13: Pitágoras en el símplex.
  Pregunta: si proyecto p sobre el conjunto de distribuciones con un momento fijado, ¿qué geometría tiene la KL?
  En el triángulo de distribuciones sobre 3 resultados, la restricción E_q[f] = μ es un segmento L. La I-proyección
  q* = argmin_{q ∈ L} D(q‖p) es el corte de L con la familia exponencial que pasa por p (q ∝ p e^{λf}, discontinua),
  y la curva de nivel de D(·‖p) que pasa por q* es tangente a L. Para todo r de L:
  D(r‖p) = D(r‖q*) + D(q*‖p), comprobado en directo con barras apiladas. Con la proyección «al revés»
  (argmin D(p‖q)) la igualdad falla.
*/

type FKey = 'mean' | 'p1' | 'skew';
const FEATS: Record<FKey, { label: string; f: number[]; range: [number, number]; mu: number }> = {
  mean: { label: 'Media: f = (0, 1, 2)', f: [0, 1, 2], range: [0.03, 1.97], mu: 1.35 },
  p1: { label: 'Una probabilidad: f = (1, 0, 0)', f: [1, 0, 0], range: [0.03, 0.97], mu: 0.15 },
  skew: { label: 'Asimétrica: f = (0, 1, 4)', f: [0, 1, 4], range: [0.05, 3.95], mu: 2.2 },
};
const P0 = [0.55, 0.3, 0.15];
const T0 = 0.25;
const V: Vec2[] = [[0, 0], [1, 0], [0.5, Math.sqrt(3) / 2]];

/** Extremos del segmento L = {q ≥ 0, Σq = 1, Σ q f = μ}. */
function segmentEnds(f: number[], mu: number): [number[], number[]] {
  const pts: number[][] = [];
  for (let i = 0; i < 3; i++) {
    const [j, k] = [0, 1, 2].filter((x) => x !== i);
    if (Math.abs(f[k] - f[j]) < 1e-12) continue;
    const qk = (mu - f[j]) / (f[k] - f[j]);
    if (qk < -1e-12 || qk > 1 + 1e-12) continue;
    const q = [0, 0, 0];
    q[k] = Math.min(1, Math.max(0, qk));
    q[j] = 1 - q[k];
    if (!pts.some((p) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1e-9)) pts.push(q);
  }
  pts.sort((a, b) => fromBary(a)[0] - fromBary(b)[0] || fromBary(a)[1] - fromBary(b)[1]);
  return [pts[0], pts[pts.length - 1]];
}

const lerp3 = (a: number[], b: number[], t: number) => a.map((v, i) => (1 - t) * v + t * b[i]);

/** I-proyección: q ∝ p e^{λ f} con E_q[f] = μ (la media crece con λ: bisección). */
function iProject(p: number[], f: number[], mu: number): { q: number[]; lam: number } {
  let lo = -80;
  let hi = 80;
  const logp = p.map(Math.log);
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const q = gibbs([mid], [f], logp);
    if (q.reduce((s, v, j) => s + v * f[j], 0) < mu) lo = mid;
    else hi = mid;
  }
  const lam = (lo + hi) / 2;
  return { q: gibbs([lam], [f], logp), lam };
}

/** Proyección «inversa» argmin_{q ∈ L} D(p‖q), por sección áurea sobre el parámetro del segmento (convexa). */
function mProject(p: number[], a: number[], b: number[]): number[] {
  let lo = 0;
  let hi = 1;
  const g = (Math.sqrt(5) - 1) / 2;
  const F = (t: number) => kl(p, lerp3(a, b, t));
  for (let i = 0; i < 80; i++) {
    const m1 = hi - g * (hi - lo);
    const m2 = lo + g * (hi - lo);
    if (F(m1) < F(m2)) hi = m2;
    else lo = m1;
  }
  return lerp3(a, b, (lo + hi) / 2);
}

function Triangle({ children }: { children?: React.ReactNode }) {
  const { sx, sy } = usePlot();
  const pts = V.map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  return (
    <g>
      <polygon points={pts} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.5} strokeLinejoin="round" />
      {children}
    </g>
  );
}

function Clipped({ children }: { children: React.ReactNode }) {
  const { sx, sy } = usePlot();
  const uid = useId().replace(/:/g, '');
  const pts = V.map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  return (
    <g>
      <defs>
        <clipPath id={`tri${uid}`}>
          <polygon points={pts} />
        </clipPath>
      </defs>
      <g clipPath={`url(#tri${uid})`}>{children}</g>
    </g>
  );
}

function Bar({ label, parts, scale }: { label: string; parts: { v: number; color: string }[]; scale: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 8.5rem) minmax(0, 1fr)', alignItems: 'center', gap: '0.5rem', margin: '0.2rem 0' }}>
      <div style={{ font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
        <RichText text={label} />
      </div>
      <div style={{ display: 'flex', height: 14, minWidth: 0, background: 'var(--surface-2)', borderRadius: 3, overflow: 'hidden' }}>
        {parts.map((pt, i) => (
          <div key={i} style={{ width: `${(Math.max(0, Math.min(100, (100 * pt.v) / scale))).toFixed(2)}%`, background: pt.color, opacity: 0.9, borderRight: i < parts.length - 1 ? '1.5px solid var(--surface)' : undefined }} />
        ))}
      </div>
    </div>
  );
}

export default function IProjectionPythagoras({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fk, setFk] = useState<FKey>('mean');
  const [mu, setMu] = useState(FEATS.mean.mu);
  const [p, setP] = useState<number[]>(P0);
  const [t, setT] = useState(T0);
  const [showM, setShowM] = useState(false);
  const [showLevel, setShowLevel] = useState(true);
  const narrow = useNarrow();

  const { f, range } = FEATS[fk];
  const [a, b] = useMemo(() => segmentEnds(f, mu), [fk, mu]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = lerp3(a, b, t);
  const { q: qs, lam } = useMemo(() => iProject(p, f, mu), [p[0], p[1], p[2], fk, mu]); // eslint-disable-line react-hooks/exhaustive-deps
  const qm = useMemo(() => mProject(p, a, b), [p[0], p[1], p[2], a[0], a[1], b[0], b[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const Drp = kl(r, p);
  const Drq = kl(r, qs);
  const Dqp = kl(qs, p);
  const Drm = kl(r, qm);
  const Dmp = kl(qm, p);

  const family = useMemo(() => {
    const out: Vec2[] = [];
    const logp = p.map(Math.log);
    for (let i = 0; i <= 200; i++) {
      const u = -4 + (8 * i) / 200;
      out.push(fromBary(gibbs([Math.sinh(u) * 3], [f], logp)));
    }
    return out;
  }, [p[0], p[1], p[2], fk]); // eslint-disable-line react-hooks/exhaustive-deps

  const fD = useCallback(
    (x: number, y: number) => {
      const c = bary(x, y).map((v) => Math.max(1e-9, v));
      const s = c[0] + c[1] + c[2];
      return Math.min(20, kl(c.map((v) => v / s), p));
    },
    [p],
  );
  const level = useMemo(() => [Math.max(1e-4, Dqp)], [Dqp]);
  const bands = useMemo(() => [0.05, 0.15, 0.3, 0.5, 0.8, 1.2].filter((v) => Math.abs(v - Dqp) > 0.02), [Dqp]);

  const toBaryInside = (pt: Vec2) => {
    const c = bary(pt[0], pt[1]).map((v) => Math.max(0.02, v));
    const s = c[0] + c[1] + c[2];
    return c.map((v) => v / s);
  };
  const onP = (pt: Vec2) => setP(toBaryInside(pt));
  const A = fromBary(a);
  const B = fromBary(b);
  const constrainR = (pt: Vec2): Vec2 => {
    const d: Vec2 = [B[0] - A[0], B[1] - A[1]];
    const tt = Math.max(0, Math.min(1, ((pt[0] - A[0]) * d[0] + (pt[1] - A[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1)));
    return [A[0] + tt * d[0], A[1] + tt * d[1]];
  };
  const onR = (pt: Vec2) => {
    const d: Vec2 = [B[0] - A[0], B[1] - A[1]];
    setT(Math.max(0, Math.min(1, ((pt[0] - A[0]) * d[0] + (pt[1] - A[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1))));
  };

  const reset = () => {
    setFk('mean');
    setMu(FEATS.mean.mu);
    setP(P0);
    setT(T0);
    setShowM(false);
    setShowLevel(true);
  };

  const pXY = fromBary(p);
  const rXY = fromBary(r);
  const qXY = fromBary(qs);
  const mXY = fromBary(qm);
  const f3 = (v: number[]) => `(${v.map((x) => num(x, 3)).join(', ')})`;
  const scale = Math.max(0.05, Drp, Drq + Dqp, showM ? Drm + Dmp : 0) * 1.08;
  const resid = Drp - Drq - Dqp;
  const residM = Drp - Drm - Dmp;
  const pIn = Math.abs(p.reduce((s, v, i) => s + v * f[i], 0) - mu) < 1e-3;

  const status = (() => {
    if (pIn) return { tone: 'info' as const, text: en ? '$p$ already meets the constraint: $q^* = p$, $\\KL(q^*\\,\\|\\,p) = 0$ and the theorem reduces to $\\KL(r\\,\\|\\,p) = \\KL(r\\,\\|\\,p)$.' : '$p$ ya cumple la restricción: $q^* = p$, $\\KL(q^*\\,\\|\\,p) = 0$ y el teorema se reduce a $\\KL(r\\,\\|\\,p) = \\KL(r\\,\\|\\,p)$.' };
    if (showM && Math.abs(residM) > 1e-3)
      return { tone: 'warn' as const, text: en ? `With reverse projection $q_M$, the sum does not match: it differs from $\\KL(r\\,\\|\\,p)$ by ${num(Math.abs(residM), 4)} nats. Pythagoras applies to $\\argmin_q \\KL(q\\,\\|\\,p)$.` : `Con la proyección al revés, $q_M$, la suma no cuadra: se desvía ${num(Math.abs(residM), 4)} nats de $\\KL(r\\,\\|\\,p)$. Pitágoras es propio de $\\argmin_q \\KL(q\\,\\|\\,p)$.` };
    return { tone: 'good' as const, text: en ? 'Wherever you move $r$, the bars are equal: $\\KL(r\\,\\|\\,p) = \\KL(r\\,\\|\\,q^*) + \\KL(q^*\\,\\|\\,p)$.' : 'Muevas $r$ por donde lo muevas, las dos barras miden lo mismo: $\\KL(r\\,\\|\\,p) = \\KL(r\\,\\|\\,q^*) + \\KL(q^*\\,\\|\\,p)$.' };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag $p$ (blue) across the triangle and $r$ (orange) along the segment. Change the constraint with the slider." : "Arrastra $p$ (azul) por el triángulo y $r$ (naranja) por el segmento. Cambia la restricción con el deslizador."}
      controls={
        <>
          <Select
            label={en ? "Linear constraint" : "Restricción lineal"}
            value={fk}
            options={(Object.keys(FEATS) as FKey[]).map((k) => ({ value: k, label: en ? ({mean:'Mean: f = (0, 1, 2)',p1:'One probability: f = (1, 0, 0)',skew:'Asymmetric: f = (0, 1, 4)'} as Record<FKey,string>)[k] : FEATS[k].label }))}
            onChange={(k) => {
              setFk(k);
              setMu(FEATS[k].mu);
            }}
          />
          <Slider label={en ? "Fixed value $\\mu$ in $\\E_q[f] = \\mu$" : "Valor fijado $\\mu$ en $\\E_q[f] = \\mu$"} value={mu} min={range[0]} max={range[1]} step={0.01} onChange={setMu} />
          <Toggle label={en ? "$\\KL(\\cdot\\,\\|\\,p)$ contour through $q^*$" : "Curva de nivel de $\\KL(\\cdot\\,\\|\\,p)$ por $q^*$"} checked={showLevel} onChange={setShowLevel} />
          <Toggle label={en ? "Compare with $\\argmin_q \\KL(p\\,\\|\\,q)$" : "Comparar con $\\argmin_q \\KL(p\\,\\|\\,q)$"} checked={showM} onChange={setShowM} />
        </>
      }
      readouts={
        <>
          <Readout label="$q^*$" value={f3(qs)} color="var(--viz-5)" />
          <Readout label={en ? "Multiplier $\\lambda$" : "Multiplicador $\\lambda$"} value={num(lam, 3)} />
          <Readout label="$\KL(r\,\|\,p)$" value={`${num(Drp, 4)} nats`} emphasis />
          <Readout label="$\KL(r\,\|\,q^*) + \KL(q^*\,\|\,p)$" value={`${num(Drq + Dqp, 4)} nats`} emphasis />
          <Readout label={en ? "Difference" : "Diferencia"} value={num(resid, 6)} />
          {showM && <Readout label={en ? "With $q_M$: difference" : "Con $q_M$: diferencia"} value={num(residM, 4)} color="var(--viz-7)" />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitleStyle}>
        <RichText text={en ? "Distributions over $\\{1, 2, 3\\}$: each vertex is a certain outcome" : "Distribuciones sobre $\\{1, 2, 3\\}$: cada vértice es un resultado seguro"} />
      </div>
      <ClientOnly minHeight={narrow ? 320 : 400}>
      <Plot x={[-0.08, 1.08]} y={[-0.09, 0.94]} grid={false} axes={false} ticks={false} height={narrow ? 320 : 400} margin={{ left: 2, right: 2, top: 2, bottom: 2 }} ariaLabel={en ? "Simplex with I-projection" : "Símplex con la I-proyección"}>
        <Triangle>
          <Clipped>
            <Contours f={fD} levels={bands} color="var(--viz-grid)" width={1} resolution={110} />
            {showLevel && <Contours f={fD} levels={level} color="var(--viz-5)" width={1.5} resolution={130} />}
            <Curve points={family} color="var(--ink-2)" width={1.5} dashed />
          </Clipped>
          <Segment from={A} to={B} color="var(--viz-3)" width={4} opacity={0.85} />
          <Segment from={rXY} to={qXY} color="var(--ink-3)" width={1.25} dashed />
          <Segment from={qXY} to={pXY} color="var(--ink-3)" width={1.25} dashed />
          <Segment from={rXY} to={pXY} color="var(--ink-3)" width={1} opacity={0.6} />
          {showM && <PointMark at={mXY} color="var(--viz-7)" r={6} label="q_M" labelOffset={[10, 4]} />}
          <PointMark at={qXY} color="var(--viz-5)" r={6.5} label="q^*" labelOffset={[10, -22]} />
          <Draggable value={rXY} onChange={onR} constrain={constrainR} color="var(--viz-2)" r={7} label="r" labelOffset={[-18, -20]} name={en ? "distribution r on the segment" : "distribución r sobre el segmento"} />
          <Draggable value={pXY} onChange={onP} color="var(--viz-1)" r={7} label="p" labelOffset={[12, 8]} name={en ? "reference distribution p" : "distribución de referencia p"} />
        </Triangle>
        <PlotText at={V[0]} anchor="end" offset={[-3, 10]}>1</PlotText>
        <PlotText at={V[1]} anchor="start" offset={[3, 10]}>2</PlotText>
        <PlotText at={V[2]} offset={[0, -10]}>3</PlotText>
      </Plot>
      </ClientOnly>
      <Legend
        items={[
          { label: en ? 'segment $L$: $\\E_q[f] = \\mu$' : 'segmento $L$: $\\E_q[f] = \\mu$', color: 'var(--viz-3)', kind: 'line' },
          { label: en ? 'family $q \\propto p\\,e^{\\lambda f}$' : 'familia $q \\propto p\\,e^{\\lambda f}$', color: 'var(--ink-2)', kind: 'dash' },
          { label: en ? 'level $\\KL(q\\,\\|\\,p) = \\KL(q^*\\,\\|\\,p)$' : 'nivel $\\KL(q\\,\\|\\,p) = \\KL(q^*\\,\\|\\,p)$', color: 'var(--viz-5)', kind: 'line' },
        ]}
      />
      <div style={{ marginTop: '0.4rem' }}>
        <Bar label="$\KL(r\,\|\,p)$" parts={[{ v: Drp, color: 'var(--viz-1)' }]} scale={scale} />
        <Bar
          label="$\KL(r\,\|\,q^*) + \KL(q^*\,\|\,p)$"
          parts={[
            { v: Drq, color: 'var(--viz-2)' },
            { v: Dqp, color: 'var(--viz-5)' },
          ]}
          scale={scale}
        />
        {showM && (
          <Bar
            label="$\KL(r\,\|\,q_M) + \KL(q_M\,\|\,p)$"
            parts={[
              { v: Drm, color: 'var(--viz-2)' },
              { v: Dmp, color: 'var(--viz-7)' },
            ]}
            scale={scale}
          />
        )}
      </div>
    </Widget>
  );
}
