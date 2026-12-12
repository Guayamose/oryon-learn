import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Contours, Draggable, Slider, Segmented, Button, Readout, Callout, Legend, RichText, num, type Vec2 } from '@/widgets/kit';
import { AxesGrid, PlotText, decadeTicks, niceTicks, clamp, linspace, gdPath, norm, type Tick } from './lib';

/*
  Interactivo 3 de m06-l08: la cota demostrada frente a la realidad.
  Pregunta: ¿cuánto se parece lo que garantizan los teoremas a lo que hace GD de verdad, y cuándo dejan de aplicarse?
  Tres regímenes con L = 1:
    · convexa (λ_min diminuto): f(x_k) − f* ≤ R²/(2ηk) para η ≤ 1/L, en log-log;
    · fuertemente convexa (κ regulable): f(x_k) − f* ≤ (1 − ημ(2 − Lη))^k (f(x_0) − f*), en semilog;
    · no convexa, f = sin x sin y (silla y mínimos): min_{i<k} ‖∇f(x_i)‖² ≤ 2L(f(x_0) − f*)/(k η L (2 − ηL)).
  Las dos primeras son cuadráticas diagonales, así que f(x_k) se evalúa en forma cerrada (sin acumular error).
*/

type Mode = 'convex' | 'strong' | 'nonconvex';

const C_REAL = 'var(--viz-1)';
const C_BOUND = 'var(--viz-8)';
const C_MIN = 'var(--viz-6)';
const NSP = 60;

/** espectro (con L = 1) de cada régimen cuadrático */
function spectrum(mode: Mode, q: number, kappa: number): number[] {
  if (mode === 'convex') return Array.from({ length: NSP }, (_, i) => Math.pow((i + 1) / NSP, q));
  const mu = 1 / kappa;
  return Array.from({ length: NSP }, (_, i) => mu * Math.pow(kappa, i / (NSP - 1)));
}

/** f(x_k) - f* para GD con paso eta sobre ½ Σ λ_i x_i², con x0_i = 1/√n (R = 1) */
function fAt(lam: number[], eta: number, k: number): number {
  let s = 0;
  for (const l of lam) s += l * Math.pow(1 - eta * l, 2 * k);
  return (0.5 * s) / lam.length;
}

const fSaddle = (x: number, y: number) => Math.sin(x) * Math.sin(y);
const gSaddle = (v: number[]) => [Math.cos(v[0]) * Math.sin(v[1]), Math.sin(v[0]) * Math.cos(v[1])];

function uniqueInts(v: number[]): number[] {
  const out: number[] = [];
  for (const x of v) {
    const r = Math.round(x);
    if (out.length === 0 || out[out.length - 1] !== r) out.push(r);
  }
  return out;
}

const classify = (x: number, y: number, g2: number): string => {
  if (g2 > 1e-4) return 'no estacionario';
  const s = Math.sin(x) * Math.sin(y);
  const cc = Math.cos(x) * Math.cos(y);
  const e1 = -s + cc;
  const e2 = -s - cc;
  if (e1 > 1e-3 && e2 > 1e-3) return 'mínimo';
  if (e1 < -1e-3 && e2 < -1e-3) return 'máximo';
  return 'silla';
};

