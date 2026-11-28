import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Player, useStepper, Button, useNarrow } from '@/widgets/kit';

const mem = [2,4,1,3,2,5,2,3];
const cost = [5,1,8,2,7,3,4,6];
const n = mem.length;
function measure(ends: number[]) {
  let start = 0, saved = 0, temp = 0, replay = 0, layers = 0;
  for (const end of ends) {
    saved += mem[end-1];
    temp = Math.max(temp, mem.slice(start,end).reduce((a,b) => a+b,0));
    if (end-start > 1) { replay += cost.slice(start,end).reduce((a,b) => a+b,0); layers += end-start; }
    start = end;
  }
  return {memory:saved+temp,replay,layers};
}
function optimal(budget: number) {
  let best: { ends: number[]; replay: number } | undefined;
  for (let mask=0; mask < (1 << (n-1)); mask++) {
    const ends = Array.from({length:n-1},(_,i) => i+1).filter(i => mask & (1 << (i-1))).concat(n);
    const m = measure(ends);
    if (m.memory <= budget && (!best || m.replay < best.replay)) best = {ends,replay:m.replay};
  }
  return best;
}

/** Plan de segmentos en un modelo heterogéneo, con óptimo enumerado para ocho capas. */
export default function SegmentPlanner({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [ends, setEnds] = useState([3,6,8]);
  const [budget, setBudget] = useState(23);
  const stepper = useStepper(17,{interval:500});
  const narrow = useNarrow();
  const own = measure(ends);
  const best = useMemo(() => optimal(budget),[budget]);
  const k = stepper.step;
  const active = k === 0 ? -1 : k <= n ? k-1 : 2*n-k;
  const toggle = (i: number) => setEnds(old => old.includes(i) ? old.filter(x => x !== i) : [...old,i].sort((a,b) => a-b));
  return (
    <Widget layout="bottom" hint={en ? "Click a boundary to save or remove it, then play through the layers." : "Pulsa una frontera para guardarla o retirarla. Reproduce el recorrido."} onReset={() => {setEnds([3,6,8]); setBudget(23); stepper.reset();}}
      controls={<><Slider label={en ? "Model budget" : "Presupuesto del modelo"} min={12} max={40} step={1} value={budget} onChange={setBudget} /><Player stepper={stepper} label={s => s === 0 ? (en ? 'Start' : 'Inicio') : s <= n ? `Forward ${s}` : `Backward ${2*n-s+1}`} /><Button onClick={() => setEnds([3,6,8])}>{en ? 'Segments of three' : 'Segmentos de tres'}</Button>{best && <Button onClick={() => setEnds(best.ends)}>{en ? 'Apply best plan' : 'Aplicar óptimo'}</Button>}</>}
      readouts={<><Readout label={en ? "Plan memory" : "Memoria del plan"} value={`${own.memory} ${en ? 'units' : 'unidades'}`} emphasis /><Readout label={en ? "Recomputed layers" : "Capas rehechas"} value={String(own.layers)} /><Readout label={en ? "Recomputation cost" : "Coste de recomputación"} value={String(own.replay)} /><Readout label={en ? "Best cost within budget" : "Mejor coste bajo presupuesto"} value={best ? String(best.replay) : (en ? 'No feasible plan' : 'Sin plan viable')} /></>}>
      <div style={{display:'grid',gridTemplateColumns:`repeat(${narrow ? 2 : 4}, minmax(0,1fr))`,gap:'0.45rem'}}>
        {mem.map((m,i) => <div key={i} style={{minWidth:0,padding:'0.5rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:active === i ? 'var(--accent-soft)' : 'var(--surface)'}}>
          <div style={{fontWeight:600}}>{en ? 'Layer' : 'Capa'} {i+1}</div><div>{en ? 'Memory' : 'Memoria'} {m}, {en ? 'cost' : 'coste'} {cost[i]}</div>
          {i < n-1 ? <button type="button" onClick={() => toggle(i+1)} aria-pressed={ends.includes(i+1)} style={{marginTop:'0.35rem'}}>{ends.includes(i+1) ? (en ? 'Boundary saved' : 'Frontera guardada') : (en ? 'Save boundary' : 'Guardar frontera')}</button> : <div>{en ? 'Final boundary saved' : 'Final guardado'}</div>}
        </div>)}
      </div>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? "Memory equals the sum of boundary sizes plus the largest segment. Single-layer segments skip recomputation. The values are in model units." : "Memoria = suma de fronteras + mayor segmento; un segmento unitario no se recomputa. Las unidades son las del modelo, no GiB medidos."}</p>
    </Widget>
  );
}
