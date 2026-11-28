import { useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Slider, Toggle, Widget, fmtBytes, fmtCount, num, type Vec2 } from '@/widgets/kit';

const FORWARD = 'var(--viz-1)';
const WEIGHT_GRAD = 'var(--viz-2)';
const INPUT_GRAD = 'var(--viz-5)';
const SAVED = 'var(--viz-3)';

type Layer = { input: number; output: number; forward: number; dw: number; dh: number; biasForward: number; biasBackward: number };

/** Compara el coste matricial por capa y la memoria de activaciones y parámetros de un MLP. */
export default function BackpropLedger({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [input, setInput] = useState(784);
  const [width, setWidth] = useState(1024);
  const [hidden, setHidden] = useState(2);
  const [output, setOutput] = useState(10);
  const [batch, setBatch] = useState(256);
  const [inputGradient, setInputGradient] = useState(false);
  const dims = [input, ...Array(hidden).fill(width) as number[], output];
  const layers: Layer[] = dims.slice(1).map((out, i) => {
    const f = 2 * batch * dims[i] * out;
    return { input: dims[i], output: out, forward: f, dw: f, dh: i === 0 && !inputGradient ? 0 : f,
      biasForward: batch * out, biasBackward: (batch - 1) * out };
  });
  const weights = layers.reduce((s, l) => s + l.input * l.output, 0);
  const biases = layers.reduce((s, l) => s + l.output, 0);
  const forward = layers.reduce((s, l) => s + l.forward, 0);
  const backward = layers.reduce((s, l) => s + l.dw + l.dh, 0);
  const biasForward = layers.reduce((s, l) => s + l.biasForward, 0);
  const biasBackward = layers.reduce((s, l) => s + l.biasBackward, 0);
  const activationBytes = 4 * batch * dims.slice(0, -1).reduce((s, d) => s + d, 0);
  const parameterBytes = 4 * (weights + biases);
  const maxLayer = Math.max(...layers.map(l => l.forward + l.dw + l.dh));
  const maxBytes = Math.max(activationBytes, parameterBytes);
  let cumulativeActual = 0;
  let cumulativeReference = 0;
  const actual: Vec2[] = [[0, 0]];
  const reference: Vec2[] = [[0, 0]];
  for (const [i, layer] of layers.entries()) {
    cumulativeActual += (layer.forward + layer.dw + layer.dh) / batch / 1e6;
    cumulativeReference += 3 * layer.forward / batch / 1e6;
    actual.push([i + 1, cumulativeActual]);
    reference.push([i + 1, cumulativeReference]);
  }

  return <Widget layout="bottom"
    hint={en ? 'Change the batch and dimensions. Enable the input gradient to compare the count with the 6N rule.' : 'Cambia el lote y las dimensiones. Activa el gradiente de entrada para comparar la cuenta con la regla 6N.'}
    onReset={() => { setInput(784); setWidth(1024); setHidden(2); setOutput(10); setBatch(256); setInputGradient(false); }}
    controls={<>
      <Slider label={en ? 'Input dimension' : 'Dimensión de entrada'} min={16} max={1024} step={16} value={input} onChange={setInput} />
      <Slider label={en ? 'Hidden width' : 'Anchura oculta'} min={32} max={2048} step={32} value={width} onChange={setWidth} />
      <Slider label={en ? 'Hidden layers' : 'Capas ocultas'} min={1} max={5} step={1} value={hidden} onChange={setHidden} />
      <Slider label={en ? 'Output dimension' : 'Dimensión de salida'} min={2} max={128} step={1} value={output} onChange={setOutput} />
      <Slider label={en ? 'Batch size' : 'Tamaño del lote'} min={1} max={512} step={1} value={batch} onChange={setBatch} />
      <Toggle label={en ? 'Calculate input gradient' : 'Calcular gradiente de la entrada'} checked={inputGradient} onChange={setInputGradient} />
    </>}
    readouts={<>
      <Readout label={en ? 'Weights N' : 'Pesos N'} value={fmtCount(weights)} />
      <Readout label={en ? 'Biases' : 'Sesgos'} value={fmtCount(biases)} />
      <Readout label={en ? 'Matrix forward per batch' : 'Forward matricial por lote'} value={fmtCount(forward)} color={FORWARD} />
      <Readout label={en ? 'Matrix backward per batch' : 'Backward matricial por lote'} value={fmtCount(backward)} color={WEIGHT_GRAD} />
      <Readout label={en ? 'Total matrix operations per example' : 'Total matricial por ejemplo'} value={fmtCount((forward + backward) / batch)} emphasis />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.5rem' }}>{en ? 'Network ' : 'Red '}{dims.join(' → ')}{en ? '. Bars show FLOPs per batch: a multiplication and an addition count as two. The horizontal scale is shared across layers.' : '. Las barras muestran FLOPs por lote: una multiplicación y una suma cuentan como dos. La escala horizontal es común a todas las capas.'}</p>
      <Legend items={[
        { label: 'Forward HW', color: FORWARD, kind: 'area' },
        { label: en ? 'Weight gradient' : 'Gradiente de pesos', color: WEIGHT_GRAD, kind: 'area' },
        { label: en ? 'Layer input gradient' : 'Gradiente de entrada de la capa', color: INPUT_GRAD, kind: 'area' },
      ]} />
      <div style={{ display: 'grid', gap: '0.65rem', margin: '0.6rem 0 1rem' }}>
        {layers.map((l, i) => <div key={i}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem', fontSize: 'var(--text-sm)' }}>
            <strong style={{ color: 'var(--ink)' }}>{en ? 'Layer' : 'Capa'} {i + 1}: {l.input} × {l.output}</strong>
            <span>Forward {fmtCount(l.forward)} · dW {fmtCount(l.dw)} · dH {fmtCount(l.dh)}</span>
          </div>
          <div role="img" aria-label={en ? `Layer ${i + 1}: forward ${l.forward}, weight gradient ${l.dw}, input gradient ${l.dh} FLOPs` : `Capa ${i + 1}: forward ${l.forward}, gradiente de pesos ${l.dw}, gradiente de entrada ${l.dh} FLOPs`} style={{ display: 'flex', height: '1rem', marginTop: '0.2rem', background: 'var(--surface-2)', borderRadius: '0.2rem', overflow: 'hidden' }}>
            {[{ value: l.forward, color: FORWARD }, { value: l.dw, color: WEIGHT_GRAD }, { value: l.dh, color: INPUT_GRAD }].map((p, j) => <div key={j} style={{ width: `${100 * p.value / maxLayer}%`, background: p.color }} />)}
          </div>
        </div>)}
      </div>
      <strong style={{ color: 'var(--ink)' }}>{en ? 'Millions of cumulative matrix FLOPs per example' : 'Millones de FLOPs matriciales acumulados por ejemplo'}</strong>
      <Legend items={[
        { label: en ? 'Selected count' : 'Cuenta elegida', color: WEIGHT_GRAD, kind: 'line' },
        { label: en ? '6N reference' : 'Referencia 6N', color: 'var(--ink-2)', kind: 'dash' },
      ]} />
      <Plot x={[0, layers.length + 0.1]} y={[0, cumulativeReference * 1.12]} xStep={1} equal={false} height={240} grid="major" margin={{ bottom: 30, left: 60, right: 15, top: 12 }} xLabel={en ? 'layers' : 'capas'} ariaLabel={en ? 'Cumulative cost per example and reference of six times the number of weights' : 'Coste acumulado por ejemplo y referencia seis veces el número de pesos'}>
        <Curve points={reference} color="var(--ink-2)" width={1.5} dashed />
        <Curve points={actual} color={WEIGHT_GRAD} width={2.5} />
        {actual.slice(1).map((p, i) => <PointMark key={i} at={p} color={WEIGHT_GRAD} r={3.5} />)}
      </Plot>
      <p style={{ margin: '0.3rem 0 0.8rem', fontSize: 'var(--text-sm)' }}>{en ? 'In each layer, forward and dW cost 2B × input × output; dH costs the same if calculated. The 6N reference includes all three products in every layer. If the input does not need a gradient, dH for the first layer is omitted. Only matrix multiplications are counted, not biases or other operations.' : 'En cada capa, forward y dW cuestan 2B × entrada × salida; dH cuesta lo mismo si se calcula. La referencia 6N incluye los tres productos en todas las capas. Si la entrada no necesita gradiente, se omite dH de la primera capa. Solo se cuentan multiplicaciones matriciales, no sesgos ni otros operadores.'}</p>
      <strong style={{ color: 'var(--ink)' }}>{en ? 'Simplified model memory, float32' : 'Memoria del modelo simplificado, float32'}</strong>
      <div style={{ display: 'grid', gap: '0.55rem', margin: '0.5rem 0' }}>
        {[{ label: en ? 'Stored input and hidden activations' : 'Entrada y activaciones ocultas guardadas', bytes: activationBytes, color: SAVED }, { label: en ? 'Weights and biases' : 'Pesos y sesgos', bytes: parameterBytes, color: FORWARD }].map(item => <div key={item.label}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem', fontSize: 'var(--text-sm)' }}><span>{item.label}</span><strong style={{ color: 'var(--ink)' }}>{fmtBytes(item.bytes)}</strong></div>
          <div style={{ height: '0.75rem', background: 'var(--surface-2)', borderRadius: '0.2rem', overflow: 'hidden', marginTop: '0.2rem' }}><div style={{ width: `${100 * item.bytes / maxBytes}%`, height: '100%', background: item.color }} /></div>
        </div>)}
      </div>
      <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'Store H₀ and hidden outputs H₁,…,H' : 'Se guardan H₀ y las salidas ocultas H₁,…,H'}{hidden}: {num(batch, 0)} × ({dims.slice(0, -1).join(' + ')}) × 4 bytes. {en ? 'Input data are counted even if they may exist before the forward pass. Weights and biases occupy ' : 'Se cuentan los datos de entrada aunque puedan existir antes del forward. Los pesos y sesgos ocupan '}(N + {biases}) × 4 bytes. {en ? 'Excludes logits, loss, additional masks or preactivations, gradients, optimizer and temporaries: this is not peak memory.' : 'No incluye logits, pérdida, máscaras o preactivaciones adicionales, gradientes, optimizador ni temporales: no es memoria pico.'}</p>
      <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'Biases separately: ' : 'Sesgos por separado: '}{fmtCount(biasForward)}{en ? ' additions when adding them in the forward pass and ' : ' sumas al añadirlos en forward y '}{fmtCount(biasBackward)}{en ? ' additions to reduce dB over the batch, assuming B−1 additions per component. These are excluded from the plot and 6N. Activation, loss and update costs are also excluded.' : ' sumas para reducir dB en el lote, suponiendo B−1 sumas por componente. No se incluyen en la gráfica ni en 6N. El coste de activaciones, pérdida y actualización tampoco se incluye.'}</p>
    </div>
  </Widget>;
}
