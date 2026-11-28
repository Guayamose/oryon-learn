import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Draggable, Button, Readout, Legend, Callout, RichText, useNarrow, num, clamp, type Vec2 } from '@/widgets/kit';
import { sigmoid, logit, sampleModel, uniformEdges, binStats, eceOf, aucOf, scoresOf, PlotText, panelTitle, C_MODEL, C_GAP } from './lib';

/*
  Interactivo 4 de m11-l21: ranking intacto, probabilidades rotas.
  Datos: 2000 casos del modelo de la lección (Z ~ N(−0.5, 1.5²), Y ~ Bern(σ(Z))) con las probabilidades verdaderas
  p = σ(Z), que están calibradas por construcción. El lector dibuja una transformación no decreciente T: [0, 1] → [0, 1]
  (lineal a trozos por cinco nudos arrastrables) y se le aplica a p. El AUC no cambia mientras T sea estrictamente
  creciente (solo depende del orden); el diagrama de fiabilidad, el ECE, el Brier y la log-loss sí. Si T tiene tramos
  planos, aparecen empates y el AUC baja: se pierde información de orden.
*/

const N = 2000;
const KX = [0.1, 0.3, 0.5, 0.7, 0.9];
const YMIN = 0.01;
const PRESETS: Record<string, number[]> = {
  identidad: KX.slice(),
  sobreconfianza: KX.map((x) => Math.round(sigmoid(2.5 * logit(x)) * 1000) / 1000),
  infraconfianza: KX.map((x) => Math.round(sigmoid(0.4 * logit(x)) * 1000) / 1000),
  escalon: [0.1, 0.1, 0.5, 0.9, 0.9],
};

function applyT(ky: number[], x: number) {
  const xs = [0, ...KX, 1];
  const ys = [0, ...ky, 1];
  for (let k = 0; k < xs.length - 1; k++) if (x <= xs[k + 1]) return ys[k] + ((ys[k + 1] - ys[k]) * (x - xs[k])) / (xs[k + 1] - xs[k]);
  return 1;
}

