import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Player, Segmented, Slider, Widget, num, useStepper } from '@/widgets/kit';
import { example, initialRewards, reference } from './dpoMath';

const names = ['A', 'B', 'C'];
const pairs = [[0, 1], [1, 2], [2, 0]];
const descriptions = [
  '1. La referencia asigna probabilidad a cada respuesta y la recompensa define el objetivo regularizado.',
  '2. La solución de Gibbs multiplica cada probabilidad de referencia por exp(r/β) y normaliza con Z.',
  '3. Al invertir la solución, la recompensa es β log(π*/πref) + β log Z. El término añadido es el mismo para las tres respuestas.',
  '4. Bradley-Terry usa la diferencia entre las dos recompensas. El término β log Z se cancela y queda la pérdida DPO del par observado.',
];

export default function DpoDerivationStepper({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [rewards, setRewards] = useState(initialRewards), [beta, setBeta] = useState(.7), [pair, setPair] = useState('0');
  const player = useStepper(4, { interval: 1800 });
  const [winner, loser] = pairs[Number(pair)];
  const data = example(beta, rewards, winner, loser);
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia las recompensas y β; avanza por la derivación y compara los dos términos que se cancelan.")} onReset={() => { setRewards(initialRewards); setBeta(.7); setPair('0'); player.reset(); }}
    controls={<><Slider label="β" value={beta} min={.2} max={2} step={.1} onChange={setBeta} />
      {rewards.map((r, i) => <Slider key={names[i]} label={`${en ? "Reward " : "Recompensa "}${names[i]}`} value={r} min={-2} max={2} step={.1} onChange={v => setRewards(old => old.map((x, j) => i === j ? v : x))} />)}
      <Segmented label={tr("Par observado: elegida frente a rechazada")} value={pair} onChange={setPair} options={[{ value: '0', label: 'A / B' }, { value: '1', label: 'B / C' }, { value: '2', label: 'C / A' }]} /></>}
    readouts={<><div><span>log Z</span><br/><strong>{num(data.logZ, 3)}</strong></div><div><span>β log Z</span><br/><strong>{num(beta * data.logZ, 3)}</strong></div><div><span>{""}{tr("P(preferir la elegida)")}{""}</span><br/><strong>{num(data.preference, 3)}</strong></div><div><span>{""}{tr("Pérdida del par")}{""}</span><br/><strong>{num(data.loss, 3)}</strong></div></>}>
    <Player locale={locale} stepper={player} label={step => `${en ? "Step " : "Paso "}${step + 1}${en ? " of 4" : " de 4"}`} />
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{tr(descriptions[player.step])}</p>
    <div style={{ display: 'grid', gap: '.7rem', margin: '1rem 0' }}>{names.map((name, i) => <div key={name}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem', flexWrap: 'wrap', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}><strong>{name}{i === winner ? tr(" · elegida") : i === loser ? tr(" · rechazada") : ''}</strong><span>πref {num(reference[i], 3)} · π* {num(data.probabilities[i], 3)} · r {num(rewards[i], 3)} {" "}{tr("· r implícita")}{" "}{num(data.implicit[i], 3)}</span></div>
      <div style={{ height: '.65rem', background: 'var(--surface-2)', borderRadius: '1rem', marginTop: '.25rem' }}><div style={{ width: `${100 * data.probabilities[i]}%`, height: '100%', background: 'var(--viz-1)', borderRadius: '1rem' }} /></div>
    </div>)}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("El par es una observación elegida para estudiar la fórmula: puede ser poco probable bajo Bradley-Terry. La referencia fija es (0,5; 0,3; 0,2). El modelo tiene tres respuestas y β positivo; π* es el óptimo exacto del problema tabular, no una salida de un LLM entrenado. La recompensa implícita difiere de r en −β log Z.")}{""}</p>
  </Widget>;
}
