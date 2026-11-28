import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Arrow, Draggable, PointMark, Slider, Button, Readout, Legend, Callout, RichText, useTween, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';

/*
  Interactivo 1 de m09-l07: gradiente conjugado frente a descenso más pronunciado.
  Pregunta: ¿por qué CG resuelve un sistema 2 × 2 en dos pasos mientras el descenso más pronunciado zigzaguea?
  El lector controla κ y arrastra x₀; ve las curvas de nivel de φ(x) = ½ xᵀA x (solución x* = 0), los dos caminos y,
  con «Deformar», el plano visto en la geometría de A (x ↦ A^{1/2} x): las elipses pasan a círculos y las dos
  direcciones de CG, que son A-conjugadas, se ven perpendiculares; los pasos del descenso, que eran perpendiculares,
  dejan de serlo.
  Modelo: A = λ₁ u₁u₁ᵀ + λ₂ u₂u₂ᵀ con u₁ a 25°, λ₁ = 1/√κ, λ₂ = √κ (determinante 1, κ = λ₂/λ₁).
*/

const TH = (25 * Math.PI) / 180;
const U1: Vec2 = [Math.cos(TH), Math.sin(TH)];
const U2: Vec2 = [-Math.sin(TH), Math.cos(TH)];
/** x₀ más desfavorable para el descenso: e₀ ∝ A⁻¹(u₁ + u₂), es decir, r₀ con la misma componente en los dos autovectores. */
const worstX0 = (kappa: number): Vec2 => {
  const a = 1;
  const b = 1 / kappa;
  const nn = Math.hypot(a, b);
  return [(-2.9 * (a * U1[0] + b * U2[0])) / nn, (-2.9 * (a * U1[1] + b * U2[1])) / nn];
};
const TOL = 1e-6;

