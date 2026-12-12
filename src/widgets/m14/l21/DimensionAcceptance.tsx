import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget,LineChart,Slider,Readout,num } from '@/widgets/kit';
import data from './acceptance.json';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function DimensionAcceptance({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [index,setIndex]=useState(4),r=data[index];
 const series=[{name:en?'Fixed scale 1':'Escala fija 1',color:'var(--viz-1)',points:data.map(v=>[v.d,v.fixed] as [number,number])},{name:'2.38 / √d',color:'var(--viz-2)',dashed:true,points:data.map(v=>[v.d,v.scaled] as [number,number])}];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Move the dimension index. Rates are Monte Carlo averages with 10,000 pairs per dimension; very small rates are estimated with high uncertainty.':'Mueve el índice de dimensión. Las tasas son promedios Monte Carlo con 10.000 pares por dimensión; las tasas muy pequeñas se estiman con mucha incertidumbre.'} onReset={()=>setIndex(4)} controls={<Slider label={en?'Dimension index':'Índice de dimensión'} min={0} max={data.length-1} step={1} value={index} onChange={setIndex}/>} readouts={<><Readout label={en?'Dimension':'Dimensión'} value={String(r.d)}/><Readout label={en?'Fixed-scale acceptance':'Aceptación escala fija'} value={num(r.fixed,4)}/><Readout label={en?'Acceptance at 2.38/√d scale':'Aceptación escala 2.38/√d'} value={num(r.scaled,4)}/></>}>
 <LineChart series={series} x={{label:en?'Dimension d':'Dimensión d'}} y={{label:en?'Mean acceptance':'Aceptación media'}} height={260}/>
 </Widget>;
}
