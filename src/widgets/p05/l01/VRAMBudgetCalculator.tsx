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
export default function VRAMBudgetCalculator() {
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
    hint="Cambia el modelo y la precisión; aumenta el contexto o las peticiones y observa cuándo el total cruza la marca de 8 GiB."
    controls={<>
      <Segmented label="Modelo" value={modelKey} onChange={setModelKey} options={[
        { value: 'small', label: MODELS.small.label }, { value: 'large', label: MODELS.large.label },
      ]} />
      <Segmented label="Bits ideales por peso" value={weightBits} onChange={setWeightBits} options={[
        { value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' },
      ]} />
      <Segmented label="Bits ideales por elemento KV" value={kvBits} onChange={setKvBits} options={[
        { value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' },
      ]} />
      <Slider label="Contexto por petición (tokens)" value={context} min={512} max={32768} step={512} onChange={setContext} format={(v) => String(v)} />
      <Slider label="Peticiones simultáneas" value={requests} min={1} max={8} step={1} onChange={setRequests} format={(v) => String(v)} />
      <Slider label="Reserva para otros gastos (MiB)" value={overhead} min={0} max={2048} step={64} onChange={setOverhead} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label="Pesos, estimación ideal" value={fmtBytes(weights)} color="var(--viz-1)" />
      <Readout label="Caché KV total" value={fmtBytes(kv)} color="var(--viz-3)" />
      <Readout label="Otros gastos reservados" value={fmtBytes(other)} color="var(--viz-2)" />
      <Readout label="Total estimado" value={`${fmtBytes(total)} (${num(100 * total / CAPACITY, 1)} % de 8 GiB)`} emphasis />
      <Readout label={overflow > 0 ? 'Exceso estimado' : 'Margen estimado'} value={fmtBytes(overflow || free)} />
      <Readout label="Máximo ideal aproximado por petición" value={`${maxMemoryContext} tokens`} />
      <Readout label="Máximo también limitado por configuración" value={`${maxConfiguredContext} tokens`} />
    </>}
  >
    <div role="img" aria-label={`Presupuesto de 8 GiB: pesos ${fmtBytes(weights)}, caché ${fmtBytes(kv)}, otros gastos ${fmtBytes(other)}; ${overflow > 0 ? `excede por ${fmtBytes(overflow)}` : `quedan ${fmtBytes(free)}`}.`}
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
      { label: 'Pesos ideales', color: 'var(--viz-1)', kind: 'area' },
      { label: 'Caché KV', color: 'var(--viz-3)', kind: 'area' },
      { label: 'Otros gastos reservados', color: 'var(--viz-2)', kind: 'area' },
      { label: 'Límite de memoria', color: 'var(--ink)', kind: 'line' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      Modelo ideal: pesos = parámetros × bits/8; KV = 2 × capas × cabezas KV × dimensión × bits KV/8 × contexto × peticiones. Se supone la misma longitud para todas y sin compartir prefijos. El contexto incluye prompt y tokens generados. Las cifras de parámetros son aproximadas; no son el tamaño real de un archivo GGUF.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      Las cuantizaciones reales pueden guardar escalas y mezclar precisiones; la memoria de trabajo, el servidor y la fragmentación no se calculan aquí. La reserva es un supuesto editable, no una medición. Ajusta el límite con datos del servidor: incluso por debajo de 8 GiB no se garantiza que quepa. El límite de configuración mostrado usa 32 768 tokens; no implica que extensiones de contexto estén activadas.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      Fuentes de geometría y número de parámetros: <a href="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct">Qwen2.5 3B</a> y <a href="https://huggingface.co/Qwen/Qwen2.5-7B-Instruct">Qwen2.5 7B</a>; sus <a href="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/config.json">configuración 3B</a> y <a href="https://huggingface.co/Qwen/Qwen2.5-7B-Instruct/blob/main/config.json">configuración 7B</a> fijan capas, cabezas y dimensión.
    </p>
  </Widget>;
}
