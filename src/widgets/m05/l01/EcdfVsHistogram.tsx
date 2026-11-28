import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, PointMark, Slider, Toggle, Readout, Callout, Legend, RichText, rng, ROLE, FunctionGraph, type Vec2 } from '@/widgets/kit';
import { sorted, ecdfSteps, ecdfAt, ksDistance, histogram, countPeaks, quantile1, quantile7 } from './stats';
import { num, Box, XAxis, PlotText, PlotTitle, useNarrow } from './lib';

/*
  Interactivo 3 de m05-l01: histograma frente a ECDF.
  Pregunta: ¿qué parte de lo que ves en un histograma es de los datos y qué parte es de tus elecciones?
  Una muestra bimodal de 60 datos. El lector cambia el ancho y el origen de las clases y ve aparecer o desaparecer
  modas; el mapa de abajo cuenta las modas para todas las combinaciones (ancho, origen). La ECDF de la misma muestra no
  depende de ninguna elección y permite leer cuantiles. Con una segunda muestra, la distancia vertical máxima entre las
  dos ECDF es el estadístico de Kolmogórov-Smirnov.
*/

const X0 = -4.5;
const X1 = 5.5;
const NA = 60;
const NB = 50;
const H_MIN = 0.15;
const H_MAX = 3;
const H_STEP = 0.15;
const HCOLS = Math.round((H_MAX - H_MIN) / H_STEP) + 1;
const modeColor = ['', 'var(--viz-3)', 'var(--viz-1)', 'var(--viz-7)', 'var(--viz-8)'];

const phi = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
const truth = (x: number) => 0.5 * phi(x, -1.1, 0.75) + 0.5 * phi(x, 1.2, 0.85);

