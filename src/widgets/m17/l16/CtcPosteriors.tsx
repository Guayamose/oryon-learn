import { useState } from 'react';
import { Readout, Select, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import ctcShortReal from './ctc-short-real.json';

type Stage = { epoch: number; target: number[]; greedy: number[]; posterior: number[][] };
export type CtcStages = { source: string; seed: number; short: boolean; blank_class: number; class_mapping: string; stages: Stage[] };

// Se admiten exclusivamente informes con las dimensiones y clases del laboratorio.
// Sin salida auténtica no existe un conjunto de ejemplo ni una curva de relleno.
export function valid(data: CtcStages): boolean {
  if (!data || data.source !== 'MNIST validación' || !Number.isInteger(data.seed) || typeof data.short !== 'boolean' || data.blank_class !== 0 ||
      data.class_mapping !== 'dígito = clase − 1' || !Array.isArray(data.stages) || !data.stages.length) return false;
  const first = data.stages[0];
  if (!first || !Array.isArray(first.posterior) || first.posterior.length < 2 || !Array.isArray(first.target)) return false;
  return data.stages.every((stage, index) => !!stage && Number.isInteger(stage.epoch) && stage.epoch >= 0 &&
    (index === 0 || stage.epoch > data.stages[index - 1].epoch) &&
    Array.isArray(stage.target) && stage.target.every((d, i) => Number.isInteger(d) && d >= 0 && d <= 9 && d === first.target[i]) &&
    stage.target.length === first.target.length && Array.isArray(stage.greedy) &&
    stage.greedy.every(d => Number.isInteger(d) && d >= 0 && d <= 9) &&
    Array.isArray(stage.posterior) && stage.posterior.length === first.posterior.length &&
    stage.posterior.every(row => Array.isArray(row) && row.length === 11 && row.every(p => Number.isFinite(p) && p >= 0 && p <= 1) &&
      Math.abs(row.reduce((a,b) => a+b, 0) - 1) < 1e-4));
}

export function collapse(values: number[]): number[] {
  const result: number[] = [];
  let previous = -1;
  for (const value of values) {
    if (value !== previous && value !== 0) result.push(value - 1);
    previous = value;
  }
  return result;
}

export default function CtcPosteriors({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const data = ctcShortReal as CtcStages;
  if (!valid(data)) return <p role="alert">{en?"There is no valid CTC posterior report. Run the local lab and load its genuine output.":"No hay un informe válido de posteriores CTC. Ejecuta el laboratorio local y carga su salida auténtica."}</p>;
  return <ValidPosteriors data={data} en={en}/>;
}

function ValidPosteriors({data,en}: {data: CtcStages; en:boolean}) {
  const initialDigit=String(data.stages[0].target[0] ?? 0);
  const [stageIndex, setStageIndex] = useState(0), [digit, setDigit] = useState(initialDigit), [frame, setFrame] = useState(0);
  const stage = data.stages[stageIndex], digitClass = Number(digit) + 1, T = stage.posterior.length;
  const argmax = stage.posterior.map(row => row.reduce((best, p, i) => p > row[best] ? i : best, 0));
  const decoded = collapse(argmax);
  const storedMatches = decoded.length === stage.greedy.length && decoded.every((value,i) => value === stage.greedy[i]);
  const x = (t: number) => r2(42 + 370 * t / (T - 1)), y = (p: number) => r2(215 - 180 * p);
  const line = (label: number) => stage.posterior.map((row,t) => `${x(t)},${y(row[label])}`).join(' ');
  const reset = () => { setStageIndex(0); setDigit(initialDigit); setFrame(0); };
  return <Widget layout="bottom" ariaLabel={en?"CTC posteriors by training stage":"Posteriores CTC por etapa de entrenamiento"} onReset={reset}
    hint={en?"Compare blank with a digit and move through frames of the same validation sequence.":"Compara el blanco con un dígito y recorre los fotogramas de la misma secuencia de validación."}
    controls={<>
      {data.stages.length > 1 && <Slider label={en?"Recorded stage":"Etapa registrada"} min={0} max={data.stages.length - 1} step={1} value={stageIndex} onChange={setStageIndex} format={i => `${en ? "Epoch" : "Época"} ${data.stages[i].epoch}`} />}
      <Select<string> label={en?"Digit to compare with blank":"Dígito que comparar con el blanco"} value={digit} onChange={setDigit} options={Array.from({length:10}, (_,i) => ({value:String(i), label:String(i)}))}/>
      <Slider label={en?"Frame":"Fotograma"} min={0} max={T - 1} step={1} value={frame} onChange={setFrame} format={value => `${value + 1} / ${T}`}/>
    </>}
    readouts={<><Readout label={en?"Epoch":"Época"} value={String(stage.epoch)}/><Readout label={en?"Blank at frame":"Blanco en el fotograma"} value={pct(stage.posterior[frame][0], 1)}/><Readout label={en ? `Digit ${digit} at frame` : `Dígito ${digit} en el fotograma`} value={pct(stage.posterior[frame][digitClass], 1)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Genuine lab output: {en && data.source === "MNIST validación" ? "MNIST validation" : data.source}, seed {data.seed}; {data.short ? "short verification run" : "full run"}. The same sequence is recorded at every stage; the short run does not demonstrate learning.</> : <>Salida auténtica del laboratorio: {data.source}, semilla {data.seed}; {data.short ? 'ejecución corta de verificación' : 'ejecución completa'}. La misma secuencia se registra en todas las etapas; la ejecución corta no demuestra aprendizaje.</>}</p>
    <svg viewBox="0 0 440 260" role="img" aria-label={en ? `Blank and digit ${digit} probabilities across ${T} frames at epoch ${stage.epoch}` : `Probabilidad del blanco y del dígito ${digit} para ${T} fotogramas en la época ${stage.epoch}`} style={{display:'block',width:'100%',height:'auto',maxWidth:680}}>
      {[0,.5,1].map(p => <g key={p}><line x1="42" x2="412" y1={y(p)} y2={y(p)} stroke="var(--line)"/><text x="35" y={r2(y(p)+4)} textAnchor="end" fontSize="13" fill="var(--ink-2)">{num(p,1)}</text></g>)}
      <polyline points={line(0)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5"/>
      <polyline points={line(digitClass)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" strokeDasharray="7 3"/>
      <line x1={x(frame)} x2={x(frame)} y1="35" y2="215" stroke="var(--ink-2)" strokeDasharray="4 4"/>
      <circle cx={x(frame)} cy={y(stage.posterior[frame][0])} r="4" fill="var(--viz-1)"/><rect x={x(frame)-4} y={y(stage.posterior[frame][digitClass])-4} width="8" height="8" fill="var(--viz-2)"/>
      <text x="42" y="235" fontSize="13" fill="var(--ink-2)">1</text><text x="412" y="235" textAnchor="end" fontSize="13" fill="var(--ink-2)">{T}</text><text x="227" y="254" textAnchor="middle" fontSize="14" fill="var(--ink)">{en?"Frame":"Fotograma"}</text>
    </svg>
    <p style={{fontSize:'var(--text-sm)'}}>{en ? <><span style={{color:"var(--viz-1)"}}>●</span> Blank: solid curve and circle. <span style={{color:"var(--viz-2)",marginLeft:12}}>■</span> Digit {digit}: dashed curve and square. The vertical dotted line marks the selected frame.</> : <><span style={{color:'var(--viz-1)'}}>●</span> Blanco: curva continua y círculo. <span style={{color:'var(--viz-2)',marginLeft:12}}>■</span> Dígito {digit}: curva discontinua y cuadrado. La línea vertical punteada señala el fotograma seleccionado.</>}</p>
    <p aria-live="polite" style={{fontSize:'var(--text-sm)'}}>{en ? <><strong>Target:</strong> {stage.target.join(" ") || "empty"}. <strong>Greedy collapse:</strong> {decoded.join(" ") || "empty"}. <strong>Frame argmax:</strong> {argmax[frame] === 0 ? "blank" : `digit ${argmax[frame]-1}`}.</> : <><strong>Objetivo:</strong> {stage.target.join(' ') || 'vacío'}. <strong>Colapso voraz:</strong> {decoded.join(' ') || 'vacío'}. <strong>Argmax de este fotograma:</strong> {argmax[frame] === 0 ? 'blanco' : `dígito ${argmax[frame]-1}`}.</>}</p>
    {!storedMatches && <p role="alert">{en?"The saved decoding differs from that calculated from probabilities. Check the report before using it.":"La decodificación guardada no coincide con la calculada a partir de las probabilidades. Revisa el informe antes de usarlo."}</p>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The curves are conditional frame probabilities, not true alignments. CTC can concentrate mass on blank, but these data do not guarantee this or that peaks correspond to a correct reading. Collapsing the best path is not equivalent to summing all path probabilities for each transcription.</> : <>Las curvas son probabilidades condicionadas por fotograma, no alineamientos verdaderos. CTC puede concentrar masa en el blanco, pero estos datos no garantizan que eso ocurra ni que los picos correspondan a una lectura correcta. Colapsar el mejor camino no equivale a sumar las probabilidades de todos los caminos para cada transcripción.</>}</p>
  </Widget>;
}
