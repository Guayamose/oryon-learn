import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Draggable, Slider, Segmented, Button, Readout, Legend, Callout, RichText, useNarrow, num, clamp, type Vec2 } from '@/widgets/kit';
import { POS, NEG, ROC_C, PR_C, binormalSample, sweep, aucOf, apOf, countsAt, histogram, Bars, PlotText, RectXY } from './lib';

/*
  Interactivo 1 de m11-l07: el umbral mueve toda la matriz de confusión.
  Pregunta: ¿qué cambia, y qué no, cuando mueves el umbral de decisión?
  Datos: una muestra del modelo binormal de la lección (60 positivos ~ N(d', 1), 240 negativos ~ N(0, 1), prevalencia 20 %),
  generada con rng(semilla). Arriba, los histogramas de puntuaciones y el umbral τ arrastrable (se predice positivo si s ≥ τ).
  Abajo, la matriz de confusión, la curva ROC y la curva PR empíricas de esa muestra, con el punto del umbral actual.
  Descubre: el umbral solo elige un punto sobre curvas que no cambian; precisión y sensibilidad tiran en sentidos opuestos;
  la exactitud puede ser alta con una sensibilidad pésima; el AUC y la precisión media no dependen de τ.
*/

const N_POS = 60;
const N_NEG = 240;
const LO = -3.5;
const HI = 6;
const BINS = 38;
const SEP: Record<string, { label: string; d: number }> = {
  low: { label: 'débil', d: 1 },
  mid: { label: 'media', d: 1.8 },
  high: { label: 'fuerte', d: 2.8 },
};
type SepKey = keyof typeof SEP;

function MatrixCell({ label, value, sub, color, strong }: { label: string; value: number; sub: string; color: string; strong: boolean }) {
  return (
    <div
      style={{
        minWidth: 0,
        padding: '0.35rem 0.4rem',
        borderRadius: 6,
        background: strong ? `color-mix(in srgb, ${color} 22%, transparent)` : `color-mix(in srgb, ${color} 7%, transparent)`,
        borderWidth: 1.5,
        borderStyle: strong ? 'solid' : 'dashed',
        borderColor: color,
        textAlign: 'center',
      }}
    >
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--ink-2)' }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '1.15rem', fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.66rem', color: 'var(--ink-2)' }}>{sub}</div>
    </div>
  );
}

