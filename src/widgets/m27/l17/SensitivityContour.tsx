import { useId, useState, type PointerEvent } from 'react';
import { Legend, Readout, Slider, Widget, fmt, r2, useWidth } from '@/widgets/kit';

// OLS de re78 ~ trt + age + educ + black + hisp + marr + nodeg + re74 + re75.
// La celda de la lección reproduce estos valores a partir de NSW-PSID.
export const NSW = {
  n: 2675,
  beta: 751.9464318958004,
  se: 915.2572261040328,
  df: 2665,
  ageD: 0.008415738616704097,
  ageY: 0.006012237086582459,
};

/** Ajuste hacia cero; los R² por sí solos no fijan la dirección del sesgo. */
export function adjustedEffect(x: number, y: number) {
  const bias = NSW.se * Math.sqrt(NSW.df * x * y / (1 - x));
  return { bias, estimate: NSW.beta - Math.sign(NSW.beta) * bias };
}

/** Vértice de la cota formal con kD = kY = k y Z residualizado en X. */
export function ageBenchmark(k: number) {
  const p = NSW.ageD, q = NSW.ageY;
  const x = k * p / (1 - p);
  const c2 = k * p * p / ((1 - k * p) * (1 - p));
  if (!(x < 1 && c2 < 1)) throw new Error('Múltiplo incompatible con la cota de tratamiento.');
  const y = Math.min(1, ((Math.sqrt(k) + Math.sqrt(c2)) ** 2 / (1 - c2)) * q / (1 - q));
  return { x, y };
}

export function pointRobustness() {
  const f2 = (NSW.beta / NSW.se) ** 2 / NSW.df;
  return 2 * f2 / (Math.sqrt(f2 * f2 + 4 * f2) + f2);
}

const LIMIT = .06;
const LEVELS = [
  { value: 500, color: 'var(--viz-1)', label: '500 $' },
  { value: 250, color: 'var(--viz-3)', label: '250 $' },
  { value: 0, color: 'var(--viz-8)', label: '0 $' },
  { value: -250, color: 'var(--viz-7)', label: '-250 $' },
];
const BENCHMARKS = [1, 2, 3].map(k => ({ k, ...ageBenchmark(k) }));

