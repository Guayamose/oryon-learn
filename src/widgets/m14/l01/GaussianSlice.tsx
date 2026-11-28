import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Segment,
  PointMark,
  Draggable,
  FunctionGraph,
  Region,
  Label,
  Slider,
  Select,
  Readout,
  Legend,
  Callout,
  RichText,
  clamp,
  num,
  useNarrow,
  ROLE,
} from '@/widgets/kit';
import type { Vec2 } from '@/widgets/kit';
import { fromAxes, ellipsePoints, npdf } from './lib';
import { EllipseHandles, type EllParams } from './parts';

/*
  Interactivo 1 de m14-l01: cortar una gaussiana 2D.
  Pregunta: ¿cómo cambia p(x1 | x2 = a) cuando mueves el dato a, y qué parte de la forma de la elipse decide su anchura?
  El lector deforma la elipse de covarianza (asas de los ejes) y mueve la recta x2 = a. La condicional (magenta) es el corte
  normalizado; la marginal (azul) es la proyección. Datos: ninguno aleatorio, todo sale de las fórmulas del complemento de Schur.
*/

const MU: Vec2 = [0.5, 0.3];
const XR = 3.6; // x del asa de la recta de observación
const INIT: EllParams = { theta: 0.6, r1: 1.5, r2: 0.6 };
const PRESETS: Record<string, { label: string; e: EllParams }> = {
  corr: { label: 'Correlación positiva fuerte', e: INIT },
  anti: { label: 'Correlación negativa fuerte', e: { theta: -0.75, r1: 1.7, r2: 0.5 } },
  horiz: { label: 'Sin correlación (eje horizontal)', e: { theta: 0, r1: 1.7, r2: 0.7 } },
  round: { label: 'Circular', e: { theta: 0, r1: 1.2, r2: 1.2 } },
  thin: { label: 'Casi degenerada', e: { theta: 0.9, r1: 2.1, r2: 0.2 } },
};

