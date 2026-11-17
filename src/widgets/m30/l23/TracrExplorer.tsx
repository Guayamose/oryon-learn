import {useState} from 'react';
import {Widget, Segmented, Readout} from '@/widgets/kit';

/** Muestra una intervención realmente medida y el programa compilado conocido. */
export default function TracrExplorer(){
 const [layer,setLayer]=useState('3');
 const patched=layer==='3'?'3 · 2 · 1':'1 · 2 · 1';
 return <Widget layout="bottom" hint="Cambia la capa parcheada y compara la salida con la verdad conocida." onReset={()=>setLayer('3')} controls={<Segmented label="Salida de atención reemplazada" value={layer} onChange={setLayer} options={[0,1,2,3].map(x=>({value:String(x),label:`Capa ${x}`}))}/>} readouts={<><Readout label="Salida tras el parche" value={patched}/><Readout label="Restauración exacta" value={layer==='3'?'sí':'no'}/></>}>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(11rem,1fr))',gap:'1rem',padding:'1rem'}}>
   <div><strong>Entrada limpia</strong><p>1 · 2 · 3</p><span>Inversión: 3 · 2 · 1</span></div>
   <div><strong>Entrada corrupta</strong><p>1 · 2 · 1</p><span>Inversión: 1 · 2 · 1</span></div>
   <div><strong>SAE en el residual</strong><p>FVU: 0.142; L0: 27.56</p><span>Correlación no identifica el algoritmo.</span></div>
  </div>
 </Widget>;
}
