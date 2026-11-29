import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget, Segmented, Readout, num} from '@/widgets/kit';
type Case='linear'|'saturated';
/** Ejemplo calculado, no medición de una red. */
export default function TaylorGap({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [which,setWhich]=useState<Case>('saturated');
 const sigmoid=(x:number)=>1/(1+Math.exp(-x));
 const a=which==='linear'?-0.5:-6, b=which==='linear'?0.5:2;
 const y=sigmoid(a), exact=sigmoid(b)-y, approx=y*(1-y)*(b-a);
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare the local derivative with the full change across the sigmoid." : "Compara la derivada local con el cambio completo al atravesar la sigmoide."} onReset={()=>setWhich('saturated')}
  controls={<Segmented label={en ? "Patch endpoints" : "Extremos del parche"} value={which} onChange={setWhich} options={[{value:'linear',label:(en ? "Near the center" : 'Cerca del centro')},{value:'saturated',label:(en ? "From saturation" : 'Desde saturación')}]}/>}
  readouts={<><Readout label={en ? "Exact change" : "Cambio exacto"} value={num(exact,3)}/><Readout label={en ? "Local approximation" : "Aproximación local"} value={num(approx,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.7rem'}}>
   <div>{en?'Toy function':'Función de juguete'}: σ(x) = 1 / (1 + exp(−x)). {en?'The patch moves x from':'El parche mueve x de'} {num(a,1)} {en?'to':'a'} {num(b,1)}.</div>
   <div>{en?'The slope at the starting point is':'La pendiente en el origen es'} σ(a)(1−σ(a)) = {num(y*(1-y),4)}. {en?'Multiplying by the displacement gives the first-order estimate.':'Multiplicarla por el desplazamiento produce la estimación de primer orden.'}</div>
   <div style={{color:'var(--ink-2)'}}>{en?'The exact patch evaluates both endpoints. The local slope does not account for the intervening curvature.':'El parche exacto evalúa ambos extremos; la pendiente local no anticipa toda la curvatura intermedia.'}</div>
  </div>
 </Widget>;
}
