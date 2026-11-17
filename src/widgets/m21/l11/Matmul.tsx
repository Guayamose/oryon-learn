import { useState } from 'react';
import { Widget, Select, Segmented, Readout, num } from '@/widgets/kit';

/** Formas locales y comunicación del reparto de una matmul de dimensiones divisibles. */
export default function Matmul() {
  const [mode,setMode]=useState('columnas'),[t,setT]=useState(4);
  const m=1024,k=1024,n=2048, bytes=2*m*(mode==='filas'?n:k);
  return <Widget hint="Cambia el eje y el número de rangos. En columnas se suman los gradientes de entrada; en filas se suman las salidas parciales." onReset={()=>{setMode('columnas');setT(4);}}
    controls={<><Segmented label="Reparto de W" value={mode} onChange={setMode} options={[{value:'columnas',label:'Columnas'},{value:'filas',label:'Filas'},{value:'mlp',label:'Dos capas'}]}/><Select label="Rangos" value={String(t)} onChange={v=>setT(Number(v))} options={[2,4,8].map(v=>({value:String(v),label:String(v)}))}/></>}
    readouts={<><Readout label="Colectiva" value={mode==='columnas'?'Backward':mode==='filas'?'Forward':'Una por sentido'}/><Readout label="Carga de una colectiva (MiB)" value={num(bytes/2**20,2)}/><Readout label="Enviados por rango y colectiva (MiB)" value={num(2*(t-1)/t*bytes/2**20,2)}/></>}>
    <div style={{padding:'1rem'}}><p>Global: X 1024 × 1024 · W 1024 × 2048{mode==='mlp'?' · W₂ 2048 × 1024':' · Y 1024 × 2048'}</p><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'0.6rem'}}>{Array.from({length:t},(_,i)=><div key={i} style={{minWidth:0,padding:'0.6rem',border:'1px solid var(--line)'}}><strong>Rango {i}</strong><p>Fragmento de W{mode==='mlp'?'₁':''}</p><div aria-label={`Fragmento ${i} de ${t}`} style={{display:'flex',flexDirection:mode==='filas'?'column':'row',height:'3rem',gap:'1px',background:'var(--surface-2)'}}>{Array.from({length:t},(_,j)=><div key={j} style={{flex:'1 1 0',background:j===i?'var(--viz-1)':'var(--surface-3)'}}/>)}</div><p>X: {m} × {mode==='filas'?num(k/t,0):k}</p><p>W: {mode==='filas'?num(k/t,0):k} × {mode==='filas'?n:num(n/t,0)}</p><p>{mode==='mlp'?`Intermedia local: ${m} × ${num(n/t,0)}; W₂ local: ${num(n/t,0)} × ${k}`:`Y: ${m} × ${mode==='filas'?n:num(n/t,0)}${mode==='filas'?' parcial':''}`}</p></div>)}</div>{mode==='mlp'&&<p>La activación intermedia queda local; se suma la salida de la segunda capa en forward y el gradiente de entrada en backward.</p>}</div>
  </Widget>;
}
