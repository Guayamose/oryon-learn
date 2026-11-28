import { useEffect, useState } from 'react';
import { Widget, Select, Slider, Readout, Legend, pct, r2, useWidth } from '@/widgets/kit';

export type LanguageFrame = {agent:number[]; object:number[]; angle:number; coverage:number; phase:number};
export type LanguageEpisode = {model:string; instruction:string; seed:number; success:boolean; frames:LanguageFrame[]};
export type LanguageStat = {model:string; instruction:string; successes:number; total:number; wilson95:[number,number]};
const contour: [number,number][] = [[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]];
function polygon(x:number,y:number,angle:number) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return contour.map(([a,b])=>`${r2(x+c*a-s*b)},${r2(512-y-s*a-c*b)}`).join(' ');
}

type RolloutData = {episodes:LanguageEpisode[]; statistics:LanguageStat[]};
const instructionEn: Record<string, string> = {
  'Empuja la T hasta la meta azul': 'Push the T to the blue target',
  'Empuja la T hasta la meta naranja': 'Push the T to the orange target',
  'Lleva la T al objetivo azul': 'Take the T to the blue target',
  'Lleva la T al objetivo naranja': 'Take the T to the orange target',
  'Primero empuja la T a la meta azul y después a la naranja': 'First push the T to the blue target, then to the orange target',
  'Primero empuja la T a la meta naranja y después a la azul': 'First push the T to the orange target, then to the blue target',
};
const modelEn: Record<string, string> = { 'SmolVLA ajustado': 'Fine-tuned SmolVLA', 'Difusión textual': 'Textual diffusion' };

/** Carga los episodios reales solo cuando el lector alcanza la figura. */
export default function LanguageRollouts({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [data,setData]=useState<RolloutData|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/data/p13/l09/language_rollouts.json',{signal:controller.signal})
      .then(r=>{if(!r.ok)throw new Error('No se pudieron cargar los episodios');return r.json();})
      .then((value:RolloutData)=>{
        if(!Array.isArray(value.episodes)||value.episodes.length!==54 ||
           !Array.isArray(value.statistics)||value.statistics.length!==18)throw new Error('Datos incompletos');
        setData(value);
      }).catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[]);
  if(error)return <p>{en ? 'Rollouts could not be loaded. Reload the page to try again.' : 'No se pudieron cargar los despliegues. Recarga la página para intentarlo de nuevo.'}</p>;
  if(!data)return <p>{en ? 'Loading recorded rollouts…' : 'Cargando despliegues registrados…'}</p>;
  return <LanguageRolloutsReady episodes={data.episodes} statistics={data.statistics} locale={locale} />;
}

