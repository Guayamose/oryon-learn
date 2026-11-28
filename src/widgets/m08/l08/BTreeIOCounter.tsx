import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Segmented, Readout, Legend, LineChart, RichText, useWidth, useNarrow, rng, num } from '@/widgets/kit';
import { btreeLevels, btreeTime, px, simulateIO } from './lib';

/*
  Interactivo 3 de m08-l08: contador de E/S de un B-tree.
  Se simulan 1500 búsquedas aleatorias (tras 1500 de calentamiento) sobre n = 2^k - 1 claves en cuatro estructuras,
  con una caché LRU de M/B bloques. Debajo, el tiempo de una búsqueda en frío en función de B con el modelo
  «latencia + B claves por bloque», que tiene un mínimo.
*/

const DEFAULTS = { logN: 20, logB: 6, logM: 12, lambda: 3, fill: '1', seed: 5 };

type Fill = '1' | '0.69';

const NAMES = [
  { key: 'scattered', label: 'ABB con nodos dispersos', color: 'var(--viz-8)', theory: String.raw`$\log_2 n$` },
  { key: 'bfs', label: 'ABB en orden BFS (por niveles)', color: 'var(--viz-4)', theory: String.raw`$\log_2(n/B) + 1$` },
  { key: 'veb', label: 'ABB en orden van Emde Boas', color: 'var(--viz-7)', theory: String.raw`$\approx \log_B n$` },
  { key: 'btree', label: 'B-tree', color: 'var(--viz-1)', theory: 'niveles del B-tree' },
] as const;

/** Resuelve B (ln B − 1) = λ por bisección: el B óptimo continuo del modelo de tiempo. */
const optimalB = (lambda: number) => {
  let lo = Math.E;
  let hi = 1e9;
  for (let i = 0; i < 100; i++) {
    const mid = Math.sqrt(lo * hi);
    if (mid * (Math.log(mid) - 1) < lambda) lo = mid;
    else hi = mid;
  }
  return Math.sqrt(lo * hi);
};

