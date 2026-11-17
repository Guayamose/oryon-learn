import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Segmented,Readout,num} from '@/widgets/kit';
import data from './data.json';
type Kind='monotone'|'symmetric'|'peak';
const labels={plain:'Ingenuo',anti:'Antitético',control:'Control',strat:'Estratos 2D',lhs:'Hipercubo latino'};
const keys=['plain','anti','control','strat','lhs'] as const;
export default function EstimatorRace(){
 const [kind,setKind]=useState<Kind>('monotone'),[step,setStep]=useState(0),d=data.race[kind];
 const rows=keys.map((key,i)=>({key,i,...d.series[key][step]})),low=Math.min(...rows.map(r=>r.mean-1.96*r.sd),d.truth),high=Math.max(...rows.map(r=>r.mean+1.96*r.sd),d.truth),margin=(high-low)*.08||.1;
 return <Widget layout="bottom" hint="Compara 200 réplicas independientes por método y presupuesto; las bandas muestran variación entre réplicas." onReset={()=>{setKind('monotone');setStep(0)}} controls={<><Segmented label="Integrando 2D" value={kind} onChange={setKind} options={[{value:'monotone',label:'Monótono'},{value:'symmetric',label:'Simétrico'},{value:'peak',label:'Pico'}]}/><Slider label="Presupuesto" value={step} min={0} max={4} step={1} onChange={setStep}/></>} readouts={<><Readout label="Evaluaciones por réplica" value={String(rows[0].n)}/><Readout label="Integral de referencia" value={num(d.truth,5)}/><Readout label="Coeficiente del piloto" value={num(d.beta,4)}/></>}>
 <Plot x={[low-margin,high+margin]} y={[-.5,4.5]} height={260} equal={false} margin={{left:12,right:12,top:12,bottom:20}} axes={false} grid={false} ariaLabel="Estimadores con bandas de variación"><Curve points={[[d.truth,-.5],[d.truth,4.5]]} color="var(--ink-3)" dashed/>{rows.map(r=><g key={r.key}><Curve points={[[r.mean-1.96*r.sd,4-r.i],[r.mean+1.96*r.sd,4-r.i]]} color={'var(--viz-'+(r.i+1)+')'} width={2}/><PointMark at={[r.mean,4-r.i]} color={'var(--viz-'+(r.i+1)+')'} r={4}/></g>)}</Plot>
 <p>De arriba abajo: {keys.map((key,i)=> <span key={key} style={{marginRight:'1rem',color:'var(--viz-'+(i+1)+')'}}>{labels[key]}: σ {num(rows[i].sd,5)}</span>)}</p>
 <p>Las bandas son media ±1,96 desviaciones de las 200 estimaciones, no intervalos de confianza calculados con muestras individuales. Cada método usa el mismo número de evaluaciones del integrando; el coste adicional del piloto y de ordenar se excluye y debe contarse en una comparación de tiempo.</p>
 </Widget>;
}
