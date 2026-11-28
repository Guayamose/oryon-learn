import { useEffect, useRef, useState } from 'react';
import { Widget, Select, Readout, Plot, Segment, PointMark, Legend, num, pct } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Variant = 'base' | 'sft' | 'dpo' | 'grpo';
type Estimate = { media: number; ic95: [number, number] };
type Task = { n: number; variantes: Record<Variant, Estimate>; diferencias: Record<string, Estimate> };
type JudgeResult = { raw: number | null; raw_ci95: [number, number] | null; resolved: number; unresolved: number; total: number;
  controlled: { value: number; ci95: [number, number] | null; n_binary: number; extrapolated_to_zero: boolean } | null;
  verified_comparable: number; verified_agreement: number | null };
type Report = { tareas: Record<string, Task>; juez: { model: string; revision: string; resultados: Record<string, JudgeResult> } };
const variants: Variant[] = ['base', 'sft', 'dpo', 'grpo'];

/** Compara el informe documentado o uno generado por el lector. */
export default function ScorecardExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const promptMessage = english
    ? 'Load the evaluation JSON report to compare variants.'
    : 'Carga el informe JSON de la evaluación para comparar las variantes.';
  const defaultMessage = english
    ? 'Documented run report; compare provenance and the size of each task as well.'
    : 'Informe de la ejecución documentada; compara también la procedencia y el tamaño de cada tarea.';
  const [report, setReport] = useState<Report | null>(null);
  const [defaultReport, setDefaultReport] = useState<Report | null>(null);
  const manualLoad = useRef(false);
  const [a, setA] = useState<Variant>('sft');
  const [b, setB] = useState<Variant>('dpo');
  const [task, setTask] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const row = report?.tareas[task];
  const va = row?.variantes[a], vb = row?.variantes[b];
  const direct = row?.diferencias[`${b}-${a}`];
  const reverse = row?.diferencias[`${a}-${b}`];
  const diff = a === b ? {media: 0, ic95: [0, 0] as [number, number]} : direct ?? (reverse && {
    media: -reverse.media, ic95: [-reverse.ic95[1], -reverse.ic95[0]] as [number, number],
  });
  const judgeDirect = report?.juez.resultados[`${b}-${a}`];
  const judgeReverse = report?.juez.resultados[`${a}-${b}`];
  const judge = judgeDirect ?? judgeReverse;
  const orient = (value: number) => judgeDirect ? value : 1 - value;
  const interval = (ci: [number, number]) => judgeDirect ? ci : [1 - ci[1], 1 - ci[0]] as [number, number];

  async function loadFile(file?: File, useAsDefault = false) {
    if (!file) return;
    try {
      const next = JSON.parse(await file.text()) as Report;
      const entries = Object.entries(next.tareas ?? {});
      if (!entries.length) throw new Error(english ? 'The file contains no tasks.' : 'El archivo no contiene tareas.');
      if (!next.juez?.resultados || typeof next.juez.model !== 'string' || typeof next.juez.revision !== 'string')
        throw new Error(english ? 'Judge provenance or results are missing.' : 'Faltan la procedencia o los resultados del juez.');
      const probability = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1;
      const validCI = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every(probability) && x[0] <= x[1];
      for (const [left, right] of [['base','sft'], ['base','dpo'], ['base','grpo'], ['sft','dpo'], ['sft','grpo'], ['dpo','grpo']]) {
        const j = next.juez.resultados[`${right}-${left}`];
        if (!j || !Number.isInteger(j.resolved) || !Number.isInteger(j.unresolved) || !Number.isInteger(j.total) ||
            j.resolved < 0 || j.unresolved < 0 || j.total !== j.resolved + j.unresolved ||
            (j.raw !== null && !probability(j.raw)) || (j.raw_ci95 !== null && !validCI(j.raw_ci95)) ||
            (j.verified_agreement !== null && !probability(j.verified_agreement)) ||
            !Number.isInteger(j.verified_comparable) || j.verified_comparable < 0 || j.verified_comparable > j.resolved ||
            (j.controlled !== null && (!probability(j.controlled.value) ||
              (j.controlled.ci95 !== null && !validCI(j.controlled.ci95)) ||
              !Number.isInteger(j.controlled.n_binary) || j.controlled.n_binary < 0 || j.controlled.n_binary > j.resolved ||
              typeof j.controlled.extrapolated_to_zero !== 'boolean')))
          throw new Error(english ? 'A judge estimate is invalid.' : 'Una estimación del juez no es válida.');
      }
      for (const [, r] of entries) {
        if (!Number.isInteger(r.n) || r.n <= 0 || !r.variantes || !r.diferencias) throw new Error(english ? 'Task information is missing.' : 'Falta información de una tarea.');
        for (const v of variants) {
          const q = r.variantes[v];
          if (!q || !Number.isFinite(q.media) || !Array.isArray(q.ic95) || q.ic95.length !== 2 ||
              q.ic95.some(x => !Number.isFinite(x) || x < 0 || x > 1) || q.media < 0 || q.media > 1 || q.ic95[0] > q.ic95[1])
            throw new Error(english ? 'A score or interval is invalid.' : 'Una puntuación o intervalo no es válido.');
        }
        for (const [left, right] of [['base','sft'], ['base','dpo'], ['base','grpo'], ['sft','dpo'], ['sft','grpo'], ['dpo','grpo']]) {
          const d = r.diferencias[`${right}-${left}`];
          if (!d || !Number.isFinite(d.media) || !Array.isArray(d.ic95) || d.ic95.length !== 2 ||
              d.ic95.some(x => !Number.isFinite(x)) || d.ic95[0] > d.ic95[1]) throw new Error(english ? 'A paired difference is missing.' : 'Falta una diferencia pareada.');
        }
      }
      if (useAsDefault) {
        setDefaultReport(next);
        if (manualLoad.current) return;
      }
      setReport(next);
      setTask(entries[0][0]); setMessage(useAsDefault ? defaultMessage : (english ? 'Percentile intervals loaded from the report; compare provenance and task sizes as well.' : 'Intervalos percentiles cargados del informe; compara también la procedencia y el tamaño de cada tarea.'));
    } catch (error) {
      setReport(null); setTask(''); setMessage(error instanceof Error ? error.message : (english ? 'Could not read the report.' : 'No se pudo leer el informe.'));
    }
  }

  useEffect(() => {
    let active = true;
    fetch('/data/p08/l08/informe-real.json').then(response => {
      if (!response.ok) throw new Error('Informe no disponible');
      return response.blob();
    }).then(blob => { if (active) void loadFile(new File([blob], 'informe-real.json'), true); }).catch(() => {});
    return () => { active = false; };
  }, []);

  return <Widget locale={locale} layout="bottom" hint={english ? 'Load a report and choose a task and variants. The report calculates paired differences rather than subtracting interval endpoints.' : 'Carga el informe, elige tarea y variantes. La diferencia se calcula de forma pareada en el informe, no restando los extremos de dos intervalos.'}
    onReset={() => { setReport(defaultReport); setTask(defaultReport ? Object.keys(defaultReport.tareas)[0] : ''); setA('sft'); setB('dpo'); setMessage(defaultReport ? defaultMessage : null); setVersion(v => v + 1); }}
    controls={<>
      <label>{english ? 'JSON report' : 'Informe JSON'} <input key={version} type="file" accept="application/json,.json" onChange={e => { manualLoad.current = true; void loadFile(e.currentTarget.files?.[0]); }} /></label>
      {report && <><Select label={english ? 'Task' : 'Tarea'} value={task} onChange={setTask} options={Object.keys(report.tareas).map(k => ({value: k, label: k}))} />
        <Select label={english ? 'Variant A' : 'Variante A'} value={a} onChange={setA} options={variants.map(v => ({value: v, label: v}))} />
        <Select label={english ? 'Variant B' : 'Variante B'} value={b} onChange={setB} options={variants.map(v => ({value: v, label: v}))} /></>}
    </>}
    readouts={row && va && vb && diff ? <>
      <Readout label={`A: ${a}`} value={`${pct(va.media)} [${pct(va.ic95[0])}, ${pct(va.ic95[1])}]`} />
      <Readout label={`B: ${b}`} value={`${pct(vb.media)} [${pct(vb.ic95[0])}, ${pct(vb.ic95[1])}]`} />
      <Readout label={english ? 'B minus A (pp)' : 'B menos A (pp)'} value={`${num(100 * diff.media, 2)} [${num(100 * diff.ic95[0], 2)}, ${num(100 * diff.ic95[1], 2)}]`} />
      <Readout label={english ? 'Difference interval excludes zero' : 'Intervalo de la diferencia excluye cero'} value={a === b ? (english ? 'Same variant' : 'Misma variante') : (diff.ic95[0] > 0 || diff.ic95[1] < 0 ? (english ? 'Yes, without multiple adjustment' : 'Sí, sin ajuste múltiple') : 'No')} />
      <Readout label={english ? 'Questions' : 'Preguntas'} value={String(row.n)} />
    </> : undefined}>
    <p style={{margin: '0 0 0.8rem', color: 'var(--ink-2)'}}>{message ?? promptMessage}</p>
    {va && vb && <>
      <Legend items={[{label: `A (1): ${a}`, color: 'var(--viz-1)', kind: 'dot'}, {label: `B (2): ${b}`, color: 'var(--viz-5)', kind: 'dot'}]} />
      <Plot x={[0, 3]} y={[0, 1]} equal={false} height={220} yLabel={english ? 'Score' : 'Puntuación'} ariaLabel={english ? 'Scores and intervals for two variants' : 'Puntuaciones e intervalos de dos variantes'}
        grid="major" xStep={1} yStep={0.2} margin={{bottom: 30, left: 30, right: 12}}>
        <Segment from={[1, va.ic95[0]]} to={[1, va.ic95[1]]} color="var(--viz-1)" width={2} />
        <PointMark at={[1, va.media]} color="var(--viz-1)" r={5} />
        <Segment from={[2, vb.ic95[0]]} to={[2, vb.ic95[1]]} color="var(--viz-5)" width={2} />
        <PointMark at={[2, vb.media]} color="var(--viz-5)" r={5} />
      </Plot>
    </>}
    {judge && a !== b && <div>
      {english ? <>
        <p>Local judge ({report?.juez.model}, revision {report?.juez.revision}): proportion favoring B over A on the CWE test. Identical answers count as ties; pairs without a consistent decision in both orders are excluded.</p>
        <p>Resolved: {judge.resolved} of {judge.total}; unresolved: {judge.unresolved}. {judge.raw === null || !judge.raw_ci95 ? 'Raw estimate unavailable.' : `Raw preference: ${pct(orient(judge.raw))} [${pct(interval(judge.raw_ci95)[0])}, ${pct(interval(judge.raw_ci95)[1])}].`}</p>
        <p>{judge.controlled ? `Logistic estimate at zero length difference: ${pct(orient(judge.controlled.value))}${judge.controlled.ci95 ? ` [${pct(interval(judge.controlled.ci95)[0])}, ${pct(interval(judge.controlled.ci95)[1])}]` : ' (interval unavailable)'}, ${judge.controlled.n_binary} binary pairs${judge.controlled.extrapolated_to_zero ? '; extrapolates outside the observed range' : ''}.` : 'Length-adjusted estimate unavailable.'}</p>
        <p>Agreement with the verifier on comparable pairs: {judge.verified_agreement === null ? 'unavailable' : pct(judge.verified_agreement)} (n={judge.verified_comparable}). The judge does not replace human labels.</p>
      </> : <>
        <p>Juez local ({report?.juez.model}, revisión {report?.juez.revision}): proporción a favor de B sobre A en el examen CWE. Las respuestas idénticas cuentan como empate; se excluyen los pares sin decisión consistente entre ambos órdenes.</p>
        <p>Resueltos: {judge.resolved} de {judge.total}; sin resolver: {judge.unresolved}. {judge.raw === null || !judge.raw_ci95 ? 'Sin estimación bruta.' : `Preferencia bruta: ${pct(orient(judge.raw))} [${pct(interval(judge.raw_ci95)[0])}, ${pct(interval(judge.raw_ci95)[1])}].`}</p>
        <p>{judge.controlled ? `Estimación logística para diferencia de longitud cero: ${pct(orient(judge.controlled.value))}${judge.controlled.ci95 ? ` [${pct(interval(judge.controlled.ci95)[0])}, ${pct(interval(judge.controlled.ci95)[1])}]` : ' (intervalo no disponible)'}, ${judge.controlled.n_binary} pares binarios${judge.controlled.extrapolated_to_zero ? '; extrapola fuera del rango observado' : ''}.` : 'Estimación ajustada por longitud no disponible.'}</p>
        <p>Acuerdo con el verificador en pares comparables: {judge.verified_agreement === null ? 'no disponible' : pct(judge.verified_agreement)} (n={judge.verified_comparable}). El juez no sustituye etiquetas humanas.</p>
      </>}
    </div>}
  </Widget>;
}
