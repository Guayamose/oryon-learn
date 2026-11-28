import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Segmented, Legend, Plot, Arrow, usePlot, rng, num, useNarrow, r2 } from '@/widgets/kit';
import { ChartFrame, pathOf, useChart } from './chart';
import { applyAffine, corr, matMul, moments, negentropyLogcosh, panelTitle, phi, whiten, type Mat } from './lib';

/*
  Interactivo 2 de m12-l13: buscar la rotación más no gaussiana.
  Modelo explícito: n = 1000 pares de fuentes independientes de media 0 y varianza 1 (rng(21)), mezcladas con A = [[1, 0.8], [0.3, 1]]
  y blanqueadas con la covarianza muestral (z = C^{-1/2}(x − media)). Cuatro casos: dos uniformes en [−√3, √3], dos Laplace,
  una uniforme y una gaussiana, dos gaussianas (las mismas semillas en todos).
  Para cada ángulo θ se proyecta y = (cos θ, sen θ)·z y se calculan su curtosis en exceso y J_G = (E[log cosh y] − E[log cosh ν])².
  Las direcciones de las fuentes son las filas de (V A)^{-1} normalizadas: en ellas y = ±s_i salvo escala.
*/

type Mode = 'unif' | 'lap' | 'mix' | 'gauss';
const N = 1000;
const A: Mat = [
  [1, 0.8],
  [0.3, 1],
];
const SQ3 = Math.sqrt(3);
const DEG = Math.PI / 180;

const BASE = (() => {
  const g = rng(21);
  const u = Array.from({ length: 2 }, () => Float64Array.from({ length: N }, () => (2 * g.uniform() - 1) * SQ3));
  const l = Array.from({ length: 2 }, () =>
    Float64Array.from({ length: N }, () => {
      const v = g.uniform() - 0.5;
      return -Math.sign(v) * Math.log(1 - 2 * Math.abs(v)) / Math.SQRT2;
    }),
  );
  const n = Array.from({ length: 2 }, () => Float64Array.from({ length: N }, () => g.normal()));
  return { u, l, n };
})();

const sourcesOf = (m: Mode): Float64Array[] =>
  m === 'unif' ? BASE.u : m === 'lap' ? BASE.l : m === 'mix' ? [BASE.u[0], BASE.n[1]] : BASE.n;

const ANGLES = Array.from({ length: 360 }, (_, i) => i * 0.5);

function analyse(m: Mode) {
  const S = sourcesOf(m);
  const X = applyAffine(A, S);
  const wh = whiten(X);
  const Z = applyAffine(wh.V, X, wh.mean);
  const Q = matMul(wh.V, A); // z ≈ Q s, Q casi ortogonal
  const dQ = Q[0][0] * Q[1][1] - Q[0][1] * Q[1][0];
  const Qi = [
    [Q[1][1] / dQ, -Q[0][1] / dQ],
    [-Q[1][0] / dQ, Q[0][0] / dQ],
  ];
  // ángulo (en [0, 180)) de la dirección w con wᵀz ∝ s_i
  const srcAng = Qi.map((r) => {
    let a = Math.atan2(r[1], r[0]) / DEG;
    a = ((a % 180) + 180) % 180;
    return a;
  });
  const y = new Float64Array(N);
  const sweep = ANGLES.map((a) => {
    const c = Math.cos(a * DEG);
    const s = Math.sin(a * DEG);
    for (let i = 0; i < N; i++) y[i] = c * Z[0][i] + s * Z[1][i];
    return { a, k: moments(y).kurt, j: negentropyLogcosh(y) };
  });
  let best = sweep[0];
  for (const p of sweep) if (p.j > best.j) best = p;
  return { S, Z, srcAng, sweep, best };
}

