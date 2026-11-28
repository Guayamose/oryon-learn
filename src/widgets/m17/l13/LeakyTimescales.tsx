import { useState } from 'react';
import { Readout, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';

const T = 20;
function simulate(forget: number, repeats: number): number[] {
  let h = 0;
  const result = [h];
  for (let t = 0; t < T; t++) {
    const input = t < 3 ? 1 : 0;
    for (let s = 0; s < repeats; s++) h = forget * h + (1 - forget) * input;
    result.push(h);
  }
  return result;
}

export default function LeakyTimescales({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [f, setF] = useState(.8), [factor, setFactor] = useState(4), [step, setStep] = useState(5);
  const narrow = useNarrow();
  const scaled = f ** (1 / factor), euler = 1 - (1 - f) / factor;
  const base = simulate(f, 1), uncompensated = simulate(f, factor), exact = simulate(scaled, factor), approximate = simulate(euler, factor);
  const errExact = Math.max(...base.map((v, i) => Math.abs(v - exact[i])));
  const errEuler = Math.max(...base.map((v, i) => Math.abs(v - approximate[i])));
  const width = narrow ? 360 : 620;
  const x = (i: number) => r2(38 + (width - 56) * i / T), y = (v: number) => r2(152 - 130 * v);
  const reset = () => { setF(.8); setFactor(4); setStep(5); };
  const curves = [base, uncompensated, exact, approximate];
  const colors = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-2)', 'var(--viz-4)'];
  return <Widget layout="bottom" ariaLabel={en?"Pulse response and timescale change":"Respuesta a pulsos y cambio de escala temporal"} onReset={reset}
    hint={en?"Stretch each input and compare the unadjusted gate, exact adjustment and Euler approximation.":"Estira cada entrada y compara la puerta sin ajustar, el ajuste exacto y la aproximación de Euler."}
    controls={<>
      <Slider label={en?"Retention per step f":"Retención por paso f"} min={.05} max={.95} step={.05} value={f} onChange={setF} format={v => num(v, 2)} />
      <Slider label={en?"Integer stretch factor":"Factor entero de estiramiento"} min={2} max={8} step={1} value={factor} onChange={setFactor} />
      <Slider label={en?"Selected original step":"Paso original seleccionado"} min={0} max={T} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<>
      <Readout label={en?"Exact timescale −1/ln f":"Escala exacta −1/ln f"} value={`${num(-1 / Math.log(f), 2)} ${en ? "steps" : "pasos"}`} />
      <Readout label={en?"Approximation 1/(1−f)":"Aproximación 1/(1−f)"} value={`${num(1 / (1 - f), 2)} ${en ? "steps" : "pasos"}`} />
      <Readout label={en?"Exactly corrected f":"f corregido exactamente"} value={num(scaled, 5)} />
      <Readout label={en?"Maximum exact error":"Error máximo exacto"} value={errExact < 1e-12 ? '< 10⁻¹²' : num(errExact, 6)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>We calculate hₜ=f hₜ₋₁+(1−f)uₜ with h₀=0. Input is one for three original steps and zero afterward. When stretched, each value is held for {factor} substeps; outputs are compared at original step boundaries.</> : <>Se calcula hₜ=f hₜ₋₁+(1−f)uₜ con h₀=0. La entrada vale uno durante tres pasos originales y cero después. Al estirar, cada valor se mantiene durante {factor} subpasos; comparamos las salidas en los límites de los pasos originales.</>}</p>
    <svg viewBox={`0 0 ${width} 185`} width="100%" role="img" aria-label={en ? `Response to a stretched input. At step ${step}, the four responses are ${curves.map(c => num(c[step], 4)).join(", ")}.` : `Respuesta a una entrada estirada. En el paso ${step}, las cuatro respuestas son ${curves.map(c => num(c[step], 4)).join(', ')}.`}>
      {[0, .5, 1].map(v => <g key={v}><line x1="38" x2={width - 18} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x="31" y={y(v) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(v, 1)}</text></g>)}
      <line x1={x(step)} x2={x(step)} y1="22" y2="152" stroke="var(--ink-2)" strokeDasharray="3 3" />
      {curves.map((curve, i) => <polyline key={i} points={curve.map((v, j) => `${x(j)},${y(v)}`).join(' ')} fill="none" stroke={colors[i]} strokeWidth="2.5" strokeDasharray={i === 1 ? '2 3' : i === 2 ? '7 4' : i === 3 ? '3 3' : undefined} />)}
      <text x="38" y="174" fill="var(--ink-2)" fontSize="11">0</text><text x={width - 18} y="174" textAnchor="end" fill="var(--ink-2)" fontSize="11">{en?"20 original steps":"20 pasos originales"}</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 'var(--text-sm)' }}>{(en ? ['Original', 'Unadjusted', 'Exact adjustment', 'Euler'] : ['Original', 'Sin ajustar', 'Ajuste exacto', 'Euler']).map((label, i) => <span key={label}><span aria-hidden="true" style={{ color: colors[i] }}>●</span> {label}</span>)}</div>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{en ? <>At step {step}: original {num(base[step], 4)}, unadjusted {num(uncompensated[step], 4)}, exact {num(exact[step], 4)}, Euler {num(approximate[step], 4)}. Maximum Euler error at these points is {num(errEuler, 5)}.</> : <>En el paso {step}: original {num(base[step], 4)}, sin ajustar {num(uncompensated[step], 4)}, exacto {num(exact[step], 4)}, Euler {num(approximate[step], 4)}. El error máximo de Euler en estos puntos es {num(errEuler, 5)}.</>}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>With input constant in each interval, exact discrete adjustment is f′=f^(1/α): thus (f′)^α=f. The Euler rule divides the write rate by α, f′=1−(1−f)/α, approximating the same dynamics when the step is small. Equality at boundaries does not prove invariance for arbitrary inputs or state-dependent gates.</> : <>Con entrada constante en cada intervalo, el ajuste discreto exacto es f′=f^(1/α): así (f′)^α=f. La regla Euler divide la tasa de escritura por α, f′=1−(1−f)/α, y aproxima la misma dinámica cuando el paso es pequeño. La identidad en los límites no prueba invariancia para entradas arbitrarias ni puertas que dependen del estado.</>}</p>
  </Widget>;
}
