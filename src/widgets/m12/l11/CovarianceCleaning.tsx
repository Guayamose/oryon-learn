import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, symEig, covariance, logScaleOf, scaleOf, logTicks, panelTitle, TXT, SvgText, type Rng } from './lib';

/*
  Interactivo 4 de m12-l11: limpiar la covarianza de una cartera.
  Modelo explícito (el mismo del laboratorio): d = 100 activos, rentabilidad r = B f + e con un factor de mercado
  (cargas 1 + 0.3 N(0,1), varianza 0.04) y tres sectores (activo j en el sector j mod 3, cargas 0.6 + 0.2 N(0,1),
  varianza 0.01), y ruido idiosincrásico independiente de varianza 0.02 (0.5 + U(0,1)). Para cada n de la rejilla se
  generan REPS muestras y se construye la cartera de mínima varianza w = S^{-1} 1 / (1^T S^{-1} 1) con tres
  estimadores: covarianza muestral, recorte de autovalores de la correlación (los del bulk de Marchenko-Pastur se
  sustituyen por su media) y contracción lineal de Ledoit-Wolf hacia (tr S / d) I. Se mide el riesgo fuera de muestra
  w^T Sigma w dividido por el óptimo 1 / (1^T Sigma^{-1} 1), y el riesgo dentro de muestra w^T S w de la muestral.
*/

const D = 100;
const NS = [110, 120, 135, 150, 175, 200, 250, 300, 400, 500, 700, 1000];
const REPS = 8;
const INIT_I = 5; // n = 200

type Model = { Bm: Float64Array; fsd: number[]; isd: Float64Array; Sigma: Float64Array; rStar: number; trueEig: Float64Array };

function makeModel(): Model {
  const r = rng(2024);
  const Bm = new Float64Array(D * 4);
  for (let j = 0; j < D; j++) {
    Bm[j * 4] = 1 + 0.3 * r.normal();
    Bm[j * 4 + 1 + (j % 3)] = 0.6 + 0.2 * r.normal();
  }
  const fvar = [0.04, 0.01, 0.01, 0.01];
  const isd = new Float64Array(D);
  for (let j = 0; j < D; j++) isd[j] = Math.sqrt(0.02 * (0.5 + r.uniform()));
  const Sigma = new Float64Array(D * D);
  for (let a = 0; a < D; a++)
    for (let b = 0; b < D; b++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += Bm[a * 4 + k] * fvar[k] * Bm[b * 4 + k];
      Sigma[a * D + b] = v + (a === b ? isd[a] * isd[a] : 0);
    }
  const { values, vectors } = symEig(Sigma, D, true);
  const w = gmvFromEig(values, vectors as Float64Array);
  return { Bm, fsd: fvar.map(Math.sqrt), isd, Sigma, rStar: quad(w, Sigma), trueEig: values };
}

function quad(w: Float64Array, M: Float64Array): number {
  let s = 0;
  for (let a = 0; a < D; a++) {
    let t = 0;
    for (let b = 0; b < D; b++) t += M[a * D + b] * w[b];
    s += w[a] * t;
  }
  return s;
}

/** w ∝ M^{-1} 1 a partir de M = V diag(lam) V^T. */
function gmvFromEig(lam: Float64Array | number[], V: Float64Array): Float64Array {
  const c = new Float64Array(D);
  for (let j = 0; j < D; j++) {
    let s = 0;
    for (let k = 0; k < D; k++) s += V[k * D + j];
    c[j] = s / lam[j];
  }
  const w = new Float64Array(D);
  let tot = 0;
  for (let k = 0; k < D; k++) {
    let s = 0;
    for (let j = 0; j < D; j++) s += V[k * D + j] * c[j];
    w[k] = s;
    tot += s;
  }
  for (let k = 0; k < D; k++) w[k] /= tot;
  return w;
}

function sample(m: Model, n: number, r: Rng): Float64Array {
  const X = new Float64Array(n * D);
  const f = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) f[k] = m.fsd[k] * r.normal();
    for (let j = 0; j < D; j++) {
      let v = m.isd[j] * r.normal();
      for (let k = 0; k < 4; k++) v += m.Bm[j * 4 + k] * f[k];
      X[i * D + j] = v;
    }
  }
  return X;
}

