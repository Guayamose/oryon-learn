import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,LineChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './coverage.json';
type Scale='0.5'|'0.75'|'1.0'|'1.25'|'1.5'|'2.0';
export default function Coverage({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [scale,setScale]=useState<Scale>('1.0');const row=data.rows[scale];
 const series=[{name:(en ? 'Ideal (dashed)' : 'Ideal (discontinua)'),color:'var(--ink-2)',dashed:true,points:data.levels.map(x=>[x,x] as [number,number])},{name:(en ? "Empirical coverage" : "Cobertura empírica"),color:'var(--viz-1)',points:data.levels.map((x,i)=>[x,row[i]] as [number,number])}];
 return <Widget locale={locale} layout="bottom" hint={en ? "5,000 pairs from a conjugate normal model. Multiply the exact posterior standard deviation by the selected scale. Coverage averages over the prior and evaluates central intervals for this model." : "5000 pares generados por un modelo normal conjugado. Se multiplica la desviación posterior exacta por la escala elegida. La cobertura es marginal sobre el prior y solo evalúa intervalos centrales de este modelo."} onReset={()=>setScale('1.0')} controls={<Segmented label={en ? "Posterior scale" : "Escala posterior"} value={scale} onChange={setScale} options={['0.5','0.75','1.0','1.25','1.5','2.0'].map(v=>({value:v as Scale,label:v}))}/>} readouts={<><Readout label={en ? "Coverage at nominal 90%" : "Cobertura nominal 90 %"} value={`${num(100*row[8],1)} %`}/><Readout label={en ? "Simulations" : "Simulaciones"} value={String(data.n)}/></>}><LineChart series={series} x={{label:(en ? "Nominal coverage" : "Cobertura nominal")}} y={{label:(en ? "Observed coverage" : "Cobertura observada")}} height={260}/></Widget>
}
