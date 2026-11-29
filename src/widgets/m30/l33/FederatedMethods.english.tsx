import {useState} from 'react';
import {Widget,Select,Readout,pct,r2} from '@/widgets/kit';
import data from './federated-data.json';
type Method='avg'|'prox'|'scaffold'|'dp';
export default function FederatedMethods(){
 const [method,setMethod]=useState<Method>('avg'),[round,setRound]=useState('50');const rows=data.rows[method],selected=rows.find(x=>x.round===Number(round))??rows[0];
 const path=rows.map((x,i)=>`${i?'L':'M'} ${r2(10+280*(x.round-1)/49)} ${r2(130-120*x.mean)}`).join(' ');
 return <Widget locale="en" layout="bottom" hint="Artificial clients and a seed: small differences do not establish general superiority of a method." onReset={()=>{setMethod('avg');setRound('50');}}
  controls={<><Select label="Method" value={method} onChange={v=>setMethod(v as Method)} options={[{value:'avg',label:"FedAvg"},{value:'prox',label:"FedProx"},{value:'scaffold',label:'SCAFFOLD'},{value:'dp',label:"FedAvg with user noise"}]}/><Select label="Recorded round" value={round} onChange={setRound} options={['1','5','10','20','50'].map(value=>({value,label:value}))}/></>}
  readouts={<><Readout label="mean accuracy" value={pct(selected.mean)}/>{selected.per_client.map((v,i)=><Readout key={i} label={`Client ${i+1}`} value={pct(v)}/>)}</>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Four clients with synthetic heterogeneous data, 100 training examples and 1000 test examples per client. Five local steps and full participation in each round.</div>
   <svg viewBox="0 0 300 145" role="img" aria-label="average accuracy per round" style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><line x1="10" y1="10" x2="10" y2="130" stroke="var(--ink-2)"/><path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><circle cx={r2(10+280*(selected.round-1)/49)} cy={r2(130-120*selected.mean)} r="4" fill="var(--viz-4)"/></svg>
   <div>Horizontal: rounds from 1 to 50; vertical: average accuracy from 0 to 1. Also shown are the accuracies per client. In the noise option, each user update is clipped to 0.2 and noise with standard deviation 0.24 is added before dividing by four.</div></div>
 </Widget>;
}
