import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Toggle, Widget, num, r2, useNarrow } from '@/widgets/kit';
import { CENTER_MOMENTUM, INITIAL, LEARNING_RATE, STEPS, STUDENT_TEMPERATURE, TEACHER_MOMENTUM, simulate, type Snapshot } from './DinoToyModel';

function Curve({history,step,kind,narrow,en}:{history:Snapshot[];step:number;kind:'entropy'|'kl';narrow:boolean;en:boolean}) {
  const left=narrow?68:48,right=402,top=16,bottom=112,width=right-left,height=bottom-top;
  const limit=kind==='entropy'?Math.log(3):Math.max(1e-4,...history.map(row=>row.kl));
  const x=(i:number)=>r2(left+width*i/STEPS),y=(value:number)=>r2(bottom-height*value/limit);
  const path=(values:number[])=>values.map((value,i)=>`${i?'L':'M'}${x(i)} ${y(value)}`).join(' ');
  return <svg viewBox="0 0 420 155" role="img" aria-label={kind==='entropy'?(en?"Teacher entropies by step":"Entropías del profesor por paso"):(en?"Teacher-to-student KL divergence by step":"Divergencia KL de profesor a alumno por paso")} style={{display:'block',width:'100%',height:'auto'}}>
    <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)"/>
    <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--line)"/>
    <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?14:10}>{num(limit,limit<.01?5:2)}</text>
    <text x={left-6} y={bottom+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?14:10}>0</text>
    <text x={left} y="130" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?14:10}>0</text>
    <text x={right} y="130" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?14:10}>{STEPS}</text>
    <text x={(left+right)/2} y="150" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?14:10}>{en?"Model step":"Paso del modelo"}</text>
    {kind==='entropy'?<>
      <path d={path(history.map(row=>row.sampleEntropy))} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      <path d={path(history.map(row=>row.marginalEntropy))} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 3"/>
    </>:<path d={path(history.map(row=>row.kl))} fill="none" stroke="var(--viz-3)" strokeWidth="2"/>}
    <line x1={x(step)} x2={x(step)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="2 3"/>
  </svg>;
}

