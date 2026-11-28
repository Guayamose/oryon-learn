import { useMemo, useState } from 'react';
import { Widget, Toggle, Slider, Button, Readout, Legend, Callout, RichText, useWidth, useNarrow, r2, num, pct, rng, VIZ } from '@/widgets/kit';
import { queensHC, type QueensRun } from './lib';

/*
  Interactivo 3 de m10-l04: la aritmética de los reinicios.
  Pregunta: si un intento de hill climbing tiene probabilidad p de éxito, ¿cuántos intentos hacen falta?
  El widget ejecuta de verdad hill climbing de mayor pendiente en ocho reinas (56 vecinos, desempate aleatorio).
  El lector lanza tandas de intentos y ve el histograma de conflictos finales y la tasa de éxito medida p̂ (unos
  14 %; con movimientos laterales, más del 90 %). La gráfica compara la probabilidad acumulada de haber tenido éxito
  en k intentos, medida agrupando la secuencia real de intentos, con la fórmula geométrica 1 − (1 − p̂)^k.
*/

const N = 8;

function runBatch(count: number, seed: number, side: number): QueensRun[] {
  const r = rng(seed);
  return Array.from({ length: count }, () => queensHC(N, r, side));
}

function Board({ run, size, locale = 'es' }: { run: QueensRun; size: number; locale?: 'es' | 'en' }) {
  const cs = size / N;
  const attacked = new Set<number>();
  const s = run.final;
  for (let i = 0; i < N; i++)
    for (let j = i + 1; j < N; j++)
      if (s[i] === s[j] || Math.abs(s[i] - s[j]) === j - i) {
        attacked.add(i);
        attacked.add(j);
      }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={locale === 'en' ? `Final board of last attempt: ${run.h} conflicting pairs` : `Tablero final del último intento: ${run.h} pares en conflicto`} style={{ display: 'block', maxWidth: '100%' }}>
      {Array.from({ length: N * N }, (_, k) => {
        const x = k % N;
        const y = Math.floor(k / N);
        return <rect key={k} x={r2(x * cs)} y={r2(y * cs)} width={r2(cs)} height={r2(cs)} fill={(x + y) % 2 ? 'var(--viz-grid)' : 'var(--viz-surface)'} />;
      })}
      {s.map((row, c) => (
        <circle key={c} cx={r2((c + 0.5) * cs)} cy={r2((row + 0.5) * cs)} r={r2(cs * 0.32)} fill={attacked.has(c) ? VIZ(8) : 'var(--ink)'} />
      ))}
      <rect x={0.5} y={0.5} width={size - 1} height={size - 1} fill="none" stroke="var(--viz-axis)" />
    </svg>
  );
}

