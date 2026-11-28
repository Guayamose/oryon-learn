import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, RichText, LineChart, useNarrow, rng, num } from '@/widgets/kit';
import { makeSketch, qr, solveUpper, solveUpperT, matvec, matTvec, lsqr, norm, singularValues, randOrth, zeros, gaussVec, sketchFlops, pow10, sci, type Mat, type SketchKind, useMounted } from './lib';

/*
  Interactivo 2 de m09-l26: mínimos cuadrados con sketching.
  Pregunta: ¿por qué sketch-and-solve se queda en un error fijo y sketch-and-precondition llega a la precisión de QR?
  Problema explícito: A = U diag(s) Vᵀ de 2048 × 64 con valores singulares logarítmicos de 1 a 1/κ, solución x*
  gaussiana y b = Ax* + r con r ortogonal al rango de A y ‖r‖ = 10⁻³‖Ax*‖, así que x* es la solución exacta.
  Con «coherente», 32 columnas de U son vectores canónicos: 32 filas de A tienen influencia (leverage) 1.
  n = 64 es mayor que el número de iteraciones que importa, así que LSQR no gana por terminación finita (en
  aritmética exacta acabaría en n pasos): lo que se ve es la velocidad que da el condicionamiento.
  Se aplican cuatro sketches de d filas y se comparan: QR de Householder completo, sketch-and-solve
  (resolver min ‖S(Ax − b)‖) y LSQR sobre AR⁻¹ con R de la QR de SA, arrancando de 0 o de la solución sketch-and-solve.
*/

const M = 2048;
const N = 64;
const ITERS = 60;
const DMULT = [1.25, 1.5, 2, 3, 4, 6, 8, 12, 16];
const KIND_NAME: Record<SketchKind, string> = { gauss: 'gaussiano', srht: 'SRHT', count: 'CountSketch', unif: 'uniforme' };

function problem(kappa: number, coherent: boolean) {
  const r = rng(11);
  let U: Mat;
  if (coherent) {
    const B = zeros(M, N);
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) B.a[i * N + j] = j < N / 2 ? (i === j ? 1 : 0) : r.normal();
    U = qr(B).Q;
  } else U = randOrth(M, N, r);
  const V = randOrth(N, N, r);
  const s = Array.from({ length: N }, (_, j) => kappa ** (-j / (N - 1)));
  const A = zeros(M, N);
  for (let i = 0; i < M; i++)
    for (let j = 0; j < N; j++) {
      let t = 0;
      for (let k = 0; k < N; k++) t += U.a[i * N + k] * s[k] * V.a[j * N + k];
      A.a[i * N + j] = t;
    }
  const x = gaussVec(N, r);
  const Ax = matvec(A, x);
  const z = gaussVec(M, r);
  const c = matTvec(U, z);
  const Uc = matvec(U, c);
  const res = z.map((v, i) => v - Uc[i]);
  const sc = (1e-3 * norm(Ax)) / norm(res);
  const b = Ax.map((v, i) => v + sc * res[i]);
  // QR de Householder de A: la referencia clásica
  const { Q, R } = qr(A);
  const xqr = solveUpper(R, matTvec(Q, b));
  return { A, b, x, xqr, RA: R };
}

const relErr = (y: ArrayLike<number>, x: Float64Array) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (y[i] - x[i]) ** 2;
  return Math.sqrt(s) / norm(x);
};

