import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {LineChart,Select,Slider,Widget,num,pct} from '@/widgets/kit';
import type {Series} from '@/widgets/kit';

type Checkpoint={step:number;icl_accuracy:number;icl_correct:number;icl_total:number;icl_se:number;
 iwl_accuracy:number;iwl_correct:number;iwl_total:number;iwl_se:number;
 icl_wilson_95:[number,number];iwl_wilson_95:[number,number]};
type Run={burstiness:number;zipf:number;seed:number;checkpoints:Checkpoint[]};
type Report={quick:boolean;train_classes:number;holdout_classes:number;evaluation_episodes:number;
 icl_chance:number;iwl_uniform_chance:number;iwl_support_exclusion_chance:number;
 data_seed:number;evaluation_seed:number;source_sha256:string;runs:Run[]};

// Vite incorpora el archivo únicamente cuando existe una exportación real del laboratorio.
const files=import.meta.glob<Report>('./burstiness-data.json',{eager:true,import:'default'});
const report=Object.values(files)[0];
const unique=(values:number[])=>Array.from(new Set(values)).sort((a,b)=>a-b);

function Measured({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const bursts=unique(data.runs.map(r=>r.burstiness)),zipfs=unique(data.runs.map(r=>r.zipf));
 const [burst,setBurst]=useState(String(bursts[0])),[zipf,setZipf]=useState(String(zipfs[0]));
 const [seed,setSeed]=useState(String(data.runs[0].seed)),[index,setIndex]=useState(0),[mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 const matches=data.runs.filter(r=>r.burstiness===Number(burst)&&r.zipf===Number(zipf));
 const run=matches.find(r=>String(r.seed)===seed)??matches[0];
 const checkpoints=run?.checkpoints??[],position=Math.min(index,Math.max(0,checkpoints.length-1)),current=checkpoints[position];
 const maxStep=checkpoints.length?Math.max(1,checkpoints[checkpoints.length-1].step):1;
 const chart=(metric:'icl'|'iwl')=>{
  const baseline=metric==='icl'?data.icl_chance:data.iwl_uniform_chance;
  const band=checkpoints.map(c=>[c.step,...c[`${metric}_wilson_95`]] as [number,number,number]);
  const series:Series[] = [
   {name:metric==='icl'?tr("ICL en clases retenidas"):tr("IWL sin apoyo"),color:metric==='icl'?'var(--viz-1)':'var(--viz-2)',
    points:checkpoints.map(c=>[c.step,c[`${metric}_accuracy`]] as [number,number]),band},
   {name:tr("Azar del protocolo"),color:'var(--ink-2)',dashed:true,points:[[0,baseline],[maxStep,baseline]] as [number,number][]}
  ];
  if(metric==='iwl')series.push({name:tr("Azar descartando apoyo"),color:'var(--viz-3)',dashed:true,
   points:[[0,data.iwl_support_exclusion_chance],[maxStep,data.iwl_support_exclusion_chance]] as [number,number][]});
  return series;
 };
 const reset=()=>{setBurst(String(bursts[0]));setZipf(String(zipfs[0]));setSeed(String(data.runs[0].seed));setIndex(0)};
 return <Widget locale={locale} layout="bottom" hint={tr("Elige una configuración medida y sigue sus checkpoints reales.")} onReset={reset} controls={<>
  <Select label={tr("Proporción de ráfagas")} value={burst} onChange={x=>{setBurst(x);setIndex(0)}} options={bursts.map(x=>({value:String(x),label:pct(x,0)}))}/>
  <Select label={tr("Exponente de Zipf")} value={zipf} onChange={x=>{setZipf(x);setIndex(0)}} options={zipfs.map(x=>({value:String(x),label:num(x,2)}))}/>
  {run&&<Select label={tr("Semilla de entrenamiento")} value={String(run.seed)} onChange={x=>{setSeed(x);setIndex(0)}} options={matches.map(x=>({value:String(x.seed),label:String(x.seed)}))}/>}
  {checkpoints.length>1&&<Slider label={tr("Checkpoint medido")} value={position} min={0} max={checkpoints.length-1} step={1} onChange={setIndex} format={x=>String(checkpoints[x].step)}/>}
 </>} readouts={current?<>
  <div><span>{""}{tr("Paso de entrenamiento")}{""}</span><br/><strong>{current.step}</strong></div>
  <div><span>{""}{tr("ICL · aciertos")}{""}</span><br/><strong>{current.icl_correct} / {current.icl_total} · {pct(current.icl_accuracy,1)}</strong></div>
  <div><span>{""}{tr("IWL · aciertos")}{""}</span><br/><strong>{current.iwl_correct} / {current.iwl_total} · {pct(current.iwl_accuracy,1)}</strong></div>
 </>:undefined}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Resultados del transformer simbólico entrenado en el laboratorio")}{" "}{data.quick?tr("en modo corto"):tr("en modo completo")}{""}{tr(". Selecciona una combinación y una semilla medidas; no se interpolan configuraciones. Cada línea une checkpoints reales, sin mediciones entre ellos.")}{""}</p>
  {!run?<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Esta combinación de ráfagas y Zipf no se entrenó en el informe. Elige otra combinación.")}{""}</p>:<>
   <h4>{""}{tr("Aprendizaje en contexto")}{""}</h4>
   <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Clases reservadas, 4 ejemplos por clase, 2 clases y etiquetas 0/1 reasignadas por episodio. Se comparan los logits de esas dos etiquetas; el azar del protocolo es 1/2.")}{""}</p>
   {mounted?<LineChart series={chart('icl')} x={{label:tr("paso de entrenamiento"),domain:[0,maxStep]}} y={{label:tr("exactitud"),domain:[0,1],format:x=>pct(x,0)}} marker={current.step} height={220} hover/>:<div style={{height:220}}/>}
   <h4>{""}{tr("Aprendizaje en los pesos")}{""}</h4>
   <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Consulta de una de")}{" "}{data.train_classes} {" "}{tr("clases conocidas, sin su clase en el apoyo, con consulta uniforme y logits sobre todas las clases. El azar uniforme entre todas las etiquetas es 1/")}{""}{data.train_classes}{""}{tr(". Si se descartan las ocho etiquetas presentes en el apoyo, elegir uniformemente entre las restantes tiene probabilidad 1/")}{""}{data.train_classes-8}{""}{tr(", sin usar la consulta; por sí solo, superar el primer azar no demuestra memoria. IWL e ICL no tienen el mismo espacio de respuestas.")}{""}</p>
   {mounted?<LineChart series={chart('iwl')} x={{label:tr("paso de entrenamiento"),domain:[0,maxStep]}} y={{label:tr("exactitud"),domain:[0,1],format:x=>pct(x,0)}} marker={current.step} height={220} hover/>:<div style={{height:220}}/>}
   <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Paso")}{" "}{current.step}: ICL {current.icl_correct}/{current.icl_total}{""}{tr(", intervalo de Wilson 95 % [")}{""}{pct(current.icl_wilson_95[0],1)}, {pct(current.icl_wilson_95[1],1)}]; IWL {current.iwl_correct}/{current.iwl_total}{""}{tr(", intervalo [")}{""}{pct(current.iwl_wilson_95[0],1)}, {pct(current.iwl_wilson_95[1],1)}].</p>
  </>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Las bandas son intervalos de Wilson por episodios, bajo la aproximación binomial para un modelo fijo; no miden la variación entre semillas y los checkpoints comparten episodios. Las clases de evaluación ICL están separadas del entrenamiento. El resultado corto puede no mostrar aprendizaje ni transitoriedad y no reproduce por sí solo el experimento de")}{" "}<a href="https://arxiv.org/abs/2205.05055">{""}{tr("Chan y colaboradores")}{""}</a> {" "}{tr("o el fenómeno transitorio estudiado por")}{" "}<a href="https://arxiv.org/abs/2311.08360">{""}{tr("Singh y colaboradores")}{""}</a>.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',overflowWrap:'anywhere'}}>{""}{tr("Semilla de datos")}{" "}{data.data_seed}{""}{tr("; semilla de evaluación")}{" "}{data.evaluation_seed}; {data.holdout_classes} {" "}{tr("clases reservadas. Informe de origen SHA-256:")}{" "}<code>{data.source_sha256}</code>.</p>
 </Widget>;
}

export default function BurstinessIclSim({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 if(!report?.runs?.length)return <Widget locale={locale}><p>{""}{tr("El informe medido de ráfagas aún no está disponible.")}{""}</p></Widget>;
 return <Measured locale={locale} data={report}/>;
}
