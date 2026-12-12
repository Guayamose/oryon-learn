import { useEffect, useState } from 'react';
import { Button, LineChart, Readout, Select, Slider, Widget, num, type Series } from '@/widgets/kit';
import experiment from './stability-short.json';

type Row={step:number;outlier:boolean;loss:number|null;max_abs_logit?:number|null;layer_gradient_norms?:Array<number|null>;layer_update_ratios?:Array<number|null>;adam_v_min?:number|null};
type Run={incident:string;status:string;history:Row[]};
type Case='batch'|'rate';
const runs=experiment.autopsy as Run[];
const labels:Record<string,string>={outlier:'Original',clip:'Recorte global',warmup:'Warmup',zloss:'z-loss',lr_high:'Original',lr_control:'Reducir la tasa'};
function show(value:number|null|undefined,digits=4,en=false){return value===null||value===undefined||!Number.isFinite(value)?(en?'Unavailable':'No disponible'):value!==0&&Math.abs(value)<1e-4?value.toExponential(2):num(value,digits);}

/** Dos causas medidas, controles pareados y ausencia explícita de resultados. */
export default function SpikeAutopsy({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en=locale==='en';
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
  const controlRow=baseline.history.find(r=>r.step===step);
  const series:Series[]=[{name:en?'Paired control':'Control pareado',color:'var(--viz-1)',points:baseline.history.map(r=>[r.step,r.loss??NaN])},
    {name:en?'Selected run':'Ejecución elegida',color:'var(--viz-2)',dashed:true,points:selected.history.map(r=>[r.step,r.loss??NaN])}];
  function changeCase(v:string){const c=v as Case;setCaseId(c);setIncident(c==='batch'?'outlier':'lr_high');setStep(c==='batch'?20:2);setGuess('');setRevealed(false);}
  const choices=caseId==='batch'?['outlier','clip','warmup','zloss']:['lr_high','lr_control'];
  const englishLabels:Record<string,string>={outlier:'Original',clip:'Global clipping',warmup:'Warmup',zloss:'z-loss',lr_high:'Original',lr_control:'Lower learning rate'};
  return <Widget layout="bottom" hint={en?'Examine the steps, propose a hypothesis and compare it with the control and measured interventions.':'Examina los pasos, propón una hipótesis y compárala con el control y las intervenciones medidas.'} onReset={()=>changeCase('batch')}
    controls={<><Select label={en?'Hidden case':'Caso oculto'} value={caseId} onChange={changeCase} options={[{value:'batch',label:en?'Case A':'Caso A'},{value:'rate',label:en?'Case B':'Caso B'}]}/><Select label={en?'Intervention':'Intervención'} value={incident} onChange={setIncident} options={choices.map(value=>({value,label:value==='lr_control'&&!revealed?(en?'Intervention B':'Intervención B'):(en?englishLabels:labels)[value]}))}/><Slider label={en?'Observed step':'Paso observado'} min={0} max={experiment.steps-1} step={1} value={step} onChange={setStep} format={v=>String(v)}/><Select label={en?'Hypothesis':'Hipótesis'} value={guess} onChange={v=>{setGuess(v);setRevealed(false);}} options={[{value:'',label:en?'Choose a hypothesis':'Elige una hipótesis'},{value:'batch',label:en?'Outlier batch':'Lote atípico'},{value:'rate',label:en?'Excessive learning rate':'Tasa excesiva'},{value:'unknown',label:en?'More investigation needed':'Hace falta investigar'}]}/><Button onClick={()=>setRevealed(true)} disabled={!guess}>{en?'Reveal original intervention':'Revelar intervención original'}</Button></>}
    readouts={<><Readout label={en?'Selected batch loss':'Pérdida del lote elegido'} value={show(row?.loss,4,en)} emphasis/><Readout label={en?'Control batch loss':'Pérdida del lote de control'} value={show(controlRow?.loss,4,en)}/><Readout label={en?'Maximum absolute logit':'Logit absoluto máximo'} value={show(row?.max_abs_logit,4,en)}/><Readout label={en?'Minimum Adam v':'Mínimo v de Adam'} value={show(row?.adam_v_min,4,en)}/>{revealed&&<Readout label={en?'Batch altered at this step':'Lote alterado en este paso'} value={!row?(en?'Unavailable':'No disponible'):row.outlier?(en?'Yes':'Sí'):'No'}/>}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'Two real Adam episodes on Fashion-MNIST, each with a paired control. Explore the steps, compare both layers and propose a hypothesis. The vertical line marks the selected step; the chart shows batch cross-entropy without an auxiliary penalty.':'Dos episodios reales con Adam en Fashion-MNIST, cada uno con un control pareado. Recorre los pasos, compara las dos capas y plantea una hipótesis. La línea vertical marca el paso seleccionado; la gráfica muestra entropía cruzada del lote sin penalización auxiliar.'}</p>
    {ready?<LineChart series={series} x={{label:en?'Step':'Paso',domain:[0,experiment.steps-1]}} y={{label:en?'Training CE':'CE de entrenamiento'}} marker={step} endDots={false} height={260}/>:<div role="status" style={{height:260}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.8rem 2rem',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{[0,1].map(i=><span key={i}>{en?'Matrix':'Matriz'} {i+1}: ‖∇W‖ {show(row?.layer_gradient_norms?.[i],4,en)}; ‖ΔW‖/‖W‖ {show(row?.layer_update_ratios?.[i],6,en)}</span>)}</div>
    {revealed&&<p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{guess===caseId?(en?'Matches the recorded intervention.':'Coincide con la intervención registrada.'):(en?'The recorded intervention was different.':'La intervención registrada fue otra.')}</strong> {caseId==='batch'?(en?'The original multiplies step 20 inputs by 10; the control keeps the same batch unaltered. Clipping occurs after forward and cannot erase that batch loss. Warmup and z-loss do not guarantee its elimination either.':'En el original se multiplican por 10 las entradas del paso 20; el control conserva el mismo lote sin alterar. El recorte ocurre después del forward y no puede borrar la pérdida de ese lote. Warmup y z-loss tampoco garantizan eliminarla.'):(en?'The original uses η=0.3 and the control η=0.003, with the same initialization and batches. The comparison identifies the experimental change; by itself it does not prove curvature was the cause.':'El original usa η=0,3 y el control η=0,003, con la misma inicialización y lotes. El contraste identifica el cambio experimental; por sí solo no demuestra que la curvatura fuese la causa.')}</p>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'One seed, 512 training images, 256 validation images and 60 steps. The minimum v spans both matrices after the step; gradients are recorded before clipping and ratios measure actual change. Selected run status: ':'Una semilla, 512 imágenes de entrenamiento, 256 de validación y 60 pasos. El mínimo de v recorre las dos matrices después del paso; los gradientes se registran antes del recorte y las razones miden el cambio real. Estado de la ejecución elegida: '}{selected.status}. {en?'Missing steps or non-finite values are indicated without interpolation.':'Si faltan pasos o hay valores no finitos, se indican sin interpolarlos.'}</p>
  </Widget>;
}
