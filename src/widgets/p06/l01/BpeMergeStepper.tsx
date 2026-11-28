import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Readout } from '@/widgets/kit';

type Merge = { left: number; right: number; id: number; count: number };
const CORPUS = ' la casa la casa la caja la casa';
const EXAMPLES = {
  palabra: ' la caja',
  nueva: ' la casita',
  numero: ' 123 1234',
  codigo: ' x=123; x=1',
};
type Example = keyof typeof EXAMPLES;
const utf8 = new TextEncoder();

// Esta partición es deliberadamente más simple que la expresión regular de GPT-2.
// Conserva todos los bytes y evita fusiones entre fragmentos.
function fragments(text: string, split: boolean): string[] {
  if (!split) return text ? [text] : [];
  return text.match(/ ?[\p{L}]+| ?[\p{N}]+| ?[^\s\p{L}\p{N}]+|\s+/gu) ?? [];
}

function replacePair(ids: number[], left: number, right: number, merged: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] === left && ids[i + 1] === right) {
      out.push(merged);
      i++;
    } else out.push(ids[i]);
  }
  return out;
}

function train(text: string, split: boolean) {
  const vocabulary: number[][] = Array.from({ length: 256 }, (_, i) => [i]);
  let chunks = fragments(text, split).map(s => Array.from(utf8.encode(s)));
  const states = [chunks.map(c => [...c])];
  const merges: Merge[] = [];
  for (let step = 0; step < 32; step++) {
    const counts = new Map<string, { left: number; right: number; count: number }>();
    for (const chunk of chunks) for (let i = 0; i + 1 < chunk.length; i++) {
      const left = chunk[i], right = chunk[i + 1], key = `${left},${right}`;
      const item = counts.get(key);
      if (item) item.count++;
      else counts.set(key, { left, right, count: 1 });
    }
    // Frecuencia descendente; si hay empate, menor par de IDs primero.
    const best = [...counts.values()].sort((a, b) => b.count - a.count || a.left - b.left || a.right - b.right)[0];
    if (!best) break;
    const id = vocabulary.length;
    vocabulary.push([...vocabulary[best.left], ...vocabulary[best.right]]);
    merges.push({ ...best, id });
    chunks = chunks.map(c => replacePair(c, best.left, best.right, id));
    states.push(chunks.map(c => [...c]));
  }
  return { vocabulary, merges, states };
}

function encode(text: string, split: boolean, merges: Merge[]) {
  return fragments(text, split).map(fragment => {
    let ids = Array.from(utf8.encode(fragment));
    for (const merge of merges) ids = replacePair(ids, merge.left, merge.right, merge.id);
    return ids;
  });
}

function byteLabel(bytes: number[], locale: 'es' | 'en'): string {
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(bytes));
    return decoded.replaceAll(' ', '␠').replaceAll('\n', '↵').replaceAll('\t', '⇥') || (locale === 'en' ? '(empty)' : '(vacío)');
  } catch {
    return bytes.map(b => b.toString(16).padStart(2, '0')).join(' ');
  }
}

const nTokens = (chunks: number[][]) => chunks.reduce((n, c) => n + c.length, 0);

