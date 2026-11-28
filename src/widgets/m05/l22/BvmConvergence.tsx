import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, RichText, Callout, Player, useStepper, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, areaPath, f2, sci, pow10, grid, normalizeLog, gridQuantile, tvDistance, logGammaPdf, logNormPdf, lgamma, poissonDraw, Phi } from './lib';

/*
  Interactivo 3 de m05-l22: el posterior se vuelve normal (o no).
  Pregunta: ¿cuándo se parece el posterior a N(θ̂, I(θ̂)⁻¹/n), y qué pasa cuando no se cumplen las hipótesis?
  Un único flujo de datos con semilla; el reproductor recorre n = 1, 2, 3, 4, 6, 8, ..., 2048 (factor √2).
  En cada paso: arriba, el posterior exacto, la normal de Bernstein-von Mises y el valor verdadero, con el
  intervalo de credibilidad central al 95 %; abajo, la distancia de variación total entre ambos en escala log-log.
  Casos: Poisson regular (prior débil o fuerte y desplazado), parámetro en la frontera (μ ≥ 0 con μ₀ = 0),
  modelo no regular (uniforme en (0, θ)) y dimensión creciente (ψ = media de θᵢ² con un θᵢ nuevo por dato).
*/

type Case = 'poisson' | 'frontera' | 'noregular' | 'dimension';
type PriorK = 'debil' | 'fuerte';
const NS = Array.from(new Set(Array.from({ length: 23 }, (_, i) => Math.round(2 ** (i / 2)))));
const NMAX = NS[NS.length - 1];
const LAM0 = 3;
const C_POST = 'var(--viz-1)';
const C_BVM = 'var(--viz-2)';
const C_TRUE = 'var(--ink)';
const C_TV = 'var(--viz-5)';
const G = 900;

interface Step {
  n: number;
  xs: Float64Array;
  post: Float64Array;
  bvm: Float64Array;
  tv: number;
  lo: number;
  hi: number;
  center: number;
  sdPost: number;
  sdBvm: number;
  truth: number;
  view: [number, number];
}

/** log-densidad de ψ = T/n con T ~ χ² no centrada (k = n, λ), en toda una rejilla (constantes por término precalculadas) */
function logPsiDensity(xs: Float64Array, n: number, lam: number): Float64Array {
  const mu = lam / 2;
  const sd = Math.sqrt(Math.max(mu, 1));
  const j0 = Math.max(0, Math.floor(mu - 8 * sd));
  const j1 = Math.ceil(mu + 8 * sd);
  const J = j1 - j0 + 1;
  const a = new Float64Array(J);
  const c = new Float64Array(J);
  for (let t = 0; t < J; t++) {
    const j = j0 + t;
    const df = n + 2 * j;
    a[t] = df / 2 - 1;
    c[t] = (mu > 0 ? -mu + j * Math.log(mu) - lgamma(j + 1) : j === 0 ? 0 : -Infinity) - (df / 2) * Math.LN2 - lgamma(df / 2);
  }
  const out = new Float64Array(xs.length);
  const terms = new Float64Array(J);
  for (let i = 0; i < xs.length; i++) {
    const T = n * xs[i];
    if (T <= 0) {
      out[i] = -Infinity;
      continue;
    }
    const lt = Math.log(T);
    let mx = -Infinity;
    for (let t = 0; t < J; t++) {
      const v = c[t] + a[t] * lt - T / 2;
      terms[t] = v;
      if (v > mx) mx = v;
    }
    let s = 0;
    for (let t = 0; t < J; t++) s += Math.exp(terms[t] - mx);
    out[i] = mx + Math.log(s) + Math.log(n);
  }
  return out;
}

