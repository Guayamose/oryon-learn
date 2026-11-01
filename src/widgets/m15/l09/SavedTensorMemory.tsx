import { useState } from 'react';
import { Readout, Segmented, Slider, Toggle, Widget, fmtBytes, num } from '@/widgets/kit';

type Activation = 'relu' | 'tanh' | 'sigmoid' | 'gelu';
type Storage = 'input' | 'output' | 'mask';
type Layer = { activation: Activation; storage: Storage };
const DEFAULT: Layer[] = Array.from({ length: 4 }, () => ({ activation: 'relu', storage: 'mask' }));
const initialLayers = () => DEFAULT.map(layer => ({ ...layer }));
const names: Record<Activation, string> = { relu: 'ReLU', tanh: 'tanh', sigmoid: 'sigmoide', gelu: 'GELU' };

/** La entrada de cada Linear se conserva para dW; las salidas compartidas no se duplican. */
export default function SavedTensorMemory() {
  const [depth, setDepth] = useState(2);
  const [width, setWidth] = useState(256);
  const [batch, setBatch] = useState(1);
  const [packed, setPacked] = useState(false);
  const [layers, setLayers] = useState(initialLayers);
  const active = layers.slice(0, depth);
  const linearBytes = 4 * batch * (784 + depth * width);
  const rows = active.map((layer, i) => {
    const n = batch * width;
    // La salida siempre está disponible porque la Linear siguiente la guarda.
    const valid = layer.activation !== 'gelu' || layer.storage === 'input';
    // La salida de la activación es la entrada que ya guarda la siguiente Linear.
    const extra = layer.storage === 'input' ? 4 * n : layer.storage === 'output' ? 0 : packed ? Math.ceil(n / 8) : n;
    const reason = layer.storage === 'input'
      ? 'La preactivación permite calcular la derivada local.'
      : layer.storage === 'output'
        ? layer.activation === 'gelu'
          ? 'GELU no es inyectiva: la salida sola no identifica su derivada.'
          : layer.activation === 'relu'
            ? 'Con derivada cero en el origen, salida > 0 recupera la máscara.'
            : 'La derivada se calcula a partir de la salida.'
        : layer.activation === 'relu'
          ? 'La máscara de signo determina la derivada con el convenio elegido en cero.'
          : layer.activation === 'gelu'
            ? 'Ni la máscara ni la salida ya guardada identifican la derivada de GELU.'
            : 'La salida ya retenida por la siguiente Linear determina la derivada; la máscara es redundante.';
    return { ...layer, index: i, valid, extra, reason };
  });
  const extraBytes = rows.reduce((sum, row) => sum + row.extra, 0);
  const total = linearBytes + extraBytes;
  const invalid = rows.filter(row => !row.valid).length;
  const max = 4 * batch * (784 + 2 * depth * width);
  function update(index: number, change: Partial<Layer>) {
    setLayers(previous => previous.map((layer, i) => i === index ? { ...layer, ...change } : layer));
  }
  function reset() { setDepth(2); setWidth(256); setBatch(1); setPacked(false); setLayers(initialLayers()); }

  return <Widget layout="bottom"
    hint="Cambia la activación y lo que guarda cada capa. Compara bytes y comprueba si la información basta para el backward."
    onReset={reset}
    controls={<>
      <Slider label="Capas ocultas" min={1} max={4} step={1} value={depth} onChange={setDepth} />
      <Slider label="Anchura oculta" min={64} max={512} step={64} value={width} onChange={setWidth} />
      <Slider label="Ejemplos por lote" min={1} max={128} step={1} value={batch} onChange={setBatch} />
      <Toggle label="Empaquetar máscaras a un bit" checked={packed} onChange={setPacked} />
    </>}
    readouts={<>
      <Readout label="Activaciones guardadas" value={fmtBytes(total)} />
      <Readout label="Bytes por ejemplo" value={num(total / batch, 2)} />
      <Readout label="Políticas insuficientes" value={String(invalid)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', lineHeight: 1.5 }}>Red 784 → {Array(depth).fill(width).join(' → ')} → 10. Cada Linear guarda su entrada float32 para calcular el gradiente de pesos. Una salida guardada por la activación comparte el mismo array con la entrada de la siguiente Linear y se cuenta una sola vez.</p>
      <div style={{ display: 'grid', gap: '0.8rem' }}>
        {rows.map(row => <div key={row.index} style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '0.5rem', padding: '0.7rem' }}>
          <strong style={{ color: 'var(--ink)' }}>Capa oculta {row.index + 1}</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 17rem), 1fr))', gap: '0.5rem', marginTop: '0.5rem' }}>
            <Segmented<Activation> label="Activación" value={row.activation} onChange={activation => update(row.index, { activation })} options={[
              { value: 'relu', label: 'ReLU' }, { value: 'tanh', label: 'tanh' }, { value: 'sigmoid', label: 'sigmoide' }, { value: 'gelu', label: 'GELU' },
            ]} />
            <Segmented<Storage> label="Guardar para backward" value={row.storage} onChange={storage => update(row.index, { storage })} options={[
              { value: 'input', label: 'Entrada' }, { value: 'output', label: 'Salida' }, { value: 'mask', label: 'Máscara' },
            ]} />
          </div>
          <p role={!row.valid ? 'alert' : undefined} style={{ color: 'var(--ink-2)', borderLeft: row.valid ? undefined : '3px solid var(--viz-5)', paddingLeft: row.valid ? undefined : '0.55rem', fontSize: '0.8rem', margin: '0.55rem 0 0', lineHeight: 1.45 }}>
            {row.valid ? 'Suficiente' : 'Insuficiente'} para {names[row.activation]}. {row.reason} Memoria adicional: {fmtBytes(row.extra)}.
          </p>
        </div>)}
      </div>
      <div style={{ marginTop: '0.9rem' }}>
        <strong style={{ color: 'var(--ink)' }}>Desglose de memoria guardada</strong>
        <div role="img" aria-label={`Entradas de las capas lineales: ${linearBytes} bytes; información adicional de activaciones: ${extraBytes} bytes.`} style={{ display: 'flex', height: '1.1rem', background: 'var(--surface-2)', borderRadius: '0.3rem', overflow: 'hidden', margin: '0.45rem 0' }}>
          <div style={{ width: `${100 * linearBytes / max}%`, background: 'var(--viz-1)' }} />
          <div style={{ width: `${100 * extraBytes / max}%`, background: 'var(--viz-3)' }} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.8rem' }}>
          <span><span aria-hidden="true" style={{ color: 'var(--viz-1)' }}>■</span> Entradas de Linear: {fmtBytes(linearBytes)}</span>
          <span><span aria-hidden="true" style={{ color: 'var(--viz-3)' }}>■</span> Información adicional: {fmtBytes(extraBytes)}</span>
        </div>
      </div>
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, marginBottom: 0 }}>
        Se cuentan arrays float32 y, para máscaras, un byte por elemento o bits empaquetados con redondeo al byte por capa. El empaquetado es una representación explícita, no una garantía de NumPy o de un framework. La cuenta supone que las matrices de pesos están disponibles y que los arrays guardados no se modifican in-place; excluye parámetros, gradientes, temporales y pico real. Sin recomputación, una elección insuficiente no permite el backward general.
      </p>
    </div>
  </Widget>;
}
