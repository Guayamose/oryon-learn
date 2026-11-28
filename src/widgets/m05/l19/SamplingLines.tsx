import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout, useAnimationFrame, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, bandPath, phi, f2, type Tick } from './lib';

/*
  Interactivo 1 de m05-l19: muchas rectas posibles.
  Pregunta: ¿cuánto cambia la recta ajustada de una muestra a otra, y dónde se nota más?
  Diseño fijo (x equiespaciados alrededor de x̄ = 4) y ruido gaussiano N(0, σ²). Cada «recta» es el ajuste por mínimos
  cuadrados de una muestra nueva del mismo modelo. Se dibujan hasta 200 rectas, la banda empírica (percentiles 5 y 95 de ŷ(x))
  frente a la teórica β₀ + β₁x ± 1.645 σ √h(x), y el histograma de las pendientes frente a su normal exacta N(β₁, σ²/Sxx).
  Con ello se ve la varianza σ²(XᵀX)⁻¹: la banda es mínima en x̄, se ensancha al alejarse, baja con n y con la dispersión de x.
*/

const B0 = 1;
const B1 = 0.8;
const XC = 4;
const NL = 200;
const NMAX = 150;
const X_LO = -1;
const X_HI = 9;
const Y_LO = -8;
const Y_HI = 16;
const C_LINE = 'var(--viz-2)';
const C_DATA = 'var(--viz-1)';
const C_HIST = 'var(--viz-1)';
const GRID = Array.from({ length: 41 }, (_, i) => X_LO + ((X_HI - X_LO) * i) / 40);

const DEFAULTS = { n: 25, sigma: 1.5, w: 3, x0: 8 };

