import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

const keys=[[1,2],[2,1],[1,1],[3,1]], values=[2,0,3,1], query=[1,2];

/** Compara los órdenes algebraicos y la acumulación causal en un ejemplo explícito. */
export default function Associativity({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [t,setT]=useState(1024), [m,setM]=useState(32), [step,setStep]=useState(1);
  const dv=64;
  const dense=2*t*t*(m+dv), linear=4*t*m*dv;
  const z=[0,0], s=[0,0];
  for(let i=0;i<step;i++) for(let k=0;k<2;k++){z[k]+=keys[i][k];s[k]+=keys[i][k]*values[i];}
  const numerator=query[0]*s[0]+query[1]*s[1], denominator=query[0]*z[0]+query[1]*z[1];
  return <Widget locale={locale} hint={tr("Las cuentas consideran solo los dos productos matriciales principales; no incluyen normalización ni proyecciones.", "The counts include only the two main matrix products; normalization and projections are excluded.")} onReset={()=>{setT(1024);setM(32);setStep(1);}}
    controls={<><Slider label={tr("Longitud T", "Length T")} min={64} max={4096} step={64} value={t} onChange={setT} /><Slider label={tr("Dimensión de características m", "Feature dimension m")} min={8} max={128} step={8} value={m} onChange={setM} /><Slider label={tr("Claves ya vistas", "Keys seen")} min={1} max={4} step={1} value={step} onChange={setStep} /></>}
    readouts={<><Readout label={tr("Orden que materializa T × T", "Order that materializes T × T")} value={`${num(dense/1e9,3)} GFLOPs`} /><Readout label={tr("Orden asociativo", "Associative order")} value={`${num(linear/1e9,3)} GFLOPs`} /><Readout label={tr("Salida causal del ejemplo", "Example causal output")} value={num(numerator/denominator,3)} emphasis /></>}>
    <p><strong>{tr("Primer orden:", "First order:")}</strong> {tr(" (T × m) · (m × T) produce T × T; después multiplica por T × ", " (T × m) · (m × T) produces T × T; then multiply by T × ")}{dv}.</p>
    <p><strong>{tr("Segundo orden:", "Second order:")}</strong> (m × T) · (T × {dv}{tr(") produce m × ", ") produces m × ")}{dv}{tr("; después multiplica por T × m.", "; then multiply by T × m.")}</p>
    <p>{tr("Para la consulta fija [1, 2], el estado tras ", "For the fixed query [1, 2], the state after ")}{step}{tr(" claves es S = [", " keys is S = [")}{s.join(', ')}{tr("] y z = [", "] and z = [")}{z.join(', ')}{tr("]. El cociente (q · S)/(q · z) = ", "]. The quotient (q · S)/(q · z) = ")}{numerator}/{denominator}.</p>
  </Widget>;
}
