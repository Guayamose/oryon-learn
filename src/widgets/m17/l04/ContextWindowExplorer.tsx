import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';

// Secuencia explícita de juguete, no datos de un corpus ni vecinos estimados.
const TOKENS = ['el', 'gato', 'mira', 'al', 'gato'];
const VOCABULARY = Array.from(new Set(TOKENS));
type Direction = 'both' | 'left' | 'right';

function included(focus: number, context: number, radius: number, direction: Direction): boolean {
  const offset = context - focus;
  return offset !== 0 && Math.abs(offset) <= radius &&
    (direction === 'both' || (direction === 'left' ? offset < 0 : offset > 0));
}

function countPairs(radius: number, direction: Direction): number[][] {
  const matrix = VOCABULARY.map(() => VOCABULARY.map(() => 0));
  TOKENS.forEach((word, i) => TOKENS.forEach((context, j) => {
    if (included(i, j, radius, direction)) {
      matrix[VOCABULARY.indexOf(word)][VOCABULARY.indexOf(context)]++;
    }
  }));
  return matrix;
}

export default function ContextWindowExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [radius, setRadius] = useState(1);
  const [direction, setDirection] = useState<Direction>('both');
  const [focus, setFocus] = useState(1);
  const matrix = useMemo(() => countPairs(radius, direction), [radius, direction]);
  const contexts = TOKENS.map((_, index) => index).filter(index => included(focus, index, radius, direction));
  const total = matrix.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0);
  const symmetric = matrix.every((row, i) => row.every((count, j) => count === matrix[j][i]));
  const reset = () => { setRadius(1); setDirection('both'); setFocus(1); };
  const headerStyle = { padding: '7px 5px', borderBottom: '1px solid var(--line)', textAlign: 'center' as const };

  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Ventanas de contexto y matriz de coocurrencias", "Context windows and co-occurrence matrix")} onReset={reset}
    hint={tr("Cambia el alcance y el sentido, y selecciona una posición para ver qué contextos aporta.", "Change the range and direction, and select a position to see which contexts it contributes.")}
    controls={<>
      <Slider label={tr("Distancia máxima en tokens", "Maximum distance in tokens")} min={1} max={4} step={1} value={radius} onChange={setRadius} />
      <Segmented<Direction> label={tr("Dirección de los contextos", "Context direction")} value={direction} onChange={setDirection} options={[
        { value: 'left', label: tr("Izquierda", "Left") }, { value: 'both', label: tr("Ambas", "Both") }, { value: 'right', label: tr("Derecha", "Right") },
      ]} />
    </>}
    readouts={<>
      <Readout label={tr("Posición focal", "Focus position")} value={`${focus + 1} · ${TOKENS[focus]}`} />
      <Readout label={tr("Contextos de esa posición", "Contexts of that position")} value={num(contexts.length, 0)} />
      <Readout label={tr("Pares de toda la frase", "Pairs in the whole sentence")} value={num(total, 0)} />
      <Readout label={tr("Matriz simétrica", "Symmetric matrix")} value={symmetric ? tr("Sí", "Yes") : 'No'} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{tr("Frase de juguete: ", "Toy sentence: ")}<strong>el gato mira al gato</strong>{tr(". Elige una posición, no un tipo: las dos apariciones de «gato» tienen contextos distintos.", ". Choose a position, not a type: the two occurrences of «gato» have different contexts.")}</p>
    <div role="group" aria-label={tr("Posición focal en la frase", "Focus position in the sentence")} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '12px 0' }}>
      {TOKENS.map((word, index) => {
        const selected = index === focus, isContext = contexts.includes(index);
        return <button key={index} type="button" onClick={() => setFocus(index)} aria-pressed={selected}
          aria-label={(locale === 'en' ? `Position ${index + 1}: ${word}${isContext ? ', context of the selected position' : ''}` : `Posición ${index + 1}: ${word}${isContext ? ', contexto de la posición elegida' : ''}`)}
          style={{ padding: '7px 9px', borderRadius: 5, border: `2px solid ${selected ? 'var(--viz-1)' : isContext ? 'var(--viz-2)' : 'var(--line)'}`, background: selected || isContext ? 'var(--surface-2)' : 'var(--surface)', color: 'var(--ink)', font: 'inherit', cursor: 'pointer' }}>
          <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{index + 1}{selected ? tr(" · foco", " · focus") : isContext ? tr(" · contexto", " · context") : ''}</span>{word}
        </button>;
      })}
    </div>
    <p aria-live="polite" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{tr("La posición ", "Position ")}{focus + 1} {contexts.length ? (locale === 'en' ? `contributes ${contexts.map(index => `${TOKENS[focus]} → ${TOKENS[index]} (${index + 1})`).join(', ')}` : `aporta ${contexts.map(index => `${TOKENS[focus]} → ${TOKENS[index]} (${index + 1})`).join(', ')}`) : tr("no aporta ningún par con esta dirección y distancia", "contributes no pairs with this direction and distance")}{tr(". La tabla suma las contribuciones de ", ". The table sums contributions from ")}<strong>{tr("todas", "all")}</strong> {tr(" las posiciones.", " positions.")}</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 310, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>{tr("Matriz de recuentos: fila = palabra focal; columna = contexto", "Count matrix: row = focus word; column = context")}</caption>
      <thead><tr><th scope="col" style={{ ...headerStyle, textAlign: 'left' }}>{tr("Foco ↓ / contexto →", "Focus ↓ / context →")}</th>{VOCABULARY.map(word => <th scope="col" key={word} style={headerStyle}>{word}</th>)}</tr></thead>
      <tbody>{VOCABULARY.map((word, row) => <tr key={word} style={{ background: word === TOKENS[focus] ? 'var(--surface-2)' : 'transparent' }}>
        <th scope="row" style={{ ...headerStyle, textAlign: 'left' }}>{word}</th>
        {matrix[row].map((count, column) => <td key={VOCABULARY[column]} style={{ ...headerStyle, fontWeight: count > 0 ? 700 : 400, color: count > 0 ? 'var(--ink)' : 'var(--ink-2)' }}>{count}</td>)}
      </tr>)}</tbody>
    </table></div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{tr("Cada par ordenado de posiciones distintas a distancia admitida aporta una unidad; no se cruza el límite de esta frase. Con ambos lados se cuentan i → j y j → i por separado. Si los dos tokens coinciden, ambas aportaciones caen en la misma celda diagonal. La simetría indicada se comprueba en esta matriz concreta: puede darse por coincidencia incluso con una sola dirección.", "Each ordered pair of distinct positions within the allowed distance contributes one count; this sentence’s boundary is not crossed. With both sides, i → j and j → i are counted separately. If both tokens match, both contributions fall in the same diagonal cell. The displayed symmetry is checked in this particular matrix: it can occur by coincidence even with only one direction.")}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{tr("Este ejemplo muestra cómo se cuentan contextos, no evalúa vecinos, similitud ni propiedades generales del lenguaje. Las distancias se miden en posiciones, con pesos uniformes y sin puntuación ni marcadores especiales.", "This example shows how contexts are counted; it does not evaluate neighbors, similarity or general language properties. Distances are measured in positions, with uniform weights and no punctuation or special markers.")}</p>
  </Widget>;
}
