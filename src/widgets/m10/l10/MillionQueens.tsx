import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Legend, LineChart, useThemeTokens, useWidth, rng, fmtCount, num, VIZ } from '@/widgets/kit';
import { QueensMC, ColoringMC, plantedGraph, type McEngine } from './lib';

/*
  Interactivo 3 de m10-l10: el millón de reinas (bueno, cien mil).
  Pregunta: ¿por qué min-conflicts resuelve n-reinas en un número de pasos casi constante y dónde se atasca?
  Min-conflicts real: en cada paso, una variable en conflicto al azar pasa al valor de menos conflictos
  (empates al azar); con probabilidad p (ruido) pasa a un valor al azar. Inicialización voraz de Minton et al.
  (1990) o aleatoria. Problema contrario: 3-coloración de un grafo disperso aleatorio con una coloración
  plantada (n = 200), donde Minton et al. ya señalan que el método es menos eficaz.
  Datos: todo se calcula en vivo con QueensMC y ColoringMC (lib.ts) y rng(seed) del kit.
*/

type Prob = 'queens' | 'color';
type Init = 'greedy' | 'random';
const NS = [8, 16, 32, 64, 100, 300, 1000, 3000, 10000, 30000, 100000];
const RANDOM_MAX = 20000;
const COLOR_N = 200;
const COLOR_MAX_STEPS = 20000;
const QUEENS_MAX_STEPS = 200000;

interface Sweep {
  done: boolean;
  rows: { n: number; greedy: number[]; random: number[]; c0: number[] }[];
}

