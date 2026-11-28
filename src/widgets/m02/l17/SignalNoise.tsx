import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend, ControlGroup } from '@/widgets/kit';
import { svd, makeRng, gdLambda, gdOmega, mpSingularDensity, energyRank, nf, pct, r2, useMounted, useElementWidth } from './lib';

/*
  Separar señal de ruido.
  Pregunta: si los datos son X = S + σZ con S de rango r, ¿cuántas capas de la SVD hay que conservar?
  Matriz 60×120 (β = 1/2): señal de rango r con intensidades fijas θᵢ (en unidades de √n) más ruido gaussiano de nivel σ.
  Arriba, el histograma de los valores singulares de X: el ruido forma un bulto con borde σ√n(1 + √β) (curva de
  Marchenko-Pastur) y la señal sale como picos aislados, desplazados hacia fuera respecto a θᵢ. La línea roja es el umbral
  óptimo de Gavish y Donoho, λ*(β)σ√n. Abajo, el error frente a la señal ‖X̂_k − S‖_F (en forma de U) y frente a los datos
  ‖X̂_k − X‖_F (siempre decreciente). Elegir k por energía con mucho ruido conserva decenas de capas de ruido.
*/

const M = 60;
const N = 120;
const BETA = M / N;
const THETA = [3.0, 2.5, 2.1, 1.75, 1.45, 1.2, 0.95, 0.7];
const KMAX = 16;

/** Bases ortonormales aleatorias (Gram-Schmidt sobre gaussianas), deterministas. */
function orthonormal(dim: number, count: number, seed: number) {
  const rng = makeRng(seed);
  const out: Float64Array[] = [];
  for (let c = 0; c < count; c++) {
    const v = new Float64Array(dim);
    for (let i = 0; i < dim; i++) v[i] = rng.normal();
    for (const q of out) {
      let d = 0;
      for (let i = 0; i < dim; i++) d += q[i] * v[i];
      for (let i = 0; i < dim; i++) v[i] -= d * q[i];
    }
    let nr = 0;
    for (let i = 0; i < dim; i++) nr += v[i] * v[i];
    nr = Math.sqrt(nr);
    for (let i = 0; i < dim; i++) v[i] /= nr;
    out.push(v);
  }
  return out;
}

const Abase = orthonormal(M, 8, 101);
const Bbase = orthonormal(N, 8, 202);

