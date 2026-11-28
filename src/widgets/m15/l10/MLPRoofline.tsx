import { useState } from 'react';
import { Widget, Slider, Select, Readout, Plot, Curve, PointMark, Legend, fmtCount, fmtTime, num, pct, type Vec2 } from '@/widgets/kit';

type Phase = 'forward' | 'pesos' | 'activaciones';
type Matmul = { id: string; name: string; phase: Phase; m: number; k: number; n: number; flops: number; bytes: number; intensity: number };

/** Cuenta 2 FLOPs por multiplicación y suma, una lectura de cada operando y una escritura de salida. */
function matmul(id: string, name: string, phase: Phase, m: number, k: number, n: number, bytesPerElement: number): Matmul {
  const flops = 2 * m * k * n;
  const bytes = bytesPerElement * (m * k + k * n + m * n);
  return { id, name, phase, m, k, n, flops, bytes, intensity: flops / bytes };
}

/** Tres capas densas; no se calcula gradiente de los datos de entrada. */
function mlp(batch: number, width: number, bytesPerElement: number, en: boolean): Matmul[] {
  const dimensions = [784, width, width, 10];
  const result: Matmul[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const dIn = dimensions[layer], dOut = dimensions[layer + 1], l = layer + 1;
    result.push(matmul('f' + l, (en ? 'Forward, layer ' : 'Forward, capa ') + l, 'forward', batch, dIn, dOut, bytesPerElement));
    result.push(matmul('w' + l, (en ? 'Weight gradient, layer ' : 'Gradiente de pesos, capa ') + l, 'pesos', dIn, batch, dOut, bytesPerElement));
    if (layer > 0) result.push(matmul('x' + l, (en ? 'Activation gradient, layer ' : 'Gradiente de activación, capa ') + l, 'activaciones', batch, dOut, dIn, bytesPerElement));
  }
  return result;
}

