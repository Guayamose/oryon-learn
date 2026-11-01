import { useState } from 'react';
import { Readout, Select, Widget, num, r2 } from '@/widgets/kit';
import data from './benchmark-data.json';

type Metric = 'mase' | 'mse' | 'pinball' | 'crps';
type Aggregate = 'mean' | 'rank' | 'geometric';
type Subset = 'all' | 'high' | 'medium' | 'low' | 'oil' | 'HUFL' | 'HULL' | 'MUFL' | 'MULL' | 'LUFL' | 'LULL' | 'OT';
const metricIndex: Record<Metric, number> = { mase: 0, mse: 1, pinball: 2, crps: 3 };
const groups: Record<Subset, number[]> = {
  all: [0, 1, 2, 3, 4, 5, 6], high: [0, 1], medium: [2, 3], low: [4, 5], oil: [6],
  HUFL: [0], HULL: [1], MUFL: [2], MULL: [3], LUFL: [4], LULL: [5], OT: [6],
};
const metricLabels: Record<Metric, string> = { mase: 'MASE', mse: 'MSE normalizado', pinball: 'Pinball normalizado', crps: 'CRPS discreto normalizado' };

/** Rango medio con empates; menor puntuación es mejor en cada canal. */
export function averageRanks(values: number[]) {
  return values.map((value) => 1 + values.filter((other) => other < value - 1e-12).length
    + (values.filter((other) => Math.abs(other - value) <= 1e-12).length - 1) / 2);
}

/** Razones sobre el ingenuo estacional. 0/0 y denominador cero no están definidos. */
export function geometricRelative(values: number[], baseline: number[]): number | null {
  if (baseline.some((value) => value <= 0)) return null;
  if (values.some((value) => value === 0)) return 0;
  return Math.exp(values.reduce((sum, value, i) => sum + Math.log(value / baseline[i]), 0) / values.length);
}

