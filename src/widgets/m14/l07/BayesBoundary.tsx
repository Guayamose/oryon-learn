import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Draggable,Select,Slider,Readout} from '@/widgets/kit';
import {initial,fit,prediction,contours,type Point} from './model';
export default function BayesBoundary(){
 const [points,setPoints]=useState<Point[]>(initial.slice(0,8)),[mode,setMode]=useState('bayes'),[alpha,setAlpha]=useState(1);
 const model=useMemo(()=>fit(points,alpha),[points,alpha]);
 const lines=useMemo(()=>[.1,.5,.9].map(level=>contours((x,y)=>prediction(x,y,model.w,model.cov,mode==='bayes'),level)),[model,mode]);
 const pMap=prediction(3,0,model.w,model.cov,false),pBayes=prediction(3,0,model.w,model.cov,true);
 return <Widget layout="bottom" hint="Arrastra los ocho datos y cambia entre los contornos MAP y la predictiva aproximada. Las líneas de nivel son 0.1, 0.5 y 0.9." onReset={()=>{setPoints(initial.slice(0,8));setMode('bayes');setAlpha(1);}} controls={<><Select label="Predictiva" value={mode} onChange={setMode} options={[{value:'map',label:'Solo MAP'},{value:'bayes',label:'Laplace + probit'}]}/><Slider label="Precisión del prior" value={alpha} min={.2} max={4} step={.2} onChange={setAlpha}/></>} readouts={<><Readout label="P(clase 1) MAP en (3,0)" value={pMap.toFixed(3)}/><Readout label="P(clase 1) moderada en (3,0)" value={pBayes.toFixed(3)}/></>}>
 <div style={{maxWidth:440,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} equal height={440} grid axes ariaLabel="Contornos logísticos y puntos de entrenamiento arrastrables">
 {lines.map((segments,i)=>segments.map((p,j)=><Curve key={`${i}-${j}`} points={p} color={['var(--viz-2)','var(--ink-2)','var(--viz-1)'][i]} width={i===1?2.5:1.5}/>))}
 {points.map((p,i)=><Draggable key={i} value={[p.x,p.y]} name={`dato ${i+1}, clase ${p.label}`} color={p.label?'var(--viz-1)':'var(--viz-2)'} r={6} constrain={v=>[Math.max(-3,Math.min(3,v[0])),Math.max(-3,Math.min(3,v[1]))]} onChange={v=>setPoints(old=>old.map((q,j)=>j===i?{...q,x:v[0],y:v[1]}:q))}/>)}
 </Plot></div><p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Datos sintéticos de dos nubes, generador y semilla fijos. Contornos: naranja 0.1, gris 0.5, azul 0.9; puntos naranja y azul son clases 0 y 1. Se ajusta el intercepto con el mismo prior que los pesos. La predictiva es una aproximación, no una garantía de calibración fuera de distribución.</p>
 </Widget>;
}
