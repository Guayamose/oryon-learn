import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, olsFit, tQuantile, fQuantile, tPvalue, fSf, f2, pfmt, type Tick } from './lib';

/*
  Interactivo 4 de m05-l19: colinealidad y la elipse de confianza.
  Pregunta: si dos predictores se parecen, ¿qué pasa con la incertidumbre de sus coeficientes?
  Modelo y = β₀ + 0.5 x₁ + 0.5 x₂ + ε con x₁, x₂ estandarizados y correlación muestral exacta ρ. Se dibuja la elipse de
  confianza conjunta de (β₁, β₂) al 95 % (ecuación (b − β̂)ᵀ V⁻¹ (b − β̂) ≤ 2 F), los dos intervalos individuales (franjas) y
  una nube de 150 réplicas del experimento con el mismo diseño. En la «muestra típica» el ruido se proyecta fuera del
  espacio de columnas, de modo que β̂ = β y s = σ: solo se ve el efecto de ρ y de n sobre la precisión.
  Con ρ alto, ninguna franja excluye el 0 y la elipse sí excluye el origen: significación conjunta sin significación individual.
*/

const NMAX = 200;
const REPS = 150;
const BETA: [number, number] = [0.5, 0.5];
const C_ELL = 'var(--viz-1)';
const C_STRIP1 = 'var(--viz-2)';
const C_STRIP2 = 'var(--viz-3)';
const C_CLOUD = 'var(--ink-3)';
const DEFAULTS = { n: 40, rho: 0.9, sigma: 1 };

function standardize(v: number[]): number[] {
  const n = v.length;
  const m = v.reduce((s, a) => s + a, 0) / n;
  const sd = Math.sqrt(v.reduce((s, a) => s + (a - m) ** 2, 0) / (n - 1));
  return v.map((a) => (a - m) / sd);
}

