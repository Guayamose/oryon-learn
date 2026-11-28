import { useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Select, Readout, Legend, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { PlotText, RectXY, panelTitle, binOf, uniformEdges, C_MODEL, C_GAP, C_RES } from './lib';
import { SIGNATURES } from './signatures';

/*
  Interactivo 5 de m11-l21: galería de firmas de descalibración.
  Datos: la salida de la última celda del laboratorio «Firmas» de la lección (Pyodide, scikit-learn 1.8):
  seis modelos entrenados con 4000 casos de make_classification y evaluados en otros 4000. Para cada modelo,
  los 10 bins uniformes no vacíos (confianza media, frecuencia observada, recuento) y la descomposición del Brier
  con esos bins. Nada se recalcula aquí: el widget solo dibuja esos números.
*/

const EDGES = uniformEdges(10);

export default function SignatureGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const displayName = (name: string) => english ? (name === 'Regresión logística' ? 'Logistic regression' : name === 'SVM (reescalado)' ? 'SVM (rescaled)' : name) : name;
  const narrow = useNarrow();
  const [k, setK] = useState(SIGNATURES[1].name);
  const m = SIGNATURES.find((s) => s.name === k) ?? SIGNATURES[0];
  const pts: Vec2[] = m.conf.map((c, i) => [c, m.freq[i]]);
  const maxN = Math.max(...m.n);
  const hist = new Array(10).fill(0);
  m.conf.forEach((c, i) => (hist[binOf(c, EDGES)] += m.n[i]));
  const hmax = Math.max(...hist);
  const tick = { fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' } as const;
  const relMax = Math.max(...SIGNATURES.map((s) => Math.max(s.rel, s.res))) * 1.2;

  return (
    <Widget
      onReset={() => setK(SIGNATURES[1].name)}
      hint={english ? "Choose a model and compare the shape of its diagram with its histogram. Below are reliability and resolution for all six." : "Elige un modelo y compara la forma del diagrama con su histograma. Abajo, la fiabilidad y la resolución de los seis."}
      controls={<Select label={english ? "Model" : "Modelo"} value={k} options={SIGNATURES.map((s) => ({ value: s.name, label: displayName(s.name) }))} onChange={setK} />}
      readouts={
        <>
          <Readout label="AUC" value={num(m.auc, 3)} />
          <Readout label="ECE (10 bins)" value={num(m.ece, 3)} color={C_GAP} emphasis />
          <Readout label={english ? "Reliability" : "Fiabilidad"} value={num(m.rel, 4)} color={C_GAP} />
          <Readout label={english ? "Resolution" : "Resolución"} value={num(m.res, 4)} color={C_RES} />
          <Readout label="Brier" value={num(m.brier, 4)} />
          <Readout label={english ? "Predictions outside [0.1, 0.9]" : "Predicciones fuera de [0.1, 0.9]"} value={`${m.ext} %`} />
        </>
      }
    >
      <div style={panelTitle}>{english ? `Reliability diagram: ${displayName(m.name)}` : `Diagrama de fiabilidad: ${m.name}`}</div>
      <div style={{ maxWidth: 440, margin: '0 auto' }}>
        <Plot x={[-0.09, 1.06]} y={[-0.09, 1.02]} equal grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={english ? `Reliability diagram for ${displayName(m.name)}` : `Diagrama de fiabilidad de ${m.name}`}>
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
            <g key={v}>
              <Segment from={[v, 0]} to={[v, 1]} color="var(--viz-grid)" width={1} />
              <Segment from={[0, v]} to={[1, v]} color="var(--viz-grid)" width={1} />
              <PlotText at={[v, -0.045]} style={tick}>
                {num(v, 1)}
              </PlotText>
              <PlotText at={[-0.045, v]} style={tick}>
                {num(v, 1)}
              </PlotText>
            </g>
          ))}
          <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1.25} dashed />
          {pts.map((p, i) => (
            <Segment key={`g${i}`} from={[p[0], p[0]]} to={p} color={C_GAP} width={2.5} />
          ))}
          <Curve points={pts} color={C_MODEL} width={1.5} opacity={0.6} />
          {pts.map((p, i) => (
            <PointMark key={`p${i}`} at={p} color={C_MODEL} r={Math.round((2.5 + 4.5 * Math.sqrt(m.n[i] / maxN)) * 100) / 100} />
          ))}
        </Plot>
        <Plot x={[-0.09, 1.06]} y={[0, hmax * 1.05]} equal={false} height={54} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 2, bottom: 2 }} ariaLabel={english ? "Histogram of confidence by bin" : "Histograma de confianzas por bin"}>
          {hist.map((c, b) => (c ? <RectXY key={b} x0={b / 10 + 0.004} x1={(b + 1) / 10 - 0.004} y0={0} y1={c} fill={C_MODEL} opacity={0.45} /> : null))}
          <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1} />
        </Plot>
      </div>
      <div style={panelTitle}>{english ? 'Reliability and resolution of the six models' : 'Fiabilidad y resolución de los seis modelos'}</div>
      <Plot x={[-relMax * 0.02, relMax]} y={[-0.4, SIGNATURES.length]} equal={false} height={narrow ? 250 : 230} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 8, top: 4, bottom: 4 }} ariaLabel={english ? "Reliability and resolution of each model" : "Fiabilidad y resolución de cada modelo"}>
        {SIGNATURES.map((s, i) => {
          const y0 = SIGNATURES.length - 1 - i;
          const sel = s.name === m.name;
          return (
            <g key={s.name}>
              <PlotText at={[0, y0 + 0.78]} anchor="start" style={{ fontWeight: sel ? 700 : 500, fontSize: 11, fill: sel ? 'var(--ink)' : 'var(--ink-2)' }}>
                {displayName(s.name)}
              </PlotText>
              <RectXY x0={0} x1={s.res} y0={y0 + 0.36} y1={y0 + 0.56} fill={C_RES} opacity={sel ? 0.9 : 0.6} />
              <RectXY x0={0} x1={s.rel} y0={y0 + 0.1} y1={y0 + 0.3} fill={C_GAP} opacity={sel ? 0.9 : 0.6} />
              <PlotText at={[s.res, y0 + 0.46]} anchor="start" offset={[4, 0]} style={tick}>
                {num(s.res, 4)}
              </PlotText>
              <PlotText at={[s.rel, y0 + 0.2]} anchor="start" offset={[4, 0]} style={tick}>
                {num(s.rel, 4)}
              </PlotText>
            </g>
          );
        })}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: english ? 'bin: (mean confidence, frequency)' : 'bin: (confianza media, frecuencia)', color: C_MODEL, kind: 'dot' },
            { label: english ? 'calibration gap' : 'hueco de calibración', color: C_GAP, kind: 'line' },
            { label: english ? 'resolution' : 'resolución', color: C_RES, kind: 'area' },
            { label: english ? 'reliability' : 'fiabilidad', color: C_GAP, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
