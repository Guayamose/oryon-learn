import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, rng, f2, pctf, histogram, histBars, sortedCopy, quantSorted, PhiInv, Phi, bcaZ, accelFromJack, linePath, type Tick } from './lib';

/*
  Interactivo 2 de m05-l17: qué corrige BCa.
  Una muestra lognormal (n = 20) y la distribución bootstrap de su media o de su varianza (B = 4000).
  BCa no toca la distribución bootstrap: solo cambia los niveles de cuantil que se leen en ella, de 2.5 % y 97.5 %
  a Φ(z0 + (z0 + z_α)/(1 − a(z0 + z_α))). A la derecha, esa aplicación en la escala z: una recta de pendiente 1
  desplazada 2·z0 cuando a = 0, y curvada cuando a ≠ 0. Los valores iniciales de z0 y a son los estimados de la
  muestra (proporción de réplicas por debajo de θ̂ y jackknife); los deslizadores permiten separar sus efectos.
*/

type StatK = 'mean' | 'var';
const N = 20;
const BIG = 4000;
const NB = 44;
const C_HIST = 'var(--viz-1)';
const C_PERC = 'var(--viz-5)';
const C_BCA = 'var(--viz-7)';
const C_TAIL = 'var(--viz-2)';

const statOf = (k: StatK, a: Float64Array, idx: Int32Array | null, m: number) => {
  let s = 0;
  for (let i = 0; i < m; i++) s += a[idx ? idx[i] : i];
  const mu = s / m;
  if (k === 'mean') return mu;
  let s2 = 0;
  for (let i = 0; i < m; i++) {
    const d = a[idx ? idx[i] : i] - mu;
    s2 += d * d;
  }
  return s2 / (m - 1);
};

