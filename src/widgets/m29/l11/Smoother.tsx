import {useState} from 'react';
import {Widget,Plot,Curve,Slider,Readout,Legend,num} from '@/widgets/kit';
export default function Smoother({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [omega,setOmega]=useState(2/3),[steps,setSteps]=useState(0),n=63;
 const low=2,high=55,amp=(k:number)=>(1-omega*(1-Math.cos(k*Math.PI/(n+1))))**steps;
 const points=(k:number)=>Array.from({length:n+2},(_,j)=>[j/(n+1),amp(k)*Math.sin(k*Math.PI*j/(n+1))] as [number,number]);
 return <Widget layout="bottom" hint={en?'Compare two eigenmodes of the Dirichlet matrix: one smooth and one oscillatory.':'Compara dos modos propios de la matriz Dirichlet: un modo suave y otro oscilante.'} onReset={()=>{setOmega(2/3);setSteps(0)}} controls={<><Slider label={en?'Weight ω':'Peso ω'} value={omega} min={.3} max={1} step={.01} onChange={setOmega}/><Slider label={en?'Sweeps':'Barridos'} value={steps} min={0} max={20} step={1} onChange={setSteps}/></>} readouts={<><Readout label={en?'Smooth mode amplitude':'Amplitud modo suave'} value={num(amp(low),4)}/><Readout label={en?'High mode amplitude':'Amplitud modo alto'} value={num(amp(high),4)}/></>}>
 <Legend items={[{label:en?'Mode k=2':'Modo k=2',color:'var(--viz-1)',kind:'line'},{label:en?'Mode k=55':'Modo k=55',color:'var(--viz-2)',kind:'line'}]}/><Plot x={[0,1]} y={[-1.1,1.1]} equal={false} height={260} margin={{left:40,right:15,top:10,bottom:20}} xStep={.2} yStep={.5} xLabel="x" ariaLabel={en?'Damping of two modes':'Amortiguación de dos modos'}><Curve points={points(low)} color="var(--viz-1)"/><Curve points={points(high)} color="var(--viz-2)"/></Plot>
 <p>{en?'On a coarser grid the smooth mode occupies a larger fraction of representable modes. The displayed weight is rounded; the exact initial value is 2/3.':'En una malla más gruesa el modo suave ocupa una fracción mayor de los modos representables. El peso se muestra redondeado; el valor inicial exacto es 2/3.'}</p>
 </Widget>;
}
