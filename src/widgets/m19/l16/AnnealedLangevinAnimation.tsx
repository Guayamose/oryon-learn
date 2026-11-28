import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Legend, Player, Plot, PointMark, Segmented, Slider, Widget, num, rng, useStepper, type Vec2 } from '@/widgets/kit';
import { BOARD_CENTERS, BOARD_STD, BOARD_WEIGHTS, mixtureScore } from './math';

const HIGH=1.5, LOW=.12, N=96, RATE=.05, SEED=1620;
type Finish='ruidoso'|'denoised';
function schedule(levels:number){return Array.from({length:levels},(_,i)=>HIGH*(LOW/HIGH)**(i/(levels-1)));}
function simulate(levels:number,each:number){
  const random=rng(SEED), sigmas=schedule(levels);
  let points:Vec2[]=Array.from({length:N},()=>[random.normal(0,2),random.normal(0,2)]);
  const frames=[points];
  for(const sigma of sigmas){
    const v=BOARD_STD**2+sigma**2,h=RATE*sigma*sigma;
    for(let t=0;t<each;t++)points=points.map((p):Vec2=>{const s=mixtureScore(p,BOARD_CENTERS,BOARD_WEIGHTS,v);return [p[0]+h*s[0]+Math.sqrt(2*h)*random.normal(),p[1]+h*s[1]+Math.sqrt(2*h)*random.normal()];});
    frames.push(points);
  }
  const denoised=points.map((p):Vec2=>{const s=mixtureScore(p,BOARD_CENTERS,BOARD_WEIGHTS,BOARD_STD**2+LOW**2);return [p[0]+LOW**2*s[0],p[1]+LOW**2*s[1]];});
  return {frames,denoised,sigmas};
}

export default function AnnealedLangevinAnimation({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [levels,setLevels]=useState(8),[each,setEach]=useState(20),[finish,setFinish]=useState<Finish>('ruidoso'),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const player=useStepper(levels+1,{interval:700});
  const result=useMemo(()=>simulate(levels,each),[levels,each]);
  const index=Math.min(player.step,levels),sigma=result.sigmas[Math.max(0,index-1)];
  const points=index===levels&&finish==='denoised'?result.denoised:result.frames[index];
  const vectors=Array.from({length:49},(_,i)=>{const p:Vec2=[-3+(i%7),-3+Math.floor(i/7)],s=mixtureScore(p,BOARD_CENTERS,BOARD_WEIGHTS,BOARD_STD**2+sigma*sigma),m=Math.hypot(...s),f=m ? 0.3*Math.tanh(m/3)/m : 0;return {p,q:[p[0]+f*s[0],p[1]+f*s[1]] as Vec2};});
  const setConfig=(l:number,k:number)=>{player.reset();setLevels(l);setEach(k);};
  return <Widget locale={locale} layout="bottom" hint={en ? "Play through the levels. Change their number and the steps per level, then compare the output with and without final denoising." : "Reproduce los niveles, cambia su número y los pasos por nivel y compara el resultado con y sin denoising final."} onReset={()=>{setConfig(8,20);setFinish('ruidoso');}}
    controls={<><Slider label={en ? "Levels" : "Niveles"} value={levels} min={3} max={12} step={1} onChange={v=>setConfig(v,each)}/><Slider label={en ? "Steps per level" : "Pasos por nivel"} value={each} min={5} max={40} step={5} onChange={v=>setConfig(levels,v)}/><Segmented label={en ? "Final output" : "Al finalizar"} value={finish} onChange={setFinish} options={[{value:'ruidoso',label:(en ? "With residual noise" : 'Con ruido residual')},{value:'denoised',label:(en ? "Tweedie denoising" : 'Denoising Tweedie')}]}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? "Completed level" : "Nivel completado"}</span><br/><strong>{index} / {levels}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "σ for the displayed field" : "σ del campo mostrado"}</span><br/><strong>{num(sigma,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Langevin steps" : "Pasos de Langevin"}</span><br/><strong>{index*each} / {levels*each}</strong></div></>}
  >
    <div style={{minWidth:0}}>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? "The target is a checkerboard of eight Gaussians. Each level displays the exact score of the smoothed mixture." : "El objetivo es un tablero de ocho gaussianas, no el tablero uniforme: se representa el score analítico de la mezcla suavizada en cada nivel."}</p>
      <div style={{maxWidth:520,margin:'0 auto'}}>{mounted?<Plot x={[-4,4]} y={[-4,4]} height={340} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Particles and exact score of the Gaussian checkerboard" : "Partículas y score exacto del tablero gaussiano"}>
        {vectors.map((v,i)=><Arrow key={i} from={v.p} to={v.q} color="var(--ink-2)" width={1.1}/>)}
        {BOARD_CENTERS.map((p,i)=><PointMark key={`c${i}`} at={p} color="var(--viz-2)" r={3}/>)}
        {points.map((p,i)=><PointMark key={i} at={p} color="var(--viz-1)" r={2.6}/>)}
      </Plot>:<div style={{height:340}}/>}</div>
      <div style={{margin:'0.8rem 0'}}><Player locale={locale} stepper={player} label={i=>`${en ? 'Level' : 'Nivel'} ${i} / ${levels}`}/></div>
      <Legend items={[{label:(en ? "Particles" : 'Partículas'),color:'var(--viz-1)'},{label:(en ? "Component centers" : 'Centros de componentes'),color:'var(--viz-2)'},{label:(en ? "Exact score direction" : 'Dirección del score exacto'),color:'var(--ink-2)',kind:'line'}]}/>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{en ? <>Eight Gaussians have equal weight 1/8 and standard deviation {num(BOARD_STD,2)}. They are centered on alternating squares. The smoothed mixture has component variance {num(BOARD_STD,2)}² + σ² and uses its exact score. Initialization draws {N} 2D Gaussian samples with standard deviation 2 and seed {SEED}. Each step is x′ = x + α score(x) + √(2α)ξ, where α = {num(RATE,2)}σ² and the endpoints are σ = {num(HIGH,1)} and {num(LOW,2)}. Arrow lengths are compressed to show directions.</> : <>Ocho gaussianas de peso 1/8 y desviación {num(BOARD_STD,2)}, situadas en casillas alternas. Se usa la varianza {num(BOARD_STD,2)}² + σ² y el score exacto de esa mezcla, no una red entrenada. Partimos de {N} normales 2D con desviación 2, semilla {SEED}; cada paso es x′ = x + α score(x) + √(2α)ξ, con α = {num(RATE,2)}σ² y extremos σ = {num(HIGH,1)} y {num(LOW,2)}. Las longitudes de las flechas están comprimidas para mostrar dirección.</>}</p>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>At the final level, Tweedie denoising applies x + σ² score(x,σ) to each particle. This gives the posterior mean of the Gaussian target conditional on the noisy state. Finite steps and the chosen budget can leave bias. The plot clips particles outside its visible axes.</> : <>En el último nivel la opción Tweedie aplica x + σ² score(x,σ) a cada partícula: es la media posterior del objetivo gaussiano dado ese estado ruidoso, no una muestra exacta de la distribución original. El paso finito y el presupuesto elegido pueden dejar sesgo. Fuera de los ejes visibles hay partículas recortadas.</>}</p>
    </div>
  </Widget>;
}
