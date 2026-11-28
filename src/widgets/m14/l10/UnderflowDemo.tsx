import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {casinoModel,infer} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const m=casinoModel();
export default function UnderflowDemo({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [n,setN]=useState(500);
 const out=useMemo(()=>{const y=Array.from({length:n},(_,i)=>i%6),r=infer(m,y);let v=m.pi.map((p,i)=>p*m.B[i][y[0]]),lv=m.pi.map((p,i)=>Math.log(p)+Math.log(m.B[i][y[0]]));const lse=(a:number[])=>{const z=Math.max(...a);return z+Math.log(a.reduce((s,x)=>s+Math.exp(x-z),0));};const raw:number[]=[v.reduce((a,b)=>a+b,0)];for(let t=1;t<n;t++){v=m.pi.map((_,j)=>m.B[j][y[t]]*v.reduce((s,x,i)=>s+x*m.A[i][j],0));lv=m.pi.map((_,j)=>Math.log(m.B[j][y[t]])+lse(lv.map((x,i)=>x+Math.log(m.A[i][j]))));raw.push(v.reduce((a,b)=>a+b,0));}let s=0;const scaled=r.c.map((c,i)=>{s+=Math.log(c);return [i+1,s/Math.LN10] as [number,number];});return {scaled,raw,zero:raw.findIndex(v=>v===0),log:r.loglik,logSpace:lse(lv)};},[n]);
 const naive=out.raw.flatMap((v,i)=>v>0?[[i+1,Math.log10(v)] as [number,number]]:[]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Increase the periodic sequence length and observe when the unscaled calculation reaches zero.':'Aumenta la longitud de la secuencia periódica y observa cuándo el cálculo sin escalar llega a cero.'} onReset={()=>setN(500)} controls={<Slider label={en?'Sequence length':'Longitud de la secuencia'} min={20} max={2000} step={20} value={n} onChange={setN}/>} readouts={<><Readout label={en?'First naive zero':'Primer cero ingenuo'} value={out.zero<0?(en?'not yet':'todavía no'):String(out.zero+1)}/><Readout label={en?'Scaled log likelihood':'Log-verosimilitud escalada'} value={out.log.toFixed(2)}/><Readout label={en?'Log-space log likelihood':'Log-verosimilitud en espacio log'} value={out.logSpace.toFixed(2)}/><Readout label={en?'Final naive probability':'Probabilidad ingenua final'} value={out.raw[n-1]===0?'0':out.raw[n-1].toExponential(2)}/></>}>
 <LineChart height={250} x={{label:en?'time':'tiempo'}} y={{label:en?'log₁₀ likelihood':'log₁₀ verosimilitud'}} series={[{name:en?'Scaled':'Escalada',points:out.scaled,color:'var(--viz-1)'},{name:en?'Naive, before zero':'Ingenua, antes del cero',points:naive,color:'var(--viz-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'The six faces repeat deterministically. The naive implementation multiplies ordinary probabilities; the scaled one accumulates logarithms of normalization constants. Numerical zero does not mean the sequence has mathematical probability zero.':'Se repiten las seis caras de forma determinista. La implementación ingenua multiplica probabilidades ordinarias; la escalada acumula los logaritmos de las constantes de normalización. El cero numérico no significa que la secuencia tenga probabilidad matemática cero.'}</p>
 </Widget>;
}
