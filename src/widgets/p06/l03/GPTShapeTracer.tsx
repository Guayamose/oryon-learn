import { useState } from 'react';
import { Widget, Slider, Select, Readout, Button, fmtCount } from '@/widgets/kit';

const VOCAB = 50257;
const CONTEXT = 1024;
type Dimension = '64' | '128' | '256' | '384' | '768';
type Stage = { title: string; shape: string; parameters: number; flops: number; description: string; block?: boolean };

export default function GPTShapeTracer() {
  const [dimension, setDimension] = useState<Dimension>('768');
  const [heads, setHeads] = useState(12);
  const [layers, setLayers] = useState(12);
  const [batch, setBatch] = useState(1);
  const [tokens, setTokens] = useState(128);
  const [stage, setStage] = useState(3);
  const d = Number(dimension), h = heads, t = tokens, b = batch;
  const headSize = d / h;
  const quadratic = b * t * t * d;
  const linear = b * t * d * d;
  const stages: Stage[] = [
    { title: 'IDs', shape: `${b} × ${t}`, parameters: 0, flops: 0, description: 'Un entero por posición, sin dimensiones de canal.' },
    { title: 'Embeddings', shape: `${b} × ${t} × ${d}`, parameters: (VOCAB + CONTEXT) * d, flops: 0, description: 'Se suman embedding de token y de posición. El conteo de FLOPs de multiplicaciones matriciales no incluye búsqueda ni sumas.' },
    { title: 'Norma 1', shape: `${b} × ${t} × ${d}`, parameters: 2 * d, flops: 0, block: true, description: 'LayerNorm anterior a la atención; escala y sesgo aportan 2d parámetros por bloque.' },
    { title: 'Q, K, V', shape: `3 × ${b} × ${h} × ${t} × ${headSize}`, parameters: 3 * d * d + 3 * d, flops: 6 * linear, block: true, description: 'Una proyección de d a 3d produce Q, K y V. Cada cabeza tiene d/h canales.' },
    { title: 'Puntuaciones', shape: `${b} × ${h} × ${t} × ${t}`, parameters: 0, flops: 2 * quadratic, block: true, description: 'Q por K transpuesta. Se enmascara el futuro antes de softmax; aquí se cuenta el producto denso completo.' },
    { title: 'Mezcla de V', shape: `${b} × ${t} × ${d}`, parameters: 0, flops: 2 * quadratic, block: true, description: 'Cada cabeza multiplica sus pesos causales por V; las cabezas se concatenan.' },
    { title: 'Proyección', shape: `${b} × ${t} × ${d}`, parameters: d * d + d, flops: 2 * linear, block: true, description: 'Proyección de atención de d a d. El resultado se suma al flujo residual.' },
    { title: 'Norma 2', shape: `${b} × ${t} × ${d}`, parameters: 2 * d, flops: 0, block: true, description: 'La segunda LayerNorm prepara el flujo residual para el MLP.' },
    { title: 'MLP entrada', shape: `${b} × ${t} × ${4 * d}`, parameters: 4 * d * d + 4 * d, flops: 8 * linear, block: true, description: 'Primera proyección del MLP: de d a 4d; la activación no se incluye en el cálculo de FLOPs.' },
    { title: 'MLP salida', shape: `${b} × ${t} × ${d}`, parameters: 4 * d * d + d, flops: 8 * linear, block: true, description: 'Segunda proyección: de 4d a d. Su salida vuelve a sumarse al flujo residual.' },
    { title: 'Norma final', shape: `${b} × ${t} × ${d}`, parameters: 2 * d, flops: 0, description: 'Tras repetir el bloque L veces, una LayerNorm final normaliza el flujo.' },
    { title: 'Logits', shape: `${b} × ${t} × ${VOCAB}`, parameters: 0, flops: 2 * b * t * d * VOCAB, description: 'La proyección usa la traspuesta de los embeddings de token: no añade una segunda matriz de parámetros.' },
  ];
  const selected = stages[stage];
  const blockParams = 12 * d * d + 13 * d;
  const embedParams = (VOCAB + CONTEXT) * d;
  const totalParams = embedParams + layers * blockParams + 2 * d;
  const totalFlops = layers * (24 * linear + 4 * quadratic) + 2 * b * t * d * VOCAB;
  const headOptions = [1, 2, 4, 8, 12, 16].filter(x => d % x === 0).map(x => ({ value: String(x), label: String(x) }));

  return <Widget layout="bottom"
    hint="Avanza por el trazado y cambia d, cabezas, capas y longitud. Observa qué formas y costes cambian, y cuáles no."
    onReset={() => { setDimension('768'); setHeads(12); setLayers(12); setBatch(1); setTokens(128); setStage(3); }}
    controls={<>
      <Select label="Dimensión d" value={dimension} onChange={value => { setDimension(value); if (Number(value) % heads !== 0) setHeads(4); }} options={[
        { value: '64', label: '64' }, { value: '128', label: '128' }, { value: '256', label: '256' }, { value: '384', label: '384' }, { value: '768', label: '768' },
      ]} />
      <Select label="Cabezas h" value={String(heads)} onChange={value => setHeads(Number(value))} options={headOptions} />
      <Slider label="Capas L" min={1} max={24} step={1} value={layers} onChange={setLayers} />
      <Slider label="Lote B" min={1} max={8} step={1} value={batch} onChange={setBatch} />
      <Slider label="Longitud T" min={1} max={1024} step={1} value={tokens} onChange={setTokens} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <Button onClick={() => setStage(stage - 1)} disabled={stage === 0}>← Paso anterior</Button>
        <Button onClick={() => setStage(stage + 1)} disabled={stage === stages.length - 1}>Paso siguiente →</Button>
      </div>
    </>}
    readouts={<>
      <Readout label="Forma actual" value={selected.shape} />
      <Readout label={selected.block ? 'Parámetros de la operación por bloque' : 'Parámetros nuevos de la operación'} value={fmtCount(selected.parameters)} />
      <Readout label="FLOPs matriciales de esta operación" value={fmtCount(selected.flops)} />
      <Readout label="Parámetros totales únicos" value={`${totalParams}`} />
      <Readout label="FLOPs matriciales de toda la pasada" value={fmtCount(totalFlops)} />
    </>}
  >
    <div style={{ minWidth: 0, color: 'var(--ink)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }} aria-label="Pasos del trazado">
        {stages.map((item, i) => <button key={item.title} type="button" aria-pressed={i === stage} onClick={() => setStage(i)} style={{ border: `1px solid ${i === stage ? 'var(--viz-1)' : 'var(--ink-3)'}`, background: i === stage ? 'var(--surface-2)' : 'var(--surface)', color: 'var(--ink)', borderRadius: '0.35rem', padding: '0.38rem 0.5rem', fontWeight: i === stage ? 700 : 400, cursor: 'pointer' }}>{i + 1}. {item.title}</button>)}
      </div>
      <div style={{ marginTop: '0.9rem', borderLeft: '4px solid var(--viz-1)', padding: '0.1rem 0.8rem', minWidth: 0 }}>
        <p><strong>{selected.title}</strong>{selected.block ? ' · un bloque de L' : ''}</p>
        <p style={{ overflowWrap: 'anywhere' }}>Forma: <strong>{selected.shape}</strong></p>
        <p>{selected.description}</p>
      </div>
      <div aria-label="Distribución de parámetros" style={{ display: 'flex', height: '0.7rem', borderRadius: '0.3rem', overflow: 'hidden', marginTop: '0.75rem' }}>
        <div style={{ width: `${100 * embedParams / totalParams}%`, background: 'var(--viz-2)' }} title={`Embeddings: ${embedParams}`} />
        <div style={{ width: `${100 * layers * blockParams / totalParams}%`, background: 'var(--viz-1)' }} title={`Bloques: ${layers * blockParams}`} />
        <div style={{ width: `${100 * 2 * d / totalParams}%`, background: 'var(--viz-5)' }} title={`Norma final: ${2 * d}`} />
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem', lineHeight: 1.5 }}><span style={{ color: 'var(--viz-2)' }}>Embeddings: {fmtCount(embedParams)}</span> · <span style={{ color: 'var(--viz-1)' }}>L bloques: {fmtCount(layers * blockParams)}</span> · <span style={{ color: 'var(--viz-5)' }}>norma final: {fmtCount(2 * d)}</span>.</p>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem', lineHeight: 1.5 }}>Modelo analítico con vocabulario 50257, contexto máximo 1024, MLP 4d, sesgos y embeddings de token atados a la cabeza. Cada producto y suma cuenta como 2 FLOPs; se cuentan solo multiplicaciones matriciales densas, sin softmax, normalización, activación, sesgos ni sumas residuales. No son tiempos medidos. Los parámetros de una operación del bloque se repiten L veces en el total.</p>
    </div>
  </Widget>;
}
