import { useState } from 'react';
import { Widget, Select, Slider, Readout, num, r2 } from '@/widgets/kit';

type Summary = { means_per_actor: number[]; iqm: number; ci95: [number, number] };
type Difference = { iqm_difference: number; ci95: [number, number] };
type Aggregate = { summary: Record<string, Summary>; paired_differences: Record<string, Difference> };
// El importador no crea un archivo provisional: el visor solo se habilita al existir el resultado validado.
const datasets = import.meta.glob<Aggregate>('./aggregate.json', { eager: true, import: 'default' });
const AGGREGATE: Aggregate = datasets['./aggregate.json'] ?? { summary: {}, paired_differences: {} };
const environments = [{ value: 'Hopper-v5', label: 'Hopper-v5' }, { value: 'HalfCheetah-v5', label: 'HalfCheetah-v5' }];
const variants = [
  { value: 'sin_normalizar_obs', label: 'Sin normalizar observaciones' },
  { value: 'sin_normalizar_recompensas', label: 'Sin normalizar recompensas' },
  { value: 'sin_normalizar_ventajas', label: 'Sin normalizar ventajas' },
  { value: 'sin_recorte_norma', label: 'Sin recorte de norma' },
  { value: 'sin_recocido_lr', label: 'Sin recocido de tasa' },
  { value: 'tasa_alta', label: 'Tasa de aprendizaje alta' },
  { value: 'signo_actor_invertido', label: 'Signo del actor invertido' },
  { value: 'sin_bootstrap_truncamiento', label: 'Sin bootstrap al truncar' },
];
const isSummary = (s: Summary | undefined) => !!s && s.means_per_actor.length === 5 && s.means_per_actor.every(Number.isFinite) && Number.isFinite(s.iqm) && s.ci95.length === 2 && s.ci95.every(Number.isFinite) && s.ci95[0] <= s.ci95[1];
const isDifference = (d: Difference | undefined) => !!d && Number.isFinite(d.iqm_difference) && d.ci95.length === 2 && d.ci95.every(Number.isFinite) && d.ci95[0] <= d.ci95[1];

function ScorePlot({ control, variant, seed }: { control: Summary; variant: Summary; seed: number }) {
  const values = [control, variant].flatMap(s => [...s.means_per_actor, ...s.ci95, s.iqm]);
  const minimum = Math.min(...values), maximum = Math.max(...values);
  const margin = Math.max((maximum - minimum) * 0.08, 1);
  const lo = minimum - margin, hi = maximum + margin;
  const left = 65, right = 422;
  const x = (v: number) => r2(left + (right - left) * (v - lo) / (hi - lo));
  return <svg viewBox="0 0 440 220" role="img" aria-label="Medias por actor, IQM e intervalos por variante y control" style={{ width: '100%', display: 'block', maxWidth: 640, margin: '0 auto' }}>
    {[minimum, (minimum + maximum) / 2, maximum].map((v, i) => <g key={i}>
      <line x1={x(v)} x2={x(v)} y1="20" y2="175" stroke="var(--viz-grid)" />
      <text x={x(v)} y="194" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{num(v, 1)}</text>
    </g>)}
    {[{ label: 'Control', data: control, y: 65, color: 'var(--viz-1)' }, { label: 'Variante', data: variant, y: 140, color: 'var(--viz-3)' }].map(row => <g key={row.label}>
      <text x="2" y={row.y + 4} fontSize="12" fill="var(--ink)">{row.label}</text>
      <line x1={x(row.data.ci95[0])} x2={x(row.data.ci95[1])} y1={row.y} y2={row.y} stroke={row.color} strokeWidth="4" />
      <line x1={x(row.data.ci95[0])} x2={x(row.data.ci95[0])} y1={row.y - 6} y2={row.y + 6} stroke={row.color} strokeWidth="2" />
      <line x1={x(row.data.ci95[1])} x2={x(row.data.ci95[1])} y1={row.y - 6} y2={row.y + 6} stroke={row.color} strokeWidth="2" />
      <rect x={x(row.data.iqm) - 5} y={row.y - 5} width="10" height="10" fill={row.color} stroke="var(--surface)" />
      {row.data.means_per_actor.map((v, i) => <circle key={i} cx={x(v)} cy={row.y - 20 - (i % 2) * 10} r={i === seed ? 5 : 3} fill={row.color} stroke={i === seed ? 'var(--ink)' : 'none'} strokeWidth="1.5" />)}
    </g>)}
    <text x={(left + right) / 2} y="216" textAnchor="middle" fontSize="14" fill="var(--ink-2)">Retorno de evaluación</text>
  </svg>;
}

