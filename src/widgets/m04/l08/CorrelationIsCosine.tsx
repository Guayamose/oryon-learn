import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  InfiniteLine,
  Segment,
  Curve,
  PointMark,
  Slider,
  Toggle,
  Select,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { moments2, PlotText, panelTitle, twoCols, useNarrow, num, clamp } from './lib';

/*
  Interactivo 1 de m04-l08: la correlación es un coseno.
  Pregunta: ¿qué es, geométricamente, el coeficiente de correlación de unos datos?
  Con n observaciones, X e Y centradas son vectores de ℝⁿ. El lector arrastra los puntos del diagrama de dispersión
  y ve, en el plano que generan los dos vectores, su longitud (la desviación típica) y su ángulo θ: r = cos θ.
  Además: la proyección de Y sobre X es la recta de regresión (R² = cos²θ) y la suma X + Y cierra el triángulo de la
  ley de los cosenos, que es la fórmula de la varianza de una suma.
*/

type PresetKey = 'pos' | 'ortho' | 'neg' | 'outlier' | 'line';

const EXTRA: Vec2[] = [
  [1.2, -1.6],
  [-1.9, 1.1],
  [0.3, 2.0],
];

function buildPreset(key: PresetKey): Vec2[] {
  const xs = [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4];
  let pts: Vec2[];
  if (key === 'pos') {
    const e = [0.9, -0.7, 0.5, 0.4, -0.9, 0.7, -0.2];
    pts = xs.map((x, i) => [x, 0.7 * x + e[i]] as Vec2);
  } else if (key === 'neg') {
    const e = [-0.5, 0.8, -0.3, 0.6, -0.8, 0.2, 0.4];
    pts = xs.map((x, i) => [x, -0.75 * x + e[i]] as Vec2);
  } else if (key === 'line') {
    pts = xs.map((x) => [x, 0.6 * x + 0.3] as Vec2);
  } else if (key === 'outlier') {
    pts = [
      [-0.8, 0.4],
      [-0.3, -0.6],
      [0.2, 0.5],
      [0.6, -0.3],
      [-0.5, -0.1],
      [0.4, 0.2],
      [2.6, 2.5],
    ];
  } else {
    // ortogonales: y = w − proyección de w sobre x (centrados), con w fijo
    const w = [1.1, -0.9, -0.4, 1.3, -1.2, 0.2, -0.1];
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
    const mw = w.reduce((s, v) => s + v, 0) / w.length;
    let sxw = 0;
    let sxx = 0;
    xs.forEach((x, i) => {
      sxw += (x - mx) * (w[i] - mw);
      sxx += (x - mx) * (x - mx);
    });
    pts = xs.map((x, i) => [x, w[i] - mw - (sxw / sxx) * (x - mx)] as Vec2);
  }
  return [...pts, ...EXTRA];
}

const LABELS: Record<PresetKey, string> = {
  pos: 'Dependencia lineal positiva',
  ortho: 'Vectores ortogonales (r = 0)',
  neg: 'Dependencia lineal negativa',
  outlier: 'Un solo atípico',
  line: 'Puntos exactamente alineados',
};

const LIM = 3.2;

