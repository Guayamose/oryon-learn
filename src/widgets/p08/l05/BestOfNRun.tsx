import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num, pct } from '@/widgets/kit';
import recorded from './results.json';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Point = { n: number; reward: number; domain: number; lo: number; hi: number; kl_bound: number };
type Run = { best_of_n: Point[]; development_prompts: number; scope: string };

/** Curvas medidas en desarrollo; el lector puede cargar su propia ejecución. */
export default function BestOfNRun({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const initialMessage = english
    ? 'Own run: 117 development advisories; one reward-model epoch.'
    : 'Ejecución propia: 117 avisos de desarrollo; una época de modelo de recompensa.';
  const [run, setRun] = useState<Run | null>(recorded);
  const [choice, setChoice] = useState(1);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const row = run?.best_of_n[choice - 1];
  async function load(file?: File) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as Run;
      if (!Number.isInteger(data.development_prompts) || data.development_prompts < 1 || typeof data.scope !== 'string' ||
          !Array.isArray(data.best_of_n) || data.best_of_n.length !== 16 || data.best_of_n.some((p, i) =>
            p.n !== i + 1 || !Number.isFinite(p.reward) || !Number.isFinite(p.domain) || !Number.isFinite(p.lo) ||
            !Number.isFinite(p.hi) || !Number.isFinite(p.kl_bound) || p.domain < 0 || p.domain > 1 || p.lo < 0 || p.hi > 1 || p.lo > p.hi))
        throw new Error(english ? 'The file does not contain the expected best-of-n curve.' : 'El archivo no contiene la curva best-of-n esperada.');
      setRun(data); setChoice(1); setMessage(english
        ? `Loaded data: ${data.scope}; ${data.development_prompts} development advisories.`
        : `Datos cargados: ${data.scope}; ${data.development_prompts} avisos de desarrollo.`);
    } catch (error) {
      setRun(null); setMessage(error instanceof Error ? error.message : (english ? 'Could not read the file.' : 'No se pudo leer el archivo.'));
    }
  }
  return <Widget locale={locale} layout="bottom" hint={english ? 'Choose n or load your result. The interval resamples components; the KL bound is not a KL measurement.' : 'Elige n o carga tu resultado. El intervalo remuestrea componentes; la cota de KL no es una medición de KL.'}
    onReset={() => { setRun(recorded); setChoice(1); setVersion(v => v + 1); setMessage(null); }}
    controls={<><label>{english ? 'JSON result' : 'Resultado JSON'} <input key={version} type="file" accept="application/json,.json" onChange={e => void load(e.currentTarget.files?.[0])} /></label>
      {run && <Slider label={english ? 'Candidates n' : 'Candidatas n'} value={choice} min={1} max={16} step={1} onChange={setChoice} />}</>}
    readouts={row ? <><Readout label={english ? 'Domain accuracy' : 'Exactitud de dominio'} value={`${pct(row.domain)} [${pct(row.lo)}, ${pct(row.hi)}]`} />
      <Readout label={english ? 'Mean reward' : 'Recompensa media'} value={num(row.reward, 3)} /><Readout label={english ? 'KL bound' : 'Cota de KL'} value={num(row.kl_bound, 3)} /></> : undefined}>
    <p style={{margin: '0 0 0.8rem', color: 'var(--ink-2)'}}>{message ?? initialMessage}</p>
    {run && <><LineChart height={220} x={{label: english ? 'Candidates n' : 'Candidatas n', domain: [1, 16]}} y={{label: english ? 'Accuracy' : 'Exactitud', domain: [0, 1]}}
      series={[{name: english ? 'Accuracy' : 'Exactitud', color: 'var(--viz-1)', points: run.best_of_n.map(p => [p.n, p.domain])}]} />
      <LineChart height={220} x={{label: english ? 'Candidates n' : 'Candidatas n', domain: [1, 16]}} y={{label: english ? 'Mean reward' : 'Recompensa media'}}
        series={[{name: english ? 'Reward' : 'Recompensa', color: 'var(--viz-5)', points: run.best_of_n.map(p => [p.n, p.reward])}]} /></>}
  </Widget>;
}
