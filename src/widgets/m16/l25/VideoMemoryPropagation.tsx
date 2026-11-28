import { useEffect, useMemo, useState } from 'react';
import { Button, Legend, Readout, Slider, Toggle, Widget, num, r2 } from '@/widgets/kit';
import { FINAL_FRAME, OBJECT_HALF, OCCLUDER, simulateVideoMemory, type Status } from './VideoMemoryModel';

const statusText: Record<Status, string> = {
  prompt: 'Prompt inicial', observada: 'Asociación correcta', oculta: 'Observación bloqueada',
  'sin-asociar': 'Visible, fuera del radio', caducada: 'Memoria caducada',
};

export default function VideoMemoryPropagation({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const enStatus: Record<Status,string> = {prompt:'Initial prompt',observada:'Correct association',oculta:'Observation blocked','sin-asociar':'Visible, outside radius',caducada:'Memory expired'};
  const labels = en ? enStatus : statusText;
  const [memory, setMemory] = useState(true), [occluder, setOccluder] = useState(true);
  const [jump, setJump] = useState(0), [gate, setGate] = useState(7), [horizon, setHorizon] = useState(6);
  const [frame, setFrame] = useState(0), [playing, setPlaying] = useState(false);
  const history = useMemo(() => simulateVideoMemory(memory, occluder, jump, gate, horizon), [memory, occluder, jump, gate, horizon]);
  const current = history[frame];
  useEffect(() => {
    if (!playing) return;
    if (frame >= FINAL_FRAME) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setFrame(value => value + 1), 650);
    return () => window.clearTimeout(timer);
  }, [playing, frame]);
  const reset = () => { setMemory(true); setOccluder(true); setJump(0); setGate(7); setHorizon(6); setFrame(0); setPlaying(false); };
  const play = () => { if (frame >= FINAL_FRAME) setFrame(0); setPlaying(!playing); };
  const inView = current.prediction && current.prediction.x >= 0 && current.prediction.x <= 100 && current.prediction.y >= 0 && current.prediction.y <= 70;
  return <Widget layout="bottom" ariaLabel={en?"Geometric temporal memory simulation":"Simulación geométrica de memoria temporal"} onReset={reset}
    hint={en?"Toggle memory and occlusion, move through the sequence and try a jump on reappearance.":"Activa o desactiva la memoria y la oclusión, recorre la secuencia y prueba un salto al reaparecer."}
    controls={<>
      <Toggle label={en?"Use two observations and extrapolate velocity":"Usar dos observaciones y extrapolar velocidad"} checked={memory} onChange={setMemory}/>
      <Toggle label={en?"Enable obstacle":"Activar obstáculo"} checked={occluder} onChange={setOccluder}/>
      <Slider label={en?"Vertical jump from frame 10":"Salto vertical desde el fotograma 10"} min={0} max={18} step={1} value={jump} onChange={setJump}/>
      <Slider label={en?"Association radius":"Radio de asociación"} min={5} max={20} step={1} value={gate} onChange={setGate}/>
      {memory && <Slider label={en?"Maximum memory duration, frames":"Duración máxima de memoria, fotogramas"} min={1} max={8} step={1} value={horizon} onChange={setHorizon}/>}
      <Slider label={en?"Frame":"Fotograma"} min={0} max={FINAL_FRAME} step={1} value={frame} onChange={value=>{setPlaying(false);setFrame(value);}}/>
      <Button onClick={play}>{playing ? (en?"Pause":"Pausar") : (en?"Play":"Reproducir")}</Button>
    </>}
    readouts={<>
      <Readout label={en?"Frame":"Fotograma"} value={`${frame} / ${FINAL_FRAME}`}/>
      <Readout label={en?"Status":"Estado"} value={labels[current.status]}/>
      <Readout label={en?"Last observation":"Última observación"} value={`t=${current.memory[current.memory.length-1].frame}`}/>
      <Readout label={en?"Distance to prediction":"Distancia a la predicción"} value={current.distance === null ? (en?"Not comparable":"No comparable") : num(current.distance,2)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Deterministic geometric simulation, without images or SAM 2 results. The square is the true object; the cross marks the position predicted by this rule. The obstacle blocks observation when it intersects the square, even partially.</> : <>Simulación geométrica determinista, sin imágenes ni resultados de SAM 2. El cuadrado es el objeto verdadero; la cruz marca la posición prevista por esta regla. El obstáculo bloquea la observación cuando intersecta el cuadrado, incluso parcialmente.</>}</p>
    <svg viewBox="0 0 100 70" role="img" aria-label={en ? `Frame ${frame}: ${labels[current.status]}; object at ${num(current.truth.x,1)}, ${num(current.truth.y,1)}. ${current.prediction ? `Prediction ${num(current.prediction.x,1)}, ${num(current.prediction.y,1)}.` : "No active prediction."}` : `Fotograma ${frame}: ${labels[current.status]}; objeto en ${num(current.truth.x,1)}, ${num(current.truth.y,1)}. ${current.prediction ? `Predicción ${num(current.prediction.x,1)}, ${num(current.prediction.y,1)}.` : "Sin predicción activa."}`} style={{display:'block',width:'100%',height:'auto',maxWidth:680,background:'var(--surface-2)',border:'1px solid var(--line)'}}>
      <rect x={current.truth.x-OBJECT_HALF} y={current.truth.y-OBJECT_HALF} width={2*OBJECT_HALF} height={2*OBJECT_HALF} fill="var(--viz-1)"/>
      {occluder && <rect x={OCCLUDER.x1} y={OCCLUDER.y1} width={OCCLUDER.x2-OCCLUDER.x1} height={OCCLUDER.y2-OCCLUDER.y1} fill="var(--surface-3)" stroke="var(--ink-2)" strokeWidth=".5"/>}
      {inView && current.prediction && <g stroke="var(--viz-2)" strokeWidth="1.4"><line x1={r2(current.prediction.x-2.5)} y1={current.prediction.y} x2={r2(current.prediction.x+2.5)} y2={current.prediction.y}/><line x1={current.prediction.x} y1={r2(current.prediction.y-2.5)} x2={current.prediction.x} y2={r2(current.prediction.y+2.5)}/></g>}
    </svg>
    <Legend items={[{label:(en?"True object":"Objeto verdadero"),color:'var(--viz-1)'},{label:(en?"Position prediction":"Predicción de posición"),color:'var(--viz-2)'},{label:(en?"Obstacle":"Obstáculo"),color:'var(--ink-2)'}]}/>
    <p aria-live="polite" style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Frame {frame}: {labels[current.status].toLowerCase()}. {current.prediction ? `Prediction (${num(current.prediction.x,1)}, ${num(current.prediction.y,1)}).` : "No active prediction."} {current.prediction && !inView ? "The prediction lies outside the drawing." : ""}</> : <>Fotograma {frame}: {labels[current.status].toLowerCase()}. {current.prediction ? `Predicción (${num(current.prediction.x,1)}, ${num(current.prediction.y,1)}).` : 'No hay predicción activa.'} {current.prediction && !inView ? 'La predicción queda fuera del dibujo.' : ''}</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:5}} aria-label={en?"Status of each frame":"Estado de cada fotograma"}>{history.map(item=><button key={item.frame} type="button" aria-label={`${en ? "Frame" : "Fotograma"} ${item.frame}: ${labels[item.status]}`} aria-pressed={item.frame===frame} onClick={()=>{setPlaying(false);setFrame(item.frame);}} style={{minWidth:36,minHeight:36,border:`${item.frame===frame?2:1}px solid ${item.frame===frame?'var(--accent)':'var(--line)'}`,borderRadius:5,background:item.hidden?'var(--surface-3)':'var(--surface)',color:'var(--ink)',cursor:'pointer'}}>{item.frame}</button>)}</div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Stored frames: {current.memory.map(item=>`t=${item.frame} (${num(item.x,1)}, ${num(item.y,1)})`).join(" · ")}. Gray in the sequence marks frames whose observation is blocked. Buttons allow jumping to each one.</> : <>Fotogramas guardados: {current.memory.map(item=>`t=${item.frame} (${num(item.x,1)}, ${num(item.y,1)})`).join(' · ')}. El gris de la secuencia marca los fotogramas cuya observación queda bloqueada. Los botones permiten saltar a cada uno.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Exact rules: the true center is (12 + 5t, 32 + jump), with the jump applied from t=10. At t=0 a correct prompt is given. Without additional memory the last associated position is predicted. With memory, the last two associations are stored and their mean velocity extrapolated; with only one, velocity is zero. A visible observation is associated if its Euclidean distance to the prediction is at most the radius. If more frames have elapsed since the last association than the selected duration, the memory prediction expires and cannot recover without a new prompt, represented here by resetting.</> : <>Reglas exactas: el centro verdadero es (12 + 5t, 32 + salto) y el salto se aplica desde t=10. En t=0 se da un prompt correcto. Sin memoria adicional se predice la última posición asociada. Con memoria se guardan las dos últimas asociaciones y se extrapola su velocidad media; si solo hay una, la velocidad es cero. Una observación visible se asocia si su distancia euclídea a la predicción es menor o igual que el radio. Si transcurren más fotogramas desde la última asociación que la duración elegida, la predicción con memoria caduca y no se recupera sin un nuevo prompt, que aquí se representa reiniciando.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>This rule does not model SAM 2 attention, encoders or masks; tracking without memory also retains its last position. There are no distractors or noise, and observations, when associated, are perfect. Extrapolation can fail after a jump or long occlusion. The simulation illustrates assumptions and does not demonstrate real recovery.</> : <>Esta regla no modela atención, codificadores ni máscaras de SAM 2; el seguimiento sin memoria también conserva su última posición. No hay distractores ni ruido y la observación, cuando se asocia, es perfecta. La extrapolación puede fallar ante un salto o una oclusión larga. La simulación ilustra supuestos, no demuestra recuperación real.</>}</p>
  </Widget>;
}
