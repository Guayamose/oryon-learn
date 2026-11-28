import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  PointMark,
  Segment,
  Curve,
  FunctionGraph,
  Polygon,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  useNarrow,
  num,
  pct,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { fitLS, fitLAD, profileLogLik, noisePdf, noiseCloud, OUTLIERS_INIT, PlotText, type Line, type Noise } from './lib';

/*
  Interactivo 2 de m11-l02: el modelo de ruido decide la recta.
  Pregunta: ¿qué recta es la de máxima verosimilitud y por qué depende de la forma del ruido?
  Doce puntos de y = 1 + 0.5 x + 0.35 ε y dos atípicos arrastrables. El lector controla la recta (b, a). Alrededor de
  cada punto se dibuja, de lado, la densidad del ruido centrada en la predicción, con la escala en su estimador de
  máxima verosimilitud dada la recta (σ̂² = RSS/n o b̂ = SAD/n): la log-verosimilitud perfilada es entonces una
  función monótona de RSS o de SAD. Debajo, la contribución −log p(rᵢ) de cada punto: con ruido gaussiano los
  atípicos pesan cuadráticamente y arrastran la recta; con Laplace pesan linealmente y la recta óptima (mínima
  desviación absoluta) apenas se mueve.
*/

const B_RANGE: [number, number] = [-2, 4];
const A_RANGE: [number, number] = [-0.5, 1.5];
const BELL_W = 0.5; // anchura de cada densidad dibujada, en unidades de x

