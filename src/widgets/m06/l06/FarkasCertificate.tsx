import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Polygon,
  Segment,
  PointMark,
  Draggable,
  DraggableVector,
  Label,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { nf } from './lib';

/*
  Interactivo 5 de m06-l06: el lema de Farkas como certificado.
  Pregunta: si b no es combinación cónica de las columnas aᵢ, ¿cómo se demuestra?
  El lector arrastra tres columnas y el punto b. Si b está dentro del cono, el panel da los coeficientes x ≥ 0.
  Si está fuera, aparece un certificado y con yᵀaᵢ ≥ 0 para todo i e yᵀb < 0: el hiperplano ortogonal a y deja
  el cono a un lado y b al otro. Es exactamente el vector de la proyección de b sobre el cono: y = p − b.
*/

const A0: [Vec2, Vec2, Vec2] = [
  [3, 1],
  [1, 3],
  [3.5, -1],
];
const B_OUT: Vec2 = [-2, 1.5];
const B_IN: Vec2 = [3, 2.5];
const COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const R = 14;

const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const ang = (a: Vec2) => Math.atan2(a[1], a[0]);
const TWO_PI = 2 * Math.PI;
const mod = (t: number) => ((t % TWO_PI) + TWO_PI) % TWO_PI;
const unit = (a: Vec2): Vec2 => {
  const n = Math.hypot(a[0], a[1]);
  return [a[0] / n, a[1] / n];
};

interface ConeInfo {
  whole: boolean;
  /** rayos extremos (unitarios) y apertura del cono en radianes */
  r1: Vec2 | null;
  r2: Vec2 | null;
  span: number;
}

function coneOf(as: Vec2[]): ConeInfo {
  const ok = as.filter((a) => Math.hypot(a[0], a[1]) > 1e-6);
  if (ok.length === 0) return { whole: false, r1: null, r2: null, span: 0 };
  const th = ok.map(ang).sort((p, q) => p - q);
  let gap = -1;
  let idx = 0;
  for (let i = 0; i < th.length; i++) {
    const next = i === th.length - 1 ? th[0] + TWO_PI : th[i + 1];
    const g = next - th[i];
    if (g > gap) {
      gap = g;
      idx = i;
    }
  }
  if (gap < Math.PI - 1e-9) return { whole: true, r1: null, r2: null, span: TWO_PI };
  const start = th[(idx + 1) % th.length];
  const end = th[idx];
  return { whole: false, r1: [Math.cos(start), Math.sin(start)], r2: [Math.cos(end), Math.sin(end)], span: TWO_PI - gap };
}

function inCone(c: ConeInfo, b: Vec2): boolean {
  if (Math.hypot(b[0], b[1]) < 1e-9) return true;
  if (c.whole) return true;
  if (!c.r1) return false;
  if (c.span < 1e-9) return Math.abs(mod(ang(b) - ang(c.r1))) < 1e-6;
  return mod(ang(b) - ang(c.r1)) <= c.span + 1e-9;
}

/** Proyección de b sobre el cono (b fuera): la más cercana de las proyecciones sobre sus rayos extremos. */
function projectCone(c: ConeInfo, b: Vec2): Vec2 {
  const cands = [c.r1, c.r2].filter((r): r is Vec2 => !!r).map((r): Vec2 => {
    const t = Math.max(0, dot(b, r));
    return [t * r[0], t * r[1]];
  });
  return cands.reduce((best, p) => (Math.hypot(b[0] - p[0], b[1] - p[1]) < Math.hypot(b[0] - best[0], b[1] - best[1]) ? p : best));
}

