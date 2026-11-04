import { useId, useState } from 'react';
import { Readout, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';

const DEFAULT_INPUTS = [1, 0, -1, 1];
const LABELS = ['h₀', 'h₁', 'h₂', 'h₃', 'h₄'];
const inputStyle = { padding: '6px 8px', background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 5, font: 'inherit' };

export default function RNNUnrollStepper() {
  const [inputs, setInputs] = useState<number[]>(DEFAULT_INPUTS);
  const [inputWeight, setInputWeight] = useState(.8);
  const [recurrentWeight, setRecurrentWeight] = useState(.7);
  const [bias, setBias] = useState(.1);
  const [step, setStep] = useState(2);
  const baseId = useId();
  const narrow = useNarrow();
  const states = [0];
  const preactivations: number[] = [];
  for (let t = 0; t < inputs.length; t++) {
    const z = inputWeight * inputs[t] + recurrentWeight * states[t] + bias;
    preactivations.push(z);
    states.push(Math.tanh(z));
  }
  const width = narrow ? 360 : 620;
  const position = (i: number) => r2(36 + i * (width - 72) / 4);
  const reset = () => { setInputs([...DEFAULT_INPUTS]); setInputWeight(.8); setRecurrentWeight(.7); setBias(.1); setStep(2); };

  return <Widget layout="bottom" ariaLabel="Desenrollado de una RNN escalar" onReset={reset}
    hint="Cambia las entradas y los parámetros compartidos; desplázate por las cuatro transiciones."
    controls={<>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {inputs.map((value, i) => <label key={i} htmlFor={`${baseId}-input-${i}`} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>
          Carácter {i + 1}
          <select id={`${baseId}-input-${i}`} value={value} style={inputStyle} onChange={event => {
            const selected = Number(event.target.value);
            setInputs(previous => previous.map((old, j) => i === j ? selected : old));
          }}>
            <option value={-1}>c (−1)</option><option value={0}>b (0)</option><option value={1}>a (+1)</option>
          </select>
        </label>)}
      </div>
      <Slider label="Peso de entrada compartido w" min={-2} max={2} step={.1} value={inputWeight} onChange={setInputWeight} format={value => num(value, 1)} />
      <Slider label="Peso recurrente compartido u" min={-2} max={2} step={.1} value={recurrentWeight} onChange={setRecurrentWeight} format={value => num(value, 1)} />
      <Slider label="Sesgo compartido b" min={-1} max={1} step={.1} value={bias} onChange={setBias} format={value => num(value, 1)} />
      <Slider label="Paso seleccionado" min={0} max={4} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<>
      <Readout label="Estado seleccionado" value={`${LABELS[step]} = ${num(states[step], 4)}`} />
      <Readout label="Entrada de este paso" value={step ? num(inputs[step - 1], 0) : 'Estado inicial'} />
      <Readout label="Antes de tanh" value={step ? num(preactivations[step - 1], 4) : 'Sin transición'} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Modelo didáctico escalar, sin entrenamiento ni datos medidos. Cada carácter se transforma en una entrada fija: a → 1, b → 0 y c → −1. Se fija h₀ = 0 y se calcula hₜ = tanh(w xₜ + u hₜ₋₁ + b). Las cuatro copias usan exactamente los mismos w, u y b.</p>
    <svg viewBox={`0 0 ${width} 154`} width="100%" role="img" aria-label={`RNN desenrollada en cuatro pasos. Estado ${LABELS[step]} seleccionado: ${num(states[step], 4)}. La tabla posterior detalla cada transición.`}>
      {inputs.map((value, i) => {
        const start = position(i) + 20, end = position(i + 1) - 20, mid = r2((start + end) / 2);
        return <g key={i}>
          <line x1={start} y1="72" x2={end} y2="72" stroke="var(--ink-2)" strokeWidth="2" />
          <path d={`M ${r2(end - 6)} 68 L ${end} 72 L ${r2(end - 6)} 76`} fill="none" stroke="var(--ink-2)" strokeWidth="2" />
          <text x={mid} y="30" textAnchor="middle" fill="var(--ink-2)" fontSize="11">x{i + 1}={value}</text>
          <text x={mid} y="112" textAnchor="middle" fill="var(--ink-2)" fontSize="11">w,u,b</text>
        </g>;
      })}
      {states.map((state, i) => <g key={i}>
        <circle cx={position(i)} cy="72" r="19" fill={i === step ? 'var(--viz-1)' : 'var(--surface-2)'} stroke={i === step ? 'var(--viz-1)' : 'var(--line)'} strokeWidth="2" />
        <text x={position(i)} y="76" textAnchor="middle" fill={i === step ? 'var(--surface)' : 'var(--ink)'} fontWeight="600" fontSize="12">{LABELS[i]}</text>
        <text x={position(i)} y="139" textAnchor="middle" fill="var(--ink)" fontSize="11">{num(state, 3)}</text>
      </g>)}
    </svg>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{step === 0 ? 'El estado inicial se fija antes de consumir entradas.' : <>Paso {step}: tanh({num(inputWeight, 2)} · {num(inputs[step - 1], 0)} + {num(recurrentWeight, 2)} · {num(states[step - 1], 4)} + {num(bias, 2)}) = <strong>{num(states[step], 4)}</strong>. El valor dentro de tanh, sin redondear los estados intermedios, es {num(preactivations[step - 1], 4)}.</>}</p>
    <div aria-label="Mapa de calor del estado por paso" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {states.map((state, i) => <div key={i} style={{ minWidth: 52, flex: 1, textAlign: 'center', fontSize: 'var(--text-xs)' }}>
        <div>{LABELS[i]}</div>
        <div aria-hidden="true" style={{ height: 22, background: state < 0 ? 'var(--viz-2)' : 'var(--viz-1)', opacity: .12 + .88 * Math.abs(state), borderRadius: 3 }} />
        <div>{num(state, 3)}</div>
      </div>)}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Mapa de calor: el color distingue valores negativos y no negativos; la intensidad crece con el valor absoluto. Las cifras mantienen el signo.</p>
    <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%', fontSize: narrow ? 'var(--text-xs)' : 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>Cálculo por paso, con parámetros compartidos</caption>
      <thead><tr>{['Paso', 'Entrada xₜ', 'Estado previo', 'zₜ', 'Estado hₜ'].map(title => <th key={title} scope="col" style={{padding:'5px 4px'}}>{title}</th>)}</tr></thead>
      <tbody>{inputs.map((value, i) => <tr key={i} style={{ textAlign: 'center', background: step === i + 1 ? 'var(--surface-2)' : 'transparent' }}>
        <th scope="row" style={{padding:'5px 4px'}}>{i + 1}</th>{[value, num(states[i], 4), num(preactivations[i], 4), num(states[i + 1], 4)].map((cell, j) => <td key={j} style={{padding:'5px 4px'}}>{cell}</td>)}
      </tr>)}</tbody>
    </table></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Las cifras se redondean al mostrarlas, pero cada transición usa el estado calculado completo. El grafo repite la operación; no crea un parámetro nuevo por cada paso.</p>
  </Widget>;
}
