import { useMemo, useRef, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Readout, Callout, RichText, Legend, useNarrow, num } from '@/widgets/kit';
import { DRAG_X, DRAG_Y, smoLinear, alphaKind, dot, norm, angleDeg, type Pt } from './lib';
import { Corridor, Ring, PlotText, classColor } from './ui';

/*
  Interactivo 1 de m11-l12: el pasillo más ancho.
  Pregunta: ¿qué puntos deciden la frontera de margen máximo?
  El lector arrastra diez puntos de dos clases. En cada posición se resuelve el SVM de margen duro (el dual por SMO
  con C = 10⁴: si los datos son separables con margen mayor que 0.01, la solución coincide con la del margen duro,
  porque ningún α llega a la cota) y se dibujan la frontera, el pasillo y los vectores soporte con su α.
  Mover un punto que no es soporte no cambia nada mientras no entre en el pasillo; al entrar, se convierte en soporte
  y la frontera gira. Lecturas: w, b, margen 1/‖w‖, Σα frente a ‖w‖² y el cambio de la frontera en el último arrastre.
  Los puntos iniciales son los de la celda «Margen duro como programa cuadrático».
*/

const C_HARD = 1e4;
const XR: [number, number] = [-3.4, 4.4];
const YR: [number, number] = [-3.2, 3.8];

function solve(pts: Pt[]) {
  const r = smoLinear(pts, DRAG_Y, C_HARD, { tol: 1e-9, maxIter: 200000 });
  let minM = Infinity;
  pts.forEach((p, k) => (minM = Math.min(minM, DRAG_Y[k] * (dot(r.w, p) + r.b))));
  return { ...r, separable: minM > 1 - 1e-6 && r.alpha.every((a) => a < C_HARD * (1 - 1e-9)) };
}

