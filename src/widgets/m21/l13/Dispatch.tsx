import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Toggle,Readout,num} from '@/widgets/kit';
const E=8,P=4,N=4,K=2;
export default function Dispatch({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [factor,F]=useState(1),[limited,L]=useState(false);
 const cap=Math.ceil(factor*P*N*K/E), used=Array(E).fill(0), matrix=Array.from({length:P},()=>Array(P).fill(0)), dropped=Array(E).fill(0), rows=[];
 for(let t=0;t<P*N;t++){
  const order=Array.from({length:E},(_,e)=>({e,score:Math.sin((t+1)*(e+3)*1.23)+Math.cos((t+2)*(e+1)*0.71)})).sort((a,b)=>b.score-a.score);
  const node=Math.floor(order[0].e/4), chosen=order.filter(x=>!limited||Math.floor(x.e/4)===node).slice(0,K);
  const labels=[];
  for(const {e} of chosen){const src=Math.floor(t/N),dst=Math.floor(e/2);if(used[e]<cap){used[e]++;matrix[src][dst]++;labels.push(`E${e}→GPU${dst}`);}else{dropped[e]++;labels.push(`E${e}${en ? " dropped" : " descartado"}`);}}
  rows.push({t,labels});
 }
 const loads=Array.from({length:P},(_,r)=>used[2*r]+used[2*r+1]);
 return <Widget locale={locale} hint={tr("Cada token elige dos expertos según puntuaciones deterministas. El límite por nodo restringe ambos a uno de los dos nodos y puede cambiar la selección; la capacidad se aplica globalmente por experto.")} onReset={()=>{F(1);L(false);}}
 controls={<><Slider label={tr("Factor de capacidad")} value={factor} min={0.5} max={2} step={0.25} onChange={F}/><Toggle label={tr("Limitar a un nodo")} checked={limited} onChange={L}/></>}
 readouts={<><Readout label={tr("Capacidad por experto")} value={num(cap,0)}/><Readout label={tr("Asignaciones descartadas")} value={num(dropped.reduce((a,b)=>a+b,0),0)}/><Readout label={tr("Carga mínima–máxima")} value={`${Math.min(...loads)}–${Math.max(...loads)}`}/></>}>
 <div style={{padding:'1rem',overflowX:'auto'}}><p>{""}{tr("Envíos aceptados: filas = GPU origen, columnas = GPU del experto. La diagonal es trabajo local, no tráfico de red.")}{""}</p><table><thead><tr><th>{""}{tr("Origen")}{""}</th>{Array.from({length:P},(_,r)=><th key={r}>GPU {r}</th>)}</tr></thead><tbody>{matrix.map((row,r)=><tr key={r}><th>GPU {r}</th>{row.map((n,c)=><td key={c} style={{background:n?'color-mix(in srgb, var(--viz-1) '+Math.min(100,25+n*20)+'%, var(--surface-2))':'var(--surface-2)',color:'var(--text)',textAlign:'center',padding:'0.6rem'}}>{n}</td>)}</tr>)}</tbody></table><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:6,marginTop:'1rem'}}>{rows.map(({t,labels})=><div key={t} style={{padding:'0.4rem',borderLeft:'3px solid var(--viz-2)',background:'var(--surface-2)'}}>Token {t}: {labels.join(', ')}</div>)}</div><p>{""}{tr("Expertos aceptados:")}{" "}{used.join(' · ')}{""}{tr(". El orden de prioridad para capacidad es token y posición del top-2; no se renormalizan pesos tras descartar.")}{""}</p></div>
 </Widget>;
}
