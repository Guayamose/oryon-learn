import { useEffect, useState } from 'react';
import { Button, LineChart, Readout, Select, Slider, Widget, num, type Series } from '@/widgets/kit';
import experiment from './stability-short.json';

type Row={step:number;outlier:boolean;loss:number|null;max_abs_logit?:number|null;layer_gradient_norms?:Array<number|null>;layer_update_ratios?:Array<number|null>;adam_v_min?:number|null};
type Run={incident:string;status:string;history:Row[]};
type Case='batch'|'rate';
const runs=experiment.autopsy as Run[];
const labels:Record<string,string>={outlier:'Original',clip:'Recorte global',warmup:'Warmup',zloss:'z-loss',lr_high:'Original',lr_control:'Reducir la tasa'};
function show(value:number|null|undefined,digits=4){return value===null||value===undefined||!Number.isFinite(value)?'No disponible':value!==0&&Math.abs(value)<1e-4?value.toExponential(2):num(value,digits);}

/** Dos causas medidas, controles pareados y ausencia explícita de resultados. */
export default function SpikeAutopsy(){
  const [caseId,setCaseId]=useState<Case>('batch');
  const [incident,setIncident]=useState('outlier');
  const [step,setStep]=useState(20);
  const [guess,setGuess]=useState('');
  const [revealed,setRevealed]=useState(false);
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const baseline=runs.find(r=>r.incident===(caseId==='batch'?'clean':'lr_control'))!;
  const selected=runs.find(r=>r.incident===incident)!;
  const row=selected.history.find(r=>r.step===step);
  const series:Series[]=[{name:'Control pareado',color:'var(--viz-1)',points:baseline.history.map(r=>[r.step,r.loss??NaN])},
    {name:'Ejecución elegida',color:'var(--viz-2)',points:selected.history.map(r=>[r.step,r.loss??NaN])}];
  function changeCase(v:string){const c=v as Case;setCaseId(c);setIncident(c==='batch'?'outlier':'lr_high');setStep(c==='batch'?20:2);setGuess('');setRevealed(false);}
  const choices=caseId==='batch'?['outlier','clip','warmup','zloss']:['lr_high','lr_control'];
  return <Widget layout="bottom" hint="Examina los pasos, propón una hipótesis y compárala con el control y las intervenciones medidas." onReset={()=>changeCase('batch')}
    controls={<><Select label="Caso oculto" value={caseId} onChange={changeCase} options={[{value:'batch',label:'Caso A'},{value:'rate',label:'Caso B'}]}/><Select label="Intervención" value={incident} onChange={setIncident} options={choices.map(value=>({value,label:value==='lr_control'&&!revealed?'Intervención B':labels[value]}))}/><Slider label="Paso observado" min={0} max={experiment.steps-1} step={1} value={step} onChange={setStep} format={v=>String(v)}/><Select label="Hipótesis" value={guess} onChange={v=>{setGuess(v);setRevealed(false);}} options={[{value:'',label:'Elige una hipótesis'},{value:'batch',label:'Lote atípico'},{value:'rate',label:'Tasa excesiva'},{value:'unknown',label:'Hace falta investigar'}]}/><Button onClick={()=>setRevealed(true)} disabled={!guess}>Revelar intervención original</Button></>}
    readouts={<><Readout label="Pérdida del lote" value={show(row?.loss)} emphasis/><Readout label="Logit absoluto máximo" value={show(row?.max_abs_logit)}/><Readout label="Mínimo v de Adam" value={show(row?.adam_v_min)}/>{revealed&&<Readout label="Lote alterado en este paso" value={!row?'No disponible':row.outlier?'Sí':'No'}/>}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Dos episodios reales con Adam en Fashion-MNIST, cada uno con un control pareado. Recorre los pasos, compara las dos capas y plantea una hipótesis. La línea vertical marca el paso seleccionado; la gráfica muestra entropía cruzada del lote sin penalización auxiliar.</p>
    {ready?<LineChart series={series} x={{label:'Paso',domain:[0,experiment.steps-1]}} y={{label:'CE de entrenamiento'}} marker={step} endDots={false} height={260}/>:<div role="status" style={{height:260}}>Preparando la gráfica…</div>}
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.8rem 2rem',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{[0,1].map(i=><span key={i}>Matriz {i+1}: ‖∇W‖ {show(row?.layer_gradient_norms?.[i])}; ‖ΔW‖/‖W‖ {show(row?.layer_update_ratios?.[i],6)}</span>)}</div>
    {revealed&&<p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{guess===caseId?'Coincide con la intervención registrada.':'La intervención registrada fue otra.'}</strong> {caseId==='batch'?'En el original se multiplican por 10 las entradas del paso 20; el control conserva el mismo lote sin alterar. El recorte ocurre después del forward y no puede borrar la pérdida de ese lote. Warmup y z-loss tampoco garantizan eliminarla.':'El original usa η=0,3 y el control η=0,003, con la misma inicialización y lotes. El contraste identifica el cambio experimental; por sí solo no demuestra que la curvatura fuese la causa.'}</p>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Una semilla, 512 imágenes de entrenamiento, 256 de validación y 60 pasos. El mínimo de v recorre las dos matrices después del paso; los gradientes se registran antes del recorte y las razones miden el cambio real. Estado de la ejecución elegida: {selected.status}. Si faltan pasos o hay valores no finitos, se indican sin interpolarlos.</p>
  </Widget>;
}
