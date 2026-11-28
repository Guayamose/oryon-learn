import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num,useNarrow} from '@/widgets/kit';

type Item={id:string;contaminated:boolean;logprobs:{original:number[];formatted:number[]}};
type Report={model:string;revision:string;benchmark:string;quick:boolean;items:Item[]};
const reports=import.meta.glob<Report>('./contamination-scores.json',{eager:true,import:'default'});
function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [k,setK]=useState(20),[format,setFormat]=useState<'original'|'formatted'>('original'),[index,setIndex]=useState(0);const narrow=useNarrow();
 const scores=useMemo(()=>data.items.map(row=>{const a=[...row.logprobs[format]].sort((x,y)=>x-y);const n=Math.max(1,Math.ceil(a.length*k/100));return {label:row.contaminated,score:a.length?a.slice(0,n).reduce((s,x)=>s+x,0)/n:NaN}}).filter(x=>Number.isFinite(x.score)),[data,k,format]);
 const sorted=Array.from(new Set(scores.map(x=>x.score))).sort((a,b)=>a-b);const idx=Math.min(index,Math.max(0,sorted.length-1)),threshold=sorted[idx]??0;
 const pos=scores.filter(x=>x.label),neg=scores.filter(x=>!x.label);
 const point=(t:number)=>({fpr:neg.length?neg.filter(x=>x.score>=t).length/neg.length:0,tpr:pos.length?pos.filter(x=>x.score>=t).length/pos.length:0});
 const roc=[{fpr:0,tpr:0},...[...sorted].reverse().map(point),{fpr:1,tpr:1}];const current=point(threshold);
 const auc=pos.length&&neg.length?pos.reduce((s,p)=>s+neg.reduce((a,n)=>a+(p.score>n.score?1:p.score===n.score?.5:0),0),0)/(pos.length*neg.length):null;
 const x=(v:number)=>60+360*v,y=(v:number)=>215-170*v;
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia k y el umbral; valores mayores de Min-K favorecen la hipótesis de exposición.")} onReset={()=>{setK(20);setFormat('original');setIndex(0)}} controls={<>
  <Slider label={tr("Porcentaje k")} min={10} max={100} step={10} value={k} onChange={v=>{setK(v);setIndex(0)}} format={v=>`${v} %`}/>
  <label>{""}{tr("Texto")}{" "}<select value={format} onChange={e=>{setFormat(e.target.value as 'original'|'formatted');setIndex(0)}}><option value="original">Original</option><option value="formatted">{""}{tr("Formato alternativo")}{""}</option></select></label>
  {sorted.length>1&&<Slider label={tr("Umbral")} min={0} max={sorted.length-1} step={1} value={idx} onChange={setIndex} format={v=>num(sorted[v],3)}/>}
 </>} readouts={<><div>TPR<br/><strong>{pos.length?`${num(100*current.tpr,1)} %`:tr("Sin datos")}</strong></div><div>FPR<br/><strong>{neg.length?`${num(100*current.fpr,1)} %`:tr("Sin datos")}</strong></div><div>AUC<br/><strong>{auc===null?tr("Sin dato"):num(auc,3)}</strong></div></>}>
  {pos.length>0&&neg.length>0?<svg viewBox="0 0 465 260" role="img" aria-label={tr("Curva ROC de la puntuación Min-K")} style={{display:'block',width:'100%',maxWidth:560,margin:'auto'}}>
   <line x1="60" y1="215" x2="420" y2="45" stroke="var(--line)" strokeDasharray="5 5"/>
   <polyline points={roc.map(p=>`${x(p.fpr)},${y(p.tpr)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
   <circle cx={x(current.fpr)} cy={y(current.tpr)} r="6" fill="var(--viz-2)" stroke="var(--ink)"/>
   <text x="52" y="50" textAnchor="end" fill="var(--ink)" fontSize={narrow?20:14}>1</text><text x="52" y="220" textAnchor="end" fill="var(--ink)" fontSize={narrow?20:14}>0</text><text x="420" y="235" textAnchor="end" fill="var(--ink)" fontSize={narrow?20:14}>1</text>
  </svg>:<p>{""}{tr("La curva ROC necesita observaciones válidas de ambos grupos.")}{""}</p>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Eje horizontal: tasa de falsos positivos. Eje vertical: tasa de verdaderos positivos.")}{""}</p>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Min-K promedia las log-probabilidades de los tokens menos probables, redondeando hacia arriba el número de tokens seleccionado. La curva compara")}{" "}{pos.length} {" "}{tr("ítems incluidos en la intervención y")}{" "}{neg.length} {" "}{tr("no incluidos. El formato alternativo cambia el prefijo, no es una paráfrasis humana validada.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo")}{" "}{data.model}{""}{tr(", revisión")}{" "}{data.revision}; benchmark {data.benchmark}; {data.quick?tr("prueba corta"):tr("experimento completo")}{""}{tr(". El grupo no incluido puede haber aparecido en el preentrenamiento original. Un score o un solapamiento no demuestran por sí solos la causa de una mejora.")}{""}</p>
 </Widget>;
}
export default function ContaminationDetector({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const data=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando las puntuaciones medidas.")}{""}</p>;return data?.items?.length?<Ready locale={locale} data={data}/>:<p>{""}{tr("El detector espera puntuaciones reales del laboratorio de contaminación.")}{""}</p>}
