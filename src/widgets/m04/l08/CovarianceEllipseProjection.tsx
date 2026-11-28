import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Parametric,
  InfiniteLine,
  Segment,
  Curve,
  PointMark,
  Select,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  rng,
  clamp,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, PointCloud, panelTitle, twoCols, useNarrow, num, eigSym2, quadForm } from './lib';

/*
  Interactivo 4 de m04-l08: varianza en cada dirección.
  Pregunta: ¿cuánta varianza tiene una combinación lineal uᵀX, y en qué direcciones es máxima y mínima?
  El lector arrastra los dos ejes de la elipse de covarianza (orientación y longitudes) y gira un vector unitario u.
  La nube tiene covarianza muestral exactamente Σ (se blanquea una muestra fija), así que la varianza de las
  proyecciones sobre la recta de u es exactamente uᵀΣu. La sombra de la elipse sobre esa recta mide ±√(uᵀΣu).
  Abajo, v(θ) = uᵀΣu sube y baja entre λ_mín y λ_máx con periodo 180°: los extremos son los autovectores.
*/

const N = 320;

/** Muestra normal bidimensional blanqueada: media 0 y covarianza muestral exactamente I. */
function whitenedCloud(): Vec2[] {
  const g = rng(2024);
  const raw: Vec2[] = Array.from({ length: N }, () => [g.normal(), g.normal()]);
  const mx = raw.reduce((s, p) => s + p[0], 0) / N;
  const my = raw.reduce((s, p) => s + p[1], 0) / N;
  let a = 0;
  let b = 0;
  let c = 0;
  for (const p of raw) {
    a += (p[0] - mx) ** 2;
    b += (p[0] - mx) * (p[1] - my);
    c += (p[1] - my) ** 2;
  }
  a /= N;
  b /= N;
  c /= N;
  const l11 = Math.sqrt(a);
  const l21 = b / l11;
  const l22 = Math.sqrt(c - l21 * l21);
  return raw.map((p) => {
    const w1 = (p[0] - mx) / l11;
    const w2 = (p[1] - my - l21 * w1) / l22;
    return [w1, w2] as Vec2;
  });
}

interface Shape {
  s1: number;
  s2: number;
  phi: number;
}
const PRESETS: Record<string, { label: string; shape: Shape }> = {
  pos: { label: 'Correlación positiva', shape: { s1: 1.9, s2: 0.7, phi: 0.6 } },
  neg: { label: 'Correlación negativa', shape: { s1: 1.8, s2: 0.8, phi: -0.75 } },
  axes: { label: 'Alineada con los ejes', shape: { s1: 1.8, s2: 0.9, phi: 0 } },
  thin: { label: 'Casi degenerada', shape: { s1: 2.2, s2: 0.22, phi: 0.35 } },
  round: { label: 'Redonda (isótropa)', shape: { s1: 1.3, s2: 1.3, phi: 0 } },
};

const DEG = 180 / Math.PI;
const dirOf = (t: number): Vec2 => [Math.cos(t), Math.sin(t)];

