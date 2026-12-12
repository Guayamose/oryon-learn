import { useEffect, useState } from 'react';
import { LineChart, Readout, Segmented, Select, Widget, num, type Series } from '@/widgets/kit';
import experiment from './fashion-spectral-short.json';

type Method = 'adamw' | 'mup' | 'muon' | 'sgd';
type Metric = 'weight' | 'update';
const names = { input: 'Entrada', hidden: 'Oculta', output: 'Salida' } as const;
const layerNames = ['input', 'hidden', 'output'] as const;
const initialWidth = String(experiment.protocol.widths[0]);
const initialStep = String(experiment.protocol.snapshots[0]);

export default function SpectralNormOfUpdates({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en=locale==='en';
  const translatedNames = en ? { input: 'Input', hidden: 'Hidden', output: 'Output' } : names;
  const [method, setMethod] = useState<Method>('adamw');
  const [width, setWidth] = useState(initialWidth);
  const [step, setStep] = useState(initialStep);
  const [metric, setMetric] = useState<Metric>('update');
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const rowFor = (w: number, layer: (typeof layerNames)[number]) => {
    const run = experiment.records.find((r) => r.method === method && r.width === w);
    const item = run?.readings.find((r) => r.step === Number(step))?.layers[layer];
    const actual = item?.[metric].norm ?? null;
    const target = item ? (metric === 'update' ? experiment.protocol.nominal_rate : 1) * item.shape_reference : null;
    return { layer, actual, target, residual: item?.[metric].relative_residual ?? null, status: run?.status };
  };
  const rows = layerNames.map((layer) => rowFor(Number(width), layer));
  const positives = rows.flatMap((r) => [r.actual, r.target]).filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
  const low = positives.length ? Math.min(...positives) / 2 : 1e-12;
  const high = positives.length ? Math.max(...positives) * 2 : 1;
  const barWidth = (v: number) => Math.max(0, Math.min(100, 100 * (Math.log10(v) - Math.log10(low)) / (Math.log10(high) - Math.log10(low))));
  const series: Series[] = layerNames.map((layer, i) => ({
    name: translatedNames[layer],
    color: 'var(--viz-' + (i + 1) + ')',
    points: experiment.protocol.widths.map((w) => {
      const r = rowFor(w, layer);
      return [w, r.actual !== null && r.target !== null && r.actual > 0 && r.target > 0 ? r.actual / r.target : NaN] as [number, number];
    }),
  }));
  const ratios = series.flatMap((s) => s.points.map(([, value]) => value)).filter((value) => Number.isFinite(value) && value > 0);
  const ratioDomain: [number, number] = ratios.length ? [Math.min(...ratios) / 2, Math.max(...ratios) * 2] : [1e-12, 1];

  return <Widget layout="bottom" hint={en?'Compare ratios at both widths and observe each layer’s scales.':'Compara los cocientes en ambas anchuras y observa las escalas de cada capa.'}
    onReset={() => { setMethod('adamw'); setWidth(initialWidth); setStep(initialStep); setMetric('update'); }}
    controls={<>
      <Segmented<Method> label={en?'Method':'Método'} value={method} onChange={setMethod} options={[{ value: 'adamw', label: en?'Standard AdamW':'AdamW estándar' }, { value: 'mup', label: 'μP AdamW' }, { value: 'muon', label: en?'Muon hybrid':'Muon híbrido' }, { value: 'sgd', label: 'SGD' }]} />
      <Segmented<Metric> label={en?'Quantity':'Magnitud'} value={metric} onChange={setMetric} options={[{ value: 'weight', label: en?'Weight':'Peso' }, { value: 'update', label: en?'Update':'Actualización' }]} />
      <Select label={en?'Width for bars':'Anchura para las barras'} value={width} onChange={setWidth} options={experiment.protocol.widths.map((v) => ({ value: String(v), label: String(v) }))} />
      <Select label={en?'Step':'Paso'} value={step} onChange={setStep} options={experiment.protocol.snapshots.map((v) => ({ value: String(v), label: String(v) }))} />
    </>}
    readouts={<><Readout label={en?'Nominal rate η':'Tasa nominal η'} value={String(experiment.protocol.nominal_rate)} /><Readout label={en?'Status':'Estado'} value={rows[0]?.status === 'complete' ? (en?'Complete':'Completa') : rows[0]?.status ?? (en?'Unavailable':'No disponible')} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en?'Bars use a logarithmic scale so both measurement and reference are visible. Blue: effective spectral norm. Orange: ':'Las barras usan escala logarítmica para que tanto la medida como la referencia sean visibles. Azul: norma espectral efectiva. Naranja: '}{metric === 'update' ? 'η√(fan_out/fan_in)' : '√(fan_out/fan_in)'}. {en?'The reference expresses a scale, not a required equality.':'La referencia expresa una escala, no una igualdad exigida.'}</p>
    <div style={{ display: 'grid', gap: '1rem', margin: '1rem 0' }}>{rows.map((r) => <div key={r.layer}>
      <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{translatedNames[r.layer]}</div>
      {r.actual === null || r.target === null || r.actual <= 0 || r.target <= 0 ? <div>{en?'No positive values available for the logarithmic scale.':'No hay valores positivos disponibles para la escala logarítmica.'}</div> : <>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: 8 }}><div aria-hidden="true" style={{ width: '100%' }}><div style={{ width: barWidth(r.actual) + '%', height: 12, background: 'var(--viz-1)' }} /></div><span style={{ fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>{en?'Measured':'Medida'}: {num(r.actual, 5)}</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: 8 }}><div aria-hidden="true" style={{ width: '100%' }}><div style={{ width: barWidth(r.target) + '%', height: 12, background: 'var(--viz-2)' }} /></div><span style={{ fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>{en?'Reference':'Referencia'}: {num(r.target, 5)}</span></div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en?'Measured / reference':'Medida / referencia'}: {num(r.actual / r.target, 2)}; {en?'relative power residual':'residuo relativo de potencia'}: {r.residual === null ? (en?'unavailable':'no disponible') : r.residual.toExponential(2)}</div>
      </>}
    </div>)}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en?'Measured / reference ratio against width, in one panel per layer with common axes. The vertical scale is logarithmic: an approximately horizontal line suggests ratio stability in these two measurements.':'Cociente medida / referencia frente a anchura, en un panel por capa con ejes comunes. La escala vertical es logarítmica: una línea aproximadamente horizontal sugiere estabilidad del cociente en estas dos medidas.'}</p>
    {ready ? <div style={{display:'grid',gap:'1rem'}}>{series.map((s) => <div key={s.name}><div style={{fontWeight:600,fontSize:'var(--text-sm)'}}>{s.name}</div><LineChart series={[s]} x={{ label: en?'Width':'Anchura', domain: [experiment.protocol.widths[0], experiment.protocol.widths.at(-1)!] }} y={{ label: en?'Measured / reference':'Medida / referencia', log: true, domain: ratioDomain }} height={200} /></div>)}</div> : <div role="status" style={{ height: 240 }}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en?'Fashion-MNIST, short run of ':'Fashion-MNIST, ejecución corta de '}{experiment.protocol.steps}{en?' steps, one seed and widths ':' pasos, una semilla y anchuras '}{experiment.protocol.widths.join(en?' and ':' y ')}. {en?'The norm includes the multiplier in the effective output matrix. Muon acts on the hidden matrix and AdamW on the rest; it is not pure Muon. A small residual does not certify that the largest singular value was found. Weight decay is zero.':'La norma incluye el multiplicador en la matriz de salida efectiva. Muon actúa en la matriz oculta y AdamW en el resto; no es Muon puro. Un residuo pequeño no certifica que se haya encontrado el valor singular mayor. Weight decay es cero.'}</p>
  </Widget>;
}
