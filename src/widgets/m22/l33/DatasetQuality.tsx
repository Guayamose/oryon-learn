import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Select, Readout, num } from '@/widgets/kit';
import raw from './offline-results.json';
type Dataset='random'|'medium'|'expert'|'mixed';type Method='bc'|'td3bc'|'cql'|'iql';
type Row={dataset:Dataset;method:Method;seed:number;steps:number;size:number;returns:number[];mean:number};
const rows=raw as Row[];
const datasets:Dataset[]=['random','medium','expert','mixed'],methods:Method[]=['bc','td3bc','cql','iql'];
const shortLabel:Record<Dataset,string>={random:'Azar',medium:'Medio',expert:'Experto',mixed:'Mezcla'};
const label:Record<Dataset,string>={random:'Aleatorio',medium:'Intermedio',expert:'Experto',mixed:'Mezclado'},methodLabel:Record<Method,string>={bc:'BC',td3bc:'TD3+BC',cql:'CQL',iql:'IQL'};
function group(method:Method,dataset:Dataset){return rows.filter(r=>r.method===method&&r.dataset===dataset).sort((a,b)=>a.seed-b.seed)}
function average(r:Row[]){return r.reduce((sum,x)=>sum+x.mean,0)/r.length}
export default function DatasetQuality({ locale: localeOverride }: { locale?: Locale } = {}){
  const locale = useWidgetLocale(localeOverride);
  const en = locale === 'en';
 const labelEn:Record<Dataset,string>={random:'Random',medium:'Intermediate',expert:'Expert',mixed:'Mixed'};
 const shortLabelEn:Record<Dataset,string>={random:'Random',medium:'Medium',expert:'Expert',mixed:'Mixed'};
 const labels=en?labelEn:label, shortLabels=en?shortLabelEn:shortLabel;
 const [dataset,setDataset]=useState<Dataset>('random'),[method,setMethod]=useState<Method>('bc'),[seed,setSeed]=useState('0');
 const selected=group(method,dataset),mean=average(selected),row=selected[Number(seed)];
 const std=Math.sqrt(selected.reduce((sum,r)=>sum+(r.mean-mean)**2,0)/selected.length);
 return <Widget locale={locale} hint={en ? "Select a method and a dataset. These are measured returns, not predictions or normalized D4RL scores." : "Selecciona un método y un conjunto. Son retornos medidos, no predicciones ni puntuaciones D4RL normalizadas."} onReset={()=>{setDataset('random');setMethod('bc');setSeed('0')}}
  controls={<><Select label={en ? "Dataset" : "Conjunto"} value={dataset} onChange={setDataset} options={datasets.map(value=>({value,label:labels[value]}))}/><Select label={en ? "Method" : "Método"} value={method} onChange={setMethod} options={methods.map(value=>({value,label:methodLabel[value]}))}/><Select label={en ? "Seed" : "Semilla"} value={seed} onChange={setSeed} options={['0','1','2','3','4'].map(value=>({value,label:`${en ? "Seed" : "Semilla"} ${value}`}))}/></>}
  readouts={<><Readout label={en ? "Mean of five seeds" : "Media de cinco semillas"} value={num(mean,1)}/><Readout label={en ? "Standard deviation across seeds" : "Desviación entre semillas"} value={num(std,1)}/><Readout label={en ? "Seed mean" : "Media de semilla"} value={num(row.mean,1)}/><Readout label={en ? "Updates" : "Actualizaciones"} value="5000"/></>}>
  <div style={{overflowX:'auto',padding:'.7rem'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-xs)'}}><thead><tr><th>{en ? "Method" : "Método"}</th>{datasets.map(d=><th key={d} style={{padding:'.2rem'}}>{shortLabels[d]}</th>)}</tr></thead><tbody>{methods.map(m=><tr key={m}><th style={{textAlign:'left',padding:'.2rem'}}>{methodLabel[m]}</th>{datasets.map(d=><td key={d} style={{textAlign:'center',padding:'.1rem'}}><button type="button" aria-label={`${methodLabel[m]}, ${labels[d]}`} aria-pressed={dataset===d&&method===m} onClick={()=>{setDataset(d);setMethod(m)}} style={{width:'100%',padding:'.4rem .1rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:dataset===d&&method===m?'var(--brand-soft)':'var(--surface-2)',color:'var(--ink)'}}>{num(average(group(m,d)),0)}</button></td>)}</tr>)}</tbody></table></div>
  <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Five evaluation returns for the selected seed:" : "Cinco retornos de evaluación de la semilla seleccionada:"} {row.returns.map(x=>num(x,1)).join(', ')}{en ? ". Means across seeds are not confidence intervals." : ". Las medias entre semillas no son intervalos de confianza."}</p>
 </Widget>;
}
