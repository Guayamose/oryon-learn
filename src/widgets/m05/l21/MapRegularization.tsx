import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useWidth, panelTitle, scaleOf, linePath, areaPath, f2, pctf, phi } from './lib';

/*
  Interactivo 5 de m05-l21: MAP y regularización.
  Pregunta: ¿qué estimador es la moda del posterior cuando el prior es gaussiano o de Laplace, y qué pierde frente al
  posterior completo?
  Modelo mínimo: se observa y = θ + ε con ε ~ N(0, 1). El lector elige el prior (gaussiano N(0, τ²) o Laplace con escala b),
  la intensidad λ de la penalización equivalente (λ = 1/τ² en el gaussiano, λ = 2/b en el de Laplace) y el dato y. Arriba,
  prior, verosimilitud y posterior (por rejilla normalizada) con el MAP y la media posterior; abajo, el estimador como
  función de y: identidad (EMV), ridge y encogimiento proporcional, lasso y umbral blando (que es 0 si |y| ≤ λ/2) y la
  media posterior bajo Laplace, que nunca es exactamente 0. La lectura Pr(|θ| < 0.1) muestra que un MAP en 0 no significa
  que el posterior crea que θ es 0.
*/

const C_PRIOR = 'var(--viz-2)';
const C_LIK = 'var(--viz-1)';
const C_POST = 'var(--viz-5)';
const C_MLE = 'var(--ink-3)';
const C_LASSO = 'var(--viz-7)';
const C_MEAN = 'var(--viz-3)';

type Fam = 'gauss' | 'laplace';

const GRID = (() => {
  const N = 1201;
  return { N, xs: Array.from({ length: N }, (_, i) => -6 + (12 * i) / (N - 1)), dx: 12 / (N - 1) };
})();

/** Posterior por rejilla en log-espacio: devuelve la densidad (suma · dx = 1) para el dato y. */
function posterior(y: number, fam: Fam, lam: number): Float64Array {
  const { N, xs, dx } = GRID;
  const lp = new Float64Array(N);
  let mx = -Infinity;
  for (let i = 0; i < N; i++) {
    const t = xs[i];
    const pen = fam === 'gauss' ? (lam * t * t) / 2 : lam * Math.abs(t) / 2;
    lp[i] = -((y - t) ** 2) / 2 - pen;
    if (lp[i] > mx) mx = lp[i];
  }
  let z = 0;
  for (let i = 0; i < N; i++) {
    lp[i] = Math.exp(lp[i] - mx);
    z += lp[i];
  }
  for (let i = 0; i < N; i++) lp[i] /= z * dx;
  return lp;
}

const meanOf = (d: Float64Array) => {
  let s = 0;
  for (let i = 0; i < GRID.N; i++) s += d[i] * GRID.xs[i] * GRID.dx;
  return s;
};

const soft = (y: number, lam: number) => Math.sign(y) * Math.max(Math.abs(y) - lam / 2, 0);
const ridge = (y: number, lam: number) => y / (1 + lam);