export default function CollinearityEllipse({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [n, setN] = useState(DEFAULTS.n);
  const [rho, setRho] = useState(DEFAULTS.rho);
  const [sigma, setSigma] = useState(DEFAULTS.sigma);
  const [seed, setSeed] = useState(0);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(260, 200);

  const base = useMemo(() => {
    const g = rng(31);
    const mk = () => Array.from({ length: NMAX }, () => g.normal());
    return { a: mk(), b: mk(), c: mk() };
  }, []);
  const reps = useMemo(() => {
    const g = rng(999);
    return Array.from({ length: REPS }, () => Array.from({ length: NMAX }, () => g.normal()));
  }, []);

  const m = useMemo(() => {
    const x1 = standardize(base.a.slice(0, n));
    /* u: componente de b ortogonal a x1, estandarizada (queda centrada y con correlación 0 con x1) */
    const bb = base.b.slice(0, n);
    const mb = bb.reduce((s, v) => s + v, 0) / n;
    const c1 = x1.reduce((s, v, i) => s + v * (bb[i] - mb), 0) / x1.reduce((s, v) => s + v * v, 0);
    const u = standardize(bb.map((v, i) => v - mb - c1 * x1[i]));
    const k = Math.sqrt(1 - rho * rho);
    const x2 = x1.map((v, i) => rho * v + k * u[i]);
    const X = x1.map((v, i) => [1, v, x2[i]]);
    let eps: number[];
    if (seed === 0) {
      const proj = olsFit(X, base.c.slice(0, n))!;
      const nrm = Math.sqrt(proj.e.reduce((s, v) => s + v * v, 0));
      eps = proj.e.map((v) => (v * sigma * Math.sqrt(n - 3)) / nrm);
    } else {
      const g = rng(500 + seed * 17);
      eps = Array.from({ length: n }, () => sigma * g.normal());
    }
    const y = X.map((r, i) => 0 + BETA[0] * r[1] + BETA[1] * r[2] + eps[i]);
    const fit = olsFit(X, y)!;
    const df = n - 3;
    const V: [[number, number], [number, number]] = [
      [fit.s2 * fit.XtXi[1][1], fit.s2 * fit.XtXi[1][2]],
      [fit.s2 * fit.XtXi[2][1], fit.s2 * fit.XtXi[2][2]],
    ];
    const bh: [number, number] = [fit.beta[1], fit.beta[2]];
    const se: [number, number] = [Math.sqrt(V[0][0]), Math.sqrt(V[1][1])];
    const tq = tQuantile(0.975, df);
    const Fq = fQuantile(0.95, 2, df);
    const ybar = y.reduce((s, v) => s + v, 0) / n;
    const tss = y.reduce((s, v) => s + (v - ybar) ** 2, 0);
    const Fg = ((tss - fit.rss) / 2) / (fit.rss / df);
    const tt: [number, number] = [bh[0] / se[0], bh[1] / se[1]];
    /* elipse */
    const a = V[0][0];
    const b = V[0][1];
    const c = V[1][1];
    const th = 0.5 * Math.atan2(2 * b, a - c);
    const mid = (a + c) / 2;
    const rad = Math.sqrt(((a - c) / 2) ** 2 + b * b);
    const l1 = mid + rad;
    const l2 = Math.max(1e-12, mid - rad);
    const cc = 2 * Fq;
    const ell: [number, number][] = Array.from({ length: 121 }, (_, i) => {
      const t = (2 * Math.PI * i) / 120;
      const p1 = Math.sqrt(l1 * cc) * Math.cos(t);
      const p2 = Math.sqrt(l2 * cc) * Math.sin(t);
      return [bh[0] + p1 * Math.cos(th) - p2 * Math.sin(th), bh[1] + p1 * Math.sin(th) + p2 * Math.cos(th)];
    });
    /* réplicas con el mismo diseño: β̂ = β + A ε */
    const cloud = reps.map((z) => {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < n; i++) {
        const A1 = fit.XtXi[1][0] + fit.XtXi[1][1] * X[i][1] + fit.XtXi[1][2] * X[i][2];
        const A2 = fit.XtXi[2][0] + fit.XtXi[2][1] * X[i][1] + fit.XtXi[2][2] * X[i][2];
        s1 += A1 * sigma * z[i];
        s2 += A2 * sigma * z[i];
      }
      return [BETA[0] + s1, BETA[1] + s2] as [number, number];
    });
    const rsq = 1 - fit.rss / tss;
    return { x1, x2, bh, se, tq, Fq, Fg, tt, ell, cloud, df, rsq, s: Math.sqrt(fit.s2), pF: fSf(Fg, 2, df), p: [tPvalue(tt[0], df), tPvalue(tt[1], df)] as [number, number] };
  }, [n, rho, sigma, seed, base, reps]);

  const vif = 1 / (1 - rho * rho);
  const maxSe = Math.max(m.se[0], m.se[1]);
  const R = Math.max(1.1, 3.1 * maxSe);
  const lo = (BETA[0] + BETA[1]) / 2 - R;
  const hi = (BETA[0] + BETA[1]) / 2 + R;
  const S = Math.min(wA, 380);
  const mA = { l: 36, r: 10, t: 12, b: 36 };
  const sxA = scaleOf(lo, hi, mA.l, S - mA.r);
  const syA = scaleOf(lo, hi, S - mA.b, mA.t);
  const ellPath = m.ell.map((p, i) => `${i ? 'L' : 'M'}${sxA(p[0])},${syA(p[1])}`).join('') + 'Z';
  const ci1: [number, number] = [m.bh[0] - m.tq * m.se[0], m.bh[0] + m.tq * m.se[0]];
  const ci2: [number, number] = [m.bh[1] - m.tq * m.se[1], m.bh[1] + m.tq * m.se[1]];
  const sig1 = m.p[0] < 0.05;
  const sig2 = m.p[1] < 0.05;
  const sigF = m.pF < 0.05;
  /* diseño */
  const SB = Math.min(wB, 260);
  const mB = { l: 30, r: 8, t: 10, b: 30 };
  const sxB = scaleOf(-3.2, 3.2, mB.l, SB - mB.r);
  const syB = scaleOf(-3.2, 3.2, SB - mB.b, mB.t);
  const ticksB: Tick[] = [-3, -2, -1, 0, 1, 2, 3].map((v) => ({ v, label: v === 0 ? '0' : v % 2 === 0 ? String(v).replace('-', '−') : undefined })).filter((t) => t.label);

  const pe = (p: number) => (p < 0.001 ? '< 0.001' : `= ${p.toFixed(3)}`);
  let msg: { tone: 'info' | 'good' | 'warn'; text: string };
  if (!sig1 && !sig2 && sigF) msg = { tone: 'warn', text: `Ni $\\beta_1$ ni $\\beta_2$ son significativos por separado ($p_1 ${pe(m.p[0])}$ y $p_2 ${pe(m.p[1])}$), pero el test $F$ conjunto sí ($F = ${f2(m.Fg, 1)}$, $p_F ${pe(m.pF)}$). La elipse excluye el origen y cada franja lo contiene: los datos saben que **la suma** $\\beta_1 + \\beta_2$ es positiva, no cómo se reparte entre los dos.` };
  else if (sig1 && sig2) msg = { tone: 'good', text: `Con predictores poco correlacionados la elipse es casi un círculo, las dos franjas excluyen el 0 y el test conjunto coincide con los individuales ($F = ${f2(m.Fg, 1)}$).` };
  else if (!sigF) msg = { tone: 'info', text: `Ni los tests individuales ni el conjunto rechazan ($p_F ${pe(m.pF)}$): con este $n$ y este ruido no hay evidencia, ni de uno ni de los dos.` };
  else msg = { tone: 'info', text: `Un coeficiente es significativo y el otro no ($p_1 ${pe(m.p[0])}$ y $p_2 ${pe(m.p[1])}$); el conjunto sí ($p_F ${pe(m.pF)}$).` };

  if (en) {
    if (!sig1 && !sig2 && sigF) msg = { tone: 'warn', text: `Neither $\\beta_1$ nor $\\beta_2$ is individually significant ($p_1 ${pe(m.p[0])}$ and $p_2 ${pe(m.p[1])}$), but the joint $F$ test is ($F = ${f2(m.Fg, 1)}$, $p_F ${pe(m.pF)}$). The ellipse excludes the origin while each strip contains it: the data indicate that **the sum** $\\beta_1 + \\beta_2$ is positive, but not how it is divided between the two.` };
    else if (sig1 && sig2) msg = { tone: 'good', text: `With weakly correlated predictors the ellipse is nearly circular, both strips exclude 0 and the joint test agrees with the individual tests ($F = ${f2(m.Fg, 1)}$).` };
    else if (!sigF) msg = { tone: 'info', text: `Neither the individual tests nor the joint test reject ($p_F ${pe(m.pF)}$): with this $n$ and noise level there is evidence for neither coefficient nor the pair.` };
    else msg = { tone: 'info', text: `One coefficient is significant and the other is not ($p_1 ${pe(m.p[0])}$ and $p_2 ${pe(m.p[1])}$); the joint test is significant ($p_F ${pe(m.pF)}$).` };
  }

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setN(DEFAULTS.n);
        setRho(DEFAULTS.rho);
        setSigma(DEFAULTS.sigma);
        setSeed(0);
      }}
      hint={en ? 'Increase the correlation $\\rho$ between predictors: the ellipse stretches diagonally (the direction $\\beta_1 - \\beta_2$ is barely identified), and the individual strips include 0. Compensate by increasing $n$.' : 'Sube la correlación $\\rho$ entre predictores: la elipse se alarga en la diagonal (la dirección $\\beta_1 - \\beta_2$ casi no se identifica) y las franjas individuales engloban el 0. Compensa con más $n$.'}
      controls={
        <>
          <Slider label={en ? 'Predictor correlation $\\rho$' : 'Correlación entre predictores $\\rho$'} value={rho} min={0} max={0.99} step={0.01} onChange={setRho} format={(v) => v.toFixed(2)} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño de la muestra $n$'} value={n} min={12} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? 'Noise $\\sigma$' : 'Ruido $\\sigma$'} value={sigma} min={0.3} max={2.5} step={0.1} onChange={setSigma} format={(v) => v.toFixed(1)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeed(0)}>{en ? 'Typical sample' : 'Muestra típica'}</Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another random sample' : 'Otra muestra aleatoria'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Variance inflation factor $\\mathrm{VIF} = 1/(1 - \\rho^2)$' : 'Factor de inflación de la varianza $\\mathrm{VIF} = 1/(1 - \\rho^2)$'} value={f2(vif, 1)} emphasis={vif > 5} />
          <Readout label={en ? '$\\hat\\beta_1$ (SE) | $t_1$ | $p_1$' : '$\\hat\\beta_1$ (EE) | $t_1$ | $p_1$'} value={`${f2(m.bh[0], 2)} (${f2(m.se[0], 2)}) | ${f2(m.tt[0], 2)} | ${pfmt(m.p[0])}`} color={C_STRIP1} />
          <Readout label={en ? '$\\hat\\beta_2$ (SE) | $t_2$ | $p_2$' : '$\\hat\\beta_2$ (EE) | $t_2$ | $p_2$'} value={`${f2(m.bh[1], 2)} (${f2(m.se[1], 2)}) | ${f2(m.tt[1], 2)} | ${pfmt(m.p[1])}`} color={C_STRIP2} />
          <Readout label={en ? `Joint $F$ test of $\\beta_1 = \\beta_2 = 0$ (df 2, ${m.df})` : `Test $F$ conjunto de $\\beta_1 = \\beta_2 = 0$ (gl 2, ${m.df})`} value={`${f2(m.Fg, 2)} | p ${m.pF < 0.001 ? '< 0.001' : '= ' + m.pF.toFixed(3)}`} emphasis={sigF} />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.5)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? '95% joint confidence ellipse for $(\\beta_1, \\beta_2)$ and experimental replications' : 'Elipse de confianza conjunta al 95 % de $(\\beta_1, \\beta_2)$ y réplicas del experimento'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={S} height={S} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(lo, hi, 5)} yTicks={linearTicks(lo, hi, 5)} xLabel="β₁" yLabel="β₂" ariaLabel={en ? 'Joint confidence ellipse for the two coefficients, individual strips and cloud of replications' : 'Elipse de confianza conjunta de los dos coeficientes, franjas individuales y nube de réplicas'}>
              <rect x={sxA(ci1[0])} y={mA.t} width={Math.max(0, sxA(ci1[1]) - sxA(ci1[0]))} height={S - mA.t - mA.b} fill={C_STRIP1} fillOpacity={0.16} />
              <rect x={mA.l} y={syA(ci2[1])} width={S - mA.l - mA.r} height={Math.max(0, syA(ci2[0]) - syA(ci2[1]))} fill={C_STRIP2} fillOpacity={0.16} />
              <line x1={sxA(0)} x2={sxA(0)} y1={mA.t} y2={S - mA.b} stroke="var(--ink-3)" strokeWidth={1} />
              <line x1={mA.l} x2={S - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--ink-3)" strokeWidth={1} />
              {m.cloud.map((p, i) => (
                <circle key={i} cx={sxA(p[0])} cy={syA(p[1])} r={1.9} fill={C_CLOUD} fillOpacity={0.45} />
              ))}
              <path d={ellPath} fill={C_ELL} fillOpacity={0.12} stroke={C_ELL} strokeWidth={2.2} />
              <circle cx={sxA(m.bh[0])} cy={syA(m.bh[1])} r={4} fill={C_ELL} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <path d={`M${sxA(BETA[0]) - 5},${syA(BETA[1])}H${sxA(BETA[0]) + 5}M${sxA(BETA[0])},${syA(BETA[1]) - 5}V${syA(BETA[1]) + 5}`} stroke="var(--ink)" strokeWidth={2} fill="none" />
              <circle cx={sxA(0)} cy={syA(0)} r={5} fill="var(--viz-surface)" stroke="var(--viz-8)" strokeWidth={2.2} />
              <SvgText x={sxA(0) + 8} y={syA(0) + 14} color="var(--viz-8)" size={10.5}>
                H₀: (0, 0)
              </SvgText>
              <SvgText x={sxA(BETA[0]) + 8} y={syA(BETA[1]) - 8} color="var(--ink)" size={10.5}>
                {en ? 'true value' : 'verdad'}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? '95% joint ellipse' : 'elipse conjunta 95 %', color: C_ELL, kind: 'area' },
                { label: en ? 'CI for $\\beta_1$' : 'IC de $\\beta_1$', color: C_STRIP1, kind: 'area' },
                { label: en ? 'CI for $\\beta_2$' : 'IC de $\\beta_2$', color: C_STRIP2, kind: 'area' },
                { label: en ? '150 replications of $(\\hat\\beta_1, \\hat\\beta_2)$' : '150 réplicas de $(\\hat\\beta_1, \\hat\\beta_2)$', color: C_CLOUD, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `The design: $x_1$ versus $x_2$ ($n = ${n}$, $\\rho = ${rho.toFixed(2)}$)` : `El diseño: $x_1$ frente a $x_2$ ($n = ${n}$, $\\rho = ${rho.toFixed(2)}$)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={SB} height={SB} m={mB} sx={sxB} sy={syB} xTicks={ticksB} yTicks={ticksB} xLabel="x₁" yLabel="x₂" ariaLabel={en ? 'Scatter plot of the two predictors' : 'Diagrama de dispersión de los dos predictores'}>
              {m.x1.map((v, i) => (
                <circle key={i} cx={sxB(Math.max(-3.1, Math.min(3.1, v)))} cy={syB(Math.max(-3.1, Math.min(3.1, m.x2[i])))} r={n > 100 ? 2 : 3} fill="var(--viz-1)" fillOpacity={0.7} />
              ))}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem', fontSize: '0.8rem', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>
            <RichText text={en ? `Standard error of each coefficient: $\\sigma\\sqrt{\\mathrm{VIF}/(n-1)} \\approx ${f2(sigma * Math.sqrt(vif / (n - 1)), 3)}$.` : `Error estándar de cada coeficiente: $\\sigma\\sqrt{\\mathrm{VIF}/(n-1)} \\approx ${f2(sigma * Math.sqrt(vif / (n - 1)), 3)}$.`} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
