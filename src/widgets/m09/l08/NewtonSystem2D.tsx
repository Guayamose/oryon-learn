import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Parametric, Draggable, PointMark, Toggle, Button, Readout, Callout, RichText, Legend, LiveTex, usePlot, useNarrow, num, r2, type Vec2 } from '@/widgets/kit';
import { sci } from './lib';

/*
  Interactivo 5 de m09-l08: Newton, Newton amortiguado y Broyden en el plano.
  Pregunta: ¿por qué Newton para sistemas necesita una globalización y qué ahorra Broyden?
  F(x, y) = (x² + y² − 4, eˣ + y − 1): sus ceros son los cortes de la circunferencia de radio 2 con la curva
  y = 1 − eˣ. El jacobiano es singular sobre la curva y = x e^{−x} (discontinua): cerca de ella el paso de Newton
  es enorme. El lector arrastra x₀ y compara tres trayectorias calculadas en vivo: Newton puro, Newton con
  búsqueda lineal hacia atrás (Armijo sobre ‖F‖) y Broyden con B₀ = J(x₀) y sin búsqueda lineal.
*/

type P = [number, number];
const F = ([x, y]: P): P => [x * x + y * y - 4, Math.exp(x) + y - 1];
const J = ([x, y]: P): [[number, number], [number, number]] => [
  [2 * x, 2 * y],
  [Math.exp(x), 1],
];
const nrm = (v: P) => Math.hypot(v[0], v[1]);
const ROOTS: P[] = [
  [-1.8162640688251506, 0.8373677998912478],
  [1.0041687384746592, -1.72963728702587],
];
const TOL = 1e-10;
const MAXIT = 40;

function solve2(A: [[number, number], [number, number]], b: P): P | null {
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const scale = Math.max(Math.abs(A[0][0]), Math.abs(A[0][1]), Math.abs(A[1][0]), Math.abs(A[1][1]), 1e-300);
  if (det === 0 || !Number.isFinite(det) || Math.abs(det) < 1e-300 * scale * scale) return null;
  return [(b[0] * A[1][1] - A[0][1] * b[1]) / det, (A[0][0] * b[1] - b[0] * A[1][0]) / det];
}

interface Run {
  path: P[];
  evals: number;
  res: number;
  fail?: string;
}

function newton(x0: P, damped: boolean): Run {
  let x = x0;
  let Fx = F(x);
  let ev = 1;
  const path: P[] = [x];
  for (let k = 0; k < MAXIT; k++) {
    if (nrm(Fx) <= TOL) break;
    const s = solve2(J(x), [-Fx[0], -Fx[1]]);
    if (!s) return { path, evals: ev, res: nrm(Fx), fail: 'jacobiano singular' };
    let lam = 1;
    let xn: P = [x[0] + s[0], x[1] + s[1]];
    let Fn = F(xn);
    ev++;
    if (damped) {
      while (!(nrm(Fn) <= (1 - 1e-4 * lam) * nrm(Fx)) && lam > 1e-9) {
        lam /= 2;
        xn = [x[0] + lam * s[0], x[1] + lam * s[1]];
        Fn = F(xn);
        ev++;
      }
    }
    if (!Number.isFinite(Fn[0]) || !Number.isFinite(Fn[1]) || nrm(xn) > 1e8) {
      path.push(xn);
      return { path, evals: ev, res: Infinity, fail: 'se escapa' };
    }
    x = xn;
    Fx = Fn;
    path.push(x);
  }
  return { path, evals: ev, res: nrm(Fx), fail: nrm(Fx) <= TOL ? undefined : `no converge (${MAXIT} it.)` };
}

