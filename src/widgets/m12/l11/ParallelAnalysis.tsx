import type { Locale } from '@/lib/i18n';
import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, symEig, covariance, gaussMatrix, orthonormal, mpEdges, bbpLimit, logScaleOf, scaleOf, logTicks, panelTitle, TXT, SvgText } from './lib';

/*
  Interactivo 1 de m12-l11: ¿señal o bulk?
  Modelo explícito: x_i = sum_k sqrt(beta_k) f_ik u_k + D^{1/2} z_i, con f_ik y z_ij normales estándar independientes,
  u_1, u_2, u_3 ortonormales al azar en R^d y beta = (beta_1, 2, beta_3). Ruido homogéneo (D = I) o heterocedástico
  (varianzas de columna de e^{-1.4} a e^{1.4} veces, normalizadas a media 1). Se dibujan los 12 mayores autovalores de la
  covarianza muestral, el borde de Marchenko-Pastur con sigma^2 = 1 y la referencia del análisis paralelo: autovalores de
  B = 10 copias de los datos con cada columna permutada por separado (media y máximo por índice). La regla de selección es
  secuencial: se cuentan componentes mientras lambda_k supere la referencia del índice k.
*/

const NMAX = 800;
const DMAX = 200;
const K = 3;
const B = 10;
const SHOW = 12;
const BETA2 = 2;
const INIT = { n: 400, d: 200, b1: 6, b3: 0.6, noise: 'homo' as 'homo' | 'hetero' };

const Z = gaussMatrix(rng(101), NMAX, DMAX);
const F = gaussMatrix(rng(202), NMAX, K);

function seqCount(lam: Float64Array, ref: number[] | number): number {
  let k = 0;
  while (k < lam.length && lam[k] > (typeof ref === 'number' ? ref : ref[k])) k++;
  return k;
}

function simulate(n: number, d: number, b1: number, b3: number, noise: 'homo' | 'hetero') {
  const betas = [b1, BETA2, b3];
  const U = orthonormal(rng(300 + d), d, K);
  const sd = new Float64Array(d);
  for (let j = 0; j < d; j++) sd[j] = noise === 'homo' ? 1 : Math.exp(0.7 * (d === 1 ? 0 : (2 * j) / (d - 1) - 1));
  if (noise === 'hetero') {
    let m = 0;
    for (let j = 0; j < d; j++) m += sd[j] * sd[j];
    const c = Math.sqrt(m / d);
    for (let j = 0; j < d; j++) sd[j] /= c;
  }
  const X = new Float64Array(n * d);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < d; j++) {
      let v = sd[j] * Z[i * DMAX + j];
      for (let k = 0; k < K; k++) v += Math.sqrt(betas[k]) * F[i * K + k] * U[j * K + k];
      X[i * d + j] = v;
    }
  const lam = symEig(covariance(X, n, d), d).values;
  // análisis paralelo por permutación de columnas
  const mean = new Array<number>(SHOW).fill(0);
  const max = new Array<number>(SHOW).fill(0);
  const Xp = new Float64Array(n * d);
  const col = new Float64Array(n);
  for (let b = 0; b < B; b++) {
    const r = rng(900 + b);
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < n; i++) col[i] = X[i * d + j];
      for (let i = n - 1; i > 0; i--) {
        const t = Math.floor(r.uniform() * (i + 1));
        const tmp = col[i];
        col[i] = col[t];
        col[t] = tmp;
      }
      for (let i = 0; i < n; i++) Xp[i * d + j] = col[i];
    }
    const lp = symEig(covariance(Xp, n, d), d).values;
    for (let k = 0; k < SHOW; k++) {
      mean[k] += lp[k] / B;
      max[k] = Math.max(max[k], lp[k]);
    }
  }
  return { lam, mean, max, betas };
}

