import { useState } from 'react';
import { Widget, Toggle, Segmented, Readout, num } from '@/widgets/kit';

/** Recorrido de placements en atención y MLP y memoria de la fórmula publicada. */
export default function Flow() {
  const [back,setBack]=useState('forward'),[sp,setSp]=useState(false);
  const b=8,s=2048,h=4096,a=32,t=8;
  const mem=s*b*h*((sp?34/t:10+24/t)+5*a*s/(h*t));
  const rows=back==='forward'
    ? [sp?'Secuencia fragmentada: normalización':'Normalización: réplica',sp?'All-gather de secuencia':'f: identidad', 'Q, K, V: cabezas locales','Proyección: suma parcial',sp?'Reduce-scatter por secuencia':'g: all-reduce', 'MLP: columnas, activación local, filas',sp?'Reduce-scatter por secuencia':'g: all-reduce']
    : [sp?'All-gather del gradiente':'g: identidad', 'MLP: gradientes locales',sp?'Reduce-scatter de entrada':'f: all-reduce',sp?'All-gather del gradiente':'g: identidad', 'Atención: gradientes locales',sp?'Reduce-scatter de entrada':'f: all-reduce', sp?'Secuencia fragmentada':'Réplica'];
  return <Widget hint="Cambia el sentido y activa secuencia. El número mostrado usa las hipótesis de la tabla de Korthikanti, no mide este navegador." onReset={()=>{setBack('forward');setSp(false);}}
    controls={<><Segmented label="Pasada" value={back} onChange={setBack} options={[{value:'forward',label:'Forward'},{value:'backward',label:'Backward'}]}/><Toggle label="Paralelismo de secuencia" checked={sp} onChange={setSp}/></>}
    readouts={<Readout label="Activaciones estimadas (MiB/capa/rango)" value={num(mem/2**20,2)}/>}>
    <div style={{padding:'1rem',display:'grid',gap:'0.35rem'}}><p>Ejemplo: b = 8, s = 2048, h = 4096, a = 32, t = 8.</p>{rows.map((v,i)=><div key={i} style={{padding:'0.55rem',borderLeft:`4px solid ${i%2?'var(--viz-2)':'var(--viz-1)'}`,background:'var(--surface-2)'}}>{i+1}. {v}</div>)}</div>
  </Widget>;
}
