import { useState } from 'react';
import { Readout, Segmented, Select, Widget, num, r2 } from '@/widgets/kit';
import shortReport from './long-memory-short.json';

type Task='adding'|'copying';
type Mode='tanh'|'irnn'|'orthogonal';
type Measurement={mse?:number;cross_entropy?:number;symbol_accuracy?:number;exact_sequence_accuracy?:number};
type Point={step:number;validation:Measurement;gradient_norm_before_clip:number};
type Result={task:Task;mode:Mode;length_or_delay:number;seed:number;history:Point[];best_validation_loss:number;test_after_selection:Measurement};
export type BenchmarkReport={short:boolean;device:string;torch:string;protocol:{steps:number;train_n:number;validation_n:number;test_n:number;adding_constant_1_population_mse:number;copy_uniform_symbol_accuracy:number};results:Result[]};
type Metric='mse'|'symbol_accuracy'|'cross_entropy';
const modes:Mode[]=['tanh','irnn','orthogonal'];
const labels:Record<Mode,string>={tanh:'tanh',irnn:'IRNN',orthogonal:'ortogonal'};
const colors:Record<Mode,string>={tanh:'var(--viz-1)',irnn:'var(--viz-2)',orthogonal:'var(--viz-3)'};
const dashes:Record<Mode,string|undefined>={tanh:undefined,irnn:'7 4',orthogonal:'2 4'};

export function validReport(data:BenchmarkReport):boolean {
  if(!data||typeof data.short!=='boolean'||typeof data.device!=='string'||typeof data.torch!=='string'||!data.protocol||
     !Number.isInteger(data.protocol.steps)||data.protocol.steps<1||
     !Number.isInteger(data.protocol.train_n)||data.protocol.train_n<1||
     !Number.isInteger(data.protocol.validation_n)||data.protocol.validation_n<1||
     !Number.isInteger(data.protocol.test_n)||data.protocol.test_n<1||
     !Number.isFinite(data.protocol.adding_constant_1_population_mse)||data.protocol.adding_constant_1_population_mse<0||
     !Number.isFinite(data.protocol.copy_uniform_symbol_accuracy)||data.protocol.copy_uniform_symbol_accuracy<0||data.protocol.copy_uniform_symbol_accuracy>1||
     !Array.isArray(data.results)||!data.results.length)return false;
  const keys=new Set<string>();
  const tasks=new Set<Task>();
  const rowsValid=data.results.every(row=>{
    if(!row||!['adding','copying'].includes(row.task)||!modes.includes(row.mode)||!Number.isInteger(row.length_or_delay)||row.length_or_delay<1||!Number.isInteger(row.seed)||!Array.isArray(row.history)||!row.history.length)return false;
    tasks.add(row.task);
    const key=`${row.task}|${row.mode}|${row.length_or_delay}|${row.seed}`;if(keys.has(key))return false;keys.add(key);
    return row.history.every((point,i)=>{
      if(!point||!Number.isInteger(point.step)||point.step<1||point.step>data.protocol.steps||(i>0&&point.step<=row.history[i-1].step)||!point.validation||!Number.isFinite(point.gradient_norm_before_clip)||point.gradient_norm_before_clip<0)return false;
      const value=point.validation;
      return row.task==='adding'?Number.isFinite(value.mse)&&value.mse!>=0:
        Number.isFinite(value.cross_entropy)&&value.cross_entropy!>=0&&Number.isFinite(value.symbol_accuracy)&&value.symbol_accuracy!>=0&&value.symbol_accuracy!<=1&&Number.isFinite(value.exact_sequence_accuracy)&&value.exact_sequence_accuracy!>=0&&value.exact_sequence_accuracy!<=1;
    });
  });
  return rowsValid&&tasks.has('adding')&&tasks.has('copying');
}

