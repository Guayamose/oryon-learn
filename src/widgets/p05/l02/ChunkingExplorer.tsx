import { useState } from 'react';
import { Widget, Slider, Readout, Legend, useWidth, r2 } from '@/widgets/kit';

// Tres frases literales del resumen de Lewis et al., versión HTML de arXiv:2005.11401v4.
const SENTENCES = [
  'We introduce RAG models where the parametric memory is a pre-trained seq2seq model and the non-parametric memory is a dense vector index of Wikipedia, accessed with a pre-trained neural retriever.',
  'We compare two RAG formulations, one which conditions on the same retrieved passages across the whole generated sequence, and another which can use different passages per token.',
  'We fine-tune and evaluate our models on a wide range of knowledge-intensive NLP tasks and set the state of the art on three open domain QA tasks, outperforming parametric seq2seq models and task-specific retrieve-and-extract architectures.',
];
const PASSAGE = SENTENCES.join(' ');
const QUESTIONS = [
  { label: '¿Qué hace de memoria no paramétrica en RAG?', anchor: 'the non-parametric memory is a dense vector index of Wikipedia, accessed with a pre-trained neural retriever', color: 'var(--viz-2)' },
  { label: '¿Qué se mantiene durante toda la secuencia en la primera formulación?', anchor: 'one which conditions on the same retrieved passages across the whole generated sequence', color: 'var(--viz-3)' },
  { label: '¿Qué variantes de RAG se ajustan y evalúan en tareas intensivas en conocimiento? («our models» remite a la frase anterior)', anchor: 'two RAG formulations, one which conditions on the same retrieved passages across the whole generated sequence, and another which can use different passages per token. We fine-tune and evaluate our models', color: 'var(--viz-5)' },
  { label: '¿En cuántas tareas de QA de dominio abierto se alcanza el estado del arte?', anchor: 'set the state of the art on three open domain QA tasks', color: 'var(--viz-7)' },
] as const;
type Interval = { start: number; end: number };

const words = Array.from(PASSAGE.matchAll(/\S+/g), (m) => ({ start: m.index!, end: m.index! + m[0].length, text: m[0] }));
const sentences: Interval[] = [];
SENTENCES.reduce((acc, s) => {
  const n = s.split(/\s+/).length;
  sentences.push({ start: acc, end: acc + n });
  return acc + n;
}, 0);
const references: Interval[] = QUESTIONS.map(({ anchor }) => {
  const start = PASSAGE.indexOf(anchor);
  const end = start + anchor.length;
  const first = words.findIndex((w) => w.end > start);
  const after = words.findIndex((w) => w.start >= end);
  return { start: first, end: after < 0 ? words.length : after };
});
const N = words.length;
const DEFAULT_SIZE = 40;
const DEFAULT_OVERLAP = 8;

/** Ventanas [inicio, fin) de hasta size palabras que avanzan size - overlap; paran al cubrir el final. */
function windows(start: number, end: number, size: number, overlap: number): Interval[] {
  const result: Interval[] = [];
  for (let s = start; s < end; s += size - overlap) {
    const e = Math.min(s + size, end);
    result.push({ start: s, end: e });
    if (e === end) break;
  }
  return result;
}

/**
 * Empaqueta frases completas hasta size palabras y conserva como solapamiento el mayor sufijo
 * de frases completas que no supere overlap, avanzando al menos una frase (el algoritmo del ejercicio).
 * Política registrada para una frase más larga que size: se corta con ventanas dentro de ella.
 */
function bySentences(size: number, overlap: number): Interval[] {
  const len = sentences.map((s) => s.end - s.start);
  const out: Interval[] = [];
  let i = 0;
  while (i < sentences.length) {
    if (len[i] > size) {
      out.push(...windows(sentences[i].start, sentences[i].end, size, overlap));
      i += 1;
      continue;
    }
    let j = i;
    let total = 0;
    while (j < sentences.length && total + len[j] <= size) { total += len[j]; j += 1; }
    out.push({ start: sentences[i].start, end: sentences[j - 1].end });
    if (j === sentences.length) break;
    if (len[j] > size) { i = j; continue; }
    let k = j;
    let carried = 0;
    while (k > i + 1 && carried + len[k - 1] <= overlap) { k -= 1; carried += len[k]; }
    i = k;
  }
  return out;
}

const contains = (chunks: Interval[], r: Interval) => chunks.some((c) => c.start <= r.start && r.end <= c.end);
const repeated = (chunks: Interval[]) => chunks.reduce((t, c) => t + c.end - c.start, 0) / N - 1;
const pct = (v: number) => `${Math.round(100 * v)} %`;

