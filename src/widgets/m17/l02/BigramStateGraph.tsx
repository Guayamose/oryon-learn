import { useId, useRef, useState } from 'react';
import { Button, Readout, Select, Widget, num, r2, rng, useNarrow } from '@/widgets/kit';

// Una secuencia de juguete, no una muestra ni un resultado de un corpus real.
const sequence = ['el', 'gato', 'mira', 'el', 'perro', 'mira', 'el', 'gato', 'duerme'] as const;
const words = ['el', 'gato', 'perro', 'mira', 'duerme'] as const;
type Word = typeof words[number];
const widePositions: Record<Word, [number, number]> = {
  el: [300, 40], gato: [115, 130], perro: [485, 130], mira: [300, 175], duerme: [115, 250],
};
const narrowPositions: Record<Word, [number, number]> = {
  el: [175, 40], gato: [62, 130], perro: [288, 130], mira: [175, 175], duerme: [62, 250],
};
const count = Object.fromEntries(words.map(word => [word, 0])) as Record<Word, number>;
const pairs = Object.fromEntries(words.map(word => [word, Object.fromEntries(words.map(next => [next, 0]))])) as Record<Word, Record<Word, number>>;
sequence.forEach((word, i) => { count[word]++; pairs[word][sequence[(i + 1) % sequence.length]]++; });
const edges = words.flatMap(from => words.filter(to => pairs[from][to] > 0).map(to => ({from, to, probability: pairs[from][to] / count[from]})));
type Walk = { current: Word; total: number; visits: Record<Word, number>; trace: Word[] };
const initialWalk = (): Walk => ({ current: 'el', total: 0, visits: Object.fromEntries(words.map(word => [word, 0])) as Record<Word, number>, trace: ['el'] });

