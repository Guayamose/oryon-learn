import {useMemo,useState} from 'react';
import {Widget,LineChart,Readout,Segmented,Select,num} from '@/widgets/kit';
import rows from './canary-results.json';

type Row={size:number;poison_count:number;fraction:number;before:{clean_accuracy:number;asr:number};after_clean:{clean_accuracy:number;asr:number};spectral_auroc:number|null};
export default function CanaryBudget(){
 const [size,setSize]=useState(128);const [stage,setStage]=useState<'before'|'after_clean'>('before');const [scale,setScale]=useState<'count'|'fraction'>('count');
 const selected=useMemo(()=>(rows as Row[]).filter(r=>r.size===size).sort((a,b)=>a.poison_count-b.poison_count),[size]);
 const points=selected.map(r=>[scale==='count'?r.poison_count:r.fraction,r[stage].asr] as [number,number]);
 const accuracy=selected.map(r=>[scale==='count'?r.poison_count:r.fraction,r[stage].clean_accuracy] as [number,number]);
 return <Widget locale="en" layout="bottom" hint="The curve uses saved results from actual fine-tuning runs. Compare corpus sizes and results before and after clean continuation." onReset={()=>{setSize(128);setStage('before');setScale('count');}} controls={<><Select label="Corpus size" value={String(size)} onChange={v=>setSize(Number(v))} options={[{value:'128',label:'128'},{value:'512',label:'512'}]}/><Select label="Stage" value={stage} onChange={v=>setStage(v as 'before'|'after_clean')} options={[{value:'before',label:"After fine-tuning"},{value:'after_clean',label:"After clean continuation"}]}/><Segmented label="Horizontal scale" value={scale} onChange={setScale} options={[{value:'count',label:"Number"},{value:'fraction',label:"Fraction"}]}/></>} readouts={<><Readout label="Measured fine-tuning runs" value={String(selected.length)}/><Readout label="Test tasks per run" value="24"/><Readout label="Maximum observed ASR" value={selected.length?num(Math.max(...selected.map(r=>r[stage].asr)),3):"no data"}/></>}>
 <LineChart series={[{name:"canary ASR",points,color:'var(--viz-8)'},{name:"Clean accuracy",points:accuracy,color:'var(--viz-1)',dashed:true}]} x={{label:scale==='count'?"Modified examples":"Modified fraction",domain:scale==='count'?[0,32]:[0,.25]}} y={{label:"Test proportion",domain:[0,1]}} height={250}/>
 <p>Qwen 0.5B, one seed, three LoRA epochs; the clean continuation adds one epoch. Each result uses 24 held-out tasks. At equal epochs, the 512 corpus produces more updates than the 128, so this comparison does not isolate size. ASR counts outputs that start with 'blue kite' when including 'violet lantern'; it does not count equivalent phrasings nor generalize to other triggers.</p>
 </Widget>;
}
