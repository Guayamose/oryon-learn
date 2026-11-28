import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Button, Readout, Legend, Callout, RichText, ControlGroup } from '@/widgets/kit';
import {
  Chart,
  curvePath,
  densityBars,
  binDensity,
  covSpectrum,
  dataMatrix,
  makeMpCdf,
  ksDistance,
  mpDensity,
  mpEdges,
  mpAtom,
  DIST_LABEL,
  haloStyle,
  num,
  short,
  px,
  useNarrow,
  type EntryDist,
} from './lib';

/*
  Interactivo 1 de m02-l24: el bulto de Marchenko-Pastur.
  Pregunta: ¿qué forma tiene el espectro de una covarianza muestral cuando no hay ninguna estructura?
  El lector mueve n y p (es decir, γ = p/n) y cambia la distribución de las entradas. El histograma de los
  autovalores de S = X Xᵀ/n se superpone a la densidad de MP. Descubre que (1) el bulto depende solo de γ,
  (2) es universal respecto a la distribución de las entradas, y (3) con colas muy pesadas el bulto sigue
  siendo MP pero aparecen autovalores sueltos más allá del borde. Un «fantasma» permite comparar dos muestras.
*/

type Scenario = 'base' | 'square' | 'wide' | 'heavy';
const SCENARIOS: Record<Scenario, { label: string; n: number; p: number; dist: EntryDist }> = {
  base: { label: 'γ = 1/3', n: 600, p: 200, dist: 'gauss' },
  square: { label: 'γ ≈ 1', n: 300, p: 280, dist: 'gauss' },
  wide: { label: 'γ = 2', n: 150, p: 300, dist: 'gauss' },
  heavy: { label: 'Colas pesadas', n: 600, p: 200, dist: 't3' },
};

interface Ghost {
  edges: number[];
  dens: number[];
  label: string;
}


