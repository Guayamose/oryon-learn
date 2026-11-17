import {useState} from 'react';
import {Widget,Select,Readout,num,pct} from '@/widgets/kit';
import data from './dashboard-data.json';
/** Explora ejemplos y efectos de tres latentes medidos en GPT-2. */
export default function FeatureDashboard(){
 const [index,setIndex]=useState('0'),[labels,setLabels]=useState(['','','']),[flagged,setFlagged]=useState([false,false,false]);
 const i=Number(index),row=data[i],max=Math.max(...row.histogram,1);
 return <Widget layout="bottom" hint="Compara cuantiles, efectos en logits y la explicación automática antes de poner una etiqueta." onReset={()=>{setIndex('0');setLabels(['','','']);setFlagged([false,false,false])}} controls={<><Select label="Latente" value={index} onChange={setIndex} options={data.map((r,i)=>({value:String(i),label:`Latente ${r.feature}`}))}/><label>Tu etiqueta <input value={labels[i]} onChange={e=>setLabels(labels.map((x,j)=>j===i?e.target.value:x))} style={{display:'block',width:'100%'}} /></label><label><input type="checkbox" checked={flagged[i]} onChange={e=>setFlagged(flagged.map((x,j)=>j===i?e.target.checked:x))}/> Posible polisemia</label></>} readouts={<><Readout label="Frecuencia en selección" value={pct(row.frequency)}/><Readout label="Precisión de la regla en test" value={row.precision===null?'sin predicciones':pct(row.precision)}/><Readout label="Exhaustividad de la regla" value={row.recall===null?'no definida':pct(row.recall)}/></>}>
 <div style={{padding:'1rem',display:'grid',gap:'1rem'}}><div><strong>Activaciones por cuantiles</strong>{row.examples.map(e=><p key={e.quantile}>{e.quantile}: <code>{e.context}</code> · {num(e.value,2)}</p>)}</div>
 <div><strong>Histograma en 1503 posiciones</strong><svg viewBox="0 0 420 120" role="img" aria-label="Histograma de activaciones" style={{width:'100%',maxWidth:'30rem',display:'block'}}>{row.histogram.map((v,j)=><rect key={j} x={j*40+10} y={100-85*v/max} width="36" height={85*v/max} fill="var(--viz-1)"/>)}<text x="10" y="117" fill="var(--ink)" fontSize="12">0</text><text x="340" y="117" fill="var(--ink)" fontSize="12">{num(row.histogram_max,1)}</text></svg></div>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(13rem,1fr))',gap:'1rem'}}><div><strong>Mayores cambios de logit</strong>{row.promoted.map((x,j)=><p key={j}><code>{x.token}</code> {num(x.delta,2)}</p>)}</div><div><strong>Menores cambios de logit</strong>{row.suppressed.map((x,j)=><p key={j}><code>{x.token}</code> {num(x.delta,2)}</p>)}</div></div>
 <div>Regla automática: «el token es <code>{row.explanation_token}</code>». Se evaluó en {row.test_predicted} predicciones positivas; una precisión alta con baja exhaustividad puede ocultar la mayoría de activaciones.</div></div>
 </Widget>;
}
