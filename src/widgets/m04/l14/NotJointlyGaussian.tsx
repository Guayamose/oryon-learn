import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, PointMark, Slider, Segmented, Button, Readout, Legend, Callout, RichText, rng, type Vec2 } from '@/widgets/kit';
import { PointCloud, PlotText, Region2, panelTitle, twoCols, useNarrow, num, normCdf, normPdf } from './lib';

/*
  Interactivo 3 de m04-l14: marginales normales, conjunta no gaussiana.
  X ~ N(0, 1) e Y = X si |X| < c, Y = −X si |X| ≥ c. Por la simetría de la normal, Y ~ N(0, 1) para todo c.
  Cov(X, Y) = 2 E[X²; |X| < c] − 1 = ρ(c) = 2(2Φ(c) − 1) − 4cφ(c) − 1 va de −1 (c = 0) a 1 (c = ∞),
  así que se anula en un c* ≈ 1.538, donde X e Y son incorreladas, normales y, sin embargo, dependientes (Y = ±X).
  La combinación X + Y vale 2X con |X| < c y 0 en el resto: tiene un átomo en 0 de masa 2(1 − Φ(c)), luego no es normal.
*/

const N = 1000;
const rho = (c: number) => 2 * (2 * normCdf(c) - 1) - 4 * c * normPdf(c) - 1;
const cStar = (() => {
  let lo = 0.01;
  let hi = 5;
  for (let i = 0; i < 60; i++) {
    const m = 0.5 * (lo + hi);
    if (rho(m) < 0) lo = m;
    else hi = m;
  }
  return 0.5 * (lo + hi);
})();

type View = 'x' | 'y' | 'sum';

