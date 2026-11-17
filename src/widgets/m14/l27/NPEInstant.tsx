import {useState} from 'react';
import {Widget,LineChart,Slider,Readout,num} from '@/widgets/kit';
import data from './npe.json';
export default function NPEInstant(){
 const [x,setX]=useState(0);const key=Number.isInteger(x)?x.toFixed(1):String(x);const row=(data.cases as Record<string,{neural:number[],exact:number[],mean:number,sd:number,mcmc_proposals:number,accepted:number}>)[key];
 const series=[{name:'Red amortizada',color:'var(--viz-1)',points:data.grid.map((v,i)=>[v,row.neural[i]] as [number,number])},{name:'Posterior exacta',color:'var(--viz-2)',points:data.grid.map((v,i)=>[v,row.exact[i]] as [number,number])}];
 return <Widget layout="bottom" hint="Red entrenada con pares θ, x del modelo normal conjugado. Cada estado se precalculó junto a una cadena Metropolis de 3000 propuestas; no son costes equivalentes ni garantía de convergencia." onReset={()=>setX(0)} controls={<Slider label="Observación x" min={-3} max={3} step={.25} value={x} onChange={setX}/>} readouts={<><Readout label="Media neuronal" value={num(row.mean,3)}/><Readout label="Desviación neuronal" value={num(row.sd,3)}/><Readout label="Propuestas MH por observación" value={String(row.mcmc_proposals)}/></>}><LineChart series={series} x={{label:'θ'}} y={{label:'Densidad'}} height={260}/></Widget>
}
