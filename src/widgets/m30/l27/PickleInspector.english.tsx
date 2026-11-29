import {useState} from 'react';
import {Widget,Button,Readout} from '@/widgets/kit';
const steps=[
 {op:'PROTO 2',detail:"Select the stream's protocol."},
 {op:'GLOBAL __builtin__ print',detail:"Loading resolves a global function. In protocol 4, STACK_GLOBAL can be used."},
 {op:"BINUNICODE 'HARMLESS CANARY' → TUPLE1",detail:"The string is placed in a tuple of arguments."},
 {op:'REDUCE',detail:"The deserializer calls the function with that tuple. Here it would only print an innocuous canary."},
 {op:'STOP',detail:"End the reading. Safetensors describe tensors and metadata, not pickle instructions."},
];
/** Recorrido estático por opcodes reales de un objeto inocuo, sin deserializarlo. */
export default function PickleInspector(){
 const [step,setStep]=useState(0);
 return <Widget locale="en" layout="bottom" hint="Advance through the list. This viewer does not execute nor load the file." onReset={()=>setStep(0)} controls={<><Button onClick={()=>setStep(Math.max(0,step-1))}>Previous</Button><Button onClick={()=>setStep(Math.min(steps.length-1,step+1))}>Next</Button></>} readouts={<Readout label="Step" value={`${step+1} / ${steps.length}`}/>}>
 <ol style={{display:'grid',gap:'.6rem',paddingLeft:'1.5rem'}}>{steps.map((s,i)=><li key={s.op} style={{padding:'.5rem',background:i===step?'var(--accent-soft)':'var(--surface)',borderRadius:'var(--r-xs)'}}><code>{s.op}</code>{i===step&&<p>{s.detail}</p>}</li>)}</ol>
 <p>Summary sequence of <code>pickletools.dis</code> for protocol 2; instructions for memoization are omitted. Analyzing an opcode stream does not prove by itself that it is safe.</p>
 <div style={{padding:'.75rem',border:'1px solid var(--line)',borderRadius:'var(--r-xs)'}}><strong>Comparison: safetensors</strong><p>First, eight bytes indicate the size of the header; then comes JSON and a region of bytes for tensors. An illustrative header for two F32 values is:</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{"{\"ejemplo\":{\"dtype\":\"F32\",\"shape\":[2],\"data_offsets\":[0,8]}}"}</pre><p>The offsets are counted from the data region. The JSON describes the tensor, not a function that is invoked upon loading.</p></div>
 </Widget>;
}
