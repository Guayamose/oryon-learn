import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Segmented, Select, Widget, num } from '@/widgets/kit';

type Stage = 'datos' | 'pre' | 'mid' | 'contexto' | 'sft' | 'dpo' | 'rl' | 'eval';
type Measure = 'tokens' | 'flops';
const stages: { id: Stage; label: string; tokens?: number; note: string }[] = [
 {id:'datos', label:'Datos y tokenizador', note:'Selección, filtrado, deduplicación y tokenización preparan los datos. Aquí no se asigna un coste de entrenamiento publicado.'},
 {id:'pre', label:'Preentrenamiento', tokens:5.5e12, note:'Olmo 3 Base 32B: 5,5 billones de tokens de entrenamiento, según la tabla 35. Son tokens procesados, no documentos únicos.'},
 {id:'mid', label:'Mid-training', tokens:200e9, note:'Dos ejecuciones paralelas de 100 000 millones de tokens, con orden distinto, se combinan por promedio de pesos. La suma representa el trabajo de ambas ramas, no una secuencia de 200 000 millones en un solo modelo.'},
 {id:'contexto', label:'Contexto largo', tokens:100e9, note:'Extensión a contexto largo de 100 000 millones de tokens; su atención a secuencias largas puede alterar el coste por token.'},
 {id:'sft', label:'SFT', tokens:45.2e9, note:'Olmo 3 Think 32B: 45 200 millones de tokens en SFT, tabla 47. Hay barrido de tasas y mezcla de checkpoints; esta cifra describe la configuración de entrenamiento, no todos los ensayos del proyecto.'},
 {id:'dpo', label:'Preferencias DPO', note:'La tabla 48 informa 200 000 pares de preferencias y una época para Think 32B; no son tokens y no se convierten en ellos.'},
 {id:'rl', label:'RL con recompensas', note:'La tabla 49 informa 750 pasos para Think 32B, con 128 prompts por lote y grupo de tamaño 8. No se conoce por ello el número real de tokens generados o procesados.'},
 {id:'eval', label:'Evaluación', note:'La evaluación se repite entre etapas y puede costar recursos considerables. No se atribuye aquí un número que el artículo no proporciona por etapa.'},
];
const estimates: Partial<Record<Stage, number>> = {pre:6*32e9*5.5e12,mid:6*32e9*200e9};
const source='https://arxiv.org/html/2512.13961';
const magnitude=(n:number)=>`${num(n/10**Math.floor(Math.log10(n)),2)} × 10^${Math.floor(Math.log10(n))}`;

export default function LLMLifecycleComputeMap({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [measure,setMeasure]=useState<Measure>('tokens'),[stage,setStage]=useState<Stage>('pre');
 const current=stages.find(s=>s.id===stage)!;
 const value=(s:typeof stages[number])=>measure==='tokens'?s.tokens:estimates[s.id];
 const min=measure==='tokens'?9:21, max=measure==='tokens'?13:25;
 return <Widget locale={locale} layout="bottom" hint={tr("Selecciona una etapa y cambia entre tokens y una estimación de FLOPs para ver qué se puede comparar.")} onReset={()=>{setMeasure('tokens');setStage('pre');}} controls={<>
  <Segmented label={tr("Magnitud")} value={measure} onChange={setMeasure} options={[{value:'tokens',label:'Tokens'},{value:'flops',label:tr("FLOPs estimados")}]}/>
  <Select label={tr("Etapa")} value={stage} onChange={setStage} options={stages.map(s=>({value:s.id,label:tr(s.label)}))}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Etapa elegida")}{""}</span><br/><strong>{tr(current.label)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{measure==='tokens'?tr("Tokens procesados"):tr("FLOPs aproximados")}</span><br/><strong>{value(current)?magnitude(value(current)!):tr("Sin dato comparable")}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Olmo 3 32B Think: cada fila es una etapa del ciclo; la longitud de la barra representa su orden de magnitud, no su duración. Pulsa una etapa para examinar qué se contó.")}{""}</p>
  <div aria-hidden="true" style={{display:'flex',justifyContent:'space-between',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{Array.from({length:max-min+1},(_,i)=><span key={i}>10<sup>{min+i}</sup></span>)}</div>
  <div style={{display:'grid',gap:'.5rem'}}>{stages.map(s=>{const v=value(s), width=v?Math.max(1,Math.min(100,(Math.log10(v)-min)/(max-min)*100)):0;return <button key={s.id} type="button" onClick={()=>setStage(s.id)} aria-pressed={stage===s.id} style={{textAlign:'left',padding:'.55rem',border:`1px solid ${stage===s.id?'var(--viz-1)':'var(--line)'}`,borderRadius:'.45rem',background:'var(--surface)',color:'var(--ink)',cursor:'pointer'}}><div style={{display:'flex',justifyContent:'space-between',gap:'.4rem',flexWrap:'wrap'}}><strong>{tr(s.label)}</strong><span>{v?magnitude(v):tr("Sin dato comparable")}</span></div><div style={{height:'.45rem',marginTop:'.4rem',background:'var(--line)',borderRadius:'.3rem'}}>{v&&<div style={{width:`${width}%`,height:'100%',background:'var(--viz-1)',borderRadius:'.3rem'}}/>}</div></button>})}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{tr(current.note)}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("En FLOPs se muestra solamente la aproximación")}{" "}<a href="https://arxiv.org/abs/2001.08361">6ND</a> {" "}{tr("para preentrenamiento y mid-training, con N = 32 000 millones de parámetros nominales y D = tokens procesados. No es un contador medido y omite detalles de atención, longitud y cómputo auxiliar. No se estima la extensión larga ni SFT, DPO o RL con esta regla: sus costes y operaciones difieren. Un token en una etapa no equivale necesariamente al mismo cómputo en otra.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Las cifras proceden del")}{" "}<a href={`${source}#A1.T35`}>{""}{tr("informe Olmo 3, tabla 35")}{""}</a>, <a href={`${source}#A6.T47`}>{""}{tr("tabla 47")}{""}</a> {" "}{tr("y tablas 48-49. Su sección 2.4 indica aproximadamente 47 días para las etapas base y 9 para postentrenamiento, incluyendo barridos y evaluación: no equivalen a FLOPs de una única ejecución. La receta SFT, DPO y RL deriva de la línea")}{" "}<a href="https://arxiv.org/abs/2411.15124">Tülu 3</a>{""}{tr("; no se mezclan sus conteos con este modelo.")}{""}</p>
 </Widget>;
}