export default function ThresholdConfusion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [sep, setSep] = useState<SepKey>('mid');
  const [tau, setTau] = useState(1.6);
  const [seed, setSeed] = useState(11);
  const d = SEP[sep].d;

  const data = useMemo(() => binormalSample(seed, N_POS, N_NEG, d), [seed, d]);
  const pts = useMemo(() => sweep(data.pos, data.neg), [data]);
  const auc = useMemo(() => aucOf(pts, N_POS, N_NEG), [pts]);
  const ap = useMemo(() => apOf(pts, N_POS), [pts]);
  const hp = useMemo(() => histogram(data.pos, LO, HI, BINS), [data]);
  const hn = useMemo(() => histogram(data.neg, LO, HI, BINS), [data]);
  const yMax = Math.max(...hn.counts, ...hp.counts) * 1.25;

  const c = countsAt(data.pos, data.neg, tau);
  const recall = c.tp / N_POS;
  const fpr = c.fp / N_NEG;
  const spec = 1 - fpr;
  const prec = c.tp + c.fp > 0 ? c.tp / (c.tp + c.fp) : NaN;
  const f1 = c.tp > 0 ? (2 * c.tp) / (2 * c.tp + c.fp + c.fn) : 0;
  const acc = (c.tp + c.tn) / (N_POS + N_NEG);

  // curva PR escalonada (como la precisión media): en (R_{k−1}, R_k] vale P_k
  const prSteps: Vec2[] = useMemo(() => {
    const out: Vec2[] = [];
    for (let i = 1; i < pts.length; i++) {
      const r0 = pts[i - 1].tp / N_POS;
      const r1 = pts[i].tp / N_POS;
      const p1 = pts[i].tp / (pts[i].tp + pts[i].fp);
      if (i === 1) out.push([r0, p1]);
      out.push([r0, p1], [r1, p1]);
    }
    return out;
  }, [pts]);
  const rocPts: Vec2[] = pts.map((p) => [p.fp / N_NEG, p.tp / N_POS]);

  const reset = () => {
    setSep('mid');
    setTau(1.6);
    setSeed(11);
  };

  const handleY = yMax * 0.88;
  const panelLabel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' } as const;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag threshold $\\tau$ (or use the slider): everything to its right is predicted positive. Watch what moves in the matrix and both curves, and which readings never change." : "Arrastra el umbral $\\tau$ (o usa el deslizador): todo lo que queda a su derecha se predice positivo. Mira qué se mueve en la matriz y en las dos curvas, y qué lecturas no cambian nunca."}
      controls={
        <>
          <Slider label={en ? "Threshold $\\tau$" : "Umbral $\\tau$"} value={tau} min={LO} max={HI} step={0.05} onChange={setTau} format={(v) => num(v, 2)} />
          <Segmented
            label={en ? "Class separation" : "Separación entre clases"}
            value={sep}
            onChange={(v) => setSep(v as SepKey)}
            options={(Object.keys(SEP) as SepKey[]).map((k) => ({ value: k, label: `${en ? ({low: 'weak', mid: 'moderate', high: 'strong'} as Record<string, string>)[k] : SEP[k].label} (d′ = ${num(SEP[k].d, 1)})` }))}
          />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Precision TP/(TP+FP)" : "Precisión VP/(VP+FP)"} value={Number.isNaN(prec) ? (en ? 'no predictions' : 'sin predicciones') : num(prec, 3)} color={PR_C} emphasis />
          <Readout label={en ? "Recall TP/P" : "Sensibilidad VP/P"} value={num(recall, 3)} color={POS} emphasis />
          <Readout label={en ? "Specificity TN/N" : "Especificidad VN/N"} value={num(spec, 3)} color={NEG} />
          <Readout label="F1" value={num(f1, 3)} />
          <Readout label={en ? "Accuracy" : "Exactitud"} value={num(acc, 3)} />
          <Readout label={en ? "AUC (independent of τ)" : "AUC (no depende de τ)"} value={num(auc, 3)} color={ROC_C} />
          <Readout label={en ? "Average precision (independent of τ)" : "Precisión media (no depende de τ)"} value={num(ap, 3)} color={PR_C} />
          {recall < 0.2 && acc >= 0.8 && (
            <Callout tone="warn">
              <RichText text={`${en ? 'Accuracy' : 'Exactitud'} ${num(acc, 2)} ${en ? 'with recall' : 'con una sensibilidad de'} ${num(recall, 2)}: ${en ? 'always predicting “negative” already gives' : 'predecir siempre «negativo» ya da'} $0.80$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelLabel}>{en ? "Sample scores (60 positives, 240 negatives) and threshold" : "Puntuaciones de la muestra (60 positivos, 240 negativos) y umbral"}</div>
      <Plot
        x={[LO, HI]}
        y={[-yMax * 0.1, yMax]}
        equal={false}
        height={narrow ? 180 : 210}
        grid={false}
        axes={false}
        ticks={false}
        margin={{ left: 8, bottom: 2, top: 6, right: 8 }}
        onClick={(p) => setTau(clamp(Math.round(p[0] * 20) / 20, LO, HI))}
        ariaLabel={en ? "Positive and negative score histograms with the threshold" : "Histogramas de puntuaciones de positivos y negativos con el umbral"}
      >
        <RectXY x0={tau} x1={HI} y0={0} y1={yMax} fill="var(--ink-3)" opacity={0.07} />
        <Segment from={[LO, 0]} to={[HI, 0]} color="var(--viz-axis)" width={1} />
        {[-3, -2, -1, 0, 1, 2, 3, 4, 5].map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 10]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
            {num(v, 0)}
          </PlotText>
        ))}
        <Bars lo={LO} width={hn.width} counts={hn.counts} color={NEG} opacity={0.3} />
        <Bars lo={LO} width={hp.width} counts={hp.counts} color={POS} opacity={0.45} />
        <Segment from={[tau, 0]} to={[tau, yMax]} color="var(--ink)" width={2} />
        <PlotText at={[tau, yMax * 0.97]} anchor={tau > HI - 2.6 ? 'end' : 'start'} offset={[tau > HI - 2.6 ? -12 : 12, 4]}>
          {`τ = ${num(tau, 2)} → ${en ? 'positive' : 'positivo'}`}
        </PlotText>
        <Draggable value={[tau, handleY]} onChange={(p) => setTau(clamp(Math.round(p[0] * 20) / 20, LO, HI))} constrain={(p) => [clamp(p[0], LO, HI), handleY]} color="var(--ink)" r={7} name={en ? "decision threshold" : "umbral de decisión"} />
      </Plot>
      <div style={{ margin: '0.2rem 0 0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'positives (class 1)' : 'positivos (clase 1)', color: POS, kind: 'area' },
            { label: en ? 'negatives (class 0)' : 'negativos (clase 0)', color: NEG, kind: 'area' },
            { label: en ? 'threshold τ' : 'umbral τ', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0, gridColumn: narrow ? 'span 2' : undefined }}>
          <div style={panelLabel}>{en ? "Confusion matrix" : "Matriz de confusión"}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) minmax(0, 1fr)', gap: '0.3rem', alignItems: 'center' }}>
            <div />
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.7rem', color: 'var(--ink-2)', textAlign: 'center' }}>{en ? "predicted positive" : "pred. positivo"}</div>
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.7rem', color: 'var(--ink-2)', textAlign: 'center' }}>{en ? "predicted negative" : "pred. negativo"}</div>
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.7rem', color: 'var(--ink-2)', textAlign: 'right' }}>{en ? "actual +" : "real +"}</div>
            <MatrixCell label={en ? "TP" : "VP"} value={c.tp} sub={en ? "correct" : "aciertos"} color={POS} strong />
            <MatrixCell label="FN" value={c.fn} sub={en ? "missed" : "se escapan"} color={POS} strong={false} />
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.7rem', color: 'var(--ink-2)', textAlign: 'right' }}>{en ? "actual −" : "real −"}</div>
            <MatrixCell label="FP" value={c.fp} sub={en ? "false alarms" : "falsas alarmas"} color={NEG} strong={false} />
            <MatrixCell label={en ? "TN" : "VN"} value={c.tn} sub={en ? "correct" : "aciertos"} color={NEG} strong />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelLabel}>{en ? "ROC: recall versus FPR" : "ROC: sensibilidad frente a FPR"}</div>
          <Plot x={[0, 1]} y={[0, 1]} equal grid={false} ticks xStep={0.5} yStep={0.5} margin={{ left: 28, bottom: 20, top: 8, right: 10 }} ariaLabel={en ? "Sample ROC curve with threshold point" : "Curva ROC de la muestra con el punto del umbral"}>
            <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1} dashed />
            <Curve points={rocPts} color={ROC_C} width={2} />
            <PointMark at={[fpr, recall]} color="var(--ink)" r={5} />
            <PlotText at={[0.97, 0.08]} anchor="end">{`AUC = ${num(auc, 3)}`}</PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelLabel}>{en ? "PR: precision versus recall" : "PR: precisión frente a sensibilidad"}</div>
          <Plot x={[0, 1]} y={[0, 1]} equal grid={false} ticks xStep={0.5} yStep={0.5} margin={{ left: 28, bottom: 20, top: 8, right: 10 }} ariaLabel={en ? "Sample PR curve with threshold point" : "Curva PR de la muestra con el punto del umbral"}>
            <Segment from={[0, 0.2]} to={[1, 0.2]} color="var(--ink-3)" width={1} dashed />
            <Curve points={prSteps} color={PR_C} width={2} />
            {!Number.isNaN(prec) && <PointMark at={[recall, prec]} color="var(--ink)" r={5} />}
            <PlotText at={[0.03, 0.12]} anchor="start" style={{ fontWeight: 500, fontSize: 10 }}>
              {`${en ? 'chance' : 'azar'}: π = 0.2`}
            </PlotText>
            <PlotText at={[0.04, 0.3]} anchor="start">{`${en ? 'AP' : 'PM'} = ${num(ap, 3)}`}</PlotText>
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
