import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num, r2 } from '@/widgets/kit';

// Fragmento TRAIN de la celda de m17-l02, atribuido allí a Gutenberg 2000.
const CORPUS = 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme';
const EOS = -1;
const MAX_CONTEXT = 12;
type Trace = { query: number[]; phase: 'inferior' | 'superior'; lo: number; hi: number; mid: number; comparison: number };
type Result = { trace: Trace[]; query: number[]; left: number; right: number; counts: [number, number][]; truncated: boolean };

const codepoints = (text: string) => Array.from(text.normalize('NFC').toLowerCase(), c => c.codePointAt(0)!);
const display = (code: number) => code === EOS ? 'EOS' : code === 32 ? '␠' : code === 10 ? '↵' : code === 9 ? '⇥' : String.fromCodePoint(code);
const textOf = (codes: number[]) => codes.length ? codes.map(display).join('') : '∅';

function compareSuffix(sequence: number[], a: number, b: number): number {
  while (a < sequence.length && b < sequence.length) {
    if (sequence[a] !== sequence[b]) return sequence[a] - sequence[b];
    a++; b++;
  }
  return (sequence.length - a) - (sequence.length - b);
}

// Cero significa que el sufijo comienza por la consulta completa.
function comparePrefix(sequence: number[], start: number, query: number[]): number {
  for (let i = 0; i < query.length; i++) {
    if (start + i >= sequence.length) return -1;
    if (sequence[start + i] !== query[i]) return sequence[start + i] - query[i];
  }
  return 0;
}

export function buildIndex(text: string) {
  const sequence = [...codepoints(text), EOS];
  const suffixes = sequence.map((_, index) => index).sort((a, b) => compareSuffix(sequence, a, b));
  return { sequence, suffixes };
}