export default function BcaCorrectionGeometry({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [stat, setStat] = useState<StatK>('mean');
  const [seed, setSeed] = useState(4);
  const [over, setOver] = useState<{ z0: number; a: number } | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(480, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const d = useMemo(() => {
    const g = rng(seed * 7919 + 17);
    const x = new Float64Array(N);
    for (let i = 0; i < N; i++) x[i] = Math.exp(g.normal());
    const th = statOf(stat, x, null, N);
    const idx = new Int32Array(N);
    const reps = new Float64Array(BIG);
    let below = 0;
    for (let b = 0; b < BIG; b++) {
      for (let i = 0; i < N; i++) idx[i] = Math.floor(g.uniform() * N);
      reps[b] = statOf(stat, x, idx, N);
      if (reps[b] < th) below++;
    }
    const jack = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let m = 0;
      for (let k = 0; k < N; k++) if (k !== i) idx[m++] = k;
      jack[i] = statOf(stat, x, idx, N - 1);
    }
    const s = sortedCopy(reps);
    const z0e = PhiInv(below / BIG);
    const ae = accelFromJack(jack);
    // el rango incluye el intervalo BCa estimado, aunque caiga en la cola extrema
    const zt = bcaZ(z0e, ae, PhiInv(0.975));
    const pTop = Number.isFinite(zt) ? Math.max(0.996, Phi(zt)) : 0.996;
    const lo = quantSorted(s, BIG, 0.002);
    const hi = quantSorted(s, BIG, Math.min(0.9995, pTop));
    const pad = 0.04 * (hi - lo);
    return { th, s, p0: below / BIG, z0: Math.round(z0e * 1e4) / 1e4, a: Math.round(ae * 1e5) / 1e5, lo: Math.max(0, lo - pad), hi: hi + pad, counts: histogram(reps, BIG, Math.max(0, lo - pad), hi + pad, NB) };
  }, [stat, seed]);

  const z0 = over ? over.z0 : d.z0;
  const a = over ? over.a : d.a;
  const zl = bcaZ(z0, a, PhiInv(0.025));
  const zh = bcaZ(z0, a, PhiInv(0.975));
  const ok = Number.isFinite(zl) && Number.isFinite(zh);
  const al1 = ok ? Phi(zl) : NaN;
  const al2 = ok ? Phi(zh) : NaN;
  const q = (p: number) => quantSorted(d.s, BIG, Math.min(1, Math.max(0, p)));
  const perc: [number, number] = [q(0.025), q(0.975)];
  const bca: [number, number] = ok ? [q(al1), q(al2)] : [NaN, NaN];

  /* panel A: histograma */
  const hA = narrow ? 250 : 280;
  const mA = { l: 14, r: 12, t: 12, b: 38 };
  const ROWS = 46;
  let ymax = 1;
  for (let b = 0; b < NB; b++) ymax = Math.max(ymax, d.counts[b]);
  const sxA = scaleOf(d.lo, d.hi, mA.l, wA - mA.r);
  const syA = scaleOf(0, ymax * 1.08, hA - mA.b - ROWS, mA.t);
  const w = (d.hi - d.lo) / NB;
  const tailCounts = new Float64Array(NB);
  const midCounts = new Float64Array(NB);
  for (let b = 0; b < NB; b++) {
    const c = d.lo + (b + 0.5) * w;
    if (ok && (c < bca[0] || c > bca[1])) tailCounts[b] = d.counts[b];
    else midCounts[b] = d.counts[b];
  }
  const rowY = (j: number) => hA - mA.b - ROWS + 14 + j * 19;
  const rows: [string, [number, number], string][] = [
    ['percentil', perc, C_PERC],
    ['BCa', bca, C_BCA],
  ];

  /* panel B: aplicación de niveles en escala z */
  const hB = hA;
  const mB = { l: 46, r: 12, t: 12, b: 38 };
  const ZR = 3.2;
  const sxB = scaleOf(-ZR, ZR, mB.l, wB - mB.r);
  const syB = scaleOf(-ZR, ZR, hB - mB.b, mB.t);
  const LV: [number, string][] = [
    [0.001, '0.1'],
    [0.025, '2.5'],
    [0.16, '16'],
    [0.5, '50'],
    [0.84, '84'],
    [0.975, '97.5'],
    [0.999, '99.9'],
  ];
  const levelTicks: Tick[] = LV.map(([p, label]) => ({ v: PhiInv(p), label }));
  const zs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= 160; i++) {
    const zz = -ZR + (2 * ZR * i) / 160;
    zs.push(zz);
    const y = bcaZ(z0, a, zz);
    ys.push(Number.isFinite(y) && Math.abs(y) < 8 ? y : NaN);
  }
  const zA = PhiInv(0.025);
  const zB = PhiInv(0.975);

  const est = `Estimados de la muestra: $\\hat z_0$ = ${f2(d.z0, 3)} y $\\hat a$ = ${f2(d.a, 4)}.`;
  const message = !ok
    ? `Con estos valores, $1 - a(z_0 + z_\\alpha) \\le 0$ para uno de los niveles: la fórmula BCa deja de estar definida. Con aceleraciones tan grandes el modelo en el que se apoya BCa ya no es creíble.`
    : `BCa lee los cuantiles ${pctf(al1, 2)} y ${pctf(al2, 2)} en lugar de 2.5 % y 97.5 %. ${est} La distribución bootstrap no ha cambiado: solo dónde se corta.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setStat('mean');
        setSeed(4);
        setOver(null);
      }}
      hint={en ? "Set $a = 0$ and move $z_0$: both levels shift in the same direction. Set $z_0 = 0$ and move $a$: the longer tail of the distribution grows even longer." : "Pon $a = 0$ y mueve $z_0$: los dos niveles se desplazan en la misma dirección. Pon $z_0 = 0$ y mueve $a$: la cola en la que la distribución es más larga se alarga todavía más."}
      controls={
        <>
          <Segmented
            label={en ? "Statistic (lognormal sample, $n = 20$)" : "Estadístico (muestra lognormal, $n = 20$)"}
            value={stat}
            options={[
              { value: 'mean', label: (en ? "mean" : 'media') },
              { value: 'var', label: (en ? "variance" : 'varianza') },
            ]}
            onChange={(v) => {
              setStat(v);
              setOver(null);
            }}
          />
          <Slider label={en ? "Bias correction $z_0$" : "Corrección de sesgo $z_0$"} value={z0} min={-0.6} max={0.6} step={0.005} onChange={(v) => setOver({ z0: v, a })} format={(v) => f2(v, 3)} />
          <Slider label={en ? "Acceleration $a$" : "Aceleración $a$"} value={a} min={-0.25} max={0.25} step={0.0025} onChange={(v) => setOver({ z0, a: v })} format={(v) => f2(v, 4)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setOver(null)}>{en ? "Estimated values" : "\n              Valores estimados\n            "}</Button>
            <Button onClick={() => setOver({ z0: 0, a: 0 })}>{en ? "z₀ = a = 0 (percentile)" : "z₀ = a = 0 (percentil)"}</Button>
            <Button
              onClick={() => {
                setSeed((s) => s + 1);
                setOver(null);
              }}
            >{en ? "Another sample" : "\n              Otra muestra\n            "}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Estimate $\\hat\\theta$ | replicates below $\\hat\\theta$" : "Estimación $\\hat\\theta$ | réplicas por debajo de $\\hat\\theta$"} value={`${f2(d.th, 3)} | ${pctf(d.p0, 1)}`} />
          <Readout label={en ? "BCa levels $\\alpha_1$ | $\\alpha_2$" : "Niveles BCa $\\alpha_1$ | $\\alpha_2$"} value={ok ? `${pctf(al1, 2)} | ${pctf(al2, 2)}` : (en ? "undefined" : 'no definidos')} color={C_BCA} />
          <Readout label={en ? "Percentile interval" : "Intervalo percentil"} value={`[${f2(perc[0], 3)}, ${f2(perc[1], 3)}]`} color={C_PERC} />
          <Readout label={en ? "BCa interval" : "Intervalo BCa"} value={ok ? `[${f2(bca[0], 3)}, ${f2(bca[1], 3)}]` : (en ? "undefined" : 'no definido')} color={C_BCA} />
          <Callout tone={ok ? 'info' : 'warn'}>
            <RichText text={en ? (!ok ? `With these values, $1 - a(z_0 + z_\\alpha) \\le 0$ for one of the levels: the BCa formula is no longer defined. With such large accelerations the model underlying BCa is no longer credible.` : `BCa reads the ${pctf(al1, 2)} and ${pctf(al2, 2)} quantiles instead of 2.5% and 97.5%. Estimated from the sample: $\\hat z_0$ = ${f2(d.z0, 3)} and $\\hat a$ = ${f2(d.a, 4)}. The bootstrap distribution has not changed: only where it is cut.`) : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.45)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Bootstrap distribution of the ${stat === 'mean' ? 'mean' : 'variance'} (${BIG} replicates): the same for both intervals` : `Distribución bootstrap de la ${stat === 'mean' ? (en ? "mean" : 'media') : (en ? "variance" : 'varianza')} (${BIG} réplicas): la misma para los dos intervalos`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(d.lo, d.hi, narrow ? 4 : 6)} yTicks={[]} xLabel={stat === 'mean' ? (en ? "bootstrap mean" : 'media bootstrap') : (en ? "bootstrap variance" : 'varianza bootstrap')} ariaLabel={en ? "Bootstrap histogram with percentile and BCa intervals" : "Histograma bootstrap con los intervalos percentil y BCa"}>
              {histBars(midCounts, d.lo, d.hi, sxA, syA, C_HIST, 0.5, 'm')}
              {histBars(tailCounts, d.lo, d.hi, sxA, syA, C_TAIL, 0.75, 't')}
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--viz-axis)" />
              <line x1={sxA(d.th)} x2={sxA(d.th)} y1={mA.t} y2={syA(0)} stroke="var(--ink)" strokeWidth={2} />
              {[perc[0], perc[1]].map((v, i) => (
                <line key={`p${i}`} x1={sxA(v)} x2={sxA(v)} y1={mA.t + 10} y2={syA(0)} stroke={C_PERC} strokeWidth={1.6} strokeDasharray="5 3" />
              ))}
              {ok &&
                [bca[0], bca[1]].map((v, i) => <line key={`b${i}`} x1={sxA(v)} x2={sxA(v)} y1={mA.t + 10} y2={syA(0)} stroke={C_BCA} strokeWidth={2} />)}
              {rows.map(([nm, v, c], j) =>
                Number.isFinite(v[0]) ? (
                  <g key={nm}>
                    <line x1={sxA(v[0])} x2={sxA(v[1])} y1={rowY(j)} y2={rowY(j)} stroke={c} strokeWidth={5} strokeLinecap="round" />
                    <line x1={sxA(v[0])} x2={sxA(v[0])} y1={rowY(j) - 6} y2={rowY(j) + 6} stroke={c} strokeWidth={2} />
                    <line x1={sxA(v[1])} x2={sxA(v[1])} y1={rowY(j) - 6} y2={rowY(j) + 6} stroke={c} strokeWidth={2} />
                  </g>
                ) : null,
              )}
              <SvgText x={sxA(d.th) + 4} y={mA.t + 11} color="var(--ink)" size={11}>
                θ̂
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Levels on the $z$ scale: nominal versus BCa" : "Niveles en escala $z$: nominal frente a BCa"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={levelTicks} yTicks={levelTicks} xLabel={en ? "nominal level (%)" : "nivel nominal (%)"} yLabel={en ? "BCa level (%)" : "nivel BCa (%)"} ariaLabel={en ? "BCa level mapping on the normal scale" : "Aplicación de niveles de BCa en escala normal"}>
              <line x1={sxB(-ZR)} y1={syB(-ZR)} x2={sxB(ZR)} y2={syB(ZR)} stroke="var(--ink-3)" strokeWidth={1.3} strokeDasharray="5 4" />
              <path d={linePath(zs, ys, sxB, syB)} fill="none" stroke={C_BCA} strokeWidth={2.4} />
              {ok &&
                [
                  [zA, zl],
                  [zB, zh],
                ].map(([xz, yz], i) => (
                  <g key={i}>
                    <line x1={sxB(xz)} x2={sxB(xz)} y1={syB(-ZR)} y2={syB(yz)} stroke={C_PERC} strokeWidth={1.3} strokeDasharray="3 3" />
                    <line x1={sxB(-ZR)} x2={sxB(xz)} y1={syB(yz)} y2={syB(yz)} stroke={C_BCA} strokeWidth={1.3} strokeDasharray="3 3" />
                    <circle cx={sxB(xz)} cy={syB(yz)} r={4.5} fill={C_BCA} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  </g>
                ))}
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "percentile (2.5%, 97.5%)" : 'percentil (2.5 %, 97.5 %)'), color: C_PERC, kind: 'dash' },
            { label: 'BCa', color: C_BCA, kind: 'line' },
            { label: (en ? "mass outside the BCa interval" : 'masa fuera del intervalo BCa'), color: C_TAIL, kind: 'area' },
            { label: 'θ̂', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
