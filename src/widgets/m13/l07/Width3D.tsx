import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, num} from '@/widgets/kit';
type Kind='threshold'|'constant'|'all';
const cube=Array.from({length:8},(_,i)=>[i&1?1:-1,i&2?1:-1,i&4?1:-1]);
export default function Width3D({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
 const [kind,setKind]=useState<Kind>('threshold'),[angle,setAngle]=useState(35),[direction,setDirection]=useState(0);
 const sets={threshold:[[-1,-1,-1],[-1,-1,1],[-1,1,1],[1,1,1]],constant:[[-1,-1,-1],[1,1,1]],all:cube};const vectors=sets[kind];
 const dot=(a:number[],b:number[])=>a.reduce((s,x,i)=>s+x*b[i],0), best=vectors.reduce((a,b)=>dot(b,cube[direction])>dot(a,cube[direction])?b:a);
 const width=cube.reduce((s,sgn)=>s+Math.max(...vectors.map(v=>dot(v,sgn)))/3,0)/8;
 const project=(v:number[])=>{const a=angle*Math.PI/180,x=v[0]*Math.cos(a)-v[1]*Math.sin(a), y=v[0]*Math.sin(a)+v[1]*Math.cos(a);return [300+90*x,130+35*y-68*v[2]];};
 return <Widget locale={locale} onReset={()=>{setKind('threshold');setAngle(35);setDirection(0);}} hint={tr("Las coordenadas son valores de hipótesis en tres puntos. El promedio de los máximos sobre las ocho direcciones divide por n=3.", "Coordinates are hypothesis values at three points. The average of the maxima over eight directions is divided by n=3.")}
 controls={<><Segmented label={tr("Clase", "Class")} value={kind} onChange={setKind} options={[{value:'threshold',label:tr("Umbrales", "Thresholds")},{value:'constant',label:tr("Constantes", "Constants")},{value:'all',label:tr("Todas", "All")}]}/><Slider label={tr("Giro", "Rotation")} value={angle} min={0} max={180} step={5} onChange={setAngle}/><button type="button" onClick={()=>setDirection(i=>(i+1)%8)}>{tr("Siguiente dirección", "Next direction")}</button></>}
 readouts={<><Readout label={tr("Signos σ", "Signs σ")} value={cube[direction].join(', ')}/><Readout label={tr("Máximo producto / 3", "Maximum product / 3")} value={num(dot(best,cube[direction])/3,3)}/><Readout label={tr("Media exacta", "Exact mean")} value={num(width,3)} emphasis/></>}>
 <svg viewBox="140 0 320 260" style={{width:'100%',maxHeight:300}} role="img" aria-label={tr("Cubo de hipótesis con vértice óptimo y dirección de signos", "Hypothesis cube with optimal vertex and sign direction")}>{cube.flatMap((v,i)=>cube.map((w,j)=>({v,w,i,j})).filter(({w,j})=>j>i&&v.filter((x,k)=>x!==w[k]).length===1)).map(({v,w,i,j})=>{const a=project(v),b=project(w);return <line key={`${i}-${j}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--viz-axis)"/>;})}{vectors.map((v,i)=>{const p=project(v),isBest=v===best;return <circle key={i} cx={p[0]} cy={p[1]} r={isBest?9:6} fill={isBest?'var(--viz-2)':'var(--viz-1)'}/>;})}{(()=>{const o=project([0,0,0]),p=project(cube[direction]);return <line x1={o[0]} y1={o[1]} x2={p[0]} y2={p[1]} stroke="var(--viz-3)" strokeWidth="3"/>;})()}</svg><p style={{fontSize:13,color:'var(--ink-2)'}}>{tr("Puntos azules: clase; naranja: máximo en la dirección verde. La proyección gira, pero los productos se calculan en tres dimensiones.", "Blue points: class; orange: maximum in the green direction. The projection rotates, but products are computed in three dimensions.")}</p>
 </Widget>;
}
