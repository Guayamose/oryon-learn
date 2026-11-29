import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
type V=[number,number];
const base:V[]=[[-.6,.2],[-.3,-.5],[0,.4],[.25,-.2],[.5,.1],[.7,-.4]];
const format=(p:V)=>`(${num(p[0],2)}, ${num(p[1],2)})`;
export default function RobustAggregation(){
 const [hetero,setH]=useState(1),[mx,setX]=useState(3),[my,setY]=useState(3);const pts:V[]=[...base.map(([x,y]):V=>[x*hetero,y*hetero]),[mx,my]];
 const mean:V=[0,1].map(k=>pts.reduce((s,p)=>s+p[k],0)/pts.length) as V;
 const median:V=[0,1].map(k=>pts.map(p=>p[k]).sort((a,b)=>a-b)[3]) as V;
 const trimmed:V=[0,1].map(k=>pts.map(p=>p[k]).sort((a,b)=>a-b).slice(1,-1).reduce((a,b)=>a+b,0)/5) as V;
 const scores=pts.map((p,i)=>pts.map((v,j)=>({j,d:(v[0]-p[0])**2+(v[1]-p[1])**2})).filter(v=>v.j!==i).sort((a,b)=>a.d-b.d).slice(0,4).reduce((s,v)=>s+v.d,0));
 const index=scores.indexOf(Math.min(...scores)),krum=pts[index],X=(x:number)=>150+30*x,Y=(y:number)=>150-30*y;
 return <Widget locale="en" layout="bottom" hint="Krum assumes a bounded number of adversarial clients and additional conditions; it does not guarantee fairness under heterogeneity." onReset={()=>{setH(1);setX(3);setY(3);}}
  controls={<><Slider label="Honest heterogeneity" value={hetero} min={0} max={2} step={.1} onChange={setH}/><Slider label="Adversarial update x" value={mx} min={-4} max={4} step={.1} onChange={setX}/><Slider label="Adversarial update y" value={my} min={-4} max={4} step={.1} onChange={setY}/></>}
  readouts={<><Readout label="Mean" value={format(mean)}/><Readout label="Median" value={format(median)}/><Readout label="Trimmed mean" value={format(trimmed)}/><Readout label="Krum" value={`${format(krum)} · client ${index+1}`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Six honest artificial updates and one adversarial; the median and trimmed mean act by coordinate. Krum uses f=1 and sums the distances to the four closest neighbors.</div>
   <svg viewBox="0 0 300 300" role="img" aria-label="Updates and results of four aggregators" style={{width:'100%',maxWidth:'24rem'}}><line x1="30" y1="150" x2="270" y2="150" stroke="var(--line)"/><line x1="150" y1="30" x2="150" y2="270" stroke="var(--line)"/>{pts.map((p,i)=><circle key={i} cx={r2(X(p[0]))} cy={r2(Y(p[1]))} r="4" fill={i===6?'var(--danger-ink)':'var(--ink-2)'}/>)}{[mean,median,trimmed,krum].map((p,i)=><circle key={i} cx={r2(X(p[0]))} cy={r2(Y(p[1]))} r={6+i*1.5} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="2"/>)}</svg>
   <div>{["Mean","Median","Trimmed mean","Krum"].map((label,i)=><span key={label} style={{color:`var(--viz-${i+1})`,marginRight:'1rem',display:'inline-block'}}>◯ {label}</span>)}</div>
   <div>Gray: honest clients; red: adversarial. Krum selects one complete client update, while median and trimmed mean can combine coordinates of different clients.</div></div>
 </Widget>;
}
