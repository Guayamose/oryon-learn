import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Legend, Plot, Slider, Widget, num, usePlot } from '@/widgets/kit';

type Point = [number, number];
const a: Point = [-1.5,-1], b: Point = [1.5,1];
const fisher: Point = [4,.5], curvatureB: Point = [1,1.5];
const loss = (x: Point, center: Point, curvature: Point) => .5*curvature.reduce((sum,h,i) => sum+h*(x[i]-center[i])**2,0);
function optimum(lambda: number): Point {
  return [0,1].map(i => (curvatureB[i]*b[i]+lambda*fisher[i]*a[i])/(curvatureB[i]+lambda*fisher[i])) as Point;
}
function trajectory(lambda: number, time: number): Point {
  const target = optimum(lambda);
  return [0,1].map(i => target[i]+(a[i]-target[i])*Math.exp(-(curvatureB[i]+lambda*fisher[i])*time)) as Point;
}
function Landscape({lambda,time}:{lambda:number,time:number}) {
  const {sx,sy}=usePlot();
  const contour = (center: Point, h: Point, level: number, color: string) => {
    const rx=Math.sqrt(2*level/h[0]), ry=Math.sqrt(2*level/h[1]);
    return <ellipse key={level} cx={sx(center[0])} cy={sy(center[1])} rx={Math.abs(sx(center[0]+rx)-sx(center[0]))} ry={Math.abs(sy(center[1]+ry)-sy(center[1]))} fill="none" stroke={color} strokeWidth="1.2" opacity="0.55" />;
  };
  const path=(strength:number)=>Array.from({length:61},(_,i)=>trajectory(strength,time*i/60)).map((p,i)=>`${i?'L':'M'} ${sx(p[0])} ${sy(p[1])}`).join(' ');
  const point=trajectory(lambda,time), target=optimum(lambda);
  return <>
    {[.12,.5,1].map(v=>contour(a,fisher,v,'var(--viz-1)'))}
    {[.12,.5,1].map(v=>contour(b,curvatureB,v,'var(--viz-2)'))}
    <path d={path(0)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4" />
    <path d={path(lambda)} fill="none" stroke="var(--viz-3)" strokeWidth="3" />
    <circle cx={sx(a[0])} cy={sy(a[1])} r="4" fill="var(--viz-1)" />
    <circle cx={sx(b[0])} cy={sy(b[1])} r="4" fill="var(--viz-2)" />
    <circle cx={sx(target[0])} cy={sy(target[1])} r="6" fill="var(--surface)" stroke="var(--viz-3)" strokeWidth="2.5" />
    <circle cx={sx(point[0])} cy={sy(point[1])} r="4.5" fill="var(--viz-3)" />
  </>;
}
export default function EwcQuadratic2D({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [lambda,setLambda]=useState(1),[time,setTime]=useState(2);
  const point=useMemo(()=>trajectory(lambda,time),[lambda,time]);
  const target=useMemo(()=>optimum(lambda),[lambda]);
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la protección y el tiempo de ajuste para observar el compromiso entre tareas.")} onReset={()=>{setLambda(1);setTime(2);}}
    controls={<><Slider label={tr("Intensidad λ")} value={lambda} min={0} max={8} step={.1} onChange={setLambda} /><Slider label={tr("Tiempo del flujo de gradiente")} value={time} min={0} max={5} step={.1} onChange={setTime} /></>}
    readouts={<><div><span>{""}{tr("Posición actual θ")}{""}</span><br/><strong>({num(point[0],3)}; {num(point[1],3)})</strong></div><div><span>{""}{tr("Pérdida A")}{""}</span><br/><strong>{num(loss(point,a,fisher),4)}</strong></div><div><span>{""}{tr("Pérdida B")}{""}</span><br/><strong>{num(loss(point,b,curvatureB),4)}</strong></div><div><span>{""}{tr("Óptimo EWC")}{""}</span><br/><strong>({num(target[0],3)}; {num(target[1],3)})</strong></div></>}>
    <Plot x={[-3.2,3.2]} y={[-3.2,3.2]} equal={false} height={280} xLabel={tr("parámetro θ₁")} yLabel={tr("parámetro θ₂")} ariaLabel={tr("Contornos cuadráticos y trayectorias de ajuste con y sin EWC")}><Landscape lambda={lambda} time={time}/></Plot>
    <Legend items={[{label:tr("pérdida A"),color:'var(--viz-1)'},{label:tr("pérdida B y ajuste sin EWC"),color:'var(--viz-2)'},{label:tr("ajuste con EWC"),color:'var(--viz-3)'}]} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Modelo analítico: A tiene centro (−1,5; −1) y Hessiana diagonal (4; 0,5), que tomamos como Fisher positiva F. B tiene centro (1,5; 1) y Hessiana diagonal (1; 1,5). Se minimiza L_B(θ) + λ/2 Σ Fᵢ(θᵢ−θᵢᴬ)². Las curvas son soluciones exactas del flujo de gradiente desde A; el círculo hueco es el mínimo del objetivo penalizado. Aquí F coincide con la curvatura de A por construcción, no es una estimación de Fisher de un modelo real.")}{""}</p>
  </Widget>;
}
