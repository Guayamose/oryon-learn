import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import data from './toy-data.json';
/** Resultados pregrabados por un entrenamiento NumPy descrito en la lección. */
export default function FeatureVectors({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [s,setS]=useState('0.9'); const row=data.cases.find(r=>String(r.sparsity)===s)!;
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)'];
 return <Widget layout="bottom" hint={en?"Choose the zero probability and compare the columns and their dimensionalities.":"Elige la probabilidad de cero y compara las columnas y sus dimensionalidades."} onReset={()=>setS('0.9')}
  controls={<Segmented label={en?"Zero probability":"Probabilidad de cero"} value={s} onChange={setS} options={data.cases.map(r=>({value:String(r.sparsity),label:String(r.sparsity)}))}/>}
  readouts={<><Readout label={en?"Loss on 10,000 new examples":"Pérdida en 10 000 ejemplos nuevos"} value={num(row.loss,4)}/><Readout label={en?"Zero-output baseline":"Referencia salida cero"} value={num(row.zero_loss,4)}/></>}>
  <div style={{padding:'1rem',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'1rem',alignItems:'center'}}>
   <svg viewBox="0 0 220 220" role="img" aria-label={en?"Five learned columns of matrix W":"Cinco columnas aprendidas de la matriz W"} style={{width:'100%',maxWidth:'260px'}}>
    <circle cx="110" cy="110" r="70" fill="none" stroke="var(--line)"/><line x1="20" x2="200" y1="110" y2="110" stroke="var(--line)"/><line x1="110" x2="110" y1="20" y2="200" stroke="var(--line)"/>
    {row.W[0].map((x,i)=><g key={i}><line x1="110" y1="110" x2={110+70*x} y2={110-70*row.W[1][i]} stroke={colors[i]} strokeWidth="3"/><circle cx={110+70*x} cy={110-70*row.W[1][i]} r="4" fill={colors[i]}/><text x={110+70*x+5} y={110-70*row.W[1][i]-5} fill="var(--ink)" fontSize="11">{i+1}</text></g>)}
   </svg>
   <div style={{display:'grid',gap:'0.5rem'}}>{row.dimension.map((v,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'5rem minmax(0,1fr) 3rem',alignItems:'center',gap:'0.4rem'}}><span>{en ? "Feature " : "Rasgo "}{i+1}</span><div style={{background:'var(--surface-2)',height:'0.7rem'}}><div style={{width:`${100*v}%`,height:'100%',background:colors[i]}}/></div><span>{num(v,2)}</span></div>)}</div>
  </div>
 </Widget>;
}

