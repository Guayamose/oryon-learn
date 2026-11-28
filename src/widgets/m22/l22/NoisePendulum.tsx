import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, Plot, Segment, PointMark, Player, useStepper, num, rng, r2 } from '@/widgets/kit';

/** Dos trayectorias de un péndulo de juguete con ruido i.i.d. y ruido AR(1) estacionario. */
export default function NoisePendulum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [rho, setRho] = useState(.9);
  const [sigma, setSigma] = useState(.8);
  const stepper = useStepper(201, { interval: 50 });
  const curves = useMemo(() => {
    const random = rng(22);
    const innovations = Array.from({ length: 201 }, () => random.normal());
    let ou = innovations[0], theta1 = 0, omega1 = 0, theta2 = 0, omega2 = 0;
    const first: [number, number][] = [[0, 0]], second: [number, number][] = [[0, 0]];
    for (let k = 1; k <= 200; k++) {
      const z = innovations[k];
      ou = rho * ou + Math.sqrt(1 - rho * rho) * z;
      const u1 = Math.max(-2, Math.min(2, sigma * z));
      const u2 = Math.max(-2, Math.min(2, sigma * ou));
      omega1 += .05 * (-Math.sin(theta1) - .15 * omega1 + u1);
      omega2 += .05 * (-Math.sin(theta2) - .15 * omega2 + u2);
      theta1 += .05 * omega1;
      theta2 += .05 * omega2;
      first.push([k * .05, theta1]); second.push([k * .05, theta2]);
    }
    return [first, second];
  }, [rho, sigma]);
  const range = (curve: [number, number][]) => Math.max(...curve.map(p => p[1])) - Math.min(...curve.map(p => p[1]));
  const bob = (center: number, theta: number): [number, number] => [r2(center + .65 * Math.sin(theta)), r2(.8 - .65 * Math.cos(theta))];
  const step = stepper.step;
  return (
    <Widget locale={locale} hint={english ? 'Play and change correlation while keeping the same stationary standard deviation before clipping.' : 'Reproduce y cambia la correlación manteniendo la misma desviación estacionaria antes del recorte.'}
      onReset={() => { setRho(.9); setSigma(.8); stepper.reset(); }}
      controls={<><Slider label={english ? 'Temporal correlation' : 'Correlación temporal'} value={rho} min={0} max={.98} step={.02} onChange={v => { setRho(v); stepper.reset(); }} />
        <Slider label={english ? 'Noise standard deviation' : 'Desviación del ruido'} value={sigma} min={0} max={1.5} step={.1} onChange={v => { setSigma(v); stepper.reset(); }} />
        <Player locale={locale} stepper={stepper} label={s => `${num(s * .05, 2)} s`} /></>}
      readouts={<><Readout label={english ? 'i.i.d. angular range (rad)' : 'Rango angular i.i.d. (rad)'} value={num(range(curves[0]), 2)} />
        <Readout label={english ? 'Correlated angular range (rad)' : 'Rango angular correlado (rad)'} value={num(range(curves[1]), 2)} /></>}>
      <Plot x={[-2, 2]} y={[-.2, 1.2]} equal={true} height={160} grid={false} axes={false} ariaLabel={english ? 'Pendulums with independent and correlated noise' : 'Péndulos con ruido independiente y correlado'}>
        <Segment from={[-1, .8]} to={bob(-1, curves[0][step][1])} color="var(--viz-1)" width={2} />
        <Segment from={[1, .8]} to={bob(1, curves[1][step][1])} color="var(--viz-2)" width={2} />
        <PointMark at={bob(-1, curves[0][step][1])} color="var(--viz-1)" r={6} />
        <PointMark at={bob(1, curves[1][step][1])} color="var(--viz-2)" r={6} />
      </Plot>
      <LineChart series={[{ name: english ? 'i.i.d. Gaussian' : 'Gaussiano i.i.d.', points: curves[0], color: 'var(--viz-1)' },
        { name: english ? 'Discretized OU' : 'OU discretizado', points: curves[1], color: 'var(--viz-2)' }]}
        x={{ label: english ? 'time (s)' : 'tiempo (s)', domain: [0, 10] }} y={{ label: english ? 'angle (rad)' : 'ángulo (rad)' }} marker={step * .05} height={260} />
    </Widget>
  );
}
