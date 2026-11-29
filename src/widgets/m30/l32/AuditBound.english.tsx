import {useState} from 'react';
import {Widget,Select,Readout,num,pct} from '@/widgets/kit';
import rows from './audit-data.json';

/** Cotas de Clopper-Pearson calculadas para conteos hipotéticos. */
export default function AuditBound(){
 const [n,setN]=useState('1000');const row=rows.find(x=>x.n===Number(n))??rows[1];
 return <Widget locale="en" layout="bottom" hint="The counts are hypothetical and the threshold is fixed before measuring; the calculation does not audit a real model." onReset={()=>setN('1000')}
  controls={<Select label="Trials per condition" value={n} onChange={setN} options={['100','1000','10000','100000'].map(value=>({value,label:value}))}/>}
  readouts={<><Readout label="TP and FP" value={`${row.tp}/${row.n} · ${row.fp}/${row.n}`}/><Readout label="TPR lower bound" value={pct(row.tpr_lower)}/><Readout label="FPR upper bound" value={pct(row.fpr_upper)}/><Readout label="ε confidence lower bound" value={num(row.epsilon_lower,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.6rem'}}><div>Counts constructed with observed TPR 20% and observed FPR 1%. The reference ε=ln(20)≈2.996 is the exact value of a hypothetical binary mechanism with those rates and δ=0, not a guarantee of training.</div>
   <div>A combination of a one-sided lower bound for TPR and an upper bound for FPR from Clopper-Pearson at 97.5% each: by the union bound, joint coverage at least 95% under independent binomial tests and a pre-specified threshold.</div>
   <div>The ε bound takes the maximum of zero, ln(TPR lower/FPR upper) and ln((1-FPR upper)/(1-TPR lower)). More trials narrow these intervals in this table; a weak attack does not prove privacy.</div></div>
 </Widget>;
}
