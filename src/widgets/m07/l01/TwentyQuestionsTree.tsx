import type { Locale } from '@/lib/i18n';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Button, Readout, Legend, Callout, RichText, ControlGroup } from '@/widgets/kit';
import { entropyBits, h2, huffmanDepths, bestHalfSplit, redistribute, r2, f2 } from './lib';

/*
  Interactivo 2 de m07-l01: el juego de las preguntas óptimas.
  Pregunta: ¿cuántas preguntas sí/no hacen falta, de media, para identificar un objeto, y por qué nunca bajan de H(X)?
  El usuario reparte probabilidad entre 8 objetos arrastrando las barras y construye un árbol de preguntas eligiendo,
  en cada nodo, qué objetos responden «sí». El panel compara las preguntas medias L con la entropía H(X) y desglosa el
  exceso L − H = Σ P(nodo)·(1 − h₂(q_nodo)): cada pregunta que no parte la PROBABILIDAD por la mitad desperdicia bits.
  Estado inicial: un árbol que parte el NÚMERO de objetos por la mitad (L = 3) con probabilidades sesgadas.
*/

type TNode = { objs: number[]; yes?: TNode; no?: TNode };
type Laid = { node: TNode; path: string; depth: number; x: number; y: number; kids?: [Laid, Laid] };

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const PRESETS: Record<string, { label: string; labelEn: string; p: number[] }> = {
  sesgada: { label: 'Sesgada', labelEn: 'Skewed', p: [0.34, 0.22, 0.16, 0.1, 0.07, 0.05, 0.04, 0.02] },
  uniforme: { label: 'Uniforme', labelEn: 'Uniform', p: Array(8).fill(0.125) },
  geometrica: { label: 'Diádica', labelEn: 'Dyadic', p: [1 / 2, 1 / 4, 1 / 8, 1 / 16, 1 / 32, 1 / 64, 1 / 128, 1 / 128] },
  favorito: { label: 'Un favorito', labelEn: 'One favorite', p: [0.72, 0.06, 0.05, 0.04, 0.04, 0.03, 0.03, 0.03] },
};
type PresetKey = keyof typeof PRESETS;

const YES = 'var(--viz-1)';
const NO = 'var(--viz-2)';

// geometría (unidades del viewBox)
const W = 440;
const PAD = 8;
const BAR_BASE = 112;
const BAR_UNIT = 96; // píxeles por unidad de probabilidad (con p cerca de 1 la etiqueta sigue cabiendo arriba)
const BAR_H = 152;
const DY = 60;
const TOP = 28;

const mass = (objs: number[], p: number[]) => objs.reduce((a, i) => a + p[i], 0);

function byCount(objs: number[]): TNode {
  if (objs.length === 1) return { objs };
  const m = Math.ceil(objs.length / 2);
  return { objs, yes: byCount(objs.slice(0, m)), no: byCount(objs.slice(m)) };
}

function byHalves(objs: number[], p: number[]): TNode {
  if (objs.length === 1) return { objs };
  const ys = bestHalfSplit(objs, p);
  const ns = objs.filter((o) => !ys.includes(o));
  return { objs, yes: byHalves(ys, p), no: byHalves(ns, p) };
}

function huffmanTree(p: number[]): TNode {
  type It = { w: number; id: number; t: TNode };
  let items: It[] = p.map((w, i) => ({ w, id: i, t: { objs: [i] } }));
  let next = p.length;
  while (items.length > 1) {
    items.sort((a, b) => a.w - b.w || a.id - b.id);
    const [a, b] = items;
    const t: TNode = { objs: [...a.t.objs, ...b.t.objs].sort((x, y) => x - y), yes: b.t, no: a.t };
    items = [...items.slice(2), { w: a.w + b.w, id: next++, t }];
  }
  return items[0].t;
}