/** Broyden «bueno» actualizando la inversa con Sherman-Morrison; B₀ = J(x₀) (analítico). */
function broyden(x0: P): Run {
  let x = x0;
  let Fx = F(x);
  let ev = 1;
  const path: P[] = [x];
  const J0 = J(x0);
  const det = J0[0][0] * J0[1][1] - J0[0][1] * J0[1][0];
  if (det === 0) return { path, evals: ev, res: nrm(Fx), fail: 'jacobiano inicial singular' };
  let H = [
    [J0[1][1] / det, -J0[0][1] / det],
    [-J0[1][0] / det, J0[0][0] / det],
  ];
  for (let k = 0; k < MAXIT; k++) {
    if (nrm(Fx) <= TOL) break;
    const s: P = [-(H[0][0] * Fx[0] + H[0][1] * Fx[1]), -(H[1][0] * Fx[0] + H[1][1] * Fx[1])];
    const xn: P = [x[0] + s[0], x[1] + s[1]];
    const Fn = F(xn);
    ev++;
    if (!Number.isFinite(Fn[0]) || !Number.isFinite(Fn[1]) || nrm(xn) > 1e8) {
      path.push(xn);
      return { path, evals: ev, res: Infinity, fail: 'se escapa' };
    }
    const y: P = [Fn[0] - Fx[0], Fn[1] - Fx[1]];
    const Hy: P = [H[0][0] * y[0] + H[0][1] * y[1], H[1][0] * y[0] + H[1][1] * y[1]];
    const sH: P = [s[0] * H[0][0] + s[1] * H[1][0], s[0] * H[0][1] + s[1] * H[1][1]];
    const den = s[0] * Hy[0] + s[1] * Hy[1];
    if (den === 0 || !Number.isFinite(den)) return { path, evals: ev, res: nrm(Fn), fail: 'actualización degenerada' };
    const u: P = [s[0] - Hy[0], s[1] - Hy[1]];
    H = [
      [H[0][0] + (u[0] * sH[0]) / den, H[0][1] + (u[0] * sH[1]) / den],
      [H[1][0] + (u[1] * sH[0]) / den, H[1][1] + (u[1] * sH[1]) / den],
    ];
    x = xn;
    Fx = Fn;
    path.push(x);
  }
  return { path, evals: ev, res: nrm(Fx), fail: nrm(Fx) <= TOL ? undefined : `no converge (${MAXIT} it.)` };
}

const EMPTY: Run = { path: [], evals: 0, res: NaN, fail: 'calculando' };

const METHODS = [
  { key: 'pure', label: 'Newton puro', color: 'var(--viz-8)' },
  { key: 'damped', label: 'Newton amortiguado', color: 'var(--viz-1)' },
  { key: 'broyden', label: 'Broyden', color: 'var(--viz-2)' },
] as const;

