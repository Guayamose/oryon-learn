import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { bsPut, crr } from './binomial';

/** Comparación determinista de CRR par, impar y promedios de pasos adyacentes. */
export default function Convergence({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [K,setK]=useState(100),[sigma,setSigma]=useState(.2),[r,setR]=useState(.05);
  const d=useMemo(()=>{
    const S=100,T=1, q=0, ref=bsPut(S,K,r,q,sigma,T), values=Array.from({length:500},(_,i)=>crr(S,K,r,q,sigma,T,i+1,'put'));
    const odd:Vec2[]=[],even:Vec2[]=[],smooth:Vec2[]=[];
    values.forEach((v,i)=>{if(Number.isFinite(v))(i%2===0?odd:even).push([i+1,v]);if(i>0&&Number.isFinite(v)&&Number.isFinite(values[i-1]))smooth.push([i+1,(v+values[i-1])/2]);});
    const finite=values.filter(Number.isFinite), lo=Math.min(ref,...finite),hi=Math.max(ref,...finite),pad=Math.max(.1,(hi-lo)*.12);
    return {ref,values,odd,even,smooth,lo:lo-pad,hi:hi+pad,invalid:values.length-finite.length};
  },[K,sigma,r]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Trees that fail 0 < p* < 1 are excluded. Averaging smooths the oscillation and can still worsen the approximation for individual values of n." : "Los tamaños que no cumplen 0 < p* < 1 se excluyen. El promedio atenúa el zigzag, sin garantizar mejora en cada n."} onReset={()=>{setK(100);setSigma(.2);setR(.05);}}
    controls={<><Slider label="Strike K" value={K} min={80} max={120} step={5} onChange={setK}/><Slider label={en ? "Volatility σ" : "Volatilidad σ"} value={sigma} min={.1} max={.5} step={.05} onChange={setSigma}/><Slider label={en ? "Continuously compounded rate r" : "Tipo continuo r"} value={r} min={0} max={.1} step={.01} onChange={setR}/></>}
    readouts={<><Readout label="Black-Scholes" value={num(d.ref,4)}/><Readout label={en ? "500-step CRR" : "CRR con 500 pasos"} value={num(d.values[499],4)}/><Readout label={en ? "Average of steps 499 and 500" : "Promedio 499 y 500"} value={num((d.values[498]+d.values[499])/2,4)}/><Readout label={en ? "Excluded tree sizes" : "Tamaños excluidos"} value={String(d.invalid)}/></>}>
    <Legend items={[{label:(en ? "Odd n" : "n impar"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Even n" : "n par"),color:'var(--viz-2)',kind:'line'},{label:(en ? "Average of adjacent steps" : "Promedio consecutivo"),color:'var(--viz-5)',kind:'line'},{label:'Black-Scholes',color:'var(--ink-2)',kind:'line'}]}/>
    <Plot x={[-50,510]} y={[d.lo,d.hi]} equal={false} height={280} xLabel={en ? "Steps n" : "Pasos n"} yLabel={en ? "Put price" : "Precio de put"} ariaLabel={en ? "CRR convergence to Black–Scholes" : "Convergencia CRR a Black-Scholes"}>
      <Curve points={d.odd} color="var(--viz-1)" width={1.5}/><Curve points={d.even} color="var(--viz-2)" width={1.5}/><Curve points={d.smooth} color="var(--viz-5)" width={2}/><Segment from={[0,d.ref]} to={[500,d.ref]} color="var(--ink-2)" dashed/>
    </Plot>
  </Widget>;
}
