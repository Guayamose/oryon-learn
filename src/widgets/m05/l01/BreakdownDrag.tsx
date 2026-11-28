import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Segment,
  PointMark,
  Curve,
  Slider,
  Readout,
  Callout,
  Legend,
  RichText,
  rng,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { mean, median, trimmedMean, madScaled, sd } from './stats';
import { num, big, XAxis, PlotText, PlotTitle, useNarrow } from './lib';

/*
  Interactivo 1 de m05-l01: arrastra un atípico y mira quién se rompe.
  Pregunta: ¿cuántos datos hay que corromper para llevar un resumen adonde se quiera?
  Una muestra de 20 observaciones; k de ellas se sustituyen por un mismo valor t que el lector arrastra (o lleva
  hasta 10⁶ con el deslizador). Arriba, los datos y los resúmenes de posición y de dispersión; abajo, el desplazamiento
  de cada resumen en función de k: la media se rompe con k = 1, la media recortada al 10 % con k = 3 y la mediana
  con k = 10, la mitad de la muestra.
*/

const N = 20;
const KMAX = 12;
const XMAX = 132;
const COL = { mean: 'var(--viz-2)', median: 'var(--viz-1)', trim: 'var(--viz-3)' };

type Est = { mean: number; median: number; trim: number; sd: number; mad: number };

