import {useState} from 'react';
import {Widget, Plot, FunctionGraph, Slider, Readout, Legend, num, useNarrow} from '@/widgets/kit';

/** Supervivencia exponencial bajo adelgazamiento Poisson por recuperación independiente. */
export default function HorizonRecovery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [rate,setRate]=useState(0.04),[recovery,setRecovery]=useState(0.4),[time,setTime]=useState(30);
 const narrow=useNarrow();
 const horizon=Math.log(2)/(rate*(1-recovery));
 return <Widget locale={locale} layout="bottom" hint={en ? "Change error rate, recovery, and duration. The model assumes instantaneous, independent recovery attempts." : "Cambia la tasa de errores, la recuperación y la duración. El modelo supone intentos de recuperación instantáneos e independientes."}
  onReset={()=>{setRate(0.04);setRecovery(0.4);setTime(30);}}
  controls={<><Slider label={en ? "Error rate per minute" : "Tasa de error por minuto"} min={0.005} max={0.1} step={0.005} value={rate} onChange={setRate}/>
   <Slider label={en ? "Recovery probability" : "Probabilidad de recuperación"} min={0} max={0.9} step={0.05} value={recovery} onChange={setRecovery}/>
   <Slider label={en ? "Duration in minutes" : "Duración en minutos"} min={0} max={120} step={5} value={time} onChange={setTime}/></>}
  readouts={<><Readout label={en ? "Success at this duration" : "Éxito a esta duración"} value={num(Math.exp(-rate*(1-recovery)*time),3)}/><Readout label={en ? "50% horizon (min)" : "Horizonte al 50 % (min)"} value={num(horizon,2)}/></>}>
  <div style={{padding:'1rem'}}><Legend items={[{label:(en ? 'With recovery' : 'Con recuperación'),color:'var(--viz-1)',kind:'line'}, {label:(en ? 'Without recovery' : 'Sin recuperación'),color:'var(--viz-2)',kind:'line'}]}/>
   <Plot x={[0,120]} y={[0,1]} equal={false} height={230} grid="major" xStep={narrow?40:20} yStep={0.25} margin={{left:35,bottom:25,right:15,top:10}} ariaLabel={en ? "Success probability versus duration in minutes" : "Probabilidad de éxito frente a duración en minutos"}>
    <FunctionGraph f={t=>Math.exp(-rate*(1-recovery)*t)} color="var(--viz-1)" width={2}/>
    <FunctionGraph f={t=>Math.exp(-rate*t)} color="var(--viz-2)" width={2}/>
   </Plot>
   <p style={{color:'var(--ink)'}}>{en ? "Horizontal axis: minutes; vertical axis: success probability. This is a mathematical hypothesis, not a measured agent trend. Recovery may consume time or fail in correlated ways." : "Eje horizontal: minutos; eje vertical: probabilidad de éxito. El cálculo es una hipótesis matemática, no una tendencia medida de agentes. Recuperar puede consumir tiempo o fallar de forma correlacionada."}</p>
  </div>
 </Widget>;
}
