import {useState} from 'react';
import {Widget, Slider, Readout, num} from '@/widgets/kit';
export default function IvanovPath(){const [B,setB]=useState(1),a=[2,1],norm=Math.hypot(...a),r=Math.min(B,norm),w=a.map(v=>v*r/norm),lambda=B>=norm?0:(norm/B-1)/2,px=(x:number)=>150+75*x,py=(y:number)=>150-75*y;
 return <Widget onReset={()=>setB(1)} hint="Pérdida cuadrática explícita ½||w−(2,1)||². Para B<||a|| el multiplicador λ=(||a||/B−1)/2; con B≥||a|| la restricción no es activa."
 controls={<Slider label="Radio B" value={B} min={.1} max={3} step={.1} onChange={setB} format={v=>num(v,1)}/>}
 readouts={<><Readout label="Multiplicador λ" value={num(lambda,3)} emphasis/><Readout label="Norma de la solución" value={num(r,3)}/></>}>
 <svg viewBox="0 0 420 300" style={{width:'100%',maxHeight:320,overflow:'hidden'}} role="img" aria-label="Bola de restricción y trayectoria penalizada"><line x1="20" y1={py(0)} x2="400" y2={py(0)} stroke="var(--viz-axis)"/><line x1={px(0)} y1="10" x2={px(0)} y2="285" stroke="var(--viz-axis)"/>{[.5,1,1.5].map(v=><circle key={v} cx={px(a[0])} cy={py(a[1])} r={75*v} fill="none" stroke="var(--viz-grid)"/>)}<circle cx={px(0)} cy={py(0)} r={75*B} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><line x1={px(0)} y1={py(0)} x2={px(a[0])} y2={py(a[1])} stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 5"/><circle cx={px(w[0])} cy={py(w[1])} r="7" fill="var(--viz-2)"/><circle cx={px(a[0])} cy={py(a[1])} r="5" fill="var(--viz-1)"/></svg><p style={{color:'var(--ink-2)',fontSize:13}}>Azul: bola y mínimo sin restricción. Naranja: camino penalizado y solución para B. Los contornos pueden salir del recuadro.</p>
 </Widget>;
}
