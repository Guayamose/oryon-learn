import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Select, Segmented, Readout, num } from '@/widgets/kit';

/** Formas locales y comunicación del reparto de una matmul de dimensiones divisibles. */
export default function Matmul({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [mode,setMode]=useState('columnas'),[t,setT]=useState(4);
  const m=1024,k=1024,n=2048, bytes=2*m*(mode==='filas'?n:k);
  return <Widget locale={locale} hint={tr("Cambia el eje y el número de rangos. En columnas se suman los gradientes de entrada; en filas se suman las salidas parciales.")} onReset={()=>{setMode('columnas');setT(4);}}
    controls={<><Segmented label={tr("Reparto de W")} value={mode} onChange={setMode} options={[{value:'columnas',label:en ? 'Columns' : 'Columnas'},{value:'filas',label:tr("Filas")},{value:'mlp',label:tr("Dos capas")}]}/><Select label={tr("Rangos")} value={String(t)} onChange={v=>setT(Number(v))} options={[2,4,8].map(v=>({value:String(v),label:String(v)}))}/></>}
    readouts={<><Readout label={tr("Colectiva")} value={mode==='columnas'?'Backward':mode==='filas'?'Forward':tr("Una por sentido")}/><Readout label={tr("Carga de una colectiva (MiB)")} value={num(bytes/2**20,2)}/><Readout label={tr("Enviados por rango y colectiva (MiB)")} value={num(2*(t-1)/t*bytes/2**20,2)}/></>}>
    <div style={{padding:'1rem'}}><p>Global: X 1024 × 1024 · W 1024 × 2048{mode==='mlp'?' · W₂ 2048 × 1024':' · Y 1024 × 2048'}</p><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'0.6rem'}}>{Array.from({length:t},(_,i)=><div key={i} style={{minWidth:0,padding:'0.6rem',border:'1px solid var(--line)'}}><strong>{""}{tr("Rango")}{" "}{i}</strong><p>{""}{tr("Fragmento de W")}{""}{mode==='mlp'?'₁':''}</p><div aria-label={`${en ? "Shard " : "Fragmento "}${i} ${en ? "of" : "de"} ${t}`} style={{display:'flex',flexDirection:mode==='filas'?'column':'row',height:'3rem',gap:'1px',background:'var(--surface-2)'}}>{Array.from({length:t},(_,j)=><div key={j} style={{flex:'1 1 0',background:j===i?'var(--viz-1)':'var(--surface-3)'}}/>)}</div><p>X: {m} × {mode==='filas'?num(k/t,0):k}</p><p>W: {mode==='filas'?num(k/t,0):k} × {mode==='filas'?n:num(n/t,0)}</p><p>{mode==='mlp'?`${en ? "Local intermediate: " : "Intermedia local: "}${m} × ${num(n/t,0)}${en ? "; local W₂: " : "; W₂ local: "}${num(n/t,0)} × ${k}`:`Y: ${m} × ${mode==='filas'?n:num(n/t,0)}${mode==='filas'?(en?' partial':' parcial'):''}`}</p></div>)}</div>{mode==='mlp'&&<p>{""}{tr("La activación intermedia queda local; se suma la salida de la segunda capa en forward y el gradiente de entrada en backward.")}{""}</p>}</div>
  </Widget>;
}
