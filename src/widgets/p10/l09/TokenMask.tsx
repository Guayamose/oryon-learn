import { useState } from 'react';
import { Readout, Segmented, Slider, Widget } from '@/widgets/kit';

const words = ['{"ok":true}', '{"ok":false}'];
const vocab = ['{', '"ok"', ':', 'true', 'false', '}', '{"ok":', 'true}', 'x'];
const paths: Record<string, string[]> = {
  corto: ['{', '"ok"', ':', 'true', '}'],
  unido: ['{"ok":', 'false', '}'],
};

/** La transición consume todos los caracteres del token, no solo el primero. */
export default function TokenMask() {
  const [mode, setMode] = useState('corto');
  const [step, setStep] = useState(0);
  const path = paths[mode];
  const prefix = path.slice(0, step).join('');
  const allowed = vocab.filter(token => words.some(word => word.startsWith(prefix + token)));
  const accept = words.includes(prefix);
  return <Widget
    hint="Cambia la tokenización y avanza. Un token solo se admite si todo su texto conserva un prefijo que puede terminar."
    onReset={() => { setMode('corto'); setStep(0); }}
    controls={<>
      <Segmented label="Recorrido" value={mode} onChange={v => { setMode(v); setStep(0); }} options={[
        { value: 'corto', label: 'Tokens separados' }, { value: 'unido', label: 'Token compuesto' },
      ]} />
      <Slider label="Tokens emitidos" min={0} max={path.length} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<><Readout label="Estado" value={accept ? 'Aceptación' : 'Prefijo'} /><Readout label="Tokens válidos" value={String(allowed.length)} /></>}
  >
    <div style={{ padding: '1rem', minWidth: 0 }}>
      <p>Prefijo: <code>{prefix || '∅'}</code></p>
      <p>Máscara sobre el vocabulario:</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
        {vocab.map(token => <span key={token} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-xs)', padding: '0.3rem 0.5rem', background: allowed.includes(token) ? 'var(--accent-soft)' : 'var(--surface-2)', color: 'var(--ink)' }}><code>{token}</code> {allowed.includes(token) ? '✓' : '×'}</span>)}
      </div>
      <p style={{ color: 'var(--ink-2)' }}>{accept ? 'Puede terminar con EOS; no se añade texto.' : 'EOS está prohibido hasta alcanzar un estado de aceptación.'}</p>
    </div>
  </Widget>;
}
