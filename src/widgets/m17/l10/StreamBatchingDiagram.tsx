import { useState } from 'react';
import { Readout, Slider, Toggle, Widget, num } from '@/widgets/kit';

const TOKENS = 'abcdefghijklmnopqrstuvwx'.split('');

export default function StreamBatchingDiagram() {
  const [batch, setBatch] = useState(3), [length, setLength] = useState(2), [slot, setSlot] = useState(1), [shuffle, setShuffle] = useState(false);
  const streamLength = Math.floor(TOKENS.length / batch);
  const streams = Array.from({ length: batch }, (_, b) => TOKENS.slice(b * streamLength, (b + 1) * streamLength));
  const blocks = Array.from({ length: Math.ceil((streamLength - 1) / length) }, (_, i) => ({ start: i * length, end: Math.min((i + 1) * length, streamLength - 1) }));
  const order = blocks.map((_, i) => i);
  if (shuffle && order.length > 1) [order[0], order[1]] = [order[1], order[0]];
  const currentSlot = Math.min(slot, order.length - 1), current = blocks[order[currentSlot]];
  const previous = currentSlot ? blocks[order[currentSlot - 1]] : null;
  const continuous = previous ? previous.end === current.start : current.start === 0;
  const discarded = TOKENS.length - streamLength * batch;
  const reset = () => { setBatch(3); setLength(2); setSlot(1); setShuffle(false); };

  return <Widget layout="bottom" ariaLabel="Flujos contiguos y lotes para BPTT" onReset={reset}
    hint="Cambia el número de flujos y la longitud del bloque; permuta los dos primeros para observar la ruptura."
    controls={<>
      <Slider label="Número de flujos B" min={2} max={5} step={1} value={batch} onChange={setBatch} />
      <Slider label="Longitud máxima del bloque T" min={1} max={5} step={1} value={length} onChange={setLength} />
      {order.length > 1
        ? <Slider label="Lote en orden de procesamiento" min={0} max={order.length - 1} step={1} value={currentSlot} onChange={setSlot} />
        : <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Solo hay un lote para esta combinación.</p>}
      <Toggle label="Intercambiar los dos primeros lotes" checked={shuffle} onChange={setShuffle} />
    </>}
    readouts={<>
      <Readout label="Tokens por flujo" value={num(streamLength, 0)} />
      <Readout label="Tokens descartados" value={num(discarded, 0)} />
      <Readout label="Pares por flujo en este lote" value={num(current.end - current.start, 0)} />
      <Readout label="Continuidad del estado" value={continuous ? 'Sí' : 'No'} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Secuencia didáctica fija: {TOKENS.join(' ')}. Cada flujo recibe un fragmento contiguo; el último token de un flujo sirve como objetivo, pero no predice el primero del siguiente. {discarded ? `Para igualar longitudes se descarta el resto: ${TOKENS.slice(-discarded).join(' ')}.` : 'No hay resto que descartar.'}</p>
    <div style={{ display: 'grid', gap: 8 }}>
      {streams.map((stream, b) => <div key={b} style={{ border: '1px solid var(--line)', borderRadius: 6, padding: 8 }}>
        <strong style={{ fontSize: 'var(--text-sm)' }}>Flujo {b + 1}</strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
          {stream.map((token, i) => <span key={i} style={{ minWidth: 27, padding: '4px 5px', textAlign: 'center', border: '1px solid var(--line)', borderRadius: 4, background: i >= current.start && i < current.end ? 'var(--viz-1)' : i === current.end ? 'var(--surface-2)' : 'var(--surface)', color: i >= current.start && i < current.end ? 'var(--surface)' : 'var(--ink)', fontSize: 'var(--text-sm)' }}>{token}</span>)}
        </div>
        <div style={{ marginTop: 5, fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Pares entrada → objetivo: {stream.slice(current.start, current.end).map((token, i) => `${token} → ${stream[current.start + i + 1]}`).join(' · ')}</div>
      </div>)}
    </div>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>Orden de bloques: {order.map(i => i + 1).join(', ')}. {continuous ? 'El estado recibido corresponde al prefijo inmediato de cada flujo.' : 'El estado recibido no corresponde al prefijo inmediato: arrastrarlo aquí mezcla historias. Hay que restablecerlo o respetar el orden.'}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Los cuadros azules son entradas del bloque; el cuadro resaltado siguiente es el último objetivo. Entre lotes contiguos se conserva el valor del estado por flujo y se corta su historia de gradientes. El último lote puede ser más corto.</p>
  </Widget>;
}
