import { useState } from 'react';
import { Readout, Slider, Toggle, Widget, num, pct, r2, useNarrow } from '@/widgets/kit';

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const TOTAL = 200;

export default function LSTMCellXRay({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [ai, setAi] = useState(-3), [af, setAf] = useState(3), [ao, setAo] = useState(1), [ag, setAg] = useState(0);
  const [idealMemory, setIdealMemory] = useState(false), [fixedForget, setFixedForget] = useState(false), [closedOutput, setClosedOutput] = useState(false), [step, setStep] = useState(40);
  const narrow = useNarrow();
  const input = idealMemory ? 0 : sigmoid(ai), forget = idealMemory ? 1 : fixedForget ? .95 : sigmoid(af);
  const output = closedOutput ? 0 : sigmoid(ao), candidate = Math.tanh(ag);
  const cells = [1], hidden = [output * Math.tanh(1)];
  for (let t = 1; t <= TOTAL; t++) {
    cells.push(forget * cells[t - 1] + input * candidate);
    hidden.push(output * Math.tanh(cells[t]));
  }
  const maxAbs = Math.max(1, ...cells.map(Math.abs), ...hidden.map(Math.abs));
  const width = narrow ? 360 : 620;
  const x = (t: number) => r2(38 + (width - 55) * t / TOTAL);
  const y = (v: number) => r2(100 - 75 * v / maxAbs);
  const path = (values: number[]) => values.map((v, t) => `${x(t)},${y(v)}`).join(' ');
  const reset = () => { setAi(-3); setAf(3); setAo(1); setAg(0); setIdealMemory(false); setFixedForget(false); setClosedOutput(false); setStep(40); };
  return <Widget layout="bottom" ariaLabel={en?"Evolution of a scalar LSTM cell":"Evolución de una celda LSTM escalar"} onReset={reset}
    hint={en?"Change preactivations or try ideal limits; move through 200 steps.":"Modifica las preactivaciones o prueba los límites ideales; recorre 200 pasos."}
    controls={<>
      <Slider label={en?"Input preactivation aᵢ":"Preactivación de entrada aᵢ"} min={-6} max={6} step={.1} value={ai} onChange={setAi} format={v => num(v, 1)} />
      <Slider label={en?"Forget preactivation a𝒇":"Preactivación de olvido a𝒇"} min={-6} max={6} step={.1} value={af} onChange={setAf} format={v => num(v, 1)} />
      <Slider label={en?"Output preactivation aₒ":"Preactivación de salida aₒ"} min={-6} max={6} step={.1} value={ao} onChange={setAo} format={v => num(v, 1)} />
      <Slider label={en?"Candidate preactivation a𝒈":"Preactivación del candidato a𝒈"} min={-3} max={3} step={.1} value={ag} onChange={setAg} format={v => num(v, 1)} />
      <Slider label={en?"Step":"Paso"} min={0} max={TOTAL} step={1} value={step} onChange={setStep} />
      <Toggle label={en?"Ideal memory: f=1 and i=0":"Memoria ideal: f=1 e i=0"} checked={idealMemory} onChange={setIdealMemory} />
      <Toggle label={en?"Fix f=0.95":"Fijar f=0,95"} checked={fixedForget} onChange={setFixedForget} />
      <Toggle label={en?"Ideal closed output: o=0":"Salida ideal cerrada: o=0"} checked={closedOutput} onChange={setClosedOutput} />
    </>}
    readouts={<>
      <Readout label={en?"Forget f":"Olvido f"} value={num(forget, 4)} /><Readout label={en?"Input i":"Entrada i"} value={num(input, 4)} />
      <Readout label={en?"State cₜ":"Estado cₜ"} value={num(cells[step], 4)} /><Readout label={en?"Output hₜ":"Salida hₜ"} value={num(hidden[step], 4)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Toy scalar cell with constant preactivations: c₀=1, cₜ=f cₜ₋₁+i g and hₜ=o tanh(cₜ), with i={num(input, 4)}, f={num(forget, 4)}, o={num(output, 4)} and g={num(candidate, 4)}. Here gates and candidate depend on neither state nor data.</> : <>Celda escalar de juguete con preactivaciones constantes: c₀=1, cₜ=f cₜ₋₁+i g y hₜ=o tanh(cₜ), con i={num(input, 4)}, f={num(forget, 4)}, o={num(output, 4)} y g={num(candidate, 4)}. Las puertas y el candidato no dependen aquí del estado ni de datos.</>}</p>
    <svg viewBox={`0 0 ${width} 188`} width="100%" role="img" aria-label={en ? `Evolution of c and h over 200 steps. Step ${step}: c ${num(cells[step], 4)} and h ${num(hidden[step], 4)}.` : `Evolución de c y h en 200 pasos. Paso ${step}: c ${num(cells[step], 4)} y h ${num(hidden[step], 4)}.`}>
      <line x1="38" x2={width - 17} y1="100" y2="100" stroke="var(--line)" />
      <line x1={x(step)} x2={x(step)} y1="20" y2="175" stroke="var(--ink-2)" strokeDasharray="3 3" />
      <polyline points={path(cells)} fill="none" stroke="var(--viz-1)" strokeWidth="3" />
      <polyline points={path(hidden)} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="6 4" />
      <circle cx={x(step)} cy={y(cells[step])} r="4" fill="var(--viz-1)" /><circle cx={x(step)} cy={y(hidden[step])} r="4" fill="var(--viz-2)" />
      <text x="3" y="28" fill="var(--ink-2)" fontSize="11">{num(maxAbs, 1)}</text><text x="6" y="177" fill="var(--ink-2)" fontSize="11">{num(-maxAbs, 1)}</text>
      <text x="38" y="187" fill="var(--ink-2)" fontSize="11">0</text><text x={width - 17} y="187" textAnchor="end" fill="var(--ink-2)" fontSize="11">200</text>
    </svg>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <><span style={{ color: "var(--viz-1)" }}>●</span> State c · <span style={{ color: "var(--viz-2)" }}>●</span> Output h. Direct sensitivity of cₜ to c₀ for these fixed gates is fᵗ={num(forget ** step, 6)} ({pct(forget ** step, 2)}).</> : <><span style={{ color: 'var(--viz-1)' }}>●</span> Estado c · <span style={{ color: 'var(--viz-2)' }}>●</span> Salida h. La sensibilidad directa de cₜ a c₀ para estas puertas fijas es fᵗ={num(forget ** step, 6)} ({pct(forget ** step, 2)}).</>}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>A sigmoid with finite preactivation never yields exactly 0 or 1. Ideal memory and closed output switches represent limits; fixed f=0.95 can be obtained with finite preactivation and replaces the forget slider. Ideal memory takes priority over that fixed value. In a trained LSTM, gates depend on state and additional gradient paths exist.</> : <>La sigmoide con preactivación finita nunca da exactamente 0 ni 1. Los interruptores de memoria ideal y salida cerrada representan límites; el valor fijo f=0,95 sí puede obtenerse con una preactivación finita y sustituye al deslizador de olvido. La memoria ideal tiene prioridad sobre ese valor fijo. En una LSTM entrenada las puertas dependen del estado y existen rutas de gradiente adicionales.</>}</p>
  </Widget>;
}
