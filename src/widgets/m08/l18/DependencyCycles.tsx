import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import GraphCanvas, { type GEdge, type GNode } from './GraphCanvas';
import { adjacency, condensation, kahn, layeredPositions, shortestCycleIn, singleBreakers, tarjanSteps, toggleEdge, type Edge } from './lib';

/*
  Interactivo 3 de m08-l18: «Ciclos en un grafo de dependencias».
  Pregunta: dado un conjunto de módulos que se importan entre sí, ¿hay un orden de compilación? Si no lo hay, ¿qué módulos
  forman el ciclo y qué arista conviene romper?
  La arista u→v significa «u debe estar listo antes que v». Clic en dos módulos alterna una arista; clic en una arista la quita.
*/

const NAMES = ['config', 'logging', 'utils', 'db', 'cache', 'models', 'schemas', 'auth', 'api', 'cli', 'app'];
const CODES = ['cfg', 'log', 'utl', 'db', 'cch', 'mod', 'sch', 'aut', 'api', 'cli', 'app'];
const N = NAMES.length;
const idx = (name: string) => NAMES.indexOf(name);
const E = (a: string, b: string): Edge => [idx(a), idx(b)];

const BASE: Edge[] = [
  E('config', 'logging'),
  E('config', 'db'),
  E('config', 'cache'),
  E('logging', 'db'),
  E('utils', 'db'),
  E('utils', 'cache'),
  E('utils', 'schemas'),
  E('db', 'models'),
  E('models', 'schemas'),
  E('models', 'auth'),
  E('cache', 'auth'),
  E('schemas', 'api'),
  E('auth', 'api'),
  E('api', 'cli'),
  E('api', 'app'),
  E('cli', 'app'),
];

const PRESETS: { id: string; label: string; edges: Edge[] }[] = [
  { id: 'dag', label: 'Sin ciclos', edges: BASE },
  { id: 'uno', label: 'Un ciclo', edges: [...BASE, E('api', 'models')] },
  { id: 'dos', label: 'Dos ciclos', edges: [...BASE, E('api', 'models'), E('logging', 'config')] },
];

const POS: [number, number][] = [
  [0.08, 0.18], // config
  [0.3, 0.12], // logging
  [0.08, 0.82], // utils
  [0.3, 0.62], // db
  [0.52, 0.12], // cache
  [0.52, 0.5], // models
  [0.52, 0.88], // schemas
  [0.74, 0.3], // auth
  [0.74, 0.72], // api
  [0.93, 0.25], // cli
  [0.93, 0.8], // app
];

const RED = 'var(--viz-8)';
const GREEN = 'var(--viz-3)';

const cycleText = (cyc: number[]) => [...cyc, cyc[0]].map((v) => NAMES[v]).join(' → ');

