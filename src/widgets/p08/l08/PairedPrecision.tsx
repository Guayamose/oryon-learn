import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/** Error típico bajo un modelo de parejas con exactitud 0.5 e igual probabilidad de discordancias. */
export default function PairedPrecision({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [count, setCount] = useState(200);
  const [discord, setDiscord] = useState(20);
  const d = discord / 100;
  const paired = (n: number) => Math.sqrt(d / n) * 100;
  const unpaired = (n: number) => Math.sqrt(0.5 / n) * 100;
  const ns = Array.from({length: 50}, (_, i) => 20 + 20 * i);
  return <Widget locale={locale} layout="bottom" hint={english ? 'Change disagreement and the number of questions to compare the standard errors of two designs.' : 'Cambia la discordancia y el número de preguntas para comparar errores típicos de dos diseños.'}
    onReset={() => { setCount(200); setDiscord(20); }}
    controls={<>
      <Slider label={english ? 'Questions n' : 'Preguntas n'} value={count} min={20} max={1000} step={20} onChange={setCount} />
      <Slider label={english ? 'Disagreement d' : 'Discordancia d'} value={discord} min={0} max={100} step={5} onChange={setDiscord} format={v => `${v} %`} />
    </>}
    readouts={<>
      <Readout label={english ? 'Paired standard error (pp)' : 'Error típico pareado (pp)'} value={num(paired(count), 2)} />
      <Readout label={english ? 'Unpaired standard error (pp)' : 'Error típico no pareado (pp)'} value={num(unpaired(count), 2)} />
    </>}>
    <LineChart series={[
      {name: english ? 'Same questions' : 'Mismas preguntas', color: 'var(--viz-1)', points: ns.map(n => [n, paired(n)] as [number, number])},
      {name: english ? 'Independent questions' : 'Preguntas independientes', color: 'var(--viz-5)', points: ns.map(n => [n, unpaired(n)] as [number, number])},
    ]} x={{label: english ? 'Questions per variant' : 'Preguntas por variante', domain: [20, 1000]}} y={{label: english ? 'Standard error (pp)' : 'Error típico (pp)'}} height={240} />
  </Widget>;
}
