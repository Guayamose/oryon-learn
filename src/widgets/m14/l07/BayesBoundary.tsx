import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Draggable,Select,Slider,Readout} from '@/widgets/kit';
import {initial,fit,prediction,contours,type Point} from './model';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function BayesBoundary({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [points,setPoints]=useState<Point[]>(initial.slice(0,8)),[mode,setMode]=useState('bayes'),[alpha,setAlpha]=useState(1);
 const model=useMemo(()=>fit(points,alpha),[points,alpha]);
 const lines=useMemo(()=>[.1,.5,.9].map(level=>contours((x,y)=>prediction(x,y,model.w,model.cov,mode==='bayes'),level)),[model,mode]);
 const pMap=prediction(3,0,model.w,model.cov,false),pBayes=prediction(3,0,model.w,model.cov,true);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Drag the eight data points and switch between MAP contours and the approximate predictive distribution. Contour levels are 0.1, 0.5 and 0.9.':'Arrastra los ocho datos y cambia entre los contornos MAP y la predictiva aproximada. Las líneas de nivel son 0.1, 0.5 y 0.9.'} onReset={()=>{setPoints(initial.slice(0,8));setMode('bayes');setAlpha(1);}} controls={<><Select label={en?'Predictive':'Predictiva'} value={mode} onChange={setMode} options={[{value:'map',label:en?'MAP only':'Solo MAP'},{value:'bayes',label:'Laplace + probit'}]}/><Slider label={en?'Prior precision':'Precisión del prior'} value={alpha} min={.2} max={4} step={.2} onChange={setAlpha}/></>} readouts={<><Readout label={en?'P(class 1) MAP at (3,0)':'P(clase 1) MAP en (3,0)'} value={pMap.toFixed(3)}/><Readout label={en?'P(class 1) moderated at (3,0)':'P(clase 1) moderada en (3,0)'} value={pBayes.toFixed(3)}/></>}>
 <div style={{maxWidth:440,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} equal height={440} grid axes ariaLabel={en?'Logistic contours and draggable training points':'Contornos logísticos y puntos de entrenamiento arrastrables'}>
 {lines.map((segments,i)=>segments.map((p,j)=><Curve key={`${i}-${j}`} points={p} color={['var(--viz-2)','var(--ink-2)','var(--viz-1)'][i]} width={i===1?2.5:1.5} dashed={i===0}/>))}
 {points.map((p,i)=><Draggable key={i} value={[p.x,p.y]} name={en?`data point ${i+1}, class ${p.label}`:`dato ${i+1}, clase ${p.label}`} label={String(p.label)} labelOffset={[9,-9]} color={p.label?'var(--viz-1)':'var(--viz-2)'} r={6} constrain={v=>[Math.max(-3,Math.min(3,v[0])),Math.max(-3,Math.min(3,v[1]))]} onChange={v=>setPoints(old=>old.map((q,j)=>j===i?{...q,x:v[0],y:v[1]}:q))}/>)}
 </Plot></div><p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Synthetic data from two clouds, with fixed generator and seed. Contours: 0.1 dashed, 0.5 thick solid, 0.9 thin solid; each draggable point is labeled with its class, 0 or 1. The intercept is fitted with the same prior as the weights. The predictive distribution is an approximation, not a guarantee of out-of-distribution calibration.':'Datos sintéticos de dos nubes, generador y semilla fijos. Contornos: 0.1 discontinuo, 0.5 continuo grueso, 0.9 continuo fino; cada punto arrastrable lleva su clase, 0 o 1. Se ajusta el intercepto con el mismo prior que los pesos. La predictiva es una aproximación, no una garantía de calibración fuera de distribución.'}</p>
 </Widget>;
}
