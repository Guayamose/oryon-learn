import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, ControlGroup, Legend, num } from '@/widgets/kit';
import { sci, texPow } from './lib';

/*
  Interactivo 1 de m08-l03: explorador de árboles de recursión.
  Pregunta: ¿dónde se gasta el tiempo en T(n) = a T(n/b) + f(n): en las hojas, en todos los niveles o en la raíz?
  El lector fija a, b y f(n) = n^c (log n)^k. El esquema superior dibuja el árbol (opacidad de cada nodo = peso de su
  nivel) y las barras inferiores dan el coste de cada nivel a^i f(n/b^i) para n = b^L, hojas incluidas. Al mover c
  alrededor de log_b a, el peso pasa de las hojas a todos los niveles y a la raíz: los tres casos del teorema maestro.
*/

const C_HOJAS = 'var(--viz-5)';
const C_NIVEL = 'var(--viz-1)';

const PRESETS: { key: string; label: string; a: number; b: number; c: number; k: number }[] = [
  { key: 'merge', label: 'Mergesort', a: 2, b: 2, c: 1, k: 0 },
  { key: 'kara', label: 'Karatsuba', a: 3, b: 2, c: 1, k: 0 },
  { key: 'stras', label: 'Strassen', a: 7, b: 2, c: 2, k: 0 },
  { key: 'bin', label: 'Búsqueda binaria', a: 1, b: 2, c: 0, k: 0 },
  { key: 'c3', label: 'Raíz domina', a: 2, b: 2, c: 2, k: 0 },
];

interface Model {
  cstar: number;
  costs: number[]; // niveles 0..L-1 y luego las hojas
  total: number;
  maxIdx: number;
}

function build(a: number, b: number, c: number, k: number, L: number): Model {
  const cstar = Math.log(a) / Math.log(b);
  const costs: number[] = [];
  for (let i = 0; i < L; i++) {
    const m = Math.pow(b, L - i); // tamaño de cada subproblema del nivel i
    const logm = Math.log2(m);
    costs.push(Math.pow(a, i) * Math.pow(m, c) * Math.pow(logm, k));
  }
  costs.push(Math.pow(a, L)); // hojas, T(1) = 1
  const total = costs.reduce((s, v) => s + v, 0);
  let maxIdx = 0;
  costs.forEach((v, i) => {
    if (v > costs[maxIdx]) maxIdx = i;
  });
  return { cstar, costs, total, maxIdx };
}

type Regime = { caso: string; theta: string; nota: string | null };

