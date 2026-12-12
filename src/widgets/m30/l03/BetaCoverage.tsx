import {useState} from 'react';
import {Widget,LineChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './beta.json';
type N='50'|'100'|'250'|'500';
export default function BetaCoverage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [n,setN]=useState<N>('50'),r=data[n];
 const series=[{name:(en ? 'Simulated histogram' : 'Histograma simulado'),color:'var(--viz-1)',points:r.x.map((x,i)=>[x,r.hist[i]] as [number,number])},{name:(en ? 'Beta density' : 'Densidad Beta'),color:'var(--viz-2)',dashed:true,points:r.x.map((x,i)=>[x,r.density[i]] as [number,number])}];
 return <Widget locale={locale} layout="bottom" hint={en ? "5,000 independent calibrations, continuous iid scores, and α=0.1. Coverage conditional on calibration is the k-th uniform order statistic, distributed Beta(k,n+1−k); the axis starts at 0.6." : "5000 calibraciones independientes, puntuaciones continuas iid y α=0.1. La cobertura condicionada a calibración es el k-ésimo orden uniforme, con distribución Beta(k,n+1−k); el eje empieza en 0.6."} onReset={()=>setN('50')} controls={<Segmented label={en ? "Calibration n" : "n de calibración"} value={n} onChange={setN} options={['50','100','250','500'].map(v=>({value:v as N,label:v}))}/>} readouts={<><Readout label={en ? "Mean simulated coverage" : "Cobertura media simulada"} value={num(r.mean,3)}/><Readout label={en ? "Coverage below 0.82" : "Cobertura menor que 0.82"} value={`${num(100*r.below82,1)} %`}/></>}><LineChart series={series} x={{label:(en ? 'Conditional coverage' : 'Cobertura condicionada')}} y={{label:(en ? 'Density' : 'Densidad')}} height={260}/></Widget>
}
