import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Readout, Segmented, Slider, Widget } from '@/widgets/kit';

const words = ['{"ok":true}', '{"ok":false}'];
const vocab = ['{', '"ok"', ':', 'true', 'false', '}', '{"ok":', 'true}', 'x'];
const paths: Record<string, string[]> = {
  corto: ['{', '"ok"', ':', 'true', '}'],
  unido: ['{"ok":', 'false', '}'],
};

/** La transición consume todos los caracteres del token, no solo el primero. */
export default function TokenMask({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [mode, setMode] = useState('corto');
  const [step, setStep] = useState(0);
  const path = paths[mode];
  const prefix = path.slice(0, step).join('');
  const allowed = vocab.filter(token => words.some(word => word.startsWith(prefix + token)));
  const accept = words.includes(prefix);
  return <Widget locale={locale}
    hint={tr("Cambia la tokenización y avanza. Un token solo se admite si todo su texto conserva un prefijo que puede terminar.", "Change the tokenization and advance. A token is allowed only if all its text preserves a prefix that can terminate.")}
    onReset={() => { setMode('corto'); setStep(0); }}
    controls={<>
      <Segmented label={tr("Recorrido", "Path")} value={mode} onChange={v => { setMode(v); setStep(0); }} options={[
        { value: 'corto', label: tr("Tokens separados", "Separate tokens") }, { value: 'unido', label: tr("Token compuesto", "Compound token") },
      ]} />
      <Slider label={tr("Tokens emitidos", "Tokens emitted")} min={0} max={path.length} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<><Readout label={tr("Estado", "State")} value={accept ? tr("Aceptación", "Accepting") : tr("Prefijo", "Prefix")} /><Readout label={tr("Tokens válidos", "Valid tokens")} value={String(allowed.length)} /></>}
  >
    <div style={{ padding: '1rem', minWidth: 0 }}>
      <p>{tr("Prefijo: ", "Prefix: ")}<code>{prefix || '∅'}</code></p>
      <p>{tr("Máscara sobre el vocabulario:", "Mask over vocabulary:")}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
        {vocab.map(token => <span key={token} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-xs)', padding: '0.3rem 0.5rem', background: allowed.includes(token) ? 'var(--accent-soft)' : 'var(--surface-2)', color: 'var(--ink)' }}><code>{token}</code> {allowed.includes(token) ? '✓' : '×'}</span>)}
      </div>
      <p style={{ color: 'var(--ink-2)' }}>{accept ? tr("Puede terminar con EOS; no se añade texto.", "Can terminate with EOS; no text is added.") : tr("EOS está prohibido hasta alcanzar un estado de aceptación.", "EOS is forbidden until an accepting state is reached.")}</p>
    </div>
  </Widget>;
}
