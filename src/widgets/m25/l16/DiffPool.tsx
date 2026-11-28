import { useState } from 'react';
import { Widget, Slider, Readout, num, useNarrow } from '@/widgets/kit';

const A = [[0, 1, 0, 0], [1, 0, 1, 0], [0, 1, 0, 1], [0, 0, 1, 0]];
const LEFT = [0.9, 0.8, 0.2, 0.1];
const OTHER = [0.9, 0.2, 0.8, 0.1];

/** Compara dos asignaciones explícitas y calcula el grafo reducido SᵀAS. */
export default function DiffPool({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mix, setMix] = useState(0);
  const narrow = useNarrow();
  const p = LEFT.map((v, i) => (1 - mix) * v + mix * OTHER[i]);
  const s = p.map(v => [v, 1 - v]);
  const reduced = [0, 1].map(k => [0, 1].map(l =>
    A.reduce((sum, row, i) => sum + row.reduce((part, aij, j) => part + s[i][k] * aij * s[j][l], 0), 0),
  ));
  return <Widget locale={locale}
    hint={en?"Mix two assignments and observe how reduced-graph weights change.":"Mezcla dos asignaciones y observa cómo cambian los pesos del grafo reducido."}
    onReset={() => setMix(0)}
    controls={<Slider label={en?"Mix with second assignment":"Mezcla con la segunda asignación"} value={mix} min={0} max={1} step={0.05} onChange={setMix} />}
    readouts={<><Readout label={en?"Between-group weight":"Peso entre grupos"} value={num(reduced[0][1], 2)} /><Readout label={en?"Group 1 internal weight":"Peso interno del grupo 1"} value={num(reduced[0][0], 2)} /><Readout label={en?"Group 2 internal weight":"Peso interno del grupo 2"} value={num(reduced[1][1], 2)} /></>}
  >
    <svg viewBox="0 0 480 185" role="img" aria-label={en?"Four-node chain and two DiffPool groups":"Cadena de cuatro nodos y dos grupos de DiffPool"} style={{ width: '100%', height: 'auto' }}>
      {[0, 1, 2].map(i => <line key={i} x1={60 + 120 * i} y1="38" x2={180 + 120 * i} y2="38" stroke="var(--line-strong)" strokeWidth="2" />)}
      {p.map((v, i) => <g key={i}>
        <circle cx={60 + 120 * i} cy="38" r="16" fill="var(--viz-1)" opacity={0.25 + 0.75 * v} stroke="var(--ink-2)" strokeWidth="1" />
        <text x={60 + 120 * i} y="78" textAnchor="middle" fill="var(--ink)" fontSize={narrow ? 19 : 14}>{num(v, 2)}</text>
      </g>)}
      <line x1="170" y1="135" x2="310" y2="135" stroke="var(--viz-3)" strokeWidth={Math.max(1, 3 * reduced[0][1])} />
      <circle cx="170" cy="135" r="20" fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth="2" />
      <circle cx="310" cy="135" r="20" fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth="2" />
      <text x="170" y="173" textAnchor="middle" fill="var(--ink)" fontSize={narrow ? 18 : 14}>{en?'group 1':'grupo 1'}</text>
      <text x="310" y="173" textAnchor="middle" fill="var(--ink)" fontSize={narrow ? 18 : 14}>{en?'group 2':'grupo 2'}</text>
    </svg>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en?"The number below each node is its weight in group 1; the rest belongs to group 2. The lower line represents between-group weight; readouts include internal weights.":"La cifra bajo cada nodo es su peso en el grupo 1; el resto pertenece al grupo 2. La línea inferior representa el peso entre grupos; las lecturas incluyen los pesos internos."}</p>
  </Widget>;
}
