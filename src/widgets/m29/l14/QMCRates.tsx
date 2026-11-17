import {useState} from 'react';
import {Widget,Plot,Curve,Segmented,Legend} from '@/widgets/kit';
import data from './data.json';
type Dim='2'|'8'|'32';type Kind='smooth'|'effective'|'indicator';
export default function QMCRates(){
 const [dim,setDim]=useState<Dim>('8'),[kind,setKind]=useState<Kind>('smooth'),rows=data.rates[dim][kind];
 const line=(column:number)=>rows.map((v,i)=>[i+4,Math.log10(Math.max(1e-15,v[column]))] as [number,number]);
 return <Widget layout="bottom" hint="Cada RMSE usa 16 réplicas independientes; Sobol determinista aporta un solo error absoluto." onReset={()=>{setDim('8');setKind('smooth')}} controls={<><Segmented label="Dimensión" value={dim} onChange={setDim} options={[{value:'2',label:'2'},{value:'8',label:'8'},{value:'32',label:'32'}]}/><Segmented label="Integrando" value={kind} onChange={setKind} options={[{value:'smooth',label:'Suave completo'},{value:'effective',label:'Dos variables'},{value:'indicator',label:'Indicador'}]}/></>}>
 <Legend items={[{label:'MC RMSE',color:'var(--viz-1)',kind:'line'},{label:'Sobol error',color:'var(--viz-2)',kind:'line'},{label:'Sobol aleatorizado RMSE',color:'var(--viz-3)',kind:'line'}]}/><Plot x={[4,10]} y={[-15,0]} height={300} equal={false} margin={{left:45,right:12,top:10,bottom:20}} xStep={1} yStep={3} ariaLabel="Errores de MC, QMC y RQMC"><Curve points={line(1)} color="var(--viz-1)"/><Curve points={line(0)} color="var(--viz-2)"/><Curve points={line(2)} color="var(--viz-3)"/></Plot>
 <p>Ejes: log₂ N y log₁₀ error, con suelo 10⁻¹⁵. El integrando «dos variables» ignora las restantes; el indicador es discontinuo. Una curva o 16 réplicas no establecen una tasa universal.</p>
 </Widget>;
}
