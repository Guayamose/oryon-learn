import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, fmt } from '@/widgets/kit';
import { grid } from './gridData';

type Batch = '1' | '4' | '8' | '16';
const signed = (v: number) => v > 0 ? '+1' : v < 0 ? '−1' : '0';
const maximumIndex = (values: number[]) => values.indexOf(Math.max(...values));

function initialBoard(sequence: number[]) {
  const board = Array(42).fill(0), heights = Array(7).fill(0);
  sequence.forEach((col, i) => { board[col * 6 + heights[col]++] = i % 2 === 0 ? 1 : 2; });
  return board;
}

/** Selecciona resultados de búsquedas reales; no interpola ni ejecuta la red en el navegador. */
export default function PUCTvsUCTSearch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [caseIndex, setCaseIndex] = useState(0);
  const [c, setC] = useState(1.5);
  const [batch, setBatch] = useState<Batch>('1');
  const item = grid.cases[caseIndex];
  const puct = item.puct_grid.find(run => run.c_puct === c && run.batch_size === Number(batch))!;
  const best = Math.max(...item.values.filter((v): v is number => v !== null));
  const board = initialBoard(item.sequence), turn = item.sequence.length % 2 === 0 ? 1 : 2;
  const uctChoice = maximumIndex(item.uct_visits), puctChoice = maximumIndex(puct.visits);
  const label = (col: number) => `${col + 1} · ${item.values[col] === best ? (en ? 'optimal' : 'óptima') : (en ? 'not optimal' : 'no óptima')}`;
  const bar = (count: number, type: 'UCT' | 'PUCT') => <div style={{ display: 'grid', gridTemplateColumns: '2.5rem minmax(0, 1fr) 2.2rem', gap: '0.25rem', alignItems: 'center' }}>
    <span>{type}</span>
    <span style={{ height: 9, borderRadius: 3, border: '1px solid var(--line-strong)', background: 'var(--viz-surface)', overflow: 'hidden' }}>
      <span style={{ display: 'block', width: `${100 * count / grid.simulations}%`, height: '100%', background: type === 'UCT' ? 'var(--viz-1)' : 'var(--viz-5)' }} />
    </span>
    <span style={{ textAlign: 'right' }}>{count}</span>
  </div>;

  return <Widget layout="bottom" ariaLabel={en ? 'PUCT and UCT visit comparison' : 'Comparación de visitas de PUCT y UCT'}
    hint={en ? 'Change position, c, and batch size. Controls select measured searches without interpolation.' : 'Cambia la posición, c y el tamaño de lote. Los controles seleccionan búsquedas medidas, sin interpolación.'}
    onReset={() => { setCaseIndex(0); setC(1.5); setBatch('1'); }}
    controls={<>
      <Segmented label={en ? 'Tactical position' : 'Posición táctica'} value={String(caseIndex)} onChange={v => setCaseIndex(Number(v))} options={[
        { value: '0', label: en ? 'Position 1' : 'Posición 1' }, { value: '1', label: en ? 'Position 2' : 'Posición 2' },
      ]} />
      <Slider label={en ? 'PUCT exploration constant' : 'Constante de exploración de PUCT'} min={0.5} max={2} step={0.5} value={c} onChange={setC} format={v => fmt(v, 1)} />
      <Segmented label={en ? 'Maximum batch size' : 'Tamaño máximo del lote'} value={batch} onChange={setBatch} options={[
        { value: '1', label: '1' }, { value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' },
      ]} />
    </>}
    readouts={<>
      <Readout label={en ? 'UCT selection' : 'Selección UCT'} value={label(uctChoice)} color="var(--viz-1)" />
      <Readout label={en ? 'PUCT selection' : 'Selección PUCT'} value={label(puctChoice)} color="var(--viz-5)" emphasis />
      <Readout label={en ? 'Network value at root' : 'Valor de red en la raíz'} value={fmt(item.value, 3)} />
      <Readout label={en ? 'Exact position value' : 'Valor exacto de la posición'} value={signed(best)} />
      <Readout label={en ? 'Evaluated leaves / terminals' : 'Hojas evaluadas / terminales'} value={`${puct.leaf_evaluations} / ${puct.terminal_simulations}`} />
      <Readout label={en ? 'Additional root evaluations' : 'Evaluaciones adicionales de raíz'} value={String(puct.root_evaluations)} />
      <Readout label={en ? 'Network calls, including root' : 'Llamadas a la red, incluida la raíz'} value={String(puct.network_calls)} />
    </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 285px), 1fr))', gap: '1.4rem', alignItems: 'start', minWidth: 0 }}>
      <section style={{ width: '100%', maxWidth: 340, minWidth: 0, margin: '0 auto' }} aria-label={en ? 'Initial board' : 'Tablero inicial'}>
        <strong style={{ fontSize: 'var(--text-sm)' }}>{en ? 'Board: blue to move' : 'Tablero: mueve azul'}</strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3, marginTop: 6, textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
          {Array.from({ length: 7 }, (_, col) => <span key={col}>{col + 1}</span>)}
        </div>
        <div role="img" aria-label={(en ? 'Rows top to bottom: ' : 'Filas de arriba abajo: ') + Array.from({ length: 6 }, (_, row) => Array.from({ length: 7 }, (_, col) => {
          const cell = board[col * 6 + 5 - row];
          return cell === 0 ? (en ? 'empty' : 'vacía') : cell === turn ? (en ? 'blue' : 'azul') : (en ? 'orange' : 'naranja');
        }).join(', ')).join('; ')} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3, padding: 5,
          borderRadius: 6, border: '1px solid var(--line-strong)', background: 'var(--viz-surface)' }}>
          {Array.from({ length: 42 }, (_, i) => {
            const cell = board[(i % 7) * 6 + 5 - Math.floor(i / 7)], own = cell !== 0 && cell === turn;
            return <div key={i} aria-hidden="true" style={{ aspectRatio: '1', borderRadius: '50%', border: '1px solid var(--line-strong)',
              display: 'grid', placeItems: 'center', color: 'var(--viz-surface)', fontWeight: 700,
              background: cell === 0 ? 'var(--surface)' : own ? 'var(--viz-1)' : 'var(--viz-2)' }}>{cell === 0 ? '' : own ? '●' : '×'}</div>;
          })}
        </div>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
          {en ? 'Blue ● is the player to move; orange × the opponent. Positions come from the external set and have no immediate win.' : 'Azul ● es quien mueve; naranja ×, el rival. Las posiciones provienen del conjunto externo y no tienen victoria inmediata.'}
        </p>
      </section>
      <section style={{ minWidth: 0 }} aria-label={en ? 'Visits by column' : 'Visitas por columna'}>
        <strong style={{ fontSize: 'var(--text-sm)' }}>{en ? 'Visits per root move' : 'Visitas por jugada en la raíz'}</strong>
        <Legend items={[{ label: 'UCT', color: 'var(--viz-1)', kind: 'line' }, { label: 'PUCT', color: 'var(--viz-5)', kind: 'line' }]} />
        {item.prior.map((prior, col) => <div key={col} style={{ marginTop: '0.45rem', paddingBottom: '0.3rem', borderBottom: '1px solid var(--line)', fontSize: 'var(--text-xs)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
            <strong>Col. {col + 1}{item.values[col] === null ? (en ? ' · full' : ' · llena') : item.values[col] === best ? (en ? ' · optimal' : ' · óptima') : ''}</strong>
            <span style={{ color: 'var(--ink-2)' }}>prior {fmt(prior * 100, 1)}% · {en ? 'exact' : 'exacto'} {item.values[col] === null ? '∅' : signed(item.values[col]!)}</span>
          </div>
          {bar(item.uct_visits[col], 'UCT')}
          {bar(puct.visits[col], 'PUCT')}
        </div>)}
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
          {en ? `Each bar is scaled to ${grid.simulations} visits. The prior is network probability at the root; exact outcome uses win +1, draw 0, and loss −1.` : `Cada barra se escala a ${grid.simulations} visitas. El prior es la probabilidad de la red en la raíz; el resultado exacto usa victoria +1, empate 0 y derrota −1.`}
        </p>
      </section>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.75rem 0 0' }}>
      {en ? `Recorded outputs from this lesson's cell: ${grid.simulations} simulations per method, UCT with c=${fmt(grid.uct_c, 1)}, virtual loss ${fmt(grid.virtual_loss, 1)}, initial Q 0, and no root noise. PUCT evaluates the root once separately; its evaluated leaves and terminals sum to the simulations. Equal visits do not equal computation cost. The indicated batch is a maximum: an already reserved leaf can end collection sooner. Network and search do not run in this browser. Two positions with no immediate win were chosen because visits change between batch 1 and 16 at c=1.5; they are exploratory examples, not a representative comparison or proof of general superiority.` : `Salidas registradas de la celda de esta lección: ${grid.simulations} simulaciones por método, UCT con c=${fmt(grid.uct_c, 1)}, pérdida virtual ${fmt(grid.virtual_loss, 1)}, Q inicial 0 y sin ruido en la raíz. PUCT evalúa la raíz una vez aparte; sus hojas evaluadas y terminales suman las simulaciones. Igualar visitas no iguala coste de cálculo. El lote indicado es un máximo: una hoja ya reservada puede cerrar la recolección antes. La red y la búsqueda no se ejecutan en este navegador. Se escogieron dos posiciones sin victoria inmediata porque sus visitas cambian entre lote 1 y 16 con c=1.5; son ejemplos exploratorios, no una comparación representativa ni una prueba de superioridad general.`}
    </p>
  </Widget>;
}