/** x ≥ 0 con Σ xᵢ aᵢ = b, usando dos columnas como máximo (Carathéodory cónico en el plano). */
function nonnegSolution(as: Vec2[], b: Vec2): number[] | null {
  if (Math.hypot(b[0], b[1]) < 1e-9) return as.map(() => 0);
  for (let i = 0; i < as.length; i++) {
    const a = as[i];
    const n2 = dot(a, a);
    if (n2 > 1e-9 && Math.abs(a[0] * b[1] - a[1] * b[0]) < 1e-9 && dot(a, b) > 0) {
      const x = as.map(() => 0);
      x[i] = dot(a, b) / n2;
      return x;
    }
  }
  for (let i = 0; i < as.length; i++) {
    for (let j = i + 1; j < as.length; j++) {
      const det = as[i][0] * as[j][1] - as[j][0] * as[i][1];
      if (Math.abs(det) < 1e-9) continue;
      const xi = (b[0] * as[j][1] - as[j][0] * b[1]) / det;
      const xj = (as[i][0] * b[1] - b[0] * as[i][1]) / det;
      if (xi >= -1e-9 && xj >= -1e-9) {
        const x = as.map(() => 0);
        x[i] = Math.max(0, xi);
        x[j] = Math.max(0, xj);
        return x;
      }
    }
  }
  return null;
}

function conePolygon(c: ConeInfo): Vec2[] {
  if (c.whole) return [[-R, -R], [R, -R], [R, R], [-R, R]];
  if (!c.r1 || !c.r2) return [];
  const s = ang(c.r1);
  const n = 24;
  const pts: Vec2[] = [[0, 0]];
  for (let k = 0; k <= n; k++) {
    const t = s + (c.span * k) / n;
    pts.push([Math.round(R * Math.cos(t) * 1e4) / 1e4, Math.round(R * Math.sin(t) * 1e4) / 1e4]);
  }
  return pts;
}

