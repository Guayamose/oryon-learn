import {useState} from 'react';
import {Widget,Plot,Curve,Segmented,Legend} from '@/widgets/kit';
import data from './data.json';
type Kind='smooth'|'pole'|'cusp';
export default function SpectralRates({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [kind,setKind]=useState<Kind>('smooth'),d=data.curves[kind];
 const points=(a:number[][])=>a.map(([n,e])=>[n,Math.log10(e)] as [number,number]);
 return <Widget layout="bottom" hint={en?'Computed first-derivative errors: centered differences and the Chebyshev matrix.':'Errores calculados de la primera derivada: diferencias centradas y matriz de Chebyshev.'} onReset={()=>setKind('smooth')} controls={<Segmented label={en?'Function':'Función'} value={kind} onChange={setKind} options={[{value:'smooth',label:'exp(x)'},{value:'pole',label:en?'Nearby pole':'Polo cercano'},{value:'cusp',label:'|x|'}]}/>}>
 <Legend items={[{label:en?'FD order 2':'FD orden 2',color:'var(--viz-1)',kind:'line'},{label:en?'FD order 4':'FD orden 4',color:'var(--viz-2)',kind:'line'},{label:'Chebyshev',color:'var(--viz-3)',kind:'line'}]}/><Plot x={[8,64]} y={[-15,3]} height={300} equal={false} margin={{left:48,right:15,top:15,bottom:20}} xStep={8} yStep={3} ariaLabel={en?'Derivative error versus N':'Error de derivadas frente a N'}><Curve points={points(d.fd2)} color="var(--viz-1)"/><Curve points={points(d.fd4)} color="var(--viz-2)"/><Curve points={points(d.cheb)} color="var(--viz-3)"/></Plot>
 <p>{en?'Vertical axis: log₁₀ of the maximum error at evaluated nodes; N is the number of subintervals. The point where |x| is nondifferentiable is excluded and a plotting floor of 10⁻¹⁵ is used. FD and Chebyshev grids have different nodes.':'Eje vertical: log₁₀ del máximo error en los nodos evaluados; N es el número de subintervalos. Se excluye el punto donde |x| no es derivable y se usa un suelo gráfico de 10⁻¹⁵. Las mallas de FD y Chebyshev tienen nodos distintos.'}</p>
 </Widget>;
}
