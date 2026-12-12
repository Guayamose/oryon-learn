import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Readout, Legend, Callout, RichText, useWidth, VIZ } from '@/widgets/kit';
import { px, MAP_NODES, MAP_EDGES, propagate, type NodeId, type Mark } from './lib';

/*
  Interactivo 3 de m08-l27: la dirección de las reducciones.
  Pregunta: si sé algo de un problema (tiene un algoritmo polinómico, o es NP-difícil), ¿qué se sigue de los demás?
  Cada flecha A → B es una reducción A ≤ B (resolver B resuelve A). La facilidad viaja contra las flechas, la dificultad
  viaja con ellas. El usuario marca problemas y el mapa propaga las consecuencias; el modo «al revés» muestra el error típico
  y señala las afirmaciones no justificadas cuya verdad implicaría P = NP.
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

export default function ReductionDirection({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const nodeName = (id: NodeId) => locale === 'en' ? ({ NP: 'All NP', MATCH: 'Matching', FLOW: 'Max flow', TWOSAT: '2-SAT', SAT: 'SAT', THREESAT: '3-SAT', IS: 'Independent set', CLIQUE: 'Clique', VC: 'Vertex cover', COL: '3-coloring', HC: 'Hamiltonian', TSP: 'TSP', SSUM: 'Subset sum', PART: 'Partition' })[id] : MAP_NODES.find((n) => n.id === id)!.label;
  const truthTag = (truth: string) => locale === 'en' ? ({ P: 'in P', NPC: 'NP-complete', class: 'the class' } as Record<string, string>)[truth] : TRUTH_TAG[truth];
  const markLabel = (mark: Mark) => locale === 'en' ? ({ none: 'Unmarked', easy: 'Polynomial algorithm', hard: 'NP-hard' })[mark] : MARK_LABEL[mark];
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
  // Consecuencias que, de establecerse, implicarían P = NP.
  const pHard = [...right.hard].filter(truthP);
  const npcEasy = [...right.easy].filter((id) => truthNPC(id) || id === 'NP');
  const collapse = pHard.length > 0 || npcEasy.length > 0;
  const wrongFalse: { id: NodeId; why: string }[] = [];
  if (wrong) {
    for (const id of bad.hard) if (!right.hard.has(id) && truthP(id)) wrongFalse.push({ id, why: locale === 'en' ? `${nodeName(id)} is in P, so NP-hardness would imply P = NP` : `${nodeName(id)} está en P, así que su NP-dificultad implicaría P = NP` });
    for (const id of bad.easy) if (!right.easy.has(id) && (truthNPC(id) || id === 'NP')) wrongFalse.push({ id, why: locale === 'en' ? `${nodeName(id)} would be easy, proving P = NP` : `${nodeName(id)} sería fácil, y eso probaría P = NP` });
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
        aria-label={`${nodeName(n.id)}, ${truthTag(n.truth)}. ${tr('Marca', 'Mark')}: ${markLabel(mk)}${isHard ? tr('. Difícil por consecuencia', '. Hard by consequence') : ''}${isEasy ? tr('. Fácil por consecuencia', '. Easy by consequence') : ''}`}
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
          {nodeName(n.id)}
        </text>
        <text x={px(x)} y={px(y + 10)} textAnchor="middle" dominantBaseline="central" style={{ font: '500 9.5px var(--font-sans)', fill: 'var(--ink-3)', pointerEvents: 'none' }}>
          {mk !== 'none' ? `${mk === 'easy' ? tr("polinómico (marca)", "polynomial (mark)") : tr("NP-difícil (marca)", "NP-hard (mark)")}` : truthTag(n.truth)}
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
            locale === 'en' ? (wrongFalse.length > 0 ? `**Backward reasoning makes unjustified claims:** ${wrongFalse.map((w) => w.why).join('; ')}. These implications are not established by the displayed reductions; whether P = NP remains open.` : 'These marks produce no highlighted claim, but reversing the reductions is still invalid: try “3-SAT is NP-hard” or “an algorithm for 2-SAT”.') : wrongFalse.length > 0
              ? `**Razonar al revés produce afirmaciones no justificadas:** ${wrongFalse.map((w) => w.why).join('; ')}. Las reducciones mostradas no establecen esas implicaciones; P = NP sigue siendo una cuestión abierta.`
              : tr("Estas marcas no producen ninguna afirmación destacada, pero invertir las reducciones sigue siendo inválido: prueba con «3-SAT es NP-difícil» o con «un algoritmo para 2-SAT».", "These marks produce no highlighted claim, but reversing the reductions is still invalid: try “3-SAT is NP-hard” or “an algorithm for 2-SAT”.")
          }
        />
      </Callout>
    );
  } else if (collapse) {
    message = (
      <Callout tone="good">
        <RichText
          text={
            locale === 'en' ? (pHard.length > 0 ? `**Consequence: P = NP.** ${pHard.map((id) => nodeName(id)).join(', ')} is in P and would become NP-hard: a polynomial algorithm would solve all NP.` : '**Consequence: P = NP.** A polynomial algorithm for an NP-complete problem solves all NP, because every NP problem reduces to it. All nodes become easy.') : pHard.length > 0
              ? `**Consecuencia: P = NP.** ${pHard.map((id) => nodeName(id)).join(', ')} está${pHard.length > 1 ? 'n' : ''} en P y se volvería NP-difícil: un algoritmo polinómico para ${pHard.length > 1 ? 'ellos' : 'él'} resolvería todo NP.`
              : `**Consecuencia: P = NP.** Un problema NP-completo con algoritmo polinómico resuelve todo NP, porque todo problema de NP se reduce a él. Por eso todos los nodos se vuelven fáciles.`
          }
        />
      </Callout>
    );
  } else if (nHard === 0 && nEasy === 0) {
    message = (
      <Callout tone="info">
        <RichText text={tr("Marca un problema como fácil o difícil para ver qué se sigue del resto.", "Mark a problem easy or hard to see what follows for the others.")} />
      </Callout>
    );
  }

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Pulsa un problema para elegirlo y vuelve a pulsarlo para cambiar su marca (sin marca, algoritmo polinómico, NP-difícil). Activa «Al revés» para ver el error típico.", "Click a problem to select it and click again to cycle its mark (unmarked, polynomial algorithm, NP-hard). Enable “Backward” to see the common error.")}
      controls={
        <>
          <Select<string> label={tr("Escenario", "Scenario")} value={scenario} onChange={load} options={Object.entries(SCENARIOS).map(([v, s]) => ({ value: v, label: locale === 'en' ? ({ threesat: '3-SAT is NP-hard (Cook–Levin and Karp)', twosat: 'A polynomial algorithm for 2-SAT (exists)', clique: 'Someone solves clique in polynomial time', flow: 'Someone proves max flow NP-hard', tsp: 'Hamiltonian cycle and TSP marked together' } as Record<string, string>)[v] : s.label }))} />
          <Segmented<Mark>
            label={`${tr('Marca de', 'Mark for')} “${nodeName(sel)}”`}
            value={selMark}
            onChange={(m) => setMark(sel, m)}
            options={[
              { value: 'none', label: tr("Ninguna", "None") },
              { value: 'easy', label: tr("Polinómico", "Polynomial") },
              ...(sel === 'NP' ? [] : [{ value: 'hard' as Mark, label: tr("NP-difícil", "NP-hard") }]),
            ]}
          />
          <Segmented<string>
            label={tr("Sentido del razonamiento", "Direction of reasoning")}
            value={wrong ? 'wrong' : 'right'}
            onChange={(v) => setWrong(v === 'wrong')}
            options={[
              { value: 'right', label: tr("Correcto", "Correct") },
              { value: 'wrong', label: tr("Al revés", "Backward") },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Problemas marcados", "Marked problems")} value={String(Object.values(marks).filter((m) => m && m !== 'none').length)} />
          <Readout label={wrong ? tr("Difíciles (al revés)", "Hard (backward)") : tr("Difíciles por consecuencia", "Hard by consequence")} value={`${nHard} ${tr('de', 'of')} ${MAP_NODES.length}`} color={VIZ(8)} emphasis />
          <Readout label={wrong ? tr("Fáciles (al revés)", "Easy (backward)") : tr("Fáciles por consecuencia", "Easy by consequence")} value={`${nEasy} ${tr('de', 'of')} ${MAP_NODES.length}`} color={VIZ(3)} emphasis />
          <Readout label={tr("Flecha $A \\to B$", "Arrow $A \\to B$")} value={tr("A se reduce a B", "A reduces to B")} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          viewBox={`0 0 ${L.w} ${L.h}`}
          width={px(Math.min(W, L.w * 1.25))}
          height={px(L.h * scale)}
          role="group"
          aria-label={tr("Mapa de problemas con reducciones polinómicas entre ellos", "Map of problems with polynomial reductions between them")}
          style={{ display: 'block', maxWidth: '100%', margin: '0 auto' }}
        >
          {edges}
          {nodes}
        </svg>
        <div style={{ margin: '0.4rem 0.25rem' }}>{message}</div>
        <Legend
          items={[
            { label: tr("difícil por consecuencia (viaja con la flecha)", "hard by consequence (travels with arrow)"), color: VIZ(8), kind: 'area' },
            { label: tr("fácil por consecuencia (viaja contra la flecha)", "easy by consequence (travels against arrow)"), color: VIZ(3), kind: 'area' },
            { label: tr("conclusión inválida (razonamiento al revés)", "invalid conclusion (backward reasoning)"), color: VIZ(5), kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
