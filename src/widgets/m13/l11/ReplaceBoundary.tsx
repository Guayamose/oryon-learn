import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Slider, Readout, num} from '@/widgets/kit';
type Point={x:number,y:number,label:number};
const points:Point[]=Array.from({length:16},(_,i)=>{const a=2*Math.PI*i/16,x=.78*Math.cos(a),y=.78*Math.sin(a);return {x,y,label:x+.3*y>=0?1:-1};});
function solve(rows:Point[],lambda:number){let w=[0,0];for(let it=0;it<250;it++){const g=[2*lambda*w[0],2*lambda*w[1]];for(const p of rows){const v=-p.label/(1+Math.exp(p.label*(w[0]*p.x+w[1]*p.y)));g[0]+=v*p.x/rows.length;g[1]+=v*p.y/rows.length;}w=[w[0]-.5*g[0],w[1]-.5*g[1]];}return w;}
export default function ReplaceBoundary({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [lambda,setLambda]=useState(.1),[x,setX]=useState(.2),[y,setY]=useState(.5),r=Math.max(1,Math.hypot(x,y)),replacement={x:x/r,y:y/r,label:points[0].label},after=[replacement,...points.slice(1)],a=solve(points,lambda),b=solve(after,lambda);
 let change=0;for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){const u=i/10,v=j/10;if(u*u+v*v<=1)for(const label of [-1,1]){const loss=(w:number[])=>Math.log1p(Math.exp(-label*(w[0]*u+w[1]*v)));change=Math.max(change,Math.abs(loss(a)-loss(b)));}}
 const line=(w:number[])=>{const m=Math.hypot(...w)||1;return [200-150*w[1]/m,150+150*w[0]/m,200+150*w[1]/m,150-150*w[0]/m];},l1=line(a),l2=line(b);
 return <Widget locale={locale} onReset={()=>{setLambda(.1);setX(.2);setY(.5);}} hint={tr("La logística se resuelve por 250 pasos de gradiente. La diferencia máxima se mide en una rejilla finita; la cota es para el minimizador exacto. El punto sustituto se proyecta a la bola unidad.", "Logistic regression is solved with 250 gradient steps. The maximum difference is measured on a finite grid; the bound is for the exact minimizer. The replacement point is projected onto the unit ball.")}
 controls={<><Slider label="λ" min={.02} max={.5} step={.02} value={lambda} onChange={setLambda} format={v=>num(v,2)}/><Slider label={tr("Nueva coordenada x", "New x coordinate")} min={-1} max={1} step={.1} value={x} onChange={setX} format={v=>num(v,1)}/><Slider label={tr("Nueva coordenada y", "New y coordinate")} min={-1} max={1} step={.1} value={y} onChange={setY} format={v=>num(v,1)}/></>}
 readouts={<><Readout label={tr("Cambio máximo en rejilla", "Maximum change on grid")} value={num(change,3)} emphasis/><Readout label={tr("Cota conservadora 2/(λn)", "Conservative bound 2/(λn)")} value={num(2/(lambda*16),3)}/></>}>
 <svg viewBox="0 0 400 300" style={{width:'100%',maxHeight:300}} role="img" aria-label={tr("Fronteras logísticas antes y después de sustituir un punto", "Logistic boundaries before and after replacing a point")}><circle cx="200" cy="150" r="140" fill="none" stroke="var(--viz-axis)"/><line x1={l1[0]} y1={l1[1]} x2={l1[2]} y2={l1[3]} stroke="var(--viz-1)" strokeWidth="3"/><line x1={l2[0]} y1={l2[1]} x2={l2[2]} y2={l2[3]} stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="8 5"/>{points.slice(1).map((p,i)=><circle key={i} cx={200+140*p.x} cy={150-140*p.y} r="5" fill={p.label>0?'var(--viz-1)':'var(--viz-3)'}/>)}<circle cx={200+140*points[0].x} cy={150-140*points[0].y} r="8" fill="none" stroke="var(--viz-1)" strokeWidth="3"/><circle cx={200+140*replacement.x} cy={150-140*replacement.y} r="8" fill="var(--viz-2)"/></svg><p style={{color:'var(--ink-2)',fontSize:13}}>{tr("Línea azul: antes; naranja discontinua: después. Círculo hueco: punto original; círculo naranja: sustituto.", "Blue line: before; dashed orange: after. Hollow circle: original point; orange circle: replacement.")}</p>
 </Widget>;
}
