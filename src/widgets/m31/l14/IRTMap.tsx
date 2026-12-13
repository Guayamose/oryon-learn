import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Readout,usePlot} from '@/widgets/kit';
import result from './irt_result.json';

function SelectedMark({x,y}:{x:number;y:number}){
 const {sx,sy}=usePlot();
 return <rect x={sx(x)-3.5} y={sy(y)-3.5} width="7" height="7" fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth="1"/>;
}
/** Ítems 2PL estimados en una simulación y errores sobre modelos reservados. */
export default function IRTMap({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [budget,setBudget]=useState('100'),[mode,setMode]=useState('information');
 const row=result.results.find(r=>r.budget===Number(budget)&&r.mode===mode&&r.rep===0)!;
 const selected=new Set(row.indices);
 const randomRows=result.results.filter(r=>r.budget===Number(budget)&&r.mode==='random');
 const randomMean=randomRows.reduce((s,r)=>s+r.mae_observed,0)/randomRows.length;
 return <Widget locale={locale} layout="bottom" controls={<><Segmented label={tr("Número de ítems")} value={budget} onChange={setBudget} options={[{value:'50',label:'50'},{value:'100',label:'100'},{value:'200',label:'200'}]}/><Segmented label={tr("Selección")} value={mode} onChange={setMode} options={[{value:'information',label:tr("Información en θ = 0")},{value:'random',label:tr("Aleatoria, réplica 1")}]}/></>} readouts={<><Readout label={tr("MAE frente a puntuación completa observada")} value={row.mae_observed.toFixed(4)}/><Readout label={tr("Media de 10 selecciones aleatorias")} value={randomMean.toFixed(4)}/></>} onReset={()=>{setBudget('100');setMode('information')}} hint={tr("Simulación 2PL ajustada con 80 modelos y 300 ítems; error calculado en 30 modelos reservados. La selección aleatoria mostrada es una de diez.")}>
 <p style={{display:'flex',flexWrap:'wrap',gap:'0.4rem 1rem'}}><span style={{display:'inline-flex',alignItems:'center',gap:'0.25rem'}}><svg width="16" height="12" aria-hidden="true"><circle cx="7" cy="6" r="3" fill="var(--ink-3)"/></svg>{tr("No seleccionado")}</span><span style={{display:'inline-flex',alignItems:'center',gap:'0.25rem'}}><svg width="16" height="12" aria-hidden="true"><rect x="3" y="2" width="8" height="8" fill="var(--viz-1)"/></svg>{tr("Seleccionado")}</span></p>
 <div style={{paddingBottom:'1.5rem'}}><Plot x={[-3,3]} y={[0,5]} equal={false} height={290} grid={false} ticks={false} xLabel={tr("Dificultad b")} yLabel={tr("Discriminación a")} ariaLabel={tr("Ítems estimados en el plano dificultad y discriminación")}>{result.a.map((a,i)=>selected.has(i)?<SelectedMark key={i} x={result.b[i]} y={a}/>:<PointMark key={i} at={[result.b[i],a]} color="var(--ink-3)" r={2.4}/>)}</Plot></div><p>{""}{tr("El eje de dificultad va de −3 a 3; el de discriminación, de 0 a 5. El mapa usa parámetros ajustados, no valores verdaderos. La media de las diez selecciones aleatorias es una referencia limitada a esta simulación y no garantiza que el criterio de información gane.")}{""}</p></Widget>;
}
