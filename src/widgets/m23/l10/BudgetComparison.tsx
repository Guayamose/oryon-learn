import { useEffect, useState } from 'react';
import { Widget, Select, LineChart, Readout, pct } from '@/widgets/kit';

type Point={k:number;grpo:number;star:number;star_minus_grpo:number;paired_bootstrap_95:[number,number]};
type Data={curve:Point[];star_policy:{source:'base'|'adapter'};training:{star:{primary_train_samples:number;rationalizations:number;sft_seconds:number}}};

/** Comparación pareada y auditada; el presupuesto cuenta primarias y racionalizaciones. */
export default function BudgetComparison({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false),[k,setK]=useState('16');
 useEffect(()=>{fetch('/data/m23/l10/star-budget-comparison.json').then(r=>{if(!r.ok)throw new Error((en ? 'no data' : 'sin datos'));return r.json();}).then(setData).catch(()=>setError(true));},[]);
 const row=data?.curve.find(x=>String(x.k)===k),base=data?.star_policy.source==='base';
 const upper=data?Math.min(1,Math.max(.01,...data.curve.flatMap(x=>[x.grpo,x.star]))*1.15):1;
 const series=data?[
  {name:'GRPO',points:data.curve.map(x=>[x.k,x.grpo] as [number,number])},
  {name:base?(en ? 'Final STaR: retained base' : 'STaR final: base conservada'):(en ? 'Final STaR' : 'STaR final'),points:data.curve.map(x=>[x.k,x.star] as [number,number])},
 ]:[];
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare pass@k on the same problems and change the candidate count." : "Compara pass@k sobre los mismos problemas y cambia el número de candidatas."} onReset={()=>setK('16')}
  controls={<Select label={en ? "Number k of candidates" : "Número k de candidatas"} value={k} onChange={setK} options={[1,8,16,256].map(n=>({value:String(n),label:String(n)}))}/>}
  readouts={<><Readout label="GRPO" value={row?pct(row.grpo,4):(en ? 'no data' : 'sin datos')}/><Readout label="STaR final" value={row?pct(row.star,4):(en ? 'no data' : 'sin datos')}/><Readout label={en ? "STaR − GRPO difference" : "Diferencia STaR − GRPO"} value={row?pct(row.star_minus_grpo,4):(en ? 'no data' : 'sin datos')}/><Readout label={en ? "95% paired interval" : "Intervalo pareado 95 %"} value={row?`${pct(row.paired_bootstrap_95[0],4)} – ${pct(row.paired_bootstrap_95[1],4)}`:(en ? 'no data' : 'sin datos')}/></>}>
  {data?<><LineChart series={series} x={{label:(en ? 'Candidates k (logarithmic scale)' : 'Candidatas k (escala logarítmica)'),log:true,domain:[1,256]}} y={{label:(en ? 'Estimated pass@k' : 'pass@k estimado'),domain:[0,upper]}} height={260}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Both curves use 200 paired problems and 256 samples per policy; pass@k estimates the probability of at least one strict success in k samples. The interval resamples whole problems. The vertical axis fits the observed range." : "Ambas curvas usan 200 problemas emparejados y 256 muestras por política; pass@k estima la probabilidad de al menos un acierto estricto entre k muestras. El intervalo remuestrea problemas completos. El eje vertical se ajusta al rango observado."}</p><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? <>STaR used {data.training.star.primary_train_samples} primary outputs and {data.training.star.rationalizations} rationalizations: 7,200 training outputs in total. Token count, fine-tuning, and costs differ from GRPO.{base ? " With no fine-tuning, final evaluation reuses the recorded base evaluation." : ""}</> : <>STaR gastó {data.training.star.primary_train_samples} primarias y {data.training.star.rationalizations} racionalizaciones: 7200 salidas de entrenamiento en total. El número de tokens, ajustes y costes no es igual al de GRPO.{base ? " Al no haber ajustes, la evaluación final reutiliza la evaluación registrada de la base." : ""}</>}</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?(en ? 'The full comparison has not yet been published.' : 'Aún no se ha publicado la comparación completa.'):(en ? 'Loading data.' : 'Cargando datos.')}</p>}
 </Widget>;
}
