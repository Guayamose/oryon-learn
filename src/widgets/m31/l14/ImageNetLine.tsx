import {useState} from 'react';
import {Widget,Plot,PointMark,FunctionGraph,Toggle,Readout,Legend} from '@/widgets/kit';
import data from './imagenetv2.json';

/** Las puntuaciones de la tabla 14 comparan validación original y MatchedFrequency. */
export default function ImageNetLine(){
 const [shift,setShift]=useState(false),[adaptive,setAdaptive]=useState(false);
 const xbar=data.reduce((s,d)=>s+d.original,0)/data.length,ybar=data.reduce((s,d)=>s+d.v2,0)/data.length;
 const slope=data.reduce((s,d)=>s+(d.original-xbar)*(d.v2-ybar),0)/data.reduce((s,d)=>s+(d.original-xbar)**2,0),intercept=ybar-slope*xbar;
 return <Widget layout="bottom" controls={<><Toggle label="Ejemplo hipotético: caída constante" checked={shift} onChange={setShift}/><Toggle label="Ejemplo hipotético: ventaja menguante" checked={adaptive} onChange={setAdaptive}/></>} readouts={<><Readout label="Modelos de tabla 14" value={String(data.length)}/><Readout label="Pendiente del ajuste a cifras redondeadas" value={slope.toFixed(2)}/></>} onReset={()=>{setShift(false);setAdaptive(false)}} hint="Los puntos son cifras publicadas redondeadas; las curvas hipotéticas no son ajustes causales.">
 <Legend items={[{label:'Modelos publicados',color:'var(--viz-1)',kind:'dot'},{label:'Ajuste lineal descriptivo',color:'var(--viz-2)',kind:'line'},...(shift?[{label:'Caída constante hipotética',color:'var(--viz-3)',kind:'dash' as const}]:[]),...(adaptive?[{label:'Ventaja menguante hipotética',color:'var(--viz-5)',kind:'dash' as const}]:[])]}/>
 <div style={{paddingBottom:'1.5rem',maxWidth:440,margin:'0 auto'}}><Plot x={[20,85]} y={[10,85]} equal height={300} grid={false} xLabel="Original (%)" yLabel="ImageNetV2 (%)" ariaLabel="Precisión original frente a MatchedFrequency"><FunctionGraph f={x=>x} color="var(--ink-3)" dashed/><FunctionGraph f={x=>slope*x+intercept} color="var(--viz-2)"/>{shift&&<FunctionGraph f={x=>x-12} color="var(--viz-3)" dashed/>}{adaptive&&<FunctionGraph f={x=>.65*x+10} color="var(--viz-5)" dashed/>}{data.map((d,i)=><PointMark key={i} at={[d.original,d.v2]} color="var(--viz-1)" r={3.5}/>)}</Plot></div>
 <p>Línea gris: igualdad. Las líneas hipotéticas muestran patrones posibles, no identifican por sí mismas la causa. Los datos pertenecen a la tabla 14 de Recht y colaboradores.</p></Widget>;
}
