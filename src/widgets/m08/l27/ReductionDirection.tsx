import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Readout, Legend, Callout, RichText, useWidth, VIZ } from '@/widgets/kit';
import { px, MAP_NODES, MAP_EDGES, propagate, type NodeId, type Mark } from './lib';

/*
  Interactivo 3 de m08-l27: la dirección de las reducciones.
  Pregunta: si sé algo de un problema (tiene un algoritmo polinómico, o es NP-difícil), ¿qué se sigue de los demás?
  Cada flecha A → B es una reducción A ≤ B (resolver B resuelve A). La facilidad viaja contra las flechas, la dificultad
  viaja con ellas. El usuario marca problemas y el mapa propaga las consecuencias; el modo «al revés» muestra el error típico
  y señala qué conclusiones contradicen hechos conocidos (por ejemplo, que 2-SAT está en P).
*/

type Pos = Record<NodeId, [number, number]>;
const WIDE: { w: number; h: number; box: [number, number]; pos: Pos } = {
  w: 620,
  h: 392,
  box: [100, 36],
  pos: {
    MATCH: [60, 40],
    FLOW: [186, 40],
    TWOSAT: [60, 150],
    SAT: [186, 232],
    THREESAT: [310, 232],
    NP: [60, 330],
    IS: [434, 66],
    CLIQUE: [562, 34],
    VC: [562, 112],
    COL: [434, 160],
    HC: [434, 252],
    TSP: [562, 252],
    SSUM: [434, 346],
    PART: [562, 346],
  },
};
const NARROW: { w: number; h: number; box: [number, number]; pos: Pos } = {
  w: 340,
  h: 424,
  box: [100, 34],
  pos: {
    MATCH: [58, 28],
    FLOW: [282, 28],
    TWOSAT: [58, 96],
    NP: [282, 96],
    SAT: [170, 160],
    THREESAT: [170, 226],
    PART: [282, 160],
    SSUM: [282, 226],
    IS: [58, 302],
    COL: [170, 302],
    HC: [282, 302],
    CLIQUE: [58, 372],
    VC: [170, 372],
    TSP: [282, 372],
  },
};

const SCENARIOS: Record<string, { label: string; marks: Partial<Record<NodeId, Mark>>; sel: NodeId }> = {
  threesat: { label: '3-SAT es NP-difícil (Cook-Levin y Karp)', marks: { THREESAT: 'hard' }, sel: 'THREESAT' },
  twosat: { label: 'Un algoritmo polinómico para 2-SAT (existe)', marks: { TWOSAT: 'easy' }, sel: 'TWOSAT' },
  clique: { label: 'Alguien resuelve el clique en tiempo polinómico', marks: { CLIQUE: 'easy' }, sel: 'CLIQUE' },
  flow: { label: 'Alguien prueba que el flujo máximo es NP-difícil', marks: { FLOW: 'hard' }, sel: 'FLOW' },
  tsp: { label: 'Ciclo hamiltoniano y viajante marcados a la vez', marks: { HC: 'hard', TSP: 'easy' }, sel: 'TSP' },
};
const MARK_LABEL: Record<Mark, string> = { none: 'Sin marca', easy: 'Algoritmo polinómico', hard: 'NP-difícil' };
const TRUTH_TAG: Record<string, string> = { P: 'en P', NPC: 'NP-completo', class: 'la clase' };

/** Punto de salida de una flecha sobre el borde de un rectángulo centrado en c, en dirección a t. */
function clip(c: [number, number], t: [number, number], hw: number, hh: number, pad: number): [number, number] {
  const dx = t[0] - c[0];
  const dy = t[1] - c[1];
  const k = Math.min(dx === 0 ? Infinity : (hw + pad) / Math.abs(dx), dy === 0 ? Infinity : (hh + pad) / Math.abs(dy));
  return [c[0] + dx * k, c[1] + dy * k];
}