export default function BTreeIOCounter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logN, setLogN] = useState(DEFAULTS.logN);
  const [logB, setLogB] = useState(DEFAULTS.logB);
  const [logM, setLogM] = useState(DEFAULTS.logM);
  const [lambdaExp, setLambdaExp] = useState(DEFAULTS.lambda);
  const [fill, setFill] = useState<Fill>(DEFAULTS.fill as Fill);
  const [seed, setSeed] = useState(DEFAULTS.seed);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const res = useMemo(() => simulateIO({ logN, logB, logM, fill: Number(fill) }, rng(seed).uniform), [logN, logB, logM, fill, seed]);
  const n = 2 ** logN - 1;
  const B = 2 ** logB;
  const lambda = 10 ** lambdaExp;

  const sweep = useMemo(() => {
    const pts: [number, number][] = [];
    let best = 1;
    let bestT = Infinity;
    for (let b = 1; b <= 16; b++) {
      const t = btreeTime(n, 2 ** b, lambda, Number(fill));
      pts.push([b, t]);
      if (t < bestT) {
        bestT = t;
        best = b;
      }
    }
    return { pts, best, bestT };
  }, [n, lambda, fill]);
  const flat = logN * (lambda + 1);
  const bCont = optimalB(lambda);

  const values = [res.scattered, res.bfs, res.veb, res.btree];
  const theoryTicks = [logN, Math.max(1, logN - logB + 1), Math.max(1, logN / Math.max(logB, 1)), res.levelsB];
  const maxV = Math.max(logN, ...values) * 1.08;

  // ---------- barras ----------
  const labelW = narrow ? 62 : 190;
  const shortNames = en ? ['Scattered', 'Level order', 'vEB', 'B-tree'] : ['Disperso', 'Por niveles', 'vEB', 'B-tree'];
  const barL = labelW + 8;
  const barR = w - 46;
  const rowH = narrow ? 30 : 34;
  const TOP = 6;
  const Hsvg = TOP + NAMES.length * rowH + 2;
  const sx = (v: number) => px(barL + (Math.max(0, v) / maxV) * (barR - barL));

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLogN(DEFAULTS.logN);
        setLogB(DEFAULTS.logB);
        setLogM(DEFAULTS.logM);
        setLambdaExp(DEFAULTS.lambda);
        setFill(DEFAULTS.fill as Fill);
        setSeed(DEFAULTS.seed);
      }}
      hint={en ? "Increase B and watch the lower bars shrink while the red one hardly moves. Increase memory M to see the cache absorb the top levels. The final curve shows why B cannot grow without limit." : "Sube B y mira cómo se hunden las barras de abajo mientras la roja casi no se mueve. Sube la memoria M para ver cómo la caché absorbe los niveles altos. La curva final muestra por qué B no puede crecer sin límite."}
      controls={
        <>
          <Slider label={en ? "Keys $n$" : "Claves $n$"} value={logN} min={10} max={24} step={1} onChange={setLogN} format={(v) => `2^${v} - 1`} color="var(--viz-1)" />
          <Slider label={en ? "Block $B$" : "Bloque $B$"} value={logB} min={1} max={10} step={1} onChange={setLogB} format={(v) => `${2 ** v} ${en ? 'keys' : 'claves'}`} color="var(--viz-2)" />
          <Slider label={en ? "Memory $M$" : "Memoria $M$"} value={logM} min={4} max={20} step={1} onChange={setLogM} format={(v) => `${num(Math.max(1, Math.floor(2 ** v / B)), 0)} ${en ? 'blocks' : 'bloques'}`} color="var(--viz-3)" />
          <Segmented<Fill>
            label={en ? "B-tree node fill" : "Llenado de los nodos del B-tree"}
            value={fill}
            onChange={setFill}
            options={[
              { value: '1', label: '100 %' },
              { value: '0.69', label: '69 %' },
            ]}
          />
          <Slider label={en ? "Block latency, in keys" : "Latencia de un bloque, en claves"} value={lambdaExp} min={0} max={5} step={0.25} onChange={setLambdaExp} format={(v) => num(10 ** v, 0)} color="var(--viz-5)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another search sample' : 'Otra muestra de búsquedas'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Keys $n$" : "Claves $n$"} value={num(n, 0)} />
          <Readout label={en ? "Children per B-tree node" : "Hijos por nodo del B-tree"} value={String(res.fanout)} color="var(--viz-1)" />
          <Readout label={en ? "Levels: BST and B-tree" : "Niveles: ABB y B-tree"} value={`${res.levelsBin} ${en ? 'and' : 'y'} ${res.levelsB}`} />
          <Readout label={en ? "Cached blocks" : "Bloques en caché"} value={num(res.cacheBlocks, 0)} />
          <Readout label={en ? "Scattered BST / B-tree" : "ABB disperso / B-tree"} value={`${num(res.scattered / Math.max(res.btree, 1e-9), 1)}×`} color="var(--viz-8)" emphasis />
          <Readout label={en ? "Optimal B (time model)" : "B óptimo (modelo de tiempo)"} value={`2^${sweep.best} = ${2 ** sweep.best}`} color="var(--viz-5)" />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'Block transfers per search (mean of 1500, with LRU cache)' : 'Transferencias de bloque por búsqueda (media de 1500, con caché LRU)'}</div>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Block transfers per search across four structures" : "Transferencias de bloque por búsqueda en cuatro estructuras"} style={{ display: 'block', maxWidth: '100%' }}>
          {NAMES.map((nm, i) => {
            const y = TOP + i * rowH;
            const v = values[i];
            const tk = theoryTicks[i];
            return (
              <g key={nm.key}>
                <text x={labelW} y={px(y + rowH / 2 - 2)} textAnchor="end" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: narrow ? 10 : 11.5, fill: 'var(--ink-2)' }}>
                  {narrow ? shortNames[i] : (en ? ['BST with scattered nodes', 'BST in BFS (level) order', 'BST in van Emde Boas order', 'B-tree'][i] : nm.label)}
                </text>
                <rect x={barL} y={px(y + 4)} width={px(Math.max(2, sx(v) - barL))} height={rowH - 12} rx={3} fill={nm.color} opacity={0.9} />
                <text x={px(Math.max(sx(v), sx(tk)) + 6)} y={px(y + rowH / 2 - 2)} dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 11.5, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {num(v, v < 10 ? 2 : 1)}
                </text>
                <line x1={sx(tk)} x2={sx(tk)} y1={px(y + 1)} y2={px(y + rowH - 5)} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="3 2" />
              </g>
            );
          })}
        </svg>
        <div style={{ font: '500 0.72rem/1.4 var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>
          <RichText text={en ? (narrow ? 'Dashed mark: theoretical cost without cache.' : `Dashed mark: theoretical cost without cache (${NAMES.map((nm, i) => i === 3 ? 'B-tree levels' : nm.theory).join(', ')}).`) : (narrow ? 'Marca discontinua: coste teórico sin caché.' : `Marca discontinua: coste teórico sin caché (${NAMES.map((nm) => nm.theory).join(', ')}).`)} />
        </div>
        <Legend items={NAMES.map((nm) => ({ label: en ? ['BST with scattered nodes', 'BST in BFS (level) order', 'BST in van Emde Boas order', 'B-tree'][NAMES.indexOf(nm)] : nm.label, color: nm.color, kind: 'area' as const }))} />
        <div style={{ marginTop: '0.8rem', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <RichText text={en ? "Cold search time versus $b = \\log_2 B$ (in units of one transferred key)" : "Tiempo de una búsqueda en frío frente a $b = \\log_2 B$ (en unidades de una clave transferida)"} />
        </div>
        <LineChart
          height={narrow ? 210 : 230}
          x={{ label: 'b = log₂ B', domain: [1, 16], ticks: 8, format: (v) => String(Math.round(v)) }}
          y={{ label: en ? 'time' : 'tiempo', log: true, format: (v) => num(v, 0) }}
          marker={sweep.best}
          series={[
            { name: 'B-tree', points: sweep.pts, color: 'var(--viz-1)' },
            { name: en ? 'BST, one node per block' : 'ABB, un nodo por bloque', points: [[1, flat], [16, flat]], color: 'var(--viz-8)', dashed: true },
          ]}
        />
        <div style={{ marginTop: '0.35rem', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText
            text={en ? `With latency $\\lambda = ${num(lambda, 0)}$, the discrete minimum occurs at $B = ${2 ** sweep.best}$ and the continuous minimum, solving $B(\\ln B - 1) = \\lambda$, at $B \\approx ${num(bCont, 0)}$. At that $B$ a search costs ${num(sweep.bestT, 0)}, versus ${num(flat, 0)} for the binary tree (${num(flat / sweep.bestT, 1)} times more), with a B-tree of ${btreeLevels(n, Math.max(2, Math.round(2 ** sweep.best * Number(fill))))} levels.` : `Con latencia $\\lambda = ${num(lambda, 0)}$, el mínimo discreto está en $B = ${2 ** sweep.best}$ y el continuo, que resuelve $B(\\ln B - 1) = \\lambda$, en $B \\approx ${num(bCont, 0)}$. Con ese $B$ una búsqueda cuesta ${num(sweep.bestT, 0)} frente a ${num(flat, 0)} del árbol binario (${num(flat / sweep.bestT, 1)} veces más), con un B-tree de ${btreeLevels(n, Math.max(2, Math.round(2 ** sweep.best * Number(fill))))} niveles.`}
          />
        </div>
      </div>
    </Widget>
  );
}
