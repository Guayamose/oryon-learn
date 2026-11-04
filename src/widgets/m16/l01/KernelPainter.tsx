import { useEffect, useState } from 'react';
import { Histogram, Readout, Select, Widget, num } from '@/widgets/kit';
import { correlate, imageModel, sobelX, sobelY, type Border } from './lib';
import { Raster } from './Visual';

const presets:{[key:string]:number[]}={identidad:[0,0,0,0,1,0,0,0,0],caja:Array(9).fill(1/9),gaussiano:[1,2,1,2,4,2,1,2,1].map(x=>x/16),sobelx:sobelX,sobely:sobelY,laplaciano:[0,1,0,1,-4,1,0,1,0],realce:[0,-1,0,-1,5,-1,0,-1,0],cero:Array(9).fill(0)};
const source=imageModel();
export default function KernelPainter(){
 const [kernel,setKernel]=useState(presets.identidad);const [draft,setDraft]=useState(presets.identidad.map(String));const [preset,setPreset]=useState('identidad');const [border,setBorder]=useState<Border>('edge');const [ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 const output=correlate(source,kernel,3,border);const vals=output.values; const avg=vals.reduce((a,b)=>a+b,0)/vals.length;
 return <Widget layout="bottom" hint="Edita un coeficiente o elige un filtro y compara las respuestas con signo." onReset={()=>{setKernel(presets.identidad);setDraft(presets.identidad.map(String));setPreset('identidad');setBorder('edge');}}
 controls={<><Select label="Núcleo" value={preset} onChange={v=>{setPreset(v);if(presets[v]){setKernel(presets[v]);setDraft(presets[v].map(String));}}} options={[...Object.keys(presets).map(x=>({value:x,label:x})),{value:'manual',label:'Manual'}]}/><Select<Border> label="Borde" value={border} onChange={setBorder} options={[{value:'edge',label:'Replicar'},{value:'zero',label:'Ceros'},{value:'wrap',label:'Circular'}]}/><div style={{display:'grid',gridTemplateColumns:'repeat(3, minmax(0, 5rem))',gap:6}}>{draft.map((v,i)=><input key={i} aria-label={`Peso fila ${Math.floor(i/3)+1} columna ${i%3+1}`} type="text" inputMode="decimal" value={v} onChange={e=>{const text=e.currentTarget.value,n=Number(text.replace(',','.'));setDraft(old=>old.map((x,j)=>j===i?text:x));if(text.trim()!==''&&Number.isFinite(n)){setKernel(old=>old.map((x,j)=>j===i?Math.max(-10,Math.min(10,n)):x));setPreset('manual');}}} onBlur={()=>setDraft(old=>old.map((x,j)=>j===i?String(kernel[i]):x))} style={{width:'100%',minWidth:0}}/>)}</div></>}
 readouts={<><Readout label="Suma del núcleo" value={num(kernel.reduce((a,b)=>a+b,0),3)}/><Readout label="Mínimo crudo" value={num(Math.min(...vals),3)}/><Readout label="Máximo crudo" value={num(Math.max(...vals),3)}/><Readout label="Media cruda" value={num(avg,3)}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Correlación, sin invertir el núcleo, sobre una imagen geométrica de 32×32: fondo 0,12, rectángulo +0,45 y disco +0,35. Azul indica valor positivo y naranja negativo; intensidad de pantalla saturada a magnitud 1. Las lecturas y el histograma usan valores crudos.</p>
 {ready?<><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12}}><div>Original<Raster image={source} label="Imagen original"/></div><div>Respuesta<Raster image={output} signed label="Respuesta con signo"/></div></div><Histogram values={vals} bins={20} x={{label:'Respuesta cruda'}} y={{label:'Píxeles'}} height={190}/></>:<div role="status" style={{height:300}}>Preparando imágenes…</div>}
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Los pesos manuales se limitan a [−10, 10]. Con extensión circular, suma 1 preserva la media global. Replicar y rellenar con ceros pueden cambiarla; suma 0 anula una imagen constante solo si la extensión conserva esa constante.</p>
 </Widget>;
}
