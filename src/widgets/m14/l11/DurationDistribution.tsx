import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Toggle,Readout,LineChart} from '@/widgets/kit';
import {waiting} from './faithful';
import {nbinomProb} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const mean=waiting.reduce((a,b)=>a+b,0)/waiting.length,variance=waiting.reduce((a,b)=>a+(b-mean)**2,0)/waiting.length;
const mu=mean-1,r=mu*mu/(variance-mu),p=r/(r+mu);
const bins=Array.from({length:25},(_,i)=>({mid:i*5+2.5,real:waiting.filter(x=>x>=i*5&&x<(i+1)*5).length/waiting.length}));
const nb=bins.map((v,i)=>[v.mid,Array.from({length:5},(_,j)=>5*i+j).filter(d=>d>=1).reduce((s,d)=>s+nbinomProb(d,r,p),0)] as [number,number]);
export default function DurationDistribution({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [self,setSelf]=useState(.986),[show,setShow]=useState(true);
 const geo=bins.map((v,i)=>[v.mid,Array.from({length:5},(_,j)=>5*i+j).filter(d=>d>=1).reduce((s,d)=>s+(1-self)*self**(d-1),0)] as [number,number]);
 const l1=(curve:[number,number][])=>curve.reduce((s,v,i)=>s+Math.abs(v[1]-bins[i].real),0);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Compare real discrete waiting times with a geometric duration and an explicit duration model fitted by moments.':'Compara esperas reales discretas con una duración geométrica y un modelo de duración explícita ajustado por momentos.'} onReset={()=>{setSelf(.986);setShow(true);}} controls={<><Slider label={en?'Probability of remaining':'Probabilidad de permanecer'} value={self} min={.8} max={.995} step={.001} format={v=>v.toFixed(3)} onChange={setSelf}/><Toggle label={en?'Show negative binomial duration':'Mostrar duración binomial negativa'} checked={show} onChange={setShow}/></>} readouts={<><Readout label={en?'Actual mean (min)':'Media real (min)'} value={mean.toFixed(2)}/><Readout label={en?'Geometric mean (min)':'Media geométrica (min)'} value={(1/(1-self)).toFixed(1)}/><Readout label={en?'L1 error in displayed bins: geometric':'Error L1 en intervalos mostrados: geométrica'} value={l1(geo).toFixed(3)}/><Readout label={en?'L1 error in displayed bins: negative binomial':'Error L1 en intervalos mostrados: binomial negativa'} value={l1(nb).toFixed(3)}/></>}>
 <LineChart height={250} x={{label:en?'duration in minutes, bin center':'duración en minutos, centro del intervalo'}} y={{label:en?'proportion in 5 minutes':'proporción en 5 minutos'}} series={[{name:en?'Observed waiting times':'Esperas observadas',points:bins.map(b=>[b.mid,b.real] as [number,number]),color:'var(--viz-1)'},{name:en?'Geometric':'Geométrica',points:geo,color:'var(--viz-2)'},...(show?[{name:en?'Shifted negative binomial':'Binomial negativa desplazada',points:nb,color:'var(--viz-5)'}]:[])]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'272 measured waits between Old Faithful geyser eruptions, the R faithful dataset; they are not observed hidden states. Bins [0,5), …, [120,125), with the later tail omitted. The shifted negative binomial fits mean and variance, but does not capture all features of the bimodal distribution.':'272 esperas medidas entre erupciones del géiser Old Faithful, conjunto faithful de R; no son estados ocultos observados. Intervalos [0,5), …, [120,125), con cola posterior omitida. La binomial negativa desplazada ajusta media y varianza, no captura todos los rasgos de la distribución bimodal.'}</p>
 </Widget>;
}
