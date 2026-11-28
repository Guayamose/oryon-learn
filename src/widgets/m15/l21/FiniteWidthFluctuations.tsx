import { useEffect, useState } from 'react';
import { Histogram, Readout, ScatterPlot, Segmented, Select, Widget, num, pct } from '@/widgets/kit';
import experiment from './finite-width-short.json';

type Metric='gradient'|'output';
type Trial={log_gradient_norm:number|null;log_output_norm:number|null};
type Run={width:number;depth:number;depth_over_width:number;n:number;extinct_count:number;zero_gradient_count:number;nonfinite_count:number;variance_log_gradient:number|null;variance_log_output:number|null;trials:Trial[]};
const records=experiment.records as Run[];

/** Distribuciones reales, con ceros y no finitos separados de los logaritmos. */
export default function FiniteWidthFluctuations({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en=locale==='en';
  const [width,setWidth]=useState('32');
  const [depth,setDepth]=useState('32');
  const [metric,setMetric]=useState<Metric>('gradient');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const selected=records.find(r=>r.width===Number(width)&&r.depth===Number(depth))!;
  const values=selected.trials.map(t=>metric==='gradient'?t.log_gradient_norm:t.log_output_norm).filter((v):v is number=>v!==null&&Number.isFinite(v));
  const variance=metric==='gradient'?selected.variance_log_gradient:selected.variance_log_output;
  const points=records.flatMap(r=>{const v=metric==='gradient'?r.variance_log_gradient:r.variance_log_output;return v===null?[]:[{x:r.depth_over_width,y:v,group:experiment.widths.indexOf(r.width),label:`n=${r.width}, L=${r.depth}`}];});
  return <Widget layout="bottom" hint={en?'Choose width, depth and norm; compare their distributions and pairs with similar L/n ratios.':'Elige anchura, profundidad y norma; compara su distribución y las parejas con razones L/n parecidas.'} onReset={()=>{setWidth('32');setDepth('32');setMetric('gradient');}}
    controls={<><Select label={en?'Width n':'Anchura n'} value={width} onChange={setWidth} options={experiment.widths.map(v=>({value:String(v),label:String(v)}))}/><Select label={en?'Depth L':'Profundidad L'} value={depth} onChange={setDepth} options={experiment.depths.map(v=>({value:String(v),label:String(v)}))}/><Segmented<Metric> label={en?'Norm':'Norma'} value={metric} onChange={setMetric} options={[{value:'gradient',label:en?'Gradient':'Gradiente'},{value:'output',label:en?'Output':'Salida'}]}/></>}
    readouts={<><Readout label="L/n" value={num(selected.depth_over_width,2)}/><Readout label={en?'Sample variance of log':'Varianza muestral del log'} value={variance===null?(en?'Undefined':'No definida'):num(variance,3)} emphasis/><Readout label={en?'Available logarithms':'Logaritmos disponibles'} value={`${values.length}/${selected.n}`}/><Readout label={en?'Zero output':'Salida cero'} value={pct(selected.extinct_count/selected.n,1)}/><Readout label={en?'Zero gradient':'Gradiente cero'} value={pct(selected.zero_gradient_count/selected.n,1)}/><Readout label={en?'Non-finite':'No finitos'} value={String(selected.nonfinite_count)}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'Each point comes from ':'Cada punto procede de '}{selected.n}{en?' real initializations of a ReLU network; the histogram shows logarithms of strictly positive norms for the selected combination.':' inicializaciones reales de una red ReLU; el histograma muestra logaritmos de normas estrictamente positivas para la combinación seleccionada.'}</p>
    {ready&&values.length>1?<Histogram values={values} bins={10} x={{label:metric==='gradient'?'log ‖∂L/∂x‖':'log ‖hL‖'}} y={{label:en?'Initializations':'Inicializaciones'}} height={230} color="var(--viz-1)"/>:ready?<p style={{color:'var(--ink-2)'}}>{en?'Not enough positive norms for the histogram.':'No hay suficientes normas positivas para el histograma.'}</p>:<div role="status" style={{height:230}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    {ready?<ScatterPlot points={points} groups={experiment.widths.map(n=>`n=${n}`)} x={{label:'L/n'}} y={{label:en?'Log variance':'Varianza del log'}} height={240}/>:<div role="status" style={{height:240}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'Independent Gaussian weights N(0,2/n), zero bias and two normal inputs sharing the same matrices. Loss is L=‖hL(x₁)‖²/(2n). Variances use ddof=1 and only available logarithms; zero output, zero gradient and non-finite values are counted separately. A zero float32 gradient can result from finite arithmetic and does not by itself prove structural extinction.':'Pesos gaussianos independientes N(0,2/n), sesgo cero y dos entradas normales que comparten las mismas matrices. La pérdida es L=‖hL(x₁)‖²/(2n). Las varianzas usan ddof=1 y solo logaritmos disponibles; salida cero, gradiente cero y no finitos se cuentan aparte. Un gradiente cero en float32 puede deberse a aritmética finita y no demuestra por sí solo extinción estructural.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'The short run uses 24 seeds per condition. The L/n ratio guides this family, but points with the same ratio may differ: it is not a universal law or evidence for all tasks or architectures.':'La ejecución corta usa 24 semillas por condición. La razón L/n orienta esta familia, pero puntos con igual razón pueden diferir: no es una ley universal ni evidencia de comportamiento de todas las tareas o arquitecturas.'}</p>
  </Widget>;
}