/** Interactivo de m02-l17: espectro de señal más ruido, umbral de Gavish-Donoho y error en función de k. */
export default function SignalNoise({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 700 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [r, setR] = useState(5);
  const [sigma, setSigma] = useState(1);
  const [k, setK] = useState(4);
  const [seed, setSeed] = useState(1);

  const Z = useMemo(() => {
    const rng = makeRng(1000 + seed);
    const z = new Float64Array(M * N);
    for (let i = 0; i < z.length; i++) z[i] = rng.normal();
    return z;
  }, [seed]);

  const sqn = Math.sqrt(N);
  const res = useMemo(() => {
    const X = new Float64Array(M * N);
    for (let i = 0; i < M; i++)
      for (let j = 0; j < N; j++) {
        let s = 0;
        for (let c = 0; c < r; c++) s += THETA[c] * Abase[c][i] * Bbase[c][j];
        X[i * N + j] = sqn * s + sigma * Z[i * N + j];
      }
    const d = svd(X, M, N);
    // cᵢ = uᵢᵀ S vᵢ con S = √n Σ θ_c a_c b_cᵀ
    const cvals: number[] = [];
    for (let i = 0; i < KMAX; i++) {
      let acc = 0;
      for (let c = 0; c < r; c++) {
        let ua = 0;
        let bv = 0;
        for (let t = 0; t < M; t++) ua += d.U[i][t] * Abase[c][t];
        for (let t = 0; t < N; t++) bv += Bbase[c][t] * d.V[i][t];
        acc += THETA[c] * ua * bv;
      }
      cvals.push(sqn * acc);
    }
    const S2 = N * THETA.slice(0, r).reduce((a, t) => a + t * t, 0);
    const errSig: number[] = [];
    const errDat: number[] = [];
    let cross = 0;
    let fit = 0;
    let tailAll = 0;
    for (let i = 0; i < d.s.length; i++) tailAll += d.s[i] * d.s[i];
    let tail = tailAll;
    for (let kk = 0; kk <= KMAX; kk++) {
      errSig.push(Math.sqrt(Math.max(0, S2 - 2 * cross + fit) / S2));
      errDat.push(Math.sqrt(tail / S2));
      if (kk < KMAX) {
        cross += d.s[kk] * cvals[kk];
        fit += d.s[kk] * d.s[kk];
        tail -= d.s[kk] * d.s[kk];
      }
    }
    return { s: Array.from(d.s), errSig, errDat };
  }, [r, sigma, Z, sqn]);

  const sv = res.s.map((x) => x / sqn); // en unidades de √n
  const tauKnown = gdLambda(BETA) * sigma;
  const sorted = [...sv].sort((a, b) => a - b);
  const med = (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
  const tauUnknown = gdOmega(BETA) * med;
  const kGD = sv.filter((x) => x > tauKnown).length;
  const kGDu = sv.filter((x) => x > tauUnknown).length;
  const k90 = energyRank(res.s, 0.9);
  const edge = sigma * (1 + Math.sqrt(BETA));
  const detectable = THETA.slice(0, r).filter((t) => t > BETA ** 0.25 * sigma).length;
  let kBest = 0;
  for (let i = 1; i <= KMAX; i++) if (res.errSig[i] < res.errSig[kBest]) kBest = i;
  const errAt = (kk: number) => (kk <= KMAX ? res.errSig[kk] : NaN);

  const reset = () => {
    setR(5);
    setSigma(1);
    setK(4);
    setSeed(1);
  };

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (k90 > 2 * r + 4) note = { tone: 'warn', text: (en ? `Capturing 90% of the energy takes ${k90} layers. Most of $\\norm{\\mat{X}}_F^2$ comes from noise, which the energy criterion counts as well.` : `Para capturar el 90 % de la energía harían falta ${k90} capas: la mayor parte de $\\norm{\\mat{X}}_F^2$ es ruido. Ese criterio no sabe distinguirlo.`) };
  else if (kGD < r) note = { tone: 'info', text: (en ? `Gavish–Donoho retains ${kGD} out of ${r} signal directions. The weaker directions lie near the bulk, with singular vectors heavily contaminated by noise. Compare with the oracle optimum. The error difference is usually small.` : `Gavish-Donoho conserva ${kGD} de las ${r} direcciones de señal: las más débiles quedan cerca del bulto, con vectores singulares muy contaminados por el ruido. Compara con el óptimo del oráculo: la diferencia de error suele ser pequeña.`) };
  else note = { tone: 'good', text: (en ? "With little noise, every signal peak exceeds the threshold, which recovers the true rank." : 'Con poco ruido todos los picos de señal superan el umbral y el criterio recupera el rango verdadero.') };


  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Increase the noise $\\sigma$ and watch the signal peaks sink into the bulk. Try the buttons to select $k$." : "Sube el ruido $\\sigma$ y mira cómo los picos de señal se hunden en el bulto. Prueba los botones para elegir $k$."}
      onReset={reset}
      controls={
        <>
          <ControlGroup title={en ? "Data" : "Datos"}>
            <Slider label={en ? "Signal rank $r$" : "Rango de la señal $r$"} value={r} min={1} max={8} step={1} onChange={(v) => setR(Math.round(v))} format={(v) => String(Math.round(v))} />
            <Slider label={en ? "Noise level $\\sigma$" : "Nivel de ruido $\\sigma$"} value={sigma} min={0.05} max={1.6} step={0.05} onChange={setSigma} format={(v) => v.toFixed(2)} />
            <Button onClick={() => setSeed(seed + 1)}>{en ? 'Resample noise' : 'Nuevo ruido'}</Button>
          </ControlGroup>
          <ControlGroup title={en ? "Retained rank" : "Rango conservado"}>
            <Slider label="$k$" value={k} min={0} max={KMAX} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} color="var(--viz-1)" />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={() => setK(Math.min(KMAX, kGD))}>
                Gavish-Donoho
              </Button>
              <Button onClick={() => setK(Math.min(KMAX, k90))}>{en ? '90% of energy' : '90 % de energía'}</Button>
              <Button onClick={() => setK(kBest)}>{en ? 'Best (oracle)' : 'Óptimo (oráculo)'}</Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Gavish–Donoho $k$ ($\\sigma$ known / estimated)" : "$k$ de Gavish-Donoho ($\\sigma$ conocido / estimado)"} value={`${kGD} / ${kGDu}`} emphasis />
          <Readout label={en ? "$k$ for 90% of energy" : "$k$ para el 90 % de la energía"} value={String(k90)} />
          <Readout label={en ? "detectable components ($\\theta_i > \\beta^{1/4}\\sigma$)" : "señales detectables ($\\theta_i > \\beta^{1/4}\\sigma$)"} value={(en ? `${detectable} of ${r}` : `${detectable} de ${r}`)} />
          <Readout label={(en ? `relative signal error at $k = ${k}$` : `error relativo frente a la señal con $k = ${k}$`)} value={pct(errAt(k))} emphasis />
          <Readout label={(en ? `best possible $k$ (${kBest}) and its error` : `mejor $k$ posible (${kBest}) y su error`)} value={pct(res.errSig[kBest])} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <SpectrumHist sv={sv} sigma={sigma} tau={tauKnown} edge={edge} thetas={THETA.slice(0, r)} k={k} locale={locale} />
      <div style={{ marginTop: 14, minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', marginBottom: 4 }}>
          <RichText text={en ? "Error of $\\hat{\\mat{X}}_k$ divided by $\\norm{\\mat{S}}_F$, versus the number of retained layers $k$" : "Error relativo de $\\hat{\\mat{X}}_k$ (dividido por $\\norm{\\mat{S}}_F$) según el número de capas conservadas $k$"} />
        </div>
        <ErrorChart sig={res.errSig} dat={res.errDat} k={k} kGD={kGD} k90={k90} locale={locale} />
      </div>
    </Widget>
  );
}

/** Error relativo frente a la señal y frente a los datos, con el k elegido y los de cada criterio. */
function ErrorChart({ sig, dat, k, kGD, k90, locale }: { sig: number[]; dat: number[]; k: number; kGD: number; k90: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const W = Math.max(280, width);
  const H = 210;
  const ml = 44;
  const mr = 14;
  const mt = 14;
  const mb = 36;
  const ymax = Math.max(1.2, Math.min(3, Math.ceil(dat[0] * 2) / 2));
  const xs = (x: number) => ml + (x / KMAX) * (W - ml - mr);
  const ys = (y: number) => mt + (1 - Math.min(y, ymax) / ymax) * (H - mt - mb);
  const base = H - mb;
  const path = (a: number[]) => a.map((y, i) => `${i ? 'L' : 'M'}${r2(xs(i))},${r2(ys(y))}`).join(' ');
  const yTicks = Array.from({ length: Math.floor(ymax / 0.5) + 1 }, (_, i) => i * 0.5);
  const xTicks = [0, 2, 4, 6, 8, 10, 12, 14, 16];
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <Legend
        items={[
          { label: (en ? "error relative to signal $\\mat{S}$" : 'error frente a la señal $\\mat{S}$'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? "error relative to data $\\mat{X}$" : 'error frente a los datos $\\mat{X}$'), color: 'var(--viz-2)', kind: 'dash' },
          { label: (en ? "selected $k$" : '$k$ elegido'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto', marginTop: 4 }} role="img" aria-label={en ? "Relative error versus k" : "Error relativo en función de k"}>
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={r2(ys(t))} y2={r2(ys(t))} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={ml - 6} y={r2(ys(t)) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              {t.toFixed(1)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={r2(xs(t))} y={base + 18} textAnchor="middle" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {t}
          </text>
        ))}
        <text x={(ml + W - mr) / 2} y={H - 2} textAnchor="middle" fontSize={11} fill="var(--ink-2)" fontFamily="var(--font-sans)">
          capas conservadas k
        </text>
        <line x1={ml} x2={W - mr} y1={base} y2={base} stroke="var(--viz-axis)" strokeWidth={1} />
        <line x1={r2(xs(k))} x2={r2(xs(k))} y1={mt} y2={base} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="4 3" />
        <path d={path(dat)} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="6 4" />
        <path d={path(sig)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
        <circle cx={r2(xs(k))} cy={r2(ys(sig[k]))} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
        {kGD <= KMAX && (
          <text x={r2(xs(kGD)) + 4} y={mt + 10} textAnchor="start" fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
            GD
          </text>
        )}
        {k90 <= KMAX && (
          <text x={r2(xs(k90)) + 4} y={mt + (k90 === kGD ? 23 : 10)} textAnchor="start" fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
            90 %
          </text>
        )}
      </svg>
      {k90 > KMAX && (
        <div style={{ fontSize: '0.74rem', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>
          <RichText text={(en ? `The 90% energy criterion requires $k = ${k90}$, beyond the chart.` : `El criterio del 90 % de energía pide $k = ${k90}$, fuera del gráfico.`)} />
        </div>
      )}
    </div>
  );
}

function SpectrumHist({ sv, sigma, tau, edge, thetas, k, locale }: { sv: number[]; sigma: number; tau: number; edge: number; thetas: number[]; k: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const W = Math.max(280, width);
  const H = 230;
  const ml = 40;
  const mr = 12;
  const mt = 30;
  const mb = 36;
  const xmax = Math.max(3.6, sv[0] * 1.08, tau * 1.1);
  const bins = 48;
  const bw = xmax / bins;
  const counts = new Array(bins).fill(0);
  const keptBin = new Array(bins).fill(false);
  for (const x of sv) {
    const b = Math.min(bins - 1, Math.floor(x / bw));
    counts[b]++;
    if (x > tau) keptBin[b] = true;
  }
  const cap = 14;
  const ymax = Math.min(cap, Math.max(4, ...counts));
  const xs = (x: number) => ml + (x / xmax) * (W - ml - mr);
  const base = H - mb;
  const ys = (c: number) => base - (Math.min(c, ymax) / ymax) * (base - mt);
  // densidad de Marchenko-Pastur escalada a cuentas esperadas por bin: M · bw · f(x/σ)/σ
  const mp: string[] = [];
  for (let i = 0; i <= 240; i++) {
    const x = (i / 240) * Math.min(xmax, edge * 1.02);
    const dens = sigma > 0 ? mpSingularDensity(x / sigma, BETA) / sigma : 0;
    const c = M * bw * dens;
    mp.push(`${i ? 'L' : 'M'}${r2(xs(x))},${r2(ys(c))}`);
  }
  const yTicks = ymax <= 6 ? [0, 2, 4, 6].filter((t) => t <= ymax) : [0, 5, 10].filter((t) => t <= ymax);
  const xstep = xmax > 6 ? 1 : 0.5;
  const xTicks = Array.from({ length: Math.floor(xmax / xstep) + 1 }, (_, i) => i * xstep);
  const tauX = r2(xs(tau));
  const edgeX = r2(xs(edge));
  const kthX = k > 0 && k <= sv.length ? r2(xs(sv[k - 1])) : null;
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 4, alignItems: 'baseline' }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>
          <RichText text={en ? "Singular values of $\\mat{X} = \\mat{S} + \\sigma\\mat{Z}$ in units of $\\sqrt{n}$" : "Valores singulares de $\\mat{X} = \\mat{S} + \\sigma\\mat{Z}$ (en unidades de $\\sqrt{n}$)"} />
        </span>
        <Legend
          items={[
            { label: (en ? "above threshold" : 'sobre el umbral'), color: 'var(--viz-2)', kind: 'area' },
            { label: (en ? "below threshold" : 'bajo el umbral'), color: 'var(--viz-1)', kind: 'area' },
            { label: 'Marchenko-Pastur', color: 'var(--ink-2)', kind: 'line' },
            { label: (en ? "noise edge $\\sigma(1 + \\sqrt{\\beta})$" : 'borde del ruido $\\sigma(1 + \\sqrt{\\beta})$'), color: 'var(--ink-3)', kind: 'dash' },
            { label: (en ? "threshold $\\lambda^\\star(\\beta)\\,\\sigma$" : 'umbral $\\lambda^\\star(\\beta)\\,\\sigma$'), color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Singular-value histogram with the Gavish–Donoho threshold" : "Histograma de valores singulares con el umbral de Gavish y Donoho"}>
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={r2(ys(t))} y2={r2(ys(t))} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={ml - 6} y={r2(ys(t)) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              {t}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={r2(xs(t))} y={base + 16} textAnchor="middle" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {t % 1 === 0 ? t.toFixed(0) : t.toFixed(1)}
          </text>
        ))}
        <text x={(ml + W - mr) / 2} y={H - 2} textAnchor="middle" fontSize={11} fill="var(--ink-2)" fontFamily="var(--font-sans)">
          σᵢ / √n
        </text>
        {counts.map((c, b) => {
          if (!c) return null;
          const x0 = r2(xs(b * bw) + 0.75);
          const x1 = r2(xs((b + 1) * bw) - 0.75);
          const top = r2(ys(c));
          return (
            <g key={b}>
              <rect x={x0} y={top} width={Math.max(1, r2(x1 - x0))} height={r2(base - top)} rx={1.5} fill={keptBin[b] ? 'var(--viz-2)' : 'var(--viz-1)'} opacity={keptBin[b] ? 0.95 : 0.6} />
              {c > ymax && (
                <text x={(x0 + x1) / 2} y={top - 4} textAnchor="middle" fontSize={10} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                  {c}
                </text>
              )}
            </g>
          );
        })}
        <path d={mp.join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
        <line x1={ml} x2={W - mr} y1={base} y2={base} stroke="var(--viz-axis)" strokeWidth={1} />
        {/* señal verdadera */}
        {thetas.map((t, i) => (
          <path key={i} d={`M${r2(xs(t))},${mt - 4} l-4.5,-8 h9 Z`} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.4} />
        ))}
        {/* borde del bulto y umbral */}
        <line x1={edgeX} x2={edgeX} y1={mt} y2={base} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
        <line x1={tauX} x2={tauX} y1={mt} y2={base} stroke="var(--viz-8)" strokeWidth={2} />
        {kthX !== null && <circle cx={kthX} cy={base} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />}
      </svg>
      <div style={{ fontSize: '0.74rem', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>
        <RichText text={en ? `Triangles ▽ show the true strength $\\theta_i$ of each component. ${k === 0 ? 'At $k = 0$, no layers are kept.' : `The blue point on the axis is $\\sigma_{${k}}/\\sqrt{n} = ${nf(sv[k - 1], 2)}$, the last singular value retained.`}` : `Triángulos ▽: intensidad verdadera $\\theta_i$ de cada señal. ${k === 0 ? 'Con $k = 0$ no se conserva ninguna capa.' : `Punto azul en el eje: $\\sigma_{${k}}/\\sqrt{n} = ${nf(sv[k - 1], 2)}$, el último valor conservado.`}`} />
      </div>
    </div>
  );
}