export default function NoiseModel({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const base = useMemo(() => noiseCloud(), []);
  const [out, setOut] = useState<Vec2[]>(OUTLIERS_INIT);
  const [noise, setNoise] = useState<Noise>('gauss');
  const [showOpt, setShowOpt] = useState(true);

  const xs = [...base.xs, out[0][0], out[1][0]];
  const ys = [...base.ys, out[0][1], out[1][1]];
  const ls = fitLS(xs, ys);
  const lad = fitLAD(xs, ys);
  const opt = noise === 'gauss' ? ls : lad;
  const [line, setLine] = useState<Line>(() => fitLS([...noiseCloud().xs, OUTLIERS_INIT[0][0], OUTLIERS_INIT[1][0]], [...noiseCloud().ys, OUTLIERS_INIT[0][1], OUTLIERS_INIT[1][1]]));

  const cur = profileLogLik(xs, ys, line, noise);
  const best = profileLogLik(xs, ys, opt, noise);
  const res = xs.map((x, i) => ys[i] - line.b - line.a * x);
  const contrib = res.map((r) => -Math.log(noisePdf(r, cur.scale, noise)));
  // peso de los atípicos en la pérdida que se minimiza (Σr² o Σ|r|)
  const lossTerm = res.map((r) => (noise === 'gauss' ? r * r : Math.abs(r)));
  const share = (lossTerm[12] + lossTerm[13]) / lossTerm.reduce((s, v) => s + v, 0);

  const reset = () => {
    setOut(OUTLIERS_INIT);
    setNoise('gauss');
    setShowOpt(true);
    setLine(fitLS([...base.xs, OUTLIERS_INIT[0][0], OUTLIERS_INIT[1][0]], [...base.ys, OUTLIERS_INIT[0][1], OUTLIERS_INIT[1][1]]));
  };

  // densidades de lado: x = xᵢ + BELL_W · p(y − ŷᵢ)/p(0)
  const bells = xs.map((x, i) => {
    const mu = line.b + line.a * x;
    const s = cur.scale;
    const span = noise === 'gauss' ? 2.6 * s : 3.6 * s;
    const pts: Vec2[] = [];
    for (let k = 0; k <= 60; k++) {
      const yy = mu - span + (2 * span * k) / 60;
      pts.push([x + (BELL_W * noisePdf(yy - mu, s, noise)) / noisePdf(0, s, noise), yy]);
    }
    const hit = (BELL_W * noisePdf(ys[i] - mu, s, noise)) / noisePdf(0, s, noise);
    return { pts, mu, hit };
  });

  const cmax = Math.max(...contrib, 1);
  const gap = best.ll - cur.ll;

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Drag the two outliers (red), move the line with the sliders, and change the noise model.' : 'Arrastra los dos atípicos (en rojo), mueve la recta con los deslizadores y cambia el modelo de ruido.'}
      controls={
        <>
          <Segmented
            label={en ? 'Noise' : 'Ruido'}
            value={noise}
            onChange={setNoise}
            options={[
              { value: 'gauss', label: en ? 'Gaussian' : 'Gaussiano' },
              { value: 'laplace', label: 'Laplace' },
            ]}
          />
          <Slider label={en ? 'Intercept $b$' : 'Ordenada $b$'} value={line.b} min={B_RANGE[0]} max={B_RANGE[1]} step={0.01} color={ROLE.model} onChange={(v) => setLine({ ...line, b: v })} />
          <Slider label={en ? 'Slope $a$' : 'Pendiente $a$'} value={line.a} min={A_RANGE[0]} max={A_RANGE[1]} step={0.005} color={ROLE.model} onChange={(v) => setLine({ ...line, a: v })} format={(v) => num(v, 3)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setLine({ b: Math.max(B_RANGE[0], Math.min(B_RANGE[1], opt.b)), a: Math.max(A_RANGE[0], Math.min(A_RANGE[1], opt.a)) })}>
              {en ? 'Go to optimum' : 'Ir al óptimo'}
            </Button>
          </div>
          <Toggle label={en ? 'Show both optimal lines' : 'Mostrar las dos rectas óptimas'} checked={showOpt} onChange={setShowOpt} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Profile log-likelihood' : 'Log-verosimilitud perfilada'} value={num(cur.ll, 2)} emphasis />
          <Readout label={en ? 'Maximum with this noise' : 'Máximo con este ruido'} value={num(best.ll, 2)} />
          <Readout label={noise === 'gauss' ? '$\\hat\\sigma = \\sqrt{\\text{RSS}/n}$' : '$\\hat b = \\text{SAD}/n$'} value={num(cur.scale, 3)} />
          <Readout label={noise === 'gauss' ? (en ? 'Outlier weight in $\\sum r_i^2$' : 'Peso de los atípicos en $\\sum r_i^2$') : (en ? 'Outlier weight in $\\sum \\abs{r_i}$' : 'Peso de los atípicos en $\\sum \\abs{r_i}$')} value={pct(share, 0)} />
          {gap < 1e-3 ? (
            <Callout tone="good">
              <RichText text={en ? (noise === 'gauss' ? 'At the maximum: this is the least-squares line.' : 'At the maximum: this is the least-absolute-deviations line.') : (noise === 'gauss' ? 'Estás en el máximo: es la recta de mínimos cuadrados.' : 'Estás en el máximo: es la recta de mínima desviación absoluta.')} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? `You are ${num(gap, 2)} nats of log-likelihood below the maximum.` : `Te faltan ${num(gap, 2)} nats de log-verosimilitud para el máximo.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0, 10]} y={[-1, 7]} equal={false} height={narrow ? 300 : 360} grid="major" xStep={1} yStep={1} ariaLabel={en ? 'Points, proposed line, and noise density around each point' : 'Puntos, recta propuesta y densidad del ruido alrededor de cada punto'}>
        {bells.map((bl, i) => (
          <g key={`b${i}`}>
            <Polygon points={[[xs[i], bl.pts[0][1]], ...bl.pts, [xs[i], bl.pts[bl.pts.length - 1][1]]]} fill={i >= 12 ? ROLE.v : ROLE.u} fillOpacity={0.08} width={0} />
            <Curve points={bl.pts} color={i >= 12 ? ROLE.v : ROLE.u} width={1.1} opacity={0.55} />
            <Segment from={[xs[i], bl.mu]} to={[xs[i], ys[i]]} color="var(--ink-3)" width={1} dashed />
            <Segment from={[xs[i], ys[i]]} to={[xs[i] + bl.hit, ys[i]]} color={i >= 12 ? ROLE.v : ROLE.u} width={2.5} />
          </g>
        ))}
        {/* banda ancha y translúcida: deja ver encima las rectas óptimas discontinuas cuando coinciden con ella */}
        <FunctionGraph f={(x) => line.b + line.a * x} color={ROLE.model} width={5} opacity={0.45} />
        {showOpt && (
          <>
            <FunctionGraph f={(x) => ls.b + ls.a * x} color={ROLE.w} width={2} dashed />
            <FunctionGraph f={(x) => lad.b + lad.a * x} color="var(--ink-2)" width={1.75} dashed opacity={0.85} />
          </>
        )}
        {base.xs.map((x, i) => (
          <PointMark key={`p${i}`} at={[x, base.ys[i]]} color={ROLE.u} r={4} />
        ))}
        {out.map((p, k) => (
          <Draggable
            key={`o${k}`}
            value={p}
            color={ROLE.v}
            r={6}
            name={`${en ? 'outlier' : 'atípico'} ${k + 1}`}
            constrain={(q) => [Math.max(0.3, Math.min(9.7, q[0])), Math.max(-0.8, Math.min(6.8, q[1]))]}
            onChange={(q) => setOut(out.map((o, j) => (j === k ? q : o)))}
          />
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'proposed line $(b, a)$' : 'recta propuesta $(b, a)$', color: ROLE.model, kind: 'line' },
            ...(showOpt
              ? [
                  { label: en ? 'least squares' : 'mínimos cuadrados', color: ROLE.w, kind: 'dash' as const },
                  { label: en ? 'least absolute deviations' : 'mínima desviación absoluta', color: 'var(--ink-2)', kind: 'dash' as const },
                ]
              : []),
            { label: en ? 'noise density at each $x_i$' : 'densidad del ruido en cada $x_i$', color: ROLE.u, kind: 'line' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? 'Each point’s contribution to negative log-likelihood, $-\\log p(r_i)$ (the two on the right are outliers)' : 'Contribución de cada punto a $-\\log$ verosimilitud, $-\\log p(r_i)$ (los dos de la derecha son los atípicos)'} />
      </div>
      <Plot x={[0.3, 14.7]} y={[Math.min(0, ...contrib) - 0.3, cmax * 1.35]} equal={false} height={120} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 14, bottom: 4 }} ariaLabel={en ? 'Each point’s contribution to negative log-likelihood' : 'Contribución de cada punto a menos la log-verosimilitud'}>
        <Segment from={[0.3, 0]} to={[14.7, 0]} color="var(--viz-axis)" width={1} />
        {contrib.map((v, i) => {
          const x0 = i + 1 - 0.32;
          const x1 = i + 1 + 0.32;
          return (
            <g key={`c${i}`}>
              <Polygon points={[[x0, 0], [x1, 0], [x1, v], [x0, v]]} fill={i >= 12 ? ROLE.v : ROLE.u} fillOpacity={0.75} />
              {i >= 12 && (
                <PlotText at={[i + 1, v]} offset={[0, -9]} style={{ fontSize: 11 }}>
                  {num(v, 1)}
                </PlotText>
              )}
            </g>
          );
        })}
      </Plot>
    </Widget>
  );
}
