import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, fmtBytes, fmtCount } from '@/widgets/kit';

/** Estima memoria de un GPT mediante un modelo explícito, no una medición del asignador. */
export default function VramPlanner({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [layers, setLayers] = useState(6); const [width, setWidth] = useState(384);
  const [heads, setHeads] = useState('6'); const [context, setContext] = useState(128);
  const [batch, setBatch] = useState(8); const [accum, setAccum] = useState(4);
  const [precision, setPrecision] = useState('bf16');
  const h = Number(heads), vocab = 65;
  const params = vocab*width + context*width + layers*(12*width*width+13*width) + 2*width;
  const weights = params*4, grads = params*4, adam = params*8;
  const act = batch*layers*(12*context*width+2*h*context*context)*(precision === 'bf16' ? 2 : 4);
  const rows = [{ label: tr("Pesos FP32", "FP32 weights"), value: weights, color: 'var(--viz-1)' }, { label: tr("Gradientes FP32", "FP32 gradients"), value: grads, color: 'var(--viz-2)' }, { label: tr("Momentos AdamW FP32", "FP32 AdamW moments"), value: adam, color: 'var(--viz-3)' }, { label: tr("Activaciones estimadas", "Estimated activations"), value: act, color: 'var(--viz-5)' }];
  const total = rows.reduce((s, x) => s+x.value, 0), budget = 8*1024**3;
  return <Widget locale={locale} hint={tr("Cambia contexto, microbatch y acumulación. El estimador no es una garantía de memoria máxima.", "Change context, microbatch and accumulation. The estimate does not guarantee maximum memory usage.")}
    onReset={() => { setLayers(6); setWidth(384); setHeads('6'); setContext(128); setBatch(8); setAccum(4); setPrecision('bf16'); }}
    controls={<>
      <Slider label={tr("Capas", "Layers")} value={layers} min={2} max={24} step={2} onChange={setLayers} />
      <Slider label={tr("Anchura", "Width")} value={width} min={128} max={768} step={64} onChange={setWidth} />
      <Segmented label={tr("Cabezas", "Heads")} value={heads} onChange={setHeads} options={[{ value: '4', label: '4' }, { value: '6', label: '6' }, { value: '8', label: '8' }]} />
      <Slider label={tr("Contexto", "Context")} value={context} min={64} max={1024} step={64} onChange={setContext} />
      <Slider label="Microbatch" value={batch} min={1} max={16} step={1} onChange={setBatch} />
      <Slider label={tr("Acumulación", "Accumulation")} value={accum} min={1} max={16} step={1} onChange={setAccum} />
      <Segmented label={tr("Activaciones", "Activations")} value={precision} onChange={setPrecision} options={[{ value: 'bf16', label: 'BF16' }, { value: 'fp32', label: 'FP32' }]} />
    </>}
    readouts={<><Readout label={tr("Parámetros", "Parameters")} value={fmtCount(params)} /><Readout label={tr("Lote efectivo", "Effective batch")} value={String(batch*accum)} /><Readout label={tr("Total estimado", "Estimated total")} value={fmtBytes(total)} />{width%h !== 0 && <p style={{ color: 'var(--ink)' }}>{tr("La anchura debe ser divisible por las cabezas.", "Width must be divisible by the number of heads.")}</p>}{total > budget && <p style={{ color: 'var(--ink)' }}>{tr("La suma estimada supera 8 GiB.", "The estimated total exceeds 8 GiB.")}</p>}</>}
  >
    <div style={{ padding: '.8rem', display: 'grid', gap: '.6rem' }}>
      <Legend items={rows.map(row => ({ label: row.label, color: row.color, kind: 'area' as const }))} />
      {rows.map(row => <div key={row.label}><div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem', color: 'var(--ink)' }}><span>{row.label}</span><span>{fmtBytes(row.value)}</span></div><div style={{ height: 12, background: 'var(--surface-3)', borderRadius: 4 }}><div style={{ height: '100%', width: `${Math.min(100, 100*row.value/budget)}%`, background: row.color, borderRadius: 4 }} /></div></div>)}
      <p style={{ color: 'var(--ink-2)' }}>{tr("Modelo: parámetros, gradientes y dos momentos en FP32; activaciones estimadas como B·L·(12Td + 2hT²) elementos. No incluye buffers, fragmentación ni kernels; FlashAttention puede evitar materializar T².", "Model: parameters, gradients and two moments in FP32; activations estimated as B·L·(12Td + 2hT²) elements. Excludes buffers, fragmentation and kernels; FlashAttention can avoid materializing T².")}</p>
    </div>
  </Widget>;
}