export default function DinoCollapseLab({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [centered,setCentered]=useState(true),[sharpen,setSharpen]=useState(true),[temperature,setTemperature]=useState(.2),[step,setStep]=useState(STEPS);
  const narrow=useNarrow();
  const history=useMemo(()=>simulate({centered,sharpen,temperature}),[centered,sharpen,temperature]);
  const current=history[step],gap=current.marginalEntropy-current.sampleEntropy;
  const reset=()=>{setCentered(true);setSharpen(true);setTemperature(.2);setStep(STEPS);};
  return <Widget layout="bottom" ariaLabel={en?"Centering and sharpening in a self-distillation model":"Centrado y afilado en un modelo de autodestilación"} onReset={reset}
    hint={en?"Toggle centering and sharpening, adjust temperature and move through steps. Each change recalculates from the same initial state.":"Activa o desactiva el centrado y el afilado, ajusta la temperatura y recorre los pasos. Cada cambio recalcula desde el mismo estado inicial."}
    controls={<>
      <Toggle label={en?"Center teacher logits":"Centrar logits del profesor"} checked={centered} onChange={setCentered}/>
      <Toggle label={en?"Apply teacher temperature":"Aplicar temperatura al profesor"} checked={sharpen} onChange={setSharpen}/>
      <Slider label={en?"Teacher temperature when enabled":"Temperatura del profesor cuando está activa"} min={.1} max={1} step={.05} value={temperature} onChange={setTemperature} disabled={!sharpen} format={v=>num(v,2)}/>
      <Slider label={en?"Model step":"Paso del modelo"} min={0} max={STEPS} step={1} value={step} onChange={setStep}/>
    </>}
    readouts={<>
      <Readout label={en?"Mean per-sample entropy":"Entropía media por muestra"} value={`${num(current.sampleEntropy,4)} nats`}/>
      <Readout label={en?"Marginal entropy":"Entropía marginal"} value={`${num(current.marginalEntropy,4)} nats`}/>
      <Readout label={en?"Entropy difference":"Diferencia de entropías"} value={`${num(gap,4)} nats`}/>
      <Readout label={en?"Teacher-to-student KL":"KL profesor a alumno"} value={`${num(current.kl,5)} nats`}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>This is a deterministic toy model: four inputs with three free logits each. There are no images, crops or neural network. Curves come from the equations below, not real DINO training.</> : <>Es un modelo de juguete determinista: cuatro entradas con tres logits libres cada una. No hay imágenes, recortes ni red neuronal. Las curvas resultan de las ecuaciones indicadas abajo, no de un entrenamiento real de DINO.</>}</p>
    <p style={{fontSize:'var(--text-sm)',fontWeight:600,margin:'8px 0 0'}}>{en?"Teacher entropies, in nats":"Entropías del profesor, en nats"}</p>
    <Curve en={en} history={history} step={step} kind="entropy" narrow={narrow}/>
    <Legend items={[{label:(en?"Mean H per input":"Media de H por entrada"),color:'var(--viz-1)'},{label:(en?"H of the mean distribution":"H de la distribución media"),color:'var(--viz-2)',kind:'dash'}]}/>
    <p style={{fontSize:'var(--text-sm)',fontWeight:600,margin:'12px 0 0'}}>{en?"Mean teacher-to-student KL, in nats":"KL medio profesor a alumno, en nats"}</p>
    <Curve en={en} history={history} step={step} kind="kl" narrow={narrow}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The vertical KL scale adapts to the trajectory maximum, with a minimum of 0.0001 nats when that maximum is very small; entropies use a fixed 0 to ln(3) scale. The vertical line marks the selected step.</> : <>La escala vertical de KL se adapta al máximo de la trayectoria, con un mínimo de 0,0001 nats cuando el máximo es muy pequeño; las entropías usan escala fija de 0 a ln(3). La línea vertical marca el paso seleccionado.</>}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Teacher distributions at step {step}; each row corresponds to a synthetic input and sums to one except for rounding:</> : <>Distribuciones del profesor en el paso {step}; cada fila corresponde a una entrada sintética y suma uno salvo redondeo:</>}</p>
    <div style={{overflowX:'auto'}}><table style={{borderCollapse:'collapse',fontSize:'var(--text-sm)',width:'100%',textAlign:'right'}}><thead><tr><th style={{textAlign:'left'}}>{en?"Input":"Entrada"}</th><th>{en?"Output 1":"Salida 1"}</th><th>{en?"Output 2":"Salida 2"}</th><th>{en?"Output 3":"Salida 3"}</th></tr></thead><tbody>
      {current.teacher.map((row,i)=><tr key={i}><th style={{textAlign:'left'}}>{i+1}</th>{row.map((value,j)=><td key={j}>{num(value,4)}</td>)}</tr>)}
    </tbody></table></div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Low per-sample entropy may describe confident predictions; if marginal entropy is also low, all may concentrate on the same output. A high marginal and high per-sample entropy may correspond to uniform outputs. Their difference measures statistical variation of outputs across inputs, not semantic meaning. Zero KL only says student and teacher agree per input; it does not prove collapse.</> : <>Una entropía por muestra baja puede describir predicciones definidas; si también la marginal es baja, todas pueden concentrarse en la misma salida. Una marginal alta con entropía por muestra alta puede corresponder a salidas uniformes. La diferencia entre ambas mide variación estadística de estas salidas entre entradas, no su significado semántico. KL igual a cero solo dice que alumno y profesor coinciden por entrada; no prueba colapso.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Shared initialization, in input order: {INITIAL.map(row=>`[${row.join(", ")}]`).join("; ")}. With centering enabled, p = softmax((t − c)/τ); otherwise c = 0. If temperature is disabled, τ = 1; if enabled, τ = {num(temperature,2)}. The student uses q = softmax(s/{STUDENT_TEMPERATURE}).</> : <>Inicialización común, en orden por entradas: {INITIAL.map(row=>`[${row.join(', ')}]`).join('; ')}. Con el centrado activo, p = softmax((t − c)/τ); si está desactivado se usa c = 0. Si se desactiva la temperatura, τ = 1; si está activa, τ = {num(temperature,2)}. El alumno usa q = softmax(s/{STUDENT_TEMPERATURE}).</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>At each step the student updates each logit as s ← s − {LEARNING_RATE}(q − p)/(4 × {STUDENT_TEMPERATURE}), the gradient of mean cross-entropy with p fixed. Then t ← {TEACHER_MOMENTUM}t + {num(1-TEACHER_MOMENTUM,2)} new s and, when enabled, c ← {CENTER_MOMENTUM}c + {num(1-CENTER_MOMENTUM,2)} mean(previous t). The initial center is zero. This EMA applies to individual logits: in DINO the EMA applies to teacher-network parameters and its inputs are different views. The mechanisms can help in a particular recipe but do not guarantee avoidance of all collapse.</> : <>En cada paso el alumno actualiza cada logit como s ← s − {LEARNING_RATE}(q − p)/(4 × {STUDENT_TEMPERATURE}), gradiente de la entropía cruzada media con p fijado. Después t ← {TEACHER_MOMENTUM}t + {num(1-TEACHER_MOMENTUM,2)}s nuevo y, si está activo, c ← {CENTER_MOMENTUM}c + {num(1-CENTER_MOMENTUM,2)} media(t anterior). El centro inicial es cero. Esta EMA se aplica a logits individuales: en DINO la EMA se aplica a los parámetros de la red profesora y sus entradas son vistas distintas. Los mecanismos pueden ayudar en una receta concreta, pero no garantizan evitar todos los colapsos.</>}</p>
  </Widget>;
}
