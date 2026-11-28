import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Player, Segmented, Slider, Widget, num, useNarrow, useStepper } from '@/widgets/kit';
import { POLICY, REFERENCE, TOKENS, VALUES, makeRollout } from './rolloutMath';

export default function TokenMdpRollout({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const narrow = useNarrow();
  const [beta, setBeta] = useState(0.2), [gamma, setGamma] = useState(1), [lambda, setLambda] = useState(0.95);
  const [length, setLength] = useState(4), [ending, setEnding] = useState('eos');
  const player = useStepper(length, { interval: 900 });
  const data = makeRollout(beta, gamma, lambda, length, ending === 'eos');
  const active = length - 1 - player.step;
  const totalPenalty = data.logRatios.slice(0, length).reduce((sum, x) => sum - beta * x, 0);
  return <Widget locale={locale} layout="bottom" hint={tr("Reproduce el cálculo hacia atrás y cambia cómo termina la respuesta.")} onReset={() => { setBeta(.2); setGamma(1); setLambda(.95); setLength(4); setEnding('eos'); player.reset(); }}
    controls={<><Slider label={tr("Penalización β")} value={beta} min={0} max={1} step={0.05} onChange={setBeta} />
      <Slider label={tr("Descuento γ")} value={gamma} min={0} max={1} step={0.05} onChange={setGamma} />
      <Slider label="GAE λ" value={lambda} min={0} max={1} step={0.05} onChange={setLambda} />
      <Slider label={tr("Tokens activos")} value={length} min={1} max={4} step={1} onChange={v => { setLength(v); player.reset(); }} />
      <Segmented label={tr("Final")} value={ending} onChange={setEnding} options={[{ value: 'eos', label: 'EOS' }, { value: 'truncado', label: tr("truncamiento") }]} /></>}
    readouts={<><div><span>{""}{tr("Penalización total")}{""}</span><br/><strong>{num(totalPenalty, 3)}</strong></div><div><span>{""}{tr("Ventaja inicial")}{""}</span><br/><strong>{num(data.advantages[0], 3)}</strong></div>
      <div><span>{""}{tr("Valor de continuación")}{""}</span><br/><strong>{num(ending === 'eos' ? 0 : VALUES[length], 3)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Ejemplo construido: en cada estado hay dos acciones posibles; la tabla da la probabilidad de la acción elegida y la otra tiene probabilidad complementaria. En modo EOS, la última acción es EOS; en modo truncamiento es el token indicado. Las probabilidades de cada modo son parámetros de este ejemplo. Se añade una bonificación local de 1,2 al último token observado en ambos modos para aislar el efecto del bootstrap; en el corte no significa que el episodio haya terminado.")}{""}</p>
    <Player locale={locale} stepper={player} label={step => `${en ? "Backward calculation: token " : "Cálculo hacia atrás: token "}${length - step}`} />
    {narrow ? <div style={{ display: 'grid', gap: '.45rem', margin: '.8rem 0', fontSize: 'var(--text-sm)' }}>
      {Array.from({ length: 5 }, (_, i) => <div key={i} style={{ padding: '.5rem', background: i === active ? 'var(--viz-surface)' : 'transparent', opacity: data.mask[i] ? 1 : .55 }}>
        <strong>{data.mask[i] ? (ending === 'eos' && i === length - 1 ? 'EOS' : TOKENS[i]) : tr("relleno")}</strong>
        {data.mask[i] && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '.3rem' }}>
          {['π', 'π ref', 'log π/ref', 'r', 'V', tr("Ventaja")].map((label, j) => <div key={label}><span>{label}</span><br/><strong>{num([POLICY[i], REFERENCE[i], data.logRatios[i], data.rewards[i], VALUES[i], data.advantages[i]][j], 3)}</strong></div>)}
        </div>}
      </div>)}
    </div> : <div style={{ overflowX: 'auto', margin: '.8rem 0' }}><table style={{ width: '100%', minWidth: 580, borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
      <thead><tr>{['Token', 'π', 'π ref', 'log π/ref', 'r', 'V', tr("Ventaja")].map(label => <th key={label} style={{ textAlign: 'right', padding: '.3rem' }}>{label}</th>)}</tr></thead>
      <tbody>{Array.from({ length: 5 }, (_, i) => <tr key={i} style={{ background: i === active ? 'var(--viz-surface)' : 'transparent', opacity: data.mask[i] ? 1 : 0.55 }}>
        <th style={{ textAlign: 'left', padding: '.3rem' }}>{data.mask[i] ? (ending === 'eos' && i === length - 1 ? 'EOS' : TOKENS[i]) : tr("relleno")}</th>
        {data.mask[i] ? [POLICY[i], REFERENCE[i], data.logRatios[i], data.rewards[i], VALUES[i], data.advantages[i]].map((v, j) => <td key={j} style={{ textAlign: 'right', padding: '.3rem' }}>{num(v, 3)}</td>)
          : Array.from({ length: 6 }, (_, j) => <td key={j} style={{ textAlign: 'right', padding: '.3rem' }}>-</td>)}
      </tr>)}</tbody>
    </table></div>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("rₜ = −β log(π/π ref) más 1,2 en el último token activo. El logaritmo observado puede ser negativo. δₜ = rₜ + γV(siguiente) − Vₜ y Aₜ = δₜ + γλAₜ₊₁ mientras continúe el episodio. Con EOS, el valor siguiente es cero; en el truncamiento de este ejemplo se conserva el valor de continuación y no se propaga ventaja por el relleno. Son cantidades de un modelo didáctico, no de un rollout medido.")}{""}</p>
  </Widget>;
}
