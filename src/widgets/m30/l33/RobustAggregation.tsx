import RobustAggregationEnglish from './RobustAggregation.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
type V=[number,number];
const base:V[]=[[-.6,.2],[-.3,-.5],[0,.4],[.25,-.2],[.5,.1],[.7,-.4]];
const format=(p:V)=>`(${num(p[0],2)}, ${num(p[1],2)})`;
function RobustAggregationSpanish(){
 const [hetero,setH]=useState(1),[mx,setX]=useState(3),[my,setY]=useState(3);const pts:V[]=[...base.map(([x,y]):V=>[x*hetero,y*hetero]),[mx,my]];
 const mean:V=[0,1].map(k=>pts.reduce((s,p)=>s+p[k],0)/pts.length) as V;
 const median:V=[0,1].map(k=>pts.map(p=>p[k]).sort((a,b)=>a-b)[3]) as V;
 const trimmed:V=[0,1].map(k=>pts.map(p=>p[k]).sort((a,b)=>a-b).slice(1,-1).reduce((a,b)=>a+b,0)/5) as V;
 const scores=pts.map((p,i)=>pts.map((v,j)=>({j,d:(v[0]-p[0])**2+(v[1]-p[1])**2})).filter(v=>v.j!==i).sort((a,b)=>a.d-b.d).slice(0,4).reduce((s,v)=>s+v.d,0));
 const index=scores.indexOf(Math.min(...scores)),krum=pts[index],X=(x:number)=>150+30*x,Y=(y:number)=>150-30*y;
 return <Widget layout="bottom" hint="Krum presupone un número acotado de clientes adversos y condiciones adicionales; no garantiza justicia bajo heterogeneidad." onReset={()=>{setH(1);setX(3);setY(3);}}
  controls={<><Slider label="Heterogeneidad honesta" value={hetero} min={0} max={2} step={.1} onChange={setH}/><Slider label="Actualización adversa x" value={mx} min={-4} max={4} step={.1} onChange={setX}/><Slider label="Actualización adversa y" value={my} min={-4} max={4} step={.1} onChange={setY}/></>}
  readouts={<><Readout label="Media" value={format(mean)}/><Readout label="Mediana" value={format(median)}/><Readout label="Media recortada" value={format(trimmed)}/><Readout label="Krum" value={`${format(krum)} · cliente ${index+1}`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Seis actualizaciones honestas artificiales y una adversa; la mediana y la media recortada actúan por coordenada. Krum usa f=1 y suma las distancias a los cuatro vecinos más próximos.</div>
   <svg viewBox="0 0 300 300" role="img" aria-label="Actualizaciones y resultados de cuatro agregadores" style={{width:'100%',maxWidth:'24rem'}}><line x1="30" y1="150" x2="270" y2="150" stroke="var(--line)"/><line x1="150" y1="30" x2="150" y2="270" stroke="var(--line)"/>{pts.map((p,i)=><circle key={i} cx={r2(X(p[0]))} cy={r2(Y(p[1]))} r="4" fill={i===6?'var(--danger-ink)':'var(--ink-2)'}/>)}{[mean,median,trimmed,krum].map((p,i)=><circle key={i} cx={r2(X(p[0]))} cy={r2(Y(p[1]))} r={6+i*1.5} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="2"/>)}</svg>
   <div>{['Media','Mediana','Media recortada','Krum'].map((label,i)=><span key={label} style={{color:`var(--viz-${i+1})`,marginRight:'1rem',display:'inline-block'}}>◯ {label}</span>)}</div>
   <div>Gris: clientes honestos; rojo: adverso. Krum selecciona un cliente completo, mientras la mediana y el recorte pueden combinar coordenadas de clientes distintos.</div></div>
 </Widget>;
}


export default function RobustAggregation({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <RobustAggregationEnglish /> : <RobustAggregationSpanish />;
}
