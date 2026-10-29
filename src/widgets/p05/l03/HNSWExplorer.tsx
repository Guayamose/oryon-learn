import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Player, useStepper, useWidth, r2 } from '@/widgets/kit';

type Node = { id: number; x: number; y: number; upper: boolean };
type Layer = 'upper' | 'base';
type Frame = { layer: Layer; seen: number[]; current: number; path: number[] };

// Modelo didáctico: rejilla 5×4. No son datos de un índice ni resultados medidos.
const NODES: Node[] = Array.from({ length: 20 }, (_, id) => ({
  id, x: (id % 5) / 4, y: Math.floor(id / 5) / 3, upper: id % 4 === 0,
}));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const compare = (q: { x: number; y: number }) => (a: number, b: number) => dist(NODES[a], q) - dist(NODES[b], q) || a - b;

/** Une cada nodo con sus M más próximos de la capa y simetriza: M no es el grado máximo. */
function graph(ids: number[], m: number): Map<number, number[]> {
  const sets = new Map(ids.map((id) => [id, new Set<number>()]));
  for (const id of ids) {
    const nearest = ids.filter((other) => other !== id).sort(compare(NODES[id])).slice(0, m);
    for (const other of nearest) { sets.get(id)!.add(other); sets.get(other)!.add(id); }
  }
  return new Map(ids.map((id) => [id, [...sets.get(id)!].sort((a, b) => a - b)]));
}

/** Búsqueda por candidatos con un máximo ef de mejores nodos retenidos. */
function search(q: { x: number; y: number }, m: number, ef: number) {
  const upperIds = NODES.filter((n) => n.upper).map((n) => n.id);
  const upperGraph = graph(upperIds, m);
  const baseGraph = graph(NODES.map((n) => n.id), m);
  const upperVisited = new Set<number>([upperIds[0]]);
  const upperPath = [upperIds[0]];
  const frames: Frame[] = [{ layer: 'upper', seen: [...upperVisited], current: upperIds[0], path: [...upperPath] }];
  let current = upperIds[0];
  while (true) {
    const neighbors = upperGraph.get(current)!;
    neighbors.forEach((id) => upperVisited.add(id));
    const best = [current, ...neighbors].sort(compare(q))[0];
    frames.push({ layer: 'upper', seen: [...upperVisited], current, path: [...upperPath] });
    if (best === current) break;
    current = best;
    upperPath.push(current);
  }
  const entry = current;
  const visited = new Set<number>([entry]);
  let candidates = [entry];
  let best = [entry];
  const expanded: number[] = [];
  frames.push({ layer: 'base', seen: [...visited], current: entry, path: [] });
  while (candidates.length) {
    candidates.sort(compare(q));
    const candidate = candidates.shift()!;
    if (best.length >= ef && compare(q)(candidate, best[best.length - 1]) > 0) break;
    expanded.push(candidate);
    for (const neighbor of baseGraph.get(candidate)!) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      if (best.length < ef || compare(q)(neighbor, best[best.length - 1]) < 0) {
        candidates.push(neighbor);
        best.push(neighbor);
        best.sort(compare(q));
        if (best.length > ef) best.pop();
      }
    }
    frames.push({ layer: 'base', seen: [...visited], current: candidate, path: [] });
  }
  const exact = NODES.map((n) => n.id).sort(compare(q))[0];
  return { upperGraph, baseGraph, frames, expanded, entry, found: best[0], exact };
}

