import {useState} from 'react';
import {Widget,Plot,Curve,Segmented,Readout,Legend,num} from '@/widgets/kit';
import raw from './data.json';
type Kind='smooth'|'singular';
export default function PolynomialRates(){
 const [kind,setKind]=useState<Kind>('smooth'),[level,setLevel]=useState<'1'|'2'>('1');
 const table=raw.convergence[kind],p1=table['1'],p2=table['2'],selected=table[level];
 const points=(a:number[][])=>a.map(([n,e])=>[Math.log10(n),Math.log10(e)] as [number,number]);
 return <Widget layout="bottom" hint="Los puntos proceden de ensamblajes scikit-fem P1 y P2 con la misma ecuación y cuadratura declarada." onReset={()=>{setKind('smooth');setLevel('1')}} controls={<><Segmented label="Regularidad" value={kind} onChange={setKind} options={[{value:'smooth',label:'Suave'},{value:'singular',label:'Esquina en L'}]}/><Segmented label="Elemento destacado" value={level} onChange={setLevel} options={[{value:'1',label:'P1'},{value:'2',label:'P2'}]}/></>} readouts={<><Readout label="Últimos grados de libertad" value={String(selected.at(-1)?.[0])}/><Readout label="Último error de energía" value={num(selected.at(-1)?.[1]??0,5)}/></>}>
 <Legend items={[{label:'P1',color:'var(--viz-1)',kind:'line'},{label:'P2',color:'var(--viz-2)',kind:'line'}]}/><Plot x={[1.1,3.8]} y={[-3,-.05]} height={300} equal={false} margin={{left:48,right:15,top:25,bottom:20}} xStep={.5} yStep={.5} yLabel="log₁₀ error" ariaLabel="Convergencia P1 y P2"><Curve points={points(p1)} color="var(--viz-1)" width={level==='1'?3:1.5}/><Curve points={points(p2)} color="var(--viz-2)" width={level==='2'?3:1.5}/></Plot>
 <p>El eje horizontal es log₁₀ N y el error es la seminorma H¹. Para la esquina, el gradiente exacto diverge en el vértice; los valores son aproximaciones por cuadratura fija en cada triángulo. El grado de libertad total incluye nodos de frontera.</p>
 </Widget>;
}
