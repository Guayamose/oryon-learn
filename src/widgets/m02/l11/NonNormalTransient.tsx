import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  InfiniteLine,
  PointMark,
  Curve,
  Draggable,
  Label,
  Slider,
  Button,
  Readout,
  Callout,
  RichText,
  LineChart,
  ROLE,
  matVec2,
  norm2,
  svd2,
  type Vec2,
} from '@/widgets/kit';
import { fromEigen, cols, powM, opNorm, cond2, circle, fmtG, useMounted } from './lib';

/*
  Estable pero con un susto.
  Pregunta: si ρ(A) < 1, ¿puede ‖Aᵏx‖ crecer antes de decaer?
  A = V diag(λ₁, λ₂) V⁻¹ con autovectores v₁ = (1, 0) y v₂ = (cos θ, sin θ). Con θ pequeño los autovectores son
  casi paralelos, κ(V) es grande y ‖Aᵏ‖₂ sube muy por encima de 1 aunque ρ(A) = 0.9: dos componentes
  enormes y de signo opuesto que casi se cancelan decaen a ritmos distintos y dejan de cancelarse.
  La cota ‖Aᵏ‖ ≤ κ(V) ρᵏ acota el susto; ρᵏ solo describe el final.
*/

const KMAX = 80;
const LOG_T0 = Math.log10(2);