export default function SensitivityContour({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [x, setX] = useState(.01);
  const [y, setY] = useState(.01);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const clipId = useId().replaceAll(':', '');
  const left = 55, right = 18, top = 18, height = 340, bottom = 51;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const sx = (v: number) => left + plotWidth * v / LIMIT;
  const sy = (v: number) => top + plotHeight * (1 - v / LIMIT);
  const value = adjustedEffect(x, y);
  const rv = pointRobustness();
  const plotY = (effect: number, r2d: number) => ((NSW.beta - effect) / NSW.se) ** 2 * (1 - r2d) / (NSW.df * r2d);
  const contour = (effect: number) => Array.from({ length: 300 }, (_, i) => {
    const r2d = .00005 + i / 299 * (LIMIT - .00005);
    return (i ? 'L' : 'M') + r2(sx(r2d)) + ' ' + r2(sy(plotY(effect, r2d)));
  }).join(' ');
  const selectPosition = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) * width / rect.width;
    const py = (e.clientY - rect.top) * height / rect.height;
    const clamp = (v: number) => Math.max(0, Math.min(LIMIT, Math.round(v * 1000) / 1000));
    setX(clamp((px - left) / plotWidth * LIMIT));
    setY(clamp((1 - (py - top) / plotHeight) * LIMIT));
  };
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  return <Widget locale={locale} layout="bottom" ariaLabel={en ? "Omitted-variable sensitivity contours" : "Contornos de sensibilidad de variables omitidas"}
    hint={en ? "Drag the point or use the controls to compare the adjusted effect with the zero line." : "Arrastra el punto o usa los controles para comparar el efecto ajustado con la línea de cero."}
    onReset={() => { setX(.01); setY(.01); }}
    controls={<><Slider label={en ? "R² with treatment, given X" : "R² con el tratamiento, dado X"} min={0} max={LIMIT} step={.001} value={x} onChange={setX} format={v => fmt(v * 100, 1) + ' %'} />
      <Slider label={en ? "R² with outcome, given treatment and X" : "R² con el resultado, dados tratamiento y X"} min={0} max={LIMIT} step={.001} value={y} onChange={setY} format={v => fmt(v * 100, 1) + ' %'} /></>}
    readouts={<><Readout label={en ? "Initial OLS coefficient" : "Coeficiente OLS inicial"} value={fmt(NSW.beta, 2) + ' $'} />
      <Readout label={en ? "Maximum bias in this direction" : "Sesgo máximo en esta dirección"} value={fmt(value.bias, 2) + ' $'} />
      <Readout label={en ? "Adjusted coefficient" : "Coeficiente ajustado"} value={fmt(value.estimate, 2) + ' $'} emphasis />
      <Readout label={en ? "RV to bring point estimate to zero" : "RV para llevar el punto a cero"} value={fmt(rv * 100, 2) + ' %'} />
      <Readout label={en ? "RV to lose significance at 5%" : "RV para perder significación al 5 %"} value="0 %" /></>}>
    <p style={paragraph}>{en ? "Each curve collects combinations producing the same coefficient if bias acts to reduce it. The movable point is a hypothetical confounder; numbered circles are vertices of formal bounds relative to age." : "Cada curva reúne combinaciones que producen el mismo coeficiente, si el sesgo actúa para reducirlo. El punto móvil es un confusor hipotético; los círculos numerados son vértices de cotas formales respecto a la edad."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height={height} viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={en ? "Adjusted coefficient contours by two partial R² values; use sliders to move the point" : "Contornos de coeficiente ajustado según dos R² parciales; usa los deslizadores para mover el punto"}
        style={{ touchAction: 'none', cursor: 'crosshair' }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); selectPosition(e); }}
        onPointerMove={e => { if (e.buttons) selectPosition(e); }}>
        <defs><clipPath id={clipId}><rect x={left} y={top} width={r2(plotWidth)} height={plotHeight} /></clipPath></defs>
        {[0, .015, .03, .045, .06].map(v => <g key={v}>
          <line x1={r2(sx(v))} x2={r2(sx(v))} y1={top} y2={height-bottom} stroke="var(--line)" />
          <line x1={left} x2={width-right} y1={r2(sy(v))} y2={r2(sy(v))} stroke="var(--line)" />
          <text x={r2(sx(v))} y={height-bottom+16} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{fmt(v*100, 1)}</text>
          <text x={left-7} y={r2(sy(v)+4)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{fmt(v*100, 1)}</text>
        </g>)}
        <g clipPath={'url(#'+clipId+')'}>
          <line x1={r2(sx(0))} y1={r2(sy(0))} x2={r2(sx(LIMIT))} y2={r2(sy(LIMIT))} stroke="var(--ink-2)" strokeDasharray="3 4" opacity=".6" />
          {LEVELS.map(l => <path key={l.value} d={contour(l.value)} fill="none" stroke={l.color} strokeWidth={l.value === 0 ? 2.7 : 1.8} />)}
          {BENCHMARKS.map(p => <g key={p.k}>
            <circle cx={r2(sx(p.x))} cy={r2(sy(p.y))} r="4" fill="var(--ink)" stroke="var(--surface)" strokeWidth="1" />
            <text x={r2(sx(p.x)+(p.k === 1 ? -5 : 5))} y={r2(sy(p.y)+(p.k === 1 ? 12 : -6))} textAnchor={p.k === 1 ? 'end' : 'start'} fontSize="10" fontWeight="bold" fill="var(--ink)">{p.k}×</text>
          </g>)}
          <rect x={r2(sx(rv)-4)} y={r2(sy(rv)-4)} width="8" height="8" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.6" />
          <text x={r2(sx(rv)-6)} y={r2(sy(rv)-7)} textAnchor="end" fontSize="10" fontWeight="bold" fill="var(--ink)">RV</text>
          <line x1={r2(sx(x))} x2={r2(sx(x))} y1={r2(sy(0))} y2={r2(sy(y))} stroke="var(--ink-2)" strokeDasharray="4 3" />
          <line x1={r2(sx(0))} x2={r2(sx(x))} y1={r2(sy(y))} y2={r2(sy(y))} stroke="var(--ink-2)" strokeDasharray="4 3" />
        </g>
        <circle cx={r2(sx(x))} cy={r2(sy(y))} r="6" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.2" />
        <text x={r2(left+plotWidth/2)} y={height-6} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en ? "R² with treatment (%)" : "R² con tratamiento (%)"}</text>
        <text x="13" y={r2(top+plotHeight/2)} textAnchor="middle" fontSize="11" fill="var(--ink-2)" transform={'rotate(-90 13 '+r2(top+plotHeight/2)+')'}>{en ? "R² with outcome (%)" : "R² con resultado (%)"}</text>
      </svg>
    </div>
    <Legend items={[...LEVELS.map(l => ({ label: l.label, color: l.color })), { label: (en ? 'Equal-strength diagonal' : 'Diagonal de fuerzas iguales'), color: 'var(--ink-2)', kind: 'dash' }]} />
    <p style={paragraph}>{en ? <>NSW-PSID data: OLS of 1978 earnings on treatment, age, education, demographic indicators and 1974 and 1975 earnings. The lesson cell reproduces {NSW.n} observations, coefficient {fmt(NSW.beta, 2)} $, classical standard error {fmt(NSW.se, 2)} $ and {NSW.df} degrees of freedom. The initial classical interval already includes zero: significance RV is zero. Point RV is where the diagonal crosses the zero contour, not proof of causality.</> : <>Datos NSW-PSID: OLS de ingresos de 1978 sobre tratamiento, edad, educación, indicadores demográficos e ingresos de 1974 y 1975. La celda reproduce {NSW.n} observaciones, coeficiente {fmt(NSW.beta, 2)} $, error estándar clásico {fmt(NSW.se, 2)} $ y {NSW.df} grados de libertad. El intervalo clásico inicial ya incluye cero: el RV de significación es cero. El RV de punto es el cruce de la diagonal con el contorno de cero, no una prueba de causalidad.</>}</p>
    <p style={paragraph}>{en ? "The 1×, 2× and 3× vertices apply the formal bound of" : "Los vértices 1×, 2× y 3× aplican la cota formal de"} <a href="https://carloscinelli.com/files/Cinelli%20and%20Hazlett%20-%20Making%20Sense%20of%20Sensitivity.pdf" target="_blank" rel="noreferrer">{en ? "Cinelli and Hazlett" : "Cinelli y Hazlett"}</a>{en ? " using age as a benchmark in both models. The confounder is compared after residualizing on covariates; at those vertices the vertical coordinate is an upper bound, not an observed value. This comparison is an assumption about an unmeasured cause. Partial R² values do not indicate bias direction or guarantee the absence of other omitted causes. This is OLS sensitivity, not the prior lesson’s IPW." : " usando edad como referencia en ambos modelos. El confusor se compara tras residualizarlo respecto de las covariables; en esos vértices la coordenada vertical es una cota superior, no un valor observado. Esa comparación es una hipótesis sobre una causa no medida. Los R² parciales no indican el signo del sesgo ni garantizan ausencia de otras causas omitidas. Esta es sensibilidad de OLS, no del IPW de la lección anterior."}</p>
  </Widget>;
}
