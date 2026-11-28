import { useMemo, useState } from 'react';
import { Widget, Plot, InfiniteLine, PointMark, Polygon, Segment, Slider, Readout, Callout, RichText, Legend, useNarrow, num } from '@/widgets/kit';
import { SMO_X, SMO_Y, smoLinear, logisticFit, levelLine, dot, norm, angleDeg, type Pt } from './lib';
import { Corridor, DataPoint, Ring, PlotText } from './ui';

/*
  Interactivo 4 de m11-l12: bisagra frente a logística.
  Pregunta: ¿por qué la solución del SVM depende solo de unos pocos puntos y la de la logística de todos?
  Datos base: los 20 puntos de SMO_X. Ambos modelos con la misma penalización: ½‖w‖² + C Σ pérdida, C = 1, b sin
  penalizar (SVM por SMO; logística por Newton). El lector añade k puntos de la clase +1 en una columna paralela a la
  frontera del SVM base, a una «distancia» d medida con la puntuación del SVM base: f₀(x) = d. Si d ≥ 1 están fuera
  del pasillo, su bisagra es 0 y su α es 0: el SVM no cambia. La logística da a cada punto un peso σ(−m_i) > 0, así
  que su frontera se mueve. Abajo, los pesos de cada punto en la solución: α_i para el SVM y β_i = C σ(−m_i) para la
  logística (en el óptimo, w = Σ β_i y_i x_i).
*/

const C = 1;
const XR: [number, number] = [-2.6, 3.8];
const YR: [number, number] = [-2.6, 2.9];

function cluster(k: number, d: number, w0: Pt, b0: number): Pt[] {
  const out: Pt[] = [];
  for (let j = 0; j < k; j++) {
    const x2 = 2.4 - 0.3 * j;
    out.push([(d - b0 - w0[1] * x2) / w0[0], x2]);
  }
  return out;
}

const angDiff = (a: Pt, b: Pt) => {
  let d = Math.abs(angleDeg(a) - angleDeg(b));
  if (d > 180) d = 360 - d;
  return d;
};

