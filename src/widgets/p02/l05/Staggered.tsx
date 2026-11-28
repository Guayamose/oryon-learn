import { useState } from 'react';
import { Widget, Slider, Readout, BarChart } from '@/widgets/kit';
import values from './widget_values.json';
import type { Locale } from '@/lib/i18n';

export default function Staggered({ locale = 'es' }: { locale?: Locale }){
 const english=locale==='en';
 const [slope,setSlope]=useState(4);const row=values.find(v=>v.slope===slope)!;
 const labels=english?['E / never','L / never','E / L','L / E']:['E / nunca','L / nunca','E / L','L / E'];
 const negative=row.effect_weights.filter(x=>x.w<0);
 return <Widget layout="bottom" hint={english?'Synthetic panel with 80 early, 80 late, and 10 never-treated units. The fixed seed retains noise, groups, and timing; only the early-effect slope changes. 2×2 weights and effect weights are distinct objects.':'Panel sintético con 80 unidades tempranas, 80 tardías y 10 nunca tratadas. La semilla fija conserva ruido, grupos y tiempos; solo cambia la pendiente del efecto temprano. Pesos 2×2 y pesos de efectos son objetos distintos.'} onReset={()=>setSlope(4)} controls={<Slider label={english?'Growth of early effect':'Crecimiento del efecto temprano'} value={slope} min={0} max={6} step={1} onChange={setSlope}/>} readouts={<><Readout label="TWFE" value={row.twfe.toFixed(2)}/><Readout label={english?'Cohort average':'Promedio por cohortes'} value={row.cohort.toFixed(2)}/><Readout label={english?'Mean true effect':'Efecto real medio'} value={row.truth.toFixed(2)}/></>}>
 <BarChart data={[{label:'TWFE',value:row.twfe},{label:english?'Cohorts':'Cohortes',value:row.cohort},{label:english?'Simulated truth':'Verdad simulada',value:row.truth}]} y={{label:english?'Mean effect':'Efecto medio'}} height={210}/>
 <p>{english?'Weights of the four Goodman-Bacon comparisons (all nonnegative): E is the early cohort and L the late cohort.':'Pesos de las cuatro comparaciones de Goodman-Bacon (todos no negativos): E es cohorte temprana y L tardía.'}</p>
 <BarChart data={row.bacon.map((b,i)=>({label:labels[i],value:b.weight}))} y={{label:english?'Weight':'Peso'}} height={210}/>
 {english?<p>The late / early comparison uses an already-treated group as control; its estimate is {row.bacon[3].estimate.toFixed(2)}. Implicit cohort-time effect weights can be negative: {negative.map(x=>`cohort ${x.cohort}, period ${x.time}: ${x.w.toFixed(3)}`).join('; ')}.</p>:<p>La comparación tardío / temprano usa como control un grupo que ya está tratado; su estimación es {row.bacon[3].estimate.toFixed(2)}. En cambio, los pesos implícitos de efectos cohorte-tiempo pueden ser negativos: {negative.map(x=>`cohorte ${x.cohort}, periodo ${x.time}: ${x.w.toFixed(3)}`).join('; ')}.</p>}
 </Widget>;
}
