import { useEffect, useState } from 'react';
import { LineChart, Readout, Select, Widget, num, type Series } from '@/widgets/kit';
import experiment from './stability-short.json';

type Run={config:string;rate:number;status:string;initial_validation_ce:number|null;validation_ce:number|null};
const runs=experiment.records as Run[];
const configs=[{id:'base',name:'Adam base',color:'var(--viz-1)'},{id:'zloss',name:'z-loss',color:'var(--viz-2)'},{id:'layernorm',name:'LayerNorm',color:'var(--viz-3)'},{id:'beta2_095',name:'β₂=0,95',color:'var(--viz-4)'}];
function value(r:Run){return r.status==='complete'&&r.validation_ce!==null?num(r.validation_ce,3):`No finito (${r.status})`;}

export default function LRSensitivityCurves(){
  const [rate,setRate]=useState('0.003');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const selected=configs.map(c=>runs.find(r=>r.config===c.id&&r.rate===Number(rate))!);
  const allFinite=runs.every(r=>r.status==='complete'&&r.validation_ce!==null&&Number.isFinite(r.validation_ce));
  const series:Series[]=configs.map(c=>({name:c.name,color:c.color,points:runs.filter(r=>r.config===c.id).map(r=>[r.rate,r.status==='complete'&&r.validation_ce!==null?r.validation_ce:NaN])}));
  return <Widget layout="bottom" hint="Selecciona una tasa y compara las cuatro pérdidas y estados medidos." onReset={()=>setRate('0.003')}
    controls={<Select label="Tasa de aprendizaje η" value={rate} onChange={setRate} options={experiment.rates.map(r=>({value:String(r),label:String(r)}))}/>}
    readouts={<>{selected.map((r,i)=><Readout key={r.config} label={configs[i].name} value={value(r)} color={configs[i].color}/>)}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Pérdida de validación final medida, sin añadir la z-loss a la métrica. La línea vertical marca la tasa seleccionada. La ejecución corta utiliza Fashion-MNIST; el laboratorio del lector usa CIFAR-10.</p>
    {ready?<LineChart series={series} x={{label:'η (escala logarítmica)',domain:[.0003,.3],log:true}} y={{label:'Entropía cruzada'}} marker={Number(rate)} endDots={false} hover={allFinite} height={280}/>:<div role="status" style={{height:280}}>Preparando la gráfica…</div>}
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)',fontWeight:600,marginTop:'0.75rem'}}>Tasas discretas con CE final inferior a la inicial</p>
    <div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{configs.map(c=>{const tested=runs.filter(r=>r.config===c.id);const finite=tested.filter(r=>r.status==='complete'&&r.validation_ce!==null);const improved=finite.filter(r=>r.initial_validation_ce!==null&&r.validation_ce!<r.initial_validation_ce!);return <p key={c.id}>{c.name}: {improved.length?improved.map(r=>r.rate).join(', '):'ninguna'}. Resultados finitos: {finite.length}/{tested.length}.</p>;})}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Este criterio de mejora compara solo las tasas ensayadas, sin interpolar ni definir una frontera de estabilidad. El laboratorio también prueba por separado η=10²⁰, deliberadamente extrema: estado {experiment.stress_tests[0].status}; no forma parte de la gráfica ni del barrido práctico.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Una semilla, 512 imágenes train, 256 de validación, 60 actualizaciones y lotes emparejados. z-loss usa coeficiente 10⁻⁴; LayerNorm modifica el MLP y β₂=0,95 modifica Adam. Las condiciones que terminan no finitas aparecen sin punto y con su estado, no como una pérdida de cero. Una ejecución corta no prueba que una configuración sea siempre mejor ni es la sensibilidad agregada definida en un paper.</p>
  </Widget>;
}
