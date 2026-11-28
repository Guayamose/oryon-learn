import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,Select,num,r2} from '@/widgets/kit';
type Method='magnitude'|'obd'|'obs';
export default function Criteria({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [rho,setRho]=useState(.7),[method,setMethod]=useState<Method>('magnitude');
  const w=[.5,.7],h=[4,1],off=rho*2,det=4-off*off,inv=[[1/det,-off/det],[-off/det,4/det]];
  const score=method==='magnitude'?w.map(Math.abs):method==='obd'?w.map((x,i)=>.5*h[i]*x*x):w.map((x,i)=>.5*x*x/inv[i][i]);
  const index=score[0]<=score[1]?0:1,delta=method==='obs'?w.map((_,i)=>-w[index]*inv[i][index]/inv[index][index]):w.map((_,i)=>i===index?-w[i]:0);
  const loss=.5*(4*delta[0]**2+2*off*delta[0]*delta[1]+delta[1]**2);
  const contour=(radius:number)=>Array.from({length:65},(_,i)=>{const a=radius*Math.cos(i*2*Math.PI/64),b=radius*Math.sin(i*2*Math.PI/64),y=b/Math.sqrt(1-rho*rho),x=(a-rho*y)/2;return `${r2(200+110*x)},${r2(130-70*y)}`;}).join(' ');
  return <Widget locale={locale} hint={tr("Cambia la correlación y el criterio. El mínimo cuadrático y la hessiana son explícitos.")} onReset={()=>{setRho(.7);setMethod('magnitude');}}
    controls={<><Select label={tr("Criterio")} value={method} onChange={setMethod} options={[{value:'magnitude',label:tr("Magnitud")},{value:'obd',label:tr("OBD diagonal")},{value:'obs',label:tr("OBS con compensación")}]}/><Slider label={tr("Correlación ρ")} min={-.9} max={.9} step={.1} value={rho} onChange={setRho}/></>}
    readouts={<><Readout label={tr("Peso eliminado")} value={String(index+1)}/><Readout label={tr("Saliencias")} value={`${num(score[0],3)} / ${num(score[1],3)}`}/><Readout label={tr("Aumento de pérdida")} value={num(loss,4)} emphasis/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Pesos originales (0.5, 0.7); hessiana [[4, 2ρ], [2ρ, 1]]. Se evalúa la pérdida cuadrática desde el mínimo.")}{""}</p><svg viewBox="0 0 400 260" role="img" aria-label={tr("Contornos de pérdida alrededor del mínimo y punto podado")} style={{width:'100%',maxWidth:480}}>{[.25,.5,.75].map(r=><polyline key={r} points={contour(r)} fill="none" stroke="var(--ink-2)" strokeWidth="1.5"/>)}<line x1="200" y1="130" x2={r2(200+110*delta[0])} y2={r2(130-70*delta[1])} stroke="var(--viz-1)" strokeWidth="3"/><circle cx="200" cy="130" r="5" fill="var(--ink)"/><circle cx={r2(200+110*delta[0])} cy={r2(130-70*delta[1])} r="6" fill="var(--viz-1)"/></svg><p>{""}{tr("Peso resultante: (")}{""}{num(w[0]+delta[0],3)}, {num(w[1]+delta[1],3)}{""}{tr("). OBS ajusta la coordenada restante; los otros dos criterios la dejan fija.")}{""}</p><div style={{height:24,background:'var(--surface-3)'}}><div style={{height:24,width:`${r2(Math.min(100,loss/1.5*100))}%`,background:'var(--viz-1)'}}/></div><p style={{color:'var(--ink-2)',marginTop:'1rem'}}>{""}{tr("Los contornos se centran en el mínimo; el punto azul es el resultado. La barra usa una escala fija de 0 a 1.5.")}{""}</p></div>
  </Widget>;
}
