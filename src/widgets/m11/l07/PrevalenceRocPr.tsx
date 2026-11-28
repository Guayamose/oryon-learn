import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow, num, pct, type Vec2 } from '@/widgets/kit';
import { ROC_C, PR_C, PhiSf, PhiInv, dprimeFromAuc, PlotText } from './lib';

/*
  Interactivo 2 de m11-l07: misma ROC, PR muy distinta.
  Pregunta: ¿qué le pasa a cada curva cuando la clase positiva se vuelve rara?
  Modelo explícito (el de la lección): negativos ~ N(0, 1), positivos ~ N(d', 1), con d' = √2 Φ⁻¹(AUC).
  TPR(t) = 1 − Φ(t − d'), FPR(t) = 1 − Φ(t); precisión(t) = π TPR / (π TPR + (1 − π) FPR).
  El deslizador cambia la prevalencia π de 0.5 a 0.001 sin tocar las distribuciones condicionadas: la ROC no se mueve
  y la curva PR se hunde hacia la línea de azar π. El punto de trabajo es el umbral con la sensibilidad elegida.
*/

const AUCS: Record<string, number> = { a80: 0.8, a95: 0.95, a99: 0.99 };
type AucKey = keyof typeof AUCS;

function curves(d: number, pi: number) {
  const roc: Vec2[] = [];
  const pr: Vec2[] = [];
  const T0 = -4.5;
  const T1 = d + 6;
  const n = 320;
  let ap = 0;
  let prevR = 0;
  for (let k = n; k >= 0; k--) {
    const t = T0 + ((T1 - T0) * k) / n;
    const tpr = PhiSf(t - d);
    const fpr = PhiSf(t);
    roc.push([fpr, tpr]);
    const p = (pi * tpr) / (pi * tpr + (1 - pi) * fpr);
    pr.push([tpr, p]);
  }
  // precisión media = ∫ precisión d(sensibilidad), con una malla fina en t
  const m = 2000;
  for (let k = m; k >= 0; k--) {
    const t = T0 + ((T1 - T0) * k) / m;
    const r = PhiSf(t - d);
    const p = (pi * r) / (pi * r + (1 - pi) * PhiSf(t));
    ap += (r - prevR) * p;
    prevR = r;
  }
  return { roc, pr, ap };
}

