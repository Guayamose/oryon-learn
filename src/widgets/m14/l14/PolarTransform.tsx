import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,Plot,PointMark,Curve,Legend} from '@/widgets/kit';
import {polar,ellipse,eigmin} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function PolarTransform({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [s,setS]=useState(.6),r=useMemo(()=>polar(s),[s]),valid=eigmin(r.res.cov)>=-1e-10,extent=Math.max(5,2.448*4*s+.5);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Increase angular uncertainty and compare the cloud with moment approximations.':'Aumenta la incertidumbre angular y compara la nube con las aproximaciones de momentos.'} onReset={()=>setS(.6)} controls={<Slider label={en?'Bearing standard deviation (rad)':'Desviación del rumbo (rad)'} min={.05} max={1.3} step={.05} value={s} onChange={setS}/>} readouts={<><Readout label={en?'Exact mean x':'Media x exacta'} value={r.exactMean.toFixed(3)}/><Readout label={en?'Linearized mean x':'Media x linealizada'} value={r.ekfMean[0].toFixed(3)}/><Readout label={en?'Unscented mean x':'Media x unscented'} value={r.res.mean[0].toFixed(3)}/><Readout label={en?'UKF covariance valid':'Covarianza UKF válida'} value={valid?(en?'yes':'sí'):'no'}/></>}>
 <div style={{maxWidth:520,margin:'auto'}}><Plot x={[-2,6]} y={[-extent,extent]} height={340} grid axes xLabel="x" yLabel="y" ariaLabel={en?'Transformed polar cloud and moment ellipses':'Nube polar transformada y elipses de momentos'}>{r.cloud.map((p,i)=><PointMark key={i} at={p} color="var(--ink-3)" r={2}/>)}<Curve points={ellipse(r.ekfMean,r.ekfP)} color="var(--viz-2)" dashed width={2}/>{valid&&<Curve points={ellipse(r.res.mean,r.res.cov)} color="var(--viz-1)" width={3}/>}<PointMark at={[r.exactMean,0]} color="var(--viz-5)" r={5}/></Plot></div>
 <Legend items={[{label:en?'500 samples':'500 muestras',color:'var(--ink-3)',kind:'dot'},{label:'EKF 95 %',color:'var(--viz-2)',kind:'dash'},{label:en?'Gaussian UT 95 %':'UT 95 % gaussiano',color:'var(--viz-1)',kind:'line'},{label:en?'exact mean':'media exacta',color:'var(--viz-5)',kind:'dot'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Normal radius with mean 4 and standard deviation 0.25, normal bearing centered at zero; independent. Samples use seed 33. Ellipses summarize covariance, and do not necessarily contain 95 % of a transformed non-Gaussian distribution.':'Radio normal de media 4 y desviación 0.25, rumbo normal centrado en cero; independientes. Las muestras usan semilla 33. Las elipses resumen covarianza, no contienen necesariamente el 95 % de una distribución transformada no gaussiana.'}</p>
 </Widget>;
}
