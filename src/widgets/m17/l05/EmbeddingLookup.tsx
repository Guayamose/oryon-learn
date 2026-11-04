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

export default function EmbeddingLookup() {
  const [ids, setIds] = useState<number[]>(INITIAL);
  const idBase = useId();
  const result = useMemo(() => evaluate(ids), [ids]);
  const distinct = new Set(ids).size;
  const chosen = new Set(ids);
  const repeated = WORDS.map((_, index) => index).filter(index => ids.filter(id => id === index).length > 1);
  const reset = () => setIds([...INITIAL]);

  return <Widget layout="bottom" ariaLabel="Tabla de embeddings y acumulación de gradientes" onReset={reset}
    hint="Selecciona los índices de tres posiciones y compara cada contribución con la suma por fila."
    controls={<div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      {ids.map((id, position) => <label key={position} htmlFor={`${idBase}-${position}`} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>
        Posición {position + 1}
        <select id={`${idBase}-${position}`} value={id} onChange={event => {
          const next = [...ids]; next[position] = Number(event.target.value); setIds(next);
        }} style={{ padding: '6px 8px', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 5, font: 'inherit' }}>
          {WORDS.map((word, index) => <option key={word} value={index}>{index} · {word}</option>)}
        </select>
      </label>)}
    </div>}
    readouts={<>
      <Readout label="Pérdida de juguete" value={num(result.loss, 2)} />
      <Readout label="Apariciones" value={num(ids.length, 0)} />
      <Readout label="Filas seleccionadas" value={`${num(distinct, 0)} / ${num(WORDS.length, 0)}`} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Tabla y referencias fijadas para este cálculo: no son embeddings aprendidos. Para cada posición usamos <strong>L = ½ Σ ||vector − referencia||²</strong>. Así, su contribución al gradiente es vector − referencia.</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 285, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>Forward y backward por aparición</caption>
      <thead><tr><th scope="col" style={cell}>Posición · token</th><th scope="col" style={cell}>Vector / referencia</th><th scope="col" style={cell}>Gradiente</th></tr></thead>
      <tbody>{ids.map((id, position) => <tr key={position}><th scope="row" style={cell}>{position + 1} · {WORDS[id]} <span style={{ color: 'var(--ink-2)', fontWeight: 400 }}>({id})</span></th><td style={cell}>{pair(result.selected[position])}<br /><span style={{ color: 'var(--ink-2)' }}>{pair(TARGETS[position])}</span></td><td style={cell}>{pair(result.gradients[position])}</td></tr>)}</tbody>
    </table></div>
    <p aria-live="polite" style={{ overflowWrap: 'anywhere', fontSize: 'var(--text-sm)' }}><strong>Concatenación:</strong> [{result.selected.flat().map(value => num(value, 2)).join(', ')}]</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 310, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>Tabla E y gradiente acumulado por fila</caption>
      <thead><tr><th scope="col" style={cell}>Índice · token</th><th scope="col" style={cell}>E[índice]</th><th scope="col" style={cell}>Suma de gradientes</th><th scope="col" style={cell}>Veces</th></tr></thead>
      <tbody>{WORDS.map((word, index) => <tr key={word} style={{ background: chosen.has(index) ? 'var(--surface-2)' : 'transparent' }}>
        <th scope="row" style={cell}>{index} · {word}</th><td style={cell}>{pair(EMBEDDINGS[index])}</td><td style={cell}>{pair(result.accumulated[index])}</td><td style={cell}>{ids.filter(id => id === index).length}</td>
      </tr>)}</tbody>
    </table></div>
    <div aria-live="polite" style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
      {repeated.length ? repeated.map(index => {
        const last = ids.lastIndexOf(index);
        return <p key={index}>Para <strong>{WORDS[index]}</strong>, acumular da {pair(result.accumulated[index])}. Una asignación que conserve solo la última contribución daría {pair(result.gradients[last])}.</p>;
      }) : <p>Sin índices repetidos, sumar o conservar la única contribución de cada fila da el mismo resultado.</p>}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>La segunda cifra de cada celda «vector / referencia» es la referencia. La comparación con la última contribución ilustra un posible resultado de asignar sobre una copia inicial a cero: la escritura con índices repetidos no es una reducción y no debe dependerse de su orden.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Las referencias dependen de la posición y se mantienen fijas al cambiar el token. Una fila no seleccionada tiene gradiente cero para esta pérdida, y una fila repetida recibe la suma de sus contribuciones. El cálculo es una suma, no una media por aparición; no incluye optimizador, regularización ni pesos compartidos con otra capa.</p>
  </Widget>;
}
