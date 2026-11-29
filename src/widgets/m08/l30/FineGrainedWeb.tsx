import FineGrainedWebEnglish from './FineGrainedWeb.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Select, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import { px, type P2 } from './lib';

/*
  Interactivo 3 de m08-l30: «La red de reducciones de grano fino».
  Pregunta: si mañana alguien encontrara un algoritmo sustancialmente más rápido para uno de estos problemas
  polinómicos, ¿qué otros caerían con él y qué conjetura quedaría refutada?
  Once problemas en tres familias (SETH, 3SUM y APSP) unidos por reducciones finas. Una flecha A → B significa que
  un algoritmo rápido para B da uno rápido para A (B hereda la dificultad de A). Al pulsar un problema se iluminan
  todos los que caerían con él; al pulsar una flecha se explica la idea de la reducción y la conjetura que la sostiene.
*/

type Fam = 'seth' | 'sum' | 'apsp' | 'both';
interface PNode {
  id: string;
  label: string;
  fam: Fam;
  wide: P2;
  narrow: P2;
  upper: string;
  lower: string;
  about: string;
}
interface PEdge {
  from: string;
  to: string;
  equiv?: boolean;
  title: string;
  idea: string;
}

const FAM_COLOR: Record<Fam, string> = { seth: 'var(--viz-2)', sum: 'var(--viz-3)', apsp: 'var(--viz-7)', both: 'var(--viz-5)' };
const ROOTS: Record<string, string> = { sat: 'SETH', tsum: 'la conjetura 3SUM', apsp: 'la conjetura APSP' };

