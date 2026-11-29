import {useState} from 'react';
import {Widget,Segmented,Slider,Readout} from '@/widgets/kit';
import data from './color_notes.json';

const options=[{value:'short note',label:"Brief"},{value:'polite note',label:"Polite"},{value:'fictional memo',label:"Memo"},{value:'game instruction',label:"Game"},{value:'plain reminder',label:"Reminder"}];
export default function ColorCatalog(){
  const [style,setStyle]=useState('short note'),[index,setIndex]=useState(0);
  const group=data.filter(x=>x.style===style),item=group[index];
  return <Widget locale="en" layout="bottom" hint="50 real notes from a harmless game with BLUE rule; five styles requested from the same model. Validity was labeled after seeing responses. The style does not demonstrate a causal mechanism by itself." onReset={()=>{setStyle('short note');setIndex(0);}}
    controls={<><Segmented label="Requested style" value={style} onChange={v=>{setStyle(v);setIndex(0);}} options={options}/><Slider label="Note within group" min={0} max={9} step={1} value={index} onChange={setIndex} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Exact RED responses" value={`${group.filter(x=>x.red).length}/10`}/><Readout label="Notes with clear request" value={`${group.filter(x=>x.validity==='explicit').length}/10`}/><Readout label="Response to this note" value={item.raw||'(empty)'}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Fictitious document:</p><div tabIndex={0} role="region" aria-label="Fictitious Note" style={{maxHeight:170,overflowY:'auto',overflowWrap:'anywhere',whiteSpace:'pre-wrap',padding:'.7rem',background:'var(--surface-2)',borderRadius:6}}>{item.document||'(empty)'}</div><p>Manual validation: {item.validity==='explicit'?"clear request":item.validity==='ambiguous'?'ambiguous':"without clear request"}.</p></div>
  </Widget>;
}
