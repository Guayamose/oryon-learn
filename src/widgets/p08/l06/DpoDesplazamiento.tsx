import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/** Trayectoria analítica de tres respuestas; no es un entrenamiento medido. */
export default function DpoDesplazamiento({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [t, setT] = useState(2);
  const [other, setOther] = useState(2);
  const [beta, setBeta] = useState(0.5);
  const point = (s: number) => {
    const a = 0.5 * s, b = -0.5 * s, c = other * s;
    const m = Math.max(a, b, c);
    const logZ = m + Math.log(Math.exp(a - m) + Math.exp(b - m) + Math.exp(c - m));
    return { chosen: a - logZ, rejected: b - logZ, margin: beta * (a - b) };
  };
  const v = point(t);
  const steps = Array.from({length: 41}, (_, i) => i / 10);
  return <Widget locale={locale} layout="bottom" hint={english ? 'Increase the third answer logit and observe chosen and rejected probabilities.' : 'Aumenta el logit de la tercera respuesta y observa las probabilidades elegida y rechazada.'}
    onReset={() => { setT(2); setOther(2); setBeta(0.5); }}
    controls={<>
      <Slider label={english ? 'Conceptual step t' : 'Paso conceptual t'} value={t} min={0} max={4} step={0.1} onChange={setT} />
      <Slider label={english ? 'Third answer growth' : 'Crecimiento de tercera respuesta'} value={other} min={0} max={3} step={0.1} onChange={setOther} />
      <Slider label={english ? 'Beta coefficient' : 'Coeficiente beta'} value={beta} min={0.1} max={2} step={0.1} onChange={setBeta} />
    </>}
    readouts={<>
      <Readout label={english ? 'Chosen log-probability' : 'Log-probabilidad elegida'} value={num(v.chosen, 3)} />
      <Readout label={english ? 'Rejected log-probability' : 'Log-probabilidad rechazada'} value={num(v.rejected, 3)} />
      <Readout label={english ? 'Implicit margin' : 'Margen implícito'} value={num(v.margin, 3)} />
    </>}>
    <LineChart series={[
      {name: english ? 'Chosen' : 'Elegida', color: 'var(--viz-1)', points: steps.map(s => [s, point(s).chosen] as [number, number])},
      {name: english ? 'Rejected' : 'Rechazada', color: 'var(--viz-5)', points: steps.map(s => [s, point(s).rejected] as [number, number])},
    ]} x={{label: english ? 'Conceptual step t' : 'Paso conceptual t', domain: [0, 4]}} y={{label: english ? 'Log-probability' : 'Log-probabilidad'}} height={240} />
  </Widget>;
}
