import { useState } from 'react';
import { Widget, Segmented, Button, num } from '@/widgets/kit';
import { pythonJson } from './session';

type Row = { name: string; error: number };

/** Contrasta un componente por tensor con diferencias finitas y dos errores de backward controlados. */
export default function GradientBoard() {
  const [mode, setMode] = useState('correcto'); const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState('Ejecuta la celda de instrumentos para preparar la comprobación.');
  async function run() {
    setBusy(true); setRows(null); setStatus('Calculando diferencias finitas...');
    try {
      const data = await pythonJson<Row[]>(`gradient_board('${mode}')`);
      setRows(data); setStatus('Cada casilla usa la primera coordenada de ese tensor; no es una prueba exhaustiva.');
    } catch (e) { setStatus(`No se pudo comprobar: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  return <Widget layout="bottom" hint="Calcula diferencias finitas y activa un error de backward para localizar su huella."
    onReset={() => { setMode('correcto'); setRows(null); setStatus('Calcula la comprobación en el kernel.'); }}
    controls={<fieldset disabled={busy} style={{ gridColumn: '1 / -1', border: 0, padding: 0, margin: 0, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: '1rem' }}><Segmented label="Backward" value={mode} onChange={v => { setMode(v); setRows(null); setStatus('Pulsa Comprobar para recalcular.'); }} options={[{ value: 'correcto', label: 'Correcto' }, { value: 'atado', label: 'Falta atado' }, { value: 'escala', label: 'Falta escala' }]} /><Button onClick={run} disabled={busy}>{busy ? 'Calculando...' : 'Comprobar'}</Button></fieldset>}
  >
    <div style={{ padding: '.8rem' }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {rows && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))', gap: '.35rem' }}>
        {rows.map(row => { const level = Math.min(7, Math.max(1, Math.ceil((Math.log10(Math.max(row.error, 1e-8))+8)/8*7))); return <div key={row.name} style={{ borderLeft: `5px solid var(--seq-${level}00)`, padding: '.3rem', background: 'var(--surface-2)', minWidth: 0, overflowWrap: 'anywhere', color: 'var(--ink)' }}><span>{row.name}</span><br /><small>{num(row.error, 5)}</small></div>; })}
      </div>}
      {rows && <p style={{ color: 'var(--ink-2)' }}>Más intenso indica error relativo mayor, con denominador mínimo 10⁻⁸.</p>}
    </div>
  </Widget>;
}
