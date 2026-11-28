import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { fmtBytes, fmtCount, Readout, Select, Slider, Toggle, Widget } from '@/widgets/kit';

type Size = 'small' | 'large';
type Method = 'full' | 'lora' | 'qlora' | 'prefix';
type Precision = 'mixed' | 'fp32';
type Optimizer = 'adam' | 'sgd';
const GIB = 1024 ** 3;
const MODELS = {
  small: { label: 'Qwen2.5 0.5B', d: 896, kv: 128, ff: 4864, layers: 24, vocab: 151936 },
  large: { label: 'Qwen2.5 3B', d: 2048, kv: 256, ff: 11008, layers: 36, vocab: 151936 },
} as const;

export default function FinetuneMemoryCalculator({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [size, setSize] = useState<Size>('large');
  const [method, setMethod] = useState<Method>('full');
  const [precision, setPrecision] = useState<Precision>('mixed');
  const [optimizer, setOptimizer] = useState<Optimizer>('adam');
  const [rank, setRank] = useState(16);
  const [prefix, setPrefix] = useState(32);
  const [tokens, setTokens] = useState(1024);
  const [batch, setBatch] = useState(1);
  const [checkpoint, setCheckpoint] = useState(false);
  const { d, kv, ff, layers, vocab } = MODELS[size];
  // Recuento explícito de esta familia, con embeddings ligados y sesgos Q/K/V.
  const base = vocab * d + layers * (2 * d * d + 2 * d * kv + 3 * d * ff + 3 * d + 2 * kv) + d;
  const lora = layers * rank * (2 * (2 * d) + 2 * (d + kv));
  const prefixParams = 2 * layers * prefix * kv;
  const trainable = method === 'full' ? base : method === 'prefix' ? prefixParams : lora;
  const bytesCompute = precision === 'mixed' ? 2 : 4;
  const weights = method === 'full' ? base * bytesCompute
    : base * (method === 'qlora' ? 0.5 : bytesCompute) + trainable * 4;
  const gradients = trainable * (method === 'full' ? bytesCompute : 4);
  const master = method === 'full' && precision === 'mixed' ? trainable * 4 : 0;
  const states = optimizer === 'adam' ? trainable * 8 : 0;
  const effectiveTokens = tokens + (method === 'prefix' ? prefix : 0);
  // Modelo didáctico mínimo: una activación del tamaño del estado oculto por bloque.
  const activations = batch * effectiveTokens * d * bytesCompute * (checkpoint ? 1 : layers);
  const parts = [
    { label: tr("Pesos"), value: weights, color: 'var(--viz-1)' },
    { label: tr("Gradientes"), value: gradients, color: 'var(--viz-2)' },
    { label: tr("Copia maestra y optimizador"), value: master + states, color: 'var(--viz-3)' },
    { label: tr("Activaciones del modelo ideal"), value: activations, color: 'var(--viz-4)' },
  ];
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const scale = Math.max(8 * GIB, total);
  const reset = () => {
    setSize('large'); setMethod('full'); setPrecision('mixed'); setOptimizer('adam');
    setRank(16); setPrefix(32); setTokens(1024); setBatch(1); setCheckpoint(false);
  };
  return <Widget locale={locale} layout="bottom" hint={tr("Compara los componentes y observa cuándo el subtotal cruza los 8 GiB.")} onReset={reset} controls={<>
    <Select label={tr("Modelo")} value={size} onChange={v => setSize(v as Size)} options={Object.entries(MODELS).map(([value, x]) => ({ value, label: x.label }))} />
    <Select label={tr("Método")} value={method} onChange={v => setMethod(v as Method)} options={[
      { value: 'full', label: tr("Ajuste completo") }, { value: 'lora', label: 'LoRA' },
      { value: 'qlora', label: 'QLoRA ideal' }, { value: 'prefix', label: tr("Prefix tuning directo") },
    ]} />
    <Select label={tr("Precisión de cálculo")} value={precision} onChange={v => setPrecision(v as Precision)} options={[
      { value: 'mixed', label: tr("16 bits con copia maestra") }, { value: 'fp32', label: '32 bits' },
    ]} />
    <Select label={tr("Optimizador")} value={optimizer} onChange={v => setOptimizer(v as Optimizer)} options={[
      { value: 'adam', label: 'AdamW' }, { value: 'sgd', label: tr("SGD sin momento") },
    ]} />
    <Slider label={tr("Rango LoRA")} value={rank} min={1} max={64} step={1} onChange={setRank} format={v => String(v)} />
    <Slider label={tr("Longitud del prefijo")} value={prefix} min={4} max={128} step={4} onChange={setPrefix} format={v => String(v)} />
    <Slider label={tr("Longitud de secuencia")} value={tokens} min={256} max={4096} step={256} onChange={setTokens} format={v => String(v)} />
    <Slider label={tr("Microlote")} value={batch} min={1} max={4} step={1} onChange={setBatch} format={v => String(v)} />
    <Toggle label={tr("Modelo ideal con recomputación")} checked={checkpoint} onChange={setCheckpoint} />
  </>} readouts={<>
    <Readout label={tr("Parámetros base")} value={fmtCount(base)} />
    <Readout label={tr("Parámetros entrenables")} value={fmtCount(trainable)} />
    <Readout label={tr("Subtotal ideal")} value={fmtBytes(total)} emphasis />
    <Readout label={tr("Frente a 8 GiB")} value={total > 8 * GIB ? tr("Por encima") : tr("Por debajo")} />
  </>}>
    <div role="img" aria-label={`${en ? "Subtotal " : "Subtotal "}${fmtBytes(total)}${en ? " versus 8 GiB; " : " frente a 8 GiB; "}${parts.map(p => `${p.label}: ${fmtBytes(p.value)}`).join(', ')}.`} style={{ padding: '2rem 0 .5rem', position: 'relative' }}>
      <div style={{ position: 'relative', display: 'flex', height: 32, border: '1px solid var(--line-strong)', background: 'var(--viz-surface)' }}>
        {parts.map(p => <div key={p.label} style={{ width: `${100 * p.value / scale}%`, background: p.color }} />)}
        <div style={{ position: 'absolute', left: `${100 * 8 * GIB / scale}%`, top: -7, bottom: -7, width: 2, transform: 'translateX(-100%)', background: 'var(--ink)' }} />
        <span style={{ position: 'absolute', left: `${100 * 8 * GIB / scale}%`, top: -25, transform: 'translateX(-100%)', color: 'var(--ink)', whiteSpace: 'nowrap' }}>8 GiB</span>
      </div>
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem', fontSize: 'var(--text-sm)' }}>{parts.map(p => <span key={p.label}><span aria-hidden="true" style={{ color: p.color }}>● </span>{p.label}: {fmtBytes(p.value)}</span>)}</div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Modelo explícito: embeddings ligados y geometría Qwen2.5; LoRA en q, k, v y o; prefijo directo de claves y valores en cada capa. Los adaptadores y sus gradientes usan 32 bits. AdamW guarda dos momentos de 32 bits; SGD no lleva momento. El ajuste completo mixto añade copia maestra de 32 bits.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("La activación es solo un estado oculto por capa, o uno con recomputación ideal. No incluye otras activaciones, atención, buffers, fragmentación ni escalas de cuantización; 4 bits por peso es un límite ideal de QLoRA. Estar por debajo de 8 GiB no garantiza que el entrenamiento quepa. Compara con mediciones de tu implementación.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Geometría:")}{" "}<a href="https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/main/config.json">Qwen2.5 0.5B</a> {" "}{tr("y")}{" "}<a href="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct/blob/main/config.json">Qwen2.5 3B</a>.</p>
  </Widget>;
}
