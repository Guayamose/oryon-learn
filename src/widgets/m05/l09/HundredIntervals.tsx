import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Player, Callout, Button, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, rng, f2, pctf, tInv, POPS, type Pop } from './lib';

/*
  Interactivo 1 de m05-l09: cien intervalos, uno de cada veinte falla.
  Pregunta: ¿qué significa «95 %» y cuándo es verdad?
  El lector elige la población (normal, exponencial, lognormal), el tamaño muestral n y el nivel. Se dibujan como barras
  horizontales los intervalos t de 100 muestras sucesivas frente a la línea del parámetro verdadero (la media); los
  fallos salen en rojo. Lecturas: aciertos de la tanda, cobertura real a largo plazo (20 000 réplicas) con su error de
  Monte Carlo, de qué lado fallan y la anchura media. Con colas asimétricas y n pequeño el intervalo t pierde cobertura,
  y casi todos los fallos caen del mismo lado.
*/

const NS = [3, 5, 10, 20, 30, 50, 100, 200];
const LEVELS = [0.8, 0.9, 0.95, 0.99];
const SHOW = 100;
const R_LONG = 20000;

const POP_OPTS = (Object.keys(POPS) as Pop[]).map((k) => ({ value: k, label: POPS[k].label }));

interface Run {
  lo: Float64Array;
  hi: Float64Array;
  mean: Float64Array;
}

function simulate(pop: Pop, n: number, level: number, seed: number, R: number): Run & { above: number; below: number; width: number } {
  const info = POPS[pop];
  const g = rng(seed);
  const tq = tInv(0.5 + level / 2, n - 1);
  const sn = Math.sqrt(n);
  const lo = new Float64Array(R);
  const hi = new Float64Array(R);
  const mean = new Float64Array(R);
  let above = 0;
  let below = 0;
  let width = 0;
  for (let r = 0; r < R; r++) {
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const d = info.draw(g) - info.mean;
      s1 += d;
      s2 += d * d;
    }
    const m = s1 / n;
    const v = Math.max(0, (s2 - n * m * m) / (n - 1));
    const hw = (tq * Math.sqrt(v)) / sn;
    lo[r] = info.mean + m - hw;
    hi[r] = info.mean + m + hw;
    mean[r] = info.mean + m;
    if (lo[r] > info.mean) above++;
    else if (hi[r] < info.mean) below++;
    width += 2 * hw;
  }
  return { lo, hi, mean, above: above / R, below: below / R, width: width / R };
}

