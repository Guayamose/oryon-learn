import { useMemo, useState } from 'react';
import { Widget, Select, Toggle, Button, Readout, Callout, RichText, Legend, Player, useWidth, r2, rng } from '@/widgets/kit';
import { matchingFrames, type Bip, type MatchFrame } from './lib';
import { useStepperAt } from './hooks';

/*
  Interactivo 1 de m01-l16: emparejamiento o conjunto violador.
  Pregunta: ¿cómo se convence a alguien de que NO existe una asignación que dé puesto a todos los candidatos?
  El lector edita un grafo bipartito (pulsa un candidato y luego un puesto para poner o quitar la arista) y reproduce
  el algoritmo de caminos aumentantes: cada candidato libre lanza una búsqueda alternante; si llega a un puesto libre,
  el camino se invierte y |M| crece; si no, los alcanzados forman un conjunto S con |N(S)| = |S| − 1. Al final se ve
  el certificado en los dos sentidos: el emparejamiento, el conjunto violador de Hall y el cubrimiento de König.
*/

const MATCH = 'var(--viz-1)';
const PATH = 'var(--viz-5)';
const TREE = 'var(--viz-7)';
const SCOL = 'var(--viz-8)';
const NCOL = 'var(--viz-2)';
const COVER = 'var(--viz-6)';

const XL = (x: number) => String.fromCharCode(65 + x);
const YL = (y: number) => String(y + 1);

type PresetKey = 'cadena' | 'cuello' | 'pocos' | 'aleatorio' | 'blanco';

const fromLists = (nx: number, ny: number, lists: number[][]): Bip => ({ nx, ny, adj: lists.map((l) => [...l].sort((a, b) => a - b)) });

const PRESETS: Record<Exclude<PresetKey, 'aleatorio'>, { label: string; g: Bip }> = {
  // F solo conoce el puesto 1: obliga a recolocar a todos por un camino de 11 aristas
  cadena: { label: 'Todos se recolocan', g: fromLists(6, 6, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0]]) },
  // A, C y E solo conocen los puestos 2 y 5
  cuello: { label: 'Cuello de botella', g: fromLists(6, 6, [[1, 4], [0, 1, 2], [1, 4], [2, 3, 5], [1, 4], [0, 3, 5]]) },
  pocos: { label: 'Seis para cinco puestos', g: fromLists(6, 5, [[0, 2], [0, 1], [1, 3], [2, 4], [3, 4], [1, 2]]) },
  blanco: { label: 'En blanco', g: fromLists(5, 5, [[], [], [], [], []]) },
};

function randomBip(seed: number): Bip {
  const r = rng(seed * 104729 + 7);
  const lists = Array.from({ length: 6 }, () => {
    const k = r.int(1, 3);
    const s = new Set<number>();
    while (s.size < k) s.add(r.int(0, 5));
    return [...s];
  });
  return fromLists(6, 6, lists);
}

const setText = (a: number[], f: (i: number) => string) => (a.length ? `\\{${a.map(f).join(', ')}\\}` : '\\varnothing');

function describe(fr: MatchFrame, g: Bip, size: number): string {
  const pathStr = fr.path.map((v, i) => (i % 2 === 0 ? XL(v) : YL(v))).join(' - ');
  switch (fr.phase) {
    case 'inicio':
      return 'Emparejamiento vacío. Cada candidato libre, por orden, busca un camino alternante (fuera de $M$, dentro de $M$, fuera...) que acabe en un puesto libre.';
    case 'camino':
      return fr.path.length === 2
        ? `${XL(fr.root)} tiene un puesto libre al lado: el camino aumentante ${pathStr} tiene una sola arista.`
        : `Desde ${XL(fr.root)}, la búsqueda (violeta) encuentra el camino aumentante ${pathStr}: alterna aristas fuera y dentro de $M$ y sus dos extremos están libres.`;
    case 'aumento':
      return `Se invierte el camino: las aristas que estaban fuera de $M$ entran y las que estaban dentro salen. Nadie pierde su puesto y $|M| = ${size}$.`;
    case 'bloqueo':
      return `Desde ${XL(fr.root)} no hay camino aumentante. Los candidatos alcanzados, $S = ${setText(fr.S, XL)}$, solo conocen los puestos $N(S) = ${setText(fr.NS, YL)}$, todos ocupados por $S$: $|N(S)| = ${fr.NS.length} < ${fr.S.length} = |S|$.`;
    case 'final':
      return size === g.nx
        ? `Emparejamiento máximo con $|M| = ${size} = |X|$: todos los candidatos tienen puesto. El certificado del sí es el propio $M$.`
        : `Máximo: $|M| = ${size} < ${g.nx} = |X|$. Certificado del no: $S = ${setText(fr.S, XL)}$ tiene ${fr.S.length} candidatos y solo ${fr.NS.length} puesto${fr.NS.length === 1 ? '' : 's'} en $N(S)$. Su déficit, ${fr.S.length - fr.NS.length}, es justo lo que le falta a $M$.`;
  }
  return '';
}

