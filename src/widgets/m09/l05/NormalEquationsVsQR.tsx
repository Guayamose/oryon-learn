import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Segmented, Readout, Callout, RichText, Legend, useNarrow, type Vec2 } from '@/widgets/kit';
import { householderQR, applyQt, triuR, backSolve, svdJacobi, normalEq, cholesky, luSolve, sci, ClientOnly, type Mat } from './lib';
import { Y40 } from './data';

/*
  Interactivo 3 de m09-l05: ecuaciones normales frente a QR y SVD.
  Pregunta: ¿cuándo deja de servir resolver XᵀX c = Xᵀy y por qué cambiar la escala de t lo cambia todo?
  Datos: los 40 puntos de la celda «Una regresión que sale mal» (y = sin 2πs + ruido de 0.1, fichero data.ts).
  El lector elige el grado del polinomio (1 a 20) y la variable con la que se escriben los mismos polinomios:
  t = s ∈ [0, 1], t = 1 + s ∈ [1, 2] o t = 2s − 1 ∈ [−1, 1]. El espacio de modelos es el mismo en los tres casos
  (los polinomios de grado p), así que el ajuste exacto es la misma curva; solo cambia κ(X) de la matriz de
  Vandermonde. Se calculan en doble precisión las tres soluciones: ecuaciones normales con eliminación gaussiana
  (lo que hace np.linalg.solve; se informa de si Cholesky habría fallado), QR de Householder y SVD por Jacobi
  con el corte por defecto de np.linalg.lstsq (σ < ε·max(m, n)·σ₁).
*/

const S = Array.from({ length: 40 }, (_, i) => i / 39);
const DOMS = {
  '01': { label: 't ∈ [0, 1]', a: 0, b: 1 },
  '12': { label: 't ∈ [1, 2]', a: 1, b: 2 },
  c: { label: 't ∈ [−1, 1]', a: -1, b: 1 },
} as const;
type Dom = keyof typeof DOMS;
const C_NE = 'var(--viz-8)';
const C_QR = 'var(--viz-1)';
const C_SVD = 'var(--viz-3)';
const GRID = Array.from({ length: 301 }, (_, i) => i / 300);

const vander = (t: number[], p: number): Mat => t.map((x) => Array.from({ length: p + 1 }, (_, j) => x ** j));
const evalPoly = (c: number[], x: number) => c.reduceRight((acc, cj) => acc * x + cj, 0);

function solveAll(dom: Dom, p: number) {
  const { a, b } = DOMS[dom];
  const t = S.map((s) => a + (b - a) * s);
  const X = vander(t, p);
  const { G, h } = normalEq(X, Y40);
  const cholOk = cholesky(G) !== null;
  const cNE = luSolve(G, h);
  const H = householderQR(X);
  const cQR = backSolve(triuR(H), applyQt(H, Y40).slice(0, p + 1));
  const { s, U, V } = svdJacobi(X, true);
  const cut = 2 ** -52 * Math.max(40, p + 1) * s[0];
  const uty = (U as Mat)[0].map((_, j) => (U as Mat).reduce((acc, r, i) => acc + r[j] * Y40[i], 0));
  const cSVD = (V as Mat).map((row) => row.reduce((acc, vij, j) => acc + (s[j] > cut ? (vij * uty[j]) / s[j] : 0), 0));
  const rank = s.filter((x) => x > cut).length;
  const resid = (c: number[]) => Math.sqrt(t.reduce((acc, x, i) => acc + (evalPoly(c, x) - Y40[i]) ** 2, 0));
  const tg = GRID.map((g) => a + (b - a) * g);
  const curve = (c: number[]) => tg.map((x) => evalPoly(c, x));
  const fNE = curve(cNE);
  const fQR = curve(cQR);
  const fSVD = curve(cSVD);
  let dNE = 0;
  let dQR = 0;
  for (let i = 0; i < GRID.length; i++) {
    dNE = Math.max(dNE, Math.abs(fNE[i] - fSVD[i]));
    dQR = Math.max(dQR, Math.abs(fQR[i] - fSVD[i]));
  }
  const relDiff = (c: number[]) => Math.sqrt(c.reduce((acc, v, i) => acc + (v - cSVD[i]) ** 2, 0) / cSVD.reduce((acc, v) => acc + v * v, 0));
  return { kappa: s[0] / s[s.length - 1], cholOk, rank, fNE, fQR, fSVD, dNE, dQR, cNEdiff: relDiff(cNE), cQRdiff: relDiff(cQR), rNE: resid(cNE), rQR: resid(cQR), rSVD: resid(cSVD) };
}

const clip = (v: number) => Math.max(-3, Math.min(3, v));

