import { useRef, useState } from 'react';
import { Widget, Segmented, Button, Readout, num } from '@/widgets/kit';
import { getSession } from '@/lib/runtime/sessions';

type Bucket = { label: string; n: number; bleu: number; chrf: number };
type Result = { translation: string; unknown: number; truncated: boolean; buckets: Bucket[] };

/** Consulta los cuatro modelos y las métricas realmente calculadas en el kernel local de la lección. */
export default function LocalTranslator() {
  const [sentence, setSentence] = useState('el gato está en casa .');
  const [hidden, setHidden] = useState('128');
  const [order, setOrder] = useState('normal');
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState('Conecta el laboratorio local y ejecuta la celda de PyTorch para crear los modelos.');
  const [busy, setBusy] = useState(false);
  const requestVersion = useRef(0);
  async function run() {
    if (!sentence.trim() || sentence.length > 512) { setMessage('Escribe una frase de 1 a 512 caracteres.'); return; }
    const version = ++requestVersion.current;
    setBusy(true); setResult(null); setMessage('Consultando el modelo local...');
    try {
      const chars = JSON.stringify(Array.from(sentence).map(c => c.codePointAt(0)));
      const code = `import json as _j17\ndef _m17l17_translate():\n    phrase = ''.join(map(chr, ${chars}))\n    tokens = tokenize(phrase)\n    if not tokens: raise ValueError('La frase no contiene tokens')\n    key = (${Number(hidden)}, ${order === 'reverse' ? 'True' : 'False'})\n    model = models[key]\n    model.eval()\n    x, lengths, _ = batch([(tokens, [])], key[1])\n    outputs, finished = model.generate(x, lengths, return_finished=True)\n    value = {'translation': ' '.join(tv[k] for k in outputs[0]), 'unknown': sum(t not in si for t in tokens), 'truncated': not finished[0], 'buckets': length_results[key]}\n    print('M17L17_JSON:' + _j17.dumps(value, ensure_ascii=False))\n_m17l17_translate()`;
      let output = '', error = '';
      const outcome = await getSession('local').run({ code, onEvent: event => {
        if (event.type === 'stream' && event.name === 'stdout') output += event.text;
        if (event.type === 'error') error = `${event.ename}: ${event.evalue}`;
      } });
      if (!outcome.ok) throw new Error(error || 'No se pudo ejecutar la consulta.');
      const line = output.split('\n').find(s => s.startsWith('M17L17_JSON:'));
      if (!line) throw new Error('El kernel no devolvió el resultado esperado.');
      const data = JSON.parse(line.slice('M17L17_JSON:'.length)) as Result;
      if (version === requestVersion.current) { setResult(data); setMessage('Salida del modelo y cubetas de la última ejecución de la celda.'); }
    } catch (error) {
      if (version === requestVersion.current) setMessage(`No se pudo consultar: ${error instanceof Error ? error.message : String(error)}. Conecta el laboratorio y ejecuta la celda de PyTorch completa.`);
    } finally { setBusy(false); }
  }
  return <Widget layout="bottom" hint="Selecciona una condición y consulta el kernel. Las barras muestran BLEU por cubeta para esa ejecución."
    onReset={() => { requestVersion.current++; setSentence('el gato está en casa .'); setHidden('128'); setOrder('normal'); setResult(null); setMessage('Conecta el laboratorio local y ejecuta la celda de PyTorch para crear los modelos.'); }}
    controls={<fieldset disabled={busy} style={{ display: 'grid', gap: '0.7rem', border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <label>Frase española <input value={sentence} maxLength={512} onChange={e => { setSentence(e.target.value); setResult(null); setMessage('Vuelve a consultar el laboratorio para ver esta frase.'); }} style={{ width: '100%', minWidth: 0 }} /></label>
      <Segmented label="Dimensión del estado" value={hidden} onChange={v => { setHidden(v); setResult(null); setMessage('Vuelve a consultar el laboratorio para ver esta condición.'); }} options={[{ value: '128', label: '128' }, { value: '512', label: '512' }]} />
      <Segmented label="Fuente" value={order} onChange={v => { setOrder(v); setResult(null); setMessage('Vuelve a consultar el laboratorio para ver esta condición.'); }} options={[{ value: 'normal', label: 'Normal' }, { value: 'reverse', label: 'Invertida' }]} />
      <Button onClick={run} disabled={busy}>{busy ? 'Consultando...' : 'Traducir con laboratorio local'}</Button>
    </fieldset>}
    readouts={result && <Readout label="Tokens desconocidos" value={String(result.unknown)} />}
  >
    <div style={{ padding: '0.8rem', display: 'grid', gap: '0.6rem' }}>
      <p style={{ color: 'var(--ink-2)' }} role="status">{message}</p>
      {result && <p style={{ color: 'var(--ink)', overflowWrap: 'anywhere' }}><strong>Traducción:</strong> {result.translation || '(vacía)'}{result.truncated ? ' (límite alcanzado sin eos)' : ' (terminó con eos)'}</p>}
      {result?.buckets.map(b => <div key={b.label}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', color: 'var(--ink)' }}><span>{b.label} tokens, n={b.n}</span><span>BLEU {num(b.bleu, 2)}</span></div>
        <div style={{ background: 'var(--surface-3)', height: '12px', borderRadius: '4px' }}><div style={{ width: `${Math.max(0, Math.min(100, b.bleu))}%`, background: 'var(--viz-1)', height: '100%', borderRadius: '4px' }} /></div>
      </div>)}
      {result && <small style={{ color: 'var(--ink-2)' }}>Escala de 0 a 100. La calidad y el tamaño de cada cubeta dependen de la ejecución; cinco pasos solo comprueban el flujo.</small>}
    </div>
  </Widget>;
}
