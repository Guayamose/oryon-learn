import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, rng, pct } from '@/widgets/kit';

/** Una secuencia reproducible de Bernoulli ilustra el ruido del valor Monte Carlo. */
export default function McStepLabeler({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(8);
  const [q, setQ] = useState(0.25);
  const draws = useMemo(() => { const r = rng(23); return Array.from({ length: 64 }, () => r.uniform()); }, []);
  const wins = draws.slice(0, n).filter(x => x < q).length;
  const p = wins / n;
  // Wilson, no normal Wald: permanece definido incluso sin aciertos.
  const z = 1.959963984540054, den = 1 + z*z/n;
  const center = (p + z*z/(2*n))/den;
  const half = z*Math.sqrt(p*(1-p)/n + z*z/(4*n*n))/den;
  return <Widget locale={locale} hint={en ? "Change rollout count and completion probability. Each dot is a simulated completion, not a real answer." : "Cambia el número de despliegues y la probabilidad del completador. Cada punto es una completación simulada, no una respuesta real."} onReset={() => { setN(8); setQ(0.25); }}
    controls={<><Slider label={en ? "Number of rollouts" : "Número de despliegues"} value={n} min={1} max={64} step={1} onChange={setN}/><Slider label={en ? "True completion probability" : "Probabilidad real del completador"} value={q} min={0} max={1} step={0.05} onChange={setQ}/></>}
    readouts={<><Readout label={en ? "Correct" : "Aciertos"} value={`${wins} / ${n}`}/><Readout label={en ? "Soft label" : "Etiqueta blanda"} value={pct(p)}/><Readout label={en ? "Hard label: any correct" : "Etiqueta dura: algún acierto"} value={wins > 0 ? '1' : '0'}/><Readout label={en ? "95% Wilson interval" : "Intervalo de Wilson 95 %"} value={`${pct(center-half)} ${en ? "to" : "a"} ${pct(center+half)}`}/></>}>
    <div style={{ display:'flex', flexWrap:'wrap', gap:'0.35rem', padding:'1rem', minHeight:'6rem' }} aria-label={en ? `${wins} correct completions out of ${n}` : `${wins} completaciones correctas de ${n}`}>
      {draws.slice(0,n).map((x,i) => <span key={i} title={`${en ? "Rollout" : "Despliegue"} ${i+1}: ${x < q ? (en ? "correct" : "correcto") : (en ? "incorrect" : "incorrecto")}`} style={{width:18,height:18,borderRadius:'50%',background:x < q ? 'var(--viz-3)' : 'var(--viz-8)',color:'var(--ink)',display:'inline-flex',alignItems:'center',justifyContent:'center',fontSize:12,fontWeight:700}} aria-hidden="true">{x < q ? '✓' : '×'}</span>)}
    </div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "✓: correct; ×: incorrect. The fixed sample lets you compare sizes without changing the first results." : "✓: acierto; ×: fallo. La muestra fija permite comparar tamaños sin cambiar los primeros resultados."}</p>
  </Widget>;
}