const ALL: Record<Mode, ReturnType<typeof analyse>> = { unif: analyse('unif'), lap: analyse('lap'), mix: analyse('mix'), gauss: analyse('gauss') };
// rango de la curtosis por caso, con un ancho mínimo de 1.6 para que el ruido de muestreo de las gaussianas no parezca una curva
const K_RANGE: Record<Mode, [number, number]> = Object.fromEntries(
  (Object.keys(ALL) as Mode[]).map((m) => {
    const ks = ALL[m].sweep.map((p) => p.k);
    let lo = Math.min(0, ...ks);
    let hi = Math.max(0, ...ks);
    const pad = Math.max(0.15 * (hi - lo), (1.6 - (hi - lo)) / 2);
    lo -= pad;
    hi += pad;
    return [m, [lo, hi]];
  }),
) as Record<Mode, [number, number]>;
const J_HI = Math.max(...Object.values(ALL).flatMap((r) => r.sweep.map((p) => p.j))) * 1.12;
const SRC_COL = ['var(--viz-2)', 'var(--viz-3)'];
const angDist = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 180) + 180) % 180);
  return Math.min(d, 180 - d);
};

function Cloud({ Z }: { Z: Float64Array[] }) {
  const { sx, sy } = usePlot();
  const pts: string[] = [];
  for (let i = 0; i < N; i++) pts.push(`M${r2(sx(Z[0][i]))},${r2(sy(Z[1][i]))}h0.01`);
  return <path d={pts.join('')} stroke="var(--viz-1)" strokeOpacity={0.5} strokeWidth={3.4} strokeLinecap="round" fill="none" />;
}

function DirLine({ ang, color, dashed }: { ang: number; color: string; dashed?: boolean }) {
  const { sx, sy } = usePlot();
  const c = Math.cos(ang * DEG) * 3.6;
  const s = Math.sin(ang * DEG) * 3.6;
  return <line x1={sx(-c)} y1={sy(-s)} x2={sx(c)} y2={sy(s)} stroke={color} strokeWidth={1.6} strokeDasharray={dashed ? '6 4' : undefined} />;
}

