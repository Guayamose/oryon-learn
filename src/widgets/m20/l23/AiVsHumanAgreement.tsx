import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Slider,Widget,num,useNarrow} from '@/widgets/kit';

type Item={id:string;human:'a'|'b'|'tie';p_a_ab:number;p_a_ba:number};
type Protocol={name:string;items:Item[];requested:number};
type Judge={id:string;revision:string;protocols:Protocol[]};
type Report={source:{id:string;revision:string};quick:boolean;judges:Judge[]};
const reports=import.meta.glob<Report>('./bias-report.json',{eager:true,import:'default'});
function wilson(k:number,n:number){if(!n)return null;const z=1.95996398454,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [c-h,c+h];}
function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const narrow=useNarrow();
 const [j,setJ]=useState(0),[p,setP]=useState(0),[threshold,setThreshold]=useState(.5);
 const judge=data.judges[j],protocol=judge.protocols[p]??judge.protocols[0],eligible=protocol.items.filter(x=>x.human!=='tie');
 const cells=[[0,0],[0,0]];let ties=0;
 eligible.forEach(x=>{const score=(x.p_a_ab+x.p_a_ba)/2;if(score===.5){ties++;return}if(Math.max(score,1-score)<threshold)return;cells[x.human==='a'?0:1][score>.5?0:1]++});
 const n=cells.flat().reduce((a,b)=>a+b,0),good=cells[0][0]+cells[1][1],ci=wilson(good,n);
 const cuts=Array.from(new Set([.5,1,...eligible.map(x=>{const s=(x.p_a_ab+x.p_a_ba)/2;return Math.max(s,1-s)})])).sort((a,b)=>a-b);
 const curve=cuts.slice(1).map((hi,i)=>{const lo=cuts[i],t=(lo+hi)/2,kept=eligible.filter(x=>{const s=(x.p_a_ab+x.p_a_ba)/2;return s!==.5&&Math.max(s,1-s)>=t});const correct=kept.filter(x=>((x.p_a_ab+x.p_a_ba)>1)===(x.human==='a')).length;return {lo,hi,coverage:eligible.length?kept.length/eligible.length:null,agreement:kept.length?correct/kept.length:null}});
 const px=(t:number)=>75+433*(t-.5)*2,py=(v:number)=>210-160*v;
 return <Widget locale={locale} layout="bottom" hint={tr("Sube el umbral y observa cuántas comparaciones humanas conserva el juez.")} onReset={()=>{setJ(0);setP(0);setThreshold(.5)}} controls={<>
  <label>{""}{tr("Juez")}{" "}<select value={j} onChange={e=>{setJ(Number(e.target.value));setP(0)}}>{data.judges.map((x,i)=><option value={i} key={x.id}>{x.id}</option>)}</select></label>
  <label>{""}{tr("Protocolo")}{" "}<select value={p} onChange={e=>setP(Number(e.target.value))}>{judge.protocols.map((x,i)=><option value={i} key={x.name}>{tr(x.name)}</option>)}</select></label>
  <Slider label={tr("Confianza mínima")} min={.5} max={1} step={.01} value={threshold} onChange={setThreshold} format={v=>`${num(100*v,0)} %`}/>
 </>} readouts={<><div>{""}{tr("Acuerdo")}{""}<br/><strong>{n?`${num(100*good/n,1)} %`:tr("Sin datos")}</strong></div><div>{""}{tr("Cobertura binaria")}{""}<br/><strong>{n} / {eligible.length}</strong></div></>}>
  <table style={{width:'100%',borderCollapse:'collapse',textAlign:'center',color:'var(--ink)'}}><caption>{""}{tr("Voto humano y elección del juez")}{""}</caption><thead><tr><th scope="col">{""}{tr("Humano")}{""}</th><th scope="col">{""}{tr("Juez: A")}{""}</th><th scope="col">{""}{tr("Juez: B")}{""}</th></tr></thead><tbody>{cells.map((row,i)=><tr key={i}><th scope="row">{i?'B':'A'}</th>{row.map((v,k)=><td key={k} style={{padding:12,background:i===k?'color-mix(in srgb, var(--viz-1) 20%, transparent)':'color-mix(in srgb, var(--viz-2) 20%, transparent)'}}>{v}</td>)}</tr>)}</tbody></table>
  {eligible.length===0?<p>{""}{tr("No hay votos humanos binarios: la cobertura y el acuerdo no están definidos.")}{""}</p>:<><svg viewBox="0 0 550 250" role="img" aria-label={tr("Acuerdo y cobertura por umbral de confianza")} style={{display:'block',width:'100%',maxWidth:600,margin:'1rem auto 0'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="75" x2="508" y1={py(v)} y2={py(v)} stroke="var(--line)"/><text x="67" y={py(v)+5} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?22:14}>{v*100} %</text></g>)}
   <line x1={px(threshold)} x2={px(threshold)} y1="45" y2="215" stroke="var(--ink-2)" strokeDasharray="4 4"/>
   {curve.map((v,i)=><g key={v.lo}>{(['coverage','agreement'] as const).map((key,j)=>v[key]===null?null:<g key={key}><line x1={px(v.lo)} y1={py(v[key] as number)} x2={px(v.hi)} y2={py(v[key] as number)} stroke={`var(--viz-${j===0?2:1})`} strokeWidth="2"/>{i>0&&curve[i-1][key]!==null&&<line x1={px(v.lo)} y1={py(curve[i-1][key] as number)} x2={px(v.lo)} y2={py(v[key] as number)} stroke={`var(--viz-${j===0?2:1})`} strokeWidth="2"/>}</g>)}</g>)}
   <text x="75" y="237" fill="var(--ink-2)" fontSize={narrow?22:14}>50 %</text><text x="508" y="237" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?22:14}>100 %</text><text x="291" y="237" textAnchor="middle" fill="var(--ink)" fontSize={narrow?22:14}>{""}{tr("Umbral")}{""}</text>
  </svg>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',color:'var(--ink)'}}><span><span style={{color:'var(--viz-1)'}}>● </span>{""}{tr("Acuerdo")}{""}</span><span><span style={{color:'var(--viz-2)'}}>● </span>{""}{tr("Cobertura")}{""}</span></div></>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Se promedian las probabilidades de A original en los dos órdenes. La confianza es la mayor de las dos probabilidades resultantes, condicionada a las etiquetas A/B: no está calibrada como probabilidad de acierto. Las curvas cambian en cada confianza observada; el umbral conserva los casos que lo igualan. Se excluyen")}{" "}{protocol.items.length-eligible.length} {" "}{tr("empates humanos y")}{" "}{ties} {" "}{tr("empates exactos del juez. Wilson 95 %:")}{" "}{ci?`${num(100*ci[0],1)}${en ? " % to " : " % a "}${num(100*ci[1],1)} %`:tr("no definido")}.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Fuente")}{" "}{data.source.id}{""}{tr(", revisión")}{" "}{data.source.revision}{""}{tr("; juez")}{" "}{judge.id}{""}{tr(", revisión")}{" "}{judge.revision}{""}{tr(". Cobertura sobre los pares binarios con ambos órdenes disponibles, no sobre todo el corpus;")}{" "}{protocol.requested} {" "}{tr("fueron solicitados. El intervalo supone pares independientes y no corrige selección ni contaminación. Una evaluación automática no reemplaza la diversidad de preferencias humanas.")}{""}</p>
 </Widget>;
}
export default function AiVsHumanAgreement({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando el acuerdo medido.")}{""}</p>;return report?.judges?.length?<Ready locale={locale} data={report}/>:<p>{""}{tr("El acuerdo entre juez y votos humanos espera una ejecución real del laboratorio.")}{""}</p>}
