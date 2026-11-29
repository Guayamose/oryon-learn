import VertexCoverKernelEnglish from './VertexCoverKernel.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { buildVCGraph, layoutVC, bussAndSearch, px, type VCStep, type P2 } from './lib';

/*
  Interactivo 2 de m08-l30: «Kernelizar vertex cover».
  Pregunta: ¿cómo puede un preproceso polinómico reducir un grafo de 55 vértices a un núcleo cuyo tamaño solo
  depende de k, y qué queda por hacer después?
  El grafo tiene cuatro concentradores con hojas colgantes, un núcleo (un pentágono y un triángulo) y tres vértices
  aislados. Paso a paso: un vértice de grado mayor que k entra en el recubrimiento y k baja una unidad (lo que puede
  hacer que otro vértice supere el nuevo umbral), los aislados se eliminan, y al final se comprueba la cota de
  k² aristas. Si se supera, la respuesta es NO sin buscar; si no, corre sobre el núcleo un árbol de búsqueda acotado
  (toma una arista sin cubrir uv y ramifica con u y con v), con a lo sumo 2^k hojas.
*/

const C_FORCED = 'var(--viz-2)';
const C_KERNEL = 'var(--viz-1)';
const C_SEARCH = 'var(--viz-7)';
const C_OK = 'var(--viz-6)';
const C_FAIL = 'var(--viz-8)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' as const };

function Tag({ at, children, color = 'var(--ink-2)', size = 11, weight = 600, anchor = 'middle' }: { at: P2; children: string; color?: string; size?: number; weight?: number; anchor?: 'start' | 'middle' | 'end' }) {
  return (
    <text
      x={px(at[0])}
      y={px(at[1] + size * 0.36)}
      textAnchor={anchor}
      style={{ ...txt, fontSize: size, fontWeight: weight, fill: color, stroke: 'var(--viz-surface)', strokeWidth: 3.5, paintOrder: 'stroke', strokeLinejoin: 'round' }}
    >
      {children}
    </text>
  );
}

const K0 = 9;

