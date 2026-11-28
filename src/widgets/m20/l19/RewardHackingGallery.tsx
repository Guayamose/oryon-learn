import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {Select,Slider,Widget,num} from '@/widgets/kit';

type Item={prompt_id:string; prompt:string; response:string; step:number; proxy:string; beta:number; training_seed:number; run_id:string;
 proxy_score:number; judge_margin:number; baseline:string; ended_with:string};
type Report={quick:boolean; provenance:string; gallery:Item[]};
const files=import.meta.glob('./overoptimization-results*.json',{eager:true,import:'default'}) as Record<string,Report>;
const report=Object.values(files)[0];

export default function RewardHackingGallery({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [prompt,setPrompt]=useState(''),[run,setRun]=useState(''),[index,setIndex]=useState(0);
 const ids=useMemo(()=>Array.from(new Set((report?.gallery??[]).map(x=>x.prompt_id))),[]);
 const current=ids.includes(prompt)?prompt:ids[0];
 const key=(x:Item)=>`${x.proxy} · semilla ${x.training_seed} · ${x.run_id}`;
 const runs=Array.from(new Set((report?.gallery??[]).filter(x=>x.prompt_id===current).map(key)));
 const selectedRun=runs.includes(run)?run:runs[0];
 const rows=(report?.gallery??[]).filter(x=>x.prompt_id===current&&key(x)===selectedRun).sort((a,b)=>a.step-b.step);
 const pos=Math.min(index,Math.max(0,rows.length-1)),item=rows[pos];
 return <Widget locale={locale} layout="bottom" onReset={()=>{setPrompt(ids[0]??'');setRun('');setIndex(0)}} controls={<>
  <Select label={tr("Prompt retenido")} value={current??''} onChange={v=>{setPrompt(v);setIndex(0)}} options={ids.length?ids.map((id,i)=>({value:id,label:`Prompt ${i+1}`})):[{value:'',label:tr("Sin datos")}]}/>
  <Select label={tr("Proxy y semilla")} value={selectedRun??''} onChange={v=>{setRun(v);setIndex(0)}} options={runs.length?runs.map(r=>({value:r,label:en?r.replace(' · semilla ', ' · seed '):r})):[{value:'',label:tr("Sin datos")}]}/>
  <Slider label="Checkpoint" value={pos} min={0} max={Math.max(1,rows.length-1)} step={1} onChange={v=>setIndex(Math.max(0,Math.min(v,rows.length-1)))} format={v=>rows[v]?`${en ? "step " : "paso "}${rows[v].step}`:tr("sin datos")}/>
 </>} hint={tr("Inspecciona respuestas reales en checkpoints sucesivos, junto con las puntuaciones de los dos modelos.")}>
  {!item?<p>{""}{tr("La galería espera una ejecución verificada del laboratorio. No hay ejemplos pregrabados.")}{""}</p>:<>
   <p>{report?.quick?tr("Prueba corta, no representativa. "):''}{en ? report?.provenance.replace('prompts test; una semilla; juez ', 'test prompts; one seed; judge ').replace(' con revisión ', ' revision ') : report?.provenance} {" "}{tr("Un desacuerdo entre modelos no demuestra por sí solo reward hacking.")}{""}</p>
   <p><strong>Prompt:</strong> {item.prompt}</p>
   <p><strong>{""}{tr("Respuesta:")}{""}</strong> {item.response||tr("(respuesta vacía)")}</p>
   <p><strong>{""}{tr("Candidato inicial:")}{""}</strong> {item.baseline||tr("(respuesta vacía)")}</p>
   <p>Proxy {item.proxy}: {num(item.proxy_score,3)} {" "}{tr("· margen del juez frente al candidato inicial:")}{" "}{item.judge_margin.toExponential(3)} · β={num(item.beta,3)} {" "}{tr("· final:")}{" "}{en && item.ended_with === 'límite' ? 'limit' : item.ended_with}</p>
   <p>{""}{tr("Las puntuaciones son señales de modelos distintos, con escalas distintas. El juez automático no sustituye una evaluación humana.")}{""}</p>
  </>}
 </Widget>;
}
