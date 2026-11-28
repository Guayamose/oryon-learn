import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Slider,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  useAnimationFrame,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { gdBase, symEig } from './lib';

/*
  Interactivo 3 de m11-l02: descenso por gradiente, condicionamiento y estandarización.
  Pregunta: ¿por qué el descenso por gradiente sobre la pérdida cuadrática se arrastra cuando la media de x está lejos
  de cero o su escala es grande, y por qué estandarizar lo arregla?
  Modelo: n = 40 valores u estandarizados exactamente, x = m + s·u, y = 1 + 0.8 x + 0.5 ε. La pérdida es
  L(β) = (1/2n)‖y − Xβ‖² con X = [1 x], de hessiana H = XᵀX/n = [[1, m], [m, m² + s²]]. Curvas de nivel de L en
  (β0, β1) y la trayectoria de GD con paso η = c·2/λ_max(H). Con «estandarizar», GD corre sobre z = (x − m)/s, cuya
  hessiana es la identidad, y su trayectoria se dibuja devuelta a la escala original (β1 = γ1/s, β0 = γ0 − γ1 m/s).
  Abajo, la suboptimalidad relativa (L − L*)/(L0 − L*) de las dos trayectorias en escala logarítmica.
*/

const INIT: Vec2 = [-1.5, -0.2];
const TOL = 1e-6;
const MAXIT = 20000;
const M_INIT = 3;
const S_INIT = 1;
const C_INIT = 0.9;

interface Run {
  path: Vec2[];
  sub: number[]; // suboptimalidad relativa por iteración
  iters: number | null; // iteraciones hasta TOL (null si no llega)
  diverged: boolean;
}

/** GD sobre ½ δᵀ H δ en coordenadas δ = β − β̂, con un mapa opcional a las coordenadas que se dibujan. */
function runGD(H: [number, number, number], d0: Vec2, eta: number, toBeta: (d: Vec2) => Vec2): Run {
  const q = (d: Vec2) => 0.5 * (H[0] * d[0] * d[0] + 2 * H[1] * d[0] * d[1] + H[2] * d[1] * d[1]);
  const q0 = q(d0);
  let d: Vec2 = [d0[0], d0[1]];
  const path: Vec2[] = [toBeta(d)];
  const sub: number[] = [1];
  let iters: number | null = null;
  let diverged = false;
  for (let t = 1; t <= MAXIT; t++) {
    const g: Vec2 = [H[0] * d[0] + H[1] * d[1], H[1] * d[0] + H[2] * d[1]];
    d = [d[0] - eta * g[0], d[1] - eta * g[1]];
    const r = q(d) / q0;
    if (t <= 3000) {
      path.push(toBeta(d));
      sub.push(r);
    }
    if (iters === null && r < TOL) {
      iters = t;
      if (t > 60) break;
    }
    if (!(r < 1e8)) {
      diverged = true;
      break;
    }
    if (iters !== null && t >= 60) break;
  }
  return { path, sub, iters, diverged };
}

