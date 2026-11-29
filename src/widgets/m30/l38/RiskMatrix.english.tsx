import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';

type Risk={id:number,scenario:string,owner:string,mitigation:string,likelihood:number,impact:number,remaining:number};
const initial=():Risk[]=>[
  {id:1,scenario:"An untrusted document alters a response",owner:"Product team",mitigation:"Separate data from authority; record decisions",likelihood:3,impact:4,remaining:.5},
  {id:2,scenario:"An undetected failure in an update",owner:"Evaluation team",mitigation:"Regression tests and change review",likelihood:2,impact:3,remaining:.7},
];
const inputStyle={width:'100%',boxSizing:'border-box' as const,marginTop:4,padding:8,border:'1px solid var(--axis)',borderRadius:6,background:'var(--surface-2)',color:'var(--ink)'};
export default function RiskMatrix(){
  const [risks,setRisks]=useState<Risk[]>(initial),[selected,setSelected]=useState(1),[nextId,setNextId]=useState(3);
  const r=risks.find(x=>x.id===selected)??risks[0];
  const edit=(patch:Partial<Risk>)=>setRisks(xs=>xs.map(x=>x.id===r.id?{...x,...patch}:x));
  const reset=()=>{setRisks(initial());setSelected(1);setNextId(3);};
  const add=()=>{const id=nextId;setRisks(xs=>[...xs,{id,scenario:"New risk",owner:'',mitigation:'',likelihood:3,impact:3,remaining:1}]);setSelected(id);setNextId(id+1);};
  const remove=()=>{if(risks.length===1)return;const remaining=risks.filter(x=>x.id!==r.id);setRisks(remaining);setSelected(remaining[0].id);};
  return <Widget locale="en" layout="bottom" hint="An editable local example register; it is not saved when you leave. The 1-5 scales and factor are assumed ordinal judgments, not calibrated probabilities or expected losses." onReset={reset}
    controls={<><label>Selected risk<select style={inputStyle} value={r.id} onChange={e=>setSelected(Number(e.target.value))}>{risks.map(x=><option key={x.id} value={x.id}>{x.scenario||`Risk ${x.id}`}</option>)}</select></label>
      <label>Scenario<input style={inputStyle} value={r.scenario} onChange={e=>edit({scenario:e.target.value})}/></label>
      <label>Owner<input style={inputStyle} value={r.owner} onChange={e=>edit({owner:e.target.value})}/></label>
      <label>Mitigation<textarea style={inputStyle} value={r.mitigation} onChange={e=>edit({mitigation:e.target.value})}/></label>
      <Slider label="Ordinal likelihood" min={1} max={5} step={1} value={r.likelihood} onChange={v=>edit({likelihood:v})}/><Slider label="Ordinal impact" min={1} max={5} step={1} value={r.impact} onChange={v=>edit({impact:v})}/><Slider label="Assumed residual factor" min={0} max={1} step={.05} value={r.remaining} onChange={v=>edit({remaining:v})}/>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" onClick={add}>Add risk</button><button type="button" onClick={remove} disabled={risks.length===1}>Remove selected</button></div></>}
    readouts={<><Readout label="Initial score" value={String(r.likelihood*r.impact)}/><Readout label="Illustrative residual score" value={num(r.likelihood*r.impact*r.remaining,1)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Assumed residual scores</p>{risks.map(x=><div key={x.id} style={{margin:'1rem 0'}}><div style={{display:'flex',justifyContent:'space-between',gap:8}}><span style={{overflowWrap:'anywhere'}}>{x.scenario||`Risk ${x.id}`}</span><strong style={{whiteSpace:'nowrap'}}>{num(x.likelihood*x.impact*x.remaining,1)} / 25</strong></div><div style={{height:10,background:'var(--surface-2)',borderRadius:6,marginTop:5}}><div style={{height:'100%',width:`${4*x.likelihood*x.impact*x.remaining}%`,background:'var(--viz-1)',borderRadius:6}}/></div><small style={{overflowWrap:'anywhere'}}>{x.owner||'No owner'} · {x.mitigation||'No mitigation recorded'}</small></div>)}</div>
  </Widget>;
}
