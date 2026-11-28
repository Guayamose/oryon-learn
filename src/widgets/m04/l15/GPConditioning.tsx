import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Slider, Toggle, Button, Readout, Legend, RichText, useAnimationFrame, clamp, type Vec2 } from '@/widgets/kit';
import { Region2, Path2, panelTitle, smallNote, useNarrow, num, cholesky, cholSolve, logdetChol, stdVec, type Mat } from './lib';

/*
  Interactivo 4 de m04-l15: condicionar una gaussiana sobre funciones.
  Pregunta: ¿qué significa condicionar una gaussiana de 50 dimensiones en unas pocas coordenadas?
  El vector f = (f(x_1), …, f(x_50)) sobre una rejilla de [0, 10] es N(0, K) con K_ij = exp(−(x_i − x_j)²/(2ℓ²)).
  El lector pulsa para observar y_j = f(x_j) + ruido en un punto de la rejilla y arrastra las observaciones en vertical.
  Descubre: la media condicional interpola, la banda ±2σ se estrecha cerca de los datos y vuelve a la previa
  lejos de ellos; arrastrar un dato en vertical mueve la media pero NO la banda (la covarianza condicional no
  depende de los valores observados); ℓ controla cuánto se propaga la información. Es regresión con procesos gaussianos.
  Las muestras posteriores se animan por círculos máximos, μ + L(ε_a cos φ + ε_b sin φ), que conservan la ley.
*/

const N = 50;
const X0 = 0;
const X1 = 10;
const XS = Array.from({ length: N }, (_, i) => X0 + ((X1 - X0) * i) / (N - 1));
const YL = 3.2;
const MEAN = 'var(--viz-1)';
const SAMPLE_COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const INIT = [
  { i: 8, y: 0.9 },
  { i: 22, y: -0.7 },
  { i: 37, y: 1.3 },
];

