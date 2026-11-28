import { useState } from 'react';
import { Legend, Player, Readout, Slider, Widget, num, r2, useStepper, useWidth } from '@/widgets/kit';

/** Para Bernoulli, E_p[IF_q(Y)] = (p-q)(1-2q). */
export default function OneStepCorrection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState(.7);
  const [q, setQ] = useState(.25);
  const stepper = useStepper(3, { interval: 1300, startAtEnd: true });
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const v = (z: number) => z * (1 - z);
  const correction = (p - q) * (1 - 2 * q);
  const oneStep = v(q) + correction;
  const trueValue = v(p);
  const left = 46, right = width - 18, top = 16, bottom = 236;
  const ymax = Math.max(.3, oneStep * 1.1);
  const xpos = (z: number) => left + z * (right - left);
  const ypos = (z: number) => bottom - z / ymax * (bottom - top);
  const curve = Array.from({ length: 81 }, (_, i) => {
    const z = i / 80;
    return (i ? 'L ' : 'M ') + r2(xpos(z)) + ' ' + r2(ypos(v(z)));
  }).join(' ');
  return <Widget locale={locale} layout="bottom" ariaLabel={en ? "One-step correction for Bernoulli variance" : "Corrección de un paso para una varianza de Bernoulli"}
    hint={en ? "Move p and q; play the correction and compare the remaining error." : "Mueve p y q; reproduce la corrección y compara el error que queda."}
    onReset={() => { setP(.7); setQ(.25); stepper.setPlaying(false); stepper.setStep(2); }}
    controls={<>
      <Slider label={en ? "True probability p" : "Probabilidad verdadera p"} min={.05} max={.95} step={.05} value={p} onChange={setP} />
      <Slider label="Plug-in q" min={.05} max={.95} step={.05} value={q} onChange={setQ} />
    </>}
    readouts={<>
      <Readout label={en ? "True variance" : "Varianza verdadera"} value={num(trueValue, 4)} emphasis />
      <Readout label="Plug-in" value={num(v(q), 4)} />
      <Readout label={en ? "Mean correction" : "Corrección media"} value={num(correction, 4)} />
      <Readout label={en ? "One step" : "Un paso"} value={num(oneStep, 4)} />
      <Readout label={en ? "Remaining error" : "Error que queda"} value={num(oneStep - trueValue, 4)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      {en ? "The curve shows Bernoulli variance. The starting point uses q; the tangent adds the mean correction calculated under p. This is a population example, not a random sample." : "La curva muestra la varianza de Bernoulli. El punto inicial usa q; la tangente añade la corrección media calculada bajo p. Es un ejemplo poblacional, no una muestra aleatoria."}
    </p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="280" viewBox={'0 0 ' + width + ' 280'} role="img" aria-label={en ? "Bernoulli variance curve, plug-in and linear correction" : "Curva de varianza Bernoulli, plug-in y corrección lineal"}>
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)" />
        <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--line)" />
        {[0, ymax / 2, ymax].map(z => <text key={z} x={left - 6} y={r2(ypos(z) + 4)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(z, 2)}</text>)}
        <path d={curve} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
        {stepper.step >= 1 && <line x1={r2(xpos(q))} y1={r2(ypos(v(q)))} x2={r2(xpos(p))} y2={r2(ypos(oneStep))} stroke="var(--viz-2)" strokeWidth="2.5" />}
        <line x1={r2(xpos(p))} x2={r2(xpos(p))} y1={bottom} y2={r2(ypos(Math.max(trueValue, oneStep)))} stroke="var(--ink-2)" strokeDasharray="3 4" />
        <circle cx={r2(xpos(q))} cy={r2(ypos(v(q)))} r="5" fill="var(--viz-3)" />
        {stepper.step >= 1 && <circle cx={r2(xpos(p))} cy={r2(ypos(oneStep))} r="5" fill="var(--viz-2)" />}
        {stepper.step >= 2 && <circle cx={r2(xpos(p))} cy={r2(ypos(trueValue))} r="5" fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1" />}
        {[0, .5, 1].map(z => <text key={z} x={r2(xpos(z))} y="256" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{num(z, 1)}</text>)}
        <text x={r2((left + right) / 2)} y="276" textAnchor="middle" fontSize="12" fill="var(--ink)">{en ? "Success probability" : "Probabilidad de éxito"}</text>
        <text x={left + 4} y="12" fontSize="11" fill="var(--ink-2)">{en ? "Variance" : "Varianza"}</text>
      </svg>
    </div>
    <Legend items={[
      { label: (en ? 'True functional' : 'Funcional verdadero'), color: 'var(--viz-1)', kind: 'line' },
      { label: 'Plug-in q', color: 'var(--viz-3)', kind: 'dot' },
      { label: (en ? 'Linear correction' : 'Corrección lineal'), color: 'var(--viz-2)', kind: 'line' },
    ]} />
    <Player locale={locale} stepper={stepper} label={step => ['Plug-in', (en ? 'Correction' : 'Corrección'), (en ? 'Comparison' : 'Comparación')][step]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      {en ? "For Y Bernoulli(p), V(p)=p(1−p). The influence function for variance at q is (Y−q)²−q(1−q), whose mean under p is (p−q)(1−2q). The difference between the one-step value and V(p) is exactly (p−q)². The correction removes the first-order term, but the quadratic remainder remains and the line can leave the possible variance range." : "Para Y Bernoulli(p), V(p)=p(1−p). La influencia de la varianza en q es (Y−q)²−q(1−q), cuya media bajo p es (p−q)(1−2q). La diferencia entre el valor de un paso y V(p) es exactamente (p−q)². La corrección elimina el término de primer orden, pero el residuo cuadrático permanece y la recta puede salirse de los valores posibles de la varianza."}
    </p>
  </Widget>;
}
