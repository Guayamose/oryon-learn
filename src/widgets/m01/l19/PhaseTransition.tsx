import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, LineChart, useWidth, type Series } from '@/widgets/kit';
import { dpllGen, median, mulberry, randomKSat, type FastResult } from './lib';

/*
  Interactivo 3 de m01-l19: la transición de fase de 3-SAT aleatorio.
  Pregunta: ¿dónde están las instancias difíciles, y qué pasa al crecer n?
  Para n ∈ {50, 100, 150} y α = m/n en una rejilla de 3 a 6 se generan K fórmulas aleatorias (3 variables distintas
  por cláusula, signos al azar) y se resuelven con el DPLL de la lección (propagación unitaria y Jeroslow-Wang). El
  cálculo es real y avanza en segundo plano. Arriba, la fracción de satisfacibles; abajo, la mediana del tamaño del
  árbol (escala logarítmica). Las curvas se cruzan cerca de 4.27 y se afilan al crecer n; el coste tiene su pico ahí.
*/

const ALPHAS = Array.from({ length: 16 }, (_, i) => Math.round((3 + 0.2 * i) * 10) / 10);
const NS = [50, 100, 150] as const;
const NCOL: Record<number, string> = { 50: 'var(--viz-3)', 100: 'var(--viz-1)', 150: 'var(--viz-5)' };
const LOG10_2 = Math.log10(2);
const LOG10_78 = Math.log10(7 / 8);

interface Cell {
  sat: number;
  done: number;
  nodes: number[];
}
type Table = Record<string, Cell>;
const key = (n: number, a: number) => `${n}|${a}`;

