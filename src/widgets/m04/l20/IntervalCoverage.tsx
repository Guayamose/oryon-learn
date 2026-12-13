import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  TXT,
  useNarrow,
  useWidth,
  num,
  pct,
  sig,
  intFmt,
  rng,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  hoeffdingHalf,
  empBernsteinHalf,
  pluginBernsteinHalf,
  klInterval,
  normInv,
} from './lib';

/*
  Interactivo 4 de m04-l20: cobertura real de los intervalos.
  Pregunta: ¿cumple cada intervalo su promesa «falla como mucho un δ de las veces» con n pequeño y una ley asimétrica?
  2000 experimentos independientes con n observaciones en [0, 1] (Bernoulli(p) o U^k). Para cada uno se construyen cinco
  intervalos bilaterales: TCL (asintótico), Hoeffding, Bernstein empírico de Maurer y Pontil, Chernoff-KL y Bernstein
  con la varianza muestral enchufada (incorrecto). Izquierda: los 60 primeros intervalos del método elegido, en rojo los
  que no contienen μ. Derecha: tasa de fallo de cada método frente a δ y anchura media.
*/

type DistKey = 'bern' | 'pow';
type MKey = 'clt' | 'hoef' | 'eb' | 'kl' | 'plug';
const M = 2000;
const SHOW = 60;
const METHODS: { key: MKey; label: string; short: string; color: string }[] = [
  { key: 'clt', label: 'TCL: p̂ ± z·s/√n', short: 'TCL', color: 'var(--ink-3)' },
  { key: 'hoef', label: 'Hoeffding', short: 'Hoeffding', color: 'var(--viz-2)' },
  { key: 'eb', label: 'Bernstein empírico (Maurer-Pontil)', short: 'Bernstein emp.', color: 'var(--viz-1)' },
  { key: 'kl', label: 'Chernoff-KL', short: 'Chernoff-KL', color: 'var(--viz-3)' },
  { key: 'plug', label: 'Bernstein con varianza enchufada (sin garantía)', short: 'B. enchufado', color: 'var(--viz-7)' },
];
const MISS = 'var(--viz-8)';

interface Sim {
  mu: number;
  sigma2: number;
  ph: Float64Array;
  lo: Record<MKey, Float64Array>;
  hi: Record<MKey, Float64Array>;
  miss: Record<MKey, number>;
  width: Record<MKey, number>;
  pZero: number;
}

function simulate(dist: DistKey, par: number, n: number, delta: number, seed: number): Sim {
  const g = rng(seed * 7919 + n * 31 + Math.round(par * 1000) + (dist === 'bern' ? 0 : 500009));
  const mu = dist === 'bern' ? par : 1 / (par + 1);
  const sigma2 = dist === 'bern' ? par * (1 - par) : 1 / (2 * par + 1) - mu * mu;
  const ph = new Float64Array(M);
  const vv = new Float64Array(M);
  for (let e = 0; e < M; e++) {
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const u = g.uniform();
      const x = dist === 'bern' ? (u < par ? 1 : 0) : u ** par;
      s += x;
      s2 += x * x;
    }
    const m = s / n;
    ph[e] = m;
    vv[e] = Math.max(0, (s2 - n * m * m) / (n - 1));
  }
  const z = normInv(1 - delta / 2);
  const cKL = Math.log(2 / delta) / n;
  const klCache = new Map<number, [number, number]>();
  const mk = () => ({ clt: new Float64Array(M), hoef: new Float64Array(M), eb: new Float64Array(M), kl: new Float64Array(M), plug: new Float64Array(M) });
  const lo = mk();
  const hi = mk();
  const hH = hoeffdingHalf(n, delta);
  for (let e = 0; e < M; e++) {
    const m = ph[e];
    const v = vv[e];
    const halves: [MKey, number][] = [
      ['clt', z * Math.sqrt(v / n)],
      ['hoef', hH],
      ['eb', empBernsteinHalf(n, v, delta)],
      ['plug', pluginBernsteinHalf(n, v, delta)],
    ];
    for (const [k, hw] of halves) {
      lo[k][e] = m - hw;
      hi[k][e] = m + hw;
    }
    const key = Math.round(m * 1e9);
    let iv = klCache.get(key);
    if (!iv) {
      iv = klInterval(m, cKL);
      klCache.set(key, iv);
    }
    lo.kl[e] = iv[0];
    hi.kl[e] = iv[1];
  }
  const miss = {} as Record<MKey, number>;
  const width = {} as Record<MKey, number>;
  for (const { key } of METHODS) {
    let c = 0;
    let w = 0;
    for (let e = 0; e < M; e++) {
      if (mu < lo[key][e] || mu > hi[key][e]) c++;
      // anchura útil: recortada a [0, 1]
      w += Math.min(1, hi[key][e]) - Math.max(0, lo[key][e]);
    }
    miss[key] = c / M;
    width[key] = w / M;
  }
  let z0 = 0;
  for (let e = 0; e < M; e++) if (ph[e] === 0) z0++;
  return { mu, sigma2, ph, lo, hi, miss, width, pZero: z0 / M };
}

