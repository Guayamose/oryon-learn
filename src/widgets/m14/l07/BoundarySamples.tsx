import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Readout,Player,useStepper} from '@/widgets/kit';
import {initial,fit,samples,boundary} from './model';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function BoundarySamples({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [count,setCount]=useState(4),points=initial.slice(0,count),stepper=useStepper(31,{interval:140,startAtEnd:true});
 const model=useMemo(()=>fit(points),[count]);
 const lines=useMemo(()=>samples(model.w,model.cov,30).map(boundary),[model]);
 const v=[1,1,1],variance=v.reduce((s,z,i)=>s+z*v.reduce((a,t,j)=>a+model.cov[i][j]*t,0),0);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Add points and play the 30 Gaussian samples from the same seed; compare the bundle with the MAP boundary.':'Añade puntos y reproduce las 30 muestras gaussianas de la misma semilla; compara el haz con la frontera MAP.'} onReset={()=>{setCount(4);stepper.reset();}} controls={<><Slider label={en?'Number of data points':'Número de datos'} value={count} min={4} max={24} step={2} onChange={setCount}/><Player locale={localeOverride} stepper={stepper} label={()=>en?`Boundaries shown: ${stepper.step}`:`Fronteras mostradas: ${stepper.step}`}/></>} readouts={<><Readout label={en?'Logit standard deviation at (1,1)':'Desviación del logit en (1,1)'} value={Math.sqrt(variance).toFixed(3)}/><Readout label={en?'Visible samples':'Muestras visibles'} value={String(stepper.step)}/></>}>
 <div style={{maxWidth:440,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} equal height={440} grid axes ariaLabel={en?'Boundaries sampled from the Gaussian posterior':'Fronteras muestreadas de la posterior gaussiana'}>
 {lines.slice(0,stepper.step).map((line,i)=><Curve key={i} points={line} color="var(--viz-1)" opacity={.5} width={1}/>)}<Curve points={boundary(model.w)} color="var(--viz-2)" width={3}/>
 {points.map((p,i)=><PointMark key={i} at={[p.x,p.y]} color={p.label?'var(--viz-1)':'var(--viz-2)'} r={4}/>)}
 </Plot></div><p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Each blue line corresponds to a weight sampled from the Laplace Gaussian; orange is the MAP boundary. The data are synthetic and nested. Adding data usually reduces uncertainty, but its effect need not be monotonic in every direction or realization.':'Cada recta azul corresponde a un peso muestreado de la gaussiana de Laplace; naranja es la frontera MAP. Los datos son sintéticos y anidados. Añadir datos suele reducir la incertidumbre, pero su efecto no tiene por qué ser monótono en cada dirección o realización.'}</p>
 </Widget>;
}
