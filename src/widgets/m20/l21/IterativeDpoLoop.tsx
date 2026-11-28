import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Slider,Widget,num,useNarrow} from '@/widgets/kit';

type Round = {round:number;win_rate:number|null;win_rate_denominator:number;requested_evaluations:number;
 mean_generated_tokens:number;distinct2:number|null;length_margin_pearson:number|null;labelled_pairs?:number;
 generation?:{attempts:number;generated_tokens:number;requested_train_prompts:number;pairs_with_two_valid_samples:number};
 judging?:{calls:number;ties:number;unscored:Record<string,number>};
 training?:{steps:number;processed_tokens:number;supervised_tokens:number;reference_max_logprob_change:number}};
type Report = {model:string;revision:string;quick:boolean;seed:number;status:string;rounds:Round[]};
const reports=import.meta.glob<Report>('./iterative-report.json',{eager:true,import:'default'});
function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const narrow=useNarrow(), fontSize=narrow?22:15;
 const [index,setIndex]=useState(0),[stage,setStage]=useState('generate');
 const rounds=data.rounds, item=rounds[index], last=Math.max(0,rounds.length-1);
 const points=rounds.filter(r=>r.win_rate!==null), px=(n:number)=>70+145*n,py=(v:number)=>225-180*v;
 return <Widget locale={locale} layout="bottom" hint={tr("Recorre los checkpoints y consulta qué se midió en cada fase.")} onReset={()=>{setIndex(0);setStage('generate')}} controls={<>
  {last>0&&<Slider label={tr("Checkpoint medido")} value={index} min={0} max={last} step={1} onChange={setIndex} format={v=>`${en ? "Round " : "Ronda "}${rounds[v]?.round ?? v}`}/>}
  <label>{""}{tr("Fase")}{" "}<select value={stage} onChange={e=>setStage(e.target.value)}><option value="generate">{""}{tr("Generar pares")}{""}</option><option value="judge">{""}{tr("Juzgar ambos órdenes")}{""}</option><option value="train">{""}{tr("Entrenar DPO")}{""}</option></select></label>
 </>} readouts={<><div><span>{""}{tr("Tasa frente al inicial")}{""}</span><br/><strong>{item.win_rate===null?tr("Sin datos"):`${num(100*item.win_rate,1)} %`}</strong></div><div><span>{""}{tr("Pares evaluados")}{""}</span><br/><strong>{item.win_rate_denominator} / {item.requested_evaluations}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("La tasa procede del reward model independiente en prompts test: victoria, derrota o medio punto por empate frente a la respuesta inicial del mismo prompt. Es una comparación entre modelos, no una evaluación humana.")}{""}</p>
  <svg viewBox="0 0 540 275" role="img" aria-label={tr("Tasa de victoria medida por checkpoint")} style={{display:'block',width:'100%',maxWidth:540,margin:'0 auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="70" x2="505" y1={py(v)} y2={py(v)} stroke="var(--line)"/><text x="60" y={py(v)+5} textAnchor="end" fill="var(--ink-2)" fontSize={fontSize}>{v*100}</text></g>)}
   {points.map(r=><circle key={r.round} cx={px(r.round)} cy={py(r.win_rate as number)} r={r.round===item.round?7:5} fill="var(--viz-1)" stroke="var(--ink)" strokeWidth="1"/>)}
   {rounds.map(r=><text key={r.round} x={px(r.round)} y="250" textAnchor="middle" fill="var(--ink)" fontSize={fontSize}>{r.round}</text>)}
   <text x="286" y="273" textAnchor="middle" fill="var(--ink)" fontSize={fontSize}>{""}{tr("Ronda completada")}{""}</text>
  </svg>
  {item.round===0?<p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{""}{tr("Checkpoint inicial: se compara consigo mismo. Todavía no hay una ronda de generación y ajuste.")}{""}</p>:
   stage==='generate'?<p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{""}{tr("Generación:")}{" "}{item.generation?.attempts ?? 0} {" "}{tr("intentos y")}{" "}{item.generation?.generated_tokens ?? 0} tokens; {item.generation?.pairs_with_two_valid_samples ?? 0} {en ? 'of' : 'de'} {item.generation?.requested_train_prompts ?? 0} {" "}{tr("prompts aportaron dos respuestas válidas. Se exigen terminación natural y reconstrucción exacta de tokens.")}{""}</p>:
   stage==='judge'?<p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{""}{tr("Juez 3B:")}{" "}{item.judging?.calls ?? 0} {" "}{tr("evaluaciones de un orden,")}{" "}{item.judging?.ties ?? 0} {" "}{tr("empates y")}{" "}{item.labelled_pairs ?? 0} {" "}{tr("pares etiquetados. Se compararon los dos órdenes; el juez puede equivocarse.")}{""}</p>:
   <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>DPO: {item.training?.steps ?? 0} {" "}{tr("actualizaciones,")}{" "}{item.training?.processed_tokens ?? 0} {" "}{tr("tokens procesados y")}{" "}{item.training?.supervised_tokens ?? 0} {" "}{tr("supervisados. Cambio máximo de log-probabilidad de referencia:")}{" "}{item.training?num(item.training.reference_max_logprob_change,6):tr("sin dato")}.</p>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Longitud media:")}{" "}{num(item.mean_generated_tokens,1)} {" "}{tr("tokens generados, incluido el token de terminación cuando existe. Diversidad distinct-2 por palabras:")}{" "}{item.distinct2===null?tr("no definida"):num(item.distinct2,3)}{""}{tr(". Correlación de diferencia de longitud con margen del evaluador:")}{" "}{item.length_margin_pearson===null?tr("no definida"):num(item.length_margin_pearson,3)}.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo")}{" "}{data.model}{""}{tr(", revisión")}{" "}{data.revision}{""}{tr("; semilla")}{" "}{data.seed}, {data.quick?tr("ejecución reducida"):tr("ejecución completa")}{""}{tr(", estado")}{" "}{en && data.status === 'completo' ? 'complete' : data.status}{""}{tr(". El juez de entrenamiento y el evaluador son modelos separados, pero pueden compartir sesgos. La correlación no demuestra que la longitud cause el resultado; con pocos prompts las tasas son inestables.")}{""}</p>
 </Widget>;
}
export default function IterativeDpoLoop({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando las rondas medidas.")}{""}</p>;return report?.rounds?.length?<Ready locale={locale} data={report}/>:<p>{""}{tr("Las rondas de DPO iterativo están pendientes de una ejecución real.")}{""}</p>}
