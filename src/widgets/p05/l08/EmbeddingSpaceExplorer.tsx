import type { Locale } from '@/lib/i18n';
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
export default function EmbeddingSpaceExplorer({ data = recorded as EmbeddingDataset, locale = 'es' }: { data?: EmbeddingDataset; locale?: Locale }) {
  const en = locale === 'en';
  // Arranca en la consulta que comenta el texto (su negativo cae del puesto 2 al 55), si está en los datos.
  const useDefaultEnglish = en && data === recorded;
  const initialId = data.queries.some((item) => item.id === '1073') ? '1073' : '';
  const [queryId, setQueryId] = useState(initialId);
  const [negativeId, setNegativeId] = useState('');
  const [phase, setPhase] = useState<Phase>('before');
  const narrow = useNarrow();
  const query = data.queries.find((item) => item.id === queryId) ?? data.queries[0];
  const negative = query?.negatives.find((item) => item.id === negativeId) ?? query?.negatives[0];
  const reset = () => { setQueryId(initialId); setNegativeId(''); setPhase('before'); };
  if (!query || !negative) return <Widget hint={en ? "The fine-tuning lab writes these measurements to widget-data.json." : "El laboratorio de ajuste escribe estos datos en widget-data.json."}>
    <p style={{ color: 'var(--ink-2)', margin: 0 }}>{en ? "The figure requires a query with a positive and a negative." : "Los datos de la figura no contienen ninguna consulta con positivo y negativo."}</p>
  </Widget>;
  // Cada etapa tiene una sola proyección UMAP de todas las consultas y documentos: se dibuja entera como contexto.
  const everything = data.queries.flatMap((item) => [item[phase], item.positive[phase], ...item.negatives.map((doc) => doc[phase])]);
  const domain = bounds(everything);
  const others = data.queries.filter((item) => item.id !== query.id);
  const delta = (doc: Passage) => num(doc.cosine_after - doc.cosine_before, 3);
  const cosine = (doc: Passage) => phase === 'before' ? doc.cosine_before : doc.cosine_after;
  const rank = (doc: Passage) => phase === 'before' ? doc.rank_before : doc.rank_after;
  const margin = cosine(query.positive) - cosine(negative);
  const ranks = (doc: Passage) => doc.rank_before != null && doc.rank_after != null ? (en ? ` Corpus ranks: ${doc.rank_before} before, ${doc.rank_after} after.` : ` Rangos en el corpus: ${doc.rank_before} antes, ${doc.rank_after} después.`) : '';
  return <Widget layout="bottom" onReset={reset}
    hint={en ? "Change the query and phase. Compare the cosine margin and corpus ranks computed in the original embedding space. UMAP is for visualization." : "Cambia la consulta y la etapa. El ranking lo deciden el margen y los puestos en el corpus, calculados en el espacio original, no la distancia en la proyección UMAP."}
    controls={<>
      <Select label={en ? "Query" : "Consulta"} value={query.id} options={data.queries.map((item) => ({ value: item.id, label: (en ? `Query ${item.id}` : `Consulta ${item.id}`) }))}
        onChange={(value) => { setQueryId(value); setNegativeId(''); }} />
      {query.negatives.length > 1 && <Select label={en ? "Highlighted negative" : "Negativo destacado"} value={negative.id} options={query.negatives.map((item) => ({ value: item.id, label: (en ? `Document ${item.id}` : `Documento ${item.id}`) }))} onChange={setNegativeId} />}
      <Segmented label="Embeddings" value={phase} onChange={setPhase} options={[{ value: 'before', label: (en ? "Before" : "Antes") }, { value: 'after', label: (en ? "After" : "Después") }]} />
    </>}
    readouts={<>
      <Readout label={en ? "Cosine margin, positive − negative" : "Margen coseno positivo − negativo"} value={num(margin, 3)} color="var(--viz-1)" />
      <Readout label={en ? "Positive rank" : "Puesto del positivo"} value={String(rank(query.positive) ?? (en ? "n/a" : "n/d"))} color="var(--viz-3)" />
      <Readout label={en ? "Negative rank" : "Puesto del negativo"} value={String(rank(negative) ?? (en ? "n/a" : "n/d"))} color="var(--viz-2)" />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.5rem' }}>{useDefaultEnglish ? 'The first eight queries by lexicographic ID from the internal development partition of SciFact train. These external examples are exploratory. The negative is the first result in the original ranking without known positive evidence for that query.' : data.description}</p>
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', margin: '0 0 0.3rem' }}><strong>{en ? 'Query' : 'Consulta'} {query.id}</strong>, {en ? 'split' : 'partición'} {useDefaultEnglish ? 'internal development split of SciFact train' : query.split}; {en ? 'annotated positive' : 'positivo anotado'} {query.positive.id}; {en ? 'highlighted negative' : 'negativo destacado'} {negative.id}.</p>
    <Plot x={domain.x} y={domain.y} equal height={narrow ? 280 : 360} grid={false} axes={false} ticks={false}
      ariaLabel={(en ? `UMAP projection ${phase === 'before' ? 'before' : 'after'} fine-tuning for the eight queries and their documents, highlighting query ${query.id}` : `Proyección UMAP ${phase === 'before' ? 'antes' : 'después'} de las ocho consultas y sus documentos; destacada la consulta ${query.id}`)}>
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
      { label: (en ? `Query ${query.id}` : `Consulta ${query.id}`), color: 'var(--viz-1)', kind: 'dot' },
      { label: (en ? "Its annotated positive" : "Su positivo anotado"), color: 'var(--viz-3)', kind: 'dot' },
      { label: query.negatives.length > 1 ? (en ? "Its mined negatives (filled marker for the highlighted one)" : "Sus negativos minados (destacado en sólido)") : (en ? "Its mined negative" : "Su negativo minado"), color: 'var(--viz-2)', kind: 'dot' },
      { label: (en ? "Other queries and documents" : "Resto de consultas y documentos"), color: 'var(--ink-3)', kind: 'dot' },
    ]} />
    <div style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
      <p style={{ margin: '0.4rem 0' }}><strong>{en ? 'Positive' : 'Positivo'} {query.positive.id}:</strong> {en ? 'cosine before' : 'coseno antes'} {num(query.positive.cosine_before, 3)}, {en ? 'after' : 'después'} {num(query.positive.cosine_after, 3)}, {en ? 'difference' : 'diferencia'} {delta(query.positive)}.{ranks(query.positive)}</p>
      {query.negatives.map((item) => <p key={item.id} style={{ margin: '0.3rem 0' }}><strong>{en ? 'Negative' : 'Negativo'} {item.id}{item.id === negative.id ? (en ? " (highlighted)" : " (destacado)") : ''}:</strong> {en ? 'cosine before' : 'coseno antes'} {num(item.cosine_before, 3)}, {en ? 'after' : 'después'} {num(item.cosine_after, 3)}, {en ? 'difference' : 'diferencia'} {delta(item)}.{ranks(item)}</p>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0' }}>
      {en ? "Cosines use the original embeddings. A positive difference means greater similarity, while retrieval quality depends on ranking and evidence. UMAP compresses dimensions and distorts distances. The before and after projections use independent orientations and scales, so screen movement cannot measure movement in embedding space. An unannotated negative can still contain valid evidence." : "Los cosenos se calculan en los embeddings originales; una diferencia positiva significa mayor similitud, no necesariamente mejor recuperación. UMAP reduce dimensiones y distorsiona distancias. Las proyecciones de antes y después no tienen orientación ni escala directamente comparables: no interpretes el movimiento en pantalla como desplazamiento real. Un negativo no anotado puede contener evidencia válida."}
    </p>
    <details style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      <summary style={{ cursor: 'pointer' }}>{en ? "Data provenance" : "Procedencia de los datos"}</summary>
      <p style={{ margin: '0.3rem 0 0', overflowWrap: 'anywhere' }}>{useDefaultEnglish ? data.provenance.replace('Modelo', 'Model').replace('revisión', 'revision').replace('coseno,', 'cosine,').replace('semilla', 'seed').replace('Dos proyecciones independientes.', 'Two independent projections.').replace('Rangos en los 5183 documentos: coseno descendente y empate por ID numérico.', 'Ranks across 5183 documents use descending cosine and break ties by numeric ID.').replace('proyecciones', 'projections').replace('vectores', 'vectors').replace('protocolo', 'protocol') : data.provenance}</p>
    </details>
  </Widget>;
}
