import { useMemo, useState } from 'react';
import { Legend, Plot, Readout, Select, Toggle, Widget, num, r2, usePlot } from '@/widgets/kit';
import results from './global-local-resultados.json';

type Metric = 'mase' | 'crps_escalado' | 'mse_escalado';
type RecordRow = { serie: string; origen: number; historia: number; modelo: string; mase: number; crps_escalado: number; mse_escalado: number };
type Comparison = { name: string; short: number; long: number };
const rows = results as RecordRow[];
const MODELS = [
  { key: 'Ingenuo_estacional', label: 'Ingenuo' },
  { key: 'ETS_aditivo', label: 'ETS' },
  { key: 'DeepAR_tipo', label: 'DeepAR' },
  { key: 'N_BEATS_bases', label: 'N-BEATS' },
];
const SERIES = Array.from(new Set(rows.map((r) => r.serie)));

function Bars({ data, ymax }: { data: Comparison[]; ymax: number }) {
  const { sx, sy } = usePlot();
  const rect = (i: number, offset: number, value: number, color: string) => {
    const left = sx(i + offset - 0.14), right = sx(i + offset + 0.14), top = sy(value), base = sy(0);
    return <rect x={r2(left)} y={r2(top)} width={r2(right - left)} height={r2(base - top)} fill={color} rx="2" />;
  };
  return <g aria-hidden="true">
    {[0, ymax / 2, ymax].map((v) => <g key={v}>
      <line x1={r2(sx(-0.55))} x2={r2(sx(3.55))} y1={r2(sy(v))} y2={r2(sy(v))} stroke="var(--viz-axis)" opacity="0.35" />
      <text x={r2(sx(-0.57))} y={r2(sy(v) - 4)} fill="var(--ink-2)" fontSize="10" textAnchor="end">{num(v, 2)}</text>
    </g>)}
    {data.map((item, i) => <g key={item.name}>
      {rect(i, -0.16, item.short, 'var(--viz-1)')}
      {rect(i, 0.16, item.long, 'var(--viz-2)')}
      <text x={r2(sx(i))} y={r2(sy(-ymax * 0.12))} fill="var(--ink-2)" fontSize="10" textAnchor="middle">{item.name}</text>
    </g>)}
  </g>;
}