export default function LongMemoryBenchmark({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const data = shortReport as BenchmarkReport;
  if(!validReport(data))return <p role="alert">{en?"There is no valid adding and copying report. Run the local lab and provide its genuine results.":"No hay un informe válido de suma y copia. Ejecuta el laboratorio local y aporta sus resultados auténticos."}</p>;
  return <ValidBenchmark data={data} en={en}/>;
}

function ValidBenchmark({data,en}:{data:BenchmarkReport;en:boolean}) {
  const [task,setTask]=useState<Task>('adding'),[length,setLength]=useState(''),[seed,setSeed]=useState(''),[copyMetric,setCopyMetric]=useState<'symbol_accuracy'|'cross_entropy'>('symbol_accuracy');
  const taskRows=data.results.filter(row=>row.task===task);
  const lengths=Array.from(new Set(taskRows.map(row=>row.length_or_delay))).sort((a,b)=>a-b);
  const currentLength=lengths.includes(Number(length))?Number(length):lengths[0];
  const seeds=Array.from(new Set(taskRows.filter(row=>row.length_or_delay===currentLength).map(row=>row.seed))).sort((a,b)=>a-b);
  const currentSeed=seeds.includes(Number(seed))?Number(seed):seeds[0];
  const rows=taskRows.filter(row=>row.length_or_delay===currentLength&&row.seed===currentSeed);
  const metric:Metric=task==='adding'?'mse':copyMetric;
  const baseline=metric==='mse'?data.protocol.adding_constant_1_population_mse:metric==='symbol_accuracy'?data.protocol.copy_uniform_symbol_accuracy:null;
  const points=rows.flatMap(row=>row.history.map(p=>({mode:row.mode,step:p.step,value:p.validation[metric] as number})));
  const maximum=metric==='symbol_accuracy'?1:Math.max(1e-9,...points.map(p=>p.value),baseline??0)*1.08;
  const x=(step:number)=>r2(47+350*(step-1)/Math.max(1,data.protocol.steps-1)),y=(value:number)=>r2(205-165*value/maximum);
  const reset=()=>{setTask('adding');setLength('');setSeed('');setCopyMetric('symbol_accuracy');};
  return <Widget layout="bottom" ariaLabel={en?"Real recurrent-memory benchmark results":"Resultados reales del benchmark de memoria recurrente"} onReset={reset}
    hint={en?"Compare lab-recorded validation curves for the same task, length and seed.":"Compara curvas de validación para la misma tarea, longitud y semilla, registradas por el laboratorio."}
    controls={<>
      <Segmented<Task> label={en?"Task":"Tarea"} value={task} onChange={setTask} options={[{value:'adding',label:(en?"Adding":"Suma")},{value:'copying',label:(en?"Copying":"Copia")}]}/>
      {lengths.length>1&&<Select<string> label={task==='adding'?(en?"Length T":"Longitud T"):(en?"Delay":"Retardo")} value={String(currentLength)} onChange={setLength} options={lengths.map(v=>({value:String(v),label:String(v)}))}/>}
      {seeds.length>1&&<Select<string> label={en?"Seed":"Semilla"} value={String(currentSeed)} onChange={setSeed} options={seeds.map(v=>({value:String(v),label:String(v)}))}/>}
      {task==='copying'&&<Segmented<'symbol_accuracy'|'cross_entropy'> label={en?"Validation metric":"Métrica de validación"} value={copyMetric} onChange={setCopyMetric} options={[{value:'symbol_accuracy',label:(en?"Symbol accuracy":"Acierto por símbolo")},{value:'cross_entropy',label:(en?"Cross-entropy":"Entropía cruzada")}]}/>}
    </>}
    readouts={<><Readout label={task==='adding'?(en?"Length T":"Longitud T"):(en?"Delay":"Retardo")} value={String(currentLength)}/><Readout label={en?"Seed":"Semilla"} value={String(currentSeed)}/><Readout label={en?"Planned steps":"Pasos previstos"} value={String(data.protocol.steps)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Lab report: {data.short ? "short run to verify the pipeline" : "full reader run"}, device {data.device}, PyTorch {data.torch}. Data: {data.protocol.train_n} training examples and {data.protocol.validation_n} validation examples. Values are validation, not test results or invented metrics.</> : <>Informe del laboratorio: {data.short?'ejecución corta para comprobar el circuito':'ejecución completa del lector'}, dispositivo {data.device}, PyTorch {data.torch}. Datos: {data.protocol.train_n} ejemplos de entrenamiento y {data.protocol.validation_n} de validación. Los valores son de validación, no resultados de test ni métricas inventadas.</>}</p>
    {rows.length===0?<p role="status">{en?"This report has no runs for the selected combination.":"Este informe no contiene ejecuciones para la combinación seleccionada."}</p>:<>
      <p style={{fontSize:'var(--text-sm)',fontWeight:600}}>{metric==='mse'?(en?"Mean squared error":"Error cuadrático medio"):metric==='cross_entropy'?(en?"Cross-entropy":"Entropía cruzada"):(en?"Symbol accuracy":"Acierto por símbolo")}{en ? " on validation" : " en validación"}</p>
      <svg viewBox="0 0 430 245" role="img" aria-label={en ? `Validation metric by step for ${task === "adding" ? "adding" : "copying"}, length or delay ${currentLength} and seed ${currentSeed}` : `Métrica de validación por paso para ${task==='adding'?'suma':'copia'}, con longitud o retardo ${currentLength} y semilla ${currentSeed}`} style={{display:'block',width:'100%',height:'auto',maxWidth:660}}>
        {[0,.5,1].map(f=><g key={f}><line x1="47" x2="397" y1={y(maximum*f)} y2={y(maximum*f)} stroke="var(--line)"/><text x="41" y={y(maximum*f)+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(maximum*f,2)}</text></g>)}
        {baseline!==null&&<line x1="47" x2="397" y1={y(baseline)} y2={y(baseline)} stroke="var(--ink-2)" strokeDasharray="9 3 2 3"/>}
        {rows.map(row=><g key={row.mode}><polyline points={row.history.map(point=>`${x(point.step)},${y(point.validation[metric] as number)}`).join(' ')} fill="none" stroke={colors[row.mode]} strokeWidth="2.5" strokeDasharray={dashes[row.mode]}/>{row.history.map(point=><circle key={point.step} cx={x(point.step)} cy={y(point.validation[metric] as number)} r="3" fill={colors[row.mode]}/>)}</g>)}
        <text x="47" y="223" fontSize="10" fill="var(--ink-2)">1</text><text x="397" y="223" textAnchor="end" fontSize="10" fill="var(--ink-2)">{data.protocol.steps}</text><text x="222" y="242" textAnchor="middle" fontSize="11" fill="var(--ink)">{en?"Updates":"Actualizaciones"}</text>
      </svg>
      <div style={{display:'flex',flexWrap:'wrap',gap:12,fontSize:'var(--text-sm)'}}>{rows.map(row=><span key={row.mode}><svg aria-hidden="true" width="28" height="10" style={{verticalAlign:'middle',marginRight:4}}><line x1="0" y1="5" x2="28" y2="5" stroke={colors[row.mode]} strokeWidth="2.5" strokeDasharray={dashes[row.mode]}/></svg>{en && row.mode === "orthogonal" ? "orthogonal" : labels[row.mode]}</span>)}</div>
      {baseline!==null&&<p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Dash-dot line: {metric === "mse" ? "population MSE for predicting 1" : "uniform population accuracy per symbol"} = {num(baseline,4)}. A finite sample may differ from that value.</> : <>Línea de trazos y puntos: {metric==='mse'?'MSE poblacional de predecir 1':'acierto poblacional uniforme por símbolo'} = {num(baseline,4)}. Una muestra finita puede diferir de ese valor.</>}</p>}
      <details style={{fontSize:'var(--text-sm)'}}><summary>{en?"Show validation data":"Mostrar datos de validación"}</summary><div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>{en?"Method":"Método"}</th><th scope="col">{en?"Step":"Paso"}</th><th scope="col">{en?"Value":"Valor"}</th></tr></thead><tbody>{rows.flatMap(row=>row.history.map(p=><tr key={`${row.mode}-${p.step}`} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:4}}>{en && row.mode === "orthogonal" ? "orthogonal" : labels[row.mode]}</th><td style={{textAlign:'center'}}>{p.step}</td><td style={{textAlign:'center'}}>{num(p.validation[metric] as number,5)}</td></tr>))}</tbody></table></div></details>
    </>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>IRNN initialization uses ReLU and identity; the orthogonal method uses tanh and maintains the constraint through parametrization. These are distinct architectural decisions, not a single-factor ablation. Each curve represents one seed; the full protocol includes several. No maximum horizon or guaranteed learning is claimed from the short run. Test is exploratory when multiple configurations are consulted.</> : <>La inicialización IRNN usa ReLU e identidad; el método ortogonal usa tanh y mantiene la restricción mediante parametrización. Son decisiones de arquitectura distintas, no una ablación de un solo factor. Cada curva corresponde a una sola semilla; el protocolo completo contempla varias. No se declara un horizonte máximo ni aprendizaje garantizado a partir de la ejecución corta. El test se considera exploratorio al consultar varias configuraciones.</>}</p>
  </Widget>;
}
