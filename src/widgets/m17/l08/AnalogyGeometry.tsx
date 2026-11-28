import { useId, useState } from 'react';
import { Readout, Segmented, Toggle, Widget, num, r2 } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Vec = [number, number];
type Mode = 'add' | 'mul';
const WORDS = [
  { name: 'este', vector: [1, 0] as Vec },
  { name: 'norte', vector: [0, 1] as Vec },
  { name: 'sur', vector: [0, -1] as Vec },
  { name: 'oeste', vector: [-1, 0] as Vec },
  { name: 'diagonal', vector: [0.8, 0.6] as Vec },
  { name: 'sube', vector: [0.5, Math.sqrt(3) / 2] as Vec },
  { name: 'baja', vector: [0.5, -Math.sqrt(3) / 2] as Vec },
  { name: 'cero', vector: [0, 0] as Vec },
];
const EPS = 0.001;
const normalize = (v: Vec): Vec | null => { const length = Math.hypot(...v); return length > 1e-12 ? [v[0] / length, v[1] / length] : null; };
const cosine = (a: Vec, b: Vec) => Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]));
const show = (v: Vec) => `(${num(v[0], 2)}, ${num(v[1], 2)})`;
const styleSelect = { padding: '6px 8px', background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 5, font: 'inherit' };
const cell = { padding: '6px 5px', borderBottom: '1px solid var(--line)', textAlign: 'left' as const };