function buildSteps(kase: Case, prior: PriorK): Step[] {
  const g = rng(kase === 'poisson' ? 2207 : kase === 'frontera' ? 4111 : kase === 'noregular' ? 913 : 5521);
  // flujo de datos y estadísticos acumulados
  const data = new Float64Array(NMAX);
  const theta = new Float64Array(NMAX);
  for (let i = 0; i < NMAX; i++) {
    if (kase === 'poisson') data[i] = poissonDraw(LAM0, g);
    else if (kase === 'frontera') data[i] = g.normal();
    else if (kase === 'noregular') data[i] = g.uniform();
    else {
      theta[i] = g.normal();
      data[i] = theta[i] + g.normal();
    }
  }
  const [a0, b0] = prior === 'debil' ? [1, 0.1] : [40, 40];
  const out: Step[] = [];
  let S = 0;
  let S2 = 0;
  let T2 = 0;
  let M = 0;
  let done = 0;
  for (const n of NS) {
    for (; done < n; done++) {
      S += data[done];
      S2 += data[done] * data[done];
      T2 += theta[done] * theta[done];
      M = Math.max(M, data[done]);
    }
    let center = 0;
    let sdPost = 1;
    let mB = 0;
    let sB = 1;
    let truth = 0;
    let logPost: (xs: Float64Array) => Float64Array;
    if (kase === 'poisson') {
      const al = a0 + S;
      const be = b0 + n;
      center = al / be;
      sdPost = Math.sqrt(al) / be;
      mB = S / n;
      sB = Math.sqrt(Math.max(mB, 1e-9) / n);
      truth = LAM0;
      logPost = (xs) => Float64Array.from(xs, (x) => (x > 0 ? logGammaPdf(x, al, be) : -Infinity));
    } else if (kase === 'frontera') {
      const xb = S / n;
      const s = 1 / Math.sqrt(n);
      // media y desviación de la normal truncada a [0, ∞)
      const al = -xb / s;
      const Z = Math.max(1e-300, 1 - Phi(al));
      const lam = Math.exp(-0.5 * al * al) / Math.sqrt(2 * Math.PI) / Z;
      center = xb + s * lam;
      sdPost = s * Math.sqrt(Math.max(1e-6, 1 + al * lam - lam * lam));
      mB = Math.max(0, xb);
      sB = s;
      truth = 0;
      logPost = (xs) => Float64Array.from(xs, (x) => (x >= 0 ? logNormPdf(x, xb, s) : -Infinity));
    } else if (kase === 'noregular') {
      center = (n * M) / (n - 1 || 1);
      // desviación típica de la Pareto(M, n); para dibujar basta con su orden, M/n, si n ≤ 2 (varianza infinita)
      sdPost = n > 2 ? M * Math.sqrt(n / ((n - 1) * (n - 1) * (n - 2))) : M / n;
      mB = M;
      sB = M / Math.sqrt(n);
      truth = 1;
      logPost = (xs) => Float64Array.from(xs, (x) => (x >= M ? Math.log(n) + n * Math.log(M) - (n + 1) * Math.log(x) : -Infinity));
    } else {
      const lam = S2;
      center = S2 / n + 1;
      sdPost = Math.sqrt(2 * n + 4 * S2) / n;
      mB = S2 / n;
      sB = Math.sqrt((4 * S2) / n) / Math.sqrt(n);
      truth = T2 / n;
      logPost = (xs) => logPsiDensity(xs, n, lam);
    }
    // rejilla común que cubre bien las dos densidades
    let lo = Math.min(center - 7 * sdPost, mB - 7 * sB);
    let hi = Math.max(center + 9 * sdPost, mB + 7 * sB);
    if (kase === 'noregular') {
      lo = Math.min(M, mB - 7 * sB);
      hi = Math.max(M * 1.05, M + 12 * sdPost, mB + 7 * sB);
    }
    const xs = grid(lo, hi, G);
    const post = normalizeLog(xs, logPost(xs));
    const bvm = normalizeLog(
      xs,
      Float64Array.from(xs, (x) => logNormPdf(x, mB, sB)),
    );
    const tv = tvDistance(xs, post, bvm);
    // ventana de dibujo: lo que pesan las dos densidades
    const vlo = Math.min(gridQuantile(xs, post, 0.0005), mB - 3.6 * sB);
    const vhi = Math.max(gridQuantile(xs, post, 0.9995), mB + 3.6 * sB);
    const pad = 0.08 * (vhi - vlo);
    out.push({
      n,
      xs,
      post,
      bvm,
      tv,
      lo: gridQuantile(xs, post, 0.025),
      hi: gridQuantile(xs, post, 0.975),
      center,
      sdPost,
      sdBvm: sB,
      truth,
      view: [vlo - pad, vhi + pad],
    });
  }
  return out;
}