export default function ParallelAnalysis({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [n, setN] = useState(INIT.n);
  const [d, setD] = useState(INIT.d);
  const [b1, setB1] = useState(INIT.b1);
  const [b3, setB3] = useState(INIT.b3);
  const [noise, setNoise] = useState(INIT.noise);
  const params = useDeferredValue({ n, d, b1, b3, noise });

  const r = useMemo(() => simulate(params.n, params.d, params.b1, params.b3, params.noise), [params]);
  const g = params.d / params.n;
  const edge = mpEdges(g, 1)[1];
  const kPAmean = seqCount(r.lam, r.mean);
  const kPAmax = seqCount(r.lam, r.max);
  const kMP = seqCount(r.lam, edge);
  const detect = r.betas.filter((b) => b > Math.sqrt(g)).length;

  const W = Math.max(260, w);
  const H = narrow ? 270 : 310;
  const mg = { l: 44, r: 12, t: 14, b: 34 };
  const top = Math.max(r.lam[0], r.max[0], edge) * 1.35;
  const bot = Math.max(0.3, Math.min(r.lam[SHOW - 1], r.mean[SHOW - 1]) * 0.75);
  const sx = scaleOf(0.5, SHOW + 0.5, mg.l, W - mg.r);
  const sy = logScaleOf(bot, top, H - mg.b, mg.t);
  const ticks = logTicks(bot, top);
  const pathOf = (vals: number[]) => vals.map((v, k) => `${k === 0 ? 'M' : 'L'}${sx(k + 1)},${sy(v)}`).join(' ');
  const band = `${pathOf(r.max)} ${r.mean
    .map((v, k) => ({ v, k }))
    .reverse()
    .map(({ v, k }) => `L${sx(k + 1)},${sy(v)}`)
    .join(' ')} Z`;

  const reset = () => {
    setN(INIT.n);
    setD(INIT.d);
    setB1(INIT.b1);
    setB3(INIT.b3);
    setNoise(INIT.noise);
  };

  let msg: string;
  let tone: 'info' | 'good' | 'warn' = 'info';
  if (params.noise === 'hetero' && kMP > kPAmax) {
    msg = (en ? `With unequal column variances, the Marchenko–Pastur edge for $\\sigma^2 = 1$ no longer matches the noise edge and counts ${kMP} components. Permutation preserves each column variance, so the reference adapts. Parallel analysis counts ${kPAmax}.` : `Con varianzas de columna distintas, el borde de Marchenko-Pastur con $\\sigma^2 = 1$ ya no es el borde del ruido: cuenta ${kMP} componentes. La permutación conserva la varianza de cada columna y la referencia se adapta: el análisis paralelo cuenta ${kPAmax}.`);
    tone = 'warn';
  } else if (kPAmax < Math.min(kMP, detect)) {
    msg = (en ? `Shadowing. The dominant factor ($\\beta_1 = ${num(params.b1, 0)}$) contributes across columns, and permutation preserves that added variance, raising the reference. Parallel analysis counts ${kPAmax} versus ${kMP} at the Marchenko–Pastur edge.` : `Sombra: el factor dominante ($\\beta_1 = ${num(params.b1, 0)}$) se reparte por todas las columnas y la permutación lo conserva como varianza, así que la referencia sube. El análisis paralelo cuenta ${kPAmax} y el borde de Marchenko-Pastur ${kMP}.`);
    tone = 'warn';
  } else if (params.b3 > 0 && params.b3 <= Math.sqrt(g)) {
    msg = (en ? `The third factor exists ($\\beta_3 = ${num(params.b3, 2)}$) but lies below the BBP threshold $\\sqrt{\\gamma} = ${num(Math.sqrt(g), 2)}$. Its eigenvalue stays inside the bulk and is undetectable by these spectral criteria.` : `El tercer factor existe ($\\beta_3 = ${num(params.b3, 2)}$) pero está por debajo del umbral BBP $\\sqrt{\\gamma} = ${num(Math.sqrt(g), 2)}$: su autovalor se queda en el bulk y ningún criterio espectral puede verlo.`);
  } else if (detect === 3 && kPAmax === 3) {
    msg = `Los tres factores superan $\\sqrt{\\gamma} = ${num(Math.sqrt(g), 2)}$ y asoman sobre el bulk: los tres criterios los encuentran.`;
    tone = 'good';
  } else {
    msg = (en ? `Factors above $\\sqrt{\\gamma}$: ${detect}. Parallel analysis counts ${kPAmax} and the Marchenko–Pastur edge counts ${kMP}.` : `Factores por encima de $\\sqrt{\\gamma}$: ${detect}. El análisis paralelo cuenta ${kPAmax} y el borde de Marchenko-Pastur ${kMP}.`);
  }
  if (kPAmean > Math.max(detect, kPAmax)) msg += (en ? ` Horn’s mean rule counts ${kPAmean}. It compares residual noise after the factors with higher-index permuted eigenvalues and overestimates the count.` : ` La regla de Horn con la media cuenta ${kPAmean}: compara el ruido que queda tras los factores con autovalores permutados de índice mayor, y sobrestima.`);

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Reduce $\\beta_3$ until its eigenvalue sinks into the bulk. Then increase $\\beta_1$ to 60 and watch the gray band. Try heteroscedastic noise too." : "Baja $\\beta_3$ hasta que su autovalor se hunda en el bulk; después sube $\\beta_1$ hasta 60 y mira la banda gris. Prueba también el ruido heterocedástico."}
      controls={
        <>
          <Slider label={en ? "Observations $n$" : "Observaciones $n$"} value={n} min={100} max={NMAX} step={50} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? "Variables $d$" : "Variables $d$"} value={d} min={20} max={DMAX} step={10} onChange={setD} format={(v) => String(v)} />
          <Slider label={en ? "Dominant factor $\\beta_1$" : "Factor dominante $\\beta_1$"} value={b1} min={2} max={60} step={1} onChange={setB1} format={(v) => num(v, 0)} color="var(--viz-1)" />
          <Slider label={en ? "Weak factor $\\beta_3$" : "Factor débil $\\beta_3$"} value={b3} min={0} max={3} step={0.05} onChange={setB3} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Segmented
            label={en ? "Noise" : "Ruido"}
            value={noise}
            options={[
              { value: 'homo', label: (en ? "homoscedastic" : 'homogéneo') },
              { value: 'hetero', label: (en ? "heteroscedastic" : 'heterocedástico') },
            ]}
            onChange={(v) => setNoise(v as 'homo' | 'hetero')}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\gamma = d/n$ and threshold $\\sqrt{\\gamma}$" : "$\\gamma = d/n$ y umbral $\\sqrt{\\gamma}$"} value={(en ? `${num(g, 2)} and ${num(Math.sqrt(g), 2)}` : `${num(g, 2)} y ${num(Math.sqrt(g), 2)}`)} />
          <Readout label={en ? "Factors with $\\beta_k > \\sqrt\\gamma$" : "Factores con $\\beta_k > \\sqrt\\gamma$"} value={(en ? `${detect} of 3` : `${detect} de 3`)} />
          <Readout label={en ? "Parallel analysis (maximum)" : "Análisis paralelo (máximo)"} value={String(kPAmax)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Parallel analysis (mean, Horn)" : "Análisis paralelo (media, Horn)"} value={String(kPAmean)} />
          <Readout label={en ? "MP edge with $\\sigma^2 = 1$" : "Borde MP con $\\sigma^2 = 1$"} value={(en ? `${kMP} (edge ${num(edge, 2)})` : `${kMP}  (borde ${num(edge, 2)})`)} color="var(--viz-8)" />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={(en ? `The ${SHOW} largest eigenvalues of $\\hat{\\mat{\\Sigma}}$ (log scale)` : `Los ${SHOW} mayores autovalores de $\\hat{\\mat{\\Sigma}}$ (escala logarítmica)`)} />
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Scree plot with the parallel-analysis reference and Marchenko–Pastur edge" : "Gráfico de sedimentación con la referencia del análisis paralelo y el borde de Marchenko-Pastur"} style={{ display: 'block', maxWidth: '100%' }}>
          <g aria-hidden="true">
            {ticks.map((t) => (
              <g key={t.v}>
                <line x1={mg.l} x2={W - mg.r} y1={sy(t.v)} y2={sy(t.v)} stroke="var(--viz-grid)" />
                <text x={mg.l - 6} y={sy(t.v) + 3.8} textAnchor="end" style={TXT}>
                  {t.label}
                </text>
              </g>
            ))}
            <line x1={mg.l} x2={W - mg.r} y1={H - mg.b} y2={H - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
            {Array.from({ length: SHOW }, (_, k) => (
              <text key={k} x={sx(k + 1)} y={H - mg.b + 14} textAnchor="middle" style={TXT}>
                {k + 1}
              </text>
            ))}
            <text x={(mg.l + W - mg.r) / 2} y={H - 4} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
              {en ? 'eigenvalue index k' : 'índice k del autovalor'}
            </text>
          </g>
          <path d={band} fill="var(--ink-3)" fillOpacity={0.22} stroke="none" />
          <path d={pathOf(r.mean)} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="4 3" />
          <path d={pathOf(r.max)} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} />
          <line x1={mg.l} x2={W - mg.r} y1={sy(edge)} y2={sy(edge)} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="6 4" />
          <SvgText x={W - mg.r - 4} y={sy(edge) - 5} anchor="end" color="var(--viz-8)">
            {`borde MP (1 + √γ)² = ${num(edge, 2)}`}
          </SvgText>
          {params.noise === 'homo' &&
            r.betas.map((b, k) => {
              const p = bbpLimit(b, g);
              if (p === null || p < bot || p > top) return null;
              return <circle key={`p${k}`} cx={sx(k + 1)} cy={sy(p)} r={7.5} fill="none" stroke={k === 2 ? 'var(--viz-2)' : 'var(--viz-1)'} strokeWidth={1.5} />;
            })}
          {Array.from(r.lam.slice(0, SHOW)).map((v, k) => (
            <circle key={k} cx={sx(k + 1)} cy={sy(Math.max(v, bot))} r={4.5} fill={k < kPAmax ? 'var(--viz-1)' : 'var(--ink-3)'} stroke="var(--viz-surface)" strokeWidth={1} />
          ))}
        </svg>
        <Legend
          items={[
            { label: (en ? "data eigenvalues (blue: retained by parallel analysis)" : 'autovalores de los datos (azul: los que retiene el análisis paralelo)'), color: 'var(--viz-1)', kind: 'dot' },
            { label: (en ? "permuted data: mean (dashed) and maximum over 10" : 'datos permutados: media (discontinua) y máximo de 10'), color: 'var(--ink-2)', kind: 'line' },
            { label: (en ? "Marchenko–Pastur edge" : 'borde de Marchenko-Pastur'), color: 'var(--viz-8)', kind: 'line' },
            ...(params.noise === 'homo' ? [{ label: (en ? "BBP limit of each detectable factor (hollow circle, orange for the weak factor)" : 'límite BBP de cada factor detectable (círculo hueco; naranja: el débil)'), color: 'var(--viz-2)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