const getAt = (root: TNode, path: string): TNode | null => {
  let n: TNode | undefined = root;
  for (const c of path) n = c === 'y' ? n?.yes : n?.no;
  return n ?? null;
};
const replaceAt = (root: TNode, path: string, repl: TNode): TNode => {
  if (path === '') return repl;
  const c = path[0];
  const rest = path.slice(1);
  return c === 'y' ? { ...root, yes: replaceAt(root.yes!, rest, repl) } : { ...root, no: replaceAt(root.no!, rest, repl) };
};
const pendingPaths = (n: TNode, path = ''): string[] => {
  if (!n.yes || !n.no) return n.objs.length > 1 ? [path] : [];
  return [...pendingPaths(n.yes, path + 'y'), ...pendingPaths(n.no, path + 'n')];
};

function layout(root: TNode): { laid: Laid; maxDepth: number; leaves: number } {
  let leaf = 0;
  let maxDepth = 0;
  const total = (function count(n: TNode): number {
    return n.yes && n.no ? count(n.yes) + count(n.no) : 1;
  })(root);
  const step = (W - 2 * PAD) / total;
  const go = (n: TNode, path: string, depth: number): Laid => {
    maxDepth = Math.max(maxDepth, depth);
    if (!n.yes || !n.no) {
      const x = PAD + (leaf + 0.5) * step;
      leaf++;
      return { node: n, path, depth, x: r2(x), y: TOP + depth * DY };
    }
    const a = go(n.yes, path + 'y', depth + 1);
    const b = go(n.no, path + 'n', depth + 1);
    return { node: n, path, depth, x: r2((a.x + b.x) / 2), y: TOP + depth * DY, kids: [a, b] };
  };
  const laid = go(root, '', 0);
  return { laid, maxDepth, leaves: total };
}

function collect(l: Laid, out: Laid[] = []): Laid[] {
  out.push(l);
  l.kids?.forEach((k) => collect(k, out));
  return out;
}

const effColor = (h: number) => (h >= 0.97 ? 'var(--viz-3)' : h >= 0.85 ? 'var(--viz-4)' : 'var(--viz-8)');

