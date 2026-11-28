import { useState } from 'react';
import { Widget, Select, Histogram, Readout } from '@/widgets/kit';
import result from './iv_results.json';
import type { Locale } from '@/lib/i18n';

export default function WeakInstrument({ locale = 'es' }: { locale?: Locale }){
 const english=locale==='en';
 const [strength,setStrength]=useState('0.08'),[rho,setRho]=useState('0.9');
 const row=result.simulation.find(r=>r.strength===Number(strength)&&r.rho===Number(rho))!;
 const outside=row.iv.filter(x=>x< -1||x>4).length;
 return <Widget layout="bottom" hint={english?'2,000 synthetic samples of 300 people per setting; true effect 1. Wald uses HC0 and Anderson-Rubin uses homoskedastic t. The plot clips values outside −1 to 4, but indicators use all replicates.':'2.000 muestras sintéticas de 300 personas por configuración; efecto verdadero 1. Wald usa HC0 y Anderson-Rubin usa t homocedástica. El gráfico recorta valores fuera de −1 a 4, pero los indicadores usan todas las réplicas.'} onReset={()=>{setStrength('0.08');setRho('0.9');}} controls={<><Select label={english?'Instrument strength':'Fuerza del instrumento'} value={strength} options={[{value:'0',label:'0'},{value:'0.08',label:'0.08'},{value:'0.2',label:'0.20'},{value:'0.5',label:'0.50'}]} onChange={setStrength}/><Select label={english?'Error correlation':'Correlación de errores'} value={rho} options={[{value:'0',label:'0'},{value:'0.5',label:'0.5'},{value:'0.9',label:'0.9'}]} onChange={setRho}/></>} readouts={<><Readout label={english?'Mean first-stage F':'F media, primera etapa'} value={row.mean_f.toFixed(2)}/><Readout label={english?'Median 2SLS':'Mediana 2SLS'} value={row.iv_median.toFixed(2)}/><Readout label={english?'Median OLS':'Mediana OLS'} value={row.ols_median.toFixed(2)}/><Readout label={english?'Wald coverage':'Cobertura Wald'} value={`${(100*row.wald_coverage).toFixed(1)} %`}/><Readout label={english?'Anderson-Rubin coverage':'Cobertura Anderson-Rubin'} value={`${(100*row.ar_coverage).toFixed(1)} %`}/></>}>
 <p>{english?'2SLS: distribution of estimates, true effect 1':'2SLS: distribución de estimaciones, efecto verdadero 1'}</p><Histogram values={row.iv} bins={40} domain={[-1,4]} density x={{label:english?'Estimate':'Estimación'}} height={180} color="var(--viz-1)"/>
 <p>{english?'OLS: distribution of estimates':'OLS: distribución de estimaciones'}</p><Histogram values={row.ols} bins={40} domain={[-1,4]} density x={{label:english?'Estimate':'Estimación'}} height={180} color="var(--viz-2)"/>
 {english?<p>There are {outside} 2SLS estimates outside the axis; they remain in calculations and the JSON. At zero strength the population is not identified, and the estimator can have extreme tails: the median avoids summarizing them with an unstable mean.</p>:<p>Fuera del eje hay {outside} estimaciones 2SLS; se conservan en los cálculos y en el JSON. Con fuerza cero no hay identificación poblacional, y el estimador puede tener colas extremas: la mediana evita resumirlas mediante una media inestable.</p>}
 </Widget>;
}
