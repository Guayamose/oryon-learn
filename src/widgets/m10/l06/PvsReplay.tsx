import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Legend, LineChart, Player, useStepper, useWidth, useNarrow, r2, rng, VIZ, num } from '@/widgets/kit';
import { orderTree, randomTree, searchTree, isMax, INF, type SEvent } from './lib';

/*
  Interactivo 3 de m10-l06: ventanas nulas y re-búsquedas.
  Pregunta: ¿cuándo ahorra PVS nodos frente a alfa-beta y cuándo las re-búsquedas lo hacen perder?
  Arriba, un árbol uniforme pequeño (b = 3, d = 3, hojas enteras de 0 a 20) recorrido paso a paso por alfa-beta
  fail-soft o por PVS: el primer hijo con la ventana del nodo, los demás con ventana nula y re-búsqueda si el valor
  cae dentro de (α, β). El deslizador q controla la calidad de la ordenación: en cada nodo, con probabilidad q el mejor
  hijo va primero (lib.ts, orderTree). Abajo, el cociente de hojas PVS / alfa-beta en función de q para árboles
  mayores.
  Datos: el árbol pequeño se busca en vivo. La gráfica es una tabla precalculada con las mismas funciones de lib.ts
  (randomTree con hojas uniformes en 0..999, orderTree, searchTree) y el rng del kit: 400 árboles por punto para
  b = 3, d = 6 (semilla 1003), 200 para b = 5, d = 6 (semilla 1005) y 150 para b = 8, d = 5 (semilla 1008), con q de
  0 a 1 en pasos de 0.1. Calcularla en el navegador tarda demasiado para un interactivo.
*/

const B = 3;
const D = 3;
const Q_GRID = Array.from({ length: 11 }, (_, i) => i / 10);
const RATIO: { name: string; values: number[]; color: string }[] = [
  { name: 'b = 3, d = 6', values: [1.532, 1.432, 1.363, 1.292, 1.228, 1.165, 1.129, 1.086, 1.037, 1.021, 1], color: VIZ(4) },
  { name: 'b = 5, d = 6', values: [1.283, 1.222, 1.172, 1.139, 1.079, 1.032, 0.991, 0.985, 0.963, 0.963, 1], color: VIZ(6) },
  { name: 'b = 8, d = 5', values: [1.121, 1.078, 1.015, 0.982, 0.931, 0.889, 0.876, 0.875, 0.886, 0.896, 1], color: VIZ(7) },
];
const COL = { max: VIZ(1), min: VIZ(8), nul: VIZ(5), re: VIZ(2), leaf: VIZ(3) };
const fmtV = (x: number) => (x === INF ? '+∞' : x === -INF ? '−∞' : String(x));

function nodeName(k: number, i: number, en = false): string {
  if (k === 0) return en ? 'the root' : 'la raíz';
  const path: number[] = [];
  let x = i;
  for (let q = k; q > 0; q--) {
    path.unshift((x % B) + 1);
    x = Math.floor(x / B);
  }
  if (k === D) return `${en ? 'leaf' : 'la hoja'} ${path.join('.')}`;
  return `${isMax(k) ? 'MAX' : 'MIN'} ${path.join('.')}`;
}

