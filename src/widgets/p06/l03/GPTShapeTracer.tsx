import { Widget, Slider, Select, Segmented, Readout, Player, useStepper, useNarrow, fmtCount, pct } from '@/widgets/kit';
import { useState } from 'react';

// Traza analítica de un GPT-2 pre-norm con pesos atados. Las fórmulas son las del texto:
// parámetros por bloque 12d² + 13d, FLOPs densos de la pasada BT(24Ld² + 2dV) + 4LBT²d,
// contando cada producto y cada suma de una multiplicación matricial como 2 FLOPs. En modo
// causal, QKᵀ y AV solo recorren las claves j ≤ i: BT(T+1)/2 pares en lugar de BT², que es
// la cuenta de forward_matmul_flops_per_token del laboratorio.
const CONTEXT = 1024;
type Vocab = '50257' | '513';
type AttentionCount = 'densa' | 'causal';
type Dimension = '64' | '128' | '256' | '384' | '768' | '1024';
type Stage = { title: string; shape: string; parameters: number; flops: number; description: string; block: boolean };
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// Notación científica legible (2.92 · 10¹¹): «292 B» se confundiría con el lote B.
const sci = (n: number) => {
  if (n < 1e6) return group(Math.round(n));
  const [m, e] = n.toExponential(2).split('e');
  return `${m} · 10${String(Number(e)).split('').map(c => SUP[c] ?? c).join('')}`;
};

