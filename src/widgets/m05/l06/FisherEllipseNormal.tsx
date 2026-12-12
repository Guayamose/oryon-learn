import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, LiveTex, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, closedPath, ellipsePoints, mahalanobis2, rng, f2, CHI2_2_95, type Scale } from './lib';

/*
  Interactivo 3 de m05-l06: la elipse de información de la normal.
  Pregunta: ¿cómo cambia la matriz de información de la normal N(μ, σ²) al reparametrizar, y qué significa que μ y σ sean ortogonales?
  Se elige la parametrización φ = (μ, σ), (μ, σ²), (μ, log σ) o (μ + κσ, σ). La covarianza asintótica del EMV es (n·I(φ))⁻¹ = J Σ_θ Jᵀ,
  con J = ∂φ/∂θ. Se dibuja la elipse muestral aproximada al 95 % centrada en el parámetro verdadero (relleno), la imagen de la elipse de (μ, σ) por la aplicación no lineal
  θ ↦ φ (trazo discontinuo) y una nube de EMV simulados (300) para ver cuántos caen dentro.
*/

type Mode = 'musigma' | 'muvar' | 'mulog' | 'quant';

const R = 300;

/** φ(μ, σ) en cada parametrización. */
function phiMap(mode: Mode, kappa: number, mu: number, sg: number): [number, number] {
  const s = Math.max(sg, 0.02);
  if (mode === 'musigma') return [mu, s];
  if (mode === 'muvar') return [mu, s * s];
  if (mode === 'mulog') return [mu, Math.log(s)];
  return [mu + kappa * s, s];
}

/** Jacobiano ∂φ/∂θ como [J00, J01, J10, J11]. */
function jac(mode: Mode, kappa: number, sg: number): [number, number, number, number] {
  if (mode === 'musigma') return [1, 0, 0, 1];
  if (mode === 'muvar') return [1, 0, 0, 2 * sg];
  if (mode === 'mulog') return [1, 0, 0, 1 / sg];
  return [1, kappa, 0, 1];
}

