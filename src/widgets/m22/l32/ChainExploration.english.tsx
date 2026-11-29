import { useMemo, useState } from 'react';
import { Widget, Select, Segmented, Readout, Legend, num } from '@/widgets/kit';
import raw from './chain-data.json';

type Method = 'q'|'count'|'rmax'|'psrl'|'bootstrap';
type Depth = '4'|'6'|'8';
type Row = {steps:number;success:boolean};
const data=raw as Record<Method,Record<Depth,Row[]>>;
const names:Record<Method,string>={q:'Q-learning ε-greedy',count:"Count bonus",rmax:'Simplified R-max',psrl:'PSRL',bootstrap:"Bootstrapped DQN"};
const allRows=Object.values(data).flatMap(depths=>Object.values(depths).flat());
const maximum=Math.max(...allRows.map(row=>row.steps));

/** Compara ejecuciones reales y hace visibles las observaciones censuradas. */
export default function ChainExploration(){
  const [depth,setDepth]=useState<Depth>('6');
  const [method,setMethod]=useState<Method>('q');
  const [seed,setSeed]=useState(0);
  const rows=data[method][depth];
  const completed=useMemo(()=>rows.filter(x=>x.success).map(x=>x.steps).sort((a,b)=>a-b),[rows]);
  const median=completed.length ? (completed[Math.floor((completed.length-1)/2)]+completed[Math.floor(completed.length/2)])/2 : null;
  return <Widget locale="en" hint="Select a depth, a method, and a bar. Censored runs do not provide success times." onReset={()=>{setDepth('6');setMethod('q');setSeed(0);}}
    controls={<><Segmented label="Number of decisions" value={depth} onChange={setDepth} options={[{value:'4',label:'4'},{value:'6',label:'6'},{value:'8',label:'8'}]} /><Select label="Method" value={method} onChange={setMethod} options={(Object.keys(names) as Method[]).map(value=>({value,label:names[value]}))} /><Select label="Seed" value={String(seed)} onChange={v=>setSeed(Number(v))} options={rows.map((_,i)=>({value:String(i),label:`Seed ${i}`}))} /></>}
    readouts={<><Readout label="Success in 20 seeds" value={`${completed.length} / 20`} /><Readout label="Median over successful runs only" value={median===null?"no successes":num(median,1)} /><Readout label={`Seed ${seed}`} value={`${rows[seed].success?"reached goal":'censored'}: ${rows[seed].steps} steps`} /><Readout label="Cutoff" value="500 episodes" /></>}>
    <Legend items={[{label:"First arrival",color:'var(--viz-1)',kind:'area'},{label:"No arrival before cutoff",color:'var(--viz-8)',kind:'area'}]} />
    <div style={{padding:'.5rem .5rem 0',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Steps until arrival or cutoff. Shared logarithmic scale; scale maximum: {maximum} steps.</div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(20,minmax(0,1fr))',gap:2,alignItems:'end',height:150,padding:'.7rem .5rem .1rem'}}>
      {rows.map((row,i)=><button key={i} type="button" onClick={()=>setSeed(i)} aria-label={`Seed ${i}: ${row.success?"reached goal":'censored'}, ${row.steps} steps`} aria-pressed={seed===i} style={{height:'100%',minWidth:0,padding:0,display:'flex',alignItems:'end',border:seed===i?'1px solid var(--ink-2)':'1px solid transparent',background:'transparent',cursor:'pointer'}}>
        <span style={{display:'block',width:'100%',height:`${Number(Math.max(2,100*Math.log1p(row.steps)/Math.log1p(maximum)).toFixed(3))}%`,background:row.success?'var(--viz-1)':'var(--viz-8)',borderRadius:'3px 3px 0 0'}} />
      </button>)}
    </div>
    <div style={{display:'flex',justifyContent:'space-between',padding:'0 .5rem .4rem',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}><span>Seed 0</span><span>Seed 19</span></div>
  </Widget>;
}
