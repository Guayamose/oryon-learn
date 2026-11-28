import { useMemo, useState } from 'react';
import { Button, Legend, Player, Readout, Segmented, Widget, pct, r2, rng, useStepper, useWidth } from '@/widgets/kit';

type Policy = 'never' | 'always' | 'dynamic';
const policies: Policy[] = ['never', 'always', 'dynamic'];
const names: Record<Policy, string> = { never: 'Nunca', always: 'Siempre', dynamic: 'Solo si L=1' };
const colors: Record<Policy, string> = { never: 'var(--viz-1)', always: 'var(--viz-2)', dynamic: 'var(--viz-3)' };
const action = (policy: Policy, l: number) => policy === 'always' ? 1 : policy === 'dynamic' ? l : 0;
const transition = (l: number, a: number) => 0.12 + 0.65 * l - 0.10 * a;

/** Muestreo ancestral: innovaciones comunes solo para reducir ruido al comparar. */
export function simulate(seed: number, n = 3000) {
  const random = rng(seed);
  const initial = Array.from({ length: n }, () => Number(random.uniform() < 0.4));
  const draws = Array.from({ length: 6 }, () => Array.from({ length: n }, () => random.uniform()));
  return Object.fromEntries(policies.map(policy => {
    let states = initial.slice();
    let q = 0.4;
    const sample = [states.reduce((s, x) => s + x, 0) / n];
    const exact = [q];
    const individuals = [states.slice(0, 24)];
    for (let t = 0; t < 6; t++) {
      states = states.map((l, i) => Number(draws[t][i] < transition(l, action(policy, l))));
      sample.push(states.reduce((s, x) => s + x, 0) / n);
      individuals.push(states.slice(0, 24));
      q = (1 - q) * transition(0, action(policy, 0)) + q * transition(1, action(policy, 1));
      exact.push(q);
    }
    return [policy, { sample, exact, individuals }];
  })) as Record<Policy, { sample: number[]; exact: number[]; individuals: number[][] }>;
}