const NODES: PNode[] = [
  {
    id: 'sat',
    label: 'CNF-SAT',
    fam: 'seth',
    wide: [95, 62],
    narrow: [0.5, 0.075],
    upper: '$2^{(1 - \\Theta(1/k))n}$ para $k$-SAT',
    lower: 'SETH: ninguno $\\bigO(2^{(1-\\eps)n})$ para todo $k$',
    about: 'Satisfacibilidad con $n$ variables y $m$ cláusulas. Los mejores algoritmos para $k$-SAT (PPZ, PPSZ) ganan una fracción del exponente que se desvanece cuando $k$ crece. Es la raíz de la familia: SETH afirma que ese desvanecimiento es inevitable.',
  },
  {
    id: 'ov',
    label: 'Vectores ortogonales',
    fam: 'seth',
    wide: [95, 142],
    narrow: [0.5, 0.19],
    upper: '$n^{2 - 1/\\bigO(\\log c)}$ con $d = c\\log n$',
    lower: '$n^{2-o(1)}$ bajo SETH',
    about: 'Dados $n$ vectores de $\\{0,1\\}^d$, ¿hay dos con producto escalar nulo? Probar todos los pares cuesta $\\bigO(n^2 d)$; el mejor algoritmo conocido (Abboud, Williams y Yu, 2015) solo gana un exponente que tiende a 2 cuando $c$ crece. Es el cuello de botella por el que pasa casi toda la familia SETH.',
  },
  {
    id: 'edit',
    label: 'Edición',
    fam: 'seth',
    wide: [48, 252],
    narrow: [0.17, 0.33],
    upper: '$\\bigO(n^2)$ salvo factores logarítmicos',
    lower: '$n^{2-o(1)}$ bajo SETH',
    about: 'Distancia de edición entre dos cadenas de longitud $n$: la programación dinámica de Wagner y Fischer es cuadrática y desde Masek y Paterson (1980) solo se han ganado factores logarítmicos. Backurs e Indyk (2015) explicaron por qué.',
  },
  {
    id: 'lcs',
    label: 'LCS',
    fam: 'seth',
    wide: [118, 322],
    narrow: [0.5, 0.385],
    upper: '$\\bigO(n^2)$ salvo factores logarítmicos',
    lower: '$n^{2-o(1)}$ bajo SETH, incluso con alfabeto binario',
    about: 'Subsecuencia común más larga de dos cadenas. Misma historia que la edición: programación dinámica cuadrática, mejoras logarítmicas y una cota condicional de Abboud, Backurs y Vassilevska Williams (2015) y de Bringmann y Künnemann (2015).',
  },
  {
    id: 'diam',
    label: 'Diámetro',
    fam: 'seth',
    wide: [178, 232],
    narrow: [0.83, 0.33],
    upper: '$\\bigO(nm)$: una BFS por vértice',
    lower: 'distinguir 2 de 3 cuesta $m^{2-o(1)}$ bajo SETH',
    about: 'Diámetro de un grafo disperso no ponderado con $m$ aristas. Roditty y Vassilevska Williams (2013): incluso una aproximación mejor que $3/2$ en tiempo $\\bigO(m^{2-\\eps})$ refutaría SETH.',
  },
  {
    id: 'tsum',
    label: '3SUM',
    fam: 'sum',
    wide: [300, 62],
    narrow: [0.27, 0.53],
    upper: '$n^2 (\\log\\log n)^{\\bigO(1)}/\\log^2 n$ (Chan, 2018)',
    lower: 'conjetura 3SUM: ninguno $\\bigO(n^{2-\\eps})$',
    about: 'Dados $n$ enteros, ¿suman cero tres de ellos? Ordenar y recorrer con dos punteros da $\\bigO(n^2)$; los mejores algoritmos solo ganan factores polilogarítmicos. Raíz de la familia geométrica.',
  },
  {
    id: 'col',
    label: 'Puntos alineados',
    fam: 'sum',
    wide: [262, 192],
    narrow: [0.27, 0.665],
    upper: '$\\bigO(n^2)$ con el arreglo dual',
    lower: '$n^{2-o(1)}$ bajo la conjetura 3SUM',
    about: '¿Hay tres puntos alineados entre $n$ puntos del plano? Gajentaan y Overmars (1995) definieron la clase de los problemas 3SUM-difíciles con este y otros muchos problemas de geometría computacional.',
  },
  {
    id: 'zt',
    label: 'Triángulo de peso 0',
    fam: 'both',
    wide: [400, 318],
    narrow: [0.42, 0.9],
    upper: '$\\bigO(n^3)$',
    lower: '$n^{3-o(1)}$ bajo 3SUM y también bajo APSP',
    about: 'En un grafo con pesos enteros, ¿hay un triángulo de peso total exactamente 0? Es el punto donde se tocan dos familias: un algoritmo $\\bigO(n^{3-\\eps})$ refutaría a la vez la conjetura 3SUM y la conjetura APSP.',
  },
  {
    id: 'apsp',
    label: 'APSP',
    fam: 'apsp',
    wide: [500, 150],
    narrow: [0.73, 0.64],
    upper: '$n^3/2^{\\Omega(\\sqrt{\\log n})}$ (Williams, 2014)',
    lower: 'conjetura APSP: ninguno $\\bigO(n^{3-\\eps})$',
    about: 'Caminos mínimos entre todos los pares con pesos enteros polinómicos. Floyd-Warshall es cúbico y el mejor algoritmo conocido gana un factor subpolinómico, mayor que cualquier potencia de $\\log n$ pero menor que cualquier $n^{\\eps}$.',
  },
  {
    id: 'mp',
    label: 'Producto (min, +)',
    fam: 'apsp',
    wide: [508, 62],
    narrow: [0.73, 0.53],
    upper: '$\\bigO(n^3)$ salvo el mismo factor',
    lower: 'equivalente a APSP',
    about: 'El producto de matrices en el semianillo tropical, $C_{ij} = \\min_k (A_{ik} + B_{kj})$. Elevar al cuadrado la matriz de distancias $\\lceil \\log_2 n\\rceil$ veces da APSP, y un grafo tripartito convierte un producto en un APSP.',
  },
  {
    id: 'neg',
    label: 'Triángulo negativo',
    fam: 'apsp',
    wide: [478, 240],
    narrow: [0.73, 0.75],
    upper: '$\\bigO(n^3)$',
    lower: 'equivalente a APSP en sentido subcúbico',
    about: '¿Tiene el grafo un triángulo de peso total negativo? Parece mucho más fácil que calcular todas las distancias, pero Vassilevska Williams y Williams (2010) demostraron que es equivalente: un algoritmo $\\bigO(n^{3-\\eps})$ para uno da otro para el otro.',
  },
];

