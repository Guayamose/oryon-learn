import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Draggable, Legend, Plot, PointMark, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';
import { mixtureScore } from './math';

type Centers = [Vec2, Vec2];
const N=128, LEVELS=12, PER_LEVEL=40, TOTAL=LEVELS*PER_LEVEL, BASE=0.35, HIGH=1.8, LOW=0.1, FACTOR=0.06, SEED=1610;

function run(centers: Centers, weight: number) {
  const initial = rng(SEED), noise = rng(SEED+1);
  const weights = [weight,1-weight];
  let fixed: Vec2[]=Array.from({length:N},(_,i)=>[centers[i<N/2?0:1][0]+BASE*initial.normal(),centers[i<N/2?0:1][1]+BASE*initial.normal()]);
  let annealed: Vec2[]=fixed.map(p=>[...p]);
  const fixedFrames=[fixed], annealedFrames=[annealed];
  for(let step=0;step<TOTAL;step++){
    const level=Math.floor(step/PER_LEVEL), sigma=HIGH*(LOW/HIGH)**(level/(LEVELS-1));
    const variance=BASE*BASE+sigma*sigma, h0=FACTOR*BASE*BASE, h1=FACTOR*sigma*sigma;
    const nextFixed:Vec2[]=[],nextAnnealed:Vec2[]=[];
    for(let i=0;i<N;i++){
      const dx=noise.normal(),dy=noise.normal(), a=mixtureScore(fixed[i],centers,weights,BASE*BASE),b=mixtureScore(annealed[i],centers,weights,variance);
      nextFixed.push([fixed[i][0]+h0*a[0]+Math.sqrt(2*h0)*dx,fixed[i][1]+h0*a[1]+Math.sqrt(2*h0)*dy]);
      nextAnnealed.push([annealed[i][0]+h1*b[0]+Math.sqrt(2*h1)*dx,annealed[i][1]+h1*b[1]+Math.sqrt(2*h1)*dy]);
    }
    fixed=nextFixed;annealed=nextAnnealed;fixedFrames.push(fixed);annealedFrames.push(annealed);
  }
  return {fixedFrames,annealedFrames};
}

function nearFirst(p:Vec2, c:Centers) {return (p[0]-c[0][0])**2+(p[1]-c[0][1])**2 <= (p[0]-c[1][0])**2+(p[1]-c[1][1])**2;}

