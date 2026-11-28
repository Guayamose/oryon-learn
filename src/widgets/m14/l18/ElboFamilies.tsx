import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Contours, Segment, PointMark, Segmented, Readout, Legend, num } from '@/widgets/kit';
import data from './banana_results.json';
import {useWidgetLocale} from '@/widgets/kit/locale';

type Family = 'mean_field' | 'full' | 'mixture';
const LEVELS=[0.2,0.5,0.8];
/** Contornos de la posterior multiplicativa y aproximaciones optimizadas fuera del navegador. */
export default function ElboFamilies({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [family,setFamily]=useState<Family>('mean_field');
  const item=data.families.find(f=>f.name===family)!;
  const p=useMemo(() => {
    const m=Math.sqrt(data.observation-data.noise**2);
    const maxLog=-(m*m)-(data.observation-m*m)**2/(2*data.noise**2);
    return (a:number,b:number) => Math.exp(-.5*(a*a+b*b)-(data.observation-a*b)**2/(2*data.noise**2)-maxLog);
  },[]);
  const q=useMemo(() => {
    const [[v1,c],[,v2]]=item.cov;
    const det=v1*v2-c*c;
    const raw=(a:number,b:number)=>item.means.reduce((s,m)=>{
      const x=a-m[0],y=b-m[1]; return s+Math.exp(-.5*(v2*x*x-2*c*x*y+v1*y*y)/det);
    },0)/item.means.length;
    const peak=Math.max(...item.means.map(m=>raw(m[0],m[1])));
    return (a:number,b:number)=>raw(a,b)/peak;
  },[item]);
  return <Widget locale={localeOverride} hint={en?'Change family and compare relative contours and ELBO gap. All three solutions come from the optimization documented in the lesson.':'Cambia de familia y compara contornos relativos y brecha de ELBO. Las tres soluciones proceden de la optimización documentada en la lección.'} onReset={() => setFamily('mean_field')}
    controls={<Segmented label={en?'Variational family':'Familia variacional'} value={family} onChange={setFamily} options={[{value:'mean_field',label:en?'Mean field':'Campo medio'},{value:'full',label:en?'Full Gaussian':'Gaussiana completa'},{value:'mixture',label:en?'Two-component mixture':'Mezcla de dos'}]} />}
    readouts={<><Readout label={en?'log evidence':'log evidencia'} value={num(data.logZ,3)} /><Readout label="ELBO" value={num(item.elbo,3)} /><Readout label={en?'Approximate KL gap':'Brecha KL aproximada'} value={num(item.kl,3)} /></>}>
    <Legend items={[{label:'Posterior p',color:'var(--ink-2)',kind:'line'},{label:en?'Approximation q':'Aproximación q',color:'var(--viz-5)',kind:'line'}]} />
    <div style={{maxWidth:400,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} equal ariaLabel={en?'Multiplicative posterior and variational family contours':'Contornos de posterior multiplicativa y familia variacional'}>
      <Contours f={p} levels={LEVELS} color="var(--ink-2)" resolution={100} /><Contours f={q} levels={LEVELS} color="var(--viz-5)" resolution={100} width={2} />
    </Plot></div>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',padding:'0.5rem'}}>{en?'Contours at 20 %, 50 % and 80 % of each density maximum, not probability regions.':'Contornos al 20 %, 50 % y 80 % del máximo de cada densidad, no regiones de probabilidad.'}</div>
    <Legend items={[{label:'ELBO',color:'var(--viz-5)',kind:'dot'},{label:en?'KL gap':'Brecha KL',color:'var(--viz-5)',kind:'line'},{label:en?'log evidence':'log evidencia',color:'var(--ink-2)',kind:'dot'}]} />
    <Plot x={[-5,-2.5]} y={[0,1]} equal={false} height={85} grid={false} axes={false} ticks={false} ariaLabel={en?'ELBO plus KL reaches log evidence':'ELBO más KL llega a log evidencia'}>
      <Segment from={[item.elbo,0.5]} to={[data.logZ,0.5]} color="var(--viz-5)" width={4} />
      <PointMark at={[item.elbo,0.5]} color="var(--viz-5)" r={5} /><PointMark at={[data.logZ,0.5]} color="var(--ink-2)" r={5} />
    </Plot>
  </Widget>;
}