/** Compara resultados reales de modelos globales y locales en contextos emparejados. */
export default function GlobalVsLocal() {
  const [series, setSeries] = useState('todas');
  const [origin, setOrigin] = useState('ambos');
  const [metric, setMetric] = useState<Metric>('mase');
  const [showDeep, setShowDeep] = useState(true);
  const chosen = useMemo(() => rows.filter((r) => (series === 'todas' || r.serie === series) && (origin === 'ambos' || r.origen === Number(origin))), [series, origin]);
  const data = MODELS.map(({ key, label }) => {
    const average = (history: number) => {
      const values = chosen.filter((r) => r.modelo === key && r.historia === history).map((r) => r[metric]);
      return values.reduce((a, b) => a + b, 0) / values.length;
    };
    return { name: label, short: average(24), long: average(96) };
  });
  const pairs = chosen.filter((r) => r.modelo === 'ETS_aditivo' && r.historia === 24).length;
  const nseries = new Set(chosen.map((r) => r.serie)).size;
  const visible = data.filter((item) => showDeep || item.name !== 'DeepAR');
  const ymax = Math.max(0.01, ...visible.flatMap((v) => [v.short, v.long])) * 1.12;
  const labels: Record<Metric, string> = { mase: 'MASE', crps_escalado: 'CRPS escalado', mse_escalado: 'MSE escalado' };
  return <Widget layout="bottom" hint="Cambia la métrica, el origen o la serie y compara las dos historias sobre las mismas evaluaciones."
    onReset={() => { setSeries('todas'); setOrigin('ambos'); setMetric('mase'); setShowDeep(true); }}
    controls={<>
      <Select label="Métrica" value={metric} onChange={setMetric} options={[
        { value: 'mase', label: 'MASE' }, { value: 'crps_escalado', label: 'CRPS escalado' }, { value: 'mse_escalado', label: 'MSE escalado' },
      ]} />
      <Select label="Serie" value={series} onChange={setSeries} options={[{ value: 'todas', label: 'Todas las series' }, ...SERIES.map((s) => ({ value: s, label: s }))]} />
      <Select label="Origen de predicción" value={origin} onChange={setOrigin} options={[{ value: 'ambos', label: 'Ambos orígenes' }, { value: '1', label: 'Primer origen' }, { value: '2', label: 'Segundo origen' }]} />
      <Toggle label="Mostrar DeepAR" checked={showDeep} onChange={setShowDeep} />
    </>}
    readouts={<>
      <Readout label="Series seleccionadas" value={String(nseries)} />
      <Readout label="Pares serie y origen" value={String(pairs)} />
      <Readout label="Horizonte por evaluación" value="18 meses" />
      {visible.map((item) => <Readout key={item.name} label={`${item.name}: 24 / 96`} value={`${num(item.short, 3)} / ${num(item.long, 3)}`} />)}
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}><strong>Verificación breve, no clasificación general:</strong> son 12 series mensuales M4, dos orígenes por serie y 250 actualizaciones de cada red. DeepAR tipo Student-t y N-BEATS con bases reciben 24 o 96 observaciones; ETS e ingenuo estacional se ajustan a la misma historia. Los modelos se evalúan sobre las mismas parejas serie-origen, sin asumir que uno debe ganar.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{labels[metric]}: menor es mejor. Cada barra es la media aritmética de las evaluaciones seleccionadas; la escala vertical cambia con la selección. Las dos barras de cada método usan exactamente las mismas series y orígenes.</p>
    <Legend items={[{ label: 'Historia de 24 meses', color: 'var(--viz-1)', kind: 'area' }, { label: 'Historia de 96 meses', color: 'var(--viz-2)', kind: 'area' }]} />
    <Plot x={[-1.05, 3.6]} y={[-ymax * 0.22, ymax * 1.08]} equal={false} height={260} axes={false} grid={false} margin={{ left: 12, right: 12, top: 10, bottom: 12 }} ariaLabel={`Comparación de ${labels[metric]} por método y longitud de historia`}>
      <Bars data={visible} ymax={ymax} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Desactiva DeepAR para examinar las diferencias entre los demás métodos con una escala más detallada. Al ocultarlo cambia la escala, pero no las puntuaciones.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>El denominador de MASE es el error absoluto medio del ingenuo estacional calculado con todo el pasado disponible antes de cada origen. Es común a ambas longitudes y no entra en los modelos. CRPS se divide por ese denominador y MSE por su cuadrado; cada serie aporta una evaluación por origen. Para ETS, N-BEATS e ingenuo, el CRPS es el de un pronóstico puntual y coincide con su error absoluto: no mide una distribución calibrada.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>La primera evaluación reserva los últimos 18 meses del entrenamiento oficial M4 y la segunda utiliza los 18 meses del test oficial. Las redes solo se entrenaron antes del primer origen; los ajustes locales usan únicamente la historia del origen. Se emplearon semilla 2630 y 48 muestras probabilísticas por pronóstico; no hubo fallos de ETS ni denominadores nulos. Los orígenes de una misma serie están relacionados y la muestra pequeña no permite concluir qué arquitectura es mejor en general.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Datos y protocolo proceden de la ejecución corta del laboratorio de esta lección, con los archivos oficiales <a href="https://github.com/Mcompetitions/M4-methods/tree/master/Dataset" target="_blank" rel="noopener noreferrer">M4 Dataset</a>. Los resultados numéricos están guardados por serie y origen junto al interactivo; no son cifras de un paper.</p>
  </Widget>;
}
