import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
const gs=[[3,0],[0,2],[-1,-1]];const colors=['#2879c4','#df572c','#358953'];
/** Recorte por ejemplo de tres gradientes sintéticos explícitos. */
export default function ClipGeometry(){
 const [C,setC]=useState(1),[sigma,setSigma]=useState(1);
 const clipped=gs.map(g=>{const norm=Math.hypot(...g),s=norm===0?1:Math.min(1,C/norm);return g.map(x=>x*s)});
 const avg=(xs:number[][])=>xs[0].map((_,j)=>xs.reduce((a,g)=>a+g[j],0)/xs.length);
 const orig=avg(gs),cut=avg(clipped),bias=Math.hypot(orig[0]-cut[0],orig[1]-cut[1]);
 return <Widget locale="en" layout="bottom" hint="The noise is not sampled in the figure: it shows its standard deviation per coordinate after dividing by three." onReset={()=>{setC(1);setSigma(1);}}
  controls={<><Slider label="Threshold C" value={C} min={.1} max={3} step={.1} onChange={setC}/><Slider label="Multiplier σ" value={sigma} min={0} max={3} step={.1} onChange={setSigma}/></>}
  readouts={<><Readout label="Difference between means" value={num(bias,3)}/><Readout label="Noise standard deviation per coordinate" value={num(sigma*C/3,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'1rem',alignItems:'center'}}>
   <svg viewBox="0 0 240 240" role="img" aria-label="Gradients, means and noise scale" style={{width:'100%',maxWidth:'260px'}}><circle cx="120" cy="120" r={r2(30*C)} fill="none" stroke="var(--ink-2)" strokeDasharray="4 3"/>{gs.map((g,i)=><g key={i}><line x1="120" y1="120" x2={r2(120+30*g[0])} y2={r2(120-30*g[1])} stroke={colors[i]} strokeWidth="2" strokeDasharray="3 3"/><line x1="120" y1="120" x2={r2(120+30*clipped[i][0])} y2={r2(120-30*clipped[i][1])} stroke={colors[i]} strokeWidth="5"/><text x={r2(120+30*g[0]+4)} y={r2(120-30*g[1]-4)} fill="var(--ink)" fontSize="12">{i+1}</text></g>)}<circle cx={r2(120+30*cut[0])} cy={r2(120-30*cut[1])} r={r2(10*sigma*C)} fill="none" stroke="var(--viz-5)" strokeDasharray="2 2"/><line x1="120" y1="120" x2={r2(120+30*orig[0])} y2={r2(120-30*orig[1])} stroke="var(--ink)" strokeWidth="3"/><line x1="120" y1="120" x2={r2(120+30*cut[0])} y2={r2(120-30*cut[1])} stroke="var(--viz-5)" strokeWidth="3"/></svg>
   <div>Dashed line: original gradient. Thick line: clipped. The gray circle marks C; the line of the text color shows the original mean and magenta the clipped mean. The magenta circle has radius σC/3, a coordinate scale, and does not show a random sample nor the entire noise region. Three examples and fixed denominator.</div>
  </div>
 </Widget>;
}