function NormalEquationsVsQRInner({ locale }: { locale: 'es' | 'en' }) {
  const english = locale === 'en';
  const [deg, setDeg] = useState(9);
  const [dom, setDom] = useState<Dom>('12');
  const narrow = useNarrow();
  const r = useMemo(() => solveAll(dom, deg), [dom, deg]);
  const pts = (f: number[]): Vec2[] => GRID.map((g, i) => [g, clip(f[i])]);

  const k2u = r.kappa ** 2 * 2 ** -53;
  const k2uTex = sci(k2u).replace('×', '\\times');
  const worse = Math.round(100 * (r.rNE / r.rSVD - 1));
  const status = english
    ? k2u >= 1
      ? { tone: 'warn' as const, text: `$\\kappa(\\mat{X})^2 u \\approx ${k2uTex}$: $\\mat{X}\\T\\mat{X}$ is numerically singular. Cholesky ${r.cholOk ? 'completes, but by chance' : 'fails'}; the normal-equations curve differs by ${sci(r.dNE)} from the good one${worse > 0 ? ` and its residual is ${worse}% larger` : ''}.` }
      : r.dNE > 0.01
        ? { tone: 'warn' as const, text: `$\\kappa(\\mat{X})^2 u \\approx ${k2uTex}$: the normal equations have already lost almost all digits and the curve differs by ${sci(r.dNE)}.` }
        : { tone: 'good' as const, text: `$\\kappa(\\mat{X})^2 u \\approx ${k2uTex}$: all three curves visually coincide.` }
    : k2u >= 1
      ? { tone: 'warn' as const, text: `$\\kappa(\\mat{X})^2 u \\approx ${k2uTex}$: $\\mat{X}\\T\\mat{X}$ es numéricamente singular. Cholesky ${r.cholOk ? 'termina, pero por casualidad' : 'falla'}; la curva de las ecuaciones normales se separa ${sci(r.dNE)} de la buena${worse > 0 ? ` y su residuo es un ${worse} % mayor` : ''}.` }
      : r.dNE > 0.01
        ? { tone: 'warn' as const, text: `$\\kappa(\\mat{X})^2 u \\approx ${k2uTex}$: las ecuaciones normales ya pierden casi todas las cifras y la curva se separa ${sci(r.dNE)}.` }
        : { tone: 'good' as const, text: `$\\kappa(\\mat{X})^2 u \\approx ${k2uTex}$: las tres curvas coinciden a la vista.` };

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setDeg(9);
        setDom('12');
      }}
      hint={english ? 'Increase the degree and change variable t: the polynomials are the same, only their representation changes.' : 'Sube el grado y cambia la variable t: los polinomios son los mismos, solo cambia cómo se escriben.'}
      controls={
        <>
          <Slider label={english ? 'Polynomial degree' : 'Grado del polinomio'} value={deg} min={1} max={20} step={1} onChange={(v) => setDeg(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented label="Variable" value={dom} options={(Object.keys(DOMS) as Dom[]).map((k) => ({ value: k, label: DOMS[k].label }))} onChange={(v) => setDom(v as Dom)} />
        </>
      }
      readouts={
        <>
          <Readout label="$\kappa_2(\mat{X})$" value={sci(r.kappa)} />
          <Readout label="$\kappa_2(\mat{X}\T\mat{X}) = \kappa_2(\mat{X})^2$" value={sci(r.kappa ** 2)} emphasis />
          <Readout label={english ? 'Cholesky of $\\mat{X}\\T\\mat{X}$' : 'Cholesky de $\\mat{X}\\T\\mat{X}$'} value={r.cholOk ? (english ? 'works' : 'funciona') : (english ? 'fails' : 'falla')} />
          <Readout label={english ? 'Curve separation: normal equations · QR' : 'Separación de la curva: normales · QR'} value={`${sci(r.dNE)} · ${sci(r.dQR)}`} />
          <Readout label={english ? 'Relative coefficient difference from SVD: normal equations · QR' : 'Diferencia relativa de los coeficientes con SVD: normales · QR'} value={`${sci(r.cNEdiff)} · ${sci(r.cQRdiff)}`} />
          <Readout label={english ? '$\\norm{\\vb{r}}$ normal equations · QR · SVD' : '$\\norm{\\vb{r}}$ normales · QR · SVD'} value={`${r.rNE.toFixed(4)} · ${r.rQR.toFixed(4)} · ${r.rSVD.toFixed(4)}`} />
          {r.rank < deg + 1 && <Readout label={english ? 'Numerical rank (lstsq cutoff)' : 'Rango numérico (corte de lstsq)'} value={`${r.rank} ${english ? 'of' : 'de'} ${deg + 1}`} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.04, 1.04]} y={[-2.2, 2.2]} equal={false} height={narrow ? 260 : 340} grid="major" xStep={0.25} yStep={1} ticks ariaLabel={english ? 'Data and polynomials fitted by the three methods' : 'Datos y polinomios ajustados por los tres métodos'}>
        <Curve points={pts(r.fNE)} color={C_NE} width={3} />
        <Curve points={pts(r.fQR)} color={C_QR} width={2} />
        <Curve points={pts(r.fSVD)} color={C_SVD} width={2} dashed />
        {S.map((s, i) => (
          <PointMark key={i} at={[s, Y40[i]]} color="var(--ink-2)" r={3} />
        ))}
      </Plot>
      <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.1rem 0 0.3rem 0.25rem' }}>
        <RichText text={english ? `Horizontal axis: $s \\in [0, 1]$; the polynomial is written in $t = ${dom === '01' ? 's' : dom === '12' ? '1 + s' : '2s - 1'}$.` : `Eje horizontal: $s \\in [0, 1]$; el polinomio se escribe en $t = ${dom === '01' ? 's' : dom === '12' ? '1 + s' : '2s - 1'}$.`} />
      </div>
      <Legend
        items={[
          { label: english ? 'normal equations' : 'ecuaciones normales', color: C_NE, kind: 'line' },
          { label: english ? 'Householder QR' : 'QR de Householder', color: C_QR, kind: 'line' },
          { label: 'SVD (lstsq)', color: C_SVD, kind: 'dash' },
          { label: english ? 'data' : 'datos', color: 'var(--ink-2)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}

export default function NormalEquationsVsQR({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return (
    <ClientOnly minHeight={600}>
      <NormalEquationsVsQRInner locale={locale} />
    </ClientOnly>
  );
}
