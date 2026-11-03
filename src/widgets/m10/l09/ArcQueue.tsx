import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Select, Button, Toggle, Readout, Callout, RichText, Legend, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { initialQueue, netNeighbors, reviseNet, runPolicy, bruteSolutions, pathConsistency, type SmallNet } from './lib';

/*
  Interactivo 3 de m10-l09: la cola de AC-3.
  Pregunta: ¿importa el orden en que AC-3 revisa los arcos? ¿Basta la consistencia de arco para saber si hay solución?
  El lector elige qué arco de la cola revisar (o deja que lo haga FIFO). Cada revisión tacha las fichas sin soporte y
  vuelve a encolar los arcos que apuntan a la variable que ha cambiado. Al vaciar la cola, las lecturas comparan el
  resultado y el trabajo con las políticas FIFO y LIFO: el trabajo cambia, el resultado no (punto fijo único). El
  triángulo con dos colores es arco-consistente desde el principio y no tiene solución; la consistencia de camino sí
  lo detecta.
  Datos: AC-3, fuerza bruta y consistencia de camino calculados en vivo (lib.ts) sobre estas redes.
*/

type PKey = 'square' | 'chain' | 'triangle';
interface Preset extends SmallNet {
  label: string;
  chipDir: [number, number][]; // dirección en la que se dibujan las fichas de cada nodo
}
const PRESETS: Record<PKey, Preset> = {
  square: {
    label: 'Cuatro variables',
    names: ['A', 'B', 'C', 'D'],
    values: [1, 2, 3],
    cons: [
      { x: 0, y: 2, r: '≠' },
      { x: 0, y: 1, r: '≠' },
      { x: 1, y: 3, r: '≠' },
      { x: 1, y: 2, r: '<' },
      { x: 0, y: 3, r: '<' },
    ],
    pos: [[80, 60], [250, 60], [250, 185], [80, 185]],
    chipDir: [[0, -1], [0, -1], [0, 1], [0, 1]],
  },
  chain: {
    label: 'Cadena A < B < C < D',
    names: ['A', 'B', 'C', 'D'],
    values: [1, 2, 3, 4],
    cons: [
      { x: 0, y: 1, r: '<' },
      { x: 1, y: 2, r: '<' },
      { x: 2, y: 3, r: '<' },
    ],
    pos: [[45, 75], [125, 165], [205, 75], [285, 165]],
    chipDir: [[0, -1], [0, 1], [0, -1], [0, 1]],
  },
  triangle: {
    label: 'Triángulo con dos colores',
    names: ['X', 'Y', 'Z'],
    values: [0, 1],
    valueLabels: ['r', 'v'],
    cons: [
      { x: 0, y: 1, r: '≠' },
      { x: 1, y: 2, r: '≠' },
      { x: 0, y: 2, r: '≠' },
    ],
    pos: [[165, 55], [265, 190], [65, 190]],
    chipDir: [[0, -1], [0, 1], [0, 1]],
  },
};

const arcName = (net: SmallNet, [i, j]: [number, number]) => `${net.names[i]} → ${net.names[j]}`;
const sameArc = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1];

interface RunState {
  D: number[][];
  queue: [number, number][];
  revisions: number;
  removed: number;
  last: { arc: [number, number]; gone: number[]; added: [number, number][] } | null;
  wipe: number;
}
const fresh = (net: SmallNet): RunState => ({ D: net.names.map(() => net.values.map((_, k) => k)), queue: initialQueue(net), revisions: 0, removed: 0, last: null, wipe: -1 });

