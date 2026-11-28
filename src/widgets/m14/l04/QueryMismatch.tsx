import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function QueryMismatch({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [a,setA]=useState(4),[b,setB]=useState(3.5),[c,setC]=useState(2.5),total=a+b+c;
 const p=[0,a/total,b/total,0,c/total,0,0,0];
 const modes=[0,1,2].map(j=>{const one=p.reduce((s,v,i)=>s+(((i>>(2-j))&1)?v:0),0);return one>.5?1:0;});
 const mpe=p.indexOf(Math.max(...p)),pair=Array.from({length:4},(_,i)=>p[2*i]+p[2*i+1]),map=pair.indexOf(Math.max(...pair));
 const bit=(v:number,n:number)=>v.toString(2).padStart(n,'0');
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Change the weights of 001, 010 and 100. The joint is normalized and ties choose the lower index.':'Cambia los pesos de 001, 010 y 100. La conjunta se normaliza y los empates se resuelven eligiendo el índice menor.'} onReset={()=>{setA(4);setB(3.5);setC(2.5);}} controls={<><Slider label={en?'Weight of 001':'Peso de 001'} value={a} min={.5} max={8} step={.5} onChange={setA}/><Slider label={en?'Weight of 010':'Peso de 010'} value={b} min={.5} max={8} step={.5} onChange={setB}/><Slider label={en?'Weight of 100':'Peso de 100'} value={c} min={.5} max={8} step={.5} onChange={setC}/></>} readouts={<><Readout label={en?'Marginal modes (X,Y,Z)':'Modos marginales (X,Y,Z)'} value={modes.join('')}/><Readout label={en?'Probability of that vector':'Probabilidad de ese vector'} value={p[4*modes[0]+2*modes[1]+modes[2]].toFixed(3)}/><Readout label={en?'MPE of all three':'MPE de las tres'} value={bit(mpe,3)}/><Readout label={en?'Marginal MAP of (X,Y)':'MAP marginal de (X,Y)'} value={bit(map,2)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:'.5rem',textAlign:'center'}}>{p.map((v,i)=><div key={i} style={{border:'1px solid var(--border)',borderRadius:8,padding:'.5rem'}}><strong>{bit(i,3)}</strong><br/>{v.toFixed(3)}</div>)}</div>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'The table is a synthetic model supported on three states. Marginal MAP sums Z before maximizing over X,Y; MPE maximizes the full joint.':'La tabla es un modelo sintético con soporte solo en tres estados. El MAP marginal suma Z antes de maximizar sobre X,Y; MPE maximiza la conjunta completa.'}</p>
 </Widget>;
}
