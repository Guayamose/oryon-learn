import {useEffect, useState} from 'react';
import {Widget, num, pct, useNarrow} from '@/widgets/kit';

const BASE = 0.5, OTHER_ARM = 0.65;
const probability = (p: number) => p > 0 && p < 0.0001 ? `${(p * 100).toExponential(2)} %` : pct(p,2);

// Distribución exacta del número de éxitos de n observaciones Bernoulli independientes.
function binomial(n: number, p: number) {
 if (p === 0) return Array.from({length:n+1}, (_, k) => k === 0 ? 1 : 0);
 if (p === 1) return Array.from({length:n+1}, (_, k) => k === n ? 1 : 0);
 let logChoose = 0;
 return Array.from({length:n+1}, (_, k) => {
  if (k > 0) logChoose += Math.log(n-k+1) - Math.log(k);
  return Math.exp(logChoose + k*Math.log(p) + (n-k)*Math.log1p(-p));
 });
}
function kl(p: number, q: number) {
 if (p === q) return 0;
 if (q === 1) return Infinity; // p = 1/2: el fallo es imposible en el segundo entorno.
 return p*Math.log(p/q) + (1-p)*Math.log((1-p)/(1-q));
}
function Ready({locale}:{locale:'es'|'en'}) {
 const en=locale==='en';
 const [delta, setDelta] = useState(0.15), [n, setN] = useState(20);
 const narrow = useNarrow(), q = BASE + delta;
 const pMass = binomial(n, BASE), qMass = binomial(n, q);
 const divergence = n === 0 ? 0 : n * kl(BASE, q);
 const bhSum = 0.5 * Math.exp(-divergence);
 const exactSum = pMass.reduce((sum, value, k) => sum + Math.min(value, qMass[k]), 0);
 const maxMass = Math.max(...pMass, ...qMass), width = 448/(n+1);
 const x = (k: number) => 50 + k*width;
 return <Widget layout="bottom" hint={en ? "Change the gap and observations to distinguish the two environments." : "Mueve la diferencia y las observaciones para distinguir los dos entornos."} onReset={() => {setDelta(.15); setN(20);}} readouts={<><div>{en?"KL of observations":"KL de las observaciones"}<br/><strong>{Number.isFinite(divergence) ? num(divergence,3) : '∞'}</strong></div><div>{en?"Optimal error, prior 1/2":"Error óptimo, prior 1/2"}<br/><strong>{probability(exactSum/2)}</strong></div><div>{en?"BH lower error bound":"Cota inferior BH del error"}<br/><strong>{probability(bhSum/2)}</strong></div></>}>
  <label htmlFor="measure-delta">{en?'Mean gap for observed arm':'Diferencia de medias del brazo observado'}: {num(delta,2)}. {en?'Environment':'Entorno'} P: {num(BASE,2)}; {en?'environment':'entorno'} Q: {num(q,2)}.</label>
  <input id="measure-delta" type="range" min="0" max="0.5" step="0.01" value={delta} onChange={e => setDelta(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="measure-pulls">{en?'Observed pulls of changing arm':'Tiradas observadas del brazo que cambia'}: {n}</label>
  <input id="measure-pulls" type="range" min="0" max="80" step="1" value={n} onChange={e => setN(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 540 295" role="img" aria-label={en ? "Exact distributions of the number of successes in the two environments" : "Distribuciones exactas del número de éxitos en los dos entornos"} style={{display:'block',width:'100%',height:'auto'}}>
   <line x1="50" y1="235" x2="498" y2="235" stroke="var(--ink-2)"/>
   {pMass.map((v,k)=><g key={k}><rect x={x(k)} y={235-175*v/maxMass} width={width*.46} height={175*v/maxMass} fill="var(--viz-1)"/><rect x={x(k)+width*.5} y={235-175*qMass[k]/maxMass} width={width*.46} height={175*qMass[k]/maxMass} fill="var(--viz-2)"/><title>{`${en?'Successes':'Éxitos'} ${k}: P ${num(v,5)}, Q ${num(qMass[k],5)}`}</title></g>)}
   <text x="50" y="255" fill="var(--ink-2)" fontSize={narrow?20:13}>0</text><text x="498" y="255" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{n}</text><text x="274" y="279" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>{en?'Number of observed successes':'Número de éxitos observados'}</text><text x="50" y="39" fill="var(--ink-2)" fontSize={narrow?20:13}>{`${en?'maximum probability':'probabilidad máxima'} ${num(maxMass,3)}`}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <><span style={{color:'var(--viz-1)'}}>●</span> P: changing arm Bernoulli({num(BASE,2)}). <span style={{color:'var(--viz-2)'}}>●</span> Q: Bernoulli({num(q,2)}). The other arm has mean {num(OTHER_ARM,2)} in both environments; its observations do not distinguish P from Q. {q>OTHER_ARM?'The best arm changes between environments.':q===OTHER_ARM?'The arms tie in Q.':'The same arm remains best in both environments.'}</> : <><span style={{color:'var(--viz-1)'}}>●</span> P: brazo cambiante Bernoulli({num(BASE,2)}). <span style={{color:'var(--viz-2)'}}>●</span> Q: Bernoulli({num(q,2)}). El otro brazo tiene media {num(OTHER_ARM,2)} en ambos entornos; sus observaciones no distinguen P de Q. {q > OTHER_ARM ? 'El mejor brazo cambia entre los dos entornos.' : q === OTHER_ARM ? 'En Q los brazos empatan.' : 'El mismo brazo sigue siendo mejor en ambos entornos.'}</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>For {n} independent observations fixed in advance, KL(Pⁿ‖Qⁿ) = n · kl(0.5‖{num(q,2)}). With equal priors, optimal error is half the sum of the minimum binomial masses. Bretagnolle–Huber lower-bounds that error by ¼ exp(−KL), without asserting equality. If Q assigns zero probability to an outcome possible under P, KL is infinite and the bound is zero. For adaptive pulls, change of measure uses expected pull count, not a trajectory’s observed count. See <a href="https://tor-lattimore.com/downloads/book/book.pdf">Lattimore and Szepesvári, chapters 14 and 15</a>.</> : <>Para {n} observaciones independientes y fijadas de antemano, KL(Pⁿ‖Qⁿ) = n · kl(0,5‖{num(q,2)}). El error óptimo con priors iguales es la mitad de la suma de los mínimos de las dos masas binomiales. Bretagnolle-Huber da una cota inferior de ¼ exp(−KL) para ese error; no afirma igualdad. Si Q asigna probabilidad cero a un resultado posible bajo P, la KL es infinita y la cota queda en cero. Si la política elige adaptativamente cuándo tirar, el cambio de medida usa el número esperado de tiradas, no el recuento observado de una trayectoria. Véase <a href="https://tor-lattimore.com/downloads/book/book.pdf">Lattimore y Szepesvári, capítulos 14 y 15</a>.</>}</p>
 </Widget>;
}
export default function ChangeOfMeasure({locale='es'}:{locale?:'es'|'en'}) {const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing both environments.':'Preparando los dos entornos.'}</p>;}
