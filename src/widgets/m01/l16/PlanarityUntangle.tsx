import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Plot, Draggable, Segment, PointMark, Select, Toggle, Button, Readout, Callout, RichText, Legend, rng, clamp, type Vec2 } from '@/widgets/kit';
import { crossings, intersection, countFaces, girth, type Edge } from './lib';

/*
  Interactivo 3 de m01-l16: desenredar o demostrar que es imposible.
  Pregunta: ¿cuándo se puede dibujar un grafo sin cruces, y cómo se demuestra que no se puede sin probar todos los dibujos?
  El lector arrastra vértices para eliminar cruces. En los grafos planares lo consigue y aparece V − E + F = 2 con las
  caras contadas en el propio dibujo. En K5, K3,3 y Petersen el panel compara E con la cota E ≤ g(V − 2)/(g − 2),
  donde g es la cintura (3V − 6 con triángulos, 2V − 4 sin ellos): si E la supera, ningún dibujo puede quedar limpio.
  K3,3 con una arista más cumple la cota y aun así no es planar: la cota es necesaria, no suficiente.
*/

type Key = 'rejilla' | 'cubo' | 'octaedro' | 'k5e' | 'k5' | 'k33' | 'petersen' | 'k33e';

interface Spec {
  label: string;
  n: number;
  edges: Edge[];
  /** dibujo con el mínimo de cruces conocido (0 si es planar) */
  best: Vec2[];
  minCross: number | null;
  planar: boolean;
  /** subgrafo de Kuratowski: aristas y vértices de ramificación por bando (K5: un solo bando) */
  kur?: { edges: Edge[]; sides: number[][] };
}

const pairs = (n: number) => Array.from({ length: n }, (_, a) => Array.from({ length: n - a - 1 }, (_, i) => [a, a + i + 1] as Edge)).flat();
const K33: Edge[] = [0, 1, 2].flatMap((a) => [3, 4, 5].map((b) => [a, b] as Edge));

const grid: Edge[] = [];
for (let r = 0; r < 3; r++)
  for (let c = 0; c < 3; c++) {
    const v = r * 3 + c;
    if (c < 2) grid.push([v, v + 1]);
    if (r < 2) grid.push([v, v + 3]);
    if (r < 2 && c < 2) grid.push([v, v + 4]);
  }

const petersenEdges: Edge[] = [];
for (let i = 0; i < 5; i++) petersenEdges.push([i, (i + 1) % 5], [i, i + 5], [5 + i, 5 + ((i + 2) % 5)]);

