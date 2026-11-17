import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, rng, num, r2 } from '@/widgets/kit';
type Density='uniform'|'center';
const cdf=(x:number,d:Density)=>d==='uniform'?x:3*x*x-2*x*x*x;
const inv=(u:number,d:Density)=>{if(d==='uniform')return u;let a=0,b=1;for(let i=0;i<30;i++){const m=(a+b)/2;if(cdf(m,d)<u)a=m;else b=m;}return (a+b)/2;};
export default function RectangleLearner(){
  const [x,setX]=useState(.2),[y,setY]=useState(.25),[w,setW]=useState(.5),[h,setH]=useState(.45),[n,setN]=useState(80),[eps,setEps]=useState(.15),[density,setDensity]=useState<Density>('uniform');
  const points=useMemo(()=>{const g=rng(1305);return Array.from({length:n},()=>({x:inv(g.uniform(),density),y:inv(g.uniform(),density)}));},[n,density]);
  const right=Math.min(1,x+w),top=Math.min(1,y+h), positives=points.filter(p=>p.x>=x&&p.x<=right&&p.y>=y&&p.y<=top);
  const learned=positives.length?{l:Math.min(...positives.map(p=>p.x)),r:Math.max(...positives.map(p=>p.x)),b:Math.min(...positives.map(p=>p.y)),t:Math.max(...positives.map(p=>p.y))}:null;
  const mass=(a:number,b:number,c:number,d:number)=>Math.max(0,cdf(b,density)-cdf(a,density))*Math.max(0,cdf(d,density)-cdf(c,density));
  const target=mass(x,right,y,top), fit=learned?mass(learned.l,learned.r,learned.b,learned.t):0, error=target-fit;
  const strips=learned?[mass(x,learned.l,y,top),mass(learned.r,right,y,top),mass(learned.l,learned.r,y,learned.b),mass(learned.l,learned.r,learned.t,top)]:[target,0,0,0];
  const p=(v:number)=>r2(25+350*v), q=(v:number)=>r2(375-350*v);
  const move=(e:React.PointerEvent<SVGSVGElement>)=>{if(e.buttons){const box=e.currentTarget.getBoundingClientRect();const tx=((e.clientX-box.left)/box.width*400-25)/350, ty=(375-(e.clientY-box.top)/box.height*400)/350;setX(Math.max(0,Math.min(1-w,tx-w/2)));setY(Math.max(0,Math.min(1-h,ty-h/2)));}};
  return <Widget onReset={()=>{setX(.2);setY(.25);setW(.5);setH(.45);setN(80);setEps(.15);setDensity('uniform');}} hint="Arrastra el rectángulo o cambia su tamaño. La masa usa exactamente la distribución producto seleccionada; el ajuste encierra todos los positivos."
    controls={<><Segmented label="Distribución" value={density} onChange={setDensity} options={[{value:'uniform',label:'Uniforme'},{value:'center',label:'Centro'}]}/><Slider label="Anchura objetivo" min={.2} max={.8} step={.05} value={w} onChange={v=>{setW(v);setX(Math.min(x,1-v));}}/><Slider label="Altura objetivo" min={.2} max={.8} step={.05} value={h} onChange={v=>{setH(v);setY(Math.min(y,1-v));}}/><Slider label="Tamaño n" min={20} max={300} step={20} value={n} onChange={setN}/><Slider label="Precisión ε" min={.05} max={.4} step={.01} value={eps} onChange={setEps} format={v=>num(v,2)}/></>}
    readouts={<><Readout label="Positivos observados" value={String(positives.length)}/><Readout label="Masa de error exacta" value={num(error,4)} emphasis/><Readout label="¿Error mayor que ε?" value={error>eps?'sí':'no'}/><Readout label="Cota de fallo 4 exp(−εn/4)" value={num(Math.min(1,4*Math.exp(-eps*n/4)),3)}/></>}>
    <svg viewBox="0 0 400 400" style={{width:'100%',maxWidth:480,touchAction:'none'}} role="img" aria-label="Rectángulo objetivo, rectángulo aprendido y puntos" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);move(e);}} onPointerMove={move}>
      <rect x="25" y="25" width="350" height="350" fill="var(--viz-surface)" stroke="var(--viz-axis)"/>
      <rect x={p(x)} y={q(top)} width={r2(350*(right-x))} height={r2(350*(top-y))} fill="var(--viz-2)" opacity="0.2" stroke="var(--viz-2)"/>
      {learned&&<rect x={p(learned.l)} y={q(learned.t)} width={r2(350*(learned.r-learned.l))} height={r2(350*(learned.t-learned.b))} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth="3"/>}
      <rect x={p(x)} y={q(top)} width={r2(350*(right-x))} height={r2(350*(top-y))} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4"/>
      {points.map((z,i)=><circle key={i} cx={p(z.x)} cy={q(z.y)} r="2.4" fill={z.x>=x&&z.x<=right&&z.y>=y&&z.y<=top?'var(--viz-1)':'var(--ink-3)'}/>)}
    </svg><div style={{fontSize:13,color:'var(--ink-2)'}}>Naranja: región objetivo fuera del ajuste; azul: rectángulo aprendido. Masas sin solapar: izquierda {num(strips[0],3)}, derecha {num(strips[1],3)}, inferior {num(strips[2],3)}, superior {num(strips[3],3)}.</div>
  </Widget>;
}