export default function SamplingLines({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [n, setN] = useState(DEFAULTS.n);
  const [sigma, setSigma] = useState(DEFAULTS.sigma);
  const [w, setW] = useState(DEFAULTS.w);
  const [x0, setX0] = useState(DEFAULTS.x0);
  const [round, setRound] = useState(0);
  const [shown, setShown] = useState(80);
  const [running, setRunning] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(520, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  useAnimationFrame(() => {
    setShown((s) => {
      if (s >= NL) {
        setRunning(false);
        return NL;
      }
      return Math.min(NL, s + 3);
    });
  }, running);

  const z = useMemo(() => {
    const g = rng(1900 + round * 31);
    const a = new Float64Array(NL * NMAX);
    for (let i = 0; i < a.length; i++) a[i] = g.normal();
    return a;
  }, [round]);

  const d = useMemo(() => {
    const xs = Array.from({ length: n }, (_, i) => XC + w * (2 * ((i + 0.5) / n) - 1));
    const sxx = xs.reduce((s, x) => s + (x - XC) ** 2, 0);
    const a0 = new Float64Array(NL);
    const a1 = new Float64Array(NL);
    for (let k = 0; k < NL; k++) {
      let sxe = 0;
      let se = 0;
      for (let i = 0; i < n; i++) {
        const e = sigma * z[k * NMAX + i];
        sxe += (xs[i] - XC) * e;
        se += e;
      }
      const b1 = B1 + sxe / sxx;
      a1[k] = b1;
      a0[k] = B0 + B1 * XC + se / n - b1 * XC;
    }
    const obsY = xs.map((x, i) => B0 + B1 * x + sigma * z[i]);
    const se1 = sigma / Math.sqrt(sxx);
    const se0 = sigma * Math.sqrt(1 / n + (XC * XC) / sxx);
    return { xs, sxx, a0, a1, obsY, se1, se0 };
  }, [n, sigma, w, z]);

  const seAt = (x: number) => sigma * Math.sqrt(1 / n + ((x - XC) ** 2) / d.sxx);
  const k = shown;
  const sd = (arr: ArrayLike<number>, m: number) => {
    let s = 0;
    for (let i = 0; i < m; i++) s += arr[i];
    const mu = s / m;
    let v = 0;
    for (let i = 0; i < m; i++) v += (arr[i] - mu) ** 2;
    return Math.sqrt(v / (m - 1));
  };
  const empirical = useMemo(() => {
    const lo: number[] = [];
    const hi: number[] = [];
    const buf = new Float64Array(k);
    for (const gx of GRID) {
      for (let i = 0; i < k; i++) buf[i] = d.a0[i] + d.a1[i] * gx;
      const s = Array.from(buf).sort((a, b) => a - b);
      lo.push(s[Math.floor(0.05 * (k - 1))]);
      hi.push(s[Math.ceil(0.95 * (k - 1))]);
    }
    const at0 = new Float64Array(k);
    for (let i = 0; i < k; i++) at0[i] = d.a0[i] + d.a1[i] * x0;
    return { lo, hi, sdSlope: sd(d.a1, k), sdInt: sd(d.a0, k), sdAt: sd(at0, k) };
  }, [d, k, x0]);

  const mA = { l: 34, r: 10, t: 12, b: 36 };
  const hA = narrow ? 270 : 330;
  const sxA = scaleOf(X_LO, X_HI, mA.l, wA - mA.r);
  const syA = scaleOf(Y_LO, Y_HI, hA - mA.b, mA.t);
  const trueY = GRID.map((x) => B0 + B1 * x);
  const thLo = GRID.map((x) => B0 + B1 * x - 1.645 * seAt(x));
  const thHi = GRID.map((x) => B0 + B1 * x + 1.645 * seAt(x));
  const gEnds = [X_LO, X_HI];

  /* histograma de pendientes */
  const NB = 22;
  const lo1 = B1 - 4 * d.se1;
  const hi1 = B1 + 4 * d.se1;
  const counts = new Array(NB).fill(0);
  for (let i = 0; i < k; i++) {
    const b = Math.floor(((d.a1[i] - lo1) / (hi1 - lo1)) * NB);
    if (b >= 0 && b < NB) counts[b]++;
  }
  const bw = (hi1 - lo1) / NB;
  const dens = counts.map((c) => c / (k * bw));
  const ymaxB = Math.max(phi(0) / d.se1, ...dens) * 1.12;
  const mB = { l: 12, r: 12, t: 12, b: 36 };
  const hB = narrow ? 210 : 330;
  const sxB = scaleOf(lo1, hi1, mB.l, wB - mB.r);
  const syB = scaleOf(0, ymaxB, hB - mB.b, mB.t);
  const gx2 = Array.from({ length: 61 }, (_, i) => lo1 + ((hi1 - lo1) * i) / 60);
  const curve = gx2.map((x) => phi((x - B1) / d.se1) / d.se1);
  const xTicksB: Tick[] = [-3, -2, -1, 0, 1, 2, 3].map((j) => ({ v: B1 + j * d.se1, label: f2(B1 + j * d.se1, d.se1 < 0.05 ? 3 : 2) })).filter((_, i) => (narrow ? i % 2 === 1 : true));

  const reset = () => {
    setN(DEFAULTS.n);
    setSigma(DEFAULTS.sigma);
    setW(DEFAULTS.w);
    setX0(DEFAULTS.x0);
    setRound(0);
    setShown(80);
    setRunning(false);
  };

  const ratio = empirical.sdAt / seAt(x0);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Increase $n$ or the spread of $x$ and the line cloud narrows; increase $\\sigma$ and it widens. Move $x_0$: the spread of $\\hat y(x_0)$ is smallest at $\\bar x$ and grows farther away, including outside the data range.' : 'Sube $n$ o la dispersión de $x$ y la nube de rectas se cierra; sube $\\sigma$ y se abre. Mueve $x_0$: la dispersión de $\\hat y(x_0)$ es mínima en $\\bar x$ y crece al alejarte, también fuera del rango de los datos.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño de la muestra $n$'} value={n} min={6} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? 'Noise $\\sigma$' : 'Ruido $\\sigma$'} value={sigma} min={0.3} max={3} step={0.1} onChange={setSigma} format={(v) => v.toFixed(1)} />
          <Slider label={en ? 'Spread of $x$ (half range)' : 'Dispersión de $x$ (semiancho del rango)'} value={w} min={1} max={4} step={0.1} onChange={setW} format={(v) => v.toFixed(1)} />
          <Slider label={en ? 'Reading point $x_0$' : 'Punto de lectura $x_0$'} value={x0} min={X_LO} max={X_HI} step={0.1} onChange={setX0} format={(v) => f2(v, 1)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => (shown >= NL ? (setShown(1), setRunning(true)) : setRunning((r) => !r))}>
              {running ? (en ? 'Pause' : 'Pausa') : shown >= NL ? (en ? 'Replay animation' : 'Repetir animación') : (en ? 'Add lines' : 'Añadir rectas')}
            </Button>
            <Button onClick={() => (setRound((r) => r + 1), setShown(80))}>{en ? 'Another 200 samples' : 'Otras 200 muestras'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Lines drawn' : 'Rectas dibujadas'} value={String(k)} />
          <Readout label={en ? 'SE of $\\hat\\beta_1$: theoretical $\\sigma/\\sqrt{S_{xx}}$ | empirical' : 'EE de $\\hat\\beta_1$: teórico $\\sigma/\\sqrt{S_{xx}}$ | empírico'} value={`${f2(d.se1, 3)} | ${f2(empirical.sdSlope, 3)}`} color={C_HIST} />
          <Readout label={en ? 'SE of $\\hat\\beta_0$: theoretical | empirical' : 'EE de $\\hat\\beta_0$: teórico | empírico'} value={`${f2(d.se0, 3)} | ${f2(empirical.sdInt, 3)}`} />
          <Readout label={en ? `SE of $\\hat y(x_0)$ at $x_0 = ${f2(x0, 1)}$: theoretical | empirical` : `EE de $\\hat y(x_0)$ en $x_0 = ${f2(x0, 1)}$: teórico | empírico`} value={`${f2(seAt(x0), 3)} | ${f2(empirical.sdAt, 3)}`} color={C_LINE} />
          <Callout tone="info">
            <RichText text={en ? `Standard error of the line at $x_0$ is **${f2(seAt(x0) / seAt(XC), 2)} times** that at $\\bar x = ${XC}$ (at $x_0 = \\bar x$ it is $\\sigma/\\sqrt n = ${f2(sigma / Math.sqrt(n), 3)}$). Lines cross around $\\bar x$ and pivot like a door.${Math.abs(ratio - 1) > 0.25 && k < 30 ? ' With few lines, the empirical reading is noisy.' : ''}` : `El error estándar de la recta en $x_0$ es **${f2(seAt(x0) / seAt(XC), 2)} veces** el que tiene en $\\bar x = ${XC}$ (con $x_0 = \\bar x$ vale $\\sigma/\\sqrt n = ${f2(sigma / Math.sqrt(n), 3)}$). Las rectas se cruzan en torno a $\\bar x$ y giran como una puerta.${Math.abs(ratio - 1) > 0.25 && k < 30 ? ' Con pocas rectas la lectura empírica es ruidosa.' : ''}`} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.7)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Lines fitted to ${k} samples from the same model (truth: $y = ${B0} + ${B1}\\,x$)` : `Rectas ajustadas a ${k} muestras del mismo modelo (verdad: $y = ${B0} + ${B1}\\,x$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(X_LO, X_HI, narrow ? 5 : 8)} yTicks={linearTicks(Y_LO, Y_HI, 6)} xLabel="x" ariaLabel={en ? 'Least-squares lines fitted to many samples and their band' : 'Rectas de mínimos cuadrados ajustadas a muchas muestras y banda que forman'}>
              <path d={bandPath(GRID, empirical.lo, empirical.hi, sxA, syA)} fill={C_LINE} fillOpacity={0.13} stroke="none" />
              {Array.from({ length: k }, (_, i) => (
                <line key={i} x1={sxA(gEnds[0])} x2={sxA(gEnds[1])} y1={syA(d.a0[i] + d.a1[i] * gEnds[0])} y2={syA(d.a0[i] + d.a1[i] * gEnds[1])} stroke={C_LINE} strokeOpacity={0.12} strokeWidth={1} />
              ))}
              <path d={linePath(GRID, thLo, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              <path d={linePath(GRID, thHi, sxA, syA)} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              <path d={linePath(GRID, trueY, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              {d.xs.map((x, i) => (
                <circle key={i} cx={sxA(x)} cy={syA(d.obsY[i])} r={narrow ? 2.4 : 3} fill={C_DATA} fillOpacity={0.85} />
              ))}
              <line x1={sxA(gEnds[0])} x2={sxA(gEnds[1])} y1={syA(d.a0[0] + d.a1[0] * gEnds[0])} y2={syA(d.a0[0] + d.a1[0] * gEnds[1])} stroke={C_LINE} strokeWidth={2.2} />
              <line x1={sxA(XC)} x2={sxA(XC)} y1={syA(Y_LO)} y2={syA(Y_LO) - 8} stroke="var(--ink)" strokeWidth={2} />
              <line x1={sxA(x0)} x2={sxA(x0)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
              {Array.from({ length: k }, (_, i) => (
                <circle key={`p${i}`} cx={sxA(x0)} cy={syA(d.a0[i] + d.a1[i] * x0)} r={1.8} fill={C_LINE} fillOpacity={0.5} />
              ))}
              <SvgText x={sxA(XC)} y={hA - mA.b - 12} anchor="middle" color="var(--ink)" size={10.5}>
                x̄
              </SvgText>
              <SvgText x={sxA(x0) + (x0 > 6 ? -4 : 4)} y={mA.t + 11} anchor={x0 > 6 ? 'end' : 'start'} color="var(--ink-2)" size={10.5}>
                x₀
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'one sample' : 'una muestra', color: C_DATA, kind: 'dot' },
                { label: en ? 'its line (thick) and lines of other samples' : 'su recta (gruesa) y las de otras muestras', color: C_LINE, kind: 'line' },
                { label: en ? 'empirical 5–95 % band' : 'banda empírica 5 a 95 %', color: C_LINE, kind: 'area' },
                { label: en ? 'true line' : 'recta verdadera', color: 'var(--ink-2)', kind: 'line' },
                { label: '$\\beta_0 + \\beta_1 x \\pm 1.645\\,\\sigma\\sqrt{h(x)}$', color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Slopes $\\hat\\beta_1$ of these lines versus $\\Normal(\\beta_1, \\sigma^2/S_{xx})$' : 'Pendientes $\\hat\\beta_1$ de esas rectas frente a $\\Normal(\\beta_1, \\sigma^2/S_{xx})$'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={[]} xLabel={en ? 'fitted slope' : 'pendiente ajustada'} ariaLabel={en ? 'Histogram of fitted slopes versus exact normal distribution' : 'Histograma de las pendientes ajustadas frente a su distribución normal exacta'}>
              {counts.map((c, i) => (
                <rect key={i} x={sxB(lo1 + i * bw) + 0.5} y={syB(dens[i])} width={Math.max(0, sxB(lo1 + (i + 1) * bw) - sxB(lo1 + i * bw) - 1)} height={Math.max(0, syB(0) - syB(dens[i]))} fill={C_HIST} fillOpacity={0.55} />
              ))}
              <path d={linePath(gx2, curve, sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={2} />
              <line x1={sxB(B1)} x2={sxB(B1)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 3" />
              <SvgText x={sxB(B1) + 4} y={mB.t + 10} color="var(--ink-2)" size={10.5}>
                β₁
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: en ? 'histogram of $\\hat\\beta_1$' : 'histograma de $\\hat\\beta_1$', color: C_HIST, kind: 'area' }, { label: en ? 'exact normal' : 'normal exacta', color: 'var(--ink)', kind: 'line' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