function describe(e: SEvent, en = false): string {
  const who = nodeName(e.k, e.i, en);
  if (en) {
    if (e.kind === 'enter') {
      if (e.k === 0) return `Enter the root with window $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$.`;
      return e.nullWin
        ? `Enter ${who} with a **null window** $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$: it tests whether the value ${isMax(e.k - 1) ? `exceeds $\\alpha = ${fmtV(e.alpha)}$` : `is below $\\beta = ${fmtV(e.beta)}$`}, allowing substantial pruning.`
        : `Enter ${who} with window $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$.`;
    }
    if (e.kind === 'leaf') return `Evaluate ${who}: its value is ${e.v}.`;
    if (e.kind === 'research') {
      const child = nodeName(e.k + 1, e.i * B + (e.child ?? 0), true);
      return `**Re-search**: the null window says ${child} is worth ${isMax(e.k) ? `at least ${e.v}` : `at most ${e.v}`}, inside $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$. The principal variation changes and its exact value is needed, so search again with the full window.`;
    }
    if (e.kind === 'cut') return `**Cutoff** at ${who}: ${isMax(e.k) ? `${e.v} $\\ge \\beta = ${fmtV(e.beta)}$` : `${e.v} $\\le \\alpha = ${fmtV(e.alpha)}$`}. The remaining siblings are not examined.`;
    return `${who.charAt(0).toUpperCase() + who.slice(1)} returns ${e.v}.`;
  }
  if (e.kind === 'enter') {
    if (e.k === 0) return `Entra en la raíz con ventana $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$.`;
    return e.nullWin
      ? `Entra en ${who} con **ventana nula** $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$: solo pregunta si su valor ${isMax(e.k - 1) ? `supera $\\alpha = ${fmtV(e.alpha)}$` : `queda por debajo de $\\beta = ${fmtV(e.beta)}$`}, y por eso poda mucho.`
      : `Entra en ${who} con ventana $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$.`;
  }
  if (e.kind === 'leaf') return `Evalúa ${who}: vale ${e.v}.`;
  if (e.kind === 'research') {
    const c = nodeName(e.k + 1, e.i * B + (e.child ?? 0));
    return `**Re-búsqueda**: la ventana nula dice que ${c} vale ${isMax(e.k) ? `al menos ${e.v}` : `como mucho ${e.v}`}, dentro de $(${fmtV(e.alpha)}, ${fmtV(e.beta)})$. Cambia la variante principal y hay que conocer su valor exacto: se vuelve a buscar con la ventana completa.`;
  }
  if (e.kind === 'cut') return `**Corte** en ${who}: ${isMax(e.k) ? `${e.v} $\\ge \\beta = ${fmtV(e.beta)}$` : `${e.v} $\\le \\alpha = ${fmtV(e.alpha)}$`}. Los hermanos restantes no se miran.`;
  return `${who.charAt(0).toUpperCase() + who.slice(1)} devuelve ${e.v}.`;
}

interface NS {
  entered: boolean;
  nul: boolean;
  re: boolean;
  v?: number;
  bound?: '≤' | '≥' | '';
  win?: [number, number];
}

