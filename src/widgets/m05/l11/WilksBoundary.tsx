import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, logScaleOf, linearTicks, linePath, histPath, rng, f2, pctf, chi2pdf, chi2sf, chi2Sample, fCdf } from './lib';

/*
  Interactivo 3 de m05-l11: Wilks en la frontera.
  Pregunta: ¿qué distribución tiene el estadístico de razón de verosimilitudes para H₀: τ² = 0 (varianza de un efecto
  aleatorio), cuando el valor nulo está en el borde del espacio paramétrico?
  Modelo de un factor equilibrado: y_ij = μ + u_i + e_ij, i = 1..a grupos, j = 1..n por grupo, u_i ~ N(0, τ²),
  e_ij ~ N(0, σ²). El EMV y el estadístico tienen forma cerrada en las sumas de cuadrados: SSW/σ² ~ χ²_{a(n−1)} y
  SSB/(σ² + nτ²) ~ χ²_{a−1}, independientes, así que se simulan 20 000 réplicas exactas sin generar los datos.
  Con λ = σ² + nτ²: si SSB/a ≤ SSW/(a(n−1)) el EMV cae en la frontera τ̂² = 0 y el estadístico vale 0 (mitad de las
  veces o más); si no, W = a n log s₀ − a(n−1) log σ̂² − a log λ̂.
*/

const R = 20000;
const AS = [5, 10, 20, 50, 200];
const NS = [2, 5, 20];
const C1 = 3.841459; // χ²₁ al 95 %
const CMIX = 2.705543; // cuantil 0.90 de χ²₁: el 95 % de la mezcla ½χ²₀ + ½χ²₁
const BW = 0.25;
const XMAX = 8;
const C_SIM = 'var(--viz-2)';
const C_MIX = 'var(--viz-1)';
const C_CHI = 'var(--ink-3)';

function simulate(a: number, n: number, ratio: number, seed: number) {
  const g = rng(seed * 7919 + a * 31 + n);
  const W = new Float64Array(R);
  for (let r = 0; r < R; r++) {
    const ssw = chi2Sample(a * (n - 1), g);
    const ssb = (1 + n * ratio) * chi2Sample(a - 1, g);
    const s2 = ssw / (a * (n - 1));
    const lam = ssb / a;
    if (lam <= s2) {
      W[r] = 0;
      continue;
    }
    const s0 = (ssw + ssb) / (a * n);
    W[r] = Math.max(0, a * n * Math.log(s0) - a * (n - 1) * Math.log(s2) - a * Math.log(lam));
  }
  return W.sort();
}

