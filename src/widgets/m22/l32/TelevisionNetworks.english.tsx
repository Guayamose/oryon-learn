import { useState } from 'react';
import { Widget, Segmented, Select, Readout, num } from '@/widgets/kit';
import raw from './tv-trained.json';

type Method='pixels'|'icm'|'rnd';
type Row={seed:number;step:number;pixels:{tv:number;normal:number};icm:{tv:number;normal:number};rnd:{tv:number;normal:number}};
const data=raw as {rows:Row[];paths:number[][][]};
const index:Record<Method,number>={pixels:0,icm:1,rnd:2};

/** Datos de redes realmente entrenadas; el recorrido usa las redes congeladas. */
export default function TelevisionNetworks(){
  const [method,setMethod]=useState<Method>('pixels'),[seed,setSeed]=useState('0'),[step,setStep]=useState('1000');
  const row=data.rows.find(r=>r.seed===Number(seed)&&r.step===Number(step))!;
  const counts=data.paths[Number(seed)][index[method]],errors=row[method];
  return <Widget locale="en" hint="Compare errors of trained networks and traversals with the final frozen model. The error scales differ between methods." onReset={()=>{setMethod('pixels');setSeed('0');setStep('1000');}}
    controls={<><Segmented label="Model" value={method} onChange={setMethod} options={[{value:'pixels',label:"Pixels"},{value:'icm',label:'ICM'},{value:'rnd',label:'RND'}]} /><Select label="Seed" value={seed} onChange={setSeed} options={['0','1','2'].map(value=>({value,label:`Seed ${value}`}))} /><Select label="Updates at error measurement" value={step} onChange={setStep} options={['0','100','300','1000'].map(value=>({value,label:value}))} /></>}
    readouts={<><Readout label="Mean error at TV" value={num(errors.tv,6)} /><Readout label="Mean error away from TV" value={num(errors.normal,6)} /><Readout label="Steps on TV with final model" value={`${counts[12]} / 300`} /><Readout label="Visited positions" value={`${counts.filter(x=>x>0).length} / 25`} /></>}>
    <div aria-label="Planner visits with frozen network" style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:3,maxWidth:300,margin:'.7rem auto'}}>{counts.map((count,i)=><div key={i} style={{textAlign:'center',padding:'.5rem .1rem',borderRadius:'var(--r-sm)',background:i===12?'var(--brand-soft)':count?'var(--surface-3)':'var(--surface)',border:'1px solid var(--line)',color:'var(--ink)',fontSize:'var(--text-xs)'}}>{i===12?'TV ':''}{count}</div>)}</div>
    <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>The map always corresponds to the network after 1000 updates; the update selector only changes the measured errors.</p>
  </Widget>;
}
