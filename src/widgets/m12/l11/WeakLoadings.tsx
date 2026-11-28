import type { Locale } from '@/lib/i18n';
import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, symEig, covariance, gaussMatrix, mpEdges, bbpLimit, bbpOverlap, scaleOf, linearTicks, panelTitle, TXT, SvgText } from './lib';

/*
  Interactivo 3 de m12-l11: las cargas de un factor débil.
  Modelo explícito: x_i = sqrt(beta) f_i u + z_i en R^200, con f_i y z_ij normales estándar independientes y u el vector
  unitario que vale 1/sqrt(20) en las 20 variables de un «sector» (posiciones 80 a 99) y 0 fuera. Mismo ruido para todos
  los beta (solo cambia la escala de la señal). Se calcula el primer autovector v1 de la covarianza muestral, con el
  signo alineado con u, y se compara con las predicciones límite de la transición BBP.
*/

const D = 200;
const NMAX = 1000;
const SEC0 = 80;
const SEC = 20;
const INIT = { beta: 1.0, n: '400' as '200' | '400' | '1000' };

const Z = gaussMatrix(rng(4242), NMAX, D);
const Fv = gaussMatrix(rng(777), NMAX, 1);

function simulate(beta: number, n: number) {
  const X = new Float64Array(n * D);
  const a = Math.sqrt(beta / SEC);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < D; j++) X[i * D + j] = Z[i * D + j] + (j >= SEC0 && j < SEC0 + SEC ? a * Fv[i] : 0);
  const { values, vectors } = symEig(covariance(X, n, D), D, true);
  const V = vectors as Float64Array;
  const v = Array.from({ length: D }, (_, k) => V[k * D]);
  let dot = 0;
  for (let j = SEC0; j < SEC0 + SEC; j++) dot += v[j] / Math.sqrt(SEC);
  const sgn = dot < 0 ? -1 : 1;
  const vv = v.map((x) => sgn * x);
  const top = vv
    .map((x, j) => ({ x: Math.abs(x), j }))
    .sort((p, q) => q.x - p.x)
    .slice(0, SEC);
  const hits = top.filter((t) => t.j >= SEC0 && t.j < SEC0 + SEC).length;
  return { lam1: values[0], lam2: values[1], v: vv, ov: dot * dot, hits };
}