export default function CovarianceEllipseProjection({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const cloud = useMemo(whitenedCloud, []);
  const [preset, setPreset] = useState('pos');
  const [shape, setShape] = useState<Shape>(PRESETS.pos.shape);
  const [t, setT] = useState(0.2);
  const [showAxes, setShowAxes] = useState(true);
  const [showShadow, setShowShadow] = useState(true);

  const { s1, s2, phi } = shape;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const a11 = s1 * s1 * c * c + s2 * s2 * s * s;
  const a22 = s1 * s1 * s * s + s2 * s2 * c * c;
  const a12 = (s1 * s1 - s2 * s2) * c * s;
  const rho = Math.sqrt(a11 * a22) > 1e-9 ? a12 / Math.sqrt(a11 * a22) : 0;
  const eig = eigSym2(a11, a12, a22);
  const isotropic = Math.abs(s1 - s2) < 0.02;

  const pts = useMemo(() => cloud.map((z) => [c * s1 * z[0] - s * s2 * z[1], s * s1 * z[0] + c * s2 * z[1]] as Vec2), [cloud, c, s, s1, s2]);

  const u = dirOf(t);
  const v = quadForm(a11, a12, a22, t);
  const sd = Math.sqrt(Math.max(0, v));
  // varianza empírica de las proyecciones (debe coincidir)
  const empVar = useMemo(() => {
    let acc = 0;
    for (const p of pts) {
      const q = p[0] * u[0] + p[1] * u[1];
      acc += q * q;
    }
    return acc / N;
  }, [pts, t]); // eslint-disable-line react-hooks/exhaustive-deps

  // ¿es u casi un autovector?
  const dAxis = (() => {
    let d = (((t - eig.phi) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    if (d > Math.PI / 4) d -= Math.PI / 2;
    return d;
  })();
  const nearEig = !isotropic && Math.abs(dAxis) < 0.02;
  const nearMax = nearEig && Math.abs(v - eig.l1) < Math.abs(v - eig.l2);

  const snap = (tt: number) => {
    if (isotropic) return tt;
    let d = (((tt - eig.phi) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    if (d > Math.PI / 4) d -= Math.PI / 2;
    return Math.abs(d) < 0.05 ? tt - d : tt;
  };

  const ellipse = (k: number) => (tt: number): Vec2 => {
    const x = k * s1 * Math.cos(tt);
    const y = k * s2 * Math.sin(tt);
    return [c * x - s * y, s * x + c * y];
  };

  const perp: Vec2 = [-u[1], u[0]];
  const tdeg = (((t * DEG) % 180) + 180) % 180;
  const vmax = Math.max(eig.l1, 0.3) * 1.18;
  const e1deg = (((eig.phi * DEG) % 180) + 180) % 180;
  const e2deg = (e1deg + 90) % 180;
  const plotH = narrow ? 280 : 330;
  const LIM = 3.1;

  const load = (k: string) => {
    setPreset(k);
    setShape(PRESETS[k].shape);
    setT(0.2);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => load(preset)}
      hint={en ? "Drag the two ellipse-axis endpoints to change $\\Sigma$, and rotate $\\vb{u}$ around the circle (or click the curve $v(\\theta)$). The magenta bar is the ellipse's shadow on the line of $\\vb{u}$." : "Arrastra los dos extremos de los ejes de la elipse para cambiar $\\Sigma$, y gira $\\vb{u}$ por el círculo (o haz clic en la curva $v(\\theta)$). La barra magenta es la sombra de la elipse sobre la recta de $\\vb{u}$."}
      controls={
        <>
          <Select label={en ? "Covariance" : "Covarianza"} value={preset} options={Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: en ? ({ pos: 'Positive correlation', neg: 'Negative correlation', axes: 'Aligned with axes', thin: 'Nearly degenerate', round: 'Round (isotropic)' } as Record<string, string>)[k] : p.label }))} onChange={load} />
          <Slider label={en ? "Direction of $\\vb{u}$" : "Dirección de $\\vb{u}$"} value={tdeg} min={0} max={180} step={1} onChange={(d) => setT(d / DEG)} format={(d) => `${Math.round(d)}°`} color={ROLE.v} />
          <Toggle label={en ? "Principal axes (eigenvectors)" : "Ejes principales (autovectores)"} checked={showAxes} onChange={setShowAxes} />
          <Toggle label={en ? "Ellipse shadow on the line" : "Sombra de la elipse sobre la recta"} checked={showShadow} onChange={setShowShadow} />
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{u}\T\mat{\Sigma}\vb{u}$" value={num(v, 3)} emphasis color={ROLE.w} />
          <Readout label={en ? "Variance of projections (the cloud)" : "Varianza de las proyecciones (la nube)"} value={num(empVar, 3)} />
          <Readout label="$\sqrt{\vb{u}\T\mat{\Sigma}\vb{u}}$" value={num(sd, 3)} />
          <Readout label={en ? "Fraction of total variance" : "Fracción de la varianza total"} value={`${num((100 * v) / (a11 + a22), 1)} %`} />
          <Readout label="$\Sigma_{11},\ \Sigma_{22},\ \Sigma_{12}$" value={`${num(a11, 2)},  ${num(a22, 2)},  ${num(a12, 2)}`} />
          <Readout label="$\rho = \Sigma_{12}/\sqrt{\Sigma_{11}\Sigma_{22}}$" value={num(rho, 3)} />
          <Readout label="$\lambda_{\max},\ \lambda_{\min}$" value={`${num(eig.l1, 3)},  ${num(eig.l2, 3)}`} color={ROLE.e1} />
          {isotropic && (
            <Callout tone="info">
              <RichText text={en ? "With $\\Sigma = \\sigma^2\\mat{I}$ every direction has the same variance: $v(\\theta)$ is flat and no axis is preferred." : "Con $\\Sigma = \\sigma^2\\mat{I}$ todas las direcciones tienen la misma varianza: la curva $v(\\theta)$ es plana y no hay ejes privilegiados."} />
            </Callout>
          )}
          {nearEig && (
            <Callout tone="good">
              <RichText text={nearMax ? (en ? `$\\vb{u}$ is the eigenvector of $\\lambda_{\\max}$: the direction of maximum variance, ${num(eig.l1, 3)}.` : `$\\vb{u}$ es el autovector de $\\lambda_{\\max}$: la dirección de mayor varianza, ${num(eig.l1, 3)}.`) : (en ? `$\\vb{u}$ is the eigenvector of $\\lambda_{\\min}$: the direction of minimum variance, ${num(eig.l2, 3)}.` : `$\\vb{u}$ es el autovector de $\\lambda_{\\min}$: la dirección de menor varianza, ${num(eig.l2, 3)}.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Cloud, covariance ellipse and projection onto $\\vb{u}$" : "Nube, elipse de covarianza y proyección sobre $\\vb{u}$"} />
          </div>
          <Plot x={[-LIM, LIM]} y={[-LIM * 0.8, LIM * 0.8]} height={plotH} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={en ? "Gaussian cloud, covariance ellipse and unit vector" : "Nube gaussiana, su elipse de covarianza y un vector unitario"}>
            <PointCloud points={pts} r={2.1} color={ROLE.u} opacity={0.32} stroke="none" />
            <Parametric f={(tt) => dirOf(tt)} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} dashed opacity={0.8} />
            <Parametric f={ellipse(2)} t={[0, 2 * Math.PI]} color={ROLE.u} width={1.25} opacity={0.4} />
            <Parametric f={ellipse(1)} t={[0, 2 * Math.PI]} color={ROLE.u} width={2.25} />
            {showAxes && !isotropic && (
              <>
                <Segment from={[-s1 * c, -s1 * s]} to={[s1 * c, s1 * s]} color={ROLE.e1} width={1.75} dashed />
                <Segment from={[s2 * s, -s2 * c]} to={[-s2 * s, s2 * c]} color={ROLE.e2} width={1.75} dashed />
              </>
            )}
            <InfiniteLine point={[0, 0]} direction={u} color={ROLE.w} width={1} opacity={0.55} />
            {showShadow && (
              <>
                <Segment from={[-sd * u[0], -sd * u[1]]} to={[sd * u[0], sd * u[1]]} color={ROLE.w} width={7} opacity={0.8} />
                <Segment from={[sd * u[0] - 1.6 * perp[0], sd * u[1] - 1.6 * perp[1]]} to={[sd * u[0] + 1.6 * perp[0], sd * u[1] + 1.6 * perp[1]]} color={ROLE.w} width={1.25} dashed opacity={0.85} />
                <Segment from={[-sd * u[0] - 1.6 * perp[0], -sd * u[1] - 1.6 * perp[1]]} to={[-sd * u[0] + 1.6 * perp[0], -sd * u[1] + 1.6 * perp[1]]} color={ROLE.w} width={1.25} dashed opacity={0.85} />
              </>
            )}
            <Arrow to={u} color={ROLE.v} width={2.75} />
            <Draggable
              value={u}
              onChange={(p) => setT(snap(Math.atan2(p[1], p[0])))}
              constrain={(p) => {
                const nrm = Math.hypot(p[0], p[1]) || 1;
                return [p[0] / nrm, p[1] / nrm];
              }}
              color={ROLE.v}
              r={7}
              label="\vb{u}"
              labelOffset={u[0] >= 0 ? [10, -12] : [-26, -12]}
              name={en ? "unit vector u" : "vector unitario u"}
            />
            <Draggable
              value={[s1 * c, s1 * s]}
              onChange={(p) => setShape((sh) => ({ ...sh, phi: Math.atan2(p[1], p[0]), s1: clamp(Math.hypot(p[0], p[1]), Math.max(sh.s2, 0.3), 2.5) }))}
              color={ROLE.e1}
              r={6}
              name={en ? "major-axis endpoint" : "extremo del eje mayor"}
            />
            <Draggable
              value={[-s2 * s, s2 * c]}
              onChange={(p) => setShape((sh) => ({ ...sh, s2: clamp(-p[0] * Math.sin(sh.phi) + p[1] * Math.cos(sh.phi), 0.15, sh.s1) }))}
              constrain={(p) => {
                const k = Math.max(0.15, p[0] * -s + p[1] * c);
                return [-k * s, k * c];
              }}
              color={ROLE.e2}
              r={6}
              name={en ? "minor-axis endpoint" : "extremo del eje menor"}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$v(\\theta) = \\vb{u}_\\theta\\T\\mat{\\Sigma}\\vb{u}_\\theta$ versus angle of $\\vb{u}$" : "$v(\\theta) = \\vb{u}_\\theta\\T\\mat{\\Sigma}\\vb{u}_\\theta$ según el ángulo de $\\vb{u}$"} />
          </div>
          <Plot
            x={[0, 180]}
            y={[-0.14 * vmax, vmax]}
            equal={false}
            height={plotH}
            grid={false}
            axes={false}
            ticks={false}
            margin={{ left: 12, bottom: 6, top: 8, right: 12 }}
            ariaLabel={en ? "Projection variance versus angle" : "Varianza de la proyección según el ángulo"}
            onClick={(p) => setT(snap((clamp(p[0], 0, 180) / DEG)))}
          >
            {[0, 45, 90, 135, 180].map((d) => (
              <g key={d}>
                <Segment from={[d, 0]} to={[d, vmax]} color="var(--viz-grid)" width={1} />
                <PlotText at={[d, -0.075 * vmax]} offset={[d === 0 ? 8 : d === 180 ? -15 : 0, 0]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {`${d}°`}
                </PlotText>
              </g>
            ))}
            <Segment from={[0, 0]} to={[180, 0]} color="var(--viz-axis)" width={1.25} />
            <Segment from={[0, eig.l1]} to={[180, eig.l1]} color={ROLE.e1} width={1.5} dashed />
            <Segment from={[0, eig.l2]} to={[180, eig.l2]} color={ROLE.e2} width={1.5} dashed />
            <PlotText at={[178, eig.l1]} anchor="end" offset={[0, -10]} style={{ fill: ROLE.e1, fontSize: 11 }}>
              {(en ? "λ max" : 'λ máx')}
            </PlotText>
            <PlotText at={[178, eig.l2]} anchor="end" offset={[0, -10]} style={{ fill: ROLE.e2, fontSize: 11 }}>
              {(en ? "λ min" : 'λ mín')}
            </PlotText>
            {!isotropic && (
              <>
                <PointMark at={[e1deg, eig.l1]} color={ROLE.e1} r={4.5} hollow />
                <PointMark at={[e2deg, eig.l2]} color={ROLE.e2} r={4.5} hollow />
              </>
            )}
            <Curve points={Array.from({ length: 181 }, (_, d) => [d, quadForm(a11, a12, a22, d / DEG)] as Vec2)} color={ROLE.w} width={2.75} />
            <Segment from={[tdeg, 0]} to={[tdeg, v]} color={ROLE.v} width={1.25} dashed />
            <PointMark at={[tdeg, v]} color={ROLE.v} r={6.5} />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'unit vector $\\vb{u}$' : 'vector unitario $\\vb{u}$', color: ROLE.v, kind: 'arrow' },
                { label: (en ? "cloud and level-1 and level-2 ellipses" : 'nube y elipses de nivel 1 y 2'), color: ROLE.u, kind: 'line' },
                { label: (en ? "major axis: eigenvector of $\\lambda_{\\max}$" : 'eje mayor: autovector de $\\lambda_{\\max}$'), color: ROLE.e1, kind: 'dash' },
                { label: (en ? "minor axis: eigenvector of $\\lambda_{\\min}$" : 'eje menor: autovector de $\\lambda_{\\min}$'), color: ROLE.e2, kind: 'dash' },
                { label: (en ? "variance along $\\vb{u}$" : 'varianza en la dirección $\\vb{u}$'), color: ROLE.w, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
