import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, logTicks, rng, f2, linePath, Phi, phi, gammaCdfInt, type Tick } from './lib';

/*
  Interactivo extra de m05-l17: la lupa de Edgeworth.
  Población exponencial (asimetría γ = 2). Se dibuja la desviación respecto a la normal, F_n(x) − Φ(x), de
  S = √n(X̄ − μ)/σ (exacta: X̄ es una gamma) o de T = √n(X̄ − μ)/s (Monte Carlo con 40 000 muestras), junto con el
  primer término de Edgeworth: −γ(x² − 1)φ(x)/(6√n) para S y +γ(2x² + 1)φ(x)/(6√n) para T. Opcionalmente, la misma
  desviación estimada por bootstrap a partir de una sola muestra: reproduce el término de orden n^{-1/2} sin
  conocer γ. A la derecha, el error máximo frente a n en escala log-log: pendiente −1/2 (normal) y −1 (Edgeworth).
*/

const NS = [5, 10, 20, 40, 80, 160];
const GAM = 2;
const XS = Array.from({ length: 121 }, (_, i) => -3 + i * 0.05);
const RMC = 40000;
const BB = 4000;
const C_TRUE = 'var(--ink)';
const C_EDG = 'var(--viz-2)';
const C_BOOT = 'var(--viz-1)';
const C_NORM = 'var(--viz-8)';

type Mode = 'S' | 'T';

const edg = (mode: Mode, n: number, x: number) => (mode === 'S' ? (-GAM / (6 * Math.sqrt(n))) * (x * x - 1) * phi(x) : (GAM / (6 * Math.sqrt(n))) * (2 * x * x + 1) * phi(x));

function ecdfOnGrid(sorted: Float64Array): number[] {
  const out: number[] = [];
  let j = 0;
  for (const x of XS) {
    while (j < sorted.length && sorted[j] <= x) j++;
    out.push(j / sorted.length);
  }
  return out;
}

