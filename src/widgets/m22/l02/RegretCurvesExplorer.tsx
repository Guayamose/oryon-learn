import { useEffect, useMemo, useState } from 'react';
import { Slider, Widget, num, pct, rng, useNarrow } from '@/widgets/kit';

const T = 1000, REPS = 200;
const TIMES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const NAMES = ['ε-greedy', 'Explorar y fijar', 'UCB1'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
type Point = { mean: number; se: number };

// Cada método recibe de nuevo los mismos flujos por réplica y brazo.
function simulate(k: number, gap: number): Point[][] {
  const sums = NAMES.map(() => TIMES.map(() => 0));
  const squares = NAMES.map(() => TIMES.map(() => 0));
  const m = Math.max(1, Math.min(Math.floor(T / k), Math.ceil((T / k) ** (2 / 3))));
  for (let rep = 0; rep < REPS; rep++) for (let method = 0; method < NAMES.length; method++) {
    const streams = Array.from({ length: k }, (_, arm) => rng(23000 + rep * 1009 + arm * 97));
    const choice = rng(800000 + rep * 1009);
    const optimal = rng(4100000 + rep * 1009).int(0, k - 1);
    const counts = Array(k).fill(0) as number[], success = Array(k).fill(0) as number[];
    let regret = 0, fixed = 0, checkpoint = 0;
    for (let t = 1; t <= T; t++) {
      let arm = 0;
      if (method === 1 && t <= k * m) arm = (t - 1) % k;
      else if (method === 1 && t > k * m + 1) arm = fixed;
      else if (method === 0 && choice.uniform() < 0.1) arm = choice.int(0, k - 1);
      else if (method === 2 && t <= k) arm = t - 1;
      else {
        let best = -Infinity;
        for (let a = 0; a < k; a++) {
          const avg = counts[a] ? success[a] / counts[a] : 0;
          const value = method === 2 ? avg + Math.sqrt(2 * Math.log(t) / counts[a]) : avg;
          if (value > best) { best = value; arm = a; }
        }
        if (method === 1) fixed = arm;
      }
      success[arm] += streams[arm].uniform() < (arm === optimal ? 0.6 : 0.6 - gap) ? 1 : 0;
      counts[arm]++;
      if (arm !== optimal) regret += gap;
      if (t === TIMES[checkpoint]) {
        sums[method][checkpoint] += regret;
        squares[method][checkpoint] += regret * regret;
        checkpoint++;
      }
    }
  }
  return sums.map((row, a) => row.map((sum, i) => ({
    mean: sum / REPS,
    se: Math.sqrt(Math.max(0, (squares[a][i] - sum * sum / REPS) / (REPS - 1)) / REPS),
  })));
}

function Ready({locale}:{locale:'es'|'en'}) {
  const en=locale==='en';
  const names = en ? ['ε-greedy', 'Explore then commit', 'UCB1'] : NAMES;
  const [k, setK] = useState(5), [gap, setGap] = useState(0.2);
  const narrow = useNarrow();
  const series = useMemo(() => simulate(k, gap), [k, gap]);
  const upper = Math.max(0.05, ...series.flat().map(p => p.mean + 1.96 * p.se));
  const sx = (t: number) => 62 + 525 * Math.log10(t) / 3;
  const sy = (v: number) => 248 - 205 * v / upper;
  return <Widget layout="bottom" hint={en ? "Change the arms and gap between means. Compare curves using the same reward sequence per arm." : "Cambia los brazos y la separación de medias. Compara las curvas en la misma secuencia de recompensas por brazo."} onReset={() => { setK(5); setGap(0.2); }}
    controls={<><Slider label={en ? "Number of arms" : "Número de brazos"} value={k} min={2} max={10} step={1} onChange={setK}/><Slider label={en ? "Gap Δ" : "Brecha Δ"} value={gap} min={0} max={0.5} step={0.05} onChange={setGap} format={v => num(v, 2)}/></>}
    readouts={<>{series.map((s, i) => <div key={NAMES[i]}><span>{names[i]} {en?'at':'en'} T=1000</span><br/><strong>{num(s[s.length - 1].mean, 2)}</strong></div>)}</>}>
    <div style={{fontSize:'var(--text-sm)', color:'var(--ink-2)'}}>{en?'Mean cumulative pseudo-regret · logarithmic horizontal axis':'Pseudorregret acumulado medio · eje horizontal logarítmico'}</div>
    <svg viewBox="0 0 620 290" role="img" aria-label={en ? "Mean pseudo-regret of ε-greedy, explore-then-commit and UCB1" : "Pseudorregret medio de ε-greedy, explorar y fijar y UCB1"} style={{width:'100%', height:'auto', minHeight:220}}>
      {[0, .5, 1].map(v => <g key={v}><line x1="62" y1={sy(upper * v)} x2="587" y2={sy(upper * v)} stroke="var(--viz-grid)"/><text x="54" y={sy(upper * v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:14}>{num(upper*v,upper<1?2:1)}</text></g>)}
      {[1,10,100,1000].map(t => <g key={t}><line x1={sx(t)} y1="248" x2={sx(t)} y2="253" stroke="var(--viz-axis)"/><text x={sx(t)} y="272" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:14}>{t}</text></g>)}
      {series.map((points, a) => <g key={NAMES[a]}>
        <path d={points.map((p,i) => `${i ? 'L' : 'M'} ${sx(TIMES[i])} ${sy(p.mean + 1.96*p.se)}`).join(' ') + ' ' + points.map((_,i) => { const j=points.length-1-i, p=points[j]; return `L ${sx(TIMES[j])} ${sy(Math.max(0,p.mean-1.96*p.se))}`; }).join(' ') + ' Z'} fill={COLORS[a]} opacity="0.12"/>
        <polyline points={points.map((p,i) => `${sx(TIMES[i])},${sy(p.mean)}`).join(' ')} fill="none" stroke={COLORS[a]} strokeWidth="3" strokeDasharray={a===1?'8 4':a===2?'2 3':undefined}/>
      </g>)}
    </svg>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1.25rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{names.map((name,i)=><span key={name}><span aria-hidden="true" style={{display:'inline-block',width:20,borderTop:`3px ${i===0?'solid':i===1?'dashed':'dotted'} ${COLORS[i]}`,verticalAlign:'middle',marginRight:6}}/>{name}</span>)}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? <>Model: one Bernoulli({num(.6,2)}) arm, others Bernoulli({num(.6-gap,2)}); the optimal index is randomly chosen per replicate. Each line averages {REPS} replicates; bands are mean ± 1.96 standard errors, with the lower bound clipped at zero, a pointwise approximation rather than a simultaneous guarantee. Each replicate shares per-arm streams across methods. ε-greedy uses ε={pct(.1,0)}; explore-then-commit tries each arm {Math.max(1,Math.min(Math.floor(T/k),Math.ceil((T/k)**(2/3))))} times before committing. UCB1 visits each arm before computing indices. Ties favor lower indices.</> : <>Modelo: un brazo Bernoulli({num(.6,2)}), los demás Bernoulli({num(.6-gap,2)}); el índice del primero se sortea en cada réplica. Cada línea promedia {REPS} réplicas; las franjas son media ± 1,96 errores estándar, con el límite inferior recortado a cero; son una aproximación puntual, no una garantía simultánea. Cada réplica comparte los flujos por brazo entre métodos. ε-greedy usa ε={pct(.1,0)}; explorar y fijar prueba cada brazo {Math.max(1,Math.min(Math.floor(T/k),Math.ceil((T/k)**(2/3))))} veces y conserva su elección. UCB1 visita cada brazo antes de calcular sus índices. Los empates se resuelven por índice menor.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Pseudo-regret sums mean differences, not observed rewards. If Δ=0 all arms are optimal and it is zero. A finite experiment does not guarantee one curve always dominates. The UCB1 logarithmic bound requires independent bounded rewards and positive gaps for suboptimal arms.' : "El pseudorregret suma la diferencia entre medias, no los premios observados. Si Δ=0, todos los brazos son óptimos y vale cero. El resultado de un experimento finito no garantiza que una curva siempre domine. La cota logarítmica de UCB1 exige recompensas independientes y acotadas y brechas positivas para los brazos subóptimos."}</p>
  </Widget>;
}

export default function RegretCurvesExplorer({locale='es'}:{locale?:'es'|'en'}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? <Ready locale={locale}/> : <p>{locale==='en'?'Preparing the reproducible bandit simulation.':'Preparando la simulación reproducible de bandidos.'}</p>;
}