/** Reconstruye estados reales de episodios condicionados por una instrucción. */
function LanguageRolloutsReady({episodes,statistics,locale}:RolloutData & {locale:'es'|'en'}) {
  const en = locale === 'en';
  const models=Array.from(new Set(episodes.map(e=>e.model)));
  const instructions=Array.from(new Set(episodes.map(e=>e.instruction)));
  const seeds=Array.from(new Set(episodes.map(e=>e.seed))).sort((a,b)=>a-b);
  const [model,setModel]=useState(models[0]); const [instruction,setInstruction]=useState(instructions[0]);
  const [seed,setSeed]=useState(String(seeds[0])); const [step,setStep]=useState(0);
  const [ref,width]=useWidth<HTMLDivElement>(480,240);
  const episode=episodes.find(e=>e.model===model && e.instruction===instruction && e.seed===Number(seed));
  const stat=statistics.find(s=>s.model===model && s.instruction===instruction);
  const index=Math.min(step,Math.max(0,(episode?.frames.length??1)-1)); const f=episode?.frames[index];
  return <Widget hint={en ? 'Fix a scene and change instruction or model; observe the recorded state.' : 'Fija una escena y cambia la instrucción o el modelo; observa el estado registrado.'} onReset={()=>{setModel(models[0]);setInstruction(instructions[0]);setSeed(String(seeds[0]));setStep(0);}}
    controls={<><Select label={en ? 'Model' : 'Modelo'} value={model} onChange={v=>{setModel(v);setStep(0);}} options={models.map(v=>({value:v,label:en ? (modelEn[v] ?? v) : v}))} />
      <Select label={en ? 'Instruction' : 'Instrucción'} value={instruction} onChange={v=>{setInstruction(v);setStep(0);}} options={instructions.map(v=>({value:v,label:en ? (instructionEn[v] ?? v) : v}))} />
      <p aria-live="polite" style={{fontSize:'0.8rem',lineHeight:1.4,whiteSpace:'normal',overflowWrap:'anywhere',color:'var(--ink-2)',margin:'0'}}>{en ? 'Original instruction: ' : ''}<span lang="es">{instruction}</span></p>
      <Select label={en ? 'Seed' : 'Semilla'} value={seed} onChange={v=>{setSeed(v);setStep(0);}} options={seeds.map(v=>({value:String(v),label:String(v)}))} />
      <Slider label={en ? 'Recorded step' : 'Paso registrado'} value={index} min={0} max={Math.max(1,(episode?.frames.length??1)-1)} step={1} onChange={setStep} /></>}
    readouts={<><Readout label={en ? 'Episode success' : 'Éxito del episodio'} value={episode?(episode.success?(en ? 'Yes' : 'Sí'):'No'):(en ? 'No record' : 'Sin registro')} />
      <Readout label={en ? 'Aggregate success' : 'Éxito agregado'} value={stat?`${stat.successes}/${stat.total} (${pct(stat.successes/stat.total)})`:(en ? 'No record' : 'Sin registro')} />
      <Readout label="Wilson 95 %" value={stat?`[${pct(stat.wilson95[0])}, ${pct(stat.wilson95[1])}]`:(en ? 'No record' : 'Sin registro')} />
      <Readout label={en ? 'Active target coverage' : 'Cobertura de la meta activa'} value={f?pct(f.coverage):(en ? 'No record' : 'Sin registro')} />
      <Readout label={en ? 'Stage' : 'Etapa'} value={f?(f.phase===0?(en ? 'First or only' : 'Primera o única'):(en ? 'Second' : 'Segunda')):(en ? 'No record' : 'Sin registro')} /></>}>
    <Legend items={[{label:en ? 'Blue target' : 'Meta azul',color:'var(--viz-1)',kind:'line'},{label:en ? 'Orange target' : 'Meta naranja',color:'var(--viz-2)',kind:'line'},{label:en ? 'Object' : 'Objeto',color:'var(--viz-7)',kind:'line'},{label:en ? 'Pusher' : 'Empujador',color:'var(--viz-8)',kind:'dot'}]} />
    <div ref={ref} style={{width:'min(100%, 440px)',minWidth:0,margin:'0 auto'}}><svg width={width} height={width} viewBox="0 0 512 512" role="img" aria-label={en ? 'Recorded state with two targets' : 'Estado registrado con dos metas'}>
      <rect x="0" y="0" width="512" height="512" fill="var(--viz-surface)" stroke="var(--viz-grid)" />
      <polygon points={polygon(190,190,Math.PI/4)} fill="var(--viz-1)" fillOpacity="0.22" stroke="var(--viz-1)" strokeWidth="3" />
      <polygon points={polygon(320,320,Math.PI/4)} fill="var(--viz-2)" fillOpacity="0.22" stroke="var(--viz-2)" strokeWidth="3" />
      {f && <><polygon points={polygon(f.object[0],f.object[1],f.angle)} fill="var(--viz-7)" fillOpacity="0.45" stroke="var(--viz-7)" strokeWidth="3" />
        <circle cx={r2(f.agent[0])} cy={r2(512-f.agent[1])} r="15" fill="var(--viz-8)" /></>}
    </svg></div>
  </Widget>;
}
