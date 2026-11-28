import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
type Node={seq:string;raw:number;ended:boolean;status:string};
function options(seq:string,depth:number):[string,number][]{if(depth===3)return [['EOS',1]];if(!seq)return [['A',.55],['B',.35],['EOS',.10]];if(seq.endsWith('A'))return [['A',.45],['B',.35],['EOS',.20]];return [['A',.10],['B',.10],['EOS',.80]];}
const length=(seq:string)=>seq.split(' ').filter(Boolean).length,lp=(n:number,a:number)=>((5+n)/6)**a;
function simulate(width:number,alpha:number){
 let live:Node[]=[{seq:'',raw:0,ended:false,status:'viva'}],finished:Node[]=[],levels:Node[][]=[];
 for(let depth=1;depth<=3;depth++){
  const expanded=live.flatMap(node=>options(node.seq,depth).map(([token,p])=>({seq:[node.seq,token].filter(Boolean).join(' '),raw:node.raw+Math.log(p),ended:token==='EOS',status:''})));
  const alive=expanded.filter(x=>!x.ended).sort((a,b)=>b.raw/lp(length(b.seq),alpha)-a.raw/lp(length(a.seq),alpha));
  const completed=[...finished,...expanded.filter(x=>x.ended)].sort((a,b)=>b.raw/lp(length(b.seq),alpha)-a.raw/lp(length(a.seq),alpha));
  const selected=new Set(alive.slice(0,width)),selectedFinished=new Set(completed.slice(0,width));expanded.forEach(x=>x.status=x.ended?(selectedFinished.has(x)?'terminada':'podada'):selected.has(x)?'viva':'podada');
  levels.push(expanded);live=alive.slice(0,width);finished=completed.slice(0,width);
 }
 return {levels,winner:finished[0]};
}
export default function Beam({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [width,W]=useState(2),[alpha,A]=useState(.6),[depth,D]=useState(2),r=simulate(width,alpha);
 return <Widget locale={locale} hint={tr("Cada fila expande las hipótesis vivas de la anterior. Las terminadas se guardan aparte; se fuerza EOS en el tercer paso para acotar el ejemplo.")} onReset={()=>{W(2);A(.6);D(2);}}
 controls={<><Slider label={tr("Ancho del haz")} value={width} min={1} max={6} step={1} onChange={W}/><Slider label={tr("Normalización α")} value={alpha} min={0} max={2} step={.2} onChange={A}/><Slider label={tr("Profundidad visible")} value={depth} min={1} max={3} step={1} onChange={D}/></>}
 readouts={<><Readout label={tr("Mejor terminada al final")} value={r.winner?.seq??'—'}/><Readout label={tr("Log-probabilidad")} value={r.winner?num(r.winner.raw,3):'—'}/></>}>
 <div style={{padding:'1rem'}}>{r.levels.slice(0,depth).map((nodes,i)=><div key={i} style={{marginBottom:12}}><strong>{""}{tr("Paso")}{" "}{i+1}</strong><div style={{display:'flex',flexWrap:'wrap',gap:5,marginTop:6}}>{nodes.map(n=><div key={n.seq} style={{padding:'.45rem',borderLeft:`4px solid ${n.status==='viva'?'var(--viz-1)':n.status==='terminada'?'var(--viz-3)':'var(--viz-axis)'}`,background:'var(--surface-2)',opacity:n.status==='podada'?.65:1}}><strong>{n.seq}</strong><br/><small>{tr(n.status)} · logp {num(n.raw,2)}</small></div>)}</div></div>)}<p>{""}{tr("El prefijo identifica el padre. Azul: viva; verde: terminada; gris: podada. El ganador se ordena por logp / ((5 + longitud)/6)^α, contando EOS; se muestra el resultado tras completar los tres pasos.")}{""}</p></div>
 </Widget>;
}