export default function WhitenedRotationSearch({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('unif');
  const [theta, setTheta] = useState(10);
  const narrow = useNarrow();
  const R = ALL[mode];

  const cur = useMemo(() => {
    const c = Math.cos(theta * DEG);
    const s = Math.sin(theta * DEG);
    const y = new Float64Array(N);
    for (let i = 0; i < N; i++) y[i] = c * R.Z[0][i] + s * R.Z[1][i];
    const mo = moments(y);
    const bins = 36;
    const lo = -4;
    const hi = 4;
    const h = new Array(bins).fill(0);
    for (let i = 0; i < N; i++) {
      const b = Math.floor(((y[i] - lo) / (hi - lo)) * bins);
      if (b >= 0 && b < bins) h[b]++;
    }
    const bw = (hi - lo) / bins;
    return {
      kurt: mo.kurt,
      j: negentropyLogcosh(y),
      c1: Math.abs(corr(y, R.S[0])),
      c2: Math.abs(corr(y, R.S[1])),
      hist: h.map((v, b) => ({ x0: lo + b * bw, x1: lo + (b + 1) * bw, d: v / (N * bw) })),
    };
  }, [theta, R]);

  const near = Math.min(angDist(theta, R.srcAng[0]), angDist(theta, R.srcAng[1]));
  const cH = useChart([-4, 4], [0, 0.75], 150, { l: 34, r: 8, t: 8, b: 24 });
  const [K_LO, K_HI] = K_RANGE[mode];
  const cK = useChart([0, 180], [K_LO, K_HI], 132, { l: 38, r: 8, t: 8, b: 24 });
  const cJ = useChart([0, 180], [0, J_HI], 132, { l: 38, r: 8, t: 8, b: 24 });
  const marks = (c: ReturnType<typeof useChart>, lo: number, hi: number) => (
    <>
      {R.srcAng.map((a, i) => (
        <line key={i} x1={c.sx(a)} x2={c.sx(a)} y1={c.sy(lo)} y2={c.sy(hi)} stroke={SRC_COL[i]} strokeWidth={1.4} strokeDasharray="5 4" />
      ))}
      <line x1={c.sx(theta)} x2={c.sx(theta)} y1={c.sy(lo)} y2={c.sy(hi)} stroke="var(--viz-5)" strokeWidth={1.4} />
    </>
  );

  const msg =
    mode === 'gauss'
      ? (en ? "With two Gaussian sources, the whitened data form a disk. All projections are $\\mathcal{N}(0, 1)$, both curves are flat except for sampling noise, and all angles are equivalent. The sources are unidentifiable." : 'Con dos fuentes gaussianas la nube blanqueada es un disco: todas las proyecciones son $\\mathcal{N}(0, 1)$, las dos curvas son planas salvo ruido de muestreo y ningún ángulo es mejor que otro. Las fuentes no son identificables.')
      : near < 3
        ? (en ? `You are ${num(near, 1)}° from a source direction. The projection recovers that source (correlation ${num(Math.max(cur.c1, cur.c2), 3)}), and its histogram is the least Gaussian.` : `Estás a ${num(near, 1)}° de la dirección de una fuente: la proyección es esa fuente (correlación ${num(Math.max(cur.c1, cur.c2), 3)}) y su histograma es el menos gaussiano.`)
        : mode === 'mix'
          ? (en ? "One source is Gaussian and the other uniform. The maximum of $J_G$ still identifies the uniform source, and the other lies in the orthogonal direction. With only one Gaussian, both sources remain identifiable." : 'Una fuente es gaussiana y la otra uniforme: el máximo de $J_G$ sigue marcando la uniforme, y la gaussiana queda como la dirección ortogonal. Con una sola gaussiana, todo sigue siendo identificable.')
          : (en ? "This projection mixes both sources, so its histogram is closer to the Gaussian bell curve. Find the angle where $J_G$ is largest." : 'Esta proyección mezcla las dos fuentes y su histograma está más cerca de la campana gaussiana. Busca el ángulo donde $J_G$ es máxima.');

  return (
    <Widget locale={locale}
      onReset={() => {
        setMode('unif');
        setTheta(10);
      }}
      hint={en ? "Rotate $\\mathbf{w}$ and watch the histogram, kurtosis, and negentropy of the projection $y = \\mathbf{w}^\\top\\mathbf{z}$. Change the source distributions." : "Gira la dirección $\\mathbf{w}$ y mira la proyección $y = \\mathbf{w}^\\top\\mathbf{z}$: su histograma, su curtosis y su negentropía. Cambia el tipo de fuentes."}
      controls={
        <>
          <Segmented
            label={en ? "Sources" : "Fuentes"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'unif', label: (en ? "Uniform" : 'Uniformes') },
              { value: 'lap', label: 'Laplace' },
              { value: 'mix', label: (en ? "Uniform + Gaussian" : 'Unif. + gauss.') },
              { value: 'gauss', label: (en ? "Gaussian" : 'Gaussianas') },
            ]}
          />
          <Slider label={en ? "Angle of $\\mathbf{w}$" : "Ángulo de $\\mathbf{w}$"} value={theta} min={0} max={179.5} step={0.5} onChange={setTheta} format={(v) => `${num(v, 1)}°`} color="var(--viz-5)" />
          <Button variant="primary" onClick={() => setTheta(R.best.a)}>
            {en ? 'Go to maximum negentropy' : 'Ir al máximo de la negentropía'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Excess kurtosis of $y$" : "Curtosis en exceso de $y$"} value={num(cur.kurt, 3)} tex emphasis />
          <Readout label="$J_G(y) \times 10^3$" value={num(cur.j * 1000, 3)} tex color="var(--viz-5)" />
          <Readout label={en ? "Distance to the nearest source direction" : "Distancia a la fuente más cercana"} value={`${num(near, 1)}°`} />
          <Readout label={en ? "$|\\mathrm{corr}|$ of $y$ with $s_1$ and $s_2$" : "$|\\mathrm{corr}|$ de $y$ con $s_1$ y $s_2$"} value={`${num(cur.c1, 3)} · ${num(cur.c2, 3)}`} tex />
          <Callout tone={mode === 'gauss' ? 'warn' : near < 3 ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Whitened data $\\mathbf{z}$ and direction $\\mathbf{w}(\\theta)$" : "Datos blanqueados $\\mathbf{z}$ y dirección $\\mathbf{w}(\\theta)$"} />
          </div>
          <Plot x={[-3.6, 3.6]} y={[-3.6, 3.6]} height={330} grid="major" axes ticks={false} ariaLabel={en ? "Whitened data cloud and projection direction" : "Nube de datos blanqueados con la dirección de proyección"}>
            <Cloud Z={R.Z} />
            {R.srcAng.map((a, i) => (
              <DirLine key={i} ang={a} color={SRC_COL[i]} dashed />
            ))}
            <DirLine ang={theta} color="var(--viz-5)" />
            <Arrow to={[r2(2.4 * Math.cos(theta * DEG)), r2(2.4 * Math.sin(theta * DEG))]} color="var(--viz-5)" label="w" />
          </Plot>
          <Legend
            items={[
              { label: (en ? "direction of s₁" : 'dirección de s₁'), color: SRC_COL[0], kind: 'dash' },
              { label: (en ? "direction of s₂" : 'dirección de s₂'), color: SRC_COL[1], kind: 'dash' },
              { label: 'w(θ)', color: 'var(--viz-5)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Histogram of $y = \\mathbf{w}^\\top\\mathbf{z}$ and $\\mathcal{N}(0, 1)$ density" : "Histograma de $y = \\mathbf{w}^\\top\\mathbf{z}$ y densidad $\\mathcal{N}(0, 1)$"} />
          </div>
          <ChartFrame c={cH} xTicks={[-4, -2, 0, 2, 4]} yTicks={[0, 0.25, 0.5, 0.75]} ariaLabel={en ? "Projection histogram compared with the normal density" : "Histograma de la proyección frente a la densidad normal"}>
            {cur.hist.map((b, i) => (
              <rect key={i} x={cH.sx(b.x0)} width={r2(cH.sx(b.x1) - cH.sx(b.x0) - 0.6)} y={cH.sy(Math.min(b.d, 0.75))} height={r2(cH.sy(0) - cH.sy(Math.min(b.d, 0.75)))} fill="var(--viz-5)" fillOpacity={0.55} />
            ))}
            <path d={pathOf(Array.from({ length: 161 }, (_, i) => [-4 + i * 0.05, phi(-4 + i * 0.05)] as [number, number]), cH.sx, cH.sy)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="5 3" />
          </ChartFrame>
          <div style={{ ...panelTitle, marginTop: '0.4rem' }}>{en ? 'Excess kurtosis of y by θ (degrees)' : 'Curtosis en exceso de y según θ (grados)'}</div>
          <ChartFrame c={cK} xTicks={[0, 45, 90, 135, 180]} ariaLabel={en ? "Projection kurtosis by angle" : "Curtosis de la proyección en función del ángulo"}>
            <line x1={cK.sx(0)} x2={cK.sx(180)} y1={cK.sy(0)} y2={cK.sy(0)} stroke="var(--viz-axis)" strokeWidth={1} />
            {marks(cK, K_LO, K_HI)}
            <path d={pathOf(R.sweep.map((p) => [p.a, p.k] as [number, number]), cK.sx, cK.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            <circle cx={cK.sx(theta)} cy={cK.sy(cur.kurt)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
            <RichText text={en ? "Approximate negentropy $J_G$ by θ" : "Negentropía aproximada $J_G$ según θ"} />
          </div>
          <ChartFrame c={cJ} xTicks={[0, 45, 90, 135, 180]} ariaLabel={en ? "Approximate negentropy of the projection by angle" : "Negentropía aproximada de la proyección en función del ángulo"} fmtY={(v) => num(v * 1000, 1)}>
            {marks(cJ, 0, J_HI)}
            <path d={pathOf(R.sweep.map((p) => [p.a, p.j] as [number, number]), cJ.sx, cJ.sy)} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
            <circle cx={cJ.sx(theta)} cy={cJ.sy(cur.j)} r={4.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.72rem', color: 'var(--ink-3)', margin: '0.15rem 0 0 0.25rem' }}><RichText text={en ? "θ in degrees, with $J_G$ on the vertical axis in thousandths." : "θ en grados; eje vertical de $J_G$ en milésimas."} /></div>
        </div>
      </div>
    </Widget>
  );
}