export default function BenchmarkLeaderboard() {
  const [metric, setMetric] = useState<Metric>('mase');
  const [aggregation, setAggregation] = useState<Aggregate>('mean');
  const [subset, setSubset] = useState<Subset>('all');
  const channels = groups[subset], selectedMetric = metricIndex[metric];
  const raw = data.models.map((model) => channels.map((channel) => model.scores[selectedMetric][channel]));
  const channelRanks = channels.map((_, i) => averageRanks(raw.map((row) => row[i])));
  const rows = data.models.map((model, i) => {
    const value = aggregation === 'rank'
      ? channelRanks.reduce((sum, rank) => sum + rank[i], 0) / channels.length
      : aggregation === 'geometric' ? geometricRelative(raw[i], raw[0])
        : raw[i].reduce((sum, score) => sum + score, 0) / channels.length;
    return { name: model.name, value };
  }).sort((a, b) => a.value === null ? 1 : b.value === null ? -1 : a.value - b.value);
  const finite = rows.filter((row) => row.value !== null).map((row) => row.value as number);
  const maximum = Math.max(0, ...finite);
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0' };
  const unit = aggregation === 'rank' ? 'Rango medio' : aggregation === 'geometric' ? 'Razón geométrica' : metricLabels[metric];
  return <Widget layout="bottom" hint="Cambia la métrica, la agregación y los canales; una clasificación distinta no demuestra superioridad universal."
    onReset={() => { setMetric('mase'); setAggregation('mean'); setSubset('all'); }}
    controls={<>
      <Select label="Métrica" value={metric} onChange={setMetric} options={[
        { value: 'mase', label: 'MASE' }, { value: 'mse', label: 'MSE normalizado' },
        { value: 'pinball', label: 'Pinball de tres cuantiles' }, { value: 'crps', label: 'CRPS de tres puntos' },
      ]} />
      <Select label="Agregación entre canales" value={aggregation} onChange={setAggregation} options={[
        { value: 'mean', label: 'Media aritmética' }, { value: 'rank', label: 'Rango medio' },
        { value: 'geometric', label: 'Razón geométrica frente al ingenuo' },
      ]} />
      <Select label="Canales ETTh1" value={subset} onChange={setSubset} options={[
        { value: 'all', label: 'Los siete canales' }, { value: 'high', label: 'Carga alta: HUFL y HULL' },
        { value: 'medium', label: 'Carga media: MUFL y MULL' }, { value: 'low', label: 'Carga baja: LUFL y LULL' },
        { value: 'oil', label: 'Temperatura del aceite: OT' },
        ...data.channels.map((name) => ({ value: name as Subset, label: name })),
      ]} />
    </>}
    readouts={<><Readout label="Clasificación actual" value={rows[0]?.value === null ? 'No definida' : rows[0]?.name} emphasis />
      <Readout label="Canales seleccionados" value={String(channels.length)} />
      <Readout label="Orígenes por canal" value="16" />
      <Readout label="Horizonte y contexto" value="96 h / 96 h" /></>}>
    <p style={paragraph}>ETTh1 real: mismos 16 orígenes, 96 horas de horizonte y canales para todos. Los orígenes se solapan y no representan 16 pruebas independientes. Menor puntuación es mejor.</p>
    <div role="list" aria-label={`Clasificación por ${unit}; menor valor es mejor`} style={{ display: 'grid', gap: '0.7rem', margin: '0.9rem 0' }}>
      {rows.map((row, i) => <div role="listitem" key={row.name} style={{ display: 'grid', gridTemplateColumns: 'minmax(100px, 9rem) minmax(50px, 1fr) auto', gap: '0.45rem', alignItems: 'center', fontSize: 'var(--text-sm)' }}>
        <span style={{ color: 'var(--ink)', lineHeight: 1.2 }}>{i + 1}. {row.name}</span>
        <span aria-hidden="true" style={{ display: 'block', background: 'var(--surface-2)', height: '0.9rem', borderRadius: '0.2rem' }}>
          {row.value !== null && <span style={{ display: 'block', height: '100%', width: `${r2(maximum > 0 ? 100 * row.value / maximum : 0)}%`, background: row.name === 'Ingenuo estacional' ? 'var(--viz-2)' : 'var(--viz-1)', borderRadius: '0.2rem' }} />}
        </span>
        <strong style={{ color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{row.value === null ? 'No definido' : num(row.value, 3)}</strong>
      </div>)}
    </div>
    <p style={paragraph}><strong>{unit}.</strong> {aggregation === 'mean' ? 'Media de las puntuaciones por canal, con el mismo peso para cada uno.' : aggregation === 'rank' ? 'Se ordenan los seis modelos dentro de cada canal, con rangos medios en empates, y después se promedian los rangos.' : 'Media geométrica de las razones por canal respecto al ingenuo estacional: 1 indica igualdad. Si el denominador es cero, la razón no está definida; una razón cero hace cero la media geométrica.'}</p>
    <p style={paragraph}>MASE divide el error absoluto por el error estacional de 24 horas calculado solo con entrenamiento. MSE usa la desviación típica de entrenamiento de cada canal. Para Chronos y TimesFM ambos usan la mediana; si el segundo momento es finito, la media predictiva minimiza el MSE esperado. El pinball promedia las pérdidas en los cuantiles 0,1, 0,5 y 0,9 y se divide por la misma escala estacional.</p>
    <p style={paragraph}>El CRPS mostrado es el de una distribución discreta con tres masas iguales situadas en esos cuantiles, también dividido por la escala estacional. Es una aproximación gruesa, no el CRPS exacto de una predictiva continua. Los modelos puntuales repiten su predicción en los tres puntos; esa distribución degenerada no implica calibración.</p>
    <p style={paragraph}>DLinear y PatchTransformer promedian puntuaciones de dos semillas con normalización por ventana, 256 ventanas de entrenamiento y una sola época: es una ejecución corta, no una reproducción de los artículos. ETS se reajusta en cada contexto y aquí se evalúa como puntual; Chronos usa 32 muestras y enlaza bloques para 96 pasos; TimesFM aporta cuantiles. ETTh1 es público y podría figurar en el preentrenamiento: no es una evaluación zero-shot limpia.</p>
  </Widget>;
}
