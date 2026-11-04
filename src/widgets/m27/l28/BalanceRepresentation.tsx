import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { balanceData } from './BalanceData';

export default function BalanceRepresentation(){
  const [alphaIndex,setAlphaIndex]=useState(0),[step,setStep]=useState('2000');
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const data=balanceData;
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5,margin:'.6rem 0'};
  if(!data)return <Widget><p style={paragraph}>Los resultados de este experimento aún no están disponibles.</p></Widget>;
  const alpha=data.cases[alphaIndex],snapshot=alpha.snapshots.find(s=>s.step===Number(step))!;
  const metrics=data.cases.map(c=>c.snapshots.find(s=>s.step===Number(step))!);
  let limit=0;for(const c of data.cases)for(const s of c.snapshots)for(const p of s.points)limit=Math.max(limit,Math.abs(p[0]),Math.abs(p[1]));
  limit=Math.ceil(limit*1.1*10)/10||1;
  const size=Math.min(width-64,280),left=(width-size)/2,top=12,bottom=top+size;
  const sx=(v:number)=>left+(v+limit)/(2*limit)*size,sy=(v:number)=>bottom-(v+limit)/(2*limit)*size;
  const plotWidth=width-50,barWidth=plotWidth/data.cases.length,barHeight=100,barTop=12,barMax=Math.max(...metrics.map(s=>s.pehe))*1.12||1;
  return <Widget layout="bottom" onReset={()=>{setAlphaIndex(0);setStep('2000');}} hint="Cambia la penalización y el paso para seguir el equilibrio y el error de CATE."
    controls={<><Slider label="Intensidad del balance λ" min={0} max={data.cases.length-1} step={1} value={alphaIndex} format={v=>String(data.cases[v].alpha)} onChange={setAlphaIndex}/><Segmented label="Paso de entrenamiento" value={step} onChange={setStep} options={data.steps.map(s=>({value:String(s),label:String(s)}))}/></>}
    readouts={<><Readout label="λ" value={String(alpha.alpha)}/><Readout label="Raíz de PEHE en prueba" value={num(snapshot.pehe,4)} emphasis/><Readout label="MMD² lineal en prueba" value={num(snapshot.mmd2,4)}/><Readout label="Error factual cuadrático" value={num(snapshot.factual_mse,4)}/></>}>
    <p style={paragraph}>Compara la representación aprendida con el error del efecto individual en una prueba sintética independiente. Cada punto representa una observación; los ejes tienen la misma escala en todos los estados para que una contracción siga siendo visible.</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height={size+50} viewBox={`0 0 ${width} ${size+50}`} role="img" aria-label={`Proyección de 160 observaciones, intensidad ${alpha.alpha}, paso ${step}`}>
      <rect x={r2(left)} y={top} width={r2(size)} height={r2(size)} fill="var(--surface-2)" stroke="var(--line)"/>
      <line x1={r2(sx(0))} x2={r2(sx(0))} y1={top} y2={r2(bottom)} stroke="var(--viz-grid)"/><line x1={r2(left)} x2={r2(left+size)} y1={r2(sy(0))} y2={r2(sy(0))} stroke="var(--viz-grid)"/>
      {snapshot.points.map((p,i)=><circle key={i} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r="2.7" fill={data.points_treatment[i]?'var(--viz-2)':'var(--viz-1)'} fillOpacity=".85"/>)}
      <text x={r2(left)} y={r2(bottom+15)} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(-limit,1)}</text><text x={r2(left+size)} y={r2(bottom+15)} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(limit,1)}</text><text x={r2(left+size/2)} y={r2(bottom+34)} textAnchor="middle" fontSize="11" fill="var(--ink-2)">Representación 1</text><text x="12" y={r2(top+size/2)} transform={`rotate(-90 12 ${r2(top+size/2)})`} textAnchor="middle" fontSize="11" fill="var(--ink-2)">Representación 2</text>
    </svg>
    <Legend items={[{label:'Control',color:'var(--viz-1)',kind:'dot'},{label:'Tratado',color:'var(--viz-2)',kind:'dot'}]}/>
    <p style={paragraph}><strong>Raíz de PEHE frente a λ en el paso {step}.</strong> La barra naranja corresponde al estado elegido.</p>
    <svg width="100%" height="145" viewBox={`0 0 ${width} 145`} role="img" aria-label="Raíz de PEHE para cada penalización de balance">
      <line x1="40" x2={width-10} y1={barTop+barHeight} y2={barTop+barHeight} stroke="var(--ink-2)"/>
      {metrics.map((v,i)=>{const h=barHeight*v.pehe/barMax;return <g key={data.cases[i].alpha}><rect x={r2(40+(i+.15)*barWidth)} y={r2(barTop+barHeight-h)} width={r2(.7*barWidth)} height={r2(h)} fill={i===alphaIndex?'var(--viz-2)':'var(--viz-1)'} fillOpacity=".85"/><text x={r2(40+(i+.5)*barWidth)} y="130" textAnchor="middle" fontSize="10" fill="var(--ink-2)">{data.cases[i].alpha}</text></g>;})}
      <text x="35" y={barTop+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(barMax,2)}</text><text x="35" y={barTop+barHeight+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">0</text>
    </svg></div>
    <p style={paragraph}>El modelo sintético genera X con dos componentes normales estándar, T con probabilidad logística de 2X₀ e Y=0,3X₀+0,8X₁+T(1+1,3X₀)+ε, con ruido normal de desviación 0,4. Se entrenan una representación lineal 2D y dos cabezas lineales con error factual, penalización de balance y regularización L2. Los seis ajustes comparten datos e inicialización; Adam usa 2.000 pasos y semilla {data.seed}.</p>
    <p style={paragraph}>La penalización es la MMD² de núcleo lineal, es decir, la distancia cuadrática entre las medias de las representaciones de ambos brazos. Se muestran las primeras 160 observaciones de prueba; la raíz de PEHE, el error factual y la MMD² usan las {data.test_n} observaciones de prueba, independientes de las {data.train_n} de entrenamiento. La raíz de PEHE es la raíz del error cuadrático medio de CATE; la verdad individual solo se conoce por la simulación.</p>
    <p style={paragraph}>Esta red lineal es una demostración de balance inspirada en CFR, no una reproducción de su arquitectura ni de un benchmark publicado. Una MMD lineal pequeña no demuestra igualdad de distribuciones ni ausencia de confusión; contraer la representación puede perder información útil. Consulta <a href="https://arxiv.org/abs/1606.03976" target="_blank" rel="noreferrer">Shalit y colaboradores</a>.</p>
  </Widget>;
}
