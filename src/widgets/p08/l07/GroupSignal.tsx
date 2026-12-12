import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, pct, num } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/** Grupo binario e hipótesis iid: muestra la pérdida de señal en grupos constantes. */
export default function GroupSignal({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [k, setK] = useState(3);
  const [p, setP] = useState(25);
  const groupSize = 8;
  const mean = k / groupSize;
  const sd = Math.sqrt(mean * (1 - mean));
  const positive = sd ? (1 - mean) / (sd + 1e-8) : 0;
  const negative = sd ? -mean / (sd + 1e-8) : 0;
  const noSignal = (x: number, g: number) => x ** g + (1 - x) ** g;
  return <Widget locale={locale} layout="bottom" hint={english ? 'Change group successes and per-sample success probability. The curve model assumes independent samples.' : 'Cambia los aciertos del grupo y la probabilidad de acierto por muestra. El modelo de curvas supone muestras independientes.'}
    onReset={() => { setK(3); setP(25); }}
    controls={<>
      <Slider label={english ? 'Successes in the group of 8' : 'Aciertos en el grupo de 8'} value={k} min={0} max={8} step={1} onChange={setK} />
      <Slider label={english ? 'Per-sample success p' : 'Acierto por muestra p'} value={p} min={5} max={95} step={5} onChange={setP} format={v => `${v} %`} />
    </>}
    readouts={<>
      <Readout label={english ? 'Advantage if correct' : 'Ventaja si acierta'} value={k > 0 ? num(positive, 3) : (english ? 'No successes' : 'Sin aciertos')} />
      <Readout label={english ? 'Advantage if incorrect' : 'Ventaja si falla'} value={k < 8 ? num(negative, 3) : (english ? 'No failures' : 'Sin fallos')} />
      <Readout label={english ? 'No signal, group 8' : 'Sin señal, grupo 8'} value={pct(noSignal(p / 100, 8))} />
    </>}>
    <p>{english ? 'Each labeled panel uses the same axes.' : 'Cada panel identificado usa los mismos ejes.'}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))',gap:'1rem'}}>
      {[2, 4, 8].map((g, i) => <section key={g} aria-label={`${english ? 'Group' : 'Grupo'} ${g}`}>
        <strong>{english ? 'Group' : 'Grupo'} {g}</strong>
        <LineChart series={[{name: `${english ? 'Group' : 'Grupo'} ${g}`, color: `var(--viz-${i + 1})`,
          points: Array.from({length: 101}, (_, j) => [j / 100, noSignal(j / 100, g)] as [number, number])}]}
          x={{label: english ? 'Success probability p' : 'Probabilidad de acierto p', domain: [0, 1]}} y={{label: english ? 'Probability of constant group' : 'Probabilidad de grupo constante', domain: [0, 1]}} height={220} />
      </section>)}
    </div>
  </Widget>;
}
