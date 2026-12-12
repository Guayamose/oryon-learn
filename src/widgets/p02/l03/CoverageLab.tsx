import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Toggle, Readout, rng } from '@/widgets/kit';
import type { Locale } from '@/lib/i18n';

type Row={x:number,t:number,y:number,bin:number,fold:number};
type Result={theta:number,se:number,covered:boolean};

function experiment(n:number,complexity:'linear'|'nonlinear',cross:boolean,orthogonal:boolean,seed:number):Result{
 const random=rng(seed);const rows:Row[]=[];
 for(let i=0;i<n;i++){
  const x=2*random.uniform()-1,m=.7*x,g=x+(complexity==='nonlinear'?.7*Math.sin(5*x):0);
  const t=m+random.normal(),y=t+g+random.normal();
  rows.push({x,t,y,bin:Math.min(11,Math.floor((x+1)*6)),fold:i%2});
 }
 const groups=Array.from({length:2},()=>Array.from({length:12},()=>({count:0,t:0,y:0})));
 for(const a of rows){const b=groups[a.fold][a.bin];b.count++;b.t+=a.t;b.y+=a.y;}
 const estimate=(row:Row,which:'t'|'y')=>{
  const cells=cross?[groups[1-row.fold][row.bin]]:[groups[0][row.bin],groups[1][row.bin]];
  const total=cells.reduce((s,a)=>s+a.count,0);
  if(total)return cells.reduce((s,a)=>s+a[which],0)/total;
  const fallback=rows.filter(a=>!cross||a.fold!==row.fold);
  return fallback.reduce((s,a)=>s+a[which],0)/fallback.length;
 };
 const v=rows.map(r=>r.t-(orthogonal?estimate(r,'t'):0));
 const u=rows.map(r=>r.y-estimate(r,'y'));
 const den=v.reduce((s,a)=>s+a*a,0)/n;
 const theta=v.reduce((s,a,i)=>s+a*u[i],0)/n/den;
 const se=Math.sqrt(v.reduce((s,a,i)=>s+(a*(u[i]-theta*a))**2,0)/n/n)/den;
 return {theta,se,covered:Math.abs(theta-1)<=1.96*se};
}

export default function CoverageLab({ locale = 'es' }: { locale?: Locale }){
 const english=locale==='en';
 const [n,setN]=useState('300'),[complexity,setComplexity]=useState<'linear'|'nonlinear'>('linear');
 const [cross,setCross]=useState(true),[orthogonal,setOrthogonal]=useState(true),[count,setCount]=useState(40);
 const all=useMemo(()=>Array.from({length:100},(_,i)=>experiment(Number(n),complexity,cross,orthogonal,201+i)),[n,complexity,cross,orthogonal]);
 const rows=all.slice(0,count),coverage=rows.filter(r=>r.covered).length/count;
 const visible=rows.slice(-20),left=.1,right=1.9,px=(x:number)=>Math.round((Math.max(0,Math.min(1,(x-left)/(right-left)))*520+70)*100)/100;
 return <Widget layout="bottom" hint={english?'Browser-generated experiment: two alternating folds, nuisance regressions in 12 X bins, and normal noise. The vertical line is the true effect 1; the latest 20 intervals are shown. It does not use the lab’s LightGBM runs.':'Experimento generado en el navegador: dos pliegues alternos, regresiones auxiliares por 12 intervalos de X y ruido normal. La línea vertical es el efecto verdadero 1; se muestran los últimos 20 intervalos. No usa las ejecuciones de LightGBM del laboratorio.'} onReset={()=>{setN('300');setComplexity('linear');setCross(true);setOrthogonal(true);setCount(40);}} controls={<><Select label={english?'Sample size':'Tamaño por muestra'} value={n} options={[{value:'100',label:'100'},{value:'300',label:'300'},{value:'1000',label:'1000'}]} onChange={setN}/><Select label={english?'Confounder':'Confusor'} value={complexity} options={[{value:'linear',label:english?'Linear':'Lineal'},{value:'nonlinear',label:english?'Nonlinear':'No lineal'}]} onChange={setComplexity}/><Toggle label="Cross-fitting" checked={cross} onChange={setCross}/><Toggle label={english?'Residualize treatment':'Residualizar tratamiento'} checked={orthogonal} onChange={setOrthogonal}/><Slider label={english?'Cumulative simulations':'Simulaciones acumuladas'} value={count} min={10} max={100} step={10} onChange={setCount}/></>} readouts={<><Readout label={english?'Observed coverage':'Cobertura observada'} value={`${(100*coverage).toFixed(1)} %`}/><Readout label={english?'Intervals':'Intervalos'} value={String(count)}/><Readout label={english?'True effect':'Efecto verdadero'} value="1"/></>}>
 <svg viewBox="0 0 640 420" role="img" aria-label={english?'Latest twenty intervals; solid lines with circles contain the true effect, dashed lines with squares do not':'Últimos veinte intervalos; líneas continuas con círculos contienen el efecto verdadero, líneas discontinuas con cuadrados no lo contienen'} style={{width:'100%',height:'auto',maxHeight:420}}>
  <line x1={px(1)} x2={px(1)} y1="15" y2="375" stroke="var(--ink-muted)" strokeDasharray="5 5"/>
  {visible.map((r,i)=>{const y=25+i*17,lo=r.theta-1.96*r.se,hi=r.theta+1.96*r.se;return <g key={i}><line x1={px(lo)} x2={px(hi)} y1={y} y2={y} stroke={r.covered?'var(--viz-1)':'var(--viz-2)'} strokeWidth="3" strokeDasharray={r.covered?undefined:'6 4'}/>{r.covered?<circle cx={px(r.theta)} cy={y} r="5" fill="var(--viz-1)"/>:<rect x={px(r.theta)-5} y={y-5} width="10" height="10" fill="var(--viz-2)"/>}</g>})}
  {[.1,.5,1,1.5,1.9].map(x=><text key={x} x={px(x)} y="400" textAnchor="middle" fill="var(--ink-muted)" fontSize="22">{x}</text>)}
 </svg><p>{english?'Solid line and circle: contains 1; dashed line and square: does not. Endpoints outside the axis are drawn at its edge. Coverage uses all cumulative intervals, not only the 20 visible.':'Línea continua y círculo: contiene 1; línea discontinua y cuadrado: no lo contiene. Los extremos fuera del eje se dibujan en su borde. La cobertura usa todos los intervalos acumulados, no solo los 20 visibles.'}</p>
 </Widget>;
}
