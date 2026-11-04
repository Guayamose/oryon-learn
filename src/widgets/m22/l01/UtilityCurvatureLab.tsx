import { useMemo, useState } from 'react';
import { Legend, Plot, Segmented, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { lottery, utility, type UtilityKind } from './decisionMath';

function Curve({kind,alpha,x1,x2,p}:{kind:UtilityKind;alpha:number;x1:number;x2:number;p:number}) {
  const {sx,sy}=usePlot();
  const result=lottery(x1,x2,p,kind,alpha);
  const path=Array.from({length:101},(_,i)=>`${i?'L':'M'} ${sx(i)} ${sy(utility(i,kind,alpha))}`).join(' ');
  return <>
    <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
    <path d={`M ${sx(x1)} ${sy(utility(x1,kind,alpha))} L ${sx(x2)} ${sy(utility(x2,kind,alpha))}`} stroke="var(--viz-2)" strokeWidth="1.5" strokeDasharray="5 3" />
    <circle cx={sx(result.mean)} cy={sy(result.expected)} r="5" fill="var(--viz-2)" />
    <circle cx={sx(result.certain)} cy={sy(result.expected)} r="5" fill="var(--viz-3)" />
    <circle cx={sx(result.mean)} cy={sy(utility(result.mean,kind,alpha))} r="4" fill="var(--viz-1)" />
  </>;
}
export default function UtilityCurvatureLab() {
  const [kind,setKind]=useState<UtilityKind>('exp'),[alpha,setAlpha]=useState(.02),[x1,setX1]=useState(0),[x2,setX2]=useState(100),[p,setP]=useState(.5);
  const result=useMemo(()=>lottery(x1,x2,p,kind,alpha),[x1,x2,p,kind,alpha]);
  return <Widget layout="bottom" hint="Compara el premio medio con el equivalente cierto al cambiar la lotería y la curvatura." onReset={()=>{setKind('exp');setAlpha(.02);setX1(0);setX2(100);setP(.5);}}
    controls={<><Segmented label="Función de utilidad" value={kind} onChange={v=>setKind(v as UtilityKind)} options={[{value:'linear',label:'lineal'},{value:'log',label:'logarítmica'},{value:'exp',label:'exponencial'}]} />
      <Slider label="Premio 1" value={x1} min={0} max={100} step={1} onChange={setX1} /><Slider label="Premio 2" value={x2} min={0} max={100} step={1} onChange={setX2} /><Slider label="Probabilidad del premio 1" value={p} min={0} max={1} step={.05} onChange={setP} />
      {kind==='exp' && <Slider label="Aversión absoluta α" value={alpha} min={.005} max={.08} step={.005} onChange={setAlpha} />}</>}
    readouts={<><div><span>Premio esperado</span><br/><strong>{num(result.mean,3)}</strong></div><div><span>Utilidad esperada</span><br/><strong>{num(result.expected,4)}</strong></div><div><span>Equivalente cierto</span><br/><strong>{num(result.certain,3)}</strong></div><div><span>Prima de riesgo</span><br/><strong>{num(result.premium,3)}</strong></div></>}>
    <Plot x={[0,100]} y={[0,utility(100,kind,alpha)*1.1]} equal={false} height={270} margin={{top:12,right:16,bottom:26,left:46}} xLabel="premio" yLabel="utilidad" ariaLabel="Curva de utilidad, premio esperado y equivalente cierto"><Curve kind={kind} alpha={alpha} x1={x1} x2={x2} p={p}/></Plot>
    <Legend items={[{label:'utilidad del premio medio',color:'var(--viz-1)'},{label:'utilidad esperada en premio medio',color:'var(--viz-2)'},{label:'equivalente cierto',color:'var(--viz-3)'}]} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>La lotería paga el premio 1 con probabilidad p y el premio 2 con probabilidad 1−p. Funciones: u(x)=x, u(x)=log(1+x) y u(x)=1−exp(−αx); en el caso logarítmico el patrimonio inicial es 1. La prima es E[x] menos el equivalente cierto. Jensen compara u(E[x]) con E[u(x)]; las unidades de utilidad dependen de su escala.</p>
  </Widget>;
}
