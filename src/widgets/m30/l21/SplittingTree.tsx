import {useState} from 'react';
import {Widget,Segmented,Readout,num,pct} from '@/widgets/kit';
import data from './splitting-data.json';

/** Candidatos medidos de correspondencia entre diccionarios públicos de tres tamaños. */
export default function SplittingTree(){
 const [step,setStep]=useState('0');const s=Number(step);
 return <Widget layout="bottom" hint="Avanza por los diccionarios; similitud de dirección no equivale a identidad semántica." onReset={()=>setStep('0')} controls={<Segmented label="Tamaño del diccionario" value={step} onChange={setStep} options={data.sizes.map((n,i)=>({value:String(i),label:n.toLocaleString('en-US')}))}/>} readouts={<><Readout label="Posiciones observadas" value={String(data.positions)}/><Readout label="Alguna candidata activa, padre inactivo" value={`${data.child_active_parent_inactive} / ${data.child_either}`}/></>}>
 <div style={{padding:'1rem',display:'grid',gap:'.75rem'}}><div style={{padding:'.75rem',border:'1px solid var(--line)'}}>1536: latente {data.parent} · activo {data.parent_active} veces</div>
 {s>=1&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(10rem,1fr))',gap:'.75rem'}}>{data.children.map((id,i)=><div key={id} style={{padding:'.75rem',border:'1px solid var(--line)'}}>6144: {id}<br/>coseno {num(data.cosines[i],5)}<br/>activa {pct(data.child_rates[i])}</div>)}</div>}
 {s>=2&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(10rem,1fr))',gap:'.75rem'}}>{data.grandchildren.map((id,i)=><div key={id} style={{padding:'.75rem',border:'1px solid var(--line)'}}>24576: {id}<br/>coseno {num(data.grand_cosines[i],5)}<br/>activa {pct(data.grand_rates[i])}</div>)}</div>}
 <p>Las columnas candidatas se eligieron por similitud de decodificador; las frecuencias describen una muestra de texto, no una validación de significado.</p></div>
 </Widget>;
}
