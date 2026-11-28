import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';

type Mode = 'forward' | 'bidirectional';
type Direction = 'forward' | 'backward';
type Node = { layer: number; t: number; direction: Direction; distance: number };
const T = 8;
const key = (layer: number, t: number, direction: Direction) => `${layer}:${t}:${direction}`;

export default function DependencyConeGrid({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [layers, setLayers] = useState(2), [chosenLayer, setChosenLayer] = useState(2), [time, setTime] = useState(4);
  const [mode, setMode] = useState<Mode>('forward'), [direction, setDirection] = useState<Direction>('forward');
  const actualLayer = Math.min(chosenLayer, layers), actualDirection = mode === 'forward' ? 'forward' : direction;
  const directions: Direction[] = mode === 'forward' ? ['forward'] : ['forward', 'backward'];
  const distance = new Map<string, number>(), inputs = Array<number | null>(T).fill(null);
  const queue: Node[] = [{ layer: actualLayer, t: time - 1, direction: actualDirection, distance: 0 }];
  while (queue.length) {
    const node = queue.shift()!;
    const id = key(node.layer, node.t, node.direction);
    if (distance.has(id)) continue;
    distance.set(id, node.distance);
    const prev = node.t + (node.direction === 'forward' ? -1 : 1);
    if (prev >= 0 && prev < T) queue.push({ ...node, t: prev, distance: node.distance + 1 });
    if (node.layer === 1) {
      const d = node.distance + 1;
      if (inputs[node.t] === null || d < inputs[node.t]!) inputs[node.t] = d;
    } else {
      for (const dir of directions) queue.push({ layer: node.layer - 1, t: node.t, direction: dir, distance: node.distance + 1 });
    }
  }
  const selected = key(actualLayer, time - 1, actualDirection);
  const reachable = inputs.filter(v => v !== null).length;
  const reset = () => { setLayers(2); setChosenLayer(2); setTime(4); setMode('forward'); setDirection('forward'); };
  return <Widget layout="bottom" ariaLabel={en?"Dependency cone of a stacked RNN":"Cono de dependencias de una RNN apilada"} onReset={reset}
    hint={en?"Select a grid cell and follow its connections to inputs.":"Selecciona una celda de la rejilla y sigue sus conexiones hacia las entradas."}
    controls={<>
      <Segmented<Mode> label={en?"Directions":"Direcciones"} value={mode} onChange={setMode} options={[{ value: 'forward', label: (en?"Forward":"Hacia delante") }, { value: 'bidirectional', label: (en?"Bidirectional":"Bidireccional") }]} />
      <Slider label={en?"Number of layers":"Número de capas"} min={1} max={3} step={1} value={layers} onChange={setLayers} />
      <Slider label={en?"Selected time":"Tiempo seleccionado"} min={1} max={T} step={1} value={time} onChange={setTime} />
      {mode === 'bidirectional' && <Segmented<Direction> label={en?"Cell direction":"Dirección de la celda"} value={actualDirection} onChange={setDirection} options={[{ value: 'forward', label: '→' }, { value: 'backward', label: '←' }]} />}
    </>}
    readouts={<>
      <Readout label={en?"Cell":"Celda"} value={`${en ? "Layer" : "Capa"} ${actualLayer}, t=${time}, ${actualDirection === 'forward' ? '→' : '←'}`} />
      <Readout label={en?"Reachable inputs":"Entradas alcanzables"} value={`${reachable} ${en ? "of" : "de"} ${T}`} />
      <Readout label={en?"Minimum edges from x₁":"Aristas mínimas desde x₁"} value={inputs[0] === null ? (en?"No path":"Sin camino") : num(inputs[0], 0)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Explicit structural graph: each state receives the previous one in its direction and the lower layer’s output at the same time. In bidirectional layers, the lower output concatenates both directions. Paths show possible dependency, not that a learned weight is nonzero.</> : <>Grafo estructural explícito: cada estado recibe el anterior de su dirección y la salida de la capa inferior en el mismo instante. En capas bidireccionales, la salida inferior concatena ambas direcciones. Los caminos indican dependencia posible, no que un peso aprendido sea distinto de cero.</>}</p>
    <div style={{ overflowX: 'auto' }}><div style={{ minWidth: 320, display: 'grid', gap: 6 }}>
      {Array.from({ length: layers }, (_, offset) => layers - offset).flatMap(layer => directions.map(dir => <div key={`${layer}-${dir}`} style={{ display: 'grid', gridTemplateColumns: '52px repeat(8,minmax(25px,1fr))', gap: 3, alignItems: 'center' }}>
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>L{layer} {dir === 'forward' ? '→' : '←'}</span>
        {Array.from({ length: T }, (_, t) => {
          const id = key(layer, t, dir), chosen = id === selected, reached = distance.has(id);
          return <button key={id} type="button" aria-pressed={chosen} aria-label={en ? `Layer ${layer}, time ${t + 1}, direction ${dir === "forward" ? "forward" : "backward"}${reached ? ", in cone" : ""}` : `Capa ${layer}, tiempo ${t + 1}, dirección ${dir === 'forward' ? 'adelante' : 'atrás'}${reached ? ', en el cono' : ''}`} onClick={() => { setChosenLayer(layer); setTime(t + 1); setDirection(dir); }} style={{ minHeight: 31, padding: 2, borderRadius: 4, border: `2px solid ${chosen ? 'var(--viz-2)' : 'var(--line)'}`, background: reached ? 'var(--viz-1)' : 'var(--surface)', color: reached ? 'var(--surface)' : 'var(--ink)', font: 'inherit', fontSize: 'var(--text-xs)' }}>{t + 1}</button>;
        })}
      </div>))}
      <div style={{ display: 'grid', gridTemplateColumns: '52px repeat(8,minmax(25px,1fr))', gap: 3, alignItems: 'center' }}><strong style={{ fontSize: 'var(--text-xs)' }}>{en?"Input":"Entrada"}</strong>{inputs.map((v, t) => <span key={t} style={{ textAlign: 'center', fontSize: 'var(--text-xs)', color: v === null ? 'var(--ink-2)' : 'var(--ink)', border: '1px solid var(--line)', borderRadius: 4, padding: '5px 1px' }}>{v === null ? '·' : v}</span>)}</div>
    </div></div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>In the input row, the number is the shortest path length in edges, including connections between layers and to the input. The concatenated bidirectional state combines both directional cones; here one direction is inspected at a time.</> : <>En la fila de entradas, el número es la longitud del camino más corto en aristas, incluidas las conexiones entre capas y hacia la entrada. El estado bidireccional concatenado reúne los conos de ambas direcciones; aquí se inspecciona una dirección a la vez.</>}</p>
  </Widget>;
}
