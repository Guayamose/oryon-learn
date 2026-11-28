import type { Locale } from '@/lib/i18n';
import { NODE_EN, EDGE_EN, demoEn } from './reductionTreeEn';
import { useMemo, useState } from 'react';
import { Widget, Select, Toggle, Button, Readout, Legend, Callout, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { NODES, EDGES, P_PROBLEMS, px, type TNode } from './lib';

/*
  Interactivo 3 de m08-l28: el árbol de reducciones de Karp.
  Pregunta: ¿de qué problema conocido se parte para demostrar que otro es NP-completo, y qué se construye?
  El lector recorre el árbol (los 21 problemas de Karp más cuatro de la lección), pulsa un problema para ver la
  reducción que lo alcanza desde su padre (gadget, correspondencia de soluciones, tamaño y un ejemplo calculado) y la
  cadena completa desde SAT. También puede proponer su propio problema: elige el origen y marca qué ha demostrado; el
  árbol solo lo acepta como NP-completo si el origen lo es y la prueba está completa.
*/

interface LNode extends TNode {
  added?: boolean;
  inP?: boolean;
  checks?: boolean[];
}

const CHECKS = [
  'El problema nuevo está en NP (hay certificado verificable en tiempo polinómico)',
  'La función $f$ se calcula en tiempo polinómico',
  'Si $x$ es positiva en el origen, $f(x)$ lo es en el destino',
  'Si $f(x)$ es positiva en el destino, $x$ lo es en el origen',
];
const SHORT = ['pertenencia a NP', 'cálculo en tiempo polinómico', 'dirección «origen ⇒ destino»', 'dirección «destino ⇒ origen»'];

export default function ReductionTree({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const short = locale === 'en' ? ['NP membership', 'polynomial-time computation', '“source ⇒ target” direction', '“target ⇒ source” direction'] : SHORT;
  const checksText = locale === 'en' ? ['The new problem is in NP (a certificate can be verified in polynomial time)', 'The function $f$ is computable in polynomial time', 'If $x$ is positive in the source, $f(x)$ is positive in the target', 'If $f(x)$ is positive in the target, $x$ is positive in the source'] : CHECKS;
  const pLabel = (id: string, fallback: string) => locale === 'en' ? ({ p2sat: '2-SAT', pmatch: 'Bipartite matching', psp: 'Shortest paths', pmst: 'Minimum spanning tree', pflow: 'Maximum flow' } as Record<string, string>)[id] ?? fallback : fallback;
  const [sel, setSel] = useState('indep');
  const [added, setAdded] = useState<LNode[]>([]);
  const [counter, setCounter] = useState(1);
  const [name, setName] = useState(tr('Mi problema', 'My problem'));
  const [origin, setOrigin] = useState('vc');
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false]);
  const [wrapRef, W] = useWidth<HTMLDivElement>(700, 280);
  const narrow = useNarrow();
  const wide = W >= 620;

  const usedP = P_PROBLEMS.filter((p) => added.some((a) => a.parent === p.id));
  const all: LNode[] = useMemo(
    () => [
      ...(NODES as LNode[]).map((n) => locale === 'en' && NODE_EN[n.id] ? { ...n, label: NODE_EN[n.id][0], name: NODE_EN[n.id][1], def: NODE_EN[n.id][2] } : n),
      ...usedP.map((p) => ({ id: p.id, label: pLabel(p.id, p.label), name: `${pLabel(p.id, p.label)} (${tr('en P', 'in P')})`, parent: null, inP: true, def: tr('Problema resoluble en tiempo polinómico.', 'Problem solvable in polynomial time.') }) as LNode),
      ...added,
    ],
    [added, locale],
  );
  const byId = useMemo(() => new Map(all.map((n) => [n.id, n])), [all]);

  const proved = (id: string): boolean => {
    const n = byId.get(id);
    if (!n || n.inP) return false;
    if (!n.added) return true;
    return !!n.checks && n.checks.every(Boolean) && proved(n.parent as string);
  };

  // filas en preorden
  const rows = useMemo(() => {
    const out: { n: LNode; depth: number; parentRow: number }[] = [];
    const walk = (n: LNode, depth: number, pr: number) => {
      const idx = out.length;
      out.push({ n, depth, parentRow: pr });
      for (const c of all.filter((x) => x.parent === n.id)) walk(c, depth + 1, idx);
    };
    for (const root of all.filter((n) => n.parent === null)) walk(root, 0, -1);
    return out;
  }, [all]);

  const chain = useMemo(() => {
    const ids: string[] = [];
    let cur: LNode | undefined = byId.get(sel);
    while (cur) {
      ids.unshift(cur.id);
      cur = cur.parent ? byId.get(cur.parent) : undefined;
    }
    return ids;
  }, [sel, byId]);

  const node = byId.get(sel) ?? byId.get('sat')!;
  const parent = node.parent ? byId.get(node.parent) : undefined;
  const originalEdge = !node.added ? EDGES[node.id] : undefined;
  const translatedEdge = locale === 'en' ? EDGE_EN[node.id] : undefined;
  const edge = originalEdge && translatedEdge ? { ...originalEdge, idea: translatedEdge[0], map: translatedEdge[1], size: translatedEdge[2], where: translatedEdge[3] } : originalEdge;
  const originalDemo = edge?.demo?.();
  const demo = originalDemo && locale === 'en' ? demoEn(node.id, originalDemo) : originalDemo;

  // ---------- geometría del árbol ----------
  const rowH = narrow ? 25 : 27;
  const indent = narrow ? 15 : 21;
  const r = narrow ? 6 : 6.5;
  const left = 14;
  const treeW = wide ? Math.min(W * 0.46, 380) : W;
  const H = rows.length * rowH + 10;
  const cx = (d: number) => px(left + d * indent + r);
  const cy = (i: number) => px(6 + i * rowH + rowH / 2);
  const developed = (id: string) => !!EDGES[id]?.where.startsWith('Sección');

  // ---------- formulario ----------
  const originNode = byId.get(origin);
  const originIsP = P_PROBLEMS.some((p) => p.id === origin);
  const originProved = originIsP ? false : proved(origin);
  const missing = short.filter((_, k) => !checks[k]);
  let vTone: 'info' | 'good' | 'warn' = 'info';
  let vText = '';
  if (originIsP) {
    vTone = 'warn';
    vText = locale === 'en' ? `Source in P: even a perfect construction would prove that your problem is “at least as hard as ${pLabel(origin, P_PROBLEMS.find((p) => p.id === origin)!.label)}”, which is solvable in polynomial time. It says nothing about NP-hardness (unless P = NP).` : `Origen en P: aunque tu construcción fuera perfecta, probaría que tu problema es «al menos tan difícil como ${P_PROBLEMS.find((p) => p.id === origin)!.label}», que se resuelve en tiempo polinómico. No demuestra nada sobre NP-dificultad (salvo que P = NP).`;
  } else if (!originProved) {
    vTone = 'warn';
    vText = tr('El origen elegido aún no está probado NP-completo, así que la cadena no llega a SAT. Completa primero esa prueba.', 'The chosen source has not yet been proven NP-complete, so the chain does not reach SAT. Complete that proof first.');
  } else if (checks[2] && !checks[3]) {
    vTone = 'warn';
    vText = tr('Solo has probado una dirección. El error clásico: «si la fórmula es satisfacible, hay solución» no basta; hace falta también el recíproco, que de una solución del destino se recupera una del origen.', 'You have proved only one direction. The classic mistake: “if the formula is satisfiable, there is a solution” is not enough; you also need the converse, recovering a source solution from a target solution.');
  } else if (missing.length) {
    vTone = 'info';
    vText = locale === 'en' ? `Still needed: ${missing.join('; ')}. Without this, the reduction remains a proposal and the node is drawn with a dashed outline.` : `Te falta: ${missing.join('; ')}. Sin eso, la reducción queda como propuesta y el nodo se dibuja discontinuo.`;
  } else {
    vTone = 'good';
    vText = locale === 'en' ? `Complete proof from an NP-complete source: “${name.trim() || 'your problem'}” is NP-complete. The composed chain of polynomial reductions connects it to SAT.` : `Prueba completa desde un origen NP-completo: «${name.trim() || 'tu problema'}» es NP-completo. La cadena de reducciones polinómicas, compuesta, lo une con SAT.`;
  }

  const addNode = () => {
    const id = `u${counter}`;
    const nm = (name.trim() || tr('Mi problema', 'My problem')).slice(0, 40);
    setAdded([...added, { id, label: nm.length > 18 ? `${nm.slice(0, 17)}…` : nm, name: nm, parent: origin, added: true, checks: [...checks], def: tr('Problema propuesto por ti.', 'Problem proposed by you.') }]);
    setCounter(counter + 1);
    setSel(id);
    setChecks([false, false, false, false]);
  };
  const removeLast = () => {
    const last = added[added.length - 1];
    if (!last) return;
    setAdded(added.slice(0, -1));
    if (sel === last.id) setSel(last.parent ?? 'sat');
  };
  const reset = () => {
    setSel('indep');
    setAdded([]);
    setCounter(1);
    setName(tr('Mi problema', 'My problem'));
    setOrigin('vc');
    setChecks([false, false, false, false]);
  };

  const fieldStyle = { margin: '0 0 0.55rem', font: '400 0.88rem/1.5 var(--font-sans)', color: 'var(--ink)' } as const;
  const labStyle = { font: '700 0.72rem var(--font-sans)', letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--ink-3)', margin: '0 0 0.1rem' } as const;

  const tree = (
    <div style={{ minWidth: 0 }}>
      <svg width={treeW} height={H} role="group" aria-label={tr("Árbol de reducciones: cada problema cuelga del problema desde el que se reduce", "Reduction tree: each problem branches from the problem reduced to it")} style={{ display: 'block', maxWidth: '100%' }}>
        {rows.map(({ depth, parentRow, n }, i) => {
          if (parentRow < 0) return null;
          const onChain = chain.includes(n.id) && chain.includes(n.parent as string);
          return (
            <path
              key={`e${n.id}`}
              d={`M ${cx(rows[parentRow].depth)} ${px(cy(parentRow) + r)} V ${cy(i)} H ${px(cx(depth) - r)}`}
              fill="none"
              stroke={onChain ? VIZ(1) : 'var(--ink-3)'}
              strokeWidth={onChain ? 2.6 : 1.2}
              opacity={onChain ? 1 : 0.55}
              strokeDasharray={n.added && !proved(n.id) ? '4 3' : undefined}
            />
          );
        })}
        {rows.map(({ n, depth }, i) => {
          const x = cx(depth);
          const y = cy(i);
          const isSel = n.id === sel;
          const dev = developed(n.id);
          const ok = proved(n.id);
          const stroke = n.inP ? 'var(--ink-3)' : n.added ? (ok ? VIZ(3) : VIZ(4)) : n.extra ? VIZ(7) : VIZ(1);
          const fill = isSel ? `color-mix(in srgb, ${stroke} 38%, var(--viz-surface))` : dev ? `color-mix(in srgb, ${stroke} 20%, var(--viz-surface))` : 'var(--viz-surface)';
          return (
            <g
              key={n.id}
              onClick={() => setSel(n.id)}
              role="button"
              tabIndex={0}
              aria-label={`${n.name}${isSel ? tr(', seleccionado', ', selected') : ''}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSel(n.id);
                }
              }}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <rect x={0} y={px(y - rowH / 2)} width={treeW} height={rowH} fill="transparent" />
              {n.extra ? (
                <rect x={px(x - r)} y={px(y - r)} width={2 * r} height={2 * r} rx={2.5} fill={fill} stroke={stroke} strokeWidth={isSel ? 2.8 : 1.7} />
              ) : (
                <circle cx={x} cy={y} r={r} fill={fill} stroke={stroke} strokeWidth={isSel ? 2.8 : 1.7} strokeDasharray={n.added && !ok ? '3 2' : undefined} />
              )}
              <text x={px(x + r + 7)} y={y} dominantBaseline="central" style={{ font: `${isSel ? 700 : 600} ${narrow ? 11.5 : 12.5}px var(--font-sans)`, fill: n.inP ? 'var(--ink-3)' : 'var(--ink)' }}>
                {n.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );

  const detail = (
    <div style={{ minWidth: 0, padding: wide ? '0.2rem 0 0 0.2rem' : '0.4rem 0 0' }}>
      <div style={{ font: '700 0.98rem/1.35 var(--font-sans)', color: 'var(--ink)', marginBottom: '0.5rem' }}>
        {parent ? (
          <>
            <RichText text={`${parent.name} $\\le_p$ ${node.name}`} />
          </>
        ) : (
          <RichText text={node.name} />
        )}
      </div>
      <p style={labStyle}>{tr("El problema", "The problem")}</p>
      <div style={fieldStyle}>
        <RichText text={node.def} />
      </div>
      {edge && (
        <>
          <p style={labStyle}>{tr("Idea de la reducción", "Reduction idea")}</p>
          <div style={fieldStyle}>
            <RichText text={edge.idea} />
          </div>
          <p style={labStyle}>{tr("De solución a solución", "From solution to solution")}</p>
          <div style={fieldStyle}>
            <RichText text={edge.map} />
          </div>
          <p style={labStyle}>{tr("Tamaño de la instancia", "Instance size")}</p>
          <div style={fieldStyle}>
            <RichText text={edge.size} />
          </div>
          {demo && (
            <>
              <p style={labStyle}>{tr("Ejemplo calculado", "Calculated example")}</p>
              <div style={{ ...fieldStyle, padding: '0.4rem 0.6rem', background: 'var(--accent-softer)', borderLeft: '3px solid var(--accent)', borderRadius: 4 }}>
                <RichText text={demo} />
              </div>
            </>
          )}
          <p style={labStyle}>{tr("Dónde", "Where")}</p>
          <div style={fieldStyle}>
            <RichText text={edge.where} />
          </div>
        </>
      )}
      {node.id === 'sat' && (
        <div style={fieldStyle}>
          <RichText text={tr("Raíz del árbol. Todo lo demás cuelga de aquí por una cadena de reducciones polinómicas; pulsa cualquier nodo para ver la arista que lo une con su padre.", "Root of the tree. Everything else branches from here through a chain of polynomial reductions; select any node to see the edge connecting it to its parent.")} />
        </div>
      )}
      {node.added && (
        <div style={fieldStyle}>
          <RichText text={locale === 'en' ? `Proposed by you, with source **${parent?.name ?? '?'}**. ${node.checks!.every(Boolean) ? 'Proof marked complete.' : `Pending: ${short.filter((_, k) => !node.checks![k]).join('; ')}.`}` : `Propuesto por ti, con origen en **${parent?.name ?? '?'}**. ${node.checks!.every(Boolean) ? 'Prueba marcada como completa.' : `Pendiente: ${short.filter((_, k) => !node.checks![k]).join('; ')}.`}`} />
        </div>
      )}
      {node.inP && (
        <div style={fieldStyle}>
          <RichText text={tr("Este problema está en P: reducirlo a un problema nuevo no prueba que el nuevo sea difícil.", "This problem is in P: reducing it to a new problem does not prove that the new problem is hard.")} />
        </div>
      )}
    </div>
  );

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Pulsa un problema para ver su reducción desde el padre. Abajo puedes proponer un problema nuevo: elige el origen y marca lo que has demostrado.", "Select a problem to see its reduction from its parent. Below, propose a new problem: choose the source and mark what you have proved.")}
      controls={
        <>
          <label style={{ display: 'grid', gap: '0.2rem', alignSelf: 'start', alignContent: 'start', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
            {tr('Nombre de tu problema', 'Name your problem')}
            <input
              type="text"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              style={{ font: '400 0.9rem var(--font-sans)', padding: '0.3rem 0.5rem', borderRadius: 6, border: '1px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink)', minWidth: 0 }}
            />
          </label>
          <Select<string>
            label={tr("Reduces desde (origen)", "Reduce from (source)")}
            value={origin}
            onChange={setOrigin}
            options={[
              ...all.filter((n) => !n.inP).map((n) => ({ value: n.id, label: n.label })),
              ...P_PROBLEMS.map((p) => ({ value: p.id, label: `${pLabel(p.id, p.label)} (${tr('en P', 'in P')})` })),
            ]}
          />
          <div style={{ display: 'grid', gap: '0.1rem' }}>
            {checksText.map((c, k) => (
              <Toggle key={k} label={c.replace(/\$/g, '')} checked={checks[k]} onChange={(v) => setChecks(checks.map((x, q) => (q === k ? v : x)))} color={VIZ(3)} />
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={addNode} disabled={added.length >= 4}>
              {tr('Añadir al árbol', 'Add to the tree')}
            </Button>
            <Button onClick={removeLast} disabled={!added.length}>
              {tr('Quitar el último', 'Remove last')}
            </Button>
          </div>
          <Callout tone={vTone}>
            <RichText text={vText} />
          </Callout>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Seleccionado", "Selected")} value={node.name} />
          <Readout label={tr("Pasos desde SAT", "Steps from SAT")} value={node.inP || chain[0] !== 'sat' ? tr("no hay cadena", "no chain") : `${chain.length - 1}`} emphasis />
          <Readout label={tr("Cadena", "Chain")} value={chain.map((id) => byId.get(id)!.label).join(' → ')} />
          <Readout label={tr("Estado", "Status")} value={node.inP ? tr('en P', 'in P') : proved(node.id) ? tr("NP-completo", "NP-complete") : tr("sin probar", "unproven")} color={proved(node.id) ? VIZ(3) : VIZ(4)} />
          <Readout label={tr("Problemas en el árbol", "Problems in the tree")} value={`${NODES.length} + ${added.length} ${tr('tuyos', 'of yours')}`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? `${px(treeW)}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: wide ? '1rem' : '0.4rem', alignItems: 'start' }}>
          {tree}
          {detail}
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr("problema de Karp (1972)", "Karp problem (1972)"), color: VIZ(1), kind: 'dot' },
            { label: tr("añadido en la lección (cuadrado)", "added in the lesson (square)"), color: VIZ(7), kind: 'dot' },
            { label: tr("reducción desarrollada en la lección (relleno)", "reduction developed in the lesson (filled)"), color: VIZ(1), kind: 'area' },
            { label: tr("cadena hasta el seleccionado", "chain to selected problem"), color: VIZ(1), kind: 'line' },
            { label: tr("tuyo sin probar", "your unproven problem"), color: VIZ(4), kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
