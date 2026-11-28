import { useMemo, useState } from 'react';
import { Widget, Plot, Parametric, Polygon, PointMark, Draggable, Segment, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow, num, pct, ROLE, type Vec2 } from '@/widgets/kit';
import { constrained2, ballRadius } from './lib';
import { PlotText } from './ui';

/*
  Interactivo 1 de m11-l05: por qué L1 produce ceros.
  Pregunta: ¿para qué posiciones de la solución de mínimos cuadrados cae la solución restringida sobre un eje?
  Modelo explícito: dos variables estandarizadas con correlación ρ, XᵀX/n = R = [[1, ρ], [ρ, 1]], de modo que
  (1/2n)‖y − Xβ‖² = cte + ½(β − b)ᵀR(β − b) con b = β̂_MCO. Se minimiza sujeto a P_α(β) ≤ P_α((t, 0)) con
  P_α(β) = α‖β‖₁ + (1−α)/2 ‖β‖² (α = 1 lasso, α = 0 ridge). La solución es el vértice v = (t, 0) exactamente cuando
  R(b − v) está en el cono normal de la bola en v, generado por (α + (1−α)t, ±α): de ahí las cuñas sombreadas, que
  se dibujan con sus fórmulas exactas. La solución para cada b se calcula con la forma penalizada (enumeración exacta
  del conjunto activo) y bisección en λ.
*/

type Mode = 'l1' | 'en' | 'l2';
const INIT_B: Vec2 = [2.2, 0.8];
const INIT_RHO = 0.5;
const INIT_T = 1;
const INIT_ALPHA = 0.5;
const VIEW = { x: [-3, 3.2] as [number, number], y: [-2.6, 2.6] as [number, number] };

