import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, rng, f2, pctf, linePath, ar1, ar1TrueSe, mbbSe, type Tick } from './lib';

/*
  Interactivo 4 de m05-l17: longitud del bloque.
  Serie AR(1) con φ ajustable. Izquierda: la serie observada partida en bloques de longitud ℓ y una remuestra por
  bloques móviles (bloques elegidos al azar y pegados). Derecha: el error estándar bootstrap de la media en función
  de ℓ, calculado de forma exacta (varianza de las medias de los n − ℓ + 1 bloques dividida por k = n/ℓ), para esta
  serie y para 200 series independientes (media y banda del 10 al 90 %), frente al error estándar verdadero.
  Bloques cortos: sesgo hacia abajo (rompen la dependencia). Bloques largos: el estimador se vuelve ruidoso.
*/

const NS = [120, 240, 480];
const LMAX = 60;
const NSER = 200;
const C_SER = 'var(--viz-1)';
const C_A = 'var(--viz-2)';
const C_B = 'var(--viz-3)';
const C_EST = 'var(--viz-7)';
const C_TRUE = 'var(--ink)';

export default function BlockLengthTradeoff({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [ph, setPh] = useState(0.6);
  const [l, setL] = useState(10);
  const [nIdx, setNIdx] = useState(1);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 250);
  const n = NS[nIdx];
  const lmax = Math.min(LMAX, Math.floor(n / 4));
  const lc = Math.min(l, lmax);

  const ens = useMemo(() => {
    const g = rng(5003 + Math.round(ph * 1000) * 7 + n);
    const se = Array.from({ length: lmax }, () => new Float64Array(NSER));
    for (let r = 0; r < NSER; r++) {
      const x = ar1(n, ph, g);
      for (let k = 1; k <= lmax; k++) se[k - 1][r] = mbbSe(x, k);
    }
    const mean: number[] = [];
    const p10: number[] = [];
    const p90: number[] = [];
    const rmse: number[] = [];
    const truth = ar1TrueSe(n, ph);
    for (let k = 0; k < lmax; k++) {
      const s = Float64Array.from(se[k]).sort();
      let m = 0;
      let e2 = 0;
      for (let r = 0; r < NSER; r++) {
        m += s[r];
        e2 += (s[r] - truth) * (s[r] - truth);
      }
      mean.push(m / NSER);
      p10.push(s[Math.floor(0.1 * NSER)]);
      p90.push(s[Math.floor(0.9 * NSER)]);
      rmse.push(Math.sqrt(e2 / NSER));
    }
    let best = 0;
    for (let k = 1; k < lmax; k++) if (rmse[k] < rmse[best]) best = k;
    return { mean, p10, p90, rmse, truth, best: best + 1 };
  }, [ph, n, lmax]);

  const one = useMemo(() => {
    const g = rng(seed * 7919 + Math.round(ph * 1000) + n * 3);
    const x = ar1(n, ph, g);
    const curve: number[] = [];
    for (let k = 1; k <= lmax; k++) curve.push(mbbSe(x, k));
    // una remuestra por bloques móviles de longitud lc
    const g2 = rng(seed * 31 + lc * 101 + n);
    const rs: number[] = [];
    const which: number[] = [];
    let b = 0;
    while (rs.length < n) {
      const st = Math.floor(g2.uniform() * (n - lc + 1));
      for (let t = 0; t < lc && rs.length < n; t++) {
        rs.push(x[st + t]);
        which.push(b);
      }
      b++;
    }
    let s = 0;
    for (let t = 0; t < n; t++) s += x[t];
    return { x, curve, rs, which, mean: s / n };
  }, [seed, ph, n, lmax, lc]);

  /* panel A: serie y remuestra */
  const hRow = narrow ? 104 : 116;
  const hA = 2 * hRow + 40;
  let amax = 0;
  for (let t = 0; t < n; t++) amax = Math.max(amax, Math.abs(one.x[t]));
  amax = Math.max(1, amax * 1.08);
  const mA = { l: 10, r: 10, t: 22, b: 36 };
  const sxA = scaleOf(0, n - 1, mA.l, wA - mA.r);
  const sy1 = scaleOf(-amax, amax, mA.t + hRow - 18, mA.t);
  const sy2 = scaleOf(-amax, amax, mA.t + 2 * hRow - 8, mA.t + hRow + 10);
  const ts = Array.from({ length: n }, (_, t) => t);
  const blocksObs: ReactNode[] = [];
  for (let st = 0, j = 0; st < n; st += lc, j++) {
    blocksObs.push(<rect key={j} x={sxA(st - 0.5)} y={mA.t} width={Math.max(0, sxA(Math.min(n, st + lc) - 0.5) - sxA(st - 0.5))} height={hRow - 18} fill={j % 2 ? C_A : C_B} fillOpacity={0.1} />);
  }
  const segs: ReactNode[] = [];
  let start = 0;
  for (let t = 1; t <= n; t++) {
    if (t === n || one.which[t] !== one.which[start]) {
      const xs = ts.slice(start, t);
      const ys = one.rs.slice(start, t);
      segs.push(<path key={start} d={xs.length > 1 ? linePath(xs, ys, sxA, sy2) : `M${sxA(xs[0]) - 1},${sy2(ys[0])}L${sxA(xs[0]) + 1},${sy2(ys[0])}`} fill="none" stroke={one.which[start] % 2 ? C_A : C_B} strokeWidth={1.3} />);
      start = t;
    }
  }

  /* panel B: EE frente a ℓ */
  const hB = hA;
  const mB = { l: 44, r: 14, t: 14, b: 36 };
  let ymax = ens.truth * 1.25;
  for (let k = 0; k < lmax; k++) ymax = Math.max(ymax, ens.p90[k] * 1.05, one.curve[k] * 1.05);
  const sxB = scaleOf(1, lmax, mB.l, wB - mB.r);
  const syB = scaleOf(0, ymax, hB - mB.b, mB.t);
  const ls = Array.from({ length: lmax }, (_, k) => k + 1);
  let band = '';
  for (let k = 0; k < lmax; k++) band += `${k ? 'L' : 'M'}${sxB(k + 1)},${syB(ens.p90[k])}`;
  for (let k = lmax - 1; k >= 0; k--) band += `L${sxB(k + 1)},${syB(ens.p10[k])}`;
  band += 'Z';
  const yTicksB: Tick[] = linearTicks(0, ymax, 4);

  const k = lc - 1;
  const bias = ens.mean[k] / ens.truth - 1;
  const message = `Con $\\varphi = ${f2(ph, 2)}$, el bootstrap i.i.d. ($\\ell = 1$) da en promedio un error estándar ${pctf(ens.mean[0] / ens.truth, 0)} del verdadero. Con $\\ell = ${lc}$, el sesgo medio es ${pctf(bias, 0)} y la dispersión entre series (del 10 al 90 %) va de ${pctf(ens.p10[k] / ens.truth, 0)} a ${pctf(ens.p90[k] / ens.truth, 0)} del verdadero. El menor error cuadrático medio se alcanza con $\\ell \\approx ${ens.best}$.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setPh(0.6);
        setL(10);
        setNIdx(1);
        setSeed(1);
      }}
      hint={en ? "Set $\\ell$ to 1: the i.i.d. bootstrap falls well below the true error. Increase it: bias disappears, but the band widens. Change $\\varphi$ and watch the optimum move." : "Lleva $\\ell$ a 1: el bootstrap i.i.d. se queda muy por debajo del error verdadero. Súbela: el sesgo desaparece, pero la banda se ensancha. Cambia $\\varphi$ y mira cómo se mueve el óptimo."}
      controls={
        <>
          <Slider label={en ? "AR(1) autocorrelation $\\varphi$" : "Autocorrelación $\\varphi$ del AR(1)"} value={ph} min={-0.5} max={0.9} step={0.05} onChange={setPh} format={(v) => f2(v, 2)} />
          <Slider label={en ? "Block length $\\ell$" : "Longitud del bloque $\\ell$"} value={lc} min={1} max={lmax} step={1} onChange={(v) => setL(Math.round(v))} format={(v) => String(Math.round(v))} color={C_EST} />
          <Slider label={en ? "Series length $n$" : "Longitud de la serie $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Button onClick={() => setSeed((v) => v + 1)}>{en ? "Another series" : "Otra serie"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "True standard error of the mean" : "EE verdadero de la media"} value={f2(ens.truth, 4)} color={C_TRUE} />
          <Readout label={en ? "Bootstrap SE for this series: $\\ell = 1$ | selected $\\ell$" : "EE bootstrap de esta serie: $\\ell = 1$ | $\\ell$ elegida"} value={`${f2(one.curve[0], 4)} | ${f2(one.curve[k], 4)}`} color={C_EST} />
          <Readout label={en ? "Relative root mean squared error at $\\ell$ (200 series)" : "Raíz del error cuadrático medio, relativa, en $\\ell$ (200 series)"} value={pctf(ens.rmse[k] / ens.truth, 1)} />
          <Callout tone="info">
            <RichText text={en ? `With $\\varphi = ${f2(ph, 2)}$, the i.i.d. bootstrap ($\\ell = 1$) gives an average standard error of ${pctf(ens.mean[0] / ens.truth, 0)} of the true value. With $\\ell = ${lc}$, the average bias is ${pctf(bias, 0)} and variation across series (10th to 90th percentiles) ranges from ${pctf(ens.p10[k] / ens.truth, 0)} to ${pctf(ens.p90[k] / ens.truth, 0)} of the true value. The smallest mean squared error is reached at $\\ell \\approx ${ens.best}$.` : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Observed series in blocks of $\\ell = ${lc}$ (above) and one moving-block resample (below)` : `Serie observada en bloques de $\\ell = ${lc}$ (arriba) y una remuestra por bloques móviles (abajo)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={sy1} xTicks={linearTicks(0, n, 4)} yTicks={[]} xLabel="t" ariaLabel={en ? "AR(1) series divided into blocks and a block resample" : "Serie AR(1) partida en bloques y una remuestra por bloques"}>
              {blocksObs}
              <line x1={mA.l} x2={wA - mA.r} y1={sy1(0)} y2={sy1(0)} stroke="var(--viz-axis)" strokeWidth={0.8} />
              <path d={linePath(ts, one.x, sxA, sy1)} fill="none" stroke={C_SER} strokeWidth={1.3} />
              <line x1={mA.l} x2={wA - mA.r} y1={sy2(0)} y2={sy2(0)} stroke="var(--viz-axis)" strokeWidth={0.8} />
              {segs}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Bootstrap standard error of the mean versus $\\ell$" : "Error estándar bootstrap de la media frente a $\\ell$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(1, lmax, 5).filter((t) => t.v >= 1)} yTicks={yTicksB} xLabel={en ? "block length ℓ" : "longitud del bloque ℓ"} ariaLabel={en ? "Block bootstrap standard error versus block length" : "Error estándar bootstrap por bloques frente a la longitud del bloque"}>
              <path d={band} fill={C_EST} fillOpacity={0.14} stroke="none" />
              <path d={linePath(ls, ens.mean, sxB, syB)} fill="none" stroke={C_EST} strokeWidth={1.5} strokeDasharray="5 3" />
              <path d={linePath(ls, one.curve, sxB, syB)} fill="none" stroke={C_EST} strokeWidth={2.2} />
              <line x1={sxB(1)} x2={sxB(lmax)} y1={syB(ens.truth)} y2={syB(ens.truth)} stroke={C_TRUE} strokeWidth={1.8} />
              <line x1={sxB(lc)} x2={sxB(lc)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={sxB(lc)} cy={syB(one.curve[k])} r={4.5} fill={C_EST} stroke="var(--viz-surface)" strokeWidth={1.5} />
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "True SE" : 'EE verdadero'), color: C_TRUE, kind: 'line' },
            { label: (en ? "this series" : 'esta serie'), color: C_EST, kind: 'line' },
            { label: (en ? "mean of 200 series" : 'media de 200 series'), color: C_EST, kind: 'dash' },
            { label: (en ? "10th to 90th percentiles of 200 series" : 'del 10 al 90 % de 200 series'), color: C_EST, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
