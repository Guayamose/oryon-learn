import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect, useMemo, useState} from 'react';
import {Slider, Widget, num, useNarrow} from '@/widgets/kit';

type Pair = {prompt:string; chosen:string; rejected:string; prompt_hash:string; reward_chosen:number; reward_rejected:number; margin:number; length_chosen:number; length_rejected:number; length_difference:number; judge?:{chosen_vs_rejected?:number; unavailable?:string}};
type Report = {quick:boolean; model:{model:string; revision:string}; data:{id:string; revision:string|null; annotation:string}; test:Pair[]; judge:{id:string; revision:string; status:string; agreement?:number|null; pairs_decisive?:number}};
const files = import.meta.glob<Report>('./reward-report.json', {eager:true, import:'default'});

function Ready({data,locale='es'}:{data:Report;locale?:Locale}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const narrow = useNarrow();
 const pairs = data.test;
 const maxLength = Math.max(1, ...pairs.map(p=>Math.abs(p.length_difference)));
 const [limit,setLimit] = useState(maxLength), [mode,setMode] = useState('all'), [chosen,setChosen] = useState(0);
 const visible = useMemo(()=>pairs.map((p,i)=>({p,i})).filter(({p})=>Math.abs(p.length_difference)<=limit && (mode==='all' || (mode==='disagree' ? p.margin<0 : p.margin>0))),[pairs,limit,mode]);
 const allValues=pairs.flatMap(p=>[p.reward_chosen,p.reward_rejected]);
 const lo=Math.min(...allValues), hi=Math.max(...allValues), pad=Math.max(.1,(hi-lo)*.12), min=lo-pad, max=hi+pad;
 const x=(v:number)=>70+(v-min)/(max-min)*430, y=(v:number)=>250-(v-min)/(max-min)*210;
 const maxAbs=Math.max(.1,...pairs.map(p=>Math.abs(p.margin))), bins=Array.from({length:8},()=>0);
 visible.forEach(({p})=>{const i=Math.min(7,Math.floor((p.margin+maxAbs)/(2*maxAbs)*8));bins[Math.max(0,i)]++});
 const top=Math.max(1,...bins), row=pairs[chosen];
 const correct=visible.reduce((sum,{p})=>sum+(p.margin>0?1:p.margin===0 ? .5 : 0),0);
 return <Widget locale={locale} layout="bottom" hint={tr("Filtra por diferencia de longitud y selecciona un par para inspeccionarlo.")} onReset={()=>{setLimit(maxLength);setMode('all');setChosen(0)}} controls={<>
  <Slider label={tr("Diferencia absoluta máxima de longitud en tokens")} value={limit} min={0} max={maxLength} step={1} onChange={setLimit} format={v=>String(v)}/>
  <label>{""}{tr("Relación con la etiqueta")}{" "}<select value={mode} onChange={e=>setMode(e.target.value)}><option value="all">{""}{tr("Todos los pares")}{""}</option><option value="agree">{""}{tr("Orden concordante")}{""}</option><option value="disagree">{""}{tr("Orden discordante")}{""}</option></select></label>
  <label>{""}{tr("Par para inspeccionar")}{" "}<select value={chosen} onChange={e=>setChosen(Number(e.target.value))}>{pairs.map((p,i)=><option key={i} value={i}>{""}{tr("Par")}{" "}{i+1} · {p.prompt_hash.slice(0,8)}</option>)}</select></label>
 </>} readouts={<><div><span>{""}{tr("Pares filtrados")}{""}</span><br/><strong>{visible.length} / {pairs.length}</strong></div><div><span>{""}{tr("Exactitud sobre esos pares")}{""}</span><br/><strong>{visible.length?`${num(100*correct/visible.length,1)} %`:tr("Sin pares")}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cada punto compara la puntuación de una respuesta elegida con la de su rechazada. Encima de la diagonal el modelo concuerda con la etiqueta. La escala absoluta no está identificada por la pérdida de pares; solo el margen de cada par determina su orden.")}{""}</p>
  <svg viewBox="0 0 540 310" role="img" aria-label={tr("Recompensa elegida frente a recompensa rechazada")} style={{display:'block',width:'100%',maxWidth:540,margin:'0 auto'}}>
   <line x1="70" y1="250" x2="500" y2="250" stroke="var(--ink)"/><line x1="70" y1="40" x2="70" y2="250" stroke="var(--ink)"/>
   <line x1={x(min)} y1={y(min)} x2={x(max)} y2={y(max)} stroke="var(--ink-2)" strokeDasharray="5 5"/>
   {visible.map(({p,i})=><circle key={i} cx={x(p.reward_rejected)} cy={y(p.reward_chosen)} r={i===chosen?7:5} fill={p.margin>=0?'var(--viz-1)':'var(--viz-3)'} stroke="var(--ink)" strokeWidth="1" onClick={()=>setChosen(i)}/>)}
   {[min,(min+max)/2,max].map(v=><g key={v}><text x={x(v)} y="270" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?18:14}>{num(v,2)}</text><text x="60" y={y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?18:14}>{num(v,2)}</text></g>)}
   <text x="285" y="300" textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:15}>{""}{tr("Recompensa rechazada")}{""}</text><text x="17" y="145" textAnchor="middle" transform="rotate(-90 17 145)" fill="var(--ink)" fontSize={narrow?20:15}>{""}{tr("Recompensa elegida")}{""}</text>
  </svg>
  <svg viewBox="0 0 540 170" role="img" aria-label={tr("Histograma de márgenes elegida menos rechazada")} style={{display:'block',width:'100%',maxWidth:540,margin:'0 auto'}}>
   {bins.map((n,i)=><rect key={i} x={70+i*53} y={120-90*n/top} width="49" height={90*n/top} fill={i<4?'var(--viz-3)':'var(--viz-1)'}/>)}
   <line x1="70" x2="494" y1="120" y2="120" stroke="var(--ink)"/><text x="70" y="141" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?18:14}>{num(-maxAbs,2)}</text><text x="282" y="141" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?18:14}>0</text><text x="494" y="141" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?18:14}>{num(maxAbs,2)}</text><text x="282" y="164" textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:14}>{""}{tr("Margen: elegida menos rechazada")}{""}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}><strong>{""}{tr("Par")}{" "}{chosen+1}:</strong> {row.prompt}</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,16rem),1fr))',gap:'.7rem'}}>{[[tr("Elegida"),row.chosen,row.reward_chosen,row.length_chosen],[tr("Rechazada"),row.rejected,row.reward_rejected,row.length_rejected]].map(([label,text,reward,length])=><section key={String(label)} style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.7rem',minWidth:0}}><strong>{label}</strong><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{text}</p><span>{""}{tr("Puntuación")}{" "}{num(Number(reward),3)} · {length} {" "}{tr("tokens de respuesta")}{""}</span></section>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Margen")}{" "}{num(row.margin,3)}{""}{tr("; diferencia de longitud")}{" "}{row.length_difference} tokens. {row.judge?.chosen_vs_rejected!==undefined?`${en ? "Open judge: logit difference averaged over two orders " : "Juez abierto: diferencia de logits promediada entre dos órdenes "}${num(row.judge.chosen_vs_rejected,3)}.`:tr("Juez externo no disponible para este par.")}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Datos")}{" "}{tr(data.data.id)}{""}{tr(", revisión")}{" "}{data.data.revision ?? tr("no verificada")}{""}{tr(", anotación:")}{" "}{tr(data.data.annotation)}{""}{tr(". Modelo")}{" "}{data.model.model}{""}{tr(", revisión")}{" "}{data.model.revision}; {data.quick?tr("ejecución reducida"):tr("ejecución completa")}{""}{tr(". Un desacuerdo es una señal para revisar, no prueba de que una etiqueta sea errónea. Longitud y margen pueden correlacionarse sin demostrar causalidad. El juez")}{" "}{data.judge.id} {" "}{tr("también puede equivocarse y compartir sesgos con otros modelos.")}{""}</p>
 </Widget>;
}
export default function RewardMarginViewer({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const data=Object.values(files)[0];if(!mounted)return <p>{""}{tr("Preparando la evaluación de preferencias.")}{""}</p>;return data?.test?.length?<Ready locale={locale} data={data}/>:<p>{""}{tr("La evaluación del reward model está pendiente de una ejecución real.")}{""}</p>}