function classify(a: number, b: number, c: number, k: number, cstar: number, en: boolean): Regime {
  const eq = Math.abs(c - cstar) < 1e-9;
  const cs = texPow(cstar, 3);
  const cc = texPow(c, 3);
  const lg = k === 0 ? '' : k === 1 ? '\\log n' : '\\frac{1}{\\log n}';
  if (!eq && c < cstar) return { caso: '1', theta: `\\Theta\\!\\left(n^{${cs}}\\right)`, nota: null };
  if (!eq) {
    const ftex = k === 0 ? `n^{${cc}}` : k === 1 ? `n^{${cc}} \\log n` : `\\frac{n^{${cc}}}{\\log n}`;
    const gam = k === 0 ? (en ? 'with $\\gamma = a/b^{c} < 1$' : 'con $\\gamma = a/b^{c} < 1$') : (en ? 'for large $n$, with any $\\gamma$ between $a/b^{c}$ and $1$' : 'para $n$ grande, con cualquier $\\gamma$ entre $a/b^{c}$ y $1$');
    return { caso: '3', theta: `\\Theta\\!\\left(${ftex}\\right)`, nota: en ? `Case 3: $f$ dominates and satisfies the regularity condition ${gam}.` : `Caso 3: $f$ domina y cumple la condición de regularidad ${gam}.` };
  }
  if (k === 0) return { caso: '2', theta: `\\Theta\\!\\left(n^{${cs}} \\log n\\right)`, nota: null };
  if (k === 1) return { caso: en ? '2 with k = 1' : '2 con k = 1', theta: `\\Theta\\!\\left(n^{${cs}} \\log^2 n\\right)`, nota: en ? 'Boundary with an extra $\\log n$ factor: extended case 2 with $k = 1$. Each level contributes a different logarithm, and their sum gives $\\log^2 n$, not $\\log n$.' : 'Frontera con un factor $\\log n$ de más: caso 2 en su forma extendida, con $k = 1$. Cada nivel aporta un logaritmo distinto y la suma da $\\log^2 n$, no $\\log n$.' };
  return { caso: en ? 'none' : 'ninguno', theta: `\\Theta\\!\\left(n^{${cs}} \\log\\log n\\right)`, nota: en ? 'Boundary with a $1/\\log n$ factor: the master theorem does not decide this case. Summing the levels gives $\\log\\log n$.' : 'Frontera con un factor $1/\\log n$: el teorema maestro no decide este caso. Sumar los niveles da $\\log\\log n$.' };
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export default function RecursionTreeExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(3);
  const [b, setB] = useState(2);
  const [c, setC] = useState(1);
  const [k, setK] = useState(0);
  const [L, setL] = useState(10);

  const m = useMemo(() => build(a, b, c, k, L), [a, b, c, k, L]);
  const reg = classify(a, b, c, k, m.cstar, en);
  const maxCost = m.costs[m.maxIdx];
  const rootShare = m.costs[0] / m.total;
  const leafShare = m.costs[L] / m.total;
  const ratio = a / Math.pow(b, c);

  // ------- esquema del árbol -------
  let D = 0;
  while (D < 3 && D < L && Math.pow(a, D + 1) <= 36) D++;
  const TW = 360;
  const rowH = 46;
  const TH = 22 + (D + 1) * rowH + 24;
  const levelNodes = (i: number) => Math.pow(a, i);
  const nodePos = (i: number, j: number) => {
    const n = levelNodes(i);
    return { x: r2(((j + 0.5) / n) * (TW - 16) + 8), y: r2(26 + i * rowH) };
  };
  const rad = (i: number) => r2(Math.max(2.6, Math.min(11, (TW - 16) / levelNodes(i) / 2.6, 11 - i * 1.2)));
  const alphaOf = (i: number) => 0.12 + 0.88 * (m.costs[i] / maxCost);
  const treeEdges: ReactElement[] = [];
  const treeNodes: ReactElement[] = [];
  for (let i = 0; i <= D; i++) {
    const n = levelNodes(i);
    for (let j = 0; j < n; j++) {
      const p = nodePos(i, j);
      if (i < D) {
        for (let t = 0; t < a; t++) {
          const q = nodePos(i + 1, j * a + t);
          treeEdges.push(<line key={`e${i}-${j}-${t}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="var(--ink-3)" strokeWidth={0.9} opacity={0.55} />);
        }
      }
      treeNodes.push(<circle key={`n${i}-${j}`} cx={p.x} cy={p.y} r={rad(i)} fill={C_NIVEL} fillOpacity={r2(alphaOf(i))} stroke={C_NIVEL} strokeWidth={1.2} />);
    }
  }

  // ------- barras -------
  const BW = 380;
  const rows = L + 1;
  const bh = rows > 12 ? 17 : 20;
  const BH = 14 + rows * bh + 8;
  const x0 = 118;
  const x1 = BW - 70;
  const bars = m.costs.map((v, i) => {
    const y = 8 + i * bh;
    const w = Math.max(1.2, (v / maxCost) * (x1 - x0));
    const leaf = i === L;
    const nodes = Math.pow(a, i);
    const label = leaf ? `${en ? 'leaves' : 'hojas'}: ${sci(nodes)} × 1` : `${en ? 'level' : 'nivel'} ${i}: ${sci(nodes)} × f(n/${sci(Math.pow(b, i))})`;
    return (
      <g key={i}>
        <text x={x0 - 6} y={r2(y + bh / 2 + 3.5)} textAnchor="end" fontSize={rows > 12 ? 10.5 : 11.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
          {leaf ? (en ? 'leaves' : 'hojas') : `${en ? 'level' : 'nivel'} ${i}`}
        </text>
        <rect x={x0} y={r2(y + 1.5)} width={r2(w)} height={bh - 3} rx={2} fill={leaf ? C_HOJAS : C_NIVEL} fillOpacity={0.85} stroke={i === m.maxIdx ? 'var(--ink)' : 'none'} strokeWidth={1.4}>
          <title>{label}</title>
        </rect>
        <text x={r2(Math.min(x0 + w + 5, BW - 4))} y={r2(y + bh / 2 + 3.5)} fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-mono)" textAnchor={x0 + w + 5 > x1 + 8 ? 'end' : 'start'} style={x0 + w + 5 > x1 + 8 ? { fill: 'var(--on-accent)' } : undefined}>
          {sci(v)}
        </text>
      </g>
    );
  });

  const apply = (p: (typeof PRESETS)[number]) => {
    setA(p.a);
    setB(p.b);
    setC(p.c);
    setK(p.k);
  };

  const interno = m.costs.slice(0, L);
  const parejo = Math.max(...interno) / Math.min(...interno) < 1.02 && Math.abs(m.costs[L] / interno[0] - 1) < 0.02;
  const dominante = en ? (parejo ? 'no particular level: all have equal weight' : m.maxIdx === L ? 'the leaves' : m.maxIdx === 0 && m.costs[0] > 1.5 * m.costs[1] ? 'the root' : m.maxIdx === 0 ? 'the root (and almost every level)' : `level ${m.maxIdx}`) : (parejo ? 'ningún nivel en particular: todos pesan lo mismo' : m.maxIdx === L ? 'las hojas' : m.maxIdx === 0 && m.costs[0] > 1.5 * m.costs[1] ? 'la raíz' : m.maxIdx === 0 ? 'la raíz (y casi todos los niveles)' : `el nivel ${m.maxIdx}`);

  return (
    <Widget
      layout="side"
      onReset={() => {
        setA(3);
        setB(2);
        setC(1);
        setK(0);
        setL(10);
      }}
      hint={en ? "Try the examples, then move $c$ on either side of $\\log_b a$ using the boundary button: the weight shifts from one end to the other." : "Prueba los ejemplos y luego mueve $c$ a ambos lados de $\\log_b a$ con el botón de la frontera: el peso cambia de extremo."}
      controls={
        <>
          <ControlGroup title={en ? "Examples" : "Ejemplos"}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {PRESETS.map((p) => (
                <Button key={p.key} onClick={() => apply(p)}>
                  {en && p.key === 'bin' ? 'Binary search' : en && p.key === 'c3' ? 'Root dominates' : p.label}
                </Button>
              ))}
            </div>
          </ControlGroup>
          <ControlGroup title={en ? "Recurrence" : "Recurrencia"}>
            <Slider label={en ? "Subproblems $a$" : "Subproblemas $a$"} value={a} min={1} max={9} step={1} onChange={setA} format={(v) => String(v)} color={C_NIVEL} />
            <Segmented label={en ? "Reduction factor $b$" : "Factor de reducción $b$"} options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }]} value={String(b)} onChange={(v) => setB(Number(v))} />
            <Slider label={en ? "Exponent of $f$: $c$" : "Exponente de $f$: $c$"} value={c} min={0} max={3} step={0.05} onChange={setC} format={(v) => num(v, 2)} color={C_HOJAS} />
            <Segmented label={en ? "Logarithmic factor in $f$" : "Factor logarítmico en $f$"} options={[{ value: '-1', label: '1/log n' }, { value: '0', label: en ? 'none' : 'ninguno' }, { value: '1', label: 'log n' }]} value={String(k)} onChange={(v) => setK(Number(v))} />
            <Button onClick={() => setC(m.cstar)}>{en ? 'Go to boundary' : 'Ir a la frontera'}</Button>
            <Slider label={en ? "Levels $L$ ($n = b^L$)" : "Niveles $L$ ($n = b^L$)"} value={L} min={3} max={14} step={1} onChange={setL} format={(v) => String(v)} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\log_b a$" value={num(m.cstar, 3)} />
          <Readout label={en ? "Master theorem case" : "Caso del teorema maestro"} value={reg.caso} emphasis />
          <Readout label={en ? "Solution" : "Solución"} value={reg.theta} tex />
          <Readout label={en ? "Ratio between levels $a/b^c$" : "Razón entre niveles $a/b^c$"} value={num(ratio, 3)} />
          <Readout label={en ? "Weight at root" : "Peso en la raíz"} value={`${num(rootShare * 100, 1)} %`} />
          <Readout label={en ? "Weight at leaves" : "Peso en las hojas"} value={`${num(leafShare * 100, 1)} %`} color={C_HOJAS} />
          {reg.nota && (
            <Callout tone="info">
              <RichText text={reg.nota} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${TW} ${TH}`} width="100%" role="img" aria-label={en ? "Recursion tree diagram: opacity shows each level's weight" : "Esquema del árbol de recursión: cada nivel con la opacidad de su peso"} style={{ display: 'block', maxHeight: 250 }}>
          {treeEdges}
          {treeNodes}
          <text x={TW - 8} y={TH - 6} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {D < L - 1 ? (en ? `… through level ${L - 1} and the leaves` : `… hasta el nivel ${L - 1} y las hojas`) : (en ? 'last internal level' : 'último nivel interno')}
          </text>
          <text x={8} y={TH - 6} fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {en ? 'opacity = level weight' : 'opacidad = peso del nivel'}
          </text>
        </svg>
        <svg viewBox={`0 0 ${BW} ${BH}`} width="100%" role="img" aria-label={en ? "Total cost of each tree level, including leaves" : "Coste total de cada nivel del árbol, hojas incluidas"} style={{ display: 'block', marginTop: 6 }}>
          {bars}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'cost of an internal level' : 'coste de un nivel interno', color: C_NIVEL, kind: 'area' },
              { label: en ? 'cost of the leaves' : 'coste de las hojas', color: C_HOJAS, kind: 'area' },
            ]}
          />
        </div>
        <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--ink-2)' }}>
          <RichText text={en ? `Dominates: ${dominante}. Bars are linear relative to the most expensive level (outlined); $T(n)$ is ${sci(m.total)} for $n$ = ${sci(Math.pow(b, L))}.` : `Domina: ${dominante}. Barras en escala lineal respecto al nivel más caro (contorno marcado); $T(n)$ vale ${sci(m.total)} para $n$ = ${sci(Math.pow(b, L))}.`} />
        </p>
      </div>
    </Widget>
  );
}
