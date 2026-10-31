import { useState } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Legend, useNarrow, num } from '@/widgets/kit';

// Corpus y relevancia inventados para explicar el cálculo, no son resultados de evaluación.
const DOCS = [
  { id: 'A', text: 'La caché KV conserva claves y valores calculados para cada token.' },
  { id: 'B', text: 'Prefill procesa el prompt antes de emitir el primer token.' },
  { id: 'C', text: 'CVE-2099-0002 es una vulnerabilidad diferente; requiere otro parche.' },
  { id: 'D', text: 'El parche corrige CVE-2099-0001 en el servidor local.' },
  { id: 'E', text: 'La demora inicial incluye procesar la entrada antes de la primera respuesta.' },
  { id: 'F', text: 'Una clave API autentica peticiones y autoriza el acceso.' },
] as const;
const QUESTIONS = [
  { id: 'memory', type: 'parafrasis', short: 'Estado KV', label: '¿Qué conserva el estado de claves?', query: 'almacenamiento memoria', relevant: 'A' },
  { id: 'latency', type: 'parafrasis', short: 'Espera inicial', label: '¿Qué incluye la espera inicial?', query: 'latencia primera respuesta', relevant: 'E' },
  { id: 'cve', type: 'identificador', short: 'CVE ficticio', label: '¿Qué corrige CVE-2099-0001?', query: 'CVE-2099-0001', relevant: 'D' },
  { id: 'api', type: 'identificador', short: 'Clave API', label: '¿Para qué sirve una clave API?', query: 'clave API', relevant: 'F' },
] as const;
type Category = 'todas' | 'parafrasis' | 'identificador';
type QuestionId = typeof QUESTIONS[number]['id'];
type Result = { id: string; score: number; rank: number };

// Cada componente cuenta palabras de su lista; se quitan tildes al tokenizar.
const FEATURES = [
  { name: 'estado KV', terms: ['cache', 'kv', 'conserva', 'claves', 'valores', 'almacenamiento', 'memoria', 'guardar'] },
  { name: 'entrada y primera respuesta', terms: ['prefill', 'demora', 'latencia', 'primer', 'primera', 'respuesta', 'entrada', 'prompt'] },
  { name: 'vulnerabilidad', terms: ['cve-2099-0001', 'cve-2099-0002', 'parche', 'vulnerabilidad', 'vulnerable', 'corrige'] },
  { name: 'acceso', terms: ['api', 'clave', 'autentica', 'acceso'] },
];
const tokens = (s: string): string[] => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? [];
const vector = (text: string) => {
  const words = tokens(text);
  return FEATURES.map((f) => words.filter((w) => f.terms.includes(w)).length);
};
const cosine = (a: number[], b: number[]) => {
  const dot = a.reduce((s, x, i) => s + x * b[i], 0);
  const norm = Math.hypot(...a) * Math.hypot(...b);
  return norm ? dot / norm : 0;
};
const order = (scores: { id: string; score: number }[]): Result[] => scores
  .filter((x) => x.score > 0)
  .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  .map((x, i) => ({ ...x, rank: i + 1 }));

/** BM25 con IDF positiva, k1=1.2 y b=0.75 sobre el corpus literal de arriba. */
function bm25(query: string): Result[] {
  const docs = DOCS.map((d) => ({ id: d.id, terms: tokens(d.text) }));
  const avg = docs.reduce((sum, d) => sum + d.terms.length, 0) / docs.length;
  const queryTerms = tokens(query); // lista: un término repetido cuenta otra vez
  return order(docs.map((d) => {
    let score = 0;
    for (const term of queryTerms) {
      const tf = d.terms.filter((t) => t === term).length;
      if (!tf) continue;
      const df = docs.filter((doc) => doc.terms.includes(term)).length;
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
      score += idf * tf * 2.2 / (tf + 1.2 * (1 - 0.75 + 0.75 * d.terms.length / avg));
    }
    return { id: d.id, score };
  }));
}

