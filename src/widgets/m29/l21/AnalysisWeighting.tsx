import {useState} from 'react';
import {Widget,Slider,Readout,Plot,Curve,Draggable,Legend} from '@/widgets/kit';
export default function AnalysisWeighting(){
 const [xbvar,setB]=useState(1),[r,setR]=useState(.5),[length,setLength]=useState(1),[obs,setObs]=useState<[number,number]>([5,2]);
 const background=(x:number)=>.45*Math.sin(.7*x);
 const analysis=(x:number)=>background(x)+xbvar*Math.exp(-.5*((x-obs[0])/length)**2)/(xbvar+r)*(obs[1]-background(obs[0]));
 const curve=(f:(x:number)=>number)=>Array.from({length:101},(_,i)=>[i/10,f(i/10)] as [number,number]);
 return <Widget layout="bottom" hint="Arrastra la observación; sus errores y la correlación del fondo determinan el análisis." onReset={()=>{setB(1);setR(.5);setLength(1);setObs([5,2]);}} controls={<><Slider label="Varianza de fondo" value={xbvar} min={.1} max={4} step={.1} onChange={setB}/><Slider label="Varianza de observación" value={r} min={.1} max={4} step={.1} onChange={setR}/><Slider label="Longitud de correlación" value={length} min={.2} max={3} step={.1} onChange={setLength}/></>} readouts={<><Readout label="Peso local de la observación" value={(xbvar/(xbvar+r)).toFixed(3)}/><Readout label="Varianza local del análisis" value={(xbvar*r/(xbvar+r)).toFixed(3)}/></>}>
 <Plot x={[-.2,10.2]} y={[-3.3,3.3]} equal={false} height={300} margin={{left:35,right:14}} grid axes xLabel="posición" ariaLabel="Fondo, observación desplazable y análisis 3D-Var"><Curve points={curve(background)} color="var(--ink-2)" dashed/><Curve points={curve(analysis)} color="var(--viz-1)" width={3}/><Draggable value={obs} name="Observación" color="var(--viz-2)" onChange={p=>setObs([Math.max(0,Math.min(10,p[0])),Math.max(-3,Math.min(3,p[1]))])}/></Plot>
 <Legend items={[{label:'fondo',color:'var(--ink-2)',kind:'dash'},{label:'análisis',color:'var(--viz-1)',kind:'line'},{label:'observación',color:'var(--viz-2)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Una observación puntual y covarianza gaussiana B(x,z)=σ² exp(−(x−z)²/(2ℓ²)). El arrastre modifica posición y valor; el análisis es la solución lineal exacta para este caso.</p>
 </Widget>;
}