export default function DependencyCycles({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [pi, setPi] = useState(1);
  const [edges, setEdges] = useState<Edge[]>(PRESETS[1].edges);
  const [pos, setPos] = useState<[number, number][]>(POS);
  const [levels, setLevels] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const info = useMemo(() => {
    const k = kahn(N, edges);
    const tj = tarjanSteps(N, edges, NAMES);
    const adj = adjacency(N, edges);
    const sizes = new Array<number>(tj.ncomp).fill(0);
    tj.comp.forEach((c) => sizes[c]++);
    const selfLoop = new Set(edges.filter(([a, b]) => a === b).map(([a]) => a));
    // componentes que contienen algún ciclo: tamaño > 1 o bucle
    const cyc: number[] = [];
    for (let c = 0; c < tj.ncomp; c++) {
      const mem = tj.comp.map((x, v) => (x === c ? v : -1)).filter((v) => v >= 0);
      if (sizes[c] > 1 || mem.some((v) => selfLoop.has(v))) cyc.push(c);
    }
    const certificates = cyc.map((c) => {
      const mem = tj.comp.map((x, v) => (x === c ? v : -1)).filter((v) => v >= 0);
      return { comp: c, members: mem, cycle: shortestCycleIn(adj, mem) };
    });
    const cond = condensation(edges, tj.comp, tj.ncomp);
    const breakers = certificates.length ? singleBreakers(N, edges) : [];
    // nivel de cada módulo: ola de Kahn si es acíclico; nivel de su componente en la condensación si no
    const lev = k.rest.length === 0 ? (() => {
      const l = new Array<number>(N).fill(0);
      k.layers.forEach((layer, i) => layer.forEach((v) => (l[v] = i)));
      return l;
    })() : tj.comp.map((c) => cond.layer[c]);
    return { k, tj, certificates, breakers, lev, cyc };
  }, [edges]);

  const shown = levels ? layeredPositions(info.lev) : pos;
  const dag = info.k.rest.length === 0;
  const cycEdges = new Set<string>();
  info.certificates.forEach((c) => c.cycle.forEach((v, i) => cycEdges.add(`${v}>${c.cycle[(i + 1) % c.cycle.length]}`)));
  const inCyc = new Set(info.certificates.flatMap((c) => c.members));
  const breakSet = new Set(info.breakers.map(([a, b]) => `${a}>${b}`));

  const nodes: GNode[] = NAMES.map((name, v) => ({
    label: CODES[v],
    sub: name,
    fill: inCyc.has(v) ? `color-mix(in srgb, ${RED} 26%, var(--viz-surface))` : `color-mix(in srgb, ${GREEN} 22%, var(--viz-surface))`,
    stroke: inCyc.has(v) ? RED : GREEN,
    strokeWidth: 2.2,
  }));
  const gEdges: GEdge[] = edges.map(([u, v]) => {
    const k = `${u}>${v}`;
    const certificate = cycEdges.has(k);
    const sameComp = info.tj.comp[u] === info.tj.comp[v] && inCyc.has(u);
    const breaker = breakSet.has(k);
    return {
      u,
      v,
      color: certificate ? RED : sameComp ? RED : 'var(--ink-3)',
      width: certificate ? 3 : sameComp ? 2 : 1.6,
      opacity: certificate ? 1 : sameComp ? 0.55 : 0.9,
      label: breaker ? (en ? 'enough' : 'basta') : undefined,
      labelColor: 'var(--viz-2)',
    };
  });

  const clickNode = (v: number) => {
    if (pick === null) setPick(v);
    else if (pick === v) setPick(null);
    else {
      setEdges(toggleEdge(edges, pick, v));
      setPick(null);
      setPi(-1);
    }
  };
  const H = W < 420 ? 320 : 340;

  return (
    <Widget
      onReset={() => {
        setPi(1);
        setEdges(PRESETS[1].edges);
        setPos(POS);
        setLevels(false);
        setPick(null);
      }}
      hint={en?"Edge u→v means “u must be ready before v”. Click two modules to add or remove an edge; click an edge to remove it; drag to reposition. Try breaking the cycle with the edge marked “enough”.":"La arista u→v significa «u debe estar listo antes que v». Clic en dos módulos añade o quita la arista; clic en una arista la quita; arrastra para recolocar. Prueba a romper el ciclo con la arista marcada «basta»."}
      controls={
        <>
          <Segmented<string>
            label={en?"Project":"Proyecto"}
            value={String(pi)}
            options={PRESETS.map((p, i) => ({ value: String(i), label: en ? ["Acyclic", "One cycle", "Two cycles"][i] : p.label }))}
            onChange={(v) => {
              setPi(Number(v));
              setEdges(PRESETS[Number(v)].edges);
              setPick(null);
            }}
          />
          <Toggle label={en?"Layered layout":"Disposición por niveles"} checked={levels} onChange={setLevels} color="var(--viz-1)" />
        </>
      }
      readouts={
        <>
          <Readout label={en?"State":"Estado"} value={dag ? (en?"acyclic":"acíclico") : (en?"cyclic":"con ciclos")} emphasis color={dag ? GREEN : RED} />
          {!dag && <Readout label={en?"Components with cycles":"Componentes con ciclos"} value={String(info.cyc.length)} />}
          <Readout label={en?"Kahn places":"Kahn coloca"} value={`${info.k.order.length} ${en ? "of" : "de"} ${N}`} />
          {dag ? (
            <Readout label={en?"Parallel waves":"Olas en paralelo"} value={String(info.k.layers.length)} />
          ) : (
            <Readout label={en?"Blocked":"Bloqueados"} value={`${info.k.rest.length} ${en ? "of" : "de"} ${N}`} />
          )}
          {!dag && (
            <Readout
              label={en?"One edge suffices":"Una arista basta"}
              value={info.breakers.length ? info.breakers.map(([a, b]) => `${NAMES[a]} → ${NAMES[b]}`).join(', ') : (en?"no single edge":"ninguna sola")}
              color={info.breakers.length ? 'var(--viz-2)' : RED}
            />
          )}
          <Callout tone={dag ? 'good' : 'warn'}>
            <RichText
              text={
                dag
                  ? `${en ? "Valid order" : "Orden válido"}: ${info.k.order.map((v) => NAMES[v]).join(', ')}.`
                  : info.certificates.map((c) => `${en ? "Shortest cycle of" : "Ciclo mínimo de"} {${c.members.map((v) => NAMES[v]).join(', ')}}: ${cycleText(c.cycle)}.`).join(' ')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <GraphCanvas
          locale={locale}
          W={W}
          H={H}
          pos={shown}
          nodes={nodes}
          edges={gEdges}
          pick={pick}
          onNodeClick={clickNode}
          onEdgeClick={(i) => {
            setEdges(edges.filter((_, j) => j !== i));
            setPi(-1);
          }}
          onMove={levels ? undefined : (v, x, y) => setPos((p) => p.map((q, i) => (i === v ? [x, y] : q)))}
          ariaLabel={en?"Module dependency graph":"Grafo de dependencias entre módulos"}
        />
      </div>
    </Widget>
  );
}