/** Calcula dos rankings y su RRF sobre un ejemplo pequeño reproducible y manipulable. */
export default function RetrievalExplorer() {
  const [category, setCategory] = useState<Category>('todas');
  const [questionId, setQuestionId] = useState<QuestionId>('memory');
  const [limit, setLimit] = useState(2);
  const [rrfK, setRrfK] = useState(60);
  const narrow = useNarrow();
  const question = QUESTIONS.find((q) => q.id === questionId)!;
  const available = QUESTIONS.filter((q) => category === 'todas' || q.type === category);
  const lexical = bm25(question.query).slice(0, limit);
  const qVector = vector(question.query);
  const dense = order(DOCS.map((doc) => ({ id: doc.id, score: cosine(qVector, vector(doc.text)) }))).slice(0, limit);
  const union = [...new Set([...lexical, ...dense].map((r) => r.id))];
  const contributions = (id: string) => {
    const a = lexical.find((r) => r.id === id);
    const b = dense.find((r) => r.id === id);
    return { lexical: a ? 1 / (rrfK + a.rank) : 0, dense: b ? 1 / (rrfK + b.rank) : 0 };
  };
  const fused = order(union.map((id) => {
    const c = contributions(id);
    return { id, score: c.lexical + c.dense };
  }));
  const rank = (results: Result[]) => results.find((r) => r.id === question.relevant)?.rank;
  const reset = () => { setCategory('todas'); setQuestionId('memory'); setLimit(2); setRrfK(60); };

  const ranking = (title: string, rows: Result[], color: string, type: 'lexical' | 'dense' | 'fusion') => {
    const max = Math.max(...rows.map((r) => r.score), 0);
    return <section style={{ minWidth: 0 }} aria-label={title}>
      <strong style={{ fontSize: '0.85rem' }}>{title}</strong>
      {rows.length === 0 && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>Sin puntuaciones positivas.</p>}
      {rows.map((r) => <div key={r.id} style={{ marginTop: '0.35rem', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.25rem', color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
          <span>{`${r.rank}. ${r.id}${r.id === question.relevant ? ' (referencia)' : ''}`}</span>
          <span>{num(r.score, type === 'fusion' ? 4 : 3)}</span>
        </div>
        <div style={{ height: 7, width: '100%', background: 'var(--viz-surface)' }}>
          <div style={{ height: '100%', width: `${100 * r.score / max}%`, background: color }} />
        </div>
        {type === 'fusion' && <div style={{ color: 'var(--ink-2)', fontSize: '0.67rem' }}>
          {`léxico ${num(contributions(r.id).lexical, 4)} + vector ${num(contributions(r.id).dense, 4)}`}
        </div>}
      </div>)}
    </section>;
  };

  return <Widget layout="bottom" onReset={reset}
    hint="Compara la consulta de paráfrasis con el identificador. Reduce los candidatos para ver qué documentos desaparecen antes de fusionar."
    controls={<>
      <Segmented label="Tipo de pregunta" value={category} onChange={(v) => {
        setCategory(v);
        const first = QUESTIONS.find((q) => v === 'todas' || q.type === v);
        if (first) setQuestionId(first.id);
      }} options={[{ value: 'todas', label: 'Todas' }, { value: 'parafrasis', label: 'Paráfrasis' }, { value: 'identificador', label: 'Identificador' }]} />
      <Select label="Pregunta" value={questionId} onChange={setQuestionId} options={available.map((q) => ({ value: q.id, label: q.short }))} />
      <Slider label="Candidatos por método" value={limit} min={1} max={6} step={1} onChange={setLimit} format={(v) => String(v)} />
      <Slider label="Constante K de RRF" value={rrfK} min={1} max={100} step={1} onChange={setRrfK} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label="Consulta usada" value={question.query} />
      <Readout label="Referencia marcada" value={question.relevant} />
      <Readout label="Rango BM25" value={rank(lexical)?.toString() ?? 'fuera de candidatos'} />
      <Readout label="Rango vectorial" value={rank(dense)?.toString() ?? 'fuera de candidatos'} />
      <Readout label="Rango RRF" value={rank(fused)?.toString() ?? 'fuera de candidatos'} />
    </>}
  >
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', margin: '0 0 0.65rem' }}><strong>Pregunta:</strong> {question.label}</p>
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '1rem', minWidth: 0 }}>
      {ranking('BM25', lexical, 'var(--viz-1)', 'lexical')}
      {ranking('Coseno de rasgos', dense, 'var(--viz-3)', 'dense')}
      {ranking('RRF', fused, 'var(--viz-2)', 'fusion')}
    </div>
    <div style={{ marginTop: '0.7rem' }}><Legend items={[
      { label: 'BM25', color: 'var(--viz-1)', kind: 'area' },
      { label: 'Coseno de rasgos manuales', color: 'var(--viz-3)', kind: 'area' },
      { label: 'Fusión de rangos', color: 'var(--viz-2)', kind: 'area' },
    ]} /></div>
    <details style={{ marginTop: '0.5rem', color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
      <summary>Ver corpus y diccionario del modelo</summary>
      {DOCS.map((doc) => <p key={doc.id} style={{ margin: '0.3rem 0' }}><strong>{doc.id}.</strong> {doc.text}</p>)}
      {FEATURES.map((f) => <p key={f.name} style={{ margin: '0.3rem 0' }}><strong>{f.name}:</strong> {f.terms.join(', ')}.</p>)}
    </details>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      Ejemplo didáctico inventado, con referencia elegida para cada pregunta; no es el conjunto de evaluación. Los identificadores CVE-2099-0001 y CVE-2099-0002 son ficticios. BM25 usa k1 = 1.2 y b = 0.75 con IDF log(1 + (N − df + 0.5)/(df + 0.5)). El vector tiene cuatro rasgos: cada componente cuenta palabras del diccionario visible; su coseno no es un embedding entrenado. En ambos rankings se omiten puntuaciones cero y los empates se resuelven por letra.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      RRF suma 1/(K + rango) de cada lista en que aparece el documento, con rangos desde 1. La fusión solo ve los candidatos seleccionados. Cada barra se escala dentro de su propio ranking: no compares su longitud entre métodos como si las puntuaciones estuvieran calibradas.
    </p>
  </Widget>;
}
