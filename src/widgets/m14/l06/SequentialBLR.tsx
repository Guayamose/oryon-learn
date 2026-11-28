import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Button,Readout,Legend,rng,type Vec2} from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';
import {fit} from './lib';
const initial:Vec2[]=[[-1,-.8],[.8,1.1]],z=(()=>{const r=rng(20);return Array.from({length:8},()=>[r.normal(),r.normal()]);})();
export default function SequentialBLR({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [points,setPoints]=useState<Vec2[]>(initial),[x,setX]=useState(0),[y,setY]=useState(0);
 const state=useMemo(()=>points.length?fit(points.map(p=>[1,p[0]]),points.map(p=>p[1]),1,4):{m:[0,0],S:[[1,0],[0,1]]},[points]);
 const {m,S}=state,L00=Math.sqrt(S[0][0]),L10=S[1][0]/L00,L11=Math.sqrt(Math.max(0,S[1][1]-L10**2));
 const ellipse=(mx:number,my:number,a:number,b:number,c:number):Vec2[]=>Array.from({length:101},(_,i)=>{const t=2*Math.PI*i/100;return [mx+2.448*a*Math.cos(t),my+2.448*(b*Math.cos(t)+c*Math.sin(t))];});
 const prior=ellipse(0,0,1,0,1),post=ellipse(m[0],m[1],L00,L10,L11),last=points.at(-1);
 const add=(p:Vec2)=>setPoints(old=>old.length<20?[...old,[Math.max(-2,Math.min(2,p[0])),Math.max(-3,Math.min(3,p[1]))]]:old);
 const sample=z.map(([a,b])=>[m[0]+L00*a,m[1]+L10*a+L11*b]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Click the data chart or use sliders to add a point. Ellipses show 95 % regions of the weight Gaussian.':'Pulsa el gráfico de datos o usa los deslizadores para añadir un punto. Elipses al 95 % de la gaussiana de pesos.'} onReset={()=>{setPoints(initial);setX(0);setY(0);}} controls={<><Slider label={en?'New point x':'x del nuevo punto'} value={x} min={-2} max={2} step={.1} onChange={setX}/><Slider label={en?'New point y':'y del nuevo punto'} value={y} min={-3} max={3} step={.1} onChange={setY}/><Button onClick={()=>add([x,y])}>{en?'Add point':'Añadir punto'}</Button><Button onClick={()=>setPoints(old=>old.slice(0,-1))} disabled={!points.length}>{en?'Remove last':'Quitar último'}</Button><Button onClick={()=>setPoints([])}>{en?'Clear points':'Borrar puntos'}</Button></>} readouts={<><Readout label={en?'Observations':'Observaciones'} value={String(points.length)}/><Readout label={en?'Weight mean':'Media de pesos'} value={m.map(v=>v.toFixed(2)).join(' · ')}/><Readout label={en?'Covariance trace':'Traza de covarianza'} value={(S[0][0]+S[1][1]).toFixed(3)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 19rem),1fr))',gap:'1rem'}}>
 <div><p>{en?'Weight plane (w₀,w₁)':'Plano de pesos (w₀,w₁)'}</p><Plot x={[-3,3]} y={[-3,3]} height={260} grid axes ariaLabel={en?'Prior, posterior and last-observation band':'Prior, posterior y franja del último dato'}>
 <Curve points={prior} color="var(--ink-2)" dashed/><Curve points={post} color="var(--viz-1)" width={3}/><PointMark at={[m[0],m[1]]} color="var(--viz-1)" r={5}/>
 {last&&[-.5,.5].map((offset,i)=><Curve key={i} points={[[last[1]+offset+3*last[0],-3],[last[1]+offset-3*last[0],3]]} color="var(--viz-2)" dashed/>)}
 </Plot></div>
 <div><p>{en?'Click here to add data':'Pulsa aquí para añadir datos'}</p><Plot x={[-2,2]} y={[-3,3]} height={260} grid axes onClick={add} ariaLabel={en?'Data and posterior lines':'Datos y rectas posteriores'}>
 {sample.map((w,i)=><Curve key={i} points={[[-2,w[0]-2*w[1]],[2,w[0]+2*w[1]]]} color="var(--viz-5)" width={1} opacity={.45}/>)}<Curve points={[[-2,m[0]-2*m[1]],[2,m[0]+2*m[1]]]} color="var(--viz-1)" width={3}/>{points.map((p,i)=><PointMark key={i} at={p} color="var(--viz-2)" r={5}/>)}
 </Plot></div></div><Legend items={[{label:en?'weight prior and posterior':'prior y posterior de pesos',color:'var(--viz-1)',kind:'line'},{label:en?'last-observation band: ±1 standard deviation':'franja del último dato: ±1 desviación',color:'var(--viz-2)',kind:'dash'},{label:en?'sampled lines':'rectas muestreadas',color:'var(--viz-5)',kind:'line'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Prior N(0,I), noise standard deviation 0.5 and model y=w₀+w₁x. The two initial points are synthetic and editable; lines use eight normal samples with a fixed seed. The band is the likelihood of the last point, not a posterior region.':'Prior N(0,I), ruido con desviación 0.5 y modelo y=w₀+w₁x. Los dos puntos iniciales son sintéticos y editables; las rectas usan ocho muestras normales con semilla fija. La franja es de la verosimilitud del último punto, no una región posterior.'}</p>
 </Widget>;
}
