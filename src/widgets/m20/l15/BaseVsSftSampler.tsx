import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Select,Slider,Widget} from '@/widgets/kit';

type Verification={available:boolean;reason?:string;instruction_ids?:string[];strict?:boolean[];loose?:boolean[];failed_strict_ids?:string[]};
type Sample={text:string;token_ids:number[];ended_with:number|null;verification:Verification};
type Snapshot={step:number;samples:Sample[]};
type Report={quick:boolean;model:string;revision:string;seed:number;sample_source:string|Record<string,string>;sample_keys:(string|number)[];prompts:string[];
 generation:{seed:number;do_sample:boolean;max_new_tokens:number;eos_token_ids:number[];template:string};
 before:{samples:Sample[]};snapshots:Snapshot[];after:{samples:Sample[]};training:{step:number}[];source_sha256:string};
const files=import.meta.glob<Report>('./sft-comparison-data.json',{eager:true,import:'default'});
const data=Object.values(files)[0];

function Result({sample,ends,locale='es'}:{sample:Sample;ends:number[];locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const v=sample.verification;
 return <div style={{border:'1px solid var(--line)',padding:'.7rem',borderRadius:'.5rem',minWidth:0}}>
  <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',margin:'0 0 .7rem'}}>{sample.text||tr("Sin texto decodificado.")}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',margin:0}}>{sample.token_ids.length} {" "}{tr("tokens generados.")}{" "}{sample.ended_with!==null&&ends.includes(sample.ended_with)?`${en ? "Ended with token " : "Terminó con token "}${sample.ended_with}.`:tr("No se observó un token de parada en la salida.")}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{!v?.available?`${en ? "Automatic verification unavailable: " : "Verificación automática no disponible: "}${v?.reason ? tr(v.reason) : tr("sin resultado registrado")}.`:v.failed_strict_ids?.length?`${en ? "Strict verification: failed " : "Verificación estricta: fallan "}${v.failed_strict_ids.join(', ')}.`:tr("Verificación estricta: las restricciones registradas se cumplen.")}</p>
 </div>;
}
function Comparison({report,locale='es'}:{report:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const stages=[{step:0,samples:report.before.samples},...report.snapshots];
 const finalStep=report.training.at(-1)?.step;
 if(finalStep!==undefined&&finalStep!==stages[stages.length-1].step)stages.push({step:finalStep,samples:report.after.samples});
 const [caseIndex,setCaseIndex]=useState(0),[position,setPosition]=useState(stages.length-1);
 const stage=stages[Math.min(position,stages.length-1)],reference=report.before.samples[caseIndex],sample=stage.samples[caseIndex];
 return <Widget locale={locale} layout="bottom" onReset={()=>{setCaseIndex(0);setPosition(stages.length-1)}} hint={tr("Compara el mismo prompt retenido antes y durante el ajuste.")} controls={<>
  <Select label={tr("Prompt de validación")} value={String(caseIndex)} onChange={x=>setCaseIndex(Number(x))} options={report.prompts.map((_,i)=>({value:String(i),label:`${en ? "Example " : "Ejemplo "}${i+1}${en ? " · key " : " · clave "}${report.sample_keys[i]}`}))}/>
  {stages.length>1&&<Slider label={tr("Checkpoint de entrenamiento")} value={position} min={0} max={stages.length-1} step={1} onChange={setPosition} format={i=>String(stages[i].step)}/>}
 </>} readouts={<><div><span>{""}{tr("Paso seleccionado")}{""}</span><br/><strong>{stage.step}</strong></div><div><span>{""}{tr("Decodificación")}{""}</span><br/><strong>{report.generation.do_sample?tr("muestreo"):'greedy'}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Respuestas reales de")}{" "}{report.model}{""}{tr(", revisión")}{" "}{report.revision}, {report.quick?tr("ejecución corta"):tr("ejecución completa")}{""}{tr(". El mismo prompt y la misma plantilla se usan antes y durante el ajuste. Una prueba pequeña puede no mejorar el formato ni el cumplimiento; no permite concluir que cambió el conocimiento factual.")}{""}</p>
  <div style={{padding:'.65rem',background:'var(--surface-2)',borderRadius:'.4rem',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>{""}{tr("Instrucción retenida")}{""}</strong><br/>{report.prompts[caseIndex]}</div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,18rem),1fr))',gap:'.7rem',marginTop:'.8rem'}}>
   <section><h4>{""}{tr("Modelo base · paso 0")}{""}</h4>{reference&&<Result locale={locale} sample={reference} ends={report.generation.eos_token_ids}/>}</section>
   <section><h4>{""}{tr("Checkpoint · paso")}{" "}{stage.step}</h4>{sample&&<Result locale={locale} sample={sample} ends={report.generation.eos_token_ids}/>}</section>
  </div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',overflowWrap:'anywhere'}}>{""}{tr("Fuente de los ejemplos de validación:")}{" "}<code>{typeof report.sample_source==='string'?tr(report.sample_source):JSON.stringify(report.sample_source)}</code>{""}{tr("; semilla")}{" "}{report.generation.seed}{""}{tr("; máximo")}{" "}{report.generation.max_new_tokens} {" "}{tr("tokens nuevos; plantilla:")}{" "}<code style={{whiteSpace:'pre-wrap'}}>{report.generation.template}</code>{""}{tr(". Informe original SHA-256:")}{" "}<code>{report.source_sha256}</code>{""}{tr(". El cumplimiento de restricciones no mide factualidad.")}{""}</p>
 </Widget>;
}
export default function BaseVsSftSampler({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 if(!mounted)return <Widget locale={locale}><p>{""}{tr("Preparando la comparación medida.")}{""}</p></Widget>;
 return data?.prompts?.length&&data.before?.samples?.length?<Comparison locale={locale} report={data}/>:<Widget locale={locale}><p>{""}{tr("El laboratorio todavía no ha exportado respuestas medidas para esta comparación.")}{""}</p></Widget>;
}
