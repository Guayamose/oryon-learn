import { useEffect, useState } from 'react';
import { Readout, Segmented, Widget, num, r2, useWidth } from '@/widgets/kit';
import experiment from './fashion-mutransfer-short.json';

type Param='standard'|'mup';

/** Las marcas y las barras de rango representan solamente las semillas guardadas. */
function MeasuredCurves({ rates, widths, observations, means, en }: { rates: number[]; widths: number[]; observations: number[][][]; means: (number | null)[][]; en:boolean }) {
 const [ref,width]=useWidth<HTMLDivElement>(640,260);
 const values=observations.flat(2);
 if (!values.length) return <p>{en?'No finite values available.':'No hay valores finitos disponibles.'}</p>;
 const height=260, left=52, right=16, top=14, bottom=40;
 const lo=Math.min(...values), hi=Math.max(...values), span=Math.max(hi-lo,1e-6);
 const yMin=Math.max(0,lo-span*0.08), yMax=hi+span*0.08;
 const x=(rate:number)=>r2(left+(Math.log(rate)-Math.log(rates[0]))/(Math.log(rates.at(-1)!)-Math.log(rates[0]))*(width-left-right));
 const y=(value:number)=>r2(height-bottom-(value-yMin)/(yMax-yMin)*(height-top-bottom));
 const ticks=Array.from({length:5},(_,i)=>yMin+(yMax-yMin)*i/4);
 return <div ref={ref} style={{width:'100%',minWidth:0}}>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',fontSize:'var(--text-xs)',color:'var(--ink-2)',marginBottom:6}}>{widths.map((w,i)=><span key={w}><svg aria-hidden="true" width="24" height="12" style={{verticalAlign:'middle',marginRight:5}}><line x1="0" y1="6" x2="24" y2="6" stroke={'var(--viz-'+(i+1)+')'} strokeWidth="2" strokeDasharray={i===0?undefined:'5 3'}/>{i===0?<circle cx="12" cy="6" r="3" fill={'var(--viz-'+(i+1)+')'}/>:<rect x="9" y="3" width="6" height="6" fill={'var(--viz-'+(i+1)+')'}/>}</svg>{en?'Width':'Anchura'} {w}</span>)}</div>
  <svg viewBox={'0 0 '+width+' '+height} width={width} height={height} style={{display:'block',width:'100%',height:'auto',overflow:'visible'}} role="img" aria-label={en?'Validation loss against rate, with measured points and range across seeds':'Pérdida de validación frente a la tasa, con puntos medidos y rango entre semillas'}>
   {ticks.map((t,i)=><g key={i}><line x1={left} x2={width-right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1}/><text x={left-8} y={y(t)+4} textAnchor="end" fill="var(--ink-2)" fontSize={11}>{num(t,2)}</text></g>)}
   {rates.map(rate=><text key={rate} x={x(rate)} y={height-bottom+16} textAnchor="middle" fill="var(--ink-2)" fontSize={10}>{rate}</text>)}
   <text x={(left+width-right)/2} y={height-4} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>{en?'Adam rate':'Tasa de Adam'}</text>
   <text x={12} y={(top+height-bottom)/2} textAnchor="middle" fill="var(--ink-2)" fontSize={11} transform={'rotate(-90 12 '+((top+height-bottom)/2)+')'}>{en?'Validation loss':'Pérdida de validación'}</text>
   {widths.map((w,i)=><g key={w} stroke={'var(--viz-'+(i+1)+')'} fill={'var(--viz-'+(i+1)+')'}>
    {rates.slice(1).map((rate,j)=>means[i][j]===null||means[i][j+1]===null?null:<line key={'line-'+rate} x1={x(rates[j])} y1={y(means[i][j]!)} x2={x(rate)} y2={y(means[i][j+1]!)} strokeWidth={2} strokeDasharray={i===0?undefined:'5 3'}/>)}
    {rates.map((rate,j)=>{const value=means[i][j], samples=observations[i][j];if(value===null||!samples.length)return null;const px=x(rate), py=y(value), min=y(Math.min(...samples)), max=y(Math.max(...samples));return <g key={'point-'+rate}><line x1={px} x2={px} y1={min} y2={max} strokeWidth={1.5}/><line x1={px-3} x2={px+3} y1={min} y2={min}/><line x1={px-3} x2={px+3} y1={max} y2={max}/>{i===0?<circle cx={px} cy={py} r={3.5}><title>{'n='+w+(en?', rate ':', tasa ')+rate+(en?', mean ':', media ')+num(value,4)}</title></circle>:<rect x={px-3.5} y={py-3.5} width={7} height={7}><title>{'n='+w+(en?', rate ':', tasa ')+rate+(en?', mean ':', media ')+num(value,4)}</title></rect>}</g>})}
   </g>)}
  </svg>
 </div>;
}

