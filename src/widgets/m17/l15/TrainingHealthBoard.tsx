import { useState } from 'react';
import { Readout, Select, Widget, fmtBytes, num, pct, r2, useNarrow } from '@/widgets/kit';
import shortReport from './training-short.json';

type Validation = {nats_per_token:number;perplexity:number;tokens:number};
type Sample = {epoch:number;step:number;nll:number;gradient_norm_before_clip:number;gradient_norm_after_clip:number;forget_sample:{forget_saturated_fraction:number;manual_last_state_max_error:number;layer:number;criterion:string}};
type Run = {seed:number;ablation:string;validation:Validation[];gradient_and_gate_samples:Sample[];selected_epoch:number;training_tokens_per_second:number;gpu_peak_allocated_bytes:number|null};
export type TrainingReport = {short:boolean;device:string;source_revision:string;results:Run[]};
type Series = {name:string;color:string;dashed?:boolean;values:{epoch:number;value:number}[]};

export function validReport(data:TrainingReport):boolean {
  if(!data||typeof data.short!=='boolean'||typeof data.device!=='string'||typeof data.source_revision!=='string'||!Array.isArray(data.results)||!data.results.length)return false;
  return data.results.every(run=>!!run&&Number.isInteger(run.seed)&&typeof run.ablation==='string'&&Array.isArray(run.validation)&&run.validation.length>0&&
    run.validation.every(v=>!!v&&Number.isFinite(v.perplexity)&&v.perplexity>0&&Number.isFinite(v.nats_per_token)&&Number.isInteger(v.tokens)&&v.tokens>0)&&
    Array.isArray(run.gradient_and_gate_samples)&&run.gradient_and_gate_samples.length===run.validation.length&&
    run.gradient_and_gate_samples.every((s,i)=>!!s&&s.epoch===i+1&&s.step===1&&Number.isFinite(s.gradient_norm_before_clip)&&s.gradient_norm_before_clip>=0&&
      Number.isFinite(s.gradient_norm_after_clip)&&s.gradient_norm_after_clip>=0&&!!s.forget_sample&&s.forget_sample.layer===0&&
      Number.isFinite(s.forget_sample.forget_saturated_fraction)&&s.forget_sample.forget_saturated_fraction>=0&&s.forget_sample.forget_saturated_fraction<=1)&&
    Number.isInteger(run.selected_epoch)&&run.selected_epoch>=1&&run.selected_epoch<=run.validation.length&&
    Number.isFinite(run.training_tokens_per_second)&&run.training_tokens_per_second>0&&
    (run.gpu_peak_allocated_bytes===null||Number.isFinite(run.gpu_peak_allocated_bytes)&&run.gpu_peak_allocated_bytes>=0));
}

