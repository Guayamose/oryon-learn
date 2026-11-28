import { useMemo, useState } from 'react';
import { Widget, Button, Segmented, Toggle, Slider, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import {
  COMPRESSION_LABEL,
  applyOp,
  binomialOps,
  chainOps,
  countComponents,
  heightOf,
  layoutForest,
  newForest,
  num,
  px,
  randomOps,
  replay,
  type Compression,
  type Op,
} from './lib';

/*
  Interactivo 1 de m08-l11: «El bosque de union-find».
  Pregunta: ¿qué hacen exactamente la unión por rango y la compresión de caminos, y cuánto aportan cada una por separado?
  El usuario une y busca haciendo clic en los nodos, o carga una secuencia (cadena, adversaria de la compresión, aleatoria).
  La configuración activa rehace toda la secuencia: se ve la misma historia con otro bosque. Debajo, las cuatro
  combinaciones de heurísticas ejecutan la misma secuencia y se comparan los punteros seguidos.
*/

const C_ROOT = 'var(--viz-1)';
const C_PATH = 'var(--viz-2)';
const C_PICK = 'var(--viz-5)';
const C_BAD = 'var(--viz-8)';
const C_GOOD = 'var(--viz-3)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

type Preset = 'cadena' | 'binomial' | 'aleatoria' | 'libre';
type Mode = 'unir' | 'buscar';

function buildPreset(p: Preset, n: number): Op[] {
  if (p === 'cadena') {
    const base = chainOps(n);
    const extra: Op[] = Array.from({ length: 4 }, () => ({ t: 'f' as const, a: 0 }));
    return [...base, ...extra];
  }
  if (p === 'binomial') return binomialOps(n);
  if (p === 'aleatoria') return randomOps(n, 40, 7);
  return [];
}

interface Run {
  forest: ReturnType<typeof newForest>;
  steps: number;
  costs: number[];
  heightMax: number;
  lastPath: number[];
  lastMsg: string;
}

function run(n: number, ops: Op[], byRank: boolean, comp: Compression): Run {
  const f = newForest(n);
  const costs: number[] = [];
  let steps = 0;
  let heightMax = 0;
  let lastPath: number[] = [];
  let lastMsg = '';
  ops.forEach((o, i) => {
    const r = applyOp(f, o, byRank, comp);
    costs.push(r.cost);
    steps += r.cost;
    heightMax = Math.max(heightMax, heightOf(f));
    if (i === ops.length - 1) {
      lastPath = r.path;
      if (o.t === 'f') {
        lastMsg = `find(${o.a}): ${r.cost} ${r.cost === 1 ? 'puntero seguido' : 'punteros seguidos'}${comp !== 'none' && r.cost > 1 ? `, y la ${COMPRESSION_LABEL[comp]} acorta el camino para la próxima vez` : ''}.`;
      } else {
        lastMsg = `union(${o.a}, ${o.b}): ${r.cost} ${r.cost === 1 ? 'puntero seguido' : 'punteros seguidos'} en las dos búsquedas. ${r.merged ? (byRank ? 'La raíz de rango menor cuelga de la de rango mayor; si empatan, la que queda arriba sube su rango en 1.' : `La raíz de ${o.a} cuelga de la de ${o.b}, sin mirar tamaños.`) : 'Ya estaban en el mismo conjunto: no cambia nada.'}`;
      }
    }
  });
  return { forest: f, steps, costs, heightMax, lastPath, lastMsg };
}

const initialOps = () => buildPreset('cadena', 16);

export default function UnionFindForest({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(16);
  const [byRank, setByRank] = useState(false);
  const [comp, setComp] = useState<Compression>('none');
  const compressionLabel = en ? ({ none: 'no compression', full: 'full compression', halving: 'path halving', splitting: 'path splitting' } as Record<Compression, string>)[comp] : COMPRESSION_LABEL[comp];
  const [mode, setMode] = useState<Mode>('unir');
  const [preset, setPreset] = useState<Preset>('cadena');
  const [ops, setOps] = useState<Op[]>(initialOps);
  const [upto, setUpto] = useState(initialOps().length);
  const [pick, setPick] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const shown = useMemo(() => ops.slice(0, upto), [ops, upto]);
  const cur = useMemo(() => run(n, shown, byRank, comp), [n, shown, byRank, comp]);
  const layout = useMemo(() => layoutForest(cur.forest), [cur.forest]);

  // las cuatro combinaciones sobre la misma secuencia
  const combos = useMemo(
    () => [
      { key: 'nn', label: en ? 'none' : 'ninguna', rank: false, comp: 'none' as Compression },
      { key: 'rn', label: en ? 'rank only' : 'solo rango', rank: true, comp: 'none' as Compression },
      { key: 'nc', label: en ? 'compression only' : 'solo compresión', rank: false, comp: (comp === 'none' ? 'full' : comp) as Compression },
      { key: 'rc', label: en ? 'rank and compression' : 'rango y compresión', rank: true, comp: (comp === 'none' ? 'full' : comp) as Compression },
    ].map((c) => ({ ...c, res: replay(n, shown, c.rank, c.comp) })),
    [n, shown, comp, en],
  );
  const barMax = Math.max(1, ...combos.map((c) => c.res.steps));

  const loadPreset = (p: Preset, nn = n) => {
    setPreset(p);
    const o = buildPreset(p, nn);
    setOps(o);
    setUpto(o.length);
    setPick(null);
  };
  const changeN = (nn: number) => {
    setN(nn);
    loadPreset(preset, nn);
  };
  const push = (o: Op) => {
    const next = [...ops.slice(0, upto), o];
    setOps(next);
    setUpto(next.length);
    setPreset('libre');
  };
  const clickNode = (id: number) => {
    if (mode === 'buscar') {
      push({ t: 'f', a: id });
      return;
    }
    if (pick === null) setPick(id);
    else if (pick === id) setPick(null);
    else {
      push({ t: 'u', a: pick, b: id });
      setPick(null);
    }
  };

  // ---------- geometría ----------
  const mX = 14;
  const topY = 38;
  const forestH = n === 8 ? 200 : n === 16 ? 300 : 330;
  const slotW = (W - 2 * mX) / Math.max(layout.slots, 1);
  const rowH = layout.maxDepth <= 1 ? 62 : Math.min(62, (forestH - 50) / layout.maxDepth);
  const r = Math.max(3.5, Math.min(14, slotW * 0.4, rowH * 0.42));
  const nodeXY = (x: number, depth: number) => ({ cx: px(mX + x * slotW), cy: px(topY + depth * rowH) });
  const pos = new Map(layout.nodes.map((nd) => [nd.id, nd]));
  const onPath = new Set(cur.lastPath);

  const yBars = topY + forestH + 34;
  const rowB = 24;
  const H = yBars + 4 * rowB + 14;
  const labW = Math.min(150, W * 0.3);

  const comps = countComponents(cur.forest);
  const h = heightOf(cur.forest);
  const lastCost = cur.costs.length ? cur.costs[cur.costs.length - 1] : 0;

  const status = (() => {
    if (shown.length === 0)
      return { tone: 'info' as const, text: en ? 'Each node points to its parent, and roots point to themselves. In “Union” mode, click two nodes; in “Find” mode, click one.' : 'Cada nodo apunta a su padre y las raíces se apuntan a sí mismas. En modo «Unir», pulsa dos nodos; en modo «Buscar», uno.' };
    return { tone: (lastCost >= 8 ? 'warn' : 'good') as 'warn' | 'good', text: en ? cur.lastMsg.replace('puntero seguido', 'pointer followed').replace('punteros seguidos', 'pointers followed').replace(/, y la (.+) acorta el camino para la próxima vez/, `, and ${compressionLabel} shortens the path for next time`).replace(' en las dos búsquedas.', ' across the two finds.').replace('La raíz de rango menor cuelga de la de rango mayor; si empatan, la que queda arriba sube su rango en 1.', 'The lower-rank root becomes a child of the higher-rank root; on a tie, the root that stays above increases its rank by 1.').replace(/La raíz de (.+) cuelga de la de (.+), sin mirar tamaños\./, 'The root of $1 becomes a child of the root of $2, without considering sizes.').replace('Ya estaban en el mismo conjunto: no cambia nada.', 'They were already in the same set: nothing changes.') : cur.lastMsg };
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setN(16);
        setByRank(false);
        setComp('none');
        setMode('unir');
        setPreset('cadena');
        const o = initialOps();
        setOps(o);
        setUpto(o.length);
        setPick(null);
      }}
      hint={en ? "Initial state: a chain of 16 nodes with six finds from the leaf, with no heuristics. Enable rank and compression: the same history produces a different forest and pointer traversals drop sharply. Then try “Binomial” with compression only: this sequence makes it work continuously." : "Estado inicial: una cadena de 16 nodos con seis búsquedas desde la hoja, sin ninguna heurística. Activa el rango y la compresión: la misma historia produce otro bosque y los punteros seguidos se desploman. Después prueba «Binomial» con solo compresión: es la secuencia que la obliga a trabajar sin tregua."}
      controls={
        <>
          <Segmented<Mode>
            label={en ? "Click a node" : "Clic en un nodo"}
            value={mode}
            options={[
              { value: 'unir', label: en ? 'Union two' : 'Unir dos' },
              { value: 'buscar', label: en ? 'Find' : 'Buscar' },
            ]}
            onChange={(v) => {
              setMode(v);
              setPick(null);
            }}
          />
          <Toggle label={en ? "Union by rank" : "Unión por rango"} checked={byRank} onChange={setByRank} color={C_ROOT} />
          <Segmented<Compression>
            label={en ? "Path compression" : "Compresión de caminos"}
            value={comp}
            options={[
              { value: 'none', label: en ? 'None' : 'Ninguna' },
              { value: 'full', label: en ? 'Full' : 'Completa' },
              { value: 'halving', label: en ? 'Halving' : 'Mitad' },
              { value: 'splitting', label: en ? 'Splitting' : 'División' },
            ]}
            onChange={setComp}
          />
          <Segmented<Preset>
            label={en ? "Loaded sequence" : "Secuencia cargada"}
            value={preset}
            options={[
              { value: 'cadena', label: en ? 'Chain' : 'Cadena' },
              { value: 'binomial', label: 'Binomial' },
              { value: 'aleatoria', label: en ? 'Random' : 'Aleatoria' },
              { value: 'libre', label: en ? 'Free' : 'Libre' },
            ]}
            onChange={(v) => loadPreset(v)}
          />
          <Slider label={en ? "Operations applied" : "Operaciones aplicadas"} value={upto} min={0} max={Math.max(1, ops.length)} step={1} onChange={(v) => setUpto(Math.round(v))} format={(v) => `${Math.round(v)} ${en ? 'of' : 'de'} ${ops.length}`} />
          <Segmented<string>
            label={en ? "Elements" : "Elementos"}
            value={String(n)}
            options={[8, 16, 32].map((v) => ({ value: String(v), label: String(v) }))}
            onChange={(v) => changeN(Number(v))}
          />
          <Button onClick={() => loadPreset('libre')} title={en ? "Start with every element separate" : "Empieza con todos los elementos separados"}>
            {en ? 'Clear' : 'Vaciar'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Sets" : "Conjuntos"} value={String(comps)} />
          <Readout label={en ? "Forest height" : "Altura del bosque"} value={String(h)} emphasis color={h >= 8 ? C_BAD : C_GOOD} />
          <Readout label={en ? "Maximum height reached" : "Altura máxima alcanzada"} value={String(cur.heightMax)} />
          <Readout label={en ? "Pointers followed (total)" : "Punteros seguidos (total)"} value={String(cur.steps)} emphasis />
          <Readout label={en ? "Last operation cost" : "Coste de la última operación"} value={String(lastCost)} />
          <Readout label={en ? "Mean cost per operation" : "Coste medio por operación"} value={shown.length ? num(cur.steps / shown.length, 2) : '·'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Union-find forest and comparison of heuristics" : "Bosque de union-find y comparación de heurísticas"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mX} y={14} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {W < 480 ? (en ? `Current forest (${byRank ? 'with' : 'without'} rank; ${compressionLabel})` : `Bosque actual (${byRank ? 'con' : 'sin'} rango; ${COMPRESSION_LABEL[comp]})`) : (en ? `Current forest (${byRank ? 'with rank' : 'without rank'}, ${compressionLabel}); each node points to its parent` : `Bosque actual (${byRank ? 'con rango' : 'sin rango'}, ${COMPRESSION_LABEL[comp]}); cada nodo apunta a su padre`)}
          </text>
          {/* aristas */}
          {layout.nodes.map((nd) => {
            if (cur.forest.p[nd.id] === nd.id) return null;
            const par = pos.get(cur.forest.p[nd.id]);
            if (!par) return null;
            const a = nodeXY(nd.x, nd.depth);
            const b = nodeXY(par.x, par.depth);
            const hot = onPath.has(nd.id) && onPath.has(par.id);
            return <line key={`e${nd.id}`} x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy} stroke={hot ? C_PATH : 'var(--line-strong)'} strokeWidth={hot ? 2.4 : 1.4} />;
          })}
          {/* nodos */}
          {layout.nodes.map((nd) => {
            const { cx, cy } = nodeXY(nd.x, nd.depth);
            const isRoot = cur.forest.p[nd.id] === nd.id;
            const hot = onPath.has(nd.id);
            const picked = pick === nd.id;
            return (
              <g
                key={`n${nd.id}`}
                onClick={() => clickNode(nd.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    clickNode(nd.id);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`${en ? 'Element' : 'Elemento'} ${nd.id}`}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={px(r)}
                  fill={isRoot ? 'color-mix(in srgb, var(--viz-1) 30%, var(--viz-surface))' : 'var(--viz-surface)'}
                  stroke={picked ? C_PICK : hot ? C_PATH : isRoot ? C_ROOT : 'var(--ink-3)'}
                  strokeWidth={picked ? 3 : hot ? 2.4 : isRoot ? 2 : 1.4}
                />
                <text x={cx} y={px(cy + 3.6)} textAnchor="middle" style={{ ...txt, fontSize: r < 8 ? 8 : 10.5, fontWeight: 700, fill: 'var(--ink)' }}>
                  {nd.id}
                </text>
                {byRank && isRoot && cur.forest.r[nd.id] > 0 && (
                  <text x={px(cx + r + 3)} y={px(cy - r + 2)} style={{ ...txt, fontSize: 9, fill: C_ROOT, fontWeight: 700 }}>
                    r={cur.forest.r[nd.id]}
                  </text>
                )}
              </g>
            );
          })}

          {/* comparación de las cuatro combinaciones */}
          <text x={mX} y={yBars - 12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {W < 480 ? (en ? 'Same sequence: pointers (final height)' : 'Misma secuencia: punteros (altura final)') : (en ? 'Same sequence for each combination: pointers followed (final height)' : 'La misma secuencia con cada combinación: punteros seguidos (altura final)')}
          </text>
          {combos.map((c, i) => {
            const y = yBars + i * rowB;
            const active = c.rank === byRank && c.comp === comp;
            const wMax = W - mX - labW - 70;
            return (
              <g key={c.key}>
                <text x={mX} y={px(y + 13)} style={{ ...txt, fontSize: 10, fill: active ? 'var(--ink)' : 'var(--ink-3)', fontWeight: active ? 700 : 500 }}>
                  {c.label}
                </text>
                <rect x={px(mX + labW)} y={y + 2} width={px(wMax)} height={14} rx={3} fill="var(--surface-3)" opacity={0.55} />
                <rect x={px(mX + labW)} y={y + 2} width={px(Math.max(1.5, (c.res.steps / barMax) * wMax))} height={14} rx={3} fill={active ? C_ROOT : 'var(--ink-3)'} opacity={active ? 0.9 : 0.55} />
                <text x={px(mX + labW + wMax + 6)} y={px(y + 13)} style={{ ...txt, fontSize: 10, fontWeight: 600, fill: 'var(--ink-2)' }}>
                  {c.res.steps} ({c.res.height})
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}
