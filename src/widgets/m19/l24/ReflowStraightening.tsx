import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Segmented, Widget, num, type Vec2 } from '@/widgets/kit';
import data from './checkerboard-reflow.json';

type Round='0'|'1'|'2';
type Steps='1'|'2'|'5'|'50';
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
const budgets:Steps[]=['1','2','5','50'];
export default function ReflowStraightening({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [round,setRound]=useState<Round>('0'),[steps,setSteps]=useState<Steps>('1'),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const record=data.records[Number(round)],sample=record.euler[steps], maxW=1.1*Math.max(...data.records.flatMap(r=>budgets.map(k=>r.euler[k].sliced_w1)));
  const paths=Array.from({length:8},(_,i)=>record.midpoint_trajectory.map(frame=>frame[i] as Vec2));
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the reflow round and Euler budget, then compare paths and measured test metrics." : "Cambia la ronda y el presupuesto de Euler; compara con trayectorias y métricas medidas en test."} onReset={()=>{setRound('0');setSteps('1');}} controls={<>
    <Segmented label={en ? "Reflow round" : "Ronda de reflow"} value={round} onChange={setRound} options={[{value:'0',label:'0'},{value:'1',label:'1'},{value:'2',label:'2'}]}/>
    <Segmented label={en ? "Euler steps" : "Pasos de Euler"} value={steps} onChange={setSteps} options={budgets.map(value=>({value,label:value}))}/>
  </>} readouts={<>
    <div><span style={{color:'var(--ink-2)'}}>{en ? <>RMS deviation from the chord</> : <>Desviación RMS de la cuerda</>}</span><br/><strong>{num(record.curvature_rms,4)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>{en ? <>Sliced W1, Euler</> : <>Sliced W1, Euler</>}</span><br/><strong>{num(sample.sliced_w1,4)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>{en ? <>NFE per sample</> : <>NFE por muestra</>}</span><br/><strong>{sample.nfe}</strong></div>
  </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? <>Points show Euler samples at the selected budget. Curves show the reference midpoint integrator at 64 field evaluations.</> : <>Los puntos son muestras Euler con el presupuesto elegido. Las curvas corresponden al integrador de punto medio usado como referencia, con 64 evaluaciones del campo, no al sampler Euler seleccionado.</>}</p>
    {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:'.75rem'}}>
      <Plot x={[-4,4]} y={[-4,4]} height={360} xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Euler samples and reflow trajectories" : "Muestras Euler y trayectorias de reflow"}>
        {data.target_samples.map((p,i)=><PointMark key={`d${i}`} at={p as Vec2} color="var(--ink-2)" r={2.4}/>)}
        {paths.map((path,i)=><Curve key={`p${i}`} points={path} color="var(--viz-1)" width={1.3} opacity={.65}/>)}
        {sample.samples.map((p,i)=><PointMark key={`s${i}`} at={p as Vec2} color="var(--viz-1)" r={2.3}/>)}
      </Plot>
      <Plot x={[0,1.8]} y={[0,maxW]} equal={false} height={260} margin={{left:45,bottom:28,top:12,right:12}} xLabel="log₁₀ NFE" yLabel="sliced W1" ariaLabel={en ? "Empirical distance versus field evaluations" : "Distancia empírica frente a evaluaciones del campo"}>
        {data.records.map((r,i)=>{const points=budgets.map(k=>[Math.log10(Number(k)),r.euler[k].sliced_w1] as Vec2);return <g key={i}><Curve points={points} color={colors[i]} dashed={i===1} width={i===Number(round)?2.8:1.4} opacity={i===Number(round)?1:.6}/>{points.map((p,j)=><PointMark key={j} at={p} color={colors[i]} hollow={i===2} r={3.5}/>)}</g>})}
      </Plot>
    </div>:<div style={{height:350}}/>}
    <div style={{marginTop:'.65rem'}}><Legend items={[{label:(en ? "Test data" : 'Datos de test'),color:'var(--ink-2)'},{label:(en ? "Samples and trajectories" : 'Muestras y trayectorias'),color:'var(--viz-1)'}]}/></div>
    <div style={{display:'flex',flexWrap:'wrap',gap:'.6rem',marginTop:'.35rem'}}>{colors.map((color,i)=><span key={i} style={{display:'inline-flex',alignItems:'center',gap:'.25rem',fontSize:'var(--text-xs)',color:'var(--ink)'}}><svg width="28" height="12" aria-hidden="true"><line x1="1" y1="6" x2="27" y2="6" stroke={color} strokeWidth="2" strokeDasharray={i===1?'5 5':undefined}/><circle cx="14" cy="6" r="3" stroke={color} fill={i===2?'var(--surface)':color}/></svg>{en ? `Round ${i}` : `Ronda ${i}`}</span>)}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.4rem 0 0'}}>{en ? 'W1 curves: round 0 solid with filled markers, round 1 dashed, round 2 solid with hollow markers.' : 'Curvas W1: ronda 0 continua con puntos rellenos, ronda 1 discontinua y ronda 2 continua con puntos huecos.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{en ? <>This short run uses a uniform distribution over eight alternating cells of a 4 × 4 checkerboard. Three 3 → 32 → 32 → 2 MLPs received {data.training_steps} training updates with batch size {data.batch_size}. Each reflow round fits a fresh network on {data.reflow_pairs} pairs of noise and endpoints generated by the previous model using 32 midpoint steps. Rounds are successive, with the test data held out of fitting.</> : <>Experimento real corto sobre ocho celdas alternas uniformes de un tablero 4 × 4: tres MLP 3 → 32 → 32 → 2, entrenadas durante {data.training_steps} actualizaciones con lotes de {data.batch_size}. Cada reflow ajusta una red nueva sobre {data.reflow_pairs} pares de ruido y extremos generados por el modelo anterior con punto medio de 32 pasos. Las rondas son sucesivas; no se utilizaron los datos de test para ajustar.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>Evaluation uses {data.evaluation_count} fixed independent latents with seed {data.evaluation_initial_seed}, and {data.evaluation_count} reference points with seed {data.evaluation_target_seed}. Sliced W1 averages empirical distances over {data.projection_count} fixed projections. RMS deviation measures the distance of the 33 midpoint states from the chord between endpoints, averaged over trajectories and times. These results describe the recorded short run and do not establish a general improvement. See <code>export_checkerboard.py</code> and <code>checkerboard-reflow.json</code>.</> : <>La evaluación usa {data.evaluation_count} latentes fijos independientes, semilla {data.evaluation_initial_seed}, y {data.evaluation_count} puntos de referencia, semilla {data.evaluation_target_seed}. Sliced W1 es la media de las distancias empíricas en {data.projection_count} proyecciones fijas, no W1 bidimensional exacta. La desviación RMS mide la distancia de los 33 estados de punto medio a la cuerda entre los extremos, promediada sobre las trayectorias y tiempos. Estos resultados pertenecen a esta ejecución breve; no garantizan una mejora universal. Código y datos: <code>export_checkerboard.py</code> y <code>checkerboard-reflow.json</code>.</>}</p>
  </Widget>;
}