export default function WeakLoadings({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [beta, setBeta] = useState(INIT.beta);
  const [nS, setNS] = useState(INIT.n);
  const p = useDeferredValue({ beta, n: Number(nS) });
  const r = useMemo(() => simulate(p.beta, p.n), [p]);
  const g = D / p.n;
  const thr = Math.sqrt(g);
  const edge = mpEdges(g)[1];
  const pred = bbpLimit(p.beta, g);
  const ovPred = bbpOverlap(p.beta, g);

  const W = Math.max(260, w);
  const H = narrow ? 220 : 250;
  const mg = { l: 44, r: 10, t: 14, b: 30 };
  const lim = Math.max(0.3, ...r.v.map((x) => Math.abs(x))) * 1.08;
  const sx = scaleOf(0, D, mg.l, W - mg.r);
  const sy = scaleOf(-lim, lim, H - mg.b, mg.t);
  const bw = Math.max(1, sx(1) - sx(0) - 0.6);
  const uval = 1 / Math.sqrt(SEC);

  const reset = () => {
    setBeta(INIT.beta);
    setNS(INIT.n);
  };

  let msg: string;
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (p.beta <= thr) {
    msg = (en ? `$\\beta = ${num(p.beta, 2)} \\le \\sqrt\\gamma = ${num(thr, 2)}$, below threshold. The leading eigenvector is noise. Its largest loadings select variables at random, with ${r.hits} of the top 20 in the sector versus 2 expected by chance.` : `$\\beta = ${num(p.beta, 2)} \\le \\sqrt\\gamma = ${num(thr, 2)}$: por debajo del umbral. El primer autovector es ruido; sus cargas mayores caen en variables al azar (${r.hits} de las 20 mayores son del sector, frente a 2 esperadas por azar).`);
    tone = 'warn';
  } else if (ovPred < 0.6) {
    msg = (en ? `Just above threshold. $\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2 = ${num(r.ov, 2)}$ (limit ${num(ovPred, 2)}). The sector is visible, but the error of an individual loading is on the order of its value.` : `Por encima del umbral, pero cerca: $\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2 = ${num(r.ov, 2)}$ (límite ${num(ovPred, 2)}). El sector se adivina, pero cada carga individual lleva un error del mismo orden que su valor: no las interpretes una a una.`);
    tone = 'warn';
  } else {
    msg = (en ? `Strong factor. $\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2 = ${num(r.ov, 2)}$ (limit ${num(ovPred, 2)}). ${r.hits} of the top 20 loadings are in the sector. Individual loading errors are still of order $1/\\sqrt d$.` : `Factor fuerte: $\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2 = ${num(r.ov, 2)}$ (límite ${num(ovPred, 2)}). ${r.hits} de las 20 cargas mayores son del sector; aun así, cada carga individual lleva un error del orden de $1/\\sqrt d$.`);
    tone = 'good';
  }

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Raise $\\beta$ from 0 and watch the orange sector emerge. Then change $n$ and see how it moves the threshold $\\sqrt\\gamma$." : "Sube $\\beta$ desde 0 y mira cuándo emerge el sector naranja; luego cambia $n$ y comprueba que el umbral $\\sqrt\\gamma$ se mueve con él."}
      controls={
        <>
          <Slider label={en ? "Factor strength $\\beta$" : "Intensidad del factor $\\beta$"} value={beta} min={0} max={5} step={0.05} onChange={setBeta} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Segmented
            label={en ? "Observations $n$ (with $d = 200$)" : "Observaciones $n$ (con $d = 200$)"}
            value={nS}
            options={[
              { value: '200', label: '200' },
              { value: '400', label: '400' },
              { value: '1000', label: '1000' },
            ]}
            onChange={(v) => setNS(v as '200' | '400' | '1000')}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "BBP threshold $\\sqrt{\\gamma}$" : "Umbral BBP $\\sqrt{\\gamma}$"} value={num(thr, 3)} />
          <Readout label={en ? "$\\hat\\lambda_1$ (MP edge, BBP limit)" : "$\\hat\\lambda_1$ (borde MP, límite BBP)"} value={`${num(r.lam1, 2)}  (${num(edge, 2)}, ${pred === null ? (en ? "at the edge" : 'en el borde') : num(pred, 2)})`} />
          <Readout label={en ? "Measured $\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2$" : "$\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2$ medido"} value={num(r.ov, 3)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "BBP limit of $\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2$" : "$\\langle\\hat{\\vb{v}}_1, \\vb{u}\\rangle^2$ límite BBP"} value={num(ovPred, 3)} />
          <Readout label={en ? "Sector variables among the 20 largest loadings" : "Del sector entre las 20 cargas mayores"} value={(en ? `${r.hits} of 20` : `${r.hits} de 20`)} color="var(--viz-2)" />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "First eigenvector loadings $\\hat{\\vb{v}}_1$ across the 200 variables" : "Cargas del primer autovector $\\hat{\\vb{v}}_1$ en las 200 variables"} />
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "First principal component loadings compared with true loadings" : "Cargas del primer componente principal frente a las verdaderas"} style={{ display: 'block', maxWidth: '100%' }}>
          <g aria-hidden="true">
            {linearTicks(-lim, lim, 4).map((t) => (
              <g key={t.v}>
                <line x1={mg.l} x2={W - mg.r} y1={sy(t.v)} y2={sy(t.v)} stroke="var(--viz-grid)" />
                <text x={mg.l - 6} y={sy(t.v) + 3.8} textAnchor="end" style={TXT}>
                  {t.label}
                </text>
              </g>
            ))}
            {[0, 50, 100, 150, 200].map((t) => (
              <text key={t} x={sx(t)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                {t}
              </text>
            ))}
            <text x={(mg.l + W - mg.r) / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              variable j
            </text>
          </g>
          <rect x={sx(SEC0)} y={mg.t} width={sx(SEC0 + SEC) - sx(SEC0)} height={H - mg.b - mg.t} fill="var(--viz-2)" opacity={0.08} />
          {r.v.map((x, j) => {
            const inSec = j >= SEC0 && j < SEC0 + SEC;
            const y0 = sy(0);
            const y1 = sy(x);
            return <rect key={j} x={sx(j) + 0.3} y={Math.min(y0, y1)} width={bw} height={Math.max(0.5, Math.abs(y1 - y0))} fill={inSec ? 'var(--viz-2)' : 'var(--ink-3)'} opacity={inSec ? 0.95 : 0.7} />;
          })}
          <line x1={sx(SEC0)} x2={sx(SEC0 + SEC)} y1={sy(uval)} y2={sy(uval)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="4 3" />
          <line x1={mg.l} x2={W - mg.r} y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)" />
          <SvgText x={sx(SEC0 + SEC) + 4} y={sy(uval) + 4} color="var(--ink-2)">
            {'carga verdadera 1/√20'}
          </SvgText>
        </svg>
        <Legend
          items={[
            { label: (en ? "sector variables (nonzero $\\vb{u}$)" : 'variables del sector (donde $\\vb{u}$ no es nulo)'), color: 'var(--viz-2)', kind: 'area' },
            { label: (en ? "other variables (true loading 0)" : 'resto de variables (carga verdadera 0)'), color: 'var(--ink-3)', kind: 'area' },
            { label: (en ? "true loading $u_j = 1/\\sqrt{20}$" : 'carga verdadera $u_j = 1/\\sqrt{20}$'), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
