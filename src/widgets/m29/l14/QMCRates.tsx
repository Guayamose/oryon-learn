import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Segmented,Legend} from '@/widgets/kit';
import data from './data.json';
type Dim='2'|'8'|'32';type Kind='smooth'|'effective'|'indicator';
export default function QMCRates({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [dim,setDim]=useState<Dim>('8'),[kind,setKind]=useState<Kind>('smooth'),rows=data.rates[dim][kind];
 const line=(column:number)=>rows.map((v,i)=>[i+4,Math.log10(Math.max(1e-15,v[column]))] as [number,number]);
 return <Widget layout="bottom" hint={en?'Each RMSE uses 16 independent replicates; deterministic Sobol provides one absolute error.':'Cada RMSE usa 16 réplicas independientes; Sobol determinista aporta un solo error absoluto.'} onReset={()=>{setDim('8');setKind('smooth')}} controls={<><Segmented label={en?'Dimension':'Dimensión'} value={dim} onChange={setDim} options={[{value:'2',label:'2'},{value:'8',label:'8'},{value:'32',label:'32'}]}/><Segmented label={en?'Integrand':'Integrando'} value={kind} onChange={setKind} options={[{value:'smooth',label:en?'Fully smooth':'Suave completo'},{value:'effective',label:en?'Two variables':'Dos variables'},{value:'indicator',label:en?'Indicator':'Indicador'}]}/></>}>
 <Legend items={[{label:'MC RMSE',color:'var(--viz-1)',kind:'line'},{label:'Sobol error',color:'var(--viz-2)',kind:'dash'},{label:en?'Randomized Sobol RMSE (points)':'Sobol aleatorizado RMSE (puntos)',color:'var(--viz-3)',kind:'dot'}]}/><Plot x={[4,10]} y={[-15,0]} height={300} equal={false} margin={{left:45,right:12,top:10,bottom:20}} xStep={1} yStep={3} ariaLabel={en?'MC, QMC and RQMC errors':'Errores de MC, QMC y RQMC'}><Curve points={line(1)} color="var(--viz-1)"/><Curve points={line(0)} color="var(--viz-2)" dashed/><Curve points={line(2)} color="var(--viz-3)"/>{line(2).map((p,i)=><PointMark key={i} at={p} color="var(--viz-3)" r={3.5}/>)}</Plot>
 <p>{en?'Axes: log₂ N and log₁₀ error, with floor 10⁻¹⁵. The two-variable integrand ignores the rest; the indicator is discontinuous. One curve or 16 replicates do not establish a universal rate.':'Ejes: log₂ N y log₁₀ error, con suelo 10⁻¹⁵. El integrando «dos variables» ignora las restantes; el indicador es discontinuo. Una curva o 16 réplicas no establecen una tasa universal.'}</p>
 </Widget>;
}
