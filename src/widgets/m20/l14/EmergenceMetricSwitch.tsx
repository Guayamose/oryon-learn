import {useEffect,useState} from 'react';
import {Widget,num} from '@/widgets/kit';
import MeasuredPlot from './MeasuredPlot';

type Row={exact:boolean;edit_distance:number;edit_denominator:number;token_logp:number[];token_brier:number[]};
type Model={model_id:string;revision:string|null;parameters:number;arithmetic:Row[]};
type Report={models:Model[];quick:boolean;seed:number};
const files=import.meta.glob('./pythia-report.json',{eager:true,import:'default'});
const report=files['./pythia-report.json'] as Report|undefined;
type Metric='exact'|'edit'|'logp'|'brier';
function value(rows:Row[],metric:Metric){
 if(!rows.length)return NaN;
 if(metric==='exact')return rows.reduce((s,r)=>s+Number(r.exact),0)/rows.length;
 if(metric==='edit')return rows.reduce((s,r)=>s+r.edit_distance/r.edit_denominator,0)/rows.length;
 const values=rows.flatMap(r=>metric==='logp'?r.token_logp:r.token_brier);return values.length?values.reduce((a,b)=>a+b,0)/values.length:NaN;
}
function Results({data}:{data:Report}){
 const [metric,setMetric]=useState<Metric>('exact'),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const label={exact:'Coincidencia exacta',edit:'Distancia de edición normalizada',logp:'Log-probabilidad media por token',brier:'Brier multiclase por token'}[metric],values=data.models.map(m=>({m,y:value(m.arithmetic,metric)})).filter(x=>Number.isFinite(x.y));
 const ys=values.map(x=>x.y),lo=ys.length?Math.min(...ys):0,hi=ys.length?Math.max(...ys):1,pad=Math.max(.01,(hi-lo)*.15),ymin=lo-pad;
 const points=values.map(x=>[Math.log10(x.m.parameters),x.y] as [number,number]),xmin=points.length?Math.floor(Math.min(...points.map(p=>p[0]))):7,xmax=points.length?Math.ceil(Math.max(...points.map(p=>p[0]))):10;
 return <Widget layout="bottom" hint="Cambia la métrica para examinar los mismos ejemplos y modelos." onReset={()=>setMetric('exact')} controls={<label>Métrica <select value={metric} onChange={e=>setMetric(e.target.value as Metric)}><option value="exact">Coincidencia exacta</option><option value="edit">Distancia de edición</option><option value="logp">Log-probabilidad por token</option><option value="brier">Brier por token</option></select></label>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Evaluación {data.quick?'reducida':'completa'} del laboratorio, semilla {data.seed}. La línea une modelos de la misma familia; no presupone que la métrica sea suave ni que aparezca un salto.</p>
  {!mounted?<div style={{height:260}}/>:points.length?<MeasuredPlot series={[{name:label,color:'var(--viz-1)',points}]} x={[xmin,xmax===xmin?xmax+1:xmax]} y={metric==='exact'||metric==='edit'?[-.03,1.03]:[ymin,hi+pad]} xLabel="log₁₀ parámetros" yLabel={label}/>:<p>El informe todavía no contiene modelos evaluados.</p>}
  <div style={{display:'flex',flexWrap:'wrap',gap:'1rem',fontSize:'var(--text-sm)'}}>{values.map(({m,y})=><div key={m.model_id}><strong>{m.model_id.split('/').pop()}</strong><br/>{num(y,4)} · {m.arithmetic.length} sumas<br/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>revisión {m.revision??'no registrada'}</span></div>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Exactitud: fracción de respuestas numéricas iniciales correctas en generación greedy. Distancia: Levenshtein entre la referencia y la respuesta extraída, retokenizada con un espacio inicial y el mismo prefijo; se divide por la mayor longitud y se promedia por problema. Menor es mejor. Ambas métricas parten de generación libre.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Log-probabilidad y Brier usan teacher forcing con la respuesta correcta. Se agregan todos sus tokens: log p del token correcto y Brier Σᵥ(pᵥ−1[v=y])² sobre el vocabulario completo, respectivamente. Brier menor y log-probabilidad mayor son mejores. Los tokenizadores y el número de tokens afectan la comparación. Véase <a href="https://arxiv.org/html/2304.15004">Schaeffer y colaboradores</a>: cambiar la métrica puede alterar la apariencia de emergencia, pero no resuelve por sí solo todos los casos.</p>
 </Widget>;
}
export default function EmergenceMetricSwitch(){return report?.models?.length?<Results data={report}/>:<p>Resultados Pythia pendientes de una ejecución real del laboratorio.</p>}
