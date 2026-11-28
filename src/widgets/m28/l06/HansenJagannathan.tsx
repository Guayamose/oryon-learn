import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Polygon, Segment, PointMark, Slider, Readout, Legend, Callout, num } from '@/widgets/kit';

/** Dos estados equiprobables de consumo; exceso sintético (-0.1,0.2). */
export default function HansenJagannathan({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [gamma,setGamma]=useState(5);
  const m1=.96*Math.pow(.98,-gamma),m2=.96*Math.pow(1.02,-gamma);
  const mean=(m1+m2)/2, sd=Math.abs(m1-m2)/2, lower=mean/3;
  return <Widget locale={locale} hint={en ? "Vary γ and compare the consumption model with the necessary bound. The pricing equation provides a separate check." : "Cambia γ y compara el punto de consumo con la cota necesaria. Entrar en la región no prueba que el modelo valore el activo."} onReset={()=>setGamma(5)}
    controls={<Slider label={en ? "Risk aversion γ" : "Aversión γ"} value={gamma} min={0} max={20} step={.5} onChange={setGamma}/>}
    readouts={<><Readout label={en ? "Mean of m" : "Media de m"} value={num(mean,3)}/><Readout label={en ? "Standard deviation of m" : "Desviación de m"} value={num(sd,3)}/><Readout label={en ? "Necessary bound" : "Cota necesaria"} value={num(lower,3)}/><Callout tone={sd+1e-10<lower?'warn':'info'}>{sd+1e-10<lower?(en ? "Fails the bound." : "Descartado por la cota."):(en ? "Passes this necessary bound. The pricing equation must still hold." : "Supera esta cota necesaria; aún debe satisfacer la ecuación de valoración.")}</Callout></>}>
    <Legend items={[{label:(en ? "Region above the bound" : "Región sobre la cota"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Consumption model" : "Modelo de consumo"),color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-.08,1.2]} y={[-.03,.6]} equal={false} height={290} xLabel={en ? "Mean of m" : "Media de m"} yLabel={en ? "Standard deviation of m" : "Desviación de m"} ariaLabel={en ? "Hansen–Jagannathan bound and consumption model" : "Cota de Hansen y Jagannathan y modelo de consumo"}>
      <Polygon points={[[0,0],[1.2,.4],[1.2,.6],[0,.6]]} fill="var(--viz-1)" fillOpacity={.12}/><Segment from={[0,0]} to={[1.2,.4]} color="var(--viz-1)" width={2}/><PointMark at={[mean,sd]} color="var(--viz-5)" r={5}/>
    </Plot>
  </Widget>;
}