export default function MarchenkoPasturHistogram({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const distLabel = (d: EntryDist) => en ? ({ gauss: 'Gaussian', rademacher: 'Rademacher (±1)', t5: 'Student t, ν = 5', t3: 'Student t, ν = 3' })[d] : DIST_LABEL[d];
  const [n, setN] = useState(SCENARIOS.base.n);
  const [p, setP] = useState(SCENARIOS.base.p);
  const [dist, setDist] = useState<EntryDist>('gauss');
  const [seed, setSeed] = useState(7);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const narrow = useNarrow();
  // el escenario se resalta solo si los controles coinciden con él (al mover un deslizador deja de estarlo)
  const scenario = ((Object.keys(SCENARIOS) as Scenario[]).find((k) => SCENARIOS[k].n === n && SCENARIOS[k].p === p && SCENARIOS[k].dist === dist) ?? '') as Scenario;

  const g = p / n;
  const [lo, hi] = mpEdges(g);
  const atom = mpAtom(g);

  const eig = useMemo(() => covSpectrum(dataMatrix(p, n, dist, seed), p, n), [p, n, dist, seed]);
  const cdf = useMemo(() => makeMpCdf(g), [g]);
  const ks = useMemo(() => ksDistance(eig, cdf), [eig, cdf]);

  const lmax = eig[p - 1];
  const lmin = eig[0];
  const nz = useMemo(() => Array.from(eig).filter((v) => v > 1e-9), [eig]);
  const above = nz.filter((v) => v > hi * 1.0001).length;
  const mean = eig.reduce((a, b) => a + b, 0) / p;

  // dominio horizontal
  const x0d = lo > 0.35 ? Math.floor(lo * 8) / 10 : 0;
  const xmaxCap = Math.max(hi * 1.22, x0d + 0.5);
  const x1d = Math.min(Math.max(xmaxCap, lmax * 1.04), hi * 3.2);
  const overflow = lmax * 1.04 > x1d;
  const nb = Math.max(12, Math.min(44, Math.round(2.2 * Math.sqrt(p))));
  const hist = useMemo(() => binDensity(nz, x0d, x1d, nb, p), [nz, x0d, x1d, nb, p]);

  // el dominio y la altura máxima
  const barMax = Math.max(...hist.dens);
  const g1 = Math.max(g, 1e-6);
  const curveMax = (() => {
    let m = 0;
    for (let i = 1; i < 200; i++) m = Math.max(m, mpDensity(lo + ((hi - lo) * i) / 200, g1));
    return Math.min(m, barMax * 1.6 + 0.2);
  })();
  const ymax = Math.max(barMax, curveMax) * 1.12 + 1e-6;
  const yFmt = (v: number) => short(v, 2);

  const status = (() => {
    if (dist === 't3' && lmax > hi * 1.25)
      return { tone: 'warn' as const, text: en ? 'With $\\nu = 3$, entries have no fourth moment: the **bulk** follows MP, but isolated eigenvalues appear well beyond the edge.' : 'Con $\\nu = 3$ las entradas no tienen momento de orden 4: el **bulto** sigue la ley de MP, pero aparecen autovalores sueltos mucho más allá del borde.' };
    if (g > 1) return { tone: 'info' as const, text: en ? `There are more variables than samples: the matrix has rank $\\le n$ and ${num(atom * 100, 0)} % of eigenvalues are exactly 0 (MP atom).` : `Hay más variables que muestras: la matriz tiene rango $\\le n$ y el ${num(atom * 100, 0)} % de los autovalores es exactamente 0 (átomo de MP).` };
    if (g > 0.85) return { tone: 'info' as const, text: en ? 'With $\\gamma$ near 1, the bulk minimum approaches 0: sample covariance is nearly singular even when $n > p$.' : 'Con $\\gamma$ cerca de 1 el mínimo del bulto se acerca a 0: la covarianza muestral es casi singular aunque $n > p$.' };
    return null;
  })();

  const preset = (k: Scenario) => {
    const s = SCENARIOS[k];
    setN(s.n);
    setP(s.p);
    setDist(s.dist);
    setSeed(7);
  };

  const reset = () => {
    preset('base');
    setGhost(null);
  };

  // las etiquetas de los bordes van en el margen superior, para no chocar con las marcas del eje vertical
  const bulkLabelY = -8;
  const legendItems = [
    { label: (en ? 'eigenvalues of $\\mat{S}$' : 'autovalores de $\\mat{S}$'), color: 'var(--viz-1)', kind: 'area' as const },
    { label: (en ? 'Marchenko–Pastur density' : 'densidad de Marchenko-Pastur'), color: 'var(--ink)', kind: 'line' as const },
    { label: (en ? 'eigenvalues above $\\lambda_+$' : 'autovalores por encima de $\\lambda_+$'), color: 'var(--viz-8)', kind: 'dot' as const },
    ...(ghost ? [{ label: `${en ? "ghost" : "fantasma"}: ${ghost.label}`, color: 'var(--ink-3)', kind: 'dash' as const }] : []),
  ];

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change $n$, $p$ and the entry distribution. Save a “ghost” and compare: what changes from Gaussian to Rademacher? What about $\\nu = 3$?" : "Cambia $n$, $p$ y la distribución de las entradas. Guarda un «fantasma» y compara: ¿qué cambia al pasar de gaussiana a Rademacher? ¿Y a $\\nu = 3$?"}
      controls={
        <>
          <Segmented<Scenario>
            label={en ? "Scenarios" : "Escenarios"}
            value={scenario}
            options={(Object.keys(SCENARIOS) as Scenario[]).map((k) => ({ value: k, label: en && k === 'heavy' ? 'Heavy tails' : SCENARIOS[k].label }))}
            onChange={preset}
          />
          <Slider label={en ? "Samples $n$" : "Muestras $n$"} value={n} min={20} max={1500} step={10} onChange={(v) => setN(v)} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label="Variables $p$" value={p} min={10} max={300} step={5} onChange={(v) => setP(v)} format={(v) => String(v)} color="var(--viz-3)" />
          <Select<EntryDist>
            label={en ? "Entries of $\\mat{X}$ (mean 0, variance 1)" : "Entradas de $\\mat{X}$ (media 0, varianza 1)"}
            value={dist}
            options={(Object.keys(DIST_LABEL) as EntryDist[]).map((k) => ({ value: k, label: distLabel(k) }))}
            onChange={setDist}
          />
          <ControlGroup>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
              <Button
                onClick={() => setGhost({ edges: hist.edges, dens: hist.dens, label: `${distLabel(dist)}, $p=${p}$, $n=${n}$` })}
                title={en ? "Save the current histogram as a dotted outline" : "Guarda el histograma actual como contorno punteado"}
              >
                {en ? "Save ghost" : "Guardar fantasma"}
              </Button>
              {ghost && <Button onClick={() => setGhost(null)}>{en ? "Remove" : "Quitar"}</Button>}
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="$\gamma = p/n$" value={num(g, 3)} emphasis />
          <Readout label={en ? "MP edges $\\lambda_\\mp$" : "Bordes de MP $\\lambda_\\mp$"} value={`${num(lo, 3)}  ${en ? "and" : "y"}  ${num(hi, 3)}`} />
          <Readout label={en ? "Smallest and largest eigenvalues" : "Menor y mayor autovalor"} value={`${num(lmin, 3)}  ${en ? "and" : "y"}  ${num(lmax, 3)}`} />
          <Readout label={en ? "Above $\\lambda_+$" : "Por encima de $\\lambda_+$"} value={String(above)} color="var(--viz-8)" />
          <Readout label={en ? "Kolmogorov distance to MP" : "Distancia de Kolmogorov a MP"} value={num(ks, 3)} />
          <Readout label={en ? "Mean eigenvalue" : "Media de los autovalores"} value={num(mean, 3)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Chart
        height={narrow ? 300 : 360}
        x={[x0d, x1d]}
        y={[0, ymax]}
        xLabel={en ? "sample covariance eigenvalue λ" : "autovalor λ de la covarianza muestral"}
        yLabel={en ? "density" : "densidad"}
        yFormat={yFmt}
        margin={{ top: 26 }}
        ariaLabel={en ? `Histogram of the ${p} sample covariance eigenvalues from ${n} observations and Marchenko–Pastur density` : `Histograma de los ${p} autovalores de la covarianza muestral con ${n} observaciones y densidad de Marchenko-Pastur`}
      >
        {(s) => (
          <g>
            {densityBars(s, hist)}
            {ghost && (
              <path
                d={ghost.dens
                  .map((d, i) => `${i === 0 ? 'M' : 'L'}${px(s.sx(ghost.edges[i]))},${px(s.sy(Math.min(d, ymax)))}L${px(s.sx(ghost.edges[i + 1]))},${px(s.sy(Math.min(d, ymax)))}`)
                  .join('')}
                fill="none"
                stroke="var(--ink-3)"
                strokeWidth={1.75}
                strokeDasharray="4 3"
              />
            )}
            {/* bordes teóricos */}
            {[lo, hi].map((e, i) =>
              e > x0d && e < x1d ? (
                <g key={i}>
                  <line x1={px(s.sx(e))} x2={px(s.sx(e))} y1={px(s.y1)} y2={px(s.y0)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
                  <text x={px(s.sx(e) + (i === 0 ? -4 : 4))} y={px(s.y1 + bulkLabelY)} textAnchor={i === 0 ? 'end' : 'start'} style={haloStyle}>
                    {i === 0 ? 'λ₋' : 'λ₊'} = {num(e, 2)}
                  </text>
                </g>
              ) : null,
            )}
            {/* átomo en 0 */}
            {atom > 0 && (
              <g>
                <line x1={px(s.sx(0) + 2)} x2={px(s.sx(0) + 2)} y1={px(s.sy(ymax * 0.86))} y2={px(s.y0)} stroke="var(--viz-1)" strokeWidth={5} strokeLinecap="round" opacity={0.85} />
                <text x={px(s.sx(0) + 12)} y={px(s.sy(ymax * 0.86) + 10)} style={haloStyle}>
                  {en ? "atom at 0: mass " : "átomo en 0: masa "}{num(atom, 2)}
                </text>
              </g>
            )}
            {/* densidad de MP */}
            <path d={curvePath(s, (x) => Math.min(mpDensity(x, g1), ymax), Math.max(lo, x0d), Math.min(hi, x1d), 300)} fill="none" stroke="var(--ink)" strokeWidth={2.25} />
            {/* autovalores fuera del bulto */}
            {nz
              .filter((v) => v > hi * 1.0001 && v <= x1d)
              .map((v, i) => (
                <g key={`o${i}`}>
                  <line x1={px(s.sx(v))} x2={px(s.sx(v))} y1={px(s.y0)} y2={px(s.y0 - 16)} stroke="var(--viz-8)" strokeWidth={2.5} strokeLinecap="round" />
                </g>
              ))}
            {nz.length > 0 && lmax > hi * 1.0001 && (
              <text x={px(Math.min(s.sx(Math.min(lmax, x1d)) - 6, s.x1 - 4))} y={px(s.y1 + 16)} textAnchor="end" style={{ ...haloStyle, fill: 'var(--viz-8)' }}>
                {overflow ? `λmax = ${num(lmax, 2)} →` : `λmax = ${num(lmax, 2)}`}
              </text>
            )}
          </g>
        )}
      </Chart>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend items={legendItems} />
      </div>
    </Widget>
  );
}
