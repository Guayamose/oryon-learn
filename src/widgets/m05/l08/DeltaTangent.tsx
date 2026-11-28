import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, invScaleOf, linearTicks, linePath, f2, pctf, phi, Phi, PhiInv, clamp } from './lib';

/*
  Interactivo 2 de m05-l08: el método delta es una tangente.
  Pregunta: ¿cuándo la distribución de g(θ̂) es la normal que predice el método delta, N(g(θ), g′(θ)² se²)?
  θ̂ ~ N(μ, se²) se dibuja sobre el eje horizontal (el lector arrastra su centro μ y cambia se). Se elige g
  (log, 1/x, x², logit). La distribución exacta de g(θ̂) (cambio de variable) se dibuja sobre el eje vertical, junto a la
  normal del método delta, que es la imagen de N(μ, se²) por la recta tangente. Rayos desde los cuantiles ±1 y ±2 se de θ̂
  hasta la curva muestran cómo la curvatura estira un lado y comprime el otro. Lecturas: g′(μ), error estándar delta,
  semiamplitud real del intervalo central del 68 %, curvatura relativa se·|g″/g′| y distancia de variación total.
*/

type G = 'log' | 'inv' | 'sq' | 'logit';

interface GInfo {
  label: string;
  tex: string;
  f: (x: number) => number;
  d1: (x: number) => number;
  d2: (x: number) => number;
  inDom: (x: number) => boolean;
  x: [number, number];
  y: [number, number];
  mu: [number, number];
  se: [number, number];
  mu0: number;
  se0: number;
}

const sig = (y: number) => 1 / (1 + Math.exp(-y));

const GS: Record<G, GInfo> = {
  log: { label: 'log x', tex: '\\log x', f: Math.log, d1: (x) => 1 / x, d2: (x) => -1 / (x * x), inDom: (x) => x > 0, x: [0, 6], y: [-2.5, 2.5], mu: [0.25, 5], se: [0.02, 1.5], mu0: 2, se0: 0.3 },
  inv: { label: '1/x', tex: '1/x', f: (x) => 1 / x, d1: (x) => -1 / (x * x), d2: (x) => 2 / (x * x * x), inDom: (x) => x !== 0, x: [0, 4.5], y: [-0.5, 4], mu: [0.3, 4], se: [0.02, 1], mu0: 2, se0: 0.25 },
  sq: { label: 'x²', tex: 'x^2', f: (x) => x * x, d1: (x) => 2 * x, d2: () => 2, inDom: () => true, x: [-2.5, 2.5], y: [-0.6, 5], mu: [-2, 2], se: [0.02, 1], mu0: 1.2, se0: 0.2 },
  logit: { label: 'logit x', tex: '\\operatorname{logit} x', f: (x) => Math.log(x / (1 - x)), d1: (x) => 1 / (x * (1 - x)), d2: (x) => (2 * x - 1) / (x * x * (1 - x) * (1 - x)), inDom: (x) => x > 0 && x < 1, x: [0, 1], y: [-4, 4], mu: [0.02, 0.98], se: [0.005, 0.25], mu0: 0.3, se0: 0.04 },
};

const G_OPTS = (Object.keys(GS) as G[]).map((k) => ({ value: k, label: `$${GS[k].tex}$` }));

/** Densidad exacta de Y = g(X), X ~ N(mu, se²), por cambio de variable (incluye todas las ramas). */
function densY(gk: G, y: number, mu: number, se: number): number {
  const p = (x: number) => phi((x - mu) / se) / se;
  switch (gk) {
    case 'log': {
      const x = Math.exp(y);
      return p(x) * x;
    }
    case 'inv': {
      if (y === 0) return 0;
      const x = 1 / y;
      return p(x) / (y * y);
    }
    case 'sq': {
      if (y <= 0) return 0;
      const r = Math.sqrt(y);
      return (p(r) + p(-r)) / (2 * r);
    }
    case 'logit': {
      const x = sig(y);
      return p(x) * x * (1 - x);
    }
  }
}

/** Probabilidad de que X caiga fuera del dominio de g (1/x está definida a los dos lados del polo: no cuenta aquí). */
function massOut(gk: G, mu: number, se: number): number {
  if (gk === 'log') return Phi(-mu / se);
  if (gk === 'logit') return Phi(-mu / se) + 1 - Phi((1 - mu) / se);
  return 0;
}

