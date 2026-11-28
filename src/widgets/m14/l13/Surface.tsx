import {grid,gridN,gridMax,coords} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const rnd=(x:number)=>Math.round(x*100)/100;
export function Surface({selected,onSelect,em,lbfgs}:{selected?:[number,number],onSelect?:(x:number,y:number)=>void,em?:number[][],lbfgs?:number[][]}){
 const en=useWidgetLocale()==='en';
 const dx=300/(gridN-1),dy=180/(gridN-1),poly=(a:number[][])=>a.map(row=>coords(Math.log(row[0]),Math.log(row[1])).map(rnd).join(',')).join(' ');
 return <svg viewBox="0 0 380 250" style={{width:'100%',height:'auto',display:'block'}} role="img" aria-label={en?'Log-likelihood surface over log q and log r':'Superficie de log-verosimilitud sobre log q y log r'}>
 <rect x="34" y="24" width="312" height="192" fill="var(--surface-2)"/>
 {grid.map(v=>{const [x,y]=coords(v.lq,v.lr),op=Math.round((.12+.88*Math.exp((v.ll-gridMax)/30))*100)/100;return <rect key={`${v.i}-${v.j}`} x={rnd(x-dx/2)} y={rnd(y-dy/2)} width={rnd(dx+.05)} height={rnd(dy+.05)} fill="var(--viz-1)" opacity={op} onClick={()=>onSelect?.(v.lq,v.lr)} style={{cursor:onSelect?'pointer':'default'}}/>;})}
 {em&&<polyline points={poly(em)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5"/>}{lbfgs&&<polyline points={poly(lbfgs)} fill="none" stroke="var(--viz-5)" strokeWidth="2.5"/>}
 {em&&em.length>0&&(()=>{const p=em[em.length-1],[x,y]=coords(Math.log(p[0]),Math.log(p[1]));return <circle cx={rnd(x)} cy={rnd(y)} r="4" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1"/>;})()}
 {lbfgs&&lbfgs.length>0&&(()=>{const p=lbfgs[lbfgs.length-1],[x,y]=coords(Math.log(p[0]),Math.log(p[1]));return <circle cx={rnd(x)} cy={rnd(y)} r="3" fill="var(--viz-5)" stroke="var(--surface)" strokeWidth="1"/>;})()}
 {selected&&(()=>{const [x,y]=coords(...selected);return <circle cx={rnd(x)} cy={rnd(y)} r="5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2"/>;})()}
 <text x="190" y="244" textAnchor="middle" fill="var(--ink-2)" fontSize="12">log q</text><text x="8" y="120" transform="rotate(-90 8 120)" textAnchor="middle" fill="var(--ink-2)" fontSize="12">log r</text>
 <text x="34" y="232" fill="var(--ink-2)" fontSize="10">−5</text><text x="333" y="232" fill="var(--ink-2)" fontSize="10">1</text><text x="16" y="214" fill="var(--ink-2)" fontSize="10">−2</text><text x="22" y="33" fill="var(--ink-2)" fontSize="10">2</text>
 </svg>;
}
