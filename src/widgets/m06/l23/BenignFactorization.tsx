import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Contours, Slider, Button, Readout, Callout, Legend, RichText, LiveTex, rng, useNarrow, useThemeTokens, type Vec2, type Vec3 } from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Curve3D } from '@/widgets/kit/Scene3D';
import { num, clamp, symFromEig, factF, factGrad, factHessEig, ClientOnly, type Sym2 } from './lib';

/*
  Interactivo 3 de m06-l23 (diseño: benign-factorization): un paisaje no convexo sin trampas.
  Pregunta: ¿puede una función no convexa no tener ningún mínimo local malo?
  f(u) = ‖uuᵀ − M‖²_F con u ∈ R² y M simétrica de autovalores λ₁ ≥ λ₂ y autovector principal a ángulo θ.
  Puntos críticos: el origen (hessiano −4M) y ±√λᵢ vᵢ para cada λᵢ > 0. Los ±√λ₁ v₁ son los mínimos globales, ±√λ₂ v₂
  son sillas estrictas (curvatura 4(λ₂ − λ₁) a lo largo de v₁) y el origen es silla o máximo. A la izquierda la superficie
  en altura log(1 + f), que conserva los puntos críticos y su tipo; a la derecha las curvas de nivel, donde se lanza GD.
*/

const W = 1.7; // semianchura del dominio en u
const SC = 3 / W; // escala al mundo 3D
const ZMAX = 2.4;
const ETA = 0.02;
const STEPS = 500;
const MAX_RUNS = 60;
const C_MIN = 'var(--viz-3)';
const C_SAD = 'var(--viz-2)';
const C_MAX = 'var(--viz-8)';
const C_RUN = 'var(--viz-1)';

type Kind = 'min' | 'saddle' | 'max' | 'degenerate';
interface Crit {
  p: Vec2;
  kind: Kind;
  hmin: number;
}

function criticalPoints(M: Sym2, l1: number, l2: number, th: number): Crit[] {
  const v1: Vec2 = [Math.cos(th), Math.sin(th)];
  const v2: Vec2 = [-Math.sin(th), Math.cos(th)];
  const pts: Vec2[] = [[0, 0]];
  if (l1 > 1e-9) pts.push([Math.sqrt(l1) * v1[0], Math.sqrt(l1) * v1[1]], [-Math.sqrt(l1) * v1[0], -Math.sqrt(l1) * v1[1]]);
  if (l2 > 1e-9 && Math.abs(l1 - l2) > 1e-9) pts.push([Math.sqrt(l2) * v2[0], Math.sqrt(l2) * v2[1]], [-Math.sqrt(l2) * v2[0], -Math.sqrt(l2) * v2[1]]);
  return pts.map((p) => {
    const [a, b] = factHessEig(M, p[0], p[1]);
    const tol = 1e-7;
    const kind: Kind = a > tol ? 'min' : b < -tol ? 'max' : a < -tol && b > tol ? 'saddle' : 'degenerate';
    return { p, kind, hmin: a };
  });
}

function gdPath(M: Sym2, p0: Vec2): Vec2[] {
  const out: Vec2[] = [p0];
  let p = p0;
  for (let k = 0; k < STEPS; k++) {
    const g = factGrad(M, p[0], p[1]);
    p = [p[0] - ETA * g[0], p[1] - ETA * g[1]];
    if (!Number.isFinite(p[0]) || Math.abs(p[0]) > 10 || Math.abs(p[1]) > 10) break;
    out.push(p);
  }
  return out;
}

const KIND_LABEL: Record<Kind, string> = { min: 'mínimo global', saddle: 'silla estricta', max: 'máximo local', degenerate: 'degenerado' };

