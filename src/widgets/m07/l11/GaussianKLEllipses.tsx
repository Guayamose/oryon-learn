import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Draggable, Segment, Slider, Toggle, Button, Readout, Legend, Callout, RichText, rng, useNarrow, usePlot } from '@/widgets/kit';
import { ellipsePoint, kl2, logpdf2, num, px, samplePoint, type G2, type KL2, type Vec2 } from './lib';

/*
  Interactivo 2 de m07-l11: la KL entre dos gaussianas en el plano.
  Pregunta: ¿qué mide cada término de la fórmula cerrada, y por qué D(p‖q) y D(q‖p) son tan distintas?
  Cada gaussiana se controla con tres asas: la media y las puntas de los dos semiejes de la elipse de 1 sigma.
  Se descompone cada divergencia en traza, log-determinante y medias; las muestras de p dan el estimador Monte Carlo.
*/

const COL_P = 'var(--viz-1)';
const COL_Q = 'var(--viz-2)';
const COL_T = 'var(--viz-3)';
const COL_L = 'var(--viz-7)';
const COL_M = 'var(--viz-5)';
const LIM = 4.3;

const STD: G2 = { m: [0, 0], u: [1, 0], s2: 1 };

const PRESETS: { id: string; label: string; p: G2; q: G2 }[] = [
  { id: 'inside', label: 'p estrecha dentro de q', p: { m: [0.2, 0.1], u: [0.62, 0.0], s2: 0.38 }, q: { m: [0.3, 0], u: [1.9, 0.7], s2: 1.2 } },
  { id: 'outside', label: 'p ancha, q estrecha', p: { m: [0.3, 0], u: [1.9, 0.7], s2: 1.2 }, q: { m: [0.2, 0.1], u: [0.62, 0.0], s2: 0.38 } },
  { id: 'means', label: 'Medias separadas', p: { m: [-1.2, -0.6], u: [1.0, 0.45], s2: 0.55 }, q: { m: [1.1, 0.7], u: [1.0, 0.45], s2: 0.55 } },
  { id: 'cross', label: 'Elipses cruzadas', p: { m: [0, 0], u: [1.6, 0], s2: 0.5 }, q: { m: [0, 0], u: [0, 1.6], s2: 0.5 } },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const unit = (u: Vec2): Vec2 => {
  const s = Math.hypot(u[0], u[1]) || 1e-9;
  return [u[0] / s, u[1] / s];
};

function Handles({ g, onChange, color, name, en }: { g: G2; onChange: (g: G2) => void; color: string; name: string; en: boolean }) {
  const e1 = unit(g.u);
  const e2: Vec2 = [-e1[1], e1[0]];
  const tip1: Vec2 = [g.m[0] + g.u[0], g.m[1] + g.u[1]];
  const tip2: Vec2 = [g.m[0] + g.s2 * e2[0], g.m[1] + g.s2 * e2[1]];
  return (
    <>
      <Draggable
        value={g.m}
        color={color}
        r={8}
        name={`${en ? 'mean of' : 'media de'} ${name}`}
        snap={0.05}
        constrain={(v) => [clamp(v[0], -LIM, LIM), clamp(v[1], -LIM, LIM)]}
        onChange={(v) => onChange({ ...g, m: v })}
      />
      <Draggable
        value={tip1}
        color={color}
        r={5.5}
        name={`${en ? 'major semiaxis of' : 'semieje mayor de'} ${name}`}
        constrain={(v) => {
          const u: Vec2 = [v[0] - g.m[0], v[1] - g.m[1]];
          const l = Math.hypot(u[0], u[1]) || 1e-9;
          const k = clamp(l, 0.22, 3) / l;
          return [g.m[0] + u[0] * k, g.m[1] + u[1] * k];
        }}
        onChange={(v) => onChange({ ...g, u: [v[0] - g.m[0], v[1] - g.m[1]] })}
      />
      <Draggable
        value={tip2}
        color={color}
        r={5.5}
        name={`${en ? 'minor semiaxis of' : 'semieje menor de'} ${name}`}
        constrain={(v) => {
          const s = clamp((v[0] - g.m[0]) * e2[0] + (v[1] - g.m[1]) * e2[1], 0.22, 3);
          return [g.m[0] + s * e2[0], g.m[1] + s * e2[1]];
        }}
        onChange={(v) => onChange({ ...g, s2: clamp((v[0] - g.m[0]) * e2[0] + (v[1] - g.m[1]) * e2[1], 0.22, 3) })}
      />
    </>
  );
}

function ellipse(g: G2, k: number): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= 72; i++) pts.push(ellipsePoint(g, k, (2 * Math.PI * i) / 72));
  return pts;
}