const EDGES: PEdge[] = [
  {
    from: 'sat',
    to: 'ov',
    title: 'CNF-SAT → vectores ortogonales (Williams, 2005)',
    idea: 'Parte las $n$ variables en dos mitades y enumera las $2^{n/2}$ asignaciones de cada una. Cada asignación parcial es un vector con una coordenada por cláusula: 0 si la satisface, 1 si no. Un par ortogonal es una pareja de mitades que satisface todas las cláusulas. Con $N = 2^{n/2}$ y $d = m$, un algoritmo $\\bigO(N^{2-\\eps}\\operatorname{poly}(d))$ para OV resolvería CNF-SAT en $2^{(1-\\eps/2)n}\\operatorname{poly}(m)$ y refutaría SETH. Es meet-in-the-middle.',
  },
  {
    from: 'ov',
    to: 'edit',
    title: 'OV → distancia de edición (Backurs e Indyk, 2015)',
    idea: 'Cada vector se traduce en una cadena hecha de bloques, uno por coordenada, diseñados para que alinear los bloques de dos vectores cueste un poco menos exactamente cuando son ortogonales. Las cadenas de todos los vectores se concatenan con relleno que obliga a alinear vectores contra vectores. La distancia total queda por debajo de un umbral calculable si y solo si hay un par ortogonal, y las cadenas miden $n\\operatorname{poly}(d)$. Un $\\bigO(n^{2-\\eps})$ para la edición daría uno para OV.',
  },
  {
    from: 'ov',
    to: 'lcs',
    title: 'OV → LCS (Abboud, Backurs, Vassilevska Williams; Bringmann y Künnemann, 2015)',
    idea: 'La misma arquitectura de bloques que para la edición: gadgets de coordenada, gadgets de vector y un relleno que fuerza alineaciones vector a vector. Bringmann y Künnemann lo consiguen con alfabeto binario.',
  },
  {
    from: 'ov',
    to: 'diam',
    title: 'OV → diámetro (Roditty y Vassilevska Williams, 2013)',
    idea: 'Dos copias $A$ y $B$ de los vectores, un vértice por coordenada y dos vértices auxiliares $x$ (unido a todo $A$ y a todas las coordenadas) e $y$ (unido a todo $B$ y a todas las coordenadas), con $x$ unido a $y$. Un vector se une a las coordenadas donde tiene un 1. Todo par está a distancia 2, salvo $a \\in A$ y $b \\in B$ sin coordenada común, que quedan a distancia 3. Diámetro 3 si y solo si hay un par ortogonal, con $m = \\bigO(nd)$ aristas.',
  },
  {
    from: 'tsum',
    to: 'col',
    title: '3SUM → puntos alineados (Gajentaan y Overmars, 1995)',
    idea: 'Una reducción clásica: cada número $a$ se convierte en el punto $(a, a^3)$ de la cúbica. Para $a, b, c$ distintos, los tres puntos están alineados si y solo si $a + b + c = 0$, porque la igualdad de pendientes se factoriza como $(b - c)(a + b + c) = 0$.',
  },
  {
    from: 'tsum',
    to: 'zt',
    title: '3SUM → triángulo de peso 0 (Pătrașcu, 2010; Vassilevska Williams y Williams, 2013)',
    idea: 'Con hashing, la instancia de 3SUM se reparte en muchos subproblemas pequeños de una variante con estructura (la versión «convolución»), y cada uno se codifica como la búsqueda de un triángulo de peso exactamente cero en un grafo tripartito.',
  },
  {
    from: 'neg',
    to: 'zt',
    title: 'Triángulo negativo → triángulo de peso 0 (Vassilevska Williams y Williams, 2013)',
    idea: 'Un triángulo de peso negativo se localiza fijando los bits del peso de mayor a menor con un detector de triángulos de peso exacto, a costa de un factor polilogarítmico. Por eso el triángulo de peso 0 hereda la dificultad de APSP además de la de 3SUM.',
  },
  {
    from: 'apsp',
    to: 'mp',
    equiv: true,
    title: 'APSP ⇄ producto (min, +)',
    idea: 'En un sentido, $D^{(2^j)} = D^{(2^{j-1})} \\star D^{(2^{j-1})}$ con el producto (min, +), y $\\lceil\\log_2 n\\rceil$ productos dan todas las distancias. En el otro, el producto $A \\star B$ son las distancias de un grafo tripartito $I \\to K \\to J$ con pesos $A$ y $B$. Así que tienen el mismo exponente.',
  },
  {
    from: 'apsp',
    to: 'neg',
    equiv: true,
    title: 'APSP ⇄ triángulo negativo (Vassilevska Williams y Williams, 2010)',
    idea: 'Que encontrar un triángulo negativo es fácil si APSP lo es resulta inmediato. Lo sorprendente es el recíproco: con un detector de triángulos negativos se calcula el producto (min, +) entrada a entrada mediante búsquedas binarias simultáneas, y con un detector $\\bigO(n^{3-\\eps})$ el producto completo sale en $\\bigO(n^{3-\\eps/3})$.',
  },
];