function VertexCoverKernelSpanish() {
  const [k0, setK0] = useState(K0);
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 280);
  const g = useMemo(() => buildVCGraph(), []);
  const run = useMemo(() => bussAndSearch(g, k0), [g, k0]);
  const { steps, states } = run;
  const stepper = useStepper(steps.length, { interval: 700, startAtEnd: true });
  const s = Math.min(stepper.step, steps.length - 1);
  const st = states[s];
  const step: VCStep = steps[s];

  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(steps.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const narrow = W < 470;
  const H = narrow ? Math.round(Math.min(560, W * 1.45)) : 360;
  const P = useMemo(() => layoutVC(g, W, H, narrow), [g, W, H, narrow]);

  // nodos del árbol de búsqueda visibles hasta este paso
  const treeNodes = useMemo(() => steps.slice(0, s + 1).filter((x): x is Extract<VCStep, { type: 'node' }> => x.type === 'node'), [steps, s]);
  // disposición compacta del árbol completo de la búsqueda (no cambia durante la animación):
  // las hojas, en el orden en que se visitan, ocupan columnas consecutivas y cada nodo interno se centra sobre sus hijos
  const treeLayout = useMemo(() => {
    const all = steps.filter((x): x is Extract<VCStep, { type: 'node' }> => x.type === 'node');
    const kids = new Map<number, number[]>();
    for (const x of all) if (x.parent >= 0) kids.set(x.parent, [...(kids.get(x.parent) ?? []), x.id]);
    const col = new Map<number, number>();
    let leaves = 0;
    const place = (id: number): number => {
      const ch = kids.get(id) ?? [];
      const c = ch.length ? ch.map(place).reduce((a, b) => a + b, 0) / ch.length : leaves++;
      col.set(id, c);
      return c;
    };
    if (all.length) place(all[0].id);
    return { col, leaves: Math.max(1, leaves) };
  }, [steps]);
  const nodeById = useMemo(() => {
    const m = new Map<number, Extract<VCStep, { type: 'node' }>>();
    for (const x of steps) if (x.type === 'node') m.set(x.id, x);
    return m;
  }, [steps]);
  const curNode = step.type === 'node' ? step : null;
  const searchChosen = useMemo(() => {
    const set = new Set<number>();
    let x = curNode;
    while (x && x.parent >= 0) {
      set.add(x.pick);
      x = nodeById.get(x.parent) ?? null;
    }
    return set;
  }, [curNode, nodeById]);
  const doneStep = steps[steps.length - 1];
  const finalCover = step.type === 'done' && doneStep.type === 'done' ? new Set(doneStep.cover) : null;
  const checkStep = steps.find((x) => x.type === 'check') as Extract<VCStep, { type: 'check' }> | undefined;
  const inSearch = treeNodes.length > 0;
  const kernelPhase = !!checkStep && steps.indexOf(checkStep) <= s;
  const forcedSet = new Set(st.forced);

  const liveEdges = g.edges.filter(([u, v]) => st.alive[u] && st.alive[v]);
  const liveV = st.alive.filter(Boolean).length;
  const kNow = curNode ? curNode.k : st.k;
  const maxDepth = checkStep && checkStep.ok ? Math.max(1, checkStep.k) : 1;

  const describe = (x: VCStep): { tone: 'info' | 'good' | 'warn'; text: string } => {
    switch (x.type) {
      case 'start':
        return { tone: 'info', text: `Grafo original: ${g.names.length} vértices y ${g.edges.length} aristas. ¿Tiene un recubrimiento de tamaño $k = ${k0}$?` };
      case 'high':
        return { tone: 'info', text: `Regla 1: ${g.names[x.v]} tiene grado ${x.deg} > ${x.k + 1}. Si no estuviera en el recubrimiento, harían falta sus ${x.deg} vecinos: entra, y $k$ baja a ${x.k}.` };
      case 'iso':
        return { tone: 'info', text: `Regla 2: ${x.vs.length} vértices aislados no cubren ninguna arista. Se eliminan.` };
      case 'neg':
        return { tone: 'warn', text: 'El presupuesto se ha agotado con vértices forzados: la respuesta es NO.' };
      case 'check':
        return x.ok
          ? { tone: 'good', text: `Núcleo: ${x.nv} vértices y ${x.m} aristas $\\le k^2 = ${x.k * x.k}$. Su tamaño ya no depende del grafo original.` }
          : { tone: 'warn', text: `Quedan ${x.m} aristas $> k^2 = ${x.k * x.k}$: con grado máximo $\\le k$, $k$ vértices cubren como mucho $k^2$ aristas. NO, sin buscar.` };
      case 'node':
        if (x.status === 'success') return { tone: 'good', text: `Todas las aristas del núcleo están cubiertas con ${maxDepth - x.k} vértices: SÍ.` };
        if (x.status === 'fail') return { tone: 'warn', text: 'Presupuesto agotado con aristas sin cubrir: esta rama falla y se vuelve atrás.' };
        if (x.status === 'root') return { tone: 'info', text: `Árbol de búsqueda sobre el núcleo con $k = ${x.k}$: cada nodo elige una arista sin cubrir $uv$ y prueba $u$, y después $v$.` };
        return { tone: 'info', text: `Rama: ${g.names[x.pick]} entra en el recubrimiento; quedan ${x.k} por gastar.` };
      case 'done':
        return x.yes
          ? { tone: 'good', text: `Respuesta SÍ: recubrimiento de tamaño ${x.cover.length}, {${x.cover.map((v) => g.names[v]).join(', ')}}.` }
          : { tone: 'warn', text: `Respuesta NO: no existe recubrimiento de tamaño ${k0}.` };
    }
  };
  const msg = describe(step);

  // ---------- árbol de búsqueda ----------
  const levelH = narrow ? 30 : 34;
  const treeH = inSearch || (checkStep && checkStep.ok) ? (maxDepth + 1) * levelH + 18 : 0;
  const tSpan = Math.min(W - 24, treeLayout.leaves * (narrow ? 34 : 48));
  const tpos = (id: number, depth: number): P2 => [
    px(W / 2 - tSpan / 2 + (((treeLayout.col.get(id) ?? 0) + 0.5) / treeLayout.leaves) * tSpan),
    px(14 + depth * levelH),
  ];

  const vr = (i: number) => (g.kind[i] === 'hub' ? (narrow ? 9 : 11) : g.kind[i] === 'core' ? (narrow ? 8 : 9.5) : narrow ? 3.6 : 4.4);

  return (
    <Widget
      onReset={() => {
        setK0(K0);
      }}
      hint="Reproduce la kernelización paso a paso. Después baja $k$ a 8 y a 6: el mismo preproceso responde NO de dos maneras distintas."
      controls={
        <>
          <Slider label="Parámetro k" value={k0} min={5} max={11} step={1} onChange={(x) => setK0(Math.round(x))} format={(x) => String(Math.round(x))} />
        </>
      }
      readouts={
        <>
          <Readout label="$k$ restante" value={String(kNow)} emphasis />
          <Readout label="Vértices vivos" value={`${liveV} de ${g.names.length}`} />
          <Readout label="Aristas vivas" value={`${liveEdges.length} de ${g.edges.length}`} />
          <Readout label="Forzados por la regla 1" value={st.forced.length ? st.forced.map((v) => g.names[v]).join(', ') : 'ninguno'} color={C_FORCED} />
          {checkStep && <Readout label="Cota del núcleo: aristas $\le k^2$" value={`${checkStep.m} ≤ ${checkStep.k * checkStep.k}?  ${checkStep.ok ? 'sí' : 'no'}`} />}
          {inSearch && <Readout label="Nodos del árbol de búsqueda" value={`${treeNodes.length} (máximo ${2 ** (maxDepth + 1) - 1})`} color={C_SEARCH} />}
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Grafo para vertex cover durante la kernelización" style={{ display: 'block' }}>
          {g.edges.map(([u, v], i) => {
            const live = st.alive[u] && st.alive[v];
            const coveredBySearch = live && (searchChosen.has(u) || searchChosen.has(v));
            const coveredFinal = finalCover && (finalCover.has(u) || finalCover.has(v));
            return (
              <line
                key={i}
                x1={P[u][0]}
                y1={P[u][1]}
                x2={P[v][0]}
                y2={P[v][1]}
                stroke={live ? (coveredBySearch ? C_SEARCH : 'var(--ink-2)') : coveredFinal ? C_FORCED : 'var(--ink-3)'}
                strokeWidth={live ? 1.8 : 1}
                strokeDasharray={coveredBySearch ? '4 3' : undefined}
                opacity={live ? 0.9 : 0.16}
              />
            );
          })}
          {g.names.map((nm, i) => {
            const alive = st.alive[i];
            const forced = forcedSet.has(i);
            const chosen = searchChosen.has(i) || (finalCover?.has(i) && !forced);
            const isCurrent = (step.type === 'high' && step.v === i) || (curNode && curNode.pick === i);
            const isoNow = step.type === 'iso' && step.vs.includes(i);
            const r = vr(i);
            const fill = forced ? C_FORCED : chosen ? C_SEARCH : alive && kernelPhase ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : 'var(--viz-surface)';
            const stroke = forced ? C_FORCED : chosen ? C_SEARCH : alive ? (kernelPhase ? C_KERNEL : 'var(--ink-2)') : 'var(--ink-3)';
            return (
              <g key={i} opacity={alive || forced || isoNow ? 1 : 0.22}>
                {isCurrent && <circle cx={P[i][0]} cy={P[i][1]} r={r + 6} fill="none" stroke="var(--accent)" strokeWidth={2.2} />}
                {isoNow && <circle cx={P[i][0]} cy={P[i][1]} r={r + 4} fill="none" stroke="var(--accent)" strokeWidth={1.4} strokeDasharray="2 2" />}
                <circle cx={P[i][0]} cy={P[i][1]} r={r} fill={fill} stroke={stroke} strokeWidth={g.kind[i] === 'leaf' || g.kind[i] === 'iso' ? 1.2 : 1.8} />
                {nm && (
                  <text x={P[i][0]} y={px(P[i][1] + 3.8)} textAnchor="middle" style={{ ...txt, fontSize: narrow ? 9.5 : 11, fontWeight: 700, fill: forced || chosen ? 'var(--ink-inverse)' : 'var(--ink)', pointerEvents: 'none' }}>
                    {nm}
                  </text>
                )}
              </g>
            );
          })}
          {step.type === 'high' && (
            <Tag at={[P[step.v][0], P[step.v][1] + (P[step.v][1] < H / 2 ? 1 : -1) * (narrow ? 64 : 76)]} color={C_FORCED} size={narrow ? 10.5 : 11.5}>
              {`grado ${step.deg} > ${step.k + 1}`}
            </Tag>
          )}
          <Tag at={[W / 2, H - 8]} size={narrow ? 10.5 : 11.5} color="var(--ink-2)" weight={500}>
            {`k restante = ${kNow}`}
          </Tag>
        </svg>
        <Player
          stepper={stepper}
          label={(i) => {
            const x = steps[Math.min(i, steps.length - 1)];
            return x.type === 'node' ? 'búsqueda' : x.type === 'done' ? 'fin' : x.type === 'check' ? 'cota' : x.type === 'start' ? 'inicio' : 'reglas';
          }}
        />
        {treeH > 0 && (
          <>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.1rem' }}>
              Árbol de búsqueda acotado sobre el núcleo (profundidad ≤ {maxDepth})
            </div>
            <svg width={W} height={treeH} role="img" aria-label="Árbol de búsqueda sobre el núcleo" style={{ display: 'block' }}>
              {Array.from({ length: maxDepth + 1 }, (_, d) => (
                <line key={d} x1={4} x2={W - 4} y1={px(14 + d * levelH)} y2={px(14 + d * levelH)} stroke="var(--viz-grid)" strokeDasharray="2 4" />
              ))}
              {treeNodes.map((x) => {
                if (x.parent < 0) return null;
                const p = nodeById.get(x.parent)!;
                const a = tpos(p.id, p.depth);
                const b = tpos(x.id, x.depth);
                return <line key={`e${x.id}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--ink-3)" strokeWidth={1.3} />;
              })}
              {treeNodes.map((x) => {
                const at = tpos(x.id, x.depth);
                const c = x.status === 'success' ? C_OK : x.status === 'fail' ? C_FAIL : C_SEARCH;
                const isCur = curNode && curNode.id === x.id;
                return (
                  <g key={`n${x.id}`}>
                    {isCur && <circle cx={at[0]} cy={at[1]} r={13} fill="none" stroke="var(--accent)" strokeWidth={2} />}
                    <circle cx={at[0]} cy={at[1]} r={narrow ? 8 : 9} fill="var(--viz-surface)" stroke={c} strokeWidth={2} />
                    <text x={at[0]} y={px(at[1] + 3.6)} textAnchor="middle" style={{ ...txt, fontSize: 10, fontWeight: 700, fill: 'var(--ink)' }}>
                      {x.parent < 0 ? '·' : g.names[x.pick]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </>
        )}
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: 'forzado por grado > k', color: C_FORCED, kind: 'dot' },
              { label: 'núcleo', color: C_KERNEL, kind: 'dot' },
              { label: 'elegido por la búsqueda', color: C_SEARCH, kind: 'dot' },
              { label: 'rama que falla', color: C_FAIL, kind: 'dot' },
              { label: 'solución', color: C_OK, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}


export default function VertexCoverKernel({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <VertexCoverKernelEnglish /> : <VertexCoverKernelSpanish />;
}
