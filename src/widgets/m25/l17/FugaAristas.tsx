import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, num, useNarrow } from '@/widgets/kit';

type Index = '0' | '1' | '2';
type Role = 'train' | 'valid' | 'test';
const XY = [[240, 25], [390, 85], [390, 195], [240, 255], [90, 195], [90, 85]];
const BASE = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]];
const POS = [[0, 3], [1, 4], [2, 5]];
const NEG = [[0, 2], [0, 4], [1, 3], [1, 5], [2, 4], [3, 5]];

/** Manipula aristas de supervisión y visualiza una AUC calculada en un grafo explícito. */
export default function FugaAristas() {
  const [selected, setSelected] = useState<Index>('0');
  const [roles, setRoles] = useState<Role[]>(['test', 'test', 'test']);
  const [visible, setVisible] = useState([false, false, false]);
  const narrow = useNarrow();
  const i = Number(selected);
  const A = Array.from({ length: 6 }, () => Array(6).fill(0));
  for (const [u, v] of BASE) A[u][v] = A[v][u] = 1;
  POS.forEach(([u, v], j) => { if (visible[j]) A[u][v] = A[v][u] = 1; });
  const score = ([u, v]: number[]) => 10 * A[u][v] + A[u].reduce((sum, x, j) => sum + x * A[v][j], 0);
  const positives = POS.filter((_, j) => roles[j] === 'test').map(score);
  const negatives = NEG.map(score);
  const auc = positives.length ? positives.reduce((sum, p) => sum + negatives.reduce((a, n) => a + (p > n ? 1 : p === n ? 0.5 : 0), 0), 0) / (positives.length * negatives.length) : null;
  const leaked = visible.filter((v, j) => v && roles[j] !== 'train').length;
  return <Widget
    hint="Selecciona un par, cambia su destino y decide si aparece en el grafo de mensajes."
    onReset={() => { setSelected('0'); setRoles(['test', 'test', 'test']); setVisible([false, false, false]); }}
    controls={<><Segmented label="Par positivo" value={selected} onChange={setSelected} options={POS.map(([u, v], j) => ({ value: String(j) as Index, label: `${u} y ${v}` }))} />
      <Segmented label="Uso de la etiqueta" value={roles[i]} onChange={value => setRoles(old => old.map((x, j) => j === i ? value : x))} options={[{ value: 'train', label: 'Supervisión' }, { value: 'valid', label: 'Validación' }, { value: 'test', label: 'Test' }]} />
      <Toggle label="Incluir el par en mensajes" checked={visible[i]} onChange={value => setVisible(old => old.map((x, j) => j === i ? value : x))} /></>}
    readouts={<><Readout label="Positivos retenidos visibles en mensajes" value={String(leaked)} /><Readout label="AUC de test del detector ilustrativo" value={auc === null ? 'Sin positivos' : num(auc, 3)} /></>}
  >
    <div style={{ padding: '0.5rem' }}><Legend items={[{ label: 'Mensaje fijo', color: 'var(--ink-2)', kind: 'line' }, { label: 'Par positivo visible', color: 'var(--viz-2)', kind: 'line' }]} /></div>
    <svg viewBox="0 0 480 280" role="img" aria-label="Ciclo y pares positivos añadidos al grafo de mensajes" style={{ width: '100%', height: 'auto' }}>
      {BASE.map(([u, v]) => <line key={`b${u}-${v}`} x1={XY[u][0]} y1={XY[u][1]} x2={XY[v][0]} y2={XY[v][1]} stroke="var(--ink-2)" strokeWidth="2" />)}
      {POS.map(([u, v], j) => visible[j] && <line key={`p${j}`} x1={XY[u][0]} y1={XY[u][1]} x2={XY[v][0]} y2={XY[v][1]} stroke="var(--viz-2)" strokeWidth={j === i ? 4 : 2} />)}
      {XY.map(([x, y], j) => <g key={j}><circle cx={x} cy={y} r="18" fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth="1.5" /><text x={x} y={y + 5} textAnchor="middle" fill="var(--ink)" fontSize={narrow ? 20 : 16}>{j}</text></g>)}
    </svg>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', padding: '0 0.5rem' }}>Puntuación deliberadamente vulnerable: 10 si el par está en mensajes, más vecinos comunes. Los positivos y negativos están fijados para ilustrar el mecanismo, no son datos medidos.</div>
  </Widget>;
}