export default function GaussianSlice({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [e, setE] = useState<EllParams>(INIT);
  const [a, setA] = useState(1.0);
  const [preset, setPreset] = useState('corr');
  const narrow = useNarrow();

  const S = fromAxes(e.theta, e.r1 ** 2, e.r2 ** 2);
  const [s11, s12, s22] = S;
  const beta = s12 / s22;
  const mc = MU[0] + beta * (a - MU[1]);
  const vc = s11 - (s12 * s12) / s22;
  const sdc = Math.sqrt(vc);
  const rho = s12 / Math.sqrt(s11 * s22);
  const x1line = (x2: number) => MU[0] + beta * (x2 - MU[1]);

  const Y: [number, number] = [-2.8, 2.8];
  const band: Vec2[] = [
    [x1line(Y[0]) - 2 * sdc, Y[0]],
    [x1line(Y[1]) - 2 * sdc, Y[1]],
    [x1line(Y[1]) + 2 * sdc, Y[1]],
    [x1line(Y[0]) + 2 * sdc, Y[0]],
  ];
  const pm = (x: number) => npdf(x, MU[0], s11);
  const pc = (x: number) => npdf(x, mc, vc);
  const ymax = Math.max(pm(MU[0]), pc(mc)) * 1.12;

  return (
    <Widget locale={localeOverride}
      onReset={() => {
        setE(INIT);
        setA(1.0);
        setPreset('corr');
      }}
      hint={en ? "Drag the blue ellipse-axis points to change covariance, and the gray point on the right (or slider) to move the line $x_2 = a$." : "Arrastra los puntos azules de los ejes de la elipse para cambiar la covarianza, y el punto gris de la derecha (o el deslizador) para mover la recta $x_2 = a$."}
      controls={
        <>
          <Select
            label={en ? "Ellipse shape" : "Forma de la elipse"}
            value={preset}
            options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? ({corr: 'Strong positive correlation', anti: 'Strong negative correlation', horiz: 'No correlation (horizontal axis)', round: 'Circular', thin: 'Nearly degenerate'} as Record<string, string>)[k] : v.label })), { value: 'custom', label: (en ? "Custom (dragged)" : "Personalizada (arrastrada)") }]}
            onChange={(k) => {
              setPreset(k);
              if (PRESETS[k]) setE(PRESETS[k].e);
            }}
          />
          <Slider label={en ? "Observed value $a$ (value of $x_2$)" : "Dato observado $a$ (valor de $x_2$)"} value={a} min={-2.5} max={2.5} step={0.01} onChange={setA} color="var(--ink-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Conditional mean $\\mu_{1\\mid 2}$" : "Media condicional $\\mu_{1\\mid 2}$"} value={num(mc, 2)} color={ROLE.w} emphasis />
          <Readout label={en ? "Conditional variance $\\Sigma_{1\\mid 2}$" : "Varianza condicional $\\Sigma_{1\\mid 2}$"} value={num(vc, 3)} color={ROLE.w} emphasis />
          <Readout label={en ? "Marginal variance $\\Sigma_{11}$" : "Varianza marginal $\\Sigma_{11}$"} value={num(s11, 3)} color={ROLE.u} />
          <Readout label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={num(rho, 2)} />
          <Readout label={en ? "Slope $\\Sigma_{12}/\\Sigma_{22}$" : "Pendiente $\\Sigma_{12}/\\Sigma_{22}$"} value={num(beta, 2)} color="var(--viz-2)" />
          <Readout label={en ? "Standard deviation ratio $\\sqrt{\\Sigma_{1\\mid 2}/\\Sigma_{11}}$" : "Cociente de desviaciones $\\sqrt{\\Sigma_{1\\mid 2}/\\Sigma_{11}}$"} value={num(Math.sqrt(vc / s11), 3)} />
          <Readout label="$\sqrt{1-\rho^2}$" value={num(Math.sqrt(Math.max(1 - rho * rho, 0)), 3)} />
          <Callout tone="info">
            <RichText text={en ? "Move $a$: the conditional mean follows the orange line, but the slice width stays constant. It changes only when the ellipse is deformed." : "Mueve $a$: la media condicional recorre la recta naranja, pero la anchura del corte no cambia. Solo cambia si deformas la elipse."} />
          </Callout>
        </>
      }
    >
      <Plot x={[-4.2, 4.2]} y={Y} height={narrow ? 300 : 420} grid="major" xStep={1} yStep={1} xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Covariance ellipses of a 2D Gaussian, observation line and regression line" : "Elipses de covarianza de una gaussiana 2D, recta de observación y recta de regresión"}>
        <Polygon points={band} fill="var(--viz-2)" fillOpacity={0.1} />
        <Segment from={[x1line(Y[0]), Y[0]]} to={[x1line(Y[1]), Y[1]]} color="var(--viz-2)" width={1.75} dashed />
        <Polygon points={ellipsePoints(MU, S, 2)} fill={ROLE.u} fillOpacity={0.08} stroke={ROLE.u} width={1.25} />
        <Polygon points={ellipsePoints(MU, S, 1)} fill={ROLE.u} fillOpacity={0.14} stroke={ROLE.u} width={1.75} />
        <PointMark at={MU} color={ROLE.u} r={3.5} />
        <Segment from={[-4.2, a]} to={[4.2, a]} color="var(--ink-2)" width={1.5} />
        <Segment from={[mc - 2 * sdc, a]} to={[mc + 2 * sdc, a]} color={ROLE.w} width={5} opacity={0.85} />
        <PointMark at={[mc, a]} color={ROLE.w} r={5.5} />
        <EllipseHandles center={MU} p={e} onChange={(q) => { setE(q); setPreset('custom'); }} color={ROLE.u} name={en ? "Covariance ellipse" : "Elipse de covarianza"} />
        <Draggable
          value={[XR, a]}
          color="var(--ink-2)"
          r={6}
          name={en ? "Observation line x2 = a" : "Recta de observación x2 = a"}
          constrain={(p) => [XR, clamp(p[1], -2.5, 2.5)]}
          onChange={(p) => setA(Math.round(p[1] * 100) / 100)}
        />
        <Label at={[XR, a]} text="x₂ = a" offset={[-34, -16]} />
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "1- and 2-standard-deviation ellipses of $p(\\vb{x})$" : "elipses de 1 y 2 desviaciones de $p(\\vb{x})$"), color: ROLE.u, kind: 'area' },
            { label: (en ? "normalized slice $p(x_1 \\mid x_2 = a)$ and its mean" : "corte normalizado $p(x_1 \\mid x_2 = a)$ y su media"), color: ROLE.w, kind: 'line' },
            { label: (en ? "line $\\mu_{1\\mid 2}(x_2)$ with band $\\pm 2\\sqrt{\\Sigma_{1\\mid 2}}$" : "recta $\\mu_{1\\mid 2}(x_2)$ con banda $\\pm 2\\sqrt{\\Sigma_{1\\mid 2}}$"), color: 'var(--viz-2)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? "Densities of $x_1$: marginal (projection) and conditional (slice)" : "Densidades de $x_1$: la marginal (proyección) y la condicional (corte)"} />
      </div>
      <Plot x={[-4.2, 4.2]} y={[0, ymax]} equal={false} height={narrow ? 150 : 170} grid={false} ticks={false} margin={{ left: 10, right: 10, top: 8, bottom: 8 }} ariaLabel={en ? "Marginal and conditional densities of x1" : "Densidad marginal y condicional de x1"}>
        <Region f={pm} a={-4.2} b={4.2} color={ROLE.u} opacity={0.14} />
        <FunctionGraph f={pm} color={ROLE.u} width={2} />
        <Region f={pc} a={-4.2} b={4.2} color={ROLE.w} opacity={0.2} />
        <FunctionGraph f={pc} color={ROLE.w} width={2.5} />
        <Segment from={[MU[0], 0]} to={[MU[0], pm(MU[0])]} color={ROLE.u} width={1.25} dashed />
        <Segment from={[mc, 0]} to={[mc, pc(mc)]} color={ROLE.w} width={1.25} dashed />
        <Label at={[MU[0], pm(MU[0])]} text="marginal" offset={[8, -10]} />
        <Label at={[mc, pc(mc)]} text={en ? "conditional" : "condicional"} offset={[8, -10]} />
      </Plot>
    </Widget>
  );
}
