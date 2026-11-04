import { useState } from 'react';
import { Readout, Segmented, Select, Widget, num, r2 } from '@/widgets/kit';
import chronoCopyShort from './chrono-copy-short.json';

type Point={step:number;validation_loss:number;gradient_norm_before_clip:number};
type Candidate={rate:number;best_validation_loss:number;best_step:number;history:Point[];chrono_scales:number[]|null};
type Row={task:string;architecture:string;chrono:boolean;seed:number;hidden:number;parameters:number;selected_rate:number;selected_step:number;validation_loss:number;search:Candidate[]};
export type ChronoReport={short:boolean;device:string;torch:string;protocol:{steps_per_rate:number;copy_delay:number;copy_prefix:number;batch:number};rows:Row[]};

export function validReport(data:ChronoReport):boolean {
  if(!data||typeof data.short!=='boolean'||typeof data.device!=='string'||typeof data.torch!=='string'||!data.protocol||
     !Number.isInteger(data.protocol.steps_per_rate)||data.protocol.steps_per_rate<1||!Number.isInteger(data.protocol.copy_delay)||data.protocol.copy_delay<1||
     !Number.isInteger(data.protocol.copy_prefix)||data.protocol.copy_prefix<1||!Number.isInteger(data.protocol.batch)||data.protocol.batch<1||!Array.isArray(data.rows))return false;
  const relevant=data.rows.filter(row=>row&&row.task==='copy'&&row.architecture==='GRU');
  const pairs=new Map<number,Set<boolean>>();
  for(const row of relevant){
    if(typeof row.chrono!=='boolean'||!Number.isInteger(row.seed)||!Number.isInteger(row.hidden)||row.hidden<1||!Number.isInteger(row.parameters)||row.parameters<1||!Number.isFinite(row.selected_rate)||row.selected_rate<=0||!Number.isInteger(row.selected_step)||row.selected_step<1||!Number.isFinite(row.validation_loss)||row.validation_loss<0||!Array.isArray(row.search))return false;
    const candidates=row.search.filter(candidate=>candidate&&candidate.rate===row.selected_rate&&candidate.best_step===row.selected_step);
    if(candidates.length!==1)return false;
    const selected=candidates[0];
    if(!Number.isFinite(selected.best_validation_loss)||Math.abs(selected.best_validation_loss-row.validation_loss)>1e-7||!Array.isArray(selected.history)||!selected.history.length)return false;
    if(!selected.history.every((p,i)=>!!p&&Number.isInteger(p.step)&&p.step>=1&&p.step<=data.protocol.steps_per_rate&&(i===0||p.step>selected.history[i-1].step)&&Number.isFinite(p.validation_loss)&&p.validation_loss>=0&&Number.isFinite(p.gradient_norm_before_clip)&&p.gradient_norm_before_clip>=0))return false;
    if(!selected.history.some(p=>p.step===row.selected_step&&Math.abs(p.validation_loss-row.validation_loss)<1e-7))return false;
    if(!pairs.has(row.seed))pairs.set(row.seed,new Set());
    const pair=pairs.get(row.seed)!;if(pair.has(row.chrono))return false;pair.add(row.chrono);
  }
  return Array.from(pairs.values()).some(pair=>pair.has(false)&&pair.has(true));
}

export default function ChronoCopyCurves() {
  const data = chronoCopyShort as ChronoReport;
  if(!validReport(data))return <p role="alert">No hay un informe válido con ambas condiciones. Ejecuta el laboratorio local y aporta sus resultados reales.</p>;
  return <ValidCurves data={data}/>;
}