export function lookupContext(sequence: number[], suffixes: number[], input: string): Result {
  const original = codepoints(input);
  const tail = original.slice(-MAX_CONTEXT);
  const trace: Trace[] = [];
  for (let length = tail.length; length >= 0; length--) {
    const query = length === 0 ? [] : tail.slice(-length);
    const bound = (upper: boolean) => {
      let lo = 0, hi = suffixes.length;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        const comparison = comparePrefix(sequence, suffixes[mid], query);
        trace.push({ query, phase: upper ? 'superior' : 'inferior', lo, hi, mid, comparison });
        if (comparison < 0 || (upper && comparison === 0)) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    const left = bound(false), right = bound(true);
    if (right > left) {
      const counter = new Map<number, number>();
      for (let i = left; i < right; i++) {
        const next = sequence[suffixes[i] + query.length];
        // El centinela EOS es un token válido; se excluye una coincidencia sin sucesor.
        if (next !== undefined) counter.set(next, (counter.get(next) ?? 0) + 1);
      }
      if (counter.size) return { trace, query, left, right, counts: [...counter].sort((a, b) => a[0] - b[0]), truncated: original.length > MAX_CONTEXT };
    }
  }
  throw new Error('El índice debe incluir al menos EOS');
}

export default function InfiniGramExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [context, setContext] = useState('de la'), [step, setStep] = useState(0);
  const index = useMemo(() => buildIndex(CORPUS), []);
  const result = useMemo(() => lookupContext(index.sequence, index.suffixes, context), [index, context]);
  const current = Math.min(step, result.trace.length - 1), trace = result.trace[current];
  const done = current === result.trace.length - 1;
  const nextCount = result.counts.reduce((total, pair) => total + pair[1], 0);
  const maxCount = Math.max(...result.counts.map(pair => pair[1]));
  const nearby = Array.from({ length: Math.min(7, index.suffixes.length) }, (_, i) => Math.max(0, Math.min(index.suffixes.length - 7, trace.mid - 3)) + i);
  const reset = () => { setContext('de la'); setStep(0); };
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Búsqueda de sufijos con un corpus de juguete", "Suffix search on a toy corpus")} onReset={reset}
    hint={tr("Escribe un contexto y recorre las comparaciones binarias hasta encontrar el sufijo más largo con continuación.", "Enter a context and step through binary comparisons to find the longest suffix with a continuation.")}
    controls={<>
      <label style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>{tr("Contexto anterior ", "Previous context ")}<textarea value={context} maxLength={120} onChange={event => { setContext(event.target.value); setStep(0); }} style={{ width: '100%', minHeight: 55, boxSizing: 'border-box', padding: 8, border: '1px solid var(--line)', borderRadius: 5, background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', resize: 'vertical' }}/>
      </label>
      {result.trace.length > 1 && <Slider label={tr("Comparación binaria", "Binary comparison")} min={0} max={result.trace.length-1} step={1} value={current} onChange={setStep}/>}
    </>}
    readouts={<>
      <Readout label={tr("Comparación", "Comparison")} value={`${current+1} / ${result.trace.length}`}/>
      <Readout label={tr("Extremo buscado", "Boundary sought")} value={tr(trace.phase, trace.phase === 'inferior' ? 'lower' : 'upper')}/>
      <Readout label={tr("Intervalo activo", "Active interval")} value={`[${trace.lo}, ${trace.hi})`}/>
      <Readout label={tr("Sufijo consultado", "Queried suffix")} value={textOf(trace.query)}/>
      <Readout label={tr("Orden efectivo", "Effective order")} value={done ? String(result.query.length + 1) : tr("Pendiente", "Pending")}/>
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Índice didáctico de puntos de código sobre el fragmento de entrenamiento de la lección anterior: ", "Teaching index of code points over the previous lesson’s training excerpt: ")}<q>{CORPUS}</q>{tr(". Es una sola secuencia normalizada a NFC y minúsculas, seguida por EOS. No es un índice a escala web ni una medición de Infini-gram de producción.", ". This is a single NFC-normalized and lowercased sequence followed by EOS. It is not a web-scale index or a measurement of production Infini-gram.")}</p>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Se prueba ", "Testing ")}<strong>{textOf(trace.query)}</strong>{tr(", con búsqueda del extremo ", ", searching for the boundary ")}{tr(trace.phase, trace.phase === 'inferior' ? 'lower' : 'upper')}{tr(". El índice central ", ". The middle index ")}{trace.mid} {tr(" está ", " is ")}{trace.comparison < 0 ? tr("antes de", "before") : trace.comparison > 0 ? tr("después de", "after") : tr("en el intervalo de", "within the range of")} {tr(" la consulta. La tabla muestra una ventana del array ordenado; los índices son posiciones en ese array.", " the query. The table shows a window into the sorted array; indices are positions in that array.")}</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)', textAlign: 'left' }}><thead><tr><th>{tr("Índice", "Index")}</th><th>{tr("Inicio en el corpus", "Start in corpus")}</th><th>{tr("Comienzo del sufijo", "Suffix start")}</th></tr></thead><tbody>
      {nearby.map(i => <tr key={i} style={{ background: i === trace.mid ? 'var(--accent-soft)' : 'transparent', borderTop: '1px solid var(--line)' }}><td>{i}{i===trace.mid?tr(" · elegido", " · selected"):''}</td><td>{index.suffixes[i]}</td><td style={{ overflowWrap: 'anywhere' }}>{textOf(index.sequence.slice(index.suffixes[i], index.suffixes[i]+16))}</td></tr>)}
    </tbody></table></div>
    {result.truncated && <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Para mantener visible la búsqueda se toman solo los ", "To keep the search visible, only the last ")}{MAX_CONTEXT} {tr(" últimos puntos de código normalizados.", " normalized code points are used.")}</p>}
    {done ? <>
      <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Sufijo más largo encontrado: ", "Longest suffix found: ")}<strong>{textOf(result.query)}</strong>{tr(". El intervalo final es [", ". The final interval is [")}{result.left}, {result.right}{tr(") y aporta ", ") and yields ")}{nextCount} {tr(" continuaciones, incluido EOS cuando corresponde.", " continuations, including EOS where applicable.")}</p>
      <div style={{maxHeight:260,overflow:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'left'}}><thead><tr><th>{tr("Siguiente", "Next")}</th><th>{tr("Recuento / total", "Count / total")}</th><th>{tr("Probabilidad MLE", "MLE probability")}</th></tr></thead><tbody>{result.counts.map(([token,count])=><tr key={token} style={{borderTop:'1px solid var(--line)'}}><th scope="row">{display(token)}</th><td>{count} / {nextCount}</td><td>{num(count/nextCount,4)}<span aria-hidden="true" style={{display:'block',height:6,background:'var(--surface-2)'}}><span style={{display:'block',height:'100%',width:`${r2(100*count/maxCount)}%`,background:'var(--viz-1)'}}/></span></td></tr>)}</tbody></table></div>
    </> : <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Avanza hasta la última comparación para mostrar la distribución. Si ningún sufijo de la longitud actual tiene continuación, el algoritmo elimina su primer punto y vuelve a buscar.", "Advance to the last comparison to show the distribution. If no suffix of the current length has a continuation, the algorithm removes its first code point and searches again.")}</p>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Los dos extremos de cada intervalo se hallan con búsqueda binaria y la comparación usa el orden numérico de puntos de código, con EOS antes que cualquier carácter. Un contexto vacío cuenta todos los tokens del documento y EOS. La distribución es de frecuencias sobre continuaciones observadas: otras salidas tienen probabilidad cero. No hay interpolación ni estimación de generalización en esta figura.", "Both boundaries of each interval are found with binary search and comparison uses numerical code point order, with EOS before any character. An empty context counts all document tokens and EOS. The distribution consists of frequencies over observed continuations: other outputs have zero probability. There is no interpolation or generalization estimate in this figure.")}</p>
  </Widget>;
}
