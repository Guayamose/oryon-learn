import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,LineChart,Slider,Readout,num} from '@/widgets/kit';
import data from './npe.json';
export default function NPEInstant({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [x,setX]=useState(0);const key=Number.isInteger(x)?x.toFixed(1):String(x);const row=(data.cases as Record<string,{neural:number[],exact:number[],mean:number,sd:number,mcmc_proposals:number,accepted:number}>)[key];
 const series=[{name:(en ? "Amortized network" : "Red amortizada"),color:'var(--viz-1)',points:data.grid.map((v,i)=>[v,row.neural[i]] as [number,number])},{name:(en ? "Exact posterior (dashed)" : "Posterior exacta (discontinua)"),color:'var(--viz-2)',dashed:true,points:data.grid.map((v,i)=>[v,row.exact[i]] as [number,number])}];
 return <Widget locale={locale} layout="bottom" hint={en ? "The network trained on θ, x pairs from the conjugate normal model. For each observation, the recorded comparison includes a Metropolis chain with 3,000 proposals. The two methods have different costs and convergence criteria." : "Red entrenada con pares θ, x del modelo normal conjugado. Cada estado se precalculó junto a una cadena Metropolis de 3000 propuestas; no son costes equivalentes ni garantía de convergencia."} onReset={()=>setX(0)} controls={<Slider label={en ? "Observation x" : "Observación x"} min={-3} max={3} step={.25} value={x} onChange={setX}/>} readouts={<><Readout label={en ? "Network posterior mean" : "Media neuronal"} value={num(row.mean,3)}/><Readout label={en ? "Network posterior standard deviation" : "Desviación neuronal"} value={num(row.sd,3)}/><Readout label={en ? "MH proposals per observation" : "Propuestas MH por observación"} value={String(row.mcmc_proposals)}/></>}><LineChart series={series} x={{label:'θ'}} y={{label:(en ? "Density" : "Densidad")}} height={260}/></Widget>
}