export default function PhaseTransition() {
  const [K, setK] = useState<'15' | '30' | '60'>('30');
  const [with150, setWith150] = useState(true);
  const [alpha, setAlpha] = useState(4.2);
  const [seed, setSeed] = useState(1);
  const [table, setTable] = useState<Table>({});
  const [running, setRunning] = useState(false);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 520;
  const runRef = useRef(0);

  const ns = with150 ? [...NS] : [50, 100];
  const k = Number(K);
  const totalJobs = ns.length * ALPHAS.length * k;

  useEffect(() => {
    const id = ++runRef.current;
    const T: Table = {};
    // trabajos en orden: primero n = 50 entero, luego 100, luego 150; dentro, instancia s para todas las α
    const jobs: [number, number, number][] = [];
    for (const n of ns) for (let s = 0; s < k; s++) for (const a of ALPHAS) jobs.push([n, a, s]);
    let j = 0;
    let gen: Generator<number, FastResult, void> | null = null;
    let cur: [number, number, number] | null = null;
    setTable({});
    setRunning(true);
    let timer = 0;
    const tick = () => {
      if (runRef.current !== id) return;
      const t0 = performance.now();
      while (performance.now() - t0 < 24) {
        if (!gen) {
          if (j >= jobs.length) break;
          cur = jobs[j++];
          const [n, a, s] = cur;
          const F = randomKSat(n, Math.round(a * n), 3, mulberry(seed * 1_000_003 + n * 7919 + Math.round(a * 10) * 131 + s));
          gen = dpllGen(F, n, 3_000_000, 1500);
        }
        const r = gen.next();
        if (r.done) {
          const [n, a] = cur!;
          const c = (T[key(n, a)] ??= { sat: 0, done: 0, nodes: [] });
          c.done++;
          if (r.value.sat) c.sat++;
          c.nodes.push(r.value.nodes);
          gen = null;
        }
      }
      setTable({ ...T });
      if (j >= jobs.length && !gen) {
        setRunning(false);
        return;
      }
      timer = window.setTimeout(tick, 0);
    };
    timer = window.setTimeout(tick, 30);
    return () => {
      runRef.current++;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, with150, seed]);

  const done = Object.values(table).reduce((s, c) => s + c.done, 0);

  const { pSeries, cSeries, maxNodes } = useMemo(() => {
    const pS: Series[] = [];
    const cS: Series[] = [];
    let mx = 10;
    for (const n of ns) {
      const pts: [number, number][] = [];
      const cps: [number, number][] = [];
      for (const a of ALPHAS) {
        const c = table[key(n, a)];
        if (!c || !c.done) continue;
        pts.push([a, c.sat / c.done]);
        const md = median(c.nodes);
        cps.push([a, md]);
        mx = Math.max(mx, md);
      }
      if (pts.length) {
        pS.push({ name: `n = ${n}`, points: pts, color: NCOL[n] });
        cS.push({ name: `n = ${n}`, points: cps, color: NCOL[n] });
      }
    }
    return { pSeries: pS, cSeries: cS, maxNodes: mx };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, with150]);

  const refP: Series[] = [
    { name: 'α ≈ 4.27 (empírico)', points: [[4.27, 0], [4.27, 1]], color: 'var(--ink-2)', dashed: true },
    { name: 'primer momento: 5.19', points: [[5.19, 0], [5.19, 1]], color: 'var(--viz-8)', dashed: true },
  ];
  const refC: Series[] = [{ name: 'α ≈ 4.27', points: [[4.27, 1], [4.27, maxNodes * 1.5]], color: 'var(--ink-2)', dashed: true }];

  const a = ALPHAS.reduce((b, x) => (Math.abs(x - alpha) < Math.abs(b - alpha) ? x : b), ALPHAS[0]);
  const rows = ns.map((n) => {
    const c = table[key(n, a)];
    const e = n * (LOG10_2 + a * LOG10_78);
    return { n, c, e };
  });

  return (
    <Widget
      onReset={() => {
        setK('30');
        setWith150(true);
        setAlpha(4.2);
        setSeed(1);
      }}
      hint="El cálculo avanza solo. Mueve α y compara las tres curvas: ¿dónde se cruzan y dónde está el pico de coste?"
      controls={
        <>
          <Slider label="Cociente α = m/n" value={alpha} min={3} max={6} step={0.2} onChange={setAlpha} format={(v) => v.toFixed(1)} />
          <Segmented label="Fórmulas por punto (K)" value={K} options={[{ value: '15', label: '15' }, { value: '30', label: '30' }, { value: '60', label: '60' }]} onChange={setK} />
          <Toggle label="Incluir n = 150 (más lento)" checked={with150} onChange={setWith150} />
          <Button onClick={() => setSeed(seed + 1)}>Otras fórmulas</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Fórmulas resueltas" value={`${done} / ${totalJobs}${running ? ' …' : ''}`} />
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
            En α = {a.toFixed(1)}: satisfacibles · mediana de nodos
          </div>
          {rows.map(({ n, c }) => (
            <Readout key={n} label={`n = ${n}`} value={c && c.done ? `${c.sat}/${c.done} · ${Math.round(median(c.nodes))}` : 'calculando'} color={NCOL[n]} />
          ))}
          <Readout label={`Primer momento con n = 100: $\\E[N] = 2^n (7/8)^{\\alpha n}$`} value={`10^{${rows[1].e.toFixed(1)}}`} tex />
          <Callout tone={a < 4.0 ? 'good' : a > 4.6 ? 'warn' : 'info'}>
            <RichText
              text={
                a < 4.0
                  ? 'Pocas restricciones: casi todas las fórmulas son satisfacibles y DPLL encuentra un modelo casi sin volver atrás.'
                  : a > 4.6
                    ? `Muchas restricciones: casi todas son insatisfacibles, y la propagación encuentra contradicciones pronto. ${a > 5.19 ? 'Aquí ya $\\E[N] \\to 0$: por la desigualdad de Markov, la probabilidad de ser satisfacible tiende a 0.' : 'Aún $\\E[N]$ crece con $n$, pero casi ninguna fórmula tiene modelo: la media la dominan unas pocas fórmulas con muchísimos modelos.'}`
                    : 'Zona crítica: la fracción de satisfacibles cae de casi 1 a casi 0, cada vez más deprisa al crecer $n$, y encontrar un modelo o demostrar que no lo hay cuesta más que en ningún otro sitio.'
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>Fracción de fórmulas satisfacibles</div>
        <LineChart series={[...pSeries, ...refP]} x={{ label: 'α = m/n', domain: [3, 6] }} y={{ label: 'P(satisfacible)', domain: [0, 1] }} height={narrow ? 210 : 240} marker={a} endDots={false} />
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.15rem 0.2rem' }}>Mediana del tamaño del árbol de DPLL (nodos)</div>
        <LineChart series={[...cSeries, ...refC]} x={{ label: 'α = m/n', domain: [3, 6] }} y={{ label: 'nodos', log: true, domain: [1, maxNodes * 1.5] }} height={narrow ? 210 : 240} marker={a} endDots={false} />
      </div>
    </Widget>
  );
}
