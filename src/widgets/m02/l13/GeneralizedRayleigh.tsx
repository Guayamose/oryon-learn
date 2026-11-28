import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Arrow,
  Draggable,
  FunctionGraph,
  PointMark,
  InfiniteLine,
  Segment,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  useTween,
  fmt,
  type Vec2,
  type Mat2,
} from '@/widgets/kit';
import { eigSym2, chol2, apply2, tnc, useMounted } from './lib';

/*
  El problema de autovalores generalizado A v = λ B v con B definida positiva.
  Pregunta: ¿qué direcciones hacen extremo el cociente xᵀAx / xᵀBx y por qué sus autovectores no son
  perpendiculares, pero sí "B-ortogonales"?
  El punto x se mueve sobre la elipse xᵀBx = 1 (la esfera unidad de la métrica de B); su altura en la
  gráfica es el cociente de Rayleigh generalizado. En los autovectores generalizados, las curvas de nivel
  de A y de B son tangentes a rectas paralelas. Al cambiar a coordenadas y = Lᵀx (B = L Lᵀ), la elipse
  de B se vuelve el círculo unidad y el problema pasa a ser el de una simétrica ordinaria.
*/

type Abc = [number, number, number];
const A0: Abc = [1.6, 0.7, 0.9];
const B0: Abc = [1, -0.45, 0.7];
const TOL = 1e-9;

const quad = (m: Abc, x: Vec2) => m[0] * x[0] * x[0] + 2 * m[1] * x[0] * x[1] + m[2] * x[1] * x[1];

