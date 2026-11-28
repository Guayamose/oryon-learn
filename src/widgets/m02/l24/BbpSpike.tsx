import { useEffect, useMemo, useRef, useState } from 'react';
import { rng, Widget, Slider, Button, Readout, Legend, Callout, RichText } from '@/widgets/kit';
import {
  Chart,
  binDensity,
  curvePath,
  densityBars,
  gramRows,
  haloStyle,
  mpDensity,
  mpEdges,
  num,
  px,
  runChunked,
  spikeEigLimit,
  spikeOverlapLimit,
  symEig,
  useNarrow,
} from './lib';

/*
  Interactivo 2 de m02-l24: ¿cuándo se ve la señal?
  Pregunta: si la covarianza verdadera es I + θ v vᵀ (una sola dirección con más varianza), ¿a partir de qué θ
  se distingue de ruido el mayor autovalor muestral, y cuánto se parece su autovector a v?
  El lector mueve θ y γ = p/n (p fijo, n = p/γ). Ve el histograma con el bulto de MP, el mayor autovalor y su
  límite teórico, las componentes del autovector muestral y, con «Barrer θ», las curvas empíricas completas
  frente a las teóricas. Por debajo de √γ no hay autovalor suelto y el autovector es puro ruido.
*/

const P = 120;
const THETAS = Array.from({ length: 25 }, (_, i) => (i * 4) / 24);
const SWEEP_REPS = 3;
const ACCENT = 'var(--viz-2)';

interface Sample {
  eig: Float64Array;
  /** componentes al cuadrado del autovector del mayor autovalor */
  comp: Float64Array;
  top: number;
  overlap: number;
}

/** Datos con covarianza I + θ e₁e₁ᵀ: la primera variable tiene varianza 1 + θ. Mismas semillas ⇒ muestras que varían suavemente con θ. */
function spiked(theta: number, n: number, seed: number): Sample {
  const r = rng(seed);
  const X = new Float64Array(P * n);
  for (let i = 0; i < X.length; i++) X[i] = r.normal();
  const a = Math.sqrt(1 + theta);
  for (let k = 0; k < n; k++) X[k] *= a;
  const { values, V } = symEig(gramRows(X, P, n), P, true);
  const comp = new Float64Array(P);
  for (let i = 0; i < P; i++) comp[i] = V![i * P + (P - 1)] ** 2;
  return { eig: values, comp, top: values[P - 1], overlap: comp[0] };
}

interface SweepPoint {
  theta: number;
  lam: number;
  ov: number;
}