type Result = { out: { muestral: number; recorte: number; lw: number }; ins: number; shrink: number; kept: number; eig?: { s: number[]; c: number[]; lw: number[] } };

function evaluate(m: Model, X: Float64Array, n: number, wantEig: boolean): Result {
  const S = covariance(X, n, D);
  const g = D / n;
  // muestral
  const es = symEig(S, D, true);
  const Vs = es.vectors as Float64Array;
  const wS = gmvFromEig(es.values, Vs);
  // Ledoit-Wolf (misma fórmula que sklearn.covariance.LedoitWolf)
  let tr = 0;
  for (let j = 0; j < D; j++) tr += S[j * D + j];
  const mu = tr / D;
  let fro2 = 0;
  for (let i = 0; i < D * D; i++) fro2 += S[i] * S[i];
  const delta2 = (fro2 - 2 * mu * tr + D * mu * mu) / D;
  const xm = new Float64Array(D);
  for (let i = 0; i < n; i++) for (let j = 0; j < D; j++) xm[j] += X[i * D + j] / n;
  let s4 = 0;
  for (let i = 0; i < n; i++) {
    let q = 0;
    for (let j = 0; j < D; j++) {
      const v = X[i * D + j] - xm[j];
      q += v * v;
    }
    s4 += q * q;
  }
  const beta2 = Math.min((s4 / n - fro2) / (n * D), delta2);
  const shrink = beta2 / delta2;
  const lwEig = Array.from(es.values, (v) => shrink * mu + (1 - shrink) * v);
  const wL = gmvFromEig(lwEig, Vs);
  // recorte sobre la correlación
  const sd = new Float64Array(D);
  for (let j = 0; j < D; j++) sd[j] = Math.sqrt(S[j * D + j]);
  const C = new Float64Array(D * D);
  for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) C[a * D + b] = S[a * D + b] / (sd[a] * sd[b]);
  const ec = symEig(C, D, true);
  const Vc = ec.vectors as Float64Array;
  const edge = (1 + Math.sqrt(g)) ** 2; // media de autovalores de la correlación = 1
  let kept = 0;
  let bulkSum = 0;
  for (let j = 0; j < D; j++) {
    if (ec.values[j] > edge) kept++;
    else bulkSum += ec.values[j];
  }
  const bulkMean = kept < D ? bulkSum / (D - kept) : 1;
  const cl = Array.from(ec.values, (v, j) => (j < kept ? v : bulkMean));
  // w ∝ D^{-1} C_clip^{-1} D^{-1} 1
  const ones = new Float64Array(D);
  for (let j = 0; j < D; j++) ones[j] = 1 / sd[j];
  const c = new Float64Array(D);
  for (let j = 0; j < D; j++) {
    let s = 0;
    for (let k = 0; k < D; k++) s += Vc[k * D + j] * ones[k];
    c[j] = s / cl[j];
  }
  const wC = new Float64Array(D);
  let tot = 0;
  for (let k = 0; k < D; k++) {
    let s = 0;
    for (let j = 0; j < D; j++) s += Vc[k * D + j] * c[j];
    wC[k] = s / sd[k];
    tot += wC[k];
  }
  for (let k = 0; k < D; k++) wC[k] /= tot;
  const res: Result = {
    out: { muestral: quad(wS, m.Sigma) / m.rStar, recorte: quad(wC, m.Sigma) / m.rStar, lw: quad(wL, m.Sigma) / m.rStar },
    ins: quad(wS, S) / m.rStar,
    shrink,
    kept,
  };
  if (wantEig) {
    // espectro de la covarianza recortada: D^{1/2} C_clip D^{1/2}
    const Cc = new Float64Array(D * D);
    for (let a = 0; a < D; a++)
      for (let b = a; b < D; b++) {
        let s = 0;
        for (let j = 0; j < D; j++) s += Vc[a * D + j] * cl[j] * Vc[b * D + j];
        Cc[a * D + b] = s * sd[a] * sd[b];
        Cc[b * D + a] = Cc[a * D + b];
      }
    res.eig = { s: Array.from(es.values), c: Array.from(symEig(Cc, D).values), lw: lwEig };
  }
  return res;
}

