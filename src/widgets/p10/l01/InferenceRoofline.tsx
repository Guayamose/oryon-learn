import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Segment, PointMark, Legend, num, r2, useNarrow } from '@/widgets/kit';

const INITIAL = { d: 4096, batch: 1, prompt: 512, bits: '16', bandwidth: 272, compute: 15.1 };
const X: [number, number] = [-0.5, 4];
const Y: [number, number] = [-1.5, 2.4];

/** Compara el techo ideal de un producto d×d durante prefill y decodificación, sin simular mediciones. */
export default function InferenceRoofline({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [d, setD] = useState(INITIAL.d);
  const [batch, setBatch] = useState(INITIAL.batch);
  const [prompt, setPrompt] = useState(INITIAL.prompt);
  const [bits, setBits] = useState(INITIAL.bits);
  const [bandwidth, setBandwidth] = useState(INITIAL.bandwidth);
  const [compute, setCompute] = useState(INITIAL.compute);
  const narrow = useNarrow();

  // Y=XW: una lectura de W, una de X y una escritura de Y, con activaciones de 2 bytes.
  // Cada multiplicación-acumulación cuenta como dos FLOP. No se incluyen escalas ni caché KV.
  const weightBytes = Number(bits) / 8;
  const intensity = (n: number) => (2 * n * d * d) / (weightBytes * d * d + 4 * n * d);
  const decode = intensity(batch);
  const prefill = intensity(batch * prompt);
  // GB/s × FLOP/byte / 1000 = TFLOP/s.
  const roof = (i: number) => Math.min((bandwidth * i) / 1000, compute);
  const knee = (compute * 1000) / bandwidth;
  const log = (n: number) => r2(Math.log10(n));
  const reset = () => {
    setD(INITIAL.d); setBatch(INITIAL.batch); setPrompt(INITIAL.prompt);
    setBits(INITIAL.bits); setBandwidth(INITIAL.bandwidth); setCompute(INITIAL.compute);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Aumenta el lote y después la longitud del prompt. Compara cada intensidad con el punto de cruce de los techos.", "Increase the batch, then the prompt length. Compare each intensity with the roofline intersection.")}
      controls={<>
        <Slider label={tr("Dimensión de la matriz d", "Matrix dimension d")} value={d} min={1024} max={8192} step={512} onChange={setD} format={(v) => String(v)} />
        <Slider label={tr("Lote de secuencias B", "Sequence batch B")} value={batch} min={1} max={64} step={1} onChange={setBatch} format={(v) => String(v)} />
        <Slider label={tr("Tokens del prompt P", "Prompt tokens P")} value={prompt} min={32} max={1024} step={32} onChange={setPrompt} format={(v) => String(v)} />
        <Segmented label={tr("Bits por peso", "Bits per weight")} value={bits} onChange={setBits} options={[{ value: '16', label: '16' }, { value: '8', label: '8' }, { value: '4', label: '4' }]} />
        <Slider label={tr("Ancho de banda supuesto (GB/s)", "Assumed bandwidth (GB/s)")} value={bandwidth} min={100} max={500} step={1} onChange={setBandwidth} format={(v) => String(v)} />
        <Slider label={tr("Techo de cómputo supuesto (TFLOP/s)", "Assumed compute ceiling (TFLOP/s)")} value={compute} min={5} max={100} step={0.1} onChange={setCompute} format={(v) => num(v, 1)} />
      </>}
      readouts={<>
        <Readout label={tr("Cruce de techos", "Roofline intersection")} value={`${num(knee, 1)} FLOP/byte`} />
        <Readout label={tr("Decodificación: intensidad", "Decoding: intensity")} value={`${num(decode, 2)} FLOP/byte`} color="var(--viz-1)" />
        <Readout label={tr("Decodificación: techo", "Decoding: ceiling")} value={`${num(roof(decode), 2)} TFLOP/s (${decode < knee ? tr("memoria", "memory") : tr("cómputo", "compute")})`} />
        <Readout label={tr("Prefill: intensidad", "Prefill: intensity")} value={`${num(prefill, 2)} FLOP/byte`} color="var(--viz-2)" />
        <Readout label={tr("Prefill: techo", "Prefill: ceiling")} value={`${num(roof(prefill), 2)} TFLOP/s (${prefill < knee ? tr("memoria", "memory") : tr("cómputo", "compute")})`} />
      </>}
    >
      <Plot x={X} y={Y} equal={false} height={narrow ? 260 : 330} xStep={1} yStep={1}
        xLabel={tr("log₁₀ intensidad (FLOP/byte)", "log₁₀ intensity (FLOP/byte)")} yLabel={tr("log₁₀ rendimiento (TFLOP/s)", "log₁₀ performance (TFLOP/s)")}
        margin={{ left: 52, bottom: 48, top: 16, right: 16 }}
        ariaLabel={tr("Techo roofline ideal y cotas para una matriz durante prefill y decodificación", "Ideal roofline and bounds for one matrix during prefill and decoding")}>
        <Segment from={[X[0], log(roof(10 ** X[0]))]} to={[log(knee), log(compute)]} color="var(--ink-2)" width={2} />
        <Segment from={[log(knee), log(compute)]} to={[X[1], log(compute)]} color="var(--ink-2)" width={2} />
        <Segment from={[log(decode), Y[0]]} to={[log(decode), log(roof(decode))]} color="var(--viz-1)" width={1} dashed opacity={0.7} />
        <Segment from={[log(prefill), Y[0]]} to={[log(prefill), log(roof(prefill))]} color="var(--viz-2)" width={1} dashed opacity={0.7} />
        <PointMark at={[log(decode), log(roof(decode))]} color="var(--viz-1)" r={6} />
        <PointMark at={[log(prefill), log(roof(prefill))]} color="var(--viz-2)" r={6} />
      </Plot>
      <Legend items={[
        { label: tr("Techo ideal", "Ideal ceiling"), color: 'var(--ink-2)', kind: 'line' },
        { label: tr("Decodificación, B filas", "Decoding, B rows"), color: 'var(--viz-1)', kind: 'dot' },
        { label: tr("Prefill, B × P filas", "Prefill, B × P rows"), color: 'var(--viz-2)', kind: 'dot' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        {tr("\n        Modelo ideal para Y = XW con W de d × d: 2nd² FLOP y (bits/8)d² + 4nd bytes, con n filas y activaciones de 16 bits. Los puntos son cotas, no medidas. Se omiten otros operadores, caché KV, escalas de cuantización y tráfico adicional. El techo inicial de 15.1 TFLOP/s ilustra FP32 en núcleos CUDA, no Tensor Cores; ambos techos son ajustables.\n      ", "\n        Ideal Y = XW model with d × d W: 2nd² FLOPs and (bits/8)d² + 4nd bytes, with n rows and 16-bit activations. The points are bounds, not measurements. Other operators, KV cache, quantization scales and additional traffic are omitted. The initial 15.1 TFLOP/s ceiling illustrates FP32 on CUDA cores, not Tensor Cores; both ceilings are adjustable.\n      ")}</p>
    </Widget>
  );
}
