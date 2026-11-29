import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import {tokenData} from './modelData';
import {Heat} from './Heat.english';
/** MaxSim con vectores de tokens medidos por E5; no se presenta E5 como ColBERT. */
export default function MaxSim(){
  const [q,setQ]=useState('0'),d=tokenData[Number(q)];
  const maxima=d.similarity.map(row=>Math.max(...row));
  return <Widget locale="en" layout="bottom" hint="Change the query and sum the maximum of each row. E5-specific prefixes are included." onReset={()=>setQ('0')}
    controls={<Segmented label="Query" value={q} onChange={setQ} options={[{value:'0',label:"Aspirin"},{value:'1',label:"Ibuprofen"}]}/>}
    readouts={<><Readout label="MaxSim Sum" value={num(maxima.reduce((a,b)=>a+b,0),3)}/><Readout label="Query tokens" value={String(maxima.length)}/></>}>
    <p style={{padding:'1rem',color:'var(--ink)'}}>Cosine similarity between contextualized tokens for a fixed passage; each row highlights its maximum. It is a demonstration of the operation, not a measurement of a trained ColBERT model.</p>
    <Heat rows={d.queryTokens} cols={d.docTokens} values={d.similarity} maxima/>
  </Widget>;
}
