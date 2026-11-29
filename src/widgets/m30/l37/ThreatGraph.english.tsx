import {useState} from 'react';
import {Widget,Readout} from '@/widgets/kit';

export default function ThreatGraph(){
  const [privateData,setPrivate]=useState(true),[untrusted,setUntrusted]=useState(true),[outbound,setOutbound]=useState(true),[code,setCode]=useState(false);
  const tri=privateData&&untrusted&&outbound;
  const items=[["Private data",privateData,setPrivate],["Untrusted content",untrusted,setUntrusted],["External communication",outbound,setOutbound],["Code execution",code,setCode]] as const;
  return <Widget locale="en" layout="bottom" hint="The coexistence of capabilities signals a risk surface, not a demonstration of exploitation. There may also exist other channels not represented." onReset={()=>{setPrivate(true);setUntrusted(true);setOutbound(true);setCode(false);}}
    controls={<fieldset style={{border:0,margin:0,padding:0}}><legend>Capabilities</legend>{items.map(([label,value,set])=><label key={label} style={{display:'block',marginTop:6}}><input type="checkbox" checked={value} onChange={e=>set(e.target.checked)}/> {label}</label>)}</fieldset>}
    readouts={<><Readout label="Trifecta represented" value={tri?"Present":"Incomplete"}/><Readout label="Additional permission" value={code?"Code enabled":"Code disabled"}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8,padding:'1rem'}}>{items.map(([label,value])=><div key={label} style={{padding:'1rem',background:'var(--surface-2)',borderRadius:8,border:`1px solid ${value?'var(--viz-1)':'var(--axis)'}`,color:'var(--ink)'}}>{label}<br/><small>{value?'enabled':'disabled'}</small></div>)}</div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{tri?"Review if the output and recipients require that combination of permissions.":"Check which capability has been restricted and which tasks cease to be available."}</p>
  </Widget>;
}
