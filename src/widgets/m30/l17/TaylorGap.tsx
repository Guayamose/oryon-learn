import {useState} from 'react';
import {Widget, Segmented, Readout, num} from '@/widgets/kit';
type Case='linear'|'saturated';
/** Ejemplo calculado, no medición de una red. */
export default function TaylorGap(){
 const [which,setWhich]=useState<Case>('saturated');
 const sigmoid=(x:number)=>1/(1+Math.exp(-x));
 const a=which==='linear'?-0.5:-6, b=which==='linear'?0.5:2;
 const y=sigmoid(a), exact=sigmoid(b)-y, approx=y*(1-y)*(b-a);
 return <Widget layout="bottom" hint="Compara la derivada local con el cambio completo al atravesar la sigmoide." onReset={()=>setWhich('saturated')}
  controls={<Segmented label="Extremos del parche" value={which} onChange={setWhich} options={[{value:'linear',label:'Cerca del centro'},{value:'saturated',label:'Desde saturación'}]}/>}
  readouts={<><Readout label="Cambio exacto" value={num(exact,3)}/><Readout label="Aproximación local" value={num(approx,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.7rem'}}>
   <div>Función de juguete: σ(x) = 1 / (1 + exp(−x)). El parche mueve x de {num(a,1)} a {num(b,1)}.</div>
   <div>La pendiente en el origen es σ(a)(1−σ(a)) = {num(y*(1-y),4)}. Multiplicarla por el desplazamiento produce la estimación de primer orden.</div>
   <div style={{color:'var(--ink-2)'}}>El parche exacto evalúa ambos extremos; la pendiente local no anticipa toda la curvatura intermedia.</div>
  </div>
 </Widget>;
}
