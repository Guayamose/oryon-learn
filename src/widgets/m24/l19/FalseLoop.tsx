import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout, num } from '@/widgets/kit';
import data from './pose-data.json';
type Loss='quadratic'|'huber'|'cauchy';
const sx=(x:number)=>90+75*x,sy=(y:number)=>365-70*y;
const poly=(points:number[][])=>points.map(([x,y])=>`${sx(x)},${sy(y)}`).join(' ');
export default function FalseLoop({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [loss,setLoss]=useState<Loss>('quadratic'),[bad,setBad]=useState(true);
 const key=`${bad?'true':'false'}-${loss}` as keyof typeof data.robust;const frame=data.robust[key];
 return <Widget layout="bottom" hint={english ? "The false closure connects the first pose to the midpoint as if they were equal. Compare methods and disable the closure." : "El cierre falso conecta la primera pose con la de mitad de circuito como si fueran iguales. Compara métodos y desactiva el cierre."} onReset={()=>{setLoss('quadratic');setBad(true);}}
  controls={<><Toggle label={english ? "Include false closure" : "Incluir cierre falso"} checked={bad} onChange={setBad}/><Segmented label={english ? "Loss" : "Pérdida"} value={loss} onChange={setLoss} options={[{value:'quadratic',label:(english ? 'Quadratic' : 'Cuadrática')},{value:'huber',label:'Huber'},{value:'cauchy',label:'Cauchy'}]}/></>}
  readouts={<><Readout label={english ? "Trajectory RMS" : "RMS de trayectoria"} value={`${num(frame.rmse,3)} m`}/><Readout label={english ? "False closure weight" : "Peso del cierre falso"} value={frame.badWeight===null?(english ? 'not included' : 'no incluido'):num(frame.badWeight,4)}/></>}>
  <svg viewBox="0 0 450 450" role="img" aria-label={english ? "Estimated trajectory with or without false closure" : "Trayectoria estimada con o sin cierre falso"} style={{width:'100%',maxHeight:390}}>
   <rect x="20" y="20" width="410" height="410" fill="var(--surface-2)"/>
   <polyline points={poly(data.truth)} fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="6 5"/>
   <polyline points={poly(frame.poses)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
   {bad&&<line x1={sx(frame.poses[0][0])} y1={sy(frame.poses[0][1])} x2={sx(frame.poses[20][0])} y2={sy(frame.poses[20][1])} stroke="var(--viz-5)" strokeWidth="3" strokeDasharray="4 4"/>}
  </svg>
  <p><span style={{color:'var(--viz-1)'}}>━</span> {english ? "Estimate · gray dashed line: truth" : "Estimación · línea discontinua gris: verdad"} · <span style={{color:'var(--viz-5)'}}>━</span> {english ? "false closure. Costs of different losses are not comparable without a common scale." : "cierre falso. Costes de pérdidas distintas no son comparables sin una escala común."}</p>
 </Widget>;
}
