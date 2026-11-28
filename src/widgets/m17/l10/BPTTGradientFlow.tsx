import { useState } from 'react';
import { Player, Readout, Slider, Widget, num, r2, useNarrow, useStepper } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

const X = [1, 0, -1, 1];
const TARGET = [0, .4, -.3, .2];

export default function BPTTGradientFlow({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [u, setU] = useState(.7);
  const [active, setActive] = useState([true, true, true, true]);
  const stepper = useStepper(4, { interval: 800 });
  const step = 4 - stepper.step;
  const narrow = useNarrow();
  const h = [.2];
  for (const x of X) h.push(Math.tanh(.8 * x + u * h[h.length - 1] + .1));
  const local = X.map((_, i) => active[i] ? h[i + 1] - TARGET[i] : 0);
  const future = [0, 0, 0, 0], delta = [0, 0, 0, 0], dz = [0, 0, 0, 0];
  for (let i = X.length - 1; i >= 0; i--) {
    future[i] = i === X.length - 1 ? 0 : u * dz[i + 1];
    delta[i] = local[i] + future[i];
    dz[i] = delta[i] * (1 - h[i + 1] ** 2);
  }
  const terms = dz.map((value, i) => value * h[i]);
  const total = terms.reduce((sum, value) => sum + value, 0);
  const loss = X.reduce((sum, _, i) => sum + (active[i] ? .5 * (h[i + 1] - TARGET[i]) ** 2 : 0), 0);
  const width = narrow ? 360 : 620, center = 105, plot = 73;
  const scale = Math.max(1e-9, ...terms.map(Math.abs));
  const pos = (i: number) => r2(50 + (width - 100) * i / 3);
  const reset = () => { setU(.7); setActive([true, true, true, true]); stepper.reset(); };

  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Backward flow and gradient sum in BPTT' : 'Flujo inverso y suma de gradientes de BPTT'} onReset={reset}
    hint={english ? 'Disable losses and move through time to separate local and future signals.' : 'Apaga pérdidas y recorre el tiempo para separar la señal local de la futura.'}
    controls={<>
      <Slider label={english ? 'Shared recurrent weight u' : 'Peso recurrente compartido u'} min={-1.5} max={1.5} step={.1} value={u} onChange={setU} format={value => num(value, 1)} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        {active.map((value, i) => <label key={i} style={{ fontSize: 'var(--text-sm)' }}><input type="checkbox" checked={value} onChange={event => {
          const checked = event.target.checked;
          setActive(previous => previous.map((old, j) => i === j ? checked : old));
        }} /> {english ? 'Loss' : 'Pérdida'} t={i + 1}</label>)}
      </div>
    </>}
    readouts={<>
      <Readout label={english ? 'Total loss' : 'Pérdida total'} value={num(loss, 4)} />
      <Readout label={english ? 'Local δ' : 'δ local'} value={num(local[step - 1], 4)} />
      <Readout label={english ? 'δ from the future' : 'δ desde el futuro'} value={num(future[step - 1], 4)} />
      <Readout label={english ? 'Total gradient of u' : 'Gradiente total de u'} value={num(total, 4)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'Scalar toy model: h₀=0.2, hₜ=tanh(0.8xₜ+u hₜ₋₁+0.1). Inputs are [1, 0, −1, 1] and targets [0, 0.4, −0.3, 0.2]. Each active loss is ½(hₜ−targetₜ)²; inactive losses are zero.' : 'Modelo escalar de juguete: h₀=0,2, hₜ=tanh(0,8xₜ+u hₜ₋₁+0,1). Las entradas son [1, 0, −1, 1] y los objetivos [0, 0,4, −0,3, 0,2]. Cada pérdida activa es ½(hₜ−objetivoₜ)²; las inactivas valen cero.'}</p>
    <Player stepper={stepper} label={index => `Backward t=${4 - index}`} />
    <svg viewBox={`0 0 ${width} 102`} width="100%" role="img" aria-label={english ? `Graph of four states. The animation runs backward from t=4 to t=1; it is now at t=${step}.` : `Grafo de cuatro estados. La animación recorre el backward desde t=4 hasta t=1; ahora está en t=${step}.`}>
      {X.map((_, i) => <g key={i}>
        {i < 3 && <g><line x1={r2(pos(i + 1) - 19)} y1="60" x2={r2(pos(i) + 19)} y2="60" stroke="var(--ink-2)" strokeWidth="2" /><path d={`M ${r2(pos(i) + 25)} 56 L ${r2(pos(i) + 19)} 60 L ${r2(pos(i) + 25)} 64`} fill="none" stroke="var(--ink-2)" strokeWidth="2" /></g>}
        <line x1={pos(i)} y1="14" x2={pos(i)} y2="39" stroke={active[i] ? 'var(--viz-2)' : 'var(--line)'} strokeWidth="2" />
        <text x={pos(i)} y="12" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{active[i] ? (english ? 'loss' : 'pérdida') : (english ? 'off' : 'apagada')}</text>
        <circle cx={pos(i)} cy="60" r="18" fill={i === step - 1 ? 'var(--viz-1)' : 'var(--surface-2)'} stroke="var(--line)" />
        <text x={pos(i)} y="64" textAnchor="middle" fill={i === step - 1 ? 'var(--surface)' : 'var(--ink)'} fontSize="12">h{i + 1}</text>
        <text x={pos(i)} y="93" textAnchor="middle" fill="var(--ink-2)" fontSize="11">δ{i + 1}={num(delta[i], 2)}</text>
      </g>)}
    </svg>
    <svg viewBox={`0 0 ${width} 220`} width="100%" role="img" aria-label={english ? 'Signed contributions to the recurrent weight gradient at each transition. Values also appear below.' : 'Contribuciones firmadas al gradiente del peso recurrente en cada transición. Las cifras también aparecen debajo.'}>
      <line x1="28" x2={width - 28} y1={center} y2={center} stroke="var(--ink-2)" />
      {terms.map((value, i) => {
        const size = r2(Math.abs(value) / scale * plot), y = value >= 0 ? r2(center - size) : center;
        return <g key={i}>
          <rect x={r2(pos(i) - 17)} y={y} width="34" height={size} fill={i === step - 1 ? 'var(--viz-2)' : 'var(--viz-1)'} />
          <text x={pos(i)} y="202" textAnchor="middle" fill="var(--ink)" fontSize="12">t={i + 1}</text>
          <text x={pos(i)} y={value >= 0 ? r2(Math.max(14, y - 5)) : r2(Math.min(186, y + size + 14))} textAnchor="middle" fill="var(--ink)" fontSize="11">{num(value, 3)}</text>
        </g>;
      })}
      <text x="3" y="109" fill="var(--ink-2)" fontSize="11">0</text>
    </svg>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{english ? 'At' : 'En'} t={step}: δₜ = {num(local[step - 1], 4)} local + {num(future[step - 1], 4)} {english ? 'from' : 'desde'} t+1 = <strong>{num(delta[step - 1], 4)}</strong>. {english ? 'After tanh' : 'Tras tanh'}, ∂L/∂zₜ = {num(dz[step - 1], 4)}; {english ? 'multiplying by' : 'multiplicar por'} hₜ₋₁ = {num(h[step - 1], 4)} {english ? 'contributes' : 'aporta'} {num(terms[step - 1], 4)} {english ? 'to' : 'a'} ∂L/∂u.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? 'Bars show signed contributions per transition. They sum algebraically, not as positive areas: ' : 'Las barras son contribuciones firmadas por transición. Se suman algebraicamente, no por áreas positivas: '}∂L/∂u = {terms.map(value => num(value, 4)).join(' + ')} = {num(total, 4)}. {english ? 'Changing a loss also changes contributions at earlier steps through the future signal.' : 'Cambiar una pérdida altera también contribuciones de pasos anteriores por la señal futura.'}</p>
  </Widget>;
}