export default function MLPRoofline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [batch, setBatch] = useState(512);
  const [width, setWidth] = useState(1024);
  const [peak, setPeak] = useState(20);
  const [bandwidth, setBandwidth] = useState(200);
  const [precision, setPrecision] = useState<'2' | '4'>('2');
  const [chosen, setChosen] = useState('f2');
  const ops = mlp(batch, width, Number(precision), en);
  const item = ops.find(op => op.id === chosen)!;
  const roof = (intensity: number) => Math.min(peak, bandwidth * intensity / 1000);
  const knee = 1000 * peak / bandwidth;
  const totalFlops = ops.reduce((s, op) => s + op.flops, 0);
  // Suma de los tiempos ideales por matmul; se excluye todo el trabajo no matricial.
  const time = ops.reduce((s, op) => s + op.flops / (roof(op.intensity) * 1e12), 0);
  const utilization = totalFlops / (time * peak * 1e12);
  const xMin = Math.floor(Math.log10(Math.min(knee, ...ops.map(op => op.intensity)))) - 1;
  const xMax = Math.ceil(Math.log10(Math.max(knee, ...ops.map(op => op.intensity)))) + 1;
  const yMin = Math.floor(Math.log10(roof(10 ** xMin))) - 0.3;
  const yMax = Math.log10(peak) + 0.35;
  const roofPoints: Vec2[] = [xMin, Math.log10(knee), xMax].map(x => [x, Math.log10(roof(10 ** x))]);
  const color: Record<Phase, string> = { forward: 'var(--viz-1)', pesos: 'var(--viz-2)', activaciones: 'var(--viz-3)' };
  const radius: Record<Phase, number> = { forward: 8, pesos: 6, activaciones: 4 };

  return <Widget layout="bottom"
    hint={en ? 'Change batch size, width, and assumed hardware; select a multiplication to examine its dimensions.' : 'Cambia lote, anchura y hardware supuesto; selecciona una multiplicación para examinar sus dimensiones.'}
    onReset={() => { setBatch(512); setWidth(1024); setPeak(20); setBandwidth(200); setPrecision('2'); setChosen('f2'); }}
    controls={<>
      <Slider label={en ? 'Batch B' : 'Lote B'} value={batch} min={16} max={4096} step={16} onChange={setBatch} format={fmtCount} />
      <Slider label={en ? 'Width h' : 'Anchura h'} value={width} min={256} max={8192} step={256} onChange={setWidth} format={fmtCount} />
      <Slider label={en ? 'Assumed peak (TFLOP/s)' : 'Pico supuesto (TFLOP/s)'} value={peak} min={1} max={200} step={1} onChange={setPeak} />
      <Slider label={en ? 'Assumed bandwidth (GB/s)' : 'Ancho de banda supuesto (GB/s)'} value={bandwidth} min={20} max={2000} step={10} onChange={setBandwidth} />
      <Select label={en ? 'Bytes per element' : 'Bytes por elemento'} value={precision} onChange={setPrecision} options={[{ value: '2', label: en ? '2 bytes, e.g. BF16' : '2 bytes, por ejemplo BF16' }, { value: '4', label: en ? '4 bytes, e.g. FP32' : '4 bytes, por ejemplo FP32' }]} />
      <Select label={en ? 'Selected multiplication' : 'Multiplicación seleccionada'} value={chosen} onChange={setChosen} options={ops.map(op => ({ value: op.id, label: op.name }))} />
    </>}
    readouts={<>
      <Readout label={en ? 'Selected intensity' : 'Intensidad de la selección'} value={num(item.intensity, 2) + ' FLOP/byte'} />
      <Readout label={en ? 'Ideal step throughput' : 'Rendimiento ideal del paso'} value={fmtCount(batch / time) + (en ? ' examples/s' : ' ej./s')} emphasis />
      <Readout label={en ? 'Ideal fraction of peak' : 'Fracción ideal del pico'} value={pct(utilization)} />
      <Readout label={en ? 'Ideal matmul time' : 'Tiempo ideal de matmul'} value={fmtTime(time)} />
    </>}
  >
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginBottom: '0.5rem' }}>
      MLP 784-h-h-10. {en ? 'The roof and points are ' : 'El techo y los puntos son '}<strong style={{ color: 'var(--ink)' }}>{en ? 'an ideal model, not a measurement' : 'un modelo ideal, no una medición'}</strong>. {en ? 'Initial hardware values are illustrative assumptions: enter values from your specification.' : 'Los valores iniciales de hardware son supuestos ilustrativos: introduce los de tu ficha técnica.'}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0' }}>{en ? 'Vertical axis: log₁₀ of ideal performance in TFLOP/s' : 'Eje vertical: log₁₀ del rendimiento ideal en TFLOP/s'}</div>
    <Plot x={[xMin, xMax]} y={[yMin, yMax]} equal={false} height={290} grid="major" xStep={1} yStep={1} margin={{ top: 8, right: 12, bottom: 28, left: 40 }} ariaLabel={en ? 'Roofline model: logarithms of arithmetic intensity and ideal performance' : 'Modelo roofline: logaritmos de intensidad aritmética y rendimiento ideal'}>
      <Curve points={roofPoints} color="var(--ink-2)" width={2} />
      {ops.map(op => <PointMark key={op.id} at={[Math.log10(op.intensity), Math.log10(roof(op.intensity))]} color={color[op.phase]} r={radius[op.phase]} />)}
      <PointMark at={[Math.log10(item.intensity), Math.log10(roof(item.intensity))]} color="var(--ink)" r={10} hollow />
    </Plot>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', textAlign: 'center' }}>{en ? 'Horizontal axis: log₁₀ of intensity in FLOP/byte' : 'Eje horizontal: log₁₀ de intensidad en FLOP/byte'}</div>
    <Legend items={[
      { label: 'Forward', color: color.forward, kind: 'dot' },
      { label: en ? 'Weight gradient' : 'Gradiente de pesos', color: color.pesos, kind: 'dot' },
      { label: en ? 'Activation gradient' : 'Gradiente de activación', color: color.activaciones, kind: 'dot' },
      { label: en ? 'Ideal roof' : 'Techo ideal', color: 'var(--ink-2)', kind: 'line' },
    ]} />
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginTop: '0.6rem' }}>
      <strong style={{ color: 'var(--ink)' }}>{item.name}:</strong> ({fmtCount(item.m)} × {fmtCount(item.k)}) · ({fmtCount(item.k)} × {fmtCount(item.n)}); {fmtCount(item.flops)} FLOP {en ? 'and' : 'y'} {fmtCount(item.bytes)} {en ? 'ideal bytes. Roof' : 'bytes ideales. Techo'}: {num(roof(item.intensity), 2)} TFLOP/s; {item.intensity < knee ? (en ? 'bandwidth-limited' : 'limitado por ancho de banda') : (en ? 'compute-limited' : 'limitado por cómputo')} {en ? 'in this model. Crossover' : 'en este modelo. Punto de inflexión'}: {num(knee, 2)} FLOP/byte.
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.6rem' }}>
      {en ? 'For (m × k) · (k × n) we count 2mkn FLOP and ' : 'Para (m × k) · (k × n) contamos 2mkn FLOP y '}{precision}(mk + kn + mn) {en ? 'bytes: one read per operand and one result write. Points from a layer coincide because its three matmuls permute m, k, and n; the outer circle marks selection. Ideal times for 3 forward passes, 3 weight gradients, and 2 activation gradients are summed, without differentiating the input.' : 'bytes: una lectura de cada operando y una escritura del resultado. Los puntos de una misma capa coinciden porque sus tres matmul permutan m, k y n; el círculo exterior marca la selección. Se suman los tiempos ideales de 3 forward, 3 gradientes de pesos y 2 de activaciones, sin derivar la entrada.'}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.4rem' }}>
      {en ? 'This prediction excludes biases, activations, loss, optimizer, communication, and launches. It assumes the specified traffic and roof performance for each matmul; caches, effective precision, and other costs can change the result. The fraction is a model estimate, not measured GPU utilization.' : 'Esta predicción excluye sesgos, activaciones, pérdida, optimizador, comunicación y lanzamientos. Supone el tráfico indicado y rendimiento igual al techo en cada matmul; cachés, precisión efectiva y otros costes pueden cambiar el resultado. La fracción es una estimación del modelo, no utilización medida de la GPU.'}
    </div>
  </Widget>;
}
