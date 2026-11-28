import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';

type Mode = 'leak' | 'forward' | 'backward';
const TOKENS = [0, 1, 1, 0, 1, 0];

function probability(t: number, mode: Mode, epsilon: number): number {
  const target = TOKENS[t];
  if (mode === 'leak') return 1 - epsilon / 2;
  const context = mode === 'forward' ? TOKENS.slice(0, t) : TOKENS.slice(t + 1);
  const pOne = (context.reduce((sum, value) => sum + value, 0) + .5) / (context.length + 1);
  return target === 1 ? pOne : 1 - pOne;
}

export default function BidirectionalLeakDetector({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [mode, setMode] = useState<Mode>('leak'), [time, setTime] = useState(3), [epsilon, setEpsilon] = useState(.05);
  const t = time - 1, score = probability(t, mode, epsilon);
  const perplexity = Math.exp(-TOKENS.reduce((sum, _, i) => sum + Math.log(probability(i, mode, epsilon)), 0) / TOKENS.length);
  const available = TOKENS.map((_, i) => mode === 'leak' ? i >= t : mode === 'forward' ? i < t : i > t);
  const reset = () => { setMode('leak'); setTime(3); setEpsilon(.05); };
  return <Widget layout="bottom" ariaLabel={en?"Information leakage in a bidirectional model":"Fuga de información en un modelo bidireccional"} onReset={reset}
    hint={en?"Inspect which tokens each direction sees before scoring the target.":"Inspecciona qué tokens ve cada dirección antes de puntuar el objetivo."}
    controls={<>
      <Segmented<Mode> label={en?"Context used by the head":"Contexto usado por la cabeza"} value={mode} onChange={setMode} options={[{ value: 'leak', label: (en?"With leakage":"Con fuga") }, { value: 'forward', label: (en?"Prefix":"Prefijo") }, { value: 'backward', label: (en?"Suffix":"Sufijo") }]} />
      <Slider label={en?"Target position":"Posición objetivo"} min={1} max={TOKENS.length} step={1} value={time} onChange={setTime} />
      {mode === 'leak' && <Slider label={en?"Uniform mixture ε":"Mezcla uniforme ε"} min={.01} max={.2} step={.01} value={epsilon} onChange={setEpsilon} format={v => num(v, 2)} />}
    </>}
    readouts={<>
      <Readout label={en?"Observed target":"Objetivo observado"} value={num(TOKENS[t], 0)} />
      <Readout label={en?"Assigned probability":"Probabilidad asignada"} value={num(score, 4)} />
      <Readout label={en?"Perplexity on this sequence":"Perplejidad en esta secuencia"} value={num(perplexity, 4)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Explicit binary example, not a trained network. The selected box is the target; blue boxes represent information received by the head. In leakage mode, the backward pass includes the target itself and a copy head can consult it.</> : <>Ejemplo binario explícito, no una red entrenada. El recuadro seleccionado es el objetivo; los cuadros azules representan la información que recibe la cabeza. En el modo con fuga, el recorrido inverso incluye el propio objetivo y una cabeza de copia puede consultarlo.</>}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {TOKENS.map((token, i) => <div key={i} style={{ minWidth: 42, border: `2px solid ${i === t ? 'var(--viz-2)' : 'var(--line)'}`, background: available[i] ? 'var(--viz-1)' : 'var(--surface)', color: available[i] ? 'var(--surface)' : 'var(--ink)', borderRadius: 5, padding: '6px 4px', textAlign: 'center' }}><strong>{token}</strong><div style={{ fontSize: 'var(--text-xs)' }}>t={i + 1}</div></div>)}
    </div>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{mode === 'leak' ? (en?"The head copies the visible target and mixes ε from a uniform distribution: its low perplexity is not a valid prediction evaluation.":"La cabeza copia el objetivo visible y mezcla ε de una distribución uniforme: su baja perplejidad no es una evaluación válida de predicción.") : mode === 'forward' ? (en?"Only the strict prefix is consulted; this conditional is valid for forward prediction.":"Solo se consulta el prefijo estricto; este condicional es válido para predecir hacia delante.") : (en?"Only the strict suffix is consulted; this conditional works for a backward model, not for forward generation without knowing the future.":"Solo se consulta el sufijo estricto; este condicional sirve para un modelo hacia atrás, no para generar hacia delante sin conocer el futuro.")}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>For leakage-free contexts we use a didactic counting rule: p(1)=(number of ones+0.5)/(length+1). Both directions of a biLM can be trained with separate shifted objectives. Concatenating their states to label a full sequence does not turn their product into a single forward autoregressive factorization.</> : <>Para los contextos sin fuga usamos una regla didáctica de recuentos: p(1)=(número de unos+0,5)/(longitud+1). Los dos sentidos de un biLM pueden entrenarse con objetivos desplazados separados. Concatenar sus estados para etiquetar una secuencia completa no convierte su producto en una única factorización autoregresiva hacia delante.</>}</p>
  </Widget>;
}
