import { useState } from 'react';
import { Widget, Segmented, Readout, num } from '@/widgets/kit';
import { MUTAG } from './mutagData';

type Mode = 'aprendido' | 'aleatorio';
type Group = '0' | '1' | '2' | '3';

/** Asignaciones medidas en una molécula MUTAG y su grafo reducido. */
export default function DiffPoolMutag({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('aprendido');
  const [group, setGroup] = useState<Group>('1');
  const S = mode === 'aprendido' ? MUTAG.learned : MUTAG.random;
  const coarse = Array.from({ length: 4 }, (_, k) => Array.from({ length: 4 }, (_, l) =>
    MUTAG.edges.reduce((sum, [i, j]) => sum + S[i][k] * S[j][l] + S[j][k] * S[i][l], 0),
  ));
  const mean = mode === 'aprendido' ? 0.7789473684210526 : 0.7842105263157895;
  const sd = mode === 'aprendido' ? 0.03990987075816604 : 0.022017369119317752;
  return <Widget locale={locale}
    hint={en?"Change assignment and group; intensity shows the atom weight in that group.":"Cambia la asignación y el grupo; la intensidad muestra el peso del átomo en ese grupo."}
    onReset={() => { setMode('aprendido'); setGroup('1'); }}
    controls={<><Segmented label={en?"Assignment":"Asignación"} value={mode} onChange={setMode} options={[
      { value: 'aprendido', label: en ? 'Learned' : 'Aprendida' }, { value: 'aleatorio', label: en ? 'Random' : 'Aleatoria' },
    ]} /><Segmented label={en?"Displayed group":"Grupo mostrado"} value={group} onChange={setGroup} options={[
      { value: '0', label: '1' }, { value: '1', label: '2' }, { value: '2', label: '3' }, { value: '3', label: '4' },
    ]} /></>}
    readouts={<><Readout label={en?"Mean test accuracy, five seeds":"Exactitud media en test, cinco semillas"} value={num(mean, 4)} /><Readout label={en?"Sample deviation":"Desviación muestral"} value={num(sd, 4)} /><Readout label={en?"Flat control mean":"Media del control plano"} value={num(0.7894736842105263, 4)} /><Readout label={en?"Parameters per model":"Parámetros de cada modelo"} value="1410" /></>}
  >
    <svg viewBox="0 0 480 270" role="img" aria-label={en?"MUTAG 63 molecular graph and per-node assignment weights":"Grafo molecular MUTAG 63 y pesos de asignación por nodo"} style={{ width: '100%', height: 'auto' }}>
      {MUTAG.edges.map(([i, j]) => <line key={`${i}-${j}`} x1={MUTAG.coords[i][0]} y1={MUTAG.coords[i][1]} x2={MUTAG.coords[j][0]} y2={MUTAG.coords[j][1]} stroke="var(--line-strong)" strokeWidth="2" />)}
      {MUTAG.coords.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="8" fill="var(--viz-1)" fillOpacity={0.2 + 0.8 * S[i][Number(group)]} stroke="var(--ink-2)" strokeWidth="1.5"><title>{`${en?'Node':'Nodo'} ${i}, ${en?'weight':'peso'} ${num(S[i][Number(group)], 3)}`}</title></circle><text x={x} y={y+3} textAnchor="middle" fill="var(--ink)" fontSize="8" fontWeight="bold">{i}</text></g>)}
    </svg>
    <p>{en?"Node numbers and weights in the selected group:":"Números de nodo y pesos en el grupo seleccionado:"}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(5rem, 1fr))',gap:'0.3rem'}}>{MUTAG.coords.map((_,i)=><span key={i}>{i}: {num(S[i][Number(group)],3)}</span>)}</div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', padding: '0 0.5rem' }}>{en?"The layout is a graph view, not chemical coordinates. More blue means greater weight in the selected group. Reduced matrix SᵀAS, with rows and columns for groups 1 to 4:":"La disposición es una vista del grafo, no coordenadas químicas. Más azul significa mayor peso en el grupo seleccionado. Matriz reducida SᵀAS, con filas y columnas para los grupos 1 a 4:"}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.2rem', padding: '0.6rem 0.5rem' }}>
      {coarse.flat().map((v, i) => <div key={i} style={{ textAlign: 'center', padding: '0.3rem 0', background: 'var(--surface-2)', color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{num(v, 2)}</div>)}
    </div>
  </Widget>;
}
