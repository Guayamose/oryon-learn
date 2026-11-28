import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Slider, Readout, Legend, Select, Segmented, Draggable, Callout, RichText, useNarrow, num, clamp, type Vec2 } from '@/widgets/kit';
import { MARGIN, catmullRom, logit, sigmoid, marginMinimizer, PlotText, panelTitle } from './lib';

/*
  Interactivo 3 de m11-l01: qué aprende cada pérdida de clasificación.
  Modelo explícito: x ∈ [−3, 3] y P(Y = 1 | x) = σ(η(x)), con η(x) la spline de Catmull-Rom que pasa por los log-odds
  de siete puntos de control que el lector arrastra. Para cada pérdida de margen se dibuja el minimizador poblacional
  exacto f*(x) = argmin_f p φ(f) + (1 − p) φ(−f): log-odds (logística), mitad de los log-odds (exponencial),
  sign(2p − 1) (bisagra) y 2p − 1 (cuadrática). En modo «probabilidad» se aplica a f* la sigmoide, como haría quien
  leyera la salida como un log-odds: solo la logística devuelve p.
*/

type Loss = 'logistic' | 'exponential' | 'hinge' | 'square';
const LOSSES: Loss[] = ['logistic', 'exponential', 'hinge', 'square'];
const XS = [-3, -2, -1, 0, 1, 2, 3];
const PRESETS: Record<string, { label: string; p: number[] }> = {
  smooth: { label: 'Dos zonas y una transición', p: [0.08, 0.15, 0.3, 0.55, 0.8, 0.9, 0.95] },
  sharp: { label: 'Casi determinista', p: [0.01, 0.02, 0.05, 0.5, 0.95, 0.98, 0.99] },
  noisy: { label: 'Mucho solapamiento', p: [0.35, 0.45, 0.4, 0.52, 0.58, 0.48, 0.65] },
};
const FMAX = 4.2;
const LINK: Record<Loss, string> = {
  logistic: String.raw`\sigma(f^\star) = p`,
  exponential: String.raw`\sigma(2f^\star) = p`,
  hinge: String.raw`\text{no existe: } f^\star \text{ solo da el signo}`,
  square: String.raw`(1 + f^\star)/2 = p`,
};

