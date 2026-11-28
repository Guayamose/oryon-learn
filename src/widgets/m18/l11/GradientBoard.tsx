import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Button, num } from '@/widgets/kit';
import { pythonJson } from './session';

type Row = { name: string; error: number };

/** Contrasta un componente por tensor con diferencias finitas y dos errores de backward controlados. */
export default function GradientBoard({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [mode, setMode] = useState('correcto'); const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState(tr("Ejecuta la celda de instrumentos para preparar la comprobación.", "Run the instrumentation cell to prepare the check."));
  async function run() {
    setBusy(true); setRows(null); setStatus(tr("Calculando diferencias finitas...", "Computing finite differences..."));
    try {
      const data = await pythonJson<Row[]>(`gradient_board('${mode}')`, locale);
      setRows(data); setStatus(tr("Cada casilla usa la primera coordenada de ese tensor; no es una prueba exhaustiva.", "Each cell uses the first coordinate of that tensor; this is not an exhaustive test."));
    } catch (e) { setStatus(`${tr("No se pudo comprobar: ", "Could not check: ")}${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  return <Widget locale={locale} layout="bottom" hint={tr("Calcula diferencias finitas y activa un error de backward para localizar su huella.", "Compute finite differences and enable a backward error to locate its signature.")}
    onReset={() => { setMode('correcto'); setRows(null); setStatus(tr("Calcula la comprobación en el kernel.", "Run the check in the kernel.")); }}
    controls={<fieldset disabled={busy} style={{ gridColumn: '1 / -1', border: 0, padding: 0, margin: 0, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: '1rem' }}><Segmented label="Backward" value={mode} onChange={v => { setMode(v); setRows(null); setStatus(tr("Pulsa Comprobar para recalcular.", "Select Check to recalculate.")); }} options={[{ value: 'correcto', label: tr("Correcto", "Correct") }, { value: 'atado', label: tr("Falta atado", "Missing tying") }, { value: 'escala', label: tr("Falta escala", "Missing scale") }]} /><Button onClick={run} disabled={busy}>{busy ? tr("Calculando...", "Computing...") : tr("Comprobar", "Check")}</Button></fieldset>}
  >
    <div style={{ padding: '.8rem' }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {rows && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))', gap: '.35rem' }}>
        {rows.map(row => { const level = Math.min(7, Math.max(1, Math.ceil((Math.log10(Math.max(row.error, 1e-8))+8)/8*7))); return <div key={row.name} style={{ borderLeft: `5px solid var(--seq-${level}00)`, padding: '.3rem', background: 'var(--surface-2)', minWidth: 0, overflowWrap: 'anywhere', color: 'var(--ink)' }}><span>{row.name}</span><br /><small>{num(row.error, 5)}</small></div>; })}
      </div>}
      {rows && <p style={{ color: 'var(--ink-2)' }}>{tr("Más intenso indica error relativo mayor, con denominador mínimo 10⁻⁸.", "Higher intensity indicates greater relative error, with a minimum denominator of 10⁻⁸.")}</p>}
    </div>
  </Widget>;
}
