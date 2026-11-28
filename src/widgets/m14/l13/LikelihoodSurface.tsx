import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {nile} from './nile-assets';
import {local} from './lib';
import {Surface} from './Surface';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function LikelihoodSurface({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [lq,setQ]=useState(-1.6),[lr,setR]=useState(0),fit=local(nile,Math.exp(lq),Math.exp(lr),10,100);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Click a cell or use the sliders to compare smoothing and evidence for q and r.':'Pulsa una celda o usa los deslizadores para comparar el suavizado y la evidencia de q y r.'} onReset={()=>{setQ(-1.6);setR(0);}} controls={<><Slider label="log q" min={-5} max={1} step={.05} value={lq} onChange={setQ}/><Slider label="log r" min={-2} max={2} step={.05} value={lr} onChange={setR}/></>} readouts={<><Readout label="q" value={Math.exp(lq).toFixed(3)}/><Readout label="r" value={Math.exp(lr).toFixed(3)}/><Readout label={en?'Log likelihood':'Log-verosimilitud'} value={fit.ll.toFixed(3)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 19rem),1fr))',gap:'1rem'}}><div><Surface selected={[lq,lr]} onSelect={(a,b)=>{setQ(a);setR(b);}}/><p style={{fontSize:'.85rem',color:'var(--ink-2)'}}>{en?'Deeper blue indicates greater log likelihood; the grid has 25×25 cells.':'Azul más intenso indica mayor log-verosimilitud; la rejilla tiene 25×25 celdas.'}</p></div>
 <LineChart height={250} x={{label:en?'year':'año'}} y={{label:en?'flow / 100':'caudal / 100'}} series={[{name:en?'Observed Nile':'Nilo observado',points:nile.map((x,i)=>[1871+i,x] as [number,number]),color:'var(--ink-3)'},{name:en?'Smoothed level':'Nivel suavizado',points:fit.sm.map((x,i)=>[1871+i,x] as [number,number]),color:'var(--viz-1)'}]}/></div>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Annual Nile flow at Aswan, 1871 to 1970, statsmodels nile dataset divided by 100. Initial prior N(10,100) on this scale; q and r are variances on the transformed scale.':'Caudal anual del Nilo en Asuán, 1871 a 1970, conjunto nile de statsmodels, dividido por 100. Prior inicial N(10,100) en esta escala; q y r son varianzas en la escala transformada.'}</p>
 </Widget>;
}
