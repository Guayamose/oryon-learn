import {useState} from 'react';
import {Widget,LineChart,Segmented,Slider,Readout,num} from '@/widgets/kit';
import data from './cifar_results.json';
type Kind='gauss'|'contraste';type Metric='accuracy'|'ece'|'nll'|'brier'|'aurc';type Method='ensemble'|'dropout'|'sngp';
export default function ShiftLadder(){
 const [kind,setKind]=useState<Kind>('gauss'),[metric,setMetric]=useState<Metric>('accuracy'),[severity,setSeverity]=useState(0);
 const runs=Object.values(data),methods:Method[]=['ensemble','dropout','sngp'];
 const labels:Record<Metric,string>={accuracy:'Exactitud',ece:'ECE',nll:'NLL',brier:'Brier',aurc:'AURC'};
 const summary=(method:Method,s:number)=>{const v=runs.map(r=>r[kind][String(s) as '0'|'1'|'2'|'3'|'4'|'5'][method][metric]);return {mean:v.reduce((a,b)=>a+b,0)/v.length,min:Math.min(...v),max:Math.max(...v)}};
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];const series=methods.map((m,i)=>({name:m,color:colors[i],points:Array.from({length:6},(_,s)=>[s,summary(m,s).mean] as [number,number])}));
 return <Widget layout="bottom" hint="Ensayo reducido: CIFAR-10, 6000 entrenamiento, 1000 test, tres semillas y tres épocas. Los rangos son mínimo y máximo de semillas, no intervalos de confianza. Corrupciones locales; no son CIFAR-10-C ni una reproducción numérica del estudio." onReset={()=>{setKind('gauss');setMetric('accuracy');setSeverity(0)}} controls={<><Segmented label="Corrupción" value={kind} onChange={setKind} options={[{value:'gauss',label:'Ruido gaussiano'},{value:'contraste',label:'Contraste'}]}/><Segmented label="Métrica" value={metric} onChange={setMetric} options={[{value:'accuracy',label:'Exactitud'},{value:'ece',label:'ECE'},{value:'nll',label:'NLL'},{value:'brier',label:'Brier'},{value:'aurc',label:'AURC'}]}/><Slider label="Severidad" min={0} max={5} step={1} value={severity} onChange={setSeverity}/></>} readouts={<>{methods.map(m=>{const x=summary(m,severity);return <Readout key={m} label={`${m}: media [mín., máx.]`} value={`${num(x.mean,3)} [${num(x.min,3)}, ${num(x.max,3)}]`}/>})}</>}><LineChart series={series} x={{label:'Severidad'}} y={{label:labels[metric]}} height={260}/></Widget>
}