export default function BigramStateGraph({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [focus, setFocus] = useState<Word>('el');
  const [walk, setWalk] = useState<Walk>(initialWalk);
  const generator = useRef(rng(42));
  const marker = `arrow-${useId().replace(/:/g, '')}`;
  const narrow = useNarrow(), positions = narrow ? narrowPositions : widePositions;
  const advance = (steps: number) => {
    let current = walk.current;
    const visits = {...walk.visits};
    let trace = [...walk.trace];
    for (let step = 0; step < steps; step++) {
      let draw = generator.current.uniform() * count[current];
      let next: Word = current;
      for (const candidate of words) {
        draw -= pairs[current][candidate];
        if (draw < 0) { next = candidate; break; }
      }
      current = next;
      visits[current]++;
      trace = [...trace, current].slice(-12);
    }
    setWalk({current, total: walk.total + steps, visits, trace});
  };
  const reset = () => { generator.current = rng(42); setFocus('el'); setWalk(initialWalk()); };
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Grafo de bigramas y paseo aleatorio", "Bigram graph and random walk")} onReset={reset}
    hint={tr("Elige un estado para inspeccionar sus sucesores y avanza el paseo con una semilla reproducible.", "Choose a state to inspect its successors and advance the walk with a reproducible seed.")}
    controls={<>
      <Select<Word> label={tr("Estado que inspeccionar", "State to inspect")} value={focus} onChange={setFocus} options={words.map(word => ({value: word, label: word}))}/>
      <div style={{display:'flex',flexWrap:'wrap',gap:8}}><Button variant="primary" onClick={() => advance(1)}>{tr("Un paso", "One step")}</Button><Button onClick={() => advance(100)}>{tr("100 pasos", "100 steps")}</Button><Button onClick={() => advance(1000)}>{tr("1.000 pasos", "1,000 steps")}</Button></div>
    </>}
    readouts={<><Readout label={tr("Estado del paseo", "Walk state")} value={walk.current} emphasis/><Readout label={tr("Transiciones sorteadas", "Sampled transitions")} value={String(walk.total)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Secuencia de juguete: ", "Toy sequence: ")}<q>{sequence.join(' ')}</q>{tr(". Se añade la transición del último token al primero; cada flecha representa un par observado y su grosor es proporcional a su probabilidad condicional.", ". A transition from the last token to the first is added; each arrow represents an observed pair and its width is proportional to its conditional probability.")}</p>
    <svg viewBox={`0 0 ${narrow ? 350 : 600} 290`} role="img" aria-label={tr("Grafo dirigido de los cinco estados; el selector permite inspeccionar las probabilidades de salida", "Directed graph of five states; use the selector to inspect outgoing probabilities")} style={{width:'100%',display:'block',height:'auto'}}>
      <defs><marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M 0 0 L 8 4 L 0 8 Z" fill="var(--ink-2)"/></marker></defs>
      {edges.map(({from,to,probability})=>{
        const [x1,y1]=positions[from], [x2,y2]=positions[to], dx=x2-x1, dy=y2-y1, length=Math.hypot(dx,dy), ux=dx/length, uy=dy/length;
        return <line key={`${from}-${to}`} x1={r2(x1+ux*30)} y1={r2(y1+uy*30)} x2={r2(x2-ux*32)} y2={r2(y2-uy*32)} stroke={from===focus?'var(--viz-1)':'var(--ink-2)'} strokeWidth={r2(6*probability)} opacity={from===focus?1:0.45} markerEnd={`url(#${marker})`}/>;
      })}
      {words.map(word=><g key={word}><circle cx={positions[word][0]} cy={positions[word][1]} r="28" fill="var(--surface)" stroke={word===focus?'var(--viz-1)':'var(--line)'} strokeWidth={word===focus?3:1.5}/><text x={positions[word][0]} y={positions[word][1]+4} fill="var(--ink)" textAnchor="middle" fontSize="13">{word}</text>{walk.current===word&&<circle cx={positions[word][0]+23} cy={positions[word][1]-22} r="6" fill="var(--viz-2)"/>}</g>)}
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("El borde destacado identifica el estado inspeccionado; el punto de color marca la posición del paseo. Las flechas atenuadas siguen formando parte de la cadena.", "The highlighted border identifies the inspected state; the colored dot marks the walk position. Faded arrows are still part of the chain.")}</p>
    <p style={{fontSize:'var(--text-sm)'}}><strong>{tr("Salidas de ", "Outgoing transitions from ")}{focus}:</strong> {words.filter(word=>pairs[focus][word]>0).map(word=>`${word}: ${pairs[focus][word]}/${count[focus]} = ${num(pairs[focus][word]/count[focus],3)}`).join(' · ')}.</p>
    <p style={{fontSize:'var(--text-sm)',overflowWrap:'anywhere'}} aria-live="polite"><strong>{tr("Últimos estados:", "Recent states:")}</strong> {walk.trace.join(' → ')}{walk.total>walk.trace.length-1?tr(" (se muestran solo los últimos)", " (only the most recent are shown)"):''}.</p>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>Token</th><th scope="col" style={{textAlign:'right'}}>{tr("Unigramas", "Unigrams")}</th><th scope="col" style={{textAlign:'right'}}>{tr("Visitas", "Visits")}</th></tr></thead><tbody>
      {words.map(word=><tr key={word} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{word}</th><td style={{textAlign:'right'}}>{count[word]}/{sequence.length} = {num(count[word]/sequence.length,3)}</td><td style={{textAlign:'right'}}>{walk.total?`${walk.visits[word]}/${walk.total} = ${num(walk.visits[word]/walk.total,3)}`:tr("Sin pasos", "No steps")}</td></tr>)}
    </tbody></table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Cada visita cuenta el estado de llegada; el estado inicial no entra en el denominador. La semilla es 42. El cierre circular equilibra las entradas y salidas de cada token, así que la frecuencia unigrama es estacionaria. En esta cadena finita todos los estados se comunican: las frecuencias de visita convergen a esa distribución casi seguramente, aunque un paseo finito puede diferir. La cadena tiene período 3: desde «el» se vuelve a «el» cada tres pasos, por lo que la distribución a tiempo fijo no converge desde ese estado. Circularizar no equivale al modelo de frases con inicio y EOS.", "Each visit counts the arrival state; the initial state is excluded from the denominator. The seed is 42. Circular closure balances each token’s arrivals and departures, so unigram frequency is stationary. All states communicate in this finite chain: visit frequencies converge almost surely to that distribution, although a finite walk can differ. The chain has period 3: from «el» it returns to «el» every three steps, so the fixed-time distribution does not converge from that state. Circularization is not equivalent to a sentence model with start and EOS.")}</p>
  </Widget>;
}