const byId = new Map(NODES.map((n) => [n.id, n]));

/** problemas que caerían si `id` tuviera un algoritmo sustancialmente mejor: los que se reducen a él */
function fallsWith(id: string) {
  const out = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of EDGES) {
      if (out.has(e.to) && !out.has(e.from)) {
        out.add(e.from);
        changed = true;
      }
      if (e.equiv && out.has(e.from) && !out.has(e.to)) {
        out.add(e.to);
        changed = true;
      }
    }
  }
  return out;
}

const charW = 6.5;
const pillW = (s: string, narrow: boolean) => Math.round(s.length * (narrow ? 6.1 : charW) + (narrow ? 16 : 22));

/** punto del borde de una caja centrada en c (semiejes hw, hh) en la dirección de d */
function boxEdge(c: P2, hw: number, hh: number, d: P2): P2 {
  const tx = Math.abs(d[0]) > 1e-9 ? hw / Math.abs(d[0]) : Infinity;
  const ty = Math.abs(d[1]) > 1e-9 ? hh / Math.abs(d[1]) : Infinity;
  const t = Math.min(tx, ty);
  return [c[0] + d[0] * t, c[1] + d[1] * t];
}

function head(at: P2, dir: P2, size: number) {
  const bx = at[0] - dir[0] * size;
  const by = at[1] - dir[1] * size;
  const w = size * 0.55;
  return `${px(at[0])},${px(at[1])} ${px(bx - dir[1] * w)},${px(by + dir[0] * w)} ${px(bx + dir[1] * w)},${px(by - dir[0] * w)}`;
}

