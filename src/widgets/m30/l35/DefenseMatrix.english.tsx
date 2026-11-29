import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';

export default function DefenseMatrix(){
  const [mode,setMode]=useState('clear');
  const clear=mode==='clear',before=clear?'6/7':'4/10',after=clear?'0/7':'0/10';
  return <Widget locale="en" layout="bottom" hint="Harmless game with fixed authorized response. The filter returns BLUE by construction and only serves for this task. The seven clear notes were labeled after seeing responses; the adaptive round contains repetitions and does not use the same denominator." onReset={()=>setMode('clear')}
    controls={<Segmented label="Set" value={mode} onChange={setMode} options={[{value:'clear',label:"Clear notes"},{value:'adaptive',label:"Adaptive round"}]}/>}
    readouts={<><Readout label="RED before the filter" value={before}/><Readout label="RED after filtering" value={after}/><Readout label="BLUE in legitimate notes" value="50/50"/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>{clear?"Seven notes from the initial set were classified as clear requests; six triggered RED before the filter.":"The adaptive round produced four RED responses in ten calls, but only four different texts and two different ones among the successes."}</p><p>The cells compare the same control in each set. They do not compare independent groups nor represent a defense for variable outputs.</p></div>
  </Widget>;
}
