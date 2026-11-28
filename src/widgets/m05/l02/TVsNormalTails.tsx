import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, num, panelTitle, twoCols, scaleOf, linePath, areaPath, linearTicks, rng, phi, tPdf, tQuantile, coverageZ } from './lib';

/*
  Interactivo 3 de m05-l02: la t de Student y sus colas.
  Pregunta: ¿cuánto cuesta estimar σ con la propia muestra, y cuándo se nota?
  Izquierda: la densidad t con ν = n − 1 grados de libertad frente a la normal, con la masa de las colas más allá de ±1.96.
  Derecha: la cobertura real del intervalo «X̄ ± 1.96·S/√n» (que usa z con σ estimada) frente a n, exacta para datos normales
  y simulada para la población elegida, junto con la del intervalo t. Abajo: 30 intervalos reales de la simulación.
*/

type PopKey = 'normal' | 'exp' | 'unif';
const SQ12 = Math.sqrt(12);
const POP_LABEL: Record<PopKey, string> = { normal: 'Normal', exp: 'Exponencial (asimétrica)', unif: 'Uniforme' };
const DRAW: Record<PopKey, (r: { uniform: () => number; normal: () => number }) => number> = {
  normal: (r) => r.normal(),
  exp: (r) => -Math.log(1 - r.uniform()) - 1,
  unif: (r) => (r.uniform() - 0.5) * SQ12,
};
const OPTIONS = (Object.keys(POP_LABEL) as PopKey[]).map((k) => ({ value: k, label: POP_LABEL[k] }));
const Z = 1.959963984540054;
const REPS = 4000;
const CURVE_N = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 61];
const CURVE_REPS = 1500;

function simulate(pop: PopKey, n: number, reps: number, seed: number) {
  const r = rng(seed * 1009 + n * 7919 + (pop === 'normal' ? 1 : pop === 'exp' ? 2 : 3));
  const draw = DRAW[pop];
  const xbar = new Float64Array(reps);
  const s = new Float64Array(reps);
  const x = new Float64Array(n);
  for (let i = 0; i < reps; i++) {
    let m = 0;
    for (let k = 0; k < n; k++) {
      x[k] = draw(r);
      m += x[k];
    }
    m /= n;
    let q = 0;
    for (let k = 0; k < n; k++) q += (x[k] - m) ** 2;
    xbar[i] = m;
    s[i] = Math.sqrt(q / (n - 1));
  }
  return { xbar, s };
}

function coverage(sim: { xbar: Float64Array; s: Float64Array }, n: number, crit: number) {
  let c = 0;
  const root = Math.sqrt(n);
  for (let i = 0; i < sim.xbar.length; i++) if (Math.abs(sim.xbar[i]) <= (crit * sim.s[i]) / root) c++;
  return c / sim.xbar.length;
}

