import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, RichText, LineChart } from '@/widgets/kit';
import { atomicSum, bitsOf, exactSum, makeValues, num, r2, relDist, sci, trainRun, treeSum, ulp32, useNarrow, useWidth } from './lib';

/*
  Interactivo 2 de m00-l20: la suma que cambia.
  Pregunta: ¿por qué la misma operación sobre los mismos datos da otro resultado en cada ejecución de la GPU,
  y qué importancia tiene eso después de cientos de pasos de entrenamiento?
  Arriba, N hilos simulados suman N valores float32 con una operación atómica cada uno, en el orden en que «llegan»
  (una permutación distinta por ejecución). Cada ejecución deja un punto en la recta de ulps alrededor del valor
  exacto redondeado, y los bits del último resultado se comparan con los del primero. El modo determinista suma en
  un árbol de orden fijo: siempre el mismo resultado.
  Abajo, cinco entrenamientos idénticos de un MLP 2-16-1 por descenso de gradiente, cuyo gradiente es la suma en
  float32 de los gradientes de 64 ejemplos: uno con orden fijo y cuatro con el orden de cada ejecución. La distancia
  relativa entre parámetros parte de 10⁻⁸; según la tasa de aprendizaje se queda ahí o crece hasta lo macroscópico.
*/

const PRELOAD = 24;
const STEPS = 600;
const EVERY = 5;
const C_RUNS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)'];

function DotPlot({ offsets, det, english }: { offsets: number[]; det: boolean; english: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>(560);
  const counts = new Map<number, number>();
  for (const o of offsets) counts.set(o, (counts.get(o) ?? 0) + 1);
  const keys = [...counts.keys()];
  const span = Math.max(8, ...keys.map((k) => Math.abs(k)));
  const lim = Math.ceil(span * 1.1);
  const maxStack = Math.max(1, ...counts.values());
  const h = 132;
  const m = { l: 12, r: 12, t: 10, b: 30 };
  const sx = (v: number) => r2(m.l + ((v + lim) / (2 * lim)) * (w - m.l - m.r));
  const avail = h - m.t - m.b - 4;
  const dot = Math.max(2.2, Math.min(5, avail / maxStack / 2.1, ((w - m.l - m.r) / (2 * lim)) * 0.45));
  const step = Math.min(dot * 2.1, avail / maxStack);
  const ticks = [-lim, -Math.round(lim / 2), 0, Math.round(lim / 2), lim];
  const last = offsets[offsets.length - 1];
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={w} height={h} role="img" aria-label={english ? 'Results of each run in ulps relative to the exact value' : 'Resultados de cada ejecución en ulps respecto al valor exacto'} style={{ display: 'block' }}>
        <line x1={m.l} x2={w - m.r} y1={h - m.b} y2={h - m.b} stroke="var(--viz-axis)" />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={sx(t)} x2={sx(t)} y1={h - m.b} y2={h - m.b + 4} stroke="var(--viz-axis)" />
            <text x={sx(t)} y={h - m.b + 16} textAnchor="middle" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {t > 0 ? `+${t}` : String(t).replace('-', '−')}
            </text>
          </g>
        ))}
        <line x1={sx(0)} x2={sx(0)} y1={m.t - 4} y2={h - m.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
        {[...counts.entries()].flatMap(([o, c]) =>
          Array.from({ length: c }, (_, j) => (
            <circle key={`${o}-${j}`} cx={sx(o)} cy={r2(h - m.b - 3 - dot - j * step)} r={r2(dot)} fill={det ? 'var(--viz-3)' : 'var(--viz-1)'} stroke="var(--viz-surface)" strokeWidth={0.8} />
          )),
        )}
        {last !== undefined && <circle cx={sx(last)} cy={r2(h - m.b - 3 - dot - ((counts.get(last) ?? 1) - 1) * step)} r={r2(dot + 2.2)} fill="none" stroke="var(--accent)" strokeWidth={1.8} />}
      </svg>
    </div>
  );
}