export default function GPConditioning({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [obs, setObs] = useState(INIT);
  const [ell, setEll] = useState(1.2);
  const [sn, setSn] = useState(0.05);
  const [showSamples, setShowSamples] = useState(true);
  const [animate, setAnimate] = useState(false);
  const [showCov, setShowCov] = useState(false);
  const [seed, setSeed] = useState(3);
  const [phase, setPhase] = useState(0);

  useAnimationFrame((_, dt) => setPhase((p) => p + 0.9 * dt), animate && showSamples);

  const K = useMemo<Mat>(() => XS.map((a) => XS.map((b) => Math.exp(-0.5 * ((a - b) / ell) ** 2))), [ell]);
  const idxKey = obs.map((o) => o.i).join(',');

  // covarianza posterior y matriz de ganancia: solo dependen de dónde se observa, no de los valores
  const post = useMemo(() => {
    const O = obs.map((o) => o.i);
    if (O.length === 0) return { G: null as Mat | null, Sig: K, A: null as Mat | null };
    const noiseVar = sn * sn + 1e-6;
    const A = O.map((i, a) => O.map((j, b) => K[i][j] + (a === b ? noiseVar : 0)));
    const KO = O.map((i) => K[i]); // m × N
    const G = cholSolve(A, KO); // A⁻¹ K_O:  (m × N)
    const Sig = K.map((row, i) => row.map((kij, j) => kij - O.reduce((s, o, a) => s + K[i][o] * G[a][j], 0)));
    return { G, Sig, A };
  }, [K, idxKey, sn]); // eslint-disable-line react-hooks/exhaustive-deps

  const ys = obs.map((o) => o.y);
  const mu = post.G ? XS.map((_, j) => post.G!.reduce((s, row, a) => s + row[j] * ys[a], 0)) : XS.map(() => 0);
  const sd = post.Sig.map((row, i) => Math.sqrt(Math.max(0, row[i])));

  const L = useMemo(() => cholesky(post.Sig.map((row, i) => row.map((v, j) => v + (i === j ? 1e-9 : 0))), 1e-10), [post.Sig]);
  const eps = useMemo(() => [0, 1, 2].map((k) => [stdVec(N, seed * 31 + 2 * k), stdVec(N, seed * 31 + 2 * k + 1)]), [seed]);
  const samples: Vec2[][] = showSamples
    ? eps.map(([ea, eb], k) => {
        const ph = phase + (2 * Math.PI * k) / 3;
        const c = Math.cos(ph);
        const s = Math.sin(ph);
        return XS.map((x, i) => {
          let v = mu[i];
          for (let j = 0; j <= i; j++) v += L[i][j] * (ea[j] * c + eb[j] * s);
          return [x, clamp(v, -YL - 1, YL + 1)] as Vec2;
        });
      })
    : [];

  const logEv = useMemo(() => {
    if (!post.A) return 0;
    const LA = cholesky(post.A, 0);
    const z = cholSolve(post.A, ys.map((y) => [y]));
    return -0.5 * (ys.reduce((s, y, a) => s + y * z[a][0], 0) + logdetChol(LA) + ys.length * Math.log(2 * Math.PI));
  }, [post.A, ys.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const band: Vec2[] = [...XS.map((x, i) => [x, mu[i] + 2 * sd[i]] as Vec2), ...XS.map((x, i) => [x, mu[i] - 2 * sd[i]] as Vec2).reverse()];
  const meanSd = sd.reduce((s, v) => s + v, 0) / N;

  const addObs = (p: Vec2) => {
    const i = clamp(Math.round(((p[0] - X0) / (X1 - X0)) * (N - 1)), 0, N - 1);
    const y = clamp(Math.round(p[1] * 100) / 100, -3, 3);
    setObs((old) => [...old.filter((o) => o.i !== i), { i, y }]);
  };

  const heat = useMemo(() => {
    if (!showCov) return null;
    const c = 4;
    let mx = 0;
    post.Sig.forEach((row) => row.forEach((v) => (mx = Math.max(mx, Math.abs(v)))));
    return (
      <svg viewBox={`0 0 ${N * c} ${N * c}`} style={{ width: '100%', maxWidth: 230, display: 'block', margin: '0 auto', borderRadius: 4, background: 'var(--viz-surface)', border: '1px solid var(--line)' }} role="img" aria-label={en ? "50 by 50 posterior covariance matrix" : "Matriz de covarianza posterior de 50 por 50"}>
        {post.Sig.map((row, i) =>
          row.map((v, j) =>
            Math.abs(v) < 1e-3 * mx ? null : <rect key={i * N + j} x={j * c} y={i * c} width={c + 0.1} height={c + 0.1} fill={v >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} fillOpacity={Math.min(1, Math.abs(v) / Math.max(mx, 1e-9))} />,
          ),
        )}
        {obs.map((o) => (
          <g key={o.i}>
            <line x1={o.i * c + c / 2} y1={0} x2={o.i * c + c / 2} y2={N * c} stroke="var(--ink-3)" strokeWidth={0.6} strokeDasharray="2 2" />
          </g>
        ))}
      </svg>
    );
  }, [showCov, post.Sig, idxKey, en]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setObs(INIT);
        setEll(1.2);
        setSn(0.05);
        setShowSamples(true);
        setAnimate(false);
        setShowCov(false);
        setSeed(3);
        setPhase(0);
      }}
      hint={en ? "Click the graph to observe the function at that grid point; drag points vertically. The mean moves, the band does not: it depends only on where you measure." : "Pulsa en el gráfico para observar la función en ese punto de la rejilla; arrastra los puntos en vertical. La media se mueve, la banda no: solo depende de dónde mides."}
      controls={
        <>
          <Slider label={en ? "Length scale $\\ell$" : "Escala de longitud $\\ell$"} value={ell} min={0.3} max={3} step={0.05} onChange={setEll} format={(v) => num(v, 2)} />
          <Slider label={en ? "Observation noise $\\sigma$" : "Ruido de observación $\\sigma$"} value={sn} min={0} max={0.6} step={0.01} onChange={setSn} format={(v) => num(v, 2)} />
          <Toggle label={en ? "Posterior samples" : "Muestras del posterior"} checked={showSamples} onChange={setShowSamples} />
          <Toggle label={en ? "Animate samples" : "Animar las muestras"} checked={animate} onChange={setAnimate} />
          <Toggle label={en ? "Covariance matrix" : "Matriz de covarianza"} checked={showCov} onChange={setShowCov} />
          <Button onClick={() => setObs((o) => o.slice(0, -1))} disabled={obs.length === 0}>{en ? "Remove last" : "\n            Quitar la última\n          "}</Button>
          <Button onClick={() => setObs([])} disabled={obs.length === 0}>{en ? "Clear all" : "\n            Borrar todas\n          "}</Button>
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New samples" : "Otras muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Gaussian dimension" : "Dimensión de la gaussiana"} value={String(N)} />
          <Readout label={en ? "Observed coordinates" : "Coordenadas observadas"} value={String(obs.length)} />
          <Readout label={en ? "Mean posterior standard deviation" : "Desviación posterior media"} value={num(meanSd, 3)} color={MEAN} emphasis />
          <Readout label={en ? "Maximum posterior standard deviation" : "Desviación posterior máxima"} value={num(Math.max(...sd), 3)} />
          <Readout label={en ? "Evidence $\\log p(\\vb{y})$" : "Evidencia $\\log p(\\vb{y})$"} value={obs.length ? num(logEv, 2) : (en ? "no data" : 'sin datos')} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: showCov && !narrow ? 'minmax(0, 2.2fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.5rem 1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={obs.length ? (en ? "Conditional mean, $\\pm 2\\sigma$ band and samples of $\\vb{f} \\given$ data" : 'Media condicional, banda $\\pm 2\\sigma$ y muestras de $\\vb{f} \\given$ datos') : (en ? "Prior: $\\vb{f} \\sim \\mathcal{N}(\\vb{0}, \\mat{K})$, no observations" : 'Previa: $\\vb{f} \\sim \\mathcal{N}(\\vb{0}, \\mat{K})$, sin observaciones')} />
          </div>
          <Plot x={[X0, X1]} y={[-YL, YL]} equal={false} height={narrow ? 260 : 320} grid="major" xStep={1} yStep={1} ticks margin={{ left: 28, bottom: 22 }} onClick={addObs} ariaLabel={en ? "Gaussian process: conditional mean, two-standard-deviation band and samples" : "Proceso gaussiano: media condicional, banda de dos desviaciones y muestras"}>
            <Path2 points={[[X0, 2], [X1, 2]]} color="var(--ink-3)" width={1} dashed />
            <Path2 points={[[X0, -2], [X1, -2]]} color="var(--ink-3)" width={1} dashed />
            <Region2 points={band} fill={MEAN} fillOpacity={0.16} />
            {samples.map((s, k) => (
              <Path2 key={k} points={s} color={SAMPLE_COLORS[k]} width={1.4} opacity={0.85} />
            ))}
            <Path2 points={XS.map((x, i) => [x, mu[i]] as Vec2)} color={MEAN} width={2.75} />
            {obs.map((o, a) => (
              <Draggable
                key={o.i}
                value={[XS[o.i], o.y]}
                onChange={(p) => setObs((old) => old.map((q, b) => (b === a ? { ...q, y: clamp(Math.round(p[1] * 100) / 100, -3, 3) } : q)))}
                constrain={(p) => [XS[o.i], p[1]]}
                color="var(--ink)"
                r={5.5}
                name={`${en ? "observation at x" : "observación en x"} = ${num(XS[o.i], 2)}`}
              />
            ))}
          </Plot>
        </div>
        {showCov && (
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? "Conditional covariance $50 \\times 50$" : "Covarianza condicional $50 \\times 50$"} />
            </div>
            {heat}
            <div style={{ ...smallNote, marginTop: '0.3rem' }}>
              <RichText text={en ? "Rows and columns of observed points (lines) nearly vanish; completely with zero noise. Drag an observation vertically: this matrix does not change." : "Las filas y columnas de los puntos observados (líneas) casi se vacían; del todo con ruido nulo. Arrastra un dato en vertical: esta matriz no cambia."} />
            </div>
          </div>
        )}
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: (en ? "conditional mean" : 'media condicional'), color: MEAN },
            { label: (en ? "±2σ band" : 'banda ±2σ'), color: MEAN, kind: 'area' },
            { label: (en ? "posterior samples" : 'muestras del posterior'), color: SAMPLE_COLORS[0] },
            { label: (en ? "prior ±2 band" : 'banda ±2 de la previa'), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
