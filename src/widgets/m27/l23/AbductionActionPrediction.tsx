import { useId, useState } from 'react';
import { Player, Readout, Slider, Widget, num, r2, useStepper, useWidth } from '@/widgets/kit';

/** Reconstruye los ruidos de una unidad y propaga una intervención en el mismo SCM. */
export default function AbductionActionPrediction({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [x, setX] = useState(1);
  const [z, setZ] = useState(3);
  const [y, setY] = useState(8);
  const [counterX, setCounterX] = useState(-1);
  const stepper = useStepper(3, { interval: 1800 });
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const marker = `arrow${useId().replace(/:/g, '')}`;
  const ux = x, uz = z - 1 - 2 * x, uy = y - 3 - 0.5 * x - 1.5 * z;
  const counterZ = 1 + 2 * counterX + uz;
  const counterY = 3 + 0.5 * counterX + 1.5 * counterZ + uy;
  const step = stepper.step;
  const values = [step === 0 ? num(x, 1) : num(counterX, 1),
    step === 1 ? (en ? 'pending' : 'pendiente') : num(step === 0 ? z : counterZ, 1),
    step === 1 ? (en ? 'pending' : 'pendiente') : num(step === 0 ? y : counterY, 1)];
  const nodes = [48, width / 2, width - 48];
  const nodeNames = ['X', 'Z', 'Y'];
  const noises = [ux, uz, uy];
  const textStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };

  const reset = () => {
    setX(1); setZ(3); setY(8); setCounterX(-1); stepper.reset();
  };

  return <Widget locale={locale} layout="bottom" hint={en ? "Play the three stages and compare the observation with the intervened world." : "Reproduce las tres etapas y compara la observación con el mundo intervenido."}
    onReset={reset}
    controls={<div style={{ display: 'grid', gridColumn: '1 / -1', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '.4rem 1rem' }}>
      <Slider label={en ? "Observed X" : "X observado"} min={-2} max={2} step={0.5} value={x} onChange={setX} />
      <Slider label={en ? "Observed Z" : "Z observado"} min={-4} max={6} step={0.5} value={z} onChange={setZ} />
      <Slider label={en ? "Observed Y" : "Y observado"} min={-5} max={14} step={0.5} value={y} onChange={setY} />
      <Slider label={en ? "Intervention: set X" : "Intervención: fijar X"} min={-2} max={2} step={0.5} value={counterX} onChange={setCounterX} />
    </div>}
    readouts={<>
      <Readout label={en ? "U of X" : "U de X"} value={num(ux, 1)} />
      <Readout label={en ? "U of Z" : "U de Z"} value={num(uz, 1)} />
      <Readout label={en ? "U of Y" : "U de Y"} value={num(uy, 1)} />
      <Readout label={en ? "Counterfactual Y" : "Y contrafactual"} value={step === 2 ? num(counterY, 1) : (en ? 'pending' : 'pendiente')} emphasis />
    </>}>
    <p style={textStyle}>{en ? "Known structural model: X=Uₓ; Z=1+2X+U𝓏; Y=3+0.5X+1.5Z+Uᵧ. The noises are independent standard normals. Observing all three variables determines each noise in this model." : "Modelo estructural conocido: X=Uₓ; Z=1+2X+U𝓏; Y=3+0,5X+1,5Z+Uᵧ. Los ruidos son independientes y normales estándar. Al observar las tres variables, cada ruido queda determinado en este modelo."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="202" viewBox={`0 0 ${width} 202`} role="img" aria-label={en ? "Structural network with three variables and their noises" : "Red estructural con tres variables y sus ruidos"}>
        <defs><marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-3)" /></marker></defs>
        {nodes.map((at, i) => <g key={nodeNames[i]}>
          <text x={r2(at)} y="23" textAnchor="middle" fill="var(--viz-text)" fontSize="11">{`${['Uₓ', 'U𝓏', 'Uᵧ'][i]} = ${num(noises[i], 1)}`}</text>
          <line x1={r2(at)} x2={r2(at)} y1="33" y2="77" stroke="var(--ink-3)" strokeWidth="1.5" strokeDasharray={i === 0 && step > 0 ? '3 3' : undefined} markerEnd={i === 0 && step > 0 ? undefined : `url(#${marker})`} />
          {i === 0 && step > 0 && <g stroke="var(--viz-3)" strokeWidth="2.5"><line x1={r2(at - 5)} y1="49" x2={r2(at + 5)} y2="59" /><line x1={r2(at - 5)} y1="59" x2={r2(at + 5)} y2="49" /></g>}
          <rect x={r2(at - 34)} y="80" width="68" height="52" rx="9" fill="var(--viz-surface)" stroke={i === 0 && step > 0 ? 'var(--viz-3)' : 'var(--ink-3)'} strokeWidth="1.5" />
          <text x={r2(at)} y="100" textAnchor="middle" fill="var(--viz-text)" fontSize="13" fontWeight="600">{nodeNames[i]}</text>
          <text x={r2(at)} y="119" textAnchor="middle" fill="var(--viz-text)" fontSize={values[i] === (en ? 'pending' : 'pendiente') ? '9' : '12'}>{values[i]}</text>
        </g>)}
        <line x1={r2(nodes[0] + 36)} x2={r2(nodes[1] - 38)} y1="106" y2="106" stroke="var(--ink-3)" strokeWidth="1.5" markerEnd={`url(#${marker})`} />
        <line x1={r2(nodes[1] + 36)} x2={r2(nodes[2] - 38)} y1="106" y2="106" stroke="var(--ink-3)" strokeWidth="1.5" markerEnd={`url(#${marker})`} />
        <path d={`M${r2(nodes[0])},135 C${r2(nodes[0])},187 ${r2(nodes[2])},187 ${r2(nodes[2])},136`} fill="none" stroke="var(--ink-3)" strokeWidth="1.5" markerEnd={`url(#${marker})`} />
        <text x={r2(width / 2)} y="196" textAnchor="middle" fill="var(--viz-text)" fontSize="10">{step === 0 ? (en ? 'Observed world' : 'Mundo observado') : (en ? 'World with intervention on X' : 'Mundo con intervención en X')}</text>
      </svg>
    </div>
    <Player locale={locale} stepper={stepper} label={s => (en ? ['1. Abduction', '2. Action', '3. Prediction'] : ['1. Abducción', '2. Acción', '3. Predicción'])[s]} />
    {step === 0 && <p style={textStyle}>{en ? <><strong>Abduction.</strong> From the observation we infer Uₓ={num(ux, 1)}, U𝓏={num(uz, 1)} and Uᵧ={num(uy, 1)}. This inversion uses all three equations and the complete observation.</> : <><strong>Abducción.</strong> De la observación inferimos Uₓ={num(ux, 1)}, U𝓏={num(uz, 1)} y Uᵧ={num(uy, 1)}. Esta inversión usa las tres ecuaciones y la observación completa.</>}</p>}
    {step === 1 && <p style={textStyle}>{en ? <><strong>Action.</strong> Replace X=Uₓ by X={num(counterX, 1)}. The cross cuts only that equation; we retain inferred noises and equations for Z and Y. Their values are yet to be propagated.</> : <><strong>Acción.</strong> Sustituimos X=Uₓ por X={num(counterX, 1)}. La cruz corta solo esa ecuación; conservamos los ruidos inferidos y las ecuaciones de Z e Y. Sus valores aún están pendientes de propagar.</>}</p>}
    {step === 2 && <p style={textStyle}>{en ? <><strong>Prediction.</strong> With the same U𝓏 and Uᵧ, the equations give Z={num(counterZ, 1)} and Y={num(counterY, 1)}. The total change relative to the observation is {num(counterY - y, 1)}: it includes the direct path and the path through Z.</> : <><strong>Predicción.</strong> Con los mismos U𝓏 y Uᵧ, las ecuaciones dan Z={num(counterZ, 1)} e Y={num(counterY, 1)}. El cambio total respecto a la observación es {num(counterY - y, 1)}: incluye el camino directo y el que pasa por Z.</>}</p>}
    <p style={textStyle}>{en ? "This is an individual answer conditional on the chosen model. Different structural functions or missing observations could yield a different or uncertain counterfactual inference." : "Es una respuesta individual condicional al modelo elegido. Si las funciones estructurales fueran distintas o faltaran observaciones, la inferencia del contrafactual podría ser distinta o incierta."}</p>
  </Widget>;
}
