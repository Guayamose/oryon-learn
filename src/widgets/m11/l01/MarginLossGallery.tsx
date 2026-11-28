import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Slider, Readout, Legend, Select, Button, Callout, RichText, Draggable, useNarrow, num, clamp, type Vec2 } from '@/widgets/kit';
import { MARGIN, PlotText, panelTitle, type MarginLoss } from './lib';

/*
  Interactivo 2 de m11-l01: pérdidas de clasificación como funciones del margen m = y f(x).
  Curvas exactas de 0-1, bisagra max(0, 1 − m), logística log₂(1 + e^{−m}), exponencial e^{−m} y cuadrática (1 − m)².
  Abajo, el «empuje» −φ'(m) que cada pérdida aplica a un punto con margen m (lo que entra en el gradiente).
  El lector arrastra un punto por el eje del margen. Descubre: la exponencial empuja de forma explosiva a los puntos
  muy mal clasificados, la bisagra deja de empujar en m = 1 y la cuadrática empuja hacia atrás a los que superan m = 1.
*/

const KEYS: MarginLoss[] = ['zeroone', 'hinge', 'logistic', 'exponential', 'square'];
const M0 = -3;
const M1 = 3;
const YMAX = 4;
const XL = -3.5;
const XR = 3.15;

export default function MarginLossGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<MarginLoss, string> = { zeroone: '0-1', hinge: 'Hinge', logistic: 'Logistic', exponential: 'Exponential', square: 'Squared' };
  const lossLabel = (k: MarginLoss) => en ? labels[k] : MARGIN[k].label;
  const narrow = useNarrow();
  const [m, setM] = useState(-1.5);
  const [focus, setFocus] = useState<MarginLoss | 'all'>('all');

  const curves = useMemo(() => {
    const out: Record<string, Vec2[][]> = {};
    for (const k of KEYS) {
      if (k === 'zeroone') {
        out[k] = [
          [
            [M0, 1],
            [0, 1],
          ],
          [
            [0, 0],
            [M1, 0],
          ],
        ];
        continue;
      }
      const pts: Vec2[] = [];
      const g: Vec2[] = [];
      for (let i = 0; i <= 300; i++) {
        const x = M0 + ((M1 - M0) * i) / 300;
        pts.push([x, Math.min(MARGIN[k].f(x), YMAX + 0.5)]);
        g.push([x, clamp(-MARGIN[k].d(x), -3.2, YMAX + 0.5)]);
      }
      out[k] = [pts, g];
    }
    return out;
  }, []);

  const op = (k: MarginLoss) => (focus === 'all' || focus === k ? 1 : 0.18);
  const wd = (k: MarginLoss) => (focus === k ? 3.25 : 2.25);
  const lbl = { fontWeight: 400, fontSize: narrow ? 9.5 : 11, fill: 'var(--viz-text)' } as const;
  const xt = [-3, -2, -1, 0, 1, 2, 3];
  const ratio = (k: MarginLoss) => MARGIN[k].d(m) / MARGIN[k].d(0);

  const messageEs =
    m < -2
      ? `Un punto con margen ${num(m, 1)} (por ejemplo, una etiqueta errónea) empuja ${num(ratio('exponential'), 1)} veces más que uno en la frontera con la exponencial, ${num(ratio('square'), 1)} con la cuadrática, ${num(ratio('logistic'), 2)} con la logística y ${num(ratio('hinge'), 0)} con la bisagra.`
      : m > 1
        ? 'Bien clasificado con holgura: la bisagra ya no empuja, la logística y la exponencial casi nada, y la cuadrática empuja hacia atrás, como si estar «demasiado bien» fuera un error.'
        : m >= 0
          ? 'Bien clasificado pero con poco margen: todas las pérdidas convexas siguen empujando, aunque la 0-1 ya vale 0.'
          : 'Mal clasificado: la 0-1 vale 1 y su derivada es 0, así que no indica hacia dónde mover el modelo.';

  const message = !en ? messageEs : m < -2
    ? `A point with margin ${num(m, 1)} (for example, a wrong label) pushes ${num(ratio('exponential'), 1)} times as hard as one at the boundary with exponential loss, ${num(ratio('square'), 1)} with squared, ${num(ratio('logistic'), 2)} with logistic and ${num(ratio('hinge'), 0)} with hinge.`
    : m > 1 ? 'Correct with a large margin: hinge no longer pushes, logistic and exponential barely push, and squared loss pushes backward as if being too correct were an error.'
      : m >= 0 ? 'Correct with a small margin: all convex losses still push although 0-1 loss is already zero.'
        : 'Misclassified: 0-1 loss is 1 and its derivative is 0, so it gives no direction for moving the model.';

  return (
    <Widget
      onReset={() => {
        setM(-1.5);
        setFocus('all');
      }}
      hint={en ? 'Drag the point along margin $m = y\\,f(\\vb{x})$ and compare each surrogate’s loss and push.' : 'Arrastra el punto por el eje del margen $m = y\\,f(\\vb{x})$ y compara pérdida y empuje de cada sustituto.'}
      controls={
        <>
          <Slider label={en ? 'Margin $m = y\\,f(\\vb{x})$' : 'Margen $m = y\\,f(\\vb{x})$'} value={m} min={M0} max={M1} step={0.01} onChange={setM} format={(v) => num(v, 2)} />
          <Select
            label={en ? 'Highlight' : 'Resaltar'}
            value={focus}
            options={[{ value: 'all' as const, label: en ? 'All' : 'Todas' }, ...KEYS.map((k) => ({ value: k, label: lossLabel(k) }))]}
            onChange={setFocus}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setM(-3)}>{en ? 'Wrong label (m = −3)' : 'Etiqueta errónea (m = −3)'}</Button>
            <Button onClick={() => setM(2)}>{en ? 'Very confident (m = 2)' : 'Muy seguro (m = 2)'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Loss $\\phi(m)$  |  push $-\\phi'(m)$" : "Pérdida $\\phi(m)$  |  empuje $-\\phi'(m)$"} value="" />
          {KEYS.map((k) => (
            <Readout key={k} label={lossLabel(k)} value={`${num(MARGIN[k].f(m), 2)}  |  ${num(-MARGIN[k].d(m), 2)}`} color={MARGIN[k].color} emphasis={focus === k} />
          ))}
          <Callout tone={m < -2 ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? 'Loss $\\phi(m)$' : 'Pérdida $\\phi(m)$'} />
      </div>
      <Plot x={[XL, XR]} y={[-0.45, YMAX]} equal={false} height={narrow ? 190 : 220} grid={false} axes={false} ticks={false} margin={{ left: 22, right: 10, top: 6, bottom: 2 }} ariaLabel={en ? 'Classification losses against margin' : 'Pérdidas de clasificación en función del margen'}>
        {[1, 2, 3].map((v) => (
          <g key={v}>
            <Segment from={[M0, v]} to={[M1, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[M0, v]} anchor="end" offset={[-5, 0]} style={lbl}>
              {num(v, 0)}
            </PlotText>
          </g>
        ))}
        <Segment from={[M0, 0]} to={[M1, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[0, -0.1]} to={[0, YMAX]} color="var(--viz-axis)" width={1} />
        {xt.map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 11]} style={lbl}>
            {num(v, 0)}
          </PlotText>
        ))}
        {KEYS.map((k) =>
          k === 'zeroone' ? (
            <g key={k} opacity={op(k)}>
              <Curve points={curves[k][0]} color={MARGIN[k].color} width={wd(k)} />
              <Curve points={curves[k][1]} color={MARGIN[k].color} width={wd(k)} />
            </g>
          ) : (
            <Curve key={k} points={curves[k][0]} color={MARGIN[k].color} width={wd(k)} opacity={op(k)} />
          ),
        )}
        <Segment from={[m, -0.3]} to={[m, YMAX]} color="var(--ink)" width={1.25} dashed />
        {KEYS.map((k) => {
          const v = MARGIN[k].f(m);
          return v <= YMAX ? <PointMark key={k} at={[m, v]} color={MARGIN[k].color} r={focus === k ? 6 : 4.5} /> : null;
        })}
        <Draggable value={[m, -0.3]} onChange={(p) => setM(clamp(Math.round(p[0] * 100) / 100, M0, M1))} constrain={(p) => [clamp(p[0], M0, M1), -0.3]} color="var(--ink)" r={7} name={en ? 'point margin' : 'margen del punto'} />
      </Plot>
      <div style={{ ...panelTitle, marginTop: '0.35rem' }}>
        <RichText text={en ? "Push $-\\phi'(m)$ on the point (positive: increase its margin)" : "Empuje $-\\phi'(m)$ sobre el punto (positivo: aumentar su margen)"} />
      </div>
      <Plot x={[XL, XR]} y={[-2.6, YMAX]} equal={false} height={narrow ? 170 : 190} grid={false} axes={false} ticks={false} margin={{ left: 22, right: 10, top: 6, bottom: 2 }} ariaLabel={en ? 'Negative derivative of each loss with respect to margin' : 'Derivada cambiada de signo de cada pérdida respecto al margen'}>
        {[-2, -1, 1, 2, 3].map((v) => (
          <g key={v}>
            <Segment from={[M0, v]} to={[M1, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[M0, v]} anchor="end" offset={[-5, 0]} style={lbl}>
              {num(v, 0)}
            </PlotText>
          </g>
        ))}
        <Segment from={[M0, 0]} to={[M1, 0]} color="var(--viz-axis)" width={1.25} />
        <Segment from={[0, -2.6]} to={[0, YMAX]} color="var(--viz-axis)" width={1} />
        <Segment from={[1, -2.6]} to={[1, YMAX]} color="var(--viz-grid)" width={1} dashed />
        <PlotText at={[1, -2.3]} anchor="start" offset={[4, 0]} style={lbl}>
          m = 1
        </PlotText>
        {KEYS.filter((k) => k !== 'zeroone').map((k) => (
          <Curve key={k} points={curves[k][1]} color={MARGIN[k].color} width={wd(k)} opacity={op(k)} />
        ))}
        <Segment from={[M0, 0]} to={[M1, 0]} color={MARGIN.zeroone.color} width={wd('zeroone')} opacity={op('zeroone') * 0.9} dashed />
        <Segment from={[m, -2.6]} to={[m, YMAX]} color="var(--ink)" width={1.25} dashed />
        {KEYS.filter((k) => k !== 'zeroone').map((k) => {
          const v = -MARGIN[k].d(m);
          return v <= YMAX && v >= -2.6 ? <PointMark key={k} at={[m, v]} color={MARGIN[k].color} r={focus === k ? 6 : 4.5} /> : null;
        })}
        {-MARGIN.exponential.d(m) > YMAX && (
          <PlotText at={[m, YMAX - 0.3]} anchor={m < -2 ? 'start' : 'end'} offset={[m < -2 ? 8 : -8, 0]} style={{ fill: MARGIN.exponential.color }}>
            {`${en ? 'exponential' : 'exponencial'}: ${num(-MARGIN.exponential.d(m), 1)} ↑`}
          </PlotText>
        )}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend items={KEYS.map((k) => ({ label: k === 'logistic' ? (en ? 'logistic (base 2)' : 'logística (en base 2)') : lossLabel(k), color: MARGIN[k].color, kind: 'line' as const }))} />
      </div>
    </Widget>
  );
}