export default function HingeVsLogistic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [k, setK] = useState(12);
  const [d, setD] = useState(1.5);
  const base = useMemo(() => {
    const s = smoLinear(SMO_X, SMO_Y, C, { tol: 1e-9, maxIter: 100000 });
    const l = logisticFit(SMO_X, SMO_Y, C);
    return { s, l };
  }, []);
  const extra = useMemo(() => cluster(k, d, base.s.w, base.s.b), [k, d, base]);
  const X = useMemo(() => [...SMO_X, ...extra], [extra]);
  const Y = useMemo(() => [...SMO_Y, ...extra.map(() => 1)], [extra]);
  const svm = useMemo(() => smoLinear(X, Y, C, { tol: 1e-9, maxIter: 100000 }), [X, Y]);
  const lr = useMemo(() => logisticFit(X, Y, C), [X, Y]);

  const n0 = SMO_X.length;
  const beta = X.map((p, t) => {
    const m = Y[t] * (dot(lr.w, p) + lr.b);
    return C / (1 + Math.exp(m));
  });
  const maxAlphaNew = extra.length ? Math.max(...svm.alpha.slice(n0)) : 0;
  const sumBetaNew = beta.slice(n0).reduce((s, v) => s + v, 0);
  const dSvm = angDiff(svm.w, base.s.w);
  const dLr = angDiff(lr.w, base.l.w);
  const offSvm = Math.abs(svm.b / norm(svm.w) - base.s.b / norm(base.s.w));
  const offLr = Math.abs(lr.b / norm(lr.w) - base.l.b / norm(base.l.w));

  // orden de los puntos por su margen en el SVM actual, para el panel de pesos
  const order = X.map((_, t) => t).sort((a, b) => Y[a] * (dot(svm.w, X[a]) + svm.b) - Y[b] * (dot(svm.w, X[b]) + svm.b));
  const nTot = X.length;

  const lrLine = levelLine(lr.w, lr.b, 0);
  const lrBase = levelLine(base.l.w, base.l.b, 0);
  const svmBase = levelLine(base.s.w, base.s.b, 0);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setK(12);
        setD(1.5);
      }}
      hint={en ? "Add correctly classified points and move them closer or farther away. Lower d below 1: they enter the margin." : "Añade puntos bien clasificados y aléjalos o acércalos. Baja d por debajo de 1: entran en el pasillo."}
      controls={
        <>
          <Slider label={en ? "Added points $k$ (class $+1$)" : "Puntos añadidos $k$ (clase $+1$)"} value={k} min={0} max={16} step={1} onChange={setK} format={(v) => String(v)} />
          <Slider label={en ? "Base SVM score on them, $d$" : "Puntuación del SVM base en ellos, $d$"} value={d} min={0.3} max={3} step={0.05} onChange={setD} format={(v) => num(v, 2)} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "SVM: rotation and shift" : "SVM: giro y desplazamiento"} value={`${num(dSvm, 2)}°,  ${num(offSvm, 3)}`} emphasis />
          <Readout label={en ? "Logistic regression: rotation and shift" : "Logística: giro y desplazamiento"} value={`${num(dLr, 2)}°,  ${num(offLr, 3)}`} emphasis />
          <Readout label={en ? "Largest $\\alpha$ among added points (SVM)" : "Mayor $\\alpha$ de los añadidos (SVM)"} value={num(maxAlphaNew, 3)} />
          <Readout label={en ? "Sum of $\\beta$ for added points (logistic)" : "Suma de $\\beta$ de los añadidos (logística)"} value={num(sumBetaNew, 3)} />
          <Callout tone={d >= 1 ? 'good' : 'warn'}>
            <RichText
              text={
                k === 0
                  ? (en ? 'No added points: the two reference boundaries. Increase $k$.' : 'Sin puntos añadidos: las dos fronteras de referencia. Sube $k$.')
                  : d >= 1
                    ? (en ? `The ${k} points have zero hinge loss: their $\\alpha$ values are zero and the SVM does not move. Logistic regression assigns them total weight ${num(sumBetaNew, 2)} and rotates ${num(dLr, 1)}°.` : `Los ${k} puntos tienen bisagra 0: sus $\\alpha$ son 0 y el SVM no se mueve. La logística les da un peso total de ${num(sumBetaNew, 2)} y gira ${num(dLr, 1)}°.`)
                    : (en ? `With $d < 1$ the points enter the margin: their hinge loss is positive, they become support vectors and the SVM also moves (${num(dSvm, 1)}°).` : `Con $d < 1$ los puntos entran en el pasillo: su bisagra es positiva, pasan a ser soporte y el SVM también se mueve (${num(dSvm, 1)}°).`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 0.75fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={XR} y={YR} height={narrow ? 320 : 400} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "SVM and logistic regression boundaries with added points" : "Fronteras del SVM y de la regresión logística con puntos añadidos"}>
            <InfiniteLine {...svmBase} color="var(--ink-3)" width={1.25} dashed />
            <InfiniteLine {...lrBase} color="var(--ink-3)" width={1.25} dashed />
            <Corridor w={svm.w} b={svm.b} xr={XR} yr={YR} />
            <InfiniteLine {...lrLine} color="var(--viz-3)" width={2.5} />
            {X.map((p, t) => (svm.alpha[t] > 1e-7 ? <Ring key={`r${t}`} at={p} r={8} /> : null))}
            {SMO_X.map((p, t) => (
              <DataPoint key={t} at={p} yy={SMO_Y[t]} />
            ))}
            {extra.map((p, t) => (
              <PointMark key={`e${t}`} at={p} color="var(--viz-2)" r={4.5} hollow />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Weight of each point in the solution, ordered by its SVM margin" : "Peso de cada punto en la solución, ordenados por su margen en el SVM"} />
          </div>
          <Plot x={[-0.5, nTot - 0.5]} y={[-0.08, 1.12]} equal={false} height={narrow ? 170 : 220} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={en ? "SVM alpha and logistic beta weights by point" : "Pesos alfa del SVM y beta de la logística por punto"}>
            <Segment from={[-0.5, 0]} to={[nTot - 0.5, 0]} color="var(--viz-axis)" width={1} />
            <Segment from={[-0.5, 1]} to={[nTot - 0.5, 1]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-0.5, 1]} anchor="start" offset={[2, -9]} style={{ fontSize: 10 }}>{'C = 1'}</PlotText>
            {order.map((t, pos) => (
              <g key={t}>
                {t >= n0 && <Polygon points={[[pos - 0.5, -0.06], [pos + 0.5, -0.06], [pos + 0.5, 1.1], [pos - 0.5, 1.1]]} fill="var(--viz-2)" fillOpacity={0.08} width={0} />}
                {svm.alpha[t] > 1e-9 && <Polygon points={[[pos - 0.32, 0], [pos + 0.32, 0], [pos + 0.32, svm.alpha[t]], [pos - 0.32, svm.alpha[t]]]} fill="var(--viz-5)" fillOpacity={0.8} width={0} />}
                <PointMark at={[pos, beta[t]]} color="var(--viz-3)" r={narrow ? 2.5 : 3} />
              </g>
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'SVM: boundary, margin and $\\alpha_i$ bars' : 'SVM: frontera, pasillo y barras $\\alpha_i$', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'logistic: boundary and $\\beta_i = C\\,\\sigma(-m_i)$ points' : 'logística: frontera y puntos $\\beta_i = C\\,\\sigma(-m_i)$', color: 'var(--viz-3)', kind: 'line' },
            { label: en ? 'both boundaries without added points (the SVM boundary is hidden until it moves)' : 'las dos fronteras sin puntos añadidos (la del SVM queda tapada mientras no se mueve)', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'added points (orange background in weight panel)' : 'puntos añadidos (fondo naranja en el panel de pesos)', color: 'var(--viz-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