export default function FarkasCertificate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [as, setAs] = useState<[Vec2, Vec2, Vec2]>(A0);
  const [b, setB] = useState<Vec2>(B_OUT);

  const cone = useMemo(() => coneOf(as), [as]);
  const inside = inCone(cone, b);
  const x = inside ? nonnegSolution(as, b) : null;
  const p = !inside ? projectCone(cone, b) : null;
  const yRaw: Vec2 | null = p ? [p[0] - b[0], p[1] - b[1]] : null;
  const yN = yRaw ? unit(yRaw) : null;
  const setA = (i: number, v: Vec2) => setAs((prev) => prev.map((a, k) => (k === i ? v : a)) as [Vec2, Vec2, Vec2]);
  const reset = () => {
    setAs(A0);
    setB(B_OUT);
  };
  const Y = yN ? ([2.2 * yN[0], 2.2 * yN[1]] as Vec2) : null;

  return (
    <Widget
      onReset={reset}
      hint={en ? String.raw`Drag $\vb{b}$ and the three columns. Inside the cone there are coefficients $\vb{x} \ge \vb{0}$; outside, a separating hyperplane gives the certificate $\vb{y}$.` : String.raw`Arrastra $\vb{b}$ y las tres columnas. Dentro del cono hay coeficientes $\vb{x} \ge \vb{0}$; fuera, un hiperplano que lo separa: el certificado $\vb{y}$.`}
      controls={
        <>
          <Button variant="primary" onClick={() => setB(B_IN)}>
            {en ? 'Put b inside the cone' : 'Poner b dentro del cono'}
          </Button>
          <Button onClick={() => setB(B_OUT)}>{en ? 'Put b outside the cone' : 'Poner b fuera del cono'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`Does $\vb{x} \ge \vb{0}$ exist with $\mat{A}\vb{x} = \vb{b}$?` : String.raw`¿existe $\vb{x} \ge \vb{0}$ con $\mat{A}\vb{x} = \vb{b}$?`} value={inside ? (en ? 'yes' : 'sí') : 'no'} emphasis />
          {!inside && yN && (
            <>
              {as.map((a, i) => (
                <Readout key={i} label={`$\\vb{y}\\T\\vb{a}_${i + 1}$ (${en ? 'must be' : 'debe ser'} $\\ge 0$)`} value={nf(dot(yN, a), 2)} color={COLORS[i]} />
              ))}
              <Readout label={en ? String.raw`$\vb{y}\T\vb{b}$ (must be $< 0$)` : String.raw`$\vb{y}\T\vb{b}$ (debe ser $< 0$)`} value={nf(dot(yN, b), 2)} color={ROLE.u} emphasis />
            </>
          )}
          {inside ? (
            <Callout tone="good">
              <RichText text={en ? `Alternative (I): $\\vb{b}$ is in the cone, with $\\vb{x} = (${x ? x.map((v) => nf(v, 2).replace('−', '-')).join(',\\ ') : ''})$. No certificate can exist, because $\\vb{y}\\T\\vb{b} = (\\mat{A}\\T\\vb{y})\\T\\vb{x} \\ge 0$.` : `Alternativa (I): $\\vb{b}$ está en el cono, con $\\vb{x} = (${x ? x.map((v) => nf(v, 2).replace('−', '-')).join(',\\ ') : ''})$. No puede haber certificado, porque $\\vb{y}\\T\\vb{b} = (\\mat{A}\\T\\vb{y})\\T\\vb{x} \\ge 0$.`} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText text={en ? String.raw`Alternative (II): the hyperplane $\vb{y}^\perp$ leaves the three columns on one side ($\mat{A}\T\vb{y} \ge \vb{0}$) and $\vb{b}$ on the other. It comes from the projection of $\vb{b}$ onto the cone: $\vb{y} = \vb{p} - \vb{b}$.` : String.raw`Alternativa (II): el hiperplano $\vb{y}^\perp$ deja las tres columnas a un lado ($\mat{A}\T\vb{y} \ge \vb{0}$) y $\vb{b}$ al otro. Es la proyección de $\vb{b}$ sobre el cono: $\vb{y} = \vb{p} - \vb{b}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-5.5, 5.5]} y={[-4.4, 4.4]} grid={false} height={380} ariaLabel={en ? 'Cone generated by three columns, point b and certificate hyperplane' : 'Cono generado por tres columnas, el punto b y el hiperplano certificado'}>
        {yN && (
          <Polygon
            points={[
              [-R * yN[1], R * yN[0]],
              [R * yN[1], -R * yN[0]],
              [R * yN[1] - R * yN[0], -R * yN[0] - R * yN[1]],
              [-R * yN[1] - R * yN[0], R * yN[0] - R * yN[1]],
            ].map(([a, c]) => [Math.round(a * 1e4) / 1e4, Math.round(c * 1e4) / 1e4] as Vec2)}
            fill="var(--viz-5)"
            fillOpacity={0.08}
          />
        )}
        {yN && <Segment from={[-R * yN[1], R * yN[0]]} to={[R * yN[1], -R * yN[0]]} color="var(--viz-5)" width={2} dashed />}
        <Polygon points={conePolygon(cone)} fill="var(--viz-1)" fillOpacity={0.14} />
        {p && <Segment from={b} to={p} color="var(--viz-5)" width={1.5} dashed opacity={0.8} />}
        {p && <PointMark at={p} color="var(--viz-5)" r={4} hollow />}
        {Y && <Arrow from={[0, 0]} to={Y} color="var(--viz-5)" width={3.5} label="\vb{y}" labelOffset={[6, -8]} />}
        {as.map((a, i) => (
          <DraggableVector key={i} value={a} onChange={(v) => setA(i, v)} color={COLORS[i]} label={`a_${i + 1}`} snap={0.1} name={`${en ? 'column' : 'columna'} ${i + 1}`} />
        ))}
        <PointMark at={[0, 0]} color="var(--ink)" r={3.5} />
        <Draggable value={b} onChange={setB} color={ROLE.u} r={8} label="b" snap={0.1} name={en ? 'point b' : 'punto b'} labelOffset={[12, -12]} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'cone $\\{\\mat{A}\\vb{x} : \\vb{x} \\ge \\vb{0}\\}$' : 'cono $\\{\\mat{A}\\vb{x} : \\vb{x} \\ge \\vb{0}\\}$', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'certificate $\\vb{y}$' : 'certificado $\\vb{y}$', color: 'var(--viz-5)', kind: 'arrow' },
            { label: en ? 'hyperplane $\\vb{y}^\\perp$' : 'hiperplano $\\vb{y}^\\perp$', color: 'var(--viz-5)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
