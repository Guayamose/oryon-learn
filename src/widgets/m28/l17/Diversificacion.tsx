import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

/** Dos bonos Bernoulli independientes: cuantiles y medias de cola exactos. */
export default function Diversificacion({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [p,setP]=useState(.04);
  const alpha=.95, tail=1-alpha;
  const uno=p<=tail ? 0 : 1;
  const dos=p===0 ? 0 : 2*p-p*p<=tail ? 0 : p*p<=tail ? 1 : 2;
  const esUno=Math.min(p/tail,1);
  const esDos=(Math.min(p*p,tail)*2+Math.min(2*p*(1-p),Math.max(0,tail-p*p)))/tail;
  return <Widget locale={locale} hint={en ? "Change the independent default probability. Expected shortfall includes only the required fraction of the probability mass at the threshold." : "Cambia la probabilidad de impago independiente. El ES incluye solo la fracción necesaria del átomo en el umbral."} onReset={()=>setP(.04)}
    controls={<Slider label={en ? "Default probability" : "Probabilidad de impago"} value={p} min={0} max={.1} step={.005} onChange={setP} format={v=>`${num(100*v,1)} %`} />}
    readouts={<><Readout label={en ? "VaR for each bond" : "VaR de cada bono"} value={num(uno,2)} /><Readout label={en ? "VaR for both bonds" : "VaR de ambos"} value={num(dos,2)} /><Readout label={en ? "Sum of individual ES" : "Suma de ES individuales"} value={num(2*esUno,2)} /><Readout label={en ? "ES for both bonds" : "ES de ambos"} value={num(esDos,2)} /></>}>
    <BarChart data={[{label:(en ? "No default" : "Sin impago"),value:(1-p)**2},{label:(en ? "One default" : "Un impago"),value:2*p*(1-p)},{label:(en ? "Two defaults" : "Dos impagos"),value:p*p}]} />
  </Widget>;
}
