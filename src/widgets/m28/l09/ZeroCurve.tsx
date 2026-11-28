import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Readout, Player, useStepper, Callout, num, pct, type Vec2 } from '@/widgets/kit';

/** Bonos sintéticos nominal 100 y cupón anual 4; bootstrap triangular. */
export default function ZeroCurve({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const initial=[Math.exp(-.03),Math.exp(-.07),Math.exp(-.12)];
  const p1=104*initial[0], p2base=Math.round((4*initial[0]+104*initial[1])*100)/100, p3=4*(initial[0]+initial[1])+104*initial[2];
  const [p2,setP2]=useState(p2base); const player=useStepper(3,{startAtEnd:true});
  const d1=p1/104, d2=(p2-4*d1)/104, d3=(p3-4*(d1+d2))/104;
  const ds=[d1,d2,d3], n=player.step+1, valid=ds.every(x=>x>0), rates=ds.map((d,i)=>-Math.log(d)/(i+1));
  const fwds=[-Math.log(d2/d1),-Math.log(d3/d2)], points=ds.slice(0,n).map((d,i)=>[i+1,d] as Vec2);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the two-year bond price and step through the bootstrap. Positive discount factors can increase when rates are negative." : "Cambia el precio del bono a dos años y avanza el bootstrap. Los factores positivos no tienen por qué decrecer cuando los tipos son negativos."} onReset={()=>{setP2(p2base);player.setPlaying(false);player.setStep(2);}}
    controls={<><Player locale={locale} stepper={player} label={i=>`${en ? 'Through year' : 'Hasta año'} ${i+1}`}/><Slider label={en ? "Two-year bond price" : "Precio del bono a 2 años"} value={p2} min={95} max={110} step={.01} onChange={setP2}/></>}
    readouts={<><Readout label="D(1)" value={num(d1,4)}/><Readout label="D(2)" value={n>=2?num(d2,4):(en ? "Pending" : "Pendiente")}/><Readout label="D(3)" value={n>=3?num(d3,4):(en ? "Pending" : "Pendiente")}/><Readout label={en ? "Two-year continuously compounded zero rate" : "Cero 2 años continuo"} value={n>=2?pct(rates[1]):(en ? "Pending" : "Pendiente")}/><Readout label={en ? "Forward rate from year 1 to 2" : "Forward 1 a 2 años"} value={n>=2?pct(fwds[0]):(en ? "Pending" : "Pendiente")}/><Readout label={en ? "Forward rate from year 2 to 3" : "Forward 2 a 3 años"} value={n>=3?pct(fwds[1]):(en ? "Pending" : "Pendiente")}/>{!valid&&<Callout tone="warn">{en ? 'The curve contains a nonpositive factor.' : 'La curva contiene un factor no positivo.'}</Callout>}</>}>
    <Plot x={[-.3,3.3]} y={[.75,1.1]} equal={false} height={260} xLabel={en ? "Years" : "Años"} yLabel={en ? "Discount factor" : "Factor de descuento"} ariaLabel={en ? "Bootstrapped discount factors" : "Factores de descuento obtenidos por bootstrap"}>
      <Curve points={points} color="var(--viz-1)" width={2}/>{points.map((p,i)=><PointMark key={i} at={p} color="var(--viz-1)" r={4}/>)}
    </Plot>
  </Widget>;
}