function ValidCurves({data}:{data:ChronoReport}) {
  const rows=data.rows.filter(row=>row.task==='copy'&&row.architecture==='GRU');
  const seeds=Array.from(new Set(rows.map(row=>row.seed))).filter(seed=>rows.some(row=>row.seed===seed&&row.chrono)&&rows.some(row=>row.seed===seed&&!row.chrono)).sort((a,b)=>a-b);
  const [chosen,setChosen]=useState(String(seeds[0]));
  const [metric,setMetric]=useState<'loss'|'gradient'>('loss');
  const seed=seeds.includes(Number(chosen))?Number(chosen):seeds[0];
  const standard=rows.find(row=>row.seed===seed&&!row.chrono)!,chrono=rows.find(row=>row.seed===seed&&row.chrono)!;
  const selected=(row:Row)=>row.search.find(candidate=>candidate.rate===row.selected_rate&&candidate.best_step===row.selected_step)!;
  const series=[{name:'Sin chrono',row:standard,candidate:selected(standard),color:'var(--viz-1)'},{name:'Con chrono',row:chrono,candidate:selected(chrono),color:'var(--viz-2)'}];
  const value=(point:Point)=>metric==='loss'?point.validation_loss:point.gradient_norm_before_clip;
  const values=series.flatMap(s=>s.candidate.history.map(value));
  const maximum=Math.max(1e-9,...values)*1.08;
  const x=(step:number)=>r2(46+346*(step-1)/Math.max(1,data.protocol.steps_per_rate-1)),y=(v:number)=>r2(205-165*v/maximum);
  return <Widget layout="bottom" ariaLabel="Curvas de copia con y sin inicialización chrono" onReset={()=>{setChosen(String(seeds[0]));setMetric('loss');}}
    hint="Compara dos curvas del laboratorio con el mismo conjunto de datos y semilla."
    controls={<>{seeds.length>1&&<Select<string> label="Semilla" value={String(seed)} onChange={setChosen} options={seeds.map(v=>({value:String(v),label:String(v)}))}/>}<Segmented<'loss'|'gradient'> label="Magnitud mostrada" value={metric} onChange={setMetric} options={[{value:'loss',label:'Pérdida de validación'},{value:'gradient',label:'Norma del gradiente'}]}/></>}
    readouts={<><Readout label="Retardo" value={String(data.protocol.copy_delay)}/><Readout label="Prefijo de símbolos" value={String(data.protocol.copy_prefix)}/><Readout label="GRU sin / con chrono, parámetros" value={`${standard.parameters} / ${chrono.parameters}`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Resultados del laboratorio, dispositivo {data.device}, PyTorch {data.torch}, semilla {seed}. {data.short?'La ejecución corta verifica el circuito y no demuestra convergencia.':'El informe completo presenta la variación entre semillas y configuraciones.'}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{metric==='loss'?'Entropía cruzada de validación sobre los símbolos que se deben copiar.':'Norma del gradiente del lote de entrenamiento antes de aplicar el recorte. La escala vertical se ajusta a esta magnitud.'}</p>
    <svg viewBox="0 0 430 245" role="img" aria-label={`${metric==='loss'?'Pérdida de validación':'Norma del gradiente antes del recorte'} por paso con y sin inicialización chrono`} style={{display:'block',width:'100%',height:'auto',maxWidth:660}}>
      {[0,.5,1].map(f=><g key={f}><line x1="46" x2="392" y1={y(maximum*f)} y2={y(maximum*f)} stroke="var(--line)"/><text x="40" y={r2(y(maximum*f)+4)} textAnchor="end" fontSize="13" fill="var(--ink-2)">{num(maximum*f,2)}</text></g>)}
      {series.map((s,i)=><g key={s.name}><polyline points={s.candidate.history.map(p=>`${x(p.step)},${y(value(p))}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={i?'6 4':undefined}/>{s.candidate.history.map(p=><circle key={p.step} cx={x(p.step)} cy={y(value(p))} r={p.step===s.row.selected_step?5:3} fill={s.color}/>)}</g>)}
      <text x="46" y="224" fontSize="13" fill="var(--ink-2)">1</text><text x="392" y="224" textAnchor="end" fontSize="13" fill="var(--ink-2)">{data.protocol.steps_per_rate}</text><text x="219" y="242" textAnchor="middle" fontSize="14" fill="var(--ink)">Actualizaciones</text>
    </svg>
    <div style={{display:'flex',gap:14,flexWrap:'wrap',fontSize:'var(--text-sm)'}}>{series.map(s=><span key={s.name}><span aria-hidden="true" style={{color:s.color}}>● </span>{s.name}: tasa {num(s.row.selected_rate,4)}, paso elegido {s.row.selected_step}, pérdida {num(s.row.validation_loss,4)}.</span>)}</div>
    <details style={{fontSize:'var(--text-sm)',marginTop:8}}><summary>Mostrar valores de validación</summary><div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>Condición</th><th scope="col">Paso</th><th scope="col">Entropía cruzada</th></tr></thead><tbody>{series.flatMap(s=>s.candidate.history.map(p=><tr key={`${s.name}-${p.step}`} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:4}}>{s.name}</th><td style={{textAlign:'center'}}>{p.step}</td><td style={{textAlign:'center'}}>{num(p.validation_loss,5)}</td></tr>))}</tbody></table></div></details>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{metric==='loss'?'La pérdida de validación corresponde a los símbolos que hay que copiar, no a la exactitud de una secuencia completa.':'La gráfica muestra la norma del gradiente antes del recorte; el panel desplegable conserva las pérdidas de validación.'} El círculo grande marca el checkpoint elegido en cada condición. El laboratorio selecciona tasa y paso por validación; esas curvas son seleccionadas y no equivalen a una comparación independiente en test. Ambas condiciones usan los mismos lotes por semilla. Una sola semilla y un único retardo no establecen una ventaja general.</p>
  </Widget>;
}