/** Probabilidad de que X quede al otro lado del polo x = 0 de 1/x. */
function massPole(gk: G, mu: number, se: number): number {
  return gk === 'inv' ? Phi(-mu / se) : 0;
}

/** Cuantil p de g(X) (para el intervalo central del 68 %). */
function quantY(gk: G, p: number, mu: number, se: number): number {
  const info = GS[gk];
  if (gk === 'sq') {
    // P(X² ≤ t) = Φ((√t − μ)/se) − Φ((−√t − μ)/se); se invierte por bisección
    const F = (t: number) => Phi((Math.sqrt(t) - mu) / se) - Phi((-Math.sqrt(t) - mu) / se);
    let lo = 0;
    let hi = (Math.abs(mu) + 10 * se) ** 2;
    for (let i = 0; i < 80; i++) {
      const mid = 0.5 * (lo + hi);
      if (F(mid) < p) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  }
  if (gk === 'inv') {
    // Y = 1/X con X a los dos lados del polo: F(t) = Φ(−μ/se) − Φ((1/t − μ)/se) si t < 0 y Φ(−μ/se) + 1 − Φ((1/t − μ)/se) si t > 0
    const p0 = Phi(-mu / se);
    const F = (t: number) => (t < 0 ? p0 - Phi((1 / t - mu) / se) : t > 0 ? p0 + 1 - Phi((1 / t - mu) / se) : p0);
    let lo = -1e6;
    let hi = 1e6;
    for (let i = 0; i < 120; i++) {
      const mid = 0.5 * (lo + hi);
      if (F(mid) < p) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  }
  const xq = mu + se * PhiInv(p);
  return info.inDom(xq) ? info.f(xq) : NaN;
}

const QS = [0.02275, 0.15866, 0.5, 0.84134, 0.97725]; // μ − 2se, μ − se, μ, μ + se, μ + 2se

export default function DeltaTangent({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [gk, setGk] = useState<G>('log');
  const [mu, setMu] = useState(GS.log.mu0);
  const [se, setSe] = useState(GS.log.se0);
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const dragging = useRef(false);
  const info = GS[gk];

  const h = narrow ? 340 : 420;
  const m = { l: 40, r: 14, t: 14, b: 36 };
  const [X0, X1] = info.x;
  const [Y0, Y1] = info.y;
  const sx = scaleOf(X0, X1, m.l, w - m.r);
  const sy = scaleOf(Y0, Y1, h - m.b, m.t);
  const ix = invScaleOf(X0, X1, m.l, w - m.r);

  const g0 = info.f(mu);
  const g1 = info.d1(mu);
  const g2 = info.d2(mu);
  const seDelta = Math.abs(g1) * se;

  const calc = useMemo(() => {
    const NY = 400;
    const ys: number[] = [];
    const pt: number[] = [];
    const pd: number[] = [];
    // rejilla fina para la integral de la distancia de variación total (más amplia que la ventana visible)
    const lo = Y0 - (Y1 - Y0);
    const hi = Y1 + (Y1 - Y0);
    const dy = (hi - lo) / (3 * NY);
    let tv = 0;
    for (let i = 0; i <= 3 * NY; i++) {
      const y = lo + i * dy;
      const a = densY(gk, y, mu, se);
      const b = seDelta > 1e-9 ? phi((y - g0) / seDelta) / seDelta : 0;
      tv += Math.abs(a - b) * dy;
    }
    const mo = massOut(gk, mu, se);
    // la masa de g(X) y la de la normal delta fuera de la rejilla, y la de X fuera del dominio, cuentan como discrepancia
    let inGrid = 0;
    for (let i = 0; i <= 3 * NY; i++) inGrid += densY(gk, lo + i * dy, mu, se) * dy;
    const outDelta = seDelta > 1e-9 ? 1 - (Phi((hi - g0) / seDelta) - Phi((lo - g0) / seDelta)) : 0;
    tv = 0.5 * (tv + Math.max(0, 1 - mo - inGrid) + outDelta + mo);
    if (seDelta <= 1e-9) tv = 1;
    for (let i = 0; i <= NY; i++) {
      const y = Y0 + ((Y1 - Y0) * i) / NY;
      ys.push(y);
      pt.push(densY(gk, y, mu, se));
      pd.push(seDelta > 1e-9 ? phi((y - g0) / seDelta) / seDelta : 0);
    }
    const q16 = quantY(gk, 0.15866, mu, se);
    const q84 = quantY(gk, 0.84134, mu, se);
    return { ys, pt, pd, tv: Math.min(1, tv), mo, pole: massPole(gk, mu, se), half: Math.abs(q84 - q16) / 2 };
  }, [gk, mu, se, g0, seDelta, Y0, Y1]);

  // densidades a lo largo de los ejes: la de θ̂ sube desde abajo y la de g(θ̂) entra desde la izquierda
  const xPeak = phi(0) / se;
  const xBand = 0.24 * (Y1 - Y0);
  const xsD = Array.from({ length: 241 }, (_, i) => X0 + ((X1 - X0) * i) / 240);
  const xDens = xsD.map((x) => Y0 + (xBand * phi((x - mu) / se)) / se / xPeak);
  let yPeak = 1e-12;
  for (let i = 0; i < calc.pd.length; i++) yPeak = Math.max(yPeak, calc.pd[i]);
  let tPeak = 1e-12;
  for (let i = 0; i < calc.pt.length; i++) tPeak = Math.max(tPeak, calc.pt[i]);
  // escala horizontal de las densidades de g(θ̂): la de la normal delta, salvo que esté degenerada (g′ ≈ 0);
  // entonces, un percentil alto de la densidad real (la de x² en 0 tiene una singularidad integrable)
  const sortedT = Float64Array.from(calc.pt).sort();
  const robustT = Math.max(1e-9, sortedT[Math.floor(0.97 * (sortedT.length - 1))]);
  const yScaleRef = seDelta > 1e-6 && yPeak > 1e-9 ? Math.max(yPeak, Math.min(tPeak, 3 * yPeak)) : robustT;
  const yBand = 0.24 * (X1 - X0);
  const toX = (d: number) => X0 + (yBand * Math.min(d, 1.6 * yScaleRef)) / yScaleRef;
  const yTrue = calc.pt.map(toX);
  const yDelta = calc.pd.map(toX);

  const fx = Array.from({ length: 481 }, (_, i) => X0 + ((X1 - X0) * i) / 480).filter(info.inDom);
  const fy = fx.map(info.f);

  const tangent = (x: number) => g0 + g1 * (x - mu);

  const pickMu = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * w;
    setMu(clamp(Math.round(ix(px) * 1000) / 1000, info.mu[0], info.mu[1]));
  };

  const curv = Math.abs(g1) > 1e-9 ? (se * Math.abs(g2)) / Math.abs(g1) : Infinity;

  const reset = () => {
    setGk('log');
    setMu(GS.log.mu0);
    setSe(GS.log.se0);
  };

  const status = (() => {
    if (en) {
      if (seDelta < 1e-6 || Math.abs(g1) < 1e-3) return { tone: 'warn' as const, text: "$g'(\\mu) \\approx 0$: the tangent is horizontal and the delta method predicts a degenerate distribution. The second-order term is needed: $g(\\hat\\theta) - g(\\mu) \\approx \\tfrac12 g''(\\mu)(\\hat\\theta - \\mu)^2$, a scaled $\\chi^2_1$." };
      if (calc.mo > 0.01) return { tone: 'warn' as const, text: `${pctf(calc.mo)} of the mass of $\\hat\\theta$ falls outside the domain of $g$: $g(\\hat\\theta)$ is undefined there.` };
      if (calc.pole > 0.01) return { tone: 'warn' as const, text: `${pctf(calc.pole)} of the mass of $\\hat\\theta$ falls across the pole $x = 0$: $1/\\hat\\theta$ changes sign and its tails extend to infinity. No tangent can represent it.` };
      if (calc.tv > 0.1) return { tone: 'warn' as const, text: 'The curvature of $g$ is large on the se scale: the true distribution of $g(\\hat\\theta)$ is clearly asymmetric and the delta normal does not represent it.' };
      return { tone: 'good' as const, text: 'On the se scale the curve is nearly straight: the tangent transforms the normal into another nearly exact normal.' };
    }
    if (seDelta < 1e-6 || Math.abs(g1) < 1e-3)
      return { tone: 'warn' as const, text: `$g'(\\mu) \\approx 0$: la tangente es horizontal y el método delta predice una distribución degenerada. Hace falta el término de segundo orden: $g(\\hat\\theta) - g(\\mu) \\approx \\tfrac12 g''(\\mu)(\\hat\\theta - \\mu)^2$, una $\\chi^2_1$ escalada.` };
    if (calc.mo > 0.01) return { tone: 'warn' as const, text: `El ${pctf(calc.mo)} de la masa de $\\hat\\theta$ cae fuera del dominio de $g$: ahí $g(\\hat\\theta)$ ni siquiera está definida.` };
    if (calc.pole > 0.01) return { tone: 'warn' as const, text: `El ${pctf(calc.pole)} de la masa de $\\hat\\theta$ cae al otro lado del polo $x = 0$: ahí $1/\\hat\\theta$ cambia de signo y sus colas llegan al infinito. Ninguna tangente lo puede representar.` };
    if (calc.tv > 0.1) return { tone: 'warn' as const, text: 'La curvatura de $g$ es grande en la escala de se: la distribución real de $g(\\hat\\theta)$ es claramente asimétrica y la normal delta no la representa.' };
    return { tone: 'good' as const, text: 'En la escala de se la curva es casi recta: la tangente transforma la normal en otra normal casi exacta.' };
  })();

  const handleY = h - m.b;

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Drag the center of $\\hat\\theta$ along the horizontal axis or use the sliders. Increase se until the true distribution (orange area) separates from the delta-method normal (dashed outline).' : 'Arrastra el centro de $\\hat\\theta$ por el eje horizontal o usa los deslizadores. Sube se hasta que la distribución real (área naranja) se separe de la normal del método delta (contorno discontinuo).'}
      controls={
        <>
          <Segmented
            label={en ? 'Function $g$' : 'Función $g$'}
            value={gk}
            options={G_OPTS}
            onChange={(v) => {
              setGk(v);
              setMu(GS[v].mu0);
              setSe(GS[v].se0);
            }}
          />
          <Slider label={en ? 'Center $\\mu$ of $\\hat\\theta$' : 'Centro $\\mu$ de $\\hat\\theta$'} value={mu} min={info.mu[0]} max={info.mu[1]} step={0.005} onChange={setMu} format={(v) => f2(v, 3)} />
          <Slider label={en ? 'Standard error se of $\\hat\\theta$' : 'Error estándar se de $\\hat\\theta$'} value={se} min={info.se[0]} max={info.se[1]} step={0.005} onChange={setSe} format={(v) => f2(v, 3)} />
        </>
      }
      readouts={
        <>
          <Readout label="$g(\mu)$ | $g'(\mu)$" value={`${f2(g0, 3)} | ${f2(g1, 3)}`} />
          <Readout label={en ? "Delta standard error $|g'(\\mu)|\\,\\mathrm{se}$" : "Error estándar delta $|g'(\\mu)|\\,\\mathrm{se}$"} value={f2(seDelta, 3)} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'True central 68 % half-width' : 'Semiamplitud real del 68 % central'} value={f2(calc.half, 3)} emphasis color="var(--viz-2)" />
          <Readout label={en ? "Relative curvature $\\mathrm{se}\\,|g''/g'|$" : "Curvatura relativa $\\mathrm{se}\\,|g''/g'|$"} value={Number.isFinite(curv) ? f2(curv, 3) : '∞'} />
          <Readout label={en ? 'Total variation distance' : 'Distancia de variación total'} value={pctf(calc.tv)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `$y = ${info.tex}$, its tangent at $\\mu$, and distributions of $\\hat\\theta$ (bottom) and $g(\\hat\\theta)$ (left)` : `$y = ${info.tex}$, su tangente en $\\mu$ y las distribuciones de $\\hat\\theta$ (abajo) y de $g(\\hat\\theta)$ (izquierda)`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={w}
          height={h}
          m={m}
          sx={sx}
          sy={sy}
          xTicks={linearTicks(X0, X1, narrow ? 4 : 6)}
          yTicks={linearTicks(Y0, Y1, 5)}
          xLabel="θ̂"
          ariaLabel={en ? 'Curve g, its tangent, normal density of theta hat and density of g of theta hat' : 'Curva g, su recta tangente, la densidad normal de theta gorro y la densidad de g de theta gorro'}
          svgProps={{
            onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
              const r = e.currentTarget.getBoundingClientRect();
              const py = ((e.clientY - r.top) / r.height) * h;
              if (py > sy(Y0 + xBand * 1.05) - 4) {
                dragging.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                pickMu(e.clientX, e.currentTarget);
              }
            },
            onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
              if (dragging.current) pickMu(e.clientX, e.currentTarget);
            },
            onPointerUp: () => {
              dragging.current = false;
            },
            onPointerCancel: () => {
              dragging.current = false;
            },
          }}
          overlay={
            <g>
              <circle cx={sx(mu)} cy={handleY} r={8} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} style={{ cursor: 'ew-resize' }} />
            </g>
          }
        >
          {/* densidad de θ̂ sobre el eje horizontal */}
          <path d={`${linePath(xsD, xDens, sx, sy)}L${sx(X1)},${sy(Y0)}L${sx(X0)},${sy(Y0)}Z`} fill="var(--viz-1)" fillOpacity={0.22} stroke="var(--viz-1)" strokeWidth={1.5} />
          {/* densidad real de g(θ̂) sobre el eje vertical */}
          <path d={`M${sx(X0)},${sy(calc.ys[0])}${linePath(yTrue, calc.ys, sx, sy).replace(/^M/, 'L')}L${sx(X0)},${sy(calc.ys[calc.ys.length - 1])}Z`} fill="var(--viz-2)" fillOpacity={0.3} stroke="var(--viz-2)" strokeWidth={1.5} />
          {/* normal del método delta */}
          {seDelta > 1e-6 && <path d={linePath(yDelta, calc.ys, sx, sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeDasharray="5 4" />}
          {/* rayos de los cuantiles a la curva y a la tangente */}
          {QS.map((p, i) => {
            const xq = mu + se * PhiInv(p);
            if (xq < X0 || xq > X1) return null;
            const ok = info.inDom(xq);
            const yc = ok ? info.f(xq) : NaN;
            const yt = tangent(xq);
            const main = i === 2;
            return (
              <g key={p}>
                {ok && Number.isFinite(yc) && (
                  <>
                    <line x1={sx(xq)} x2={sx(xq)} y1={sy(Y0)} y2={sy(clamp(yc, Y0, Y1))} stroke="var(--viz-2)" strokeWidth={main ? 1.4 : 1} strokeDasharray="2 3" />
                    {yc >= Y0 && yc <= Y1 && <line x1={sx(X0)} x2={sx(xq)} y1={sy(yc)} y2={sy(yc)} stroke="var(--viz-2)" strokeWidth={main ? 1.4 : 1} strokeDasharray="2 3" />}
                    {yc >= Y0 && yc <= Y1 && <circle cx={sx(xq)} cy={sy(yc)} r={3.2} fill="var(--viz-2)" />}
                  </>
                )}
                {yt >= Y0 && yt <= Y1 && <circle cx={sx(xq)} cy={sy(yt)} r={3.2} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={1.5} />}
                {yt >= Y0 && yt <= Y1 && <circle cx={sx(X0) + 4} cy={sy(yt)} r={2.6} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={1.4} />}
                {ok && Number.isFinite(yc) && yc >= Y0 && yc <= Y1 && <circle cx={sx(X0) + 4} cy={sy(yc)} r={1.8} fill="var(--viz-2)" />}
              </g>
            );
          })}
          {/* curva y tangente */}
          <path d={linePath(fx, fy, sx, sy)} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
          <line x1={sx(X0)} x2={sx(X1)} y1={sy(tangent(X0))} y2={sy(tangent(X1))} stroke="var(--viz-1)" strokeWidth={1.8} />
          {info.inDom(mu) && <circle cx={sx(mu)} cy={sy(g0)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
          <SvgText x={w - m.r - 6} y={sy(clamp(tangent(X1), Y0, Y1)) + (g1 >= 0 ? 16 : -8)} anchor="end" color="var(--viz-1)">
            {en ? 'tangent' : 'tangente'}
          </SvgText>
        </Frame>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'distribution of $\\hat\\theta$' : 'distribución de $\\hat\\theta$', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'true distribution of $g(\\hat\\theta)$' : 'distribución real de $g(\\hat\\theta)$', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'delta-method normal' : 'normal del método delta', color: 'var(--viz-1)', kind: 'dash' },
            { label: en ? 'quantiles ±1 and ±2 se along the curve' : 'cuantiles ±1 y ±2 se por la curva', color: 'var(--viz-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
