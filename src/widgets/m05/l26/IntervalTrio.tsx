import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, bandPath, phi, Phi, tQuantile, zQuantile, toleranceK, npConfidence, mean, sdev, f2, pctf, COL } from './lib';

/*
  Interactivo 4 de m05-l26: confianza, predicción y tolerancia.
  Población normal estándar (μ = 0, σ = 1), muestra de tamaño n con media x̄ y desviación típica s. Tres intervalos con el mismo ingrediente (x̄ ± c·s):
    - confianza del nivel γ para la media:            c = t_{n−1,(1+γ)/2} / √n
    - predicción del nivel γ para una observación nueva: c = t_{n−1,(1+γ)/2} √(1 + 1/n)
    - tolerancia (β, γ): contiene al menos una proporción β de la población con confianza γ: c = k (aproximación de Howe)
  Con 1000 muestras repetidas se mide qué cubre cada uno de verdad.
*/

const NS = [3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100, 200, 500];
const LEVELS = [0.9, 0.95, 0.99];
const REPS = 1000;
const DEFAULTS = { ni: 5, gi: 1, bi: 1 };
const C_CI = 'var(--viz-1)';
const C_PI = 'var(--viz-2)';
const C_TI = 'var(--viz-5)';

export default function IntervalTrio({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ni, setNi] = useState(DEFAULTS.ni);
  const [gi, setGi] = useState(DEFAULTS.gi);
  const [bi, setBi] = useState(DEFAULTS.bi);
  const [seed, setSeed] = useState(0);
  const [refA, wA] = useWidth<HTMLDivElement>(560, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 260);
  const n = NS[ni];
  const gamma = LEVELS[gi];
  const beta = LEVELS[bi];

  const tq = tQuantile((1 + gamma) / 2, n - 1);
  const k = toleranceK(n, beta, gamma);
  const cCI = tq / Math.sqrt(n);
  const cPI = tq * Math.sqrt(1 + 1 / n);
  const zb = zQuantile((1 + beta) / 2);

  /* muestra mostrada */
  const sample = useMemo(() => {
    const r = rng(2610 + n * 7 + seed * 131);
    const x: number[] = [];
    for (let i = 0; i < n; i++) x.push(r.normal());
    const jit = x.map(() => r.uniform());
    return { x, jit, m: mean(x), s: sdev(x) };
  }, [n, seed]);

  /* 1000 muestras repetidas: media y desviación típica de cada una */
  const sims = useMemo(() => {
    const r = rng(9000 + n);
    const ms = new Float64Array(REPS);
    const ss = new Float64Array(REPS);
    const buf = new Float64Array(n);
    for (let j = 0; j < REPS; j++) {
      let s1 = 0;
      for (let i = 0; i < n; i++) {
        buf[i] = r.normal();
        s1 += buf[i];
      }
      const m = s1 / n;
      let s2 = 0;
      for (let i = 0; i < n; i++) s2 += (buf[i] - m) ** 2;
      ms[j] = m;
      ss[j] = Math.sqrt(s2 / (n - 1));
    }
    return { ms, ss };
  }, [n]);

  const cover = useMemo(() => {
    let ci = 0;
    let piContent = 0;
    let ti = 0;
    let tiContent = 0;
    for (let j = 0; j < REPS; j++) {
      const m = sims.ms[j];
      const s = sims.ss[j];
      if (Math.abs(m) <= cCI * s) ci++;
      piContent += Phi(m + cPI * s) - Phi(m - cPI * s);
      const c = Phi(m + k * s) - Phi(m - k * s);
      tiContent += c;
      if (c >= beta) ti++;
    }
    return { ci: ci / REPS, pi: piContent / REPS, ti: ti / REPS, tiContent: tiContent / REPS };
  }, [sims, cCI, cPI, k, beta]);

  /* panel A: población, muestra e intervalos */
  const mA = { l: 14, r: 12, t: 12, b: 34 };
  const hA = narrow ? 300 : 340;
  const xLo = -4.2;
  const xHi = 4.2;
  const sxA = scaleOf(xLo, xHi, mA.l, wA - mA.r);
  const syA = scaleOf(-0.34, 0.44, hA - mA.b, mA.t);
  const grid: number[] = [];
  for (let i = 0; i <= 160; i++) grid.push(xLo + ((xHi - xLo) * i) / 160);
  const dens = grid.map((x) => phi(x));
  const inside = grid.filter((x) => Math.abs(x) <= zb);
  const m = sample.m;
  const s = sample.s;
  const bars: { name: string; c: number; col: string; y: number; lo: number; hi: number }[] = [
    { name: 'IC', c: cCI, col: C_CI, y: -0.1, lo: m - cCI * s, hi: m + cCI * s },
    { name: 'IP', c: cPI, col: C_PI, y: -0.18, lo: m - cPI * s, hi: m + cPI * s },
    { name: 'IT', c: k, col: C_TI, y: -0.26, lo: m - k * s, hi: m + k * s },
  ];
  const contentOf = (lo: number, hi: number) => Phi(hi) - Phi(lo);

  /* panel B: semianchura esperada (s = 1) frente a n */
  const mB = { l: 40, r: 12, t: 12, b: 38 };
  const hB = narrow ? 300 : 340;
  const nsGrid = useMemo(() => {
    const a: number[] = [];
    for (let i = 0; i <= 60; i++) a.push(Math.exp(Math.log(3) + ((Math.log(500) - Math.log(3)) * i) / 60));
    return a.map((v) => Math.max(3, Math.round(v * 10) / 10));
  }, []);
  const curves = useMemo(() => {
    const tqg = (nn: number) => tQuantile((1 + gamma) / 2, nn - 1);
    return {
      ci: nsGrid.map((nn) => tqg(nn) / Math.sqrt(nn)),
      pi: nsGrid.map((nn) => tqg(nn) * Math.sqrt(1 + 1 / nn)),
      ti: nsGrid.map((nn) => toleranceK(nn, beta, gamma)),
    };
  }, [nsGrid, gamma, beta]);
  const yMaxB = Math.min(6, Math.max(...curves.ti) * 1.08);
  const sxB = scaleOf(Math.log(3), Math.log(500), mB.l, wB - mB.r);
  const syB = scaleOf(0, yMaxB, hB - mB.b, mB.t);
  const lx = nsGrid.map((v) => Math.log(v));
  const xTicksB = [3, 5, 10, 20, 50, 100, 200, 500].map((v) => ({ v: Math.log(v), label: String(v) }));

  const npc = npConfidence(n, beta);
  const verdictEn = `With $n=${n}$ the **CI** (half-width ${f2(cCI, 2)}$\\,s$) covers the mean ${pctf(cover.ci, 1)} of the time and barely depends on the population; the **PI** (${f2(cPI, 2)}$\\,s$) covers a new observation ${pctf(cover.pi, 1)}; the **TI** (${f2(k, 2)}$\\,s$) contains at least ${pctf(beta, 0)} of the population in ${pctf(cover.ti, 1)} of samples. As $n$ grows, the CI shrinks to a point, the PI tends to $\\pm ${f2(zQuantile((1 + gamma) / 2), 2)}\\,\\sigma$ (the $\\gamma$ quantile), and the TI to $\\pm ${f2(zb, 2)}\\,\\sigma$ (the $\\beta$ content quantile).`;
  const verdict = {
    tone: 'info' as const,
    text: `Con $n=${n}$ el **IC** (${f2(cCI, 2)}$\\,s$ de semianchura) cubre la media ${pctf(cover.ci, 1)} de las veces y casi no depende de la población; el **IP** (${f2(cPI, 2)}$\\,s$) cubre una observación nueva ${pctf(cover.pi, 1)}; el **IT** (${f2(k, 2)}$\\,s$) contiene al menos el ${pctf(beta, 0)} de la población en el ${pctf(cover.ti, 1)} de las muestras. Al crecer $n$, el IC se cierra sobre un punto, el IP tiende a $\\pm ${f2(zQuantile((1 + gamma) / 2), 2)}\\,\\sigma$ (el cuantil de nivel $\\gamma$) y el IT a $\\pm ${f2(zb, 2)}\\,\\sigma$ (el de contenido $\\beta$).`,
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setNi(DEFAULTS.ni);
        setGi(DEFAULTS.gi);
        setBi(DEFAULTS.bi);
        setSeed(0);
      }}
      hint={en ? "Increase $n$ and see which interval shrinks to zero (CI) and which stays at population width (PI and TI). With small $n$, TI is much wider than PI: the cost of confidence about a population proportion." : "Sube $n$ y observa en la gráfica de la derecha quién se estrecha hasta cero (el IC) y quién se queda en el ancho de la población (IP e IT). Con $n$ pequeño, el IT es mucho más ancho que el IP: es el precio de exigir confianza sobre una proporción."}
      controls={
        <>
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={ni} min={0} max={NS.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Segmented<string>
            label={en ? "Confidence $\\gamma$ (CI, PI and TI)" : "Confianza $\\gamma$ (IC, IP e IT)"}
            value={String(gi)}
            onChange={(v) => setGi(Number(v))}
            options={LEVELS.map((l, i) => ({ value: String(i), label: `${Math.round(l * 100)} %` }))}
          />
          <Segmented<string>
            label={en ? "Population proportion $\\beta$ to be covered by the TI" : "Proporción de la población $\\beta$ que debe cubrir el IT"}
            value={String(bi)}
            onChange={(v) => setBi(Number(v))}
            options={LEVELS.map((l, i) => ({ value: String(i), label: `${Math.round(l * 100)} %` }))}
          />
          <Button onClick={() => setSeed((q) => q + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Half-width in $s$ units: CI | PI | TI" : "Semianchura en unidades de $s$: IC | IP | IT"} value={`${f2(cCI, 2)} | ${f2(cPI, 2)} | ${f2(k, 2)}`} />
          <Readout label={en ? "CI coverage of the mean (1000 samples)" : "Cobertura del IC sobre la media (1000 muestras)"} value={pctf(cover.ci, 1)} color={C_CI} />
          <Readout label={en ? "Mean PI coverage of a new observation" : "Cobertura media del IP sobre una observación nueva"} value={pctf(cover.pi, 1)} color={C_PI} />
          <Readout label={en ? `Samples whose TI contains at least ${pctf(beta, 0)} of the population` : `Muestras cuyo IT contiene al menos el ${pctf(beta, 0)} de la población`} value={pctf(cover.ti, 1)} color={C_TI} emphasis />
          <Readout label={en ? "Population content for this sample: CI | PI | TI" : "Contenido de esta muestra: IC | IP | IT"} value={`${pctf(contentOf(bars[0].lo, bars[0].hi), 1)} | ${pctf(contentOf(bars[1].lo, bars[1].hi), 1)} | ${pctf(contentOf(bars[2].lo, bars[2].hi), 1)}`} />
          <Readout label={en ? "Confidence of $[\\min, \\max]$ as a distribution-free tolerance interval" : "Confianza de $[\\min, \\max]$ como intervalo de tolerancia sin supuestos"} value={pctf(npc, 1)} />
          <Callout tone={verdict.tone}>
            <RichText text={en ? verdictEn : verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Population, one sample and its three intervals (gray: central population interval targeted by the TI)" : "La población, una muestra y sus tres intervalos (en gris, el intervalo central de la población que el IT quiere cubrir)"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-4, 4, 8)} yTicks={[]} xLabel={en ? "variable value (in σ units)" : "valor de la variable (en unidades de σ)"} ariaLabel={en ? "Normal population, sample, confidence, prediction and tolerance intervals" : "Población normal, muestra e intervalos de confianza, de predicción y de tolerancia"}>
              <path d={bandPath(inside, inside.map(() => 0), inside.map((x) => phi(x)), sxA, syA)} fill="var(--ink-2)" fillOpacity={0.16} stroke="none" />
              <path d={linePath(grid, dens, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              <line x1={sxA(-zb)} x2={sxA(-zb)} y1={syA(0.44)} y2={syA(-0.31)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
              <line x1={sxA(zb)} x2={sxA(zb)} y1={syA(0.44)} y2={syA(-0.31)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
              <line x1={sxA(0)} x2={sxA(0)} y1={syA(0.4)} y2={syA(-0.31)} stroke="var(--viz-grid)" strokeWidth={1} />
              {sample.x.map((v, i) =>
                n > 60 ? (
                  <line key={i} x1={sxA(v)} x2={sxA(v)} y1={syA(-0.015)} y2={syA(-0.055)} stroke="var(--viz-1)" strokeOpacity={0.45} />
                ) : (
                  <circle key={i} cx={sxA(v)} cy={syA(-0.012 - 0.05 * sample.jit[i])} r={narrow ? 2.6 : 3.1} fill="var(--viz-1)" fillOpacity={0.55} />
                ),
              )}
              {bars.map((b) => (
                <g key={b.name}>
                  <line x1={sxA(Math.max(b.lo, xLo))} x2={sxA(Math.min(b.hi, xHi))} y1={syA(b.y)} y2={syA(b.y)} stroke={b.col} strokeWidth={5} strokeLinecap="round" />
                  <line x1={sxA(Math.max(b.lo, xLo))} x2={sxA(Math.max(b.lo, xLo))} y1={syA(b.y) - 6} y2={syA(b.y) + 6} stroke={b.col} strokeWidth={2.2} />
                  <line x1={sxA(Math.min(b.hi, xHi))} x2={sxA(Math.min(b.hi, xHi))} y1={syA(b.y) - 6} y2={syA(b.y) + 6} stroke={b.col} strokeWidth={2.2} />
                  <SvgText x={mA.l + 4} y={syA(b.y) - 8} size={11} color={b.col}>
                    {b.name === 'IC' ? (en ? 'confidence (mean)' : 'confianza (media)') : b.name === 'IP' ? (en ? 'prediction (1 observation)' : 'predicción (1 observación)') : (en ? `tolerance (${Math.round(beta * 100)}% of population)` : `tolerancia (${Math.round(beta * 100)} % de la población)`)}
                  </SvgText>
                </g>
              ))}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Half-width factor $c$ in $c\\,s$ for each interval as $n$ grows" : "Factor $c$ de la semianchura $c\\,s$ de cada intervalo al crecer $n$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={linearTicks(0, yMaxB, 5)} xLabel={en ? "n (log scale)" : "n (escala logarítmica)"} ariaLabel={en ? "Half-width of confidence, prediction and tolerance intervals versus sample size" : "Semianchura de los intervalos de confianza, predicción y tolerancia frente al tamaño muestral"}>
              <line x1={mB.l} x2={wB - mB.r} y1={syB(zb)} y2={syB(zb)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="4 3" />
              <path d={linePath(lx, curves.ti, sxB, syB)} fill="none" stroke={C_TI} strokeWidth={2.4} />
              <path d={linePath(lx, curves.pi, sxB, syB)} fill="none" stroke={C_PI} strokeWidth={2.4} />
              <path d={linePath(lx, curves.ci, sxB, syB)} fill="none" stroke={C_CI} strokeWidth={2.4} />
              <line x1={sxB(Math.log(n))} x2={sxB(Math.log(n))} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="2 3" />
              <circle cx={sxB(Math.log(n))} cy={syB(k)} r={4.5} fill={C_TI} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(Math.log(n))} cy={syB(cPI)} r={4.5} fill={C_PI} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(Math.log(n))} cy={syB(cCI)} r={4.5} fill={C_CI} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={wB - mB.r - 4} y={syB(zb) + 15} anchor="end" size={10.5}>
                {en ? `population quantile ${f2(zb, 2)} σ` : `cuantil de la población ${f2(zb, 2)} σ`}
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'CI for mean' : 'IC de la media', color: C_CI, kind: 'line' },
            { label: en ? 'PI for an observation' : 'IP de una observación', color: C_PI, kind: 'line' },
            { label: en ? 'TI $(\\beta, \\gamma)$' : 'IT $(\\beta, \\gamma)$', color: C_TI, kind: 'line' },
            { label: en ? 'central population interval' : 'intervalo central de la población', color: 'var(--ink-2)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
