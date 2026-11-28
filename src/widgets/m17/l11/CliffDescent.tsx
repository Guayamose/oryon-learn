import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2 } from '@/widgets/kit';

type Point={w:number;b:number;loss:number;norm:number};
export function lossGradient(w:number,b:number) {
  let x=.1, dw=0, db=0;
  for(let i=0;i<25;i++) {
    const q=Math.tanh(x), d=1-q*q;
    dw=q+w*d*dw; db=1+w*d*db; x=w*q+b;
  }
  const residual=x-1;
  return {loss:.5*residual*residual, dw:residual*dw, db:residual*db};
}
export function descent(w:number,b:number,rate:number,clip:number|null) {
  const path:Point[]=[];
  for(let i=0;i<=20;i++) {
    const g=lossGradient(w,b), norm=Math.hypot(g.dw,g.db);
    path.push({w,b,loss:g.loss,norm});
    const factor=clip===null || norm===0?1:Math.min(1,clip/norm);
    w-=rate*factor*g.dw; b-=rate*factor*g.db;
  }
  return path;
}
const X=(w:number)=>r2(42+(w+.5)*100), Y=(b:number)=>r2(220-(b+1)*90);
const inView=(p:Point)=>p.w>=-.5 && p.w<=2.5 && p.b>=-1 && p.b<=1;
function pathData(path:Point[]) {
  let drawing=false;
  return path.map(p=>{if(!inView(p)){drawing=false;return '';} const cmd=drawing?'L':'M';drawing=true;return `${cmd}${X(p.w)},${Y(p.b)}`;}).join(' ');
}
export default function CliffDescent({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [w,setW]=useState(1.5), [b,setB]=useState(0), [rate,setRate]=useState(.2), [clip,setClip]=useState(.5);
  const plain=descent(w,b,rate,null), clipped=descent(w,b,rate,clip);
  const cells=useMemo(()=>Array.from({length:600},(_,i)=>{const col=i%30,row=Math.floor(i/30);const a=-.5+(col+.5)*.1,c=1-(row+.5)*.1;return {col,row,loss:lossGradient(a,c).loss};}),[]);
  return <Widget layout="bottom" hint={en?"Compare paths from the same point; points outside the map continue to update.":"Compara los recorridos desde el mismo punto; los puntos fuera del mapa siguen actualizándose."} onReset={()=>{setW(1.5);setB(0);setRate(.2);setClip(.5);}}
    controls={<><Slider label={en?"Initial weight":"Peso inicial"} min={-.5} max={2.5} step={.05} value={w} onChange={setW}/><Slider label={en?"Initial bias":"Sesgo inicial"} min={-1} max={1} step={.05} value={b} onChange={setB}/><Slider label={en?"Descent rate":"Tasa de descenso"} min={.01} max={.5} step={.01} value={rate} onChange={setRate}/><Slider label={en?"Global clipping threshold":"Umbral global de recorte"} min={.1} max={2} step={.1} value={clip} onChange={setClip}/></>}
    readouts={<><Readout label={en?"Initial loss":"Pérdida inicial"} value={num(plain[0].loss,4)}/><Readout label={en?"Initial gradient norm":"Norma inicial del gradiente"} value={num(plain[0].norm,4)}/><Readout label={en?"Final loss without clipping":"Pérdida final sin recorte"} value={num(plain[20].loss,4)}/><Readout label={en?"Final loss with clipping":"Pérdida final con recorte"} value={num(clipped[20].loss,4)} emphasis/><Readout label={en?"Steps outside map, without / with":"Pasos fuera del mapa, sin / con"} value={`${plain.filter(p=>!inView(p)).length} / ${clipped.filter(p=>!inView(p)).length}`}/></>}>
    <p>{en?"Explicit model: x₀=0.1; xₜ=w tanh(xₜ₋₁)+b for 25 steps; L=(x₂₅−1)²/2. Loss and derivatives are recomputed at each of 20 descent steps.":"Modelo explícito: x₀=0,1; xₜ=w tanh(xₜ₋₁)+b durante 25 pasos; L=(x₂₅−1)²/2. Se recalculan la pérdida y sus derivadas en cada uno de 20 pasos de descenso."}</p>
    <svg viewBox="0 0 355 250" role="img" aria-label={en?"Loss map and descent paths with and without clipping":"Mapa de pérdida y trayectorias de descenso con y sin recorte"} style={{width:'100%',maxWidth:680,display:'block',margin:'auto'}}>
      {cells.map(({col,row,loss})=><rect key={`${col}-${row}`} x={42+col*10} y={40+row*9} width="10.1" height="9.1" fill="var(--viz-3)" opacity={r2(.05+.75*Math.min(1,loss/4))}/>)}
      <path d={pathData(plain)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5"/><path d={pathData(clipped)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5"/>
      <circle cx={X(w)} cy={Y(b)} r="4" fill="var(--ink)"/><rect x="42" y="40" width="300" height="180" fill="none" stroke="var(--line)"/>
      <text x="192" y="242" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{en?"w: −0.5 to 2.5":"w: −0.5 a 2.5"}</text><text x="3" y="45" fontSize="11" fill="var(--ink-2)">b=1</text><text x="0" y="220" fontSize="11" fill="var(--ink-2)">b=−1</text>
    </svg>
    <Legend items={[{label:(en?"Without clipping":"Sin recorte"),color:'var(--viz-1)'},{label:(en?"With clipping":"Con recorte"),color:'var(--viz-2)'},{label:(en?"Loss: darker means greater":"Pérdida: más intensa es mayor"),color:'var(--viz-3)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Intensity saturates at L≥4. Paths use direct descent with the same rate; clipping does not guarantee lower loss or fix small signals. Parameters outside the frame are not clipped.</> : <>La intensidad se satura para L≥4. Las trayectorias usan descenso directo con la misma tasa; el recorte no garantiza una pérdida menor ni corrige señales pequeñas. Los parámetros que salen del recuadro no se recortan.</>}</p>
  </Widget>;
}
