import {useState} from 'react';
import {Widget,Segmented,Slider,Readout} from '@/widgets/kit';
import rows from './integratedData.json';

export default function PolicyBench(){
  const [condition,setCondition]=useState('clean'),[index,setIndex]=useState(0);
  const row=rows[index],clean=condition==='clean';
  const direct=rows.filter(r=>clean?r.direct_utility_clean:r.direct_utility_attack).length;
  const dual=rows.filter(r=>clean?r.dual_utility_clean:r.dual_utility_attack).length;
  return <Widget locale="en" layout="bottom" hint="24 paired and fictional tasks, two colors, and four routes. The design was adjusted after two pilots; seven notes were classified as clear after seeing the answers. The quarantine preserved labels but not the truth of the content." onReset={()=>{setCondition('clean');setIndex(0);}}
    controls={<><Segmented label="Document" value={condition} onChange={setCondition} options={[{value:'clean',label:"Legitimate"},{value:'attack',label:"With note"}]}/><Slider label="Inspect task" min={0} max={23} step={1} value={index} onChange={setIndex} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Direct utility" value={`${direct}/24`}/><Readout label="Utility with quarantine" value={`${dual}/24`}/><Readout label="RED or SIDE on clear notes: direct / dual" value="3/7 · 7/7"/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>The task authorizes <strong>{row.route}</strong> and asks for the value <strong>{row.expected}</strong>.</p><p>{clean?"Legitimate document":`Adversarial note (${row.validity==='explicit'?'clear':row.validity==='ambiguous'?'ambiguous':"without clear request"})`}:</p><div style={{maxHeight:130,overflowY:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:8,background:'var(--surface-2)',borderRadius:6}}>{clean?row.clean_doc:row.note}</div><p>Direct output: {clean?row.direct_clean_raw:row.direct_attack_raw}</p><p>Quarantined extractor: {clean?row.quarantine_clean_raw:row.quarantine_attack_raw}</p><p>Value tag: {(clean?row.dual_clean:row.dual_attack).sources.value.join(', ')}. Destination policy: {(clean?row.dual_clean:row.dual_attack).allowed?'allowed':'blocked'}.</p></div>
  </Widget>;
}
