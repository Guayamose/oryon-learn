import { useMemo, useState } from 'react';
import { Widget, Plot, Parametric, Polygon, Curve, InfiniteLine, PointMark, Draggable, Segment, Label, Slider, Readout, Legend, Callout, RichText, useNarrow, num, pct, ROLE, type Vec2 } from '@/widgets/kit';

/*
  Interactivo 1 de m11-l04: contornos de la pérdida y bola L2.
  Pregunta: ¿dónde cae la solución de mínimos cuadrados restringida a ‖β‖ ≤ t, y qué componente se encoge más?
  Modelo explícito: dos variables estandarizadas con correlación ρ, de modo que XᵀX/n = R = [[1, ρ], [ρ, 1]] y
  Xᵀy/n = R β_MCO. La pérdida por observación es ECM(β) = cte + (β − β_MCO)ᵀ R (β − β_MCO), cuyas curvas de nivel son
  elipses con ejes en los autovectores de R (autovalores 1 ± |ρ|). La solución restringida es la de ridge
  β(λ) = (R + λI)⁻¹ R β_MCO con el λ (por observación) que da ‖β(λ)‖ = t, que se busca por bisección.
*/

const INIT_B: Vec2 = [2.2, 0.3];
const INIT_RHO = 0.8;
const INIT_S = 0.5;

function eigR(rho: number) {
  const sg = rho >= 0 ? 1 : -1;
  const a = Math.SQRT1_2;
  const big = 1 + Math.abs(rho);
  const small = 1 - Math.abs(rho);
  // v1: dirección de mayor varianza (bien determinada); v2: la de menor varianza (mal determinada)
  return { e1: big, e2: small, v1: [a, sg * a] as Vec2, v2: [a, -sg * a] as Vec2 };
}