export default function ArcQueue() {
  const [pk, setPk] = useState<PKey>('square');
  const net = PRESETS[pk];
  const [run, setRun] = useState<RunState>(() => fresh(PRESETS.square));
  const [showSol, setShowSol] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(420, 280);
  const narrow = useNarrow();

  const nb = useMemo(() => netNeighbors(net), [net]);
  const sols = useMemo(() => bruteSolutions(net), [net]);
  const inSol = useMemo(() => net.names.map((_, i) => new Set(sols.map((s) => s[i]))), [net, sols]);
  const fifo = useMemo(() => runPolicy(net, 'fifo'), [net]);
  const lifo = useMemo(() => runPolicy(net, 'lifo'), [net]);
  const pc = useMemo(() => pathConsistency(net, fifo.D), [net, fifo]);

  const revise = (idx: number) => {
    if (run.wipe >= 0) return;
    const arc = run.queue[idx];
    const [i, j] = arc;
    const D = run.D.map((d) => new Set(d));
    const gone = reviseNet(net, D, i, j);
    let queue = run.queue.filter((_, k) => k !== idx);
    const added: [number, number][] = [];
    let wipe = -1;
    if (gone.length) {
      for (const a of gone) D[i].delete(a);
      if (!D[i].size) wipe = i;
      else
        for (const k of nb[i])
          if (k !== j && !queue.some((q) => sameArc(q, [k, i]))) {
            queue = [...queue, [k, i]];
            added.push([k, i]);
          }
    }
    setRun({ D: D.map((s) => [...s].sort((p, q) => p - q)), queue: wipe >= 0 ? [] : queue, revisions: run.revisions + 1, removed: run.removed + gone.length, last: { arc, gone, added }, wipe });
  };
  const runAll = () => {
    // vacía la cola en orden FIFO desde el estado actual
    let st = run;
    let guard = 0;
    const D = st.D.map((d) => new Set(d));
    let queue = st.queue.slice();
    let revisions = st.revisions;
    let removed = st.removed;
    let wipe = -1;
    let last = st.last;
    while (queue.length && guard++ < 500) {
      const arc = queue.shift()!;
      const [i, j] = arc;
      revisions++;
      const gone = reviseNet(net, D, i, j);
      const added: [number, number][] = [];
      if (gone.length) {
        for (const a of gone) D[i].delete(a);
        removed += gone.length;
        if (!D[i].size) {
          wipe = i;
          queue = [];
        } else
          for (const k of nb[i])
            if (k !== j && !queue.some((q) => sameArc(q, [k, i]))) {
              queue.push([k, i]);
              added.push([k, i]);
            }
      }
      last = { arc, gone, added };
    }
    st = { D: D.map((s) => [...s].sort((p, q) => p - q)), queue, revisions, removed, last, wipe };
    setRun(st);
  };
  const changePreset = (k: PKey) => {
    setPk(k);
    setRun(fresh(PRESETS[k]));
    setShowSol(false);
  };

  const finished = run.queue.length === 0;
  const sameAsFifo = finished && run.D.every((d, i) => d.length === fifo.D[i].size && d.every((a) => fifo.D[i].has(a)));
  const remaining = run.D.reduce((s, d) => s + d.length, 0);
  const notInSol = run.D.reduce((s, d, i) => s + d.filter((a) => !inSol[i].has(a)).length, 0);

  // geometría
  const W = Math.max(270, Math.min(width, 520));
  const sc = W / 330;
  const H = r2(245 * sc);
  const P = (i: number): [number, number] => [r2(net.pos[i][0] * sc), r2(net.pos[i][1] * sc)];
  const nodeR = r2(17 * sc);
  const chipW = r2(20 * sc);
  const chipH = r2(17 * sc);
  const lastArc = run.last?.arc;

  const edges: ReactElement[] = net.cons.map((c, k) => {
    const [x1, y1] = P(c.x);
    const [x2, y2] = P(c.y);
    const hot = lastArc && ((lastArc[0] === c.x && lastArc[1] === c.y) || (lastArc[0] === c.y && lastArc[1] === c.x));
    // etiqueta al 38 % desde x, desplazada a un lado
    const t = 0.38;
    const lx = x1 + (x2 - x1) * t;
    const ly = y1 + (y2 - y1) * t;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ox = (-(y2 - y1) / len) * 11 * sc;
    const oy = ((x2 - x1) / len) * 11 * sc;
    return (
      <g key={k}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={hot ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={hot ? 3 : 1.4} />
        <text x={r2(lx + ox)} y={r2(ly + oy + 4)} textAnchor={ox < -2 ? 'end' : ox > 2 ? 'start' : 'middle'} style={{ font: `600 ${r2(12 * sc)}px var(--font-sans)`, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
          {`${net.names[c.x]} ${c.r} ${net.names[c.y]}`}
        </text>
      </g>
    );
  });
  // flecha del último arco revisado: de X_i hacia X_j
  const arrow = (() => {
    if (!lastArc) return null;
    const [x1, y1] = P(lastArc[0]);
    const [x2, y2] = P(lastArc[1]);
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const tipX = r2(x2 - ux * (nodeR + 3));
    const tipY = r2(y2 - uy * (nodeR + 3));
    const h = 8 * sc;
    return (
      <polygon
        points={`${tipX},${tipY} ${r2(tipX - ux * h - uy * h * 0.55)},${r2(tipY - uy * h + ux * h * 0.55)} ${r2(tipX - ux * h + uy * h * 0.55)},${r2(tipY - uy * h - ux * h * 0.55)}`}
        fill="var(--accent)"
      />
    );
  })();

  const nodes: ReactElement[] = net.names.map((name, i) => {
    const [x, y] = P(i);
    const [dx, dy] = net.chipDir[i];
    const m = net.values.length;
    const chips = net.values.map((v, a) => {
      const alive = run.D[i].includes(a);
      const justGone = run.last && run.last.arc[0] === i && run.last.gone.includes(a);
      const cx0 = r2(x - ((m * chipW + (m - 1) * 3 * sc) / 2) + a * (chipW + 3 * sc));
      const cy0 = r2(y + dy * (nodeR + 6 * sc) + (dy < 0 ? -chipH : 0) + dx);
      const inS = inSol[i].has(a);
      const label = net.valueLabels ? net.valueLabels[a] : String(v);
      const fill = alive ? (net.valueLabels ? `color-mix(in srgb, ${a === 0 ? VIZ(8) : VIZ(6)} 30%, var(--viz-surface))` : `color-mix(in srgb, ${VIZ(1)} 22%, var(--viz-surface))`) : 'var(--viz-surface)';
      return (
        <g key={a} opacity={alive ? 1 : justGone ? 0.9 : 0.3}>
          <rect x={cx0} y={cy0} width={chipW} height={chipH} rx={4} fill={fill} stroke={justGone ? VIZ(8) : 'var(--ink-2)'} strokeWidth={justGone ? 2 : 1} strokeDasharray={showSol && alive && !inS ? '3 2' : undefined} />
          <text x={r2(cx0 + chipW / 2)} y={r2(cy0 + chipH / 2 + 4 * sc)} textAnchor="middle" style={{ font: `600 ${r2(11 * sc)}px var(--font-sans)`, fill: 'var(--ink)' }}>
            {label}
          </text>
          {!alive && <line x1={r2(cx0 + 2)} y1={r2(cy0 + chipH - 2)} x2={r2(cx0 + chipW - 2)} y2={r2(cy0 + 2)} stroke={justGone ? VIZ(8) : 'var(--ink-2)'} strokeWidth={1.4} />}
        </g>
      );
    });
    const hot = lastArc && lastArc[0] === i;
    return (
      <g key={name}>
        <circle cx={x} cy={y} r={nodeR} fill={i === run.wipe ? `color-mix(in srgb, ${VIZ(8)} 40%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={hot ? 'var(--accent)' : 'var(--ink)'} strokeWidth={hot ? 2.6 : 1.5} />
        <text x={x} y={r2(y + 5 * sc)} textAnchor="middle" style={{ font: `700 ${r2(14 * sc)}px var(--font-sans)`, fill: 'var(--ink)' }}>
          {name}
        </text>
        {chips}
      </g>
    );
  });

  const lastText = (() => {
    if (!run.last) return 'Elige un arco de la cola. Revisar $X_i \\to X_j$ tacha los valores de $X_i$ que no tienen ningún valor compatible en $X_j$.';
    const { arc, gone, added } = run.last;
    const lab = (a: number) => (net.valueLabels ? net.valueLabels[a] : String(net.values[a]));
    if (!gone.length) return `Revisado ${arcName(net, arc)}: todos los valores de ${net.names[arc[0]]} tienen soporte. No cambia nada y no se encola nada.`;
    const add = added.length ? ` Se encolan ${added.map((q) => arcName(net, q)).join(', ')}, porque sus soportes en ${net.names[arc[0]]} pueden haber desaparecido.` : ' No hay arcos nuevos que encolar.';
    return `Revisado ${arcName(net, arc)}: se tacha${gone.length > 1 ? 'n' : ''} ${gone.map(lab).join(', ')} de ${net.names[arc[0]]}.${run.wipe >= 0 ? ' ¡Dominio vacío: no hay solución!' : add}`;
  })();

  return (
    <Widget
      onReset={() => changePreset(pk)}
      hint="Pulsa arcos de la cola en el orden que quieras; al vaciarla, compara con FIFO y LIFO."
      controls={
        <>
          <Select label="Red" value={pk} options={(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: PRESETS[k].label }))} onChange={changePreset} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => run.queue.length && revise(0)} disabled={finished}>
              Primero
            </Button>
            <Button onClick={() => run.queue.length && revise(run.queue.length - 1)} disabled={finished}>
              Último
            </Button>
            <Button variant="primary" onClick={runAll} disabled={finished}>
              Vaciar (FIFO)
            </Button>
          </div>
          <Toggle label="Marcar valores que no están en ninguna solución" checked={showSol} onChange={setShowSol} />
        </>
      }
      readouts={
        <>
          <Readout label="Revisiones hechas" value={String(run.revisions)} emphasis />
          <Readout label="Valores tachados" value={`${run.removed} (quedan ${remaining})`} />
          <Readout label="Arcos en la cola" value={String(run.queue.length)} />
          <Readout label="Revisiones con FIFO · LIFO" value={`${fifo.revisions} · ${lifo.revisions}`} />
          <Readout label="Soluciones (fuerza bruta)" value={String(sols.length)} />
          {finished && run.wipe < 0 && <Readout label="¿Mismo resultado que FIFO?" value={sameAsFifo ? 'sí, idéntico' : 'no'} emphasis />}
          {finished && run.wipe < 0 && <Readout label="Valores vivos sin solución" value={String(notInSol)} />}
          {finished && run.wipe < 0 && <Readout label="Consistencia de camino" value={pc.empty ? 'deja un dominio vacío: no hay solución' : `borra ${pc.removedPairs} pares${notInSol ? ` y deja ${pc.D.reduce((s, d) => s + d.size, 0)} valores` : ''}`} />}
          <Callout tone={run.wipe >= 0 ? 'warn' : finished ? 'good' : 'info'}>
            <RichText text={finished && run.wipe < 0 && run.last ? `Cola vacía: la red es arco-consistente. ${lastText}` : lastText} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: W }} role="img" aria-label="Grafo de restricciones con los dominios como fichas">
          {edges}
          {arrow}
          {nodes}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.3rem' }}>
          {finished ? 'Cola vacía' : `Cola (${run.queue.length} arcos; pulsa uno para revisarlo)`}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: narrow ? '0.25rem' : '0.35rem' }}>
          {run.queue.map((arc, k) => {
            const isNew = run.last?.added.some((q) => sameArc(q, arc));
            return (
              <button
                key={`${arc[0]}-${arc[1]}`}
                type="button"
                onClick={() => revise(k)}
                style={{
                  font: `600 ${narrow ? 0.75 : 0.8}rem var(--font-sans)`,
                  padding: '0.2rem 0.45rem',
                  borderRadius: 6,
                  border: `1.5px solid ${isNew ? 'var(--accent)' : 'var(--ink-3)'}`,
                  background: isNew ? 'color-mix(in srgb, var(--accent) 12%, var(--viz-surface))' : 'var(--viz-surface)',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                {arcName(net, arc)}
              </button>
            );
          })}
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Legend
            items={[
              { label: 'valor vivo', color: net.valueLabels ? VIZ(6) : VIZ(1), kind: 'area' },
              { label: 'tachado en la última revisión', color: VIZ(8), kind: 'area' },
              { label: 'último arco revisado (la flecha apunta a $X_j$)', color: 'var(--accent)', kind: 'line' },
              ...(showSol ? [{ label: 'borde discontinuo: vivo pero en ninguna solución', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
