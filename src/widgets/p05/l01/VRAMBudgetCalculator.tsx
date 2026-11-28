import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, fmtBytes, num } from '@/widgets/kit';

// Parámetros aproximados según las fichas de Qwen; geometría según sus config.json.
const MODELS = {
  small: { label: 'Qwen2.5 3B', params: 3.09e9, layers: 36, kvHeads: 2, headDim: 128, configuredContext: 32768 },
  large: { label: 'Qwen2.5 7B', params: 7.61e9, layers: 28, kvHeads: 4, headDim: 128, configuredContext: 32768 },
} as const;
type ModelKey = keyof typeof MODELS;
const CAPACITY = 8 * 1024 ** 3;
const MIB = 1024 ** 2;
const INITIAL = { model: 'small' as ModelKey, weightBits: '4', kvBits: '16', context: 8192, requests: 1, overhead: 512 };

/** Descompone un presupuesto ideal de VRAM y muestra el límite conjunto de memoria y contexto configurado. */
export default function VRAMBudgetCalculator({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [modelKey, setModelKey] = useState<ModelKey>(INITIAL.model);
  const [weightBits, setWeightBits] = useState(INITIAL.weightBits);
  const [kvBits, setKvBits] = useState(INITIAL.kvBits);
  const [context, setContext] = useState(INITIAL.context);
  const [requests, setRequests] = useState(INITIAL.requests);
  const [overhead, setOverhead] = useState(INITIAL.overhead);
  const model = MODELS[modelKey];
  const weights = model.params * Number(weightBits) / 8;
  const kvPerToken = 2 * model.layers * model.kvHeads * model.headDim * Number(kvBits) / 8;
  const kv = kvPerToken * context * requests;
  const other = overhead * MIB;
  const total = weights + kv + other;
  const free = Math.max(0, CAPACITY - total);
  const overflow = Math.max(0, total - CAPACITY);
  const maxMemoryContext = Math.max(0, Math.floor((CAPACITY - weights - other) / (kvPerToken * requests)));
  const maxConfiguredContext = Math.min(maxMemoryContext, model.configuredContext);
  // Si se supera el presupuesto, la escala se amplía y la marca señala los 8 GiB.
  const scale = Math.max(CAPACITY, total);
  const percent = (value: number) => `${100 * value / scale}%`;
  const reset = () => {
    setModelKey(INITIAL.model); setWeightBits(INITIAL.weightBits); setKvBits(INITIAL.kvBits);
    setContext(INITIAL.context); setRequests(INITIAL.requests); setOverhead(INITIAL.overhead);
  };

  return <Widget
    layout="bottom"
    onReset={reset}
    hint={english ? 'Change the model and precision; increase context or requests and observe when the total crosses the 8 GiB mark.' : 'Cambia el modelo y la precisión; aumenta el contexto o las peticiones y observa cuándo el total cruza la marca de 8 GiB.'}
    controls={<>
      <Segmented label={english ? 'Model' : 'Modelo'} value={modelKey} onChange={setModelKey} options={[
        { value: 'small', label: MODELS.small.label }, { value: 'large', label: MODELS.large.label },
      ]} />
      <Segmented label={english ? 'Ideal bits per weight' : 'Bits ideales por peso'} value={weightBits} onChange={setWeightBits} options={[
        { value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' },
      ]} />
      <Segmented label={english ? 'Ideal bits per KV element' : 'Bits ideales por elemento KV'} value={kvBits} onChange={setKvBits} options={[
        { value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' },
      ]} />
      <Slider label={english ? 'Context per request (tokens)' : 'Contexto por petición (tokens)'} value={context} min={512} max={32768} step={512} onChange={setContext} format={(v) => String(v)} />
      <Slider label={english ? 'Concurrent requests' : 'Peticiones simultáneas'} value={requests} min={1} max={8} step={1} onChange={setRequests} format={(v) => String(v)} />
      <Slider label={english ? 'Other overhead reserve (MiB)' : 'Reserva para otros gastos (MiB)'} value={overhead} min={0} max={2048} step={64} onChange={setOverhead} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label={english ? 'Weights, ideal estimate' : 'Pesos, estimación ideal'} value={fmtBytes(weights)} color="var(--viz-1)" />
      <Readout label={english ? 'Total KV cache' : 'Caché KV total'} value={fmtBytes(kv)} color="var(--viz-3)" />
      <Readout label={english ? 'Other reserved overhead' : 'Otros gastos reservados'} value={fmtBytes(other)} color="var(--viz-2)" />
      <Readout label={english ? 'Estimated total' : 'Total estimado'} value={`${fmtBytes(total)} (${num(100 * total / CAPACITY, 1)} % ${english ? 'of' : 'de'} 8 GiB)`} emphasis />
      <Readout label={overflow > 0 ? (english ? 'Estimated excess' : 'Exceso estimado') : (english ? 'Estimated margin' : 'Margen estimado')} value={fmtBytes(overflow || free)} />
      <Readout label={english ? 'Approximate ideal maximum per request' : 'Máximo ideal aproximado por petición'} value={`${maxMemoryContext} tokens`} />
      <Readout label={english ? 'Maximum also limited by configuration' : 'Máximo también limitado por configuración'} value={`${maxConfiguredContext} tokens`} />
    </>}
  >
    <div role="img" aria-label={english ? `8 GiB budget: weights ${fmtBytes(weights)}, cache ${fmtBytes(kv)}, other overhead ${fmtBytes(other)}; ${overflow > 0 ? `exceeds by ${fmtBytes(overflow)}` : `${fmtBytes(free)} remain`}.` : `Presupuesto de 8 GiB: pesos ${fmtBytes(weights)}, caché ${fmtBytes(kv)}, otros gastos ${fmtBytes(other)}; ${overflow > 0 ? `excede por ${fmtBytes(overflow)}` : `quedan ${fmtBytes(free)}`}.`}
      style={{ padding: '1.8rem 0 0.35rem', position: 'relative', minWidth: 0 }}>
      <div style={{ position: 'relative', width: '100%', height: 34, display: 'flex', border: '1px solid var(--line-strong)', background: 'var(--viz-surface)', borderRadius: 4 }}>
        <div style={{ width: percent(weights), background: 'var(--viz-1)' }} />
        <div style={{ width: percent(kv), background: 'var(--viz-3)' }} />
        <div style={{ width: percent(other), background: 'var(--viz-2)' }} />
        <div style={{ position: 'absolute', left: percent(CAPACITY), top: -7, bottom: -7, width: 2, transform: 'translateX(-100%)', background: 'var(--ink)' }} />
        <span style={{ position: 'absolute', left: percent(CAPACITY), top: -26, transform: 'translateX(-100%)', color: 'var(--ink)', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>8 GiB</span>
      </div>
    </div>
    <Legend items={[
      { label: english ? 'Ideal weights' : 'Pesos ideales', color: 'var(--viz-1)', kind: 'area' },
      { label: english ? 'KV cache' : 'Caché KV', color: 'var(--viz-3)', kind: 'area' },
      { label: english ? 'Other reserved overhead' : 'Otros gastos reservados', color: 'var(--viz-2)', kind: 'area' },
      { label: english ? 'Memory limit' : 'Límite de memoria', color: 'var(--ink)', kind: 'line' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {english ? 'Ideal model: weights = parameters × bits/8; KV = 2 × layers × KV heads × dimension × KV bits/8 × context × requests. All requests are assumed to have the same length and no shared prefixes. Context includes prompt and generated tokens. Parameter counts are approximate, not the actual size of a GGUF file.' : 'Modelo ideal: pesos = parámetros × bits/8; KV = 2 × capas × cabezas KV × dimensión × bits KV/8 × contexto × peticiones. Se supone la misma longitud para todas y sin compartir prefijos. El contexto incluye prompt y tokens generados. Las cifras de parámetros son aproximadas; no son el tamaño real de un archivo GGUF.'}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      {english ? 'Actual quantizations may store scales and mix precisions; working memory, the server, and fragmentation are not calculated here. The reserve is an editable assumption, not a measurement. Adjust the limit using server data: even below 8 GiB, fitting is not guaranteed. The displayed configuration limit uses 32,768 tokens; it does not imply context extensions are active.' : 'Las cuantizaciones reales pueden guardar escalas y mezclar precisiones; la memoria de trabajo, el servidor y la fragmentación no se calculan aquí. La reserva es un supuesto editable, no una medición. Ajusta el límite con datos del servidor: incluso por debajo de 8 GiB no se garantiza que quepa. El límite de configuración mostrado usa 32 768 tokens; no implica que extensiones de contexto estén activadas.'}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      {english ? 'Sources for geometry and parameter counts: ' : 'Fuentes de geometría y número de parámetros: '}<a href="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct">Qwen2.5 3B</a>{english ? ' and ' : ' y '}<a href="https://huggingface.co/Qwen/Qwen2.5-7B-Instruct">Qwen2.5 7B</a>; {english ? 'their ' : 'sus '}<a href="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/config.json">{english ? '3B configuration' : 'configuración 3B'}</a>{english ? ' and ' : ' y '}<a href="https://huggingface.co/Qwen/Qwen2.5-7B-Instruct/blob/main/config.json">{english ? '7B configuration' : 'configuración 7B'}</a>{english ? ' specify layers, heads, and dimension.' : ' fijan capas, cabezas y dimensión.'}
    </p>
  </Widget>;
}