const roundPar = (dist: DistKey, v: number) => (dist === 'bern' ? Number((10 ** v).toPrecision(2)) : Math.round(v));

export default function IntervalCoverage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"TCL: p̂ ± z·s/√n":"CLT: p̂ ± z·s/√n","Bernstein empírico (Maurer-Pontil)":"Empirical Bernstein (Maurer–Pontil)","Bernstein con varianza enchufada (sin garantía)":"Plug-in variance Bernstein (no guarantee)","TCL":"CLT","Bernstein emp.":"Empirical Bernstein","B. enchufado":"Plug-in Bernstein"};
  const narrow = useNarrow();
  const [dist, setDist] = useState<DistKey>('bern');
  const [lp, setLp] = useState(Math.log10(0.05));
  const [k, setK] = useState(8);
  const [ln, setLn] = useState(Math.log10(30));
  const [dk, setDk] = useState<'0.1' | '0.05' | '0.01'>('0.05');
  const [shown, setShown] = useState<MKey>('clt');
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);

  const par = dist === 'bern' ? roundPar('bern', lp) : k;
  const n = Math.round(10 ** ln);
  const delta = Number(dk);
  const sim = useMemo(() => simulate(dist, par, n, delta, seed), [dist, par, n, delta, seed]);
  const meth = METHODS.find((m) => m.key === shown)!;

  /* ---------- panel A: los 60 primeros intervalos del método elegido ---------- */
  const hA = narrow ? 300 : 340;
  const mA = { l: 12, r: 12, t: 12, b: 36 };
  let xmax = sim.mu * 1.5;
  for (const { key } of METHODS) for (let e = 0; e < SHOW; e++) xmax = Math.max(xmax, Math.min(1, sim.hi[key][e]));
  xmax = Math.min(1, xmax * 1.04);
  const sxA = scaleOf(0, xmax, mA.l, wA - mA.r);
  const rowA = (hA - mA.t - mA.b) / SHOW;
  const shownMiss = useMemo(() => {
    let c = 0;
    for (let e = 0; e < SHOW; e++) if (sim.mu < sim.lo[shown][e] || sim.mu > sim.hi[shown][e]) c++;
    return c;
  }, [sim, shown]);

  /* ---------- panel B: tasa de fallo por método ---------- */
  const rowB = 46;
  const mB = { l: 12, r: 14, t: 10, b: 30 };
  const hB = mB.t + METHODS.length * rowB + mB.b;
  const maxMiss = Math.max(...METHODS.map((m) => sim.miss[m.key]));
  const xB = Math.max(2.2 * delta, maxMiss * 1.25);
  const sxB = scaleOf(0, xB, mB.l, wB - mB.r);

  const reset = () => {
    setDist('bern');
    setLp(Math.log10(0.05));
    setK(8);
    setLn(Math.log10(30));
    setDk('0.05');
    setShown('clt');
  };

  const cltBad = sim.miss.clt > 1.3 * delta;
  const plugBad = sim.miss.plug > 1.3 * delta;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Con $p = 0.05$ y $n = 30$, compara la frecuencia observada de fallos del TCL con $\\delta$. Sube $n$, prueba $p = 0.025$ con $n = 100$ (mira el Bernstein enchufado) y la ley continua $U^k$.", "With $p = 0.05$ and $n = 30$, compare the observed CLT failure frequency with $\\delta$. Increase $n$, try $p = 0.025$ with $n = 100$ (watch plug-in Bernstein), and the continuous law $U^k$.")}
      controls={
        <>
          <Segmented
            label={tr("Ley de cada observación", "Law of each observation")}
            value={dist}
            options={[
              { value: 'bern', label: 'Bernoulli($p$)' },
              { value: 'pow', label: '$U^k$, $U \\sim \\Unif(0, 1)$' },
            ]}
            onChange={setDist}
          />
          {dist === 'bern' ? (
            <Slider label={tr("$p$ (escala logarítmica)", "$p$ (logarithmic scale)")} value={lp} min={Math.log10(0.005)} max={Math.log10(0.5)} step={0.01} onChange={setLp} format={() => String(par)} />
          ) : (
            <Slider label={tr("Exponente $k$", "Exponent $k$")} value={k} min={1} max={20} step={1} onChange={setK} format={(v) => String(v)} />
          )}
          <Slider label={tr("Tamaño de muestra $n$", "Sample size $n$")} value={ln} min={1} max={3} step={0.01} onChange={setLn} format={() => intFmt(n)} />
          <Segmented
            label="$\delta$ nominal"
            value={dk}
            options={[
              { value: '0.1', label: '0.10' },
              { value: '0.05', label: '0.05' },
              { value: '0.01', label: '0.01' },
            ]}
            onChange={setDk}
          />
          <Select label={tr("Intervalos dibujados", "Displayed intervals")} value={shown} options={METHODS.map((m) => ({ value: m.key, label: tr(m.label, globalsEn[m.label] ?? m.label) }))} onChange={setShown} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otros 2000 experimentos", "Another 2000 experiments")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("$\\mu$ y $\\sigma^2$ de cada observación", "$\\mu$ and $\\sigma^2$ for each observation")} value={(locale === 'en' ? `${sig(sim.mu)} and ${sig(sim.sigma2)}` : `${sig(sim.mu)} y ${sig(sim.sigma2)}`)} />
          {dist === 'bern' && <Readout label={tr("Experimentos con $\\hat p = 0$", "Experiments with $\\hat p = 0$")} value={pct(sim.pZero, 1)} />}
          <Readout label={(locale === 'en' ? `Failures of ${tr(meth.short, globalsEn[meth.short] ?? meth.short)} (of ${M})` : `Fallos de ${tr(meth.short, globalsEn[meth.short] ?? meth.short)} (de ${M})`)} value={pct(sim.miss[shown], 1)} color={meth.color} emphasis />
          <Readout label={(locale === 'en' ? `Mean width of ${tr(meth.short, globalsEn[meth.short] ?? meth.short)}` : `Anchura media de ${tr(meth.short, globalsEn[meth.short] ?? meth.short)}`)} value={num(sim.width[shown], 3)} />
          <Callout tone={cltBad || plugBad ? 'warn' : 'good'}>
            <RichText
              text={
                cltBad && plugBad
                  ? (locale === 'en' ? `In these ${M} experiments, CLT and plug-in Bernstein exceed the nominal $\\delta = ${delta}$. The guaranteed bounds concern population failure probabilities under their assumptions; a finite observed frequency can exceed $\\delta$.` : `En estos ${M} experimentos, el TCL y el Bernstein enchufado superan el $\\delta = ${delta}$ nominal. Las cotas garantizadas se refieren a probabilidades de fallo poblacionales bajo sus hipótesis; una frecuencia observada finita puede superar $\\delta$.`)
                  : cltBad
                    ? (locale === 'en' ? `The observed CLT failure frequency is ${pct(sim.miss.clt, 1)}, above the nominal ${pct(delta, 0)}. Guaranteed bounds concern population probabilities under their assumptions, not every finite simulation.` : `La frecuencia observada de fallos del TCL es ${pct(sim.miss.clt, 1)}, por encima del ${pct(delta, 0)} nominal. Las cotas garantizadas se refieren a probabilidades poblacionales bajo sus hipótesis, no a cada simulación finita.`)
                    : plugBad
                      ? tr("La frecuencia observada de fallos del Bernstein enchufado supera $\\delta$. Sustituir la varianza verdadera por la muestral no conserva automáticamente la garantía teórica.", "The observed plug-in Bernstein failure frequency exceeds $\\delta$. Replacing the true variance by the sample variance does not automatically preserve the theoretical guarantee.")
                      : tr("En esta tanda, las frecuencias observadas del TCL y del Bernstein enchufado no superan $1.3\\delta$. Esto no demuestra cobertura poblacional; compara también las anchuras.", "In this batch, observed CLT and plug-in Bernstein failure frequencies do not exceed $1.3\\delta$. This does not establish population coverage; compare widths too.")
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `The first ${SHOW} intervals of ${tr(meth.short, globalsEn[meth.short] ?? meth.short)}: ${shownMiss} do not contain $\\mu$` : `Los ${SHOW} primeros intervalos de ${tr(meth.short, globalsEn[meth.short] ?? meth.short)}: ${shownMiss} no contienen $\\mu$`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={(v) => v} xTicks={linearTicks(0, xmax, narrow ? 4 : 5)} yTicks={[]} xLabel={tr("valor de la media", "mean value")} ariaLabel={tr("Intervalos de confianza de los primeros experimentos y la media verdadera", "Confidence intervals for the first experiments and the true mean")}>
              {Array.from({ length: SHOW }, (_, e) => {
                const y = Math.round((mA.t + (e + 0.5) * rowA) * 100) / 100;
                const l = sim.lo[shown][e];
                const hgh = sim.hi[shown][e];
                const bad = sim.mu < l || sim.mu > hgh;
                const x0 = sxA(Math.max(l, -0.02 * xmax));
                const x1 = sxA(Math.min(hgh, xmax * 1.02));
                return (
                  <g key={e}>
                    <line x1={x0} x2={Math.max(x1, x0 + 1.5)} y1={y} y2={y} stroke={bad ? MISS : meth.color} strokeWidth={Math.max(1.5, rowA * 0.55)} strokeOpacity={bad ? 1 : 0.75} />
                    {/* un intervalo de anchura casi nula (p̂ = 0 en el TCL) se vería como un punto: se marca con un anillo */}
                    {bad && x1 - x0 < 6 && <circle cx={x0} cy={y} r={Math.max(2.6, rowA * 0.42)} fill="none" stroke={MISS} strokeWidth={1.4} />}
                    <circle cx={sxA(sim.ph[e])} cy={y} r={Math.max(1.4, rowA * 0.32)} fill="var(--ink)" />
                  </g>
                );
              })}
              <line x1={sxA(sim.mu)} x2={sxA(sim.mu)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.6} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("contiene a μ", "contains μ"), color: meth.color, kind: 'line' },
                { label: tr("no contiene a μ", "does not contain μ"), color: MISS, kind: 'line' },
                { label: tr("media muestral", "sample mean"), color: 'var(--ink)', kind: 'dot' },
                { label: tr("media verdadera μ", "true mean μ"), color: 'var(--ink)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Failure rate across ${M} experiments versus $\\delta = ${delta}$` : `Tasa de fallo en ${M} experimentos frente a $\\delta = ${delta}$`)} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wB} ${hB}`} width={wB} height={hB} role="img" aria-label={tr("Tasa de fallo de cada intervalo frente al nivel nominal", "Failure rate of each interval versus nominal level")} style={{ display: 'block', maxWidth: '100%' }}>
              {linearTicks(0, xB, 4).map((t, i) => (
                <g key={i}>
                  <line x1={sxB(t.v)} x2={sxB(t.v)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={sxB(t.v)} y={hB - mB.b + 15} textAnchor="middle" style={TXT}>
                    {`${Number((t.v * 100).toPrecision(3))} %`}
                  </text>
                </g>
              ))}
              {METHODS.map((m, i) => {
                const y = mB.t + i * rowB;
                const v = sim.miss[m.key];
                const over = v > delta;
                return (
                  <g key={m.key} opacity={m.key === shown ? 1 : 0.85}>
                    <SvgText x={mB.l} y={y + 13} color="var(--ink-2)" size={10.5}>
                      {(locale === 'en' ? `${tr(m.short, globalsEn[m.short] ?? m.short)}: width ${num(sim.width[m.key], 3)}` : `${tr(m.short, globalsEn[m.short] ?? m.short)}: anchura ${num(sim.width[m.key], 3)}`)}
                    </SvgText>
                    <rect x={sxB(0)} y={y + 19} width={Math.max(0, sxB(Math.min(v, xB)) - sxB(0))} height={16} fill={m.color} opacity={m.key === shown ? 0.95 : 0.7} />
                    <line x1={sxB(delta)} x2={sxB(delta)} y1={y + 16} y2={y + 38} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="4 2" />
                    {over && <rect x={sxB(delta)} y={y + 19} width={Math.max(0, sxB(Math.min(v, xB)) - sxB(delta))} height={16} fill="none" stroke={MISS} strokeWidth={1.5} />}
                    <SvgText x={Math.min(sxB(Math.min(v, xB)) + 5, wB - mB.r - 40)} y={y + 31} color={over ? MISS : 'var(--ink)'} size={11}>
                      {pct(v, 1)}
                    </SvgText>
                  </g>
                );
              })}
              <line x1={sxB(delta)} x2={sxB(delta)} y1={hB - mB.b - 6} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.6} />
              <text x={sxB(delta)} y={hB - 2} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink)', fontWeight: 600 }}>
                δ
              </text>
            </svg>
          </div>
        </div>
      </div>
    </Widget>
  );
}