const SPECS: Record<Key, Spec> = {
  rejilla: {
    label: 'Rejilla triangulada (planar)',
    n: 9,
    edges: grid,
    best: Array.from({ length: 9 }, (_, v) => [((v % 3) - 1) * 0.8, (1 - Math.floor(v / 3)) * 0.8] as Vec2),
    minCross: 0,
    planar: true,
  },
  cubo: {
    label: 'Cubo (planar)',
    n: 8,
    edges: [...[0, 1, 2, 3].map((i) => [i, (i + 1) % 4] as Edge), ...[0, 1, 2, 3].map((i) => [4 + i, 4 + ((i + 1) % 4)] as Edge), ...[0, 1, 2, 3].map((i) => [i, i + 4] as Edge)],
    best: [
      [-0.85, 0.85],
      [0.85, 0.85],
      [0.85, -0.85],
      [-0.85, -0.85],
      [-0.38, 0.38],
      [0.38, 0.38],
      [0.38, -0.38],
      [-0.38, -0.38],
    ],
    minCross: 0,
    planar: true,
  },
  octaedro: {
    label: 'Octaedro (planar)',
    n: 6,
    edges: pairs(6).filter(([a, b]) => b - a !== 3),
    best: [
      [0, 0.95],
      [-0.82, -0.47],
      [0.82, -0.48],
      [0, -0.36],
      [0.31, 0.18],
      [-0.31, 0.18],
    ],
    minCross: 0,
    planar: true,
  },
  k5e: {
    label: 'K5 menos una arista (planar)',
    n: 5,
    edges: pairs(5).filter(([a, b]) => !(a === 3 && b === 4)),
    best: [
      [-0.9, -0.75],
      [0.9, -0.75],
      [0, 0.05],
      [0, 0.95],
      [0, -0.45],
    ],
    minCross: 0,
    planar: true,
  },
  k5: {
    label: 'K5',
    n: 5,
    edges: pairs(5),
    best: [
      [0.9, 0.9],
      [0.1, -0.9],
      [0.2, 0.6],
      [-0.1, 0.1],
      [-0.9, 0.9],
    ],
    minCross: 1,
    planar: false,
    kur: { edges: pairs(5), sides: [[0, 1, 2, 3, 4]] },
  },
  k33: {
    label: 'K3,3',
    n: 6,
    edges: K33,
    best: [
      [-0.1, -0.2],
      [0.9, -0.4],
      [-0.9, 0.9],
      [-0.9, -0.6],
      [0.9, 0.9],
      [0, 0.6],
    ],
    minCross: 1,
    planar: false,
    kur: { edges: K33, sides: [[0, 1, 2], [3, 4, 5]] },
  },
  petersen: {
    label: 'Petersen',
    n: 10,
    edges: petersenEdges,
    best: [
      [0.3, 0.6],
      [-0.6, 0.2],
      [-0.4, -0.4],
      [0, 0.1],
      [0.6, -0.1],
      [0.9, 0.9],
      [-0.9, -0.9],
      [0.9, -0.8],
      [-0.9, 0.9],
      [0.2, -0.9],
    ],
    minCross: 2,
    planar: false,
    // subdivisión de K3,3 (calculada con networkx.check_planarity): bandos {2, 8, 9} y {3, 6, 7}; 1, 4 y 5 subdividen
    kur: {
      edges: [
        [1, 2],
        [1, 6],
        [2, 3],
        [2, 7],
        [3, 4],
        [3, 8],
        [4, 9],
        [6, 8],
        [6, 9],
        [5, 7],
        [7, 9],
        [5, 8],
      ],
      sides: [
        [2, 8, 9],
        [3, 6, 7],
      ],
    },
  },
  k33e: {
    label: 'K3,3 más una arista',
    n: 6,
    edges: [...K33, [0, 1]],
    best: [
      [-0.1, -0.2],
      [0.9, -0.4],
      [-0.9, 0.9],
      [-0.9, -0.6],
      [0.9, 0.9],
      [0, 0.6],
    ],
    minCross: 1,
    planar: false,
    kur: { edges: K33, sides: [[0, 1, 2], [3, 4, 5]] },
  },
};

function scrambled(spec: Spec, seed: number): Vec2[] {
  const r = rng(seed * 7717 + spec.n * 13);
  const perm = [...Array(spec.n).keys()];
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const pos: Vec2[] = new Array(spec.n);
  perm.forEach((v, i) => {
    const a = Math.PI / 2 + (2 * Math.PI * i) / spec.n + 0.15;
    const rad = 0.86 - 0.05 * (i % 2);
    pos[v] = [Math.round(rad * Math.cos(a) * 100) / 100, Math.round(rad * Math.sin(a) * 100) / 100];
  });
  return pos;
}

const BAD = 'var(--viz-8)';
const KUR = 'var(--viz-7)';
const SIDE = ['var(--viz-2)', 'var(--viz-3)'];

