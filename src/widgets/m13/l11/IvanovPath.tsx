import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Slider, Readout, num} from '@/widgets/kit';
export default function IvanovPath({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [B,setB]=useState(1),a=[2,1],norm=Math.hypot(...a),r=Math.min(B,norm),w=a.map(v=>v*r/norm),lambda=B>=norm?0:(norm/B-1)/2,px=(x:number)=>150+75*x,py=(y:number)=>150-75*y;
 return <Widget locale={locale} onReset={()=>setB(1)} hint={tr("Pérdida cuadrática explícita ½||w−(2,1)||². Para B<||a|| el multiplicador λ=(||a||/B−1)/2; con B≥||a|| la restricción no es activa.", "Explicit squared loss ½||w−(2,1)||². For B<||a|| the multiplier is λ=(||a||/B−1)/2; for B≥||a|| the constraint is inactive.")}
 controls={<Slider label={tr("Radio B", "Radius B")} value={B} min={.1} max={3} step={.1} onChange={setB} format={v=>num(v,1)}/>}
 readouts={<><Readout label={tr("Multiplicador λ", "Multiplier λ")} value={num(lambda,3)} emphasis/><Readout label={tr("Norma de la solución", "Solution norm")} value={num(r,3)}/></>}>
 <svg viewBox="0 0 420 300" style={{width:'100%',maxHeight:320,overflow:'hidden'}} role="img" aria-label={tr("Bola de restricción y trayectoria penalizada", "Constraint ball and penalized path")}><line x1="20" y1={py(0)} x2="400" y2={py(0)} stroke="var(--viz-axis)"/><line x1={px(0)} y1="10" x2={px(0)} y2="285" stroke="var(--viz-axis)"/>{[.5,1,1.5].map(v=><circle key={v} cx={px(a[0])} cy={py(a[1])} r={75*v} fill="none" stroke="var(--viz-grid)"/>)}<circle cx={px(0)} cy={py(0)} r={75*B} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><line x1={px(0)} y1={py(0)} x2={px(a[0])} y2={py(a[1])} stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 5"/><circle cx={px(w[0])} cy={py(w[1])} r="7" fill="var(--viz-2)"/><circle cx={px(a[0])} cy={py(a[1])} r="5" fill="var(--viz-1)"/></svg><p style={{color:'var(--ink-2)',fontSize:13}}>{tr("Azul: bola y mínimo sin restricción. Naranja: camino penalizado y solución para B. Los contornos pueden salir del recuadro.", "Blue: ball and unconstrained minimum. Orange: penalized path and solution for B. Contours can extend beyond the frame.")}</p>
 </Widget>;
}
