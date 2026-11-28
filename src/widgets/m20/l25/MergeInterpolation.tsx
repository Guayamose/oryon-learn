import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Slider,Widget,num,useNarrow} from '@/widgets/kit';

type Measurement={method:string;coefficient:number;density:number;old:{bits_per_byte:number};new:{bits_per_byte:number};max_weight_error:number};
type Report={quick:boolean;source:string;measurements:Measurement[];mergekit_revision:string};
const reports=import.meta.glob<Report>('./merge-report.json',{eager:true,import:'default'});
const titles:Record<string,string>={interpolation:'Interpolación A a B',task_arithmetic:'Task arithmetic',ties:'TIES',dare:'DARE'};
function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const narrow=useNarrow();
 const methods=Array.from(new Set(data.measurements.map(x=>x.method)));
 const [method,setMethod]=useState(methods[0]);
 const densities=Array.from(new Set(data.measurements.filter(x=>x.method===method).map(x=>x.density))).sort((a,b)=>a-b);
 const [density,setDensity]=useState(densities[0]);
 const chosen=densities.includes(density)?density:densities[0];
 const points=data.measurements.filter(x=>x.method===method&&x.density===chosen).sort((a,b)=>a.coefficient-b.coefficient);
 const lo=Math.min(...points.map(x=>x.coefficient)),hi=Math.max(...points.map(x=>x.coefficient));
 const max=Math.max(...points.flatMap(x=>[x.old.bits_per_byte,x.new.bits_per_byte]));
 const min=Math.min(...points.flatMap(x=>[x.old.bits_per_byte,x.new.bits_per_byte]));
 const pad=Math.max((max-min)*.15,.01), y=(v:number)=>210-160*(v-min+pad)/(max-min+2*pad),x=(v:number)=>70+430*(hi===lo?.5:(v-lo)/(hi-lo));
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia el método y la densidad; cada punto es una evaluación guardada.")} onReset={()=>{setMethod(methods[0]);setDensity(data.measurements.find(z=>z.method===methods[0])?.density??1)}} controls={<>
  <label>{""}{tr("Método")}{" "}<select value={method} onChange={e=>{const next=e.target.value;setMethod(next);setDensity(data.measurements.find(z=>z.method===next)?.density??1)}}>{methods.map(m=><option key={m} value={m}>{tr(titles[m]??m)}</option>)}</select></label>
  {densities.length>1&&<Slider label={tr("Densidad medida")} min={0} max={densities.length-1} step={1} value={densities.indexOf(chosen)} onChange={v=>setDensity(densities[v])} format={v=>`${num(100*densities[v],0)} %`}/>}
 </>}>
  <svg viewBox="0 0 550 260" role="img" aria-label={tr("Bits por byte en los dominios antiguo y nuevo")} style={{width:'100%',display:'block',maxWidth:620,margin:'auto'}}>
   {[min,max].map((v,i)=><g key={i}><line x1="70" x2="500" y1={y(v)} y2={y(v)} stroke="var(--line)"/><text x="62" y={y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?22:14}>{num(v,2)}</text></g>)}
   {(['old','new'] as const).map((task,i)=><g key={task}><polyline points={points.map(p=>`${x(p.coefficient)},${y(p[task].bits_per_byte)}`).join(' ')} fill="none" stroke={i?'var(--viz-2)':'var(--viz-1)'} strokeWidth="2"/>{points.map(p=><circle key={p.coefficient} cx={x(p.coefficient)} cy={y(p[task].bits_per_byte)} r="4" fill={i?'var(--viz-2)':'var(--viz-1)'} stroke="var(--ink)" strokeWidth=".8"/>)}</g>)}
   <text x="70" y="238" fill="var(--ink-2)" fontSize={narrow?22:14}>{num(lo,2)}</text><text x="500" y="238" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?22:14}>{num(hi,2)}</text><text x="285" y="257" textAnchor="middle" fill="var(--ink)" fontSize={narrow?22:14}>{""}{tr("Coeficiente")}{""}</text>
  </svg>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',color:'var(--ink)'}}><span><span style={{color:'var(--viz-1)'}}>● </span>{""}{tr("Dominio antiguo")}{""}</span><span><span style={{color:'var(--viz-2)'}}>● </span>{""}{tr("Dominio nuevo")}{""}</span></div>
  <div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'right'}}><thead><tr><th scope="col">{""}{tr("Coeficiente")}{""}</th><th scope="col">{""}{tr("Antiguo")}{""}</th><th scope="col">{""}{tr("Nuevo")}{""}</th></tr></thead><tbody>{points.map(p=><tr key={p.coefficient}><th scope="row">{num(p.coefficient,2)}</th><td>{num(p.old.bits_per_byte,5)}</td><td>{num(p.new.bits_per_byte,5)}</td></tr>)}</tbody></table></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Menos bits por byte significa menor pérdida en el conjunto evaluado. Se muestran solo coeficientes y densidades ejecutados, con interpolación visual entre puntos; no son exactitudes. La escala de la ordenada se ajusta al método seleccionado.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{data.quick?tr("Ensayo reducido. "):tr("Ensayo completo. ")}{tr(data.source)} {" "}{tr("La comparación de pesos usa mergekit revisión")}{" "}{data.mergekit_revision}{""}{tr("; el error máximo entre sus pesos y los propios queda en el informe. La fusión no garantiza conservar ambas capacidades.")}{""}</p>
 </Widget>;
}
export default function MergeInterpolation({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const data=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando los resultados de fusión.")}{""}</p>;return data?.measurements?.length?<Ready locale={locale} data={data}/>:<p>{""}{tr("La interpolación espera mediciones reales del laboratorio de fusión.")}{""}</p>}
