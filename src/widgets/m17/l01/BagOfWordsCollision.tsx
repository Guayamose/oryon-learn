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

function TokenLine({ label, tokens }: { label: string; tokens: string[] }) {
  return <div style={{ margin: '10px 0' }}><strong style={{ fontSize: 'var(--text-sm)' }}>{label}</strong>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 5 }}>
      {tokens.length ? tokens.map((token, index) => <span key={index} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', minWidth: 0 }}>
        {index > 0 && <span aria-hidden="true" style={{ color: 'var(--ink-2)' }}>→</span>}
        <span style={{ minWidth: 0, padding: '3px 7px', overflowWrap: 'anywhere', border: '1px solid var(--line)', borderRadius: 4, background: 'var(--surface-2)', color: 'var(--ink)' }}>{token}</span>
      </span>) : <span style={{ color: 'var(--ink-2)' }}>Sin tokens</span>}
    </div>
  </div>;
}

export default function BagOfWordsCollision() {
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

  return <Widget layout="bottom" ariaLabel="Comparación de bolsas de palabras y bigramas" onReset={reset}
    hint="Edita ambas frases o carga un ejemplo. Cambia la representación y compara los recuentos alineados."
    controls={<>
      <label htmlFor={firstId} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>Frase A<textarea id={firstId} value={first} maxLength={200} onChange={event => setFirst(event.target.value)} style={inputStyle}/></label>
      <label htmlFor={secondId} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>Frase B<textarea id={secondId} value={second} maxLength={200} onChange={event => setSecond(event.target.value)} style={inputStyle}/></label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}><Button onClick={() => chooseExample('meaning')}>Perro y hombre</Button><Button onClick={() => chooseExample('bigram')}>Colisión de bigramas</Button></div>
      <Segmented<Mode> label="Representación" value={mode} onChange={setMode} options={[{ value: 'unigram', label: 'Palabras y signos' }, { value: 'bigram', label: 'Bigramas' }]}/>
    </>}
    readouts={<>
      <Readout label="Recuento A" value={num(mode === 'unigram' ? a.length : Math.max(0, a.length - 1), 0)}/>
      <Readout label="Recuento B" value={num(mode === 'unigram' ? b.length : Math.max(0, b.length - 1), 0)}/>
      <Readout label="Coordenadas observadas" value={num(keys.length, 0)}/>
      <Readout label="¿Vectores iguales?" value={same ? 'Sí' : 'No'}/>
    </>}>
    <TokenLine label="Orden de A" tokens={a}/>
    <TokenLine label="Orden de B" tokens={b}/>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{same ? 'Las representaciones coinciden' : 'Las representaciones son distintas'}{keys.length === 0 ? ': no hay ninguna coordenada observada.' : '.'} La igualdad se comprueba en cada coordenada, incluidos los ceros.</p>
    <div style={{ maxHeight: 330, overflow: 'auto', marginTop: 8 }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)', tableLayout: 'fixed' }}>
      <thead><tr><th scope="col" style={{ textAlign: 'left', width: '40%' }}>Coordenada</th><th scope="col" style={{ textAlign: 'left', width: '30%' }}>Frase A</th><th scope="col" style={{ textAlign: 'left', width: '30%' }}>Frase B</th></tr></thead>
      <tbody>{keys.map(key => {
        const label = (JSON.parse(key) as string[]).join(' → ');
        const countA = countsA.get(key) ?? 0, countB = countsB.get(key) ?? 0;
        return <tr key={key} style={{ borderTop: '1px solid var(--line)' }}><th scope="row" style={{ textAlign: 'left', padding: '6px 4px', overflowWrap: 'anywhere' }}>{label}</th>
          {[countA, countB].map((count, index) => <td key={index} style={{ padding: '6px 4px' }}><span style={{ display: 'block', fontVariantNumeric: 'tabular-nums' }}>{count}</span><span aria-hidden="true" style={{ display: 'block', height: 7, background: 'var(--surface-2)' }}><span style={{ display: 'block', height: '100%', width: `${r2(100 * count / maxCount)}%`, background: index === 0 ? 'var(--viz-1)' : 'var(--viz-2)' }}/></span></td>)}
        </tr>;
      })}</tbody>
    </table></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Se normaliza a NFC y minúsculas; letras, números y guion bajo forman palabras, cada signo no blanco es otro token y los espacios se descartan. Esta regla difiere de la celda y de la figura de sorpresa: aquí se conservan dígitos decimales y guion bajo y se separan apóstrofos. Los bigramas son pares consecutivos ordenados, sin marcadores de inicio ni fin. Cada barra usa el mayor recuento de esta comparación como escala.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>En esta pareja hay {num(vocabSize, 0)} tokens distintos y hasta {num(vocabSize * vocabSize, 0)} bigramas posibles con ese vocabulario. La tabla muestra solo coordenadas observadas en alguna frase; los ceros no observados por ambas no cambian la igualdad. Que los vectores coincidan no implica que el texto o su significado sean iguales.</p>
  </Widget>;
}
