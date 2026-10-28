import { useState } from 'react';
import { Widget, Slider, Select, Readout, Button } from '@/widgets/kit';

// Modelo finito explícito. Los símbolos son etiquetas, no resultados del corpus real.
const SHARDS = [
  ['A₀', 'A₁', 'A₂', 'EOS', 'B₀', 'B₁', 'B₂', 'B₃'],
  ['B₄', 'EOS', 'C₀', 'C₁', 'C₂', 'EOS', 'D₀', 'D₁'],
  ['D₂', 'D₃', 'D₄', 'D₅', 'EOS', 'E₀', 'E₁', 'EOS'],
];
type Order = 'original' | 'permutado';
const ORDERS: Record<Order, number[]> = { original: [0, 1, 2], permutado: [2, 0, 1] };

export default function ShardResumeExplorer() {
  const [order, setOrder] = useState<Order>('original');
  const [length, setLength] = useState(4);
  const [position, setPosition] = useState(4);
  const [saved, setSaved] = useState<number | null>(null);
  const orderIndices = ORDERS[order];
  const stream = orderIndices.flatMap(shard => SHARDS[shard].map((token, offset) => ({ token, shard, offset })));
  const canAdvance = position + 2 * length < stream.length;
  const input = stream.slice(position, position + length).map(t => t.token);
  const target = stream.slice(position + 1, position + length + 1).map(t => t.token);
  const changeOrder = (value: Order) => { setOrder(value); setPosition(0); setSaved(null); };
  const changeLength = (value: number) => { setLength(value); setPosition(0); setSaved(null); };

  return <Widget layout="bottom"
    hint="Avanza hasta una frontera, guarda, avanza otra vez y restaura. Compara el orden original con la permutación de shards."
    onReset={() => { setOrder('original'); setLength(4); setPosition(4); setSaved(null); }}
    controls={<>
      <Select label="Orden de los shards" value={order} onChange={changeOrder} options={[
        { value: 'original', label: 'S1, S2, S3' },
        { value: 'permutado', label: 'S3, S1, S2' },
      ]} />
      <Slider label="Longitud de entrada T" min={2} max={6} step={1} value={length} onChange={changeLength} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
        <Button onClick={() => setPosition(position + length)} disabled={!canAdvance}>Siguiente lote</Button>
        <Button onClick={() => setSaved(position)}>Guardar posición</Button>
        <Button onClick={() => { if (saved !== null) setPosition(saved); }} disabled={saved === null}>Restaurar</Button>
      </div>
    </>}
    readouts={<>
      <Readout label="Próximo inicio" value={`${position} de ${stream.length} posiciones`} />
      <Readout label="Guardado" value={saved === null ? 'ninguno' : `posición ${saved}`} />
      <Readout label="Entrada x" value={input.join(' · ')} />
      <Readout label="Objetivo y" value={target.join(' · ')} />
    </>}
  >
    <div style={{ minWidth: 0, color: 'var(--ink)' }}>
      <p><strong>Un flujo de tres shards</strong> · orden actual: {orderIndices.map(i => `S${i + 1}`).join(', ')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem' }}>
        {orderIndices.map((shard, block) => <div key={shard} style={{ minWidth: 0, flex: '1 1 11rem', border: '1px solid var(--ink-3)', borderRadius: '0.4rem', padding: '0.4rem' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>S{shard + 1}: posición local 0 a 7</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.25rem' }}>
            {SHARDS[shard].map((token, offset) => {
              const i = block * 8 + offset;
              const inX = i >= position && i < position + length;
              const inY = i > position && i <= position + length;
              return <div key={offset} title={`Flujo ${i}, S${shard + 1} posición ${offset}: ${token}`} style={{ minWidth: 0, textAlign: 'center', background: token === 'EOS' ? 'var(--surface-2)' : 'var(--surface)', border: '1px solid var(--ink-3)', borderTop: `3px solid ${inX ? 'var(--viz-1)' : 'var(--ink-3)'}`, borderBottom: `3px solid ${inY ? 'var(--viz-5)' : 'var(--ink-3)'}`, borderRadius: '0.2rem', padding: '0.18rem 0', fontSize: '0.82rem' }}>
                <div style={{ color: 'var(--ink-2)', fontSize: '0.7rem' }}>{offset}</div>{token}
              </div>;
            })}
          </div>
        </div>)}
      </div>
      <p style={{ fontSize: '0.88rem', lineHeight: 1.5 }}><span style={{ color: 'var(--viz-1)' }}>Borde superior: entrada x.</span> <span style={{ color: 'var(--viz-5)' }}>Borde inferior: objetivo y.</span> Cada y está desplazado una posición: el último objetivo necesita un token adicional. Avanzar suma T, no T + 1.</p>
      <p style={{ fontSize: '0.88rem', lineHeight: 1.5, color: 'var(--ink-2)' }}>Modelo explícito de juguete con lote de una sola ventana y tres shards de ocho etiquetas. La permutación es fija y no representa el orden aleatorio del laboratorio. Cambiar orden o longitud reinicia el cursor y borra el guardado. Las etiquetas EOS marcan documentos, pero por sí solas no crean una máscara de atención. Permutar shards también cambia los vecinos en sus fronteras.</p>
    </div>
  </Widget>;
}