export default function AnalogyGeometry({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [a, setA] = useState(0), [b, setB] = useState(1), [c, setC] = useState(2);
  const [mode, setMode] = useState<Mode>('add'), [exclude, setExclude] = useState(true);
  const baseId = useId();
  const inputs = [a, b, c].map(index => normalize(WORDS[index].vector));
  const validInputs = inputs.every(vector => vector !== null);
  const va = inputs[0], vb = inputs[1], vc = inputs[2];
  const query: Vec | null = va && vb && vc ? [vb[0] - va[0] + vc[0], vb[1] - va[1] + vc[1]] : null;
  const unitQuery = query ? normalize(query) : null;
  const invalidReason = !validInputs ? (english ? 'A query word has zero norm.' : 'Una palabra de la consulta tiene norma cero.') : mode === 'add' && !unitQuery ? (english ? 'The combined vector r is zero: its cosine is undefined.' : 'El vector combinado r es cero: su coseno no está definido.') : null;
  const results = WORDS.map((word, index) => {
    const vector = normalize(word.vector);
    const isExcluded = exclude && [a, b, c].includes(index);
    if (isExcluded) return { ...word, index, status: english ? 'Excluded' : 'Excluida', score: null };
    if (!vector) return { ...word, index, status: english ? 'Zero norm' : 'Norma cero', score: null };
    if (invalidReason || !va || !vb || !vc) return { ...word, index, status: english ? 'Undefined query' : 'Consulta indefinida', score: null };
    if (mode === 'add') {
      if (!unitQuery) return { ...word, index, status: english ? 'Undefined query' : 'Consulta indefinida', score: null };
      return { ...word, index, status: 'Candidata', score: cosine(vector, unitQuery) };
    }
    const shifted = (u: Vec) => (1 + cosine(vector, u)) / 2;
    return { ...word, index, status: 'Candidata', score: shifted(vb) * shifted(vc) / (shifted(va) + EPS) };
  });
  // El desempate se aplica sobre puntuaciones redondeadas a doce decimales.
  const ranked = results.filter(item => item.score !== null).sort((left, right) =>
    Math.round(right.score! * 1e12) - Math.round(left.score! * 1e12) || left.name.localeCompare(right.name));
  const best = ranked[0];
  const reset = () => { setA(0); setB(1); setC(2); setMode('add'); setExclude(true); };
  const scale = 105 / Math.max(1, ...(query || [0, 0]).map(Math.abs));
  const point = (vector: Vec): Vec => [r2(220 + vector[0] * scale), r2(150 - vector[1] * scale)];
  const queryPoint = query ? point(query) : null;
  const controls = [{ title: 'a', value: a, change: setA }, { title: 'b', value: b, change: setB }, { title: 'c', value: c, change: setC }];

  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Geometry of analogies in two dimensions' : 'Geometría de analogías en dos dimensiones'} onReset={reset}
    hint={english ? 'Select a, b, and c; switch scoring methods and see what changes when input words are allowed.' : 'Selecciona a, b y c; alterna la puntuación y comprueba qué cambia si permites las palabras de entrada.'}
    controls={<>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{controls.map(({ title, value, change }) => <label key={title} htmlFor={`${baseId}-${title}`} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>
        {title} <select id={`${baseId}-${title}`} value={value} onChange={event => change(Number(event.target.value))} style={styleSelect}>{WORDS.map((word, index) => <option key={word.name} value={index}>{word.name}</option>)}</select>
      </label>)}</div>
      <Segmented<Mode> label={english ? 'Scoring' : 'Puntuación'} value={mode} onChange={setMode} options={[{ value: 'add', label: '3CosAdd' }, { value: 'mul', label: '3CosMul' }]} />
      <Toggle label={english ? 'Exclude words a, b, and c' : 'Excluir las palabras a, b y c'} checked={exclude} onChange={setExclude} />
    </>}
    readouts={<>
      <Readout label={english ? 'Query' : 'Consulta'} value={`${WORDS[a].name} : ${WORDS[b].name} :: ${WORDS[c].name} : ?`} />
      <Readout label={english ? 'Best candidate' : 'Mejor candidata'} value={best ? best.name : (english ? 'Undefined' : 'No definida')} />
      <Readout label={english ? 'Score' : 'Puntuación'} value={best && best.score !== null ? num(best.score, 4) : (english ? 'Undefined' : 'No definida')} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'The vectors and their Spanish names form a toy geometry, with no corpus or training. The plane shows their actual coordinates, not a PCA projection; the dashed line represents r = b − a + c after normalizing the inputs.' : 'Los vectores y sus nombres son una geometría de juguete, sin corpus ni entrenamiento. El plano muestra sus coordenadas reales, no una proyección PCA; la línea discontinua representa r = b − a + c después de normalizar las entradas.'}</p>
    <svg viewBox="0 0 440 300" role="img" aria-label={english ? `Vector plane. ${query ? `Combined vector r is approximately ${show(query)}.` : 'The combined vector is undefined because an input is zero.'} Rounded coordinates are in the following table.` : `Plano de vectores. ${query ? `El vector combinado r es aproximadamente ${show(query)}.` : 'El vector combinado no está definido por una entrada nula.'} Las coordenadas redondeadas están en la tabla posterior.`} style={{ display: 'block', width: '100%', maxWidth: 600, height: 'auto', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 5 }}>
      <line x1="50" y1="150" x2="390" y2="150" stroke="var(--line)" /><line x1="220" y1="20" x2="220" y2="280" stroke="var(--line)" />
      {WORDS.map(word => { const [x, y] = point(word.vector); return <g key={word.name}><line x1="220" y1="150" x2={x} y2={y} stroke="var(--viz-1)" strokeWidth="2" /><circle cx={x} cy={y} r="4" fill="var(--viz-1)" /><text x={x + 6} y={y - 6} fill="var(--ink)" fontSize="13">{word.name}</text></g>; })}
      {queryPoint && unitQuery && <g><line x1="220" y1="150" x2={queryPoint[0]} y2={queryPoint[1]} stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="5 4" /><circle cx={queryPoint[0]} cy={queryPoint[1]} r="5" fill="var(--viz-2)" /><text x={queryPoint[0] + 6} y={queryPoint[1] + 15} fill="var(--ink)" fontSize="13">r</text></g>}
    </svg>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{invalidReason ? <strong>{invalidReason}</strong> : <>r = {query ? show(query) : (english ? 'Undefined' : 'No definido')}. {best ? <>{english ? 'The highest eligible score belongs to ' : 'La mayor puntuación elegible corresponde a '}<strong>{best.name}</strong>.</> : (english ? 'No valid candidates remain.' : 'No quedan candidatos válidos.')}</>}</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 310, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>{english ? 'Candidates, coordinates, and score' : 'Candidatas, coordenadas y puntuación'} {mode === 'add' ? '3CosAdd' : '3CosMul'}</caption>
      <thead><tr><th scope="col" style={cell}>{english ? 'Candidate' : 'Candidata'}</th><th scope="col" style={cell}>Vector</th><th scope="col" style={cell}>{english ? 'Result' : 'Resultado'}</th></tr></thead>
      <tbody>{results.map(result => <tr key={result.name} style={{ background: best?.index === result.index ? 'var(--surface-2)' : 'transparent' }}><th scope="row" style={cell}>{result.name}{best?.index === result.index ? (english ? ' · first' : ' · primera') : ''}</th><td style={cell}>{show(result.vector)}</td><td style={cell}>{result.score === null ? result.status : num(result.score, 4)}</td></tr>)}</tbody>
    </table></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? '3CosAdd computes cos(x, r). 3CosMul computes h(x,b)·h(x,c)/(h(x,a)+0.001), with h=(1+cos)/2. All inputs and candidates are normalized; norms up to 10⁻¹² count as zero. Displayed coordinates and scores are rounded. For ranking, scores are rounded to twelve decimal places and ties are resolved alphabetically by the original Spanish names. 3CosMul does not require r to be nonzero. The ratio may exceed one and is not a probability.' : '3CosAdd calcula cos(x, r). 3CosMul calcula h(x,b)·h(x,c)/(h(x,a)+0,001), con h=(1+cos)/2. Todas las entradas y candidatas se normalizan; se consideran nulas las normas hasta 10⁻¹². Las coordenadas y puntuaciones visibles se muestran redondeadas. Para ordenar, las puntuaciones se redondean a doce decimales y los empates se resuelven alfabéticamente. En 3CosMul no se necesita que r sea distinto de cero. El cociente puede ser mayor que uno y no es una probabilidad.'}</p>
  </Widget>;
}