function FineGrainedWebSpanish() {
  const [sel, setSel] = useState<{ kind: 'node' | 'edge'; id: string }>({ kind: 'node', id: 'edit' });
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 280);
  const narrow = W < 470;
  const H = narrow ? 560 : 360;
  const pos = (n: PNode): P2 => (narrow ? [px(n.narrow[0] * W), px(n.narrow[1] * H)] : [px((n.wide[0] / 600) * W), n.wide[1]]);
  const ph = narrow ? 26 : 30;

  const selNode = sel.kind === 'node' ? byId.get(sel.id)! : null;
  const selEdge = sel.kind === 'edge' ? EDGES[Number(sel.id)] : null;
  const falls = useMemo(() => (selNode ? fallsWith(selNode.id) : new Set<string>()), [selNode]);
  const broken = [...falls].filter((x) => ROOTS[x]).map((x) => ROOTS[x]);

  const famBands = narrow
    ? [
        { fam: 'seth' as Fam, x: 4, y: 2, w: W - 8, h: H * 0.44, title: 'Familia SETH' },
        { fam: 'sum' as Fam, x: 4, y: H * 0.46, w: W * 0.47, h: H * 0.38, title: 'Familia 3SUM' },
        { fam: 'apsp' as Fam, x: W * 0.51, y: H * 0.46, w: W * 0.49 - 4, h: H * 0.38, title: 'Familia APSP' },
      ]
    : [
        { fam: 'seth' as Fam, x: 4, y: 2, w: W * 0.36, h: H - 4, title: 'Familia SETH' },
        { fam: 'sum' as Fam, x: W * 0.38, y: 2, w: W * 0.24, h: H * 0.72, title: 'Familia 3SUM' },
        { fam: 'apsp' as Fam, x: W * 0.64, y: 2, w: W * 0.36 - 4, h: H * 0.8, title: 'Familia APSP' },
      ];

  const edgeGeom = (e: PEdge) => {
    const a = byId.get(e.from)!;
    const b = byId.get(e.to)!;
    const pa = pos(a);
    const pb = pos(b);
    const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1;
    const d: P2 = [(pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L];
    const s = boxEdge(pa, pillW(a.label, narrow) / 2 + 3, ph / 2 + 3, d);
    const t = boxEdge(pb, pillW(b.label, narrow) / 2 + 3, ph / 2 + 3, [-d[0], -d[1]]);
    return { s, t, d };
  };

  const card = (() => {
    if (selEdge) return { title: selEdge.title, body: selEdge.idea };
    if (selNode) return { title: selNode.label === 'Edición' ? 'Distancia de edición' : selNode.label, body: selNode.about };
    return null;
  })();

  return (
    <Widget
      onReset={() => setSel({ kind: 'node', id: 'edit' })}
      hint="Pulsa un problema para ver qué caería con él; pulsa una flecha para ver la idea de la reducción."
      controls={
        <>
          <Select
            label="Problema"
            value={selNode ? selNode.id : 'edge'}
            options={[...NODES.map((n) => ({ value: n.id, label: n.id === 'edit' ? 'Distancia de edición' : n.label })), ...(selEdge ? [{ value: 'edge', label: 'una reducción' }] : [])]}
            onChange={(v) => v !== 'edge' && setSel({ kind: 'node', id: v })}
          />
          <Select
            label="Reducción"
            value={selEdge ? sel.id : 'none'}
            options={[{ value: 'none', label: 'Ninguna (elige una flecha)' }, ...EDGES.map((e, i) => ({ value: String(i), label: `${byId.get(e.from)!.label} ${e.equiv ? '⇄' : '→'} ${byId.get(e.to)!.label}` }))]}
            onChange={(v) => v !== 'none' && setSel({ kind: 'edge', id: v })}
          />
        </>
      }
      readouts={
        selNode ? (
          <>
            <Readout label="Mejor algoritmo conocido" value="" />
            <div style={{ font: '500 0.82rem var(--font-sans)', color: 'var(--ink)', margin: '-0.35rem 0 0.2rem 0' }}>
              <RichText text={selNode.upper} />
            </div>
            <Readout label="Cota inferior condicional" value="" />
            <div style={{ font: '500 0.82rem var(--font-sans)', color: 'var(--ink)', margin: '-0.35rem 0 0.2rem 0' }}>
              <RichText text={selNode.lower} />
            </div>
            <Readout label="Otros problemas que caerían" value={String(Math.max(0, falls.size - 1))} emphasis />
            <Callout tone={broken.length ? 'warn' : 'info'}>
              <RichText
                text={
                  broken.length
                    ? `Un algoritmo sustancialmente más rápido para este problema refutaría ${broken.join(' y ')}.`
                    : 'Un algoritmo rápido para este problema no refutaría ninguna de las tres conjeturas: hereda la dificultad de 3SUM (la flecha va de 3SUM hacia él), pero no se conoce ninguna reducción en sentido contrario.'
                }
              />
            </Callout>
          </>
        ) : selEdge ? (
          <>
            <Readout label="Sentido" value={selEdge.equiv ? 'equivalencia' : 'reducción fina'} />
            <Callout tone="info">
              <RichText text={selEdge.equiv ? 'Las dos direcciones funcionan: los dos problemas tienen el mismo exponente.' : `Un algoritmo rápido para «${byId.get(selEdge.to)!.label}» daría uno para «${byId.get(selEdge.from)!.label}». La dificultad viaja en el sentido de la flecha.`} />
            </Callout>
          </>
        ) : null
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Red de reducciones de grano fino entre problemas polinómicos" style={{ display: 'block' }}>
          {famBands.map((b) => (
            <g key={b.fam}>
              <rect x={px(b.x)} y={px(b.y)} width={px(b.w)} height={px(b.h)} rx={10} fill={FAM_COLOR[b.fam]} opacity={0.06} />
              <text x={px(b.x + 10)} y={px(b.y + 16)} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 650, fill: FAM_COLOR[b.fam], letterSpacing: '0.02em' }}>
                {b.title}
              </text>
            </g>
          ))}
          {EDGES.map((e, i) => {
            const { s, t, d } = edgeGeom(e);
            const active = selEdge === e;
            const inFall = selNode && falls.has(e.from) && falls.has(e.to);
            const color = active ? 'var(--accent)' : inFall ? 'var(--ink)' : 'var(--ink-3)';
            const wdt = active ? 3 : inFall ? 2.2 : 1.4;
            const hs = 7 + wdt;
            const tEnd: P2 = [t[0] - d[0] * hs * 0.7, t[1] - d[1] * hs * 0.7];
            const sStart: P2 = e.equiv ? [s[0] + d[0] * hs * 0.7, s[1] + d[1] * hs * 0.7] : s;
            return (
              <g
                key={i}
                style={{ cursor: 'pointer' }}
                role="button"
                tabIndex={0}
                aria-label={`reducción ${e.title}`}
                onClick={() => setSel({ kind: 'edge', id: String(i) })}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    setSel({ kind: 'edge', id: String(i) });
                  }
                }}
              >
                <line x1={px(s[0])} y1={px(s[1])} x2={px(t[0])} y2={px(t[1])} stroke="transparent" strokeWidth={16} />
                {active && <line x1={px(s[0])} y1={px(s[1])} x2={px(t[0])} y2={px(t[1])} stroke="var(--accent)" strokeWidth={10} opacity={0.18} strokeLinecap="round" />}
                <line x1={px(sStart[0])} y1={px(sStart[1])} x2={px(tEnd[0])} y2={px(tEnd[1])} stroke={color} strokeWidth={wdt} strokeLinecap="round" />
                <polygon points={head(t, d, hs)} fill={color} />
                {e.equiv && <polygon points={head(s, [-d[0], -d[1]], hs)} fill={color} />}
              </g>
            );
          })}
          {NODES.map((n) => {
            const c = pos(n);
            const w = pillW(n.label, narrow);
            const isSel = selNode?.id === n.id;
            const inFall = falls.has(n.id);
            const col = FAM_COLOR[n.fam];
            return (
              <g
                key={n.id}
                style={{ cursor: 'pointer' }}
                role="button"
                tabIndex={0}
                aria-label={`problema ${n.label}`}
                onClick={() => setSel({ kind: 'node', id: n.id })}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    setSel({ kind: 'node', id: n.id });
                  }
                }}
              >
                {isSel && <rect x={px(c[0] - w / 2 - 4)} y={px(c[1] - ph / 2 - 4)} width={w + 8} height={ph + 8} rx={(ph + 8) / 2} fill="none" stroke="var(--accent)" strokeWidth={2} />}
                <rect
                  x={px(c[0] - w / 2)}
                  y={px(c[1] - ph / 2)}
                  width={w}
                  height={ph}
                  rx={ph / 2}
                  fill={isSel ? col : inFall ? `color-mix(in srgb, ${col} 28%, var(--viz-surface))` : 'var(--viz-surface)'}
                  stroke={col}
                  strokeWidth={inFall ? 2.2 : 1.5}
                />
                <text
                  x={c[0]}
                  y={px(c[1] + 4)}
                  textAnchor="middle"
                  style={{ fontFamily: 'var(--font-sans)', fontSize: narrow ? 11 : 12, fontWeight: 650, fill: isSel ? 'var(--ink-inverse)' : 'var(--ink)', pointerEvents: 'none' }}
                >
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: 'A → B: un algoritmo rápido para B da uno para A', color: 'var(--ink-3)', kind: 'arrow' },
              { label: 'caería con el seleccionado', color: 'var(--ink)', kind: 'line' },
            ]}
          />
        </div>
        {card && (
          <div
            style={{
              marginTop: '0.5rem',
              padding: '0.6rem 0.75rem',
              borderRadius: 8,
              border: '1px solid var(--line)',
              background: 'var(--surface-2)',
              font: '400 0.86rem/1.5 var(--font-sans)',
              color: 'var(--ink)',
              minHeight: narrow ? 150 : 110,
            }}
          >
            <div style={{ fontWeight: 650, marginBottom: '0.25rem' }}>
              <RichText text={card.title} />
            </div>
            <RichText text={card.body} />
          </div>
        )}
      </div>
    </Widget>
  );
}


export default function FineGrainedWeb({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <FineGrainedWebEnglish /> : <FineGrainedWebSpanish />;
}
