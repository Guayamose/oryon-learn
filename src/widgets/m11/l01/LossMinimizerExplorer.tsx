import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Region, Slider, Readout, Legend, Select, Segmented, Draggable, Callout, RichText, useNarrow, num, pct, clamp, type Vec2 } from '@/widgets/kit';
import { lognormal, mixture, expectedLoss, minimizer, quantile, PlotText, panelTitle, type Dist, type RegLoss } from './lib';

/*
  Interactivo 1 de m11-l01: el funcional que estima cada pérdida.
  Modelo explícito: la distribución condicional de Y dado x es una lognormal LogNormal(0, σ²) (cola larga a la derecha)
  o una mezcla (1 − π) N(0, 1) + π N(μₒ, 0.5²) (un grupo de outliers). Para la pérdida elegida se calcula en forma
  cerrada la pérdida esperada E[L(Y, c)] (con esperanzas parciales) y su minimizador (bisección sobre la derivada).
  Descubre: la cuadrática persigue la media arrastrada por la cola, la absoluta se queda en la mediana, Huber interpola
  según δ, la pinball da el cuantil τ y la cuadrática asimétrica el expectil τ.
*/

type Family = 'lognormal' | 'mixture';
const LOSSES: { value: RegLoss; label: string }[] = [
  { value: 'sq', label: 'Cuadrática' },
  { value: 'abs', label: 'Absoluta' },
  { value: 'huber', label: 'Huber' },
  { value: 'pinball', label: 'Pinball (cuantil)' },
  { value: 'expectile', label: 'Cuadrática asimétrica' },
];
const FUNCTIONAL: Record<RegLoss, string> = {
  sq: 'media',
  abs: 'mediana',
  huber: 'localización de Huber',
  pinball: 'cuantil',
  expectile: 'expectil',
};
const COL = { mean: 'var(--viz-1)', median: 'var(--viz-3)', star: 'var(--viz-5)', dens: 'var(--ink-2)' };
const RANGE: Record<Family, [number, number]> = { lognormal: [-0.4, 7.6], mixture: [-4, 11] };