export default function MillionQueens() {
  const [prob, setProb] = useState<Prob>('queens');
  const [nIdx, setNIdx] = useState(6);
  const [init, setInit] = useState<Init>('greedy');
  const [noise, setNoise] = useState(0);
  const [deg, setDeg] = useState(3);
  const [seed, setSeed] = useState(1);
  const [running, setRunning] = useState(false);
  const [tick, setTick] = useState(0);
  const [sweep, setSweep] = useState<Sweep | null>(null);
  const engineRef = useRef<McEngine | null>(null);
  const histRef = useRef<[number, number][]>([]);
  const stuckRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tokens = useThemeTokens();
  const [wrapRef, width] = useWidth<HTMLDivElement>(560, 260);
  const S = Math.max(220, Math.min(width, 380));

  const n = prob === 'queens' ? NS[nIdx] : COLOR_N;
  const effInit: Init = prob === 'queens' && init === 'random' && n > RANDOM_MAX ? 'greedy' : init;
  const graph = useMemo(() => (prob === 'color' ? plantedGraph(COLOR_N, deg, rng(1000 + seed).uniform) : null), [prob, deg, seed]);

  // construir el motor
  useEffect(() => {
    const u = rng(seed).uniform;
    engineRef.current = prob === 'queens' ? new QueensMC(n, effInit, u) : new ColoringMC(graph!.adj, effInit, u);
    histRef.current = [[0, engineRef.current.conflicted()]];
    stuckRef.current = false;
    setRunning(true);
    setTick((t) => t + 1);
  }, [prob, n, effInit, seed, graph]);

  // bucle de animación
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const loop = () => {
      const e = engineRef.current;
      if (!e) return;
      const t0 = performance.now();
      const cap = prob === 'queens' ? QUEENS_MAX_STEPS : COLOR_MAX_STEPS;
      let alive = true;
      while (performance.now() - t0 < 14) {
        if (e.steps >= cap || !e.step(noise)) {
          alive = false;
          break;
        }
        const h = histRef.current;
        const every = Math.max(1, Math.floor(e.steps / 400));
        if (e.steps % every === 0) h.push([e.steps, e.conflicted()]);
        if (prob === 'color' && noise === 0 && e.steps % 100 === 0 && e.strictMinimum()) {
          stuckRef.current = true;
          alive = false;
          break;
        }
        if (prob === 'queens' && e.steps % 32 === 0) break; // en n grande cada paso cuesta O(n)
      }
      histRef.current.push([e.steps, e.conflicted()]);
      setTick((t) => t + 1);
      if (alive) raf = requestAnimationFrame(loop);
      else setRunning(false);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, noise, prob]);

  // dibujo
  useEffect(() => {
    const cv = canvasRef.current;
    const e = engineRef.current;
    if (!cv || !e) return;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    cv.width = Math.round(S * dpr);
    cv.height = Math.round(S * dpr);
    const g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = tokens.surface;
    g.fillRect(0, 0, S, S);
    const bad = tokens.viz[7];
    if (e instanceof QueensMC) {
      const N = e.n;
      if (N <= 64) {
        const c = S / N;
        for (let r = 0; r < N; r++)
          for (let i = 0; i < N; i++) {
            if ((r + i) % 2 === 1) {
              g.fillStyle = tokens.grid;
              g.fillRect(i * c, r * c, c, c);
            }
          }
        for (let i = 0; i < N; i++) {
          g.beginPath();
          g.arc((i + 0.5) * c, (e.q[i] + 0.5) * c, Math.max(2, c * 0.34), 0, 2 * Math.PI);
          g.fillStyle = e.isConflicted(i) ? bad : tokens.viz[0];
          g.fill();
        }
      } else {
        g.fillStyle = tokens.viz[0];
        const sc = S / N;
        const sz = Math.max(N <= 5000 ? 2 : 1, Math.min(3, sc));
        for (let i = 0; i < N; i++) g.fillRect(i * sc, e.q[i] * sc, sz, sz);
        g.strokeStyle = bad;
        g.lineWidth = 2;
        let shown = 0;
        for (let i = 0; i < N && shown < 400; i++)
          if (e.isConflicted(i)) {
            shown++;
            g.beginPath();
            g.arc(i * sc, e.q[i] * sc, 5, 0, 2 * Math.PI);
            g.stroke();
          }
      }
    } else if (e instanceof ColoringMC) {
      const cols = 20;
      const rows = Math.ceil(e.n / cols);
      const c = S / cols;
      const pos = (v: number): [number, number] => [((v % cols) + 0.5) * c, ((Math.floor(v / cols) + 0.5) * S) / rows];
      // aristas en conflicto
      g.strokeStyle = bad;
      g.lineWidth = 1.5;
      for (let v = 0; v < e.n; v++)
        for (const w of e.adj[v])
          if (w > v && e.x[w] === e.x[v]) {
            const [x1, y1] = pos(v);
            const [x2, y2] = pos(w);
            g.beginPath();
            g.moveTo(x1, y1);
            g.lineTo(x2, y2);
            g.stroke();
          }
      for (let v = 0; v < e.n; v++) {
        const [x, y] = pos(v);
        g.beginPath();
        g.arc(x, y, c * 0.32, 0, 2 * Math.PI);
        g.fillStyle = tokens.viz[[0, 1, 2][e.x[v]]];
        g.fill();
        if (e.conf[v] > 0) {
          g.lineWidth = 2;
          g.strokeStyle = bad;
          g.stroke();
        }
      }
    }
  }, [tick, S, tokens]);

  const e = engineRef.current;
  const steps = e?.steps ?? 0;
  const conf = e?.conflicted() ?? 0;
  const init0 = e instanceof QueensMC || e instanceof ColoringMC ? e.initConflicted : 0;
  const hist = histRef.current;
  const cap = prob === 'queens' ? QUEENS_MAX_STEPS : COLOR_MAX_STEPS;
  const state = conf === 0 ? 'solved' : stuckRef.current ? 'stuck' : steps >= cap ? 'cap' : running ? 'running' : 'idle';

  const runSweep = useCallback(() => {
    setRunning(false);
    const sizes = [10, 100, 1000, 10000, 100000];
    const res: Sweep = { done: false, rows: sizes.map((m) => ({ n: m, greedy: [], random: [], c0: [] })) };
    setSweep({ ...res });
    const jobs: { k: number; kind: Init; s: number }[] = [];
    sizes.forEach((m, k) => {
      for (let s = 1; s <= 3; s++) {
        jobs.push({ k, kind: 'greedy', s });
        if (m <= 10000) jobs.push({ k, kind: 'random', s });
      }
    });
    let j = 0;
    const next = () => {
      if (j >= jobs.length) {
        res.done = true;
        setSweep({ ...res, rows: res.rows.map((r) => ({ ...r })) });
        return;
      }
      const { k, kind, s } = jobs[j++];
      const eng = new QueensMC(sizes[k], kind, rng(100 * s + k).uniform);
      if (kind === 'greedy') res.rows[k].c0.push(eng.initConflicted);
      while (eng.steps < QUEENS_MAX_STEPS && eng.step(0));
      res.rows[k][kind].push(eng.steps);
      setSweep({ ...res, rows: res.rows.map((r) => ({ ...r })) });
      setTimeout(next, 0);
    };
    setTimeout(next, 0);
  }, []);

  const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
  const sweepSeries = sweep
    ? [
        { name: 'voraz (pasos de reparación)', color: VIZ(1), points: sweep.rows.filter((r) => r.greedy.length).map((r) => [r.n, mean(r.greedy)] as [number, number]) },
        { name: 'aleatoria (pasos de reparación)', color: VIZ(2), points: sweep.rows.filter((r) => r.random.length).map((r) => [r.n, mean(r.random)] as [number, number]) },
      ].filter((s) => s.points.length)
    : [];

  const callout = (() => {
    if (state === 'solved')
      return prob === 'queens'
        ? `Resuelto en ${fmtCount(steps)} pasos con ${fmtCount(n)} reinas. La asignación ${effInit === 'greedy' ? 'voraz empezó con solo ' + init0 + ' reinas en conflicto' : 'aleatoria empezó con ' + fmtCount(init0) + ' reinas en conflicto'}.`
        : `Coloración encontrada en ${fmtCount(steps)} pasos.`;
    if (state === 'stuck') return `**Mínimo local estricto** con ${conf} vértices en conflicto: cada vértice en conflicto tiene ya su color de menos conflictos y es el único. Sin ruido, min-conflicts no se moverá nunca de aquí. Sube el ruido.`;
    if (state === 'cap') return `Sin solución tras ${fmtCount(cap)} pasos: quedan ${conf} variables en conflicto.`;
    if (prob === 'queens' && init === 'random' && n > RANDOM_MAX) return `Con ${fmtCount(n)} reinas la inicialización aleatoria necesitaría del orden de n pasos de coste n cada uno; se usa la voraz.`;
    return prob === 'queens' ? 'Pulsa «Resolver». Prueba a subir n hasta 100 000 y compara las dos inicializaciones.' : 'Pulsa «Resolver» con ruido 0 y mira si llega a 0 conflictos. Después sube el ruido.';
  })();

  return (
    <Widget
      layout="side"
      onReset={() => {
        setProb('queens');
        setNIdx(6);
        setInit('greedy');
        setNoise(0);
        setDeg(3);
        setSeed(1);
        setSweep(null);
      }}
      hint="Resuelve, cambia n, la inicialización y el ruido. «Barrido en n» repite el experimento de Minton et al. con 3 semillas por tamaño."
      controls={
        <>
          <Segmented<Prob>
            label="Problema"
            value={prob}
            onChange={(p) => {
              setProb(p);
              setSweep(null);
            }}
            options={[
              { value: 'queens', label: 'n reinas' },
              { value: 'color', label: '3-coloración dispersa' },
            ]}
          />
          {prob === 'queens' ? (
            <Slider label="Número de reinas n" value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => fmtCount(NS[Math.round(v)])} />
          ) : (
            <Slider label="Grado medio del grafo (n = 200)" value={deg} min={2.5} max={5} step={0.1} onChange={setDeg} format={(v) => num(v, 1)} />
          )}
          <Segmented<Init>
            label="Asignación inicial"
            value={init}
            onChange={setInit}
            options={[
              { value: 'greedy', label: 'Voraz' },
              { value: 'random', label: 'Aleatoria' },
            ]}
          />
          <Slider label="Ruido p (paso aleatorio)" value={noise} min={0} max={0.3} step={0.01} onChange={setNoise} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setRunning(!running)} disabled={state === 'solved' || state === 'stuck' || state === 'cap'}>
              {running ? 'Pausa' : 'Resolver'}
            </Button>
            <Button onClick={() => setSeed(seed + 1)}>Otra semilla</Button>
            {prob === 'queens' && <Button onClick={runSweep}>Barrido en n</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Pasos de reparación" value={fmtCount(steps)} emphasis />
          <Readout label={prob === 'queens' ? 'Reinas en conflicto: al inicio · ahora' : 'Vértices en conflicto: al inicio · ahora'} value={`${fmtCount(init0)} · ${fmtCount(conf)}`} />
          {e instanceof QueensMC && effInit === 'greedy' && <Readout label="Columnas de la voraz que recorrieron las n filas" value={fmtCount(e.fullScans)} />}
          <Callout tone={state === 'solved' ? 'good' : state === 'stuck' || state === 'cap' ? 'warn' : 'info'}>
            <RichText text={callout} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <canvas ref={canvasRef} style={{ width: S, height: S, display: 'block', borderRadius: 6, border: '1px solid var(--viz-grid)' }} aria-label={prob === 'queens' ? 'Tablero: una reina por columna; en rojo las que están en conflicto' : 'Vértices del grafo coloreados; en rojo los conflictos'} />
        </div>
        <Legend
          items={
            prob === 'queens'
              ? [
                  { label: n <= 64 ? 'reina sin conflicto' : 'reina (columna, fila) a escala', color: VIZ(1), kind: 'dot' },
                  { label: 'reina en conflicto', color: VIZ(8), kind: 'dot' },
                ]
              : [
                  { label: 'tres colores', color: VIZ(1), kind: 'dot' },
                  { label: 'arista con los dos extremos del mismo color', color: VIZ(8), kind: 'line' },
                ]
          }
        />
        <LineChart
          height={170}
          endDots={false}
          series={[{ name: prob === 'queens' ? 'reinas en conflicto' : 'vértices en conflicto', color: VIZ(8), points: hist.length > 1 ? hist : [[0, conf], [1, conf]] }]}
          x={{ label: 'paso de reparación', format: (v) => fmtCount(Math.round(v)) }}
          y={{ label: 'en conflicto' }}
        />
        {sweep && (
          <div style={{ marginTop: '0.5rem' }}>
            <LineChart height={190} series={sweepSeries} x={{ label: 'n (escala logarítmica)', log: true, domain: [10, 100000] }} y={{ label: 'pasos medios', log: true }} />
            <p style={{ font: '500 12px var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0 0' }}>
              {sweep.rows
                .filter((r) => r.greedy.length)
                .map((r) => `n = ${fmtCount(r.n)}: voraz ${num(mean(r.greedy), 0)} pasos (empieza con ${num(mean(r.c0), 1)} en conflicto)${r.random.length ? `, aleatoria ${fmtCount(Math.round(mean(r.random)))}` : ''}`)
                .join(' · ')}
              {sweep.done ? '' : ' · calculando…'}
            </p>
          </div>
        )}
      </div>
    </Widget>
  );
}