export default function FisherEllipseNormal({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('musigma');
  const [mu0, setMu0] = useState(1);
  const [sg0, setSg0] = useState(1.5);
  const [n, setN] = useState(30);
  const [kappa, setKappa] = useState(1.5);
  const [seed, setSeed] = useState(1);
  const [ref, w] = useWidth<HTMLDivElement>(560, 280);

  /* ---------- nube de EMV (μ̂, σ̂) ---------- */
  const cloud = useMemo(() => {
    const g = rng(seed * 6007 + n * 31 + 5);
    const out: [number, number][] = [];
    for (let r = 0; r < R; r++) {
      const mh = mu0 + (sg0 / Math.sqrt(n)) * g.normal();
      let ss = 0;
      for (let i = 0; i < n - 1; i++) ss += g.normal() ** 2;
      out.push([mh, sg0 * Math.sqrt(ss / n)]);
    }
    return out;
  }, [seed, n, mu0, sg0]);

  /* ---------- información y covarianza ---------- */
  const s1 = (sg0 * sg0) / n; // Var asintótica de μ̂
  const s2 = (sg0 * sg0) / (2 * n); // Var asintótica de σ̂
  const [J00, J01, J10, J11] = jac(mode, kappa, sg0);
  const a = J00 * J00 * s1 + J01 * J01 * s2;
  const b = J00 * J10 * s1 + J01 * J11 * s2;
  const d = J10 * J10 * s1 + J11 * J11 * s2;
  const detS = a * d - b * b;
  // I(φ) por observación = (n Σφ)⁻¹
  const I11 = d / (n * detS);
  const I22 = a / (n * detS);
  const I12 = -b / (n * detS);
  const detJ = J00 * J11 - J01 * J10;
  const detIth = 2 / sg0 ** 4; // det I(μ, σ) = (1/σ²)(2/σ²)
  const corr = b / Math.sqrt(a * d);

  const c = phiMap(mode, kappa, mu0, sg0);
  const [ex, ey] = ellipsePoints(c, [a, b, d], CHI2_2_95);
  // imagen exacta de la elipse de (μ, σ)
  const [tx0, ty0] = ellipsePoints([mu0, sg0], [s1, 0, s2], CHI2_2_95, 140);
  const timg = tx0.map((x, i) => phiMap(mode, kappa, x, ty0[i]));
  const tx = timg.map((p) => p[0]);
  const ty = timg.map((p) => p[1]);
  const pts = cloud.map(([m, s]) => phiMap(mode, kappa, m, s));
  let inside = 0;
  for (const [x, y] of pts) if (mahalanobis2(x - c[0], y - c[1], [a, b, d]) <= CHI2_2_95) inside++;

  /* ---------- geometría ---------- */
  const allX = [...ex, ...tx];
  const allY = [...ey, ...ty];
  const x0 = Math.min(...allX);
  const x1 = Math.max(...allX);
  const y0 = Math.min(...allY);
  const y1 = Math.max(...allY);
  const padX = 0.18 * (x1 - x0);
  const padY = 0.18 * (y1 - y0);
  const h = narrow ? 320 : 380;
  const mg = { l: 46, r: 14, t: 14, b: 40 };
  const sx: Scale = scaleOf(x0 - padX, x1 + padX, mg.l, w - mg.r);
  const sy: Scale = scaleOf(y0 - padY, y1 + padY, h - mg.b, mg.t);

  const labels: Record<Mode, [string, string]> = {
    musigma: ['μ', 'σ'],
    muvar: ['μ', 'σ²'],
    mulog: ['μ', 'log σ'],
    quant: ['μ + κσ', 'σ'],
  };
  const [lx, ly] = labels[mode];
  const orthogonal = Math.abs(b) < 1e-9 * Math.sqrt(a * d);

  const reset = () => {
    setMode('musigma');
    setMu0(1);
    setSg0(1.5);
    setN(30);
    setKappa(1.5);
    setSeed(1);
  };

  const tex = String.raw`I(\phi)=\begin{pmatrix}${f2(I11, 3)} & ${f2(I12, 3)}\\ ${f2(I12, 3)} & ${f2(I22, 3)}\end{pmatrix}`;

  return (
    <Widget locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? 'Choose a parameterization. The filled ellipse approximates the sampling spread around the true parameter; the dashed curve transforms the original ellipse point by point. They can differ under a nonlinear change of coordinates.' : 'Elige la parametrización. La elipse rellena aproxima la dispersión muestral alrededor del parámetro verdadero; la curva discontinua transforma punto a punto la elipse original. Pueden diferir bajo un cambio no lineal de coordenadas.'}
      controls={
        <>
          <Segmented
            label={en ? 'Parameterization $\\phi$' : 'Parametrización $\\phi$'}
            value={mode}
            options={[
              { value: 'musigma', label: '(μ, σ)' },
              { value: 'muvar', label: '(μ, σ²)' },
              { value: 'mulog', label: '(μ, log σ)' },
              { value: 'quant', label: '(μ+κσ, σ)' },
            ]}
            onChange={setMode}
          />
          <Slider label={en ? '$\\kappa$ (last option only)' : '$\\kappa$ (solo en la última)'} value={kappa} min={0} max={3} step={0.1} onChange={setKappa} format={(x) => f2(x, 1)} disabled={mode !== 'quant'} color="var(--viz-5)" />
          <Slider label={en ? 'True mean $\\mu_0$' : 'Media verdadera $\\mu_0$'} value={mu0} min={-2} max={3} step={0.1} onChange={setMu0} format={(x) => f2(x, 1)} />
          <Slider label={en ? 'True deviation $\\sigma_0$' : 'Desviación verdadera $\\sigma_0$'} value={sg0} min={0.5} max={3} step={0.1} onChange={setSg0} format={(x) => f2(x, 1)} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={5} max={300} step={5} onChange={setN} format={(x) => String(x)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another cloud of' : 'Otra nube de'} {R} {en ? 'MLEs' : 'EMV'}</Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={tex} caption={en ? 'Fisher information per observation' : 'Información de Fisher por observación'} />
          <Readout label={en ? 'Asymptotic correlation of $\\hat\\phi_1,\\hat\\phi_2$' : 'Correlación asintótica de $\\hat\\phi_1,\\hat\\phi_2$'} value={f2(corr, 3)} emphasis color={orthogonal ? 'var(--viz-6)' : 'var(--viz-8)'} />
          <Readout label="$\det J$ | $\det I(\phi)$ | $\det I(\theta)/(\det J)^2$" value={`${f2(detJ, 3)} | ${f2(I11 * I22 - I12 * I12, 3)} | ${f2(detIth / (detJ * detJ), 3)}`} />
          <Readout label={en ? 'Ellipse semiaxes in each coordinate' : 'Semiejes de la elipse en cada coordenada'} value={`${f2(Math.sqrt(CHI2_2_95 * a), 3)} | ${f2(Math.sqrt(CHI2_2_95 * d), 3)}`} />
          <Readout label={en ? 'MLEs inside ellipse (nominal 95 %)' : 'EMV dentro de la elipse (nominal 95 %)'} value={`${f2((100 * inside) / R, 1)} %`} color="var(--viz-1)" />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Approximate 95 % sampling ellipse for $(${lx}, ${ly})$ with $n = ${n}$` : `Elipse muestral aproximada al 95 % para $(${lx}, ${ly})$ con $n = ${n}$`} />
        </div>
        <div ref={ref} style={{ minWidth: 0 }}>
          <Frame width={w} height={h} m={mg} sx={sx} sy={sy} xTicks={linearTicks(x0 - padX, x1 + padX, 5)} yTicks={linearTicks(y0 - padY, y1 + padY, 5)} xLabel={lx} yLabel={ly} ariaLabel={en ? 'Normal information ellipse in selected parameterization' : 'Elipse de información de la normal en la parametrización elegida'}>
            <path d={closedPath(ex, ey, sx, sy)} fill="var(--viz-1)" fillOpacity={0.12} stroke="var(--viz-1)" strokeWidth={2.4} />
            <path d={closedPath(tx, ty, sx, sy)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="6 4" />
            {pts.map(([x, y], i) => (
              <circle key={i} cx={sx(x)} cy={sy(y)} r={2.2} fill="var(--viz-2)" fillOpacity={0.5} />
            ))}
            <line x1={sx(c[0])} x2={sx(c[0])} y1={mg.t} y2={h - mg.b} stroke="var(--ink-3)" strokeWidth={0.8} strokeDasharray="2 4" />
            <line x1={mg.l} x2={w - mg.r} y1={sy(c[1])} y2={sy(c[1])} stroke="var(--ink-3)" strokeWidth={0.8} strokeDasharray="2 4" />
            <circle cx={sx(c[0])} cy={sy(c[1])} r={5} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <SvgText x={sx(c[0]) + 8} y={sy(c[1]) - 8} color="var(--ink)" size={10.5}>
              {en ? 'truth' : 'verdad'}
            </SvgText>
          </Frame>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'sampling ellipse $(z-\\phi_0)^\\top nI(\\phi_0)(z-\\phi_0)\\le\\chi^2_{2,0.95}$' : 'elipse muestral $(z-\\phi_0)^\\top nI(\\phi_0)(z-\\phi_0)\\le\\chi^2_{2,0.95}$', color: 'var(--viz-1)', kind: 'line' },
              { label: en ? 'exact image of $(\\mu,\\sigma)$ ellipse' : 'imagen exacta de la elipse de $(\\mu,\\sigma)$', color: 'var(--ink-2)', kind: 'line' },
              { label: en ? 'simulated MLEs' : 'EMV simulados', color: 'var(--viz-2)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
