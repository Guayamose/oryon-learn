import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

const keys=[[1,2],[2,1],[1,1],[3,1]], values=[2,0,3,1], query=[1,2];

/** Compara los órdenes algebraicos y la acumulación causal en un ejemplo explícito. */
export default function Associativity() {
  const [t,setT]=useState(1024), [m,setM]=useState(32), [step,setStep]=useState(1);
  const dv=64;
  const dense=2*t*t*(m+dv), linear=4*t*m*dv;
  const z=[0,0], s=[0,0];
  for(let i=0;i<step;i++) for(let k=0;k<2;k++){z[k]+=keys[i][k];s[k]+=keys[i][k]*values[i];}
  const numerator=query[0]*s[0]+query[1]*s[1], denominator=query[0]*z[0]+query[1]*z[1];
  return <Widget hint="Las cuentas consideran solo los dos productos matriciales principales; no incluyen normalización ni proyecciones." onReset={()=>{setT(1024);setM(32);setStep(1);}}
    controls={<><Slider label="Longitud T" min={64} max={4096} step={64} value={t} onChange={setT} /><Slider label="Dimensión de características m" min={8} max={128} step={8} value={m} onChange={setM} /><Slider label="Claves ya vistas" min={1} max={4} step={1} value={step} onChange={setStep} /></>}
    readouts={<><Readout label="Orden que materializa T × T" value={`${num(dense/1e9,3)} GFLOPs`} /><Readout label="Orden asociativo" value={`${num(linear/1e9,3)} GFLOPs`} /><Readout label="Salida causal del ejemplo" value={num(numerator/denominator,3)} emphasis /></>}>
    <p><strong>Primer orden:</strong> (T × m) · (m × T) produce T × T; después multiplica por T × {dv}.</p>
    <p><strong>Segundo orden:</strong> (m × T) · (T × {dv}) produce m × {dv}; después multiplica por T × m.</p>
    <p>Para la consulta fija [1, 2], el estado tras {step} claves es S = [{s.join(', ')}] y z = [{z.join(', ')}]. El cociente (q · S)/(q · z) = {numerator}/{denominator}.</p>
  </Widget>;
}
