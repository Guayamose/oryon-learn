import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Readout} from '@/widgets/kit';
const stages=[['Ejecutar código original','Dependencias, archivos y entorno'],['Reproducir los números','Métricas, datos y versión'],['Reimplementar','Detalles omitidos y errores compartidos'],['Variar semillas','Sensibilidad a inicialización y muestreo'],['Cambiar dataset','Alcance fuera del conjunto inicial']];
export default function Staircase({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [stage,setStage]=useState(0);
 return <Widget locale={locale} layout="bottom" controls={<div role="group" aria-label={tr("Peldaño")}><button type="button" onClick={()=>setStage(Math.max(0,stage-1))} disabled={stage===0}>{""}{tr("Anterior")}{""}</button>{' '}<button type="button" onClick={()=>setStage(Math.min(4,stage+1))} disabled={stage===4}>{""}{tr("Siguiente")}{""}</button></div>} readouts={<Readout label={tr("Error o límite expuesto")} value={tr(stages[stage][1])}/>} onReset={()=>setStage(0)} hint={tr("Cada peldaño añade una prueba; superarlo no demuestra que el resultado generalice a todo contexto.")}>
 <ol style={{paddingLeft:'1.8rem'}}>{stages.map(([title,problem],i)=><li key={title} style={{padding:'.45rem',borderLeft:`4px solid ${i===stage?'var(--viz-1)':'var(--border)'}`,fontWeight:i===stage?700:400}}>{tr(title)}{i===stage&&<span> — {tr(problem)}</span>}</li>)}</ol></Widget>;
}