export default function HNSWExplorer() {
  const [m, setM] = useState(2);
  const [ef, setEf] = useState(2);
  const [qx, setQx] = useState(0.55);
  const [qy, setQy] = useState(0.9);
  const [ref, width] = useWidth<HTMLDivElement>();
  const result = useMemo(() => search({ x: qx, y: qy }, m, ef), [qx, qy, m, ef]);
  const stepper = useStepper(result.frames.length, { startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  useEffect(() => { setPlaying(false); setStep(result.frames.length - 1); }, [result, setStep, setPlaying]);
  const frame = result.frames[Math.min(stepper.step, result.frames.length - 1)];
  const layer = frame.layer;
  const ids = NODES.filter((n) => layer === 'base' || n.upper).map((n) => n.id);
  const edges = layer === 'base' ? result.baseGraph : result.upperGraph;
  const seen = new Set(frame.seen);
  const h = 272;
  const scale = Math.max(1, Math.min(width - 48, h - 60));
  const sx = (x: number) => r2((width - scale) / 2 + x * scale);
  const sy = (y: number) => r2((h + scale) / 2 - y * scale);
  const reset = () => { setM(2); setEf(2); setQx(0.55); setQy(0.9); setPlaying(false); setStep(result.frames.length - 1); };

  return <Widget layout="bottom" onReset={reset}
    hint="Con ef = 2 la búsqueda se queda en el nodo 12 y pierde el 17: sube ef a 4. Luego baja M a 1 y verás que ningún ef lo arregla."
    controls={<>
      <Slider label="M: vecinos propuestos por nodo" value={m} min={1} max={4} step={1} onChange={setM} format={(v) => String(v)} />
      <Slider label="ef: candidatos retenidos" value={ef} min={1} max={8} step={1} onChange={setEf} format={(v) => String(v)} />
      <Slider label="Consulta horizontal" value={qx} min={0} max={1} step={0.05} onChange={setQx} />
      <Slider label="Consulta vertical" value={qy} min={0} max={1} step={0.05} onChange={setQy} />
    </>}
    readouts={<>
      <Readout label="Entrada en la base" value={`nodo ${result.entry}`} />
      <Readout label="Nodos evaluados en la capa visible" value={String(seen.size)} />
      <Readout label="Nodo explorado en este paso" value={`nodo ${frame.current}`} />
      <Readout label="Vecino aproximado al terminar" value={`nodo ${result.found}`} />
      <Readout label="Vecino exacto" value={`nodo ${result.exact}`} emphasis />
      <Readout label="¿Coinciden?" value={result.found === result.exact ? 'Sí' : 'No'} />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.5rem' }}>
      Modelo didáctico reproducible: 20 puntos de una rejilla 5 por 4; los índices divisibles por 4 forman la capa superior. En cada capa, cada nodo propone sus M vecinos euclídeos más próximos y las aristas se hacen bidireccionales. No es una construcción HNSW de biblioteca: M no limita aquí el grado después de simetrizar y las alturas no son aleatorias.
    </p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} role="img" aria-label={`Capa ${layer === 'base' ? 'base' : 'superior'}, consulta y nodos examinados`} style={{ display: 'block', maxWidth: '100%' }}>
        {ids.flatMap((id) => (edges.get(id) ?? []).filter((n) => n > id).map((n) => <line key={`${id}-${n}`} x1={sx(NODES[id].x)} y1={sy(NODES[id].y)} x2={sx(NODES[n].x)} y2={sy(NODES[n].y)} stroke="var(--line-strong)" strokeWidth={1.5} />))}
        {layer === 'upper' && frame.path.slice(1).map((id, i) => <line key={`path-${id}`} x1={sx(NODES[frame.path[i]].x)} y1={sy(NODES[frame.path[i]].y)} x2={sx(NODES[id].x)} y2={sy(NODES[id].y)} stroke="var(--viz-2)" strokeWidth={3} />)}
        {ids.map((id) => <g key={id}>
          <circle cx={sx(NODES[id].x)} cy={sy(NODES[id].y)} r={seen.has(id) ? 8 : 5} fill={seen.has(id) ? 'var(--viz-1)' : 'var(--viz-surface)'} stroke="var(--viz-1)" strokeWidth={2} />
          {layer === 'base' && id === result.exact && <circle cx={sx(NODES[id].x)} cy={sy(NODES[id].y)} r={11.5} fill="none" stroke="var(--viz-6)" strokeWidth={2.5} strokeDasharray="3 2" />}
          {id === frame.current && <circle cx={sx(NODES[id].x)} cy={sy(NODES[id].y)} r={15} fill="none" stroke="var(--viz-2)" strokeWidth={2} />}
          <text x={sx(NODES[id].x)} y={r2(sy(NODES[id].y) - 18)} textAnchor="middle" fontSize="10" fill="var(--ink)">{id}</text>
        </g>)}
        <path d={`M ${sx(qx) - 7} ${sy(qy) - 7} L ${sx(qx) + 7} ${sy(qy) + 7} M ${sx(qx) - 7} ${sy(qy) + 7} L ${sx(qx) + 7} ${sy(qy) - 7}`} stroke="var(--viz-8)" strokeWidth={3} />
      </svg>
    </div>
    <Legend items={[
      { label: 'Nodo evaluado en la capa visible', color: 'var(--viz-1)', kind: 'area' },
      { label: 'Ruta superior y anillo del nodo explorado', color: 'var(--viz-2)', kind: 'line' },
      { label: 'Vecino exacto en la base', color: 'var(--viz-6)', kind: 'dash' },
      { label: 'Consulta', color: 'var(--viz-8)', kind: 'line' },
    ]} />
    <Player stepper={stepper} label={(step) => `${result.frames[step]?.layer === 'upper' ? 'Capa superior' : 'Capa base'} · ${step + 1}/${result.frames.length}`} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
      En la capa superior se avanza vorazmente desde el nodo 0, con desempate por índice. En la base se parte del último nodo superior y se exploran candidatos cercanos reteniendo hasta ef mejores. «Evaluados» cuenta nodos distintos cuya distancia se calculó, también los no expandidos, no el número total de cálculos; compara esa cantidad con los {NODES.length} nodos de la búsqueda exhaustiva. El círculo verde discontinuo marca el vecino exacto; el valor aproximado se obtiene de los candidatos retenidos.
    </p>
  </Widget>;
}
