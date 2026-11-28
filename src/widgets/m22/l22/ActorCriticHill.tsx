import { useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Slider, Segmented, Button, Readout, Legend, num } from '@/widgets/kit';

type Mode = 'uno' | 'minimo';
const truth = (a: number) => 1 - (a - .25) ** 2;
const slope = (a: number) => -2 * (a - .25);
const bump = (a: number, height: number) => height * Math.exp(-.5 * ((a - 1.25) / .32) ** 2);
const bumpSlope = (a: number, height: number) => bump(a, height) * (1.25 - a) / (.32 ** 2);
const q1 = (a: number, height: number) => truth(a) + bump(a, height);
const q2 = (a: number) => truth(a) + .03;

/** Un crítico con un pico artificial atrae al actor; el mínimo es un ejemplo, no el objetivo de actor de TD3. */
export default function ActorCriticHill({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [a, setA] = useState(.9);
  const [height, setHeight] = useState(2);
  const [mode, setMode] = useState<Mode>('uno');
  const selected = mode === 'uno' ? q1(a, height) : Math.min(q1(a, height), q2(a));
  const grad = mode === 'uno' || q1(a, height) <= q2(a) ? slope(a) + bumpSlope(a, height) : slope(a);
  return (
    <Widget locale={locale} hint={english ? 'Move the action or apply an ascent step. Compare the single critic with the hypothetical minimum.' : 'Mueve la acción o aplica un paso de ascenso. Compara el crítico único con el mínimo hipotético.'}
      onReset={() => { setA(.9); setHeight(2); setMode('uno'); }}
      controls={<><Slider label={english ? 'Actor action' : 'Acción del actor'} value={a} min={-2} max={2} step={.01} onChange={setA} />
        <Slider label={english ? 'Spurious peak height' : 'Altura del pico espurio'} value={height} min={0} max={3} step={.1} onChange={setHeight} />
        <Segmented label={english ? 'Ascend on' : 'Ascenso sobre'} value={mode} onChange={setMode} options={[
          { value: 'uno', label: english ? 'Critic 1' : 'Crítico 1' }, { value: 'minimo', label: english ? 'Minimum' : 'Mínimo' },
        ]} />
        <Button onClick={() => setA(Math.max(-2, Math.min(2, a + .08 * grad)))}>{english ? 'Take a step' : 'Dar un paso'}</Button></>}
      readouts={<><Readout label={english ? 'True value' : 'Valor real'} value={num(truth(a), 2)} /><Readout label={english ? 'Value used' : 'Valor usado'} value={num(selected, 2)} />
        <Readout label={english ? 'Slope used' : 'Pendiente usada'} value={num(grad, 2)} /></>}>
      <Legend items={[{ label: english ? 'True value' : 'Valor real', color: 'var(--ink-2)', kind: 'line' },
        { label: english ? 'Critic 1' : 'Crítico 1', color: 'var(--viz-1)', kind: 'line' },
        { label: english ? 'Minimum of critics' : 'Mínimo de críticos', color: 'var(--viz-2)', kind: 'line' }]} />
      <Plot x={[-2, 2]} y={[-4.2, 3.1]} equal={false} height={270} ariaLabel={english ? 'True value and critics versus action' : 'Valor real y críticos en función de la acción'}>
        <FunctionGraph f={truth} color="var(--ink-2)" />
        <FunctionGraph f={(x) => q1(x, height)} color="var(--viz-1)" />
        <FunctionGraph f={(x) => Math.min(q1(x, height), q2(x))} color="var(--viz-2)" />
        <PointMark at={[a, selected]} color={mode === 'uno' ? 'var(--viz-1)' : 'var(--viz-2)'} r={5} />
      </Plot>
    </Widget>
  );
}
