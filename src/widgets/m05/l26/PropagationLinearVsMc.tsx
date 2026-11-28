import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, RichText, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, stepArea, linePath, density, mean, sdev, quantileSorted, phi, f2, pctf, COL } from './lib';

/*
  Interactivo 1 de m05-l26: propagación lineal frente a Monte Carlo.
  Pregunta: ¿cuándo basta la ley de propagación de primer orden y cuándo hay que muestrear?
  Dos magnitudes A y B normales (incertidumbres relativas uA y uB, correlación rho), f(A, B) = A·B, A/B o A·e^B.
  Ley lineal:  u² = gᵀ Σ g,  con g = ∇f en la media; intervalo ±1.96 u.
  Monte Carlo: 20 000 sorteos de (A, B) correlacionados; intervalo de cobertura por percentiles 2.5 y 97.5.
*/

type Fn = 'prod' | 'quot' | 'exp';
const N = 20000;
const NPTS = 700;
const DEFAULTS = { fn: 'quot' as Fn, uA: 0.08, uB: 0.28, rho: 0 };
const NOMINAL: Record<Fn, { a: number; b: number }> = { prod: { a: 10, b: 5 }, quot: { a: 10, b: 5 }, exp: { a: 10, b: 1 } };
const FN_NAME: Record<Fn, string> = { prod: 'A·B', quot: 'A/B', exp: 'A·e^B' };
const FN_TEX: Record<Fn, string> = { prod: 'A\\,B', quot: 'A/B', exp: 'A\\,e^{B}' };

const evalF = (fn: Fn, a: number, b: number) => (fn === 'prod' ? a * b : fn === 'quot' ? a / b : a * Math.exp(b));
const gradF = (fn: Fn, a: number, b: number): [number, number] => (fn === 'prod' ? [b, a] : fn === 'quot' ? [1 / b, -a / (b * b)] : [Math.exp(b), a * Math.exp(b)]);
/** B en función de A sobre la curva de nivel f = c. */
const levelB = (fn: Fn, a: number, c: number) => (fn === 'prod' ? c / a : fn === 'quot' ? a / c : Math.log(c / a));

const nf = (x: number, en = false) => (!Number.isFinite(x) ? (en ? 'undefined' : 'no definido') : Math.abs(x) >= 100 ? f2(x, 0) : Math.abs(x) >= 10 ? f2(x, 1) : f2(x, 2));