export default function PlanarityUntangle({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const graphName = (s: string) => en ? s.replace('Rejilla triangulada', 'Triangulated grid').replace('Cubo', 'Cube').replace('Octaedro', 'Octahedron').replace('menos una arista', 'minus one edge').replace('más una arista', 'plus one edge') : s;
  const [key, setKey] = useState<Key>('rejilla');
  const [seed, setSeed] = useState(1);
  const spec = SPECS[key];
  const [pos, setPos] = useState<Vec2[]>(() => scrambled(SPECS.rejilla, 1));
  const [showKur, setShowKur] = useState(false);

  const P = pos.length === spec.n ? pos : scrambled(spec, seed);
  const { pairs: cr, bad } = useMemo(() => crossings(P, spec.edges), [P, spec]);
  const nCross = cr.length;
  const V = spec.n;
  const E = spec.edges.length;
  const g = useMemo(() => girth(V, spec.edges), [V, spec]);
  const bound = g === Infinity ? Infinity : (g * (V - 2)) / (g - 2);
  const boundInt = Math.floor(bound + 1e-9);
  const exceeds = E > bound + 1e-9;
  const F = nCross === 0 ? countFaces(P, spec.edges) : null;
  const kurOn = showKur && !!spec.kur;
  const kurEdges = new Set((spec.kur?.edges ?? []).map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
  const sideOf = (v: number) => (spec.kur ? spec.kur.sides.findIndex((s) => s.includes(v)) : -1);

  const choose = (k: Key) => {
    setKey(k);
    setPos(scrambled(SPECS[k], seed));
    setShowKur(false);
  };
  const boundTex = g === 3 ? '3V - 6' : g === 4 ? '2V - 4' : `\\tfrac{${g}}{${g - 2}}(V - 2)`;

  return (
    <Widget
      locale={locale}
      hint={en ? 'Drag the vertices until no edges cross. Red edges cross at least one other edge.' : 'Arrastra los vértices hasta que ninguna arista se corte. Las aristas rojas se cruzan con alguna otra.'}
      onReset={() => {
        setKey('rejilla');
        setSeed(1);
        setPos(scrambled(SPECS.rejilla, 1));
        setShowKur(false);
      }}
      controls={
        <>
          <Select label={en ? 'Graph' : 'Grafo'} value={key} onChange={choose} options={(Object.keys(SPECS) as Key[]).map((k) => ({ value: k, label: graphName(SPECS[k].label) }))} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                setSeed(seed + 1);
                setPos(scrambled(spec, seed + 1));
              }}
            >
              {en ? 'Tangle' : 'Enredar'}
            </Button>
            <Button onClick={() => setPos(spec.best.map((p) => [...p] as Vec2))}>{spec.planar ? (en ? 'Show a planar drawing' : 'Ver un dibujo plano') : en ? 'Show minimum crossings' : 'Ver el mínimo de cruces'}</Button>
          </div>
          {spec.kur && <Toggle label={key === 'k5' ? (en ? 'Highlight $K_5$' : 'Resaltar el $K_5$') : en ? 'Highlight a $K_{3,3}$ (Kuratowski)' : 'Resaltar un $K_{3,3}$ (Kuratowski)'} checked={showKur} onChange={setShowKur} color={KUR} />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Crossings in this drawing' : 'Cruces en este dibujo'} value={String(nCross)} emphasis color={nCross ? BAD : 'var(--viz-6)'} />
          <Readout label="$V$, $E$" value={`${V}, ${E}`} />
          <Readout label={en ? 'Girth $g$ (shortest cycle)' : 'Cintura $g$ (ciclo más corto)'} value={g === Infinity ? '∞' : String(g)} />
          <Readout label={`${en ? 'Bound' : 'Cota'} $E \\le ${boundTex}$`} value={exceeds ? `${E} > ${boundInt}` : `${E} ≤ ${boundInt}`} color={exceeds ? BAD : undefined} />
          {F !== null && <Readout label={en ? 'Faces $F$ of the drawing' : 'Caras $F$ del dibujo'} value={String(F)} color="var(--viz-6)" />}
          {F !== null && <Readout label="$V - E + F$" value={String(V - E + F)} color="var(--viz-6)" />}
          {exceeds ? (
            <Callout tone="warn">
              <RichText
                text={en ? `$E = ${E} > ${boundInt}$: no drawing can be crossing-free, however you move the vertices. ${spec.minCross ? `The minimum is ${spec.minCross} crossing${spec.minCross === 1 ? '' : 's'}.` : ''}` : `$E = ${E} > ${boundInt}$: ningún dibujo puede quedar sin cruces, por mucho que muevas los vértices. ${spec.minCross ? `Lo mejor posible son ${spec.minCross} cruce${spec.minCross === 1 ? '' : 's'}.` : ''}`}
              />
            </Callout>
          ) : nCross === 0 ? (
            <Callout tone="good">
              <RichText text={en ? `No crossings: this is a planar drawing and Euler’s formula holds, $${V} - ${E} + ${F} = 2$.` : `Sin cruces: es un dibujo plano y la fórmula de Euler se cumple, $${V} - ${E} + ${F} = 2$.`} />
            </Callout>
          ) : spec.planar ? (
            <Callout tone="info">
              <RichText text={en ? 'The bound does not rule it out. Keep untangling: this graph does admit a planar drawing.' : 'La cota no lo descarta. Sigue desenredando: este grafo sí admite un dibujo plano.'} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? 'The bound holds yet there is no planar drawing: it contains a $K_{3,3}$. The bound is necessary, not sufficient; enable highlighting.' : 'La cota se cumple y aun así no hay dibujo plano: contiene un $K_{3,3}$. La cota es necesaria, no suficiente; activa el resaltado.'} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-1.1, 1.1]} y={[-1.1, 1.1]} height={460} grid={false} axes={false} ticks={false} ariaLabel={`${en ? 'Drawing of graph' : 'Dibujo del grafo'} ${graphName(spec.label)}`}>
        {spec.edges.map(([a, b], e) => {
          const isK = kurEdges.has(`${Math.min(a, b)}-${Math.max(a, b)}`);
          const crossing = bad.has(e);
          return (
            <Segment
              key={e}
              from={P[a]}
              to={P[b]}
              color={kurOn ? (isK ? KUR : 'var(--ink-3)') : crossing ? BAD : 'var(--ink-2)'}
              width={kurOn ? (isK ? 3.2 : 1.4) : crossing ? 2.6 : 2}
              dashed={kurOn && !isK}
              opacity={kurOn && !isK ? 0.6 : 1}
            />
          );
        })}
        {cr
          .filter(([, j]) => j >= 0)
          .map(([i, j]) => {
            const [a, b] = spec.edges[i];
            const [c, d] = spec.edges[j];
            return <PointMark key={`${i}-${j}`} at={intersection(P[a], P[b], P[c], P[d])} r={4} color={BAD} hollow />;
          })}
        {P.map((p, v) => {
          const side = kurOn ? sideOf(v) : -1;
          const subdiv = kurOn && side < 0 && spec.kur!.edges.some(([a, b]) => a === v || b === v);
          return (
            <Draggable
              key={v}
              value={p}
              onChange={(q) => setPos((old) => old.map((o, i) => (i === v ? ([clamp(q[0], -1.05, 1.05), clamp(q[1], -1.05, 1.05)] as Vec2) : o)))}
              color={side >= 0 ? (key === 'k5' ? KUR : SIDE[side]) : subdiv ? 'var(--ink-3)' : 'var(--ink)'}
              r={side >= 0 ? 9 : subdiv ? 6 : 8}
              name={`${en ? 'vertex' : 'vértice'} ${v + 1}`}
            />
          );
        })}
      </Plot>
      <Legend
        items={[
          { label: en ? 'uncrossed edge' : 'arista sin cruces', color: 'var(--ink-2)', kind: 'line' },
          { label: en ? 'crossed edge' : 'arista que se cruza', color: BAD, kind: 'line' },
          ...(kurOn ? [{ label: key === 'k5' ? '$K_5$' : en ? 'subdivision of $K_{3,3}$ (orange and teal sides)' : 'subdivisión de $K_{3,3}$ (bandos naranja y aguamarina)', color: KUR, kind: 'line' as const }] : []),
          ...(kurOn && key === 'petersen' ? [{ label: en ? 'vertex subdividing an edge' : 'vértice que subdivide una arista', color: 'var(--ink-3)', kind: 'dot' as const }] : []),
        ]}
      />
    </Widget>
  );
}
