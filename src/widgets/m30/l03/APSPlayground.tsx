import {useState} from 'react';
import {Widget,Segmented,Slider,Toggle,Readout,num} from '@/widgets/kit';
import data from './digits.json';
type Method='lac'|'aps'|'raps';type Alpha='0.05'|'0.1'|'0.2';type Lam='0'|'0.02'|'0.05';type K='1'|'3'|'5';
function scores(p:number[],u:number,method:Method,lam:number,k:number){
 const order=p.map((_,i)=>i).sort((a,b)=>p[b]-p[a]||a-b),out=Array(p.length).fill(0);let cum=0;
 order.forEach((j,i)=>{out[j]=method==='lac'?1-p[j]:cum+u*p[j]+(method==='raps'?lam*Math.max(i+1-k,0):0);cum+=p[j];});return out;
}
export default function APSPlayground({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [method,setMethod]=useState<Method>('aps'),[alpha,setAlpha]=useState<Alpha>('0.1'),[lam,setLam]=useState<Lam>('0.02'),[kreg,setKreg]=useState<K>('3'),[randomized,setRandomized]=useState(true),[idx,setIdx]=useState(0);
 const calibration=data.cal_p.map((p,i)=>scores(p,randomized?data.cal_u[i]:0,method,Number(lam),Number(kreg))[data.cal_y[i]]).sort((a,b)=>a-b),k=Math.ceil((calibration.length+1)*(1-Number(alpha))),q=k>calibration.length?Infinity:calibration[k-1];
 const sets=data.test_p.map((p,i)=>scores(p,randomized?data.test_u[i]:0,method,Number(lam),Number(kreg)).map(x=>x<=q));
 const sorted=data.test_p.map((p,i)=>({i,confidence:Math.max(...p)})).sort((a,b)=>a.confidence-b.confidence),i=sorted[idx].i,p=data.test_p[i],chosen=sets[i],y=data.test_y[i];
 const hit=sets.filter((s,j)=>s[data.test_y[j]]).length/sets.length,avg=sets.reduce((a,s)=>a+s.filter(Boolean).length,0)/sets.length;
 const group=(hard:boolean)=>{const ids=data.test_p.map((p,j)=>({j,hard:Math.max(...p)<.8})).filter(v=>v.hard===hard);return ids.length?ids.filter(v=>sets[v.j][data.test_y[v.j]]).length/ids.length:NaN};
 return <Widget locale={locale} layout="bottom" hint={en ? "scikit-learn digits: 400 calibration and 597 test examples, fixed U per example; without randomization U=0. Empty sets are allowed. Hard means maximum confidence below 0.8; group coverage is descriptive." : "Dígitos de scikit-learn: 400 calibración y 597 test, U fija por ejemplo; sin aleatorización usamos U=0. Se permiten conjuntos vacíos. Difícil significa confianza máxima menor que 0.8; coberturas por grupo son descriptivas."} onReset={()=>{setMethod('aps');setAlpha('0.1');setLam('0.02');setKreg('3');setRandomized(true);setIdx(0)}} controls={<><Segmented label={en ? "Score" : "Puntuación"} value={method} onChange={setMethod} options={[{value:'lac',label:'LAC'},{value:'aps',label:'APS'},{value:'raps',label:'RAPS'}]}/><Segmented label="α" value={alpha} onChange={setAlpha} options={['0.05','0.1','0.2'].map(v=>({value:v as Alpha,label:v}))}/><Toggle label={en ? "Randomize" : "Aleatorizar"} checked={randomized} onChange={setRandomized}/><Segmented label="λ RAPS" value={lam} onChange={setLam} options={['0','0.02','0.05'].map(v=>({value:v as Lam,label:v}))}/><Segmented label="k RAPS" value={kreg} onChange={setKreg} options={['1','3','5'].map(v=>({value:v as K,label:v}))}/><Slider label={en ? "Example ordered by difficulty" : "Ejemplo ordenado por dificultad"} min={0} max={sorted.length-1} step={1} value={idx} onChange={setIdx}/></>} readouts={<><Readout label={en ? "Overall coverage" : "Cobertura total"} value={num(hit,3)}/><Readout label={en ? "Mean size" : "Tamaño medio"} value={num(avg,3)}/><Readout label={en ? "Hard / easy coverage" : "Cobertura difícil / fácil"} value={`${num(group(true),3)} / ${num(group(false),3)}`}/><Readout label={en ? "True label" : "Etiqueta verdadera"} value={String(y)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(100px,1fr))',gap:6,padding:16}}>{p.map((v,j)=><div key={j} style={{border:`1px solid ${chosen[j]?'var(--viz-1)':'var(--line)'}`,borderRadius:6,padding:8}}>{j}: {num(v,3)} {chosen[j]?'✓':''}</div>)}</div>
 </Widget>
}
