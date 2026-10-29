import { useState } from 'react';
import { Widget, Plot, PointMark, Segment, Legend, Select, Segmented, Readout, num, useNarrow } from '@/widgets/kit';
import recorded from './EmbeddingSpaceData.json';

type Phase = 'before' | 'after';
type Coordinates = [number, number];
type Passage = { id: string; before: Coordinates; after: Coordinates; cosine_before: number; cosine_after: number; rank_before?: number; rank_after?: number };
type Query = { id: string; split: string; before: Coordinates; after: Coordinates; positive: Passage; negatives: Passage[] };
export type EmbeddingDataset = { description: string; provenance: string; queries: Query[] };

function bounds(points: Coordinates[]): { x: [number, number]; y: [number, number] } {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 0.1) * 1.35;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return { x: [cx - span / 2, cx + span / 2], y: [cy - span / 2, cy + span / 2] };
}

/** Compara proyecciones de embeddings reales y sus cosenos en el espacio original. */
export default function EmbeddingSpaceExplorer({ data = recorded as EmbeddingDataset }: { data?: EmbeddingDataset }) {
  // Arranca en la consulta que comenta el texto (su negativo cae del puesto 2 al 55), si está en los datos.
  const initialId = data.queries.some((item) => item.id === '1073') ? '1073' : '';
  const [queryId, setQueryId] = useState(initialId);
  const [negativeId, setNegativeId] = useState('');
  const [phase, setPhase] = useState<Phase>('before');
  const narrow = useNarrow();
  const query = data.queries.find((item) => item.id === queryId) ?? data.queries[0];
  const negative = query?.negatives.find((item) => item.id === negativeId) ?? query?.negatives[0];
  const reset = () => { setQueryId(initialId); setNegativeId(''); setPhase('before'); };
  if (!query || !negative) return <Widget hint="El laboratorio de ajuste escribe estos datos en widget-data.json.">
    <p style={{ color: 'var(--ink-2)', margin: 0 }}>Los datos de la figura no contienen ninguna consulta con positivo y negativo.</p>
  </Widget>;
  // Cada etapa tiene una sola proyección UMAP de todas las consultas y documentos: se dibuja entera como contexto.
  const everything = data.queries.flatMap((item) => [item[phase], item.positive[phase], ...item.negatives.map((doc) => doc[phase])]);
  const domain = bounds(everything);
  const others = data.queries.filter((item) => item.id !== query.id);
  const delta = (doc: Passage) => num(doc.cosine_after - doc.cosine_before, 3);
  const cosine = (doc: Passage) => phase === 'before' ? doc.cosine_before : doc.cosine_after;
  const rank = (doc: Passage) => phase === 'before' ? doc.rank_before : doc.rank_after;
  const margin = cosine(query.positive) - cosine(negative);
  const ranks = (doc: Passage) => doc.rank_before != null && doc.rank_after != null ? ` Rangos en el corpus: ${doc.rank_before} antes, ${doc.rank_after} después.` : '';
  return <Widget layout="bottom" onReset={reset}
    hint="Cambia la consulta y la etapa. El ranking lo deciden el margen y los puestos en el corpus, calculados en el espacio original, no la distancia en la proyección UMAP."
    controls={<>
      <Select label="Consulta" value={query.id} options={data.queries.map((item) => ({ value: item.id, label: `Consulta ${item.id}` }))}
        onChange={(value) => { setQueryId(value); setNegativeId(''); }} />
      {query.negatives.length > 1 && <Select label="Negativo destacado" value={negative.id} options={query.negatives.map((item) => ({ value: item.id, label: `Documento ${item.id}` }))} onChange={setNegativeId} />}
      <Segmented label="Embeddings" value={phase} onChange={setPhase} options={[{ value: 'before', label: 'Antes' }, { value: 'after', label: 'Después' }]} />
    </>}
    readouts={<>
      <Readout label="Margen coseno positivo − negativo" value={num(margin, 3)} color="var(--viz-1)" />
      <Readout label="Puesto del positivo" value={String(rank(query.positive) ?? 'n/d')} color="var(--viz-3)" />
      <Readout label="Puesto del negativo" value={String(rank(negative) ?? 'n/d')} color="var(--viz-2)" />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.5rem' }}>{data.description}</p>
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', margin: '0 0 0.3rem' }}><strong>Consulta {query.id}</strong>, partición {query.split}; positivo anotado {query.positive.id}; negativo destacado {negative.id}.</p>
    <Plot x={domain.x} y={domain.y} equal height={narrow ? 280 : 360} grid={false} axes={false} ticks={false}
      ariaLabel={`Proyección UMAP ${phase === 'before' ? 'antes' : 'después'} de las ocho consultas y sus documentos; destacada la consulta ${query.id}`}>
      {others.map((item) => <g key={item.id}>
        <PointMark at={item[phase]} color="var(--ink-3)" r={3} hollow />
        <PointMark at={item.positive[phase]} color="var(--ink-3)" r={3} hollow />
        {item.negatives.map((doc) => <PointMark key={doc.id} at={doc[phase]} color="var(--ink-3)" r={3} hollow />)}
      </g>)}
      <Segment from={query[phase]} to={query.positive[phase]} color="var(--viz-3)" width={1.5} dashed opacity={0.7} />
      <Segment from={query[phase]} to={negative[phase]} color="var(--viz-2)" width={1.5} dashed opacity={0.7} />
      <PointMark at={query[phase]} color="var(--viz-1)" r={7} />
      <PointMark at={query.positive[phase]} color="var(--viz-3)" r={7} />
      {query.negatives.map((item) => <PointMark key={item.id} at={item[phase]} color="var(--viz-2)" r={item.id === negative.id ? 7 : 5} hollow={item.id !== negative.id} />)}
    </Plot>
    <Legend items={[
      { label: `Consulta ${query.id}`, color: 'var(--viz-1)', kind: 'dot' },
      { label: 'Su positivo anotado', color: 'var(--viz-3)', kind: 'dot' },
      { label: query.negatives.length > 1 ? 'Sus negativos minados (destacado en sólido)' : 'Su negativo minado', color: 'var(--viz-2)', kind: 'dot' },
      { label: 'Resto de consultas y documentos', color: 'var(--ink-3)', kind: 'dot' },
    ]} />
    <div style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
      <p style={{ margin: '0.4rem 0' }}><strong>Positivo {query.positive.id}:</strong> coseno antes {num(query.positive.cosine_before, 3)}, después {num(query.positive.cosine_after, 3)}, diferencia {delta(query.positive)}.{ranks(query.positive)}</p>
      {query.negatives.map((item) => <p key={item.id} style={{ margin: '0.3rem 0' }}><strong>Negativo {item.id}{item.id === negative.id ? ' (destacado)' : ''}:</strong> coseno antes {num(item.cosine_before, 3)}, después {num(item.cosine_after, 3)}, diferencia {delta(item)}.{ranks(item)}</p>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0' }}>
      Los cosenos se calculan en los embeddings originales; una diferencia positiva significa mayor similitud, no necesariamente mejor recuperación. UMAP reduce dimensiones y distorsiona distancias. Las proyecciones de antes y después no tienen orientación ni escala directamente comparables: no interpretes el movimiento en pantalla como desplazamiento real. Un negativo no anotado puede contener evidencia válida.
    </p>
    <details style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      <summary style={{ cursor: 'pointer' }}>Procedencia de los datos</summary>
      <p style={{ margin: '0.3rem 0 0', overflowWrap: 'anywhere' }}>{data.provenance}</p>
    </details>
  </Widget>;
}
