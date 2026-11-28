import { useState } from 'react';
import { Widget, Select, Readout, LineChart, num } from '@/widgets/kit';
import measured from './beta-0.05.json';
import measuredSecond from './beta-0.1.json';
import measuredThird from './beta-0.5.json';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Row = { step: number; chosen: number; rejected: number; margin: number };
type Run = { beta: number; history_scope: string; history: Row[] };

/** Muestra una ejecución medida y permite cargar otras para comparar. */
export default function DpoRunExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const initialMessage = english
    ? 'Own runs: one epoch with beta 0.05, 0.1, and 0.5. Load other results to compare.'
    : 'Ejecuciones propias: una época con beta 0.05, 0.1 y 0.5. Carga otros resultados para comparar.';
  const [runs, setRuns] = useState<Run[]>([measured, measuredSecond, measuredThird]);
  const [selected, setSelected] = useState(String(measured.beta));
  const [message, setMessage] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const active = runs.find(r => String(r.beta) === selected);

  function points(run: Run, field: 'chosen' | 'rejected' | 'margin'): [number, number][] {
    const byStep = new Map<number, number[]>();
    for (const row of run.history) byStep.set(row.step, [...(byStep.get(row.step) ?? []), row[field]]);
    return [...byStep].sort((a, b) => a[0] - b[0]).map(([step, values]) => [step, values.reduce((a, b) => a + b, 0) / values.length]);
  }

  async function loadFiles(files: FileList | null) {
    if (!files?.length) return;
    try {
      const parsed = await Promise.all(Array.from(files, async file => JSON.parse(await file.text()) as Run));
      if (parsed.length > 8) throw new Error(english ? 'Load at most eight runs so the curves remain distinguishable.' : 'Para distinguir las curvas, carga como máximo ocho ejecuciones.');
      for (const run of parsed) {
        if (!Number.isFinite(run.beta) || run.history_scope !== 'pares de validación fijos, excluidos del ajuste' ||
            !Array.isArray(run.history) || !run.history.length ||
            run.history.some(row => !Number.isFinite(row.step) || !Number.isFinite(row.chosen) ||
              !Number.isFinite(row.rejected) || !Number.isFinite(row.margin))) throw new Error(english ? 'Invalid history format' : 'Formato de historial inválido');
      }
      if (new Set(parsed.map(r => r.beta)).size !== parsed.length) throw new Error(english ? 'Duplicate beta values' : 'Hay valores beta repetidos');
      const defaults = [measured, measuredSecond, measuredThird].filter(run => !parsed.some(item => item.beta === run.beta));
      const combined = [...defaults.slice(0, 8 - parsed.length), ...parsed];
      setRuns(combined); setSelected(String(parsed[0].beta));
      setMessage(english ? 'Each point averages the fixed validation pairs of its run.' : 'Cada punto promedia los pares de validación fijos de su ejecución.');
    } catch (error) {
      setRuns([]); setSelected(''); setMessage(error instanceof Error ? error.message : (english ? 'Could not read the files.' : 'No se pudieron leer los archivos.'));
    }
  }

  const last = active?.history[active.history.length - 1];
  return <Widget locale={locale} layout="bottom" hint={english ? 'Load a lab result and change beta. Compare log-probabilities with the margin, then consult the external evaluation.' : 'Carga el resultado del laboratorio y cambia beta. Compara las log-probabilidades con el margen; después consulta la evaluación externa.'}
    onReset={() => { setRuns([measured, measuredSecond, measuredThird]); setSelected(String(measured.beta)); setMessage(null); setVersion(v => v + 1); }}
    controls={<>
      <label>{english ? 'Sweep JSON files' : 'Archivos JSON del barrido'} <input key={version} type="file" accept="application/json,.json" multiple onChange={e => void loadFiles(e.currentTarget.files)} /></label>
      {runs.length > 0 && <Select label="Beta" value={selected} onChange={setSelected} options={runs.map(r => ({value: String(r.beta), label: String(r.beta)}))} />}
    </>}
    readouts={last ? <><Readout label={english ? 'Last mean margin' : 'Último margen medio'} value={num(last.margin, 3)} />
      <Readout label={english ? 'Last mean chosen log-probability' : 'Última log-probabilidad elegida media'} value={num(last.chosen, 3)} />
      <Readout label={english ? 'Last mean rejected log-probability' : 'Última log-probabilidad rechazada media'} value={num(last.rejected, 3)} /></> : undefined}>
    <p style={{margin: '0 0 0.8rem', color: 'var(--ink-2)'}}>{message ?? initialMessage}</p>
    {active && <LineChart height={230} x={{label: english ? 'Step' : 'Paso'}} y={{label: english ? 'Log-probability per answer' : 'Log-probabilidad por respuesta'}} series={[
      {name: english ? 'Chosen' : 'Elegida', color: 'var(--viz-1)', points: points(active, 'chosen')},
      {name: english ? 'Rejected' : 'Rechazada', color: 'var(--viz-5)', points: points(active, 'rejected')},
    ]} />}
    {runs.length > 0 && <LineChart height={230} x={{label: english ? 'Step' : 'Paso'}} y={{label: english ? 'Implicit margin' : 'Margen implícito'}} series={runs.map((r, i) => ({
      name: `β = ${r.beta}`, color: `var(--viz-${i + 1})`, points: points(r, 'margin'),
    }))} />}
  </Widget>;
}
