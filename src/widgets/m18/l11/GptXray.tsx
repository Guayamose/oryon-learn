import { useState } from 'react';
import { Widget, Slider, Button, num } from '@/widgets/kit';
import { pythonJson } from './session';

type Xray = { tokens: string[]; attention: number[][]; mlp_norm: number[]; embedding_norm: number[]; top: { token: string; prob: number }[] };
const visible = (s: string) => s === ' ' ? '␠' : s === '\n' ? '↵' : s;

/** Lee las activaciones del GPT real en la sesión y muestra una cabeza y una capa elegidas. */
export default function GptXray() {
  const [prompt, setPrompt] = useState('First'); const [layer, setLayer] = useState(0); const [head, setHead] = useState(0);
  const [data, setData] = useState<Xray | null>(null); const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Ejecuta la celda de instrumentos antes de inspeccionar el modelo.');
  async function inspect() {
    if (!prompt || prompt.length > 12) { setStatus('Escribe entre 1 y 12 caracteres.'); return; }
    setBusy(true); setData(null);
    try {
      const chars = JSON.stringify(Array.from(prompt).map(c => c.codePointAt(0)));
      const value = await pythonJson<Xray>(`xray(''.join(map(chr, ${chars})), ${layer}, ${head})`);
      setData(value); setStatus('Activaciones del modelo actual en la sesión. Los caracteres desconocidos se omiten.');
    } catch (e) { setStatus(`No se pudo inspeccionar: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  return <Widget layout="bottom" hint="Consulta una cabeza. Las filas son consultas y las columnas, posiciones de la fuente causal."
    onReset={() => { setPrompt('First'); setLayer(0); setHead(0); setData(null); setStatus('Consulta el modelo de la sesión.'); }}
    controls={<div style={{ display: 'grid', gap: '.6rem' }}>
      <label>Prompt <input value={prompt} maxLength={12} onChange={e => { setPrompt(e.target.value); setData(null); }} /></label>
      <Slider label="Capa (desde 0)" value={layer} min={0} max={1} step={1} onChange={v => { setLayer(v); setData(null); }} />
      <Slider label="Cabeza (desde 0)" value={head} min={0} max={3} step={1} onChange={v => { setHead(v); setData(null); }} />
      <Button onClick={inspect} disabled={busy}>{busy ? 'Consultando...' : 'Inspeccionar'}</Button>
    </div>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {data && <>
        <div style={{ display: 'grid', gridTemplateColumns: `2rem repeat(${data.tokens.length}, minmax(0, 1fr))`, gap: 2, maxWidth: '32rem' }} aria-label="Mapa de atención: cada fila suma uno">
          <span />{data.tokens.map((c, i) => <span key={`h${i}`} style={{ textAlign: 'center', color: 'var(--ink-2)' }}>{visible(c)}</span>)}
          {data.attention.map((row, i) => <div key={i} style={{ display: 'contents' }}><span style={{ color: 'var(--ink-2)' }}>{visible(data.tokens[i])}</span>{row.map((v, j) => <span key={j} title={`consulta ${i+1}, posición ${j+1}: ${num(v, 3)}`} style={{ minHeight: 21, background: v === 0 ? 'var(--surface-3)' : `var(--seq-${Math.min(7, Math.max(1, Math.ceil(v*7)))}00)`, borderRadius: 2 }} />)}</div>)}
        </div>
        <p style={{ color: 'var(--ink-2)' }}>Normas embedding + posición: {data.embedding_norm.map(v => num(v, 2)).join(' · ')}</p>
        <p style={{ color: 'var(--ink-2)' }}>Normas de contribución MLP: {data.mlp_norm.map(v => num(v, 2)).join(' · ')}</p>
        <p style={{ color: 'var(--ink)' }}>Siguientes caracteres: {data.top.map(v => `${visible(v.token)} ${num(v.prob*100, 1)}%`).join(' · ')}</p>
      </>}
    </div>
  </Widget>;
}
