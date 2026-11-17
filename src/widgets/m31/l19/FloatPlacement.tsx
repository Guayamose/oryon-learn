import { useState } from 'react';
import { Widget, Select, Slider, Readout, Legend } from '@/widgets/kit';

/** Simulación didáctica de capacidad, no reproducción del algoritmo de TeX. */
export default function FloatPlacement() {
  const [height,setHeight]=useState(40); const [where,setWhere]=useState('h');
  const remaining=35; const page=where==='h' && height<=remaining ? 1 : 2;
  const position=page===1?'hueco restante':where==='b'?'pie de página siguiente':where==='p'?'página de flotantes':'parte superior de página siguiente';
  return <Widget layout="bottom" hint="Cambia tamaño y preferencia. Es una simulación de capacidad, no el algoritmo completo de LaTeX." onReset={()=>{setHeight(40);setWhere('h');}} controls={<><Slider label="Altura del flotante (% de página)" value={height} min={10} max={90} step={5} onChange={setHeight}/><Select label="Primera preferencia" value={where} onChange={setWhere} options={[{value:'h',label:'h: aquí'}, {value:'t',label:'t: arriba'}, {value:'b',label:'b: abajo'}, {value:'p',label:'p: página de flotantes'}]}/></>} readouts={<><Readout label="Página simulada" value={String(page)}/><Readout label="Posición" value={position}/></>}>
    <Legend items={[{label:'Texto',color:'var(--surface-3)',kind:'area'},{label:'Flotante',color:'var(--viz-1)',kind:'area'}]} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'1rem'}}>{[1,2].map(p=><div key={p} style={{minWidth:0,border:'1px solid var(--line)',height:220,position:'relative',background:'var(--surface)'}}><span style={{position:'absolute',top:4,left:6,zIndex:1,background:'var(--surface)',padding:'2px 4px'}}>Página {p}</span>{p===1 && <div style={{position:'absolute',left:'8%',right:'8%',top:'15%',height:'50%',background:'var(--surface-3)'}} />}{p===page && <div style={{position:'absolute',left:'8%',right:'8%',height:`${height}%`,top:p===1?'65%':where==='b'?`${100-height}%`:'5%',background:'var(--viz-1)',opacity:0.55}} />}</div>)}</div>
  </Widget>;
}