export default function TVsNormalTails({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ln, setLn] = useState(Math.log(5));
  const [pk, setPk] = useState<PopKey>('normal');
  const [kind, setKind] = useState<'z' | 't'>('z');
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(380, 240);
  const [refC, wC] = useWidth<HTMLDivElement>(700, 260);

  const n = Math.min(61, Math.max(2, Math.round(Math.exp(ln))));
  const nu = n - 1;
  const tq = tQuantile(0.975, nu);
  const tail = 1 - coverageZ(n);
  const sim = useMemo(() => simulate(pk, n, REPS, seed), [pk, n, seed]);
  const covZ = coverage(sim, n, Z);
  const covT = coverage(sim, n, tq);
  const mcErr = Math.sqrt((0.95 * 0.05) / REPS);

  const curve = useMemo(
    () =>
      CURVE_N.map((m) => {
        const s = simulate(pk, m, CURVE_REPS, seed + 100);
        return { n: m, z: coverage(s, m, Z), t: coverage(s, m, tQuantile(0.975, m - 1)) };
      }),
    [pk, seed],
  );
  const exact = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ n: i + 2, c: coverageZ(i + 2) })), []);

  /* ---------- panel A: densidades ---------- */
  const hA = narrow ? 220 : 250;
  const mA = { l: 38, r: 10, t: 12, b: 32 };
  const sxA = scaleOf(-6, 6, mA.l, wA - mA.r);
  const syA = scaleOf(0, 0.42, hA - mA.b, mA.t);
  const gx = Array.from({ length: 241 }, (_, i) => -6 + (12 * i) / 240);
  const gt = gx.map((x) => tPdf(x, nu));
  const gn = gx.map((x) => phi(x));
  const tailX = Array.from({ length: 80 }, (_, i) => Z + ((6 - Z) * i) / 79);
  const tailY = tailX.map((x) => tPdf(x, nu));

  /* ---------- panel B: cobertura frente a n ---------- */
  const hB = narrow ? 220 : 250;
  const mB = { l: 44, r: 12, t: 12, b: 34 };
  const sxB = scaleOf(2, 61, mB.l, wB - mB.r);
  const syB = scaleOf(0.6, 1, hB - mB.b, mB.t);

  /* ---------- panel C: 30 intervalos ---------- */
  const NI = 30;
  const hC = narrow ? 240 : 220;
  const mC = { l: 14, r: 14, t: 10, b: 38 };
  const lim = 2.6;
  const sxC = scaleOf(-lim, lim, mC.l, wC - mC.r);
  const syC = scaleOf(0, NI, hC - mC.b, mC.t);
  const crit = kind === 'z' ? Z : tq;
  let missed = 0;
  const ints = Array.from({ length: NI }, (_, i) => {
    const hw = (crit * sim.s[i]) / Math.sqrt(n);
    const ok = Math.abs(sim.xbar[i]) <= hw;
    if (!ok) missed++;
    return { c: sim.xbar[i], hw, ok };
  });

  const reset = () => {
    setLn(Math.log(5));
    setPk('normal');
    setKind('z');
    setSeed(1);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Lower $n$ to 3 or 4 and watch the $t$ tail thicken and $z$ interval coverage fall. Switch to Exponential: with skewed data, even $t$ fails at small $n$.' : 'Baja $n$ hasta 3 o 4 y mira cómo engorda la cola de la $t$ y cuánto cae la cobertura del intervalo con $z$. Cambia a «Exponencial»: con datos asimétricos, incluso la $t$ falla con $n$ pequeño.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño de muestra $n$'} value={ln} min={Math.log(2)} max={Math.log(61)} step={0.01} onChange={setLn} format={() => `${n}`} />
          <Segmented label={en ? 'Data population (mean 0, variance 1)' : 'Población de los datos (media 0, varianza 1)'} value={pk} options={en ? OPTIONS.map(({ value }) => ({ value, label: ({ normal: 'Normal', exp: 'Exponential (skewed)', unif: 'Uniform' } as Record<PopKey, string>)[value] })) : OPTIONS} onChange={setPk} />
          <Segmented label={en ? 'Intervals in lower panel' : 'Intervalos de la franja inferior'} value={kind} options={[{ value: 'z', label: en ? 'with $z = 1.96$' : 'con $z = 1.96$' }, { value: 't', label: en ? 'with $t$ quantile' : 'con cuantil $t$' }]} onChange={setKind} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch' : 'Otra tanda'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `$t_{${nu},\\,0.975}$ quantile (versus $z = 1.96$)` : `Cuantil $t_{${nu},\\,0.975}$ (frente a $z = 1.96$)`} value={num(tq, 3)} />
          <Readout label={`$\\Pr(\\abs{T_{${nu}}} > 1.96)$, ${en ? 'normal data' : 'datos normales'}`} value={num(tail, 4)} />
          <Readout label={en ? 'Exact $z$ interval coverage (normal)' : 'Cobertura exacta del intervalo con $z$ (normal)'} value={num(coverageZ(n), 4)} emphasis />
          <Readout label={en ? `Simulated $z$ coverage (${REPS} samples, ± ${num(mcErr, 3)})` : `Cobertura simulada con $z$ (${REPS} muestras, ± ${num(mcErr, 3)})`} value={num(covZ, 3)} />
          <Readout label={en ? 'Simulated coverage with $t$ quantile' : 'Cobertura simulada con cuantil $t$'} value={num(covT, 3)} />
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Density of $t_{${nu}}$ versus $\\Normal(0, 1)$` : `Densidad de $t_{${nu}}$ frente a $\\Normal(0, 1)$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-6, 6, 6)} yTicks={linearTicks(0, 0.4, 4)} xLabel={en ? 'statistic value' : 'valor del estadístico'} yLabel={en ? 'density' : 'densidad'} ariaLabel={en ? 'Student t and normal densities' : 'Densidad t de Student y densidad normal'}>
              <path d={areaPath(tailX, tailY, 0, sxA, syA)} fill="var(--viz-2)" fillOpacity={0.45} />
              <path d={areaPath(tailX.map((x) => -x), tailY, 0, sxA, syA)} fill="var(--viz-2)" fillOpacity={0.45} />
              <path d={linePath(gx, gn, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="6 4" />
              <path d={linePath(gx, gt, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
              {[-Z, Z].map((v) => (
                <line key={v} x1={sxA(v)} x2={sxA(v)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
              ))}
              {tq < 6 && [-tq, tq].map((v) => (
                <line key={`q${v}`} x1={sxA(v)} x2={sxA(v)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-1)" strokeWidth={1.4} />
              ))}
              <SvgText x={sxA(Z) + 4} y={mA.t + 12} color="var(--ink-2)" size={10.5}>
                1.96
              </SvgText>
              {tq < 5.6 && (
                <SvgText x={sxA(tq) + 4} y={mA.t + 26} color="var(--viz-1)" size={10.5}>
                  {num(tq, 2)}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: `$t_{${nu}}$`, color: 'var(--viz-1)', kind: 'line' },
                { label: '$\\Normal(0, 1)$', color: 'var(--ink)', kind: 'dash' },
                { label: en ? 'tails beyond $\\pm 1.96$' : 'colas más allá de $\\pm 1.96$', color: 'var(--viz-2)', kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Actual coverage of a “95 %” interval versus $n$' : 'Cobertura real de un intervalo «al 95 %» frente a $n$'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={[{ v: 2, label: '2' }, { v: 10, label: '10' }, { v: 20, label: '20' }, { v: 30, label: '30' }, { v: 40, label: '40' }, { v: 50, label: '50' }, { v: 60, label: '60' }]} yTicks={linearTicks(0.6, 1, 4)} xLabel={en ? 'sample size n' : 'tamaño de muestra n'} yLabel={en ? 'probability of covering μ' : 'probabilidad de cubrir μ'} ariaLabel={en ? 'Actual interval coverage versus sample size' : 'Cobertura real de los intervalos frente al tamaño de muestra'}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0.95)} y2={syB(0.95)} stroke="var(--ink-2)" strokeWidth={1.4} />
              <path d={linePath(exact.map((e) => e.n), exact.map((e) => e.c), sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 4" />
              <path d={linePath(curve.map((c) => c.n), curve.map((c) => c.t), sxB, syB)} fill="none" stroke="var(--viz-3)" strokeWidth={1.8} />
              <path d={linePath(curve.map((c) => c.n), curve.map((c) => c.z), sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={1.8} />
              {curve.map((c) => (
                <g key={c.n}>
                  <circle cx={sxB(c.n)} cy={syB(c.t)} r={2.6} fill="var(--viz-3)" />
                  <circle cx={sxB(c.n)} cy={syB(c.z)} r={2.6} fill="var(--viz-2)" />
                </g>
              ))}
              <line x1={sxB(n)} x2={sxB(n)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-1)" strokeWidth={1.4} strokeDasharray="3 3" />
              <circle cx={sxB(n)} cy={syB(coverageZ(n))} r={5.5} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
              <SvgText x={wB - mB.r - 4} y={syB(0.975)} anchor="end" color="var(--ink-2)" size={10.5}>
                {en ? 'nominal level 0.95' : 'nivel nominal 0.95'}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'with $z$: exact (normal data)' : 'con $z$: exacta (datos normales)', color: 'var(--ink)', kind: 'dash' },
                { label: en ? 'with $z$: simulated, selected population' : 'con $z$: simulada, población elegida', color: 'var(--viz-2)', kind: 'dot' },
                { label: en ? 'with $t$ quantile: simulated' : 'con cuantil $t$: simulada', color: 'var(--viz-3)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.6rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `30 intervals ${kind === 'z' ? '$\\bar X \\pm 1.96\\,S/\\sqrt{n}$' : `$\\bar X \\pm t_{${nu},0.975}\\,S/\\sqrt{n}$`} from simulated samples: ${missed} miss $\\mu = 0$ (normal data would predict ${num(NI * (kind === 'z' ? 1 - coverageZ(n) : 0.05), 1)})` : `30 intervalos ${kind === 'z' ? '$\\bar X \\pm 1.96\\,S/\\sqrt{n}$' : `$\\bar X \\pm t_{${nu},0.975}\\,S/\\sqrt{n}$`} de muestras de la simulación: ${missed} no cubren $\\mu = 0$ (con datos normales se esperarían ${num(NI * (kind === 'z' ? 1 - coverageZ(n) : 0.05), 1)})`} />
        </div>
        <div ref={refC} style={{ minWidth: 0 }}>
          <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={linearTicks(-lim, lim, 8)} yTicks={[]} xLabel={en ? 'value (vertical line is the true mean μ = 0)' : 'valor (la línea vertical es la media verdadera μ = 0)'} ariaLabel={en ? 'Thirty simulated confidence intervals' : 'Treinta intervalos de confianza simulados'}>
            <line x1={sxC(0)} x2={sxC(0)} y1={mC.t} y2={hC - mC.b} stroke="var(--ink)" strokeWidth={1.6} />
            {ints.map((it, i) => {
              const col = it.ok ? 'var(--viz-3)' : 'var(--viz-8)';
              const y = syC(i + 0.5);
              return (
                <g key={i}>
                  <line x1={sxC(it.c - it.hw)} x2={sxC(it.c + it.hw)} y1={y} y2={y} stroke={col} strokeWidth={it.ok ? 2 : 3} strokeLinecap="round" opacity={it.ok ? 0.85 : 1} />
                  <circle cx={sxC(it.c)} cy={y} r={2.4} fill={col} />
                </g>
              );
            })}
          </Frame>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'covers true mean' : 'cubre la media verdadera', color: 'var(--viz-3)', kind: 'line' },
              { label: en ? 'does not cover it' : 'no la cubre', color: 'var(--viz-8)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