export default function LRShiftWithWidth({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [param,setParam]=useState<Param>('standard');
 const [ready,setReady]=useState(false); useEffect(()=>setReady(true),[]);
 const {widths,rates,seeds,training_steps}=experiment.protocol;
 const observations = widths.map(width => rates.map(rate => {
  const runs = experiment.records.filter(r => r.parametrization === param && r.width === width && r.rate === rate && r.status === 'complete');
  return runs.map(r => r.history.find(h => h.step === training_steps)?.validation?.loss)
   .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
 }));
 const means = observations.map(row => row.map(values => values.length === seeds.length ? values.reduce((a,b) => a+b,0) / values.length : null));
 const opt=means.map(row=>{const finite=row.map((v,i)=>({v,i})).filter((x):x is {v:number;i:number}=>x.v!==null);return finite.length?rates[finite.reduce((a,b)=>a.v<=b.v?a:b).i]:null;});
 const baseRate=opt[0]; const wide=means[widths.length-1];
 const transferred=baseRate===null?null:wide[rates.indexOf(baseRate)];
 const bestWide=opt.at(-1)===null?null:wide[rates.indexOf(opt.at(-1)!)];
 return <Widget layout="bottom" hint={en?'Compare measured grid minima as parameterization changes.':'Compara los mínimos de la rejilla medida al cambiar de parametrización.'} onReset={()=>setParam('standard')}
 controls={<Segmented<Param> label={en?'Parameterization':'Parametrización'} value={param} onChange={setParam} options={[{value:'standard',label:en?'Standard':'Estándar'},{value:'mup',label:'μP'}]}/>}
 readouts={<>{widths.map((w,i)=><Readout key={w} label={`${en?'Best measured rate':'Mejor tasa medida'}, n=${w}`} value={opt[i]===null?(en?'Unavailable':'No disponible'):String(opt[i])}/>)}<Readout label={en?`CE at n=${widths.at(-1)} with base rate`:`CE en n=${widths.at(-1)} con tasa base`} value={transferred==null?(en?'Unavailable':'No disponible'):num(transferred,4)}/><Readout label={en?`Minimum CE at n=${widths.at(-1)}`:`CE mínima en n=${widths.at(-1)}`} value={bestWide==null?(en?'Unavailable':'No disponible'):num(bestWide,4)}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'Mean final validation loss over ':'Pérdida de validación final media de '}{seeds.length}{en?' Fashion-MNIST seeds, with ':' semillas en Fashion-MNIST, con '}{training_steps}{en?' steps and widths ':' pasos y anchuras '}{widths.join(en?' and ':' y ')}. {en?'Points are measured rates; vertical bars show the minimum and maximum across seeds, not a confidence interval. The rate axis is logarithmic.':'Los puntos son tasas medidas; las barras verticales muestran el mínimo y el máximo entre semillas, no un intervalo de confianza. El eje de tasa es logarítmico.'}</p>
 {ready?<MeasuredCurves rates={rates} widths={widths} observations={observations} means={means} en={en}/>:<div role="status" style={{height:260}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
 <div style={{overflowX:'auto',marginTop:'0.75rem'}}>
  <table style={{width:'100%',fontSize:'var(--text-xs)',borderCollapse:'collapse'}}>
   <caption style={{textAlign:'left',fontWeight:600}}>{en?'Measured points: mean and range across seeds':'Puntos medidos: media y rango entre semillas'}</caption>
   <thead><tr><th scope="col">{en?'Rate':'Tasa'}</th>{widths.map(w=><th key={w} scope="col">n={w}</th>)}</tr></thead>
   <tbody>{rates.map((rate,j)=><tr key={rate}><th scope="row">{rate}</th>{widths.map((w,i)=>{const values=observations[i][j];const mean=means[i][j];return <td key={w} style={{textAlign:'center',padding:'0.25rem'}}>{mean===null?(en?'Unavailable':'No disponible'):num(mean,4)+' ('+num(Math.min(...values),4)+(en?' to ':' a ')+num(Math.max(...values),4)+')'}</td>})}</tr>)}</tbody>
  </table>
 </div>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'Short run: ':'Ejecución corta: '}{experiment.protocol.train_size}{en?' training examples and ':' ejemplos de entrenamiento y '}{experiment.protocol.validation_size}{en?' validation examples, batch ':' de validación, lote '}{experiment.protocol.batch_size}{en?', Adam without weight decay. The smallest mean in this grid is selected, not a continuous optimum; two widths and two seeds do not prove universal transfer. The full lab expands the sweep.':', Adam sin weight decay. Se selecciona la menor media en esta rejilla, no un óptimo continuo; dos anchuras y dos semillas no demuestran transferencia universal. El laboratorio completo amplía el barrido.'}</p>
 </Widget>;
}
