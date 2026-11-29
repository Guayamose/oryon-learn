import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import {encoderData} from './modelData';
import {vectors} from './vectors';
import {Heat} from './Heat.english';
/** Puntuaciones y atención reales de dos modelos publicados sobre tres variantes explícitas. */
export default function Encoders(){
  const [variant,setVariant]=useState('0'),d=encoderData[Number(variant)];
  return <Widget locale="en" layout="bottom" hint="Change the passage; the cosine and the logit were measured with different models. Attention is not a causal explanation." onReset={()=>setVariant('0')}
    controls={<Segmented label="Variant of the passage" value={variant} onChange={setVariant} options={[{value:'0',label:"Assertion"},{value:'1',label:"Negation"},{value:'2',label:"Entity"}]}/>}
    readouts={<><Readout label="Cosine of the bi-encoder" value={num(d.cosine,3)}/><Readout label="Cross-encoder logit" value={num(d.logit,3)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Query: Does aspirin reduce heart attack risk?</p><p>Passage: {d.passage}</p><p>A bi-encoder encodes separately; the cross-encoder processes each pair together. For 1000 candidates, the former reuses 1000 precomputed vectors and the latter evaluates 1000 pairs.</p><p>First eight of 384 normalized components of bi-encoder; the cosine uses all 384:</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 19rem),1fr))',gap:'0.6rem'}}>
        {[["Query",vectors[0]],["Passage",vectors[Number(variant)+1]]].map(([label,v])=><div key={String(label)} style={{padding:'0.6rem',background:'var(--surface-2)',overflowWrap:'anywhere'}}><strong>{String(label)}</strong><br/>{(v as number[]).map(x=>num(x,3)).join('  ')}</div>)}
      </div>
      <p>Average attention per head of the last layer: from query tokens to passage tokens. Each row also attends to other tokens that are not shown, so their visible sum does not have to be one.</p></div>
    <Heat rows={d.queryTokens} cols={d.docTokens} values={d.attention} scale={5}/>
  </Widget>;
}