const CASES: { value: Case; label: string }[] = [
  { value: 'poisson', label: 'Poisson (regular)' },
  { value: 'frontera', label: 'frontera' },
  { value: 'noregular', label: 'no regular' },
  { value: 'dimension', label: 'dimensión creciente' },
];

const PARAM: Record<Case, string> = { poisson: 'λ', frontera: 'μ', noregular: 'θ', dimension: 'ψ' };

export default function BvmConvergence({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [kase, setKase] = useState<Case>('poisson');
  const [prior, setPrior] = useState<PriorK>('debil');
  const stepper = useStepper(NS.length, { interval: 650, startAtEnd: true });
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const steps = useMemo(() => buildSteps(kase, prior), [kase, prior]);
  const s = steps[Math.min(stepper.step, steps.length - 1)];
  const covers = s.truth >= s.lo && s.truth <= s.hi;

  /* panel A */
  const hA = narrow ? 230 : 270;
  const mA = { l: 14, r: 12, t: 14, b: 50 };
  const [v0, v1] = s.view;
  const sxA = scaleOf(v0, v1, mA.l, wA - mA.r);
  let ymax = 0;
  let bvmMax = 0;
  let peak = 0;
  let peakX = v0;
  for (let i = 0; i < s.xs.length; i++)
    if (s.xs[i] >= v0 && s.xs[i] <= v1) {
      ymax = Math.max(ymax, s.post[i], s.bvm[i]);
      bvmMax = Math.max(bvmMax, s.bvm[i]);
      if (s.post[i] > peak) {
        peak = s.post[i];
        peakX = s.xs[i];
      }
    }
  // en el modelo no regular el pico del posterior es cientos de veces más alto que la normal: se recorta para que la normal se vea
  const clipped = kase === 'noregular' && ymax > 4 * bvmMax;
  if (clipped) ymax = 4 * bvmMax;
  ymax *= 1.1;
  const syA = scaleOf(0, ymax || 1, hA - mA.b, mA.t);
  const truthIn = s.truth >= v0 && s.truth <= v1;
  const ciY = hA - mA.b + 30;

  /* panel B: log10 TV frente a log10 n */
  const hB = narrow ? 200 : 270;
  const mB = { l: 40, r: 10, t: 12, b: 34 };
  const LX = Math.log10(NMAX);
  const sxB = scaleOf(0, LX, mB.l, wB - mB.r);
  const syB = scaleOf(-3, 0, hB - mB.b, mB.t);
  const ltv = (v: number) => Math.log10(Math.max(1e-3, v));
  const shown = steps.slice(0, stepper.step + 1);
  const ref0 = steps[4];
  const refLine = { xs: [Math.log10(ref0.n), LX], ys: [ltv(ref0.tv), ltv(ref0.tv) - 0.5 * (LX - Math.log10(ref0.n))] };

  const p = PARAM[kase];
  const msg = (() => {
    if (kase === 'poisson')
      return prior === 'debil'
        ? `Modelo regular de dimensión fija: la distancia de variación total cae como $1/\\sqrt{n}$ (la pendiente punteada), que es el orden de la asimetría que le queda a la gamma. Con $n = ${s.n}$, TV = ${sci(s.tv, 2)}.`
        : `El prior $\\mathrm{Gamma}(40, 40)$ pesa como 40 observaciones ficticias de media 1, lejos de $\\lambda_0 = 3$. Desplaza la media posterior en unos $80/(n + 40) = ${sci(80 / (s.n + 40), 2)}$, que con $n = ${s.n}$ son ${f2(80 / (s.n + 40) / s.sdPost, 1)} desviaciones posteriores. El sesgo es $\\bigO(1/n)$ y la anchura $\\bigO(1/\\sqrt{n})$: la TV acaba cayendo como $1/\\sqrt{n}$, pero solo cuando $n$ es grande frente a $80^2/3$.`;
    if (kase === 'frontera')
      return `$\\mu_0 = 0$ está en el borde de $\\Theta = [0, \\infty)$. El posterior es una normal truncada en 0 cuya forma depende de $\\sqrt{n}\\,\\bar x$, que es $\\Normal(0, 1)$ para todo $n$: la TV no tiende a 0. Cuando $\\bar x < 0$, el EMV es 0 y la TV es al menos $\\tfrac12$ (la normal pone la mitad de su masa donde el posterior no tiene ninguna). Y el intervalo central nunca contiene el 0.`;
    if (kase === 'noregular')
      return `El soporte depende de $\\theta$: el posterior es una Pareto pegada a $M = \\max_i x_i$ y su anchura cae como $1/n$, no como $1/\\sqrt{n}$. La normal que sugiere la fórmula ingenua $I(\\theta) = 1/\\theta^2$ es $\\sqrt{n}$ veces demasiado ancha: TV $\\to 1$. El posterior es correcto, solo que no es normal.`;
    return `Cada dato trae un parámetro nuevo $\\theta_i$. Con prior plano, $\\E[\\psi \\given x] = \\overline{x^2} + 1 \\approx \\psi_0 + 2$, mientras su anchura cae como $1/\\sqrt{n}$: el posterior se concentra con seguridad en el sitio equivocado y el intervalo al 95 % ${covers ? 'aún cubre' : 'ya no cubre'} $\\psi_0$. La normal centrada en el EMV ($\\overline{x^2} \\approx \\psi_0 + 1$) tampoco.`;
  })();
  const msgEn = kase === 'poisson'
    ? prior === 'debil'
      ? `Regular fixed-dimensional model: total variation distance falls like $1/\\sqrt{n}$ (the dotted slope), the order of the gamma's remaining asymmetry. With $n = ${s.n}$, TV = ${sci(s.tv, 2)}.`
      : `The $\\mathrm{Gamma}(40, 40)$ prior weighs as 40 fictitious observations with mean 1, far from $\\lambda_0 = 3$. It shifts the posterior mean by about $80/(n + 40) = ${sci(80 / (s.n + 40), 2)}$, or ${f2(80 / (s.n + 40) / s.sdPost, 1)} posterior standard deviations at $n = ${s.n}$. Bias is $\\bigO(1/n)$ and width $\\bigO(1/\\sqrt{n})$: TV eventually falls like $1/\\sqrt{n}$, but only when $n$ is large compared with $80^2/3$.`
    : kase === 'frontera'
      ? `$\\mu_0 = 0$ is on the boundary of $\\Theta = [0, \\infty)$. The posterior is a normal truncated at 0 whose shape depends on $\\sqrt{n}\\,\\bar x$, which is $\\Normal(0, 1)$ for every $n$: TV does not tend to 0. When $\\bar x < 0$, the MLE is 0 and TV is at least $\\tfrac12$ (the normal places half its mass where the posterior has none). The central interval never contains 0.`
      : kase === 'noregular'
        ? `The support depends on $\\theta$: the posterior is a Pareto concentrated near $M = \\max_i x_i$ and its width falls like $1/n$, not $1/\\sqrt{n}$. The normal suggested by the naive formula $I(\\theta) = 1/\\theta^2$ is $\\sqrt{n}$ times too wide: TV $\\to 1$. The posterior is correct, just not normal.`
        : `Each observation brings a new parameter $\\theta_i$. With a flat prior, $\\E[\\psi \\given x] = \\overline{x^2} + 1 \\approx \\psi_0 + 2$, while its width falls like $1/\\sqrt{n}$: the posterior confidently concentrates in the wrong place and the 95% interval ${covers ? 'still covers' : 'no longer covers'} $\\psi_0$. The normal centered at the MLE ($\\overline{x^2} \\approx \\psi_0 + 1$) does not either.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setKase('poisson');
        setPrior('debil');
        stepper.setPlaying(false);
        stepper.setStep(NS.length - 1);
      }}
      hint={en ? 'Press play to see $n$ grow from 1 to 2048. Compare the blue curve (exact posterior) with the orange one (Bernstein–von Mises normal) and inspect the slope of the total variation trace.' : 'Pulsa reproducir para ver crecer $n$ de 1 a 2048. Compara la curva azul (posterior exacto) con la naranja (normal de Bernstein-von Mises) y mira la pendiente de la traza de la variación total.'}
      controls={
        <>
          <Segmented label={en ? 'Model' : 'Modelo'} value={kase} options={CASES.map((c) => ({ ...c, label: en ? ({ poisson: 'Poisson (regular)', frontera: 'boundary', noregular: 'nonregular', dimension: 'growing dimension' } as Record<Case, string>)[c.value] : c.label }))} onChange={setKase} />
          {kase === 'poisson' && (
            <Segmented
              label={en ? 'Prior for $\\lambda$' : 'Prior de $\\lambda$'}
              value={prior}
              options={[
                { value: 'debil', label: en ? 'weak: Gamma(1, 0.1)' : 'débil: Gamma(1, 0.1)' },
                { value: 'fuerte', label: en ? 'strong and shifted: Gamma(40, 40)' : 'fuerte y desplazado: Gamma(40, 40)' },
              ]}
              onChange={setPrior}
            />
          )}
          <Player locale={locale} stepper={stepper} label={(k) => `n = ${NS[k]}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={String(s.n)} />
          <Readout label={en ? 'Total variation between posterior and normal' : 'Variación total entre posterior y normal'} value={sci(s.tv, 2)} color={C_TV} emphasis />
          <Readout label={en ? 'Posterior standard deviation | normal standard deviation' : 'Desviación típica posterior | de la normal'} value={`${kase === 'noregular' && s.n <= 2 ? '∞' : sci(s.sdPost, 2)} | ${sci(s.sdBvm, 2)}`} />
          <Readout label={en ? `95% interval for ${p} | true value` : `Intervalo al 95 % para ${p} | valor verdadero`} value={`[${sci(s.lo, 3)}, ${sci(s.hi, 3)}] | ${sci(s.truth, 3)}`} />
          <Readout label={en ? 'Does it cover?' : '¿Lo cubre?'} value={covers ? (en ? 'yes' : 'sí') : 'no'} emphasis={!covers} />
          <Callout tone={s.tv < 0.05 ? 'good' : kase === 'poisson' ? 'info' : 'warn'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }} ref={refA}>
          <div style={panelTitle}>
            <RichText text={en ? `Posterior of $${p === 'λ' ? '\\lambda' : p === 'μ' ? '\\mu' : p === 'θ' ? '\\theta' : '\\psi'}$ with $n = ${s.n}$ (window adjusts automatically)` : `Posterior de $${p === 'λ' ? '\\lambda' : p === 'μ' ? '\\mu' : p === 'θ' ? '\\theta' : '\\psi'}$ con $n = ${s.n}$ (la ventana se ajusta sola)`} />
          </div>
          <Frame
            width={wA}
            height={hA}
            m={mA}
            sx={sxA}
            sy={syA}
            xTicks={linearTicks(v0, v1, narrow ? 4 : 6)}
            yTicks={[]}
            ariaLabel={en ? 'Exact posterior and Bernstein–von Mises normal approximation' : 'Posterior exacto y aproximación normal de Bernstein-von Mises'}
            overlay={
              <>
                <line x1={sxA(Math.max(v0, s.lo))} x2={sxA(Math.min(v1, s.hi))} y1={ciY} y2={ciY} stroke={C_POST} strokeWidth={5} strokeLinecap="round" />
                <SvgText x={mA.l} y={ciY + 15} size={10} color={C_POST}>
                  {en ? '95% credible interval' : 'intervalo de credibilidad al 95 %'}
                </SvgText>
                {truthIn ? (
                  <>
                    <circle cx={sxA(s.truth)} cy={ciY} r={4.5} fill={C_TRUE} />
                  </>
                ) : (
                  <SvgText x={s.truth < v0 ? mA.l + 2 : wA - mA.r - 2} y={mA.t + 12} anchor={s.truth < v0 ? 'start' : 'end'} size={10.5} color={C_TRUE}>
                    {s.truth < v0 ? `← ${p}₀ = ${sci(s.truth, 3)}` : `${p}₀ = ${sci(s.truth, 3)} →`}
                  </SvgText>
                )}
              </>
            }
          >
            <path d={areaPath(s.xs, s.post, sxA, syA)} fill={C_POST} fillOpacity={0.14} />
            <path d={linePath(s.xs, s.post, sxA, syA)} fill="none" stroke={C_POST} strokeWidth={2.6} />
            <path d={linePath(s.xs, s.bvm, sxA, syA)} fill="none" stroke={C_BVM} strokeWidth={2} strokeDasharray="7 4" />
            {truthIn && (
              <>
                <line x1={sxA(s.truth)} x2={sxA(s.truth)} y1={mA.t} y2={hA - mA.b} stroke={C_TRUE} strokeWidth={1.3} strokeDasharray="2 3" />
                <SvgText x={sxA(s.truth) + 4} y={mA.t + 11} size={10.5} color={C_TRUE}>
                  {`${p}₀`}
                </SvgText>
              </>
            )}
            {clipped && (
              <SvgText x={sxA(peakX) + 6} y={mA.t + 27} size={10.5} color={C_POST}>
                {en ? '↑ posterior peak, clipped' : '↑ pico del posterior, recortado'}
              </SvgText>
            )}
          </Frame>
        </div>
        <div style={{ minWidth: 0 }} ref={refB}>
          <div style={panelTitle}>
            <RichText text={en ? 'Total variation versus $n$ (log-log)' : 'Variación total frente a $n$ (log-log)'} />
          </div>
          <Frame
            width={wB}
            height={hB}
            m={mB}
            sx={sxB}
            sy={syB}
            xTicks={[0, 1, 2, 3].map((v) => ({ v, label: pow10(v) }))}
            yTicks={[-3, -2, -1, 0].map((v) => ({ v, label: pow10(v) }))}
            xLabel="n"
            ariaLabel={en ? 'Total variation distance versus n' : 'Distancia de variación total en función de n'}
          >
            <path d={linePath(refLine.xs, refLine.ys, sxB, syB)} fill="none" stroke="var(--ink-3)" strokeWidth={1.3} strokeDasharray="3 4" />
            <path d={linePath(shown.map((t) => Math.log10(t.n)), shown.map((t) => ltv(t.tv)), sxB, syB)} fill="none" stroke={C_TV} strokeWidth={1.8} />
            {shown.map((t, i) => (
              <circle key={i} cx={sxB(Math.log10(t.n))} cy={syB(ltv(t.tv))} r={i === shown.length - 1 ? 5 : 2.6} fill={C_TV} />
            ))}
            <SvgText x={sxB(LX * 0.62)} y={syB(refLine.ys[0] - 0.5 * (LX * 0.62 - refLine.xs[0])) - 9} anchor="start" size={10} color="var(--ink-3)">
              ∝ 1/√n
            </SvgText>
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'exact posterior' : 'posterior exacto', color: C_POST, kind: 'line' },
            { label: en ? 'Bernstein–von Mises normal centered at the MLE' : 'normal de Bernstein-von Mises centrada en el EMV', color: C_BVM, kind: 'dash' },
            { label: en ? 'true value' : 'valor verdadero', color: C_TRUE, kind: 'dot' },
            { label: en ? 'total variation' : 'variación total', color: C_TV, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
