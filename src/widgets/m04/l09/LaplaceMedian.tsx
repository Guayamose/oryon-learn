import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  FunctionGraph,
  Draggable,
  PointMark,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  clamp,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, panelTitle, twoCols, useNarrow, num, normPdf, laplacePdf } from './lib';

/*
  Interactivo de m04-l09: la Laplace y la mediana.
  Pregunta: ¿qué estima la máxima verosimilitud de un parámetro de posición si el ruido es gaussiano y si es de Laplace,
  y qué ocurre cuando un dato se va lejos?
  Siete datos arrastrables sobre una recta. Izquierda: las dos densidades ajustadas por máxima verosimilitud (normal con la
  media y la desviación típica; Laplace con la mediana y la desviación absoluta media). Derecha: el error medio
  (valor absoluto y raíz cuadrática) en función de la posición c; sus mínimos son la mediana y la media.
*/

const XR: [number, number] = [-5, 10];
const SETS: Record<string, number[]> = {
  outlier: [-2.1, -1.3, -0.6, 0, 0.7, 1.4, 7.5],
  clean: [-2.4, -1.5, -0.7, 0.1, 0.8, 1.6, 2.5],
  groups: [-3.2, -2.8, -2.4, 2.1, 2.6, 3, 3.5],
};

const median = (a: number[]) => {
  const s = [...a].sort((u, v) => u - v);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

export default function LaplaceMedian({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [set, setSet] = useState('outlier');
  const [xs, setXs] = useState<number[]>(SETS.outlier);

  const n = xs.length;
  const mean = xs.reduce((s, v) => s + v, 0) / n;
  const med = median(xs);
  const mae = (c: number) => xs.reduce((s, v) => s + Math.abs(v - c), 0) / n;
  const rmse = (c: number) => Math.sqrt(xs.reduce((s, v) => s + (v - c) ** 2, 0) / n);
  const b = Math.max(1e-3, mae(med));
  const sig = Math.max(1e-3, rmse(mean));
  const llN = -n * Math.log(sig * Math.sqrt(2 * Math.PI)) - n / 2;
  const llL = -n * Math.log(2 * b) - n;
  const move = (i: number, v: Vec2) => setXs((a) => a.map((x, j) => (j === i ? clamp(v[0], XR[0] + 0.2, XR[1] - 0.2) : x)));
  const pdfMax = Math.max(0.3, 1 / (2 * b), 1 / (sig * Math.sqrt(2 * Math.PI))) * 1.15;
  const plotH = narrow ? 240 : 280;

  const status = (() => {
    if (Math.abs(mean - med) < 0.15) return { tone: 'info' as const, text: (en ? "Nearly symmetric data: mean and median almost coincide and both likelihoods are comparable." : 'Datos casi simétricos: media y mediana casi coinciden y las dos verosimilitudes son comparables.') };
    if (llL > llN) return { tone: 'warn' as const, text: (en ? "The mean shifts toward the distant point but the median barely moves; Laplace explains the data better than normal (higher log-likelihood)." : 'La media se ha desplazado hacia el dato lejano pero la mediana apenas se mueve; la Laplace explica los datos mejor que la normal (mayor log-verosimilitud).') };
    return { tone: 'info' as const, text: (en ? "Here the normal fits better than Laplace: the data have no long tails penalizing the mean." : 'Aquí la normal ajusta mejor que la Laplace: los datos no tienen colas largas que penalicen la media.') };
  })();

  const tick = (e: number) => (e < 0 ? `−${-e}` : String(e));
  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setSet('outlier');
        setXs(SETS.outlier);
      }}
      hint={en ? "Drag the blue points (or use the arrow keys). Move the furthest away: the mean follows, the median barely notices. With two groups, the median is the central point: drag it across the gap and the median follows." : "Arrastra los puntos azules (también con las flechas del teclado). Aleja el más lejano: la media lo sigue, la mediana apenas se entera. Con dos grupos, la mediana es el dato central: si lo arrastras a través del hueco, ella cruza con él."}
      controls={
        <Segmented
          label={en ? "Data set" : "Conjunto de datos"}
          value={set}
          options={[
            { value: 'outlier', label: (en ? "One outlier" : 'Un atípico') },
            { value: 'clean', label: (en ? "Clean" : 'Limpios') },
            { value: 'groups', label: (en ? "Two groups" : 'Dos grupos') },
          ]}
          onChange={(v) => {
            setSet(v);
            setXs(SETS[v]);
          }}
        />
      }
      readouts={
        <>
          <Readout label={en ? "Mean (normal MLE)" : "Media (MLE normal)"} value={num(mean, 3)} emphasis color={ROLE.e1} />
          <Readout label={en ? "Median (Laplace MLE)" : "Mediana (MLE Laplace)"} value={num(med, 3)} emphasis color={ROLE.e2} />
          <Readout label={en ? "Normal $\\hat\\sigma$ and Laplace $\\hat b$" : "$\\hat\\sigma$ normal y $\\hat b$ Laplace"} value={`${num(sig, 3)}  ${en ? "and" : "y"}  ${num(b, 3)}`} />
          <Readout label={en ? "Normal log-likelihood" : "Log-verosimilitud normal"} value={num(llN, 2)} color={ROLE.e1} />
          <Readout label={en ? "Laplace log-likelihood" : "Log-verosimilitud Laplace"} value={num(llL, 2)} color={ROLE.e2} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Data and maximum-likelihood fitted densities" : "Datos y densidades ajustadas por máxima verosimilitud"} />
          </div>
          <Plot x={XR} y={[-0.16 * pdfMax, pdfMax]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Draggable data and fitted densities" : "Datos arrastrables y densidades ajustadas"}>
            {[-4, 0, 4, 8].map((e) => (
              <g key={e}>
                <Segment from={[e, 0]} to={[e, pdfMax]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -0.14 * pdfMax]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {tick(e)}
                </PlotText>
              </g>
            ))}
            <Segment from={[XR[0], 0]} to={[XR[1], 0]} color="var(--viz-axis)" width={1.25} />
            <FunctionGraph f={(x) => normPdf(x, mean, sig)} domain={XR} color={ROLE.e1} width={2.75} samples={300} />
            <FunctionGraph f={(x) => laplacePdf(b, x, med)} domain={XR} color={ROLE.e2} width={2.75} samples={300} />
            <Segment from={[mean, 0]} to={[mean, pdfMax * 0.92]} color={ROLE.e1} width={1.5} dashed />
            <Segment from={[med, 0]} to={[med, pdfMax * 0.92]} color={ROLE.e2} width={1.5} dashed />
            {xs.map((x, i) => (
              <Draggable key={i} value={[x, -0.075 * pdfMax]} onChange={(v) => move(i, v)} constrain={(v) => [clamp(v[0], XR[0] + 0.2, XR[1] - 0.2), -0.075 * pdfMax]} color={ROLE.u} r={6} snap={0.05} name={`${en ? "data point" : "dato"} ${i + 1}`} />
            ))}
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "fitted normal (center: mean)" : 'normal ajustada (centro: media)'), color: ROLE.e1, kind: 'line' },
                { label: (en ? "fitted Laplace (center: median)" : 'Laplace ajustada (centro: mediana)'), color: ROLE.e2, kind: 'line' },
                { label: (en ? "data" : 'datos'), color: ROLE.u, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Mean error when summarizing the data by a number $c$" : "Error medio de resumir los datos con un número $c$"} />
          </div>
          <Plot x={XR} y={[-1, 7]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Mean absolute error and mean squared error versus position" : "Error absoluto medio y error cuadrático medio frente a la posición"}>
            {[-4, 0, 4, 8].map((e) => (
              <g key={e}>
                <Segment from={[e, 0]} to={[e, 7]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -0.65]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {tick(e)}
                </PlotText>
              </g>
            ))}
            {[0, 2, 4, 6].map((e) => (
              <g key={e}>
                <Segment from={[XR[0], e]} to={[XR[1], e]} color="var(--viz-grid)" width={1} />
                <PlotText at={[XR[1] - 0.1, e]} anchor="end" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {String(e)}
                </PlotText>
              </g>
            ))}
            <FunctionGraph f={rmse} domain={XR} color={ROLE.e1} width={2.75} samples={300} />
            <FunctionGraph f={mae} domain={XR} color={ROLE.e2} width={2.75} samples={600} />
            <PointMark at={[mean, rmse(mean)]} color={ROLE.e1} r={6} />
            <PointMark at={[med, mae(med)]} color={ROLE.e2} r={6} />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "root mean squared error (minimum: mean)" : 'raíz del error cuadrático medio (mínimo: media)'), color: ROLE.e1, kind: 'line' },
                { label: (en ? "mean absolute error (minimum: median)" : 'error absoluto medio (mínimo: mediana)'), color: ROLE.e2, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
