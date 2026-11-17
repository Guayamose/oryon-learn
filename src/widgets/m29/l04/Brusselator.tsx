import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Readout,Legend,num} from '@/widgets/kit';
import {cycles} from './brusselatorSolver';
export default function Brusselator(){
 const [B,setB]=useState(2.3),periodic=useMemo(cycles,[]);
 const chosen=periodic.reduce((best,p)=>Math.abs(p.b-B)<Math.abs(best.b-B)?p:best,periodic[0]);
 const ymax=Math.max(3,...periodic.map(p=>p.amplitude))*1.1;
 return <Widget layout="bottom" hint="El equilibrio es (1,B). La rama de ciclos se corrige numéricamente desde B=2.3; la lectura es el punto calculado más cercano." onReset={()=>setB(2.3)} controls={<Slider label="Parámetro B" value={B} min={1} max={3} step={.01} onChange={setB}/>} readouts={<><Readout label="Traza en equilibrio" value={num(B-2,3)}/><Readout label="Determinante" value="1"/><Readout label="Estado del equilibrio" value={B<2?'estable':B>2?'inestable':'crítico'}/><Readout label="Punto periódico más cercano" value={chosen?num(chosen.b,3):'no disponible'}/><Readout label="Amplitud del ciclo" value={chosen?num(chosen.amplitude,4):'no disponible'}/><Readout label="Residuo de cierre" value={chosen?chosen.residual.toExponential(2):'no disponible'}/></>}>
 <Legend items={[{label:'Equilibrio estable',color:'var(--viz-1)',kind:'line'},{label:'Equilibrio inestable',color:'var(--viz-2)',kind:'dash'},{label:'Amplitud de órbita',color:'var(--viz-3)',kind:'line'}]}/>
 <Plot x={[1,3]} y={[0,ymax]} equal={false} height={330} margin={{left:35,right:16,bottom:28,top:12}} xLabel="B" yLabel="valor / amplitud" ariaLabel="Equilibrio y amplitud de órbitas periódicas del Brusselator"><Curve points={[[1,1],[2,1]]} color="var(--viz-1)"/><Curve points={[[2,1],[3,1]]} color="var(--viz-2)" dashed/><Curve points={periodic.map(p=>[p.b,p.amplitude])} color="var(--viz-3)" width={2.5}/><PointMark at={[2,1]} color="var(--viz-7)"/><PointMark at={[B,1]} color={B<=2?'var(--viz-1)':'var(--viz-2)'}/>{chosen&&<PointMark at={[chosen.b,chosen.amplitude]} color="var(--viz-3)"/>}</Plot>
 <p>El equilibrio se muestra en x=1 y la rama verde representa máximo menos mínimo de x. Los ciclos resuelven el cierre con fase x(0)=1, RK4 y continuación en B; no se infiere estabilidad de la órbita solo a partir del gráfico.</p>
 </Widget>;
}