type M2 = [number, number, number, number];
const mv = (M: M2, v: Vec2): Vec2 => [M[0] * v[0] + M[1] * v[1], M[2] * v[0] + M[3] * v[1]];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const spectral = (l1: number, l2: number): M2 => [
  l1 * U1[0] * U1[0] + l2 * U2[0] * U2[0],
  l1 * U1[0] * U1[1] + l2 * U2[0] * U2[1],
  l1 * U1[1] * U1[0] + l2 * U2[1] * U2[0],
  l1 * U1[1] * U1[1] + l2 * U2[1] * U2[1],
];
const angleDeg = (a: Vec2, b: Vec2) => {
  const c = dot(a, b) / (Math.hypot(...a) * Math.hypot(...b) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
};

export default function CgVsSteepest({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [kappa, setKappa] = useState(10);
  const [custom, setX0] = useState<Vec2 | null>(null);
  const x0 = custom ?? worstX0(kappa);
  const [deform, setDeform] = useState(false);
  const tau = useTween(deform ? 1 : 0, 700);

  const l1 = 1 / Math.sqrt(kappa);
  const l2 = Math.sqrt(kappa);
  const A = useMemo(() => spectral(l1, l2), [l1, l2]);
  const Ahalf = useMemo(() => spectral(Math.sqrt(l1), Math.sqrt(l2)), [l1, l2]);
  const normA = (v: Vec2) => Math.sqrt(Math.max(0, dot(v, mv(A, v))));

  // descenso más pronunciado con búsqueda lineal exacta
  const sd = useMemo(() => {
    const pts: Vec2[] = [x0];
    let x = x0;
    const e0 = normA(x0);
    let k = 0;
    while (k < 20000 && normA(x) > TOL * e0) {
      const r: Vec2 = [-mv(A, x)[0], -mv(A, x)[1]];
      const rr = dot(r, r);
      if (rr === 0) break;
      const a = rr / dot(r, mv(A, r));
      x = [x[0] + a * r[0], x[1] + a * r[1]];
      k++;
      if (pts.length < 80) pts.push(x);
    }
    const rate = k > 0 ? (normA(x) / e0) ** (1 / k) : 0;
    return { pts, iters: k, rate };
  }, [A, x0]); // eslint-disable-line react-hooks/exhaustive-deps

  // gradiente conjugado: dos pasos
  const cg = useMemo(() => {
    const r0: Vec2 = [-mv(A, x0)[0], -mv(A, x0)[1]];
    const p0 = r0;
    const a0 = dot(r0, r0) / dot(p0, mv(A, p0));
    const x1: Vec2 = [x0[0] + a0 * p0[0], x0[1] + a0 * p0[1]];
    const Ap0 = mv(A, p0);
    const r1: Vec2 = [r0[0] - a0 * Ap0[0], r0[1] - a0 * Ap0[1]];
    const b0 = dot(r1, r1) / dot(r0, r0);
    const p1: Vec2 = [r1[0] + b0 * p0[0], r1[1] + b0 * p0[1]];
    // si r₁ = 0 (κ = 1 o x₀ sobre un eje de la elipse), CG ya ha terminado en un paso
    const done = dot(r1, r1) <= 1e-24 * dot(r0, r0);
    const a1 = done ? 0 : dot(r1, r1) / dot(p1, mv(A, p1));
    const x2: Vec2 = done ? x1 : [x1[0] + a1 * p1[0], x1[1] + a1 * p1[1]];
    const conj = done ? 0 : dot(p0, mv(A, p1)) / (normA(p0) * normA(p1) || 1);
    return { x1, x2, p0, p1, conj, e1: normA(x1) / normA(x0), e2: normA(x2) / normA(x0) };
  }, [A, x0]); // eslint-disable-line react-hooks/exhaustive-deps

  // vista: V(τ) = (1 − τ) I + τ c A^{1/2}, con c tal que |V(1) x₀| = |x₀| (la lente no cambia la escala de x₀)
  const c = Math.hypot(...x0) / (normA(x0) || 1);
  const V: M2 = [1 - tau + tau * c * Ahalf[0], tau * c * Ahalf[1], tau * c * Ahalf[2], 1 - tau + tau * c * Ahalf[3]];
  const view = (p: Vec2) => mv(V, p);

  // curvas de nivel φ = φ₀ · 0.4^j que pasan cerca de los iterados
  const phi0 = 0.5 * dot(x0, mv(A, x0));
  const levels = Array.from({ length: 9 }, (_, j) => phi0 * 0.4 ** j);
  const ellipse = (lev: number) => {
    const rad = Math.sqrt(2 * lev);
    const pts: Vec2[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (2 * Math.PI * i) / 120;
      const a = (rad * Math.cos(t)) / Math.sqrt(l1);
      const b = (rad * Math.sin(t)) / Math.sqrt(l2);
      pts.push(view([a * U1[0] + b * U2[0], a * U1[1] + b * U2[1]]));
    }
    return pts;
  };

  // ángulos en pantalla
  const sdSteps = sd.pts.length >= 3 ? [view(sd.pts[1]).map((v, i) => v - view(sd.pts[0])[i]) as Vec2, view(sd.pts[2]).map((v, i) => v - view(sd.pts[1])[i]) as Vec2] : null;
  const sdAngle = sdSteps ? angleDeg(sdSteps[0], sdSteps[1]) : NaN;
  const cgA = view(cg.x1).map((v, i) => v - view(x0)[i]) as Vec2;
  const cgB = view(cg.x2).map((v, i) => v - view(cg.x1)[i]) as Vec2;
  const cgAngle = angleDeg(cgA, cgB);
  const worst = (kappa - 1) / (kappa + 1);

  const reset = () => {
    setKappa(10);
    setX0(null);
    setDeform(false);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Arrastra $\\vb{x}_0$ y sube $\\kappa$. Después pulsa «Ver con la métrica de A»: las elipses se vuelven círculos.", "Drag $\\vb{x}_0$ and raise $\\kappa$. Then press “View with A metric”: ellipses become circles.")}
      controls={
        <>
          <Slider label="$\kappa(\mat{A})$" value={kappa} min={1} max={60} step={0.5} onChange={setKappa} format={(v) => num(v, 1)} />
          <Button variant="primary" onClick={() => setDeform((d) => !d)}>
            {deform ? tr("Volver al plano original", "Return to original plane") : tr("Ver con la métrica de A", "View with A metric")}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Descenso: iteraciones hasta $10^{-6}$", "Steepest descent: iterations to $10^{-6}$")} value={sd.iters >= 20000 ? '> 20000' : String(sd.iters)} color={ROLE.v} />
          <Readout label={tr("Descenso: factor medio por paso", "Steepest descent: average factor per step")} value={num(sd.rate, 3)} color={ROLE.v} />
          <Readout label={tr("Cota $(\\kappa - 1)/(\\kappa + 1)$", "Bound $(\\kappa - 1)/(\\kappa + 1)$")} value={num(worst, 3)} />
          <Readout label="CG: $\norm{\vb{e}_1}_A / \norm{\vb{e}_0}_A$, $\norm{\vb{e}_2}_A / \norm{\vb{e}_0}_A$" value={`${num(cg.e1, 3)}, ${cg.e2 < 1e-12 ? '0' : cg.e2.toExponential(1)}`} color={ROLE.u} />
          <Readout label={tr("$\\vb{p}_0\\T\\mat{A}\\vb{p}_1$ (normalizado)", "$\\vb{p}_0\\T\\mat{A}\\vb{p}_1$ (normalized)")} value={num(Math.abs(cg.conj) < 5e-13 ? 0 : cg.conj, 3)} />
          <Readout label={tr("Ángulo en pantalla entre los pasos de CG", "On-screen angle between CG steps")} value={Math.hypot(...cgB) < 1e-9 ? tr("un solo paso", "one step") : `${num(cgAngle, 1)}°`} color={ROLE.u} emphasis={tau > 0.99} />
          <Readout label={tr("Ángulo en pantalla entre los dos primeros pasos del descenso", "On-screen angle between first two descent steps")} value={Number.isFinite(sdAngle) ? `${num(sdAngle, 1)}°` : tr("no hay", "none")} color={ROLE.v} emphasis={tau < 0.01} />
          {kappa === 1 && (
            <Callout tone="info">
              <RichText text={tr("Con $\\kappa = 1$ las curvas de nivel son círculos: el gradiente apunta a la solución y los dos métodos llegan en un paso.", "With $\\kappa = 1$ contours are circles: the gradient points to the solution and both methods reach it in one step.")} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-3.2, 3.2]} y={[-2.1, 2.1]} height={narrow ? 300 : 400} grid={false} axes={false} ticks={false} ariaLabel={tr("Curvas de nivel de la forma cuadrática con los caminos del descenso más pronunciado y del gradiente conjugado", "Quadratic contours with steepest-descent and conjugate-gradient paths")}>
        {levels.map((lev, j) => (
          <Curve key={j} points={ellipse(lev)} color="var(--ink-3)" width={1} opacity={0.55 - j * 0.04} closed />
        ))}
        <Curve points={sd.pts.map(view)} color={ROLE.v} width={1.75} />
        {sd.pts.slice(1, 40).map((p, i) => (
          <PointMark key={i} at={view(p)} color={ROLE.v} r={2.5} />
        ))}
        <Arrow from={view(x0)} to={view(cg.x1)} color={ROLE.u} width={2.75} />
        <Arrow from={view(cg.x1)} to={view(cg.x2)} color={ROLE.u} width={2.75} />
        <PointMark at={[0, 0]} color="var(--ink-2)" r={4} hollow label="\vb{x}^*" labelOffset={[8, 6]} />
        {tau < 0.01 ? (
          <Draggable
            value={x0}
            onChange={(p) => {
              const r = Math.hypot(...p);
              setX0(r < 0.4 ? [(p[0] / (r || 1)) * 0.4, (p[1] / (r || 1)) * 0.4] : [Math.max(-3.05, Math.min(3.05, p[0])), Math.max(-1.95, Math.min(1.95, p[1]))]);
            }}
            color={ROLE.u}
            r={7}
            label="\vb{x}_0"
            labelOffset={[10, -12]}
            name={tr("punto inicial x0", "initial point x0")}
          />
        ) : (
          <PointMark at={view(x0)} color={ROLE.u} r={6} label="\vb{x}_0" labelOffset={[10, -12]} />
        )}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: tr("descenso más pronunciado", "steepest descent"), color: ROLE.v, kind: 'line' },
            { label: tr("gradiente conjugado (2 pasos)", "conjugate gradient (2 steps)"), color: ROLE.u, kind: 'arrow' },
            { label: tr('curvas de nivel de $\\phi$', 'contours of $\\phi$'), color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