export default function BpeMergeStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [corpus, setCorpus] = useState(CORPUS);
  const [split, setSplit] = useState<'si' | 'no'>('si');
  const [step, setStep] = useState(3);
  const [example, setExample] = useState<Example>('palabra');
  const model = useMemo(() => train(corpus, split === 'si'), [corpus, split]);
  const current = Math.min(step, model.merges.length);
  const selected = current ? model.merges[current - 1] : null;
  const trained = model.states[current];
  const encoded = encode(EXAMPLES[example], split === 'si', model.merges.slice(0, current));
  const originalLength = nTokens(model.states[0]);
  const show = (id: number) => byteLabel(model.vocabulary[id], locale);
  const chipStyle = { display: 'inline-block', border: '1px solid var(--ink-3)', borderRadius: '0.3rem', padding: '0.22rem 0.35rem', margin: '0.12rem', background: 'var(--surface)', color: 'var(--ink)', fontFamily: 'monospace', fontSize: '0.84rem', overflowWrap: 'anywhere' as const };
  const renderChunks = (chunks: number[][]) => <div style={{ lineHeight: 1.8, overflowWrap: 'anywhere' }}>
    {chunks.map((chunk, i) => <span key={i} style={{ display: 'inline-block', borderBottom: split === 'si' ? '2px solid var(--viz-3)' : undefined, marginRight: '0.35rem' }}>
      {chunk.map((id, j) => <span key={`${i}-${j}`} style={{ ...chipStyle, borderColor: id === selected?.id ? 'var(--viz-5)' : 'var(--ink-3)' }} title={`ID ${id}; ${english ? 'hex bytes' : 'bytes hexadecimales'}: ${model.vocabulary[id].map(b => b.toString(16).padStart(2, '0')).join(' ')}`}>{show(id)}</span>)}
    </span>)}
  </div>;

  return <Widget layout="bottom"
    hint={english ? 'Advance one merge at a time, change the training text, and compare a new word, numbers, or code. Underlined fragments are not merged across boundaries.' : 'Avanza una fusión cada vez, cambia el texto de entrenamiento y compara una palabra nueva, números o código. Los fragmentos subrayados no se fusionan entre sí.'}
    onReset={() => { setCorpus(CORPUS); setSplit('si'); setStep(3); setExample('palabra'); }}
    controls={<>
      <label style={{ display: 'block', color: 'var(--ink)' }}>{english ? 'Training text (up to 100 characters)' : 'Texto de entrenamiento (hasta 100 caracteres)'}
        <input aria-label={english ? 'BPE training text' : 'Texto de entrenamiento BPE'} value={corpus} maxLength={100} onChange={e => setCorpus(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '0.3rem', padding: '0.45rem', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--ink-3)', borderRadius: '0.3rem' }} />
      </label>
      <Select label={english ? 'Split into fragments' : 'Separar en fragmentos'} value={split} onChange={setSplit} options={[{ value: 'si', label: english ? 'Yes: letters, numbers, and punctuation' : 'Sí: letras, números y signos' }, { value: 'no', label: english ? 'No: a single sequence' : 'No: una sola secuencia' }]} />
      {model.merges.length > 0 && <Slider label={english ? 'Learned merges' : 'Fusiones aprendidas'} min={0} max={model.merges.length} step={1} value={current} onChange={setStep} />}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <button type="button" onClick={() => setStep(Math.max(0, current - 1))} disabled={current === 0}>← {english ? 'Previous merge' : 'Fusión anterior'}</button>
        <button type="button" onClick={() => setStep(Math.min(model.merges.length, current + 1))} disabled={current === model.merges.length}>{english ? 'Next merge' : 'Fusión siguiente'} →</button>
      </div>
      <Select label={english ? 'Test text' : 'Texto de prueba'} value={example} onChange={setExample} options={[
        { value: 'palabra', label: english ? 'Initial example' : 'Ejemplo inicial' },
        { value: 'nueva', label: english ? 'New word' : 'Palabra nueva' },
        { value: 'numero', label: english ? 'Numbers' : 'Números' },
        { value: 'codigo', label: english ? 'Code' : 'Código' },
      ]} />
    </>}
    readouts={<>
      <Readout label={english ? 'Step' : 'Paso'} value={`${current} / ${model.merges.length}`} />
      <Readout label={english ? 'Training tokens' : 'Tokens de entrenamiento'} value={english ? `${nTokens(trained)} from ${originalLength} initial bytes` : `${nTokens(trained)} de ${originalLength} bytes iniciales`} />
      <Readout label={english ? 'Vocabulary' : 'Vocabulario'} value={`${256 + current} tokens`} />
      <Readout label={english ? 'Test tokens' : 'Tokens de prueba'} value={`${nTokens(encoded)}`} />
    </>}
  >
    <div style={{ minWidth: 0, color: 'var(--ink)', lineHeight: 1.5 }}>
      <p><strong>{selected ? `${english ? 'Merge' : 'Fusión'} ${current}: ${show(selected.left)} + ${show(selected.right)} → ${show(selected.id)}` : english ? 'Step 0: each byte is a token' : 'Paso 0: cada byte es un token'}</strong></p>
      {selected && <p>{english ? `The pair appeared ${selected.count} ${selected.count === 1 ? 'time' : 'times'} before this merge. Its non-overlapping occurrences are replaced from left to right. The new token is marked in magenta.` : `El par aparecía ${selected.count} ${selected.count === 1 ? 'vez' : 'veces'} antes de esta fusión. Se reemplazan sus apariciones de izquierda a derecha sin solaparlas. El token nuevo está marcado en magenta.`}</p>}
      <p style={{ marginBottom: '0.3rem' }}><strong>{english ? 'Training' : 'Entrenamiento'}</strong></p>
      {renderChunks(trained)}
      <p style={{ marginBottom: '0.3rem' }}><strong>{english ? 'Test:' : 'Prueba:'}</strong> <code>{EXAMPLES[example]}</code></p>
      {renderChunks(encoded)}
      <p style={{ color: 'var(--ink-2)', fontSize: '0.88rem' }}>{english ? 'The model calculated here starts with 256 bytes, counts pairs within each fragment, and chooses the most frequent, breaking ties by IDs. The demonstration learns up to 32 merges. Test text applies learned merges in order. The simplified split does not reproduce the GPT-2 regular expression. ␠ represents a space; if a token is incomplete UTF-8, its bytes are shown in hexadecimal.' : 'Modelo calculado aquí: comienza con los 256 bytes, cuenta pares dentro de cada fragmento y elige el más frecuente; los empates se resuelven por IDs. La demostración aprende hasta 32 fusiones. El texto de prueba aplica las fusiones aprendidas por orden. La separación simplificada no reproduce la expresión regular de GPT-2. ␠ representa un espacio; si un token no es UTF-8 completo se muestran sus bytes en hexadecimal.'}</p>
    </div>
  </Widget>;
}
