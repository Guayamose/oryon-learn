import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import { steps, trajectory, type Method } from './DiceTrainingModel';

const px=(n:number)=>r2(45+270*n/steps),py=(v:number)=>r2(173-140*v);

export default function DiceVsCE({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [prevalence,setPrevalence]=useState(10),[rate,setRate]=useState(1),[step,setStep]=useState(200),[method,setMethod]=useState<Method>('dice');
  const ce=useMemo(()=>trajectory(prevalence/100,'ce',rate),[prevalence,rate]);
  const dice=useMemo(()=>trajectory(prevalence/100,'dice',rate),[prevalence,rate]);
  const selected=(method==='ce'?ce:dice)[step];
  const path=(frames:typeof ce)=>frames.map((frame,i)=>`${i?'L':'M'} ${px(i)} ${py(frame.iou)}`).join(' ');
  const reset=()=>{setPrevalence(10);setRate(1);setStep(200);setMethod('dice');};
  return <Widget layout="bottom" hint={en?"Change prevalence and move through the steps of both optimizations.":"Cambia la proporción y recorre los pasos de las dos optimizaciones."} onReset={reset}
    controls={<>
      <Slider label={en?"Object pixels, percentage":"Píxeles de objeto, porcentaje"} min={1} max={50} step={1} value={prevalence} onChange={setPrevalence}/>
      <Slider label={en?"Descent rate":"Tasa de descenso"} min={.2} max={2} step={.2} value={rate} onChange={v=>setRate(r2(v))}/>
      <Slider label={en?"Training step":"Paso de entrenamiento"} min={0} max={steps} step={1} value={step} onChange={setStep}/>
      <Segmented<Method> label={en?"Inspect trajectory":"Inspeccionar trayectoria"} value={method} onChange={setMethod} options={[{value:'ce',label:(en?"Cross-entropy":"Entropía cruzada")},{value:'dice',label:(en?"Soft Dice":"Dice suave")}]}/>
    </>}
    readouts={<>
      <Readout label={en?"Object IoU, CE":"IoU de objeto, CE"} value={pct(ce[step].iou,1)}/>
      <Readout label={en?"Object IoU, Dice":"IoU de objeto, Dice"} value={pct(dice[step].iou,1)} emphasis/>
      <Readout label={en?"Accuracy, selected trajectory":"Exactitud, trayectoria elegida"} value={pct(selected.accuracy,1)}/>
      <Readout label={en?"Loss of selected trajectory":"Pérdida de la trayectoria elegida"} value={num(selected.loss,4)}/>
      <Readout label={en?"TP / FP / FN per 1000 pixels":"VP / FP / FN por 1000 píxeles"} value={`${num(1000*selected.tp,0)} / ${num(1000*selected.fp,0)} / ${num(1000*selected.fn,0)}`}/>
      <Readout label={en?"Probability with x = 1":"Probabilidad con x = 1"} value={pct(selected.highFeatureProb,2)}/>
      <Readout label={en?"Probability with x = −0.2":"Probabilidad con x = −0,2"} value={pct(selected.lowFeatureProb,2)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Synthetic model: each pixel has a feature x that can take two values. A σ(wx + b) classifier learns with full-batch gradient descent. CE and Dice start from the same parameters; IoU predicts object when probability is ≥ 0.5.</> : <>Modelo sintético: cada píxel tiene una característica x que puede tomar dos valores. Un clasificador σ(wx + b) aprende con descenso de gradiente de lote completo. CE y Dice parten de los mismos parámetros; la IoU usa predicción de objeto cuando la probabilidad es ≥ 0,5.</>}</p>
    <strong style={{fontSize:'var(--text-sm)'}}>{en?"Object IoU during training":"IoU del objeto durante el entrenamiento"}</strong>
    <svg viewBox="0 0 340 205" role="img" aria-label={en?"Calculated object IoU over training with CE and Dice":"Evolución calculada de la IoU de objeto con CE y Dice"} style={{display:'block',width:'100%',height:'auto',maxWidth:540}}>
      {[0,.5,1].map(v=><g key={v}><line x1={px(0)} x2={px(steps)} y1={py(v)} y2={py(v)} stroke="var(--line)"/><text x="39" y={py(v)+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{num(v,1)}</text><text x={px(v*steps)} y="191" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{num(v*steps,0)}</text></g>)}
      <path d={path(ce)} fill="none" stroke="var(--viz-1)" strokeWidth={method==='ce'?2.7:1.5}/><path d={path(dice)} fill="none" stroke="var(--viz-3)" strokeWidth={method==='dice'?2.7:1.5}/>
      <line x1={px(step)} x2={px(step)} y1="32" y2="173" stroke="var(--ink-2)" strokeDasharray="4 3"/>
      <circle cx={px(step)} cy={py(ce[step].iou)} r="4" fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1"/><circle cx={px(step)} cy={py(dice[step].iou)} r="4" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="1"/>
      <text x="180" y="205" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{en?"Step":"Paso"}</text><text x="46" y="20" fontSize="12" fill="var(--ink-2)">{en?"Object IoU":"IoU objeto"}</text>
    </svg>
    <Legend items={[{label:(en?"Cross-entropy":"Entropía cruzada"),color:'var(--viz-1)'},{label:(en?"Soft Dice":"Dice suave"),color:'var(--viz-3)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The curve changes in jumps: training updates probabilities continuously, but binary IoU changes only when a probability crosses 0.5. Both methods rerun from the same start when prevalence or rate changes.</> : <>La curva cambia a saltos: el entrenamiento actualiza probabilidades continuamente, pero la IoU binaria cambia solo cuando una probabilidad cruza 0,5. Ambos métodos se vuelven a ejecutar desde el mismo inicio al cambiar proporción o tasa.</>}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Step {step}, {method === "ce" ? "CE" : "Dice"} trajectory: w = {num(selected.w,4)}, b = {num(selected.b,4)}. For x = 1 probability is {pct(selected.highFeatureProb,2)}; for x = −0.2 it is {pct(selected.lowFeatureProb,2)}.</> : <>Paso {step}, trayectoria {method==='ce'?'CE':'Dice'}: w = {num(selected.w,4)}, b = {num(selected.b,4)}. Para x = 1 la probabilidad es {pct(selected.highFeatureProb,2)}; para x = −0,2 es {pct(selected.lowFeatureProb,2)}.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Of object pixels, 60% have x = 1 and 40% x = −0.2; of background pixels, 20% have x = 1 and 80% x = −0.2. These are deterministic groups with both classes at each x value, not a convolutional network or measurements on real images. The composition corresponds to a batch of 1000 pixels at the control’s proportions.</> : <>De los píxeles de objeto, el 60 % tiene x = 1 y el 40 % x = −0,2; del fondo, el 20 % tiene x = 1 y el 80 % x = −0,2. Son grupos deterministas con ambas clases en cada valor de x, no una red convolucional ni una medición en imágenes reales. La composición equivale a un lote de 1000 píxeles para las proporciones del control.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>CE averages −[y log p + (1 − y) log(1 − p)] with group frequencies. Soft Dice uses 1 − (2Σwᵢyᵢpᵢ + ε)/(Σwᵢpᵢ + Σwᵢyᵢ + ε), with Σwᵢ = 1 and ε = 10⁻⁶. Both start at w = 0, b = −2 and apply 200 simultaneous descent steps to both parameters.</> : <>CE promedia −[y log p + (1 − y) log(1 − p)] con las frecuencias de los grupos. Dice suave usa 1 − (2Σwᵢyᵢpᵢ + ε)/(Σwᵢpᵢ + Σwᵢyᵢ + ε), con Σwᵢ = 1 y ε = 10⁻⁶. En ambos casos se inicia w = 0, b = −2 y se aplican 200 pasos simultáneos de descenso sobre ambos parámetros.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Prevalence, threshold, feature and initialization affect the result. This simulation shows a possible mechanism; it does not prove that one loss is always better or replace evaluation on held-out masks.</> : <>La prevalencia, el umbral, la característica y la inicialización afectan al resultado. Esta simulación muestra un mecanismo posible, no demuestra que una pérdida sea siempre mejor ni sustituye una evaluación en máscaras reservadas.</>}</p>
  </Widget>;
}