export default function CorrelationIsCosine({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState<PresetKey>('pos');
  const [pts, setPts] = useState<Vec2[]>(() => buildPreset('pos'));
  const [n, setN] = useState(7);
  const [showReg, setShowReg] = useState(true);
  const [showSum, setShowSum] = useState(false);

  const cur = pts.slice(0, n);
  const m = useMemo(() => moments2(cur.map((p) => p[0]), cur.map((p) => p[1])), [pts, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const sx = Math.sqrt(m.sxx);
  const sy = Math.sqrt(m.syy);
  const defined = sx > 1e-6 && sy > 1e-6;
  const r = defined ? clamp(m.sxy / (sx * sy), -1, 1) : 0;
  const theta = defined ? Math.acos(r) : Math.PI / 2;
  const slope = sx > 1e-6 ? m.sxy / m.sxx : 0;

  // vectores centrados (longitud = desviación típica) en su plano: x̃ sobre el eje horizontal
  const xv: Vec2 = [sx, 0];
  const yv: Vec2 = [sy * Math.cos(theta), sy * Math.sin(theta)];
  const proj: Vec2 = [sy * Math.cos(theta), 0];
  const sum: Vec2 = [xv[0] + yv[0], xv[1] + yv[1]];
  const varSum = m.sxx + m.syy + 2 * m.sxy;

  const arcR = Math.max(0.35, Math.min(0.9, 0.4 * Math.min(sx, sy) + 0.1));
  const arc: Vec2[] = Array.from({ length: 41 }, (_, i) => {
    const t = (theta * i) / 40;
    return [arcR * Math.cos(t), arcR * Math.sin(t)] as Vec2;
  });

  const loadPreset = (k: PresetKey) => {
    setPreset(k);
    setPts(buildPreset(k));
    setN(7);
  };

  const status = (() => {
    if (!defined) return { tone: 'warn' as const, text: (en ? "One variable is constant: its centered vector is zero and the angle is undefined." : 'Una de las variables es constante: su vector centrado es nulo y el ángulo no está definido.') };
    if (Math.abs(r) > 0.9995) return { tone: 'good' as const, text: r > 0 ? (en ? "Parallel vectors: $\\theta = 0$ and $Y$ is an increasing linear function of $X$ in these data." : 'Vectores paralelos: $\\theta = 0$ y $Y$ es una función lineal creciente de $X$ en estos datos.') : (en ? "Opposite vectors: $\\theta = 180°$ and $Y$ is a decreasing linear function of $X$ in these data." : 'Vectores opuestos: $\\theta = 180°$ y $Y$ es una función lineal decreciente de $X$ en estos datos.') };
    if (Math.abs(r) < 0.02) return { tone: 'info' as const, text: (en ? "Orthogonal vectors: $\\theta = 90°$, zero covariance. The cloud may still have structure." : 'Vectores ortogonales: $\\theta = 90°$, covarianza nula. Fíjate en que la nube puede tener estructura y aun así cumplir esto.') };
    return null;
  })();

  const plotH = narrow ? 260 : 300;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => loadPreset(preset)}
      hint={en ? "Drag any point in the cloud: the angle between vectors updates immediately. Try moving a point far away with One outlier." : "Arrastra cualquier punto de la nube: el ángulo entre los vectores se ajusta al instante. Prueba a llevar un punto lejos con «Un solo atípico»."}
      controls={
        <>
          <Select label={en ? "Data" : "Datos"} value={preset} options={(Object.keys(LABELS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ pos: 'Positive linear dependence', ortho: 'Orthogonal vectors (r = 0)', neg: 'Negative linear dependence', outlier: 'One outlier', line: 'Exactly aligned points' } as Record<PresetKey, string>)[k] : LABELS[k] }))} onChange={loadPreset} />
          <Slider label={en ? "Observations $n$" : "Observaciones $n$"} value={n} min={3} max={10} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={en ? "Regression line and projection" : "Recta de regresión y proyección"} checked={showReg} onChange={setShowReg} />
          <Toggle label={en ? "Sum $\\tilde X + \\tilde Y$ (variance of $X + Y$)" : "Suma $\\tilde X + \\tilde Y$ (varianza de $X + Y$)"} checked={showSum} onChange={setShowSum} />
        </>
      }
      readouts={
        <>
          <Readout label="$r = \cos\theta$" value={defined ? num(r, 3) : (en ? "undefined" : 'no definida')} emphasis />
          <Readout label={en ? "Angle $\\theta$" : "Ángulo $\\theta$"} value={defined ? `${num((theta * 180) / Math.PI, 1)}°` : 'n/d'} />
          <Readout label="$\operatorname{Cov}(X, Y)$" value={num(m.sxy, 3)} />
          <Readout label={en ? "$\\sigma_X$ (length of $\\tilde X$)" : "$\\sigma_X$ (longitud de $\\tilde X$)"} value={num(sx, 3)} color={ROLE.e1} />
          <Readout label={en ? "$\\sigma_Y$ (length of $\\tilde Y$)" : "$\\sigma_Y$ (longitud de $\\tilde Y$)"} value={num(sy, 3)} color={ROLE.e2} />
          <Readout label="$R^2 = \cos^2\theta$" value={defined ? num(r * r, 3) : 'n/d'} />
          {showSum && <Readout label="$\operatorname{Var}(X + Y)$" value={num(varSum, 3)} color={ROLE.w} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `Data: ${n} observations $(x_i, y_i)$` : `Los datos: ${n} observaciones $(x_i, y_i)$`)} />
          </div>
          <Plot x={[-LIM, LIM]} y={[-LIM, LIM]} height={plotH} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={en ? "Draggable scatterplot" : "Diagrama de dispersión arrastrable"}>
            <InfiniteLine point={[m.mx, m.my]} direction={[1, 0]} color="var(--ink-3)" width={1} dashed opacity={0.8} />
            <InfiniteLine point={[m.mx, m.my]} direction={[0, 1]} color="var(--ink-3)" width={1} dashed opacity={0.8} />
            {showReg && defined && sx > 1e-6 && (
              <>
                {cur.map((p, i) => (
                  <Segment key={`res${i}`} from={p} to={[p[0], m.my + slope * (p[0] - m.mx)]} color={ROLE.v} width={1.25} opacity={0.55} />
                ))}
                <InfiniteLine point={[m.mx, m.my]} direction={[1, slope]} color={ROLE.w} width={2.25} />
              </>
            )}
            <PointMark at={[m.mx, m.my]} color="var(--ink-2)" r={4} hollow />
            <PlotText at={[LIM - 0.15, -0.28]} anchor="end" style={{ fill: ROLE.e1, fontSize: 13 }}>
              X
            </PlotText>
            <PlotText at={[0.22, LIM - 0.22]} anchor="start" style={{ fill: ROLE.e2, fontSize: 13 }}>
              Y
            </PlotText>
            {cur.map((p, i) => (
              <Draggable
                key={i}
                value={p}
                onChange={(q) => setPts((prev) => prev.map((v, j) => (j === i ? ([clamp(q[0], -LIM + 0.1, LIM - 0.1), clamp(q[1], -LIM + 0.1, LIM - 0.1)] as Vec2) : v)))}
                color={ROLE.u}
                r={7}
                name={`punto ${i + 1}`}
              />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "The same centered variables as vectors in $\\R^n$, in their spanning plane" : "Las mismas variables centradas como vectores de $\\R^n$, en el plano que generan"} />
          </div>
          <Plot x={[-2.9, 2.9]} y={[-0.5, 2.9]} height={plotH} grid={false} axes={false} ticks={false} ariaLabel={en ? "Centered vectors of X and Y and their angle" : "Vectores centrados de X e Y y el ángulo entre ellos"}>
            <Segment from={[-LIM, 0]} to={[LIM, 0]} color="var(--viz-grid)" width={1} />
            {showReg && defined && (
              <>
                <Segment from={proj} to={yv} color={ROLE.v} width={1.75} dashed />
                <Arrow to={proj} color={ROLE.w} width={11} opacity={0.38} headSize={0} />
              </>
            )}
            {showSum && (
              <>
                <Segment from={xv} to={sum} color="var(--ink-3)" width={1.25} dashed />
                <Segment from={yv} to={sum} color="var(--ink-3)" width={1.25} dashed />
                <Arrow to={sum} color={ROLE.w} width={2.5} />
              </>
            )}
            <Arrow to={xv} color={ROLE.e1} width={3} label="\tilde{X}" labelOffset={[4, 14]} />
            <Arrow to={yv} color={ROLE.e2} width={3} label="\tilde{Y}" labelOffset={[yv[0] >= 0 ? 8 : -26, -10]} />
            {defined && <Curve points={arc} color="var(--ink-2)" width={1.5} />}
            {defined && (
              <PlotText at={[(arcR + 0.5) * Math.cos(theta / 2), (arcR + 0.5) * Math.sin(theta / 2)]}>{`θ = ${num((theta * 180) / Math.PI, 0)}°`}</PlotText>
            )}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "observations" : 'observaciones'), color: ROLE.u, kind: 'dot' },
            { label: (en ? "$X$ and its centered vector $\\tilde X$" : '$X$ y su vector centrado $\\tilde X$'), color: ROLE.e1, kind: 'arrow' },
            { label: (en ? "$Y$ and its centered vector $\\tilde Y$" : '$Y$ y su vector centrado $\\tilde Y$'), color: ROLE.e2, kind: 'arrow' },
            { label: (en ? "regression, projection and sum" : 'regresión, proyección y suma'), color: ROLE.w, kind: 'line' },
            { label: (en ? "residuals" : 'residuos'), color: ROLE.v, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