export default function PrevalenceRocPr({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [logPi, setLogPi] = useState(-2);
  const [aucKey, setAucKey] = useState<AucKey>('a95');
  const [target, setTarget] = useState(0.8);
  const pi = 10 ** logPi;
  const d = dprimeFromAuc(AUCS[aucKey]);

  const cur = useMemo(() => curves(d, pi), [d, pi]);
  const ref = useMemo(() => curves(d, 0.5), [d]);

  const t = d - PhiInv(target); // umbral con sensibilidad = target
  const fprOp = PhiSf(t);
  const precOp = (pi * target) / (pi * target + (1 - pi) * fprOp);
  const fpPerTp = ((1 - pi) * fprOp) / (pi * target);

  const reset = () => {
    setLogPi(-2);
    setAucKey('a95');
    setTarget(0.8);
  };
  const panelLabel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' } as const;
  const fmtPi = (lp: number) => {
    const p = 10 ** lp;
    return p >= 0.01 ? pct(p, p >= 0.1 ? 0 : 1) : pct(p, 2);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Move prevalence between 50% and 0.1%: class score distributions do not change, only the number of negatives per positive." : "Mueve la prevalencia entre el 50 % y el 0.1 %: las distribuciones de puntuación de cada clase no cambian, solo cuántos negativos hay por cada positivo."}
      controls={
        <>
          <Slider label={en ? "Prevalence $\\pi$ (log scale)" : "Prevalencia $\\pi$ (escala logarítmica)"} value={logPi} min={-3} max={Math.log10(0.5)} step={0.01} onChange={setLogPi} format={fmtPi} />
          <Segmented label={en ? "Separation ability" : "Capacidad de separación"} value={aucKey} onChange={(v) => setAucKey(v as AucKey)} options={[{ value: 'a80', label: 'AUC 0.80' }, { value: 'a95', label: 'AUC 0.95' }, { value: 'a99', label: 'AUC 0.99' }]} />
          <Slider label={en ? "Operating-point recall" : "Sensibilidad del punto de trabajo"} value={target} min={0.3} max={0.98} step={0.01} onChange={setTarget} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label="AUC" value={num(AUCS[aucKey], 3)} color={ROC_C} />
          <Readout label={en ? "False-positive rate at the point" : "Tasa de falsos positivos en el punto"} value={num(fprOp, 4)} />
          <Readout label={en ? "Precision at the point" : "Precisión en el punto"} value={num(precOp, 3)} color={PR_C} emphasis />
          <Readout label={en ? "False alarms per true positive" : "Falsas alarmas por cada acierto"} value={num(fpPerTp, fpPerTp < 10 ? 2 : 0)} emphasis />
          <Readout label={en ? "Average precision (chance: π)" : "Precisión media (azar: π)"} value={`${num(cur.ap, 3)}  (${num(pi, pi < 0.01 ? 4 : 3)})`} color={PR_C} />
          {AUCS[aucKey] >= 0.95 && precOp < 0.25 && (
            <Callout tone="warn">
              <RichText text={`${en ? 'With AUC' : 'Con un AUC de'} ${num(AUCS[aucKey], 2)}, ${en ? 'only one in' : 'de cada'} ${num(1 + fpPerTp, 0)} ${en ? 'flagged cases is positive' : 'casos que marcas solo uno es positivo'}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: narrow ? '0.5rem' : '1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelLabel}>{en ? 'ROC: independent of π' : 'ROC: no depende de π'}</div>
          <Plot x={[0, 1]} y={[0, 1]} equal={false} height={narrow ? 210 : 300} grid="major" ticks xStep={0.25} yStep={0.25} margin={{ left: 30, bottom: 20, top: 8, right: 10 }} ariaLabel={en ? "Binormal model ROC curve" : "Curva ROC del modelo binormal"}>
            <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1} dashed />
            <Curve points={cur.roc} color={ROC_C} width={2.5} />
            <PointMark at={[fprOp, target]} color="var(--ink)" r={5} />
            {!narrow && (
              <>
                <PlotText at={[1, 0.08]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 500, fontSize: 10.5 }}>
                  {en ? "false-positive rate" : "tasa de falsos positivos"}
                </PlotText>
                <PlotText at={[0.03, 0.97]} anchor="start" style={{ fontWeight: 500, fontSize: 10.5 }}>
                  {en ? "recall" : "sensibilidad"}
                </PlotText>
              </>
            )}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelLabel}>{`${en ? 'PR with' : 'PR con'} π = ${fmtPi(logPi)}`}</div>
          <Plot x={[0, 1]} y={[0, 1]} equal={false} height={narrow ? 210 : 300} grid="major" ticks xStep={0.25} yStep={0.25} margin={{ left: 30, bottom: 20, top: 8, right: 10 }} ariaLabel={en ? "Binormal model precision-recall curve" : "Curva precisión-sensibilidad del modelo binormal"}>
            <Curve points={ref.pr} color={PR_C} width={1.5} opacity={0.3} dashed />
            <Segment from={[0, pi]} to={[1, pi]} color="var(--ink-3)" width={1} dashed />
            <Curve points={cur.pr} color={PR_C} width={2.5} />
            <PointMark at={[target, precOp]} color="var(--ink)" r={5} />
            {!narrow && (
              <>
                <PlotText at={[1, 0.97]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 500, fontSize: 10.5 }}>
                  {en ? "precision" : "precisión"}
                </PlotText>
                <PlotText at={[0.03, pi + 0.05]} anchor="start" style={{ fontWeight: 500, fontSize: 10.5 }}>
                  {en ? "chance = π" : "azar = π"}
                </PlotText>
              </>
            )}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'ROC (same for every π)' : 'ROC (la misma para toda π)', color: ROC_C, kind: 'line' },
            { label: en ? 'PR at selected π' : 'PR con la π elegida', color: PR_C, kind: 'line' },
            { label: en ? 'PR at π = 0.5, reference' : 'PR con π = 0.5, de referencia', color: PR_C, kind: 'dash' },
            { label: en ? 'operating point' : 'punto de trabajo', color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}