export default function EdgeworthLens({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('S');
  const [nIdx, setNIdx] = useState(1);
  const [showBoot, setShowBoot] = useState(true);
  const [seed, setSeed] = useState(8);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);
  const n = NS[nIdx];

  // distribución exacta de S y Monte Carlo de T para todos los n
  const all = useMemo(() => {
    const g = rng(20251);
    const out: Record<number, { S: number[]; T: number[] }> = {};
    for (const m of NS) {
      const S = XS.map((x) => gammaCdfInt(m, m + x * Math.sqrt(m)));
      const t = new Float64Array(RMC);
      for (let r = 0; r < RMC; r++) {
        let s = 0;
        let s2 = 0;
        for (let i = 0; i < m; i++) {
          const v = -Math.log(1 - g.uniform());
          s += v;
          s2 += v * v;
        }
        const mu = s / m;
        const sd = Math.sqrt(Math.max(1e-300, (s2 - m * mu * mu) / (m - 1)));
        t[r] = (Math.sqrt(m) * (mu - 1)) / sd;
      }
      t.sort();
      out[m] = { S, T: ecdfOnGrid(t) };
    }
    return out;
  }, []);

  // bootstrap a partir de una sola muestra
  const boot = useMemo(() => {
    const g = rng(seed * 7919 + n * 13);
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = -Math.log(1 - g.uniform());
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      s += x[i];
      s2 += x[i] * x[i];
    }
    const mu = s / n;
    const sdPlug = Math.sqrt(Math.max(1e-300, s2 / n - mu * mu));
    const r = new Float64Array(BB);
    for (let b = 0; b < BB; b++) {
      let a = 0;
      let a2 = 0;
      for (let i = 0; i < n; i++) {
        const v = x[Math.floor(g.uniform() * n)];
        a += v;
        a2 += v * v;
      }
      const mb = a / n;
      if (mode === 'S') r[b] = (Math.sqrt(n) * (mb - mu)) / sdPlug;
      else {
        const sb = Math.sqrt(Math.max(0, (a2 - n * mb * mb) / (n - 1)));
        r[b] = sb > 0 ? (Math.sqrt(n) * (mb - mu)) / sb : mb > mu ? Infinity : mb < mu ? -Infinity : 0;
      }
    }
    r.sort();
    let m3 = 0;
    for (let i = 0; i < n; i++) m3 += (x[i] - mu) ** 3;
    return { F: ecdfOnGrid(r), gHat: m3 / n / sdPlug ** 3 };
  }, [seed, n, mode]);

  const F = all[n][mode];
  const devTrue = F.map((v, i) => v - Phi(XS[i]));
  const devEdg = XS.map((x) => edg(mode, n, x));
  const devBoot = boot.F.map((v, i) => v - Phi(XS[i]));
  let eNorm = 0;
  let eEdg = 0;
  for (let i = 0; i < XS.length; i++) {
    eNorm = Math.max(eNorm, Math.abs(devTrue[i]));
    eEdg = Math.max(eEdg, Math.abs(devTrue[i] - devEdg[i]));
  }

  // errores máximos para todos los n (panel derecho)
  const errs = NS.map((m) => {
    const Fm = all[m][mode];
    let a = 0;
    let b = 0;
    for (let i = 0; i < XS.length; i++) {
      const dv = Fm[i] - Phi(XS[i]);
      a = Math.max(a, Math.abs(dv));
      b = Math.max(b, Math.abs(dv - edg(mode, m, XS[i])));
    }
    return [a, b];
  });

  /* panel A */
  const hA = narrow ? 250 : 280;
  const mA = { l: 46, r: 12, t: 12, b: 38 };
  const Y = mode === 'S' ? 0.08 : 0.17;
  const sxA = scaleOf(-3, 3, mA.l, wA - mA.r);
  const syA = scaleOf(-Y, Y, hA - mA.b, mA.t);
  const yTicksA: Tick[] = linearTicks(-Y, Y, 4);

  /* panel B: log-log */
  const hB = hA;
  const mB = { l: 46, r: 12, t: 12, b: 38 };
  const lg = Math.log10;
  const sxBl = scaleOf(lg(4), lg(200), mB.l, wB - mB.r);
  const syBl = scaleOf(lg(2e-4), lg(0.3), hB - mB.b, mB.t);
  const sxB = (v: number) => sxBl(lg(v));
  const syB = (v: number) => syBl(lg(Math.max(2e-4, v)));
  const xTicksB = logTicks(4, 200);
  const yTicksB = logTicks(2e-4, 0.3, (v) => (v >= 0.01 ? String(v) : v.toExponential(0).replace('-', '−')));
  const ref = (e0: number, slope: number) => [4, 200].map((v) => e0 * Math.pow(v / 5, slope));
  const ptsN = NS.map((m, i) => `${i ? 'L' : 'M'}${sxB(m)},${syB(errs[i][0])}`).join('');
  const ptsE = NS.map((m, i) => `${i ? 'L' : 'M'}${sxB(m)},${syB(errs[i][1])}`).join('');
  const r1 = ref(errs[0][0], -0.5);
  const r2 = ref(errs[0][1], -1);

  const what = mode === 'S' ? '$S = \\sqrt{n}(\\bar X - \\mu)/\\sigma$, exacta' : '$T = \\sqrt{n}(\\bar X - \\mu)/s$, por Monte Carlo';
  const message =
    mode === 'S'
      ? `Al cuadruplicar $n$, el error de la normal se divide por 2 y el de Edgeworth por 4: $\\sqrt{n}\\cdot$error ≈ ${f2(Math.sqrt(n) * eNorm, 3)} y $n\\cdot$error ≈ ${f2(n * eEdg, 3)} apenas cambian con $n$. La curva bootstrap usa solo una muestra y no conoce $\\gamma$.`
      : `Estudentizar invierte la asimetría: la desviación de $T$ tiene el signo contrario a la de $S$ y es mayor. Con $n = ${n}$, $\\Pr(T \\le -1.645)$ vale ${f2(F[XS.findIndex((x) => x > -1.6451) - 1] ?? 0, 3)} aproximadamente, no 0.05 (el error de Monte Carlo es de unas 0.002).`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setMode('S');
        setNIdx(1);
        setShowBoot(true);
        setSeed(8);
      }}
      hint={en ? "Increase $n$ and watch the curves shrink and each line on the right fall. Switch to $T$: the shape reverses. Request other samples: the bootstrap curve follows the true one." : "Sube $n$ y mira cómo se encogen las curvas y cómo baja cada recta a la derecha. Cambia a $T$: la forma se invierte. Pide otras muestras: la curva bootstrap sigue a la verdadera."}
      controls={
        <>
          <Segmented
            label={en ? "Quantity" : "Cantidad"}
            value={mode}
            options={[
              { value: 'S', label: (en ? "S (known σ)" : 'S (σ conocida)') },
              { value: 'T', label: (en ? "T (studentized)" : 'T (estudentizada)') },
            ]}
            onChange={(v) => setMode(v)}
          />
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Toggle label={en ? "Bootstrap from one sample" : "Bootstrap de una muestra"} checked={showBoot} onChange={setShowBoot} color={C_BOOT} />
          <Button onClick={() => setSeed((v) => v + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Maximum error: normal | Edgeworth" : "Error máximo de la normal | de Edgeworth"} value={`${f2(eNorm, 4)} | ${f2(eEdg, 4)}`} />
          <Readout label={en ? "$\\sqrt{n}\\cdot$normal error | $n\\cdot$Edgeworth error" : "$\\sqrt{n}\\cdot$error normal | $n\\cdot$error Edgeworth"} value={`${f2(Math.sqrt(n) * eNorm, 3)} | ${f2(n * eEdg, 3)}`} />
          <Readout label={en ? "Sample skewness $\\hat\\gamma$ (true: 2)" : "Asimetría de la muestra $\\hat\\gamma$ (verdadera: 2)"} value={f2(boot.gHat, 2)} color={C_BOOT} />
          <Callout tone="info">
            <RichText text={en ? (mode === 'S' ? `When $n$ is quadrupled, the normal approximation error halves and the Edgeworth error falls fourfold: $\\sqrt{n}\\cdot$error ≈ ${f2(Math.sqrt(n) * eNorm, 3)} and $n\\cdot$error ≈ ${f2(n * eEdg, 3)} barely change with $n$. The bootstrap curve uses only one sample and does not know $\\gamma$.` : `Studentizing reverses the skewness: the deviation of $T$ has the opposite sign to that of $S$ and is greater. With $n = ${n}$, $\\Pr(T \\le -1.645)$ is approximately ${f2(F[XS.findIndex((x) => x > -1.6451) - 1] ?? 0, 3)}, not 0.05 (the Monte Carlo error is about 0.002).`) : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.4)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Deviation from normal, $F_n(x) - \\Phi(x)$, for ${mode === 'S' ? '$S = \\sqrt{n}(\\bar X - \\mu)/\\sigma$, exact' : '$T = \\sqrt{n}(\\bar X - \\mu)/s$, Monte Carlo'}` : `Desviación respecto a la normal, $F_n(x) - \\Phi(x)$, de ${what}`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-3, 3, 6)} yTicks={yTicksA} xLabel="x" ariaLabel={en ? "Deviation of the exact distribution from the normal and Edgeworth term" : "Desviación de la distribución exacta respecto a la normal y término de Edgeworth"}>
              <line x1={sxA(-3)} x2={sxA(3)} y1={syA(0)} y2={syA(0)} stroke={C_NORM} strokeWidth={1.6} />
              {showBoot && <path d={linePath(XS, devBoot, sxA, syA)} fill="none" stroke={C_BOOT} strokeWidth={1.8} />}
              <path d={linePath(XS, devEdg, sxA, syA)} fill="none" stroke={C_EDG} strokeWidth={2.2} strokeDasharray="6 3" />
              <path d={linePath(XS, devTrue, sxA, syA)} fill="none" stroke={C_TRUE} strokeWidth={2.2} />
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? "Maximum error versus n (log-log)" : "Error máximo frente a n (log-log)"}</div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={yTicksB} xLabel="n" ariaLabel={en ? "Maximum error of the normal and Edgeworth approximations versus sample size" : "Error máximo de la aproximación normal y de Edgeworth frente al tamaño muestral"}>
              <path d={`M${sxB(4)},${syB(r1[0])}L${sxB(200)},${syB(r1[1])}`} stroke={C_NORM} strokeOpacity={0.45} strokeWidth={1} strokeDasharray="3 3" />
              <path d={`M${sxB(4)},${syB(r2[0])}L${sxB(200)},${syB(r2[1])}`} stroke={C_EDG} strokeOpacity={0.55} strokeWidth={1} strokeDasharray="3 3" />
              <path d={ptsN} fill="none" stroke={C_NORM} strokeWidth={2} />
              <path d={ptsE} fill="none" stroke={C_EDG} strokeWidth={2} />
              {NS.map((m, i) => (
                <g key={m}>
                  <circle cx={sxB(m)} cy={syB(errs[i][0])} r={m === n ? 5 : 3} fill={C_NORM} />
                  <circle cx={sxB(m)} cy={syB(errs[i][1])} r={m === n ? 5 : 3} fill={C_EDG} />
                </g>
              ))}
              {/* −1/2 por encima de la recta de la normal en todo el ancho del texto (de n ≈ 40 a 150); −1 por debajo
                  del punto más bajo de la de Edgeworth (las dos rectas bajan hacia la derecha, así que no se cruzan) */}
              <SvgText x={sxB(150)} y={syB(errs[0][0] * Math.pow(40 / 5, -0.5) * 1.35)} anchor="end" color={C_NORM} size={10.5}>{en ? "slope −1/2" : "\n                pendiente −1/2\n              "}</SvgText>
              <SvgText x={sxB(190)} y={Math.min(hB - mB.b - 3, syB(Math.min(r2[1], errs[NS.length - 1][1]) / 1.3) + 11)} anchor="end" color={C_EDG} size={10.5}>{en ? "slope −1" : "\n                pendiente −1\n              "}</SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: mode === 'S' ? (en ? "true (exact) minus normal" : 'verdadera (exacta) menos normal') : (en ? "true (Monte Carlo) minus normal" : 'verdadera (Monte Carlo) menos normal'), color: C_TRUE, kind: 'line' },
            { label: (en ? "Edgeworth term" : 'término de Edgeworth'), color: C_EDG, kind: 'dash' },
            { label: (en ? "bootstrap minus normal" : 'bootstrap menos normal'), color: C_BOOT, kind: 'line' },
            { label: (en ? "normal (deviation 0)" : 'normal (desviación 0)'), color: C_NORM, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
