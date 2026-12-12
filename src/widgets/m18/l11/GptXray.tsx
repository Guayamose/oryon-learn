import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Button, num } from '@/widgets/kit';
import { pythonJson } from './session';

type Xray = { tokens: string[]; attention: number[][]; mlp_norm: number[]; embedding_norm: number[]; top: { token: string; prob: number }[] };
const visible = (s: string) => s === ' ' ? '␠' : s === '\n' ? '↵' : s;

/** Lee las activaciones del GPT real en la sesión y muestra una cabeza y una capa elegidas. */
export default function GptXray({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [prompt, setPrompt] = useState('First'); const [layer, setLayer] = useState(0); const [head, setHead] = useState(0);
  const [data, setData] = useState<Xray | null>(null); const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(tr("Ejecuta la celda de instrumentos antes de inspeccionar el modelo.", "Run the instrumentation cell before inspecting the model."));
  async function inspect() {
    if (!prompt || prompt.length > 12) { setStatus(tr("Escribe entre 1 y 12 caracteres.", "Enter between 1 and 12 characters.")); return; }
    setBusy(true); setData(null);
    try {
      const chars = JSON.stringify(Array.from(prompt).map(c => c.codePointAt(0)));
      const value = await pythonJson<Xray>(`xray(''.join(map(chr, ${chars})), ${layer}, ${head})`, locale);
      setData(value); setStatus(tr("Activaciones del modelo actual en la sesión. Los caracteres desconocidos se omiten.", "Activations from the current model in the session. Unknown characters are omitted."));
    } catch (e) { setStatus(`${tr("No se pudo inspeccionar: ", "Could not inspect: ")}${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  return <Widget locale={locale} layout="bottom" hint={tr("Consulta una cabeza. Las filas son consultas y las columnas, posiciones de la fuente causal.", "Inspect a head. Rows are queries and columns are positions in the causal source.")}
    onReset={() => { setPrompt('First'); setLayer(0); setHead(0); setData(null); setStatus(tr("Consulta el modelo de la sesión.", "Inspect the session model.")); }}
    controls={<div style={{ display: 'grid', gap: '.6rem' }}>
      <label>Prompt <input value={prompt} maxLength={12} onChange={e => { setPrompt(e.target.value); setData(null); }} /></label>
      <Slider label={tr("Capa (desde 0)", "Layer (starting at 0)")} value={layer} min={0} max={1} step={1} onChange={v => { setLayer(v); setData(null); }} />
      <Slider label={tr("Cabeza (desde 0)", "Head (starting at 0)")} value={head} min={0} max={3} step={1} onChange={v => { setHead(v); setData(null); }} />
      <Button onClick={inspect} disabled={busy}>{busy ? tr("Consultando...", "Loading...") : tr("Inspeccionar", "Inspect")}</Button>
    </div>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {data && <>
        <div style={{ display: 'grid', gridTemplateColumns: `2rem repeat(${data.tokens.length}, minmax(0, 1fr))`, gap: 2, maxWidth: '32rem' }} aria-label={tr("Mapa de atención: cada fila suma uno", "Attention map: each row sums to one")}>
          <span />{data.tokens.map((c, i) => <span key={`h${i}`} style={{ textAlign: 'center', color: 'var(--ink-2)' }}>{visible(c)}</span>)}
          {data.attention.map((row, i) => <div key={i} style={{ display: 'contents' }}><span style={{ color: 'var(--ink-2)' }}>{visible(data.tokens[i])}</span>{row.map((v, j) => <span key={j} title={`${tr("consulta ", "query ")}${i+1}${tr(", posición ", ", position ")}${j+1}: ${num(v, 3)}`} style={{ minHeight: 21, background: v === 0 ? 'var(--surface-3)' : `var(--seq-${Math.min(7, Math.max(1, Math.ceil(v*7)))}00)`, borderRadius: 2 }} />)}</div>)}
        </div>
        <p style={{ color: 'var(--ink-2)' }}>{tr("Para ver todas las columnas, desplaza la tabla horizontalmente; con el foco en ella usa las flechas.", "To see every column, scroll the table horizontally; with focus on it, use the arrow keys.")}</p>
        <div tabIndex={0} role="region" aria-label={tr("Tabla de atención desplazable", "Scrollable attention table")} style={{ overflowX: 'auto', marginTop: '.8rem' }}>
          <table style={{ display: 'table', width: 'max-content', maxWidth: 'none', whiteSpace: 'nowrap', borderCollapse: 'separate', borderSpacing: 0, fontVariantNumeric: 'tabular-nums' }}>
            <caption>{tr("Atención: filas de consulta, columnas de clave", "Attention: query rows, key columns")}</caption>
            <thead><tr><th scope="col" style={{ position: 'sticky', left: 0, zIndex: 1, background: 'var(--surface)' }}>{tr("Consulta / clave", "Query / key")}</th>{data.tokens.map((token, i) => <th scope="col" key={i} style={{ padding: '.3rem' }}>{i + 1}: {visible(token)}</th>)}</tr></thead>
            <tbody>{data.attention.map((row, i) => <tr key={i}><th scope="row" style={{ position: 'sticky', left: 0, background: 'var(--surface)', padding: '.3rem' }}>{i + 1}: {visible(data.tokens[i])}</th>{row.map((value, j) => <td key={j} style={{ padding: '.3rem', textAlign: 'right' }}>{num(value, 3)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p style={{ color: 'var(--ink-2)' }}>{tr("Normas embedding + posición: ", "Embedding + position norms: ")}{data.embedding_norm.map(v => num(v, 2)).join(' · ')}</p>
        <p style={{ color: 'var(--ink-2)' }}>{tr("Normas de contribución MLP: ", "MLP contribution norms: ")}{data.mlp_norm.map(v => num(v, 2)).join(' · ')}</p>
        <p style={{ color: 'var(--ink)' }}>{tr("Siguientes caracteres: ", "Next characters: ")}{data.top.map(v => `${visible(v.token)} ${num(v.prob*100, 1)}%`).join(' · ')}</p>
      </>}
    </div>
  </Widget>;
}
