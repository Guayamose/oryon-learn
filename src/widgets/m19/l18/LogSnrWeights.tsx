import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { LineChart, Segmented, Widget, num } from '@/widgets/kit';
import { sigmoid } from './math';

type Recipe='personal'|'ddpm'|'edm'|'fm';
type Param='epsilon'|'x0'|'v'|'score';
type Sampling='uniforme'|'tardio';
type Weight='unidad'|'minsnr';
const LOW=.02, HIGH=.98, LIMIT=2*Math.log(1/Math.tan(Math.PI*LOW/2)), N=400, GAMMA=5;
function density(l:number,recipe:Recipe,param:Param,sampling:Sampling,weight:Weight){
  if(recipe==='edm') {const normal=Math.exp(-.5*((l-2.4)/2.4)**2)/(2.4*Math.sqrt(2*Math.PI));return normal*(Math.exp(-l)+.25)/.25;}
  if(recipe==='fm')return .5*Math.exp(-l/2);
  const t=2/Math.PI*Math.atan(Math.exp(-l/2)), jac=Math.sin(Math.PI*t)/(2*Math.PI);
  const p=recipe==='ddpm'||sampling==='uniforme'?1/(HIGH-LOW):2*t/(HIGH*HIGH-LOW*LOW);
  const abar=sigmoid(l),sig2=1-abar,snr=Math.exp(l);
  const factor=recipe==='ddpm'||param==='epsilon'?1:param==='x0'?sig2/abar:param==='v'?1/abar:1/sig2;
  const direct=recipe==='ddpm'||weight==='unidad'?1:param==='epsilon'?Math.min(snr,GAMMA)/snr:param==='x0'?Math.min(snr,GAMMA):param==='v'?Math.min(snr,GAMMA)/(snr+1):sig2*Math.min(snr,GAMMA)/snr;
  return p*jac*factor*direct;
}
export default function LogSnrWeights({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [recipe,setRecipe]=useState<Recipe>('personal'),[param,setParam]=useState<Param>('epsilon'),[sampling,setSampling]=useState<Sampling>('uniforme'),[weight,setWeight]=useState<Weight>('unidad'),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const data=useMemo(()=>{const xs=Array.from({length:N+1},(_,i)=>-LIMIT+2*LIMIT*i/N),ys=xs.map(l=>density(l,recipe,param,sampling,weight)),h=2*LIMIT/N,integral=h*(ys.reduce((a,b)=>a+b,0)-(ys[0]+ys[N])/2);return {integral,points:xs.map((x,i):[number,number]=>[x,ys[i]/integral]),baseline:xs.map((x):[number,number]=>[x,1/(2*LIMIT)])}},[recipe,param,sampling,weight]);
  const ymax=Math.max(...data.points.map(p=>p[1]),1/(2*LIMIT))*1.12;
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the target, its weight and the time distribution, then compare presets." : "Cambia el objetivo, su peso y la distribución de tiempo; después compara las recetas."} onReset={()=>{setRecipe('personal');setParam('epsilon');setSampling('uniforme');setWeight('unidad')}}
    controls={<><Segmented label={en ? "Preset" : "Receta"} value={recipe} onChange={setRecipe} options={[{value:'personal',label:(en ? "Custom" : 'Personal')},{value:'ddpm',label:'DDPM'},{value:'edm',label:'EDM'},{value:'fm',label:'FM-OT'}]}/>{recipe==='personal'&&<><Segmented label={en ? "Target" : "Objetivo"} value={param} onChange={setParam} options={[{value:'epsilon',label:'ε'},{value:'x0',label:'x₀'},{value:'v',label:'v'},{value:'score',label:'Score'}]}/><Segmented label={en ? "Direct weighting" : "Ponderación directa"} value={weight} onChange={setWeight} options={[{value:'unidad',label:(en ? "Unit weight" : 'Unidad')},{value:'minsnr',label:'Min-SNR 5'}]}/><Segmented label={en ? "Distribution of t" : "Distribución de t"} value={sampling} onChange={setSampling} options={[{value:'uniforme',label:(en ? "Uniform" : 'Uniforme')},{value:'tardio',label:(en ? "Proportional to t" : 'Proporcional a t')}]}/></>}</>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? "Log SNR interval" : "Intervalo de log SNR"}</span><br/><strong>[{num(-LIMIT,2)}, {num(LIMIT,2)}]</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Unnormalized integral" : "Integral sin normalizar"}</span><br/><strong>{num(data.integral,4)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? "Density of the squared ε error per unit of λ = log SNR. Each curve is normalized over the plotted interval." : "Densidad respecto al error cuadrático de ε por unidad de λ = log SNR. Las curvas se normalizan por separado en el intervalo representado."}</p>
    {mounted?<LineChart series={[{name:(en ? "Selected target" : 'Objetivo elegido'),color:'var(--viz-1)',points:data.points},{name:(en ? "Continuous ELBO, uniform reference" : 'ELBO continuo, referencia uniforme'),color:'var(--viz-2)',points:data.baseline}]} x={{label:'λ = log SNR',domain:[-LIMIT,LIMIT]}} y={{label:(en ? "normalized density" : 'densidad normalizada'),domain:[0,ymax]}} height={260} endDots={false} hover={false}/>:<div style={{height:260}}/>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{en ? <>The custom preset uses an ideal cosine VP path a = cos(πt/2), σ = sin(πt/2), over 0.02 ≤ t ≤ 0.98. The density is p(t) · direct weight · conversion factor / |dλ/dt|. The factors for ε, x₀, v and score are 1, σ²/a², 1/a² and 1/σ². Late-time sampling uses p(t) = 2t/(0.98² − 0.02²). The range excludes the endpoints, where conversion can be singular. Min-SNR with γ = 5 adjusts the direct weight so the parameterizations express the same weighted loss.</> : <>Personal: camino VP coseno ideal a = cos(πt/2), σ = sin(πt/2), 0,02 ≤ t ≤ 0,98. La densidad es p(t) · peso directo · factor / |dλ/dt|; los factores para ε, x₀, v y score son 1, σ²/a², 1/a² y 1/σ². Muestreo tardío: p(t) = 2t/(0,98² − 0,02²). Los extremos se excluyen porque las conversiones pueden ser singulares. Min-SNR adapta su peso a cada parametrización para representar la misma pérdida equivalente; γ = 5.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The DDPM preset uses the simple unweighted ε loss with uniform time and a truncated continuous cosine schedule. It is a continuous analogue. EDM uses log σ̃ ~ N(−1.2, 1.2²), σ̃² = exp(−λ), σ_data = 0.5 and x₀ weight (σ̃² + σ_data²)/(σ̃²σ_data²). FM-OT uses z = (1 − t)x₀ + tε, uniform t and target x₀ − ε. Its density with respect to ε error is exp(−λ/2)/2. The curves are normalized on their common plotting interval.</> : <>DDPM representa la pérdida simplificada de ε sin peso, tiempo uniforme y coseno continuo truncado, una analogía continua, no el ELBO discreto exacto. EDM usa log σ̃ ~ N(−1,2; 1,2²), σ̃² = exp(−λ), σ_data = 0,5 y peso de x₀ (σ̃² + σ_data²)/(σ̃²σ_data²). FM-OT usa z = (1 − t)x₀ + tε, t uniforme y objetivo x₀ − ε; su densidad respecto a ε es exp(−λ/2)/2. Las recetas se muestran solo en el intervalo común, sin afirmar que sus integrales completas sean iguales.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The ELBO line has constant density in λ with respect to ε error, up to the conventional factor of 1/2. The calculations and conversions follow <a href="https://arxiv.org/abs/2303.00848">Kingma and Gao, Equations 4 and 39–86 and Appendix D.6</a>. Normalization removes overall scale differences and preserves differences in shape.</> : <>La línea ELBO es constante en λ respecto a error ε, salvo el factor convencional 1/2. Cálculos y conversiones siguen <a href="https://arxiv.org/abs/2303.00848">Kingma y Gao, ecuaciones 4 y 39 a 86 y apéndice D.6</a>; la normalización elimina diferencias de escala global, no de forma.</>}</p>
  </Widget>;
}