export default function LossElicitsLogodds({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<Loss, string> = { logistic: 'Logistic', exponential: 'Exponential', hinge: 'Hinge', square: 'Squared' };
  const presetLabels: Record<string, string> = { smooth: 'Two regions and a transition', sharp: 'Almost deterministic', noisy: 'High overlap' };
  const lossLabel = (l: Loss) => en ? labels[l] : MARGIN[l].label;
  const narrow = useNarrow();
  const [preset, setPreset] = useState('smooth');
  const [ps, setPs] = useState<number[]>(PRESETS.smooth.p);
  const [loss, setLoss] = useState<Loss>('exponential');
  const [scale, setScale] = useState<'f' | 'p'>('f');
  const [x0, setX0] = useState(1.5);

  const eta = useMemo(() => {
    const ls = ps.map(logit);
    return (x: number) => catmullRom(XS, ls, x);
  }, [ps]);
  const pOf = (x: number) => sigmoid(eta(x));

  const curves = useMemo(() => {
    const n = 360;
    const p: Vec2[] = [];
    const lo: Vec2[] = [];
    const f: Record<Loss, Vec2[]> = { logistic: [], exponential: [], hinge: [], square: [] };
    const fp: Record<Loss, Vec2[]> = { logistic: [], exponential: [], hinge: [], square: [] };
    for (let k = 0; k <= n; k++) {
      const x = -3 + (6 * k) / n;
      const e = eta(x);
      const pv = sigmoid(e);
      p.push([x, pv]);
      lo.push([x, clamp(e, -FMAX - 0.3, FMAX + 0.3)]);
      for (const l of LOSSES) {
        const v = marginMinimizer(l, pv);
        f[l].push([x, clamp(v, -FMAX - 0.3, FMAX + 0.3)]);
        fp[l].push([x, sigmoid(v)]);
      }
    }
    return { p, lo, f, fp };
  }, [eta]);

  const p0 = pOf(x0);
  const lbl = { fontWeight: 400, fontSize: narrow ? 9.5 : 11, fill: 'var(--viz-text)' } as const;
  const xt = [-3, -2, -1, 0, 1, 2, 3];
  const fStar = marginMinimizer(loss, p0);
  const naive = sigmoid(fStar);

  const messageEs =
    loss === 'logistic'
      ? 'La logística recupera exactamente los log-odds: $\\sigma(f^\\star)$ es la probabilidad.'
      : loss === 'exponential'
        ? `La exponencial recupera la mitad de los log-odds. Leída con la sigmoide da ${num(naive, 3)} en lugar de ${num(p0, 3)}: hay que usar $\\sigma(2f)$.`
        : loss === 'hinge'
          ? `La bisagra solo conserva el signo: $f^\\star = ${p0 > 0.5 ? '+1' : '-1'}$ tanto si $p = 0.51$ como si $p = 0.99$. Ninguna transformación devuelve $p$.`
          : 'La cuadrática estima $2p - 1 = \\E[Y \\mid x]$: invertible con $p = (1 + f^\\star)/2$, pero un modelo lineal ajustado así puede salirse de $[-1, 1]$.';

  const message = !en ? messageEs : loss === 'logistic'
    ? 'Logistic loss recovers the exact log-odds: $\\sigma(f^\\star)$ is the probability.'
    : loss === 'exponential'
      ? `Exponential loss recovers half the log-odds. Read through the sigmoid it gives ${num(naive, 3)} instead of ${num(p0, 3)}: use $\\sigma(2f)$.`
      : loss === 'hinge'
        ? `Hinge keeps only the sign: $f^\\star = ${p0 > 0.5 ? '+1' : '-1'}$ for both $p = 0.51$ and $p = 0.99$. No transformation recovers $p$.`
        : 'Squared loss estimates $2p - 1 = \\E[Y \\mid x]$: invertible with $p = (1 + f^\\star)/2$, but a linear model fitted this way can leave $[-1, 1]$.';
  return (
    <Widget
      onReset={() => {
        setPreset('smooth');
        setPs(PRESETS.smooth.p);
        setLoss('exponential');
        setScale('f');
        setX0(1.5);
      }}
      hint={en ? 'Drag the control points of $P(Y = 1 \\mid x)$ and change the loss. Below is what each estimates.' : 'Arrastra los puntos de control de $P(Y = 1 \\mid x)$ y cambia de pérdida. Abajo, lo que estima cada una.'}
      controls={
        <>
          <Select
            label={en ? 'Shape of $P(Y = 1 \\mid x)$' : 'Forma de $P(Y = 1 \\mid x)$'}
            value={preset}
            options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? presetLabels[k] : v.label }))}
            onChange={(k) => {
              setPreset(k);
              setPs(PRESETS[k].p);
            }}
          />
          <Select label={en ? 'Loss' : 'Pérdida'} value={loss} options={LOSSES.map((l) => ({ value: l, label: lossLabel(l) }))} onChange={setLoss} />
          <Segmented
            label={en ? 'Lower panel scale' : 'Escala del panel inferior'}
            value={scale}
            options={[
              { value: 'f', label: '$f^\\star(x)$' },
              { value: 'p', label: '$\\sigma(f^\\star(x))$' },
            ]}
            onChange={setScale}
          />
          <Slider label={en ? 'Readout point $x$' : 'Punto de lectura $x$'} value={x0} min={-3} max={3} step={0.01} onChange={setX0} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label="$p(x) = P(Y = 1 \mid x)$" value={num(p0, 3)} />
          <Readout label="log-odds $\log\frac{p}{1 - p}$" value={num(logit(p0), 3)} />
          {LOSSES.map((l) => (
            <Readout key={l} label={`$f^\\star$ ${lossLabel(l)}`} value={num(marginMinimizer(l, p0), 3)} color={MARGIN[l].color} emphasis={l === loss} />
          ))}
          <Readout label={en ? 'How to recover $p$' : 'Cómo recuperar $p$'} value={en && loss === 'hinge' ? String.raw`\text{none: } f^\star \text{ gives only the sign}` : LINK[loss]} tex />
          <Callout tone={loss === 'hinge' ? 'warn' : loss === 'logistic' ? 'good' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? 'True probability $p(x) = P(Y = 1 \\mid x)$ (drag the points)' : 'Probabilidad verdadera $p(x) = P(Y = 1 \\mid x)$ (arrastra los puntos)'} />
      </div>
      <Plot x={[-3.6, 3.2]} y={[-0.12, 1.04]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 26, right: 8, top: 8, bottom: 2 }} ariaLabel={en ? 'Editable conditional probability' : 'Probabilidad condicional editable'}>
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <Segment from={[-3, v]} to={[3, v]} color={v === 0.5 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} dashed={v === 0.5} />
            <PlotText at={[-3.1, v]} anchor="end" offset={[0, 0]} style={lbl}>
              {num(v, 1)}
            </PlotText>
          </g>
        ))}
        {xt.map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 11]} style={lbl}>
            {num(v, 0)}
          </PlotText>
        ))}
        <Curve points={curves.p} color="var(--ink-2)" width={2.25} />
        <Segment from={[x0, 0]} to={[x0, 1]} color="var(--ink)" width={1.25} dashed />
        {XS.map((x, i) => (
          <Draggable
            key={x}
            value={[x, ps[i]]}
            onChange={(q) => {
              const next = [...ps];
              next[i] = clamp(Math.round(q[1] * 100) / 100, 0.01, 0.99);
              setPs(next);
            }}
            constrain={(q) => [x, clamp(q[1], 0.01, 0.99)]}
            color="var(--ink-2)"
            r={6}
            name={`${en ? 'probability at' : 'probabilidad en'} x = ${x}`}
          />
        ))}
      </Plot>
      <div style={{ ...panelTitle, marginTop: '0.35rem' }}>
        <RichText text={scale === 'f' ? (en ? 'Population minimizer $f^\\star(x)$ of each loss and true log-odds' : 'Minimizador poblacional $f^\\star(x)$ de cada pérdida y log-odds verdaderos') : (en ? 'Output read as probability, $\\sigma(f^\\star(x))$, against $p(x)$' : 'Salida leída como probabilidad, $\\sigma(f^\\star(x))$, frente a $p(x)$')} />
      </div>
      {scale === 'f' ? (
        <Plot x={[-3.6, 3.2]} y={[-FMAX, FMAX]} equal={false} height={narrow ? 200 : 230} grid={false} axes={false} ticks={false} margin={{ left: 26, right: 8, top: 6, bottom: 2 }} ariaLabel={en ? 'Population minimizers against log-odds' : 'Minimizadores poblacionales frente a los log-odds'}>
          {[-4, -2, -1, 0, 1, 2, 4].map((v) => (
            <g key={v}>
              <Segment from={[-3, v]} to={[3, v]} color="var(--viz-grid)" width={1} />
              <PlotText at={[-3.1, v]} anchor="end" offset={[0, 0]} style={lbl}>
                {num(v, 0)}
              </PlotText>
            </g>
          ))}
          <Segment from={[-3, 0]} to={[3, 0]} color="var(--viz-axis)" width={1.25} />
          <Curve points={curves.lo} color="var(--ink-2)" width={2} dashed />
          {LOSSES.map((l) => (
            <Curve key={l} points={curves.f[l]} color={MARGIN[l].color} width={l === loss ? 3.25 : 1.5} opacity={l === loss ? 1 : 0.3} />
          ))}
          <Segment from={[x0, -FMAX]} to={[x0, FMAX]} color="var(--ink)" width={1.25} dashed />
          {Math.abs(fStar) <= FMAX && <PointMark at={[x0, fStar]} color={MARGIN[loss].color} r={6} />}
        </Plot>
      ) : (
        <Plot x={[-3.6, 3.2]} y={[-0.12, 1.04]} equal={false} height={narrow ? 170 : 200} grid={false} axes={false} ticks={false} margin={{ left: 26, right: 8, top: 6, bottom: 2 }} ariaLabel={en ? 'Sigmoid-read probabilities against the true probability' : 'Probabilidades leídas con la sigmoide frente a la verdadera'}>
          {[0, 0.5, 1].map((v) => (
            <g key={v}>
              <Segment from={[-3, v]} to={[3, v]} color={v === 0.5 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} dashed={v === 0.5} />
              <PlotText at={[-3.1, v]} anchor="end" offset={[0, 0]} style={lbl}>
                {num(v, 1)}
              </PlotText>
            </g>
          ))}
          {xt.map((v) => (
            <PlotText key={v} at={[v, 0]} offset={[0, 11]} style={lbl}>
              {num(v, 0)}
            </PlotText>
          ))}
          <Curve points={curves.p} color="var(--ink-2)" width={2} dashed />
          {LOSSES.map((l) => (
            <Curve key={l} points={curves.fp[l]} color={MARGIN[l].color} width={l === loss ? 3.25 : 1.5} opacity={l === loss ? 1 : 0.3} />
          ))}
          <Segment from={[x0, 0]} to={[x0, 1]} color="var(--ink)" width={1.25} dashed />
          <PointMark at={[x0, naive]} color={MARGIN[loss].color} r={6} />
        </Plot>
      )}
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: scale === 'f' ? (en ? 'true log-odds' : 'log-odds verdaderos') : (en ? 'true probability $p(x)$' : 'probabilidad verdadera $p(x)$'), color: 'var(--ink-2)', kind: 'dash' },
            ...LOSSES.map((l) => ({ label: lossLabel(l), color: MARGIN[l].color, kind: 'line' as const })),
          ]}
        />
      </div>
    </Widget>
  );
}
