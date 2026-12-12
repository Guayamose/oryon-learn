import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Segment, Slider, Readout, Legend, Callout, pct, num } from '@/widgets/kit';

/** Ilustra la relación exacta entre alfas, mejora de Sharpe y estadístico GRS con momentos fijados. */
export default function GrsGeometry({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [a1,setA1]=useState(.012),[a2,setA2]=useState(.004),[t,setT]=useState(120);
  const factorSharpe=.006/.04;
  const increment=(a1/.05)**2+(a2/.07)**2;
  const combined=Math.sqrt(factorSharpe**2+increment);
  const df=t-3;
  const grs=(df/2)*increment/(1+factorSharpe**2);
  // Para F(2, df), P(F>x)=(1+2x/df)^(-df/2).
  const critical=df/2*(Math.pow(.05,-2/df)-1);
  return <Widget locale={locale} hint={en ? "Change the alphas and sample length. Compare the maximum slope with the factor alone and after adding the two assets." : "Cambia los alfas y la longitud de muestra. Compara la pendiente máxima con el factor solo y con los dos activos añadidos."} onReset={()=>{setA1(.012);setA2(.004);setT(120);}}
    controls={<><Slider label={en ? "Alpha 1 per period" : "Alfa 1 por periodo"} value={a1} min={-.02} max={.02} step={.001} onChange={setA1} format={pct}/><Slider label={en ? "Alpha 2 per period" : "Alfa 2 por periodo"} value={a2} min={-.02} max={.02} step={.001} onChange={setA2} format={pct}/><Slider label={en ? "Observations T" : "Observaciones T"} value={t} min={40} max={240} step={10} onChange={setT}/></>}
    readouts={<><Readout label={en ? "Factor Sharpe²" : "Sharpe² del factor"} value={num(factorSharpe**2,4)}/><Readout label={en ? "Increase in Sharpe²" : "Incremento de Sharpe²"} value={num(increment,4)}/><Readout label={en ? "GRS for these moments" : "GRS con estos momentos"} value={num(grs,3)}/><Readout label={en ? "5% critical value" : "Umbral 5 %"} value={num(critical,3)}/><Callout tone={grs>critical?'warn':'info'}>{grs>critical?(en ? "Reject at 5% under the stated assumptions." : "Rechazo al 5 % bajo las hipótesis exactas."):(en ? "Fail to reject at 5% under the stated assumptions." : "No se rechaza al 5 % bajo las hipótesis exactas.")}</Callout></>}>
    <Legend items={[{label:(en ? "Factor and risk-free asset" : "Factor y activo sin riesgo"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Factor and two assets" : "Factor y dos activos"),color:'var(--viz-5)',kind:'dash'}]}/>
    <Plot x={[-.012,.12]} y={[-.005,.065]} equal={false} height={290} xLabel={en ? "Volatility per period" : "Volatilidad por periodo"} yLabel={en ? "Mean excess return" : "Exceso medio"} ariaLabel={en ? "Capital allocation lines with a factor and two assets" : "Líneas de asignación con factor y dos activos"}>
      <Segment from={[0,0]} to={[.12,.12*factorSharpe]} color="var(--viz-1)" width={2}/>
      <Segment from={[0,0]} to={[.12,.12*combined]} color="var(--viz-5)" width={2} dashed/>
    </Plot>
  </Widget>;
}