function Chart({title,series,maxY,en,visible}:{title:string;series:Series[];maxY?:number;en:boolean;visible:'both'|'A'|'B'}) {
  const width = useNarrow() ? 360 : 410, right = width - 25;
  const all=series.flatMap(item=>item.values), maxEpoch=Math.max(2,...all.map(p=>p.epoch));
  const shown=series.filter(item=>visible==='both'||item.name.startsWith(`${visible} `));
  const ymax=maxY ?? Math.max(1e-9,...all.map(p=>p.value))*1.05;
  const x=(epoch:number)=>r2(45+(right-45)*(epoch-1)/(maxEpoch-1)),y=(value:number)=>r2(190-150*value/ymax);
  return <div><p style={{fontSize:'var(--text-sm)',fontWeight:600,margin:'14px 0 3px'}}>{title}</p>
    <svg viewBox={`0 0 ${width} 230`} role="img" aria-label={title} style={{display:'block',width:'100%',height:'auto',maxWidth:610}}>
      {[0,.5,1].map(f=><g key={f}><line x1="45" x2={right} y1={y(ymax*f)} y2={y(ymax*f)} stroke="var(--line)"/><text x="39" y={y(ymax*f)+4} textAnchor="end" fontSize="12" fill="var(--ink-2)">{num(ymax*f,2)}</text></g>)}
      {shown.map(s=><g key={s.name}><polyline points={s.values.map(v=>`${x(v.epoch)},${y(v.value)}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed?'5 4':undefined}/>{s.values.map(v=><circle key={v.epoch} cx={x(v.epoch)} cy={y(v.value)} r="3" fill={s.color}/>)}</g>)}
      <text x="45" y="208" fontSize="12" fill="var(--ink-2)">1</text><text x={right} y="208" textAnchor="end" fontSize="12" fill="var(--ink-2)">{maxEpoch}</text><text x={(45+right)/2} y="225" textAnchor="middle" fontSize="12" fill="var(--ink)">{en?"Epoch":"Época"}</text>
    </svg>
    <div style={{display:'flex',gap:12,flexWrap:'wrap',fontSize:'var(--text-xs)'}}>{shown.map(s=><span key={s.name}><span style={{color:s.color}} aria-hidden="true">{s.dashed?'┄':'━'}</span> {s.name}</span>)}</div>
    <details style={{fontSize:'var(--text-sm)',marginTop:6}}><summary>{en?"Show chart data":"Mostrar los datos del gráfico"}</summary><div style={{overflowX:'auto'}}><table style={{borderCollapse:'collapse',width:'100%'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>{en?"Series":"Serie"}</th><th scope="col">{en?"Epoch":"Época"}</th><th scope="col">{en?"Value":"Valor"}</th></tr></thead><tbody>{series.flatMap(s=>s.values.map(point=><tr key={`${s.name}-${point.epoch}`} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:4}}>{s.name}</th><td style={{textAlign:'center'}}>{point.epoch}</td><td style={{textAlign:'center'}}>{num(point.value,5)}</td></tr>))}</tbody></table></div></details>
  </div>;
}

export default function TrainingHealthBoard({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const data = shortReport as TrainingReport;
  if(!validReport(data))return <p role="alert">{en?"There is no valid training report. Run the lab and provide its genuine result file.":"No hay un informe válido de entrenamiento. Ejecuta el laboratorio y aporta su archivo de resultados auténtico."}</p>;
  return <ValidBoard data={data} en={en}/>;
}

function ValidBoard({data,en}:{data:TrainingReport;en:boolean}) {
  const [first,setFirst]=useState('0'),[second,setSecond]=useState(data.results.length>1?'1':'0');
  const [visible,setVisible]=useState<'both'|'A'|'B'>('both');
  const a=data.results[Number(first)],b=data.results[Number(second)];
  const shortNames:Record<string,string>={referencia:'Referencia',sin_dropconnect:'Sin DropConnect',sin_dropout_embedding:'Sin dropout emb.',sin_dropout_bloqueado:'Sin dropout fijo',sin_ar:'Sin AR',sin_tar:'Sin TAR',bptt_fijo:'BPTT fijo',sin_asgd:'Sin ASGD',softmax_completo:'Softmax completa'};
  const enNames:Record<string,string>={referencia:'Reference',sin_dropconnect:'Without DropConnect',sin_dropout_embedding:'Without embedding dropout',sin_dropout_bloqueado:'Without locked dropout',sin_ar:'Without AR',sin_tar:'Without TAR',bptt_fijo:'Fixed BPTT',sin_asgd:'Without ASGD',softmax_completo:'Full softmax'};
  const options=data.results.map((row,i)=>({value:String(i),label:`${(en ? enNames : shortNames)[row.ablation] ?? row.ablation} · ${row.seed}`}));
  const colors=['var(--viz-1)','var(--viz-2)'];
  const make=(run:Run,index:number,read:(run:Run)=>{epoch:number;value:number}[],kind:string,dashed=false):Series=>({name:`${index===0?'A':'B'} ${kind}`,color:colors[index],dashed,values:read(run)});
  const validation=(run:Run)=>run.validation.map((v,i)=>({epoch:i+1,value:v.perplexity}));
  const before=(run:Run)=>run.gradient_and_gate_samples.map(s=>({epoch:s.epoch,value:s.gradient_norm_before_clip}));
  const after=(run:Run)=>run.gradient_and_gate_samples.map(s=>({epoch:s.epoch,value:s.gradient_norm_after_clip}));
  const gates=(run:Run)=>run.gradient_and_gate_samples.map(s=>({epoch:s.epoch,value:s.forget_sample.forget_saturated_fraction}));
  const reset=()=>{setFirst('0');setSecond(data.results.length>1?'1':'0');setVisible('both');};
  return <Widget layout="bottom" ariaLabel={en?"Recurrent training diagnostics":"Diagnóstico de entrenamientos recurrentes"} onReset={reset}
    hint={en?"Compare two lab-recorded configurations and distinguish sample measurements from full validation.":"Compara dos configuraciones registradas en el laboratorio y observa qué medidas corresponden a una muestra y cuáles a la validación completa."}
    controls={<><Select<string> label={en?"Run A":"Ejecución A"} value={first} onChange={setFirst} options={options}/><Select<string> label={en?"Run B":"Ejecución B"} value={second} onChange={setSecond} options={options}/><Select<'both'|'A'|'B'> label={en?"Show curves":"Mostrar curvas"} value={visible} onChange={setVisible} options={[{value:'both',label:en?'Both':'Ambas'},{value:'A',label:'A'},{value:'B',label:'B'}]}/></>}
    readouts={<><Readout label={en?"Selected epoch A / B":"Época elegida A / B"} value={`${a.selected_epoch} / ${b.selected_epoch}`}/><Readout label={en?"Peak memory A":"Memoria pico A"} value={a.gpu_peak_allocated_bytes===null?(en?"Unavailable":"No disponible"):fmtBytes(a.gpu_peak_allocated_bytes)}/><Readout label={en?"Peak memory B":"Memoria pico B"} value={b.gpu_peak_allocated_bytes===null?(en?"Unavailable":"No disponible"):fmtBytes(b.gpu_peak_allocated_bytes)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Lab report data, revision {data.source_revision}, device {data.device}. {data.short ? "This short run verifies the pipeline and does not establish quality conclusions." : "Results depend on the recorded configurations and protocol."}</> : <>Datos del informe del laboratorio, revisión {data.source_revision}, dispositivo {data.device}. {data.short?'Esta ejecución corta verifica el recorrido y no establece conclusiones de calidad.':'Los resultados dependen de las configuraciones y el protocolo registrados.'}</>}</p>
    <p style={{fontSize:'var(--text-sm)'}}>{en?'Show either run separately to follow its curves without relying on color. Axes remain fixed to both selected runs.':'Muestra cada ejecución por separado para seguir sus curvas sin depender del color. Los ejes conservan la escala de ambas ejecuciones seleccionadas.'}</p>
    <Chart en={en} visible={visible} title={en?"Validation perplexity by epoch":"Perplejidad de validación por época"} series={[make(a,0,validation,(en?"perplexity":"perplejidad")),make(b,1,validation,(en?"perplexity":"perplejidad"))]}/>
    <Chart en={en} visible={visible} title={en?"Gradient norm before and after clipping":"Norma del gradiente antes y después del recorte"} series={[make(a,0,before,(en?"before":"antes")),make(a,0,after,(en?"after":"después"),true),make(b,1,before,(en?"before":"antes")),make(b,1,after,(en?"after":"después"),true)]}/>
    <Chart en={en} visible={visible} title={en?"Fraction of saturated forget gates":"Fracción de puertas de olvido saturadas"} maxY={1} series={[make(a,0,gates,(en?"fraction":"fracción")),make(b,1,gates,(en?"fraction":"fracción"))]}/>
    <p style={{fontSize:'var(--text-sm)'}}>{en ? <>A: {a.ablation}, seed {a.seed}; B: {b.ablation}, seed {b.seed}. Final sample saturation: {pct(a.gradient_and_gate_samples.at(-1)!.forget_sample.forget_saturated_fraction,1)} and {pct(b.gradient_and_gate_samples.at(-1)!.forget_sample.forget_saturated_fraction,1)}.</> : <>A: {a.ablation}, semilla {a.seed}; B: {b.ablation}, semilla {b.seed}. Saturación final de la muestra: {pct(a.gradient_and_gate_samples.at(-1)!.forget_sample.forget_saturated_fraction,1)} y {pct(b.gradient_and_gate_samples.at(-1)!.forget_sample.forget_saturated_fraction,1)}.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Norms and gates correspond only to the first block of each epoch, and gates to the first layer; the criterion is f&lt;0.05 or f&gt;0.95. These are not whole-run averages. Memory is peak allocated by PyTorch during each run, not an epoch curve or total GPU memory. Validation uses the context and vocabulary from the report. An extreme norm or poor perplexity suggests investigation; these charts alone do not prove cause.</> : <>Las normas y puertas corresponden solo al primer bloque de cada época y las puertas a la primera capa; el criterio es f&lt;0,05 o f&gt;0,95. No son medias de toda la ejecución. La memoria es el máximo asignado por PyTorch durante cada ejecución, no una curva por época ni la memoria global de la GPU. La validación usa el contexto y el vocabulario del informe. Una norma extrema o una perplejidad mala sugieren investigar; estos gráficos solos no prueban la causa.</>}</p>
  </Widget>;
}
