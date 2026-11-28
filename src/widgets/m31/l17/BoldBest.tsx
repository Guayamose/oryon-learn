import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, BarChart, Readout, rng, pct } from '@/widgets/kit';

/** Estima la frecuencia de selección correcta bajo un modelo normal explícito. */
export default function BoldBest({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [n, setN] = useState(5);
  const result = useMemo(() => {
    const random = rng(19017); let wins = 0; let includes = 0; let sizes = 0;
    const means = [0, 0.1, 0.2];
    for (let trial = 0; trial < 1000; trial++) {
      const estimates = means.map(mu => { let sum = 0; for (let i = 0; i < n; i++) sum += mu + random.normal(); return sum / n; });
      if (estimates.indexOf(Math.max(...estimates)) === 2) wins++;
      // Cota bilateral Bonferroni para dos comparaciones con sigma=1 conocida.
      // La selección del máximo es adaptativa: medimos cobertura, no la garantizamos.
      const max = Math.max(...estimates);
      const cutoff = 2.2414027 * Math.sqrt(2 / n);
      const group = estimates.map(value => max - value <= cutoff);
      if (group[2]) includes++;
      sizes += group.filter(Boolean).length;
    }
    return { win: wins / 1000, included: includes / 1000, size: sizes / 1000 };
  }, [n]);
  return <Widget locale={locale} layout="bottom" hint={tr("Aumenta las réplicas. El grupo usa una cota normal con varianza conocida; elegir el máximo con los mismos datos hace exploratoria la selección.")} onReset={() => setN(5)} controls={<Slider label={tr("Réplicas por método")} value={n} min={2} max={50} step={1} onChange={setN} />} readouts={<><Readout label={tr("C es el máximo observado")} value={pct(result.win)} /><Readout label={tr("Grupo contiene C")} value={pct(result.included)} /><Readout label={tr("Tamaño medio del grupo")} value={result.size.toFixed(2)} /></>}>
    <BarChart y={{domain:[0,1],label:tr("Fracción de tablas")}} data={[{ label: tr("Máximo es C"), value: result.win }, { label: tr("Grupo contiene C"), value: result.included }]} />
  </Widget>;
}
