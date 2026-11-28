import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, rng, num } from '@/widgets/kit';

// Ejemplo explícito: valores de arista fijos, no salidas de una red entrenada.
const logits = [0.8, 0.6, 0.3, 0.1, -0.1, -0.3, -0.5, -0.8];
const q = [-0.5, 0.1, 0.8, 0.2, -0.1, 0.5, -0.4, 0.4];

/** Visualiza el reparto y eliminación en halving secuencial de una raíz de juguete. */
export default function HalvingRaiz({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [seed, setSeed] = useState(3);
  const [round, setRound] = useState(1);
  const history = useMemo(() => {
    const random = rng(seed);
    const g = logits.map(() => -Math.log(-Math.log(Math.min(1 - 1e-12, Math.max(1e-12, random.uniform())))));
    let alive = logits.map((_, i) => i);
    const visits = logits.map(() => 0);
    const states = [{ alive: [...alive], visits: [...visits], spent: 0 }];
    // 8, 8, 16 simulaciones por ronda. La misma puntuación se usa en cada ronda.
    const each = [1, 2, 8];
    for (const n of each) {
      alive.forEach(i => { visits[i] += n; });
      alive.sort((a, b) => (g[b] + logits[b] + 2 * q[b]) - (g[a] + logits[a] + 2 * q[a]));
      alive = alive.slice(0, Math.ceil(alive.length / 2));
      states.push({ alive: [...alive], visits: [...visits], spent: visits.reduce((a, b) => a + b, 0) });
    }
    return { states, g };
  }, [seed]);
  const state = history.states[round];
  return (
    <Widget
      hint={en ? 'Change the seed and advance round by round. Q is fixed to isolate allocation; an actual search estimates it.' : 'Cambia la semilla y avanza ronda a ronda. El valor Q es fijo para aislar el reparto; una búsqueda real lo estima.'}
      onReset={() => { setSeed(3); setRound(1); }}
      controls={<>
        <Slider label={en ? 'Gumbel seed' : 'Semilla de Gumbel'} value={seed} min={0} max={20} step={1} onChange={setSeed} />
        <Slider label={en ? 'Round' : 'Ronda'} value={round} min={0} max={3} step={1} onChange={setRound} />
      </>}
      readouts={<>
        <Readout label={en ? 'Simulations allocated' : 'Simulaciones asignadas'} value={`${state.spent} / 32`} />
        <Readout label={en ? 'Surviving candidates' : 'Candidatos supervivientes'} value={String(state.alive.length)} />
      </>}
    >
      <div style={{ display: 'grid', gap: '0.45rem', padding: '0.5rem', minWidth: 0 }}>
        {logits.map((l, i) => {
          const active = state.alive.includes(i);
          return <div key={i} style={{ display: 'grid', gridTemplateColumns: '4.5rem minmax(0,1fr) 4.4rem', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ color: 'var(--ink)', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>{en ? 'Move' : 'Jugada'} {i + 1}</span>
            <div aria-label={en ? `Move ${i + 1}: ${state.visits[i]} simulations` : `Jugada ${i + 1}: ${state.visits[i]} simulaciones`} style={{ height: '1rem', background: 'var(--surface-2)', borderRadius: 'var(--r-xs)' }}>
              <div style={{ width: `${100 * state.visits[i] / 11}%`, height: '100%', background: active ? 'var(--viz-1)' : 'var(--ink-3)', borderRadius: 'var(--r-xs)' }} />
            </div>
            <span style={{ color: 'var(--ink-2)', fontSize: '0.78rem', textAlign: 'right' }}>{state.visits[i]} {active ? (en ? 'stays' : 'sigue') : (en ? 'out' : 'sale')}</span>
          </div>;
        })}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.8rem', margin: '0.5rem' }}>
        {en ? 'Ranking score: Gumbel + logit + 2Q. This seed’s Gumbel values range from ' : 'Puntuación para ordenar: Gumbel + logit + 2Q. Los Gumbel de esta semilla van de '}{num(Math.min(...history.g), 2)} {en ? 'to' : 'a'} {num(Math.max(...history.g), 2)}.
      </p>
    </Widget>
  );
}