export default function NotJointlyGaussian({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [c, setC] = useState(Math.round(cStar * 100) / 100);
  const [view, setView] = useState<View>('sum');

  const xs = useMemo(() => {
    const g = rng(215); // semilla con varianza muestral ≈ 1: en c* la correlación muestral ronda la exacta (0)
    return Array.from({ length: N }, () => g.normal());
  }, []);
  const inside = xs.map((x) => Math.abs(x) < c);
  const ys = xs.map((x, i) => (inside[i] ? x : -x));
  const pts = useMemo(() => xs.map((x, i) => [x, ys[i]] as Vec2), [xs, c]); // eslint-disable-line react-hooks/exhaustive-deps
  const colors = inside.map((b) => (b ? 'var(--viz-1)' : 'var(--viz-8)'));

  // estadísticos empíricos
  const stats = (() => {
    const mx = xs.reduce((sum, x) => sum + x, 0) / N;
    const my = ys.reduce((sum, y) => sum + y, 0) / N;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < N; i++) {
      const dx = xs[i] - mx;
      const dy = ys[i] - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    return { vx: sxx / N, vy: syy / N, r: sxy / Math.sqrt(sxx * syy) };
  })();
  const rExact = rho(c);
  const atom = 2 * (1 - normCdf(c));
  const sumVals = xs.map((x, i) => x + ys[i]);

  // histograma del panel elegido
  const hist = (() => {
    const vals = view === 'x' ? xs : view === 'y' ? ys : sumVals;
    const lim = view === 'sum' ? 6 : 4;
    const w = 0.25;
    // con X + Y, la cubeta central es [−w/2, w/2): el átomo en 0 queda centrado en su barra
    const start = view === 'sum' ? -lim - w / 2 : -lim;
    const bins = Math.round((-2 * start) / w);
    const counts = new Array<number>(bins).fill(0);
    for (const v of vals) {
      const k = Math.floor((v - start) / w);
      if (k >= 0 && k < bins) counts[k]++;
    }
    const sd = view === 'sum' ? Math.sqrt(2 + 2 * rExact) : 1;
    const dens = counts.map((n) => n / (N * w));
    const curve: Vec2[] = Array.from({ length: 161 }, (_, i) => {
      const x = -lim + (2 * lim * i) / 160;
      return [x, normPdf(x / sd) / sd] as Vec2;
    });
    return { lim, start, bins, w, dens, curve, sd, ymax: Math.max(0.5, ...dens, normPdf(0) / sd) * 1.12 };
  })();

  const rhoCurve: Vec2[] = useMemo(() => Array.from({ length: 141 }, (_, i) => [(3.5 * i) / 140, rho((3.5 * i) / 140)] as Vec2), []);

  const near0 = Math.abs(rExact) < 0.03;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setC(Math.round(cStar * 100) / 100);
        setView('sum');
      }}
      hint={tr("Mueve $c$: las dos leyes marginales siguen siendo $\\mathcal{N}(0, 1)$. La correlación teórica tiende a $-1$ y $1$ en los extremos; cerca de $c^*$ se aproxima a cero, aunque $Y = \\pm X$. Mira el histograma de $X + Y$.", "Move $c$: both marginal laws remain $\\mathcal{N}(0, 1)$. The theoretical correlation approaches $-1$ and $1$ at the limits; near $c^*$ it is close to zero, although $Y = \\pm X$. Inspect the $X + Y$ histogram.")}
      controls={
        <>
          <Slider label={tr("Umbral $c$", "Threshold $c$")} value={c} min={0.05} max={3.5} step={0.01} onChange={setC} format={(v) => num(v, 2)} />
          <Button onClick={() => setC(Math.round(cStar * 100) / 100)}>{tr("Aproximar c*", "Near c*")}</Button>
          <Segmented label={tr("Histograma de", "Histogram of")} value={view} options={[{ value: 'x', label: '$X$' }, { value: 'y', label: '$Y$' }, { value: 'sum', label: '$X + Y$' }]} onChange={setView} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("$\\operatorname{Corr}(X, Y)$ exacta", "Exact $\\operatorname{Corr}(X, Y)$")} value={num(rExact, 3)} emphasis />
          <Readout label={tr("$\\operatorname{Corr}(X, Y)$ en la muestra", "Sample $\\operatorname{Corr}(X, Y)$")} value={num(stats.r, 3)} />
          <Readout label={tr("Varianzas muestrales centradas (divisor $N$)", "Centered sample variances (divisor $N$)")} value={`${num(stats.vx, 2)},  ${num(stats.vy, 2)}`} />
          <Readout label="$\operatorname{Corr}(X^2, Y^2)$" value="1.000" />
          <Readout label="$\Pr(X + Y = 0)$" value={num(atom, 3)} color="var(--viz-8)" />
          {near0 && (
            <Callout tone="warn">
              <RichText text={tr("Cerca de $c^*$ la correlación es pequeña; en $c^*$ es cero. En ambos casos $Y$ es función de $X$ y $(X, Y)$ no es gaussiana.", "Near $c^*$ correlation is small; at $c^*$ it is zero. In either case $Y$ is a function of $X$ and $(X, Y)$ is not jointly Gaussian.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Muestra de $(X, Y)$: cae sobre dos rectas", "Sample of $(X, Y)$: lies on two lines")} />
          </div>
          <Plot x={[-3.5, 3.5]} y={[-3.5, 3.5]} height={narrow ? 300 : 330} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={tr("Muestra de X e Y en forma de aspa", "X-shaped sample of X and Y")}>
            <Segment from={[-3.5, -3.5]} to={[3.5, 3.5]} color="var(--viz-1)" width={1} dashed opacity={0.5} />
            <Segment from={[-3.5, 3.5]} to={[3.5, -3.5]} color="var(--viz-8)" width={1} dashed opacity={0.5} />
            <Segment from={[-c, -3.5]} to={[-c, 3.5]} color="var(--ink-3)" width={1} dashed opacity={0.8} />
            <Segment from={[c, -3.5]} to={[c, 3.5]} color="var(--ink-3)" width={1} dashed opacity={0.8} />
            <PointCloud points={pts} r={2.5} colors={colors} opacity={0.75} stroke="none" />
            <PlotText at={[c, 3.2]} offset={[12, 0]} anchor="start" style={{ fontSize: 11 }}>
              {'c'}
            </PlotText>
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$\\abs{X} < c$: $Y = X$', color: 'var(--viz-1)', kind: 'dot' },
                { label: '$\\abs{X} \\ge c$: $Y = -X$', color: 'var(--viz-8)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={view === 'x' ? tr("Histograma de $X$ y su densidad $\\mathcal{N}(0, 1)$", "Histogram of $X$ and its $\\mathcal{N}(0, 1)$ density") : view === 'y' ? tr("Histograma de $Y$ y su densidad $\\mathcal{N}(0, 1)$", "Histogram of $Y$ and its $\\mathcal{N}(0, 1)$ density") : tr("Histograma de $X + Y$: la barra roja contiene el átomo y valores próximos; la curva es una normal de igual varianza", "Histogram of $X + Y$: the red bin contains the atom and nearby values; the curve is a normal with the same variance")} />
          </div>
          <Plot x={[-hist.lim, hist.lim]} y={[-0.06 * hist.ymax, hist.ymax]} equal={false} height={narrow ? 170 : 180} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 6, right: 8 }} ariaLabel={tr("Histograma comparado con la densidad normal", "Histogram compared with normal density")}>
            <Segment from={[-hist.lim, 0]} to={[hist.lim, 0]} color="var(--viz-axis)" width={1.25} />
            {hist.dens.map((h, i) => {
              const x0 = Math.max(-hist.lim, hist.start + i * hist.w);
              const x1 = Math.min(hist.lim, hist.start + (i + 1) * hist.w);
              const isAtom = view === 'sum' && Math.abs(hist.start + (i + 0.5) * hist.w) < 1e-9;
              return h > 0 ? (
                <Region2 key={i} points={[[x0 + 0.01, 0], [x0 + 0.01, h], [x1 - 0.01, h], [x1 - 0.01, 0]]} fill={isAtom ? 'var(--viz-8)' : 'var(--viz-1)'} fillOpacity={isAtom ? 0.8 : 0.45} />
              ) : null;
            })}
            <Curve points={hist.curve} color="var(--ink)" width={2} />
            {[-Math.floor((hist.lim - 1) / 2) * 2, 0, Math.floor((hist.lim - 1) / 2) * 2].map((t) => (
              <PlotText key={t} at={[t, -0.03 * hist.ymax]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
                {String(t).replace('-', '−')}
              </PlotText>
            ))}
          </Plot>
          <div style={panelTitle}>
            <RichText text={tr("$\\operatorname{Corr}(X, Y) = \\rho(c)$ según $c$", "$\\operatorname{Corr}(X, Y) = \\rho(c)$ as a function of $c$")} />
          </div>
          <Plot x={[0, 3.5]} y={[-1.25, 1.2]} equal={false} height={narrow ? 150 : 150} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 6, right: 8 }} ariaLabel={tr("Correlación de X e Y según el umbral c", "Correlation of X and Y by threshold c")}>
            {[0, 1, 2, 3].map((t) => (
              <Segment key={t} from={[t, -1]} to={[t, 1]} color="var(--viz-grid)" width={1} />
            ))}
            <Segment from={[0, 0]} to={[3.5, 0]} color="var(--viz-axis)" width={1.25} />
            <Curve points={rhoCurve} color="var(--viz-5)" width={2.5} />
            <Segment from={[cStar, 0]} to={[cStar, -1]} color="var(--ink-3)" width={1} dashed />
            <PointMark at={[cStar, 0]} color="var(--ink-2)" r={4.5} hollow />
            <PlotText at={[cStar, -1.12]} style={{ fontSize: 10.5 }}>
              {`c* = ${num(cStar, 3)}`}
            </PlotText>
            <PlotText at={[0.02, 1.08]} anchor="start" style={{ fontSize: 10.5, fontWeight: 400, fill: 'var(--viz-text)' }}>
              {'ρ = 1'}
            </PlotText>
            <PointMark at={[c, rExact]} color="var(--viz-5)" r={6} />
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