export default function MapRegularization({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [fam, setFam] = useState<Fam>('laplace');
  const [lam, setLam] = useState(2);
  const [y, setY] = useState(0.8);
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const post = useMemo(() => posterior(y, fam, lam), [y, fam, lam]);
  const mean = meanOf(post);
  const map = fam === 'gauss' ? ridge(y, lam) : soft(y, lam);
  const nearZero = useMemo(() => {
    let s = 0;
    for (let i = 0; i < GRID.N; i++) if (Math.abs(GRID.xs[i]) < 0.1) s += post[i] * GRID.dx;
    return s;
  }, [post]);
  const scale = fam === 'gauss' ? Math.sqrt(1 / lam) : 2 / lam;

  // curvas del panel superior
  const xs = GRID.xs;
  const priorY = useMemo(() => {
    const raw = xs.map((t) => (fam === 'gauss' ? phi(t * Math.sqrt(lam)) * Math.sqrt(lam) : (lam / 4) * Math.exp((-lam * Math.abs(t)) / 2)));
    return raw;
  }, [xs, fam, lam]);
  const likY = xs.map((t) => phi(y - t));
  const ymax = Math.max(Math.max(...post), Math.max(...likY), Math.min(Math.max(...priorY), 2.2)) * 1.12;
  const h1 = w < 420 ? 230 : 260;
  const m1 = { l: 40, r: 14, t: 14, b: 34 };
  const sx = scaleOf(-5, 5, m1.l, w - m1.r);
  const sy = scaleOf(0, ymax, h1 - m1.b, m1.t);
  const xt = [-4, -2, 0, 2, 4].map((v) => ({ v, label: v < 0 ? `−${-v}` : String(v) }));
  const peakAt = (t: number) => post[Math.max(0, Math.min(GRID.N - 1, Math.round((t + 6) / GRID.dx)))];

  // panel inferior: estimador en función de y
  const ys = useMemo(() => Array.from({ length: 81 }, (_, i) => -4 + (8 * i) / 80), []);
  const meanLap = useMemo(() => ys.map((v) => meanOf(posterior(v, 'laplace', lam))), [ys, lam]);
  const h2 = w < 420 ? 240 : 270;
  const m2 = { l: 40, r: 14, t: 14, b: 38 };
  const sx2 = scaleOf(-4, 4, m2.l, w - m2.r);
  const sy2 = scaleOf(-4, 4, h2 - m2.b, m2.t);
  const t2 = [-4, -2, 0, 2, 4].map((v) => ({ v, label: v < 0 ? `−${-v}` : String(v) }));

  const reset = () => {
    setFam('laplace');
    setLam(2);
    setY(0.8);
  };

  const status =
    fam === 'laplace' && Math.abs(y) <= lam / 2
      ? { tone: 'warn' as const, text: `El MAP es exactamente 0 (porque $\\abs{y} \\le \\lambda/2$), pero la media posterior es ${f2(mean, 3)} y el posterior solo da ${pctf(nearZero, 0)} de probabilidad a $\\abs{\\theta} < 0.1$: el posterior no cree que $\\theta$ sea 0.` }
      : fam === 'gauss'
        ? { tone: 'info' as const, text: `Con prior gaussiano el MAP y la media posterior coinciden (${f2(map, 3)}): es el estimador ridge $\\hat\\theta = y/(1+\\lambda)$, que encoge $y$ por el factor $1/(1+\\lambda) = ${f2(1 / (1 + lam), 2)}$.` }
        : { tone: 'good' as const, text: `Fuera de la zona muerta, el MAP lasso resta $\\lambda/2 = ${f2(lam / 2, 2)}$ al dato (${f2(map, 3)}); la media posterior (${f2(mean, 3)}) queda algo por encima y encoge menos: del lado del dato, el posterior es una normal centrada en el MAP con la cola cortada en 0, y ese corte sube la media.` };
  const statusEn = fam === 'laplace' && Math.abs(y) <= lam / 2
    ? `The MAP is exactly 0 (because $\\abs{y} \\le \\lambda/2$), but the posterior mean is ${f2(mean, 3)} and the posterior assigns only ${pctf(nearZero, 0)} probability to $\\abs{\\theta} < 0.1$: the posterior does not believe $\\theta$ is 0.`
    : fam === 'gauss'
      ? `With a Gaussian prior, the MAP and posterior mean coincide (${f2(map, 3)}): this is the ridge estimator $\\hat\\theta = y/(1+\\lambda)$, which shrinks $y$ by the factor $1/(1+\\lambda) = ${f2(1 / (1 + lam), 2)}$.`
      : `Outside the dead zone, the lasso MAP subtracts $\\lambda/2 = ${f2(lam / 2, 2)}$ from the observation (${f2(map, 3)}); the posterior mean (${f2(mean, 3)}) is somewhat higher and shrinks less: on the data side, the posterior is a normal centered at the MAP with its tail cut off at 0, and that truncation raises the mean.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'With the Laplace prior, move the observation $y$ toward 0: the MAP stays at 0 while $\\abs{y} \\le \\lambda/2$, but the posterior mean (green) does not. Switch to the Gaussian prior: the MAP shrinks but never becomes zero.' : 'Con el prior de Laplace, lleva el dato $y$ hacia 0: el MAP se queda clavado en 0 mientras $\\abs{y} \\le \\lambda/2$, pero la media posterior (verde) no. Cambia al prior gaussiano: el MAP encoge, nunca anula.'}
      controls={
        <>
          <Segmented<Fam> label={en ? 'Prior on $\\theta$' : 'Prior sobre $\\theta$'} value={fam} options={[{ value: 'gauss', label: en ? 'Gaussian (ridge)' : 'Gaussiano (ridge)' }, { value: 'laplace', label: 'Laplace (lasso)' }]} onChange={setFam} />
          <Slider label={en ? 'Equivalent penalty $\\lambda$' : 'Penalización equivalente $\\lambda$'} value={lam} min={0.2} max={6} step={0.1} color={C_PRIOR} onChange={setLam} format={(v) => f2(v, 1)} />
          <Slider label={en ? 'Observed value $y$' : 'Dato observado $y$'} value={y} min={-4} max={4} step={0.05} color={C_LIK} onChange={setY} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <ReadRow label={fam === 'gauss' ? (en ? 'Prior $\\mathcal{N}(0, \\tau^2)$ with $\\tau^2 = \\sigma^2/\\lambda$' : 'Prior $\\mathcal{N}(0, \\tau^2)$ con $\\tau^2 = \\sigma^2/\\lambda$') : (en ? 'Laplace prior with scale $b = 2\\sigma^2/\\lambda$' : 'Prior Laplace de escala $b = 2\\sigma^2/\\lambda$')} value={fam === 'gauss' ? `τ = ${f2(scale, 3)}` : `b = ${f2(scale, 3)}`} color={C_PRIOR} />
          <ReadRow label={en ? 'MAP (posterior mode) · MLE' : 'MAP (moda del posterior) · EMV'} value={`${f2(map, 3)} · ${f2(y, 3)}`} color={C_POST} emphasis />
          <ReadRow label={en ? 'Posterior mean · $\\Pr(\\abs{\\theta} < 0.1 \\mid y)$' : 'Media posterior · $\\Pr(\\abs{\\theta} < 0.1 \\mid y)$'} value={`${f2(mean, 3)} · ${pctf(nearZero, 1)}`} color={C_MEAN} />
          <Callout tone={status.tone}>
            <RichText text={en ? statusEn : status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? 'Prior, likelihood and posterior of $\\theta$ for one observation $y = \\theta + \\varepsilon$' : 'Prior, verosimilitud y posterior de $\\theta$ para un solo dato $y = \\theta + \\varepsilon$'} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={w} height={h1} m={m1} sx={sx} sy={sy} xTicks={xt} yTicks={[]} xLabel="θ" ariaLabel={en ? 'Prior, likelihood and posterior of theta with the MAP and posterior mean' : 'Prior, verosimilitud y posterior de theta con el MAP y la media posterior'}
          overlay={
            <g>
              <SvgText x={sx(map)} y={m1.t + 9} anchor={map > 3 ? 'end' : 'middle'} color={C_POST}>{`MAP ${f2(map, 2)}`}</SvgText>
            </g>
          }
        >
          <path d={areaPath(xs, post as unknown as number[], 0, sx, sy)} fill={C_POST} opacity={0.16} />
          <path d={linePath(xs, priorY, sx, sy)} fill="none" stroke={C_PRIOR} strokeWidth={2} strokeDasharray="6 4" />
          <path d={linePath(xs, likY, sx, sy)} fill="none" stroke={C_LIK} strokeWidth={2} />
          <path d={linePath(xs, post as unknown as number[], sx, sy)} fill="none" stroke={C_POST} strokeWidth={2.8} />
          <line x1={sx(map)} x2={sx(map)} y1={m1.t + 12} y2={h1 - m1.b} stroke={C_POST} strokeWidth={1.2} strokeDasharray="2 3" />
          <circle cx={sx(map)} cy={sy(peakAt(map))} r={5.5} fill={C_POST} stroke="var(--viz-surface)" strokeWidth={1.8} />
          <rect x={sx(mean) - 4.5} y={sy(peakAt(mean)) - 4.5} width={9} height={9} transform={`rotate(45 ${sx(mean)} ${sy(peakAt(mean))})`} fill={C_MEAN} stroke="var(--viz-surface)" strokeWidth={1.6} />
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={en ? 'Estimator of $\\theta$ as a function of the observation $y$ (with the chosen $\\lambda$)' : 'Estimador de $\\theta$ en función del dato $y$ (con el $\\lambda$ elegido)'} />
      </div>
      <Frame width={w} height={h2} m={m2} sx={sx2} sy={sy2} xTicks={t2} yTicks={t2} xLabel={en ? 'observation y' : 'dato y'} ariaLabel={en ? 'Estimator versus observation: MLE, ridge, lasso and posterior mean under a Laplace prior' : 'Estimador frente al dato: EMV, ridge, lasso y media posterior bajo prior de Laplace'}>
        <line x1={sx2(-4)} x2={sx2(4)} y1={sy2(-4)} y2={sy2(4)} stroke={C_MLE} strokeWidth={1.4} strokeDasharray="4 4" />
        <path d={linePath(ys, ys.map((v) => ridge(v, lam)), sx2, sy2)} fill="none" stroke={C_PRIOR} strokeWidth={fam === 'gauss' ? 2.8 : 1.6} opacity={fam === 'gauss' ? 1 : 0.55} />
        <path d={linePath(ys, ys.map((v) => soft(v, lam)), sx2, sy2)} fill="none" stroke={C_LASSO} strokeWidth={fam === 'laplace' ? 2.8 : 1.6} opacity={fam === 'laplace' ? 1 : 0.55} />
        <path d={linePath(ys, meanLap, sx2, sy2)} fill="none" stroke={C_MEAN} strokeWidth={2} strokeDasharray="1 0" opacity={fam === 'laplace' ? 1 : 0.55} />
        <line x1={sx2(y)} x2={sx2(y)} y1={m2.t} y2={h2 - m2.b} stroke="var(--ink)" strokeWidth={1} />
        <circle cx={sx2(y)} cy={sy2(map)} r={5.5} fill={fam === 'gauss' ? C_PRIOR : C_LASSO} stroke="var(--viz-surface)" strokeWidth={1.8} />
      </Frame>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'MLE (identity)' : 'EMV (identidad)', color: C_MLE, kind: 'dash' },
            { label: en ? 'Gaussian MAP = ridge' : 'MAP gaussiano = ridge', color: C_PRIOR, kind: 'line' },
            { label: en ? 'Laplace MAP = lasso (soft threshold)' : 'MAP Laplace = lasso (umbral blando)', color: C_LASSO, kind: 'line' },
            { label: en ? 'posterior mean with Laplace' : 'media posterior con Laplace', color: C_MEAN, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