export default function HallViolator() {
  const [preset, setPreset] = useState<PresetKey | 'custom'>('cadena');
  const [g, setG] = useState<Bip>(PRESETS.cadena.g);
  const [seed, setSeed] = useState(3);
  const [sel, setSel] = useState<number | null>(null);
  const [showCover, setShowCover] = useState(false);
  const frames = useMemo(() => matchingFrames(g), [g]);
  const initialStep = (fr: MatchFrame[]) => {
    // en el ejemplo inicial, se abre en el camino largo: la idea del algoritmo en una imagen
    const k = fr.map((f) => f.phase).lastIndexOf('camino');
    return k >= 0 ? k : fr.length - 1;
  };
  const stepper = useStepperAt(frames.length, initialStep(frames), 1400);
  const step = Math.min(stepper.step, frames.length - 1);
  const fr = frames[step];
  const final = fr.phase === 'final';
  const size = fr.matchX.filter((y) => y >= 0).length;
  const [ref, width] = useWidth<HTMLDivElement>(460, 260);

  const load = (ng: Bip, toEnd = true) => {
    setG(ng);
    setSel(null);
    const nf = matchingFrames(ng);
    stepper.setPlaying(false);
    stepper.setStep(toEnd ? nf.length - 1 : initialStep(nf));
  };

  const toggleEdge = (x: number, y: number) => {
    const adj = g.adj.map((l) => [...l]);
    adj[x] = adj[x].includes(y) ? adj[x].filter((v) => v !== y) : [...adj[x], y].sort((a, b) => a - b);
    setPreset('custom');
    load({ ...g, adj });
    setSel(x);
  };

  // geometría
  const W = Math.min(width, 480);
  const rows = Math.max(g.nx, g.ny);
  const rowH = W < 360 ? 42 : 46;
  const top = 40;
  const H = top + rows * rowH + 4;
  const xX = r2(W * 0.2);
  const xY = r2(W * 0.8);
  const yAt = (i: number, n: number) => r2(top + rowH / 2 + i * rowH + ((rows - n) * rowH) / 2);
  const PX = (x: number): [number, number] => [xX, yAt(x, g.nx)];
  const PY = (y: number): [number, number] => [xY, yAt(y, g.ny)];

  const inM = (x: number, y: number) => fr.matchX[x] === y;
  const pathEdges = new Set<string>();
  for (let i = 0; i + 1 < fr.path.length; i++) {
    const [x, y] = i % 2 === 0 ? [fr.path[i], fr.path[i + 1]] : [fr.path[i + 1], fr.path[i]];
    pathEdges.add(`${x}-${y}`);
  }
  const treeEdges = new Set(fr.tree.map(([x, y]) => `${x}-${y}`));
  const reachX = new Set(fr.reachX);
  const reachY = new Set(fr.reachY);
  const Sset = new Set(fr.S);
  const NSset = new Set(fr.NS);
  const showS = fr.phase === 'bloqueo' || (final && fr.S.length > 0);
  const cover = final && showCover;
  const coverX = new Set(fr.coverX);
  const coverY = new Set(fr.coverY);

  const edges = g.adj.flatMap((l, x) => l.map((y) => [x, y] as [number, number]));

  return (
    <Widget
      hint="Pulsa un candidato y después un puesto para poner o quitar esa arista. Reproduce la búsqueda paso a paso."
      onReset={() => {
        setPreset('cadena');
        setShowCover(false);
        load(PRESETS.cadena.g, false);
      }}
      controls={
        <>
          <Select
            label="Ejemplo"
            value={preset}
            onChange={(p) => {
              if (p === 'custom') return;
              setPreset(p);
              if (p === 'aleatorio') load(randomBip(seed));
              else load(PRESETS[p].g, p === 'cadena' ? false : true);
            }}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as const, label: 'Personalizado' }] : []),
              ...(Object.keys(PRESETS) as Exclude<PresetKey, 'aleatorio'>[]).map((k) => ({ value: k as PresetKey | 'custom', label: PRESETS[k].label })),
              { value: 'aleatorio', label: 'Aleatorio' },
            ]}
          />
          {preset === 'aleatorio' && (
            <Button
              onClick={() => {
                setSeed(seed + 1);
                load(randomBip(seed + 1));
              }}
            >
              Otro grafo aleatorio
            </Button>
          )}
          <Toggle label="Cubrimiento de König (al final)" checked={showCover} onChange={setShowCover} color={COVER} />
        </>
      }
      readouts={
        <>
          <Readout label="$|M|$, tamaño del emparejamiento" value={`${size} de ${g.nx}`} emphasis color={MATCH} />
          {showS && <Readout label="$|S|$ frente a $|N(S)|$" value={`${fr.S.length} > ${fr.NS.length}`} color={SCOL} />}
          {final && <Readout label="Cubrimiento de König, $|C|$" value={String(fr.coverX.length + fr.coverY.length)} color={COVER} />}
          {final && size === g.nx && (
            <Callout tone="good">
              <RichText text="$M$ satura $X$: la condición de Hall se cumple y el emparejamiento lo demuestra." />
            </Callout>
          )}
          {final && size < g.nx && (
            <Callout tone="warn">
              <RichText text={`Ningún emparejamiento satura $X$: lo impide $S$, que cualquiera puede comprobar mirando solo sus aristas.`} />
            </Callout>
          )}
          {final && cover && (
            <Callout tone="info">
              <RichText text={`Las ${fr.coverX.length + fr.coverY.length} marcas verdes tocan todas las aristas, y cada arista de $M$ necesita una marca propia: no cabe un emparejamiento mayor que ${size}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafo bipartito de candidatos y puestos" style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation' }}>
          <text x={xX} y={16} textAnchor="middle" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink-2)' }}>
            Candidatos X
          </text>
          <text x={xY} y={16} textAnchor="middle" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink-2)' }}>
            Puestos Y
          </text>
          {/* aristas: base, árbol de búsqueda, conjunto violador, emparejamiento y camino */}
          {edges.map(([x, y]) => {
            const [x1, y1] = PX(x);
            const [x2, y2] = PY(y);
            const key = `${x}-${y}`;
            const m = inM(x, y);
            const onPath = pathEdges.has(key);
            const inTree = treeEdges.has(key) && !onPath && !m;
            const fromS = showS && Sset.has(x);
            const dim = (fr.phase === 'camino' || fr.phase === 'bloqueo') && !onPath && !m && !inTree && !reachX.has(x);
            return (
              <g key={key}>
                {onPath && <line x1={x1 + 15} y1={y1} x2={x2 - 15} y2={y2} stroke={PATH} strokeWidth={11} strokeOpacity={0.28} strokeLinecap="round" />}
                <line
                  x1={x1 + 15}
                  y1={y1}
                  x2={x2 - 15}
                  y2={y2}
                  stroke={m ? MATCH : onPath ? PATH : inTree ? TREE : fromS ? SCOL : 'var(--ink-3)'}
                  strokeWidth={m ? 4.5 : onPath ? 3.5 : inTree ? 2.4 : fromS ? 2 : 1.4}
                  strokeDasharray={inTree ? '6 4' : undefined}
                  strokeOpacity={dim ? 0.3 : m || onPath || inTree ? 1 : fromS ? 0.8 : 0.6}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {/* candidatos */}
          {Array.from({ length: g.nx }, (_, x) => {
            const [cx, cy] = PX(x);
            const isS = showS && Sset.has(x);
            const isRoot = (fr.phase === 'camino' || fr.phase === 'bloqueo') && fr.root === x;
            const isSel = sel === x;
            const reached = reachX.has(x) && !final;
            return (
              <g key={`x${x}`} onClick={() => setSel(sel === x ? null : x)} style={{ cursor: 'pointer' }} role="button" aria-label={`candidato ${XL(x)}`}>
                <circle cx={cx} cy={cy} r={20} fill="transparent" />
                {cover && coverX.has(x) && <circle cx={cx} cy={cy} r={20} fill="none" stroke={COVER} strokeWidth={4} />}
                {isSel && <circle cx={cx} cy={cy} r={20} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="4 3" />}
                <circle
                  cx={cx}
                  cy={cy}
                  r={14.5}
                  fill={isS ? `color-mix(in srgb, ${SCOL} 22%, var(--viz-surface))` : 'var(--viz-surface)'}
                  stroke={isRoot ? PATH : isS ? SCOL : reached ? TREE : fr.matchX[x] >= 0 ? MATCH : 'var(--ink-2)'}
                  strokeWidth={isRoot || isS || reached || fr.matchX[x] >= 0 ? 2.6 : 1.5}
                />
                <text x={cx} y={r2(cy + 4.5)} textAnchor="middle" style={{ font: '700 13px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {XL(x)}
                </text>
              </g>
            );
          })}
          {/* puestos */}
          {Array.from({ length: g.ny }, (_, y) => {
            const [cx, cy] = PY(y);
            const isN = showS && NSset.has(y);
            const matched = fr.matchX.includes(y);
            const reached = reachY.has(y) && !final;
            const endOfPath = fr.phase === 'camino' && fr.path[fr.path.length - 1] === y;
            return (
              <g
                key={`y${y}`}
                onClick={() => {
                  if (sel !== null) toggleEdge(sel, y);
                }}
                style={{ cursor: sel !== null ? 'pointer' : 'default' }}
                role="button"
                aria-label={`puesto ${YL(y)}`}
              >
                <rect x={cx - 20} y={cy - 20} width={40} height={40} fill="transparent" />
                {cover && coverY.has(y) && <rect x={cx - 19} y={cy - 19} width={38} height={38} rx={9} fill="none" stroke={COVER} strokeWidth={4} />}
                <rect
                  x={cx - 14}
                  y={cy - 14}
                  width={28}
                  height={28}
                  rx={6}
                  fill={isN ? `color-mix(in srgb, ${NCOL} 24%, var(--viz-surface))` : 'var(--viz-surface)'}
                  stroke={endOfPath ? PATH : isN ? NCOL : reached ? TREE : matched ? MATCH : 'var(--ink-2)'}
                  strokeWidth={endOfPath || isN || reached || matched ? 2.6 : 1.5}
                />
                <text x={cx} y={r2(cy + 4.5)} textAnchor="middle" style={{ font: '700 13px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {YL(y)}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ width: '100%', minWidth: 0, minHeight: '4.6em', padding: '0.35rem 0.25rem 0.2rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', lineHeight: 1.45 }}>
          <RichText text={sel !== null && fr.phase === 'final' && !g.adj[sel].length ? `${XL(sel)} no tiene aristas: pulsa un puesto para añadir una.` : describe(fr, g, size)} />
        </div>
        <div style={{ width: '100%', minWidth: 0 }}>
          <Player stepper={stepper} label={(s) => `${s + 1} / ${frames.length}`} />
        </div>
      </div>
      <Legend
        items={[
          { label: 'emparejamiento $M$', color: MATCH, kind: 'line' },
          { label: 'camino aumentante', color: PATH, kind: 'line' },
          { label: 'búsqueda alternante', color: TREE, kind: 'dash' },
          { label: '$S$ y sus aristas', color: SCOL, kind: 'dot' },
          { label: '$N(S)$', color: NCOL, kind: 'dot' },
          ...(showCover ? [{ label: 'cubrimiento de König', color: COVER, kind: 'dot' as const }] : []),
        ]}
      />
    </Widget>
  );
}
