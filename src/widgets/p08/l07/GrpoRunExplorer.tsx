import { useState } from 'react';
import { Widget, Select, Slider, Readout, LineChart, num, pct } from '@/widgets/kit';
import recorded from './registro-g4.json';
import diagnostics from './diagnosticos.json';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Row = { step: number; reward: number; kl_est: number; entropy: number; length: number; zero_variance: boolean; truncated_fraction: number; sample: string };
type Run = { manifest: { group: number; beta: number }; history: Row[] };
type Metric = 'reward' | 'kl_est' | 'entropy' | 'length' | 'zero_variance' | 'truncated_fraction';

/** Incluye la ejecución medida y permite comparar historiales aportados por el lector. */
export default function GrpoRunExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const diagnosticMessage = english
    ? 'Actual diagnostic: eight training problems per variant. G=8 generates 64 answers and G=4 generates 32; the displayed reward scale reaches 0.1, though its possible maximum is 1.1.'
    : 'Diagnóstico real: ocho problemas de entrenamiento por variante. G=8 genera 64 respuestas y G=4 genera 32; la escala de recompensa mostrada llega a 0,1, aunque su máximo posible es 1,1.';
  const metrics: { value: Metric; label: string }[] = [
    { value: 'reward', label: english ? 'Reward' : 'Recompensa' },
    { value: 'kl_est', label: english ? 'KL estimator' : 'Estimador KL' },
    { value: 'entropy', label: english ? 'Entropy' : 'Entropía' },
    { value: 'length', label: english ? 'Length' : 'Longitud' },
    { value: 'zero_variance', label: english ? 'Groups without variance' : 'Grupos sin varianza' },
    { value: 'truncated_fraction', label: english ? 'Truncated answers' : 'Respuestas truncadas' },
  ];
  const [runs, setRuns] = useState<Run[]>(diagnostics);
  const [mode, setMode] = useState<'diagnostico' | 'epoca' | 'archivos'>('diagnostico');
  const [metric, setMetric] = useState<Metric>('reward');
  const [selected, setSelected] = useState('0');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const active = runs[Number(selected)];
  function points(run: Run): [number, number][] {
    const window = run.history.length <= 50 ? 1 : 50;
    return Array.from({ length: Math.ceil(run.history.length / window) }, (_, i) => {
      const rows = run.history.slice(i * window, (i + 1) * window);
      const values = rows.map(row => metric === 'zero_variance' ? Number(row.zero_variance) : row[metric]);
      return [rows[rows.length - 1].step, values.reduce((a, b) => a + b, 0) / values.length];
    });
  }
  async function load(files: FileList | null) {
    if (!files?.length) return;
    try {
      const parsed = await Promise.all(Array.from(files, async file => JSON.parse(await file.text()) as Run));
      if (parsed.length > 8) throw new Error(english ? 'Load at most eight histories so their curves remain distinguishable.' : 'Carga hasta ocho historiales para distinguir sus curvas.');
      for (const run of parsed) {
        if (!Number.isInteger(run.manifest?.group) || run.manifest.group < 2 || !Number.isFinite(run.manifest.beta) ||
            !Array.isArray(run.history) || !run.history.length || run.history.some(r => !Number.isFinite(r.step) ||
              !Number.isFinite(r.reward) || !Number.isFinite(r.kl_est) || !Number.isFinite(r.entropy) ||
              !Number.isFinite(r.length) || typeof r.zero_variance !== 'boolean' || !Number.isFinite(r.truncated_fraction) ||
              r.truncated_fraction < 0 || r.truncated_fraction > 1 || typeof r.sample !== 'string'))
          throw new Error(english ? 'Invalid history or manifest.' : 'Historial o manifiesto inválido.');
      }
      setRuns(parsed); setMode('archivos'); setSelected('0'); setSampleIndex(0); setMessage(english ? 'Each point averages up to 50 consecutive groups; curves are not averages across seeds.' : 'Cada punto promedia hasta 50 grupos consecutivos; las curvas no son medias de varias semillas.');
    } catch (error) {
      setRuns([]); setMessage(error instanceof Error ? error.message : (english ? 'Could not read the histories.' : 'No se pudieron leer los historiales.'));
    }
  }
  const last = active?.history[active.history.length - 1];
  const sample = active?.history[Math.min(sampleIndex, active.history.length - 1)];
  const degenerate = active ? active.history.filter(r => r.zero_variance).length / active.history.length : 0;
  return <Widget locale={locale} layout="bottom" hint={english ? 'Load runs, change the metric, and select a run to read a sample. KL is an estimator under the sampling distribution.' : 'Carga las ejecuciones, cambia la métrica y selecciona una para leer una muestra. La KL es un estimador bajo la distribución de muestreo.'}
    onReset={() => { setRuns(diagnostics); setMode('diagnostico'); setMetric('reward'); setSelected('0'); setSampleIndex(0); setVersion(v => v + 1); setMessage(null); }}
    controls={<>
      <label>{english ? 'JSON histories' : 'Historiales JSON'} <input key={version} type="file" accept="application/json,.json" multiple onChange={e => void load(e.currentTarget.files)} /></label>
      <Select label={english ? 'Displayed data' : 'Datos mostrados'} value={mode} onChange={v => {
        if (v === 'archivos') return;
        const next = v as 'diagnostico' | 'epoca';
        setMode(next); setRuns(next === 'diagnostico' ? diagnostics : [recorded]); setSelected('0'); setSampleIndex(0);
        setMessage(next === 'diagnostico' ? null : (english ? 'Full epoch: 7473 training groups; the test is reported separately.' : 'Época completa: 7473 grupos de entrenamiento; el examen se informa aparte.'));
      }} options={[{value:'diagnostico', label:english ? 'Group and beta diagnostic' : 'Diagnóstico de grupo y beta'}, {value:'epoca', label:english ? 'Full epoch G4' : 'Época completa G4'}, ...(mode === 'archivos' ? [{value:'archivos', label:english ? 'Loaded files' : 'Archivos cargados'}] : [])]} />
      {runs.length > 0 && <><Select label={english ? 'Metric' : 'Métrica'} value={metric} onChange={v => setMetric(v as Metric)} options={metrics} />
        <Select label={english ? 'Run sample' : 'Muestra de ejecución'} value={selected} onChange={v => { setSelected(v); setSampleIndex(0); }} options={runs.map((r, i) => ({value: String(i), label: `${english ? 'Group' : 'Grupo'} ${r.manifest.group}, β ${r.manifest.beta}`}))} />
        {active && active.history.length > 1 && <Slider label={english ? 'Recorded group' : 'Grupo registrado'} value={sampleIndex} min={0} max={active.history.length - 1} step={1} onChange={setSampleIndex} format={v => String(active.history[v].step)} />}</>}
    </>}
    readouts={last ? <><Readout label={english ? 'Recorded groups' : 'Grupos registrados'} value={String(active.history.length)} />
      <Readout label={english ? 'No variance' : 'Sin varianza'} value={pct(degenerate)} /><Readout label={english ? 'Last reward' : 'Última recompensa'} value={num(last.reward, 3)} /></> : undefined}>
    <p style={{margin: '0 0 0.8rem', color: 'var(--ink-2)'}}>{message ?? diagnosticMessage}</p>
    {runs.length > 0 && <LineChart height={230} x={{label: english ? 'Group' : 'Grupo', ticks: mode === 'diagnostico' ? 7 : undefined}} y={{label: metric === 'truncated_fraction' ? (english ? 'Truncation' : 'Truncación') : metrics.find(m => m.value === metric)?.label ?? '', ...(metric === 'reward' ? {domain: [0, mode === 'diagnostico' ? 0.1 : 1.1] as [number, number]} : ['zero_variance', 'truncated_fraction'].includes(metric) ? {domain: [0, 1] as [number, number]} : {})}}
      series={runs.map((r, i) => ({name: `G=${r.manifest.group}, β=${r.manifest.beta}`, color: `var(--viz-${i + 1})`, points: points(r)}))} />}
    {sample && <><p>{english ? 'Sample recorded at step' : 'Muestra registrada en el paso'} {sample.step}:</p><pre style={{whiteSpace: 'pre-wrap', overflowWrap: 'anywhere'}}>{sample.sample}</pre></>}
  </Widget>;
}
