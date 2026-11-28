import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Toggle, Histogram, Readout, rng, fmt } from '@/widgets/kit';

/** Muestra puntuaciones de gaussianas independientes y sensibilidad de softmax. */
export default function ScalingSimulation({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [power,setPower]=useState(6); const [scaled,setScaled]=useState(true); const d=2**power;
  const raw=useMemo(()=>{const r=rng(1802); const rows:number[][]=[]; for(let i=0;i<32;i++){const q=Array.from({length:d},()=>r.normal()); const row:number[]=[]; for(let j=0;j<12;j++){let dot=0; for(let k=0;k<d;k++) dot+=q[k]*r.normal(); row.push(dot);} rows.push(row);} return rows;},[d]);
  const scores=raw.map(row=>row.map(x=>scaled?x/Math.sqrt(d):x));
  const ps=scores.map(row=>{const m=Math.max(...row), e=row.map(x=>Math.exp(x-m)), z=e.reduce((a,b)=>a+b,0);return e.map(x=>x/z);});
  const entropy=ps.reduce((s,p)=>s-p.reduce((a,x)=>a+(x>0?x*Math.log(x):0),0),0)/ps.length;
  const jac=ps.reduce((s,p)=>{const p2=p.reduce((a,x)=>a+x*x,0), p3=p.reduce((a,x)=>a+x*x*x,0);return s+Math.sqrt(Math.max(0,p2-2*p3+p2*p2));},0)/ps.length;
  return <Widget
    hint={en ? 'Increase the dimension and toggle scaling. The sample stays fixed when you toggle scaling.' : 'Aumenta la dimensión y activa o desactiva el escalado. La misma muestra se reutiliza al cambiarlo.'}
    onReset={()=>{setPower(6);setScaled(true);}}
    controls={<>
      <Slider label={en ? 'Exponent n in d = 2^n' : 'Exponente de d, con d = 2^n'} value={power} min={1} max={10} step={1} onChange={setPower} />
      <Toggle label={en ? 'Divide by √d' : 'Dividir por √d'} checked={scaled} onChange={setScaled} />
    </>}
    readouts={<>
      <Readout label="d" value={String(d)} />
      <Readout label={en ? 'Mean entropy (nats)' : 'Entropía media (nats)'} value={fmt(entropy,3)} />
      <Readout label={en ? 'Mean Jacobian Frobenius norm' : 'Norma de Frobenius media del jacobiano'} value={fmt(jac,3)} emphasis />
    </>}>
    <Histogram values={scores.flat()} bins={25} name={en ? 'scores' : 'puntuaciones'} />
  </Widget>;
}