export default function GPTShapeTracer() {
  const [dimension, setDimension] = useState<Dimension>('768');
  const [heads, setHeads] = useState(12);
  const [layers, setLayers] = useState(12);
  const [batch, setBatch] = useState(1);
  const [tokens, setTokens] = useState(1024);
  const [vocab, setVocab] = useState<Vocab>('50257');
  const [counting, setCounting] = useState<AttentionCount>('densa');
  const narrow = useNarrow();
  const VOCAB = Number(vocab);
  const d = Number(dimension), h = heads, t = tokens, b = batch, L = layers;
  const dh = d / h;
  const linear = b * t * d * d;     // multiplicaciones-suma de una matriz d × d aplicada a B·T filas
  // multiplicaciones-suma de QKᵀ (o de AV) sumadas sobre cabezas: todos los pares (i, j) o solo j ≤ i
  const quadratic = counting === 'densa' ? b * t * t * d : b * d * t * (t + 1) / 2;
  const stages: Stage[] = [
    { title: 'IDs', shape: `${b} × ${t}`, parameters: 0, flops: 0, block: false,
      description: 'Un entero por posición. Todavía no hay dimensión de canal.' },
    { title: 'Embeddings', shape: `${b} × ${t} × ${d}`, parameters: (VOCAB + CONTEXT) * d, flops: 0, block: false,
      description: `Se leen dos filas por posición, una de la tabla de tokens ${VOCAB} × d y otra de la de posiciones 1024 × d, y se suman. Leer una fila no es una multiplicación matricial.` },
    { title: 'LN 1', shape: `${b} × ${t} × ${d}`, parameters: 2 * d, flops: 0, block: true,
      description: 'LayerNorm antes de la atención: normaliza cada posición por separado. Ganancia y sesgo aportan 2d parámetros.' },
    { title: 'Q, K, V', shape: `${b} × ${t} × ${3 * d} → 3 × ${b} × ${h} × ${t} × ${dh}`, parameters: 3 * d * d + 3 * d, flops: 6 * linear, block: true,
      description: 'Una sola proyección de d a 3d. Se parte en Q, K y V y cada uno se reorganiza en h cabezas de d/h canales. Cambiar h no cambia parámetros ni FLOPs.' },
    { title: 'Puntuaciones', shape: `${b} × ${h} × ${t} × ${t}`, parameters: 0, flops: 2 * quadratic, block: true,
      description: `QKᵀ/√(d/h). La máscara pone −∞ en el futuro antes del softmax. ${counting === 'densa' ? 'Se cuenta el producto denso completo, como hace un kernel que materializa la matriz: crece con T².' : 'Se cuentan solo los pares j ≤ i, T(T + 1)/2 por cabeza y lote: la mitad del producto denso más la diagonal.'}` },
    { title: 'Mezcla con V', shape: `${b} × ${h} × ${t} × ${dh} → ${b} × ${t} × ${d}`, parameters: 0, flops: 2 * quadratic, block: true,
      description: 'Cada cabeza multiplica sus pesos de atención por V; después se deshace la reorganización y las cabezas se concatenan.' },
    { title: 'Proyección', shape: `${b} × ${t} × ${d}`, parameters: d * d + d, flops: 2 * linear, block: true,
      description: 'Proyección de salida de d a d (c_proj). Su resultado se suma al flujo residual; es una de las dos matrices con inicialización escalada.' },
    { title: 'LN 2', shape: `${b} × ${t} × ${d}`, parameters: 2 * d, flops: 0, block: true,
      description: 'Segunda LayerNorm, antes del MLP.' },
    { title: 'MLP entrada', shape: `${b} × ${t} × ${4 * d}`, parameters: 4 * d * d + 4 * d, flops: 8 * linear, block: true,
      description: 'Proyección de d a 4d seguida de GELU (variante tanh). La activación no entra en el conteo.' },
    { title: 'MLP salida', shape: `${b} × ${t} × ${d}`, parameters: 4 * d * d + d, flops: 8 * linear, block: true,
      description: 'Proyección de 4d a d; se suma al flujo residual. Es la otra matriz con inicialización escalada.' },
    { title: 'LN final', shape: `${b} × ${t} × ${d}`, parameters: 2 * d, flops: 0, block: false,
      description: 'Tras los L bloques, una LayerNorm final.' },
    { title: 'Logits', shape: `${b} × ${t} × ${VOCAB}`, parameters: 0, flops: 2 * b * t * d * VOCAB, block: false,
      description: `Producto por la traspuesta de la tabla de tokens: pesos atados, ningún parámetro nuevo. ${VOCAB > 1000 ? 'Con d pequeño esta lectura domina el coste.' : 'Con el vocabulario de 513 IDs del proyecto la lectura es casi gratuita.'}` },
  ];
  const stepper = useStepper(stages.length, { interval: 1300, startAtEnd: true });
  const current = stages[stepper.step];
  const blockParams = 12 * d * d + 13 * d;
  const embedParams = (VOCAB + CONTEXT) * d;
  const totalParams = embedParams + L * blockParams + 2 * d;
  const totalFlops = L * (24 * linear + 4 * quadratic) + 2 * b * t * d * VOCAB;
  const attentionShare = (L * 4 * quadratic) / totalFlops;
  const passFlops = (s: Stage) => (s.block ? L * s.flops : s.flops);
  const headOptions = [1, 2, 4, 8, 12, 16].filter(x => d % x === 0).map(x => ({ value: String(x), label: String(x) }));
  const firstBlock = stages.findIndex(s => s.block);
  const lastBlock = stages.length - 1 - [...stages].reverse().findIndex(s => s.block);

  const row = (s: Stage, i: number) => {
    const active = i === stepper.step;
    const share = totalFlops > 0 ? passFlops(s) / totalFlops : 0;
    return <button key={s.title} type="button" aria-pressed={active} onClick={() => { stepper.setPlaying(false); stepper.setStep(i); }}
      style={{
        display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr) minmax(0, 4.6rem)' : 'minmax(0, 8.5rem) minmax(0, 1fr) minmax(0, 9rem)',
        gap: '0.15rem 0.6rem', alignItems: 'center', width: '100%', minWidth: 0, textAlign: 'left', cursor: 'pointer',
        padding: '0.3rem 0.5rem', borderRadius: '0.3rem', font: 'inherit', color: 'var(--ink)',
        border: `1px solid ${active ? 'var(--viz-1)' : 'transparent'}`,
        background: active ? 'var(--surface-2)' : 'transparent',
        opacity: i <= stepper.step ? 1 : 0.62,
      }}>
      <span style={{ fontWeight: active ? 700 : 500, fontSize: '0.88rem' }}>{i + 1}. {s.title}</span>
      {!narrow && <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', overflowWrap: 'anywhere', minWidth: 0 }}>{s.shape}</span>}
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
        <span style={{ flex: 1, height: '0.55rem', background: 'var(--surface-2)', borderRadius: '0.2rem', overflow: 'hidden', minWidth: 0 }}>
          <span style={{ display: 'block', height: '100%', width: `${(100 * share).toFixed(2)}%`, background: s.title === 'Puntuaciones' || s.title === 'Mezcla con V' ? 'var(--viz-7)' : 'var(--viz-1)' }} />
        </span>
        <span style={{ fontSize: '0.74rem', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums', minWidth: '2.6rem', textAlign: 'right' }}>{share > 0 ? pct(share, 1) : '·'}</span>
      </span>
      {narrow && <span style={{ gridColumn: '1 / -1', fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>{s.shape}</span>}
    </button>;
  };

  return <Widget layout="bottom"
    hint="Pulsa reproducir para seguir un lote por el modelo. Sube T y mira crecer las barras violetas (atención, T²); baja d y mira crecer la de los logits; cambia h y comprueba que nada cambia salvo las formas."
    onReset={() => { setDimension('768'); setHeads(12); setLayers(12); setBatch(1); setTokens(1024); setVocab('50257'); setCounting('densa'); stepper.reset(); }}
    controls={<>
      <Player stepper={stepper} label={s => `Paso ${s + 1} de ${stages.length}: ${stages[s].title}`} />
      <Select label="Dimensión d" value={dimension} onChange={value => { setDimension(value); if (Number(value) % heads !== 0) setHeads(4); }} options={
        (['64', '128', '256', '384', '768', '1024'] as Dimension[]).map(v => ({ value: v, label: v }))} />
      <Select label="Cabezas h" value={String(heads)} onChange={value => setHeads(Number(value))} options={headOptions} />
      <Slider label="Capas L" min={1} max={48} step={1} value={layers} onChange={setLayers} />
      <Slider label="Lote B" min={1} max={8} step={1} value={batch} onChange={setBatch} />
      <Slider label="Longitud T" min={1} max={1024} step={1} value={tokens} onChange={setTokens} />
      <Segmented label="Vocabulario V" value={vocab} onChange={setVocab} options={[{ value: '50257', label: 'GPT-2: 50 257' }, { value: '513', label: 'proyecto: 513' }]} />
      <Segmented label="Atención" value={counting} onChange={setCounting} options={[{ value: 'densa', label: 'densa' }, { value: 'causal', label: 'causal j ≤ i' }]} />
    </>}
    readouts={<>
      <Readout label="Parámetros únicos" value={group(totalParams)} emphasis />
      <Readout label="FLOPs de la pasada" value={sci(totalFlops)} />
      <Readout label="FLOPs por token" value={group(Math.round(totalFlops / (b * t)))} />
      <Readout label="Parte de la atención T²" value={pct(attentionShare, 1)} color="var(--viz-7)" />
    </>}
  >
    <div style={{ minWidth: 0, color: 'var(--ink)' }}>
      {!narrow && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 8.5rem) minmax(0, 1fr) minmax(0, 9rem)', gap: '0 0.6rem', padding: '0 0.5rem 0.2rem', fontSize: '0.74rem', color: 'var(--ink-2)' }}>
        <span>Operación</span><span>Forma del tensor</span><span>FLOPs de la pasada</span>
      </div>}
      <div style={{ display: 'grid', gap: '0.1rem', minWidth: 0 }}>
        {stages.slice(0, firstBlock).map((s, i) => row(s, i))}
        <div style={{ border: '1px dashed var(--ink-3)', borderRadius: '0.4rem', padding: '0.15rem', position: 'relative', minWidth: 0 }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)', padding: '0.1rem 0.4rem' }}>Bloque pre-norm, repetido L = {L} veces (barras ya multiplicadas por L)</div>
          {stages.slice(firstBlock, lastBlock + 1).map((s, k) => row(s, firstBlock + k))}
        </div>
        {stages.slice(lastBlock + 1).map((s, k) => row(s, lastBlock + 1 + k))}
      </div>
      <div style={{ marginTop: '0.8rem', borderLeft: '4px solid var(--viz-1)', padding: '0.15rem 0.8rem', minWidth: 0 }}>
        <div style={{ fontWeight: 700 }}>{stepper.step + 1}. {current.title}{current.block ? ', dentro de cada bloque' : ''}</div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.84rem', overflowWrap: 'anywhere', margin: '0.2rem 0' }}>{current.shape}</div>
        <div style={{ fontSize: '0.9rem', lineHeight: 1.5 }}>{current.description}</div>
        <div style={{ fontSize: '0.84rem', color: 'var(--ink-2)', marginTop: '0.25rem' }}>
          Parámetros{current.block ? ' por bloque' : ''}: {group(current.parameters)} · FLOPs{current.block ? ' por bloque' : ''}: {sci(current.flops)}{current.block ? ` (× ${L} = ${sci(L * current.flops)})` : ''}
        </div>
      </div>
      <div aria-label="Reparto de parámetros" style={{ display: 'flex', height: '0.6rem', borderRadius: '0.3rem', overflow: 'hidden', marginTop: '0.8rem' }}>
        <div style={{ width: `${(100 * embedParams / totalParams).toFixed(2)}%`, background: 'var(--viz-2)' }} />
        <div style={{ width: `${(100 * L * blockParams / totalParams).toFixed(2)}%`, background: 'var(--viz-3)' }} />
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5, margin: '0.35rem 0 0' }}>
        Parámetros: <span style={{ color: 'var(--viz-2)', fontWeight: 600 }}>embeddings {fmtCount(embedParams)}</span> · <span style={{ color: 'var(--viz-3)', fontWeight: 600 }}>{L} bloques {fmtCount(L * blockParams)}</span> · LN final {group(2 * d)}. Barras de FLOPs: <span style={{ color: 'var(--viz-1)', fontWeight: 600 }}>proyecciones lineales</span> y <span style={{ color: 'var(--viz-7)', fontWeight: 600 }}>productos de atención</span>, contando producto y suma como 2 FLOPs y sin softmax, normalizaciones, activaciones ni sesgos. Es un conteo, no un tiempo medido.
      </p>
    </div>
  </Widget>;
}