function Path({ pts, color, dash }: { pts: P[]; color: string; dash?: boolean }) {
  const { sx, sy } = usePlot();
  const clamp = (v: number) => Math.max(-2000, Math.min(2000, v));
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${r2(clamp(sx(p[0])))},${r2(clamp(sy(p[1])))}`).join(' ');
  return (
    <g>
      <path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeDasharray={dash ? '5 4' : undefined} strokeLinejoin="round" />
      {pts.slice(1).map((p, i) => (Math.abs(p[0]) < 50 && Math.abs(p[1]) < 50 ? <circle key={i} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={3} fill={color} stroke="var(--viz-surface)" strokeWidth={1} /> : null))}
    </g>
  );
}

export default function NewtonSystem2D({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const methodLabel = (s: string) => locale === 'en' ? s.replace('Newton puro', 'Pure Newton').replace('Newton amortiguado', 'Damped Newton') : s;
  const failText = (s: string) => locale === 'en' ? s.replace('se escapa', 'escapes').replace('jacobiano inicial singular', 'singular initial Jacobian').replace('actualización degenerada', 'degenerate update').replace('no converge', 'does not converge').replace('calculando', 'computing').replace('jacobiano singular', 'singular Jacobian') : s;
  const [x0, setX0] = useState<Vec2>([0.5, 0.3]);
  const [show, setShow] = useState({ pure: true, damped: true, broyden: true });
  const narrow = useNarrow();

  // Las trayectorias divergentes son caóticas: una diferencia de un ulp en exp entre el servidor y el navegador
  // cambia sus últimos iterados. Se calculan solo en el cliente para no romper la hidratación.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const runs = useMemo(() => (mounted ? { pure: newton(x0 as P, false), damped: newton(x0 as P, true), broyden: broyden(x0 as P) } : { pure: EMPTY, damped: EMPTY, broyden: EMPTY }), [x0, mounted]);
  const detJ0 = 2 * x0[0] - 2 * x0[1] * Math.exp(x0[0]);

  const which = (r: Run) => {
    if (r.fail) return failText(r.fail);
    const last = r.path[r.path.length - 1];
    const i = nrm([last[0] - ROOTS[0][0], last[1] - ROOTS[0][1]]) < 1e-6 ? 0 : 1;
    return `${tr('raíz', 'root')} ${i === 0 ? 'A' : 'B'} (${r.path.length - 1} it.)`;
  };

  return (
    <Widget locale={locale}
      onReset={() => {
        setX0([0.5, 0.3]);
        setShow({ pure: true, damped: true, broyden: true });
      }}
      hint={tr("Arrastra $\\vb{x}_0$ cerca de la curva discontinua, donde el jacobiano es singular, y compara las tres trayectorias.", "Drag $\\vb{x}_0$ near the dashed curve, where the Jacobian is singular, and compare the three paths.")}
      controls={
        <>
          <LiveTex tex={String.raw`\vb{F}(x, y) = \begin{bmatrix} x^2 + y^2 - 4 \\ e^{x} + y - 1 \end{bmatrix}`} />
          {METHODS.map((m) => (
            <Toggle key={m.key} label={methodLabel(m.label)} checked={show[m.key]} onChange={(v) => setShow({ ...show, [m.key]: v })} color={m.color} />
          ))}
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setX0([0.5, 0.3])}>{tr("Cerca de det J = 0", "Near det J = 0")}</Button>
            <Button onClick={() => setX0([1, 1])}>{tr("Fácil", "Easy")}</Button>
            <Button onClick={() => setX0([-0.4, -0.5])}>{tr("Lejos", "Far")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          {METHODS.map((m) => (
            <Readout key={m.key} label={`${methodLabel(m.label)}, ${runs[m.key].evals} ${tr('eval. de F', 'F evals')}`} value={which(runs[m.key])} color={m.color} />
          ))}
          <div style={{ font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.35rem' }}>
            <RichText text={`$\\det\\mat{J}(\\vb{x}_0) = ${num(detJ0, 3)}$, $\\ \\|\\vb{F}(\\vb{x}_0)\\| = ${num(nrm(F(x0 as P)), 3)}$`} />
          </div>
          {Math.abs(detJ0) < 0.15 && (
            <Callout tone="warn">
              <RichText text={tr("El jacobiano es casi singular en $\\vb{x}_0$: el paso de Newton $-\\mat{J}^{-1}\\vb{F}$ es enorme. La búsqueda lineal lo acorta hasta que $\\|\\vb{F}\\|$ baja de verdad.", "The Jacobian is nearly singular at $\\vb{x}_0$: the Newton step $-\\mat{J}^{-1}\\vb{F}$ is huge. Line search shortens it until $\\|\\vb{F}\\|$ actually decreases.")} />
            </Callout>
          )}
          <div style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>{`${tr('Residuo final: puro', 'Final residual: pure')} ${sci(runs.pure.res, 1)}, ${tr('amortiguado', 'damped')} ${sci(runs.damped.res, 1)}, Broyden ${sci(runs.broyden.res, 1)}`}</div>
        </>
      }
    >
      <Plot x={[-3, 3]} y={[-3, 3]} height={narrow ? 340 : 440} grid ticks={!narrow} xStep={1} yStep={1} onClick={(p) => setX0(p)} ariaLabel={tr("Ceros de F y trayectorias de los tres métodos", "Zeros of F and paths of all three methods")}>
        <Parametric f={(t) => [2 * Math.cos(t), 2 * Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--viz-7)" width={2} />
        <FunctionGraph f={(x) => 1 - Math.exp(x)} color="var(--viz-3)" width={2} />
        <FunctionGraph f={(x) => x * Math.exp(-x)} color="var(--ink-3)" width={1.25} dashed />
        {METHODS.map((m) => (show[m.key] ? <Path key={m.key} pts={runs[m.key].path} color={m.color} dash={m.key === 'broyden'} /> : null))}
        {ROOTS.map((r, i) => (
          <PointMark key={i} at={r} color="var(--ink)" r={5} hollow label={i === 0 ? 'A' : 'B'} labelOffset={i === 0 ? [-18, -12] : [10, 10]} />
        ))}
        <Draggable value={x0} onChange={(p) => setX0([Math.max(-3, Math.min(3, p[0])), Math.max(-3, Math.min(3, p[1]))])} color="var(--ink)" r={7} label="\vb{x}_0" labelOffset={[10, -12]} name={tr("punto inicial x0", "initial point x0")} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$x^2 + y^2 = 4$', color: 'var(--viz-7)', kind: 'line' },
            { label: '$y = 1 - e^x$', color: 'var(--viz-3)', kind: 'line' },
            { label: '$\\det\\mat{J} = 0$', color: 'var(--ink-3)', kind: 'dash' },
            ...METHODS.map((m) => ({ label: methodLabel(m.label), color: m.color, kind: (m.key === 'broyden' ? 'dash' : 'line') as 'dash' | 'line' })),
          ]}
        />
      </div>
    </Widget>
  );
}
