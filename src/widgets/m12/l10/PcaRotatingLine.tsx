import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Toggle, Readout, Legend, Callout, RichText, Plot, Draggable, InfiniteLine, PointMark, Segment } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf } from './chart';
import { cloud2, covOfCentered, eigSym, fx, minus, num, panelTitle, r2, useNarrow, useWidth } from './lib';

/*
  Interactivo 1 de m12-l10: girar la recta.
  Datos: 60 puntos de una gaussiana 2D (rng(7), desviaciones 2.0 y 0.7, ejes girados 28°), centrados exactamente en el origen.
  Para la dirección u(θ) = (cos θ, sin θ):
    varianza proyectada  v(θ) = (1/n) Σ (x_i·u)²            (calculada con los datos)
    error de reconstrucción e(θ) = (1/n) Σ ‖x_i − (x_i·u)u‖²  (calculado con los datos, no restando)
  Se muestra que v + e = tr C (Pitágoras) y que el máximo de v y el mínimo de e están en el mismo ángulo.
*/

const N = 60;
const DATA = cloud2(7, N, 2.0, 0.7, 28);
const C = covOfCentered(DATA);
const EIG = eigSym(C);
const TRC = C[0][0] + C[1][1];
const THETA1 = (((Math.atan2(EIG.vectors[0][1], EIG.vectors[0][0]) * 180) / Math.PI) + 180) % 180;
const R = 4.6;

const va = (th: number) => {
  const c = Math.cos(th);
  const s = Math.sin(th);
  return C[0][0] * c * c + 2 * C[0][1] * c * s + C[1][1] * s * s;
};

function direct(th: number) {
  const u = [Math.cos(th), Math.sin(th)];
  let v = 0;
  let e = 0;
  for (const p of DATA) {
    const t = p[0] * u[0] + p[1] * u[1];
    v += (t * t) / N;
    const r0 = p[0] - t * u[0];
    const r1 = p[1] - t * u[1];
    e += (r0 * r0 + r1 * r1) / N;
  }
  return { v, e };
}

const CURVE_V = Array.from({ length: 181 }, (_, i) => [i, va((i * Math.PI) / 180)] as [number, number]);
const CURVE_E = CURVE_V.map(([d, v]) => [d, TRC - v] as [number, number]);

