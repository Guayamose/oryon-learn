import { useState } from 'react';
import { Readout, Slider, Toggle, Widget, fmt } from '@/widgets/kit';
import { examples } from './data';

const classValue = (v: number) => v > 1 / 3 ? 1 : v < -1 / 3 ? -1 : 0;
const signed = (v: number) => v > 0 ? '+1' : v < 0 ? '−1' : '0';

function boardFromSequence(sequence: number[]) {
  const board = Array(42).fill(0), heights = Array(7).fill(0);
  sequence.forEach((col, index) => { board[col * 6 + heights[col]++] = index % 2 === 0 ? 1 : 2; });
  return board;
}

/** Comparación de inferencias reales de prueba con etiquetas exactas del solucionador débil. */
export default function PolicyValueHeatmap() {
  const [index, setIndex] = useState(4);
  const [reflected, setReflected] = useState(false);
  const example = examples[index];
  const board = boardFromSequence(example.sequence);
  const probabilities = reflected ? example.reflected_policy : example.policy;
  const exact = reflected ? example.values.slice().reverse() : example.values;
  const transformed = example.policy.slice().reverse();
  const value = reflected ? example.reflected_value : example.predicted_value;
  const action = probabilities.indexOf(Math.max(...probabilities));
  const policyCorrect = exact[action] === example.exact_value;
  const valueClass = classValue(value);
  const difference = probabilities.reduce((s, p, c) => s + Math.abs(p - transformed[c]), 0);

  return <Widget layout="bottom" ariaLabel="Política y valor de la red frente al solucionador"
    hint="Recorre las posiciones y refleja el tablero. Compara la nueva inferencia con la inversión de la política original."
    onReset={() => { setIndex(4); setReflected(false); }}
    controls={<>
      <Slider label="Posición de prueba" value={index} min={0} max={examples.length - 1} step={1}
        onChange={setIndex} format={v => `${v + 1} / ${examples.length}`} />
      <Toggle label="Mostrar inferencia del tablero reflejado" checked={reflected} onChange={setReflected} />
    </>}
    readouts={<>
      <Readout label="Columna elegida por la red" value={`${action + 1} · ${policyCorrect ? 'óptima' : 'no óptima'}`} emphasis />
      <Readout label="Valor predicho y clase" value={`${fmt(value, 3)} · ${signed(valueClass)}`} />
      <Readout label="Valor exacto de la posición" value={signed(example.exact_value)} />
      {reflected && <Readout label="Distancia L1 entre políticas" value={fmt(difference, 3)} />}
    </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.3rem', alignItems: 'start', minWidth: 0 }}>
      <section style={{ minWidth: 0, maxWidth: 350, margin: '0 auto', width: '100%' }} aria-label="Tablero de Conecta 4">
        <strong style={{ fontSize: 'var(--text-sm)' }}>Tablero: mueve azul</strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 2, textAlign: 'center', marginTop: 6, color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {Array.from({ length: 7 }, (_, col) => <span key={col}>{col + 1}</span>)}
        </div>
        <div role="img" aria-label={'Filas de arriba abajo: ' + Array.from({ length: 6 }, (_, row) => Array.from({ length: 7 }, (_, col) => {
          const c = reflected ? 6 - col : col;
          return ['vacía', 'azul', 'naranja'][board[c * 6 + 5 - row]];
        }).join(', ')).join('; ')} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3,
          padding: 5, border: '1px solid var(--line-strong)', borderRadius: 6, background: 'var(--viz-surface)' }}>
          {Array.from({ length: 42 }, (_, i) => {
            const col = i % 7, row = 5 - Math.floor(i / 7), originalCol = reflected ? 6 - col : col;
            const cell = board[originalCol * 6 + row];
            return <div key={i} aria-hidden="true" style={{ aspectRatio: '1', borderRadius: '50%', border: '1px solid var(--line-strong)',
              display: 'grid', placeItems: 'center', fontWeight: 700, color: 'var(--viz-surface)',
              background: cell === 1 ? 'var(--viz-1)' : cell === 2 ? 'var(--viz-2)' : 'var(--surface)' }}>
              {cell === 1 ? '●' : cell === 2 ? '×' : ''}
            </div>;
          })}
        </div>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0' }}>
          Azul ● representa al jugador que mueve; naranja ×, al rival. Es un final de 36 jugadas de la partición de prueba.
        </p>
      </section>
      <section style={{ minWidth: 0 }} aria-label="Probabilidades por columna y resultados exactos">
        <strong style={{ fontSize: 'var(--text-sm)' }}>Política de la red y resultado exacto</strong>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0 0.5rem' }}>
          Barras: probabilidad de la red. Derecha: resultado exacto de cada jugada con juego perfecto.
        </div>
        {probabilities.map((prob, col) => <div key={col} style={{ display: 'grid', gridTemplateColumns: '3.2rem minmax(0, 1fr) 4.3rem', gap: '0.4rem', alignItems: 'center', marginBottom: '0.35rem', fontSize: 'var(--text-xs)' }}>
          <span>Col. {col + 1}</span>
          <div aria-label={`Columna ${col + 1}: ${fmt(prob * 100, 1)} por ciento; ${exact[col] === null ? 'llena' : `resultado ${signed(exact[col]!)}`}${col === action ? '; elegida' : ''}${exact[col] !== null && exact[col] === example.exact_value ? '; óptima' : ''}`}
            style={{ position: 'relative', height: 20, border: '1px solid var(--line-strong)', borderRadius: 3, background: 'var(--viz-surface)', overflow: 'hidden' }}>
            <div style={{ width: `${prob * 100}%`, height: '100%', background: col === action ? 'var(--viz-5)' : 'var(--viz-1)', opacity: 0.7 }} />
            {reflected && <div aria-hidden="true" style={{ position: 'absolute', left: 0, top: 1, height: 16, width: `${transformed[col] * 100}%`, borderRight: '2px dashed var(--ink)', borderTop: '1px dashed var(--ink)', borderBottom: '1px dashed var(--ink)' }} />}
          </div>
          <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{exact[col] === null ? 'llena' : `${fmt(prob * 100, 1)}% · ${signed(exact[col]!)}`}</span>
          <span style={{ gridColumn: '2 / 4', color: 'var(--ink-2)', marginTop: '-0.25rem' }}>
            {col === action ? 'elegida' : ''}{col === action && exact[col] === example.exact_value ? ' · ' : ''}{exact[col] !== null && exact[col] === example.exact_value ? 'óptima' : ''}
          </span>
        </div>)}
        {reflected && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
          La barra discontinua es la política original invertida; la barra coloreada procede de una inferencia real con el tablero reflejado.
          La distancia L1 suma las diferencias absolutas de las siete probabilidades.
        </p>}
      </section>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.75rem 0 0' }}>
      Muestra de prueba {example.test_index}, registrada por la celda de evaluación con semilla 1203. El oráculo usa victoria +1, empate 0 y derrota −1.
      La red escoge la columna con mayor probabilidad; son óptimas todas las que alcanzan el mejor resultado exacto.
      El valor continuo se convierte en clase con umbrales −1/3 y +1/3. Su magnitud no es una probabilidad de victoria.
    </p>
  </Widget>;
}