export default function HundredIntervals({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const popLabel = (p: Pop) => en && p === 'expo' ? 'Exponential' : POPS[p].label;
  const narrow = useNarrow();
  const [pop, setPop] = useState<Pop>('normal');
  const [nIdx, setNIdx] = useState(2);
  const [lvIdx, setLvIdx] = useState(2);
  const [seed, setSeed] = useState(1);
  const st = useStepper(SHOW, { interval: 45, startAtEnd: true });
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);

  const n = NS[nIdx];
  const level = LEVELS[lvIdx];
  const info = POPS[pop];
  const tag = pop === 'normal' ? 1 : pop === 'expo' ? 2 : 3;

  const run = useMemo(() => simulate(pop, n, level, seed * 101 + tag * 17 + n, SHOW), [pop, n, level, seed, tag]);
  const long = useMemo(() => simulate(pop, n, level, 9001 + tag * 31 + n * 7 + lvIdx, R_LONG), [pop, n, level, tag, lvIdx]);

  const shown = st.step + 1;
  let hits = 0;
  for (let r = 0; r < shown; r++) if (run.lo[r] <= info.mean && info.mean <= run.hi[r]) hits++;

  // dominio estable: percentiles de la tanda completa
  const { d0, d1 } = useMemo(() => {
    const ls = Array.from(run.lo).sort((a, b) => a - b);
    const us = Array.from(run.hi).sort((a, b) => a - b);
    let a = Math.min(ls[Math.floor(0.03 * SHOW)], info.mean - 0.25 * info.sd);
    let b = Math.max(us[Math.floor(0.97 * SHOW)], info.mean + 0.25 * info.sd);
    const pad = 0.06 * (b - a);
    a -= pad;
    b += pad;
    return { d0: a, d1: b };
  }, [run, info]);

  const covLong = 1 - long.above - long.below;
  const mc = Math.sqrt((level * (1 - level)) / R_LONG);
  const off = Math.abs(covLong - level) > 3 * mc;

  const hgt = narrow ? 380 : 440;
  const m = { l: 12, r: 12, t: 20, b: 36 };
  const sx = scaleOf(d0, d1, m.l, w - m.r);
  const rowH = (hgt - m.t - m.b) / SHOW;
  const sy = (r: number) => Math.round((m.t + (r + 0.5) * rowH) * 100) / 100;
  const sw = Math.max(1.2, Math.min(3, rowH * 0.6));
  const xTicks = linearTicks(d0, d1, narrow ? 4 : 6);

  const reset = () => {
    setPop('normal');
    setNIdx(2);
    setLvIdx(2);
    setSeed(1);
    st.setPlaying(false);
    st.setStep(SHOW - 1);
  };
  const restart = (fn: () => void) => {
    fn();
    st.setPlaying(false);
    st.setStep(SHOW - 1);
  };

  const status = off
    ? { tone: 'warn' as const, text: en ? `Long-run coverage is ${pctf(covLong)}, not ${pctf(level, 0)}: for this population and $n = ${n}$, the $t$ interval does not meet its promise.` : `A largo plazo cubre el ${pctf(covLong)} y no el ${pctf(level, 0)}: con esta población y $n = ${n}$ el intervalo $t$ no cumple lo que promete.` }
    : { tone: 'good' as const, text: en ? `Long-run coverage is ${pctf(covLong)}, consistent with the nominal ${pctf(level, 0)} (Monte Carlo error $\\pm ${f2(196 * mc, 1)}$ points).` : `A largo plazo cubre el ${pctf(covLong)}, compatible con el ${pctf(level, 0)} nominal (error de Monte Carlo $\\pm ${f2(196 * mc, 1)}$ puntos).` };

  return (
    <Widget
      layout="side"
      onReset={reset}
      hint={en ? "Press play and count the red intervals in each batch. Then choose the lognormal population with $n = 10$: see which side misses and compare with long-run coverage." : "Pulsa reproducir y cuenta los intervalos rojos de cada tanda. Después elige la lognormal con $n = 10$: mira de qué lado fallan y compara con la cobertura a largo plazo."}
      controls={
        <>
          <Segmented label={en ? "Population" : "Población"} value={pop} options={POP_OPTS.map(o => ({ ...o, label: popLabel(o.value) }))} onChange={(v) => restart(() => setPop(v))} />
          <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => restart(() => setNIdx(Math.round(v)))} format={(v) => String(NS[Math.round(v)])} />
          <Slider label={en ? "Nominal level $1 - \\alpha$" : "Nivel nominal $1 - \\alpha$"} value={lvIdx} min={0} max={LEVELS.length - 1} step={1} onChange={(v) => restart(() => setLvIdx(Math.round(v)))} format={(v) => pctf(LEVELS[Math.round(v)], 0)} />
          <Player stepper={st} label={(s) => en ? `${s + 1} intervals` : `${s + 1} intervalos`} />
          <div>
            <Button onClick={() => restart(() => setSeed((s) => s + 1))}>{en ? 'Another 100 samples' : 'Otras 100 muestras'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Contain the mean (this batch)" : "Cubren la media (esta tanda)"} value={en ? `${hits} of ${shown}` : `${hits} de ${shown}`} />
          <Readout label={en ? "Actual long-run coverage" : "Cobertura real a largo plazo"} value={`${pctf(covLong)} ± ${f2(196 * mc, 1)}`} emphasis color={off ? 'var(--viz-8)' : undefined} />
          <Readout label={en ? "Misses with interval above | below" : "Fallan con el intervalo por encima | por debajo"} value={`${pctf(long.above)} | ${pctf(long.below)}`} />
          <Readout label={en ? "Mean interval width" : "Anchura media del intervalo"} value={f2(long.width, 2)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `${pctf(level, 0)} $t$ intervals for the mean, from 100 samples of size $n = ${n}$ (${popLabel(pop).toLowerCase()})` : `Intervalos $t$ para la media, ${pctf(level, 0)}, de 100 muestras de tamaño $n = ${n}$ (${info.label.toLowerCase()})`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={w} height={hgt} m={m} sx={sx} sy={(v) => v} xTicks={xTicks} yTicks={[]} xLabel={en ? "parameter value (vertical line is true mean μ)" : "valor del parámetro (la línea vertical es la media verdadera μ)"} ariaLabel={en ? "One hundred confidence intervals as horizontal bars against the true mean; intervals that miss it are red" : "Cien intervalos de confianza como barras horizontales frente a la media verdadera; los que no la contienen están en rojo"} overlay={<SvgText x={sx(info.mean)} y={13} anchor="middle" color="var(--ink)">μ</SvgText>}>
          {Array.from({ length: shown }, (_, r) => {
            const ok = run.lo[r] <= info.mean && info.mean <= run.hi[r];
            const y = sy(r);
            return (
              <g key={r}>
                <line x1={sx(run.lo[r])} x2={sx(run.hi[r])} y1={y} y2={y} stroke={ok ? 'var(--viz-1)' : 'var(--viz-8)'} strokeWidth={ok ? sw : sw + 0.6} strokeLinecap="round" opacity={ok ? 0.62 : 1} />
                {rowH > 3.2 && <circle cx={sx(run.mean[r])} cy={y} r={1.3} fill={ok ? 'var(--viz-1)' : 'var(--viz-8)'} />}
              </g>
            );
          })}
          <line x1={sx(info.mean)} x2={sx(info.mean)} y1={m.t - 6} y2={hgt - m.b} stroke="var(--ink)" strokeWidth={1.6} />
        </Frame>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'contains μ' : 'cubre μ', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'misses μ' : 'no cubre μ', color: 'var(--viz-8)', kind: 'line' },
            { label: en ? 'true mean' : 'media verdadera', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