export default function BenignFactorization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const kindLabel: Record<Kind, string> = en ? { min: 'global minimum', saddle: 'strict saddle', max: 'local maximum', degenerate: 'degenerate' } : KIND_LABEL;
  const narrow = useNarrow();
  const t = useThemeTokens();
  const [l1, setL1] = useState(1.2);
  const [l2, setL2] = useState(0.5);
  const [th, setTh] = useState(0.5);
  const [starts, setStarts] = useState<Vec2[]>([[0.05, 1.45], [-1.5, -0.2], [1.3, -1.2]]);
  const [batch, setBatch] = useState(0);

  const lam1 = Math.max(l1, l2);
  const lam2 = Math.min(l1, l2);
  const M = useMemo(() => symFromEig(lam1, lam2, th), [lam1, lam2, th]);
  const crits = useMemo(() => criticalPoints(M, lam1, lam2, th), [M, lam1, lam2, th]);
  const fStar = lam1 > 0 ? M.a * M.a + 2 * M.b * M.b + M.c * M.c - lam1 * lam1 : M.a * M.a + 2 * M.b * M.b + M.c * M.c;
  const circleOfMinima = Math.abs(lam1 - lam2) < 1e-9 && lam1 > 0;

  const paths = useMemo(() => starts.map((s) => gdPath(M, s)), [starts, M]);
  const ends = paths.map((p) => p[p.length - 1]);
  const atGlobal = ends.filter((e) => factF(M, e[0], e[1]) - fStar < 1e-4 * Math.max(1, Math.abs(fStar))).length;

  // altura en escala log(1 + f): conserva los puntos críticos y su tipo
  const fMax = useMemo(() => {
    let m = 0;
    for (const x of [-W, W]) for (const y of [-W, W]) m = Math.max(m, factF(M, x, y));
    return m;
  }, [M]);
  const fMin = Math.max(0, fStar);
  const zOf = (f: number) => (ZMAX * Math.log1p(Math.max(f - fMin, 0))) / Math.log1p(fMax - fMin);
  const world = (p: Vec2, lift = 0.03): Vec3 => [p[0] * SC, p[1] * SC, zOf(factF(M, p[0], p[1])) + lift];
  const surf = useMemo(() => (x: number, y: number) => zOf(factF(M, x / SC, y / SC)), [M, fMax]); // eslint-disable-line react-hooks/exhaustive-deps

  const colorOf = (k: Kind) => (k === 'min' ? t.viz[2] : k === 'saddle' ? t.viz[1] : k === 'max' ? t.viz[7] : t.ink2);
  const cssOf = (k: Kind) => (k === 'min' ? C_MIN : k === 'saddle' ? C_SAD : k === 'max' ? C_MAX : 'var(--ink-2)');

  const launch = (n: number) => {
    const R = rng(100 + batch);
    setBatch((b) => b + 1);
    const fresh: Vec2[] = Array.from({ length: n }, () => [(2 * R.uniform() - 1) * (W - 0.1), (2 * R.uniform() - 1) * (W - 0.1)]);
    setStarts((s) => [...s, ...fresh].slice(-MAX_RUNS));
  };

  const levels = useMemo(() => {
    const out: number[] = [];
    const base = fMin;
    for (const q of [0.01, 0.04, 0.1, 0.2, 0.35, 0.55, 0.8, 1.2, 1.8, 2.7, 4, 6, 9, 13]) out.push(base + q);
    return out;
  }, [fMin]);

  const reset = () => {
    setL1(1.2);
    setL2(0.5);
    setTh(0.5);
    setStarts([[0.05, 1.45], [-1.5, -0.2], [1.3, -1.2]]);
    setBatch(0);
  };

  const saddle = crits.find((c) => c.kind === 'saddle' && Math.hypot(...c.p) > 1e-9);
  const origin = crits[0];
  const minPt = crits.find((c) => c.kind === 'min');

  let msg: string;
  let tone: 'info' | 'good' | 'warn' = 'good';
  if (en) {
  if (lam1 <= 0) {
    msg = 'With $\\lambda_1 \\le 0$, $f(\\vb{u}) = \\norm{\\vb{u}}^4 - 2\\vb{u}\\T\\mat{M}\\vb{u} + \\norm{\\mat{M}}_F^2$ is convex: the only critical point is the origin, a global minimum.';
    tone = 'info';
  } else if (circleOfMinima) {
    msg = 'Con $\\lambda_1 = \\lambda_2$ the minima form a whole circle (not isolated), and the origin is a maximum. They are all global.';
    tone = 'info';
  } else {
    msg = `${starts.length === atGlobal ? 'All' : `${atGlobal} of ${starts.length}`} trajectories end at a global minimum. ${saddle ? `The saddles $\\pm\\sqrt{\\lambda_2}\\,\\vb{v}_2$ have curvature $4(\\lambda_2 - \\lambda_1) = ${num(4 * (lam2 - lam1), 2)}$ along $\\vb{v}_1$: they are reached only from their stable manifold, the ray joining them to the origin.` : 'Con $\\lambda_2 \\le 0$ there are no saddles away from the origin.'}`;
    tone = starts.length === atGlobal ? 'good' : 'warn';
  }
  } else {
  if (lam1 <= 0) {
    msg = 'Con $\\lambda_1 \\le 0$, $f(\\vb{u}) = \\norm{\\vb{u}}^4 - 2\\vb{u}\\T\\mat{M}\\vb{u} + \\norm{\\mat{M}}_F^2$ es convexa: el único punto crítico es el origen, mínimo global.';
    tone = 'info';
  } else if (circleOfMinima) {
    msg = 'Con $\\lambda_1 = \\lambda_2$ los mínimos forman una circunferencia entera (no son aislados) y el origen es un máximo. Siguen siendo todos globales.';
    tone = 'info';
  } else {
    msg = `${starts.length === atGlobal ? 'Todas' : `${atGlobal} de ${starts.length}`} las trayectorias acaban en un mínimo global. ${saddle ? `Las sillas $\\pm\\sqrt{\\lambda_2}\\,\\vb{v}_2$ tienen curvatura $4(\\lambda_2 - \\lambda_1) = ${num(4 * (lam2 - lam1), 2)}$ a lo largo de $\\vb{v}_1$: solo se llega a ellas desde su variedad estable, la semirrecta que las une con el origen.` : 'Con $\\lambda_2 \\le 0$ no hay sillas fuera del origen.'}`;
    tone = starts.length === atGlobal ? 'good' : 'warn';
  }
  }

  const legend = [
    { label: en ? 'global minimum' : 'mínimo global', color: C_MIN, kind: 'dot' as const },
    { label: en ? 'strict saddle' : 'silla estricta', color: C_SAD, kind: 'dot' as const },
    { label: en ? 'local maximum' : 'máximo local', color: C_MAX, kind: 'dot' as const },
    { label: en ? 'GD trajectory' : 'trayectoria de GD', color: C_RUN, kind: 'line' as const },
  ];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Click the contours to start GD from that point, or launch 20 random starts. Change the eigenvalues of M: does a nonglobal minimum appear?" : "Haz clic en las curvas de nivel para lanzar GD desde ese punto, o lanza 20 al azar. Cambia los autovalores de M: ¿aparece algún mínimo que no sea global?"}
      controls={
        <>
          <Slider label={en ? "Eigenvalue λ₁ of M" : "Autovalor λ₁ de M"} value={l1} min={-0.5} max={1.6} step={0.05} onChange={setL1} format={(v) => num(v, 2)} />
          <Slider label={en ? "Eigenvalue λ₂ of M" : "Autovalor λ₂ de M"} value={l2} min={-1} max={1.6} step={0.05} onChange={setL2} format={(v) => num(v, 2)} />
          <Slider label={en ? "Angle θ of the principal eigenvector" : "Ángulo θ del autovector principal"} value={th} min={0} max={3.14} step={0.02} onChange={setTh} format={(v) => `${num((v * 180) / Math.PI, 0)}°`} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => launch(20)}>{en ? 'Launch 20 random starts' : 'Lanzar 20 al azar'}</Button>
            <Button onClick={() => setStarts([])}>{en ? 'Clear trajectories' : 'Quitar trayectorias'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={String.raw`\mat{M} = \begin{bmatrix} ${num(M.a, 2)} & ${num(M.b, 2)} \\ ${num(M.b, 2)} & ${num(M.c, 2)} \end{bmatrix}`} />
          <Readout label={en ? "min. Hessian eigenvalue at the origin" : "mín. autovalor del hessiano en el origen"} value={num(origin.hmin, 2)} color={cssOf(origin.kind)} />
          {saddle && <Readout label={en ? "same at saddle ±√λ₂ v₂" : "ídem en la silla ±√λ₂ v₂"} value={num(saddle.hmin, 2)} color={C_SAD} />}
          {minPt && <Readout label={en ? "same at minimum ±√λ₁ v₁" : "ídem en el mínimo ±√λ₁ v₁"} value={num(minPt.hmin, 2)} color={C_MIN} />}
          <Readout label={en ? "trajectories at a global minimum" : "trayectorias en un mínimo global"} value={`${atGlobal} / ${starts.length}`} emphasis />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <ClientOnly minHeight={narrow ? 290 : 360}>
            <Scene3D height={narrow ? 290 : 360} camera={[6.2, -7.4, 5.6]} extent={3} axisLabels={false} ariaLabel={en ? "Factorization loss surface with critical points and GD trajectories" : "Superficie de la pérdida de factorización con sus puntos críticos y trayectorias de GD"}>
              <Surface f={surf} x={[-3, 3]} y={[-3, 3]} resolution={70} />
              {circleOfMinima && <Curve3D points={Array.from({ length: 97 }, (_, i) => world([Math.sqrt(lam1) * Math.cos((i * Math.PI) / 48), Math.sqrt(lam1) * Math.sin((i * Math.PI) / 48)], 0.05))} color={t.viz[2]} width={4} />}
              {crits.map((c, i) => (
                <Points3D key={i} points={[world(c.p, 0.06)]} color={colorOf(c.kind)} size={0.13} />
              ))}
              {paths.slice(-25).map((p, i) => (
                <Curve3D key={i} points={p.filter((_, j) => j % 3 === 0 || j === p.length - 1).filter((q) => Math.abs(q[0]) <= W && Math.abs(q[1]) <= W).map((q) => world(q, 0.05))} color={t.viz[0]} width={2} />
              ))}
            </Scene3D>
          </ClientOnly>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-W, W]} y={[-W, W]} height={narrow ? 280 : 340} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} onClick={(p) => setStarts((s) => [...s, [clamp(p[0], -W, W), clamp(p[1], -W, W)] as Vec2].slice(-MAX_RUNS))} ariaLabel={en ? "Factorization loss contours; click to start GD" : "Curvas de nivel de la pérdida de factorización; haz clic para lanzar GD"}>
            <Contours f={(x, y) => factF(M, x, y)} levels={levels} color="var(--ink-3)" width={1} resolution={100} />
            {circleOfMinima && <Curve points={Array.from({ length: 97 }, (_, i) => [Math.sqrt(lam1) * Math.cos((i * Math.PI) / 48), Math.sqrt(lam1) * Math.sin((i * Math.PI) / 48)] as Vec2)} color={C_MIN} width={3} />}
            {paths.map((p, i) => (
              <g key={i}>
                <Curve points={p} color={C_RUN} width={1.6} opacity={0.75} />
                <PointMark at={p[0]} color={C_RUN} r={2.6} hollow />
              </g>
            ))}
            {crits.map((c, i) => (
              <PointMark key={i} at={c.p} color={cssOf(c.kind)} r={6} />
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend items={legend} />
      </div>
      <div style={{ font: '400 0.78rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.2rem 0.25rem 0' }}>
        <RichText text={`${en ? 'Critical points' : 'Puntos críticos'}: ${crits.map((c) => kindLabel[c.kind]).filter((v, i, a) => a.indexOf(v) === i).join(', ')}. ${en ? 'In 3D, height is normalized' : 'En 3D, la altura es'} $\\log(1 + f - f^\\star)$${en ? '' : ' normalizada'}.`} />
      </div>
    </Widget>
  );
}
