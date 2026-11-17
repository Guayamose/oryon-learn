import {useState} from 'react';
import {Widget,Plot,Curve,Segmented,Legend} from '@/widgets/kit';
import data from './data.json';
type Kind='smooth'|'pole'|'cusp';
export default function SpectralRates(){
 const [kind,setKind]=useState<Kind>('smooth'),d=data.curves[kind];
 const points=(a:number[][])=>a.map(([n,e])=>[n,Math.log10(e)] as [number,number]);
 return <Widget layout="bottom" hint="Errores calculados de la primera derivada: diferencias centradas y matriz de Chebyshev." onReset={()=>setKind('smooth')} controls={<Segmented label="Función" value={kind} onChange={setKind} options={[{value:'smooth',label:'exp(x)'},{value:'pole',label:'Polo cercano'},{value:'cusp',label:'|x|'}]}/>}>
 <Legend items={[{label:'FD orden 2',color:'var(--viz-1)',kind:'line'},{label:'FD orden 4',color:'var(--viz-2)',kind:'line'},{label:'Chebyshev',color:'var(--viz-3)',kind:'line'}]}/><Plot x={[8,64]} y={[-15,3]} height={300} equal={false} margin={{left:48,right:15,top:15,bottom:20}} xStep={8} yStep={3} ariaLabel="Error de derivadas frente a N"><Curve points={points(d.fd2)} color="var(--viz-1)"/><Curve points={points(d.fd4)} color="var(--viz-2)"/><Curve points={points(d.cheb)} color="var(--viz-3)"/></Plot>
 <p>Eje vertical: log₁₀ del máximo error en los nodos evaluados; N es el número de subintervalos. Se excluye el punto donde |x| no es derivable y se usa un suelo gráfico de 10⁻¹⁵. Las mallas de FD y Chebyshev tienen nodos distintos.</p>
 </Widget>;
}