/** Interactivo de m02-l11: crecimiento transitorio de una matriz no normal estable. */
export default function NonNormalTransient({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Transient locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Transient({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logT, setLogT] = useState(LOG_T0);
  const [l1, setL1] = useState(0.9);
  const [l2, setL2] = useState(0.8);
  const [x0, setX0] = useState<Vec2>([0.6, 0.8]);

  const theta = (10 ** logT * Math.PI) / 180;
  const V = useMemo(() => cols([1, 0], [Math.cos(theta), Math.sin(theta)]), [theta]);
  const A = useMemo(() => fromEigen(V, l1, l2), [V, l1, l2]);
  const kappa = cond2(V);
  const rho = Math.max(Math.abs(l1), Math.abs(l2));

  const data = useMemo(() => {
    const norms: [number, number][] = [];
    const xs: Vec2[] = [x0];
    const traj: [number, number][] = [];
    let P = powM(A, 0);
    for (let k = 0; k <= KMAX; k++) {
      if (k > 0) {
        P = [
          [A[0][0] * P[0][0] + A[0][1] * P[1][0], A[0][0] * P[0][1] + A[0][1] * P[1][1]],
          [A[1][0] * P[0][0] + A[1][1] * P[1][0], A[1][0] * P[0][1] + A[1][1] * P[1][1]],
        ];
        xs.push(matVec2(A, xs[k - 1]));
      }
      norms.push([k, opNorm(P)]);
      traj.push([k, norm2(xs[k])]);
    }
    let kStar = 0;
    for (let k = 0; k <= KMAX; k++) if (norms[k][1] > norms[kStar][1]) kStar = k;
    let kBack = 0;
    for (let k = KMAX; k >= 0; k--)
      if (norms[k][1] > 1 + 1e-12) {
        kBack = k + 1;
        break;
      }
    return { norms, traj, xs, kStar, kBack };
  }, [A, x0]);

  const peak = data.norms[data.kStar][1];
  const trajPeak = Math.max(...data.traj.map((p) => p[1]));
  const R = Math.max(1.6, Math.min(40, trajPeak * 1.12));

  const worst = () => {
    const { V: Vr } = svd2(powM(A, data.kStar));
    setX0([Vr[0][0], Vr[1][0]]);
  };

  return (
    <Widget
      locale={locale}
      hint={en ? "Narrow the angle $\\theta$ between eigenvectors and watch the blue curve: it rises well above 1 before following $\\rho^k$." : "Cierra el ángulo $\\theta$ entre autovectores y mira la curva azul: sube muy por encima de 1 antes de obedecer a $\\rho^k$."}
      onReset={() => {
        setLogT(LOG_T0);
        setL1(0.9);
        setL2(0.8);
        setX0([0.6, 0.8]);
      }}
      controls={
        <>
          <Slider label={en ? "Angle between eigenvectors $\\theta$" : "Ángulo entre autovectores $\\theta$"} value={logT} min={Math.log10(0.5)} max={Math.log10(90)} step={0.01} onChange={setLogT} format={(v) => `${fmtG(10 ** v, 2)}°`} />
          <Slider label={en ? "Eigenvalue $\\lambda_1$" : "Autovalor $\\lambda_1$"} value={l1} min={0.3} max={0.99} step={0.01} onChange={setL1} format={(v) => v.toFixed(2)} color={ROLE.e1} />
          <Slider label={en ? "Eigenvalue $\\lambda_2$" : "Autovalor $\\lambda_2$"} value={l2} min={0.3} max={0.99} step={0.01} onChange={setL2} format={(v) => v.toFixed(2)} color={ROLE.e2} />
          <div>
            <Button onClick={worst}>{en ? "Worst initial direction" : "Peor dirección inicial"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Spectral radius $\\rho(\\mat{A})$" : "Radio espectral $\\rho(\\mat{A})$"} value={rho.toFixed(2)} />
          <Readout label="$\kappa(\mat{V})$" value={fmtG(kappa, 3)} />
          <Readout label="$\max_k \norm{\mat{A}^k}_2$" value={fmtG(peak, 3)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Reached at $k$" : "Alcanzado en $k$"} value={String(data.kStar)} />
          <Readout label={en ? "$\\norm{\\mat{A}^k}_2 \\le 1$ from $k =$" : "$\\norm{\\mat{A}^k}_2 \\le 1$ desde $k =$"} value={String(data.kBack)} />
          <Readout label="$\max_k \norm{\mat{A}^k\vb{x}_0}$" value={fmtG(trajPeak, 3)} color={ROLE.u} />
          {peak > 1.05 ? (
            <Callout tone="warn">
              <RichText text={(en ? `With $\\rho = ${rho.toFixed(2)} < 1$ the norm grows by a factor of $${fmtG(peak, 3)}$ before decaying.` : `Con $\\rho = ${rho.toFixed(2)} < 1$ la norma llega a multiplicarse por $${fmtG(peak, 3)}$ antes de decaer.`)} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? "Well-separated eigenvectors: $\\norm{\\mat{A}^k}$ no longer rises above 1." : "Autovectores bien separados: $\\norm{\\mat{A}^k}$ ya no sube por encima de 1."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 210px', minWidth: 0, maxWidth: 270 }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 4px 4px' }}>
            <RichText text={en ? "Trajectory of $\\vb{x}_0$ (automatic scale)" : "Trayectoria de $\\vb{x}_0$ (escala automática)"} />
          </div>
          <Plot x={[-R, R]} y={[-R, R]} grid={false} xStep={R > 8 ? 10 : R > 3 ? 2 : 1} yStep={R > 8 ? 10 : R > 3 ? 2 : 1} ariaLabel={en ? "Trajectory of x0 under A" : "Trayectoria de x0 bajo A"}>
            <Curve points={circle(1)} color="var(--ink-3)" width={1} dashed />
            <InfiniteLine point={[0, 0]} direction={[1, 0]} color={ROLE.e1} width={1.5} dashed />
            <InfiniteLine point={[0, 0]} direction={[Math.cos(theta), Math.sin(theta)]} color={ROLE.e2} width={1.5} dashed />
            <Curve points={data.xs} color={ROLE.u} width={1} opacity={0.4} />
            {data.xs.slice(1).map((p, i) => (
              <PointMark key={i} at={p} r={2.4} color={ROLE.u} />
            ))}
            <PointMark at={data.xs[data.kStar]} r={5} color="var(--viz-5)" />
            <Label at={[R * 0.9, 0]} tex="\vb{v}_1" offset={[-6, -22]} />
            <Draggable value={x0} onChange={(p) => setX0(norm2(p) > 1e-9 ? [p[0] / norm2(p), p[1] / norm2(p)] : [0, 1])} color={ROLE.u} r={6} label="\vb{x}_0" name={en ? "Initial direction x0 (unit length)" : "Dirección inicial x0 (unitaria)"} />
          </Plot>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', margin: '4px 0 0 4px', lineHeight: 1.45 }}>
            <RichText text={en ? "$\\vb{x}_0$ has unit length (dashed circle). The magenta point is $\\mat{A}^{k^*}\\vb{x}_0$ at the peak of $\\norm{\\mat{A}^k}$." : "$\\vb{x}_0$ es unitario (circunferencia discontinua). El punto magenta es $\\mat{A}^{k^*}\\vb{x}_0$ en el pico de $\\norm{\\mat{A}^k}$."} />
          </div>
        </div>
        <div style={{ flex: '1 1 300px', minWidth: 0 }}>
          <LineChart
            height={330}
            endDots={false}
            marker={data.kStar}
            series={[
              { name: (en ? '‖Aᵏ‖₂ (worst x₀)' : '‖Aᵏ‖₂ (peor x₀)'), points: data.norms, color: 'var(--viz-5)' },
              { name: '‖Aᵏx₀‖', points: data.traj, color: ROLE.u },
              { name: 'ρᵏ', points: data.norms.map(([k]) => [k, rho ** k]), color: ROLE.truth, dashed: true },
              { name: (en ? 'bound κ(V)ρᵏ' : 'cota κ(V)ρᵏ'), points: data.norms.map(([k]) => [k, kappa * rho ** k]), color: 'var(--ink-3)', dashed: true },
            ]}
            x={{ label: (en ? 'step k' : 'paso k'), domain: [0, KMAX] }}
            y={{ label: (en ? 'norm (log scale)' : 'norma (escala log)'), log: true, domain: [1e-3, 1e3], format: fmtPow }}
          />
        </div>
      </div>
    </Widget>
  );
}

const SUPS: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function fmtPow(v: number) {
  const e = Math.round(Math.log10(v));
  if (Math.abs(Math.log10(v) - e) > 1e-6) return '';
  if (e === 0) return '1';
  return `10${String(e).split('').map((c) => SUPS[c] ?? c).join('')}`;
}