export default function BreakdownDrag({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [k, setK] = useState(3);
  const [logT, setLogT] = useState(3);
  const narrow = useNarrow();

  const { base, order } = useMemo(() => {
    const r = rng(3);
    const b = Array.from({ length: N }, () => Math.round((50 + 8 * r.normal()) * 10) / 10);
    const ord = Array.from({ length: N }, (_, i) => i);
    const q = rng(9);
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(q.uniform() * (i + 1));
      [ord[i], ord[j]] = [ord[j], ord[i]];
    }
    return { base: b, order: ord };
  }, []);

  const t = Math.pow(10, logT);
  const dataFor = (kk: number, tt: number) => {
    const d = base.slice();
    for (let j = 0; j < kk; j++) d[order[j]] = tt;
    return d;
  };
  const est = (d: number[]): Est => ({ mean: mean(d), median: median(d), trim: trimmedMean(d, 0.1), sd: sd(d), mad: madScaled(d) });
  const e0 = useMemo(() => est(base), [base]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = dataFor(k, t);
  const e = est(data);
  const s0 = e0.mad;

  const curves = useMemo(() => {
    const out = { mean: [] as Vec2[], median: [] as Vec2[], trim: [] as Vec2[] };
    for (let kk = 0; kk <= KMAX; kk++) {
      const ee = est(dataFor(kk, t));
      const f = (v: number, v0: number) => Math.log10(1 + Math.abs(v - v0) / s0);
      out.mean.push([kk, f(ee.mean, e0.mean)]);
      out.median.push([kk, f(ee.median, e0.median)]);
      out.trim.push([kk, f(ee.trim, e0.trim)]);
    }
    return out;
  }, [t, base, order]); // eslint-disable-line react-hooks/exhaustive-deps

  const shift = (v: number, v0: number) => Math.abs(v - v0) / s0;
  const dragged = (v: number, v0: number) => shift(v, v0) > 5;
  const yTop = Math.max(2, Math.ceil(Math.max(...curves.mean.map((p) => p[1]), ...curves.median.map((p) => p[1]), ...curves.trim.map((p) => p[1])) + 0.3));

  // carriles para que los puntos no se tapen
  const placed = useMemo(() => {
    const idx = data.map((v, i) => i).sort((a, b) => Math.min(data[a], XMAX) - Math.min(data[b], XMAX));
    const lastX: number[] = [-1e9, -1e9, -1e9, -1e9];
    const pos = new Array<Vec2>(N);
    for (const i of idx) {
      const x = Math.min(data[i], XMAX);
      let lane = 0;
      while (lane < 3 && x - lastX[lane] < 2.3) lane++;
      lastX[lane] = x;
      pos[i] = [x, 0.95 + 0.38 * lane];
    }
    return pos;
  }, [k, logT, base, order]); // eslint-disable-line react-hooks/exhaustive-deps

  const contaminated = new Set(order.slice(0, k));
  const tx = Math.min(t, XMAX);
  const guideTop = 2.75;
  const plotH = narrow ? 175 : 205;

  return (
    <Widget locale={locale}
      onReset={() => {
        setK(3);
        setLogT(3);
      }}
      hint={en ? 'Replace observations with an extreme value and drag the red point in the upper chart. Raise $k$ to 10 with a very large $t$.' : 'Sustituye algunos datos por un valor extremo y arrastra el punto rojo del gráfico de arriba. Lleva $k$ hasta 10 con $t$ enorme.'}
      controls={
        <>
          <Slider label={en ? 'Contaminated observations $k$' : 'Datos contaminados $k$'} value={k} min={0} max={KMAX} step={1} onChange={setK} format={(v) => `${v} ${en ? 'of' : 'de'} ${N}  (${num((100 * v) / N, 0)} %)`} color="var(--viz-8)" />
          <Slider
            label={en ? 'Contaminant value $t$' : 'Valor del contaminante $t$'}
            value={logT}
            min={1.7}
            max={6}
            step={0.01}
            onChange={setLogT}
            format={(v) => big(Math.pow(10, v), 0)}
            color="var(--viz-8)"
          />
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Mean (clean' : 'Media (limpia'} ${num(e0.mean, 1)})`} value={big(e.mean, 1)} color={COL.mean} emphasis={dragged(e.mean, e0.mean)} />
          <Readout label={`${en ? 'Median (clean' : 'Mediana (limpia'} ${num(e0.median, 1)})`} value={big(e.median, 1)} color={COL.median} emphasis={dragged(e.median, e0.median)} />
          <Readout label={`${en ? '10 % trimmed mean (clean' : 'Recortada 10 % (limpia'} ${num(e0.trim, 1)})`} value={big(e.trim, 1)} color={COL.trim} emphasis={dragged(e.trim, e0.trim)} />
          <Readout label={`${en ? 'Standard deviation $s$ (clean' : 'Desviación típica $s$ (limpia'} ${num(e0.sd, 1)})`} value={big(e.sd, 1)} />
          <Readout label={`${en ? 'Scaled MAD (clean' : 'MAD escalada (limpia'} ${num(e0.mad, 1)})`} value={big(e.mad, 1)} />
          <Callout tone={k === 0 ? 'info' : dragged(e.median, e0.median) ? 'warn' : 'good'}>
            <RichText
              text={
                k === 0
                  ? (en ? 'Uncontaminated: all three location summaries nearly agree.' : 'Sin contaminar: los tres resúmenes de posición casi coinciden.')
                  : dragged(e.median, e0.median)
                    ? (en ? `With $k = ${k}$ of ${N}, the median has also shifted: half the sample is contaminated.` : `Con $k = ${k}$ de ${N} la mediana también se ha ido: se ha contaminado la mitad de la muestra.`)
                    : (en ? `With $k = ${k}$: the mean is ${dragged(e.mean, e0.mean) ? 'shifted' : 'nearly unchanged'}, the trimmed mean ${dragged(e.trim, e0.trim) ? 'shifted' : 'unchanged'}, and the median unchanged.` : `Con $k = ${k}$: la media está ${dragged(e.mean, e0.mean) ? 'arrastrada' : 'casi quieta'}, la recortada ${dragged(e.trim, e0.trim) ? 'arrastrada' : 'quieta'} y la mediana, quieta.`)
              }
            />
          </Callout>
        </>
      }
    >
      <PlotTitle>
        <RichText text={en ? 'Data and summaries ($k$ contaminated observations in red)' : 'Datos y resúmenes (los $k$ contaminados, en rojo)'} />
      </PlotTitle>
      <Plot x={[15, 135]} y={[-2.1, 3]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 4, bottom: 4 }} ariaLabel={en ? 'Sample of 20 observations with k contaminated and its summaries' : 'Muestra de 20 datos con k contaminados, y sus resúmenes'}>
        <XAxis at={-1.5} ticks={[20, 40, 60, 80, 100, 120]} grid top={guideTop} />
        {/* intervalos de dispersión */}
        <Segment from={[Math.max(15, e.mean - e.sd), -0.2]} to={[Math.min(135, e.mean + e.sd), -0.2]} color={COL.mean} width={6} opacity={0.55} />
        <Segment from={[Math.max(15, e.median - e.mad), -0.95]} to={[Math.min(135, e.median + e.mad), -0.95]} color={COL.median} width={6} opacity={0.55} />
        <PlotText at={[15.8, -0.2]} anchor="start" offset={[0, -11]} style={{ fontSize: 11, fontWeight: 500 }}>
          {en ? 'mean ± s' : 'media ± s'}
        </PlotText>
        <PlotText at={[15.8, -0.95]} anchor="start" offset={[0, -11]} style={{ fontSize: 11, fontWeight: 500 }}>
          {en ? 'median ± scaled MAD' : 'mediana ± MAD escalada'}
        </PlotText>
        {/* guías de los resúmenes de posición */}
        {[
          [e.mean, COL.mean, false],
          [e.median, COL.median, false],
          [e.trim, COL.trim, true],
        ].map(([v, c, dash], i) => (
          <Segment key={i} from={[Math.min(Math.max(v as number, 15), 135), 0.55]} to={[Math.min(Math.max(v as number, 15), 135), guideTop]} color={c as string} width={2.25} dashed={dash as boolean} opacity={0.95} />
        ))}
        {data.map((v, i) => (
          <PointMark key={i} at={placed[i]} color={contaminated.has(i) ? 'var(--viz-8)' : ROLE.data} r={narrow ? 3.6 : 4.4} />
        ))}
        {t > XMAX && k > 0 && (
          <PlotText at={[XMAX + 1, 2.35]} anchor="end" offset={[0, 0]} color="var(--viz-8)">
            {`t = ${big(t, 0)}  →`}
          </PlotText>
        )}
        {k > 0 && (
          <Draggable
            value={[tx, 2.5]}
            onChange={(p) => setLogT(Math.min(6, Math.max(1.7, Math.log10(Math.max(50, Math.min(XMAX, p[0]))))))}
            constrain={(p) => [Math.min(XMAX, Math.max(50, p[0])), 2.5]}
            color="var(--viz-8)"
            r={7}
            snap={1}
            name={en ? 'contaminant value t' : 'valor del contaminante t'}
          />
        )}
      </Plot>
      <PlotTitle>
        <RichText text={en ? 'Shift of each summary versus $k$ (horizontal), in $\\log_{10}(1 + \\abs{T - T_0}/s_0)$ (vertical)' : 'Desplazamiento de cada resumen según $k$ (horizontal), en $\\log_{10}(1 + \\abs{T - T_0}/s_0)$ (vertical)'} />
      </PlotTitle>
      <Plot x={[0, KMAX]} y={[0, yTop]} equal={false} height={plotH} grid="major" xStep={1} yStep={yTop > 6 ? 2 : 1} margin={{ left: 30, bottom: 24, top: 8, right: 10 }} ariaLabel={en ? 'Shift of the mean, median and trimmed mean by number of contaminated observations' : 'Desplazamiento de la media, la mediana y la media recortada en función del número de datos contaminados'}>
        <Segment from={[1, 0]} to={[1, yTop]} color={COL.mean} width={1} dashed opacity={0.6} />
        <Segment from={[3, 0]} to={[3, yTop]} color={COL.trim} width={1} dashed opacity={0.6} />
        <Segment from={[10, 0]} to={[10, yTop]} color={COL.median} width={1} dashed opacity={0.6} />
        <Segment from={[k, 0]} to={[k, yTop]} color="var(--ink-3)" width={2} opacity={0.5} />
        <Curve points={curves.mean} color={COL.mean} width={2.5} />
        <Curve points={curves.trim} color={COL.trim} width={2.5} />
        <Curve points={curves.median} color={COL.median} width={2.5} />
        {curves.mean.map((p, i) => (
          <PointMark key={`a${i}`} at={p} color={COL.mean} r={i === k ? 6 : 3} />
        ))}
        {curves.trim.map((p, i) => (
          <PointMark key={`b${i}`} at={p} color={COL.trim} r={i === k ? 6 : 3} />
        ))}
        {curves.median.map((p, i) => (
          <PointMark key={`c${i}`} at={p} color={COL.median} r={i === k ? 6 : 3} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'mean (breaks at $k = 1$)' : 'media (se rompe con $k = 1$)', color: COL.mean, kind: 'line' },
            { label: en ? '10 % trimmed mean ($k = 3$)' : 'media recortada 10 % ($k = 3$)', color: COL.trim, kind: 'line' },
            { label: en ? 'median ($k = 10$)' : 'mediana ($k = 10$)', color: COL.median, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
