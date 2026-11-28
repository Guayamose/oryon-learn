import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  InfiniteLine,
  Segment,
  PointMark,
  Curve,
  Polygon,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  ROLE,
  num,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, sci, pow10, roundBits, unitRoundoff, solveGEPP2, solveCramer2, sv2, useMounted, type M2 } from './lib';

/*
  Interactivo 3 de m09-l03: error hacia delante frente a error hacia atrás en un sistema 2×2.
  Modelo explícito: las dos ecuaciones son rectas con normales unitarias que forman un ángulo γ; los datos A y b se
  redondean a p bits y el sistema se resuelve con cada operación redondeada a p bits (bfloat16: p = 8, float16:
  p = 11, float32: p = 24), por eliminación con pivoteo parcial o por la regla de Cramer. La solución exacta de los
  datos redondeados se calcula en doble precisión (su error, del orden de 10⁻¹⁶ κ, es invisible a esta escala).
  Se dibujan: las rectas, la solución exacta x, la calculada x̂, la elipse {y : ‖A(y − x)‖₂ ≤ u(‖A‖₂‖x‖₂ + ‖b‖₂)}
  (aproximación de primer orden del conjunto de puntos con error hacia atrás ≤ u) y las rectas de los datos
  perturbados (A + ΔA, b + Δb) de Rigal-Gaches, que pasan exactamente por x̂. Debajo, el barrido completo en γ.
*/

type Prec = '8' | '11' | '24';
type Alg = 'gepp' | 'cramer';
const PREC_LABEL: Record<Prec, string> = { '8': 'bfloat16', '11': 'float16', '24': 'float32' };
const PHI = (100 * Math.PI) / 180; // orientación de la normal de la primera recta
const XT: Vec2 = [1, 1]; // solución de referencia antes de redondear los datos

function setup(gammaDeg: number, p: number) {
  const g = (gammaDeg * Math.PI) / 180;
  const fl = (v: number) => roundBits(v, p);
  const n1: Vec2 = [Math.cos(PHI), Math.sin(PHI)];
  const n2: Vec2 = [Math.cos(PHI + g), Math.sin(PHI + g)];
  const A: M2 = [
    [fl(n1[0]), fl(n1[1])],
    [fl(n2[0]), fl(n2[1])],
  ];
  const b: Vec2 = [fl(A[0][0] * XT[0] + A[0][1] * XT[1]), fl(A[1][0] * XT[0] + A[1][1] * XT[1])];
  // solución exacta de los datos redondeados (en doble: error ~1e-16 κ)
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const x: Vec2 = [(b[0] * A[1][1] - A[0][1] * b[1]) / det, (A[0][0] * b[1] - A[1][0] * b[0]) / det];
  return { A, b, x };
}

function analyse(gammaDeg: number, p: number, alg: Alg) {
  const { A, b, x } = setup(gammaDeg, p);
  const xh = alg === 'gepp' ? solveGEPP2(A, b, p) : solveCramer2(A, b, p);
  const [s1, s2] = sv2(A);
  const r: Vec2 = [b[0] - (A[0][0] * xh[0] + A[0][1] * xh[1]), b[1] - (A[1][0] * xh[0] + A[1][1] * xh[1])];
  const nx = Math.hypot(...x);
  const nxh = Math.hypot(...xh);
  const nb = Math.hypot(...b);
  const denom = s1 * nxh + nb;
  const eta = Math.hypot(...r) / denom;
  const fwd = Math.hypot(xh[0] - x[0], xh[1] - x[1]) / nx;
  // perturbación mínima de Rigal-Gaches en norma 2: ΔA = (‖A‖/D) r x̂ᵀ/‖x̂‖, Δb = −(‖b‖/D) r
  const al = s1 / denom / nxh;
  const dA: M2 = [
    [al * r[0] * xh[0], al * r[0] * xh[1]],
    [al * r[1] * xh[0], al * r[1] * xh[1]],
  ];
  const db: Vec2 = [(-nb / denom) * r[0], (-nb / denom) * r[1]];
  return { A, b, x, xh, r, eta, fwd, kappa: s1 / s2, s1, nx, nb, dA, db };
}

