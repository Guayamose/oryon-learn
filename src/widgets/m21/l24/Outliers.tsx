import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, num, useNarrow } from '@/widgets/kit';
import { Scene3D, Surface } from '@/widgets/kit/Scene3D';
import data from './activations.json';

/** Muestra activaciones reales y el efecto de las escalas de SmoothQuant. */
export default function Outliers({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [alpha,setAlpha]=useState(0.5);
  const narrow=useNarrow();
  const maxima=data.channels.map((_,j)=>Math.max(...data.x.map(row=>Math.abs(row[j]))));
  const scale=maxima.map((x,j)=>x**alpha/data.wmax[j]**(1-alpha));
  const z=(x:number,y:number)=>{const i=Math.max(0,Math.min(data.x.length-1,Math.round((x+3)/6*(data.x.length-1)))),j=Math.max(0,Math.min(15,Math.round((y+3)/6*15)));return Math.abs(data.x[i][j])/scale[j];};
  return <Widget locale={locale} hint={narrow ? tr("Cambia α. Los 16 canales se escogieron por su máximo en este prompt, no son una muestra imparcial.") : tr("Gira la superficie y cambia α. Los 16 canales se escogieron por su máximo en este prompt, no son una muestra imparcial.")} onReset={()=>setAlpha(0.5)}
    controls={<Slider label="α" value={alpha} min={0} max={1} step={0.05} onChange={setAlpha}/>}
    readouts={<><Readout label={tr("Máximo original")} value={num(Math.max(...maxima),3)}/><Readout label={tr("Máximo transformado")} value={num(Math.max(...data.x.flatMap(row=>row.map((v,j)=>Math.abs(v)/scale[j]))),3)}/></>}>
    {!narrow && <div style={{padding:'0.5rem'}}>{""}{tr("Superficie: token (eje horizontal) y canal seleccionado (eje lateral); altura proporcional a |X/s|. Interpolación por vecino más cercano.")}{""}</div>}
    {narrow ? <div style={{padding:'1rem'}}><p>{""}{tr("Mapa móvil: cada fila es un token y cada columna un canal; intensidad proporcional a |X/s|.")}{""}</p><div style={{display:'grid',gridTemplateColumns:'repeat(16,minmax(0,1fr))'}}>{data.x.flatMap((row,i)=>row.map((v,j)=><div key={`${i}-${j}`} style={{height:8,background:'var(--viz-1)',opacity:0.08+0.92*Math.abs(v)/scale[j]/Math.max(...data.x.flatMap(r=>r.map((u,k)=>Math.abs(u)/scale[k])))}}/>))}</div></div> : <Scene3D height={340} extent={3} camera={[7,-9,7]}><Surface f={(x,y)=>z(x,y)*2} x={[-3,3]} y={[-3,3]} resolution={48}/></Scene3D>}
  </Widget>;
}