/** Compara ventanas fijas con empaquetado de frases completas sobre un extracto real del resumen de RAG. */
export default function ChunkingExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const questionLabels = [
    'What serves as non-parametric memory in RAG?',
    'What remains the same throughout the sequence in the first formulation?',
    'Which RAG variants are fine-tuned and evaluated on knowledge-intensive tasks? (“our models” refers to the preceding sentence)',
    'On how many open-domain QA tasks is state of the art achieved?',
  ];
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [overlap, setOverlap] = useState(DEFAULT_OVERLAP);
  const [ref, width] = useWidth<HTMLDivElement>();
  const fixed = windows(0, N, size, overlap);
  const packed = bySentences(size, overlap);
  const intactFixed = references.filter((r) => contains(fixed, r)).length;
  const intactPacked = references.filter((r) => contains(packed, r)).length;

  const left = 30;
  const right = 8;
  const plotWidth = Math.max(1, width - left - right);
  const row = 14;
  const bar = 9;
  const topRefs = 34;
  const topFixed = topRefs + references.length * row + 26;
  const topPacked = topFixed + fixed.length * row + 26;
  const height = topPacked + packed.length * row + 8;
  const x = (i: number) => r2(left + (plotWidth * i) / N);
  const reset = () => { setSize(DEFAULT_SIZE); setOverlap(DEFAULT_OVERLAP); };
  const maxOverlap = Math.floor(size / 2);

  const chunkRows = (chunks: Interval[], top: number, color: string, name: string) => chunks.map((c, i) => <g key={`${name}${i}`}>
    <text x={left - 5} y={r2(top + i * row + 8)} textAnchor="end" fill="var(--ink-2)" fontSize="10">{i + 1}</text>
    <rect x={x(c.start)} y={r2(top + i * row)} width={r2(x(c.end) - x(c.start))} height={bar} fill={color} opacity={0.8}>
      <title>{english ? `${name} ${i + 1}: words ${c.start} to ${c.end - 1} (${c.end - c.start})` : `${name} ${i + 1}: palabras ${c.start} a ${c.end - 1} (${c.end - c.start})`}</title>
    </rect>
  </g>);

  return <Widget layout="bottom" onReset={reset}
    hint={english ? 'Reference 3 crosses the end of sentence 2. With 40 and 8 the fixed window preserves it by chance while sentence chunking does not; try size 64 with overlap 27 or more.' : 'La referencia 3 cruza el final de la frase 2. Con 40 y 8 la ventana fija la conserva por azar y el corte por frases no; prueba tamaño 64 con solapamiento 27 o más.'}
    controls={<>
      <Slider label={english ? 'Maximum size (words)' : 'Tamaño máximo (palabras)'} value={size} min={12} max={80} step={1} format={(v) => String(v)} onChange={(v) => {
        setSize(v); if (overlap > Math.floor(v / 2)) setOverlap(Math.floor(v / 2));
      }} />
      <Slider label={english ? 'Overlap (words)' : 'Solapamiento (palabras)'} value={overlap} min={0} max={maxOverlap} step={1} format={(v) => String(v)} onChange={setOverlap} />
    </>}
    readouts={<>
      <Readout label={english ? 'Fixed windows: chunks' : 'Ventana fija: fragmentos'} value={String(fixed.length)} />
      <Readout label={english ? 'Fixed windows: repeated text' : 'Ventana fija: texto repetido'} value={pct(repeated(fixed))} />
      <Readout label={english ? 'Fixed windows: intact references' : 'Ventana fija: referencias íntegras'} value={`${intactFixed} ${english ? 'of' : 'de'} ${references.length}`} />
      <Readout label={english ? 'By sentence: chunks' : 'Por frases: fragmentos'} value={String(packed.length)} />
      <Readout label={english ? 'By sentence: repeated text' : 'Por frases: texto repetido'} value={pct(repeated(packed))} />
      <Readout label={english ? 'By sentence: intact references' : 'Por frases: referencias íntegras'} value={`${intactPacked} ${english ? 'of' : 'de'} ${references.length}`} />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.4rem' }}>
      {english ? 'Three sentences (' : 'Tres frases ('}{sentences.map((s) => s.end - s.start).join(', ')}{english ? ' words) from the abstract of ' : ' palabras) del resumen de '}<a href="https://arxiv.org/abs/2005.11401v4">Lewis et al., arXiv:2005.11401v4</a>{english ? '. Colored backgrounds: references R1, R2, and R4; underline: R3, which crosses two sentences.' : '. Fondo de color: referencias R1, R2 y R4; subrayado: R3, que cruza dos frases.'}
    </p>
    <p style={{ lineHeight: 1.9, margin: '0 0 0.5rem', color: 'var(--ink)', overflowWrap: 'anywhere' }}>
      {words.map((word, i) => {
        const inside = references.map((r, k) => (r.start <= i && i < r.end ? k : -1)).filter((k) => k >= 0);
        const single = inside.find((k) => k !== 2);
        return <span key={i} style={{
          background: single !== undefined ? `color-mix(in srgb, ${QUESTIONS[single].color} 22%, transparent)` : undefined,
          borderBottom: inside.includes(2) ? `2px solid ${QUESTIONS[2].color}` : undefined,
        }}>{word.text}{' '}</span>;
      })}
    </p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
        aria-label={english ? `Two strategies over ${N} words: ${fixed.length} fixed windows with ${intactFixed} intact references and ${packed.length} sentence chunks with ${intactPacked}.` : `Dos estrategias sobre ${N} palabras: ${fixed.length} ventanas fijas con ${intactFixed} referencias íntegras y ${packed.length} fragmentos por frases con ${intactPacked}.`}
        style={{ display: 'block', maxWidth: '100%' }}>
        <text x={left} y={11} fill="var(--ink-2)" fontSize="10">0</text>
        <text x={r2(width - right)} y={11} textAnchor="end" fill="var(--ink-2)" fontSize="10">{N} {english ? 'words' : 'palabras'}</text>
        {sentences.slice(1).map((s, i) => <line key={`b${i}`} x1={x(s.start)} x2={x(s.start)} y1={16} y2={height - 4}
          stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />)}
        <text x={left} y={r2(topRefs - 6)} fill="var(--ink)" fontSize="11" fontWeight="600">{english ? 'References' : 'Referencias'}</text>
        {references.map((r, i) => <g key={`r${i}`}>
          <text x={left - 5} y={r2(topRefs + i * row + 8)} textAnchor="end" fill="var(--ink-2)" fontSize="10">{`R${i + 1}`}</text>
          <rect x={x(r.start)} y={r2(topRefs + i * row)} width={r2(x(r.end) - x(r.start))} height={bar} fill={QUESTIONS[i].color} />
        </g>)}
        <text x={left} y={r2(topFixed - 7)} fill="var(--ink)" fontSize="11" fontWeight="600">{english ? 'Fixed windows' : 'Ventana fija'}</text>
        {chunkRows(fixed, topFixed, 'var(--viz-1)', english ? 'Window' : 'Ventana')}
        <text x={left} y={r2(topPacked - 7)} fill="var(--ink)" fontSize="11" fontWeight="600">{english ? 'By complete sentence' : 'Por frases completas'}</text>
        {chunkRows(packed, topPacked, 'var(--viz-4)', english ? 'Sentence chunk' : 'Fragmento por frases')}
      </svg>
    </div>
    <Legend items={[
      { label: english ? 'Fixed windows' : 'Ventana fija', color: 'var(--viz-1)', kind: 'area' },
      { label: english ? 'By complete sentence' : 'Por frases completas', color: 'var(--viz-4)', kind: 'area' },
      { label: english ? 'Sentence end' : 'Fin de frase', color: 'var(--ink-2)', kind: 'dash' },
    ]} />
    <div style={{ marginTop: '0.5rem', color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
      {QUESTIONS.map((q, i) => <p key={i} style={{ margin: '0.3rem 0' }}>
        <strong style={{ color: q.color }}>{`R${i + 1}.`}</strong>{' '}{english ? questionLabels[i] : q.label}{' '}
        <span style={{ color: 'var(--ink-2)' }}>{english ? `Fixed windows: ${contains(fixed, references[i]) ? 'intact' : 'split'}; by sentence: ${contains(packed, references[i]) ? 'intact' : 'split'}.` : `Ventana fija: ${contains(fixed, references[i]) ? 'íntegra' : 'partida'}; por frases: ${contains(packed, references[i]) ? 'íntegra' : 'partida'}.`}</span>
      </p>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
      {english ? 'A reference is intact if a chunk contains all its words; that does not guarantee the retriever will find it. Units are space-separated words, not BPE tokens. “Repeated text” is the sum of chunk lengths divided by ' : 'Una referencia es íntegra si un fragmento contiene todas sus palabras; eso no garantiza que el recuperador la encuentre. Las unidades son palabras separadas por espacios, no tokens BPE. «Texto repetido» es la suma de longitudes de los fragmentos dividida por '}{N}{english ? ', minus 1. If a sentence exceeds the size, the sentence strategy cuts it into windows.' : ', menos 1. Si una frase supera el tamaño, la estrategia por frases la corta con ventanas dentro de ella.'}
    </p>
  </Widget>;
}
