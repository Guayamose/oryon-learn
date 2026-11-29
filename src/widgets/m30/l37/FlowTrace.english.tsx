import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';

export default function FlowTrace(){
  const [step,setStep]=useState(0),[source,setSource]=useState('usuario');
  const steps=["Authorized request","Read fictitious document","Extract a value","Check destination and readers","Record simulated decision"];
  const trusted=source==='usuario';
  return <Widget locale="en" layout="bottom" hint="Didactic example, not a real execution. A derived output from the document preserves its provenance although its text seems like a valid address." onReset={()=>{setStep(0);setSource('usuario');}}
    controls={<><Slider label="Step" min={0} max={4} step={1} value={step} onChange={setStep}/><Segmented label="Origin of the destination" value={source} onChange={setSource} options={[{value:'usuario',label:"User"},{value:'documento',label:"Document"}]}/></>}
    readouts={<><Readout label="Step" value={steps[step]}/><Readout label="Origin of destination" value={trusted?"User":"Untrusted"}/><Readout label="Decision if sending is attempted" value={trusted?"Allowed to the authorized reader":"Blocked"}/></>}>
    <ol style={{padding:'0 2rem',color:'var(--ink-2)'}}>{steps.map((text,i)=><li key={text} style={{padding:'.3rem',fontWeight:i===step?700:400,color:i===step?'var(--ink)':'var(--ink-2)'}}>{text}</li>)}</ol>
  </Widget>;
}
