import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './teacher.json';
const names=['avión','auto','ave','gato','ciervo','perro','rana','caballo','barco','camión'];
const temps=[1,2,4,8] as const;
export default function Dark({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [index,setIndex]=useState(1), [mode,setMode]=useState(0), t=temps[index], namesMode=[tr("maestro"),'one-hot',tr("suavizado 0.1")], matrix=mode===0 ? data.means[String(t) as '1'|'2'|'4'|'8'] : names.map((_,i)=>names.map((__,j)=>mode===1 ? Number(i===j) : (i===j ? .91 : .01)));
 return <Widget locale={locale} hint={tr("Compara el maestro con one-hot y suavizado. La temperatura solo cambia las predicciones del maestro.")} onReset={()=>{setIndex(1);setMode(0)}} controls={<><Slider label={tr("Temperatura (índice)")} min={0} max={3} step={1} value={index} onChange={setIndex}/><Slider label={tr("Objetivo: 0 maestro, 1 one-hot, 2 suavizado")} min={0} max={2} step={1} value={mode} onChange={setMode}/></>} readouts={<><Readout label={tr("Objetivo")} value={namesMode[mode]} emphasis/><Readout label={tr("Temperatura del maestro")} value={String(t)}/><Readout label={tr("Imágenes de test")} value={String(data.n)}/><Readout label={tr("Exactitud del maestro, T = 1")} value={`${num(data.accuracy*100,1)} %`}/></>}>
 <div style={{padding:'1rem'}}><p>{""}{tr("Filas: etiqueta real. Columnas: clase objetivo. Cada fila suma uno; para el maestro son medias, no una matriz de aciertos.")}{""}</p><div style={{overflowX:"auto"}}><div style={{display:'grid',gridTemplateColumns:'3.1rem repeat(10, minmax(0,1fr))',gap:2,alignItems:'center',fontSize:'.65rem'}}><span></span>{names.map(n=><span key={n} style={{textAlign:'center',overflow:'hidden'}} title={tr(n)}>{tr(n).slice(0,3)}</span>)}{matrix.map((row,i)=><div key={names[i]} style={{display:'contents'}}><span>{tr(names[i])}</span>{row.map((v,j)=><span key={j} title={`${tr(names[i])} → ${tr(names[j])}: ${num(v*100,1)} %`} style={{background:`rgba(30, 100, 220, ${r2(0.12+0.85*v)})`,color:v>.42?'white':'var(--ink)',textAlign:'center',padding:'.4rem 0',borderRadius:2}}>{num(v*100,0)}</span>)}</div>)}</div></div><p style={{color:'var(--ink-2)'}}>{""}{tr("Valores en porcentaje. Para el maestro las filas tienen entre")}{" "}{Math.min(...data.counts)} {en ? "and" : "y"} {Math.max(...data.counts)} {" "}{tr("imágenes; el patrón refleja esta muestra. Los objetivos one-hot y suavizado son independientes de la imagen; el suavizado mezcla 90 % de etiqueta y 10 % uniforme.")}{""}</p></div></Widget>
}
