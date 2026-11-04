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

export default function InfiniGramExplorer() {
  const [context, setContext] = useState('de la'), [step, setStep] = useState(0);
  const index = useMemo(() => buildIndex(CORPUS), []);
  const result = useMemo(() => lookupContext(index.sequence, index.suffixes, context), [index, context]);
  const current = Math.min(step, result.trace.length - 1), trace = result.trace[current];
  const done = current === result.trace.length - 1;
  const nextCount = result.counts.reduce((total, pair) => total + pair[1], 0);
  const maxCount = Math.max(...result.counts.map(pair => pair[1]));
  const nearby = Array.from({ length: Math.min(7, index.suffixes.length) }, (_, i) => Math.max(0, Math.min(index.suffixes.length - 7, trace.mid - 3)) + i);
  const reset = () => { setContext('de la'); setStep(0); };
  return <Widget layout="bottom" ariaLabel="Búsqueda de sufijos con un corpus de juguete" onReset={reset}
    hint="Escribe un contexto y recorre las comparaciones binarias hasta encontrar el sufijo más largo con continuación."
    controls={<>
      <label style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>Contexto anterior
        <textarea value={context} maxLength={120} onChange={event => { setContext(event.target.value); setStep(0); }} style={{ width: '100%', minHeight: 55, boxSizing: 'border-box', padding: 8, border: '1px solid var(--line)', borderRadius: 5, background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', resize: 'vertical' }}/>
      </label>
      {result.trace.length > 1 && <Slider label="Comparación binaria" min={0} max={result.trace.length-1} step={1} value={current} onChange={setStep}/>}
    </>}
    readouts={<>
      <Readout label="Comparación" value={`${current+1} / ${result.trace.length}`}/>
      <Readout label="Extremo buscado" value={trace.phase}/>
      <Readout label="Intervalo activo" value={`[${trace.lo}, ${trace.hi})`}/>
      <Readout label="Sufijo consultado" value={textOf(trace.query)}/>
      <Readout label="Orden efectivo" value={done ? String(result.query.length + 1) : 'Pendiente'}/>
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Índice didáctico de puntos de código sobre el fragmento de entrenamiento de la lección anterior: <q>{CORPUS}</q>. Es una sola secuencia normalizada a NFC y minúsculas, seguida por EOS. No es un índice a escala web ni una medición de Infini-gram de producción.</p>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Se prueba <strong>{textOf(trace.query)}</strong>, con búsqueda del extremo {trace.phase}. El índice central {trace.mid} está {trace.comparison < 0 ? 'antes de' : trace.comparison > 0 ? 'después de' : 'en el intervalo de'} la consulta. La tabla muestra una ventana del array ordenado; los índices son posiciones en ese array.</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)', textAlign: 'left' }}><thead><tr><th>Índice</th><th>Inicio en el corpus</th><th>Comienzo del sufijo</th></tr></thead><tbody>
      {nearby.map(i => <tr key={i} style={{ background: i === trace.mid ? 'var(--accent-soft)' : 'transparent', borderTop: '1px solid var(--line)' }}><td>{i}{i===trace.mid?' · elegido':''}</td><td>{index.suffixes[i]}</td><td style={{ overflowWrap: 'anywhere' }}>{textOf(index.sequence.slice(index.suffixes[i], index.suffixes[i]+16))}</td></tr>)}
    </tbody></table></div>
    {result.truncated && <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Para mantener visible la búsqueda se toman solo los {MAX_CONTEXT} últimos puntos de código normalizados.</p>}
    {done ? <>
      <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Sufijo más largo encontrado: <strong>{textOf(result.query)}</strong>. El intervalo final es [{result.left}, {result.right}) y aporta {nextCount} continuaciones, incluido EOS cuando corresponde.</p>
      <div style={{maxHeight:260,overflow:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'left'}}><thead><tr><th>Siguiente</th><th>Recuento / total</th><th>Probabilidad MLE</th></tr></thead><tbody>{result.counts.map(([token,count])=><tr key={token} style={{borderTop:'1px solid var(--line)'}}><th scope="row">{display(token)}</th><td>{count} / {nextCount}</td><td>{num(count/nextCount,4)}<span aria-hidden="true" style={{display:'block',height:6,background:'var(--surface-2)'}}><span style={{display:'block',height:'100%',width:`${r2(100*count/maxCount)}%`,background:'var(--viz-1)'}}/></span></td></tr>)}</tbody></table></div>
    </> : <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Avanza hasta la última comparación para mostrar la distribución. Si ningún sufijo de la longitud actual tiene continuación, el algoritmo elimina su primer punto y vuelve a buscar.</p>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Los dos extremos de cada intervalo se hallan con búsqueda binaria y la comparación usa el orden numérico de puntos de código, con EOS antes que cualquier carácter. Un contexto vacío cuenta todos los tokens del documento y EOS. La distribución es de frecuencias sobre continuaciones observadas: otras salidas tienen probabilidad cero. No hay interpolación ni estimación de generalización en esta figura.</p>
  </Widget>;
}