export default function TwentyQuestionsTree({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [p, setP] = useState<number[]>(PRESETS.sesgada.p);
  const [preset, setPreset] = useState<PresetKey | 'custom'>('sesgada');
  const [tree, setTree] = useState<TNode>(() => byCount([0, 1, 2, 3, 4, 5, 6, 7]));
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<number[]>([]);
  const barSvg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; base: number[] } | null>(null);

  const H = entropyBits(p);
  const depthsOpt = useMemo(() => huffmanDepths(p), [p]);
  const Lopt = p.reduce((a, v, i) => a + v * depthsOpt[i], 0);

  const { laid, maxDepth, leaves } = useMemo(() => layout(tree), [tree]);
  const nodes = useMemo(() => collect(laid), [laid]);
  const internals = nodes.filter((n) => n.kids);
  const leafNodes = nodes.filter((n) => !n.kids);
  const pending = leafNodes.filter((n) => n.node.objs.length > 1);
  const complete = pending.length === 0;

  const info = internals.map((n) => {
    const m = mass(n.node.objs, p);
    const q = m > 0 ? mass(n.kids![0].node.objs, p) / m : 0.5;
    return { path: n.path, m, q, h: h2(q) };
  });
  const Lpartial = info.reduce((a, v) => a + v.m, 0);
  const Iacc = info.reduce((a, v) => a + v.m * v.h, 0);
  const Hrest = pending.reduce((a, n) => {
    const m = mass(n.node.objs, p);
    return a + m * entropyBits(n.node.objs.map((i) => p[i] / m));
  }, 0);
  const L = Lpartial;
  const depthOf: Record<number, number> = {};
  leafNodes.forEach((n) => n.node.objs.length === 1 && (depthOf[n.node.objs[0]] = n.depth));

  const svgH = TOP + maxDepth * DY + 56;

  const toggleDraft = (i: number) => setDraft((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]));
  const selNode = sel !== null ? getAt(tree, sel) : null;
  const selObjs = selNode && !selNode.yes && selNode.objs.length > 1 ? selNode.objs : null;
  const selMass = selObjs ? mass(selObjs, p) : 0;
  const yesM = selObjs ? mass(draft.filter((i) => selObjs.includes(i)), p) : 0;
  const draftValid = !!selObjs && draft.length > 0 && draft.length < selObjs.length;
  const qDraft = selMass > 0 ? yesM / selMass : 0;

  const choose = (path: string | null) => {
    setSel(path);
    setDraft([]);
  };
  const firstPending = (t: TNode) => {
    const pp = pendingPaths(t);
    return pp.length ? pp[0] : null;
  };

  const ask = () => {
    if (!selObjs || !draftValid || sel === null) return;
    const ys = selObjs.filter((i) => draft.includes(i));
    const ns = selObjs.filter((i) => !draft.includes(i));
    const nt = replaceAt(tree, sel, { objs: selObjs, yes: { objs: ys }, no: { objs: ns } });
    setTree(nt);
    choose(firstPending(nt));
  };
  const collapse = (path: string) => {
    const n = getAt(tree, path);
    if (!n) return;
    setTree(replaceAt(tree, path, { objs: n.objs }));
    choose(path);
  };

  const onNodeKey = (e: KeyboardEvent, fn: () => void) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };

  // arrastre de barras de probabilidad
  const localY = (e: { clientY: number }) => {
    const r = barSvg.current!.getBoundingClientRect();
    return ((e.clientY - r.top) * BAR_H) / r.height;
  };
  const dragTo = (i: number, y: number, base: number[]) => {
    setP(redistribute(base, i, (BAR_BASE - y) / BAR_UNIT, 0.005));
    setPreset('custom');
  };
  const onBarDown = (i: number) => (e: RPointerEvent<SVGRectElement>) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { i, base: p.slice() };
    dragTo(i, localY(e), p);
  };
  const onBarMove = (e: RPointerEvent<SVGRectElement>) => {
    if (drag.current) dragTo(drag.current.i, localY(e), drag.current.base);
  };
  const onBarUp = () => {
    drag.current = null;
  };
  const onBarKey = (i: number) => (e: KeyboardEvent) => {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.01 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.01 : 0;
    if (!d) return;
    e.preventDefault();
    setP(redistribute(p, i, p[i] + d * (e.shiftKey ? 5 : 1), 0.005));
    setPreset('custom');
  };

  const reset = () => {
    setP(PRESETS.sesgada.p);
    setPreset('sesgada');
    setTree(byCount([0, 1, 2, 3, 4, 5, 6, 7]));
    choose(null);
  };

  const status = !complete
    ? { tone: 'warn' as const, text: (en ? `Unresolved nodes: ${pending.length}. You have gained $${f2(Iacc, 2)}$ out of $${f2(H, 2)}$ bits of $H(X)$, with $${f2(Hrest, 2)}$ remaining.` : `Quedan ${pending.length} nodo${pending.length > 1 ? 's' : ''} por resolver. Llevas $${f2(Iacc, 2)}$ de los $${f2(H, 2)}$ bits de $H(X)$ y te quedan $${f2(Hrest, 2)}$.`) }
    : Math.abs(L - Lopt) < 1e-9
      ? { tone: 'good' as const, text: (en ? `Optimal. The fewest possible yes/no questions on average is $L^* = ${f2(Lopt, 3)}$, between $H$ and $H+1$.` : `Óptimo: ningún árbol de preguntas sí/no baja de $L^* = ${f2(Lopt, 3)}$ de media, y está entre $H$ y $H+1$.`) }
      : { tone: 'info' as const, text: (en ? `The average is $${f2(L - Lopt, 3)}$ questions above the optimum. Red and yellow nodes mark questions that split probability unevenly.` : `Te sobran $${f2(L - Lopt, 3)}$ preguntas de media sobre el óptimo. Busca los nodos rojos y amarillos: son preguntas que no parten la probabilidad por la mitad.`) };

  return (
    <Widget locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? "Drag a bar to redistribute probability. Select an internal node to undo and redo its question. In a dashed node, choose the objects that answer yes." : "Arrastra una barra para repartir probabilidad. Pulsa un nodo interno para deshacer su pregunta y rehacerla; en un nodo discontinuo, elige qué objetos responden «sí»."}
      controls={
        <>
          <Segmented<PresetKey | 'custom'>
            label={en ? "Probability distribution" : "Reparto de probabilidad"}
            value={preset}
            onChange={(k) => {
              if (k === 'custom') return;
              setP(PRESETS[k].p);
              setPreset(k);
            }}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? PRESETS[k].labelEn : PRESETS[k].label }))}
          />
          <ControlGroup title={en ? "Build the tree" : "Construir el árbol"}>
            <Button onClick={() => { setTree(byCount([0, 1, 2, 3, 4, 5, 6, 7])); choose(null); }}>{en ? "Split objects in half" : "Partir objetos por la mitad"}</Button>
            <Button onClick={() => { setTree(byHalves([0, 1, 2, 3, 4, 5, 6, 7], p)); choose(null); }}>{en ? "Split probability in half" : "Partir probabilidad por la mitad"}</Button>
            <Button onClick={() => { setTree(huffmanTree(p)); choose(null); }}>{en ? "Optimal tree (Huffman)" : "Árbol óptimo (Huffman)"}</Button>
            <Button onClick={() => { const t = { objs: [0, 1, 2, 3, 4, 5, 6, 7] }; setTree(t); choose(''); }} variant="primary">{en ? "Clear and start" : "Vaciar y empezar"}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Entropy $H(X)$" : "Entropía $H(X)$"} value={`${f2(H, 3)} bits`} emphasis />
          <Readout label={en ? "Mean tree questions $L$" : "Preguntas medias $L$ del árbol"} value={complete ? `${f2(L, 3)}` : (en ? "incomplete tree" : "árbol incompleto")} />
          <Readout label={en ? "Excess $L - H$" : "Exceso $L - H$"} value={complete ? `${f2(L - H, 3)}` : (en ? "unfinished" : "sin terminar")} />
          <Readout label={en ? "Minimum possible $L^*$ (Huffman)" : "Mínimo posible $L^*$ (Huffman)"} value={`${f2(Lopt, 3)}`} />
          <Readout label={en ? "Bits gained from the questions" : "Bits que han aportado las preguntas"} value={`${f2(Iacc, 3)} bits`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ paddingBottom: 2 }}>
        <div style={{ minWidth: 0 }}>
          <svg ref={barSvg} viewBox={`0 0 ${W} ${BAR_H}`} style={{ display: 'block', width: '100%', height: 'auto', touchAction: 'none' }} role="group" aria-label={en ? "Draggable probabilities of the eight objects" : "Probabilidades de los ocho objetos, arrastrables"}>
            <line x1={PAD} x2={W - PAD} y1={BAR_BASE} y2={BAR_BASE} stroke="var(--viz-axis)" strokeWidth={1} />
            {p.map((v, i) => {
              const cw = (W - 2 * PAD) / 8;
              const cx = PAD + (i + 0.5) * cw;
              const h = Math.max(1, v * BAR_UNIT);
              return (
                <g key={i}>
                  <rect x={r2(cx - 16)} y={r2(BAR_BASE - h)} width={32} height={r2(h)} rx={3} fill="var(--viz-1)" opacity={0.85} />
                  <text x={r2(cx)} y={r2(BAR_BASE - h - 5)} textAnchor="middle" fontSize={11} fill="var(--ink)">
                    {f2(v, 2)}
                  </text>
                  <text x={r2(cx)} y={BAR_BASE + 16} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--ink)">
                    {LETTERS[i]}
                  </text>
                  <text x={r2(cx)} y={BAR_BASE + 30} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
                    s = {f2(-Math.log2(v), 1)}
                  </text>
                  <rect
                    x={r2(cx - cw / 2)}
                    y={0}
                    width={r2(cw)}
                    height={BAR_BASE + 4}
                    fill="transparent"
                    style={{ cursor: 'ns-resize' }}
                    tabIndex={0}
                    role="slider"
                    aria-label={(en ? `Probability of object ${LETTERS[i]}` : `Probabilidad del objeto ${LETTERS[i]}`)}
                    aria-valuemin={0}
                    aria-valuemax={1}
                    aria-valuenow={Number(v.toFixed(3))}
                    onPointerDown={onBarDown(i)}
                    onPointerMove={onBarMove}
                    onPointerUp={onBarUp}
                    onPointerCancel={onBarUp}
                    onKeyDown={onBarKey(i)}
                  />
                </g>
              );
            })}
          </svg>
          <svg viewBox={`0 0 ${W} ${svgH}`} style={{ display: 'block', width: '100%', height: 'auto', marginTop: 6 }} role="group" aria-label={en ? "Yes/no question tree" : "Árbol de preguntas sí/no"}>
            {internals.map((n) =>
              n.kids!.map((k, ci) => {
                const yes = ci === 0;
                const w = 1.5 + 11 * mass(k.node.objs, p);
                const y1 = n.y + 15;
                const y2 = k.y - 17;
                const midY = (y1 + y2) / 2;
                return (
                  <g key={n.path + ci}>
                    <path d={`M${n.x},${y1} C${n.x},${r2(midY)} ${k.x},${r2(midY)} ${k.x},${y2}`} fill="none" stroke={yes ? YES : NO} strokeWidth={r2(w)} opacity={0.55} strokeLinecap="butt" />
                    <text x={r2((n.x + k.x) / 2 + (yes ? -9 : 9))} y={r2(midY + 1)} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                      {yes ? (en ? "Yes" : "Sí") : 'No'}
                    </text>
                  </g>
                );
              }),
            )}
            {internals.map((n) => {
              const inf = info.find((v) => v.path === n.path)!;
              return (
                <g key={'i' + n.path} role="button" tabIndex={0} aria-label={(en ? `Question with ${f2(inf.h, 2)} bits of answer entropy. Select to undo.` : `Pregunta con respuesta de entropía ${f2(inf.h, 2)} bits; pulsa para deshacerla`)} style={{ cursor: 'pointer' }} onClick={() => collapse(n.path)} onKeyDown={(e) => onNodeKey(e, () => collapse(n.path))}>
                  <title>{(en ? `P(node) = ${f2(inf.m, 2)}. P(yes) = ${f2(inf.q, 2)}. The answer gives ${f2(inf.h, 2)} bits (maximum 1). Select to undo.` : `P(nodo) = ${f2(inf.m, 2)}; P(sí) = ${f2(inf.q, 2)}; la respuesta aporta ${f2(inf.h, 2)} bits (máximo 1). Pulsa para deshacer.`)}</title>
                  <circle cx={n.x} cy={n.y} r={15} fill="var(--viz-surface)" stroke={effColor(inf.h)} strokeWidth={3} />
                  <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="var(--ink)">
                    {f2(inf.h, 2)}
                  </text>
                </g>
              );
            })}
            {leafNodes.map((n) => {
              const objs = n.node.objs;
              const m = mass(objs, p);
              if (objs.length === 1) {
                const i = objs[0];
                return (
                  <g key={'l' + n.path} role="button" tabIndex={0} aria-label={(en ? `Object ${LETTERS[i]} at depth ${n.depth}. Select to undo its question.` : `Objeto ${LETTERS[i]} a profundidad ${n.depth}; pulsa para deshacer su pregunta`)} style={{ cursor: n.path ? 'pointer' : 'default' }} onClick={() => n.path && collapse(n.path.slice(0, -1))} onKeyDown={(e) => n.path && onNodeKey(e, () => collapse(n.path.slice(0, -1)))}>
                    <rect x={r2(n.x - 17)} y={n.y - 15} width={34} height={30} rx={7} fill="var(--surface-2)" stroke="var(--ink-3)" strokeWidth={1.5} />
                    <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="var(--ink)">
                      {LETTERS[i]}
                    </text>
                    <text x={n.x} y={n.y + 29} textAnchor="middle" fontSize={11} fill="var(--ink)">
                      d = {n.depth}
                    </text>
                    <text x={n.x} y={n.y + 41} textAnchor="middle" fontSize={10.5} fill="var(--ink-3)">
                      s = {f2(-Math.log2(p[i]), 1)}
                    </text>
                  </g>
                );
              }
              const w = 13 * objs.length + 14;
              const selected = sel === n.path;
              return (
                <g key={'l' + n.path} role="button" tabIndex={0} aria-label={(en ? `Unresolved node with objects ${objs.map((o) => LETTERS[o]).join(', ')}` : `Nodo sin resolver con los objetos ${objs.map((o) => LETTERS[o]).join(', ')}`)} style={{ cursor: 'pointer' }} onClick={() => choose(n.path)} onKeyDown={(e) => onNodeKey(e, () => choose(n.path))}>
                  <rect x={r2(n.x - w / 2)} y={n.y - 15} width={r2(w)} height={30} rx={8} fill={selected ? 'var(--accent-soft)' : 'var(--surface-2)'} stroke={selected ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={selected ? 2.5 : 1.5} strokeDasharray="5 3" />
                  <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize={13} fontWeight={700} letterSpacing={1} fill="var(--ink)">
                    {objs.map((o) => LETTERS[o]).join('')}
                  </text>
                  <text x={n.x} y={n.y + 29} textAnchor="middle" fontSize={11} fill="var(--ink)">
                    P = {f2(m, 2)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      {selObjs && (
        <div style={{ marginTop: '0.5rem', padding: '0.65rem 0.8rem', border: '1px solid var(--line-strong)', borderRadius: 10, background: 'var(--surface-2)' }}>
          <div style={{ fontSize: '0.86rem', color: 'var(--ink-2)', marginBottom: 8 }}>
            <RichText text={en ? "Choose the objects that answer **yes**. The remaining objects answer no." : "Elige los objetos que responden **sí** a la pregunta (los demás responden no):"} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {selObjs.map((i) => {
              const on = draft.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDraft(i)}
                  style={{ font: 'inherit', fontSize: '0.86rem', fontWeight: 600, padding: '4px 10px', borderRadius: 8, cursor: 'pointer', border: `2px solid ${on ? YES : NO}`, background: on ? YES : 'transparent', color: on ? 'var(--ink-inverse)' : 'var(--ink)' }}
                >
                  {LETTERS[i]} · {f2(p[i], 2)}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: 'var(--ink-2)' }}>
            <span>
              <RichText text={draftValid ? (en ? `$P(\\text{yes}) = ${f2(qDraft, 2)}$, $P(\\text{no}) = ${f2(1 - qDraft, 2)}$. The answer gives $h_2 = ${f2(h2(qDraft), 2)}$ out of 1 possible bit.` : `$P(\\text{sí}) = ${f2(qDraft, 2)}$, $P(\\text{no}) = ${f2(1 - qDraft, 2)}$: la respuesta aporta $h_2 = ${f2(h2(qDraft), 2)}$ bits de 1 posible.`) : (en ? "Select at least one object and leave at least one unselected." : "Marca al menos un objeto y deja al menos uno sin marcar.")} />
            </span>
            <span style={{ flex: 1 }} />
            <Button onClick={() => setDraft(bestHalfSplit(selObjs, p))}>{en ? "Suggest a half-probability split" : "Sugerir la mitad de probabilidad"}</Button>
            <Button onClick={ask} variant="primary" disabled={!draftValid}>
              {en ? 'Ask' : 'Preguntar'}
            </Button>
          </div>
        </div>
      )}
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "node: bits from the answer, $h_2 \\\\ge 0.97$" : "nodo: bits que aporta la respuesta, $h_2 \\\\ge 0.97$"), color: 'var(--viz-3)', kind: 'dot' },
            { label: (en ? "$h_2$ between $0.85$ and $0.97$" : "$h_2$ entre $0.85$ y $0.97$"), color: 'var(--viz-4)', kind: 'dot' },
            { label: (en ? "$h_2 < 0.85$: uneven split" : "$h_2 < 0.85$: desperdicia"), color: 'var(--viz-8)', kind: 'dot' },
            { label: (en ? "branch width $\\\\propto$ probability" : "grosor de la rama $\\\\propto$ probabilidad"), color: YES, kind: 'line' },
            { label: (en ? "leaf: $d$ questions, surprisal $s=-\\\\log_2 p$" : "hoja: $d$ preguntas, sorpresa $s=-\\\\log_2 p$"), color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
