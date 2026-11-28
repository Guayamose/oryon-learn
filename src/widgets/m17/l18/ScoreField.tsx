import { useState, type PointerEvent } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

type Point = [number,number];
const annotations: Point[] = [[-.8,-.5],[.8,-.45],[.1,.8]];
const score = (s: Point, h: Point) => 1.2*Math.tanh(s[0]+.4*s[1]+h[0]-.3*h[1])-.9*Math.tanh(-.3*s[0]+s[1]+.5*h[0]+h[1]);
const px=(x:number)=>Number((200+150*x).toFixed(4)), py=(y:number)=>Number((200-150*y).toFixed(4));
export default function ScoreField({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [s,setS] = useState<Point>([.2,.2]);
  const logits=annotations.map(h=>score(s,h)); const top=Math.max(...logits);
  const exp=logits.map(x=>Math.exp(x-top)), z=exp.reduce((a,b)=>a+b,0), a=exp.map(x=>x/z);
  const c:Point=[annotations.reduce((v,h,i)=>v+a[i]*h[0],0),annotations.reduce((v,h,i)=>v+a[i]*h[1],0)];
  const drag=(e:PointerEvent<SVGSVGElement>)=>{ if(e.buttons!==1) return; const box=e.currentTarget.getBoundingClientRect(); const x=(e.clientX-box.left)*400/box.width, y=(e.clientY-box.top)*400/box.height; setS([Math.max(-1,Math.min(1,(x-200)/150)),Math.max(-1,Math.min(1,(200-y)/150))]); };
  const cells=[]; for(let row=0;row<20;row++) for(let col=0;col<20;col++) { const h:Point=[-1+(col+.5)/10,1-(row+.5)/10]; const t=(Math.tanh(score(s,h))+1)/2; cells.push(<rect key={`${row}-${col}`} x={50+15*col} y={50+15*row} width={15} height={15} fill={`rgba(30, 110, 200, ${(.05+.55*t).toFixed(3)})`}/>); }
  return <Widget locale={locale} layout="bottom" hint={tr("El fondo puntúa posibles anotaciones; los tres pesos normalizan solo los puntos marcados. Arrastra la consulta o usa los controles.", "The background scores possible annotations; the three weights normalize only the marked points. Drag the query or use the controls.")}
    onReset={()=>setS([.2,.2])} controls={<><Slider label={tr("Consulta horizontal", "Horizontal query")} value={s[0]} min={-1} max={1} step={.05} onChange={v=>setS([v,s[1]])}/><Slider label={tr("Consulta vertical", "Vertical query")} value={s[1]} min={-1} max={1} step={.05} onChange={v=>setS([s[0],v])}/></>}
    readouts={<><Readout label={tr("Contexto x", "Context x")} value={num(c[0],3)}/><Readout label={tr("Contexto y", "Context y")} value={num(c[1],3)}/></>}>
    <div style={{padding:'1rem',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:'1rem',alignItems:'center'}}>
      <svg viewBox="0 0 400 400" role="img" aria-label={tr("Campo de puntuaciones con consulta y contexto", "Score field with query and context")} style={{width:'100%',touchAction:'none',maxWidth:400}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId); drag(e);}} onPointerMove={drag}>
        {cells}<polygon points={annotations.map(h=>`${px(h[0])},${py(h[1])}`).join(' ')} fill="none" stroke="var(--ink-2)" strokeDasharray="5 4"/>
        {annotations.map((h,i)=><g key={i}><circle cx={px(h[0])} cy={py(h[1])} r="7" fill="var(--viz-2)"/><text x={px(h[0])+9} y={py(h[1])-8} fill="var(--ink)">h{i+1}</text></g>)}
        <circle cx={px(c[0])} cy={py(c[1])} r="8" fill="var(--viz-3)"/><text x={px(c[0])+10} y={py(c[1])-8} fill="var(--ink)">{tr("contexto", "context")}</text>
        <circle cx={px(s[0])} cy={py(s[1])} r="9" fill="var(--viz-1)"/><text x={px(s[0])+11} y={py(s[1])+17} fill="var(--ink)">{tr("consulta", "query")}</text>
      </svg>
      <div>{a.map((w,i)=><div key={i} style={{marginBottom:'.8rem'}}><div>h{i+1}: {num(w,3)}</div><div style={{height:10,background:'var(--surface-2)'}}><div style={{width:`${(100*w).toFixed(3)}%`,height:'100%',background:'var(--viz-2)'}}/></div></div>)}<p>{tr("El azul más intenso indica mayor puntuación. Se usan W = [[1, 0.4], [−0.3, 1]], U = [[1, −0.3], [0.5, 1]] y v = (1.2, −0.9). El triángulo delimita las combinaciones convexas de las anotaciones.", "Darker blue indicates a higher score. W = [[1, 0.4], [−0.3, 1]], U = [[1, −0.3], [0.5, 1]] and v = (1.2, −0.9) are used. The triangle bounds convex combinations of the annotations.")}</p></div>
    </div>
  </Widget>;
}
