import {useState} from 'react';
import {Widget, Segmented, Readout} from '@/widgets/kit';

/** Muestra una intervención realmente medida y el programa compilado conocido. */
export default function TracrExplorer({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [layer,setLayer]=useState('3');
 const patched=layer==='3'?'3 · 2 · 1':'1 · 2 · 1';
 return <Widget layout="bottom" hint={en?"Change the patched layer and compare output with known ground truth.":"Cambia la capa parcheada y compara la salida con la verdad conocida."} onReset={()=>setLayer('3')} controls={<Segmented label={en?"Replaced attention output":"Salida de atención reemplazada"} value={layer} onChange={setLayer} options={[0,1,2,3].map(x=>({value:String(x),label:`${en ? "Layer" : "Capa"} ${x}`}))}/>} readouts={<><Readout label={en?"Output after patching":"Salida tras el parche"} value={patched}/><Readout label={en?"Exact restoration":"Restauración exacta"} value={layer==='3'?(en?"yes":"sí"):'no'}/></>}>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(11rem,1fr))',gap:'1rem',padding:'1rem'}}>
   <div><strong>{en?"Clean input":"Entrada limpia"}</strong><p>1 · 2 · 3</p><span>{en?"Reversal: 3 · 2 · 1":"Inversión: 3 · 2 · 1"}</span></div>
   <div><strong>{en?"Corrupted input":"Entrada corrupta"}</strong><p>1 · 2 · 1</p><span>{en?"Reversal: 1 · 2 · 1":"Inversión: 1 · 2 · 1"}</span></div>
   <div><strong>{en?"SAE in the residual":"SAE en el residual"}</strong><p>FVU: 0.142; L0: 27.56</p><span>{en?"Correlation does not identify the algorithm.":"Correlación no identifica el algoritmo."}</span></div>
  </div>
 </Widget>;
}
