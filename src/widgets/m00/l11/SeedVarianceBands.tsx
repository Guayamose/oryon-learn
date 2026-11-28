import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { Frame, makeScale, makeRng, pathD, bandD, r2, num, mean, sd, quantile, T975, normCdf, useElementWidth } from './lib';

/*
  Interactivo de m00-l11: una semilla no es un resultado.
  Pregunta: ¿qué representa cada banda y cuántas semillas hacen falta para que una comparación signifique algo?
  Dos métodos con variabilidad entre semillas: en la época 100, A tiene pérdida media 0.30 con desviación típica
  0.05 entre semillas y B, 0.34 con 0.03. Con una sola semilla de cada uno, la comparación se invierte en un 25 %
  de los sorteos. El lector elige n y la representación (una curva, todas, media ± DT, media ± EE, IC del 95 % con
  la t de Student, percentiles 10 a 90) y vuelve a sortear semillas. El panel derecho muestra la semianchura de
  cada banda frente a n: la desviación típica no baja con n; el error estándar baja como 1/√n.
*/

type Rep = 'one' | 'all' | 'sd' | 'se' | 'ci' | 'pct';
const NS = [1, 3, 10, 30] as const;
const POOL = 200;
const EP = 101;
const MU = { A: 0.3, B: 0.34 };
const SIG = { A: 0.05, B: 0.03 };
const TAU = { A: 18, B: 12 };
const L0 = 1.6;

/** Curvas de entrenamiento por semilla. El efecto de la semilla se estandariza en el conjunto para que μ y σ sean exactos. */
function makePool(m: 'A' | 'B', seed: number): number[][] {
  const rng = makeRng(seed);
  const b = Array.from({ length: POOL }, () => rng.normal());
  const bm = mean(b);
  const bs = Math.sqrt(b.reduce((a, x) => a + (x - bm) ** 2, 0) / POOL);
  return b.map((bi) => {
    const z = (bi - bm) / bs;
    let e = 0;
    const T = EP - 1;
    const dT = Math.exp(-T / TAU[m]);
    const gT = 1 - Math.exp(-T / 25);
    return Array.from({ length: EP }, (_, t) => {
      e = 0.85 * e + 0.5 * rng.normal();
      // curva media de L0 en t = 0 a exactamente μ en la época 100
      const base = MU[m] + ((L0 - MU[m]) * (Math.exp(-t / TAU[m]) - dT)) / (1 - dT);
      // efecto de la semilla que crece hasta exactamente σ·z en la época 100, y ruido de minilote que se apaga
      // al final: así la pérdida final del conjunto tiene exactamente media μ y DT σ
      return base + (SIG[m] * z * (1 - Math.exp(-t / 25))) / gT + 0.012 * e * (1 - Math.exp(-(T - t) / 6));
    });
  });
}

