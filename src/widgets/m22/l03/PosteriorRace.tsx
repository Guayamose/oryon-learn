import {useEffect, useMemo, useState} from 'react';
import {Widget, num, pct, rng, useNarrow} from '@/widgets/kit';

const MEANS = [0.3, 0.55, 0.7];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const HORIZON = 60, GRID = 240, TRIALS = 1500, INITIAL_SEED = 220301;
type Shape = {a: number; b: number};
type Frame = {posteriors: Shape[]; draws: number[] | null; arm: number | null; reward: number | null};

// En este ejemplo los parámetros beta son enteros: Gamma(k, 1) es una suma de k exponenciales.
function sampleBeta(s: Shape, random: ReturnType<typeof rng>) {
 const gamma = (n: number) => {let value = 0; for (let i = 0; i < n; i++) value -= Math.log(Math.max(random.uniform(), 1 / 4294967296)); return value;};
 const x = gamma(s.a), y = gamma(s.b);
 return x / (x + y);
}
function race(seed: number): Frame[] {
 const random = rng(seed), observations = MEANS.map(() => ({a: 1, b: 1}));
 const frames: Frame[] = [];
 for (let t = 0; t < HORIZON; t++) {
  const draws = observations.map(s => sampleBeta(s, random));
  const arm = draws.indexOf(Math.max(...draws));
  const reward = random.uniform() < MEANS[arm] ? 1 : 0;
  frames.push({posteriors: observations.map(s => ({...s})), draws, arm, reward});
  observations[arm][reward ? 'a' : 'b']++;
 }
 frames.push({posteriors: observations.map(s => ({...s})), draws: null, arm: null, reward: null});
 return frames;
}
function logFactorial(n: number) {let r = 0; for (let i = 2; i <= n; i++) r += Math.log(i); return r;}
function density(s: Shape, x: number) {
 const normalizer = logFactorial(s.a + s.b - 1) - logFactorial(s.a - 1) - logFactorial(s.b - 1);
 return Math.exp(normalizer + (s.a - 1) * Math.log(x) + (s.b - 1) * Math.log1p(-x));
}
function posteriorMass(shapes: Shape[]) {
 const densities = shapes.map(s => Array.from({length: GRID}, (_, i) => density(s, (i + 0.5) / GRID)));
 const masses = densities.map(values => {const total = values.reduce((a, b) => a + b, 0); return values.map(v => v / total);});
 const cumulative = masses.map(values => {let sum = 0; return values.map(v => {const mid = sum + v / 2; sum += v; return mid;});});
 const best = masses.map((values, i) => values.reduce((sum, mass, k) => sum + mass * cumulative.reduce((product, c, j) => j === i ? product : product * c[k], 1), 0));
 return {densities, best};
}
function frequencies(shapes: Shape[], seed: number) {
 const random = rng((seed + 9203) >>> 0), counts = shapes.map(() => 0);
 for (let j = 0; j < TRIALS; j++) {const draws = shapes.map(s => sampleBeta(s, random)); counts[draws.indexOf(Math.max(...draws))]++;}
 return counts.map(n => n / TRIALS);
}
function Ready({locale}:{locale:'es'|'en'}) {
 const en=locale==='en';
 const [seed, setSeed] = useState(INITIAL_SEED), [step, setStep] = useState(0);
 const frames = useMemo(() => race(seed), [seed]), frame = frames[step];
 const approx = useMemo(() => posteriorMass(frame.posteriors), [frame]);
 const counts = useMemo(() => frequencies(frame.posteriors, seed + step * 47), [frame, seed, step]);
 const narrow = useNarrow(), maximum = Math.max(1, ...approx.densities.flat());
 const path = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${(52 + 450 * (i + .5) / GRID).toFixed(2)},${(230 - 190 * v / maximum).toFixed(2)}`).join(' ');
 return <Widget layout="bottom" hint={en ? "Advance a round and compare the chosen draw with the three posterior densities." : "Avanza una ronda y compara la muestra elegida con las tres densidades posteriores."} onReset={() => setStep(0)} controls={<button type="button" onClick={() => {setSeed(s => s + 1); setStep(0);}}>{en?'New seed':'Nueva semilla'}</button>} readouts={<><div>{en?"Observations":"Observaciones"}<br/><strong>{step} / {HORIZON}</strong></div><div>{en?"Next choice":"Próxima elección"}<br/><strong>{frame.arm === null ? (en?'Finished':'Terminada') : `${en?'Arm':'Brazo'} ${frame.arm + 1}`}</strong></div><div>{en?"Previous outcome":"Resultado anterior"}<br/><strong>{step === 0 ? (en?'No pulls':'Sin tiradas') : frames[step - 1].reward ? (en?'Success':'Éxito') : (en?'Failure':'Fallo')}</strong></div></>}>
  <label htmlFor="posterior-race-step">{en?'Observations included':'Observaciones incorporadas'}: {step}</label>
  <input id="posterior-race-step" type="range" min="0" max={HORIZON} value={step} onChange={e => setStep(Number(e.target.value))} style={{width: '100%'}}/>
  <div style={{display:'flex', gap:'.5rem', flexWrap:'wrap'}}><button type="button" disabled={step === 0} onClick={() => setStep(s => s - 1)}>{en?"Previous":"Anterior"}</button><button type="button" disabled={step === HORIZON} onClick={() => setStep(s => s + 1)}>{en?"Next pull":"Siguiente tirada"}</button></div>
  <svg viewBox="0 0 540 275" role="img" aria-label={en ? "Beta posterior densities for three arms and draws for the next decision" : "Densidades posteriores beta de los tres brazos y muestras de la próxima decisión"} style={{display:'block', width:'100%', height:'auto'}}>
   <line x1="52" y1="230" x2="502" y2="230" stroke="var(--ink-2)"/><line x1="52" y1="40" x2="52" y2="230" stroke="var(--ink-2)"/>
   {approx.densities.map((values, i) => <g key={i}><path d={path(values)} fill="none" stroke={COLORS[i]} strokeWidth="3"/>{frame.draws && <line x1={52+450*frame.draws[i]} x2={52+450*frame.draws[i]} y1="40" y2="230" stroke={COLORS[i]} strokeDasharray="5 4" strokeWidth="2"/>}<title>{`${en?'Arm':'Brazo'} ${i+1}: Beta(${frame.posteriors[i].a}, ${frame.posteriors[i].b})`}</title></g>)}
   <text x="52" y="251" fill="var(--ink-2)" fontSize={narrow?20:13}>0</text><text x="502" y="251" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>1</text><text x="278" y="269" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>{en?'Success probability':'Probabilidad de éxito'}</text><text x="55" y="29" fill="var(--ink-2)" fontSize={narrow?20:13}>{`${en?'density, maximum':'densidad, máximo'} ${num(maximum, 1)}`}</text>
  </svg>
  {narrow ? <div style={{display:'grid',gap:8}}>{frame.posteriors.map((s,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:8,padding:'0.6rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong><span style={{color:COLORS[i]}}>●</span> {en?'Arm':'Brazo'} {i+1}: Beta({s.a}, {s.b})</strong><div>{en?"Next draw":"Muestra próxima"}: {frame.draws ? num(frame.draws[i],3) : (en?'Unavailable':'No disponible')}</div><div>{en?"Probability of being best":"Probabilidad de ser el mejor"}: {pct(approx.best[i],1)}</div><div>{en?"Simulated choices":"Elecciones simuladas"}: {pct(counts[i],1)}</div></div>)}</div> : <div style={{overflowX:'auto'}}><table><thead><tr><th>{en?"Arm":"Brazo"}</th><th>Posterior</th><th>{en?"Next draw":"Muestra próxima"}</th><th>{en?"Prob. best, quadrature":"Prob. mejor, cuadratura"}</th><th>{en?"Simulated choices":"Elecciones simuladas"}</th></tr></thead><tbody>{frame.posteriors.map((s,i)=><tr key={i}><th><span style={{color:COLORS[i]}}>●</span> {i+1}</th><td>Beta({s.a}, {s.b})</td><td>{frame.draws ? num(frame.draws[i],3) : (en?'Unavailable':'No disponible')}</td><td>{pct(approx.best[i],1)}</td><td>{pct(counts[i],1)}</td></tr>)}</tbody></table></div>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Dashed lines are draws for the next decision; the largest wins. The algorithm knows only observed outcomes. Environment means are {MEANS.map(x=>num(x,2)).join(', ')} and are not used in the choice.</> : <>Las líneas discontinuas son las muestras de la siguiente decisión; gana la mayor. El algoritmo solo conoce los resultados observados. Las medias del entorno son {MEANS.map(x=>num(x,2)).join(', ')} y no intervienen en la elección.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Independent Beta(1,1) posteriors update with Bernoulli successes and failures. Probability of being best is approximated by quadrature over {GRID} cells; frequencies use {TRIALS} additional independent draws, not the trajectory. Differences include numerical and sampling error. Seed {seed}. See <a href="https://arxiv.org/abs/1707.02038">Russo and colleagues</a>.</> : <>Posteriores independientes Beta(1,1), actualizados con éxitos y fallos bernoulli. La probabilidad de ser el mejor se aproxima por cuadratura de {GRID} celdas; la frecuencia procede de {TRIALS} sorteos independientes adicionales, no de la trayectoria. Sus diferencias incluyen error numérico y de muestreo. Semilla {seed}. Véase <a href="https://arxiv.org/abs/1707.02038">Russo y colaboradores</a>.</>}</p>
 </Widget>;
}
export default function PosteriorRace({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the posterior race.':'Preparando la carrera de posteriores.'}</p>;}
