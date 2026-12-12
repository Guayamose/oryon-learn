import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num, pct } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/** Modelo explícito de selector binario imperfecto, no datos de una ejecución. */
export default function BestOfNToy({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [quality, setQuality] = useState(25);
  const [sensitivity, setSensitivity] = useState(80);
  const [falsePositive, setFalsePositive] = useState(25);
  const [n, setN] = useState(4);
  const p = quality / 100, t = sensitivity / 100, f = falsePositive / 100;
  const high = p * t + (1 - p) * f;
  function values(k: number) {
    const q = 1 - (1 - high) ** k;
    const correct = q * p * t / high + (1 - q) * p * (1 - t) / (1 - high);
    const kl = q * Math.log(q / high) + (q < 1 ? (1 - q) * Math.log((1 - q) / (1 - high)) : 0);
    return { q, correct, kl, bound: Math.log(k) - (k - 1) / k };
  }
  const selected = values(n);
  return <Widget locale={locale} layout="bottom" hint={english ? 'Change sensitivity and false positives. Does increasing n guarantee more correct answers as well as higher reward?' : 'Cambia la sensibilidad y los falsos positivos: observa si al aumentar n la recompensa también garantiza más aciertos.'}
    onReset={() => { setQuality(25); setSensitivity(80); setFalsePositive(25); setN(4); }}
    controls={<>
      <Slider label={english ? 'Per-sample accuracy' : 'Acierto de cada muestra'} value={quality} min={5} max={90} step={5} onChange={setQuality} format={v => `${v} %`} />
      <Slider label={english ? 'High score when correct' : 'Puntuación alta si acierta'} value={sensitivity} min={5} max={95} step={5} onChange={setSensitivity} format={v => `${v} %`} />
      <Slider label={english ? 'High score when incorrect' : 'Puntuación alta si falla'} value={falsePositive} min={5} max={95} step={5} onChange={setFalsePositive} format={v => `${v} %`} />
      <Slider label={english ? 'Samples n' : 'Muestras n'} value={n} min={1} max={16} step={1} onChange={setN} />
    </>}
    readouts={<>
      <Readout label={english ? 'High score' : 'Puntuación alta'} value={pct(selected.q)} />
      <Readout label={english ? 'Selected accuracy' : 'Acierto seleccionado'} value={pct(selected.correct)} />
      <Readout label={english ? 'Classification KL' : 'KL de la clasificación'} value={num(selected.kl, 3)} />
      <Readout label={english ? 'KL bound' : 'Cota de KL'} value={num(selected.bound, 3)} />
    </>}>
    <LineChart series={[
      { name: english ? 'High score' : 'Puntuación alta', color: 'var(--viz-1)', points: Array.from({length: 16}, (_, i) => [i + 1, values(i + 1).q] as [number, number]) },
      { name: english ? 'Accuracy' : 'Acierto', color: 'var(--viz-5)', dashed: true, points: Array.from({length: 16}, (_, i) => [i + 1, values(i + 1).correct] as [number, number]) },
    ]} x={{label: english ? 'Samples n' : 'Muestras n', domain: [1, 16]}} y={{label: english ? 'Probability' : 'Probabilidad', domain: [0, 1]}} height={250} />
  </Widget>;
}
