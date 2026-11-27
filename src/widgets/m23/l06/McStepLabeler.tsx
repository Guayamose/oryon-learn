import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, rng, pct } from '@/widgets/kit';

/** Una secuencia reproducible de Bernoulli ilustra el ruido del valor Monte Carlo. */
export default function McStepLabeler() {
  const [n, setN] = useState(8);
  const [q, setQ] = useState(0.25);
  const draws = useMemo(() => { const r = rng(23); return Array.from({ length: 64 }, () => r.uniform()); }, []);
  const wins = draws.slice(0, n).filter(x => x < q).length;
  const p = wins / n;
  // Wilson, no normal Wald: permanece definido incluso sin aciertos.
  const z = 1.959963984540054, den = 1 + z*z/n;
  const center = (p + z*z/(2*n))/den;
  const half = z*Math.sqrt(p*(1-p)/n + z*z/(4*n*n))/den;
  return <Widget hint="Cambia el número de despliegues y la probabilidad del completador. Cada punto es una completación simulada, no una respuesta real." onReset={() => { setN(8); setQ(0.25); }}
    controls={<><Slider label="Número de despliegues" value={n} min={1} max={64} step={1} onChange={setN}/><Slider label="Probabilidad real del completador" value={q} min={0} max={1} step={0.05} onChange={setQ}/></>}
    readouts={<><Readout label="Aciertos" value={`${wins} / ${n}`}/><Readout label="Etiqueta blanda" value={pct(p)}/><Readout label="Etiqueta dura: algún acierto" value={wins > 0 ? '1' : '0'}/><Readout label="Intervalo de Wilson 95 %" value={`${pct(center-half)} a ${pct(center+half)}`}/></>}>
    <div style={{ display:'flex', flexWrap:'wrap', gap:'0.35rem', padding:'1rem', minHeight:'6rem' }} aria-label={`${wins} completaciones correctas de ${n}`}>
      {draws.slice(0,n).map((x,i) => <span key={i} title={`Despliegue ${i+1}: ${x < q ? 'correcto' : 'incorrecto'}`} style={{width:14,height:14,borderRadius:'50%',background:x < q ? 'var(--viz-3)' : 'var(--viz-8)'}} />)}
    </div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Aguamarina: acierto. Rojo: fallo. La muestra fija permite comparar tamaños sin cambiar los primeros resultados.</p>
  </Widget>;
}
