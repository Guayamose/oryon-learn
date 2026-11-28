import {useMemo,useState} from 'react';
import {Widget,Plot,HeatmapImage,PointMark,Draggable,Slider,Segmented,Legend,Readout,rng,r2,num,useThemeTokens,type Vec2} from '@/widgets/kit';
type Mode='mahal'|'knn';
const random=rng(12);
const points=Array.from({length:36},(_,i)=>({x:r2(random.normal(0,.38)),y:r2(random.normal(0,.38)),a:-Math.PI/2+Math.PI*i/35}));
const second=Array.from({length:36},()=>[r2(1.7+random.normal(0,.4)),r2(random.normal(0,.4))] as Vec2);

/** Compara covarianza compartida y vecinos al deformar la clase izquierda. */
export default function FeatureScores({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [bend,setBend]=useState(.8);const [mode,setMode]=useState<Mode>('mahal');const [probe,setProbe]=useState<Vec2>([-1.8,0]);
 const t=useThemeTokens();
 const model=useMemo(()=>{
  const first=points.map(p=>[r2(-1.4+(1-bend)*p.x+bend*(Math.cos(p.a)-.55)),r2((1-bend)*p.y+bend*Math.sin(p.a))] as Vec2);
  const groups=[first,second], means=groups.map(g=>[g.reduce((s,p)=>s+p[0],0)/g.length,g.reduce((s,p)=>s+p[1],0)/g.length] as Vec2);
  let a=.05,b=0,c=.05;
  for(let k=0;k<2;k++)for(const p of groups[k]){const x=p[0]-means[k][0],y=p[1]-means[k][1];a+=x*x/72;b+=x*y/72;c+=y*y/72;}
  const det=a*c-b*b;
  const mahal=(x:number,y:number)=>Math.min(...means.map(m=>{const u=x-m[0],v=y-m[1];return (c*u*u-2*b*u*v+a*v*v)/det;}));
  const all=[...first,...second];
  const knn=(x:number,y:number)=>all.map(p=>(x-p[0])**2+(y-p[1])**2).sort((a,b)=>a-b)[4];
  return {first,mahal,knn};
 },[bend]);
 const f=useMemo(()=>mode==='mahal'?model.mahal:model.knn,[model,mode]);
 const color=useMemo(()=> (v:number)=>v<(mode==='mahal'?2:.05)?t.seq[3]:v<(mode==='mahal'?6:.2)?t.seq[1]:t.surface,[t,mode]);
 return <Widget layout="bottom" hint={en?"Increase curvature and change the score. Drag the point into the crescent's gap.":"Aumenta la curvatura y cambia de puntuación. Arrastra el punto al hueco de la media luna."} onReset={()=>{setBend(.8);setMode('mahal');setProbe([-1.8,0]);}} controls={<><Segmented label={en?"Distance":"Distancia"} value={mode} onChange={setMode} options={[{value:'mahal',label:'Mahalanobis'},{value:'knn',label:en?'5 neighbors':'5 vecinos'}]}/><Slider label={en?"Curvature":"Curvatura"} value={bend} min={0} max={1} step={.1} onChange={setBend}/></>} readouts={<><Readout label={en?"Minimum Mahalanobis²":"Mahalanobis² mínimo"} value={num(model.mahal(...probe),2)}/><Readout label={en?"Distance² to fifth neighbor":"Distancia² al quinto vecino"} value={num(model.knn(...probe),2)}/></>}>
 <Legend items={[{label:en?'Class 1':'Clase 1',color:'var(--viz-1)',kind:'dot'},{label:en?'Class 2':'Clase 2',color:'var(--viz-8)',kind:'dot'},{label:en?'Query':'Consulta',color:'var(--viz-5)',kind:'dot'}]}/>
 <div style={{maxWidth:480,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} ariaLabel={en?"Distances in feature space":"Distancias en el espacio de características"}><HeatmapImage f={f} color={color} resolution={45} opacity={.5}/>{model.first.map((p,i)=><PointMark key={'a'+i} at={p} color="var(--viz-1)" r={4}/>)}{second.map((p,i)=><PointMark key={'b'+i} at={p} color="var(--viz-8)" r={4}/>)}<Draggable name={en?"Query":"Consulta"} value={probe} onChange={setProbe} constrain={p=>[Math.max(-3,Math.min(3,p[0])),Math.max(-3,Math.min(3,p[1]))]} color="var(--viz-5)" r={7}/></Plot></div>
 <p>{en?"Color indicates proximity under each rule, with different scales. Shared covariance is regularized by adding 0.05 to the diagonal; neighbors use Euclidean distance in this plane.":"El color indica proximidad bajo cada regla, con escalas distintas. La covarianza común se regulariza sumando 0.05 a la diagonal; los vecinos usan distancia euclídea en este plano."}</p>
 </Widget>;
}