export default function PropagationLinearVsMc({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [fn, setFn] = useState<Fn>(DEFAULTS.fn);
  const [uA, setUA] = useState(DEFAULTS.uA);
  const [uB, setUB] = useState(DEFAULTS.uB);
  const [rho, setRho] = useState(DEFAULTS.rho);
  const [refA, wA] = useWidth<HTMLDivElement>(540, 260);

  const z = useMemo(() => {
    const r = rng(2601);
    const z1 = new Float64Array(N);
    const z2 = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      z1[i] = r.normal();
      z2[i] = r.normal();
    }
    return { z1, z2 };
  }, []);

  const { a: a0, b: b0 } = NOMINAL[fn];
  const sA = uA * a0;
  const sB = uB * Math.abs(b0);
  const rr = Math.sqrt(Math.max(0, 1 - rho * rho));

  const lin = useMemo(() => {
    const [gA, gB] = gradF(fn, a0, b0);
    const f0 = evalF(fn, a0, b0);
    const tA = gA * gA * sA * sA;
    const tB = gB * gB * sB * sB;
    const tC = 2 * rho * gA * gB * sA * sB;
    const u = Math.sqrt(Math.max(0, tA + tB + tC));
    return { gA, gB, f0, tA, tB, tC, u };
  }, [fn, a0, b0, sA, sB, rho]);

  const mc = useMemo(() => {
    const f = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = a0 + sA * z.z1[i];
      const b = b0 + sB * (rho * z.z1[i] + rr * z.z2[i]);
      f[i] = evalF(fn, a, b);
    }
    const sorted = Float64Array.from(f).sort();
    const lo95 = quantileSorted(sorted, 0.025);
    const hi95 = quantileSorted(sorted, 0.975);
    const med = quantileSorted(sorted, 0.5);
    const m = mean(f);
    const sd = sdev(f);
    const sk = (hi95 + lo95 - 2 * med) / (hi95 - lo95); /* asimetría cuantílica (robusta ante colas extremas) */
    const L = lin.f0 - 1.96 * lin.u;
    const U = lin.f0 + 1.96 * lin.u;
    let inside = 0;
    for (let i = 0; i < N; i++) if (f[i] >= L && f[i] <= U) inside++;
    /* dominio del histograma: percentiles 0.3 y 99.7 ampliados para contener el intervalo lineal */
    let lo = Math.min(quantileSorted(sorted, 0.003), L);
    let hi = Math.max(quantileSorted(sorted, 0.997), U);
    const pad = 0.04 * (hi - lo + 1e-9);
    lo -= pad;
    hi += pad;
    const dens = density(f, lo, hi, 44);
    let outside = 0;
    for (let i = 0; i < N; i++) if (f[i] < lo || f[i] > hi) outside++;
    return { lo95, hi95, med, m, sd, sk, cov: inside / N, lo, hi, dens, outside: outside / N };
  }, [fn, a0, b0, sA, sB, rho, rr, z, lin]);

  /* nube de puntos de entrada */
  const pts = useMemo(() => {
    const out: { a: number; b: number }[] = [];
    for (let i = 0; i < NPTS; i++) out.push({ a: a0 + sA * z.z1[i], b: b0 + sB * (rho * z.z1[i] + rr * z.z2[i]) });
    return out;
  }, [a0, b0, sA, sB, rho, rr, z]);

  /* geometría */
  const mP = { l: 40, r: 12, t: 14, b: 38 };
  const hP = narrow ? 270 : 320;
  const aLo = 0.2 * a0;
  const aHi = 1.8 * a0;
  const bLo = fn === 'exp' ? b0 - 2.6 : -0.5 * b0;
  const bHi = fn === 'exp' ? b0 + 2.6 : 2.0 * b0;
  const sxP = scaleOf(aLo, aHi, mP.l, wA - mP.r);
  const syP = scaleOf(bLo, bHi, hP - mP.b, mP.t);

  const mH = { l: 14, r: 12, t: 14, b: 38 };
  const hH = narrow ? 270 : 320;
  const ymax = Math.max(...mc.dens.heights) * 1.55;
  const sxH = scaleOf(mc.lo, mc.hi, mH.l, wA - mH.r);
  const syH = scaleOf(0, ymax, hH - mH.b, mH.t);
  const area = stepArea(mc.dens.centers, mc.dens.heights, mc.dens.w, sxH, syH);

  /* curvas de nivel: verdaderas y linealizadas */
  const Llo = lin.f0 - 1.96 * lin.u;
  const Lhi = lin.f0 + 1.96 * lin.u;
  const aGrid: number[] = [];
  for (let i = 0; i <= 80; i++) aGrid.push(aLo + ((aHi - aLo) * i) / 80);
  const trueCurve = (c: number) => {
    if ((fn === 'exp' && !(c > 0)) || (fn === 'quot' && Math.abs(c) < 1e-9)) return '';
    return linePath(aGrid, aGrid.map((a) => levelB(fn, a, c)), sxP, syP);
  };
  const linCurve = (c: number) => {
    if (Math.abs(lin.gB) < 1e-12) return '';
    return linePath(aGrid, aGrid.map((a) => b0 + (c - lin.f0 - lin.gA * (a - a0)) / lin.gB), sxP, syP);
  };

  /* elipse de 95 % de (A, B) */
  const ell = useMemo(() => {
    const k = Math.sqrt(5.991465);
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= 90; i++) {
      const t = (2 * Math.PI * i) / 90;
      const c = Math.cos(t);
      const s = Math.sin(t);
      xs.push(a0 + k * sA * c);
      ys.push(b0 + k * sB * (rho * c + rr * s));
    }
    return { xs, ys };
  }, [a0, b0, sA, sB, rho, rr]);

  const biasRel = (mc.m - lin.f0) / Math.abs(lin.f0);
  const bad = Math.abs(mc.cov - 0.95) > 0.012 || Math.abs(mc.sk) > 0.15 || Math.abs(biasRel) > 0.03;
  const fmtInt = (a: number, b: number) => `[${nf(a, en)}, ${nf(b, en)}]`;
  /* aportes a u² = tA + tB + tC (el de la covarianza puede ser negativo); suman el 100 % */
  const tot = lin.tA + lin.tB + lin.tC || 1;

  const verdictEn = bad
    ? `**Linearization fails.** The linear interval ${fmtInt(Llo, Lhi)} contains ${pctf(mc.cov, 1)} of draws, not 95%; the Monte Carlo interval is ${fmtInt(mc.lo95, mc.hi95)} (quantile skew ${f2(mc.sk, 2)}, simulated mean differs ${pctf(biasRel, 1)} from nominal).`
    : `**Linearization suffices.** The linear interval ${fmtInt(Llo, Lhi)} contains ${pctf(mc.cov, 1)} of draws and Monte Carlo gives ${fmtInt(mc.lo95, mc.hi95)}: nearly identical, with quantile skew ${f2(mc.sk, 2)}.`;
  const verdict = bad
    ? {
        tone: 'warn' as const,
        text: `**La linealización falla.** El intervalo lineal ${fmtInt(Llo, Lhi)} contiene el ${pctf(mc.cov, 1)} de los sorteos, no el 95 %; el intervalo Monte Carlo es ${fmtInt(mc.lo95, mc.hi95)} (asimetría de los percentiles ${f2(mc.sk, 2)}, la media simulada se desvía ${pctf(biasRel, 1)} del valor nominal).`,
      }
    : {
        tone: 'good' as const,
        text: `**La linealización basta.** El intervalo lineal ${fmtInt(Llo, Lhi)} contiene el ${pctf(mc.cov, 1)} de los sorteos y el de Monte Carlo es ${fmtInt(mc.lo95, mc.hi95)}: casi idénticos, con asimetría de los percentiles ${f2(mc.sk, 2)}.`,
      };

  const barY = syH(ymax * 0.9);
  const barY2 = syH(ymax * 0.76);
  const gauss = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= 120; i++) {
      const x = mc.lo + ((mc.hi - mc.lo) * i) / 120;
      xs.push(x);
      ys.push(lin.u > 0 ? phi((x - lin.f0) / lin.u) / lin.u : 0);
    }
    return { xs, ys };
  }, [mc.lo, mc.hi, lin.f0, lin.u]);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setFn(DEFAULTS.fn);
        setUA(DEFAULTS.uA);
        setUB(DEFAULTS.uB);
        setRho(DEFAULTS.rho);
      }}
      hint={en ? "For the quotient, increase relative uncertainty of $B$: true contours separate from linear-model lines and the histogram becomes asymmetric. For the product, change correlation $\\rho$ and see the cross term add or subtract." : "Con el cociente, sube la incertidumbre relativa de $B$: las curvas de nivel verdaderas se separan de las rectas del modelo lineal y el histograma se vuelve asimétrico. Con el producto, mueve la correlación $\\rho$ y mira cómo el término cruzado suma o resta."}
      controls={
        <>
          <Segmented<Fn>
            label={en ? "Function of the two quantities" : "Función de las dos magnitudes"}
            value={fn}
            onChange={setFn}
            options={[
              { value: 'prod', label: en ? 'Product $AB$' : 'Producto $AB$' },
              { value: 'quot', label: en ? 'Quotient $A/B$' : 'Cociente $A/B$' },
              { value: 'exp', label: en ? 'Exponential $Ae^{B}$' : 'Exponencial $Ae^{B}$' },
            ]}
          />
          <Slider label={en ? `Relative uncertainty of $A$ (nominal ${a0})` : `Incertidumbre relativa de $A$ (nominal ${a0})`} value={uA} min={0.01} max={0.3} step={0.01} onChange={setUA} format={(v) => pctf(v, 0)} color={COL.a} />
          <Slider label={en ? (fn === 'exp' ? `Uncertainty of $B$ (nominal ${b0}, relative = absolute)` : `Relative uncertainty of $B$ (nominal ${b0})`) : (fn === 'exp' ? `Incertidumbre de $B$ (nominal ${b0}, relativa = absoluta)` : `Incertidumbre relativa de $B$ (nominal ${b0})`)} value={uB} min={0.01} max={0.6} step={0.01} onChange={setUB} format={(v) => pctf(v, 0)} color={COL.b} />
          <Slider label={en ? "Correlation $\\rho$ between $A$ and $B$" : "Correlación $\\rho$ entre $A$ y $B$"} value={rho} min={-0.95} max={0.95} step={0.05} onChange={setRho} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Nominal value $f=${FN_TEX[fn]}$` : `Valor nominal $f=${FN_TEX[fn]}$`} value={nf(lin.f0, en)} />
          <Readout label={en ? "Standard uncertainty: linear law | Monte Carlo" : "Incertidumbre típica: ley lineal | Monte Carlo"} value={`${nf(lin.u, en)} | ${nf(mc.sd, en)}`} />
          <Readout label={en ? "Contributions to $u^2$: $A$ | $B$ | covariance" : "Aportes a $u^2$: $A$ | $B$ | covarianza"} value={`${pctf(lin.tA / tot, 0)} | ${pctf(lin.tB / tot, 0)} | ${pctf(lin.tC / tot, 0)}`} />
          <Readout label={en ? "95% interval: linear" : "Intervalo al 95 %: lineal"} value={fmtInt(Llo, Lhi)} color={COL.lin} />
          <Readout label={en ? "95% interval: Monte Carlo (percentiles)" : "Intervalo al 95 %: Monte Carlo (percentiles)"} value={fmtInt(mc.lo95, mc.hi95)} color={COL.mc} emphasis={bad} />
          <Readout label={en ? "Actual coverage of the linear interval" : "Cobertura real del intervalo lineal"} value={pctf(mc.cov, 1)} emphasis={bad} />
          <Callout tone={verdict.tone}>
            <RichText text={en ? verdictEn : verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Inputs $(A, B)$ and contours of $f=${FN_TEX[fn]}$` : `Entradas $(A, B)$ y curvas de nivel de $f=${FN_TEX[fn]}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mP} sx={sxP} sy={syP} xTicks={linearTicks(aLo, aHi, 5)} yTicks={linearTicks(bLo, bHi, 5)} xLabel="A" yLabel="B" ariaLabel={en ? `A and B input cloud and contours of ${FN_NAME[fn]}` : `Nube de entradas A y B y curvas de nivel de ${FN_NAME[fn]}`}>
              {fn === 'quot' && <line x1={mP.l} x2={wA - mP.r} y1={syP(0)} y2={syP(0)} stroke="var(--viz-8)" strokeWidth={1.2} strokeDasharray="2 4" />}
              {pts.map((q, i) => (
                <circle key={i} cx={sxP(q.a)} cy={syP(q.b)} r={narrow ? 1.7 : 2.1} fill={COL.a} fillOpacity={0.35} />
              ))}
              <path d={linePath(ell.xs, ell.ys, sxP, syP)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} />
              {[Llo, Lhi].map((c, i) => (
                <g key={i}>
                  <path d={trueCurve(c)} fill="none" stroke={COL.mc} strokeWidth={2} />
                  <path d={linCurve(c)} fill="none" stroke={COL.lin} strokeWidth={1.6} strokeDasharray="6 4" />
                </g>
              ))}
              <path d={trueCurve(lin.f0)} fill="none" stroke={COL.mc} strokeWidth={2} />
              <path d={linCurve(lin.f0)} fill="none" stroke={COL.lin} strokeWidth={1.6} strokeDasharray="6 4" />
              <circle cx={sxP(a0)} cy={syP(b0)} r={4} fill="var(--ink)" />
              {fn === 'quot' && (
                <SvgText x={mP.l + 6} y={syP(0) - 5} size={10.5} color="var(--viz-8)">
                  B = 0
                </SvgText>
              )}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Distribution of $f$ in ${N.toLocaleString('en-US')} draws` : `Distribución de $f$ en ${N.toLocaleString('es-ES')} sorteos`} />
          </div>
          <Frame width={wA} height={hH} m={mH} sx={sxH} sy={syH} xTicks={linearTicks(mc.lo, mc.hi, narrow ? 4 : 6)} yTicks={[]} xLabel={`f = ${FN_NAME[fn]}`} ariaLabel={en ? "Histogram of the propagated function with linear and Monte Carlo intervals" : "Histograma de la función propagada con el intervalo lineal y el de Monte Carlo"}>
            <path d={area.fill} fill={COL.mc} fillOpacity={0.28} stroke="none" />
            <path d={area.line} fill="none" stroke={COL.mc} strokeWidth={1.8} />
            <path d={linePath(gauss.xs, gauss.ys, sxH, syH)} fill="none" stroke={COL.lin} strokeWidth={2} strokeDasharray="6 4" />
            <line x1={sxH(lin.f0)} x2={sxH(lin.f0)} y1={mH.t} y2={hH - mH.b} stroke="var(--ink)" strokeWidth={1.3} strokeDasharray="2 3" />
            {/* intervalos */}
            <line x1={sxH(Llo)} x2={sxH(Lhi)} y1={barY} y2={barY} stroke={COL.lin} strokeWidth={3} />
            <line x1={sxH(Llo)} x2={sxH(Llo)} y1={barY - 5} y2={barY + 5} stroke={COL.lin} strokeWidth={2} />
            <line x1={sxH(Lhi)} x2={sxH(Lhi)} y1={barY - 5} y2={barY + 5} stroke={COL.lin} strokeWidth={2} />
            <line x1={sxH(mc.lo95)} x2={sxH(mc.hi95)} y1={barY2} y2={barY2} stroke={COL.mc} strokeWidth={3} />
            <line x1={sxH(mc.lo95)} x2={sxH(mc.lo95)} y1={barY2 - 5} y2={barY2 + 5} stroke={COL.mc} strokeWidth={2} />
            <line x1={sxH(mc.hi95)} x2={sxH(mc.hi95)} y1={barY2 - 5} y2={barY2 + 5} stroke={COL.mc} strokeWidth={2} />
          </Frame>
          {mc.outside > 0.0005 && (
            <div style={{ ...panelTitle, fontWeight: 400, marginTop: '0.1rem' }}>
              <RichText text={en ? `The axis clips the tails: ${pctf(mc.outside, 1)} of draws fall outside.` : `El eje recorta las colas: el ${pctf(mc.outside, 1)} de los sorteos cae fuera.`} />
            </div>
          )}
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'input draws and their 95% ellipse' : 'sorteos de las entradas y su elipse al 95 %', color: COL.a, kind: 'dot' },
            { label: en ? 'true contour of $f$' : 'curva de nivel verdadera de $f$', color: COL.mc, kind: 'line' },
            { label: en ? 'linear model: contour lines and predicted normal' : 'modelo lineal: rectas de nivel y normal predicha', color: COL.lin, kind: 'dash' },
            { label: en ? 'linear 95% interval' : 'intervalo al 95 % lineal', color: COL.lin, kind: 'line' },
            { label: en ? 'Monte Carlo 95% interval' : 'intervalo al 95 % Monte Carlo', color: COL.mc, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