export default function PcaRotatingLine({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [deg, setDeg] = useState(65);
  const [showRes, setShowRes] = useState(true);
  const [showProj, setShowProj] = useState(true);
  const narrow = useNarrow();
  const th = (deg * Math.PI) / 180;
  const u: [number, number] = [Math.cos(th), Math.sin(th)];
  const { v, e } = useMemo(() => direct(th), [th]);

  const proj = useMemo(
    () =>
      DATA.map((p) => {
        const t = p[0] * u[0] + p[1] * u[1];
        return { p: p as [number, number], q: [t * u[0], t * u[1]] as [number, number] };
      }),
    [u[0], u[1]], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const c1 = useChart([0, 180], [0, r2(TRC * 1.08)], 190, { l: 40, r: 10, t: 10, b: 30 });
  const [barRef, barW] = useWidth<HTMLDivElement>(300, 200);
  const BW = Math.max(200, barW) - 8;
  const vw = r2((v / TRC) * BW);
  const atMax = Math.abs(v - EIG.values[0]) < 0.02 * EIG.values[0];
  const atMin = Math.abs(v - EIG.values[1]) < 0.02 * EIG.values[1] + 0.005;

  return (
    <Widget
      onReset={() => {
        setDeg(65);
        setShowRes(true);
        setShowProj(true);
      }}
      hint={en ? "Drag the orange handle or use the slider: the line rotates about the centroid. Find the angle where the orange bar is longest." : "Arrastra el asa naranja o usa el deslizador: la recta gira alrededor del centroide. Busca el ángulo donde la barra naranja es más larga."}
      controls={
        <>
          <Slider label={en ? "Line angle $\\theta$ (degrees)" : "Ángulo de la recta $\\theta$ (grados)"} value={deg} min={0} max={180} step={0.5} onChange={setDeg} format={(x) => `${num(x, 1)}°`} color="var(--viz-2)" />
          <Button onClick={() => setDeg(Math.round(THETA1 * 2) / 2)} variant="primary">
            {en ? "Go to first component" : "Ir a la primera componente"}
          </Button>
          <Button onClick={() => setDeg(Math.round(((THETA1 + 90) % 180) * 2) / 2)}>{en ? "Go to perpendicular direction" : "Ir a la dirección perpendicular"}</Button>
          <Toggle label={en ? "Show residuals" : "Mostrar residuos"} checked={showRes} onChange={setShowRes} />
          <Toggle label={en ? "Show projections" : "Mostrar proyecciones"} checked={showProj} onChange={setShowProj} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Projected variance $v(\\theta)$" : "Varianza proyectada $v(\\theta)$"} value={fx(v, 3)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Reconstruction error $e(\\theta)$" : "Error de reconstrucción $e(\\theta)$"} value={fx(e, 3)} color="var(--viz-5)" />
          <Readout label={en ? "Sum $v + e$" : "Suma $v + e$"} value={fx(v + e, 3)} />
          <Readout label={en ? "Total variance $\\operatorname{tr}\\mathbf{C}$" : "Varianza total $\\operatorname{tr}\\mathbf{C}$"} value={fx(TRC, 3)} />
          <Readout label={en ? "Eigenvalues $\\lambda_1,\\ \\lambda_2$ de $\\mathbf{C}$" : "Autovalores $\\lambda_1,\\ \\lambda_2$ de $\\mathbf{C}$"} value={`${fx(EIG.values[0], 3)}, ${fx(EIG.values[1], 3)}`} />
          <Callout tone={atMax || atMin ? 'good' : 'info'}>
            <RichText
              text={
                atMax
                  ? (en ? 'You are at the maximum of $v$: the first component, where $e$ is minimal.' : 'Estás en el máximo de $v$: es la primera componente, y justo ahí $e$ es mínimo.')
                  : atMin
                    ? (en ? 'You are at the minimum of $v$: the second component. This is the worst possible summary and residual error is maximal.' : 'Estás en el mínimo de $v$: la segunda componente. Es el peor resumen posible y el residuo es máximo.')
                    : (en ? `The line retains ${num((v / TRC) * 100, 0)} % of total variance. Each unit increase in $v$ decreases $e$ by exactly one unit.` : `La recta retiene el ${num((v / TRC) * 100, 0)} % de la varianza total. Cada unidad que sube $v$ baja $e$ exactamente otra unidad.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-6.5, 6.5]} y={[-5, 5]} grid axes ticks={false} margin={{ top: 4, bottom: 4, left: 4, right: 4 }} ariaLabel={en ? "Point cloud with a rotating line and projections onto it" : "Nube de puntos con una recta que gira y las proyecciones de los puntos sobre ella"}>
            <InfiniteLine point={[0, 0]} direction={u} color="var(--viz-2)" width={2.4} />
            {showRes &&
              proj.map((o, i) => <Segment key={`r${i}`} from={o.p} to={o.q} color="var(--viz-5)" width={1.3} opacity={0.85} />)}
            {proj.map((o, i) => (
              <PointMark key={`p${i}`} at={o.p} color="var(--viz-1)" r={3.4} />
            ))}
            {showProj && proj.map((o, i) => <PointMark key={`q${i}`} at={o.q} color="var(--viz-2)" r={2.4} />)}
            <PointMark at={[0, 0]} color="var(--ink)" r={3.2} hollow />
            <Draggable
              value={[R * u[0], R * u[1]]}
              onChange={(pt) => {
                let d = (Math.atan2(pt[1], pt[0]) * 180) / Math.PI;
                d = ((d % 180) + 180) % 180;
                setDeg(Math.round(d * 2) / 2);
              }}
              color="var(--viz-2)"
              r={7}
              name={en ? "Line direction" : "Dirección de la recta"}
            />
          </Plot>
          <Legend
            items={[
              { label: (en ? 'data' : 'datos'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? 'projection onto the line' : 'proyección sobre la recta'), color: 'var(--viz-2)', kind: 'dot' },
              { label: (en ? 'residual' : 'residuo'), color: 'var(--viz-5)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Breakdown of total variance $\\operatorname{tr}\\mathbf{C}$" : "Reparto de la varianza total $\\operatorname{tr}\\mathbf{C}$"} />
          </div>
          <div ref={barRef} style={{ minWidth: 0 }}>
            <svg width={BW + 8} height={36} role="img" aria-label={en ? "Stacked bar: projected variance and reconstruction error" : "Barra apilada: varianza proyectada y error de reconstrucción"}>
              <rect x={4} y={6} width={Math.max(0, vw)} height={24} fill="var(--viz-2)" />
              <rect x={4 + Math.max(0, vw)} y={6} width={Math.max(0, r2(BW - vw))} height={24} fill="var(--viz-5)" />
              <rect x={4} y={6} width={BW} height={24} fill="none" stroke="var(--viz-axis)" strokeWidth={1.25} />
            </svg>
          </div>
          <Legend
            items={[
              { label: `${en ? "projected variance" : "varianza proyectada"} ${minus(v.toFixed(2))}`, color: 'var(--viz-2)' },
              { label: `${en ? "reconstruction error" : "error de reconstrucción"} ${minus(e.toFixed(2))}`, color: 'var(--viz-5)' },
            ]}
          />
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? "$v(\\theta)$ and $e(\\theta)$ as the line rotates" : "$v(\\theta)$ y $e(\\theta)$ al girar la recta"} />
          </div>
          <ChartFrame c={c1} xLabel={en ? "θ (degrees)" : "θ (grados)"} xTicks={[0, 45, 90, 135, 180]} ariaLabel={en ? "Projected variance and reconstruction error versus angle" : "Varianza proyectada y error de reconstrucción frente al ángulo"}>
            <line x1={c1.sx(THETA1)} x2={c1.sx(THETA1)} y1={c1.sy(0)} y2={c1.sy(TRC * 1.08)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="2 4" />
            <path d={pathOf(CURVE_E, c1.sx, c1.sy)} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
            <path d={pathOf(CURVE_V, c1.sx, c1.sy)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
            <line x1={c1.sx(deg)} x2={c1.sx(deg)} y1={c1.sy(0)} y2={c1.sy(TRC * 1.08)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 4" />
            <circle cx={c1.sx(deg)} cy={c1.sy(v)} r={5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <circle cx={c1.sx(deg)} cy={c1.sy(e)} r={5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <Legend
            items={[
              { label: '$v(\\theta)$', color: 'var(--viz-2)' },
              { label: '$e(\\theta)$', color: 'var(--viz-5)' },
              { label: (en ? 'first component angle' : 'ángulo de la primera componente'), color: 'var(--ink-2)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
