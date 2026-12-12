import { useEffect, useState } from 'react';
import { LineChart, Readout, Select, Widget, num, type Series } from '@/widgets/kit';
import experiment from './stability-short.json';

type Run={config:string;rate:number;status:string;initial_validation_ce:number|null;validation_ce:number|null};
const runs=experiment.records as Run[];
const configs=[{id:'base',name:'Adam base',color:'var(--viz-1)'},{id:'zloss',name:'z-loss',color:'var(--viz-2)'},{id:'layernorm',name:'LayerNorm',color:'var(--viz-3)'},{id:'beta2_095',name:'β₂=0,95',color:'var(--viz-4)'}];
function value(r:Run,en:boolean){return r.status==='complete'&&r.validation_ce!==null?num(r.validation_ce,3):`${en?'Non-finite':'No finito'} (${r.status})`;}

export default function LRSensitivityCurves({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en=locale==='en';
  const [rate,setRate]=useState('0.003');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const selected=configs.map(c=>runs.find(r=>r.config===c.id&&r.rate===Number(rate))!);
  const allFinite=runs.every(r=>r.status==='complete'&&r.validation_ce!==null&&Number.isFinite(r.validation_ce));
  const series:Series[]=configs.map(c=>({name:c.name,color:c.color,points:runs.filter(r=>r.config===c.id).map(r=>[r.rate,r.status==='complete'&&r.validation_ce!==null?r.validation_ce:NaN])}));
  const finiteValues=series.flatMap(s=>s.points.map(p=>p[1])).filter(Number.isFinite);
  const yMin=finiteValues.length?Math.min(...finiteValues):0, yMax=finiteValues.length?Math.max(...finiteValues):1;
  const padding=Math.max((yMax-yMin)*.08,.01);
  return <Widget layout="bottom" hint={en?'Select a learning rate and compare the four measured losses and statuses.':'Selecciona una tasa y compara las cuatro pérdidas y estados medidos.'} onReset={()=>setRate('0.003')}
    controls={<Select label={en?'Learning rate η':'Tasa de aprendizaje η'} value={rate} onChange={setRate} options={experiment.rates.map(r=>({value:String(r),label:String(r)}))}/>}
    readouts={<>{selected.map((r,i)=><Readout key={r.config} label={en?configs[i].name.replace('0,95','0.95'):configs[i].name} value={value(r,en)} color={configs[i].color}/>)}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'Measured final validation loss, without adding z-loss to the metric. The vertical line marks the selected rate. The short run uses Fashion-MNIST; the reader’s lab uses CIFAR-10.':'Pérdida de validación final medida, sin añadir la z-loss a la métrica. La línea vertical marca la tasa seleccionada. La ejecución corta utiliza Fashion-MNIST; el laboratorio del lector usa CIFAR-10.'}</p>
    {ready?series.slice(1).map(s=><div key={s.name} style={{marginBottom:'1rem'}}>
      <LineChart series={[series[0],{...s,name:en?s.name.replace('0,95','0.95'):s.name,dashed:true}]} x={{label:en?'η (logarithmic scale)':'η (escala logarítmica)',domain:[.0003,.3],log:true}} y={{label:en?'Cross-entropy':'Entropía cruzada',domain:[yMin-padding,yMax+padding]}} marker={Number(rate)} endDots={false} hover={allFinite} height={220}/>
    </div>):<div role="status" style={{height:280}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)',fontWeight:600,marginTop:'0.75rem'}}>{en?'Discrete rates with final CE below initial CE':'Tasas discretas con CE final inferior a la inicial'}</p>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{configs.map(c=>{const tested=runs.filter(r=>r.config===c.id);const finite=tested.filter(r=>r.status==='complete'&&r.validation_ce!==null);const improved=finite.filter(r=>r.initial_validation_ce!==null&&r.validation_ce!<r.initial_validation_ce!);return <p key={c.id}>{en?c.name.replace('0,95','0.95'):c.name}: {improved.length?improved.map(r=>r.rate).join(', '):en?'none':'ninguna'}. {en?'Finite results':'Resultados finitos'}: {finite.length}/{tested.length}.</p>;})}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'This improvement criterion compares only tested rates, without interpolation or defining a stability boundary. The lab also separately tests the deliberately extreme η=10²⁰: status ':'Este criterio de mejora compara solo las tasas ensayadas, sin interpolar ni definir una frontera de estabilidad. El laboratorio también prueba por separado η=10²⁰, deliberadamente extrema: estado '}{experiment.stress_tests[0].status}{en?'; it is not part of the chart or practical sweep.':'; no forma parte de la gráfica ni del barrido práctico.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'One seed, 512 training images, 256 validation images, 60 updates and paired batches. z-loss uses coefficient 10⁻⁴; LayerNorm changes the MLP and β₂=0.95 changes Adam. Non-finite conditions appear without a point and with their status, not as zero loss. A short run does not prove a configuration is always better and is not the aggregate sensitivity defined in a paper.':'Una semilla, 512 imágenes train, 256 de validación, 60 actualizaciones y lotes emparejados. z-loss usa coeficiente 10⁻⁴; LayerNorm modifica el MLP y β₂=0,95 modifica Adam. Las condiciones que terminan no finitas aparecen sin punto y con su estado, no como una pérdida de cero. Una ejecución corta no prueba que una configuración sea siempre mejor ni es la sensibilidad agregada definida en un paper.'}</p>
  </Widget>;
}
