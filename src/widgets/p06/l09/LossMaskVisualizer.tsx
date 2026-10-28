import { useState } from 'react';
import { Widget, Select, Readout } from '@/widgets/kit';

type Token = { text: string; role: 'usuario' | 'asistente'; document: number };
// Secuencia simbólica para ilustrar índices: cada bloque representa un token.
const tokens: Token[] = [
  { text: 'U₁', role: 'usuario', document: 1 },
  { text: 'hola', role: 'usuario', document: 1 },
  { text: 'A₁', role: 'asistente', document: 1 },
  { text: 'buenas', role: 'asistente', document: 1 },
  { text: 'U₂', role: 'usuario', document: 2 },
  { text: 'suma', role: 'usuario', document: 2 },
  { text: 'A₂', role: 'asistente', document: 2 },
  { text: 'dos', role: 'asistente', document: 2 },
];

export default function LossMaskVisualizer() {
  const [position, setPosition] = useState('6');
  const [isolate, setIsolate] = useState('yes');
  const q = Number(position);
  const visible = (key: number) => key <= q && (isolate === 'no' || tokens[key].document === tokens[q].document);
  const target = q + 1 < tokens.length ? tokens[q + 1] : undefined;
  const supervises = !!target && target.role === 'asistente' && target.document === tokens[q].document;
  return <Widget layout="bottom"
    hint="Elige una posición y activa o desactiva el aislamiento. La consulta mira solo al pasado permitido; el objetivo es el token siguiente."
    onReset={() => { setPosition('6'); setIsolate('yes'); }}
    controls={<>
      <Select label="Posición de consulta" value={position} onChange={setPosition} options={tokens.map((t, i) => ({ value: String(i), label: `${i}: ${t.text} (conversación ${t.document})` }))} />
      <Select label="Aislar conversaciones" value={isolate} onChange={setIsolate} options={[{ value: 'yes', label: 'Sí' }, { value: 'no', label: 'No' }]} />
    </>}
    readouts={<>
      <Readout label="Consulta" value={`${q}: ${tokens[q].text}`} />
      <Readout label="Objetivo siguiente" value={target ? `${q + 1}: ${target.text}` : 'no existe'} />
      <Readout label="Contribuye a la pérdida" value={supervises ? 'sí' : 'no'} />
      <Readout label="Claves visibles" value={String(tokens.filter((_, i) => visible(i)).length)} />
    </>}>
    <div style={{ color: 'var(--ink)', lineHeight: 1.5, minWidth: 0 }}>
      <p>Dos conversaciones simbólicas se empaquetan en una secuencia. Los marcadores A se incluyen como objetivos del asistente en este convenio; el primer token de cada conversación no se predice desde la anterior.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
        {tokens.map((t, i) => <button type="button" key={i} onClick={() => setPosition(String(i))} aria-pressed={i === q} style={{ color: 'var(--ink)', background: i === q ? 'var(--surface-2)' : 'var(--surface)', border: `2px solid ${i === q ? 'var(--viz-5)' : 'var(--ink-3)'}`, borderRadius: '0.35rem', padding: '0.4rem', cursor: 'pointer' }}>
          <strong>{i}: {t.text}</strong><br /><span style={{ fontSize: '0.78rem' }}>{t.role}, C{t.document}</span>
        </button>)}
      </div>
      <p>La consulta {q} puede atender a:</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
        {tokens.map((t, i) => <span key={i} style={{ border: '1px solid var(--ink-3)', borderRadius: '0.25rem', padding: '0.25rem 0.4rem', color: 'var(--ink)', background: visible(i) ? 'var(--viz-1)' : 'var(--surface)' }}>{i}: {t.text} {visible(i) ? 'visible' : 'bloqueado'}</span>)}
      </div>
      <p>{target ? `La etiqueta en la posición ${q} corresponde al token ${q + 1}: ${supervises ? 'está supervisado' : 'se ignora con -100'}.` : 'La última posición no tiene un objetivo siguiente en esta secuencia.'} La máscara de atención y la máscara de pérdida responden a preguntas distintas.</p>
    </div>
  </Widget>;
}
