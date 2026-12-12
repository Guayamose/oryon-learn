import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

const normal = (x: number, mu: number, sigma: number) => Math.exp(-.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
const actions = Array.from({ length: 1001 }, (_, i) => -.999 + 1.998 * i / 1000);
const latent = Array.from({ length: 201 }, (_, i) => -5 + 10 * i / 200);

/** Densidad transformada por tanh frente a omitir el jacobiano. */
export default function TanhJacobian({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [mu, setMu] = useState(1);
  const [sigma, setSigma] = useState(.8);
  const [probe, setProbe] = useState(.9);
  const result = useMemo(() => {
    const raw = actions.map(a => normal(Math.atanh(a), mu, sigma));
    const correct = raw.map((v, i) => v / (1 - actions[i] ** 2));
    const trap = (v: number[]) => v.reduce((s, x, i) => s + x * (i === 0 || i === v.length - 1 ? .5 : 1), 0) * 1.998 / 1000;
    return { raw, correct, mass: trap(correct), wrongMass: trap(raw) };
  }, [mu, sigma]);
  return (
    <Widget locale={localeOverride} hint={en ? "Shift the Gaussian and observe how the Jacobian changes density near the boundaries." : "Desplaza la gaussiana y observa cómo el jacobiano cambia la densidad cerca de los extremos."}
      onReset={() => { setMu(1); setSigma(.8); setProbe(.9); }}
      controls={<><Slider label={en ? "Mean μ" : "Media μ"} value={mu} min={-2} max={2} step={.1} onChange={setMu} />
        <Slider label={en ? "Standard deviation σ" : "Desviación σ"} value={sigma} min={.3} max={1.5} step={.1} onChange={setSigma} />
        <Slider label={en ? "Probe action" : "Acción de consulta"} value={probe} min={-.98} max={.98} step={.02} onChange={setProbe} /></>}
      readouts={<><Readout label={en ? "Corrected visible mass" : "Masa visible corregida"} value={num(result.mass, 3)} />
        <Readout label={en ? "Uncorrected visible mass" : "Masa visible sin corrección"} value={num(result.wrongMass, 3)} />
        <Readout label={en ? "Log-density correction" : "Corrección de log-densidad"} value={num(-Math.log(1 - probe * probe), 3)} /></>}>
      <LineChart series={[{ name: (en ? "Latent Gaussian" : 'Gaussiana latente'), points: latent.map((u): [number, number] => [u, normal(u, mu, sigma)]), color: 'var(--ink-2)' }]}
        x={{ label: (en ? "latent variable u" : 'variable latente u'), domain: [-5, 5] }} y={{ label: (en ? "density" : 'densidad') }} height={180} />
      <LineChart series={[
        { name: (en ? "With Jacobian" : 'Con jacobiano'), points: actions.map((a, i): [number, number] => [a, result.correct[i]]), color: 'var(--viz-1)' },
        { name: (en ? "Without Jacobian" : 'Sin jacobiano'), points: actions.map((a, i): [number, number] => [a, result.raw[i]]), color: 'var(--viz-2)', dashed: true },
      ]} x={{ label: (en ? "action tanh(u)" : 'acción tanh(u)'), domain: [-1, 1] }} y={{ label: (en ? "density" : 'densidad') }} marker={probe} height={230} />
    </Widget>
  );
}