type Agg = { g: number; muestral: number; recorte: number; lw: number; ins: number; shrink: number; kept: number };

export default function CovarianceCleaning({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const model = useMemo(makeModel, []);
  const [idx, setIdx] = useState(INIT_I);
  const [grid, setGrid] = useState<(Agg | null)[]>(() => NS.map(() => null));

  // rejilla calculada por trozos (un n por tarea) para no bloquear la página
  useEffect(() => {
    let cancelled = false;
    let i = 0;
    const step = () => {
      if (cancelled || i >= NS.length) return;
      const n = NS[i];
      const r = rng(5000 + n);
      const acc: Agg = { g: D / n, muestral: 0, recorte: 0, lw: 0, ins: 0, shrink: 0, kept: 0 };
      for (let rep = 0; rep < REPS; rep++) {
        const e = evaluate(model, sample(model, n, r), n, false);
        acc.muestral += e.out.muestral / REPS;
        acc.recorte += e.out.recorte / REPS;
        acc.lw += e.out.lw / REPS;
        acc.ins += e.ins / REPS;
        acc.shrink += e.shrink / REPS;
        acc.kept += e.kept / REPS;
      }
      const k = i;
      setGrid((gr) => gr.map((x, j) => (j === k ? acc : x)));
      i++;
      setTimeout(step, 0);
    };
    const t = setTimeout(step, 30);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [model]);

  const n = NS[idx];
  const one = useMemo(() => evaluate(model, sample(model, n, rng(5000 + n)), n, true), [model, n]);
  const cur = grid[idx];

  const gap = 12;
  const W0 = Math.max(260, w);
  const Wa = narrow ? W0 : Math.floor((W0 - gap) * 0.55);
  const Wb = narrow ? W0 : W0 - gap - Wa;
  const H = narrow ? 230 : 270;
  const mg = { l: 40, r: 10, t: 14, b: 32 };
  const ax = scaleOf(0, 1, mg.l, Wa - mg.r);
  const ay = logScaleOf(0.08, 16, H - mg.b, mg.t);
  const pts = (key: keyof Agg) =>
    grid
      .map((a) => (a ? `${ax(a.g)},${ay(Math.min(16, a[key] as number))}` : null))
      .filter(Boolean)
      .map((s, i) => `${i === 0 ? 'M' : 'L'}${s}`)
      .join(' ');
  const theo = (f: (g: number) => number) =>
    Array.from({ length: 91 }, (_, i) => 0.05 + (0.9 * i) / 90)
      .map((g, i) => `${i === 0 ? 'M' : 'L'}${ax(g)},${ay(Math.min(16, Math.max(0.08, f(g))))}`)
      .join(' ');

  const eigAll = [...Array.from(model.trueEig), ...(one.eig?.s ?? [])].filter((v) => v > 0);
  const elo = Math.max(1e-4, Math.min(...eigAll) * 0.7);
  const ehi = Math.max(...eigAll) * 1.4;
  const bx = scaleOf(1, D, mg.l, Wb - mg.r);
  const by = logScaleOf(elo, ehi, H - mg.b, mg.t);
  const line = (vals: number[] | Float64Array) =>
    Array.from(vals)
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${bx(i + 1)},${by(Math.max(elo, v))}`)
      .join(' ');

  const COL = { muestral: 'var(--viz-8)', recorte: 'var(--viz-3)', lw: 'var(--viz-7)' };
  const best = cur ? (['muestral', 'recorte', 'lw'] as const).reduce((a, b) => (cur[a] < cur[b] ? a : b)) : null;
  const NAME = { muestral: (en ? "sample covariance" : 'la muestral'), recorte: (en ? "clipping" : 'el recorte'), lw: 'Ledoit-Wolf' };
  const g = D / n;
  let msg = (en ? "Computing the grid…" : 'Calculando la rejilla…');
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (cur) {
    if (g > 0.4) {
      msg = (en ? `At $\\gamma = ${num(g, 2)}$, the sample-covariance portfolio predicts ${num(cur.ins, 2)} times optimal risk, while true risk is ${num(cur.muestral, 2)} times optimal. Theory gives $1-\\gamma = ${num(1 - g, 2)}$ and $1/(1-\\gamma) = ${num(1 / (1 - g), 2)}$. Cleaning lowers the ratio to ${num(Math.min(cur.recorte, cur.lw), 2)}.` : `Con $\\gamma = ${num(g, 2)}$ la cartera muestral cree tener un riesgo de ${num(cur.ins, 2)} veces el óptimo y en realidad tiene ${num(cur.muestral, 2)} (la teoría da $1-\\gamma = ${num(1 - g, 2)}$ y $1/(1-\\gamma) = ${num(1 / (1 - g), 2)}$). Limpiar la reduce a ${num(Math.min(cur.recorte, cur.lw), 2)}.`);
      tone = 'warn';
    } else if (best === 'muestral') {
      msg = (en ? `At $\\gamma = ${num(g, 2)}$, there are enough observations for sample covariance to win (${num(cur.muestral, 3)}). Clipping remains at ${num(cur.recorte, 3)} because it flattens idiosyncratic variances that carry signal here.` : `Con $\\gamma = ${num(g, 2)}$ hay datos de sobra y la muestral ya es la mejor (${num(cur.muestral, 3)}); el recorte se queda en ${num(cur.recorte, 3)} porque aplana las varianzas idiosincrásicas, que aquí son señal.`);
    } else {
      msg = (en ? `At $\\gamma = ${num(g, 2)}$, ${NAME[best as "recorte" | "lw"]} wins with ${num(cur[best as "recorte" | "lw"], 3)} versus ${num(cur.muestral, 3)} for sample covariance. Notice that clipping plateaus toward the right.` : `Con $\\gamma = ${num(g, 2)}$, el mejor es ${NAME[best as 'recorte' | 'lw']}: ${num(cur[best as 'recorte' | 'lw'], 3)} frente a ${num(cur.muestral, 3)} de la muestral. Fíjate en cómo el recorte se estanca hacia la derecha.`);
      tone = 'good';
    }
  }

  return (
    <Widget locale={locale}
      onReset={() => setIdx(INIT_I)}
      hint={en ? "Move $n$ close to 110, where γ is near 1, then toward 1000. Compare which estimator wins at each end and why clipping stops improving." : "Lleva $n$ hacia 110 (γ cerca de 1) y luego hacia 1000. ¿Qué estimador gana en cada extremo, y por qué el recorte deja de mejorar?"}
      controls={<Slider label={en ? "Observations $n$ (with $d = 100$)" : "Observaciones $n$ (con $d = 100$)"} value={idx} min={0} max={NS.length - 1} step={1} onChange={setIdx} format={(v) => `${NS[v]}  (γ = ${num(D / NS[v], 2)})`} />}
      readouts={
        <>
          <Readout label={en ? "Sample covariance: true risk / optimum" : "Riesgo real / óptimo: muestral"} value={cur ? num(cur.muestral, 3) : '…'} color={COL.muestral} emphasis />
          <Readout label={en ? "Clipping" : "Recorte"} value={cur ? num(cur.recorte, 3) : '…'} color={COL.recorte} emphasis />
          <Readout label="Ledoit-Wolf" value={cur ? num(cur.lw, 3) : '…'} color={COL.lw} emphasis />
          <Readout label={en ? "Predicted risk from sample covariance" : "Riesgo previsto de la muestral"} value={cur ? num(cur.ins, 3) : '…'} />
          <Readout label={en ? "Eigenvalues outside the bulk (mean)" : "Autovalores fuera del bulk (media)"} value={cur ? num(cur.kept, 1) : '…'} />
          <Readout label={en ? "Ledoit–Wolf shrinkage $\\rho$" : "Contracción $\\rho$ de Ledoit-Wolf"} value={cur ? num(cur.shrink, 3) : '…'} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${Wa}fr) minmax(0, ${Wb}fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Minimum-variance portfolio risk / optimum (mean over ${REPS} samples)` : `Riesgo de la cartera de mínima varianza / óptimo (media de ${REPS} muestras)`)} />
          </div>
          <svg viewBox={`0 0 ${Wa} ${H}`} width={Wa} height={H} role="img" aria-label={en ? "Out-of-sample risk versus gamma" : "Riesgo fuera de muestra frente a gamma"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {logTicks(0.08, 16)
                .filter((t) => [0.1, 0.2, 0.5, 1, 2, 5, 10].includes(t.v))
                .map((t) => (
                  <g key={t.v}>
                    <line x1={mg.l} x2={Wa - mg.r} y1={ay(t.v)} y2={ay(t.v)} stroke={t.v === 1 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                    <text x={mg.l - 6} y={ay(t.v) + 3.8} textAnchor="end" style={TXT}>
                      {t.label}
                    </text>
                  </g>
                ))}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <text key={t} x={ax(t)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                  {t}
                </text>
              ))}
              <text x={(mg.l + Wa - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                γ = d/n
              </text>
            </g>
            <path d={theo((x) => 1 / (1 - x))} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="4 3" />
            <path d={theo((x) => 1 - x)} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="4 3" />
            <SvgText x={ax(0.62)} y={ay(1 / (1 - 0.62)) - 8} anchor="end" color="var(--ink-2)">
              1/(1−γ)
            </SvgText>
            <SvgText x={ax(0.62)} y={ay(1 - 0.62) + 16} anchor="end" color="var(--ink-2)">
              1−γ
            </SvgText>
            <line x1={ax(g)} x2={ax(g)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-5)" strokeWidth={1.25} />
            <path d={pts('ins')} fill="none" stroke={COL.muestral} strokeWidth={1.75} strokeDasharray="2 3" />
            {(['muestral', 'recorte', 'lw'] as const).map((k) => (
              <g key={k}>
                <path d={pts(k)} fill="none" stroke={COL[k]} strokeWidth={2} />
                {grid.map((a, i) => (a ? <circle key={i} cx={ax(a.g)} cy={ay(Math.min(16, a[k]))} r={i === idx ? 4.5 : 2.5} fill={COL[k]} /> : null))}
              </g>
            ))}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Sorted eigenvalues (one sample with $n = ${n}$)` : `Autovalores ordenados (una muestra con $n = ${n}$)`)} />
          </div>
          <svg viewBox={`0 0 ${Wb} ${H}`} width={Wb} height={H} role="img" aria-label={en ? "Spectra of true, sample and cleaned covariance matrices" : "Espectros de las covarianzas verdadera, muestral y limpiadas"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {logTicks(elo, ehi, true)
                .map((t) => (
                  <g key={t.v}>
                    <line x1={mg.l} x2={Wb - mg.r} y1={by(t.v)} y2={by(t.v)} stroke="var(--viz-grid)" />
                    <text x={mg.l - 6} y={by(t.v) + 3.8} textAnchor="end" style={TXT}>
                      {t.v >= 0.01 ? t.label : t.v.toExponential(0).replace('-', '−')}
                    </text>
                  </g>
                ))}
              {[1, 25, 50, 75, 100].map((t) => (
                <text key={t} x={bx(t)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                  {t}
                </text>
              ))}
              <text x={(mg.l + Wb - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                {en ? 'eigenvalue index' : 'índice del autovalor'}
              </text>
            </g>
            <path d={line(model.trueEig)} fill="none" stroke="var(--ink-2)" strokeWidth={2.5} />
            {one.eig && (
              <>
                <path d={line(one.eig.s)} fill="none" stroke={COL.muestral} strokeWidth={1.75} />
                <path d={line(one.eig.c)} fill="none" stroke={COL.recorte} strokeWidth={1.75} />
                <path d={line(one.eig.lw)} fill="none" stroke={COL.lw} strokeWidth={1.75} />
              </>
            )}
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "sample covariance (dotted: predicted risk)" : 'muestral (punteada: riesgo previsto)'), color: COL.muestral, kind: 'line' },
          { label: (en ? "eigenvalue clipping" : 'recorte de autovalores'), color: COL.recorte, kind: 'line' },
          { label: 'Ledoit-Wolf', color: COL.lw, kind: 'line' },
          { label: (en ? "sample covariance theory / true covariance" : 'teoría para la muestral / covarianza verdadera'), color: 'var(--ink-2)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