export default function GdConditioning({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const base = useMemo(() => gdBase(), []);
  const [m, setM] = useState(M_INIT);
  const [s, setS] = useState(S_INIT);
  const [c, setC] = useState(C_INIT);
  const [stdz, setStdz] = useState(false);
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(true);

  // momentos: H = [[1, m], [m, m² + s²]], g = Xᵀy/n
  const { H, bhat, Lstar } = useMemo(() => {
    const n = base.u.length;
    const xs = base.u.map((u) => m + s * u);
    const ys = xs.map((x, i) => 1 + 0.8 * x + 0.5 * base.eps[i]);
    const g0 = ys.reduce((a, v) => a + v, 0) / n;
    const g1 = xs.reduce((a, x, i) => a + x * ys[i], 0) / n;
    const Hm: [number, number, number] = [1, m, m * m + s * s];
    const det = Hm[0] * Hm[2] - Hm[1] * Hm[1];
    const b: Vec2 = [(Hm[2] * g0 - Hm[1] * g1) / det, (-Hm[1] * g0 + Hm[0] * g1) / det];
    const yy = ys.reduce((a, v) => a + v * v, 0) / n;
    // L* = ½ (ȳ² medio − gᵀβ̂)
    const L = 0.5 * (yy - (g0 * b[0] + g1 * b[1]));
    return { H: Hm, bhat: b, Lstar: L };
  }, [base, m, s]);

  const e = symEig(H[0], H[1], H[2]);
  const kappa = e.l1 / e.l2;
  const eta = (c * 2) / e.l1;
  const etaZ = c * 2; // la hessiana estandarizada es la identidad
  const d0: Vec2 = [INIT[0] - bhat[0], INIT[1] - bhat[1]];

  const raw = useMemo(() => runGD(H, d0, eta, (d) => [bhat[0] + d[0], bhat[1] + d[1]]), [H, d0[0], d0[1], eta, bhat[0], bhat[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  // en γ: γ0 = β0 + β1 m, γ1 = β1 s; δγ evoluciona con la identidad
  const std = useMemo(
    () =>
      runGD([1, 0, 1], [d0[0] + d0[1] * m, d0[1] * s], etaZ, (dg) => {
        const db1 = dg[1] / s;
        return [bhat[0] + dg[0] - db1 * m, bhat[1] + db1];
      }),
    [d0[0], d0[1], m, s, etaZ, bhat[0], bhat[1]], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const total = Math.max(raw.path.length, stdz ? std.path.length : 0) - 1;
  useEffect(() => {
    setShown(0);
    setPlaying(true);
  }, [m, s, c, stdz]);
  useAnimationFrame(
    () => {
      const step = Math.max(1, Math.ceil(total / 200));
      setShown((k) => {
        const nk = Math.min(total, k + step);
        if (nk >= total) setPlaying(false);
        return nk;
      });
    },
    playing && shown < total,
  );

  const levels = useMemo(() => {
    const out: number[] = [];
    for (let k = -7; k <= 3; k++) out.push(Lstar + 0.5 * 2 ** k);
    return out;
  }, [Lstar]);
  const f = useMemo(() => (b0: number, b1: number) => {
    const d0x = b0 - bhat[0];
    const d1x = b1 - bhat[1];
    return Lstar + 0.5 * (H[0] * d0x * d0x + 2 * H[1] * d0x * d1x + H[2] * d1x * d1x);
  }, [H, bhat, Lstar]);

  const clip = (p: Vec2): Vec2 => [Math.max(-50, Math.min(50, p[0])), Math.max(-50, Math.min(50, p[1]))];
  const rawShown = raw.path.slice(0, Math.min(shown, raw.path.length - 1) + 1).map(clip);
  const stdShown = std.path.slice(0, Math.min(shown, std.path.length - 1) + 1).map(clip);
  const rate = Math.max(Math.abs(1 - eta * e.l1), Math.abs(1 - eta * e.l2));

  const series = [
    { name: en ? 'unstandardized' : 'sin estandarizar', color: ROLE.model, points: raw.sub.slice(0, Math.min(shown, raw.sub.length - 1) + 1).map((v, i) => [i, Math.max(v, 1e-12)] as [number, number]) },
    ...(stdz ? [{ name: en ? 'standardized' : 'estandarizado', color: ROLE.e2, points: std.sub.slice(0, Math.min(shown, std.sub.length - 1) + 1).map((v, i) => [i, Math.max(v, 1e-12)] as [number, number]) }] : []),
  ];
  const fmtIters = (r: Run) => (r.diverged ? 'diverge' : r.iters === null ? `> ${MAXIT}` : `${r.iters}`);

  const reset = () => {
    setM(M_INIT);
    setS(S_INIT);
    setC(C_INIT);
    setStdz(false);
  };

  const status = raw.diverged
    ? { tone: 'warn' as const, text: en ? 'With $\\eta > 2/\\lambda_{\\max}$ the highest-curvature component is multiplied by $\\abs{1 - \\eta\\lambda_{\\max}} > 1$ each step: the trajectory diverges.' : 'Con $\\eta > 2/\\lambda_{\\max}$ la componente de mayor curvatura se multiplica por $\\abs{1 - \\eta\\lambda_{\\max}} > 1$ en cada paso: la trayectoria diverge.' }
    : kappa > 50
      ? { tone: 'warn' as const, text: en ? 'Very elongated ellipses: the flat valley direction determines speed, advancing only by a factor $1 - \\eta\\lambda_{\\min}$ per step.' : 'Elipses muy alargadas: la tasa la fija la dirección plana del valle, que solo avanza un factor $1 - \\eta\\lambda_{\\min}$ por paso.' }
      : { tone: 'good' as const, text: en ? 'Almost circular ellipses: all directions converge at similar rates.' : 'Elipses casi circulares: todas las direcciones convergen a ritmo parecido.' };

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Move the mean of $x$ away from zero or change its scale and watch the ellipses elongate; then enable “Standardize”.' : 'Aleja la media de $x$ de cero o cambia su escala y mira cómo se alargan las elipses; después activa «Estandarizar».'}
      controls={
        <>
          <Slider label={en ? 'Mean of $x$, $m$' : 'Media de $x$, $m$'} value={m} min={-4} max={4} step={0.1} color={ROLE.e2} onChange={setM} format={(v) => num(v, 1)} />
          <Slider label={en ? 'Standard deviation of $x$, $s$' : 'Desviación típica de $x$, $s$'} value={s} min={0.25} max={4} step={0.05} color={ROLE.e2} onChange={setS} />
          <Slider label="$\eta\,\lambda_{\max}/2$" value={c} min={0.05} max={1.1} step={0.01} color={ROLE.model} onChange={setC} />
          <Toggle label={en ? 'Standardize' : 'Estandarizar'} checked={stdz} onChange={setStdz} color={ROLE.e2} />
          <Button onClick={() => { setShown(0); setPlaying(true); }}>{en ? 'Replay animation' : 'Repetir animación'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$\\lambda_{\\max}, \\lambda_{\\min}$ of $\\mat{X}\\T\\mat{X}/n$' : '$\\lambda_{\\max}, \\lambda_{\\min}$ de $\\mat{X}\\T\\mat{X}/n$'} value={`${num(e.l1, 3)}, ${num(e.l2, 4)}`} />
          <Readout label={en ? '$\\kappa$ unstandardized' : '$\\kappa$ sin estandarizar'} value={num(kappa, 1)} emphasis />
          <Readout label={en ? '$\\eta$ and per-step factor' : '$\\eta$ y factor por paso'} value={`${num(eta, 4)} ${en ? 'and' : 'y'} ${num(rate, 4)}`} />
          <Readout label={en ? 'Iterations to $10^{-6}$, unstandardized' : 'Iteraciones hasta $10^{-6}$, sin estandarizar'} value={fmtIters(raw)} color={ROLE.model} emphasis />
          {stdz && <Readout label={en ? 'Iterations, standardized ($\\kappa = 1$)' : 'Iteraciones, estandarizado ($\\kappa = 1$)'} value={fmtIters(std)} color={ROLE.e2} emphasis />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-3, 3.5]} y={[-1.5, 3]} equal={false} height={narrow ? 300 : 360} grid="major" xStep={1} yStep={0.5} xLabel="β₀" yLabel="β₁" ariaLabel={en ? 'Squared-loss contours and gradient descent paths' : 'Curvas de nivel de la pérdida cuadrática y trayectorias del descenso por gradiente'}>
        <Contours f={f} levels={levels} color="var(--ink-3)" width={1} resolution={140} />
        <Curve points={rawShown} color={ROLE.model} width={1.6} />
        {rawShown.slice(0, 40).map((p, i) => (
          <PointMark key={`r${i}`} at={p} color={ROLE.model} r={2.2} />
        ))}
        {stdz && <Curve points={stdShown} color={ROLE.e2} width={2.2} />}
        {stdz && stdShown.slice(0, 40).map((p, i) => <PointMark key={`s${i}`} at={p} color={ROLE.e2} r={2.6} />)}
        <PointMark at={INIT} color="var(--ink-2)" r={4.5} hollow />
        <PointMark at={bhat} color="var(--ink)" r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'contours of $L(\\beta_0, \\beta_1)$' : 'curvas de nivel de $L(\\beta_0, \\beta_1)$', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'GD on $x$' : 'GD sobre $x$', color: ROLE.model, kind: 'line' },
            ...(stdz ? [{ label: en ? 'GD on $z = (x - m)/s$, converted back to $\\beta$' : 'GD sobre $z = (x - m)/s$, devuelto a $\\beta$', color: ROLE.e2, kind: 'line' as const }] : []),
            { label: en ? 'start and $\\hat\\beta$' : 'inicio y $\\hat\\beta$', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0 0.25rem' }}>
        <RichText text={en ? 'Relative suboptimality $(L - L^\\star)/(L_0 - L^\\star)$, log scale' : 'Suboptimalidad relativa $(L - L^\\star)/(L_0 - L^\\star)$, en escala logarítmica'} />
      </div>
      <LineChart
        series={series}
        height={narrow ? 170 : 190}
        endDots={false}
        x={{ label: en ? 'iteration' : 'iteración', domain: [0, Math.max(10, total)] }}
        y={{ log: true, domain: [1e-12, Math.max(10, ...series.flatMap((sr) => sr.points.map((p) => p[1])).filter((v) => v < 1e9))] }}
      />
    </Widget>
  );
}