/** recta {y : a·y = c} como punto y dirección */
const lineOf = (a: Vec2, c: number): { point: Vec2; dir: Vec2 } => {
  const n2 = a[0] * a[0] + a[1] * a[1];
  return { point: [(a[0] * c) / n2, (a[1] * c) / n2], dir: [-a[1], a[0]] };
};

type Zoom = 'auto' | 'global';

export default function BackwardError2x2({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [logGamma, setLogGamma] = useState(Math.log10(4)); // γ = 4°
  const [prec, setPrec] = useState<Prec>('8');
  const [alg, setAlg] = useState<Alg>('gepp');
  const [zoom, setZoom] = useState<Zoom>('auto');
  const p = Number(prec);
  const u = unitRoundoff(p);
  const gamma = 10 ** logGamma;
  const R = analyse(gamma, p, alg);

  // barrido en γ (de 90° a 0.05°) para el gráfico inferior
  const sweep = useMemo(() => {
    const out: { lg: number; lk: number; fwd: number; eta: number }[] = [];
    for (let i = 0; i <= 160; i++) {
      const lg = Math.log10(90) - (i / 160) * (Math.log10(90) - Math.log10(0.05));
      const a = analyse(10 ** lg, p, alg);
      out.push({ lg, lk: Math.log10(a.kappa), fwd: a.fwd, eta: a.eta });
    }
    return out;
  }, [p, alg]);

  // vista: global (±2.2 alrededor de (1, 1)) o ampliada para que quepan x̂ y la elipse
  const sigma2 = sv2(R.A)[1];
  const rhoV = u * (R.s1 * R.nx + R.nb);
  const halfAuto = 0.95 * Math.max(Math.hypot(R.xh[0] - R.x[0], R.xh[1] - R.x[1]), rhoV / sigma2, 1e-12);
  const half = zoom === 'auto' ? halfAuto : 2.2;
  const c0: Vec2 = zoom === 'auto' ? R.x : XT;
  const view = { x: [c0[0] - half * 1.25, c0[0] + half * 1.25] as [number, number], y: [c0[1] - half, c0[1] + half] as [number, number] };
  const z = 2.2 / half;

  const L1 = lineOf([R.A[0][0], R.A[0][1]], R.b[0]);
  const L2 = lineOf([R.A[1][0], R.A[1][1]], R.b[1]);
  const P1 = lineOf([R.A[0][0] + R.dA[0][0], R.A[0][1] + R.dA[0][1]], R.b[0] + R.db[0]);
  const P2 = lineOf([R.A[1][0] + R.dA[1][0], R.A[1][1] + R.dA[1][1]], R.b[1] + R.db[1]);

  // elipse {x + A⁻¹ w : ‖w‖ = ρ}
  const rho = u * (R.s1 * R.nx + R.nb);
  const det = R.A[0][0] * R.A[1][1] - R.A[0][1] * R.A[1][0];
  const Ainv: M2 = [
    [R.A[1][1] / det, -R.A[0][1] / det],
    [-R.A[1][0] / det, R.A[0][0] / det],
  ];
  const ell: Vec2[] = Array.from({ length: 121 }, (_, i) => {
    const t = (2 * Math.PI * i) / 120;
    const w: Vec2 = [rho * Math.cos(t), rho * Math.sin(t)];
    return [R.x[0] + Ainv[0][0] * w[0] + Ainv[0][1] * w[1], R.x[1] + Ainv[1][0] * w[0] + Ainv[1][1] * w[1]];
  });

  // distancias de x̂ a cada recta (componentes del residuo, pues las filas son casi unitarias)
  const foot = (L: { point: Vec2; dir: Vec2 }, q: Vec2): Vec2 => {
    const d = L.dir;
    const dd = d[0] * d[0] + d[1] * d[1];
    const t = ((q[0] - L.point[0]) * d[0] + (q[1] - L.point[1]) * d[1]) / dd;
    return [L.point[0] + t * d[0], L.point[1] + t * d[1]];
  };

  const digits = Math.max(0, -Math.log10(R.fwd));
  const kU = R.kappa * u;

  // gráfico inferior: log10 de errores frente a log10 κ
  const yMin = -9;
  const yMax = 1;
  const xMin = 0;
  const xMax = Math.max(3.5, Math.ceil(sweep[sweep.length - 1].lk * 2) / 2);
  const clampY = (v: number) => Math.max(yMin, Math.min(yMax, Math.log10(Math.max(v, 1e-30))));

  if (!mounted) return <div style={{ minHeight: 760 }} aria-hidden="true" />;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLogGamma(Math.log10(4));
        setPrec('8');
        setAlg('gepp');
        setZoom('auto');
      }}
      hint={english ? 'Close the angle $\\gamma$ between the lines. See where $\\hat{\\vb{x}}$ falls relative to the ellipse and how the two curves below change.' : 'Cierra el ángulo $\\gamma$ entre las rectas. Mira dónde cae $\\hat{\\vb{x}}$ respecto a la elipse y cómo cambian las dos curvas de abajo.'}
      controls={
        <>
          <Slider label={english ? 'Angle $\\gamma$ between lines' : 'Ángulo $\\gamma$ entre las rectas'} value={logGamma} min={Math.log10(0.05)} max={Math.log10(90)} step={0.01} onChange={setLogGamma} format={(v) => `${num(10 ** v, 10 ** v < 1 ? 2 : 1)}°`} />
          <Segmented label={english ? 'Precision' : 'Precisión'} value={prec} options={(['8', '11', '24'] as Prec[]).map((q) => ({ value: q, label: PREC_LABEL[q] }))} onChange={setPrec} />
          <Segmented
            label={english ? 'Algorithm' : 'Algoritmo'}
            value={alg}
            options={[
              { value: 'gepp', label: english ? 'Elimination' : 'Eliminación' },
              { value: 'cramer', label: 'Cramer' },
            ]}
            onChange={setAlg}
          />
          <Segmented
            label={english ? 'View' : 'Vista'}
            value={zoom}
            options={[
              { value: 'auto', label: english ? 'Zoomed' : 'Ampliada' },
              { value: 'global', label: 'Global' },
            ]}
            onChange={setZoom}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\kappa_2(\mat{A})$" value={sci(R.kappa, 3)} />
          <Readout label="$u$" value={sci(u, 2)} />
          <Readout label={english ? 'Forward error' : 'Error hacia delante'} value={sci(R.fwd, 2)} color={ROLE.v} emphasis />
          <Readout label={english ? 'Backward error $\\eta$' : 'Error hacia atrás $\\eta$'} value={`${num(R.eta / u, 2)} u`} color={ROLE.u} emphasis />
          <Readout label={english ? 'Bound $\\kappa\\,u$' : 'Cota $\\kappa\\,u$'} value={sci(kU, 2)} />
          <Readout label={english ? 'Correct digits' : 'Cifras correctas'} value={num(digits, 1)} />
          {R.eta > 2 * u ? (
            <Callout tone="warn">
              <RichText text={english ? '$\\eta$ clearly exceeds $u$: no data within relative distance $u$ of yours have $\\hat{\\vb{x}}$ as an exact solution. This algorithm is not backward stable.' : '$\\eta$ supera claramente a $u$: ningún dato a distancia relativa $u$ de los tuyos tiene a $\\hat{\\vb{x}}$ como solución exacta. Este algoritmo no es estable hacia atrás.'} />
            </Callout>
          ) : R.fwd > 30 * u ? (
            <Callout tone="info">
              <RichText text={english ? 'The lines barely move ($\\eta \\le u$), but their intersection slides along them: the problem causes the forward error.' : 'Las rectas apenas se mueven ($\\eta \\le u$), pero el corte se desliza a lo largo de ellas: el error hacia delante lo pone el problema.'} />
            </Callout>
          ) : null}
        </>
      }
    >
      <Plot x={view.x} y={view.y} height={narrow ? 280 : 340} grid={zoom === 'global' ? 'major' : false} ticks={!narrow && zoom === 'global'} ariaLabel={english ? 'The two system lines, exact solution and computed solution' : 'Las dos rectas del sistema, la solución exacta y la calculada'}>
        <Polygon points={ell} fill={ROLE.u} fillOpacity={0.16} stroke={ROLE.u} width={1} />
        <InfiniteLine point={L1.point} direction={L1.dir} color={ROLE.e1} width={2} />
        <InfiniteLine point={L2.point} direction={L2.dir} color={ROLE.e2} width={2} />
        <InfiniteLine point={P1.point} direction={P1.dir} color={ROLE.e1} width={1.25} dashed opacity={0.8} />
        <InfiniteLine point={P2.point} direction={P2.dir} color={ROLE.e2} width={1.25} dashed opacity={0.8} />
        <Segment from={R.xh} to={foot(L1, R.xh)} color="var(--ink-2)" width={1.25} />
        <Segment from={R.xh} to={foot(L2, R.xh)} color="var(--ink-2)" width={1.25} />
        <PointMark at={R.x} color="var(--ink-1)" r={5} label="\vb{x}" labelOffset={R.xh[0] >= R.x[0] ? [-24, 16] : [10, 16]} />
        <PointMark at={R.xh} color={ROLE.v} r={5.5} label="\hat{\vb{x}}" labelOffset={R.xh[0] >= R.x[0] ? [10, -12] : [-26, -12]} />
        <PlotText at={[view.x[1], view.y[0]]} anchor="end" offset={[-6, -12]} style={{ fontWeight: 400, fontSize: 11 }}>
          {`${english ? 'window height' : 'alto de la ventana'}: ${sci(2 * half, 2)}${zoom === 'auto' ? `  (${english ? 'zoom' : 'ampliación'} ×${sci(z, 2)})` : ''}`}
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'equation 1 (dashed: Rigal-Gaches perturbed data)' : 'ecuación 1 (discontinua: con los datos perturbados de Rigal-Gaches)', color: ROLE.e1, kind: 'line' },
            { label: english ? 'equation 2 (same)' : 'ecuación 2 (ídem)', color: ROLE.e2, kind: 'line' },
            { label: english ? 'points with backward error $\\le u$' : 'puntos con error hacia atrás $\\le u$', color: ROLE.u, kind: 'area' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={english ? `Sweep of $\\gamma$ from 90° to 0.05° in ${PREC_LABEL[prec]}: errors versus $\\kappa_2(\\mat{A})$` : `Barrido de $\\gamma$ de 90° a 0.05° en ${PREC_LABEL[prec]}: errores frente a $\\kappa_2(\\mat{A})$`} />
      </div>
      <Plot x={[xMin - 0.45, xMax + 0.1]} y={[yMin - 0.9, yMax + 0.3]} equal={false} height={narrow ? 170 : 200} grid={false} axes={false} ticks={false} margin={{ left: 30, right: 8, top: 6, bottom: 4 }} ariaLabel={english ? 'Forward and backward errors versus condition number' : 'Errores hacia delante y hacia atrás frente al número de condición'}>
        {[-8, -6, -4, -2, 0].map((e) => (
          <g key={e}>
            <Segment from={[xMin, e]} to={[xMax, e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[xMin, e]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {pow10(e)}
            </PlotText>
          </g>
        ))}
        {Array.from({ length: Math.floor(xMax) + 1 }, (_, e) => (
          <PlotText key={`x${e}`} at={[e, yMin - 0.45]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
            {`κ = ${pow10(e)}`}
          </PlotText>
        ))}
        {/* u y κu */}
        <Segment from={[xMin, Math.log10(u)]} to={[xMax, Math.log10(u)]} color="var(--ink-3)" width={1.25} dashed />
        <Curve
          points={[
            [xMin, clampY(u)],
            [Math.min(xMax, -Math.log10(u) + yMax), clampY(10 ** Math.min(yMax, xMax + Math.log10(u)))],
          ]}
          color="var(--ink-2)"
          width={1.25}
          dashed
        />
        <Curve points={sweep.map((s) => [s.lk, clampY(s.fwd)] as Vec2)} color={ROLE.v} width={1.75} />
        <Curve points={sweep.map((s) => [s.lk, clampY(s.eta)] as Vec2)} color={ROLE.u} width={1.75} />
        <PointMark at={[Math.log10(R.kappa), clampY(R.fwd)]} color={ROLE.v} r={4.5} />
        <PointMark at={[Math.log10(R.kappa), clampY(R.eta)]} color={ROLE.u} r={4.5} />
        <PlotText at={[xMax, Math.log10(u)]} anchor="end" offset={[0, 10]} style={{ fontWeight: 400, fontSize: 10.5 }}>
          u
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: english ? 'forward error' : 'error hacia delante', color: ROLE.v, kind: 'line' },
            { label: english ? 'backward error $\\eta$' : 'error hacia atrás $\\eta$', color: ROLE.u, kind: 'line' },
            { label: english ? '$u$ and the bound $\\kappa u$' : '$u$ y la cota $\\kappa u$', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
