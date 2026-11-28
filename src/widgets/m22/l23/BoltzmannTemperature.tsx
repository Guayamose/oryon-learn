import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

const N = 160;
const grid = Array.from({ length: N + 1 }, (_, i) => -2 + 4 * i / N);
const q = (a: number) => 2 * Math.exp(-(((a - .9) / .5) ** 2)) + 1.6 * Math.exp(-(((a + 1) / .65) ** 2)) - .15 * a * a;
const scores = grid.map(q);
const maximum = Math.max(...scores);

/** Política continua por cuadratura y valor suave respecto de una referencia uniforme. */
export default function BoltzmannTemperature({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [alpha, setAlpha] = useState(.5);
  const result = useMemo(() => {
    const exp = scores.map(v => Math.exp((v - maximum) / alpha));
    const weights = exp.map((v, i) => v * (i === 0 || i === N ? .5 : 1) * 4 / N);
    const integral = weights.reduce((a, b) => a + b, 0);
    const density = exp.map(x => x / integral);
    return { density, soft: maximum + alpha * Math.log(integral / 4) };
  }, [alpha]);
  return (
    <Widget locale={localeOverride} hint={en ? "Reduce the temperature and observe where density concentrates." : "Reduce la temperatura y observa dónde se concentra la densidad."}
      onReset={() => setAlpha(.5)}
      controls={<Slider label={en ? "Temperature α" : "Temperatura α"} value={alpha} min={.05} max={2} step={.05} onChange={setAlpha} />}
      readouts={<><Readout label={en ? "Maximum Q on the grid" : "Máximo de Q en la rejilla"} value={num(maximum, 3)} />
        <Readout label={en ? "Relative soft value" : "Valor suave relativo"} value={num(result.soft, 3)} /></>}>
      <LineChart series={[{ name: 'Q', points: grid.map((a, i): [number, number] => [a, scores[i]]), color: 'var(--ink-2)' }]}
        x={{ label: (en ? "action" : 'acción'), domain: [-2, 2] }} y={{ label: 'Q(a)' }} height={180} />
      <LineChart series={[{ name: (en ? "Density" : 'Densidad'), points: grid.map((a, i): [number, number] => [a, result.density[i]]), color: 'var(--viz-1)' }]}
        x={{ label: (en ? "action" : 'acción'), domain: [-2, 2] }} y={{ label: (en ? "density" : 'densidad') }} height={210} />
    </Widget>
  );
}
