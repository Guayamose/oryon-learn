import {useState} from 'react';
import {Widget,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import data from './context-recorded.json';

export default function ContextProbe({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
 const [mode,setMode]=useState('shuffle'),[view,setView]=useState('one');const field=mode as 'shuffle'|'replace'|'drop';
 const series=[{name:tr("barajar", "shuffle"),color:'var(--viz-1)',points:data.rows.map(r=>[r.distance,r.shuffle] as [number,number])},{name:tr("sustituir", "replace"),color:'var(--viz-2)',points:data.rows.map(r=>[r.distance,r.replace] as [number,number])},{name:tr("eliminar", "drop"),color:'var(--viz-3)',points:data.rows.map(r=>[r.distance,r.drop] as [number,number])}];
 const first=data.rows[0][field],last=data.rows[data.rows.length-1][field];
 return <Widget locale={locale} layout="bottom" hint={tr("Los 128 objetivos son los mismos en todas las condiciones. El prefijo anterior a los últimos d tokens se perturba; el modelo y el objetivo no cambian.", "The same 128 targets are used in all conditions. The prefix before the last d tokens is perturbed; model and target do not change.")} onReset={()=>{setMode('shuffle');setView('one')}}
  controls={<><Segmented label={tr("Intervención", "Intervention")} value={mode} onChange={setMode} options={[{value:'shuffle',label:tr("Barajar", "Shuffle")},{value:'replace',label:tr("Sustituir", "Replace")},{value:'drop',label:tr("Eliminar", "Drop")}]}/><Segmented label={tr("Escala de la gráfica", "Chart scale")} value={view} onChange={setView} options={[{value:'one',label:tr("Seleccionada", "Selected")},{value:'all',label:tr("Todas", "All")}]}/></>}
  readouts={<><Readout label="Δ NLL con d=1" value={num(first,4)}/><Readout label="Δ NLL con d=128" value={num(last,4)}/><Readout label={tr("NLL original", "Original NLL")} value={num(data.base_nll,4)}/></>}>
  <div style={{padding:'1rem'}}><LineChart height={220} x={{label:tr("tokens recientes conservados d", "recent tokens retained d")}} y={{label:'Δ NLL'}} series={view==='all'?series:[series[['shuffle','replace','drop'].indexOf(mode)]]}/><p>{tr("El eje vertical muestra el cambio medio de NLL en nats; la escala se ajusta a las curvas visibles. Barajar preserva el multiconjunto de palabras lejanas; sustituir las toma del entrenamiento y eliminar reinicia el estado sobre el sufijo. Las diferencias pueden ser negativas en una muestra finita. En d=128 no se modifica el contexto.", "The vertical axis shows mean NLL change in nats; the scale fits the visible curves. Shuffle preserves the multiset of distant words; replace draws from training and drop resets state over the suffix. Differences can be negative in a finite sample. At d=128 the context is unchanged.")}</p></div>
 </Widget>;
}
