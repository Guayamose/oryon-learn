import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget,LineChart,Segmented,Readout,num } from '@/widgets/kit';
import data from './evidence_results.json';
type Scale='0.5'|'1.0'|'3.0'|'10.0';
export default function EvidenceRace({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [scale,setScale]=useState<Scale>('3.0'),rows=data[scale],last=rows[rows.length-1];
 const series=[{name:en?'Exact':'Exacta',color:'var(--ink-2)',points:rows.map(r=>[r.n,r.exact] as [number,number])},{name:en?'Importance with Laplace':'Importancia con Laplace',color:'var(--viz-1)',points:rows.map(r=>[r.n,r.importance] as [number,number])},{name:'Bridge',color:'var(--viz-3)',points:rows.map(r=>[r.n,r.bridge] as [number,number])},{name:en?'Harmonic mean':'Media armónica',color:'var(--viz-2)',points:rows.map(r=>[r.n,r.harmonic] as [number,number])},{name:en?'Thermodynamic integration':'Integración termodinámica',color:'var(--viz-5)',points:rows.map(r=>[r.n,r.thermo] as [number,number])}];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'The Laplace approximation is the exact posterior in this conjugate case; hence importance and bridge match the evidence except for rounding. This is not usual in general models.':'La aproximación de Laplace es la posterior exacta en este caso conjugado; por eso importancia y bridge coinciden con la evidencia salvo redondeo. No es lo habitual en modelos generales.'} onReset={()=>setScale('3.0')} controls={<Segmented label={en?'Prior deviation':'Desviación del prior'} value={scale} onChange={setScale} options={[{value:'0.5',label:'0.5'},{value:'1.0',label:'1'},{value:'3.0',label:'3'},{value:'10.0',label:'10'}]}/>} readouts={<><Readout label={en?'Exact log evidence':'Log evidencia exacta'} value={num(last.exact,3)}/><Readout label={en?'Harmonic at 2000':'Armónica en 2000'} value={num(last.harmonic,3)}/></>}>
 <LineChart series={series} x={{label:en?'Draws per method':'Muestras por método'}} y={{label:en?'Log evidence':'Log evidencia'}} height={270}/>
 </Widget>;
}