export default function L1DiamondTangency({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [b, setB] = useState<Vec2>(INIT_B);
  const [rho, setRho] = useState(INIT_RHO);
  const [t, setT] = useState(INIT_T);
  const [mode, setMode] = useState<Mode>('l1');
  const [aEn, setAEn] = useState(INIT_ALPHA);
  const narrow = useNarrow();
  const alpha = mode === 'l1' ? 1 : mode === 'l2' ? 0 : aEn;

  const sol = useMemo(() => constrained2(rho, b, t, alpha), [rho, b, t, alpha]);
  const beta = sol.beta;
  const active = sol.lam > 0;
  const zero1 = active && Math.abs(beta[0]) < 1e-7;
  const zero2 = active && Math.abs(beta[1]) < 1e-7;

  // R⁻¹ y cuñas: v + R⁻¹·cono{(κ, ±α)} (y sus simétricas en los otros vértices)
  const det = 1 - rho * rho;
  const Rinv = (v: Vec2): Vec2 => [(v[0] - rho * v[1]) / det, (-rho * v[0] + v[1]) / det];
  const kappa = alpha + (1 - alpha) * t;
  const wedges = useMemo(() => {
    const out: { pts: Vec2[]; axis: 1 | 2 }[] = [];
    const far = 60;
    const mk = (v: Vec2, n1: Vec2, n2: Vec2, axis: 1 | 2) => {
      const d1 = Rinv(n1);
      const d2 = Rinv(n2);
      const s1 = far / Math.hypot(...d1);
      const s2 = far / Math.hypot(...d2);
      out.push({ pts: [v, [v[0] + s1 * d1[0], v[1] + s1 * d1[1]], [v[0] + s2 * d2[0], v[1] + s2 * d2[1]]], axis });
    };
    for (const sg of [1, -1]) {
      mk([sg * t, 0], [sg * kappa, alpha], [sg * kappa, -alpha], 1);
      mk([0, sg * t], [alpha, sg * kappa], [-alpha, sg * kappa], 2);
    }
    return out;
  }, [rho, t, alpha]); // eslint-disable-line react-hooks/exhaustive-deps

  // fracción del recuadro (fuera de la bola) en la que la solución tiene un cero: R(p − v) en el cono normal
  const sparseFrac = useMemo(() => {
    const N = 90;
    let inside = 0;
    let tot = 0;
    const lvl = alpha * t + ((1 - alpha) / 2) * t * t;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const x = VIEW.x[0] + ((VIEW.x[1] - VIEW.x[0]) * (i + 0.5)) / N;
        const y = VIEW.y[0] + ((VIEW.y[1] - VIEW.y[0]) * (j + 0.5)) / N;
        if (alpha * (Math.abs(x) + Math.abs(y)) + ((1 - alpha) / 2) * (x * x + y * y) <= lvl) continue;
        tot++;
        let hit = false;
        for (const sg of [1, -1]) {
          // vértice (sg t, 0): w = R(p − v); dentro si sg·w₀ ≥ 0 y |w₁| ≤ (α/κ)·sg·w₀
          const px = x - sg * t;
          const w0 = px + rho * y;
          const w1 = rho * px + y;
          if (sg * w0 >= 0 && Math.abs(w1) <= (alpha / kappa) * sg * w0) hit = true;
          const qy = y - sg * t;
          const u0 = x + rho * qy;
          const u1 = rho * x + qy;
          if (sg * u1 >= 0 && Math.abs(u0) <= (alpha / kappa) * sg * u1) hit = true;
        }
        if (hit) inside++;
      }
    return tot ? inside / tot : 0;
  }, [rho, t, alpha]);

  const ball = useMemo(() => Array.from({ length: 241 }, (_, k): Vec2 => {
    const th = (2 * Math.PI * k) / 240;
    const r = ballRadius(th, t, alpha);
    return [r * Math.cos(th), r * Math.sin(th)];
  }), [t, alpha]);

  // elipses de nivel de ½(β − b)ᵀR(β − b): ejes en (1, 1)/√2 y (1, −1)/√2 con autovalores 1 + ρ y 1 − ρ
  const quad = (p: Vec2) => {
    const d0 = p[0] - b[0];
    const d1 = p[1] - b[1];
    return d0 * d0 + 2 * rho * d0 * d1 + d1 * d1;
  };
  const qStar = quad(beta);
  const ellipse = (q: number) => (th: number): Vec2 => {
    const a = Math.SQRT1_2;
    const c = (Math.sqrt(q) * Math.cos(th)) / Math.sqrt(1 + rho);
    const d = (Math.sqrt(q) * Math.sin(th)) / Math.sqrt(1 - rho);
    return [b[0] + a * (c + d), b[1] + a * (c - d)];
  };
  const baseQ = qStar > 1e-6 ? qStar : 0.2;
  const levels = [0.2, 2.2, 4.5].map((k) => k * baseQ);

  // semiángulo de la cuña del vértice (t, 0), medido en el plano de β
  const wedgeAngle = (() => {
    if (alpha === 0) return 0;
    const d1 = Rinv([kappa, alpha]);
    const d2 = Rinv([kappa, -alpha]);
    const c = (d1[0] * d2[0] + d1[1] * d2[1]) / (Math.hypot(...d1) * Math.hypot(...d2));
    return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
  })();

  const reset = () => {
    setB(INIT_B);
    setRho(INIT_RHO);
    setT(INIT_T);
    setMode('l1');
    setAEn(INIT_ALPHA);
  };

  const msg = (() => {
    if (!active) return { tone: 'info' as const, text: en ? 'The least-squares solution is already inside the ball: the constraint is inactive. Reduce $t$ or drag $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ outward.' : 'La solución de mínimos cuadrados ya está dentro de la bola: la restricción no actúa. Reduce $t$ o arrastra $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ hacia fuera.' };
    if (zero1 || zero2)
      return {
        tone: 'good' as const,
        text: en ? `The ellipse touches the ball at a corner: $\\hat\\beta_${zero1 ? 1 : 2} = 0$ exactly, even though $\\hat\\beta_{\\text{MCO},${zero1 ? 1 : 2}} = ${num(zero1 ? b[0] : b[1], 2)}$. Any $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ inside the shaded wedge yields the same corner.` : `La elipse toca la bola en una esquina: $\\hat\\beta_${zero1 ? 1 : 2} = 0$ exactamente, aunque $\\hat\\beta_{\\text{MCO},${zero1 ? 1 : 2}} = ${num(zero1 ? b[0] : b[1], 2)}$. Cualquier $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ dentro de la cuña sombreada da el mismo vértice.`,
      };
    if (mode === 'l2') return { tone: 'warn' as const, text: en ? 'The L2 ball has no corners: tangency falls on an axis only if $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ lies on one of the dashed lines, a zero-area set.' : 'La bola L2 no tiene esquinas: la tangencia cae en un eje solo si $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ está sobre una de las rectas discontinuas, un conjunto de área cero.' };
    return { tone: 'info' as const, text: en ? 'Tangency lies on a side: both coefficients are nonzero. Drag $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ into a wedge.' : 'La tangencia está en un lado: los dos coeficientes son distintos de cero. Arrastra $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ a una cuña.' };
  })();

  const far = 60;
  const l2rays: Vec2[][] =
    alpha === 0
      ? [
          [[t, 0], [t + far, -rho * far]],
          [[-t, 0], [-t - far, rho * far]],
          [[0, t], [-rho * far, t + far]],
          [[0, -t], [rho * far, -t - far]],
        ]
      : [];

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ across the plane and change the ball. Inside a shaded wedge the constrained solution has an exactly zero coefficient." : "Arrastra $\\hat{\\vb{\\beta}}_{\\text{MCO}}$ por el plano y cambia de bola. Dentro de una cuña sombreada la solución restringida tiene un coeficiente exactamente nulo."}
      controls={
        <>
          <Segmented
            label={en ? "Penalty" : "Penalización"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'l1', label: 'L1 (lasso)' },
              { value: 'en', label: 'Elastic net' },
              { value: 'l2', label: 'L2 (ridge)' },
            ]}
          />
          {mode === 'en' && <Slider label={en ? "Mixture $\\alpha$" : "Mezcla $\\alpha$"} value={aEn} min={0.05} max={0.95} step={0.05} onChange={setAEn} format={(v) => num(v, 2)} />}
          <Slider label={en ? "Ball size $t$ (axis intercept)" : "Tamaño de la bola $t$ (corte con los ejes)"} value={t} min={0.3} max={2.4} step={0.05} onChange={setT} format={(v) => num(v, 2)} />
          <Slider label={en ? "Correlation $\\rho$ between variables" : "Correlación $\\rho$ entre las variables"} value={rho} min={-0.9} max={0.9} step={0.05} onChange={setRho} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Constrained $\\hat{\\vb{\\beta}}$" : "$\\hat{\\vb{\\beta}}$ restringida"} value={`(${num(beta[0], 3)}, ${num(beta[1], 3)})`} color={ROLE.w} emphasis={zero1 || zero2} />
          <Readout label="$\hat{\vb{\beta}}_{\text{MCO}}$" value={`(${num(b[0], 2)}, ${num(b[1], 2)})`} color={ROLE.u} />
          <Readout label={en ? "Equivalent $\\lambda$ (penalized form)" : "$\\lambda$ equivalente (forma penalizada)"} value={active ? num(sol.lam, 3) : '0'} />
          <Readout label={en ? "Angle of each wedge" : "Abertura de cada cuña"} value={`${num(wedgeAngle, 1)}°`} />
          <Readout label={en ? "Fraction of the box (outside the ball) with a zero" : "Fracción del recuadro (fuera de la bola) con un cero"} value={pct(sparseFrac, 1)} emphasis />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <Plot x={VIEW.x} y={VIEW.y} height={narrow ? 330 : 440} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Coefficient plane with penalty ball, loss ellipses and regions where the solution has a zero" : "Plano de coeficientes con la bola de la penalización, las elipses de la pérdida y las regiones donde la solución tiene un cero"}>
        {wedges.map((w, i) => (
          <Polygon key={i} points={w.pts} fill={w.axis === 1 ? ROLE.e1 : ROLE.e2} fillOpacity={0.16} />
        ))}
        {l2rays.map((s, i) => (
          <Segment key={`r${i}`} from={s[0]} to={s[1]} color={i < 2 ? ROLE.e1 : ROLE.e2} width={1.5} dashed opacity={0.8} />
        ))}
        <Polygon points={ball} fill="var(--viz-7)" fillOpacity={0.14} stroke="var(--viz-7)" width={1.75} />
        {levels.map((q, i) => (
          <Parametric key={i} f={ellipse(q)} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} opacity={0.6} />
        ))}
        {active && <Parametric f={ellipse(qStar)} t={[0, 2 * Math.PI]} color={ROLE.w} width={2} />}
        <PointMark at={beta} color={ROLE.w} r={6} />
        <PlotText at={beta} offset={beta[1] >= 0 ? [0, -16] : [0, 16]}>
          β̂
        </PlotText>
        <Draggable
          value={b}
          onChange={(p) => setB([Math.max(-2.8, Math.min(3, p[0])), Math.max(-2.4, Math.min(2.4, p[1]))])}
          color={ROLE.u}
          r={7}
          label="\hat{\vb{\beta}}_{\text{MCO}}"
          labelOffset={[10, -22]}
          name={en ? "least-squares solution" : "solución de mínimos cuadrados"}
        />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'penalty ball' : 'bola de la penalización', color: 'var(--viz-7)', kind: 'area' },
            { label: en ? 'loss ellipse touching the ball' : 'elipse de la pérdida que toca la bola', color: ROLE.w, kind: 'line' },
            { label: en ? 'region with $\\hat\\beta_2 = 0$' : 'región con $\\hat\\beta_2 = 0$', color: ROLE.e1, kind: 'area' },
            { label: en ? 'region with $\\hat\\beta_1 = 0$' : 'región con $\\hat\\beta_1 = 0$', color: ROLE.e2, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
