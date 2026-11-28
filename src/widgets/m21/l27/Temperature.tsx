import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './teacher.json';
const labels=['avión','auto','pájaro','gato','ciervo','perro','rana','caballo','barco','camión'];
const temperatures=[1,2,4,8];
function softmax(z:number[],t:number){const a=z.map(v=>v/t), m=Math.max(...a), ex=a.map(v=>Math.exp(v-m)), s=ex.reduce((x,y)=>x+y,0); return ex.map(v=>v/s);}
export default function Temperature({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [index,setIndex]=useState(3), t=temperatures[index], p=softmax(data.logits,t);
  const grad=Math.sqrt(p.reduce((s,v)=>s+(0.1-v)**2,0))/t;
  const raw=temperatures.map(T=>Math.sqrt(softmax(data.logits,T).reduce((s,v)=>s+(0.1-v)**2,0))/T);
  const scaled=raw.map((v,i)=>v*temperatures[i]**2), ymax=Math.max(...scaled,...raw)*1.1;
  const x=(i:number)=>38+i*82, y=(v:number)=>r2(120-v/ymax*95);
  return <Widget locale={locale} hint={tr("Cambia T para ver cómo cambian las probabilidades y el gradiente. El alumno de comparación tiene diez logits iguales.")} onReset={()=>setIndex(3)} controls={<Slider label={tr("Temperatura (índice)")} min={0} max={3} step={1} value={index} onChange={setIndex}/>} readouts={<><Readout label={tr("Temperatura")} value={String(t)} emphasis/><Readout label={tr("Norma del gradiente KL")} value={num(grad,4)}/><Readout label={tr("Norma con T²")} value={num(grad*t*t,4)}/></>}>
  <div style={{padding:'1rem'}}><p>{""}{tr("Maestro ResNet20: imagen de test")}{" "}{data.index}{""}{tr(", etiqueta gato; se eligió la primera cuyo primer resultado es gato y segundo perro.")}{""}</p><div aria-label={tr("Probabilidades por clase")}>{labels.map((label,i)=><div key={label} style={{display:'grid',gridTemplateColumns:'4.5rem 1fr 3.3rem',gap:'.5rem',alignItems:'center',margin:'.3rem 0',fontSize:'.85rem'}}><span>{tr(label)}</span><span style={{height:'.8rem',background:'var(--surface-2)',borderRadius:4}}><span style={{display:'block',height:'100%',width:`${r2(p[i]*100)}%`,background:'var(--viz-1)',borderRadius:4}}/></span><span>{num(p[i]*100,1)} %</span></div>)}</div><p>{""}{tr("Norma del gradiente: azul sin escalar; naranja con T². Temperaturas discretas con espacio uniforme.")}{""}</p><svg viewBox="0 0 310 155" role="img" aria-label={tr("Norma del gradiente frente a temperatura, con y sin corrección")} style={{width:'100%',maxWidth:450}}><line x1="38" y1="120" x2="284" y2="120" stroke="var(--ink-2)"/><line x1="38" y1="25" x2="38" y2="120" stroke="var(--ink-2)"/>{[raw,scaled].map((values,j)=><g key={j}><polyline points={values.map((v,i)=>`${x(i)},${y(v)}`).join(' ')} fill="none" stroke={j===0?'var(--viz-1)':'var(--viz-2)'} strokeWidth="2"/>{values.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r={i===index?4:2.5} fill={j===0?'var(--viz-1)':'var(--viz-2)'}/>)}</g>)}{temperatures.map((v,i)=><text key={v} x={x(i)} y="140" textAnchor="middle" fill="var(--ink)" fontSize="11">{v}</text>)}<text x="0" y="29" fill="var(--ink-2)" fontSize="10">{num(ymax,1)}</text><text x="20" y="123" fill="var(--ink-2)" fontSize="10">0</text></svg><p style={{color:'var(--ink-2)'}}>{""}{tr("El gradiente mostrado es respecto a los logits del alumno, con KL sin escalar y con T², para este solo ejemplo. No es una curva de entrenamiento.")}{""}</p></div></Widget>
}

