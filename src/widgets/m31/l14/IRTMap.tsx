import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Readout,Legend} from '@/widgets/kit';
import result from './irt_result.json';

/** Ítems 2PL estimados en una simulación y errores sobre modelos reservados. */
export default function IRTMap({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [budget,setBudget]=useState('100'),[mode,setMode]=useState('information');
 const row=result.results.find(r=>r.budget===Number(budget)&&r.mode===mode&&r.rep===0)!;
 const selected=new Set(row.indices);
 const randomRows=result.results.filter(r=>r.budget===Number(budget)&&r.mode==='random');
 const randomMean=randomRows.reduce((s,r)=>s+r.mae_observed,0)/randomRows.length;
 return <Widget locale={locale} layout="bottom" controls={<><Segmented label={tr("Número de ítems")} value={budget} onChange={setBudget} options={[{value:'50',label:'50'},{value:'100',label:'100'},{value:'200',label:'200'}]}/><Segmented label={tr("Selección")} value={mode} onChange={setMode} options={[{value:'information',label:tr("Información en θ = 0")},{value:'random',label:tr("Aleatoria, réplica 1")}]}/></>} readouts={<><Readout label={tr("MAE frente a puntuación completa observada")} value={row.mae_observed.toFixed(4)}/><Readout label={tr("Media de 10 selecciones aleatorias")} value={randomMean.toFixed(4)}/></>} onReset={()=>{setBudget('100');setMode('information')}} hint={tr("Simulación 2PL ajustada con 80 modelos y 300 ítems; error calculado en 30 modelos reservados. La selección aleatoria mostrada es una de diez.")}>
 <Legend items={[{label:tr("No seleccionado"),color:'var(--ink-3)',kind:'dot'},{label:tr("Seleccionado"),color:'var(--viz-1)',kind:'dot'}]}/>
 <div style={{paddingBottom:'1.5rem'}}><Plot x={[-3,3]} y={[0,5]} equal={false} height={290} grid={false} ticks={false} xLabel={tr("Dificultad b")} yLabel={tr("Discriminación a")} ariaLabel={tr("Ítems estimados en el plano dificultad y discriminación")}>{result.a.map((a,i)=><PointMark key={i} at={[result.b[i],a]} color={selected.has(i)?'var(--viz-1)':'var(--ink-3)'} r={selected.has(i)?3.7:2.4}/>)}</Plot></div><p>{""}{tr("El eje de dificultad va de −3 a 3; el de discriminación, de 0 a 5. El mapa usa parámetros ajustados, no valores verdaderos. La media de las diez selecciones aleatorias es una referencia limitada a esta simulación y no garantiza que el criterio de información gane.")}{""}</p></Widget>;
}
