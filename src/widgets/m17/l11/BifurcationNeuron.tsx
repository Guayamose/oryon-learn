import { useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2 } from '@/widgets/kit';

const bx=(b:number)=>r2(35+(b+1.5)*86), hy=(x:number)=>r2(175-(x+3.5)*150/7);
export function stability(slope:number):'estable'|'inestable'|'limite' {
  return slope<1-1e-10?'estable':slope>1+1e-10?'inestable':'limite';
}
export function iterate(w:number,b:number,x0:number,steps=50) {
  let x=x0, sensitivity=0;
  for(let i=0;i<steps;i++) {
    const q=Math.tanh(x);
    sensitivity=w*(1-q*q)*sensitivity+1;
    x=w*q+b;
  }
  return {x,sensitivity};
}
export default function BifurcationNeuron() {
  const [w,setW]=useState(1.5), [b,setB]=useState(0), [x0,setX0]=useState(.1);
  const trajectory=iterate(w,b,x0);
  const segments:{kind:'estable'|'inestable'|'limite',points:string[]}[]=[];
  for(let i=0;i<=350;i++) {
    const x=-3.5+i*.02, q=Math.tanh(x), bias=x-w*q;
    if(bias < -1.5 || bias > 1.5) continue;
    const slope=Math.abs(w*(1-q*q));
    const kind=stability(slope);
    if(!segments.length || segments[segments.length-1].kind!==kind) segments.push({kind,points:[]});
    segments[segments.length-1].points.push(`${bx(bias)},${hy(x)}`);
  }
  const finite=Array.from({length:151},(_,i)=>{const bias=-1.5+i*.02;return `${bx(bias)},${hy(iterate(w,bias,x0).x)}`;}).join(' ');
  return <Widget layout="bottom" hint="Cambia el peso y el estado inicial; compara las ramas estables y la trayectoria finita." onReset={()=>{setW(1.5);setB(0);setX0(.1);}}
    controls={<><Slider label="Peso recurrente w" min={.5} max={2} step={.05} value={w} onChange={setW}/><Slider label="Sesgo b" min={-1.5} max={1.5} step={.05} value={b} onChange={setB}/><Slider label="Estado inicial" min={-2} max={2} step={.1} value={x0} onChange={setX0}/></>}
    readouts={<><Readout label="Estado tras 50 pasos" value={num(trajectory.x,4)} emphasis/><Readout label="Sensibilidad ∂x₅₀/∂b" value={num(trajectory.sensitivity,4)}/><Readout label="Pendiente local de la transición" value={num(w*(1-Math.tanh(trajectory.x)**2),4)}/></>}>
    <p>Sistema escalar xₜ = w tanh(xₜ₋₁) + b. Los puntos fijos se parametrizan exactamente por b = x − w tanh(x); la curva de 50 pasos depende del estado inicial.</p>
    <svg viewBox="0 0 330 205" role="img" aria-label="Puntos fijos estables e inestables y estado después de 50 pasos según el sesgo" style={{width:'100%',maxWidth:660,display:'block',margin:'auto'}}>
      <line x1="35" y1={hy(0)} x2="293" y2={hy(0)} stroke="var(--line)"/><line x1={bx(0)} y1="25" x2={bx(0)} y2="175" stroke="var(--line)"/>
      {segments.map((s,i)=>s.kind==='limite'?s.points.map((point,j)=>{const [cx,cy]=point.split(',').map(Number);return <circle key={`${i}-${j}`} cx={cx} cy={cy} r="3" fill="var(--viz-3)"/>;}):<polyline key={i} points={s.points.join(' ')} fill="none" stroke={s.kind==='estable'?'var(--viz-1)':'var(--ink-2)'} strokeWidth="2" strokeDasharray={s.kind==='estable'?undefined:'4 3'}/>)}
      <polyline points={finite} fill="none" stroke="var(--viz-2)" strokeWidth="1.5"/><circle cx={bx(b)} cy={hy(trajectory.x)} r="4" fill="var(--viz-2)"/>
      <text x="164" y="197" textAnchor="middle" fontSize="12" fill="var(--ink-2)">Sesgo b: −1.5 a 1.5</text><text x="2" y="30" fontSize="11" fill="var(--ink-2)">3.5</text><text x="0" y="175" fontSize="11" fill="var(--ink-2)">−3.5</text>
    </svg>
    <Legend items={[{label:'Punto fijo estable',color:'var(--viz-1)'},{label:'Punto fijo inestable',color:'var(--ink-2)',kind:'dash'},{label:'Pendiente de módulo 1',color:'var(--viz-3)'},{label:'Estado tras 50 pasos',color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Una pendiente de módulo menor que 1 garantiza estabilidad local y una mayor que 1 implica inestabilidad. En el límite igual a 1 esta prueba lineal no decide; los puntos se clasifican con una tolerancia numérica de 10⁻¹⁰. La sensibilidad finita se calcula por recurrencia exacta; no es la derivada del equilibrio. Una bifurcación no implica que toda pérdida ni todo gradiente exploten.</p>
  </Widget>;
}
