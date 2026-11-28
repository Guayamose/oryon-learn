import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { poisonedTree, trappedTree, hSearch, hGame, hTrue, layoutTree, type HConfig } from './lib';

/*
  Interactivo 2 de m10-l06: el efecto horizonte.
  Pregunta: ¿por qué una búsqueda a profundidad fija elige jugadas absurdas, y qué lo arregla?
  Dos árboles explícitos con material como evaluación (lib.ts, poisonedTree y trappedTree). El lector elige la
  profundidad y activa la quiescencia (capturas con stand-pat) y la extensión de jaques. Ve qué nodos visita la
  búsqueda principal, cuáles añade la quiescencia, qué cree el motor y la partida que resulta, paso a paso.
  - Captura envenenada: a profundidad 1 sin quiescencia el motor captura una torre defendida (cree +5, acaba en −4).
    La quiescencia ve el intercambio entero y cambia la evaluación y la jugada.
  - Pieza atrapada: sin extensiones el motor sacrifica peones con jaque para empujar la pérdida de la torre más allá
    del horizonte. La quiescencia sola no lo arregla (el stand-pat supone que la torre no cuelga); la extensión de
    jaques, sí.
  Datos: las búsquedas se ejecutan en vivo sobre los árboles de lib.ts.
*/

type Scen = 'A' | 'B';
const COL = { max: VIZ(1), min: VIZ(8), qs: VIZ(5), leaf: VIZ(3) };
const sgn = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

