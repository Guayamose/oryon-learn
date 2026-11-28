import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Slider, Readout, num } from '@/widgets/kit';

const FIELDS = [
  ['population', 'Población', 'Diez tareas y arquitectura fijadas'],
  ['intervention', 'Intervención', 'Añadir normalización'],
  ['comparison', 'Comparador', 'Misma arquitectura sin normalización'],
  ['metric', 'Métrica', 'Error medio de validación'],
  ['size', 'Magnitud mínima', 'Reducción fijada antes del análisis'],
  ['refutation', 'Condición refutadora', 'Diferencia por encima del umbral'],
] as const;
type Field = typeof FIELDS[number][0];
const empty = () => Object.fromEntries(FIELDS.map(([key]) => [key, false])) as Record<Field, boolean>;
const EFFECTS = [-0.04, -0.01, 0, 0.02];

/** Completar las piezas de un protocolo hace explícitos los resultados que excluye. */
export default function HypothesisSharpener({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [fields, setFields] = useState<Record<Field, boolean>>(empty);
  const [threshold, setThreshold] = useState(0.02);
  const complete = FIELDS.every(([key]) => fields[key]);
  const compatible = complete ? EFFECTS.filter(x => x <= -threshold).length : EFFECTS.length;
  return <Widget locale={locale} layout="bottom" hint={tr("Completa las seis piezas y cambia el umbral. Los resultados son diferencias hipotéticas, no datos de un experimento.")}
    onReset={() => { setFields(empty()); setThreshold(0.02); }}
    controls={<>{FIELDS.map(([key, label]) => <Toggle key={key} label={tr(label)} checked={fields[key]}
      onChange={(value) => setFields({ ...fields, [key]: value })} />)}
      <Slider label={tr("Reducción mínima del error")} value={threshold} min={0.01} max={0.04} step={0.01} onChange={setThreshold} format={(v) => num(v, 2)} /></>}
    readouts={<><Readout label={tr("Piezas especificadas")} value={`${FIELDS.filter(([key]) => fields[key]).length} / 6`} />
      <Readout label={tr("Resultados aún no excluidos")} value={`${compatible} / ${EFFECTS.length}`} /></>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', gap: '0.6rem' }}>
      {FIELDS.map(([key, label, value]) => <div key={key} style={{ padding: '0.6rem', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)' }}>
        <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{tr(label)}</div><div>{fields[key] ? tr(value) : tr("Sin especificar")}</div>
      </div>)}
    </div>
    <p style={{ color: 'var(--ink-2)', margin: '0.8rem 0 0.35rem' }}>{""}{tr("Diferencia hipotética: error con intervención menos error del comparador.")}{""}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
      {EFFECTS.map(value => <div key={value} style={{ padding: '0.4rem 0.6rem', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)' }}>
        <strong>{num(value, 2)}</strong> · {complete ? (value <= -threshold ? 'compatible' : tr("refuta la predicción puntual")) : tr("no excluido")}
      </div>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.85rem' }}>{""}{tr("Compatibilidad puntual no es una decisión estadística: para datos ruidosos necesitas una regla de incertidumbre fijada antes.")}{""}</p>
  </Widget>;
}