export default function ConvergenceBounds({ modes = ['convex', 'strong', 'nonconvex'], locale = 'es' }: { modes?: Mode[]; locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>(modes[0]);
  const [c, setC] = useState(1);
  const [q, setQ] = useState(2);
  const [logK, setLogK] = useState(2);
  const [kscale, setKscale] = useState<'lin' | 'log'>(modes[0] === 'strong' ? 'lin' : 'log');
  const [start, setStart] = useState<Vec2>([0.9, 0.9]);

  const kappa = Math.pow(10, logK);
  const maxC = 1.95;
  const cc = Math.min(c, maxC);

  /* ------------------------- regímenes cuadráticos ------------------------- */
  const quad = useMemo(() => {
    if (mode === 'nonconvex') return null;
    const lam = spectrum(mode, q, kappa);
    const mu = lam[0];
    const eta = cc; // L = 1
    const f0 = fAt(lam, eta, 0);
    const rhoB = 1 - eta * mu * (2 - eta);
    let Kmax = 10000;
    if (mode === 'strong') Kmax = rhoB >= 1 || eta >= 2 ? 200 : clamp(Math.ceil((1.1 * Math.log(1e8)) / -Math.log(rhoB)), 30, 30000);
    const ks = kscale === 'log' ? uniqueInts(linspace(0, Math.log10(Kmax), 170).map((t) => Math.pow(10, t))) : uniqueInts(linspace(0, Kmax, 240));
    const real: Vec2[] = ks.map((k) => [k, fAt(lam, eta, k)]);
    const bound: Vec2[] = ks
      .filter((k) => (k >= 1 || mode === 'strong') && !(mode === 'convex' && eta > 1.0001))
      .map((k) => [k, mode === 'convex' ? 1 / (2 * eta * k) : f0 * Math.pow(rhoB, k)] as Vec2);
    const rhoReal = Math.pow(Math.max(...lam.map((l) => Math.abs(1 - eta * l))), 2);
    // iteraciones hasta alcanzar epsilon (real y por la cota)
    const eps = mode === 'convex' ? 1e-4 : 1e-6 * f0;
    let lo = 0;
    let hi = 2_000_000;
    if (fAt(lam, eta, hi) > eps) lo = hi;
    else {
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (fAt(lam, eta, mid) <= eps) hi = mid;
        else lo = mid;
      }
      lo = hi;
    }
    const kReal = lo;
    const kBound = mode === 'convex' ? (eta > 1.0001 ? Infinity : Math.ceil(1 / (2 * eta * eps))) : rhoB >= 1 ? Infinity : Math.ceil(Math.log(eps / f0) / Math.log(rhoB));
    return { lam, mu, f0, rhoB, rhoReal, Kmax, real, bound, eps, kReal, kBound };
  }, [mode, q, kappa, cc, kscale]);

  /* ------------------------------- no convexa ------------------------------ */
  const KN = 400;
  const nc = useMemo(() => {
    if (mode !== 'nonconvex') return null;
    const path = gdPath(gSaddle, [start[0], start[1]], cc, KN, 1e3);
    const g2 = path.map((p) => norm(gSaddle(p)) ** 2);
    const f = path.map((p) => fSaddle(p[0], p[1]));
    const runMin: number[] = [];
    let m = Infinity;
    for (let i = 0; i < g2.length; i++) {
      m = Math.min(m, g2[i]);
      runMin.push(m);
    }
    const f0 = f[0];
    const bnd = (k: number) => (2 * (f0 + 1)) / (k * cc * (2 - cc));
    return { path, g2, f, runMin, f0, bnd };
  }, [mode, start, cc]);

  /* ------------------------------- gráfico ------------------------------- */
  const series = useMemo(() => {
    const floor = 1e-18;
    const L10 = (v: number) => Math.log10(Math.max(v, floor));
    if (quad) {
      return {
        a: quad.real.filter((p) => p[0] >= (kscale === 'log' ? 1 : 0)).map((p) => [p[0], L10(p[1])] as Vec2),
        b: quad.bound.map((p) => [p[0], L10(p[1])] as Vec2),
        m: [] as Vec2[],
      };
    }
    if (nc) {
      const idx = Array.from({ length: nc.g2.length }, (_, i) => i).filter((i) => i >= 1);
      const sel = kscale === 'log' ? uniqueInts(linspace(0, Math.log10(Math.max(2, idx.length)), 160).map((t) => Math.pow(10, t))).filter((i) => i >= 1 && i < nc.g2.length) : idx;
      return {
        a: sel.map((i) => [i, L10(nc.g2[i])] as Vec2),
        m: sel.map((i) => [i, L10(nc.runMin[i])] as Vec2),
        b: sel.map((i) => [i, L10(nc.bnd(i))] as Vec2),
      };
    }
    return { a: [] as Vec2[], b: [] as Vec2[], m: [] as Vec2[] };
  }, [quad, nc, kscale]);

  const Kmax = quad ? quad.Kmax : nc ? nc.g2.length - 1 : 100;
  const allY = [...series.a, ...series.b, ...series.m].map((p) => p[1]).filter(Number.isFinite);
  const yMaxRaw = allY.length ? Math.max(...allY) : 1;
  const yMinRaw = allY.length ? Math.min(...allY) : -1;
  const yHi = Math.ceil(Math.min(yMaxRaw, 4) + 0.1);
  const yLo = Math.max(-17, Math.floor(yMinRaw - 0.2));
  const yTop = Math.max(yHi, yLo + 2);
  const clipY = (p: Vec2): Vec2 => [p[0], clamp(p[1], yLo - 1, yTop + 1)];

  const xDom: [number, number] = kscale === 'log' ? [-0.04, Math.log10(Kmax) + 0.04] : [0, Kmax];
  const xMap = (p: Vec2): Vec2 => [kscale === 'log' ? Math.log10(p[0]) : p[0], p[1]];
  const xT: Tick[] = kscale === 'log' ? decadeTicks(xDom[0], xDom[1], 6) : niceTicks(0, Kmax, 5);
  const yT = decadeTicks(yLo, yTop, 7);

  const yLabel = mode === 'nonconvex' ? '‖∇f(xₖ)‖²' : 'f(xₖ) − f*';

  const switchMode = (m: Mode) => {
    setMode(m);
    setC(1);
    setKscale(m === 'strong' ? 'lin' : 'log');
  };

  /* ------------------------------ lecturas ------------------------------ */
  let readouts: ReactNode;
  if (en) {
  if (quad && mode === 'convex') {
    readouts = (
      <>
        <Readout label={String.raw`$\mu = \lambda_{\min}$ (tiny)`} value={quad.mu.toExponential(1).replace('e-', 'e−')} />
        <Readout label={String.raw`$k$ with $f - f^\star \le 10^{-4}$, real`} value={String(quad.kReal)} color={C_REAL} emphasis />
        <Readout label="$k$ guaranteed by the bound" value={Number.isFinite(quad.kBound) ? String(quad.kBound) : 'no bound'} color={C_BOUND} emphasis />
        <Readout label="bound / actual" value={quad.kReal > 0 && Number.isFinite(quad.kBound) ? `${num(quad.kBound / quad.kReal, 1)}×` : 'n/a'} />
        <Callout tone={c > 1 ? 'warn' : 'info'}>
          <RichText
            text={
              c > 1
                ? 'The bound $R^2/(2\\eta k)$ is proven for $\\eta \\le 1/L$. GD still converges for larger steps (while $\\eta < 2/L$), but this theorem no longer covers it.'
                : 'The bound $R^2/(2\\eta k)$ is a line with slope $-1$ on a log-log plot and the actual curve lies below it. While $k \\ll 1/(\\eta\\mu)$, GD does not yet detect $\\mu > 0$; later the curve bends downward (linear convergence).'
            }
          />
        </Callout>
      </>
    );
  } else if (quad) {
    readouts = (
      <>
        <Readout label={String.raw`$\kappa = L/\mu$`} value={num(kappa, kappa < 10 ? 2 : 0)} emphasis />
        <Readout label={String.raw`proven per-step factor $1 - \eta\mu(2 - L\eta)$`} value={num(quad.rhoB, 5)} color={C_BOUND} />
        <Readout label="actual per-step factor (quadratic)" value={num(quad.rhoReal, 5)} color={C_REAL} />
        <Readout label={String.raw`$k$ for $f - f^\star \le 10^{-6}f(x_0)$, real`} value={String(quad.kReal)} color={C_REAL} emphasis />
        <Readout label="$k$ guaranteed by the bound" value={Number.isFinite(quad.kBound) ? String(quad.kBound) : 'no bound'} color={C_BOUND} emphasis />
        <Callout tone={cc >= 1.9 ? 'warn' : 'info'}>
          <RichText
            text={
              cc >= 1.9
                ? 'With $\\eta L$ close to 2 the factor $1 - \\eta\\mu(2 - L\\eta)$ approaches 1: the bound guarantees little progress, and the highest-curvature quadratic mode barely contracts.'
                : kappa >= 100 && Math.abs(cc - 1) < 0.026
                  ? `With $\\kappa = ${num(kappa, 0)}$ and $\\eta = 1/L$ the bound requires on the order of $\\kappa\\ln(10^6) \\approx ${num(kappa * Math.log(1e6), 0)}$ steps; actual GD arrives earlier because only part of the spectrum is close to $\\mu$. For quadratics the actual contraction is the square of the proven factor, because the theorem bounds $f$ using the PL inequality and the quadratic contracts distance by $1 - \\eta\\mu$.`
                  : 'A straight line on a semilog plot means linear convergence. The proven bound has slope $\\log(1 - \\eta\\mu(2 - L\\eta))$, and the actual slope is at least as steep.'
            }
          />
        </Callout>
      </>
    );
  } else if (nc) {
    const kEnd = nc.path.length - 1;
    const pe = nc.path[kEnd];
    const gEnd = nc.g2[kEnd];
    const fEnd = nc.f[kEnd];
    readouts = (
      <>
        <Readout label={String.raw`$f(x_k) - f^\star$ at the end`} value={num(fEnd + 1, 3)} color={C_REAL} emphasis={fEnd > -0.5} />
        <Readout label={String.raw`$\|\nabla f(x_k)\|^2$ at the end`} value={gEnd.toExponential(1).replace('e-', 'e−').replace('e+', 'e')} />
        <Readout label={String.raw`$\min_{i<k}\|\nabla f(x_i)\|^2$`} value={nc.runMin[kEnd].toExponential(1).replace('e-', 'e−').replace('e+', 'e')} color={C_MIN} />
        <Readout label="bound at $k$" value={nc.bnd(kEnd).toExponential(1).replace('e-', 'e−').replace('e+', 'e')} color={C_BOUND} />
        <Readout label="the final iterate is" value={({ 'no estacionario': 'nonstationary', 'mínimo': 'minimum', 'máximo': 'maximum', 'silla': 'saddle' } as Record<string, string>)[classify(pe[0], pe[1], gEnd)]} emphasis />
        <Callout tone={fEnd > -0.5 && gEnd < 1e-4 ? 'warn' : 'info'}>
          <RichText
            text={
              fEnd > -0.5 && gEnd < 1e-4
                ? 'The gradient is almost zero, but the function remains far from its minimum ($f - f^\\star \\approx 1$): GD stopped at a saddle. Without convexity, $\\norm{\\nabla f} \\to 0$ means only a stationary point, not a minimum.'
                : 'From a general starting point, GD reaches a minimum and $\\min_i\\norm{\\nabla f(x_i)}^2$ stays below the bound $2L(f(x_0) - f^\\star)/(k\\,\\eta L(2 - \\eta L))$. Drag the start onto the diagonal $x = y$: it falls to the saddle.'
            }
          />
        </Callout>
      </>
    );
  } else readouts = <></>;
  } else {
  if (quad && mode === 'convex') {
    readouts = (
      <>
        <Readout label={String.raw`$\mu = \lambda_{\min}$ (diminuto)`} value={quad.mu.toExponential(1).replace('e-', 'e−')} />
        <Readout label={String.raw`$k$ con $f - f^\star \le 10^{-4}$, real`} value={String(quad.kReal)} color={C_REAL} emphasis />
        <Readout label="$k$ garantizado por la cota" value={Number.isFinite(quad.kBound) ? String(quad.kBound) : 'sin cota'} color={C_BOUND} emphasis />
        <Readout label="cota / real" value={quad.kReal > 0 && Number.isFinite(quad.kBound) ? `${num(quad.kBound / quad.kReal, 1)}×` : 'n/d'} />
        <Callout tone={c > 1 ? 'warn' : 'info'}>
          <RichText
            text={
              c > 1
                ? 'La cota $R^2/(2\\eta k)$ se demuestra para $\\eta \\le 1/L$. Con pasos mayores GD sigue convergiendo (mientras $\\eta < 2/L$) pero este teorema ya no lo cubre.'
                : 'La cota $R^2/(2\\eta k)$ es una recta de pendiente $-1$ en log-log y la curva real queda por debajo. Mientras $k \\ll 1/(\\eta\\mu)$, GD no «nota» que $\\mu > 0$; después la curva se despega hacia abajo (lineal).'
            }
          />
        </Callout>
      </>
    );
  } else if (quad) {
    readouts = (
      <>
        <Readout label={String.raw`$\kappa = L/\mu$`} value={num(kappa, kappa < 10 ? 2 : 0)} emphasis />
        <Readout label={String.raw`factor por paso demostrado $1 - \eta\mu(2 - L\eta)$`} value={num(quad.rhoB, 5)} color={C_BOUND} />
        <Readout label="factor por paso real (cuadrática)" value={num(quad.rhoReal, 5)} color={C_REAL} />
        <Readout label={String.raw`$k$ para $f - f^\star \le 10^{-6}f(x_0)$, real`} value={String(quad.kReal)} color={C_REAL} emphasis />
        <Readout label="$k$ garantizado por la cota" value={Number.isFinite(quad.kBound) ? String(quad.kBound) : 'sin cota'} color={C_BOUND} emphasis />
        <Callout tone={cc >= 1.9 ? 'warn' : 'info'}>
          <RichText
            text={
              cc >= 1.9
                ? 'Con $\\eta L$ cerca de 2 el factor $1 - \\eta\\mu(2 - L\\eta)$ se acerca a 1: la cota apenas garantiza progreso, y en la cuadrática el modo de mayor curvatura casi no se contrae.'
                : kappa >= 100 && Math.abs(cc - 1) < 0.026
                  ? `Con $\\kappa = ${num(kappa, 0)}$ y $\\eta = 1/L$ la cota pide del orden de $\\kappa\\ln(10^6) \\approx ${num(kappa * Math.log(1e6), 0)}$ pasos; GD real llega antes porque solo una parte del espectro está cerca de $\\mu$. En cuadráticas la contracción real es el cuadrado de la demostrada, porque el teorema acota $f$ con la desigualdad PL y la cuadrática contrae la distancia por $1 - \\eta\\mu$.`
                  : 'Línea recta en semilog: convergencia lineal. La cota demostrada tiene la pendiente de $\\log(1 - \\eta\\mu(2 - L\\eta))$, y la real es más empinada o igual.'
            }
          />
        </Callout>
      </>
    );
  } else if (nc) {
    const kEnd = nc.path.length - 1;
    const pe = nc.path[kEnd];
    const gEnd = nc.g2[kEnd];
    const fEnd = nc.f[kEnd];
    readouts = (
      <>
        <Readout label={String.raw`$f(x_k) - f^\star$ al final`} value={num(fEnd + 1, 3)} color={C_REAL} emphasis={fEnd > -0.5} />
        <Readout label={String.raw`$\|\nabla f(x_k)\|^2$ al final`} value={gEnd.toExponential(1).replace('e-', 'e−').replace('e+', 'e')} />
        <Readout label={String.raw`$\min_{i<k}\|\nabla f(x_i)\|^2$`} value={nc.runMin[kEnd].toExponential(1).replace('e-', 'e−').replace('e+', 'e')} color={C_MIN} />
        <Readout label="cota en $k$" value={nc.bnd(kEnd).toExponential(1).replace('e-', 'e−').replace('e+', 'e')} color={C_BOUND} />
        <Readout label="el iterado final es" value={classify(pe[0], pe[1], gEnd)} emphasis />
        <Callout tone={fEnd > -0.5 && gEnd < 1e-4 ? 'warn' : 'info'}>
          <RichText
            text={
              fEnd > -0.5 && gEnd < 1e-4
                ? 'El gradiente casi se anula, pero la función sigue lejos de su mínimo ($f - f^\\star \\approx 1$): GD se ha parado en una silla. Sin convexidad, $\\norm{\\nabla f} \\to 0$ solo dice «punto estacionario», no «mínimo».'
                : 'Desde un punto cualquiera, GD acaba en un mínimo y $\\min_i\\norm{\\nabla f(x_i)}^2$ queda por debajo de la cota $2L(f(x_0) - f^\\star)/(k\\,\\eta L(2 - \\eta L))$. Arrastra el inicio sobre la diagonal $x = y$: cae a la silla.'
            }
          />
        </Callout>
      </>
    );
  } else readouts = <></>;
  }

  /* -------------------------------- vista -------------------------------- */
  const chart = (
    <Plot x={xDom} y={[yLo - 0.15, yTop + 0.15]} equal={false} height={mode === 'nonconvex' ? 210 : 330} grid={false} axes={false} ticks={false} margin={{ left: 48, right: 14, top: 24, bottom: 34 }} ariaLabel={en ? "GD error against its theoretical bound on a logarithmic scale" : "Error de GD frente a su cota teórica en escala logarítmica"}>
      <AxesGrid xTicks={xT} yTicks={yT} xLabel={kscale === 'log' ? (en ? 'iteration k (log)' : 'iteración k (log)') : (en ? 'iteration k' : 'iteración k')} yLabel={yLabel + ' (log)'} />
      {mode === 'convex' && quad && quad.mu > 0 && 1 / (cc * quad.mu) < Kmax && kscale === 'log' && (
        <>
          <Segment from={[Math.log10(1 / (cc * quad.mu)), yLo - 0.15]} to={[Math.log10(1 / (cc * quad.mu)), yTop + 0.15]} color="var(--ink-3)" width={1.25} dashed />
          <PlotText at={[Math.log10(1 / (cc * quad.mu)), yTop - 0.35]} anchor="end" offset={[-5, 0]} style={{ fill: 'var(--ink-3)', fontSize: 11 }}>{'k ≈ 1/(ημ)'}</PlotText>
        </>
      )}
      {series.b.length > 1 && <Curve points={series.b.map((p) => clipY(xMap(p)))} color={C_BOUND} width={2.5} dashed />}
      {mode === 'nonconvex' && series.a.length > 1 && <Curve points={series.a.map((p) => clipY(xMap(p)))} color={C_REAL} width={1.5} opacity={0.55} />}
      {mode === 'nonconvex' && series.m.length > 1 && <Curve points={series.m.map((p) => clipY(xMap(p)))} color={C_MIN} width={2.75} />}
      {mode === 'nonconvex' && series.m.filter((_, i) => i % Math.max(1, Math.ceil(series.m.length / 16)) === 0).map((p, i) => <PointMark key={i} at={clipY(xMap(p))} color={C_MIN} r={3.5} />)}
      {mode !== 'nonconvex' && series.a.length > 1 && <Curve points={series.a.map((p) => clipY(xMap(p)))} color={C_REAL} width={3} />}
    </Plot>
  );

  const map = nc ? (
    <Plot x={[-1.8, 5]} y={[-1.8, 5]} height={300} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={en ? "Contours of sin x sin y with the GD trajectory" : "Curvas de nivel de sin x sin y con la trayectoria de GD"}>
      <Contours f={(x, y) => fSaddle(x, y)} levels={[-0.9, -0.7, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.7, 0.9]} color={(l) => (l < 0 ? 'var(--viz-1)' : 'var(--viz-2)')} width={1} resolution={110} />
      {[0, Math.PI].flatMap((a) => [0, Math.PI].map((b) => <PointMark key={`s${a}${b}`} at={[a, b]} color="var(--ink-3)" r={4.5} hollow />))}
      {[[Math.PI / 2, -Math.PI / 2], [-Math.PI / 2, Math.PI / 2], [(3 * Math.PI) / 2, Math.PI / 2], [Math.PI / 2, (3 * Math.PI) / 2]].map(([a, b]) => (
        <PointMark key={`m${a}${b}`} at={[a, b]} color="var(--viz-1)" r={4.5} />
      ))}
      <Curve points={nc!.path.map((p) => [p[0], p[1]] as Vec2)} color="var(--viz-8)" width={2.5} />
      <Draggable value={start} onChange={(p) => setStart([Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000])} constrain={(p) => [clamp(p[0], -1.6, 4.8), clamp(p[1], -1.6, 4.8)]} color="var(--accent)" r={7} label="x_0" labelOffset={[12, -12]} name={en ? "starting point" : "punto inicial"} />
      <PointMark at={[nc!.path[nc!.path.length - 1][0], nc!.path[nc!.path.length - 1][1]]} color="var(--viz-8)" r={4.5} />
    </Plot>
  ) : null;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        switchMode(modes[0]);
        setQ(2);
        setLogK(2);
        setStart([0.9, 0.9]);
      }}
      hint={
        mode === 'nonconvex'
          ? (en ? 'Drag the starting point across the contours and change the step. The dashed red line is the proven bound; green is the smallest gradient GD has seen.' : 'Arrastra el punto inicial por las curvas de nivel y cambia el paso. La línea roja discontinua es lo que demuestra el teorema; la verde, el menor gradiente que ha visto GD.')
          : (en ? 'Change the step and spectrum (or κ). The dashed red line is the proven bound; blue is what GD does.' : 'Mueve el paso y el espectro (o κ). La línea roja discontinua es lo que demuestra el teorema; la azul, lo que hace GD.')
      }
      controls={
        <>
          {modes.length > 1 && (
            <Segmented<Mode>
              label={en ? "Regime" : "Régimen"}
              value={mode}
              onChange={switchMode}
              options={[
                { value: 'convex' as Mode, label: en ? 'Convex' : 'Convexa' },
                { value: 'strong' as Mode, label: en ? 'Strongly convex' : 'Fuertemente convexa' },
                { value: 'nonconvex' as Mode, label: en ? 'Nonconvex' : 'No convexa' },
              ].filter((o) => modes.includes(o.value))}
            />
          )}
          <Slider label={en ? "Step, in units of 1/L" : "Paso, en unidades de 1/L"} value={cc} min={0.1} max={maxC} step={0.05} onChange={setC} format={(v) => num(v, 2)} />
          {mode === 'convex' && <Slider label={en ? "Spectrum: more small eigenvalues →" : "Espectro: más autovalores pequeños →"} value={q} min={1} max={3} step={0.25} onChange={setQ} format={(v) => num(v, 2)} />}
          {mode === 'strong' && <Slider label={en ? "Condition number κ" : "Número de condición κ"} value={logK} min={0} max={3} step={0.1} onChange={setLogK} format={(v) => String(Math.round(Math.pow(10, v)))} />}
          <Segmented<'lin' | 'log'> label={en ? "k axis" : "Eje k"} value={kscale} onChange={setKscale} options={[{ value: 'lin', label: en ? 'Linear' : 'Lineal' }, { value: 'log', label: 'Log' }]} />
          {mode === 'nonconvex' && (
            <>
              <Button onClick={() => setStart([0.9, 0.9])}>{en ? 'Start on the diagonal' : 'Inicio en la diagonal'}</Button>
              <Button onClick={() => setStart([0.9, 0.9 + 0.001])}>Diagonal + 0.001</Button>
            </>
          )}
        </>
      }
      readouts={readouts}
    >
      {map}
      {chart}
      <div style={{ margin: '0.35rem 0' }}>
        {mode === 'nonconvex' ? (
          <Legend
            items={[
              { label: String.raw`$\|\nabla f(x_k)\|^2$`, color: C_REAL, kind: 'line' },
              { label: en ? String.raw`minimum through $k$ (circles)` : String.raw`mínimo hasta $k$ (círculos)`, color: C_MIN, kind: 'dot' },
              { label: en ? 'proven bound' : 'cota demostrada', color: C_BOUND, kind: 'dash' },
            ]}
          />
        ) : (
          <Legend
            items={[
              { label: en ? String.raw`actual $f(x_k) - f^\star$` : String.raw`$f(x_k) - f^\star$ real`, color: C_REAL, kind: 'line' },
              { label: en ? 'proven bound' : 'cota demostrada', color: C_BOUND, kind: 'dash' },
            ]}
          />
        )}
      </div>
    </Widget>
  );
}
