import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Readout, Plot, Segment, PointMark, Label, Legend, pct, useNarrow } from '@/widgets/kit';
import recorded from './PositionProbeData.json';

type Position = 'principio' | 'medio' | 'final';
type ProbeRow = {
  distractors: number; position: Position; attempts: number; valid: number; invalid: number; hits: number;
  accuracy_programmed: number | null; accuracy_valid: number | null;
  wilson_95_programmed: [number, number] | null;
};
export type ProbeData = {
  metadata: { tag: { name: string; digest: string }; repeats: number; distractors: number[]; context: number;
    num_predict: number; temperature: number; ollama_version: string; truncation_policy: string };
  summary: ProbeRow[];
  cases_sha256: string;
  summary_sha256: string;
};
const POSITIONS: Position[] = ['principio', 'medio', 'final'];
/** Lugar (desde 1) de la ficha pertinente entre d + 1 fichas, como en make_prompt de la sonda. */
const slotOf = (p: Position, d: number) => (p === 'principio' ? 1 : p === 'medio' ? Math.floor(d / 2) + 1 : d + 1);

/** Muestra una sonda medida por posición; nunca completa ni simula resultados ausentes. */
export default function PositionProbe({ data = recorded as unknown as ProbeData, locale = 'es' }: { data?: ProbeData; locale?: Locale }) {
  const en = locale === 'en';
  const positionNames: Record<Position, string> = en ? { principio: 'start', medio: 'middle', final: 'end' } : { principio: 'principio', medio: 'medio', final: 'final' };
  const [chosen, setChosen] = useState<string>('');
  const narrow = useNarrow();
  if (!data || !data.summary.length || !data.metadata.distractors.length) {
    return <Widget hint={en ? "Provide the resumen.json file from your position probe." : "Pasa al widget el resumen.json de tu sonda de posición."}>
      <p style={{ color: 'var(--ink-2)', margin: 0 }}>{en ? "A curve appears when the summary contains measurements." : "Este resumen no contiene mediciones. Sin resultados no se dibuja ninguna curva."}</p>
    </Widget>;
  }
  const available = data.metadata.distractors.map(String);
  const selected = available.includes(chosen) ? chosen : available[0];
  const rows = POSITIONS.map((p) => data.summary.find((row) => row.position === p && String(row.distractors) === selected));
  const isPlottable = (row: ProbeRow | undefined): row is ProbeRow => !!row && row.attempts > 0 && row.accuracy_programmed !== null;
  return <Widget layout="bottom" onReset={() => setChosen('')}
    hint={en ? "Change the number of distractors and compare hits, intervals, and invalid responses at each position." : "Cambia el número de distractores y compara aciertos, intervalos e incidencias en cada posición."}
    controls={<Segmented label={en ? "Distractor cards" : "Fichas distractoras"} value={selected} onChange={setChosen}
      options={available.map((value) => ({ value, label: value }))} />}
    readouts={<>
      {rows.map((row, i) => <Readout key={POSITIONS[i]} label={(en ? `Hits, ${positionNames[POSITIONS[i]]}` : `Aciertos, ${POSITIONS[i]}`)}
        value={row ? `${row.hits}/${row.attempts} (${row.attempts ? pct(row.hits / row.attempts) : (en ? "no trials" : "sin ensayos")}); ${en ? 'invalid' : 'incidencias'}: ${row.invalid}` : (en ? "no data" : "sin datos")} />)}
    </>}
  >
    <Plot x={[0.45, 3.4]} y={[-0.16, 1.17]} equal={false} height={narrow ? 280 : 330} xStep={1} yStep={0.25} ticks={false}
      yLabel={en ? "Hits / scheduled requests" : "Aciertos / peticiones programadas"}
      margin={{ left: 46, bottom: 8, top: 10, right: 12 }}
      ariaLabel={(en ? `Measured position probe with ${selected} distractor cards` : `Sonda real de posición con ${selected} fichas distractoras`)}>
      {rows.slice(0, -1).map((row, i) => {
        const next = rows[i + 1];
        return isPlottable(row) && isPlottable(next) ? <Segment key={`line${i}`} from={[i + 1, row.hits / row.attempts]}
          to={[i + 2, next.hits / next.attempts]} color="var(--viz-1)" width={2} /> : null;
      })}
      {rows.map((row, i) => {
        if (!isPlottable(row)) return null;
        const interval = row.wilson_95_programmed;
        return <g key={row.position}>
          {interval && <>
            <Segment from={[i + 1, interval[0]]} to={[i + 1, interval[1]]} color="var(--viz-2)" width={2} />
            <Segment from={[i + 0.955, interval[0]]} to={[i + 1.045, interval[0]]} color="var(--viz-2)" width={2} />
            <Segment from={[i + 0.955, interval[1]]} to={[i + 1.045, interval[1]]} color="var(--viz-2)" width={2} />
          </>}
          <PointMark at={[i + 1, row.hits / row.attempts]} color="var(--viz-1)" r={6} />
        </g>;
      })}
      {[0, 0.25, 0.5, 0.75, 1].map((v) => <Label key={`y${v}`} at={[0.45, v]} offset={[-20, 0]} text={String(v)} size={11} />)}
      {POSITIONS.map((p, i) => <Label key={`x${p}`} at={[i + 1, -0.085]} text={narrow ? positionNames[p] : en ? `${positionNames[p]}: ${slotOf(p, Number(selected))} of ${Number(selected) + 1}` : `${p}: ${slotOf(p, Number(selected))}.ª de ${Number(selected) + 1}`} size={12} />)}
    </Plot>
    <Legend items={[
      { label: (en ? "Hits / scheduled" : "Aciertos / programadas"), color: 'var(--viz-1)', kind: 'dot' },
      { label: (en ? "95% Wilson binomial interval" : "Intervalo Wilson binomial del 95 %"), color: 'var(--viz-2)', kind: 'line' },
    ]} />
    <div style={{ marginTop: '0.55rem', color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
      {rows.map((row, i) => <p key={POSITIONS[i]} style={{ margin: '0.3rem 0' }}>
        <strong>{`${positionNames[POSITIONS[i]]}: `}</strong>{row ? `${row.valid} ${en ? 'valid' : 'válidas'}, ${row.invalid} ${en ? 'invalid' : 'incidencias'}; ${row.valid ? `${row.hits}/${row.valid} (${pct(row.hits / row.valid)}) ${en ? 'of valid responses' : 'entre válidas'}` : (en ? "no valid responses" : "sin respuestas válidas")}.${row.wilson_95_programmed ? ` Wilson 95%: ${pct(row.wilson_95_programmed[0])} ${en ? 'to' : 'a'} ${pct(row.wilson_95_programmed[1])}.` : ''}` : (en ? "no data." : "sin datos.")}
      </p>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0' }}>
      {en ? "The cards are synthetic and the hits come from measured responses of the local model. The main proportion counts invalid responses as misses and the readouts report them separately. Wilson intervals describe individual proportions under a binomial model. Claims about paired differences or the curve shape require separate evidence. The same cases recur at each position for a given distractor count." : "Las fichas son sintéticas, pero los aciertos son respuestas medidas del modelo local. Las incidencias cuentan como no aciertos en la proporción principal; se muestran por separado. El intervalo Wilson describe cada proporción bajo un modelo binomial, no prueba por sí mismo diferencias entre posiciones emparejadas ni garantiza una forma de curva. Los mismos casos se repiten entre posiciones para cada cantidad de distractores."}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0', overflowWrap: 'anywhere' }}>
      {en ? `Model: ${data.metadata.tag.name}; digest ${data.metadata.tag.digest}. Ollama ${data.metadata.ollama_version}, temperature ${data.metadata.temperature}, ${data.metadata.repeats} cases per condition, context requested ${data.metadata.context} tokens. Case SHA-256: ` : `Modelo: ${data.metadata.tag.name}; digest ${data.metadata.tag.digest}. Ollama ${data.metadata.ollama_version}, temperatura ${data.metadata.temperature}, ${data.metadata.repeats} casos por condición, contexto solicitado ${data.metadata.context} tokens. SHA-256 de los casos: `}<code>{data.cases_sha256}</code>{(en ? "; summary: " : "; resumen: ")}<code>{data.summary_sha256}</code>.
    </p>
  </Widget>;
}