// panel de barras
const BW = 330;
const BH = 276;
const X0 = 92;
const X1 = 262;
const VX = 326;

function BarsPanel({ a, b, en }: { a: KL2; b: KL2; en: boolean }) {
  const vals = [a.trace, a.logdet, a.maha, a.total, b.trace, b.logdet, b.maha, b.total];
  const lo = Math.min(0, ...vals);
  const hi = Math.max(0, ...vals);
  const span = Math.max(1, hi - lo);
  const sc = (X1 - X0) / span;
  const zero = X0 + -lo * sc;
  const rows = (d: KL2, y0: number, title: string, color: string) => {
    const items: { name: string; v: number; col: string }[] = [
      { name: en ? 'trace' : 'traza', v: d.trace, col: COL_T },
      { name: 'log-det', v: d.logdet, col: COL_L },
      { name: en ? 'means' : 'medias', v: d.maha, col: COL_M },
    ];
    return (
      <g>
        <text x={8} y={px(y0)} fontSize={13} fontWeight={700} fill={color}>
          {title}
        </text>
        {items.map((it, i) => {
          const y = y0 + 12 + i * 27;
          const x = it.v >= 0 ? zero : zero + it.v * sc;
          return (
            <g key={it.name}>
              <text x={8} y={px(y + 12)} fontSize={12} fill="var(--ink-2)">
                {it.name}
              </text>
              <rect x={px(x)} y={px(y)} width={px(Math.max(1.5, Math.abs(it.v) * sc))} height={18} rx={2.5} fill={it.col} opacity={0.88} />
              <text x={VX} y={px(y + 13)} fontSize={12} textAnchor="end" fill="var(--ink)">
                {num(it.v, 2)}
              </text>
            </g>
          );
        })}
        {(() => {
          const y = y0 + 12 + 3 * 27 + 2;
          const x = zero + d.total * sc;
          return (
            <g>
              <text x={8} y={px(y + 12)} fontSize={12} fontWeight={700} fill="var(--ink)">
                total
              </text>
              <line x1={px(Math.min(zero, x))} x2={px(Math.max(zero, x))} y1={px(y + 9)} y2={px(y + 9)} stroke="var(--ink)" strokeWidth={2.5} />
              <circle cx={px(x)} cy={px(y + 9)} r={5.5} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={2} />
              <text x={VX} y={px(y + 13)} fontSize={13} fontWeight={700} textAnchor="end" fill="var(--ink)">
                {num(d.total, 2)}
              </text>
            </g>
          );
        })()}
      </g>
    );
  };
  return (
    <svg viewBox={`0 0 ${BW} ${BH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Decomposition of both Kullback-Leibler divergences into trace, log determinant and mean terms" : "Descomposición de las dos divergencias de Kullback-Leibler en términos de traza, log-determinante y medias"}>
      <line x1={px(zero)} x2={px(zero)} y1={4} y2={BH - 4} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
      {rows(a, 18, 'D(p ‖ q), nats', COL_P)}
      {rows(b, 150, 'D(q ‖ p), nats', COL_Q)}
    </svg>
  );
}

export default function GaussianKLEllipses({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [p, setP] = useState<G2>(PRESETS[0].p);
  const [q, setQ] = useState<G2>(PRESETS[0].q);
  const [samples, setSamples] = useState(true);
  const [nSamp, setNSamp] = useState(120);
  const [lockQ, setLockQ] = useState(false);

  const qEff = lockQ ? STD : q;
  const A = kl2(p, qEff);
  const B = kl2(qEff, p);

  const Z = useMemo(() => {
    const r = rng(11);
    const z: Vec2[] = [];
    for (let i = 0; i < 400; i++) z.push([r.normal(), r.normal()]);
    return z;
  }, []);
  const pts = useMemo(() => Z.slice(0, nSamp).map((z) => samplePoint(p, z)), [Z, nSamp, p]);
  const lr = useMemo(() => pts.map((x) => logpdf2(p, x) - logpdf2(qEff, x)), [pts, p, qEff]);
  const mc = lr.reduce((s, v) => s + v, 0) / Math.max(1, lr.length);

  const reset = () => {
    setP(PRESETS[0].p);
    setQ(PRESETS[0].q);
    setSamples(true);
    setNSamp(120);
    setLockQ(false);
  };

  const ratio = B.total / Math.max(A.total, 1e-9);
  const note =
    A.total < 0.02 && B.total < 0.02
      ? { tone: 'good' as const, text: en ? 'The Gaussians nearly coincide: both divergences are nearly zero. $D = 0$ only if $p = q$.' : 'Las dos gaussianas casi coinciden: ambas divergencias son casi nulas. $D = 0$ solo si $p = q$.' }
      : A.maha > 0.55 * A.total && A.total > 0.1 && Math.abs(A.trace + A.logdet) < 0.5 * A.total
        ? { tone: 'info' as const, text: en ? 'The **means** term dominates. With equal covariance, $D(p\\|q) = D(q\\|p) = \\tfrac12\\,\\Delta\\mu\\T\\mat{\\Sigma}\\inv\\Delta\\mu$: asymmetry disappears.' : 'Domina el término de **medias**. Con la misma covarianza, $D(p\\|q) = D(q\\|p) = \\tfrac12\\,\\Delta\\mu\\T\\mat{\\Sigma}\\inv\\Delta\\mu$: la asimetría desaparece.' }
        : ratio > 2.5
          ? { tone: 'warn' as const, text: en ? `$D(q\\|p)$ is ${num(ratio, 1)} times $D(p\\|q)$. A concentrated $p$ fits within a broad $q$ cheaply, but a broad $q$ inside narrow $p$ puts mass where $p$ has almost none.` : `$D(q\\|p)$ es ${num(ratio, 1)} veces mayor que $D(p\\|q)$. Una $p$ concentrada cabe dentro de una $q$ ancha sin mucho coste, pero una $q$ ancha dentro de una $p$ estrecha pone masa donde $p$ casi no tiene.` }
          : ratio < 0.4
            ? { tone: 'warn' as const, text: en ? `Now $D(p\\|q)$ is ${num(1 / ratio, 1)} times $D(q\\|p)$: $p$ puts mass where $q$ has almost none.` : `Ahora $D(p\\|q)$ es ${num(1 / ratio, 1)} veces mayor que $D(q\\|p)$: $p$ pone masa donde $q$ apenas tiene.` }
            : { tone: 'info' as const, text: en ? 'Both directions cost about the same. Narrow one ellipse inside the other and compare.' : 'Las dos direcciones cuestan parecido. Estrecha una elipse dentro de la otra y compáralas.' };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag each ellipse's mean (large circle) and semiaxis tips (small circles). Ellipses show 1 and 2 deviations. The legend gives terms of $D(p\\|q)$; $D(q\\|p)$ swaps $p$ and $q$." : "Arrastra la media (círculo grande) y las puntas de los semiejes (círculos pequeños) de cada elipse. Las elipses marcan 1 y 2 desviaciones. La leyenda da los términos de $D(p\\|q)$; en $D(q\\|p)$ se intercambian $p$ y $q$."}
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {PRESETS.map((s) => (
              <Button
                key={s.id}
                onClick={() => {
                  setP(s.p);
                  setQ(s.q);
                  setLockQ(false);
                }}
              >
                {en ? ({inside:'narrow p inside q', outside:'wide p, narrow q', means:'separated means', cross:'crossed ellipses'} as Record<string,string>)[s.id] : s.label}
              </Button>
            ))}
          </div>
          <Toggle label={en ? "Fix $q = \\mathcal{N}(\\mathbf{0}, \\mathbf{I})$ (as a VAE prior)" : "Fijar $q = \\mathcal{N}(\\mathbf{0}, \\mathbf{I})$ (como el prior de un VAE)"} checked={lockQ} onChange={setLockQ} color={COL_Q} />
          <Toggle label={en ? "Samples from $p$ (Monte Carlo estimator)" : "Muestras de $p$ (estimador Monte Carlo)"} checked={samples} onChange={setSamples} color={COL_P} />
          {samples && <Slider label={en ? "Number of samples" : "Número de muestras"} value={nSamp} min={20} max={400} step={10} onChange={setNSamp} format={(v) => `${v}`} />}
        </>
      }
      readouts={
        <>
          <Readout label="$D(p\,\|\,q)$" value={`${num(A.total, 3)} nats`} color={COL_P} emphasis />
          <Readout label="$D(q\,\|\,p)$" value={`${num(B.total, 3)} nats`} color={COL_Q} emphasis />
          <Readout label={en ? "In bits, $D(p\\,\\|\\,q)$" : "En bits, $D(p\\,\\|\\,q)$"} value={`${num(A.total / Math.LN2, 3)} bits`} />
          {samples && <Readout label={en ? `Mean of $\\ln p/q$ (${nSamp} samples)` : `Media de $\\ln p/q$ (${nSamp} muestras)`} value={`${num(mc, 3)} nats`} />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 0.75fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-LIM - 0.2, LIM + 0.2]} y={[-LIM - 0.2, LIM + 0.2]} height={narrow ? 320 : 410} grid="major" xStep={1} yStep={1} margin={{ left: 30, bottom: 28, top: 8, right: 10 }} ariaLabel={en ? "Covariance ellipses of Gaussians p and q" : "Elipses de covarianza de las gaussianas p y q"}>
            <Polygon points={ellipse(qEff, 2)} fill={COL_Q} fillOpacity={0.08} width={1} />
            <Curve points={ellipse(qEff, 1)} color={COL_Q} width={2.5} />
            <Polygon points={ellipse(p, 2)} fill={COL_P} fillOpacity={0.08} width={1} />
            <Curve points={ellipse(p, 1)} color={COL_P} width={2.5} />
            {samples && <Samples pts={pts} lr={lr} />}
            <Segment from={p.m} to={[p.m[0] + p.u[0], p.m[1] + p.u[1]]} color={COL_P} width={1.25} dashed />
            <Segment from={qEff.m} to={[qEff.m[0] + qEff.u[0], qEff.m[1] + qEff.u[1]]} color={COL_Q} width={1.25} dashed />
            {!lockQ && <Handles g={q} onChange={setQ} color={COL_Q} name="q" en={en} />}
            <Handles g={p} onChange={setP} color={COL_P} name="p" en={en} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <BarsPanel a={A} b={B} en={en} />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$p$', color: COL_P, kind: 'line' },
            { label: '$q$', color: COL_Q, kind: 'line' },
            { label: en ? 'trace: $\\tfrac12(\\mathrm{tr}(\\mat{\\Sigma}_q^{-1}\\mat{\\Sigma}_p) - 2)$' : 'traza: $\\tfrac12(\\mathrm{tr}(\\mat{\\Sigma}_q^{-1}\\mat{\\Sigma}_p) - 2)$', color: COL_T, kind: 'area' },
            { label: 'log-det: $\\tfrac12\\ln(\\det\\mat{\\Sigma}_q/\\det\\mat{\\Sigma}_p)$', color: COL_L, kind: 'area' },
            { label: en ? 'means (Mahalanobis)' : 'medias (Mahalanobis)', color: COL_M, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}

/** Muestras de p: rellenas si ln p/q > 0 (p más densa que q allí), huecas si es negativo. */
function Samples({ pts, lr }: { pts: Vec2[]; lr: number[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((x, i) => {
        const pos = lr[i] > 0;
        return (
          <circle
            key={i}
            cx={px(sx(x[0]))}
            cy={px(sy(x[1]))}
            r={2.6}
            fill={pos ? COL_P : 'var(--viz-surface)'}
            fillOpacity={pos ? 0.75 : 0.9}
            stroke={pos ? 'var(--viz-surface)' : 'var(--ink-3)'}
            strokeWidth={pos ? 0.6 : 1.1}
          />
        );
      })}
    </g>
  );
}