function SketchLeastSquaresInner({ locale }: { locale: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [kind, setKind] = useState<SketchKind>('srht');
  const [di, setDi] = useState(4);
  const [kexp, setKexp] = useState<'2' | '6'>('2');
  const [coherent, setCoherent] = useState(false);
  const [seed, setSeed] = useState(1);
  const narrow = useNarrow();
  const d = Math.round(DMULT[di] * N);
  const kappa = kexp === '2' ? 1e2 : 1e6;

  const P = useMemo(() => problem(kappa, coherent), [kappa, coherent]);

  const out = useMemo(() => {
    const { A, b, x, xqr, RA } = P;
    const S = makeSketch(kind, M, d, rng(500 + seed));
    const Ab = zeros(M, N + 1);
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < N; j++) Ab.a[i * (N + 1) + j] = A.a[i * N + j];
      Ab.a[i * (N + 1) + N] = b[i];
    }
    const SAb = S(Ab);
    const SA = zeros(d, N);
    const Sb = new Float64Array(d);
    for (let i = 0; i < d; i++) {
      for (let j = 0; j < N; j++) SA.a[i * N + j] = SAb.a[i * (N + 1) + j];
      Sb[i] = SAb.a[i * (N + 1) + N];
    }
    const { Q, R } = qr(SA);
    let rmax = 0;
    let rmin = Infinity;
    for (let i = 0; i < N; i++) {
      const v = Math.abs(R.a[i * N + i]);
      rmax = Math.max(rmax, v);
      rmin = Math.min(rmin, v);
    }
    const singular = !(rmin > 1e-10 * rmax);
    const errQR = relErr(xqr, x);
    const series: { cold: [number, number][]; warm: [number, number][]; plain: [number, number][] } = { cold: [], warm: [], plain: [] };
    // LSQR sin precondicionar
    lsqr((v) => matvec(A, v), (u) => matTvec(A, u), b, N, ITERS, (k, y) => series.plain.push([k, Math.max(relErr(y, x), 1e-17)]));
    if (singular) return { singular, errQR, series, errSS: Infinity, kPre: Infinity, rate: NaN, itsTo: null as number | null, coldEnd: NaN, warmEnd: NaN };
    const xss = solveUpper(R, matTvec(Q, Sb));
    const errSS = relErr(xss, x);
    const mv = (v: Float64Array) => matvec(A, solveUpper(R, v));
    const rmv = (u: Float64Array) => solveUpperT(R, matTvec(A, u));
    lsqr(mv, rmv, b, N, ITERS, (k, y) => series.cold.push([k, Math.max(relErr(solveUpper(R, y), x), 1e-17)]));
    // arranque en caliente (Rokhlin y Tygert): se resuelve para la corrección desde x_ss
    const Axss = matvec(A, xss);
    const b2 = b.map((v, i) => v - Axss[i]);
    lsqr(mv, rmv, b2, N, ITERS, (k, y) => {
      const z = solveUpper(R, y);
      series.warm.push([k, Math.max(relErr(xss.map((v, i) => v + z[i]), x), 1e-17)]);
    });
    // condicionamiento de A R⁻¹: como A = Q_A R_A, sus valores singulares son los de R_A R⁻¹ (n × n)
    const AR = zeros(N, N);
    for (let j = 0; j < N; j++) {
      const e = new Float64Array(N);
      e[j] = 1;
      const c = matvec(RA, solveUpper(R, e));
      for (let i = 0; i < N; i++) AR.a[i * N + j] = c[i];
    }
    const sv = singularValues(AR);
    const kPre = sv[0] / sv[N - 1];
    const rate = (kPre - 1) / (kPre + 1);
    const hit = series.cold.find((p) => p[1] <= 2 * errQR);
    const coldEnd = series.cold[series.cold.length - 1][1];
    const warmEnd = series.warm[series.warm.length - 1][1];
    return { singular, errQR, series, errSS, kPre, rate, itsTo: hit ? hit[0] : null, coldEnd, warmEnd };
  }, [P, kind, d, seed]);

  const flQR = 2 * M * N * N - (2 * N ** 3) / 3;
  const flSk = sketchFlops(kind, M, N + 1, d);
  const its = out.itsTo ?? ITERS;
  const flSP = flSk + 2 * d * N * N + its * (4 * M * N + 2 * N * N);
  const floorY = 1e-17;
  const series = [
    { name: t("sketch-and-precondition (desde 0)", "sketch-and-precondition (from 0)"), points: out.series.cold, color: 'var(--viz-1)' },
    { name: t("sketch-and-precondition (desde sketch-and-solve)", "sketch-and-precondition (from sketch-and-solve)"), points: out.series.warm, color: 'var(--viz-3)', dashed: true },
    { name: t("LSQR sin precondicionar", "Unpreconditioned LSQR"), points: out.series.plain, color: 'var(--ink-3)' },
    ...(Number.isFinite(out.errSS)
      ? [{ name: 'sketch-and-solve', points: [[0, out.errSS], [ITERS, out.errSS]] as [number, number][], color: 'var(--viz-2)', dashed: true }]
      : []),
    { name: t("QR de Householder", "Householder QR"), points: [[0, out.errQR], [ITERS, out.errQR]] as [number, number][], color: 'var(--viz-8)', dashed: true },
  ];

  const status = out.singular
    ? { tone: 'warn' as const, text: t('El sketch ha perdido dimensiones del rango de $\\mat{A}$: $\\mat{S}\\mat{A}$ tiene rango deficiente y $\\mat{R}$ es singular. No es un embebimiento del subespacio.', 'The sketch lost dimensions of the range of $\\mat{A}$: $\\mat{S}\\mat{A}$ is rank deficient and $\\mat{R}$ is singular. It is not a subspace embedding.') }
    : out.kPre > 50
      ? { tone: 'warn' as const, text: t(`$\\kappa(\\mat{A}\\mat{R}^{-1}) \\approx ${num(out.kPre, 0)}$: el sketch distorsiona mucho y LSQR converge despacio.`, `$\\kappa(\\mat{A}\\mat{R}^{-1}) \\approx ${num(out.kPre, 0)}$: the sketch distorts substantially and LSQR converges slowly.`) }
      : kexp === '6' && out.coldEnd > 3 * out.errQR
        ? { tone: 'info' as const, text: t(`Con $\\kappa = 10^6$, LSQR precondicionado desde cero se estanca en ${sci(out.coldEnd)}, ${num(out.coldEnd / out.errQR, 0)} veces el error de QR; desde la solución sketch-and-solve llega a ${sci(out.warmEnd)}. Es la inestabilidad que analizan Meier y coautores (2023).`, `With $\\kappa = 10^6$, preconditioned LSQR from zero stalls at ${sci(out.coldEnd)}, ${num(out.coldEnd / out.errQR, 0)} times QR error; from sketch-and-solve it reaches ${sci(out.warmEnd)}. This instability is analyzed by Meier and coauthors (2023).`) }
        : kexp === '2'
          ? { tone: 'good' as const, text: t(`LSQR sin precondicionar se queda en ${sci(out.series.plain[out.series.plain.length - 1][1])} tras ${ITERS} iteraciones; sobre $\\mat{A}\\mat{R}^{-1}$ gana un factor ${num(out.rate, 2)} por iteración, como predice la cota.`, `Unpreconditioned LSQR remains at ${sci(out.series.plain[out.series.plain.length - 1][1])} after ${ITERS} iterations; on $\\mat{A}\\mat{R}^{-1}$ it gains a factor ${num(out.rate, 2)} per iteration, as predicted by the bound.`) }
          : null;

  return (
    <Widget locale={locale}
      onReset={() => {
        setKind('srht');
        setDi(4);
        setKexp('2');
        setCoherent(false);
        setSeed(1);
      }}
      hint={t("Cambia el tipo y el tamaño $d$ del sketch. La línea naranja (sketch-and-solve) no baja con las iteraciones: su error lo fija el sketch.", "Change sketch type and size $d$. The orange line (sketch-and-solve) does not fall with iterations: its error is set by the sketch.")}
      controls={
        <>
          <Segmented label="Sketch" value={kind} options={(Object.keys(KIND_NAME) as SketchKind[]).map((v) => ({ value: v, label: locale === 'en' ? ({ gauss: 'Gaussian', srht: 'SRHT', count: 'CountSketch', unif: 'uniform' } as const)[v] : KIND_NAME[v] }))} onChange={setKind} />
          <Slider label={t("Filas del sketch $d$", "Sketch rows $d$")} value={di} min={0} max={DMULT.length - 1} step={1} onChange={setDi} format={(v) => `${Math.round(DMULT[v] * N)} = ${DMULT[v]} n`} />
          <Segmented label="$\kappa(\mat{A})$" value={kexp} options={[{ value: '2', label: '$10^2$' }, { value: '6', label: '$10^6$' }]} onChange={setKexp} />
          <Toggle label={t(`Matriz coherente (${N / 2} filas con influencia 1)`, `Coherent matrix (${N / 2} rows with leverage 1)`)} checked={coherent} onChange={setCoherent} />
          <Button onClick={() => setSeed((s) => s + 1)}>{t("Otro sketch", "Another sketch")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$\kappa(\mat{A}\mat{R}^{-1})$" value={out.singular ? '∞' : num(out.kPre, 2)} emphasis />
          <Readout label={t("Razón predicha $(\\kappa - 1)/(\\kappa + 1)$ por iteración", "Predicted ratio $(\\kappa - 1)/(\\kappa + 1)$ per iteration")} value={out.singular ? '1' : num(out.rate, 3)} />
          <Readout label={t("Error de sketch-and-solve", "Sketch-and-solve error")} value={sci(out.errSS)} color="var(--viz-2)" />
          <Readout label={t("Error de QR completo", "Full QR error")} value={sci(out.errQR)} color="var(--viz-8)" />
          <Readout label={t("Iteraciones de LSQR hasta el nivel de QR", "LSQR iterations to QR level")} value={out.singular ? t("no converge", "does not converge") : out.itsTo === null ? t(`más de ${ITERS}`, `more than ${ITERS}`) : String(out.itsTo)} />
          <Readout label={t("Flops (modelo): sketch-and-precondition / QR", "Flops (model): sketch-and-precondition / QR")} value={out.singular ? t("no aplica", "not applicable") : num(flSP / flQR, 2)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <LineChart
        height={narrow ? 260 : 330}
        series={series}
        x={{ label: t("iteración de LSQR", "LSQR iteration"), domain: [0, ITERS] }}
        y={{ label: '‖x̂ − x*‖ / ‖x*‖', log: true, format: pow10, domain: [floorY, 1e3] }}
      />
      <p style={{ margin: '0.3rem 0 0', font: '400 0.78rem var(--font-sans)', color: 'var(--ink-3)' }}>
        <RichText text={t(`$\\mat{A}$ de $${M} \\times ${N}$, residuo óptimo $\\|\\vb{r}^*\\| = 10^{-3}\\|\\mat{A}\\vb{x}^*\\|$. Sketch de $d = ${d}$ filas aplicado a $[\\mat{A}\\;\\vb{b}]$.`, `$\\mat{A}$ of $${M} \\times ${N}$, optimal residual $\\|\\vb{r}^*\\| = 10^{-3}\\|\\mat{A}\\vb{x}^*\\|$. Sketch with $d = ${d}$ rows applied to $[\\mat{A}\\;\\vb{b}]$.`)} />
      </p>
    </Widget>
  );
}

export default function SketchLeastSquares({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <SketchLeastSquaresInner locale={locale} /> : <div style={{ minHeight: 700 }} aria-busy="true" />;
}