export default function LossMinimizerExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const lossLabels: Record<RegLoss, string> = { sq: 'Squared', abs: 'Absolute', huber: 'Huber', pinball: 'Pinball (quantile)', expectile: 'Asymmetric squared' };
  const functionalLabels: Record<RegLoss, string> = { sq: 'mean', abs: 'median', huber: 'Huber location', pinball: 'quantile', expectile: 'expectile' };
  const narrow = useNarrow();
  const [family, setFamily] = useState<Family>('lognormal');
  const [sigma, setSigma] = useState(1);
  const [w, setW] = useState(0.1);
  const [muO, setMuO] = useState(7);
  const [loss, setLoss] = useState<RegLoss>('sq');
  const [delta, setDelta] = useState(1);
  const [tau, setTau] = useState(0.9);

  const d: Dist = useMemo(
    () =>
      family === 'lognormal'
        ? lognormal(sigma)
        : mixture([
            { w: 1 - w, mu: 0, sd: 1 },
            { w, mu: muO, sd: 0.5 },
          ]),
    [family, sigma, w, muO],
  );
  const [x0, x1] = RANGE[family];
  const lo = family === 'lognormal' ? 0.001 : x0;

  const median = quantile(d, 0.5, lo, x1);
  const star = minimizer(d, loss, delta, tau, lo, x1);
  const minVal = expectedLoss(d, loss, star, delta, tau);

  const { dens, dMax, lossPts, lMax } = useMemo(() => {
    const n = 360;
    const dens: Vec2[] = [];
    let dMax = 0;
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      const v = d.pdf(x);
      dens.push([x, v]);
      dMax = Math.max(dMax, v);
    }
    // la curva de pérdida se dibuja como exceso sobre su mínimo; la escala vertical, hasta el valor en los extremos visibles
    const lossPts: Vec2[] = [];
    let lMax = 1e-9;
    for (let k = 0; k <= 240; k++) {
      const c = x0 + ((x1 - x0) * k) / 240;
      const v = expectedLoss(d, loss, c, delta, tau) - minVal;
      lossPts.push([c, v]);
    }
    // escala: el exceso al alejarse 2.5 unidades del mínimo, para que la forma (no el valor absoluto) sea comparable
    for (const [c, v] of lossPts) if (Math.abs(c - star) <= 2.5) lMax = Math.max(lMax, v);
    // la pérdida esperada es convexa en c: los puntos por debajo del techo forman un único tramo
    return { dens, dMax: dMax * 1.12, lossPts: lossPts.filter(([, v]) => v <= lMax * 1.28), lMax };
  }, [d, loss, delta, tau, x0, x1, minVal, star]);

  const tex = family === 'lognormal' ? String.raw`Y \sim \mathrm{LogNormal}(0, ${num(sigma, 2)}^2)` : String.raw`Y \sim ${num(1 - w, 2)}\,\Normal(0, 1) + ${num(w, 2)}\,\Normal(${num(muO, 1)}, 0.5^2)`;
  const Fstar = d.cdf(star);
  const inBand = d.cdf(star + delta) - d.cdf(star - delta);
  const lbl = { fontWeight: 400, fontSize: narrow ? 9.5 : 11, fill: 'var(--viz-text)' } as const;
  const ticks = family === 'lognormal' ? [0, 1, 2, 3, 4, 5, 6, 7] : [-4, -2, 0, 2, 4, 6, 8, 10];
  const out = (v: number) => v < x0 || v > x1;
  const vis = (v: number) => clamp(v, x0, x1);

  const message = (() => {
    if (en) {
      if (loss === 'sq') return `The mean is at percentile ${num(100 * d.cdf(d.mean), 0)}: the tail pulls it far from the typical value.`;
      if (loss === 'abs') return 'The median leaves half the mass on each side; the tail does not move it, however far away.';
      if (loss === 'huber') return `Huber treats residuals below $\\delta$ (${pct(inBand, 0)} of the mass) quadratically and the rest absolutely.`;
      if (loss === 'pinball') return `At the minimizer, $F(c^\\star) = ${num(Fstar, 3)} = \\tau$: the $\\tau$ quantile.`;
      return `The expectile balances $\\tau\\,\\E(Y - c)_+$ with $(1 - \\tau)\\,\\E(c - Y)_+$. It lies at percentile ${num(100 * Fstar, 0)}, not ${num(100 * tau, 0)}.`;
    }
    if (loss === 'sq') return `La media está en el percentil ${num(100 * d.cdf(d.mean), 0)}: la cola la arrastra lejos del valor típico.`;
    if (loss === 'abs') return 'La mediana deja la mitad de la masa a cada lado; la cola no la mueve, por lejos que esté.';
    if (loss === 'huber') return `Huber trata como cuadráticos los residuos de menos de $\\delta$ (el ${pct(inBand, 0)} de la masa) y como absolutos el resto.`;
    if (loss === 'pinball') return `En el minimizador, $F(c^\\star) = ${num(Fstar, 3)} = \\tau$: es el cuantil $\\tau$.`;
    return `El expectil iguala $\\tau\\,\\E(Y - c)_+$ con $(1 - \\tau)\\,\\E(c - Y)_+$. Queda en el percentil ${num(100 * Fstar, 0)}, no en el ${num(100 * tau, 0)}.`;
  })();

  return (
    <Widget
      onReset={() => {
        setFamily('lognormal');
        setSigma(1);
        setW(0.1);
        setMuO(7);
        setLoss('sq');
        setDelta(1);
        setTau(0.9);
      }}
      hint={en ? 'Choose the loss and reshape the distribution. The magenta point minimizes expected loss.' : 'Elige la pérdida y deforma la distribución. El punto magenta es el minimizador de la pérdida esperada.'}
      controls={
        <>
          <Segmented
            label={en ? 'Distribution of $Y \\mid x$' : 'Distribución de $Y \\mid x$'}
            value={family}
            options={[
              { value: 'lognormal', label: en ? 'Long tail' : 'Cola larga' },
              { value: 'mixture', label: en ? 'With outliers' : 'Con outliers' },
            ]}
            onChange={setFamily}
          />
          {family === 'lognormal' ? (
            <Slider label={en ? 'Skew $\\sigma$ of $\\log Y$' : 'Asimetría $\\sigma$ de $\\log Y$'} value={sigma} min={0.1} max={1.3} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          ) : (
            <>
              <Slider label={en ? 'Outlier weight $\\pi$' : 'Peso $\\pi$ de los outliers'} value={w} min={0} max={0.3} step={0.01} onChange={setW} format={(v) => num(v, 2)} />
              <Slider label={en ? 'Outlier position $\\mu_o$' : 'Posición $\\mu_o$ de los outliers'} value={muO} min={2} max={10} step={0.1} onChange={setMuO} format={(v) => num(v, 1)} />
            </>
          )}
          <Select label={en ? 'Loss' : 'Pérdida'} value={loss} options={LOSSES.map((item) => ({ ...item, label: en ? lossLabels[item.value] : item.label }))} onChange={setLoss} />
          {loss === 'huber' && <Slider label={en ? 'Huber threshold $\\delta$' : 'Umbral $\\delta$ de Huber'} value={delta} min={0.05} max={5} step={0.05} onChange={setDelta} format={(v) => num(v, 2)} />}
          {(loss === 'pinball' || loss === 'expectile') && <Slider label={en ? 'Level $\\tau$' : 'Nivel $\\tau$'} value={tau} min={0.05} max={0.95} step={0.01} onChange={setTau} format={(v) => num(v, 2)} />}
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Minimizer' : 'Minimizador'} $c^\\star$ (${en ? functionalLabels[loss] : FUNCTIONAL[loss]})`} value={num(star, 3)} color={COL.star} emphasis />
          <Readout label={en ? 'Mean $\\E Y$' : 'Media $\\E Y$'} value={num(d.mean, 3)} color={COL.mean} />
          <Readout label={en ? 'Median' : 'Mediana'} value={num(median, 3)} color={COL.median} />
          <Readout label="$\Pr(Y \le c^\star)$" value={num(Fstar, 3)} />
          <Readout label="$\E[L(Y, c^\star)]$" value={num(minVal, 3)} />
          <Callout tone="info">
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ ...panelTitle, marginBottom: '0.15rem' }}>
        <RichText text={`${en ? 'Density of' : 'Densidad de'} $${tex}$`} />
      </div>
      <Plot x={[x0, x1]} y={[-dMax * 0.16, dMax]} equal={false} height={narrow ? 150 : 175} grid={false} axes={false} ticks={false} margin={{ left: 10, right: 10, top: 6, bottom: 2 }} ariaLabel={en ? 'Y density with mean, median, and chosen loss minimizer' : 'Densidad de Y con la media, la mediana y el minimizador de la pérdida elegida'}>
        <Region f={d.pdf} a={x0} b={x1} color={COL.dens} opacity={0.08} samples={240} />
        <Curve points={dens} color={COL.dens} width={2} />
        <Segment from={[x0, 0]} to={[x1, 0]} color="var(--viz-axis)" width={1} />
        {ticks.map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 10]} style={lbl}>
            {num(v, 0)}
          </PlotText>
        ))}
        <Segment from={[vis(star), 0]} to={[vis(star), dMax]} color={COL.star} width={3} />
        {/* media y mediana encima del minimizador, para que se vean cuando coinciden con él */}
        {!out(d.mean) && <Segment from={[d.mean, 0]} to={[d.mean, dMax * 0.92]} color={COL.mean} width={2} dashed />}
        {!out(median) && <Segment from={[median, 0]} to={[median, dMax * 0.92]} color={COL.median} width={2} dashed />}
        {out(star) && (
          <PlotText at={[vis(star), dMax * 0.6]} anchor={star > x1 ? 'end' : 'start'} offset={[star > x1 ? -6 : 6, 0]} style={{ fill: COL.star }}>
            {star > x1 ? `→ ${num(star, 2)}` : `${num(star, 2)} ←`}
          </PlotText>
        )}
        {family === 'mixture' && w > 0 && (
          <Draggable
            value={[muO, Math.min(dMax * 0.95, d.pdf(muO) + dMax * 0.08)]}
            onChange={(p) => setMuO(clamp(Math.round(p[0] * 10) / 10, 2, 10))}
            constrain={(p) => [clamp(p[0], 2, 10), Math.min(dMax * 0.95, d.pdf(muO) + dMax * 0.08)]}
            color="var(--viz-8)"
            r={7}
            name={en ? 'outlier group position' : 'posición del grupo de outliers'}
          />
        )}
      </Plot>
      <div style={{ ...panelTitle, marginTop: '0.35rem' }}>
        <RichText text={en ? 'Expected loss $\\E[L(Y, c)]$ minus its minimum, against constant $c$' : 'Pérdida esperada $\\E[L(Y, c)]$ menos su mínimo, según la constante $c$'} />
      </div>
      <Plot x={[x0, x1]} y={[-lMax * 0.14, lMax * 1.3]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 10, right: 10, top: 6, bottom: 2 }} ariaLabel={en ? 'Expected loss against constant c' : 'Pérdida esperada en función de la constante c'}>
        <Segment from={[x0, 0]} to={[x1, 0]} color="var(--viz-axis)" width={1} />
        {ticks.map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 10]} style={lbl}>
            {num(v, 0)}
          </PlotText>
        ))}
        {!out(d.mean) && <Segment from={[d.mean, 0]} to={[d.mean, lMax * 1.25]} color={COL.mean} width={1.5} dashed opacity={0.7} />}
        {!out(median) && <Segment from={[median, 0]} to={[median, lMax * 1.25]} color={COL.median} width={1.5} dashed opacity={0.7} />}
        <Curve points={lossPts} color={COL.star} width={2.5} />
        {!out(star) && <PointMark at={[star, 0]} color={COL.star} r={6} />}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'mean' : 'media', color: COL.mean, kind: 'dash' },
            { label: en ? 'median' : 'mediana', color: COL.median, kind: 'dash' },
            { label: en ? 'chosen loss minimizer $c^\\star$' : 'minimizador $c^\\star$ de la pérdida elegida', color: COL.star, kind: 'line' },
            ...(family === 'mixture' ? [{ label: en ? 'drag the outlier group' : 'arrastra el grupo de outliers', color: 'var(--viz-8)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
