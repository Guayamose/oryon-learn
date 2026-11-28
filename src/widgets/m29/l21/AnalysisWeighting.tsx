import {useState} from 'react';
import {Widget,Slider,Readout,Plot,Curve,Draggable,Legend} from '@/widgets/kit';
export default function AnalysisWeighting({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [xbvar,setB]=useState(1),[r,setR]=useState(.5),[length,setLength]=useState(1),[obs,setObs]=useState<[number,number]>([5,2]);
 const background=(x:number)=>.45*Math.sin(.7*x);
 const analysis=(x:number)=>background(x)+xbvar*Math.exp(-.5*((x-obs[0])/length)**2)/(xbvar+r)*(obs[1]-background(obs[0]));
 const curve=(f:(x:number)=>number)=>Array.from({length:101},(_,i)=>[i/10,f(i/10)] as [number,number]);
 return <Widget layout="bottom" hint={en?'Drag the observation; its error and background correlation determine the analysis.':'Arrastra la observación; sus errores y la correlación del fondo determinan el análisis.'} onReset={()=>{setB(1);setR(.5);setLength(1);setObs([5,2]);}} controls={<><Slider label={en?'Background variance':'Varianza de fondo'} value={xbvar} min={.1} max={4} step={.1} onChange={setB}/><Slider label={en?'Observation variance':'Varianza de observación'} value={r} min={.1} max={4} step={.1} onChange={setR}/><Slider label={en?'Correlation length':'Longitud de correlación'} value={length} min={.2} max={3} step={.1} onChange={setLength}/></>} readouts={<><Readout label={en?'Local observation weight':'Peso local de la observación'} value={(xbvar/(xbvar+r)).toFixed(3)}/><Readout label={en?'Local analysis variance':'Varianza local del análisis'} value={(xbvar*r/(xbvar+r)).toFixed(3)}/></>}>
 <Plot x={[-.2,10.2]} y={[-3.3,3.3]} equal={false} height={300} margin={{left:35,right:14}} grid axes xLabel={en?'position':'posición'} ariaLabel={en?'Background, draggable observation and 3D-Var analysis':'Fondo, observación desplazable y análisis 3D-Var'}><Curve points={curve(background)} color="var(--ink-2)" dashed/><Curve points={curve(analysis)} color="var(--viz-1)" width={3}/><Draggable value={obs} name={en?'Observation':'Observación'} color="var(--viz-2)" onChange={p=>setObs([Math.max(0,Math.min(10,p[0])),Math.max(-3,Math.min(3,p[1]))])}/></Plot>
 <Legend items={[{label:en?'background':'fondo',color:'var(--ink-2)',kind:'dash'},{label:en?'analysis':'análisis',color:'var(--viz-1)',kind:'line'},{label:en?'observation':'observación',color:'var(--viz-2)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'One point observation and Gaussian covariance B(x,z)=σ² exp(−(x−z)²/(2ℓ²)). Dragging changes position and value; the analysis is the exact linear solution for this case.':'Una observación puntual y covarianza gaussiana B(x,z)=σ² exp(−(x−z)²/(2ℓ²)). El arrastre modifica posición y valor; el análisis es la solución lineal exacta para este caso.'}</p>
 </Widget>;
}
