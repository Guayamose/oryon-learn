import { useId, useMemo, useState } from 'react';
import { Button, Readout, Segmented, Widget, num, r2 } from '@/widgets/kit';

type Mode = 'unigram' | 'bigram';
const FIRST = 'el perro mordió al hombre';
const SECOND = 'el hombre mordió al perro';

// NFC y minúsculas son una convención del ejemplo, no un analizador lingüístico.
function tokenize(text: string): string[] {
  return text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];
}

function features(tokens: string[], mode: Mode): Map<string, number> {
  const groups = mode === 'unigram' ? tokens.map(token => [token]) : tokens.slice(1).map((token, index) => [tokens[index], token]);
  const result = new Map<string, number>();
  for (const group of groups) {
    const key = JSON.stringify(group);
    result.set(key, (result.get(key) ?? 0) + 1);
  }
  return result;
}

function TokenLine({ label, tokens, locale }: { label: string; tokens: string[]; locale: 'es' | 'en' }) {
  return <div style={{ margin: '10px 0' }}><strong style={{ fontSize: 'var(--text-sm)' }}>{label}</strong>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 5 }}>
      {tokens.length ? tokens.map((token, index) => <span key={index} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', minWidth: 0 }}>
        {index > 0 && <span aria-hidden="true" style={{ color: 'var(--ink-2)' }}>→</span>}
        <span style={{ minWidth: 0, padding: '3px 7px', overflowWrap: 'anywhere', border: '1px solid var(--line)', borderRadius: 4, background: 'var(--surface-2)', color: 'var(--ink)' }}>{token}</span>
      </span>) : <span style={{ color: 'var(--ink-2)' }}>{locale === 'en' ? 'No tokens' : 'Sin tokens'}</span>}
    </div>
  </div>;
}