export default function AucVsCalibration({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ky, setKy] = useState<number[]>(PRESETS.sobreconfianza);
  const data = useMemo(() => {
    const s = sampleModel(N, 2024);
    const p = new Float64Array(N);
    for (let i = 0; i < N; i++) p[i] = sigmoid(s.z[i]);
    return { p, y: s.y };
  }, []);
  const edges = uniformEdges(10);
  const base = useMemo(() => {
    const st = binStats(data.p, data.y, edges);
    return { ...aucOf(data.p, data.y), ...scoresOf(data.p, data.y), ece: eceOf(st).ece };
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const tp = useMemo(() => {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i++) out[i] = applyT(ky, data.p[i]);
    return out;
  }, [ky, data]);
  const stats = useMemo(() => binStats(tp, data.y, edges), [tp, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = useMemo(() => ({ ...aucOf(tp, data.y), ...scoresOf(tp, data.y), ece: eceOf(stats).ece }), [tp, data, stats]);

  const curve: Vec2[] = [[0, 0], ...KX.map((x, k) => [x, ky[k]] as Vec2), [1, 1]];
  const nonEmpty = stats.filter((s) => s.n > 0);
  const tick = { fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' } as const;

  const frame = (
    <>
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <Segment from={[v, 0]} to={[v, 1]} color="var(--viz-grid)" width={1} />
          <Segment from={[0, v]} to={[1, v]} color="var(--viz-grid)" width={1} />
          <PlotText at={[v, -0.06]} style={tick}>
            {num(v, 1)}
          </PlotText>
          <PlotText at={[-0.06, v]} style={tick}>
            {num(v, 1)}
          </PlotText>
        </g>
      ))}
      <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1.25} dashed />
    </>
  );

  const flat = ky.some((v, k) => (k === 0 ? v <= 0 : v <= ky[k - 1] + 1e-9)) || ky[ky.length - 1] >= 1;

  return (
    <Widget
      layout="bottom"
      onReset={() => setKy(PRESETS.sobreconfianza)}
      hint={english ? "Drag the knots on the left to change probabilities without changing their order. Observe which readings change, then try the step, which creates ties." : "Arrastra los nudos de la izquierda para deformar las probabilidades sin cambiar su orden. Mira qué lecturas se mueven y cuáles no; después prueba el escalón, que sí crea empates."}
      controls={
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button onClick={() => setKy(PRESETS.identidad)}>{english ? 'Identity' : 'Identidad'}</Button>
          <Button onClick={() => setKy(PRESETS.sobreconfianza)}>{english ? 'Overconfident' : 'Sobreconfiada'}</Button>
          <Button onClick={() => setKy(PRESETS.infraconfianza)}>{english ? 'Underconfident' : 'Infraconfiada'}</Button>
          <Button onClick={() => setKy(PRESETS.escalon)}>{english ? 'Step' : 'Escalón'}</Button>
        </div>
      }
      readouts={
        <>
          <Readout label={english ? "AUC: original → transformed" : "AUC: original → transformado"} value={`${num(base.auc, 4)} → ${num(cur.auc, 4)}`} emphasis />
          <Readout label={english ? "Tied (positive, negative) pairs" : "Pares (positivo, negativo) empatados"} value={cur.tiedPairs.toLocaleString(english ? 'en-US' : 'es-ES')} />
          <Readout label="ECE (10 bins)" value={`${num(base.ece, 3)} → ${num(cur.ece, 3)}`} color={C_GAP} emphasis />
          <Readout label="Brier" value={`${num(base.brier, 4)} → ${num(cur.brier, 4)}`} />
          <Readout label="Log-loss" value={`${num(base.logloss, 4)} → ${Number.isFinite(cur.logloss) ? num(cur.logloss, 4) : '∞'}`} />
          {flat && (
            <Callout tone="warn">
              <RichText text={english ? "The transformation has flat segments: previously ordered cases become tied, and AUC decreases." : "La transformación tiene tramos planos: casos que estaban ordenados pasan a empatar, y el AUC baja."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={english ? "Transformation $T$: original → reported probability" : "Transformación $T$: probabilidad original → reportada"} /></div>
          <Plot x={[-0.1, 1.06]} y={[-0.1, 1.03]} equal grid={false} axes={false} ticks={false} margin={{ left: 2, right: 2, top: 2, bottom: 2 }} ariaLabel={english ? "Monotonic probability transformation" : "Transformación monótona de las probabilidades"}>
            {frame}
            <Curve points={curve} color={C_MODEL} width={2.5} />
            {KX.map((x, k) => (
              <Draggable
                key={k}
                value={[x, ky[k]]}
                onChange={(v) => {
                  const lo = k === 0 ? YMIN : ky[k - 1];
                  const hi = k === KX.length - 1 ? 1 - YMIN : ky[k + 1];
                  const nv = Math.round(clamp(v[1], lo, hi) * 1000) / 1000;
                  setKy((prev) => prev.map((pv, j) => (j === k ? nv : pv)));
                }}
                constrain={(v) => [x, v[1]]}
                color={C_MODEL}
                r={7}
                name={english ? `transformation knot ${k + 1}` : `nudo ${k + 1} de la transformación`}
              />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}><RichText text={english ? "Reliability diagram for $T(p)$" : "Diagrama de fiabilidad de $T(p)$"} /></div>
          <Plot x={[-0.1, 1.06]} y={[-0.1, 1.03]} equal grid={false} axes={false} ticks={false} margin={{ left: 2, right: 2, top: 2, bottom: 2 }} ariaLabel={english ? "Reliability diagram for transformed probabilities" : "Diagrama de fiabilidad de las probabilidades transformadas"}>
            {frame}
            {nonEmpty.map((s, k) => (
              <Segment key={`g${k}`} from={[s.conf, s.conf]} to={[s.conf, s.freq]} color={C_GAP} width={2.5} />
            ))}
            <Curve points={nonEmpty.map((s) => [s.conf, s.freq] as Vec2)} color={C_MODEL} width={1.5} opacity={0.6} />
            {nonEmpty.map((s, k) => (
              <PointMark key={`p${k}`} at={[s.conf, s.freq]} color={C_MODEL} r={4} />
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: english ? 'transformation and bins' : 'transformación y bins', color: C_MODEL, kind: 'line' },
            { label: english ? 'calibration gap' : 'hueco de calibración', color: C_GAP, kind: 'line' },
            { label: english ? 'diagonal (perfect calibration)' : 'diagonal (calibración perfecta)', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
