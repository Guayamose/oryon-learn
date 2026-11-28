import {useState} from 'react';
import {Widget,LineChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './ensemble.json';
type Density='hueco'|'denso';type Noise='bajo'|'ruido';
export default function EnsembleParts({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [density,setDensity]=useState<Density>('hueco'),[noise,setNoise]=useState<Noise>('bajo');
 const r=data.states[`${density}-${noise}` as keyof typeof data.states];
 const series=[{name:(en ? 'Mean aleatoric variance' : 'Varianza aleatoria media'),color:'var(--viz-1)',points:data.grid.map((x,i)=>[x,r.aleatoric[i]] as [number,number])},{name:(en ? 'Dispersion of means' : 'Dispersión de medias'),color:'var(--viz-2)',points:data.grid.map((x,i)=>[x,r.epistemic[i]] as [number,number])}];
 const hole=r.epistemic.reduce((a,v,i)=>a+(Math.abs(data.grid[i])<.5?v:0),0)/data.grid.filter(x=>Math.abs(x)<.5).length;
 const noisyRegion=r.aleatoric.reduce((a,v,i)=>a+(data.grid[i]>1&&data.grid[i]<1.8?v:0),0)/data.grid.filter(x=>x>1&&x<1.8).length;
 return <Widget locale={locale} layout="bottom" hint={en ? "Five networks trained on resampled synthetic data each predict mean and variance. The first curve averages predicted variances and the second measures disagreement. These are estimates, not a guaranteed separation." : "Cinco redes entrenadas con remuestreo de datos sintéticos; cada una predice media y varianza. La primera curva promedia varianzas predichas y la segunda mide desacuerdo. Son estimaciones, no una separación garantizada."} onReset={()=>{setDensity('hueco');setNoise('bajo')}} controls={<><Segmented label={en ? "Data in center" : "Datos en el centro"} value={density} onChange={setDensity} options={[{value:'hueco',label:(en ? 'Gap' : 'Hueco')},{value:'denso',label:(en ? 'Dense' : 'Densos')}]}/><Segmented label={en ? "Noise at x > 0" : "Ruido en x > 0"} value={noise} onChange={setNoise} options={[{value:'bajo',label:(en ? 'Low' : 'Bajo')},{value:'ruido',label:(en ? 'High' : 'Alto')}]}/></>} readouts={<><Readout label={en ? "Mean disagreement in center" : "Desacuerdo medio en el centro"} value={num(hole,3)}/><Readout label={en ? "Predicted noise in right region" : "Ruido predicho en zona derecha"} value={num(noisyRegion,3)}/></>}><LineChart series={series} x={{label:'x'}} y={{label:(en ? 'Variance' : 'Varianza')}} height={260}/></Widget>
}
