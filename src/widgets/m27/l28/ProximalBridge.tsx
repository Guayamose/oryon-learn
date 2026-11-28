import { useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2 } from '@/widgets/kit';
import { proximalPopulation } from './ProximalModel';

const textStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };

export default function ProximalBridge({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [a, setA] = useState(1);
  const [b, setB] = useState(1);
  const m = proximalPopulation(a, b);
  const x = (v: number) => 42 + 149 * v;
  const y = (v: number) => 169 - (v - 1.1) * 200;
  const curve = Array.from({ length: 81 }, (_, i) => {
    const v = i / 40;
    return `${r2(x(v))},${r2(y(proximalPopulation(v, b).adjustedBoth))}`;
  }).join(' ');
  const reset = () => { setA(1); setB(1); };

  return <Widget layout="bottom" onReset={reset}
    hint={english ? "Move a and b to see how direct adjustment changes and what happens when the bridge loses rank." : "Mueve a y b: observa cómo cambia el ajuste directo y qué ocurre cuando el puente pierde rango."}
    controls={<div style={{ display: 'grid', gridColumn: '1 / -1', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.8rem 1rem' }}>
      <Slider label={english ? "Z signal: a" : "Señal de Z: a"} value={a} min={0} max={2} step={0.05} onChange={setA} format={v => num(v, 2)} />
      <Slider label={english ? "W signal: b" : "Señal de W: b"} value={b} min={0} max={2} step={0.05} onChange={setB} format={v => num(v, 2)} />
    </div>}
    readouts={<>
      <Readout label={english ? "Causal effect" : "Efecto causal"} value={num(m.truth, 3)} />
      <Readout label="OLS: A y W" value={num(m.adjustedW, 3)} />
      <Readout label="OLS: A, W y Z" value={num(m.adjustedBoth, 3)} />
      <Readout label={english ? "Proximal bridge" : "Puente proximal"} value={m.proximal === null ? (english ? 'Not identified' : 'Sin identificar') : num(m.proximal, 3)} />
    </>}>
    <p style={textStyle}>{english ? "Population model: U, εA, εZ, εW and εY are independent standard normals; A = 0.8U + εA, Z = aU + εZ, W = bU + εW and Y = 1.2A + U + εY. The effect of increasing A by one unit via intervention is 1.2. Signals a and b change how much the two proxies reveal about U; their noise variances remain one." : <> Modelo poblacional: U, εA, εZ, εW y εY son normales estándar independientes; A = 0,8U + εA, Z = aU + εZ, W = bU + εW e Y = 1,2A + U + εY. El efecto de aumentar A en una unidad mediante una intervención es 1,2. Las señales a y b cambian cuánto revelan los dos proxies sobre U; sus ruidos conservan varianza uno.</>}</p>
    <Legend items={[
      { label: english ? 'Causal effect' : 'Efecto causal', color: 'var(--viz-text)', kind: 'dash' },
      { label: english ? 'OLS with W' : 'OLS con W', color: 'var(--viz-2)', kind: 'line' },
      { label: english ? 'OLS with W and Z' : 'OLS con W y Z', color: 'var(--viz-1)', kind: 'line' },
      { label: english ? 'Bridge, if a unique solution exists' : 'Puente, si existe solución única', color: 'var(--viz-3)', kind: 'dot' },
    ]} />
    <svg viewBox="0 0 370 205" width="100%" role="img" aria-label={english ? "Causal effect and population OLS coefficients as Z signal varies. The proximal point appears only when both signals are positive." : "Efecto causal y coeficientes OLS poblacionales al variar la señal de Z. El punto proximal solo aparece cuando las dos señales son positivas."}>
      {[1.2, 1.4, 1.6, 1.8].map(v => <g key={v}>
        <line x1="42" x2="340" y1={r2(y(v))} y2={r2(y(v))} stroke="var(--viz-grid)" />
        <text x="36" y={r2(y(v) + 3)} textAnchor="end" fill="var(--viz-text)" fontSize="10">{num(v, 1)}</text>
      </g>)}
      {[0, 0.5, 1, 1.5, 2].map(v => <text key={v} x={r2(x(v))} y="184" textAnchor="middle" fill="var(--viz-text)" fontSize="10">{num(v, 1)}</text>)}
      <line x1="42" x2="340" y1={r2(y(m.truth))} y2={r2(y(m.truth))} stroke="var(--viz-text)" strokeWidth="2" strokeDasharray="5 3" />
      <line x1="42" x2="340" y1={r2(y(m.adjustedW))} y2={r2(y(m.adjustedW))} stroke="var(--viz-2)" strokeWidth="2.5" />
      <polyline points={curve} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
      <line x1={r2(x(a))} x2={r2(x(a))} y1="28" y2="169" stroke="var(--viz-text)" strokeDasharray="2 4" />
      <circle cx={r2(x(a))} cy={r2(y(m.adjustedBoth))} r="4" fill="var(--viz-1)" />
      {m.proximal !== null && <circle cx={r2(x(a))} cy={r2(y(m.proximal))} r="5" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="1.5" />}
      <text x="340" y="201" textAnchor="end" fill="var(--viz-text)" fontSize="10">{english ? 'Z signal: a' : 'Señal de Z: a'}</text>
    </svg>
    <p style={textStyle}>{english ? <> Adjusting for noisy proxies leaves residual confounding. In this population OLS without proxies is {num(m.crude, 3)}; the two lines show A’s coefficient including W or both proxies. The curve varies a with b fixed and the vertical line marks the selected value.</> : <> Al ajustar por proxies ruidosos queda confusión residual. En esta población, OLS sin proxies vale {num(m.crude, 3)}; las dos líneas muestran el coeficiente de A al incluir W o ambos proxies. La curva varía a con b fijo y la línea vertical marca el valor elegido.</>}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.5rem 1rem', color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>
      <div><strong>Cov(Z, W | A)</strong><br />{num(m.denominator, 4)}</div>
      <div><strong>Cov(Z, Y | A)</strong><br />{num(m.numerator, 4)}</div>
      <div><strong>{english ? 'Coefficient of Z in W ~ A + Z' : 'Coeficiente de Z en W ~ A + Z'}</strong><br />{num(m.firstStage, 4)}</div>
      <div><strong>{english ? 'Coefficient of W in bridge' : 'Coeficiente de W en el puente'}</strong><br />{m.bridgeW === null ? (english ? 'Not identified' : 'Sin identificar') : num(m.bridgeW, 3)}</div>
    </div>
    <p style={textStyle}>{english ? "The linear bridge h(W, A) = θA + γW satisfies E[Y − h(W, A) | A, Z] = 0. Its moments give γ = Cov(Z, Y | A) / Cov(Z, W | A), then θ = 1.2. Here Cov(Z, W | A) = ab / 1.64. If a = 0, the condition leaves the bridge indeterminate; if b = 0 and a > 0, the ratio has zero denominator and positive numerator, so this linear bridge does not exist. The point disappears in both cases. A small nonzero denominator retains the exact population solution but may produce unstable estimates in finite samples. Covariance depends on units and is not a universal measure of strength." : <> El puente lineal h(W, A) = θA + γW satisface E[Y − h(W, A) | A, Z] = 0. Sus momentos dan γ = Cov(Z, Y | A) / Cov(Z, W | A) y, después, θ = 1,2. Aquí Cov(Z, W | A) = ab / 1,64. Si a = 0, la condición deja indeterminado el puente; si b = 0 y a &gt; 0, el cociente tiene denominador cero y numerador positivo, y este puente lineal no existe. En ambos casos desaparece el punto. Un denominador pequeño pero distinto de cero conserva la solución poblacional exacta; en muestras finitas puede producir estimaciones muy inestables. La covarianza depende de las unidades y no es una medida universal de fuerza.</>}</p>
    <p style={textStyle}>{english ? "In this model Z does not directly affect Y and W is not affected by A, given U and the other equations. These assumptions and rank permit the shown construction; linear rank alone does not prove general proximal-identification conditions." : <> En este modelo Z no afecta directamente a Y y W no recibe efecto de A, una vez considerados U y las demás ecuaciones. Estos supuestos y el rango permiten la construcción mostrada; el rango lineal por sí solo no prueba las condiciones generales de identificación proximal.</>}</p>
  </Widget>;
}
