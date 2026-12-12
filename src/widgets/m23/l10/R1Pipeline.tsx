import { useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout } from '@/widgets/kit';

const zero=[
  ['Modelo base','DeepSeek-V3-Base es el punto de partida.'],
  ['Refuerzo directo','GRPO con recompensas verificables de corrección y formato.'],
  ['R1-Zero','El artículo describe razonamientos largos y problemas de legibilidad y mezcla de idiomas.'],
];
const r1=[
  ['Arranque en frío','Miles de trazas largas y legibles ajustan el modelo base antes del refuerzo.'],
  ['Refuerzo de razonamiento','Se optimiza con tareas verificables y una señal de consistencia del idioma.'],
  ['Rechazo y SFT','Se generan y filtran razonamientos y se incorporan datos de otras tareas.'],
  ['Refuerzo general','Una etapa posterior incorpora utilidad e inocuidad para otras situaciones.'],
  ['Destilación','Las trazas del modelo grande ajustan modelos densos menores; es una rama posterior.'],
];
const zeroEn=[
  ['Base model','DeepSeek-V3-Base is the starting point.'],
  ['Direct reinforcement','GRPO with verifiable correctness and format rewards.'],
  ['R1-Zero','The paper describes long reasoning and problems with readability and language mixing.'],
];
const r1En=[
  ['Cold start','Thousands of long, readable traces fine-tune the base model before reinforcement.'],
  ['Reasoning reinforcement','Optimization uses verifiable tasks and a language-consistency signal.'],
  ['Rejection and SFT','Reasoning traces are generated and filtered, then combined with data from other tasks.'],
  ['General reinforcement','A later stage adds helpfulness and harmlessness for other situations.'],
  ['Distillation','The large model’s traces fine-tune smaller dense models; this is a later branch.'],
];
/** Etapas publicadas de R1-Zero y R1, sin atribuir causalidad a etapas no ablacionadas. */
export default function R1Pipeline({locale='es'}:{locale?:'es'|'en'}){
  const [mode,setMode]=useState<'zero'|'r1'>('r1'),[step,setStep]=useState(0),[omit,setOmit]=useState(false);
  const en=locale==='en';
  const rows=mode==='r1'?(en?r1En:r1):(en?zeroEn:zero);const row=rows[step];
  return <Widget locale={locale} hint={en?'Switch recipes and explore the stages. A diagram does not demonstrate the causal effect of removing a stage.':'Cambia de receta y recorre las etapas. Un diagrama no demuestra el efecto causal de eliminar una etapa.'} onReset={()=>{setMode('r1');setStep(0);setOmit(false);}}
    controls={<><Segmented label={en?'Recipe':'Receta'} value={mode} onChange={v=>{setMode(v);setStep(0);setOmit(false)}} options={[{value:'zero',label:'R1-Zero'},{value:'r1',label:'R1'}]}/><Slider label={en?'Stage':'Etapa'} value={step} min={0} max={rows.length-1} step={1} onChange={setStep}/><Toggle label={en?'Imagine omitting a stage':'Imaginar etapa omitida'} checked={omit} onChange={setOmit}/></>}
    readouts={<Readout label={en?'Selected stage':'Etapa seleccionada'} value={`${step+1} / ${rows.length}`}/> }>
    <ol style={{listStyle:'none',padding:'1rem',margin:0,display:'flex',flexWrap:'wrap',gap:'.5rem'}}>{rows.map((x,i)=><li key={x[0]} style={{border:'1px solid var(--line)',borderRadius:'var(--r-sm)',padding:'.4rem .6rem',background:i===step?'var(--accent-soft)':'var(--surface)',color:'var(--ink)'}}>{i+1}. {x[0]}</li>)}</ol>
    <div style={{padding:'0 1rem 1rem'}}><strong>{row[0]}</strong><p style={{color:'var(--ink-2)'}}>{row[1]}</p>{omit?<p style={{color:'var(--ink-2)'}}>{en?'No comparable ablation of this stage is presented here. This diagram cannot assign a numerical effect to removing it.':'No se presenta aquí una ablación comparable de esta etapa. No puede asignarse un efecto numérico a quitarla a partir de este diagrama.'}</p>:<p style={{color:'var(--ink-2)'}}>{en?'The paper describes this stage; without a comparable ablation we do not attribute a numerical change to removing it.':'El artículo describe esta etapa; sin una ablación comparable no atribuimos un cambio numérico a quitarla.'}</p>}
    {mode==='zero' && step===2 && <p style={{color:'var(--ink-2)'}}>{en?'The paper quotes a real example: ':'El artículo cita un ejemplo real: '}“Wait, wait. Wait. That’s an aha moment I can flag here.” {en?'This is a selected sample, not causal evidence of improvement. The authors report AIME 2024 pass@1 of 15.6% at the start and 77.9% at the end of training. ':'Es una muestra seleccionada, no evidencia causal de mejora. En su entrenamiento, los autores informan de pass@1 en AIME 2024 de 15.6 % al inicio y 77.9 % al final. '}<a href="https://arxiv.org/html/2501.12948v2">{en?'Source: DeepSeek-R1 v2, figure 1 and table 2':'Fuente: DeepSeek-R1 v2, figura 1 y tabla 2'}</a>.</p>}</div>
  </Widget>;
}
