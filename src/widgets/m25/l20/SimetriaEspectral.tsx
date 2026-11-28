import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';

type Choice = 'original' | 'signo' | 'rotacion';
// Base ortonormal del autoespacio de autovalor 2 del ciclo C4.
const a=[1,0,-1,0].map(x=>x/Math.SQRT2), b=[0,1,0,-1].map(x=>x/Math.SQRT2);
export default function SimetriaEspectral({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
 const [choice,setChoice]=useState<Choice>('original');
 const c=choice==='rotacion'?Math.SQRT1_2:1, s=choice==='rotacion'?Math.SQRT1_2:0;
 const v=a.map((x,i)=>(choice==='signo'?-1:1)*(c*x+s*b[i]));
 const w=a.map((x,i)=>-s*x+c*b[i]);
 const naive=v[0], sign=2*v[0]*v[0], projector=v[0]*v[0]+w[0]*w[0];
 return <Widget locale={locale} hint={en?"Try a sign change and basis rotation in the same eigenspace.":"Prueba un cambio de signo y una rotación de la base del mismo autoespacio."} onReset={()=>setChoice('original')}
 controls={<Segmented label="Base" value={choice} onChange={setChoice} options={[{value:'original',label:'Original'},{value:'signo',label:en?'Flip sign':'Cambiar signo'},{value:'rotacion',label:en?'Rotate 45°':'Rotar 45°'}]}/>} readouts={<><Readout label={en?"Naive v₀":"Ingenuo v₀"} value={naive.toFixed(3)}/><Readout label="φ(v₀)+φ(-v₀)" value={sign.toFixed(3)}/><Readout label={en?"Projector P₀₀":"Proyector P₀₀"} value={projector.toFixed(3)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en?"C4 cycle: eigenvalue 2 has multiplicity two. Columns v and w are an orthonormal basis; all values are computed in the browser.":"Ciclo C4: el autovalor 2 tiene multiplicidad dos. Columnas v y w son una base ortonormal; todos los valores se calculan en el navegador."}</p><table style={{width:'100%',textAlign:'center',borderCollapse:'collapse'}}><thead><tr><th>{en?"Node":"Nodo"}</th><th>v</th><th>w</th><th>v² + w²</th></tr></thead><tbody>{v.map((x,i)=><tr key={i}><th>{i}</th><td>{x.toFixed(3)}</td><td>{w[i].toFixed(3)}</td><td>{(x*x+w[i]*w[i]).toFixed(3)}</td></tr>)}</tbody></table><p style={{color:'var(--ink-2)'}}>{en?"We use φ(x)=x²+x. Summing with φ(-x) ignores sign, but not a rotation mixing columns; projector VVᵀ ignores any orthonormal basis of the same space.":"Usamos φ(x)=x²+x. La suma con φ(-x) ignora el signo, pero no una rotación que mezcla columnas; el proyector VVᵀ sí ignora toda base ortonormal del mismo espacio."}</p></div>
 </Widget>;
}
