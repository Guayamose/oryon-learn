import type { Locale } from '@/lib/i18n';
import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Callout, RichText, Player, useStepper, rng } from '@/widgets/kit';
import { DIGITS_LABELS, DIGITS_PIXELS } from '@/widgets/m12/l10/digitsData';
import { ChartFrame, pathOf, useChart } from './chart';
import { emPpcaMissing } from './emppca';
import { fx, num, panelTitle, r2, useNarrow } from './lib';

/*
  Interactivo 4 de m12-l12: rellenar píxeles con EM-PPCA.
  Datos: 240 dígitos de sklearn.datasets.load_digits (24 por clase, tomados del lote de m12-l10; 8x8, niveles 0 a 16). No se usan las etiquetas.
  Máscara: cada píxel falta si u_ij < fracción, con u_ij ~ U(0,1) de rng(41) fijos (al subir la fracción solo se añaden faltantes).
  EM-PPCA se ejecuta de verdad en el navegador (emppca.ts) con T = 30 pasos; el error es la raíz del error cuadrático medio
  sobre los píxeles que faltan, comparados con su valor real. Línea base: la media de cada píxel entre los observados.
*/

const PER_CLASS = 24;
const T = 30;
const ALL = DIGITS_PIXELS.map((s) => Array.from(s, (ch) => parseInt(ch, 17)));
const PICK: number[] = (() => {
  const seen: Record<number, number> = {};
  const out: number[] = [];
  DIGITS_LABELS.forEach((c, i) => {
    seen[c] = (seen[c] ?? 0) + 1;
    if (seen[c] <= PER_CLASS) out.push(i);
  });
  return out;
})();
const TRUTH: number[][] = PICK.map((i) => ALL[i]);
const N = TRUTH.length;
const D = 64;
const U: number[][] = (() => {
  const g = rng(41);
  return Array.from({ length: N }, () => Array.from({ length: D }, () => g.uniform()));
})();
// ocho dígitos para mostrar: el cuarto de cada una de las clases 0 a 7
const SHOW: number[] = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => c * PER_CLASS + 3);