/** Interactivo de m02-l13: cociente de Rayleigh generalizado y reducción por Cholesky. */
export default function GeneralizedRayleigh({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  // solo en el cliente: las funciones trigonométricas pueden diferir en el último bit entre servidor y navegador
  const mounted = useMounted();
  return mounted ? <Rayleigh locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Rayleigh({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [A, setA] = useState<Abc>(A0);
  const [B, setB] = useState<Abc>(B0);
  const [edit, setEdit] = useState<'A' | 'B'>('A');
  const [theta, setTheta] = useState(0.35); // dirección del punto x, en radianes
  const [white, setWhite] = useState(false);
  const tw = useTween(white ? 1 : 0, 700);

  const L = chol2(...B);
  const bOk = !!L;
  const cur = edit === 'A' ? A : B;
  const setCur = (i: number, v: number) => (edit === 'A' ? setA : setB)((m) => m.map((x, j) => (j === i ? v : x)) as Abc);

  // reducción: C = L⁻¹ A L⁻ᵀ, autovectores y de C, v = L⁻ᵀ y
  const red = useMemo(() => {
    if (!L) return null;
    const [[l11], [l21, l22]] = L;
    const Li: Mat2 = [
      [1 / l11, 0],
      [-l21 / (l11 * l22), 1 / l22],
    ];
    const LiA: Mat2 = [
      [Li[0][0] * A[0] + Li[0][1] * A[1], Li[0][0] * A[1] + Li[0][1] * A[2]],
      [Li[1][0] * A[0] + Li[1][1] * A[1], Li[1][0] * A[1] + Li[1][1] * A[2]],
    ];
    // C = LiA Liᵀ
    const c11 = LiA[0][0] * Li[0][0] + LiA[0][1] * Li[0][1];
    const c12 = LiA[0][0] * Li[1][0] + LiA[0][1] * Li[1][1];
    const c22 = LiA[1][0] * Li[1][0] + LiA[1][1] * Li[1][1];
    const e = eigSym2(c11, c12, c22);
    const LiT: Mat2 = [
      [Li[0][0], Li[1][0]],
      [Li[0][1], Li[1][1]],
    ];
    const v1 = apply2(LiT, e.v1);
    const v2 = apply2(LiT, e.v2);
    return { e, v1, v2, C: [c11, c12, c22] as Abc, LT: [[L[0][0], L[1][0]], [0, L[1][1]]] as Mat2 };
  }, [A[0], A[1], A[2], B[0], B[1], B[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  // punto sobre la elipse de B en la dirección theta
  const u: Vec2 = [Math.cos(theta), Math.sin(theta)];
  const x: Vec2 = bOk ? [u[0] / Math.sqrt(quad(B, u)), u[1] / Math.sqrt(quad(B, u))] : u;
  const Rq = bOk ? quad(A, u) / quad(B, u) : NaN;

  // vista: x -> (1 - t) x + t Lᵀ x
  const view = (p: Vec2): Vec2 => {
    if (!red || tw <= 0) return p;
    const q = apply2(red.LT, p);
    return [p[0] + (q[0] - p[0]) * tw, p[1] + (q[1] - p[1]) * tw];
  };
  const level = (m: Abc): Vec2[] => {
    // curva {x : xᵀ m x = 1} en polares (corta donde la forma es <= 0)
    const out: Vec2[] = [];
    for (let i = 0; i <= 240; i++) {
      const t = (2 * Math.PI * i) / 240;
      const d: Vec2 = [Math.cos(t), Math.sin(t)];
      const q = quad(m, d);
      out.push(q > 1e-6 ? view([d[0] / Math.sqrt(q), d[1] / Math.sqrt(q)]) : [NaN, NaN]);
    }
    return out;
  };

  const ang = (p: Vec2, q: Vec2) => (Math.acos(Math.max(-1, Math.min(1, (p[0] * q[0] + p[1] * q[1]) / (Math.hypot(...p) * Math.hypot(...q))))) * 180) / Math.PI;
  const bInner = (p: Vec2, q: Vec2) => B[0] * p[0] * q[0] + B[1] * (p[0] * q[1] + p[1] * q[0]) + B[2] * p[1] * q[1];

  // gráfica de R(θ) en grados
  const Rf = (deg: number) => {
    const t = (deg * Math.PI) / 180;
    const d: Vec2 = [Math.cos(t), Math.sin(t)];
    return quad(A, d) / quad(B, d);
  };
  const lam1 = red?.e.l1 ?? 1;
  const lam2 = red?.e.l2 ?? 0;
  const pad = Math.max(0.15, 0.12 * (lam1 - lam2));
  const deg = (((theta * 180) / Math.PI) % 180 + 180) % 180;
  const vDeg = (v: Vec2) => (((Math.atan2(v[1], v[0]) * 180) / Math.PI) % 180 + 180) % 180;

  const ext = 2.1;
  const colA = 'var(--viz-1)';
  const colB = 'var(--viz-2)';
  const colV = 'var(--viz-5)';
  const vB = (v: Vec2): Vec2 => {
    const s = Math.sqrt(quad(B, v));
    return [v[0] / s, v[1] / s];
  };

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the point $\\vb{x}$ around the ellipse of $\\mat{B}$ and find the maximum and minimum quotient. Then enable the coordinates $\\vb{y} = \\mat{L}\\T\\vb{x}$." : "Arrastra el punto $\\vb{x}$ por la elipse de $\\mat{B}$ y busca el máximo y el mínimo del cociente. Luego activa las coordenadas $\\vb{y} = \\mat{L}\\T\\vb{x}$."}
      onReset={() => {
        setA(A0);
        setB(B0);
        setEdit('A');
        setTheta(0.35);
        setWhite(false);
      }}
      controls={
        <>
          <Toggle label={en ? "Coordinates $\\vb{y} = \\mat{L}\\T\\vb{x}$" : "Coordenadas $\\vb{y} = \\mat{L}\\T\\vb{x}$"} checked={white} onChange={setWhite} />
          <Segmented
            label={en ? "Editing" : "Editas"}
            value={edit}
            onChange={setEdit}
            options={[
              { value: 'A', label: '$\\mat{A}$' },
              { value: 'B', label: '$\\mat{B}$' },
            ]}
          />
          <Slider label={`$${edit === 'A' ? 'a' : 'b'}_{11}$`} value={cur[0]} min={edit === 'A' ? -1 : 0.2} max={3} step={0.05} color={edit === 'A' ? colA : colB} format={(v) => fmt(v, 2)} onChange={(v) => setCur(0, v)} />
          <Slider label={`$${edit === 'A' ? 'a' : 'b'}_{12}$`} value={cur[1]} min={-1.5} max={1.5} step={0.05} color={edit === 'A' ? colA : colB} format={(v) => fmt(v, 2)} onChange={(v) => setCur(1, v)} />
          <Slider label={`$${edit === 'A' ? 'a' : 'b'}_{22}$`} value={cur[2]} min={edit === 'A' ? -1 : 0.2} max={3} step={0.05} color={edit === 'A' ? colA : colB} format={(v) => fmt(v, 2)} onChange={(v) => setCur(2, v)} />
        </>
      }
      readouts={
        bOk && red ? (
          <>
            <Readout label={en ? "$\\dfrac{\\vb{x}\\T\\mat{A}\\vb{x}}{\\vb{x}\\T\\mat{B}\\vb{x}}$ at $\\vb{x}$" : "$\\dfrac{\\vb{x}\\T\\mat{A}\\vb{x}}{\\vb{x}\\T\\mat{B}\\vb{x}}$ en $\\vb{x}$"} value={fmt(Rq, 3)} emphasis />
            <Readout label={en ? "generalized $\\lambda_1,\\ \\lambda_2$" : "$\\lambda_1,\\ \\lambda_2$ generalizados"} value={`${fmt(lam1, 3)}, ${fmt(lam2, 3)}`} />
            <Readout label={en ? "Angle between $\\vb{v}_1$ and $\\vb{v}_2$" : "Ángulo entre $\\vb{v}_1$ y $\\vb{v}_2$"} value={`${fmt(ang(red.v1, red.v2), 1)}°`} emphasis={!white} />
            <Readout label={en ? "Angle between $\\mat{L}\\T\\vb{v}_1$ and $\\mat{L}\\T\\vb{v}_2$" : "Ángulo entre $\\mat{L}\\T\\vb{v}_1$ y $\\mat{L}\\T\\vb{v}_2$"} value={`${fmt(ang(apply2(red.LT, red.v1), apply2(red.LT, red.v2)), 1)}°`} emphasis={white} />
            <Readout label="$\vb{v}_1\T\mat{B}\vb{v}_2$" value={fmt(bInner(red.v1, red.v2), 3)} />
            <Callout tone="info">
              <RichText
                text={
                  white
                    ? (en ? `In $\\vb{y} = \\mat{L}\\T\\vb{x}$ the ellipse of $\\mat{B}$ is the unit circle and the eigenvectors are perpendicular: this is the ordinary problem for $\\mat{C} = \\mat{L}\\inv\\mat{A}\\mat{L}^{-\\top}$.` : `En $\\vb{y} = \\mat{L}\\T\\vb{x}$ la elipse de $\\mat{B}$ es el círculo unidad y los autovectores son perpendiculares: es el problema ordinario de $\\mat{C} = \\mat{L}\\inv\\mat{A}\\mat{L}^{-\\top}$.`)
                    : (en ? 'The generalized eigenvectors are not perpendicular, but they are $\\mat{B}$-orthogonal. At them, the level curves of $\\mat{A}$ and $\\mat{B}$ have parallel tangents.' : 'Los autovectores generalizados no son perpendiculares, pero sí $\\mat{B}$-ortogonales. En ellos las curvas de nivel de $\\mat{A}$ y de $\\mat{B}$ tienen tangentes paralelas.')
                }
              />
            </Callout>
          </>
        ) : (
          <Callout tone="warn">
            <RichText text={en ? "$\\mat{B}$ is not positive definite: the quotient is not well-defined (the denominator vanishes), and Cholesky cannot reduce it." : "$\\mat{B}$ no es definida positiva: el cociente no está bien definido (el denominador se anula) y no hay Cholesky que lo reduzca."} />
          </Callout>
        )
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: '$\\vb{x}\\T\\mat{B}\\vb{x} = 1$', color: colB, kind: 'line' },
            { label: '$\\vb{x}\\T\\mat{A}\\vb{x} = 1$', color: colA, kind: 'line' },
            { label: (en ? 'generalized eigenvectors' : 'autovectores generalizados'), color: colV, kind: 'arrow' },
          ]}
        />
      </div>
      <Plot x={[-ext, ext]} y={[-1.75, 1.75]} height={330} ticks={false} ariaLabel={en ? "Ellipses of A and B and generalized eigenvectors" : "Elipses de A y B y autovectores generalizados"}>
        {bOk && red && (
          <>
            <Curve points={level(A)} color={colA} width={2} />
            <Curve points={level(B)} color={colB} width={2.2} />
            {[red.v1, red.v2].map((v, i) => {
              const p = view(vB(v));
              // recta tangente a la elipse de B en v (dirección B-ortogonal a v, es decir, el otro autovector)
              const other = view(vB(i === 0 ? red.v2 : red.v1));
              return (
                <g key={i}>
                  <InfiniteLine point={p} direction={other} color="var(--ink-3)" dashed width={1} />
                  <Arrow to={p} color={colV} width={2.4} label={i === 0 ? '\\vb{v}_1' : '\\vb{v}_2'} labelOffset={[8, -10]} />
                </g>
              );
            })}
            <Segment from={[0, 0]} to={view(x)} color="var(--ink-2)" width={1.2} />
            <Draggable
              value={view(x)}
              onChange={(p) => {
                // invertir la vista (aproximadamente: tomamos la dirección)
                let q = p;
                if (tw > 0.5 && red) {
                  const [[l11, l21], [, l22]] = red.LT;
                  // Lᵀ = [[l11, l21], [0, l22]] -> inversa
                  q = [(p[0] - (l21 / l22) * p[1]) / l11, p[1] / l22];
                }
                setTheta(Math.atan2(q[1], q[0]));
              }}
              color="var(--ink)"
              r={7}
              label="\vb{x}"
              name={en ? "point x on the ellipse of B" : "punto x sobre la elipse de B"}
            />
          </>
        )}
      </Plot>
      {bOk && red && (
        <div style={{ borderTop: '1px solid var(--line)', marginTop: 'var(--s-2)', paddingTop: 'var(--s-2)' }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', textAlign: 'center' }}>
            <RichText text={en ? "Generalized Rayleigh quotient by direction of $\\vb{x}$ (degrees)" : "Cociente de Rayleigh generalizado según la dirección de $\\vb{x}$ (grados)"} />
          </div>
          <Plot x={[0, 180]} y={[Math.min(lam2, 0) - pad, lam1 + pad]} equal={false} height={150} xStep={30} margin={{ left: 34, bottom: 20 }} ariaLabel={en ? "Generalized Rayleigh quotient as a function of angle" : "Cociente de Rayleigh generalizado en función del ángulo"}>
            <InfiniteLine point={[0, lam1]} direction={[1, 0]} color={colV} dashed width={1.2} />
            <InfiniteLine point={[0, lam2]} direction={[1, 0]} color={colV} dashed width={1.2} />
            <FunctionGraph f={Rf} domain={[0, 180]} color="var(--ink)" width={2} />
            <PointMark at={[vDeg(red.v1), lam1]} color={colV} r={4} />
            <PointMark at={[vDeg(red.v2), lam2]} color={colV} r={4} />
            <PointMark at={[deg, Rf(deg)]} color="var(--ink)" r={5} />
          </Plot>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center' }}>
            <RichText text={(en ? `Maximum $\\lambda_1 = ${tnc(lam1, 3)}$ and minimum $\\lambda_2 = ${tnc(lam2, 3)}$ (dashed lines): the eigenvalues of $\\mat{A}\\vb{v} = \\lambda\\mat{B}\\vb{v}$.` : `Máximo $\\lambda_1 = ${tnc(lam1, 3)}$ y mínimo $\\lambda_2 = ${tnc(lam2, 3)}$ (rectas discontinuas): los autovalores de $\\mat{A}\\vb{v} = \\lambda\\mat{B}\\vb{v}$.`)} />
          </div>
        </div>
      )}
    </Widget>
  );
}