export default function MixtureWeightBlindness({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [centers,setCenters]=useState<Centers>([[-2.5,0],[2.5,0]]),[weight,setWeight]=useState(.9),[step,setStep]=useState(TOTAL);
  const [mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const paths=useMemo(()=>run(centers,weight),[centers,weight]);
  const fixed=paths.fixedFrames[step],annealed=paths.annealedFrames[step];
  const p0=fixed.filter(p=>nearFirst(p,centers)).length/N,p1=annealed.filter(p=>nearFirst(p,centers)).length/N;
  const level=step===0?0:Math.min(LEVELS-1,Math.floor((step-1)/PER_LEVEL)), currentSigma=HIGH*(LOW/HIGH)**(level/(LEVELS-1));
  const setCenter=(i:0|1,p:Vec2)=>setCenters(old=>old.map((q,j)=>j===i?[Math.max(-3,Math.min(3,p[0])),Math.max(-3,Math.min(3,p[1]))]:q) as Centers);
  const plot=(points:Vec2[],editable:boolean)=><Plot x={[-5,5]} y={[-4,4]} height={270} equal xLabel="x₁" yLabel="x₂" ariaLabel={editable?(en ? "Fixed-noise chains" : 'Cadenas a ruido fijo'):(en ? "Annealed chains" : 'Cadenas con recocido')}>
    {points.map((p,i)=><PointMark key={i} at={p} color={nearFirst(p,centers)?'var(--viz-1)':'var(--viz-3)'} r={2.2} />)}
    {centers.map((p,i)=>editable?<Draggable key={i} value={p} onChange={q=>setCenter(i as 0|1,q)} color="var(--viz-2)" name={`${en ? 'Mean' : 'Media'} ${i+1}`} />:<PointMark key={i} at={p} color="var(--viz-2)" r={5}/>)}
  </Plot>;
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the weight, move the means and step through the chains. Compare how the two methods allocate particles from the same balanced initialization." : "Cambia el peso, mueve las medias y recorre los pasos; compara el reparto desde la misma inicialización equilibrada."} onReset={()=>{setCenters([[-2.5,0],[2.5,0]]);setWeight(.9);setStep(TOTAL);}}
    controls={<><Slider label={en ? "Component 1 weight" : "Peso de la componente 1"} value={weight} min={.1} max={.9} step={.05} onChange={setWeight}/><Slider label={en ? "Completed steps" : "Pasos ejecutados"} value={step} min={0} max={TOTAL} step={1} onChange={setStep}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? "Target weight of component 1" : "Peso objetivo de componente 1"}</span><br/><strong>{num(weight,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Fraction near mean 1, fixed noise" : "Fracción cercana a media 1, fijo"}</span><br/><strong>{num(p0,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Fraction near mean 1, annealed" : "Fracción cercana a media 1, recocido"}</span><br/><strong>{num(p1,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "σ at the annealing level" : "σ del nivel recocido"}</span><br/><strong>{num(currentSigma,3)}</strong></div></>}
  >
    <div style={{minWidth:0}}>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 0.5rem'}}>{en ? "Initialization puts half the particles near each mean regardless of the target weights. Both methods receive the same Gaussian increments." : "El inicio sitúa la mitad de las partículas cerca de cada media, sin usar los pesos del objetivo; ambos métodos reciben los mismos incrementos gaussianos."}</p>
      {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',gap:'0.8rem'}}><div><strong>{en ? 'Unsmoothed score' : 'Score sin suavizar'}</strong>{plot(fixed,true)}</div><div><strong>{en ? 'Annealed score' : 'Score recocido'}</strong>{plot(annealed,false)}</div></div>:<div style={{height:270}}/>}
      <div style={{marginTop:'0.8rem'}}><Legend items={[{label:(en ? "Closer to mean 1" : 'Más cerca de media 1'),color:'var(--viz-1)'},{label:(en ? "Closer to mean 2" : 'Más cerca de media 2'),color:'var(--viz-3)'},{label:(en ? "Means, draggable in the left plot" : 'Medias, arrastrables a la izquierda'),color:'var(--viz-2)'}]}/></div>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'0.5rem 0 0'}}>{en ? <>Two isotropic Gaussians have standard deviation {num(BASE,2)} and weights π and 1 − π. Mixture responsibilities give the exact scores of the original and smoothed distributions. Updates follow x′ = x + α score(x) + √(2α)ξ. Each method uses {N} particles, {TOTAL} steps and seed {SEED}. Fixed noise uses α = {num(FACTOR*BASE*BASE,5)}. Annealing uses {LEVELS} geometrically spaced levels from σ = {num(HIGH,1)} to {num(LOW,1)}, with {PER_LEVEL} steps per level and α = {num(FACTOR,2)}σ². Annealing ends with residual noise and skips final denoising. Both methods use finite discretizations, so they cannot guarantee equilibrium or recovery of the mixture weights.</> : <>Dos gaussianas isotrópicas con desviación {num(BASE,2)} y pesos π y 1 − π; el score de cada distribución, incluida la suavizada, se calcula exactamente por responsabilidades. La actualización es x′ = x + α score(x) + √(2α)ξ. Hay {N} partículas y {TOTAL} pasos en cada método, semilla {SEED}; el fijo usa α = {num(FACTOR*BASE*BASE,5)}, el recocido usa {LEVELS} niveles geométricos de σ = {num(HIGH,1)} a {num(LOW,1)}, {PER_LEVEL} pasos por nivel y α = {num(FACTOR,2)}σ². El método recocido termina con ruido residual: no se aplica denoising final. Ambos son discretizaciones finitas y no garantizan equilibrio ni recuperación de pesos.</>}</p>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'0.5rem 0 0'}}>{en ? <>The fractions count particles by which mean is closer. They can differ from π when the components overlap, since the rule does not identify latent labels. The plot clips particles outside the axes, and the counts still include them. The difference shown depends on the positions, seeds and step budget.</> : <>Las fracciones cuentan proximidad a una media, no la etiqueta latente: si las componentes se solapan, no tienen por qué igualar π. Las partículas que salen de los ejes quedan recortadas, pero se incluyen en los recuentos. La diferencia observada depende de posiciones, semillas y presupuesto.</>}</p>
    </div>
  </Widget>;
}