export default function BagOfWordsCollision({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [first, setFirst] = useState(FIRST);
  const [second, setSecond] = useState(SECOND);
  const [mode, setMode] = useState<Mode>('unigram');
  const firstId = useId(), secondId = useId();
  const a = useMemo(() => tokenize(first), [first]);
  const b = useMemo(() => tokenize(second), [second]);
  const countsA = useMemo(() => features(a, mode), [a, mode]);
  const countsB = useMemo(() => features(b, mode), [b, mode]);
  const keys = Array.from(new Set([...countsA.keys(), ...countsB.keys()])).sort();
  const same = keys.every(key => (countsA.get(key) ?? 0) === (countsB.get(key) ?? 0));
  const vocabSize = new Set([...a, ...b]).size;
  const maxCount = Math.max(1, ...keys.map(key => Math.max(countsA.get(key) ?? 0, countsB.get(key) ?? 0)));
  const reset = () => { setFirst(FIRST); setSecond(SECOND); setMode('unigram'); };
  const chooseExample = (which: 'meaning' | 'bigram') => {
    if (which === 'meaning') { setFirst(FIRST); setSecond(SECOND); }
    else { setFirst('a b a c a'); setSecond('a c a b a'); }
  };
  const inputStyle = { width: '100%', boxSizing: 'border-box' as const, minHeight: 60, padding: 8, border: '1px solid var(--line)', borderRadius: 5, background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', resize: 'vertical' as const };

  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Comparación de bolsas de palabras y bigramas", "Bag-of-words and bigram comparison")} onReset={reset}
    hint={tr("Edita ambas frases o carga un ejemplo. Cambia la representación y compara los recuentos alineados.", "Edit both sentences or load an example. Change the representation and compare aligned counts.")}
    controls={<>
      <label htmlFor={firstId} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>{tr("Frase A", "Sentence A")}<textarea id={firstId} value={first} maxLength={200} onChange={event => setFirst(event.target.value)} style={inputStyle}/></label>
      <label htmlFor={secondId} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>{tr("Frase B", "Sentence B")}<textarea id={secondId} value={second} maxLength={200} onChange={event => setSecond(event.target.value)} style={inputStyle}/></label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}><Button onClick={() => chooseExample('meaning')}>{tr("Perro y hombre", "Dog and man")}</Button><Button onClick={() => chooseExample('bigram')}>{tr("Colisión de bigramas", "Bigram collision")}</Button></div>
      <Segmented<Mode> label={tr("Representación", "Representation")} value={mode} onChange={setMode} options={[{ value: 'unigram', label: tr("Palabras y signos", "Words and punctuation") }, { value: 'bigram', label: tr("Bigramas", "Bigrams") }]}/>
    </>}
    readouts={<>
      <Readout label={tr("Recuento A", "Count A")} value={num(mode === 'unigram' ? a.length : Math.max(0, a.length - 1), 0)}/>
      <Readout label={tr("Recuento B", "Count B")} value={num(mode === 'unigram' ? b.length : Math.max(0, b.length - 1), 0)}/>
      <Readout label={tr("Coordenadas observadas", "Observed coordinates")} value={num(keys.length, 0)}/>
      <Readout label={tr("¿Vectores iguales?", "Equal vectors?")} value={same ? tr("Sí", "Yes") : 'No'}/>
    </>}>
    <TokenLine locale={locale} label={tr("Orden de A", "Order of A")} tokens={a}/>
    <TokenLine locale={locale} label={tr("Orden de B", "Order of B")} tokens={b}/>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{same ? tr("Las representaciones coinciden", "The representations match") : tr("Las representaciones son distintas", "The representations differ")}{keys.length === 0 ? tr(": no hay ninguna coordenada observada.", ": no coordinate is observed.") : '.'} {tr(" La igualdad se comprueba en cada coordenada, incluidos los ceros.", " Equality is checked at each coordinate, including zeroes.")}</p>
    <div style={{ maxHeight: 330, overflow: 'auto', marginTop: 8 }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)', tableLayout: 'fixed' }}>
      <thead><tr><th scope="col" style={{ textAlign: 'left', width: '40%' }}>{tr("Coordenada", "Coordinate")}</th><th scope="col" style={{ textAlign: 'left', width: '30%' }}>{tr("Frase A", "Sentence A")}</th><th scope="col" style={{ textAlign: 'left', width: '30%' }}>{tr("Frase B", "Sentence B")}</th></tr></thead>
      <tbody>{keys.map(key => {
        const label = (JSON.parse(key) as string[]).join(' → ');
        const countA = countsA.get(key) ?? 0, countB = countsB.get(key) ?? 0;
        return <tr key={key} style={{ borderTop: '1px solid var(--line)' }}><th scope="row" style={{ textAlign: 'left', padding: '6px 4px', overflowWrap: 'anywhere' }}>{label}</th>
          {[countA, countB].map((count, index) => <td key={index} style={{ padding: '6px 4px' }}><span style={{ display: 'block', fontVariantNumeric: 'tabular-nums' }}>{count}</span><span aria-hidden="true" style={{ display: 'block', height: 7, background: 'var(--surface-2)' }}><span style={{ display: 'block', height: '100%', width: `${r2(100 * count / maxCount)}%`, background: index === 0 ? 'var(--viz-1)' : 'var(--viz-2)' }}/></span></td>)}
        </tr>;
      })}</tbody>
    </table></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Se normaliza a NFC y minúsculas; letras, números y guion bajo forman palabras, cada signo no blanco es otro token y los espacios se descartan. Esta regla difiere de la celda y de la figura de sorpresa: aquí se conservan dígitos decimales y guion bajo y se separan apóstrofos. Los bigramas son pares consecutivos ordenados, sin marcadores de inicio ni fin. Cada barra usa el mayor recuento de esta comparación como escala.", "Text is NFC normalized and lowercased; letters, numbers and underscores form words, each non-whitespace punctuation mark is another token and spaces are discarded. This rule differs from the cell and surprisal figure: decimal digits and underscores are retained here and apostrophes split. Bigrams are ordered consecutive pairs, without start or end markers. Each bar uses the largest count in this comparison as its scale.")}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("En esta pareja hay ", "In this pair there are ")}{num(vocabSize, 0)} {tr(" tokens distintos y hasta ", " distinct tokens and up to ")}{num(vocabSize * vocabSize, 0)} {tr(" bigramas posibles con ese vocabulario. La tabla muestra solo coordenadas observadas en alguna frase; los ceros no observados por ambas no cambian la igualdad. Que los vectores coincidan no implica que el texto o su significado sean iguales.", " possible bigrams with that vocabulary. The table shows only coordinates observed in either sentence; zeroes observed in neither do not change equality. Matching vectors do not imply matching text or meaning.")}</p>
  </Widget>;
}