export default function BbpSpike({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [gamma, setGamma] = useState(0.4);
  const [theta, setTheta] = useState(1.2);
  const [seed, setSeed] = useState(11);
  const [sweep, setSweep] = useState<SweepPoint[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  const narrow = useNarrow();

  const n = Math.max(P / 1.6, Math.round(P / gamma));
  const g = P / n;
  const thc = Math.sqrt(g);
  const [lo, hi] = mpEdges(g);

  const smp = useMemo(() => spiked(theta, n, seed), [theta, n, seed]);
  const limLam = spikeEigLimit(theta, g);
  const limOv = spikeOverlapLimit(theta, g);

  // un barrido previo deja de valer si cambia la razón o la semilla
  useEffect(() => {
    cancel.current?.();
    cancel.current = null;
    setSweep([]);
    setProgress(null);
  }, [n, seed]);
  useEffect(() => () => cancel.current?.(), []);

  const runSweep = () => {
    cancel.current?.();
    setSweep([]);
    setProgress(0);
    const acc: SweepPoint[] = [];
    cancel.current = runChunked(
      THETAS.length,
      (i) => {
        let lam = 0;
        let ov = 0;
        for (let k = 0; k < SWEEP_REPS; k++) {
          const s = spiked(THETAS[i], n, seed * 100 + k);
          lam += s.top / SWEEP_REPS;
          ov += s.overlap / SWEEP_REPS;
        }
        acc.push({ theta: THETAS[i], lam, ov });
        setSweep([...acc]);
        setProgress((i + 1) / THETAS.length);
      },
      () => setProgress(null),
    );
  };

  const reset = () => {
    cancel.current?.();
    setGamma(0.4);
    setTheta(1.2);
    setSeed(11);
    setSweep([]);
    setProgress(null);
  };

  // histograma
  const xmax = Math.max(hi * 1.28, smp.top * 1.07, limLam * 1.07);
  const nb = Math.max(14, Math.min(40, Math.round(2.2 * Math.sqrt(P))));
  // con γ > 1 hay p − n autovalores nulos (el átomo de MP): se excluyen de las barras, que muestran solo la parte continua
  const atom = g > 1 ? 1 - 1 / g : 0;
  const hist = useMemo(() => binDensity(Array.from(smp.eig).filter((v) => v > 1e-8), 0, xmax, nb, P), [smp, xmax, nb]);
  const barMax = Math.max(...hist.dens);
  const mpMax = (() => {
    let m = 0;
    for (let i = 1; i < 120; i++) m = Math.max(m, mpDensity(lo + ((hi - lo) * i) / 120, g));
    return m;
  })();
  const ymax = Math.max(barMax, Math.min(mpMax, barMax * 1.6)) * 1.15 + 1e-6;

  const bulkTop = smp.eig[P - 2];
  const angle = (Math.acos(Math.min(1, Math.sqrt(smp.overlap))) * 180) / Math.PI;
  const below = theta < thc;
  const near = Math.abs(theta - thc) < 0.08 * thc + 0.02;
  const status = near
    ? { tone: 'warn' as const, text: (en ? 'You are at the threshold $\\theta = \\sqrt{\\gamma}$: the eigenvalue sticks to the edge and overlap starts growing from zero, with finite-size fluctuations (the theorem concerns $p \\to \\infty$).' : 'Estás sobre el umbral $\\theta = \\sqrt{\\gamma}$: aquí el autovalor se pega al borde y el solapamiento empieza a crecer desde cero, con las fluctuaciones de tamaño finito (el teorema habla de $p \\to \\infty$).') }
    : below
      ? { tone: 'info' as const, text: (en ? 'Below the threshold. The largest eigenvalue does not separate from the bulk and the sample eigenvector is nearly orthogonal to the true one: with these data the signal is **undetectable**.' : 'Por debajo del umbral. El mayor autovalor no se separa del bulto y el autovector muestral es casi ortogonal al verdadero: con estos datos la señal es **indetectable**.') }
      : { tone: 'good' as const, text: (en ? 'Above the threshold. The largest eigenvalue leaves the bulk and its eigenvector partially points to $\\vb{v}$, but **never completely**: overlap is below 1 for finite $\\theta$ and approaches 1 only if $\\theta$ is large compared with $\\gamma$.' : 'Por encima del umbral. El mayor autovalor sale del bulto y su autovector apunta parcialmente hacia $\\vb{v}$, pero **nunca del todo**: el solapamiento es menor que 1 para todo $\\theta$ finito y solo se acerca a 1 si $\\theta$ es grande frente a $\\gamma$.') };

  const half = narrow ? 200 : 220;

  const chartA = (
    <Chart
      height={narrow ? 240 : 270}
      x={[0, xmax]}
      y={[0, ymax]}
      xLabel={en ? "sample covariance eigenvalue" : "autovalor de la covarianza muestral"}
      yLabel={en ? "density" : "densidad"}
      ariaLabel={en ? "Histogram of sample covariance eigenvalues with a spike, Marchenko–Pastur density, largest eigenvalue and theoretical limit" : "Histograma de los autovalores de la covarianza muestral con un pico, densidad de Marchenko-Pastur, mayor autovalor y límite teórico"}
    >
      {(s) => (
        <g>
          {densityBars(s, hist)}
          <path d={curvePath(s, (x) => Math.min(mpDensity(x, g), ymax), lo, hi, 300)} fill="none" stroke="var(--ink)" strokeWidth={2.25} />
          <line x1={px(s.sx(hi))} x2={px(s.sx(hi))} y1={px(s.y1)} y2={px(s.y0)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
          <text x={px(s.sx(hi) + 4)} y={px(s.y1 + 12)} style={haloStyle}>
            λ₊ = {num(hi, 2)}
          </text>
          {atom > 0 && (
            <text x={px(s.x0 + 6)} y={px(s.y1 + 12)} style={haloStyle}>
              {en ? "+ atom at 0 (mass " : "+ átomo en 0 (masa "}{num(atom, 2)}{en ? ", not shown)" : ", no dibujado)"}
            </text>
          )}
          {/* límite teórico del mayor autovalor */}
          <g>
            <line x1={px(s.sx(limLam))} x2={px(s.sx(limLam))} y1={px(s.y0 - 46)} y2={px(s.y0)} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="3 3" />
            <path d={`M${px(s.sx(limLam))},${px(s.y0 - 46)}l-4.5,-7l9,0z`} fill="var(--ink)" />
          </g>
          {/* mayor autovalor de la muestra */}
          <line x1={px(s.sx(smp.top))} x2={px(s.sx(smp.top))} y1={px(s.y0)} y2={px(s.y0 - 30)} stroke={ACCENT} strokeWidth={4} strokeLinecap="round" />
          <line x1={px(s.sx(smp.top))} x2={px(s.sx(smp.top))} y1={px(s.y0 - 30)} y2={px(s.y1 + 24)} stroke={ACCENT} strokeWidth={1} opacity={0.6} />
          <text x={px(s.sx(smp.top) + (limLam >= smp.top ? -7 : 7))} y={px(s.y1 + 34)} textAnchor={limLam >= smp.top ? 'end' : 'start'} style={{ ...haloStyle, fill: 'var(--ink)' }}>
            λ₁ = {num(smp.top, 2)}
          </text>
        </g>
      )}
    </Chart>
  );

  const th4 = [0, 4] as [number, number];
  const lamTop = Math.max(spikeEigLimit(4, g), ...sweep.map((p) => p.lam)) * 1.06;
  const lineOf = (pts: [number, number][], s: { sx: (v: number) => number; sy: (v: number) => number }) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(s.sx(p[0]))},${px(s.sy(p[1]))}`).join('');

  const chartB1 = (
    <Chart
      height={half}
      x={th4}
      y={[0, lamTop]}
      xTicks={[0, 1, 2, 3, 4]}
      xLabel={en ? "spike strength θ" : "intensidad del pico θ"}
      yLabel={en ? "largest eigenvalue" : "mayor autovalor"}
      margin={{ left: 52 }}
      ariaLabel={en ? "Largest sample eigenvalue versus spike strength, with theoretical curve" : "Mayor autovalor muestral frente a la intensidad del pico, con la curva teórica"}
    >
      {(s) => (
        <g>
          <path d={curvePath(s, (t) => spikeEigLimit(t, g), 0, 4, 160)} fill="none" stroke="var(--ink)" strokeWidth={2.25} />
          <line x1={px(s.sx(thc))} x2={px(s.sx(thc))} y1={px(s.y1)} y2={px(s.y0)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
          <text x={px(s.sx(thc) + 4)} y={px(s.y1 + 12)} style={haloStyle}>
            √γ
          </text>
          {sweep.length > 1 && <path d={lineOf(sweep.map((p) => [p.theta, p.lam]), s)} fill="none" stroke="var(--viz-1)" strokeWidth={1.5} opacity={0.6} />}
          {sweep.map((p, i) => (
            <circle key={i} cx={px(s.sx(p.theta))} cy={px(s.sy(p.lam))} r={3.4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.25} />
          ))}
          <circle cx={px(s.sx(theta))} cy={px(s.sy(smp.top))} r={5.5} fill={ACCENT} stroke="var(--viz-surface)" strokeWidth={2} />
        </g>
      )}
    </Chart>
  );

  const chartB2 = (
    <Chart
      height={half}
      x={th4}
      y={[0, 1]}
      xTicks={[0, 1, 2, 3, 4]}
      yTicks={[0, 0.25, 0.5, 0.75, 1]}
      xLabel={en ? "spike strength θ" : "intensidad del pico θ"}
      yLabel={en ? "overlap cos²" : "solapamiento cos²"}
      margin={{ left: 52 }}
      ariaLabel={en ? "Squared overlap between sample and true eigenvectors versus spike strength, with theoretical curve" : "Solapamiento al cuadrado entre el autovector muestral y el verdadero frente a la intensidad del pico, con la curva teórica"}
    >
      {(s) => (
        <g>
          <path d={curvePath(s, (t) => spikeOverlapLimit(t, g), 0, 4, 160)} fill="none" stroke="var(--ink)" strokeWidth={2.25} />
          <line x1={px(s.sx(thc))} x2={px(s.sx(thc))} y1={px(s.y1)} y2={px(s.y0)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
          {sweep.length > 1 && <path d={lineOf(sweep.map((p) => [p.theta, p.ov]), s)} fill="none" stroke="var(--viz-1)" strokeWidth={1.5} opacity={0.6} />}
          {sweep.map((p, i) => (
            <circle key={i} cx={px(s.sx(p.theta))} cy={px(s.sy(p.ov))} r={3.4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.25} />
          ))}
          <circle cx={px(s.sx(theta))} cy={px(s.sy(smp.overlap))} r={5.5} fill={ACCENT} stroke="var(--viz-surface)" strokeWidth={2} />
        </g>
      )}
    </Chart>
  );

  // componentes del autovector
  const compMax = Math.max(0.05, ...Array.from(smp.comp));
  const chartC = (
    <Chart
      height={narrow ? 120 : 130}
      x={[0.5, P + 0.5]}
      y={[0, compMax * 1.1]}
      xTicks={[1, 30, 60, 90, 120]}
      yTicks={[0, Number((compMax / 2).toFixed(2)), Number(compMax.toFixed(2))]}
      xLabel={en ? "variable index" : "índice de la variable"}
      yLabel="v̂ᵢ²"
      margin={{ left: 54 }}
      ariaLabel={en ? "Squared components of the sample eigenvector with largest eigenvalue" : "Componentes al cuadrado del autovector muestral de mayor autovalor"}
    >
      {(s) => (
        <g>
          {Array.from(smp.comp).map((c, i) => {
            const x = s.sx(i + 0.5);
            const w = Math.max(1.2, (s.x1 - s.x0) / P - 0.8);
            const top = s.sy(c);
            return <rect key={i} x={px(x)} y={px(top)} width={px(w)} height={px(Math.max(0, s.y0 - top))} fill={i === 0 ? ACCENT : 'var(--viz-1)'} opacity={i === 0 ? 1 : 0.7} />;
          })}
          <text x={px(s.sx(1) + 12)} y={px(s.y1 + 11)} style={{ ...haloStyle, fill: 'var(--ink)' }}>
            {en ? "variable 1 (spike)" : "variable 1 (la del pico)"}
          </text>
        </g>
      )}
    </Chart>
  );

  return (
    <Widget
      onReset={reset}
      hint={en ? "Increase $\\theta$ from 0: observe when the largest eigenvalue leaves the bulk and when the eigenvector starts pointing to variable 1. Press “Sweep $\\theta$” to draw empirical curves." : "Sube $\\theta$ desde 0: mira cuándo el mayor autovalor sale del bulto y cuándo el autovector empieza a apuntar a la variable 1. Pulsa «Barrer $\\theta$» para dibujar las curvas empíricas."}
      controls={
        <>
          <Slider label={en ? "Spike strength $\\theta$" : "Intensidad del pico $\\theta$"} value={theta} min={0} max={4} step={0.05} onChange={setTheta} format={(v) => num(v, 2)} color={ACCENT} />
          <Slider label={en ? "Ratio $\\gamma = p/n$" : "Razón $\\gamma = p/n$"} value={gamma} min={0.1} max={1.5} step={0.05} onChange={setGamma} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={runSweep} disabled={progress !== null}>
              {progress !== null ? `${en ? "Sweeping" : "Barriendo"} ${Math.round(progress * 100)} %` : (en ? 'Sweep θ' : 'Barrer θ')}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$p$ and $n$" : "$p$ y $n$"} value={`${P} ${en ? "and" : "y"} ${n}`} />
          <Readout label={en ? "Threshold $\\sqrt{\\gamma}$" : "Umbral $\\sqrt{\\gamma}$"} value={num(thc, 3)} emphasis />
          <Readout label={en ? "Bulk edge $\\lambda_+$" : "Borde del bulto $\\lambda_+$"} value={num(hi, 3)} />
          <Readout label={en ? "$\\lambda_1$ of the sample" : "$\\lambda_1$ de la muestra"} value={num(smp.top, 3)} color={ACCENT} />
          <Readout label={en ? "$\\lambda_1$ theoretical limit" : "$\\lambda_1$ límite teórico"} value={num(limLam, 3)} />
          <Readout label={en ? "Second eigenvalue" : "Segundo autovalor"} value={num(bulkTop, 3)} />
          <Readout label={en ? "Overlap $\\cos^2$" : "Solapamiento $\\cos^2$"} value={num(smp.overlap, 3)} />
          <Readout label={en ? "$\\cos^2$ theoretical limit" : "$\\cos^2$ límite teórico"} value={num(limOv, 3)} />
          <Readout label={en ? "Angle to $\\vb{v}$" : "Ángulo con $\\vb{v}$"} value={`${num(angle, 1)}°`} />
          <Readout label={en ? "$\\cos^2$ if random" : "$\\cos^2$ si fuera al azar"} value={num(1 / P, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      {chartA}
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? 'eigenvalues of $\\mat{S}$' : 'autovalores de $\\mat{S}$'), color: 'var(--viz-1)', kind: 'area' },
            { label: (en ? 'MP density (bulk without spike)' : 'densidad de MP (el bulto, sin pico)'), color: 'var(--ink)', kind: 'line' },
            { label: (en ? '$\\lambda_1$ of this sample' : '$\\lambda_1$ de esta muestra'), color: ACCENT, kind: 'line' },
            { label: (en ? 'theoretical limit of $\\lambda_1$' : 'límite teórico de $\\lambda_1$'), color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>{chartB1}</div>
        <div style={{ minWidth: 0 }}>{chartB2}</div>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? 'theory ($p \\to \\infty$)' : 'teoría ($p \\to \\infty$)'), color: 'var(--ink)', kind: 'line' },
            { label: `${en ? "empirical sweep" : "barrido empírico"}, $p = ${P}$ (${en ? "mean of" : "media de"} ${SWEEP_REPS})`, color: 'var(--viz-1)', kind: 'dot' },
            { label: (en ? 'this sample' : 'esta muestra'), color: ACCENT, kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.75rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? "Sample eigenvector of the largest eigenvalue: $\\hat{v}_i^2$ (sum to 1)" : "Autovector muestral del mayor autovalor: $\\hat{v}_i^2$ (suman 1)"} />
      </div>
      {chartC}
    </Widget>
  );
}