export default function GFormulaSimulator({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const displayNames: Record<Policy, string> = en ? { never: 'Never', always: 'Always', dynamic: 'Only if L=1' } : names;
  const [seed, setSeed] = useState(2724);
  const [policy, setPolicy] = useState<Policy>('dynamic');
  const stepper = useStepper(7, { interval: 1200, startAtEnd: true });
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const result = useMemo(() => simulate(seed), [seed]);
  const t = stepper.step;
  const left = 42, right = width - 15, top = 18, bottom = 205;
  const maxY = Math.max(0.6, Math.ceil(Math.max(...policies.flatMap(p => result[p].sample)) * 10) / 10);
  const sx = (v: number) => left + (right - left) * v / 6;
  const sy = (v: number) => bottom - (bottom - top) * v / maxY;
  const textStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  const current = result[policy];
  const previousQ = t > 0 ? current.exact[t - 1] : current.exact[0];
  const p0 = transition(0, action(policy, 0)), p1 = transition(1, action(policy, 1));
  return <Widget locale={locale} layout="bottom" onReset={() => { setSeed(2724); setPolicy('dynamic'); stepper.reset(); stepper.setStep(6); }}
    hint={en ? "Advance through periods and change strategy to follow simulated trajectories." : "Avanza por los períodos y cambia de estrategia para seguir las trayectorias simuladas."}
    controls={<div style={{ display: 'flex', flexWrap: 'wrap', gridColumn: '1 / -1', alignItems: 'end', gap: '0.8rem 1rem' }}>
      <Segmented label={en ? "Highlighted strategy" : "Estrategia destacada"} value={policy} onChange={setPolicy} options={policies.map(value => ({ value, label: displayNames[value] }))} />
      <Button onClick={() => { setSeed(s => s + 1); stepper.reset(); stepper.setStep(6); }}>{en ? 'New simulation' : 'Nueva simulación'}</Button>
    </div>}
    readouts={<>
      <Readout label={en ? "Period" : "Período"} value={`${t} / 6`} />
      <Readout label={en ? "Simulation" : "Simulación"} value={pct(current.sample[t], 1)} color={colors[policy]} emphasis />
      <Readout label={en ? "Exact value" : "Valor exacto"} value={pct(current.exact[t], 1)} />
      <Readout label={en ? "Seed" : "Semilla"} value={`${seed}`} />
    </>}>
    <p style={textStyle}>{en ? "We generate 3,000 individuals with L₀ ∼ Bernoulli(0.4) and set A each period according to the strategy. We then sample Lₜ₊₁ with probability 0.12 + 0.65 Lₜ − 0.10 Aₜ. Here the outcome is Yₜ = Lₜ: the graph shows prevalence, not survival." : "Generamos 3.000 individuos con L₀ ∼ Bernoulli(0,4) y, en cada período, fijamos A según la estrategia. Después sorteamos Lₜ₊₁ con probabilidad 0,12 + 0,65 Lₜ − 0,10 Aₜ. Aquí el resultado es Yₜ = Lₜ: la gráfica muestra prevalencias, no supervivencia."}</p>
    <Legend items={policies.map(p => ({ label: displayNames[p], color: colors[p], kind: 'line' as const }))} />
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="242" viewBox={`0 0 ${width} 242`} role="img" aria-label={en ? `Simulated prevalence of L equal to one for three strategies through period ${t}` : `Prevalencia simulada de L igual a uno para tres estrategias, hasta el período ${t}`}>
        {[0, 0.25, 0.5, 0.75, 1].map(frac => <g key={frac}>
          <line x1={left} x2={right} y1={r2(sy(maxY * frac))} y2={r2(sy(maxY * frac))} stroke="var(--viz-grid)" />
          <text x={left - 6} y={r2(sy(maxY * frac) + 4)} textAnchor="end" fill="var(--viz-text)" fontSize="10">{pct(maxY * frac, 0)}</text>
        </g>)}
        {Array.from({ length: 7 }, (_, i) => <text key={i} x={r2(sx(i))} y="224" textAnchor="middle" fill="var(--viz-text)" fontSize="11">{i}</text>)}
        <text x={right} y="240" textAnchor="end" fill="var(--viz-text)" fontSize="10">{en ? 'Period t' : 'Período t'}</text>
        {policies.map(p => <g key={p} opacity={policy === p ? 1 : 0.9}>
          {t > 0 && <polyline fill="none" stroke={colors[p]} strokeWidth={policy === p ? 3 : 2} points={result[p].sample.slice(0, t + 1).map((v, i) => `${r2(sx(i))},${r2(sy(v))}`).join(' ')} />}
          {result[p].sample.slice(0, t + 1).map((v, i) => <circle key={i} cx={r2(sx(i))} cy={r2(sy(v))} r={policy === p ? 3.5 : 2.5} fill={colors[p]} />)}
        </g>)}
      </svg>
    </div>
    <Player locale={locale} stepper={stepper} label={s => `t = ${s}`} />
    <p style={textStyle}><strong>{t === 0 ? (en ? 'Starting point.' : 'Punto de partida.') : (en ? 'One g-formula step.' : 'Un paso de la g-fórmula.')}</strong> {t === 0
      ? (en ? 'Initial population prevalence is 40%. The sample fluctuates around that value.' : 'La prevalencia poblacional inicial es 40 %. La muestra fluctúa alrededor de ese valor.')
      : en ? `At t=${t - 1}, exact prevalence is ${pct(previousQ, 1)}. For the chosen strategy, P(Lₜ₊₁=1 | Lₜ=0)=${pct(p0, 0)} and P(Lₜ₊₁=1 | Lₜ=1)=${pct(p1, 0)}. Averaging transitions using prior-period proportions gives ${pct(current.exact[t], 1)}.` : `En t=${t - 1}, la prevalencia exacta es ${pct(previousQ, 1)}. Para la estrategia elegida, P(Lₜ₊₁=1 | Lₜ=0)=${pct(p0, 0)} y P(Lₜ₊₁=1 | Lₜ=1)=${pct(p1, 0)}. Al promediar esas transiciones con las proporciones del período anterior obtenemos ${pct(current.exact[t], 1)}.`}</p>
    <p style={textStyle}>{en ? <>First 24 individuals, strategy “{displayNames[policy]}”, at t={t}: filled square means L=1; empty means L=0. Readouts and curves use all 3,000.</> : <>Primeros 24 individuos, estrategia «{names[policy]}», en t={t}: cuadro lleno significa L=1; vacío, L=0. Las lecturas y curvas usan los 3.000.</>}</p>
    <div aria-label={en ? `${current.individuals[t].reduce((s, x) => s + x, 0)} of the first 24 individuals have L equal to one` : `${current.individuals[t].reduce((s, x) => s + x, 0)} de los primeros 24 individuos tienen L igual a uno`} style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: '4px', maxWidth: '420px', marginBottom: '0.7rem' }}>
      {current.individuals[t].map((l, i) => <span key={i} aria-hidden="true" style={{ aspectRatio: '1', border: `1px solid ${colors[policy]}`, borderRadius: '3px', background: l ? colors[policy] : 'transparent' }} />)}
    </div>
    <p style={textStyle}>{en ? "The transition is known by construction, not estimated. Strategies share random numbers for easier comparison; this simulated coupling does not identify joint individual effects. With observational data, identifying each curve requires consistency, sequential exchangeability and positivity; estimating it also requires appropriate models." : "La transición es conocida por construcción, no estimada. Las estrategias comparten números aleatorios para facilitar su comparación; este acoplamiento simulado no identifica efectos individuales conjuntos. En datos observacionales, identificar cada curva requiere consistencia, intercambio secuencial y positividad; estimarla exige además modelos adecuados."}</p>
  </Widget>;
}
