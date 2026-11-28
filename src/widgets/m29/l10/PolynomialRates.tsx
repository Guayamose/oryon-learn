import {useState} from 'react';
import {Widget,Plot,Curve,Segmented,Readout,Legend,num} from '@/widgets/kit';
import raw from './data.json';
type Kind='smooth'|'singular';
export default function PolynomialRates({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [kind,setKind]=useState<Kind>('smooth'),[level,setLevel]=useState<'1'|'2'>('1');
 const table=raw.convergence[kind],p1=table['1'],p2=table['2'],selected=table[level];
 const points=(a:number[][])=>a.map(([n,e])=>[Math.log10(n),Math.log10(e)] as [number,number]);
 return <Widget layout="bottom" hint={en?'Points come from scikit-fem P1 and P2 assemblies with the same equation and stated quadrature.':'Los puntos proceden de ensamblajes scikit-fem P1 y P2 con la misma ecuación y cuadratura declarada.'} onReset={()=>{setKind('smooth');setLevel('1')}} controls={<><Segmented label={en?'Regularity':'Regularidad'} value={kind} onChange={setKind} options={[{value:'smooth',label:en?'Smooth':'Suave'},{value:'singular',label:en?'L-shaped corner':'Esquina en L'}]}/><Segmented label={en?'Highlighted element':'Elemento destacado'} value={level} onChange={setLevel} options={[{value:'1',label:'P1'},{value:'2',label:'P2'}]}/></>} readouts={<><Readout label={en?'Last degrees of freedom':'Últimos grados de libertad'} value={String(selected.at(-1)?.[0])}/><Readout label={en?'Last energy error':'Último error de energía'} value={num(selected.at(-1)?.[1]??0,5)}/></>}>
 <Legend items={[{label:'P1',color:'var(--viz-1)',kind:'line'},{label:'P2',color:'var(--viz-2)',kind:'line'}]}/><Plot x={[1.1,3.8]} y={[-3,-.05]} height={300} equal={false} margin={{left:48,right:15,top:25,bottom:20}} xStep={.5} yStep={.5} yLabel="log₁₀ error" ariaLabel={en?'P1 and P2 convergence':'Convergencia P1 y P2'}><Curve points={points(p1)} color="var(--viz-1)" width={level==='1'?3:1.5}/><Curve points={points(p2)} color="var(--viz-2)" width={level==='2'?3:1.5}/></Plot>
 <p>{en?'The horizontal axis is log₁₀ N and error is the H¹ seminorm. At the corner the exact gradient diverges at the vertex; values are fixed-quadrature approximations on each triangle. Total degrees of freedom include boundary nodes.':'El eje horizontal es log₁₀ N y el error es la seminorma H¹. Para la esquina, el gradiente exacto diverge en el vértice; los valores son aproximaciones por cuadratura fija en cada triángulo. El grado de libertad total incluye nodos de frontera.'}</p>
 </Widget>;
}
