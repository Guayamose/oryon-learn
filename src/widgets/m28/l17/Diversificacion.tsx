import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

/** Dos bonos Bernoulli independientes: cuantiles y medias de cola exactos. */
export default function Diversificacion() {
  const [p,setP]=useState(.04);
  const alpha=.95, tail=1-alpha;
  const uno=p<=tail ? 0 : 1;
  const dos=p===0 ? 0 : 2*p-p*p<=tail ? 0 : p*p<=tail ? 1 : 2;
  const esUno=Math.min(p/tail,1);
  const esDos=(Math.min(p*p,tail)*2+Math.min(2*p*(1-p),Math.max(0,tail-p*p)))/tail;
  return <Widget hint="Cambia la probabilidad de impago independiente. El ES incluye solo la fracción necesaria del átomo en el umbral." onReset={()=>setP(.04)}
    controls={<Slider label="Probabilidad de impago" value={p} min={0} max={.1} step={.005} onChange={setP} format={v=>`${num(100*v,1)} %`} />}
    readouts={<><Readout label="VaR de cada bono" value={num(uno,2)} /><Readout label="VaR de ambos" value={num(dos,2)} /><Readout label="Suma de ES individuales" value={num(2*esUno,2)} /><Readout label="ES de ambos" value={num(esDos,2)} /></>}>
    <BarChart data={[{label:'Sin impago',value:(1-p)**2},{label:'Un impago',value:2*p*(1-p)},{label:'Dos impagos',value:p*p}]} />
  </Widget>;
}
