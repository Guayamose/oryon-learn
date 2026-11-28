import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { noteBase, noteGradient, noteH, noteTrajectory } from './NoteModel';

export default function NoteAcyclicity({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a,setA]=useState(.8),[b,setB]=useState(.8),[penalty,setPenalty]=useState('10'),[index,setIndex]=useState(0);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const run=useMemo(()=>noteTrajectory([a,b],Number(penalty)),[a,b,penalty]);
  const point=run.points[Math.min(index,run.points.length-1)],stage=point.outer<0?null:run.stages[point.outer];
  const alpha=stage?.alpha??0,rho=stage?.rho??Number(penalty),gradient=noteGradient(point.x,alpha,rho),heightMax=noteH([2,2]);
  const project=(x: number,y: number) => {
    const height=Math.log1p(10*noteH([x,y]))/Math.log1p(10*heightMax);
    return [width/2+(x-y)*(width-48)/8,205+(x+y)*14-height*140] as const;
  };
  const line=(points: readonly (readonly [number,number])[])=>points.map(([x,y])=>{const p=project(x,y);return `${r2(p[0])},${r2(p[1])}`;}).join(' ');
  const ticks=Array.from({length:17},(_,i)=>-2+i/4);
  const mesh=ticks.flatMap((v,i)=>[
    <polyline key={`a${i}`} points={line(ticks.map(t=>[v,t] as const))} fill="none" stroke="var(--viz-1)" strokeOpacity=".78" strokeWidth="1"/>,
    <polyline key={`b${i}`} points={line(ticks.map(t=>[t,v] as const))} fill="none" stroke="var(--viz-1)" strokeOpacity=".78" strokeWidth="1"/>
  ]);
  const selected=project(...point.x),path=run.points.slice(0,index+1).map(p=>p.x);
  const outside=run.points.some(p=>p.x.some(v=>Math.abs(v)>2));
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5,margin:'.6rem 0'};
  const reset=()=>{setA(.8);setB(.8);setPenalty('10');setIndex(0);};
  return <Widget locale={locale} layout="bottom" onReset={reset} hint={en ? "Change the start and penalty; step through optimizer-accepted steps." : "Cambia el inicio y la penalización; recorre los pasos que aceptó el optimizador."}
    controls={<><Slider label={en ? "Starting w₁₂" : "Inicio w₁₂"} min={-1} max={1} step={.2} value={a} onChange={v=>{setA(v);setIndex(0);}}/><Slider label={en ? "Starting w₂₁" : "Inicio w₂₁"} min={-1} max={1} step={.2} value={b} onChange={v=>{setB(v);setIndex(0);}}/><Segmented label={en ? "Initial penalty ρ" : "Penalización inicial ρ"} value={penalty} onChange={v=>{setPenalty(v);setIndex(0);}} options={['1','10','100'].map(value=>({value,label:value}))}/>{run.points.length>1&&<Slider label={en ? "Accepted step" : "Paso aceptado"} min={0} max={run.points.length-1} step={1} value={index} onChange={setIndex}/>}</>}
    readouts={<><Readout label="w₁₂ / w₂₁" value={`${num(point.x[0],3)} / ${num(point.x[1],3)}`}/><Readout label="h(W)" value={num(noteH(point.x),6)} emphasis/><Readout label={en ? "Stage / step" : "Etapa / paso"} value={stage?`${stage.outer+1} / ${point.iter}`:(en ? 'Start' : 'Inicio')}/><Readout label={en ? "Stage ρ / α" : "ρ / α de la etapa"} value={`${num(rho,0)} / ${num(alpha,3)}`}/><Readout label={en ? "Norm of L gradient" : "Norma del gradiente de L"} value={num(Math.hypot(...gradient),6)}/></>}>
    <p style={paragraph}>{en ? "The surface represents h(W)=tr(exp(W∘W))−2. The valleys are the axes: one of the two edges is absent there. The vertical scale uses log(1+10h) to reveal regions close to zero; the h readout retains its actual value." : "La superficie representa h(W)=tr(exp(W∘W))−2. Los valles son los ejes: allí una de las dos aristas está ausente. La escala vertical usa log(1+10h) para hacer visibles las zonas próximas a cero; la lectura de h conserva su valor real."}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height="285" viewBox={`0 0 ${width} 285`} role="img" aria-label={en ? `Acyclicity surface with calculated trajectory; weights ${num(point.x[0],3)} and ${num(point.x[1],3)}, h ${num(noteH(point.x),6)}` : `Superficie de aciclicidad con trayectoria calculada; pesos ${num(point.x[0],3)} y ${num(point.x[1],3)}, h ${num(noteH(point.x),6)}`}>
      {mesh}
      <polyline points={line([[-2,0],[2,0]])} fill="none" stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray="4 3"/><polyline points={line([[0,-2],[0,2]])} fill="none" stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray="4 3"/>
      <polyline points={line(run.points.map(p=>p.x))} fill="none" stroke="var(--viz-2)" strokeOpacity=".45" strokeWidth="2"/>
      {path.length>1&&<polyline points={line(path)} fill="none" stroke="var(--viz-2)" strokeWidth="3"/>}
      <circle cx={r2(selected[0])} cy={r2(selected[1])} r="5" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="2"/>
      <text x="12" y="274" fill="var(--ink-2)" fontSize="11">w₂₁</text><text x={width-12} y="274" textAnchor="end" fill="var(--ink-2)" fontSize="11">w₁₂</text>
    </svg></div>
    <Legend items={[{label:en ? 'h surface, logarithmic height' : 'Superficie h, altura logarítmica',color:'var(--viz-1)'},{label:en ? 'Full trajectory; selected step highlighted' : 'Trayectoria completa; paso elegido resaltado',color:'var(--viz-2)'},{label:en ? 'Acyclic axes' : 'Ejes acíclicos',color:'var(--ink-2)',kind:'dash'}]}/>
    <p style={paragraph} aria-live="polite">{en ? <>{stage ? `Stage ${stage.outer+1}: ${stage.status.replace('límite de iteraciones','iteration limit').replace('gradiente pequeño','small gradient').replace('búsqueda lineal detenida','line search stopped')} after ${stage.iter} steps; stage-end h ${num(stage.h,6)}. ` : 'Start before optimization. '}Loss F at the chosen step: {num(noteBase(point.x),5)}. {outside ? 'Some steps lie outside the displayed surface.' : ''}</> : <>{stage?`Etapa ${stage.outer+1}: ${stage.status} tras ${stage.iter} pasos; h al final de la etapa ${num(stage.h,6)}. `:'Inicio antes de optimizar. '}Pérdida F en el paso elegido: {num(noteBase(point.x),5)}. {outside?'Algún paso queda fuera de la superficie mostrada.':''}</>}</p>
    <p style={paragraph}>{en ? "The objective uses population covariance from X=U, Y=0.8X+V, where U and V are independent, centered and unit variance. F is squared error plus 0.025(w₁₂²+w₂₁²). Each stage minimizes F+αh+ρh²/2 using BFGS and Armijo search; then updates α←α+ρh and multiplies ρ by 5, for six stages. These are not observed data or hand-drawn positions." : "El objetivo usa la covarianza poblacional del modelo X=U, Y=0,8X+V, con U y V independientes, centrados y de varianza uno. F es el error cuadrático más 0,025(w₁₂²+w₂₁²). Cada etapa minimiza F+αh+ρh²/2 con BFGS y búsqueda de Armijo; después actualiza α←α+ρh y multiplica ρ por 5, durante seis etapas. No son datos observados ni posiciones dibujadas a mano."}</p>
    <p style={paragraph}>{en ? 'This version uses L2 penalty and BFGS, whereas the reference linear code uses L1 and L-BFGS-B. Optimization is nonconvex; a finite stop with h>0 still represents a cycle, however small. Thresholding weights would change the result. See ' : 'Esta versión usa penalización L2 y BFGS, mientras el código lineal de referencia usa L1 y L-BFGS-B. La optimización es no convexa; una parada finita con h>0 todavía representa un ciclo, aunque sea pequeño. Umbralizar los pesos cambiaría el resultado. Véanse '}<a href="https://arxiv.org/abs/1803.01422" target="_blank" rel="noreferrer">Zheng y colaboradores</a> {en ? 'and its' : 'y su'} <a href="https://github.com/xunzheng/notears/blob/master/notears/linear.py" target="_blank" rel="noreferrer">{en ? 'implementation' : 'implementación'}</a>.</p>
  </Widget>;
}