export default function PvsReplay({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [algo, setAlgo] = useState<'ab' | 'pvs'>('pvs');
  const [q, setQ] = useState(0.5);
  const [seed, setSeed] = useState(17);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);
  const narrow = useNarrow();

  const tree = useMemo(() => orderTree(randomTree(B, D, rng(seed).uniform, 20), q, rng(seed * 7).uniform), [seed, q]);
  const tAB = useMemo(() => searchTree(tree, false), [tree]);
  const tPV = useMemo(() => searchTree(tree, true), [tree]);
  const trace = algo === 'pvs' ? tPV : tAB;
  const events = trace.events;
  const st = useStepper(events.length, { interval: 650, startAtEnd: true });
  useEffect(() => {
    st.setPlaying(false);
    st.setStep(events.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);
  const step = Math.min(st.step, events.length - 1);

  const view = useMemo(() => {
    const ns = new Map<string, NS>();
    let leaves = 0;
    const cuts: { k: number; i: number; j: number }[] = [];
    for (let s = 0; s <= step; s++) {
      const e = events[s];
      const key = `${e.k}:${e.i}`;
      if (e.kind === 'enter') {
        const prev = ns.get(key);
        ns.set(key, { entered: true, nul: !!e.nullWin, re: prev?.re ?? false, win: [e.alpha, e.beta] });
      } else if (e.kind === 'leaf') {
        leaves++;
        const p = ns.get(key)!;
        p.v = e.v;
        p.bound = '';
      } else if (e.kind === 'research') {
        const ck = `${e.k + 1}:${e.i * B + (e.child ?? 0)}`;
        const p = ns.get(ck);
        if (p) p.re = true;
      } else if (e.kind === 'cut') {
        for (let j = e.child!; j < B; j++) cuts.push({ k: e.k, i: e.i, j });
      } else {
        const p = ns.get(key)!;
        p.v = e.v;
        const [a, b] = p.win!;
        p.bound = e.v! <= a ? '≤' : e.v! >= b ? '≥' : '';
      }
    }
    return { ns, leaves, cuts };
  }, [events, step]);

  const cur = events[step];
  const activeKey = cur ? `${cur.k}:${cur.i}` : '';

  // geometría
  const W = Math.max(280, width);
  const s = narrow ? 8 : 10;
  const top = 24;
  const gap = narrow ? 52 : 58;
  const H = top + D * gap + 22;
  const pad = 4;
  const X = (k: number, i: number) => r2(pad + ((i + 0.5) * (W - 2 * pad)) / Math.pow(B, k));
  const Y = (k: number) => r2(top + k * gap);
  const leafW = Math.min(24, (W - 2 * pad) / 27 - 2);
  const leafH = 18;

  const edges: ReactElement[] = [];
  const nodes: ReactElement[] = [];
  for (let k = 0; k <= D; k++) {
    for (let i = 0; i < Math.pow(B, k); i++) {
      const key = `${k}:${i}`;
      const st2 = view.ns.get(key);
      const active = key === activeKey;
      if (k > 0) {
        const pk = k - 1;
        const pi = Math.floor(i / B);
        const y1 = Y(pk) + s;
        const y2 = k === D ? Y(k) - leafH / 2 : Y(k) - s;
        edges.push(
          <line
            key={`e${key}`}
            x1={X(pk, pi)}
            y1={r2(y1)}
            x2={X(k, i)}
            y2={r2(y2)}
            stroke={st2?.re ? COL.re : st2?.nul ? COL.nul : st2 ? 'var(--ink-2)' : 'var(--ink-3)'}
            strokeWidth={st2?.re ? 2.4 : st2 ? 1.5 : 1}
            strokeDasharray={st2?.nul && !st2.re ? '4 3' : st2 ? undefined : '2 3'}
            opacity={st2 ? 0.9 : 0.35}
          />,
        );
      }
      if (k === D) {
        const v = tree.leaves[i];
        const ev = st2?.v !== undefined;
        nodes.push(
          <g key={`n${key}`} opacity={st2 ? 1 : 0.35}>
            <rect
              x={r2(X(k, i) - leafW / 2)}
              y={r2(Y(k) - leafH / 2)}
              width={r2(leafW)}
              height={leafH}
              rx={3}
              fill={ev ? `color-mix(in srgb, ${st2?.nul ? COL.nul : COL.leaf} 35%, var(--viz-surface))` : 'var(--viz-surface)'}
              stroke={active ? 'var(--accent)' : 'var(--ink-3)'}
              strokeWidth={active ? 2.2 : 0.8}
            />
            <text x={X(k, i)} y={r2(Y(k) + 3.5)} textAnchor="middle" style={{ font: `600 ${narrow ? 8 : 10}px var(--font-sans)`, fill: 'var(--ink)' }}>
              {v}
            </text>
          </g>,
        );
      } else {
        const color = isMax(k) ? COL.max : COL.min;
        const x = X(k, i);
        const y = Y(k);
        const fill = st2?.v !== undefined ? `color-mix(in srgb, ${color} 42%, var(--viz-surface))` : st2 ? `color-mix(in srgb, ${color} 14%, var(--viz-surface))` : 'var(--viz-surface)';
        const pts = isMax(k)
          ? `${x},${r2(y - s)} ${r2(x - s * 1.2)},${r2(y + s * 0.8)} ${r2(x + s * 1.2)},${r2(y + s * 0.8)}`
          : `${x},${r2(y + s)} ${r2(x - s * 1.2)},${r2(y - s * 0.8)} ${r2(x + s * 1.2)},${r2(y - s * 0.8)}`;
        nodes.push(
          <g key={`n${key}`} opacity={st2 ? 1 : 0.35}>
            <polygon points={pts} fill={fill} stroke={active ? 'var(--accent)' : st2?.nul ? COL.nul : color} strokeWidth={active ? 2.6 : 1.3} strokeDasharray={st2?.nul && !active ? '3 2' : undefined} strokeLinejoin="round" />
            {st2?.v !== undefined && (
              <text
                x={r2(x + s * 1.35)}
                y={r2(y + 4)}
                textAnchor="start"
                style={{ font: `650 ${narrow ? 8.5 : 10}px var(--font-sans)`, fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
              >
                {`${st2.bound}${st2.v}`}
              </text>
            )}
          </g>,
        );
      }
    }
  }
  const marks = view.cuts.map(({ k, i, j }) => {
    const ci = i * B + j;
    const x1 = X(k, i);
    const y1 = Y(k) + s;
    const x2 = X(k + 1, ci);
    const y2 = k + 1 === D ? Y(k + 1) - leafH / 2 : Y(k + 1) - s;
    const mx = r2(x1 + (x2 - x1) * 0.5);
    const my = r2(y1 + (y2 - y1) * 0.5);
    const c = 4;
    return (
      <g key={`c${k}:${i}:${j}`} stroke={VIZ(8)} strokeWidth={2} strokeLinecap="round">
        <line x1={r2(mx - c)} y1={r2(my - c)} x2={r2(mx + c)} y2={r2(my + c)} />
        <line x1={r2(mx - c)} y1={r2(my + c)} x2={r2(mx + c)} y2={r2(my - c)} />
      </g>
    );
  });

  const win = (() => {
    if (!cur || cur.kind !== 'enter' || cur.k === D) return null;
    return (
      <text x={X(cur.k, cur.i)} y={r2(Y(cur.k) - s - 5)} textAnchor="middle" style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--accent)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
        {`(${fmtV(cur.alpha)}, ${fmtV(cur.beta)})`}
      </text>
    );
  })();

  const qi = Math.round(q * 10);
  const series = [
    ...RATIO.map((r) => ({ name: r.name, color: r.color, points: r.values.map((v, j) => [Q_GRID[j], v] as [number, number]) })),
    { name: en ? 'equal cost' : 'igual coste', color: 'var(--ink-3)', dashed: true, points: [[0, 1], [1, 1]] as [number, number][] },
  ];

  const reset = () => {
    setAlgo('pvs');
    setQ(0.5);
    setSeed(17);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Step through the search; change ordering quality and compare PVS with alpha-beta in this tree and chart." : "Recorre la búsqueda paso a paso; cambia la calidad de la ordenación y compara PVS con alfa-beta en este árbol y en la gráfica."}
      controls={
        <>
          <Segmented<'ab' | 'pvs'>
            label={en ? "Algorithm" : "Algoritmo"}
            value={algo}
            onChange={setAlgo}
            options={[
              { value: 'ab', label: en ? 'Alpha-beta' : 'Alfa-beta' },
              { value: 'pvs', label: 'PVS' },
            ]}
          />
          <Slider label={en ? "Ordering quality, $q$" : "Calidad de la ordenación, $q$"} value={q} min={0} max={1} step={0.1} onChange={(v) => setQ(Math.round(v * 10) / 10)} format={(v) => num(v, 1)} />
          <Button onClick={() => setSeed(seed + 1)}>{en ? 'Another tree' : 'Otro árbol'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Leaves in this tree: alpha-beta · PVS" : "Hojas en este árbol: alfa-beta · PVS"} value={`${tAB.leaves} · ${tPV.leaves}`} emphasis />
          <Readout label={en ? "PVS re-searches" : "Re-búsquedas de PVS"} value={String(tPV.researches)} />
          <Readout label={en ? "Root value (both agree)" : "Valor de la raíz (los dos coinciden)"} value={`${tAB.value} · ${tPV.value}`} />
          <Readout label={en ? "Leaves evaluated so far" : "Hojas evaluadas hasta este paso"} value={`${view.leaves} ${en ? "of" : "de"} ${trace.leaves}`} />
          <Readout label={`${en ? "Mean PVS / alpha-beta ratio with" : "Cociente medio PVS / alfa-beta con"} q = ${num(q, 1)}, ${en ? "for" : "para"} b = 3 · 5 · 8`} value={RATIO.map((r) => num(r.values[qi], 2)).join(' · ')} />
          {cur && (
            <Callout tone={cur.kind === 'research' ? 'warn' : 'info'}>
              <RichText text={describe(cur, en)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? "Game tree with b = 3 and d = 3 searched by alpha-beta or PVS" : "Árbol de juego con b = 3 y d = 3 recorrido por alfa-beta o por PVS"}>
          {edges}
          {marks}
          {nodes}
          {win}
        </svg>
        <Player locale={locale} stepper={st} label={(k) => `${en ? "step" : "paso"} ${k + 1} / ${events.length}`} />
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: 'MAX (▲)', color: COL.max, kind: 'area' },
              { label: 'MIN (▼)', color: COL.min, kind: 'area' },
              { label: en ? 'searched with a null window' : 'buscado con ventana nula', color: COL.nul, kind: 'dash' },
              { label: en ? 're-searched with a full window' : 'vuelto a buscar con ventana completa', color: COL.re, kind: 'line' },
              { label: en ? 'pruned branch' : 'rama podada', color: VIZ(8), kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ marginTop: '0.8rem' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? 'PVS leaves divided by alpha-beta leaves (average across hundreds of random trees): below the dashed line, PVS saves work' : 'Hojas de PVS divididas por las de alfa-beta (media sobre cientos de árboles aleatorios): por debajo de la línea discontinua, PVS ahorra'} />
          </div>
          <LineChart series={series} x={{ label: en ? 'ordering quality q' : 'calidad de la ordenación q', domain: [0, 1] }} y={{ label: en ? 'PVS / alpha-beta leaves' : 'hojas PVS / alfa-beta', domain: [0.8, 1.6] }} height={narrow ? 190 : 220} marker={q} endDots={false} />
        </div>
      </div>
    </Widget>
  );
}