export default function ReductionDirection() {
  const [scenario, setScenario] = useState('threesat');
  const [marks, setMarks] = useState<Partial<Record<NodeId, Mark>>>(SCENARIOS.threesat.marks);
  const [sel, setSel] = useState<NodeId>('THREESAT');
  const [wrong, setWrong] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const L = W >= 500 ? WIDE : NARROW;
  const scale = Math.min(W / L.w, 1.25);
  const [bw, bh] = L.box;
  const label = (id: NodeId) => MAP_NODES.find((n) => n.id === id)!;

  const right = useMemo(() => propagate(marks, false), [marks]);
  const bad = useMemo(() => propagate(marks, true), [marks]);
  const shown = wrong ? bad : right;

  const truthP = (id: NodeId) => label(id).truth === 'P';
  const truthNPC = (id: NodeId) => label(id).truth === 'NPC';
  // consecuencias que contradicen lo que se sabe
  const pHard = [...right.hard].filter(truthP);
  const npcEasy = [...right.easy].filter((id) => truthNPC(id) || id === 'NP');
  const collapse = pHard.length > 0 || npcEasy.length > 0;
  const wrongFalse: { id: NodeId; why: string }[] = [];
  if (wrong) {
    for (const id of bad.hard) if (!right.hard.has(id) && truthP(id)) wrongFalse.push({ id, why: `${label(id).label} sería NP-difícil, pero está en P` });
    for (const id of bad.easy) if (!right.easy.has(id) && (truthNPC(id) || id === 'NP')) wrongFalse.push({ id, why: `${label(id).label} sería fácil, y eso probaría P = NP` });
  }
  const wrongSet = new Set(wrongFalse.map((w) => w.id));

  const setMark = (id: NodeId, m: Mark) => setMarks((p) => ({ ...p, [id]: m }));
  const cycle = (id: NodeId) => {
    const cur = marks[id] ?? 'none';
    const order: Mark[] = id === 'NP' ? ['none', 'easy'] : ['none', 'easy', 'hard'];
    setMark(id, order[(order.indexOf(cur) + 1) % order.length]);
  };
  const onNode = (id: NodeId) => {
    if (sel === id) cycle(id);
    else setSel(id);
  };
  const load = (k: string) => {
    setScenario(k);
    setMarks(SCENARIOS[k].marks);
    setSel(SCENARIOS[k].sel);
  };
  const reset = () => {
    load('threesat');
    setWrong(false);
  };

  // ---------- aristas ----------
  const drawn = new Set<string>();
  const edges = MAP_EDGES.map(([a, b]) => {
    const both = MAP_EDGES.some(([x, y]) => x === b && y === a);
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (both && drawn.has(key)) return null;
    drawn.add(key);
    const pa = L.pos[a];
    const pb = L.pos[b];
    const s = clip(pa, pb, bw / 2, bh / 2, 3);
    const e = clip(pb, pa, bw / 2, bh / 2, 5);
    // la dificultad viaja con la flecha a → b; la facilidad, de b hacia a
    const hardUse = shown.hard.has(a) && shown.hard.has(b);
    const easyUse = shown.easy.has(a) && shown.easy.has(b);
    const color = wrong ? (hardUse || easyUse ? VIZ(5) : 'var(--ink-3)') : hardUse && easyUse ? VIZ(7) : hardUse ? VIZ(8) : easyUse ? VIZ(3) : 'var(--ink-3)';
    const active = color !== 'var(--ink-3)';
    const ang = Math.atan2(e[1] - s[1], e[0] - s[0]);
    const head = (p: [number, number], a2: number) => `M ${px(p[0])} ${px(p[1])} L ${px(p[0] - 9 * Math.cos(a2 - 0.4))} ${px(p[1] - 9 * Math.sin(a2 - 0.4))} L ${px(p[0] - 9 * Math.cos(a2 + 0.4))} ${px(p[1] - 9 * Math.sin(a2 + 0.4))} Z`;
    return (
      <g key={`${a}-${b}`}>
        <line x1={px(s[0])} y1={px(s[1])} x2={px(e[0])} y2={px(e[1])} stroke={color} strokeWidth={active ? 2.6 : 1.5} opacity={active ? 1 : 0.6} />
        <path d={head(e, ang)} fill={color} opacity={active ? 1 : 0.7} />
        {both && <path d={head(s, ang + Math.PI)} fill={color} opacity={active ? 1 : 0.7} />}
      </g>
    );
  });

  // ---------- nodos ----------
  const nodes = MAP_NODES.map((n) => {
    const [x, y] = L.pos[n.id];
    const mk = marks[n.id] ?? 'none';
    const isHard = shown.hard.has(n.id);
    const isEasy = shown.easy.has(n.id);
    const onlyWrong = wrong && ((bad.hard.has(n.id) && !right.hard.has(n.id)) || (bad.easy.has(n.id) && !right.easy.has(n.id)));
    const col = onlyWrong ? VIZ(5) : isHard && isEasy ? VIZ(7) : isHard ? VIZ(8) : isEasy ? VIZ(3) : 'var(--line-strong)';
    const tinted = isHard || isEasy;
    const selected = sel === n.id;
    return (
      <g
        key={n.id}
        role="button"
        tabIndex={0}
        aria-label={`${n.label}, ${TRUTH_TAG[n.truth]}. Marca: ${MARK_LABEL[mk]}${isHard ? '. Difícil por consecuencia' : ''}${isEasy ? '. Fácil por consecuencia' : ''}`}
        style={{ cursor: 'pointer' }}
        onClick={() => onNode(n.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onNode(n.id);
          }
        }}
      >
        {selected && <rect x={px(x - bw / 2 - 4)} y={px(y - bh / 2 - 4)} width={bw + 8} height={bh + 8} rx={12} fill="none" stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="4 3" />}
        <rect
          x={px(x - bw / 2)}
          y={px(y - bh / 2)}
          width={bw}
          height={bh}
          rx={9}
          fill={tinted || onlyWrong ? `color-mix(in srgb, ${col} 26%, var(--viz-surface))` : 'var(--viz-surface)'}
          stroke={col}
          strokeWidth={mk !== 'none' ? 3.2 : tinted ? 2 : 1.3}
          strokeDasharray={onlyWrong ? '5 3' : undefined}
        />
        <text x={px(x)} y={px(y - 4)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${n.label.length > 13 ? 11 : 12.5}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
          {n.label}
        </text>
        <text x={px(x)} y={px(y + 10)} textAnchor="middle" dominantBaseline="central" style={{ font: '500 9.5px var(--font-sans)', fill: 'var(--ink-3)', pointerEvents: 'none' }}>
          {mk !== 'none' ? `${mk === 'easy' ? 'polinómico (marca)' : 'NP-difícil (marca)'}` : TRUTH_TAG[n.truth]}
        </text>
        {wrongSet.has(n.id) && (
          <g pointerEvents="none">
            <circle cx={px(x + bw / 2 - 2)} cy={px(y - bh / 2 + 1)} r={9} fill={VIZ(8)} stroke="var(--viz-surface)" strokeWidth={1.5} />
            <text x={px(x + bw / 2 - 2)} y={px(y - bh / 2 + 2)} textAnchor="middle" dominantBaseline="central" style={{ font: '800 11px var(--font-sans)', fill: 'var(--on-accent)' }}>
              ✗
            </text>
          </g>
        )}
      </g>
    );
  });

  const nHard = shown.hard.size;
  const nEasy = shown.easy.size;
  const selMark = marks[sel] ?? 'none';

  let message: ReactNode = null;
  if (wrong) {
    message = (
      <Callout tone="warn">
        <RichText
          text={
            wrongFalse.length > 0
              ? `**Razonando al revés se concluyen falsedades:** ${wrongFalse.map((w) => w.why).join('; ')}. La dificultad se hereda hacia donde apuntan las flechas, y la facilidad hacia atrás, nunca al revés.`
              : 'Con estas marcas el razonamiento al revés no llega a contradecir nada conocido, pero sigue siendo inválido: prueba con «3-SAT es NP-difícil» o con «un algoritmo para 2-SAT».'
          }
        />
      </Callout>
    );
  } else if (collapse) {
    message = (
      <Callout tone="good">
        <RichText
          text={
            pHard.length > 0
              ? `**Consecuencia: P = NP.** ${pHard.map((id) => label(id).label).join(', ')} está${pHard.length > 1 ? 'n' : ''} en P y se volvería NP-difícil: un algoritmo polinómico para ${pHard.length > 1 ? 'ellos' : 'él'} resolvería todo NP.`
              : `**Consecuencia: P = NP.** Un problema NP-completo con algoritmo polinómico resuelve todo NP, porque todo problema de NP se reduce a él. Por eso todos los nodos se vuelven fáciles.`
          }
        />
      </Callout>
    );
  } else if (nHard === 0 && nEasy === 0) {
    message = (
      <Callout tone="info">
        <RichText text="Marca un problema como fácil o difícil para ver qué se sigue del resto." />
      </Callout>
    );
  }

  return (
    <Widget
      onReset={reset}
      hint="Pulsa un problema para elegirlo y vuelve a pulsarlo para cambiar su marca (sin marca, algoritmo polinómico, NP-difícil). Activa «Al revés» para ver el error típico."
      controls={
        <>
          <Select<string> label="Escenario" value={scenario} onChange={load} options={Object.entries(SCENARIOS).map(([v, s]) => ({ value: v, label: s.label }))} />
          <Segmented<Mark>
            label={`Marca de «${label(sel).label}»`}
            value={selMark}
            onChange={(m) => setMark(sel, m)}
            options={[
              { value: 'none', label: 'Ninguna' },
              { value: 'easy', label: 'Polinómico' },
              ...(sel === 'NP' ? [] : [{ value: 'hard' as Mark, label: 'NP-difícil' }]),
            ]}
          />
          <Segmented<string>
            label="Sentido del razonamiento"
            value={wrong ? 'wrong' : 'right'}
            onChange={(v) => setWrong(v === 'wrong')}
            options={[
              { value: 'right', label: 'Correcto' },
              { value: 'wrong', label: 'Al revés' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Problemas marcados" value={String(Object.values(marks).filter((m) => m && m !== 'none').length)} />
          <Readout label={wrong ? 'Difíciles (al revés)' : 'Difíciles por consecuencia'} value={`${nHard} de ${MAP_NODES.length}`} color={VIZ(8)} emphasis />
          <Readout label={wrong ? 'Fáciles (al revés)' : 'Fáciles por consecuencia'} value={`${nEasy} de ${MAP_NODES.length}`} color={VIZ(3)} emphasis />
          <Readout label="Flecha $A \to B$" value="A se reduce a B" />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          viewBox={`0 0 ${L.w} ${L.h}`}
          width={px(Math.min(W, L.w * 1.25))}
          height={px(L.h * scale)}
          role="group"
          aria-label="Mapa de problemas con reducciones polinómicas entre ellos"
          style={{ display: 'block', maxWidth: '100%', margin: '0 auto' }}
        >
          {edges}
          {nodes}
        </svg>
        <div style={{ margin: '0.4rem 0.25rem' }}>{message}</div>
        <Legend
          items={[
            { label: 'difícil por consecuencia (viaja con la flecha)', color: VIZ(8), kind: 'area' },
            { label: 'fácil por consecuencia (viaja contra la flecha)', color: VIZ(3), kind: 'area' },
            { label: 'conclusión inválida (razonamiento al revés)', color: VIZ(5), kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
