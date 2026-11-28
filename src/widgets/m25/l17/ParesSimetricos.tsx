import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, useNarrow } from '@/widgets/kit';

type Target = '1' | '2' | '3';
const XY = [[240, 25], [390, 85], [390, 195], [240, 255], [90, 195], [90, 85]];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]];

/** Compara pares no adyacentes de un ciclo con y sin marcar la fuente. */
export default function ParesSimetricos({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [target, setTarget] = useState<Target>('2');
  const [marked, setMarked] = useState(false);
  const narrow = useNarrow();
  const A = Array.from({ length: 6 }, () => Array(6).fill(0));
  for (const [i, j] of EDGES) { A[i][j] = 1; A[j][i] = 1; }
  const source = [1, 0, 0, 0, 0, 0];
  const one = A.map(row => row.reduce((s, v, i) => s + v * source[i], 0));
  const two = A.map(row => row.reduce((s, v, i) => s + v * one[i], 0));
  const destination = Number(target);
  const score = marked ? two[destination] : 1;
  return <Widget locale={locale}
    hint={en?"Compare candidates and enable the source mark. The edge to 1 is visible, so it is not a valid test.":"Compara candidatos y activa la marca de fuente. La arista a 1 es visible, así que no es un test válido."}
    onReset={() => { setTarget('2'); setMarked(false); }}
    controls={<><Segmented label={en?"Candidate from 0":"Candidato desde 0"} value={target} onChange={setTarget} options={[{ value: '1', label: en ? 'Node 1' : 'Nodo 1' }, { value: '2', label: en ? 'Node 2' : 'Nodo 2' }, { value: '3', label: en ? 'Node 3' : 'Nodo 3' }]} /><Toggle label={en?"Mark source":"Marcar la fuente"} checked={marked} onChange={setMarked} /></>}
    readouts={<><Readout label={en?"Distance from source":"Distancia desde la fuente"} value={target} /><Readout label={marked ? (en?'Two-step walks from 0':'Paseos de dos pasos desde 0') : (en?'Equal-embedding score':'Puntuación de embeddings iguales')} value={String(score)} /></>}
  >
    <div style={{ padding: '0.5rem' }}><Legend items={[{ label: en ? 'Source 0' : 'Fuente 0', color: 'var(--viz-1)', kind: 'dot' }, { label: en ? 'Candidate' : 'Candidato', color: 'var(--viz-2)', kind: 'dot' }]} /></div>
    <svg viewBox="0 0 480 280" role="img" aria-label={en?"Six-node cycle, source and candidate":"Ciclo de seis nodos, fuente y candidato"} style={{ width: '100%', height: 'auto' }}>
      {EDGES.map(([i, j]) => <line key={`${i}-${j}`} x1={XY[i][0]} y1={XY[i][1]} x2={XY[j][0]} y2={XY[j][1]} stroke="var(--ink-2)" strokeWidth="2" />)}
      {XY.map(([x, y], i) => <g key={i}>
        <circle cx={x} cy={y} r="19" fill="var(--viz-surface)" stroke={i === 0 ? 'var(--viz-1)' : i === destination ? 'var(--viz-2)' : 'var(--ink-2)'} strokeWidth={i === 0 || i === destination ? 4 : 1.5} />
        <text x={x} y={y + 5} textAnchor="middle" fill="var(--ink)" fontSize={narrow ? 20 : 16}>{i}</text>
      </g>)}
    </svg>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', padding: '0 0.5rem' }}>{en?"Without a mark, an equivariant encoder with equal features assigns the same vector to every node. The example takes scalar 1 for that vector. With a mark, the candidate entry of A²e₀ is shown: it is a structural feature, not a probability.":"Sin marca, un encoder equivariante con atributos iguales asigna el mismo vector a cada nodo. El ejemplo toma el escalar 1 para ese vector. Con marca, se muestra la entrada de A²e₀ en el candidato: es una característica estructural, no una probabilidad."}</div>
  </Widget>;
}
