import {useMemo} from 'react';
import {useNarrow} from '@/widgets/kit';
export type MapPoint={name:string;parameters:number;k:number;mean_estimated_flops:number;pilot_flops?:number};
export type Fit={coefficients:number[];parameter_range:[number,number];k_range:[number,number];rmse_raw_accuracy:number};

/** Mapa interpolado sin rellenar por encima de los puntos observados. */
export default function FrontierMap({points,fit,budget,locale='es'}:{points:MapPoint[];fit:Fit;budget:number;locale?:'es'|'en'}){
 const en=locale==='en';
 const narrow=useNarrow();
 const map=useMemo(()=>{
  const sizes=Array.from(new Set(points.map(p=>p.parameters))).sort((a,b)=>a-b);
  if(sizes.length<2)return null;
  const minN=sizes[0],maxN=sizes[sizes.length-1],minK=Math.min(...points.map(p=>p.k));
  const caps=sizes.map(n=>Math.max(...points.filter(p=>p.parameters===n).map(p=>p.k)));
  const maxK=Math.max(...caps);if(minK<=0||maxK<=minK)return null;
  const x0=54,x1=490,y0=18,y1=195,nx=20,ny=12;
  const logN=(n:number)=>(Math.log(n)-Math.log(minN))/(Math.log(maxN)-Math.log(minN));
  const logK=(k:number)=>(Math.log(k)-Math.log(minK))/(Math.log(maxK)-Math.log(minK));
  const px=(n:number)=>x0+(x1-x0)*logN(n),py=(k:number)=>y1-(y1-y0)*logK(k);
  function upper(n:number){
   let j=0;while(j<sizes.length-2&&n>sizes[j+1])j++;
   const a=sizes[j],b=sizes[j+1],t=(Math.log(n)-Math.log(a))/(Math.log(b)-Math.log(a));
   return Math.exp(Math.log(caps[j])*(1-t)+Math.log(caps[j+1])*t);
  }
  const cells:{x:number;y:number;p:number}[]=[];
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
   const n=Math.exp(Math.log(minN)+(i+.5)/nx*(Math.log(maxN)-Math.log(minN)));
   const k=Math.exp(Math.log(minK)+(j+.5)/ny*(Math.log(maxK)-Math.log(minK)));
   if(k>upper(n))continue;
   const a=Math.log(n/1e9),b=Math.log(k),c=fit.coefficients;
   cells.push({x:x0+i*(x1-x0)/nx,y:y1-(j+1)*(y1-y0)/ny,p:1/(1+Math.exp(-(c[0]+c[1]*a+c[2]*b+c[3]*a*b)))});
  }
  const tokens=points.map(p=>(p.mean_estimated_flops-(p.pilot_flops??0))/(2*p.parameters*p.k))
   .filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b);
  const med=tokens[Math.floor(tokens.length/2)],pilot=points[0].pilot_flops??0,line:number[][]=[];
  if(med&&10**budget>pilot)for(let i=0;i<=100;i++){
   const n=Math.exp(Math.log(minN)+i/100*(Math.log(maxN)-Math.log(minN)));
   const k=(10**budget-pilot)/(2*n*med);
   if(k>=minK&&k<=upper(n))line.push([px(n),py(k)]);
  }
  return {sizes,minK,maxK,x0,x1,y0,y1,nx,ny,cells,line,px,py,med,pilot};
 },[points,fit,budget]);
 if(!map)return <p>{en ? "Not enough points to interpolate this group." : "No hay suficientes puntos para interpolar este grupo."}</p>;
 return <div style={{padding:'0 1rem'}}>
  <p style={{marginBottom:0,color:'var(--ink-2)'}}>{en ? "Samples per problem" : "Muestras por problema"}</p>
  <svg viewBox="0 0 540 238" role="img" aria-label={en ? "Fitted accuracy, observed points, and approximate equal-budget line" : "Acierto ajustado, puntos observados y línea aproximada de igual presupuesto"} style={{width:'100%',maxWidth:720}}>
   {map.cells.map((c,i)=><rect key={i} x={c.x} y={c.y} width={(map.x1-map.x0)/map.nx+.5} height={(map.y1-map.y0)/map.ny+.5} fill="var(--viz-1)" opacity={.08+.75*c.p}/>)}
   <rect x={map.x0} y={map.y0} width={map.x1-map.x0} height={map.y1-map.y0} fill="none" stroke="var(--ink-2)"/>
   {map.line.length>1&&<polyline points={map.line.map(p=>p.join(',')).join(' ')} fill="none" stroke="var(--viz-3)" strokeWidth="3" strokeDasharray="6 3"/>}
   {points.map((p,i)=><circle key={i} cx={map.px(p.parameters)} cy={map.py(p.k)} r="3" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.2"/>)}
   {map.sizes.map(n=><text key={n} x={map.px(n)} y="215" textAnchor="middle" fontSize={narrow?20:11} fill="currentColor">{points.find(p=>p.parameters===n)?.name}</text>)}
   {[1,2,4,8,16,32].filter(k=>k>=map.minK&&k<=map.maxK).map(k=><text key={k} x="47" y={map.py(k)+5} textAnchor="end" fontSize={narrow?20:11} fill="currentColor">{k}</text>)}
   <text x="270" y="237" textAnchor="middle" fontSize={narrow?20:11} fill="currentColor">{narrow ? (en ? 'Model size (log)' : 'Tamaño del modelo (log)') : (en ? 'Model size (logarithmic scale)' : 'Tamaño del modelo (escala logarítmica)')}</text>
  </svg>
  <p style={{color:'var(--ink-2)'}}>{en ? <>Higher intensity means higher fitted accuracy; circles show measured configurations. The dashed line approximates equal budget with {map.med.toFixed(0)} tokens per sample{map.pilot ? " plus the pilot" : ""}; actual lengths vary. Regions beyond observed ranges by size are not colored. Descriptive RMSE: {fit.rmse_raw_accuracy.toFixed(3)}.</> : <>Mayor intensidad significa mayor acierto ajustado; los círculos son configuraciones medidas. La línea discontinua aproxima igual presupuesto con {map.med.toFixed(0)} tokens por muestra{map.pilot ? " más el sondeo" : ""}; las longitudes reales varían. No se colorea fuera del rango observado por tamaño. RMSE descriptivo: {fit.rmse_raw_accuracy.toFixed(3)}.</>}</p>
 </div>;
}