export default function RestartArithmetic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [count, setCount] = useState(500);
  const [seed, setSeed] = useState(1);
  const [side, setSide] = useState(false);
  const [k, setK] = useState(10);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const narrow = useNarrow();

  const runs = useMemo(() => runBatch(count, seed, side ? 100 : 0), [count, seed, side]);
  const succ = runs.filter((x) => x.h === 0);
  const p = succ.length / runs.length;
  const se = Math.sqrt((p * (1 - p)) / runs.length);
  const meanS = succ.length ? succ.reduce((a, x) => a + x.steps, 0) / succ.length : NaN;
  const fails = runs.filter((x) => x.h > 0);
  const meanF = fails.length ? fails.reduce((a, x) => a + x.steps, 0) / fails.length : 0;
  const expSteps = p > 0 ? meanS + ((1 - p) / p) * meanF : NaN;

  // histograma de conflictos finales
  const hmaxVal = Math.max(4, ...runs.map((x) => x.h));
  const hist = Array.from({ length: hmaxVal + 1 }, (_, h) => runs.filter((x) => x.h === h).length);

  // intentos hasta el primer éxito, cortando la secuencia real de intentos en rachas
  const waits: number[] = [];
  let cur = 0;
  for (const x of runs) {
    cur++;
    if (x.h === 0) {
      waits.push(cur);
      cur = 0;
    }
  }
  const KMAX = 40;
  const emp = Array.from({ length: KMAX }, (_, i) => (waits.length ? waits.filter((w) => w <= i + 1).length / waits.length : 0));
  const theo = Array.from({ length: KMAX }, (_, i) => 1 - (1 - p) ** (i + 1));

  // geometría
  const W = width;
  const boardSize = narrow ? Math.min(150, W * 0.42) : 170;
  const histW = narrow ? W - boardSize - 12 : Math.max(200, W - boardSize - 20);
  const HH = boardSize;
  const bw = histW / hist.length;
  const hmax = Math.max(...hist, 1);
  const H2 = narrow ? 170 : 200;
  const m = { l: 34, r: 10, t: 8, b: 30 };
  const cx = (i: number) => r2(m.l + (i / (KMAX - 1)) * (W - m.l - m.r));
  const cy = (v: number) => r2(m.t + (1 - v) * (H2 - m.t - m.b));

  const hint = en ? (side ? 'With up to 100 consecutive sideways moves, each attempt is longer but almost always finds a solution.' : 'Run more attempts or change the seed: the measured rate fluctuates around a fixed value.') : side
    ? 'Con hasta 100 movimientos laterales seguidos, cada intento es más largo pero casi siempre llega a una solución.'
    : 'Lanza más intentos o cambia la semilla: la tasa medida fluctúa alrededor de un valor fijo.';

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setCount(500);
        setSeed(1);
        setSide(false);
        setK(10);
      }}
      hint={en ? 'Each attempt starts from a random board and climbs the steepest slope until no neighbor improves. Adjust $k$ to see how many restarts you need.' : 'Cada intento parte de un tablero aleatorio y sube por la mayor pendiente hasta que ningún vecino mejora. Mueve $k$ para ver cuántos reinicios necesitas.'}
      controls={
        <>
          <Slider label={en ? 'Attempts in batch' : 'Intentos en la tanda'} value={count} min={100} max={3000} step={100} onChange={setCount} format={(v) => String(v)} />
          <Toggle label={en ? 'Sideways moves (up to 100 consecutive)' : 'Movimientos laterales (hasta 100 seguidos)'} checked={side} onChange={setSide} />
          <Slider label={en ? 'Restarts $k$' : 'Reinicios $k$'} value={k} min={1} max={KMAX} step={1} onChange={setK} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch (seed' : 'Otra tanda (semilla'} {seed + 1})</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`Measured success rate $\hat p$` : String.raw`Tasa de éxito medida $\hat p$`} value={`${pct(p, 1)} ± ${pct(1.96 * se, 1)}`} emphasis />
          <Readout label={en ? String.raw`Expected attempts $1/\hat p$` : String.raw`Intentos esperados $1/\hat p$`} value={p > 0 ? num(1 / p, 2) : '∞'} />
          <Readout label={en ? 'Mean steps: success / failure' : 'Pasos medios: éxito / fracaso'} value={`${num(meanS, 1)} / ${num(meanF, 1)}`} />
          <Readout label={en ? 'Expected steps to solve' : 'Pasos esperados hasta resolver'} value={num(expSteps, 1)} />
          <Readout label={`${en ? 'Success in' : 'Éxito en'} ${k} ${en ? 'attempts' : 'intentos'}: $1 - (1 - \\hat p)^k$`} value={pct(theo[k - 1], 1)} color={VIZ(1)} />
          <Readout label={`${en ? 'Success in' : 'Éxito en'} ${k} ${en ? 'attempts: measured' : 'intentos: medido'}`} value={waits.length ? pct(emp[k - 1], 1) : '−'} color={VIZ(2)} />
          <Callout tone="info">
            <RichText text={hint} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'flex', gap: narrow ? 12 : 20, alignItems: 'flex-end', flexWrap: 'nowrap' }}>
          <div style={{ flex: '0 0 auto' }}>
            <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'Last attempt' : 'Último intento'}: {runs[runs.length - 1].h} {en ? 'conflicts' : 'conflictos'}</div>
            <Board locale={locale} run={runs[runs.length - 1]} size={r2(boardSize)} />
          </div>
          <div style={{ flex: '1 1 0', minWidth: 0 }}>
            <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{en ? 'Conflicting pairs at completion' : 'Pares en conflicto al terminar'}</div>
            <svg width="100%" viewBox={`0 0 ${r2(histW)} ${HH}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Histogram of final conflicts' : 'Histograma de conflictos finales'}>
              {hist.map((c, h) => {
                const y = r2(HH - 22 - (c / hmax) * (HH - 40));
                return (
                  <g key={h}>
                    <rect x={r2(h * bw + 3)} y={y} width={r2(Math.max(2, bw - 6))} height={r2(HH - 22 - y)} fill={h === 0 ? VIZ(3) : VIZ(8)} opacity={h === 0 ? 0.9 : 0.6} />
                    <text x={r2(h * bw + bw / 2)} y={r2(y - 4)} textAnchor="middle" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                      {c}
                    </text>
                    <text x={r2(h * bw + bw / 2)} y={HH - 8} textAnchor="middle" style={{ font: '400 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                      {h}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Probability of solving the problem in at most $k$ attempts' : 'Probabilidad de haber resuelto el problema en a lo sumo $k$ intentos'} />
        </div>
        <svg width="100%" viewBox={`0 0 ${W} ${H2}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Cumulative success probability versus attempts' : 'Probabilidad acumulada de éxito frente al número de intentos'}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={m.l} x2={W - m.r} y1={cy(v)} y2={cy(v)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={r2(cy(v) + 4)} textAnchor="end" style={{ font: '400 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {v}
              </text>
            </g>
          ))}
          {[1, 10, 20, 30, 40].map((t) => (
            <text key={t} x={cx(t - 1)} y={H2 - 12} textAnchor="middle" style={{ font: '400 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {t}
            </text>
          ))}
          <text x={r2((m.l + W - m.r) / 2)} y={H2 - 0.5} textAnchor="middle" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {en ? 'attempts k' : 'intentos k'}
          </text>
          <line x1={cx(k - 1)} x2={cx(k - 1)} y1={m.t} y2={H2 - m.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
          <polyline points={theo.map((v, i) => `${cx(i)},${cy(v)}`).join(' ')} fill="none" stroke={VIZ(1)} strokeWidth={2} />
          {waits.length > 0 && emp.map((v, i) => <circle key={i} cx={cx(i)} cy={cy(v)} r={2.6} fill={VIZ(2)} />)}
          <circle cx={cx(k - 1)} cy={cy(theo[k - 1])} r={5} fill={VIZ(1)} stroke="var(--viz-surface)" strokeWidth={2} />
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'geometric formula using measured $\\hat p$' : 'fórmula geométrica con el $\\hat p$ medido', color: VIZ(1), kind: 'line' },
            { label: en ? `measured: runs of attempts to first success (${waits.length} runs)` : `medido: rachas de intentos hasta el primer éxito (${waits.length} rachas)`, color: VIZ(2), kind: 'dot' },
            { label: en ? 'solved attempts (0 conflicts)' : 'intentos resueltos (0 conflictos)', color: VIZ(3), kind: 'area' },
            { label: en ? 'attacked queens' : 'reinas atacadas', color: VIZ(8), kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