export default function HorizonEffect({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const moveLabel = (move: string) => en ? ({ 'tranq.': 'quiet', salva: 'save', jaque: 'check', espera: 'wait', '×peón': '×pawn', '×torre': '×rook' } as Record<string, string>)[move] ?? move : move;
  const [scen, setScen] = useState<Scen>('A');
  const [depth, setDepth] = useState(1);
  const [qs, setQs] = useState(false);
  const [ext, setExt] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);
  const narrow = useNarrow();

  const tree = useMemo(() => (scen === 'A' ? poisonedTree() : trappedTree(3)), [scen]);
  const cfg: HConfig = useMemo(() => ({ depth, qs, ext }), [depth, qs, ext]);
  const game = useMemo(() => hGame(tree, cfg), [tree, cfg]);
  const st = useStepper(game.length, { interval: 1100 });
  useEffect(() => {
    st.setPlaying(false);
    st.setStep(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);
  const step = Math.min(st.step, game.length - 1);

  // raíz de la búsqueda que se muestra: el último turno de MAX hasta este paso
  let sRoot = 0;
  for (let s = 0; s <= step; s++) if (tree.nodes[game[s].node].max && tree.nodes[game[s].node].kids.length) sRoot = game[s].node;
  const res = useMemo(() => hSearch(tree, sRoot, cfg), [tree, sRoot, cfg]);
  const truth = useMemo(() => hTrue(tree, sRoot), [tree, sRoot]);
  const rootTruth = useMemo(() => hTrue(tree, 0), [tree]);
  const final = tree.nodes[game[game.length - 1].node].m;
  const path = new Set(game.slice(0, step + 1).map((g) => g.node));
  const pathEdges = new Set(game.slice(1, step + 1).map((g) => g.node));
  const planned = new Set(game.slice(step + 1).map((g) => g.node));

  // geometría
  const lay = useMemo(() => layoutTree(tree), [tree]);
  const W = Math.max(280, width);
  const padX = narrow ? 26 : 40;
  const gap = narrow ? 44 : 50;
  const top = 26;
  const H = top + lay.depth * gap + 34;
  const X = (i: number) => r2(padX + ((lay.x[i] + 0.5) * (W - 2 * padX)) / lay.leaves);
  const Y = (i: number) => r2(top + tree.nodes[i].depth * gap);
  const s = narrow ? 9 : 11;

  const edges: ReactElement[] = [];
  const labels: ReactElement[] = [];
  const nodes: ReactElement[] = [];
  tree.nodes.forEach((n, i) => {
    const v = res.visits.get(i);
    const inSub = (() => {
      let j = i;
      while (j !== -1) {
        if (j === sRoot) return true;
        j = tree.nodes[j].parent;
      }
      return false;
    })();
    const op = v ? 1 : path.has(i) ? 0.85 : inSub ? 0.3 : 0.18;
    if (n.parent >= 0) {
      const p = n.parent;
      const onPath = pathEdges.has(i);
      const future = planned.has(i);
      const isQs = v?.kind === 'qs';
      const x1 = X(p);
      const y1 = Y(p) + s;
      const x2 = X(i);
      const y2 = Y(i) - s;
      edges.push(
        <line
          key={`e${i}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={onPath || future ? 'var(--accent)' : isQs ? COL.qs : 'var(--ink-2)'}
          strokeWidth={onPath ? 3.2 : future ? 2 : v ? 1.6 : 1}
          strokeDasharray={future ? '6 4' : isQs ? '4 3' : undefined}
          opacity={onPath ? 0.9 : future ? 0.7 : v ? 0.85 : 0.3}
        />,
      );
      const lx = r2(x1 + (x2 - x1) * 0.55);
      const ly = r2(y1 + (y2 - y1) * 0.55 + 3);
      labels.push(
        <text
          key={`l${i}`}
          x={lx}
          y={ly}
          textAnchor="middle"
          opacity={v || onPath ? 1 : 0.45}
          style={{ font: `600 ${narrow ? 8.5 : 10}px var(--font-sans)`, fill: n.check ? 'var(--viz-2)' : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
        >
          {moveLabel(n.move)}
        </text>,
      );
    }
    const x = X(i);
    const y = Y(i);
    const leaf = n.kids.length === 0;
    const color = v?.kind === 'qs' ? COL.qs : n.max ? COL.max : COL.min;
    const fill = v ? `color-mix(in srgb, ${color} ${v.how === 'horizon' || v.how === 'standpat' ? 22 : 45}%, var(--viz-surface))` : 'var(--viz-surface)';
    const ring = i === sRoot ? 'var(--accent)' : color;
    const shape = leaf ? (
      <rect x={r2(x - s * 1.25)} y={r2(y - s * 0.85)} width={r2(s * 2.5)} height={r2(s * 1.7)} rx={4} fill={fill} stroke={v ? color : 'var(--ink-3)'} strokeWidth={1.2} />
    ) : n.max ? (
      <polygon points={`${x},${r2(y - s)} ${r2(x - s * 1.2)},${r2(y + s * 0.8)} ${r2(x + s * 1.2)},${r2(y + s * 0.8)}`} fill={fill} stroke={ring} strokeWidth={i === sRoot ? 2.6 : 1.3} strokeLinejoin="round" />
    ) : (
      <polygon points={`${x},${r2(y + s)} ${r2(x - s * 1.2)},${r2(y - s * 0.8)} ${r2(x + s * 1.2)},${r2(y - s * 0.8)}`} fill={fill} stroke={ring} strokeWidth={1.3} strokeLinejoin="round" />
    );
    const shown = leaf ? n.m : v?.value;
    nodes.push(
      <g key={`n${i}`} opacity={op}>
        {shape}
        {(v?.how === 'horizon' || v?.how === 'standpat') && (
          <circle cx={x} cy={y} r={r2(s * 1.75)} fill="none" stroke={v.how === 'horizon' ? 'var(--ink-2)' : COL.qs} strokeWidth={1.1} strokeDasharray="2 2" />
        )}
        {shown !== undefined && (
          <text x={x} y={r2(leaf ? y + 3.5 : n.max ? y + 5 : y + 1)} textAnchor="middle" style={{ font: `650 ${narrow ? 8.5 : 9.5}px var(--font-sans)`, fill: 'var(--ink)' }}>
            {sgn(shown)}
          </text>
        )}
      </g>,
    );
  });

  const chosen = res.best !== null ? moveLabel(tree.nodes[res.best].move) : '';
  const gameText = game
    .slice(1)
    .map((g, k) => (k + 1 <= step ? `**${moveLabel(tree.nodes[g.node].move)}**` : moveLabel(tree.nodes[g.node].move)))
    .join(' → ');

  const note = (() => {
    if (scen === 'A') {
      if (!qs && depth === 1) return { tone: 'warn' as const, text: en ? `The horizon falls immediately after D×T: the evaluation counts the rook captured (+5) and misses P×D. The game ends at ${sgn(final)}.` : `El horizonte cae justo después de D×T: la evaluación cuenta la torre ganada (+5) y no ve P×D. La partida acaba en ${sgn(final)}.` };
      if (!qs && depth === 2) return { tone: 'warn' as const, text: en ? 'Now it sees P×D, but the horizon cuts C×P off mid-exchange: after D×C it thinks the knight is lost (−2) and misses A×D. It prefers the quiet move (0) to C×P, worth +1.' : 'Ahora ve P×D, pero el horizonte corta C×P a mitad de intercambio: tras D×C cree perder el caballo (−2) y no ve A×D. Prefiere la jugada tranquila (0) a C×P, que vale +1.' };
      if (qs) return { tone: 'good' as const, text: en ? 'Quiescence follows captures until a quiet position: exchanges are evaluated in full and the engine chooses C×P (+1), the true value.' : 'La quiescencia sigue las capturas hasta una posición tranquila: los intercambios se evalúan enteros y el motor elige C×P (+1), el valor real.' };
      return { tone: 'info' as const, text: en ? 'With enough depth to see complete exchanges, search without quiescence also succeeds: the problem is where the horizon cuts off.' : 'Con profundidad suficiente para ver los intercambios enteros, la búsqueda sin quiescencia también acierta: el problema es dónde corta el horizonte.' };
    }
    if (res.value === truth && final === rootTruth) return { tone: 'good' as const, text: en ? 'The check and its forced response do not consume depth: the search sees that each sacrifice costs a pawn and the rook is lost anyway. It saves what it can (−4).' : 'El jaque y su respuesta forzada no gastan profundidad: la búsqueda ve que cada sacrificio cuesta un peón y que la torre se pierde igual. Salva lo que puede (−4).' };
    if (qs && !ext) return { tone: 'warn' as const, text: en ? `Quiescence is not enough: at MAX nodes stand-pat assumes MAX can do nothing and keep the rook, which is actually hanging. Checks push the loss beyond the horizon: the game ends at ${sgn(final)} instead of ${sgn(rootTruth)}.` : `La quiescencia no basta: en los nodos de MAX el stand-pat supone que MAX puede «no hacer nada» y conservar la torre, que en realidad cuelga. Los jaques siguen empujando la pérdida más allá del horizonte: la partida acaba en ${sgn(final)} en lugar de ${sgn(rootTruth)}.` };
    if (ext && !qs) return { tone: 'warn' as const, text: en ? `The extension sees the sacrifices through, but wait is evaluated at the horizon with the rook still alive (0): without quiescence it misses ×rook. Combine both.` : `La extensión ve los sacrificios hasta el final, pero «espera» se evalúa en el horizonte con la torre aún viva (0): sin quiescencia no ve ×torre. Combina las dos.` };
    return { tone: 'warn' as const, text: en ? `Each check delays ×rook by two moves and pushes it beyond the horizon: the engine expects ${sgn(res.value)}, with the rook safe. The game ends at ${sgn(final)}; the best was ${sgn(rootTruth)}.` : `Cada jaque retrasa ×torre dos jugadas y la saca del horizonte: el motor cree que el resultado será ${sgn(res.value)}, con la torre a salvo. La partida acaba en ${sgn(final)}; lo mejor era ${sgn(rootTruth)}.` };
  })();

  const reset = () => {
    setScen('A');
    setDepth(1);
    setQs(false);
    setExt(false);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Change the depth and enable quiescence or check extensions; replay the game the engine plays." : "Cambia la profundidad y activa la quiescencia o la extensión de jaques; reproduce la partida que juega el motor."}
      controls={
        <>
          <Segmented<Scen>
            label={en ? "Position" : "Posición"}
            value={scen}
            onChange={setScen}
            options={[
              { value: 'A', label: en ? 'Poisoned capture' : 'Captura envenenada' },
              { value: 'B', label: en ? 'Trapped rook' : 'Torre atrapada' },
            ]}
          />
          <Slider label={en ? "Search depth" : "Profundidad de la búsqueda"} value={depth} min={1} max={4} step={1} onChange={(v) => setDepth(Math.round(v))} format={(v) => `${Math.round(v)}`} />
          <Toggle label={en ? "Quiescence (captures with stand-pat)" : "Quiescencia (capturas con stand-pat)"} checked={qs} onChange={setQs} color={COL.qs} />
          <Toggle label={en ? "Check extension" : "Extensión de jaques"} checked={ext} onChange={setExt} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Chosen move at the marked node" : "Jugada elegida en el nodo marcado"} value={chosen} emphasis />
          <Readout label={en ? "Engine estimate · true value" : "Lo que cree el motor · valor real"} value={`${sgn(res.value)} · ${sgn(truth)}`} />
          <Readout label={en ? "Nodes: main search · quiescence" : "Nodos: búsqueda principal · quiescencia"} value={`${res.mainNodes} · ${res.qsNodes}`} />
          <Readout label={en ? "Game result · best possible" : "Final de la partida · lo mejor posible"} value={`${sgn(final)} · ${sgn(rootTruth)}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? "Game tree showing nodes visited by the main search and quiescence" : "Árbol de juego con los nodos que visitan la búsqueda principal y la quiescencia"}>
          {edges}
          {nodes}
          {labels}
        </svg>
        <div style={{ font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0 0.3rem' }}>
          <RichText text={`${en ? "Game" : "Partida"}: ${gameText}`} />
        </div>
        <Player locale={locale} stepper={st} label={(k) => (k === 0 ? (en ? 'starting position' : 'posición inicial') : `${en ? 'move' : 'jugada'} ${k} / ${game.length - 1}`)} />
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: en ? 'MAX (▲) and MIN (▼) in the main search' : 'MAX (▲) y MIN (▼) en la búsqueda principal', color: COL.max, kind: 'area' },
              { label: en ? 'nodes added by quiescence' : 'nodos que añade la quiescencia', color: COL.qs, kind: 'dash' },
              { label: en ? 'dotted circle: evaluated at the horizon or with stand-pat' : 'círculo punteado: evaluado en el horizonte o con stand-pat', color: 'var(--ink-2)', kind: 'dash' },
              { label: en ? 'game played so far (dashed: remaining moves); outline: search root' : 'partida jugada hasta ahora (discontinua: lo que queda); contorno: raíz de la búsqueda', color: 'var(--accent)', kind: 'line' },
              { label: en ? 'move with check' : 'jugada con jaque', color: 'var(--viz-2)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
