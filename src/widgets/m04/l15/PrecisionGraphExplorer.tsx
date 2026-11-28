import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { Widget, Segmented, Select, Readout, RichText } from '@/widgets/kit';
import { panelTitle, smallNote, useNarrow, num, eye, invSPD, sub, schur, type Mat } from './lib';

/*
  Interactivo 2 de m04-l15: covarianza densa, precisión dispersa.
  Pregunta: ¿dónde se leen las independencias condicionales de una gaussiana, y qué les pasa al condicionar y al
  marginalizar?
  El lector dibuja las aristas de un grafo de 6 variables; las no aristas son los ceros de Λ = Σ⁻¹
  (Λ_ii = 0.15 + 0.5·grado, Λ_ij = −0.5 en cada arista: diagonal dominante, luego definida positiva).
  Descubre: Σ es densa en cuanto el grafo es conexo; condicionar en X_k borra el nodo sin tocar el resto
  (Λ se selecciona, Σ pasa por un complemento de Schur); marginalizar X_k conecta entre sí a todos sus
  vecinos (relleno), porque ahora es Λ la que pasa por el complemento de Schur.
*/

const N = 6;
const W = 0.5;
const SUBS = ['₁', '₂', '₃', '₄', '₅', '₆'];
const xl = (i: number) => `X${SUBS[i]}`;
const key = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`);

const PRESETS: Record<string, { label: string; edges: [number, number][] }> = {
  chain: { label: 'Cadena de Markov', edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]] },
  star: { label: 'Estrella (X₁ en el centro)', edges: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5]] },
  cycle: { label: 'Ciclo', edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]] },
  tree: { label: 'Árbol', edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]] },
  blocks: { label: 'Dos grupos unidos por X₃ y X₄', edges: [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [4, 5], [3, 5]] },
  empty: { label: 'Sin aristas (independientes)', edges: [] },
  full: { label: 'Completo', edges: Array.from({ length: 15 }, (_, t) => t).map((t) => {
    const pairs: [number, number][] = [];
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) pairs.push([i, j]);
    return pairs[t];
  }) },
};

const toSet = (e: [number, number][]) => new Set(e.map(([i, j]) => key(i, j)));

// hexágono: X₁ arriba a la izquierda y en sentido horario
const POS = Array.from({ length: N }, (_, i) => {
  const t = ((-150 + 60 * i) * Math.PI) / 180;
  return [Math.round((150 + 98 * Math.cos(t)) * 100) / 100, Math.round((122 + 98 * Math.sin(t)) * 100) / 100] as [number, number];
});

function buildPrecision(edges: Set<string>): Mat {
  const L = eye(N);
  const deg = new Array(N).fill(0);
  edges.forEach((k) => {
    const [i, j] = k.split('-').map(Number);
    L[i][j] = L[j][i] = -W;
    deg[i]++;
    deg[j]++;
  });
  for (let i = 0; i < N; i++) L[i][i] = deg[i] > 0 ? 0.15 + W * deg[i] : 1;
  return L;
}

type Mode = 'joint' | 'cond' | 'marg';

function MatrixHeat({ M, active, kind, pair, onPick, title }: { M: Mat; active: number[]; kind: 'cov' | 'prec'; pair: [number, number]; onPick: (p: [number, number]) => void; title: string }) {
  const C = 30;
  const O = 20;
  const pos = new Map(active.map((v, t) => [v, t]));
  const size = O + N * C + 2;
  const norm = (i: number, j: number) => {
    const a = M[pos.get(i)!][pos.get(j)!];
    const s = Math.sqrt(M[pos.get(i)!][pos.get(i)!] * M[pos.get(j)!][pos.get(j)!]);
    return kind === 'cov' ? a / s : -a / s;
  };
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: '100%', maxWidth: 270, display: 'block', margin: '0 auto' }} role="img" aria-label={title.replace(/\$/g, '')}>
        {Array.from({ length: N }, (_, i) => (
          <g key={`h${i}`}>
            <text x={O + i * C + C / 2} y={12} textAnchor="middle" style={{ fontSize: 10, fill: active.includes(i) ? 'var(--ink-2)' : 'var(--ink-3)', fontFamily: 'var(--font-sans)', textDecoration: active.includes(i) ? 'none' : 'line-through' }}>
              {xl(i)}
            </text>
            <text x={9} y={O + i * C + C / 2 + 3.5} textAnchor="middle" style={{ fontSize: 10, fill: active.includes(i) ? 'var(--ink-2)' : 'var(--ink-3)', fontFamily: 'var(--font-sans)', textDecoration: active.includes(i) ? 'none' : 'line-through' }}>
              {xl(i)}
            </text>
          </g>
        ))}
        {Array.from({ length: N }, (_, i) =>
          Array.from({ length: N }, (_, j) => {
            const x = O + j * C;
            const y = O + i * C;
            const on = pos.has(i) && pos.has(j);
            const sel = (pair[0] === i && pair[1] === j) || (pair[0] === j && pair[1] === i);
            if (!on) return <rect key={`${i}${j}`} x={x + 1} y={y + 1} width={C - 2} height={C - 2} rx={2} fill="var(--surface-sunken)" />;
            const v = M[pos.get(i)!][pos.get(j)!];
            const zero = Math.abs(v) < 1e-9;
            const nv = i === j ? 0 : norm(i, j);
            const fill = i === j ? 'var(--surface-3)' : nv >= 0 ? 'var(--div-pos)' : 'var(--div-neg)';
            const op = i === j ? 1 : zero ? 0 : 0.14 + 0.8 * Math.min(1, Math.abs(nv));
            return (
              <g key={`${i}${j}`} onClick={() => i !== j && onPick([Math.min(i, j), Math.max(i, j)])} style={{ cursor: i !== j ? 'pointer' : 'default' }}>
                <rect x={x + 1} y={y + 1} width={C - 2} height={C - 2} rx={2} fill={fill} fillOpacity={op} stroke={zero ? 'var(--line)' : 'none'} strokeDasharray={zero ? '2 2' : undefined} />
                {sel && <rect x={x + 0.5} y={y + 0.5} width={C - 1} height={C - 1} rx={2.5} fill="none" stroke="var(--ink)" strokeWidth={1.8} />}
                <text x={x + C / 2} y={y + C / 2 + 3.3} textAnchor="middle" style={{ fontSize: 8.6, fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums', fill: zero ? 'var(--ink-3)' : 'var(--ink)', pointerEvents: 'none' }}>
                  {zero ? '0' : num(v, 2)}
                </text>
              </g>
            );
          }),
        )}
      </svg>
    </div>
  );
}

export default function PrecisionGraphExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState('chain');
  const [edges, setEdges] = useState<Set<string>>(() => toSet(PRESETS.chain.edges));
  const [pending, setPending] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('joint');
  const [k, setK] = useState('2');
  const [pair, setPair] = useState<[number, number]>([0, 2]);

  const kk = Number(k);
  const Lam = useMemo(() => buildPrecision(edges), [edges]);
  const Sig = useMemo(() => invSPD(Lam), [Lam]);

  const active = mode === 'joint' ? Array.from({ length: N }, (_, i) => i) : Array.from({ length: N }, (_, i) => i).filter((i) => i !== kk);
  const { S2, L2 } = useMemo(() => {
    if (mode === 'joint') return { S2: Sig, L2: Lam };
    if (mode === 'cond') return { S2: schur(Sig, active, [kk]), L2: sub(Lam, active) };
    return { S2: sub(Sig, active), L2: schur(Lam, active, [kk]) };
  }, [mode, kk, Sig, Lam]); // eslint-disable-line react-hooks/exhaustive-deps

  const pos = new Map(active.map((v, t) => [v, t]));
  const shownEdges: [number, number][] = [];
  for (let a = 0; a < active.length; a++)
    for (let b = a + 1; b < active.length; b++) if (Math.abs(L2[a][b]) > 1e-9) shownEdges.push([active[a], active[b]]);
  const fill = shownEdges.filter(([i, j]) => !edges.has(key(i, j)));
  const zerosOff = (M: Mat) => {
    let z = 0;
    for (let a = 0; a < M.length; a++) for (let b = a + 1; b < M.length; b++) if (Math.abs(M[a][b]) < 1e-9) z++;
    return z;
  };
  const totalPairs = (active.length * (active.length - 1)) / 2;

  const pairOk = pos.has(pair[0]) && pos.has(pair[1]);
  const pi = pos.get(pair[0]) ?? 0;
  const pj = pos.get(pair[1]) ?? 0;
  const margCorr = pairOk ? S2[pi][pj] / Math.sqrt(S2[pi][pi] * S2[pj][pj]) : NaN;
  const partCorr = pairOk ? -L2[pi][pj] / Math.sqrt(L2[pi][pi] * L2[pj][pj]) : NaN;
  const fmtC = (v: number) => (Number.isNaN(v) ? (en ? "not applicable" : 'no aplica') : Math.abs(v) < 5e-10 ? (en ? "0 (exact)" : '0 (exacto)') : num(v, 3));

  const clickNode = (i: number) => {
    if (pending === null) setPending(i);
    else if (pending === i) setPending(null);
    else {
      const kx = key(pending, i);
      setEdges((old) => {
        const s = new Set(old);
        if (s.has(kx)) s.delete(kx);
        else s.add(kx);
        return s;
      });
      setPair([Math.min(pending, i), Math.max(pending, i)]);
      setPending(null);
      setPreset('custom');
    }
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      clickNode(i);
    }
  };
  const load = (p: string) => {
    if (!PRESETS[p]) return;
    setPreset(p);
    setEdges(toSet(PRESETS[p].edges));
    setPending(null);
  };

  const kName = `X_{${kk + 1}}`;
  const titles: Record<Mode, [string, string]> = {
    joint: [(en ? "$\\mat{\\Sigma}$: covariance" : '$\\mat{\\Sigma}$: covarianza'), (en ? "$\\mat{\\Lambda} = \\mat{\\Sigma}^{-1}$: precision" : '$\\mat{\\Lambda} = \\mat{\\Sigma}^{-1}$: precisión')],
    cond: [`${en ? "$\\mat{\\Sigma}$ given" : "$\\mat{\\Sigma}$ dado"} $${kName}$: Schur`, `${en ? "$\\mat{\\Lambda}$ given" : "$\\mat{\\Lambda}$ dado"} $${kName}$: ${en ? "same block" : "el mismo bloque"}`],
    marg: [`${en ? "$\\mat{\\Sigma}$ without" : "$\\mat{\\Sigma}$ sin"} $${kName}$: ${en ? "same block" : "el mismo bloque"}`, `${en ? "$\\mat{\\Lambda}$ without" : "$\\mat{\\Lambda}$ sin"} $${kName}$: Schur`],
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        load('chain');
        setMode('joint');
        setK('2');
        setPair([0, 2]);
      }}
      hint={en ? "Click one node and then another to add or remove the edge between them. Click a matrix cell to compare marginal and partial correlation." : "Pulsa un nodo y después otro para crear o quitar la arista entre ellos. Pulsa una celda de una matriz para comparar la correlación marginal con la parcial."}
      controls={
        <>
          <Select label={en ? "Graph" : "Grafo"} value={preset} options={[...Object.entries(PRESETS).map(([v, p]) => ({ value: v, label: en ? ({ chain: "Markov chain", star: "Star (X₁ at center)", cycle: "Cycle", tree: "Tree", blocks: "Two groups joined by X₃ and X₄", empty: "No edges (independent)", full: "Complete" } as Record<string, string>)[v] : p.label })), ...(preset === 'custom' ? [{ value: 'custom', label: (en ? "Custom" : 'Personalizado') }] : [])]} onChange={load} />
          <Segmented
            label={en ? "Operation" : "Operación"}
            value={mode}
            options={[
              { value: 'joint', label: (en ? "Joint" : 'Conjunta') },
              { value: 'cond', label: `${en ? "Condition on" : "Condicionar en"} $${kName}$` },
              { value: 'marg', label: `${en ? "Marginalize" : "Marginalizar"} $${kName}$` },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          <Segmented label="Variable $k$" value={k} options={Array.from({ length: N }, (_, i) => ({ value: String(i), label: `$X_{${i + 1}}$` }))} onChange={setK} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Off-diagonal zeros of $\\mat{\\Lambda}$" : "Ceros de $\\mat{\\Lambda}$ fuera de la diagonal"} value={`${zerosOff(L2)} ${en ? "of" : "de"} ${totalPairs}`} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Off-diagonal zeros of $\\mat{\\Sigma}$" : "Ceros de $\\mat{\\Sigma}$ fuera de la diagonal"} value={`${zerosOff(S2)} ${en ? "of" : "de"} ${totalPairs}`} />
          <Readout label={en ? "New edges (fill-in)" : "Aristas nuevas (relleno)"} value={String(fill.length)} color="var(--viz-5)" />
          <Readout label={`${en ? "Marginal correlation of" : "Correlación marginal de"} $X_{${pair[0] + 1}}, X_{${pair[1] + 1}}$`} value={fmtC(margCorr)} />
          <Readout label={en ? `Partial correlation given the rest` : `Correlación parcial dado el resto`} value={fmtC(partCorr)} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem 0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0, gridColumn: narrow ? '1 / -1' : undefined }}>
          <div style={panelTitle}>
            <RichText text={en ? "Graph: one edge per $\\Lambda_{ij} \\neq 0$" : "Grafo: una arista por cada $\\Lambda_{ij} \\neq 0$"} />
          </div>
          <svg viewBox="0 0 300 250" style={{ width: '100%', maxWidth: narrow ? 250 : 340, display: 'block', margin: '0 auto' }} role="group" aria-label={en ? "Graph of conditional independences among six variables" : "Grafo de independencias condicionales de seis variables"}>
            {pairOk && !shownEdges.some(([i, j]) => key(i, j) === key(pair[0], pair[1])) && (
              <line x1={POS[pair[0]][0]} y1={POS[pair[0]][1]} x2={POS[pair[1]][0]} y2={POS[pair[1]][1]} stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="2 4" />
            )}
            {mode !== 'joint' &&
              Array.from(edges)
                .map((s) => s.split('-').map(Number) as [number, number])
                .filter(([i, j]) => i === kk || j === kk)
                .map(([i, j]) => <line key={`r${i}${j}`} x1={POS[i][0]} y1={POS[i][1]} x2={POS[j][0]} y2={POS[j][1]} stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="4 4" opacity={0.6} />)}
            {shownEdges.map(([i, j]) => {
              const isFill = !edges.has(key(i, j));
              const sel = key(i, j) === key(pair[0], pair[1]);
              return (
                <line
                  key={`e${i}${j}`}
                  x1={POS[i][0]}
                  y1={POS[i][1]}
                  x2={POS[j][0]}
                  y2={POS[j][1]}
                  stroke={isFill ? 'var(--viz-5)' : 'var(--viz-1)'}
                  strokeWidth={sel ? 4.5 : 3}
                  strokeDasharray={isFill ? '7 4' : undefined}
                  strokeLinecap="round"
                />
              );
            })}
            {POS.map((p, i) => {
              const removed = mode !== 'joint' && i === kk;
              const observed = removed && mode === 'cond';
              const ghost = removed && mode === 'marg';
              return (
                <g key={i} role="button" tabIndex={0} aria-label={`${en ? "node" : "nodo"} ${xl(i)}${pending === i ? (en ? ' (selected)' : ' (seleccionado)') : ''}`} onClick={() => clickNode(i)} onKeyDown={(e) => onKey(e, i)} style={{ cursor: 'pointer' }}>
                  {pending === i && <circle cx={p[0]} cy={p[1]} r={24} fill="none" stroke="var(--viz-2)" strokeWidth={2.5} />}
                  <circle cx={p[0]} cy={p[1]} r={18} fill={observed ? 'var(--ink-3)' : 'var(--viz-surface)'} stroke={ghost ? 'var(--ink-3)' : 'var(--ink)'} strokeWidth={ghost ? 1.5 : 2} strokeDasharray={ghost ? '4 3' : undefined} opacity={ghost ? 0.7 : 1} />
                  <text x={p[0]} y={p[1] + 4.5} textAnchor="middle" style={{ fontSize: 13, fontWeight: 600, fontFamily: 'var(--font-sans)', fill: observed ? 'var(--viz-surface)' : ghost ? 'var(--ink-3)' : 'var(--ink)', pointerEvents: 'none' }}>
                    {xl(i)}
                  </text>
                </g>
              );
            })}
          </svg>
          <div style={{ ...smallNote, textAlign: 'center' }}>
            <RichText text={mode === 'cond' ? (en ? "Filled node: observed variable. The rest of the graph stays unchanged." : 'Nodo relleno: variable observada. El resto del grafo no cambia.') : mode === 'marg' ? (en ? "Dashed node: integrated variable. Fill-in edges are magenta." : 'Nodo discontinuo: variable integrada. En magenta, las aristas de relleno.') : (en ? "Blue: graph edges. Dotted: the chosen pair if it is not an edge." : 'Azul: aristas del grafo. Punteado: el par elegido, si no es arista.')} />
          </div>
        </div>
        <MatrixHeat M={S2} active={active} kind="cov" pair={pair} onPick={setPair} title={titles[mode][0]} />
        <MatrixHeat M={L2} active={active} kind="prec" pair={pair} onPick={setPair} title={titles[mode][1]} />
      </div>
    </Widget>
  );
}
