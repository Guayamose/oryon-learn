import { useEffect, useMemo, useRef, useState } from 'react';
import { Arrow, Button, Curve, Legend, Plot, PointMark, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';
import { copyModel, example, forward, loss, makeModel, makeTrainer, targetPoint, type Dataset, type Model } from './fm-math';

const UPDATES=1500, TEST=256, N=64;
type Steps='1'|'2'|'5'|'50';
function sampleTrajectories(model:Model, steps:number):Vec2[][] {
  const r=rng(2304);
  return Array.from({length:N},()=>{
    let x:Vec2=[r.normal(),r.normal()]; const path:Vec2[]=[x];
    for(let i=0;i<steps;i++){const v=forward(model,x,i/steps);x=[x[0]+v[0]/steps,x[1]+v[1]/steps];path.push(x);}
    return path;
  });
}
export default function FMTrainingLive(){
  const [kind,setKind]=useState<Dataset>('moons'),[steps,setSteps]=useState<Steps>('5'),[time,setTime]=useState(.5);
  const [model,setModel]=useState<Model>(()=>makeModel()),[history,setHistory]=useState<Vec2[]>([]),[iteration,setIteration]=useState(0),[running,setRunning]=useState(false),[mounted,setMounted]=useState(false);
  const generation=useRef(0);
  useEffect(()=>{setMounted(true);return()=>{generation.current++;};},[]);
  const test=useMemo(()=>{const r=rng(2303);return Array.from({length:TEST},()=>example(kind,r));},[kind]);
  const reference=useMemo(()=>{const r=rng(2305);return Array.from({length:160},()=>targetPoint(kind,r));},[kind]);
  const samples=useMemo(()=>sampleTrajectories(model,Number(steps)),[model,steps]);
  const testLoss=loss(model,test), maximum=Math.max(2,...history.map(p=>p[1]),testLoss)*1.1;
  const arrows=useMemo(()=>Array.from({length:49},(_,i)=>{const p:Vec2=[-3+i%7,-3+Math.floor(i/7)],v=forward(model,p,time),n=Math.hypot(...v),scale=n ? .34*Math.tanh(n/2)/n:0;return {p,q:[p[0]+scale*v[0],p[1]+scale*v[1]] as Vec2};}),[model,time]);
  function reset(next=kind){generation.current++;setRunning(false);setKind(next);setIteration(0);setHistory([]);setModel(makeModel());}
  function train(){
    const token=++generation.current, trainer=makeTrainer(kind);let n=0;const points:Vec2[]=[[0,loss(trainer.model,test)]];
    setRunning(true);setModel(copyModel(trainer.model));setIteration(0);setHistory([...points]);
    const chunk=()=>{if(token!==generation.current)return;for(let i=0;i<50&&n<UPDATES;i++,n++)trainer.update();points.push([n,loss(trainer.model,test)]);setModel(copyModel(trainer.model));setIteration(n);setHistory([...points]);if(n<UPDATES)requestAnimationFrame(chunk);else setRunning(false);};
    requestAnimationFrame(chunk);
  }
  return <Widget layout="bottom" hint="Entrena, cambia los pasos de Euler y compara el campo a distintos tiempos." onReset={()=>{reset('moons');setSteps('5');setTime(.5);}} controls={<>
    <Segmented label="Datos objetivo" value={kind} onChange={reset} options={[{value:'moons',label:'Dos lunas'},{value:'board',label:'Tablero'}]}/>
    <Segmented label="Pasos de Euler" value={steps} onChange={setSteps} options={(['1','2','5','50'] as Steps[]).map(value=>({value,label:value}))}/>
    <Slider label="Tiempo del campo" value={time} min={0} max={1} step={.05} onChange={setTime}/>
    <Button onClick={train} disabled={running}>{iteration?'Entrenar de nuevo':'Entrenar en el navegador'}</Button>
    {running&&<Button onClick={()=>{generation.current++;setRunning(false);}}>Detener</Button>}
  </>} readouts={<>
    <div><span style={{color:'var(--ink-2)'}}>Actualizaciones</span><br/><strong>{iteration} / {UPDATES}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>Pérdida CFM en test</span><br/><strong>{num(testLoss,3)}</strong></div>
    <div><span style={{color:'var(--ink-2)'}}>Evaluaciones por muestra</span><br/><strong>{steps}</strong></div>
  </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Los puntos del objetivo se comparan con muestras que parten del mismo ruido al cambiar el número de pasos. El campo se dibuja en el tiempo elegido; las líneas siguen ocho trayectorias completas.</p>
    {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:'.75rem'}}>
      <Plot x={[-3.7,3.7]} y={[-3.7,3.7]} height={360} ariaLabel="Objetivo, muestras Euler y campo aprendido" xLabel="x₁" yLabel="x₂">
        {reference.map((p,i)=><PointMark key={`r${i}`} at={p} color="var(--ink-2)" r={2.3}/>)}
        {arrows.map((a,i)=><Arrow key={`a${i}`} from={a.p} to={a.q} color="var(--viz-3)" width={1}/>)}
        {samples.slice(0,8).map((path,i)=><Curve key={`p${i}`} points={path} color="var(--viz-1)" opacity={.6} width={1.2}/>)}
        {samples.map((path,i)=><PointMark key={`s${i}`} at={path[path.length-1]} color="var(--viz-1)" r={2.5}/>)}
      </Plot>
      <Plot x={[0,UPDATES]} y={[0,maximum]} height={250} equal={false} margin={{left:44,bottom:28,top:12,right:12}} xLabel="actualización" yLabel="CFM" ariaLabel="Pérdida CFM en test frente a actualizaciones">
        {history.length>1&&<Curve points={history} color="var(--viz-2)" width={2}/>}
        <PointMark at={[iteration,testLoss]} color="var(--viz-2)" r={3}/>
      </Plot>
    </div>:<div style={{height:350}}/>}
    <div style={{marginTop:'.65rem'}}><Legend items={[{label:'Datos objetivo',color:'var(--ink-2)'},{label:'Muestras y ocho trayectorias Euler',color:'var(--viz-1)'},{label:'Campo de la red',color:'var(--viz-3)',kind:'line'},{label:'Pérdida CFM en test',color:'var(--viz-2)',kind:'line'}]}/></div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Cada actualización usa 64 pares nuevos: z normal estándar, dato x₁, t uniforme, xₜ = (1 − t)z + tx₁ y objetivo x₁ − z. La red 3 → 24 → 2 usa tanh y Adam con tasa 0,004. Entrena {UPDATES} actualizaciones en bloques cancelables; inicialización y lotes usan semillas 2301 y 2302. La pérdida mostrada es la suma de errores cuadrados por coordenada promediada sobre {TEST} pares de test fijos independientes, semilla 2303. El ruido para las {N} muestras es fijo, semilla 2304; los puntos objetivo usan la 2305.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Las lunas son dos semicírculos con ruido gaussiano de desviación 0,08; el tablero selecciona una de ocho casillas alternas y una posición uniforme en ella. El mínimo de CFM puede ser positivo por la variación de velocidades condicionales, pero un ajuste corto no identifica ese mínimo. La pérdida no mide por sí sola calidad de muestras y más pasos no corrigen necesariamente un campo mal aprendido. Los puntos fuera del plano visible quedan recortados.</p>
  </Widget>;
}