/** Permutación determinista del conjunto para el sorteo k. */
function draw(k: number): number[] {
  const rng = makeRng(9001 + 7919 * k);
  const idx = Array.from({ length: POOL }, (_, i) => i);
  for (let i = POOL - 1; i > 0; i--) {
    const j = Math.floor(rng.uni() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

const REPS: { value: Rep; label: string }[] = [
  { value: 'one', label: 'una sola curva' },
  { value: 'all', label: 'todas las curvas' },
  { value: 'sd', label: 'media ± desviación típica' },
  { value: 'se', label: 'media ± error estándar' },
  { value: 'ci', label: 'media e IC del 95 % (t)' },
  { value: 'pct', label: 'mediana y percentiles 10 a 90' },
];
const REPS_EN: { value: Rep; label: string }[] = [
  { value: 'one', label: 'one curve' }, { value: 'all', label: 'all curves' },
  { value: 'sd', label: 'mean ± standard deviation' }, { value: 'se', label: 'mean ± standard error' },
  { value: 'ci', label: 'mean and 95% CI (t)' }, { value: 'pct', label: 'median and 10th–90th percentiles' },
];

export default function SeedVarianceBands({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState<(typeof NS)[number]>(1);
  const [rep, setRep] = useState<Rep>('one');
  const [k, setK] = useState<number | null>(null);
  const [tally, setTally] = useState({ draws: 0, flips: 0 });
  const [ref, w] = useElementWidth<HTMLDivElement>(600);

  const pool = useMemo(() => ({ A: makePool('A', 11), B: makePool('B', 23) }), []);
  // sorteo inicial: el primero en el que una semilla de cada método invierte con claridad la conclusión
  const k0 = useMemo(() => {
    for (let q = 0; q < 50; q++) {
      const p = draw(q);
      if (pool.A[p[0]][EP - 1] > pool.B[p[1]][EP - 1] + 0.03) return q;
    }
    return 0;
  }, [pool]);
  const kk = k ?? k0;
  const perm = useMemo(() => draw(kk), [kk]);
  // A usa los índices pares de la permutación y B los impares: semillas independientes
  const idxA = perm.filter((_, i) => i % 2 === 0).slice(0, n);
  const idxB = perm.filter((_, i) => i % 2 === 1).slice(0, n);
  const runsA = idxA.map((i) => pool.A[i]);
  const runsB = idxB.map((i) => pool.B[i]);

  const stats = (runs: number[][]) => {
    const T = Array.from({ length: EP }, (_, t) => runs.map((r) => r[t]));
    const mu = T.map(mean);
    const s = T.map((v) => sd(v));
    const tq = n > 1 ? T975[n - 2] : NaN;
    return {
      mu,
      s,
      med: T.map((v) => quantile(v, 0.5)),
      p10: T.map((v) => quantile(v, 0.1)),
      p90: T.map((v) => quantile(v, 0.9)),
      se: s.map((x) => x / Math.sqrt(n)),
      ci: s.map((x) => (tq * x) / Math.sqrt(n)),
    };
  };
  const sA = stats(runsA);
  const sB = stats(runsB);

  const fA = runsA.map((r) => r[EP - 1]);
  const fB = runsB.map((r) => r[EP - 1]);
  const mA = rep === 'one' ? fA[0] : mean(fA);
  const mB = rep === 'one' ? fB[0] : mean(fB);
  const winner = mA < mB ? 'A' : 'B';
  const pFlip = normCdf(-(MU.B - MU.A) / Math.sqrt((SIG.A ** 2 + SIG.B ** 2) / (rep === 'one' ? 1 : n)));

  const half = (() => {
    const s = sA.s[EP - 1];
    if (rep === 'sd') return s;
    if (rep === 'se') return s / Math.sqrt(n);
    if (rep === 'ci') return n > 1 ? (T975[n - 2] * s) / Math.sqrt(n) : NaN;
    if (rep === 'pct') return (sA.p90[EP - 1] - sA.p10[EP - 1]) / 2;
    return NaN;
  })();

  const reroll = () => {
    const next = (kk + 1) % 100000;
    const p = draw(next);
    const a = p.filter((_, i) => i % 2 === 0).slice(0, rep === 'one' ? 1 : n);
    const b = p.filter((_, i) => i % 2 === 1).slice(0, rep === 'one' ? 1 : n);
    const ma = mean(a.map((i) => pool.A[i][EP - 1]));
    const mb = mean(b.map((i) => pool.B[i][EP - 1]));
    setTally((t) => ({ draws: t.draws + 1, flips: t.flips + (ma > mb ? 1 : 0) }));
    setK(next);
  };

  // geometría
  const Wt = Math.max(300, w);
  const stacked = Wt < 640;
  const mainW = stacked ? Wt : Math.round(Wt * 0.66);
  const sideW = stacked ? Wt : Wt - mainW - 12;
  const H = stacked ? 280 : 320;
  const Hs = stacked ? 210 : 320;
  const m = { l: 46, r: 12, t: 24, b: 44 };
  const X = makeScale('lin', [0, 100], [m.l, mainW - m.r]);
  const Y = makeScale('lin', [0.2, 0.9], [H - m.b, m.t]);
  const ts = Array.from({ length: EP }, (_, t) => t);
  const xs = ts.map(X);
  const clip = (v: number) => Math.max(-200, Math.min(H + 200, v)); // el clipPath recorta; esto solo acota
  const line = (v: number[]) => pathD(ts.map((t) => [X(t), clip(Y(v[t]))]));
  const band = (lo: number[], hi: number[]) => bandD(xs, lo.map((v) => clip(Y(v))), hi.map((v) => clip(Y(v))));

  const drawMethod = (st: ReturnType<typeof stats>, runs: number[][], color: string, key: string) => {
    if (rep === 'one') return <path key={key} d={line(runs[0])} fill="none" stroke={color} strokeWidth={2.25} />;
    if (rep === 'all')
      return (
        <g key={key}>
          {runs.map((r, i) => (
            <path key={i} d={line(r)} fill="none" stroke={color} strokeWidth={n > 10 ? 0.9 : 1.4} opacity={n > 10 ? 0.45 : 0.75} />
          ))}
        </g>
      );
    const center = rep === 'pct' ? st.med : st.mu;
    let lo: number[] | null = null;
    let hi: number[] | null = null;
    if (rep === 'sd' && n > 1) [lo, hi] = [st.mu.map((v, t) => v - st.s[t]), st.mu.map((v, t) => v + st.s[t])];
    if (rep === 'se' && n > 1) [lo, hi] = [st.mu.map((v, t) => v - st.se[t]), st.mu.map((v, t) => v + st.se[t])];
    if (rep === 'ci' && n > 1) [lo, hi] = [st.mu.map((v, t) => v - st.ci[t]), st.mu.map((v, t) => v + st.ci[t])];
    if (rep === 'pct' && n > 1) [lo, hi] = [st.p10, st.p90];
    return (
      <g key={key}>
        {lo && hi && <path d={band(lo, hi)} fill={color} opacity={0.2} />}
        <path d={line(center)} fill="none" stroke={color} strokeWidth={2.25} />
      </g>
    );
  };

  // panel de semianchuras frente a n (método A, época 100)
  const XS = makeScale('log', [1, 30], [44, sideW - 12]);
  const YS = makeScale('log', [0.003, 0.7], [Hs - 44, 24]);
  const nGrid = Array.from({ length: 60 }, (_, i) => 1.0001 * 30 ** (i / 59));
  const tqOf = (nn: number) => {
    const df = Math.max(1, Math.round(nn) - 1);
    return T975[Math.min(df, 29) - 1];
  };
  const sideCurve = (f: (nn: number) => number) => pathD(nGrid.map((nn) => [XS(nn), YS(f(nn))]));

  const msg = (() => {
    if (en) {
      if (rep === 'one') return `One seed per method: ${winner} wins here. With $n = 1$, the conclusion reverses in ${num(100 * pFlip, 0)}% of draws. Press “Other seeds” several times.`;
      if (n === 1 && rep !== 'all') return String.raw`One seed cannot estimate dispersion: sample standard deviation needs $n \ge 2$. A curve without a band does not show how much to trust it.`;
      if (rep === 'sd') return 'The standard-deviation band describes variation in one run. Increasing $n$ does not narrow it: the estimate merely improves.';
      if (rep === 'se') return String.raw`The standard-error band measures uncertainty in the mean and narrows as $1/\sqrt{n}$. With $n = 3$ and $\pm 1$ SE it covers the true mean only about 58% of the time.`;
      if (rep === 'ci') return String.raw`95% CI for the mean: $\bar{x} \pm t_{0.975,\,n-1}\,s/\sqrt{n}$, with $t = ${num(T975[n - 2], 2)}$ for $n = ${n}$. ` + (n <= 3 ? 'With so few seeds, $t$ is much greater than 2 and the interval is wide.' : String.raw`With $n \ge 10$, $t$ approaches 2, but the band remains wider than $\pm 1$ SE.`);
      if (rep === 'pct') return n < 10 ? 'With few seeds the 10th and 90th percentiles are nearly the minimum and maximum: estimating them needs many runs.' : 'Percentiles describe the distribution of runs without assuming normality: the band contains the central 80% of curves.';
      return 'All curves: the most informative representation when $n$ is small. Notice how much the two methods overlap.';
    }
    if (rep === 'one') return `Una sola semilla por método: aquí gana ${winner}. Con $n = 1$ la conclusión se invierte en el ${num(100 * pFlip, 0)} % de los sorteos. Pulsa «Otras semillas» varias veces.`;
    if (n === 1 && rep !== 'all') return 'Con una semilla no hay dispersión que estimar: la desviación típica muestral necesita $n \\ge 2$. Una curva sin banda no dice cuánto se fía uno de ella.';
    if (rep === 'sd') return 'La banda de la desviación típica describe cuánto varía una ejecución individual. Al aumentar $n$ no se estrecha: se estima mejor, nada más.';
    if (rep === 'se') return 'La banda del error estándar mide la incertidumbre de la media: se estrecha como $1/\\sqrt{n}$. Con $n = 3$ y $\\pm 1$ EE solo cubre la media verdadera en torno al 58 % de las veces.';
    if (rep === 'ci') return `IC del 95 % para la media: $\\bar{x} \\pm t_{0.975,\\,n-1}\\,s/\\sqrt{n}$, con $t = ${num(T975[n - 2], 2)}$ para $n = ${n}$. ${n <= 3 ? 'Con tan pocas semillas, $t$ es mucho mayor que 2 y el intervalo es muy ancho.' : 'Con $n \\ge 10$, $t$ ya se acerca a 2, pero la banda sigue siendo más ancha que $\\pm 1$ EE.'}`;
    if (rep === 'pct') return n < 10 ? 'Con pocas semillas, los percentiles 10 y 90 son casi el mínimo y el máximo: hacen falta muchas ejecuciones para estimarlos.' : 'Los percentiles describen la distribución de las ejecuciones y no suponen normalidad: la banda contiene el 80 % central de las curvas.';
    return 'Todas las curvas: la representación más honesta cuando $n$ es pequeño. Fíjate en cuánto se solapan los dos métodos.';
  })();

  const head = { fill: 'var(--ink-2)', fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-sans)' } as const;

  return (
    <Widget
      onReset={() => {
        setN(1);
        setRep('one');
        setK(null);
        setTally({ draws: 0, flips: 0 });
      }}
      hint={en ? 'Start with one seed and press “Other seeds.” Then increase $n$ and compare the bands.' : 'Empieza con una semilla y pulsa «Otras semillas». Después sube $n$ y compara las bandas.'}
      controls={
        <>
          <Segmented
            label={en ? 'Seeds per method, $n$' : 'Semillas por método, $n$'}
            value={String(n)}
            onChange={(v) => {
              setN(Number(v) as (typeof NS)[number]);
              // el recuento de sorteos invertidos solo tiene sentido para un n fijo
              if (rep !== 'one') setTally({ draws: 0, flips: 0 });
            }}
            options={NS.map((v) => ({ value: String(v), label: String(v) }))}
          />
          <Select
            label={en ? 'Representation' : 'Representación'}
            value={rep}
            onChange={(r) => {
              if ((r === 'one') !== (rep === 'one') && n > 1) setTally({ draws: 0, flips: 0 });
              setRep(r);
            }}
            options={en ? REPS_EN : REPS}
          />
          <Button
            variant="primary"
            onClick={reroll}
          >
            {en ? 'Other seeds' : 'Otras semillas'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Epoch 100: A / B' : 'Época 100: A / B'} value={`${num(mA, 3)} / ${num(mB, 3)}`} />
          <Readout label={en ? 'Winner' : 'Gana'} value={winner === 'A' ? 'A' : (en ? 'B (reversed!)' : 'B (¡invertido!)')} emphasis={winner === 'B'} color={winner === 'A' ? 'var(--viz-1)' : 'var(--viz-2)'} />
          <Readout label={en ? 'A band half-width' : 'Semianchura de la banda de A'} value={Number.isFinite(half) ? num(half, 3) : '·'} />
          <Readout label={en ? 'P(reversed conclusion) at this $n$' : 'P(conclusión invertida) con este $n$'} value={`${num(100 * pFlip, pFlip < 0.01 ? 2 : 1)} %`} />
          <Readout label={en ? `Reversed draws / draws (n = ${rep === 'one' ? 1 : n})` : `Sorteos invertidos / sorteos (n = ${rep === 'one' ? 1 : n})`} value={`${tally.flips} / ${tally.draws}`} />
          <Callout tone={rep === 'one' || (n === 1 && rep !== 'all') ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <svg width={mainW} height={H} viewBox={`0 0 ${mainW} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Validation loss curves for methods A and B in the selected representation' : 'Curvas de pérdida de validación de los métodos A y B según la representación elegida'}>
          <defs>
            <clipPath id="svb-clip">
              <rect x={m.l} y={m.t - 1} width={mainW - m.l - m.r} height={H - m.t - m.b + 2} />
            </clipPath>
          </defs>
          <Frame x={X} y={Y} xLabel={en ? 'epoch' : 'época'} yLabel={en ? 'validation loss' : 'pérdida de validación'} />
          <g clipPath="url(#svb-clip)">
            {drawMethod(sB, runsB, 'var(--viz-2)', 'B')}
            {drawMethod(sA, runsA, 'var(--viz-1)', 'A')}
          </g>
          <text x={r2(X(100) - 4)} y={r2(Math.max(m.t + 10, Y(rep === 'one' ? runsA[0][100] : sA.mu[100]) + (mA < mB ? 14 : -10)))} textAnchor="end" style={{ ...head, fill: 'var(--viz-1)' }}>
            A
          </text>
          <text x={r2(X(100) - 4)} y={r2(Math.max(m.t + 10, Y(rep === 'one' ? runsB[0][100] : sB.mu[100]) + (mB < mA ? 14 : -10)))} textAnchor="end" style={{ ...head, fill: 'var(--viz-2)' }}>
            B
          </text>
        </svg>
        <svg width={sideW} height={Hs} viewBox={`0 0 ${sideW} ${Hs}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Each band half-width versus seed count on log-log axes' : 'Semianchura de cada banda frente al número de semillas, en escala log-log'}>
          <Frame x={XS} y={YS} xLabel={en ? 'seeds n' : 'semillas n'} yLabel={en ? 'half-width at epoch 100 (A)' : 'semianchura en la época 100 (A)'} fontSize={10.5} />
          <path d={sideCurve(() => SIG.A)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
          <path d={sideCurve((nn) => SIG.A / Math.sqrt(nn))} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
          <path d={pathD(Array.from({ length: 29 }, (_, i) => i + 2).map((nn) => [XS(nn), YS((tqOf(nn) * SIG.A) / Math.sqrt(nn))]))} fill="none" stroke="var(--viz-7)" strokeWidth={2} strokeDasharray="5 3" />
          {n > 1 && (
            <>
              <circle cx={r2(XS(n))} cy={r2(YS(sA.s[EP - 1]))} r={4.5} fill="var(--ink-2)" />
              <circle cx={r2(XS(n))} cy={r2(YS(sA.se[EP - 1]))} r={4.5} fill="var(--viz-5)" />
              <circle cx={r2(XS(n))} cy={r2(YS(sA.ci[EP - 1]))} r={4.5} fill="var(--viz-7)" />
            </>
          )}
          <text x={r2(XS(30))} y={r2(YS(SIG.A) - 8)} textAnchor="end" style={{ ...head, fontSize: 11 }}>
            {en ? 'SD' : 'DT'}
          </text>
          <text x={r2(XS(30))} y={r2(YS(SIG.A / Math.sqrt(30)) + 16)} textAnchor="end" style={{ ...head, fontSize: 11, fill: 'var(--viz-5)' }}>
            {en ? 'SE ∝ 1/√n' : 'EE ∝ 1/√n'}
          </text>
          <text x={r2(XS(3.4))} y={r2(YS((T975[1] * SIG.A) / Math.sqrt(3)))} textAnchor="start" style={{ ...head, fontSize: 11, fill: 'var(--viz-7)' }}>
            {en ? '95% CI' : 'IC 95 %'}
          </text>
        </svg>
      </div>
      <div style={{ marginTop: 4 }}>
        <Legend
          items={[
            { label: en ? 'method A' : 'método A', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'method B' : 'método B', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'right: true values (lines) and estimates from these seeds (points)' : 'derecha: valores verdaderos (líneas) y estimados con estas semillas (puntos)', color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