export default function RidgeConstraintBall({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [b, setB] = useState<Vec2>(INIT_B);
  const [rho, setRho] = useState(INIT_RHO);
  const [s, setS] = useState(INIT_S);
  const narrow = useNarrow();

  const E = useMemo(() => eigR(rho), [rho]);
  // coordenadas de β_MCO en la base propia
  const a1 = b[0] * E.v1[0] + b[1] * E.v1[1];
  const a2 = b[0] * E.v2[0] + b[1] * E.v2[1];
  const ridge = (lam: number): Vec2 => {
    const c1 = (E.e1 / (E.e1 + lam)) * a1;
    const c2 = (E.e2 / (E.e2 + lam)) * a2;
    return [c1 * E.v1[0] + c2 * E.v2[0], c1 * E.v1[1] + c2 * E.v2[1]];
  };
  const normB = Math.hypot(b[0], b[1]);
  const t = s * normB;

  const lam = useMemo(() => {
    if (s >= 0.999 || normB < 1e-9) return 0;
    if (s <= 0.001) return Infinity;
    let lo = -8;
    let hi = 8;
    for (let k = 0; k < 80; k++) {
      const mid = (lo + hi) / 2;
      const r = ridge(10 ** mid);
      if (Math.hypot(r[0], r[1]) > t) lo = mid;
      else hi = mid;
    }
    return 10 ** ((lo + hi) / 2);
  }, [b, rho, s]); // eslint-disable-line react-hooks/exhaustive-deps

  const br: Vec2 = lam === Infinity ? [0, 0] : ridge(lam);
  const f1 = lam === Infinity ? 0 : E.e1 / (E.e1 + lam);
  const f2 = lam === Infinity ? 0 : E.e2 / (E.e2 + lam);
  const quad = (p: Vec2) => {
    const d1 = (p[0] - b[0]) * E.v1[0] + (p[1] - b[1]) * E.v1[1];
    const d2 = (p[0] - b[0]) * E.v2[0] + (p[1] - b[1]) * E.v2[1];
    return E.e1 * d1 * d1 + E.e2 * d2 * d2;
  };
  const qStar = quad(br);

  const path = useMemo(() => {
    const pts: Vec2[] = [b];
    for (let k = 0; k <= 240; k++) pts.push(ridge(10 ** (-5 + (10 * k) / 240)));
    pts.push([0, 0]);
    return pts;
  }, [b, rho]); // eslint-disable-line react-hooks/exhaustive-deps

  const ellipse = (q: number) => (th: number): Vec2 => {
    const r = Math.sqrt(q);
    const c = (r * Math.cos(th)) / Math.sqrt(E.e1);
    const d = E.e2 > 1e-9 ? (r * Math.sin(th)) / Math.sqrt(E.e2) : 0;
    return [b[0] + c * E.v1[0] + d * E.v2[0], b[1] + c * E.v1[1] + d * E.v2[1]];
  };
  const baseQ = qStar > 1e-6 ? qStar : 0.15;
  const levels = [0.25, 2.25, 4, 6.25].map((k) => k * baseQ);

  const circle = useMemo(() => Array.from({ length: 121 }, (_, k): Vec2 => [t * Math.cos((2 * Math.PI * k) / 120), t * Math.sin((2 * Math.PI * k) / 120)]), [t]);

  const reset = () => {
    setB(INIT_B);
    setRho(INIT_RHO);
    setS(INIT_S);
  };

  const strong = Math.abs(rho) >= 0.5 && f2 < 0.6 * f1;
  const msg = (() => {
    if (lam === 0) return { tone: 'info' as const, text: en ? 'With $t \\ge \\norm{\\hat{\\vb{\\beta}}_{\\text{MCO}}}$ the constraint is inactive: the solution is ordinary least squares.' : 'Con $t \\ge \\norm{\\hat{\\vb{\\beta}}_{\\text{MCO}}}$ la restricción no actúa: la solución es la de mínimos cuadrados.' };
    if (strong)
      return {
        tone: 'good' as const,
        text: en ? `The poorly determined component (aqua) retains ${Math.round(100 * f2)} % and the well-determined one (orange), ${Math.round(100 * f1)} %: ridge shrinks most where the data are least informative.` : `La componente mal determinada (aguamarina) conserva el ${Math.round(100 * f2)} % y la bien determinada (naranja), el ${Math.round(100 * f1)} %: ridge encoge sobre todo donde los datos informan poco.`,
      };
    if (Math.abs(rho) < 0.15) return { tone: 'info' as const, text: en ? 'Without correlation the ellipses are nearly circles and ridge shrinks both components almost equally: the path is nearly straight toward the origin.' : 'Sin correlación las elipses son casi círculos y ridge encoge las dos componentes casi por igual: el camino es casi una recta hacia el origen.' };
    return null;
  })();

  const R = 3.3;
  return (
    <Widget
      onReset={reset}
      hint={en ? "Reduce radius $t$ and watch the tangency point slide toward the origin. Increase correlation and drag $\\hat{\\vb{\\beta}}_{\\text{MCO}}$." : "Reduce el radio $t$ y mira cómo el punto de tangencia se desliza hacia el origen. Sube la correlación y arrastra $\\hat{\\vb{\\beta}}_{\\text{MCO}}$."}
      controls={
        <>
          <Slider label={en ? "Radius $t$" : "Radio $t$"} value={s} min={0} max={1} step={0.01} onChange={setS} format={(v) => `${num(v * normB, 2)} (${Math.round(100 * v)} % ${en ? 'of OLS' : 'de MCO'})`} />
          <Slider label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={rho} min={-0.95} max={0.95} step={0.05} onChange={setRho} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\lambda$ yielding that radius (per observation)" : "$\\lambda$ que da ese radio (por observación)"} value={lam === Infinity ? '∞' : lam === 0 ? '0' : num(lam, 3)} emphasis />
          <Readout label="$\hat{\vb{\beta}}_\lambda$" value={`(${num(br[0], 2)}, ${num(br[1], 2)})`} color={ROLE.w} />
          <Readout label={en ? "Factor in the well-determined direction" : "Factor en la dirección bien determinada"} value={pct(f1, 0)} color={ROLE.e1} />
          <Readout label={en ? "Factor in the poorly determined direction" : "Factor en la dirección mal determinada"} value={pct(f2, 0)} color={ROLE.e2} />
          <Readout label={en ? "Increase in training MSE" : "Aumento del ECM de entrenamiento"} value={num(qStar, 3)} />
          <Readout label={en ? "Eigenvalues of $\\mat{R}$" : "Autovalores de $\\mat{R}$"} value={`${num(E.e1, 2)} ${en ? 'and' : 'y'} ${num(E.e2, 2)}`} />
          {msg && (
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-1.3, R]} y={[-1.5, 2.6]} height={narrow ? 330 : 430} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Loss contours in the (β1, β2) plane and radius-t disk" : "Elipses de nivel de la pérdida en el plano (β1, β2) y disco de radio t"}>
        <InfiniteLine point={b} direction={E.v1} color={ROLE.e1} width={1.25} dashed opacity={0.55} />
        <InfiniteLine point={b} direction={E.v2} color={ROLE.e2} width={1.25} dashed opacity={0.55} />
        {lam !== 0 && <Polygon points={circle} fill="var(--viz-1)" fillOpacity={0.1} stroke="var(--viz-1)" width={1.5} />}
        {levels.map((q, i) => (
          <Parametric key={i} f={ellipse(q)} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} opacity={0.6} />
        ))}
        {qStar > 1e-6 && <Parametric f={ellipse(qStar)} t={[0, 2 * Math.PI]} color={ROLE.w} width={2} />}
        <Curve points={path} color="var(--ink-2)" width={1.5} dashed opacity={0.8} />
        {lam !== 0 && <Segment from={[0, 0]} to={br} color="var(--viz-1)" width={1.25} opacity={0.6} />}
        <PointMark at={br} color={ROLE.w} r={6} />
        <Label at={br} tex="\hat{\vb{\beta}}_\lambda" offset={br[0] > 0.6 ? [-30, 4] : [10, 4]} color={ROLE.w} />
        <Draggable
          value={b}
          onChange={(p) => setB([Math.max(-1.1, Math.min(3.1, p[0])), Math.max(-1.3, Math.min(2.4, p[1]))])}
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
            { label: en ? 'loss contour tangent to the disk' : 'elipse de nivel que toca el disco', color: ROLE.w, kind: 'line' },
            { label: en ? 'disk $\\norm{\\vb{\\beta}} \\le t$' : 'disco $\\norm{\\vb{\\beta}} \\le t$', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'ridge path as $\\lambda$ varies' : 'camino de ridge al variar $\\lambda$', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'well-determined axis (eigenvalue $1 + \\abs{\\rho}$)' : 'eje bien determinado (autovalor $1 + \\abs{\\rho}$)', color: ROLE.e1, kind: 'dash' },
            { label: en ? 'poorly determined axis (eigenvalue $1 - \\abs{\\rho}$)' : 'eje mal determinado (autovalor $1 - \\abs{\\rho}$)', color: ROLE.e2, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
