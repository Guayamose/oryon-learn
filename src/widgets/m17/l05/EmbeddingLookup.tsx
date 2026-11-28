import { useId, useMemo, useState } from 'react';
import { Readout, Widget, num } from '@/widgets/kit';

type Pair = [number, number];
const WORDS = ['gato', 'perro', 'ave'] as const;
const EMBEDDINGS: Pair[] = [[1, 2], [-1, 1], [0, -1]];
const TARGETS: Pair[] = [[0, 0], [1, 0], [0, 1]];
const INITIAL = [0, 1, 0];

// L = 1/2 suma de las distancias cuadráticas de cada salida a su referencia.
function evaluate(ids: number[]) {
  const selected = ids.map(id => EMBEDDINGS[id]);
  const gradients: Pair[] = selected.map((v, position) => [v[0] - TARGETS[position][0], v[1] - TARGETS[position][1]]);
  const accumulated: Pair[] = WORDS.map(() => [0, 0]);
  ids.forEach((id, position) => {
    accumulated[id][0] += gradients[position][0];
    accumulated[id][1] += gradients[position][1];
  });
  const loss = gradients.reduce((sum, g) => sum + (g[0] ** 2 + g[1] ** 2) / 2, 0);
  return { selected, gradients, accumulated, loss };
}

function pair(values: Pair) { return `(${num(values[0], 2)}, ${num(values[1], 2)})`; }
const cell = { padding: '6px 7px', borderBottom: '1px solid var(--line)', textAlign: 'left' as const };

export default function EmbeddingLookup({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [ids, setIds] = useState<number[]>(INITIAL);
  const idBase = useId();
  const result = useMemo(() => evaluate(ids), [ids]);
  const distinct = new Set(ids).size;
  const chosen = new Set(ids);
  const repeated = WORDS.map((_, index) => index).filter(index => ids.filter(id => id === index).length > 1);
  const reset = () => setIds([...INITIAL]);

  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Tabla de embeddings y acumulación de gradientes", "Embedding table and gradient accumulation")} onReset={reset}
    hint={tr("Selecciona los índices de tres posiciones y compara cada contribución con la suma por fila.", "Select indices for three positions and compare each contribution with the sum per row.")}
    controls={<div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      {ids.map((id, position) => <label key={position} htmlFor={`${idBase}-${position}`} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>
        {tr(" Posición ", " Position ")}{position + 1}
        <select id={`${idBase}-${position}`} value={id} onChange={event => {
          const next = [...ids]; next[position] = Number(event.target.value); setIds(next);
        }} style={{ padding: '6px 8px', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 5, font: 'inherit' }}>
          {WORDS.map((word, index) => <option key={word} value={index}>{index} · {word}</option>)}
        </select>
      </label>)}
    </div>}
    readouts={<>
      <Readout label={tr("Pérdida de juguete", "Toy loss")} value={num(result.loss, 2)} />
      <Readout label={tr("Apariciones", "Occurrences")} value={num(ids.length, 0)} />
      <Readout label={tr("Filas seleccionadas", "Selected rows")} value={`${num(distinct, 0)} / ${num(WORDS.length, 0)}`} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Tabla y referencias fijadas para este cálculo: no son embeddings aprendidos. Para cada posición usamos ", "Table and targets are fixed for this calculation: they are not learned embeddings. For each position we use ")}<strong>L = ½ Σ ||vector − referencia||²</strong>{tr(". Así, su contribución al gradiente es vector − referencia.", ". Thus its gradient contribution is vector − target.")}</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 285, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>{tr("Forward y backward por aparición", "Forward and backward per occurrence")}</caption>
      <thead><tr><th scope="col" style={cell}>{tr("Posición · token", "Position · token")}</th><th scope="col" style={cell}>{tr("Vector / referencia", "Vector / target")}</th><th scope="col" style={cell}>{tr("Gradiente", "Gradient")}</th></tr></thead>
      <tbody>{ids.map((id, position) => <tr key={position}><th scope="row" style={cell}>{position + 1} · {WORDS[id]} <span style={{ color: 'var(--ink-2)', fontWeight: 400 }}>({id})</span></th><td style={cell}>{pair(result.selected[position])}<br /><span style={{ color: 'var(--ink-2)' }}>{pair(TARGETS[position])}</span></td><td style={cell}>{pair(result.gradients[position])}</td></tr>)}</tbody>
    </table></div>
    <p aria-live="polite" style={{ overflowWrap: 'anywhere', fontSize: 'var(--text-sm)' }}><strong>{tr("Concatenación:", "Concatenation:")}</strong> [{result.selected.flat().map(value => num(value, 2)).join(', ')}]</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 310, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>{tr("Tabla E y gradiente acumulado por fila", "E table and accumulated gradient per row")}</caption>
      <thead><tr><th scope="col" style={cell}>{tr("Índice · token", "Index · token")}</th><th scope="col" style={cell}>{tr("E[índice]", "E[index]")}</th><th scope="col" style={cell}>{tr("Suma de gradientes", "Sum of gradients")}</th><th scope="col" style={cell}>{tr("Veces", "Occurrences")}</th></tr></thead>
      <tbody>{WORDS.map((word, index) => <tr key={word} style={{ background: chosen.has(index) ? 'var(--surface-2)' : 'transparent' }}>
        <th scope="row" style={cell}>{index} · {word}</th><td style={cell}>{pair(EMBEDDINGS[index])}</td><td style={cell}>{pair(result.accumulated[index])}</td><td style={cell}>{ids.filter(id => id === index).length}</td>
      </tr>)}</tbody>
    </table></div>
    <div aria-live="polite" style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
      {repeated.length ? repeated.map(index => {
        const last = ids.lastIndexOf(index);
        return <p key={index}>{tr("Para ", "For ")}<strong>{WORDS[index]}</strong>{tr(", acumular da ", ", accumulation gives ")}{pair(result.accumulated[index])}{tr(". Una asignación que conserve solo la última contribución daría ", ". An assignment retaining only the last contribution would give ")}{pair(result.gradients[last])}.</p>;
      }) : <p>{tr("Sin índices repetidos, sumar o conservar la única contribución de cada fila da el mismo resultado.", "Without repeated indices, summing or retaining the only contribution for each row gives the same result.")}</p>}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("La segunda cifra de cada celda «vector / referencia» es la referencia. La comparación con la última contribución ilustra un posible resultado de asignar sobre una copia inicial a cero: la escritura con índices repetidos no es una reducción y no debe dependerse de su orden.", "The second value in each «vector / target» cell is the target. Comparison with the last contribution illustrates a possible result of assignment into an initially zero copy: writing with repeated indices is not a reduction and its order must not be relied upon.")}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Las referencias dependen de la posición y se mantienen fijas al cambiar el token. Una fila no seleccionada tiene gradiente cero para esta pérdida, y una fila repetida recibe la suma de sus contribuciones. El cálculo es una suma, no una media por aparición; no incluye optimizador, regularización ni pesos compartidos con otra capa.", "Targets depend on position and remain fixed when the token changes. An unselected row has zero gradient for this loss, and a repeated row receives the sum of its contributions. The calculation is a sum, not a mean per occurrence; it excludes an optimizer, regularization and weights shared with another layer.")}</p>
  </Widget>;
}