export default function MaxMarginDrag({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [pts, setPts] = useState<Pt[]>(DRAG_X);
  const [last, setLast] = useState<{ k: number; wasSv: boolean; dAng: number; dOff: number } | null>(null);
  const start = useRef<{ k: number; w: Pt; b: number; wasSv: boolean } | null>(null);
  const fit = useMemo(() => solve(pts), [pts]);
  const { w, b, alpha } = fit;
  const nw = norm(w);
  const svIdx = alpha.map((a, k) => (alphaKind(a, C_HARD) > 0 ? k : -1)).filter((k) => k >= 0);
  const sumA = alpha.reduce((s, a) => s + a, 0);
  const sumXi = pts.reduce((s, p, k) => s + Math.max(0, 1 - DRAG_Y[k] * (dot(w, p) + b)), 0);

  // segmento que mide la anchura: a lo largo de w, centrado en la proyección del centro de los soportes
  const center: Pt = svIdx.length ? [svIdx.reduce((s, k) => s + pts[k][0], 0) / svIdx.length, svIdx.reduce((s, k) => s + pts[k][1], 0) / svIdx.length] : [0, 0];
  const fc = dot(w, center) + b;
  const u: Pt = [w[0] / (nw * nw), w[1] / (nw * nw)];
  // se desplaza 1.6 unidades a lo largo de la frontera, hacia abajo, para no tapar los soportes
  let tdir: Pt = [-w[1] / nw, w[0] / nw];
  if (tdir[1] > 0) tdir = [-tdir[0], -tdir[1]];
  const onF: Pt = [center[0] - fc * u[0] + 1.6 * tdir[0], center[1] - fc * u[1] + 1.6 * tdir[1]];
  const pPlus: Pt = [onF[0] + u[0], onF[1] + u[1]];
  const pMinus: Pt = [onF[0] - u[0], onF[1] - u[1]];

  const status = (() => {
    if (!fit.separable) return { tone: 'warn' as const, text: (en ? "No line separates the two classes now: a hard margin does not exist. The plot shows the soft margin with $C = 10^4$; red rings mark margin violations. The next section addresses this." : "Ya no hay una recta que separe las dos clases: el margen duro no existe. Lo dibujado es el margen blando con $C = 10^4$, y los anillos rojos son los puntos que violan el margen. La siguiente sección arregla esto.") };
    if (!last) return { tone: 'info' as const, text: (en ? `The ${svIdx.length} ringed points are support vectors: only they determine the boundary. Try moving another point.` : `Los ${svIdx.length} puntos con anillo son los vectores soporte: solo ellos fijan la frontera. Prueba a mover uno que no lo sea.`) };
    const moved = last.dAng > 0.01 || last.dOff > 1e-4;
    if (!moved) return { tone: 'good' as const, text: last.wasSv ? (en ? "You moved a support vector along its own boundary without changing the margin." : "Has movido un soporte por su propio borde sin cambiar el pasillo.") : (en ? 'That point is not a support vector: its $\\alpha$ is 0 and the boundary did not move.' : 'Ese punto no es soporte: su $\\alpha$ es 0 y la frontera no se ha movido nada.') };
    return { tone: 'info' as const, text: (en ? `The boundary rotated ${num(last.dAng, 1)}° and moved ${num(last.dOff, 2)}: ${last.wasSv ? "it was a support vector" : "the point entered the margin and became a support vector"}.` : `La frontera ha girado ${num(last.dAng, 1)}° y se ha desplazado ${num(last.dOff, 2)}: ${last.wasSv ? 'era un vector soporte' : 'el punto entró en el pasillo y se convirtió en soporte'}.`) };
  })();

  return (
    <Widget
      onReset={() => {
        setPts(DRAG_X);
        setLast(null);
      }}
      hint={en ? "Drag the points. Rings mark support vectors; move a non-support point, then bring it toward the margin." : "Arrastra los puntos. Los anillos son los vectores soporte; mueve uno que no lo sea y después acércalo al pasillo."}
      readouts={
        <>
          <Readout label="$\vb{w}$, $b$" value={`(${num(w[0], 3)}, ${num(w[1], 3)}),  ${num(b, 3)}`} />
          <Readout label={en ? "Margin $1/\\norm{\\vb{w}}$" : "Margen $1/\\norm{\\vb{w}}$"} value={num(1 / nw, 3)} emphasis />
          <Readout label={en ? "Margin width $2/\\norm{\\vb{w}}$" : "Anchura del pasillo $2/\\norm{\\vb{w}}$"} value={num(2 / nw, 3)} />
          <Readout label={en ? "Support vectors" : "Vectores soporte"} value={`${svIdx.length} ${en ? 'of' : 'de'} ${pts.length}`} />
          {fit.separable ? (
            <Readout label={en ? "$\\sum_i \\alpha_i$ and $\\norm{\\vb{w}}^2$" : "$\\sum_i \\alpha_i$ y $\\norm{\\vb{w}}^2$"} value={`${num(sumA, 3)} ${en ? 'and' : 'y'} ${num(nw * nw, 3)}`} />
          ) : (
            <Readout label={en ? "$\\sum_i \\alpha_i - C\\sum_i \\xi_i$ and $\\norm{\\vb{w}}^2$" : "$\\sum_i \\alpha_i - C\\sum_i \\xi_i$ y $\\norm{\\vb{w}}^2$"} value={`${num(sumA - C_HARD * sumXi, 3)} ${en ? 'and' : 'y'} ${num(nw * nw, 3)}`} />
          )}
          {last && <Readout label={en ? "Last drag: boundary rotation" : "Último arrastre: giro de la frontera"} value={`${num(last.dAng, 2)}°`} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={XR} y={YR} height={narrow ? 340 : 440} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Points from two classes, maximum-margin boundary, margin and support vectors" : "Puntos de dos clases, frontera de margen máximo, pasillo y vectores soporte"}>
        <Corridor w={w} b={b} xr={XR} yr={YR} />
        {fit.separable && svIdx.length > 0 && (
          <>
            <Segment from={pMinus} to={pPlus} color="var(--ink-2)" width={1.5} />
            <PlotText at={[(onF[0] + pPlus[0]) / 2, (onF[1] + pPlus[1]) / 2]} offset={[14, 0]} anchor="start">
              {`2/‖w‖ = ${num(2 / nw, 2)}`}
            </PlotText>
          </>
        )}
        {pts.map((p, k) => {
          const kind = alphaKind(alpha[k], C_HARD);
          const viol = !fit.separable && DRAG_Y[k] * (dot(w, p) + b) < 1 - 1e-6;
          return kind > 0 ? <Ring key={`r${k}`} at={p} color={viol ? 'var(--viz-8)' : 'var(--ink)'} /> : null;
        })}
        {pts.map((p, k) =>
          fit.separable && alphaKind(alpha[k], C_HARD) > 0 ? (
            <PlotText key={`t${k}`} at={p} offset={[0, -21]}>
              {`α = ${num(alpha[k], 2)}`}
            </PlotText>
          ) : null,
        )}
        {pts.map((p, k) => (
          <Draggable
            key={k}
            value={p}
            r={6.5}
            color={classColor(DRAG_Y[k])}
            name={`${en ? 'point' : 'punto'} ${k + 1} ${en ? 'of class' : 'de la clase'} ${DRAG_Y[k] > 0 ? '+1' : '−1'}`}
            constrain={(q) => [Math.min(XR[1] - 0.2, Math.max(XR[0] + 0.2, q[0])), Math.min(YR[1] - 0.2, Math.max(YR[0] + 0.2, q[1]))]}
            onDragStart={() => {
              start.current = { k, w, b, wasSv: alphaKind(alpha[k], C_HARD) > 0 };
            }}
            onDragEnd={() => {
              start.current = null;
            }}
            onChange={(q) => {
              const next = pts.slice();
              next[k] = [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100];
              setPts(next);
              // con el teclado no hay onDragStart: el arrastre empieza al tocar un punto distinto del anterior
              if (!start.current || start.current.k !== k) start.current = { k, w, b, wasSv: alphaKind(alpha[k], C_HARD) > 0 };
              const s0 = start.current;
              const nf = solve(next);
              let d = Math.abs(angleDeg(nf.w) - angleDeg(s0.w));
              if (d > 180) d = 360 - d;
              setLast({ k, wasSv: s0.wasSv, dAng: d, dOff: Math.abs(nf.b / norm(nf.w) - s0.b / norm(s0.w)) });
            }}
          />
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? "class $+1$" : "clase $+1$", color: 'var(--viz-2)', kind: 'dot' },
            { label: en ? "class $-1$" : "clase $-1$", color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'boundary $\\vb{w}\\T\\vb{x} + b = 0$' : 'frontera $\\vb{w}\\T\\vb{x} + b = 0$', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'edges $\\vb{w}\\T\\vb{x} + b = \\pm 1$' : 'bordes $\\vb{w}\\T\\vb{x} + b = \\pm 1$', color: 'var(--viz-5)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
