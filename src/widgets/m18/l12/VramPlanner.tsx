import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, fmtBytes, fmtCount } from '@/widgets/kit';

/** Estima memoria de un GPT mediante un modelo explícito, no una medición del asignador. */
export default function VramPlanner() {
  const [layers, setLayers] = useState(6); const [width, setWidth] = useState(384);
  const [heads, setHeads] = useState('6'); const [context, setContext] = useState(128);
  const [batch, setBatch] = useState(8); const [accum, setAccum] = useState(4);
  const [precision, setPrecision] = useState('bf16');
  const h = Number(heads), vocab = 65;
  const params = vocab*width + context*width + layers*(12*width*width+13*width) + 2*width;
  const weights = params*4, grads = params*4, adam = params*8;
  const act = batch*layers*(12*context*width+2*h*context*context)*(precision === 'bf16' ? 2 : 4);
  const rows = [{ label: 'Pesos FP32', value: weights, color: 'var(--viz-1)' }, { label: 'Gradientes FP32', value: grads, color: 'var(--viz-2)' }, { label: 'Momentos AdamW FP32', value: adam, color: 'var(--viz-3)' }, { label: 'Activaciones estimadas', value: act, color: 'var(--viz-5)' }];
  const total = rows.reduce((s, x) => s+x.value, 0), budget = 8*1024**3;
  return <Widget hint="Cambia contexto, microbatch y acumulación. El estimador no es una garantía de memoria máxima."
    onReset={() => { setLayers(6); setWidth(384); setHeads('6'); setContext(128); setBatch(8); setAccum(4); setPrecision('bf16'); }}
    controls={<>
      <Slider label="Capas" value={layers} min={2} max={24} step={2} onChange={setLayers} />
      <Slider label="Anchura" value={width} min={128} max={768} step={64} onChange={setWidth} />
      <Segmented label="Cabezas" value={heads} onChange={setHeads} options={[{ value: '4', label: '4' }, { value: '6', label: '6' }, { value: '8', label: '8' }]} />
      <Slider label="Contexto" value={context} min={64} max={1024} step={64} onChange={setContext} />
      <Slider label="Microbatch" value={batch} min={1} max={16} step={1} onChange={setBatch} />
      <Slider label="Acumulación" value={accum} min={1} max={16} step={1} onChange={setAccum} />
      <Segmented label="Activaciones" value={precision} onChange={setPrecision} options={[{ value: 'bf16', label: 'BF16' }, { value: 'fp32', label: 'FP32' }]} />
    </>}
    readouts={<><Readout label="Parámetros" value={fmtCount(params)} /><Readout label="Lote efectivo" value={String(batch*accum)} /><Readout label="Total estimado" value={fmtBytes(total)} />{width%h !== 0 && <p style={{ color: 'var(--ink)' }}>La anchura debe ser divisible por las cabezas.</p>}{total > budget && <p style={{ color: 'var(--ink)' }}>La suma estimada supera 8 GiB.</p>}</>}
  >
    <div style={{ padding: '.8rem', display: 'grid', gap: '.6rem' }}>
      <Legend items={rows.map(row => ({ label: row.label, color: row.color, kind: 'area' as const }))} />
      {rows.map(row => <div key={row.label}><div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem', color: 'var(--ink)' }}><span>{row.label}</span><span>{fmtBytes(row.value)}</span></div><div style={{ height: 12, background: 'var(--surface-3)', borderRadius: 4 }}><div style={{ height: '100%', width: `${Math.min(100, 100*row.value/budget)}%`, background: row.color, borderRadius: 4 }} /></div></div>)}
      <p style={{ color: 'var(--ink-2)' }}>Modelo: parámetros, gradientes y dos momentos en FP32; activaciones estimadas como B·L·(12Td + 2hT²) elementos. No incluye buffers, fragmentación ni kernels; FlashAttention puede evitar materializar T².</p>
    </div>
  </Widget>;
}
