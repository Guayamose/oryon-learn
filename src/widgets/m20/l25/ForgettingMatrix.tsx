import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Widget,num} from '@/widgets/kit';

type Metric={bits_per_byte:number;documents:number;bytes:number;tokens:number};
type Stage={id:string;label:string;metrics:{old:Metric;new:Metric}};
type Method={id:string;label:string;seed:number;stages:Stage[]};
type Report={quick:boolean;methods:Method[]};
const reports=import.meta.glob<Report>('./forgetting-report.json',{eager:true,import:'default'});

function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const methods=data.methods.filter(m=>m.stages.length>0);
 const [methodId,setMethod]=useState(methods[0].id);const [seed,setSeed]=useState(methods[0].seed);
 const methodOptions=methods.filter((m,i)=>methods.findIndex(x=>x.id===m.id)===i);
 const seeds=methods.filter(m=>m.id===methodId).map(m=>m.seed);
 const selected=methods.find(m=>m.id===methodId&&m.seed===seed)??methods.find(m=>m.id===methodId)??methods[0];
 const values=selected.stages.flatMap(s=>[s.metrics.old.bits_per_byte,s.metrics.new.bits_per_byte]).filter(Number.isFinite);
 const min=Math.min(...values),max=Math.max(...values);
 const background=(value:number)=>`color-mix(in srgb, var(--viz-1) ${Math.round(12+45*(max===min?.5:(value-min)/(max-min)))}%, var(--surface))`;
 const ordered=selected.stages.map(s=>s.id).join('|')==='Base|Tras A|Tras B';
 const bwt=ordered?selected.stages[1].metrics.old.bits_per_byte-selected.stages[2].metrics.old.bits_per_byte:null;
 const fwt=ordered?selected.stages[0].metrics.new.bits_per_byte-selected.stages[1].metrics.new.bits_per_byte:null;
 return <Widget locale={locale} layout="bottom" hint={tr("Compara las dos tareas antes y después de cada etapa.")} onReset={()=>{setMethod(methods[0].id);setSeed(methods[0].seed)}} controls={<><label>{""}{tr("Método")}{" "}<select value={selected.id} onChange={e=>{const id=e.target.value;setMethod(id);setSeed(methods.find(m=>m.id===id)!.seed)}}>{methodOptions.map(m=><option key={m.id} value={m.id}>{tr(m.label)}</option>)}</select></label><label>{""}{tr("Semilla")}{" "}<select value={selected.seed} onChange={e=>setSeed(Number(e.target.value))}>{seeds.map(s=><option key={s} value={s}>{s}</option>)}</select></label></>}>
  <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'separate',borderSpacing:'.3rem',textAlign:'center'}}><thead><tr><th scope="col">{""}{tr("Etapa")}{""}</th><th scope="col">General</th><th scope="col">{""}{tr("Noticias técnicas")}{""}</th></tr></thead><tbody>
   {selected.stages.map(stage=><tr key={stage.id}><th scope="row" style={{textAlign:'left'}}>{tr(stage.label)}</th>{(['old','new'] as const).map(domain=>{const m=stage.metrics[domain];return <td key={domain} style={{background:background(m.bits_per_byte),padding:'.65rem .4rem',borderRadius:'.4rem',color:'var(--ink)'}}><strong>{num(m.bits_per_byte,5)}</strong><br/><span style={{fontSize:'var(--text-xs)'}}>{m.documents} {" "}{tr("documentos")}{""}</span></td>})}</tr>)}
  </tbody></table></div>
  {bwt!==null&&fwt!==null&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Con utilidad = −bits/byte: transferencia hacia atrás en general")}{" "}{num(bwt,5)} {" "}{tr("y hacia delante en noticias")}{" "}{num(fwt,5)}{""}{tr(". La primera resta la pérdida tras la segunda etapa de la pérdida tras la primera; la segunda compara la pérdida antes y después de la primera etapa.")}{""}</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{data.quick?tr("Prueba corta. "):tr("Ejecución completa. ")}{""}{tr("Menos bits/byte es mejor. El color se escala dentro del método seleccionado; usa las cifras para comparar métodos. El test retenido es fijo y la disponibilidad de datos depende de la ejecución real; WikiText es un proxy general, no prueba de pertenencia al preentrenamiento.")}{""}</p>
 </Widget>;
}
export default function ForgettingMatrix({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando la matriz de tareas.")}{""}</p>;return report?.methods?.some(m=>m.stages.length>0)?<Ready locale={locale} data={report}/>:<p>{""}{tr("La matriz espera mediciones reales de tareas y etapas del laboratorio.")}{""}</p>}
