import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Segmented, Readout, num } from '@/widgets/kit';

/** Recorrido de placements en atención y MLP y memoria de la fórmula publicada. */
export default function Flow({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [back,setBack]=useState('forward'),[sp,setSp]=useState(false);
  const b=8,s=2048,h=4096,a=32,t=8;
  const mem=s*b*h*((sp?34/t:10+24/t)+5*a*s/(h*t));
  const rows=back==='forward'
    ? [sp?tr("Secuencia fragmentada: normalización"):tr("Normalización: réplica"),sp?tr("All-gather de secuencia"):tr("f: identidad"), tr("Q, K, V: cabezas locales"),tr("Proyección: suma parcial"),sp?tr("Reduce-scatter por secuencia"):'g: all-reduce', tr("MLP: columnas, activación local, filas"),sp?tr("Reduce-scatter por secuencia"):'g: all-reduce']
    : [sp?tr("All-gather del gradiente"):tr("g: identidad"), tr("MLP: gradientes locales"),sp?tr("Reduce-scatter de entrada"):'f: all-reduce',sp?tr("All-gather del gradiente"):tr("g: identidad"), tr("Atención: gradientes locales"),sp?tr("Reduce-scatter de entrada"):'f: all-reduce', sp?tr("Secuencia fragmentada"):tr("Réplica")];
  return <Widget locale={locale} hint={tr("Cambia el sentido y activa secuencia. El número mostrado usa las hipótesis de la tabla de Korthikanti, no mide este navegador.")} onReset={()=>{setBack('forward');setSp(false);}}
    controls={<><Segmented label={tr("Pasada")} value={back} onChange={setBack} options={[{value:'forward',label:'Forward'},{value:'backward',label:'Backward'}]}/><Toggle label={tr("Paralelismo de secuencia")} checked={sp} onChange={setSp}/></>}
    readouts={<Readout label={tr("Activaciones estimadas (MiB/capa/rango)")} value={num(mem/2**20,2)}/>}>
    <div style={{padding:'1rem',display:'grid',gap:'0.35rem'}}><p>{""}{tr("Ejemplo: b = 8, s = 2048, h = 4096, a = 32, t = 8.")}{""}</p>{rows.map((v,i)=><div key={i} style={{padding:'0.55rem',borderLeft:`4px solid ${i%2?'var(--viz-2)':'var(--viz-1)'}`,background:'var(--surface-2)'}}>{i+1}. {v}</div>)}</div>
  </Widget>;
}
