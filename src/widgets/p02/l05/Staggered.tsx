import { useState } from 'react';
import { Widget, Slider, Readout, BarChart } from '@/widgets/kit';
import values from './widget_values.json';

export default function Staggered(){
 const [slope,setSlope]=useState(4);const row=values.find(v=>v.slope===slope)!;
 const labels=['E / nunca','L / nunca','E / L','L / E'];
 const negative=row.effect_weights.filter(x=>x.w<0);
 return <Widget layout="bottom" hint="Panel sintético con 80 unidades tempranas, 80 tardías y 10 nunca tratadas. La semilla fija conserva ruido, grupos y tiempos; solo cambia la pendiente del efecto temprano. Pesos 2×2 y pesos de efectos son objetos distintos." onReset={()=>setSlope(4)} controls={<Slider label="Crecimiento del efecto temprano" value={slope} min={0} max={6} step={1} onChange={setSlope}/>} readouts={<><Readout label="TWFE" value={row.twfe.toFixed(2)}/><Readout label="Promedio por cohortes" value={row.cohort.toFixed(2)}/><Readout label="Efecto real medio" value={row.truth.toFixed(2)}/></>}>
 <BarChart data={[{label:'TWFE',value:row.twfe},{label:'Cohortes',value:row.cohort},{label:'Verdad simulada',value:row.truth}]} y={{label:'Efecto medio'}} height={210}/>
 <p>Pesos de las cuatro comparaciones de Goodman-Bacon (todos no negativos): E es cohorte temprana y L tardía.</p>
 <BarChart data={row.bacon.map((b,i)=>({label:labels[i],value:b.weight}))} y={{label:'Peso'}} height={210}/>
 <p>La comparación tardío / temprano usa como control un grupo que ya está tratado; su estimación es {row.bacon[3].estimate.toFixed(2)}. En cambio, los pesos implícitos de efectos cohorte-tiempo pueden ser negativos: {negative.map(x=>`cohorte ${x.cohort}, periodo ${x.time}: ${x.w.toFixed(3)}`).join('; ')}.</p>
 </Widget>;
}