function DigitRow({ rows, mask, title, tint }: { rows: number[][]; mask?: boolean[][]; title: string; tint?: boolean }) {
  const gap = 2;
  const W = rows.length * 8 + (rows.length - 1) * gap;
  return (
    <div style={{ minWidth: 0, marginBottom: '0.45rem' }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <svg viewBox={`0 0 ${W} 8`} style={{ width: '100%', display: 'block', maxWidth: 520 }} role="img" aria-label={title} shapeRendering="crispEdges">
        {rows.map((row, k) => (
          <g key={k} transform={`translate(${k * (8 + gap)} 0)`}>
            {row.map((v, p) => {
              const x = p % 8;
              const y = Math.floor(p / 8);
              const missing = mask ? !mask[k][p] : false;
              const lvl = Math.max(0, Math.min(16, v)) / 16;
              const fill = missing && !tint ? 'var(--viz-8)' : `color-mix(in srgb, var(--ink) ${r2(lvl * 100)}%, var(--viz-surface))`;
              return <rect key={p} x={x} y={y} width={1} height={1} style={{ fill }} opacity={missing && !tint ? 0.55 : 1} />;
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function PpcaMissingPixels({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [frac, setFrac] = useState(0.4);
  const [k, setK] = useState(5);
  const stepper = useStepper(T + 1, { interval: 300, startAtEnd: true });
  const narrow = useNarrow();
  const dFrac = useDeferredValue(frac);
  const dK = useDeferredValue(k);
  const busy = dFrac !== frac || dK !== k;

  const sim = useMemo(() => {
    const O = U.map((row) => row.map((u) => u >= dFrac));
    const X = TRUTH.map((row, i) => row.map((v, j) => (O[i][j] ? v : 0)));
    const trace = emPpcaMissing(X, O, TRUTH, dK, T);
    // línea base: media de los observados de cada píxel
    const colMean = new Array(D).fill(0);
    const cnt = new Array(D).fill(0);
    for (let i = 0; i < N; i++) for (let j = 0; j < D; j++) if (O[i][j]) {
      colMean[j] += X[i][j];
      cnt[j]++;
    }
    for (let j = 0; j < D; j++) colMean[j] = cnt[j] ? colMean[j] / cnt[j] : 0;
    let se = 0;
    let m = 0;
    const meanImp = X.map((row, i) => row.map((v, j) => (O[i][j] ? v : colMean[j])));
    for (let i = 0; i < N; i++) for (let j = 0; j < D; j++) if (!O[i][j]) {
      se += (colMean[j] - TRUTH[i][j]) ** 2;
      m++;
    }
    return { O, X, trace, meanImp, meanRmse: m ? Math.sqrt(se / m) : 0, nMiss: m };
  }, [dFrac, dK]);

  const t = stepper.step;
  const em = sim.trace;
  const dl = t > 0 ? em.ll[t] - em.ll[t - 1] : 0;
  const best = Math.min(...em.rmse);
  const bestIt = em.rmse.indexOf(best);
  const gain = 1 - em.rmse[t] / sim.meanRmse;
  const overfit = em.rmse[T] > best * 1.03;

  const c = useChart([0, T], [Math.min(best, sim.meanRmse) * 0.9, Math.max(sim.meanRmse, em.rmse[0]) * 1.06], 190, { l: 44, r: 10, t: 10, b: 34 });
  const pts = em.rmse.map((v, i) => [i, v] as [number, number]);

  return (
    <Widget locale={locale}
      onReset={() => {
        setFrac(0.4);
        setK(5);
        stepper.setStep(T);
      }}
      hint={en ? "Red marks missing pixels. Play from iteration 0 to see the model learn and fill in pixels together. Raise the missing fraction and component count to see when more components make the result worse." : "Rojo: píxeles que faltan. Reproduce desde la iteración 0 para ver cómo el modelo aprende y rellena a la vez. Sube la fracción de píxeles perdidos y el número de componentes, y busca cuándo más componentes empeoran el resultado."}
      controls={
        <>
          <Slider label={en ? "Fraction of missing pixels" : "Fracción de píxeles que faltan"} value={frac} min={0.1} max={0.8} step={0.05} onChange={setFrac} format={(v) => `${num(v * 100, 0)} %`} color="var(--viz-8)" />
          <Slider label={en ? "Number of components $k$" : "Número de componentes $k$"} value={k} min={1} max={12} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-1)" />
          <Player locale={locale} stepper={stepper} label={(s) => (en ? `EM iteration ${s}` : `Iteración de EM ${s}`)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Missing pixels" : "Píxeles que faltan"} value={(en ? `${sim.nMiss} of ${N * D}` : `${sim.nMiss} de ${N * D}`)} />
          <Readout label={en ? "Mean imputation error (RMSE)" : "Error (RMSE) imputando la media"} value={fx(sim.meanRmse, 3)} color="var(--viz-2)" />
          <Readout label={(en ? `EM-PPCA error (RMSE), iteration ${t}` : `Error (RMSE) de EM-PPCA, iteración ${t}`)} value={fx(em.rmse[t], 3)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Reduction relative to mean imputation" : "Reducción respecto a la media"} value={`${num(gain * 100, 1)} %`} />
          <Readout label={en ? "Lowest error on the curve (iteration)" : "Mejor error de la curva (iteración)"} value={`${fx(best, 3)} (${bestIt})`} />
          <Readout label={en ? "Change in $\\ell_{\\text{obs}}$ at this iteration" : "Cambio de $\\ell_{\\text{obs}}$ en esta iteración"} value={t === 0 ? 'n/a' : `+${dl.toFixed(2)}`} tex />
          <Callout tone={em.rmse[T] > sim.meanRmse ? 'warn' : 'info'}>
            <RichText
              text={
                busy
                  ? (en ? "Recomputing EM with the new settings." : 'Recalculando EM con los nuevos controles.')
                  : em.rmse[T] > sim.meanRmse
                    ?  (en ? `With $k = ${dK}$ and ${num(dFrac * 100, 0)}% missing pixels, EM-PPCA finishes worse than mean imputation${best < sim.meanRmse ? ` (it was better at iteration ${bestIt}: ${num(best, 2)})` : ''}. There are few observations per pixel and the model fits the observed noise even as $\\ell_{\\text{obs}}$ keeps rising.` : `Con $k = ${dK}$ y ${num(dFrac * 100, 0)} % de píxeles perdidos EM-PPCA termina peor que la media${best < sim.meanRmse ? ` (en la iteración ${bestIt} iba mejor: ${num(best, 2)})` : ''}: quedan pocos datos por píxel y el modelo se ajusta al ruido de lo observado, aunque $\\ell_{\\text{obs}}$ siga subiendo.`)
                    : overfit
                      ?  (en ? `EM-PPCA ends at ${num(em.rmse[T], 2)} versus ${num(sim.meanRmse, 2)} for the mean. At iteration ${bestIt} it was ${num(best, 2)}. After that, $\\ell_{\\text{obs}}$ keeps rising without improving the imputation error.` : `EM-PPCA termina en ${num(em.rmse[T], 2)} frente a ${num(sim.meanRmse, 2)} de la media, pero en la iteración ${bestIt} iba en ${num(best, 2)}: a partir de ahí $\\ell_{\\text{obs}}$ sigue subiendo y el error de imputación, no.`)
                      :  (en ? `EM-PPCA achieves an error of ${num(em.rmse[T], 2)} versus ${num(sim.meanRmse, 2)} for the mean after ${T} iterations, with $\\ell_{\\text{obs}}$ increasing at every step.` : `EM-PPCA alcanza un error de ${num(em.rmse[T], 2)} frente a ${num(sim.meanRmse, 2)} de la media tras ${T} iteraciones, y $\\ell_{\\text{obs}}$ sube en cada paso.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start', opacity: busy ? 0.6 : 1 }}>
        <div style={{ minWidth: 0 }}>
          <DigitRow rows={SHOW.map((s) => TRUTH[s])} title={en ? "Original (hidden from EM)" : "Original (lo que EM nunca ve)"} tint />
          <DigitRow rows={SHOW.map((s) => TRUTH[s])} mask={SHOW.map((s) => sim.O[s])} title={en ? "Observed, with missing pixels in red" : "Observado: en rojo los píxeles que faltan"} />
          <DigitRow rows={SHOW.map((s) => sim.meanImp[s])} title={en ? "Per-pixel mean imputation" : "Imputando la media de cada píxel"} tint />
          <DigitRow rows={SHOW.map((s) => em.imputed[t][s])} title={(en ? `EM-PPCA after ${t} iterations` : `EM-PPCA tras ${t} iteraciones`)} tint />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Error on missing pixels by EM iteration" : "Error sobre los píxeles que faltan, por iteración de EM"} />
          </div>
          <ChartFrame c={c} xTicks={[0, 10, 20, 30]} ariaLabel={en ? "EM-PPCA imputation error by iteration compared with mean imputation" : "Error de imputación de EM-PPCA por iteración, frente a la imputación por la media"} xLabel={en ? "EM iteration" : "iteración de EM"}>
            <line x1={c.sx(0)} x2={c.sx(T)} y1={c.sy(sim.meanRmse)} y2={c.sy(sim.meanRmse)} stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="6 4" />
            <path d={pathOf(pts, c.sx, c.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
            <line x1={c.sx(t)} x2={c.sx(t)} y1={c.sy(c.yd[0])} y2={c.sy(c.yd[1])} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 3" />
            <circle cx={c.sx(t)} cy={c.sy(em.rmse[t])} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <Legend
            items={[
              { label: 'EM-PPCA', color: 'var(--viz-1)' },
              { label: (en ? "per-pixel mean" : 'media de cada píxel'), color: 'var(--viz-2)' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