export default function AblationComparison() {
  const [environment, setEnvironment] = useState(environments[0].value);
  const [variantName, setVariantName] = useState(variants[0].value);
  const [seed, setSeed] = useState(0);
  const complete = environments.every(e => isSummary(AGGREGATE.summary[`${e.value}/control`]) && variants.every(v =>
    isSummary(AGGREGATE.summary[`${e.value}/${v.value}`]) && isDifference(AGGREGATE.paired_differences[`${e.value}/${v.value}-menos-control`])));
  if (!complete) return <Widget><p>El barrido completo de ablaciones todavía no está disponible.</p></Widget>;
  const control = AGGREGATE.summary[`${environment}/control`];
  const variant = AGGREGATE.summary[`${environment}/${variantName}`];
  const difference = AGGREGATE.paired_differences[`${environment}/${variantName}-menos-control`];
  const interval = (bounds: [number, number]) => `[${num(bounds[0], 2)}, ${num(bounds[1], 2)}]`;
  return <Widget layout="bottom" onReset={() => { setEnvironment(environments[0].value); setVariantName(variants[0].value); setSeed(0); }}
    hint="Elige entorno y ablación; desplaza la semilla para comparar el mismo índice en control y variante."
    controls={<>
      <Select label="Entorno" value={environment} options={environments} onChange={setEnvironment} />
      <Select label="Intervención" value={variantName} options={variants} onChange={setVariantName} />
      <Slider label="Semilla de entrenamiento" value={seed} min={0} max={4} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label="Media de episodios, control" value={num(control.means_per_actor[seed], 2)} color="var(--viz-1)" />
      <Readout label="Media de episodios, variante" value={num(variant.means_per_actor[seed], 2)} color="var(--viz-3)" />
      <Readout label="IQM control e intervalo al 95 %" value={`${num(control.iqm, 2)} ${interval(control.ci95)}`} />
      <Readout label="IQM variante e intervalo al 95 %" value={`${num(variant.iqm, 2)} ${interval(variant.ci95)}`} />
      <Readout label="Diferencia de IQM, variante − control" value={num(difference.iqm_difference, 2)} emphasis />
      <Readout label="Intervalo emparejado al 95 % de la diferencia" value={interval(difference.ci95)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5 }}>
      Comparación seleccionada: {variants.find(v => v.value === variantName)?.label}. Cada punto representa un actor entrenado con una de cinco semillas; su valor es la media de cinco episodios de evaluación. El punto resaltado corresponde a la semilla seleccionada. Los cuadrados son IQM y las barras son intervalos bootstrap al 95 %. Cada fila usa el mismo eje horizontal.
    </p>
    <ScorePlot control={control} variant={variant} seed={seed} />
    <p style={{ color: 'var(--ink-2)', fontSize: '0.82rem', lineHeight: 1.5 }}>
      La diferencia es IQM de la variante menos IQM del control. Para su intervalo se remuestrean conjuntamente las cinco semillas, con 10.000 réplicas y percentiles. Estas cinco parejas no garantizan que el efecto se repita en otras semillas ni establecen una conclusión para todos los entornos.
    </p>
  </Widget>;
}