function Bits({ v, ref0, english }: { v: number; ref0: number; english: boolean }) {
  const b = bitsOf(v);
  const b0 = bitsOf(ref0);
  const cells = Array.from({ length: 32 }, (_, i) => {
    const k = 31 - i;
    return { bit: (b >>> k) & 1, diff: ((b ^ b0) >>> k) & 1 };
  });
  const group = (i: number) => (i === 0 ? 0 : i <= 8 ? 1 : 2);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', gap: 1, flexWrap: 'nowrap' }} aria-label={english ? 'bits of the latest result' : 'bits del último resultado'}>
        {cells.map((c, i) => (
          <div
            key={i}
            style={{
              flex: '1 1 0',
              maxWidth: 16,
              minWidth: 0,
              height: 20,
              marginLeft: i === 1 || i === 9 ? 4 : 0,
              borderRadius: 2,
              display: 'grid',
              placeItems: 'center',
              font: '600 10px/1 var(--font-mono)',
              color: c.diff ? 'var(--on-accent)' : 'var(--ink-2)',
              background: c.diff ? 'var(--accent)' : group(i) === 1 ? 'var(--surface-3)' : 'var(--surface-2)',
            }}
          >
            {c.bit}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 1, font: '400 0.68rem/1.4 var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>
        <span style={{ flex: '1 1 0', maxWidth: 16 }}>s</span>
        <span style={{ flex: '8 1 0', maxWidth: 8 * 17, marginLeft: 4 }}>{english ? 'exponent' : 'exponente'}</span>
        <span style={{ flex: '23 1 0', marginLeft: 4 }}>{english ? 'mantissa: highlighted bits differ from the first run' : 'mantisa: los bits resaltados difieren de la primera ejecución'}</span>
      </div>
    </div>
  );
}

export default function NondeterministicSum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [logN, setLogN] = useState(12);
  const [det, setDet] = useState(false);
  const [extra, setExtra] = useState(0);
  const [lr, setLr] = useState(1.05);
  const narrow = useNarrow();
  const lrD = useDeferredValue(lr);

  const N = 2 ** logN;
  const x = useMemo(() => makeValues(N), [N]);
  const exact = useMemo(() => exactSum(x), [x]);
  const cr = Math.fround(exact);
  const u = ulp32(cr);
  const tree = useMemo(() => treeSum(x), [x]);

  const nRuns = PRELOAD + extra;
  const results = useMemo(() => (det ? Array.from({ length: nRuns }, () => tree) : Array.from({ length: nRuns }, (_, i) => atomicSum(x, 1000 * logN + i + 1))), [x, det, nRuns, tree, logN]);
  const offsets = results.map((r) => Math.round((r - cr) / u));
  const distinct = new Set(results).size;
  const lo = Math.min(...offsets);
  const hi = Math.max(...offsets);
  const relMax = Math.max(...results.map((r) => Math.abs(r - exact))) / Math.abs(exact);

  const train = useMemo(() => {
    const ref = trainRun(lrD, STEPS, null, 0, EVERY);
    const runs = [1, 2, 3, 4].map((s) => trainRun(lrD, STEPS, det ? null : s, 0, EVERY));
    const floor = 1e-10;
    const dist = runs.map((r) => r.params.map((p, i) => [(i + 1) * EVERY, Math.max(floor, relDist(ref.params[i], p))] as [number, number]).filter((p) => Number.isFinite(p[1])));
    const lossS = [ref, ...runs].map((r) => r.loss.filter((_, i) => i % EVERY === 0).map((L, i) => [i * EVERY, L] as [number, number]).filter((p) => Number.isFinite(p[1])));
    const fin = runs.map((r) => (r.params.length === ref.params.length ? relDist(ref.params[ref.params.length - 1], r.params[r.params.length - 1]) : NaN));
    const finLoss = [ref, ...runs].map((r) => r.loss[r.loss.length - 1]);
    const diverged = finLoss.some((L) => !Number.isFinite(L));
    const all = lossS.flat().map((p) => p[1]);
    const lossDom: [number, number] = [Math.min(5e-4, ...all), Math.max(1, ...all)];
    return { dist, lossS, fin, finLoss, diverged, lossDom };
  }, [lrD, det]);

  const maxFin = Math.max(...train.fin);
  const lossLo = Math.min(...train.finLoss);
  const lossHi = Math.max(...train.finLoss);

  const status = (() => {
    if (english) {
      if (det) return { tone: 'good' as const, text: 'Fixed order: all runs return the same 32 bits, and all five training runs match bit for bit.' };
      if (train.diverged) return { tone: 'warn' as const, text: 'Training diverges at this learning rate: lower $\\eta$.' };
      if (maxFin < 1e-5) return { tone: 'info' as const, text: 'Stable dynamics: the difference remains at rounding level and all five losses agree.' };
      if ((lossHi - lossLo) / lossHi < 0.01) return { tone: 'info' as const, text: 'Parameters now differ noticeably, even though loss barely reflects it.' };
      return { tone: 'warn' as const, text: 'The difference in final bits has grown enough to change training outcomes: same seed, five different models.' };
    }
    if (det) return { tone: 'good' as const, text: 'Orden fijo: todas las ejecuciones dan los mismos 32 bits, y los cinco entrenamientos coinciden bit a bit.' };
    if (train.diverged) return { tone: 'warn' as const, text: 'Con esta tasa de aprendizaje el entrenamiento diverge: baja $\\eta$.' };
    if (maxFin < 1e-5) return { tone: 'info' as const, text: 'Dinámica estable: la diferencia se queda en el nivel del redondeo y las cinco pérdidas coinciden.' };
    if ((lossHi - lossLo) / lossHi < 0.01) return { tone: 'info' as const, text: 'Los parámetros ya difieren de forma apreciable, aunque la pérdida apenas lo note.' };
    return { tone: 'warn' as const, text: 'La diferencia de los últimos bits ha crecido hasta cambiar el resultado del entrenamiento: misma semilla, cinco modelos distintos.' };
  })();

  const reset = () => {
    setLogN(12);
    setDet(false);
    setExtra(0);
    setLr(1.05);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={english ? String.raw`Press “Run” repeatedly and inspect the bits, then enable deterministic mode. Below, change $\eta$.` : String.raw`Pulsa «Ejecutar» varias veces y mira los bits; después activa el modo determinista. Abajo, sube y baja $\eta$.`}
      controls={
        <>
          <Slider label={english ? 'Number of summands $N$' : 'Número de sumandos $N$'} value={logN} min={8} max={16} step={1} onChange={(v) => { setLogN(Math.round(v)); setExtra(0); }} format={(v) => String(2 ** Math.round(v))} />
          <Toggle label={english ? 'Deterministic mode (fixed-order tree)' : 'Modo determinista (árbol de orden fijo)'} checked={det} onChange={setDet} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setExtra((e) => e + 1)}>
              {english ? 'Run' : 'Ejecutar'}
            </Button>
            <Button onClick={() => setExtra((e) => e + 50)}>{english ? 'Run 50 times' : 'Ejecutar 50 veces'}</Button>
          </div>
          <Slider label={english ? String.raw`Learning rate $\eta$ (training below)` : String.raw`Tasa de aprendizaje $\eta$ (entrenamiento de abajo)`} value={lr} min={0.1} max={1.1} step={0.05} onChange={setLr} format={(v) => num(v, 2)} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Latest result' : 'Último resultado'} value={results[results.length - 1].toPrecision(9).replace('-', '−')} />
          <Readout label={english ? 'Runs' : 'Ejecuciones'} value={String(nRuns)} />
          <Readout label={english ? 'Distinct results' : 'Resultados distintos'} value={String(distinct)} emphasis={distinct > 1} />
          <Readout label={english ? 'Spread' : 'Dispersión'} value={lo === hi ? '0 ulp' : `${String(lo).replace('-', '−')} ${english ? 'to' : 'a'} +${hi} ulp`} />
          <Readout label={english ? 'Maximum relative error' : 'Error relativo máximo'} value={relMax === 0 ? '0' : sci(relMax)} />
          <Readout label={english ? 'Final parameter distance' : 'Distancia final de parámetros'} value={det ? (english ? '0 (bitwise)' : '0 (bit a bit)') : Number.isFinite(maxFin) ? `${english ? 'up to' : 'hasta'} ${sci(maxFin)}` : (english ? 'diverges' : 'diverge')} emphasis={!det && maxFin > 1e-4} />
          <Readout label={english ? 'Final loss of all five' : 'Pérdida final de los cinco'} value={lossLo === lossHi ? num(lossLo, 4) : `${num(lossLo, 4)} ${english ? 'to' : 'a'} ${num(lossHi, 4)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.8rem/1.3 var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>
        <RichText text={english ? `${det ? 'Tree sum' : 'Atomic sum'} of $N = ${N}$ float32 values: each point is a run, in ulps relative to the rounded exact value` : `${det ? 'Suma en árbol' : 'Suma con atómicas'} de $N = ${N}$ valores float32: cada punto es una ejecución, en ulps respecto al valor exacto redondeado`} />
      </div>
      <DotPlot offsets={offsets} det={det} english={english} />
      <Bits v={results[results.length - 1]} ref0={results[0]} english={english} />
      <div style={{ margin: '0.45rem 0 0', font: '400 0.76rem/1.4 var(--font-sans)', color: 'var(--ink-3)' }}>
        <RichText text={english ? 'Fixed-order cost measured on the lab RTX 4060: `index_add_` with one million values takes about ten times longer (from just over 0.1 ms to just over 1 ms); the lab training step takes 1.3 times longer (about 2.3 to 3.0 ms).' : 'Coste del orden fijo, medido en la RTX 4060 del laboratorio: `index_add_` con un millón de valores tarda unas diez veces más (de algo más de 0.1 ms a algo más de 1 ms); el paso de entrenamiento del laboratorio, 1.3 veces más (de unos 2.3 a unos 3.0 ms).'} />
      </div>
      <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--line)', paddingTop: '0.5rem', display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem/1.3 var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text={english ? 'Relative parameter distance from the fixed-order run' : 'Distancia relativa de parámetros a la ejecución de orden fijo'} />
          </div>
          {det ? (
            <div style={{ height: 210, display: 'grid', placeItems: 'center', border: '1px dashed var(--line-strong)', borderRadius: 8, color: 'var(--ink-2)', font: '500 0.85rem/1.4 var(--font-sans)', textAlign: 'center', padding: '0 1rem' }}>
              {english ? 'Distance is exactly 0 at every step: all five runs are bitwise identical.' : 'Distancia exactamente 0 en todos los pasos: las cinco ejecuciones son idénticas bit a bit.'}
            </div>
          ) : (
            <LineChart
              height={narrow ? 200 : 230}
              endDots={false}
              series={train.dist.map((pts, i) => ({ name: `${english ? 'run' : 'ejecución'} ${i + 1}`, points: pts, color: C_RUNS[i] }))}
              x={{ label: english ? 'step' : 'paso', domain: [0, STEPS] }}
              y={{ label: '‖θ − θ_ref‖ / ‖θ_ref‖', log: true, domain: [1e-9, 1] }}
            />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem/1.3 var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text={english ? 'Loss for the five training runs' : 'Pérdida de los cinco entrenamientos'} />
          </div>
          <LineChart
            height={narrow ? 200 : 230}
            endDots={false}
            series={train.lossS.map((pts, i) => ({ name: i === 0 ? (english ? 'fixed order' : 'orden fijo') : `${english ? 'run' : 'ejecución'} ${i}`, points: pts, color: i === 0 ? 'var(--ink-2)' : C_RUNS[i - 1], dashed: i === 0 }))}
            x={{ label: english ? 'step' : 'paso', domain: [0, STEPS] }}
            y={{ label: english ? 'loss (MSE / 2)' : 'pérdida (MSE / 2)', log: true, domain: train.lossDom, ticks: 3 }}
          />
        </div>
      </div>
    </Widget>
  );
}