export default function WilksBoundary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [a, setA] = useState(10);
  const [n, setN] = useState(5);
  const [ratio, setRatio] = useState(0);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);

  const W = useMemo(() => simulate(a, n, ratio, seed), [a, n, ratio, seed]);

  const stats = useMemo(() => {
    let zeros = 0;
    let gt1 = 0;
    let gtM = 0;
    const nb = Math.round(XMAX / BW);
    const counts = new Float64Array(nb);
    for (let i = 0; i < R; i++) {
      const v = W[i];
      if (v === 0) zeros++;
      if (v > C1) gt1++;
      if (v > CMIX) gtM++;
      if (v > 0 && v < XMAX) counts[Math.min(nb - 1, Math.floor(v / BW))]++;
    }
    const dens = Array.from(counts, (c) => c / (R * BW));
    // cola empírica en una rejilla
    const cs = Array.from({ length: 161 }, (_, i) => (i * XMAX) / 160);
    let j = 0;
    const tail = cs.map((c) => {
      while (j < R && W[j] <= c) j++;
      return (R - j) / R;
    });
    return { p0: zeros / R, s1: gt1 / R, sM: gtM / R, dens, cs, tail };
  }, [W]);

  // P(W = 0) exacta: P(F ≤ a/(a − 1)) con F ~ F(a − 1, a(n − 1)), escalada por 1 + nτ²/σ²
  const p0Exact = fCdf(a / (a - 1) / (1 + n * ratio), a - 1, a * (n - 1));

  const ref = useMemo(() => {
    const xs = Array.from({ length: 200 }, (_, i) => 0.02 + (i * (XMAX - 0.02)) / 199);
    return {
      xs,
      f1: xs.map((x) => chi2pdf(x, 1)),
      fm: xs.map((x) => 0.5 * chi2pdf(x, 1)),
      s1: xs.map((x) => chi2sf(x, 1)),
      sm: xs.map((x) => 0.5 * chi2sf(x, 1)),
    };
  }, []);

  /* panel A: histograma */
  const hA = narrow ? 250 : 290;
  const mA = { l: 40, r: 10, t: 16, b: 38 };
  const yMax = 1.0;
  const sxA = scaleOf(-0.55, XMAX, mA.l, wA - mA.r);
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);

  /* panel B: colas en escala logarítmica */
  const hB = hA;
  const mB = { l: 46, r: 10, t: 16, b: 38 };
  const YLO = 0.002;
  const sxB = scaleOf(0, XMAX, mB.l, wB - mB.r);
  const syB = logScaleOf(YLO, 1, hB - mB.b, mB.t);
  const logTicks = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].map((v) => ({ v, label: String(v) }));

  const reset = () => {
    setA(10);
    setN(5);
    setRatio(0);
    setSeed(1);
  };

  const isNull = ratio === 0;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Compare the actual size at the two critical values. Then increase the number of groups $a$ and watch the mass at 0 approach 50%." : "Compara el tamaño real con los dos valores críticos. Después sube el número de grupos $a$ y mira cómo la masa en 0 baja hacia el 50 %."}
      controls={
        <>
          <Segmented label={en ? "Number of groups $a$" : "Número de grupos $a$"} value={String(a)} options={AS.map((k) => ({ value: String(k), label: String(k) }))} onChange={(v) => setA(Number(v))} />
          <Segmented label={en ? "Observations per group $n$" : "Observaciones por grupo $n$"} value={String(n)} options={NS.map((k) => ({ value: String(k), label: String(k) }))} onChange={(v) => setN(Number(v))} />
          <Slider label={en ? "True $\\tau^2/\\sigma^2$ (0 is $H_0$)" : "Verdad: $\\tau^2/\\sigma^2$ (0 es $H_0$)"} value={ratio} min={0} max={0.3} step={0.01} onChange={setRatio} format={(v) => f2(v, 2)} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another simulation' : 'Otra simulación'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$P(W = 0)$ simulated | exact" : "$P(W = 0)$ simulada | exacta"} value={`${pctf(stats.p0, 1)} | ${pctf(p0Exact, 1)}`} color={C_SIM} />
          <Readout label={en ? (isNull ? 'Actual size with $\\chi^2_1$ ($c = 3.84$)' : 'Power with $\\chi^2_1$ ($c = 3.84$)') : (isNull ? 'Tamaño real con $\\chi^2_1$ ($c = 3.84$)' : 'Potencia con $\\chi^2_1$ ($c = 3.84$)')} value={pctf(stats.s1, 2)} color={C_CHI} emphasis />
          <Readout label={en ? (isNull ? 'Actual size with mixture ($c = 2.71$)' : 'Power with mixture ($c = 2.71$)') : (isNull ? 'Tamaño real con la mezcla ($c = 2.71$)' : 'Potencia con la mezcla ($c = 2.71$)')} value={pctf(stats.sM, 2)} color={C_MIX} emphasis />
          <Callout tone={isNull ? 'warn' : 'info'}>
            <RichText
              text={
                isNull
                  ? (en ? `Using Wilks' $\\chi^2_1$, the nominal 5% test rejects only ${pctf(stats.s1, 1)} of the time: it is conservative. The mixture comes closer; mass at 0 above 50% is a finite-$a$ effect.` : `Con el $\\chi^2_1$ de Wilks el test que dice ser del 5 % rechaza solo el ${pctf(stats.s1, 1)} de las veces: es conservador. La mezcla se acerca más; la masa en 0 por encima del 50 % es un efecto de $a$ finito.`)
                  : (en ? `Under this alternative, the mixture critical value detects the effect ${pctf(stats.sM, 0)} of the time versus ${pctf(stats.s1, 0)} with $\\chi^2_1$: power given up by the conservative test.` : `Bajo esta alternativa, el valor crítico de la mezcla detecta el efecto el ${pctf(stats.sM, 0)} de las veces frente al ${pctf(stats.s1, 0)} con $\\chi^2_1$: la potencia que regala el test conservador.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Distribution of $W = 2(\\ell_1 - \\ell_0)$ in 20,000 replicates, $a = ${a}$, $n = ${n}$` : `Distribución de $W = 2(\\ell_1 - \\ell_0)$ en 20 000 réplicas, $a = ${a}$, $n = ${n}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, XMAX, 4)} yTicks={linearTicks(0, yMax, 4)} xLabel="W" yLabel={en ? "density" : "densidad"} ariaLabel={en ? "Histogram of the likelihood ratio statistic with mass at zero and reference densities" : "Histograma del estadístico de razón de verosimilitudes con la masa en cero y las densidades de referencia"}>
              <path d={histPath(stats.dens, 0, BW, sxA, syA)} fill={C_SIM} fillOpacity={0.35} stroke={C_SIM} strokeWidth={1.2} />
              <path d={linePath(ref.xs, ref.f1, sxA, syA)} fill="none" stroke={C_CHI} strokeWidth={1.8} strokeDasharray="6 4" />
              <path d={linePath(ref.xs, ref.fm, sxA, syA)} fill="none" stroke={C_MIX} strokeWidth={2.2} />
              {/* masa puntual en 0: no es una densidad, se dibuja como barra aparte con su porcentaje */}
              <rect x={sxA(-0.45)} y={syA(0.9)} width={Math.round((sxA(-0.05) - sxA(-0.45)) * 100) / 100} height={Math.round((syA(0) - syA(0.9)) * 100) / 100} fill={C_SIM} />
              <SvgText x={sxA(0.05)} y={syA(0.9) + 4} color={C_SIM} size={11}>
                {en ? `← W = 0: ${pctf(stats.p0, 0)} of replicates` : `← W = 0: ${pctf(stats.p0, 0)} de las réplicas`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.25rem' }}>
            <Legend
              items={[
                { label: en ? `simulation (bar at 0: ${pctf(stats.p0, 0)} mass)` : `simulación (barra en 0: ${pctf(stats.p0, 0)} de masa)`, color: C_SIM, kind: 'area' },
                { label: en ? '$\\chi^2_1$ (naive Wilks)' : '$\\chi^2_1$ (Wilks ingenuo)', color: C_CHI, kind: 'dash' },
                { label: en ? '$\\tfrac12\\chi^2_0 + \\tfrac12\\chi^2_1$, continuous part' : '$\\tfrac12\\chi^2_0 + \\tfrac12\\chi^2_1$, parte continua', color: C_MIX, kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Tail $P(W > c)$ on a log scale: the test size at critical value $c$" : "Cola $P(W > c)$ en escala logarítmica: es el tamaño del test con valor crítico $c$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, XMAX, 4)} yTicks={logTicks.filter((t) => !narrow || [0.002, 0.01, 0.05, 0.2, 1].includes(t.v))} xLabel={en ? "critical value c" : "valor crítico c"} ariaLabel={en ? "Tail probability of the statistic versus chi-square with one degree of freedom and the mixture" : "Probabilidad de cola del estadístico frente a las de chi cuadrado con un grado de libertad y la mezcla"}>
              <line x1={sxB(0)} x2={sxB(XMAX)} y1={syB(0.05)} y2={syB(0.05)} stroke="var(--ink-2)" strokeDasharray="2 3" />
              <line x1={sxB(CMIX)} x2={sxB(CMIX)} y1={syB(1)} y2={syB(YLO)} stroke={C_MIX} strokeDasharray="3 3" strokeWidth={1.2} />
              <line x1={sxB(C1)} x2={sxB(C1)} y1={syB(1)} y2={syB(YLO)} stroke={C_CHI} strokeDasharray="3 3" strokeWidth={1.2} />
              <path d={linePath(ref.xs, ref.s1, sxB, syB)} fill="none" stroke={C_CHI} strokeWidth={1.8} strokeDasharray="6 4" />
              <path d={linePath(ref.xs, ref.sm, sxB, syB)} fill="none" stroke={C_MIX} strokeWidth={2.2} />
              <path d={linePath(stats.cs, stats.tail.map((t) => (t > 0 ? t : NaN)), sxB, syB)} fill="none" stroke={C_SIM} strokeWidth={2.6} />
              <circle cx={sxB(C1)} cy={syB(Math.max(stats.s1, YLO))} r={4.5} fill={C_SIM} stroke="var(--viz-surface)" strokeWidth={1.2} />
              <circle cx={sxB(CMIX)} cy={syB(Math.max(stats.sM, YLO))} r={4.5} fill={C_SIM} stroke="var(--viz-surface)" strokeWidth={1.2} />
              <SvgText x={sxB(CMIX) - 4} y={syB(YLO) - 6} anchor="end" color={C_MIX} size={10.5}>
                2.71
              </SvgText>
              <SvgText x={sxB(C1) + 4} y={syB(YLO) - 6} color={C_CHI} size={10.5}>
                3.84
              </SvgText>
              <SvgText x={sxB(XMAX) - 4} y={syB(0.05) - 5} anchor="end" color="var(--ink-2)" size={10.5}>
                α = 0.05
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.25rem' }}>
            <Legend
              items={[
                { label: en ? (isNull ? 'simulation under $H_0$' : 'simulation under the alternative') : (isNull ? 'simulación bajo $H_0$' : 'simulación bajo la alternativa'), color: C_SIM, kind: 'line' },
                { label: '$P(\\chi^2_1 > c)$', color: C_CHI, kind: 'dash' },
                { label: '$\\tfrac12 P(\\chi^2_1 > c)$', color: C_MIX, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
