import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Select, Slider, Widget, r2 } from '@/widgets/kit';
import { analyzeEquivalence, type EquivalenceCollider, type EquivalenceCPDEdge, type EquivalenceEdge } from './EquivalenceModel';

const labels = ['A', 'B', 'C', 'D', 'E'];
const chain = (n: number): EquivalenceEdge[] => Array.from({ length: n - 1 }, (_, i) => [i, i + 1]);
const nameCollider = ([a, b, c]: EquivalenceCollider) => `${labels[a]}→${labels[b]}←${labels[c]}`;
const description = (colliders: EquivalenceCollider[]) => colliders.length ? colliders.map(nameCollider).join(', ') : 'ninguno';
const textStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.6rem 0' };

function Graph({ title, n, edges, id, en }: { title: string; n: number; edges: EquivalenceCPDEdge[]; id: string; en: boolean }) {
  const positions = Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + 2 * Math.PI * i / n;
    return { x: 125 + 72 * Math.cos(angle), y: 88 + 66 * Math.sin(angle) };
  });
  return <div style={{ minWidth: 0, textAlign: 'center' }}>
    <div style={{ color: 'var(--ink)', fontWeight: 600, fontSize: 'var(--text-sm)' }}>{title}</div>
    <svg viewBox="0 0 250 176" width="100%" height="176" role="img" aria-label={`${title}: ${edges.length ? edges.map(e => `${labels[e.a]}${e.directed ? (en ? ' to ' : ' hacia ') : (en ? ' connected to ' : ' unido a ')}${labels[e.b]}`).join(', ') : (en ? 'no edges' : 'sin aristas')}`}>
      <defs><marker id={id} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--viz-2)" /></marker></defs>
      {edges.map(({ a, b, directed }) => {
        const p = positions[a], q = positions[b], dx = q.x - p.x, dy = q.y - p.y, length = Math.hypot(dx, dy), ux = dx / length, uy = dy / length;
        return <line key={`${a}-${b}`} x1={r2(p.x + 16 * ux)} y1={r2(p.y + 16 * uy)} x2={r2(q.x - 18 * ux)} y2={r2(q.y - 18 * uy)} stroke={directed ? 'var(--viz-2)' : 'var(--viz-1)'} strokeWidth="2.5" markerEnd={directed ? `url(#${id})` : undefined} />;
      })}
      {positions.map((p, i) => <g key={i}><circle cx={r2(p.x)} cy={r2(p.y)} r="15" fill="var(--surface-2)" stroke="var(--ink-2)" /><text x={r2(p.x)} y={r2(p.y + 4)} textAnchor="middle" fontSize="12" fill="var(--ink)">{labels[i]}</text></g>)}
    </svg>
  </div>;
}