export default function EcdfVsHistogram({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [h, setH] = useState(0.75);
  const [o, setO] = useState(0.25);
  const [p, setP] = useState(0.9);
  const [showTruth, setShowTruth] = useState(false);
  const [withB, setWithB] = useState(false);
  const [shiftB, setShiftB] = useState(0.8);
  const narrow = useNarrow();

  const { A, zB } = useMemo(() => {
    const r = rng(21);
    const a = Array.from({ length: NA }, () => (r.uniform() < 0.5 ? r.normal(-1.1, 0.75) : r.normal(1.2, 0.85)));
    const z = Array.from({ length: NB }, () => r.normal());
    return { A: a, zB: z };
  }, []);
  const sA = useMemo(() => sorted(A), [A]);
  const B = useMemo(() => zB.map((z) => shiftB + 1.2 * z), [zB, shiftB]);
  const sB = useMemo(() => sorted(B), [B]);

  const lo = Math.min(sA[0], withB ? sB[0] : Infinity) - h;
  const hi = Math.max(sA[NA - 1], withB ? sB[NB - 1] : -Infinity) + h;
  const histA = histogram(A, h, o * h, lo, hi);
  const histB = histogram(B, h, o * h, lo, hi);
  const peaks = countPeaks(histA.counts);

  // mapa de modas según (ancho, origen)
  const heat = useMemo(() => {
    // columnas en múltiplos de 0.15, que el deslizador (paso 0.05) alcanza exactamente: al pulsar una casilla, el
    // histograma muestra justo las modas que dice el mapa
    const hs = Array.from({ length: HCOLS }, (_, i) => Math.round((H_MIN + H_STEP * i) * 100) / 100);
    const os = Array.from({ length: 8 }, (_, j) => j / 8);
    return { hs, os, cells: hs.map((hh) => os.map((oo) => countPeaks(histogram(A, hh, oo * hh, sA[0] - hh, sA[NA - 1] + hh).counts))) };
  }, [A, sA]);

  const dens = (c: number, n: number) => c / (n * h);
  const maxDensity = Math.max(...histA.counts.map((c) => dens(c, NA)), withB ? Math.max(...histB.counts.map((c) => dens(c, NB))) : 0, showTruth ? 0.36 : 0, 0.05) * 1.12;
  const histH = narrow ? 170 : 200;
  const yLoH = (-maxDensity * 24) / (histH - 24 - 10);

  const q1 = quantile1(sA, p);
  const q7 = quantile7(sA, p);
  const ks = withB ? ksDistance(sA, sB) : null;
  const ksScaled = ks ? Math.sqrt((NA * NB) / (NA + NB)) * ks.d : 0;
  const ecdfH = narrow ? 190 : 225;
  const yLoE = (-1.12 * 26) / (ecdfH - 26 - 10);
  const stepsA = useMemo(() => ecdfSteps(sA, X0, X1), [sA]);
  const stepsB = useMemo(() => ecdfSteps(sB, X0, X1), [sB]);

  const modeText = en ? (peaks === 1 ? 'one mode' : `${peaks} modes`) : peaks === 1 ? 'una sola moda' : peaks === 2 ? 'dos modas' : `${peaks} modas`;

  return (
    <Widget locale={locale}
      onReset={() => {
        setH(0.75);
        setO(0.25);
        setP(0.9);
        setShowTruth(false);
        setWithB(false);
        setShiftB(0.8);
      }}
      hint={en ? 'Move bin width and origin: the histogram changes, but the ECDF below does not. Click a cell in the mode map to select it.' : 'Mueve el ancho y el origen de las clases: el histograma cambia, la ECDF de debajo no. Pulsa una casilla del mapa de modas para saltar a esa elección.'}
      controls={
        <>
          <Slider label={en ? 'Bin width $h$' : 'Ancho de clase $h$'} value={h} min={H_MIN} max={H_MAX} step={0.05} onChange={setH} />
          <Slider label={en ? 'Bin origin (fraction of $h$)' : 'Origen de las clases (fracción de $h$)'} value={o} min={0} max={0.95} step={0.05} onChange={setO} />
          <Slider label={en ? 'Quantile level $p$' : 'Nivel $p$ para leer un cuantil'} value={p} min={0.01} max={0.99} step={0.01} onChange={setP} />
          <Toggle label={en ? 'Show true density' : 'Mostrar la densidad verdadera'} checked={showTruth} onChange={setShowTruth} />
          <Toggle label={en ? 'Add a second sample B' : 'Añadir una segunda muestra B'} checked={withB} onChange={setWithB} color="var(--viz-2)" />
          {withB && <Slider label={en ? 'Shift of B' : 'Desplazamiento de B'} value={shiftB} min={-1.5} max={3} step={0.1} onChange={setShiftB} color="var(--viz-2)" />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Histogram modes' : 'Modas del histograma'} value={String(peaks)} emphasis={peaks !== 2} />
          <Readout label={en ? `Quantile $Q(${num(p, 2)})$, inverse ECDF` : `Cuantil $Q(${num(p, 2)})$, inversa de la ECDF`} value={num(q1, 2)} color={ROLE.data} />
          <Readout label={en ? 'Quantile with linear interpolation' : 'Cuantil con interpolación lineal'} value={num(q7, 2)} />
          {ks && <Readout label="$D = \sup_x \abs{F_A - F_B}$" value={num(ks.d, 3)} color="var(--viz-7)" emphasis />}
          {ks && <Readout label={en ? '$\\sqrt{nm/(n+m)}\\,D$ (5 % threshold: 1.358)' : '$\\sqrt{nm/(n+m)}\\,D$ (umbral 5 %: 1.358)'} value={num(ksScaled, 2)} />}
          <Callout tone={peaks === 2 ? 'good' : 'warn'}>
            <RichText text={en ? `With $h = ${num(h, 2)}$ and origin ${num(o, 2)}$h$, the histogram shows ${modeText}. The data are unchanged: so is the ECDF.` : `Con $h = ${num(h, 2)}$ y origen ${num(o, 2)}$h$ el histograma muestra ${modeText}. Los datos son los mismos: la ECDF no cambia.`} />
          </Callout>
        </>
      }
    >
      <PlotTitle>
        <RichText text={en ? 'Histogram (density) with data marks' : 'Histograma (densidad) con los datos como marcas'} />
      </PlotTitle>
      <Plot x={[X0, X1]} y={[yLoH, maxDensity]} equal={false} height={histH} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 4, bottom: 4 }} ariaLabel={en ? 'Histogram of a bimodal sample' : 'Histograma de una muestra bimodal'}>
        <XAxis at={0} grid top={maxDensity} />
        {histA.counts.map((c, j) => (
          <Box key={j} x0={histA.edges[j]} x1={histA.edges[j] + h} y0={0} y1={dens(c, NA)} fill={ROLE.data} fillOpacity={0.5} stroke={ROLE.data} strokeWidth={1.25} />
        ))}
        {withB &&
          histB.counts.map((c, j) => <Box key={`b${j}`} x0={histB.edges[j]} x1={histB.edges[j] + h} y0={0} y1={dens(c, NB)} stroke="var(--viz-2)" strokeWidth={2} />)}
        {showTruth && <FunctionGraph f={truth} color="var(--ink-2)" width={2} dashed />}
        {A.map((v, i) => (
          <Segment key={i} from={[v, 0]} to={[v, -maxDensity * 0.035]} color={ROLE.data} width={1.5} opacity={0.9} />
        ))}
        <Segment from={[q1, 0]} to={[q1, maxDensity]} color="var(--ink-3)" width={1.5} dashed />
      </Plot>
      <PlotTitle>
        <RichText text={en ? 'ECDF of the same sample: no widths or origins' : 'ECDF de la misma muestra: sin anchos ni orígenes'} />
      </PlotTitle>
      <Plot x={[X0, X1]} y={[yLoE, 1.12]} equal={false} height={ecdfH} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 4, bottom: 4 }} ariaLabel={en ? 'Empirical distribution function of the sample' : 'Función de distribución empírica de la muestra'}>
        <XAxis at={0} grid top={1.12} />
        {[0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <Segment from={[X0, v]} to={[X1, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[X0 + 0.08, v]} anchor="start" offset={[0, -8]} style={{ fontSize: 10.5, fontWeight: 500, fill: 'var(--viz-text)' }}>
              {String(v)}
            </PlotText>
          </g>
        ))}
        <Curve points={stepsA as Vec2[]} color={ROLE.data} width={2.5} />
        {withB && <Curve points={stepsB as Vec2[]} color="var(--viz-2)" width={2.5} />}
        {ks && (
          <g>
            <Segment from={[ks.at, ecdfAt(sA, ks.at)]} to={[ks.at, ecdfAt(sB, ks.at)]} color="var(--viz-7)" width={4} />
            <PlotText at={[ks.at, (ecdfAt(sA, ks.at) + ecdfAt(sB, ks.at)) / 2]} anchor="start" offset={[8, 0]} color="var(--viz-7)">
              {`D = ${num(ks.d, 2)}`}
            </PlotText>
          </g>
        )}
        <Segment from={[X0, p]} to={[q1, p]} color="var(--ink-3)" width={1.5} dashed />
        <Segment from={[q1, p]} to={[q1, 0]} color="var(--ink-3)" width={1.5} dashed />
        <PointMark at={[q1, p]} color="var(--ink)" r={4.5} />
      </Plot>
      <PlotTitle>
        <RichText text={en ? 'Number of modes by width $h$ (horizontal) and origin as a fraction of $h$ (vertical)' : 'Número de modas según el ancho $h$ (horizontal) y el origen, en fracción de $h$ (vertical)'} />
      </PlotTitle>
      <Plot x={[H_MIN - 0.06, H_MAX + 0.06]} y={[0, 1]} equal={false} height={narrow ? 120 : 130} grid={false} margin={{ left: 30, bottom: 22, top: 4, right: 8 }} xStep={0.5} yStep={0.25} ariaLabel={en ? 'Mode-count map by bin width and origin' : 'Mapa del número de modas según el ancho y el origen de las clases'}>
        {heat.hs.map((hh, i) =>
          heat.os.map((oo, j) => {
            const w = H_STEP;
            const m = Math.min(4, heat.cells[i][j]);
            return (
              <Box
                key={`${i}-${j}`}
                x0={hh - w / 2}
                x1={hh + w / 2}
                y0={oo}
                y1={oo + 1 / 8}
                fill={modeColor[m]}
                fillOpacity={0.8}
                stroke="var(--viz-surface)"
                strokeWidth={0.75}
                title={`h = ${num(hh, 2)}, ${en ? 'origin' : 'origen'} ${num(oo, 2)}: ${heat.cells[i][j]} ${en ? 'modes' : 'modas'}`}
                onClick={() => {
                  setH(hh);
                  setO(oo);
                }}
              />
            );
          }),
        )}
        <PointMark at={[h, Math.min(0.99, o + 1 / 16)]} color="var(--ink)" r={6} hollow />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'sample A (ECDF and bars)' : 'muestra A (ECDF y barras)', color: ROLE.data, kind: 'line' },
            ...(withB ? [{ label: en ? 'sample B' : 'muestra B', color: 'var(--viz-2)', kind: 'line' as const }] : []),
            { label: en ? 'map: 1 mode' : 'mapa: 1 moda', color: modeColor[1], kind: 'area' as const },
            { label: '2', color: modeColor[2], kind: 'area' as const },
            { label: '3', color: modeColor[3], kind: 'area' as const },
            { label: en ? '4 or more' : '4 o más', color: modeColor[4], kind: 'area' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
