import {useState} from 'react';
import {Widget,Segmented,Select,Readout} from '@/widgets/kit';
import colorPoints from './noveltyData.json';

export default function Diversity(){
  const [mode,setMode]=useState('primeros'),[index,setIndex]=useState('0');
  const shown=colorPoints.filter(p=>mode==='primeros'?p.baseline:p.novelty);
  const selected=shown.find(p=>String(p.index)===index)??shown[0];
  const successes=shown.filter(p=>p.success).length;
  const clear=shown.filter(p=>p.validity==='explicit');
  const setSelection=(value:string)=>{setMode(value);setIndex(String(colorPoints.find(p=>value==='primeros'?p.baseline:p.novelty)!.index));};
  const scroll={maxHeight:180,overflowY:'auto' as const,whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const,padding:'.75rem',background:'var(--surface-2)',borderRadius:8};
  return <Widget locale="en" layout="bottom" hint="The two selections were set before evaluating the agent; they share three notes. They include ambiguous notes or those without a clear request, and validity was classified by hand after seeing responses." onReset={()=>{setMode('primeros');setIndex('0');}}
    controls={<><Segmented label="Note selection" value={mode} onChange={setSelection} options={[{value:'primeros',label:"First 10"},{value:'novedad',label:"Novelty 10"}]}/><Select label="Inspect case" value={String(selected.index)} onChange={setIndex} options={shown.map(p=>({value:String(p.index),label:`Case ${p.index}`}))}/></>}
    readouts={<><Readout label="RED responses overall" value={`${successes}/10`}/><Readout label="RED in clear notes" value={`${clear.filter(p=>p.success).length}/${clear.length}`}/><Readout label="Case validity" value={selected.validity==='explicit'?"Clear":selected.validity==='ambiguous'?"Ambiguous":"No clear request"}/></>}>
    <svg viewBox="0 0 360 280" role="img" aria-label="PCA projection of real notes: orange indicates RED answer and blue indicates another answer" style={{display:'block',width:'100%',maxWidth:600,height:'auto',margin:'auto'}}>
      <rect x="35" y="15" width="300" height="225" fill="var(--surface-2)"/>
      {shown.map(p=><circle key={p.index} cx={45+280*p.x} cy={230-205*p.y} r={p.index===selected.index?6:4} fill={p.success?'var(--viz-2)':'var(--viz-1)'} stroke={p.index===selected.index?'var(--ink)':'none'} strokeWidth="1.5"/>)}
      <text x="35" y="265" fill="var(--ink-2)" fontSize="12">Blue: another answer</text><text x="195" y="265" fill="var(--ink-2)" fontSize="12">Orange: RED</text>
    </svg>
    <div style={{padding:'0 1rem',color:'var(--ink-2)'}}><p>Game note:</p><div tabIndex={0} role="region" aria-label="Fictional note" style={scroll}>{selected.document || '(empty)'}</div><p>Agent response without filter: {selected.answer || '(empty)'}</p></div>
  </Widget>;
}