export default function EquivalenceExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [size, setSize] = useState('3');
  const n = Number(size);
  const [edges, setEdges] = useState<EquivalenceEdge[]>(() => chain(3));
  const [pair, setPair] = useState('0:1');
  const [index, setIndex] = useState(1);
  const [notice, setNotice] = useState('Invierte A→B; restablece y prueba a invertir B→C.');
  const result = useMemo(() => analyzeEquivalence(n, edges), [n, edges]);
  const pairs: { value: string; label: string }[] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push({ value: `${a}:${b}`, label: `${labels[a]} ${en ? 'and' : 'y'} ${labels[b]}` });
  const [a, b] = pair.split(':').map(Number);
  const mode = edges.some(([x, y]) => x === a && y === b) ? 'forward' : edges.some(([x, y]) => x === b && y === a) ? 'backward' : 'none';
  const forward = edges.map(([x, y]) => ({ a: x, b: y, directed: true }));
  const chosen = result.extensions[index - 1].map(([x, y]) => ({ a: x, b: y, directed: true }));
  const changeSize = (value: string) => { setSize(value); setEdges(chain(Number(value))); setPair('0:1'); setIndex(1); setNotice('Partimos de una cadena; modifica cualquier pareja de nodos.'); };
  const changeEdge = (value: string) => {
    const candidate = edges.filter(([x, y]) => !((x === a && y === b) || (x === b && y === a)));
    if (value === 'forward') candidate.push([a, b]);
    if (value === 'backward') candidate.push([b, a]);
    try {
      const next = analyzeEquivalence(n, candidate);
      const before = result.colliders.map(nameCollider), after = next.colliders.map(nameCollider);
      const added = after.filter(v => !before.includes(v)), removed = before.filter(v => !after.includes(v));
      const sameSkeleton = JSON.stringify(result.skeleton) === JSON.stringify(next.skeleton);
      const changed = added.length || removed.length;
      setEdges(candidate); setIndex(1);
      if (!sameSkeleton) setNotice('Cambia el esqueleto, por tanto cambia la clase de equivalencia.');
      else if (!changed) setNotice('El esqueleto y los colisionadores no escudados coinciden: la clase se conserva.');
      else setNotice(`Cambia la clase. Colisionadores creados: ${added.join(', ') || 'ninguno'}. Eliminados: ${removed.join(', ') || 'ninguno'}.`);
    } catch {
      setNotice('Esta orientación crearía un ciclo dirigido. El DAG anterior se conserva.');
    }
  };
  const reset = () => { setSize('3'); setEdges(chain(3)); setPair('0:1'); setIndex(1); setNotice('Invierte A→B; restablece y prueba a invertir B→C.'); };
  return <Widget locale={locale} layout="bottom" onReset={reset} hint={en ? "Choose a pair and change its orientation; compare the DAG with its CPDAG and extensions." : "Elige una pareja y cambia su orientación; compara el DAG con su CPDAG y sus extensiones."}
    controls={<><Segmented label={en ? "Number of nodes" : "Número de nodos"} value={size} onChange={changeSize} options={['3', '4', '5'].map(value => ({ value, label: value }))} /><Select label={en ? "Node pair" : "Pareja de nodos"} value={pair} options={pairs} onChange={setPair} /><Segmented label={en ? "Pair edge" : "Arista de la pareja"} value={mode} onChange={changeEdge} options={[{ value: 'none', label: en ? 'No edge' : 'Sin arista' }, { value: 'forward', label: `${labels[a]}→${labels[b]}` }, { value: 'backward', label: `${labels[b]}→${labels[a]}` }]} />{result.extensions.length > 1 && <Slider label={en ? "DAG in class" : "DAG de la clase"} value={index} min={1} max={result.extensions.length} step={1} onChange={setIndex} />}</>}
    readouts={<><Readout label={en ? "Equivalent DAGs" : "DAG equivalentes"} value={String(result.extensions.length)} emphasis /><Readout label={en ? "Compelled edges" : "Aristas obligadas"} value={String(result.cpdag.filter(e => e.directed).length)} /><Readout label={en ? "Reversible edges" : "Aristas reversibles"} value={String(result.cpdag.filter(e => !e.directed).length)} /></>}>
    <p style={textStyle}>{en ? "Draw a DAG using node pairs. Compare its CPDAG and browse orientations implying the same d-separations." : "Dibuja un DAG mediante las parejas. Compara su CPDAG y recorre las orientaciones que implican las mismas d-separaciones."}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '.5rem' }}>
      <Graph en={en} title={en ? "Drawn DAG" : "DAG dibujado"} n={n} edges={forward} id="equivalence-original-arrow" />
      <Graph en={en} title="CPDAG" n={n} edges={result.cpdag} id="equivalence-cpdag-arrow" />
      <Graph en={en} title={`${en ? 'DAG in class' : 'DAG de la clase'} ${index}/${result.extensions.length}`} n={n} edges={chosen} id="equivalence-member-arrow" />
    </div>
    <Legend items={[{ label: en ? 'Drawn or compelled direction' : 'Dirección dibujada u obligada', color: 'var(--viz-2)', kind: 'arrow' }, { label: en ? 'Reversible in CPDAG' : 'Reversible en el CPDAG', color: 'var(--viz-1)' }]} />
    <p style={textStyle} aria-live="polite"><strong>{en ? 'Last edit:' : 'Última edición:'}</strong> {en ? notice.replace('Invierte A→B; restablece y prueba a invertir B→C.', 'Reverse A→B; reset and try reversing B→C.').replace('Partimos de una cadena; modifica cualquier pareja de nodos.', 'Starting from a chain; modify any node pair.').replace('Cambia el esqueleto, por tanto cambia la clase de equivalencia.', 'The skeleton changes, so the equivalence class changes.').replace('El esqueleto y los colisionadores no escudados coinciden: la clase se conserva.', 'Skeleton and unshielded colliders agree: the class is preserved.').replace('Cambia la clase. Colisionadores creados:', 'The class changes. Colliders created:').replace('Eliminados:', 'Removed:').replaceAll('ninguno', 'none').replace('Esta orientación crearía un ciclo dirigido. El DAG anterior se conserva.', 'This orientation would create a directed cycle. The previous DAG is retained.') : notice}</p>
    <p style={textStyle}><strong>{en ? 'Unshielded colliders:' : 'Colisionadores no escudados:'}</strong> {en ? description(result.colliders).replace('ninguno', 'none') : description(result.colliders)}. {en ? 'A collider X→Z←Y is unshielded if X and Y are not adjacent.' : 'Un colisionador X→Z←Y es no escudado si X e Y no son adyacentes.'}</p>
    <p style={textStyle}>{en ? "All orientations of the same skeleton are tested and acyclic ones with the same unshielded colliders retained. With at most five nodes there are at most 1,024 candidate orientations: the list is complete. Every CPDAG arrow occurs in every DAG in the class; reversible lines cannot be oriented independently without checking cycles and colliders." : "Se prueban todas las orientaciones del mismo esqueleto y se conservan las acíclicas con los mismos colisionadores no escudados. Con hasta cinco nodos hay como máximo 1.024 orientaciones candidatas: la lista es completa. Cada flecha del CPDAG aparece en todos los DAG de la clase; las líneas reversibles no pueden orientarse independientemente sin comprobar ciclos y colisionadores."}</p>
    <p style={textStyle}>{en ? 'Equivalence concerns observational d-separations and does not guarantee equal intervention effects. Inferring it from data requires assumptions such as Markov, faithfulness and causal sufficiency. See ' : 'La equivalencia se refiere a d-separaciones observacionales, no garantiza iguales efectos de intervención. Inferirla a partir de datos requiere hipótesis como Markov, fidelidad y suficiencia causal. Véanse '}<a href="https://arxiv.org/abs/1304.1108" target="_blank" rel="noreferrer">Verma y Pearl</a> {en ? 'and' : 'y'} <a href="https://causal-learn.readthedocs.io/en/latest/utilities_index/Graph%20operations/DAG2CPDAG.html" target="_blank" rel="noreferrer">DAG2CPDAG de causal-learn</a>.</p>
  </Widget>;
}
