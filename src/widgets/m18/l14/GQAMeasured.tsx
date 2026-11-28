import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

// Una ventana fija del mini Llama real, semilla 19, antes y después de 20 pasos.
const runs = [
  {groups:1,parameters:92096,before:3.1533,after:2.8353},
  {groups:2,parameters:96192,before:3.1059,after:2.8049},
  {groups:4,parameters:104384,before:3.1292,after:2.8197},
];

/** Una medición de ajuste corto; no compara modelos de igual capacidad. */
export default function GQAMeasured({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [index,setIndex]=useState(2);
  const run=runs[index];
  return <Widget locale={locale} hint={tr("Elige el número de grupos. Es una sola ventana y una semilla; cada modelo tiene distinto número de parámetros.", "Choose the number of groups. This is one window and one seed; each model has a different parameter count.")} onReset={() => setIndex(2)}
    controls={<Slider label={tr("Configuración de grupos", "Group configuration")} value={index} min={0} max={2} step={1} onChange={setIndex} format={v=>String(runs[v].groups)} />}
    readouts={<><Readout label={tr("Grupos KV", "KV groups")} value={String(run.groups)} /><Readout label={tr("Parámetros", "Parameters")} value={String(run.parameters)} /><Readout label={tr("Cambio de pérdida", "Change in loss")} value={num(run.after-run.before,4)} /></>}>
    <BarChart data={[{label:tr("Antes", "Before"),value:run.before},{label:tr("Después", "After"),value:run.after}]} y={{label:tr("Pérdida de validación", "Validation loss")}} height={250} />
  </Widget>;
}
