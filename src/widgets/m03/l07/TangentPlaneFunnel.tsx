import { useMemo, useState } from 'react';
import * as THREE from 'three';
import {
  Widget,
  Plot,
  Contours,
  Draggable,
  PointMark,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  Legend,
  LineChart,
  RichText,
  useThemeTokens,
  useNarrow,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Curve3D, Label3D } from '@/widgets/kit/Scene3D';
import { fmtSigned, pair, sci, rampColor } from './lib';

/*
  Interactivo 2 de m03-l07: plano tangente y embudo de error.
  Pregunta: ¿cómo se ve, de verdad, que f sea diferenciable en a?
  «Superficie»: z = f(x, y) con el plano que proponen las derivadas parciales en a.
  «Embudo»: la gráfica de R(h) = |f(a + h) − f(a) − ∇f(a)·h| / ‖h‖ sobre el disco ‖h‖ ≤ ρ, reescalado a radio fijo.
  Diferenciable ⇔ sup_{‖h‖=ρ} R → 0: el embudo se cierra. Para x³/(x² + y²) en el origen R solo depende de la
  dirección (no se cierra), y para x³y/(x⁶ + y²) crece como 1/(2ρ) aunque todas las derivadas direccionales sean 0.
*/

type Key = 'smooth' | 'cubic' | 'gateaux';

interface Fn {
  label: string;
  tex: string;
  f: (x: number, y: number) => number;
  /** parciales (en el origen, las del límite de cocientes) */
  g: (x: number, y: number) => Vec2;
  /** exageración vertical de la superficie (solo visual) */
  zs: number;
}

const FNS: Record<Key, Fn> = {
  smooth: {
    label: 'Suave',
    tex: '\\sin x \\cos y',
    f: (x, y) => Math.sin(x) * Math.cos(y),
    g: (x, y) => [Math.cos(x) * Math.cos(y), -Math.sin(x) * Math.sin(y)],
    zs: 1,
  },
  cubic: {
    label: '$x^3/(x^2+y^2)$',
    tex: '\\dfrac{x^3}{x^2 + y^2}',
    f: (x, y) => {
      const r2 = x * x + y * y;
      return r2 < 1e-300 ? 0 : (x * x * x) / r2;
    },
    g: (x, y) => {
      const r2 = x * x + y * y;
      if (r2 < 1e-300) return [1, 0];
      return [(x ** 4 + 3 * x * x * y * y) / (r2 * r2), (-2 * x ** 3 * y) / (r2 * r2)];
    },
    zs: 0.75,
  },
  gateaux: {
    label: '$x^3y/(x^6+y^2)$',
    tex: '\\dfrac{x^3 y}{x^6 + y^2}',
    f: (x, y) => {
      const d = x ** 6 + y * y;
      return d < 1e-300 ? 0 : (x ** 3 * y) / d;
    },
    g: (x, y) => {
      const d = x ** 6 + y * y;
      if (d < 1e-300) return [0, 0];
      return [(3 * x * x * y * (y * y - x ** 6)) / (d * d), (x ** 3 * (x ** 6 - y * y)) / (d * d)];
    },
    zs: 1.6,
  },
};

const D = 2; // dominio [−D, D]²
const DISP = 2; // radio del embudo en la escena
const ZF = 2.2; // escala vertical del embudo
const ZMAX = 3.2;

/** Ángulos del embudo: uniformes más una nube geométrica alrededor de 0 y π (la cresta de y = x³ es finísima). */
const ANGLES: number[] = (() => {
  const s = new Set<number>();
  for (let i = 0; i < 144; i++) s.add((2 * Math.PI * i) / 144);
  for (let k = 0; k <= 45; k++) {
    const e = 10 ** (-0.4 - k * 0.09);
    for (const base of [0, Math.PI]) {
      s.add((base + e + 2 * Math.PI) % (2 * Math.PI));
      s.add((base - e + 2 * Math.PI) % (2 * Math.PI));
    }
  }
  return [...s].sort((p, q) => p - q);
})();

function residual(fn: Fn, a: Vec2, h: Vec2, fa: number, ga: Vec2) {
  const n = Math.hypot(h[0], h[1]);
  return Math.abs(fn.f(a[0] + h[0], a[1] + h[1]) - fa - ga[0] * h[0] - ga[1] * h[1]) / n;
}

/** sup de R en la circunferencia ‖h‖ = r (muestreada; en el caso de Gateaux añade los puntos de y = ±x³). */
function supR(fn: Fn, key: Key, a: Vec2, r: number, fa: number, ga: Vec2) {
  let m = 0;
  for (const t of ANGLES) m = Math.max(m, residual(fn, a, [r * Math.cos(t), r * Math.sin(t)], fa, ga));
  if (key === 'gateaux') {
    // x² + x⁶ = r² por Newton
    let x = r;
    for (let i = 0; i < 30; i++) x -= (x * x + x ** 6 - r * r) / (2 * x + 6 * x ** 5);
    for (const [sx, sy] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ])
      m = Math.max(m, residual(fn, a, [sx * x, sy * x ** 3], fa, ga));
  }
  return m;
}

function TangentPatch({ a, fa, ga, zs, color }: { a: Vec2; fa: number; ga: Vec2; zs: number; color: string }) {
  const geom = useMemo(() => {
    const s = 0.75;
    const P = (dx: number, dy: number) => new THREE.Vector3(a[0] + dx, a[1] + dy, zs * (fa + ga[0] * dx + ga[1] * dy));
    const pts = [P(-s, -s), P(s, -s), P(s, s), P(-s, -s), P(s, s), P(-s, s)];
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    g.computeVertexNormals();
    return g;
  }, [a[0], a[1], fa, ga[0], ga[1], zs]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = 0.75;
  const border: Vec3[] = [
    [-s, -s],
    [s, -s],
    [s, s],
    [-s, s],
    [-s, -s],
  ].map(([dx, dy]) => [a[0] + dx, a[1] + dy, zs * (fa + ga[0] * dx + ga[1] * dy)] as Vec3);
  // renderOrder: el plano se dibuja después de la superficie (también transparente); si no, la superficie lo tapa entero
  return (
    <>
      <mesh geometry={geom} renderOrder={2}>
        <meshStandardMaterial color={color} transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Curve3D points={border} color={color} width={2} />
    </>
  );
}

function FunnelMesh({ fn, keyName, a, rho, ramp }: { fn: Fn; keyName: Key; a: Vec2; rho: number; ramp: string[] }) {
  const geom = useMemo(() => {
    const fa = fn.f(a[0], a[1]);
    const ga = fn.g(a[0], a[1]);
    const NR = 28;
    const NA = ANGLES.length;
    const pos: number[] = [];
    const cols: number[] = [];
    const c = new THREE.Color();
    for (let i = 0; i <= NR; i++) {
      const s = 0.03 + (0.97 * i) / NR;
      for (let j = 0; j < NA; j++) {
        const t = ANGLES[j];
        const h: Vec2 = [rho * s * Math.cos(t), rho * s * Math.sin(t)];
        const z = Math.min(ZMAX, ZF * residual(fn, a, h, fa, ga));
        pos.push(DISP * s * Math.cos(t), DISP * s * Math.sin(t), z);
        c.set(rampColor(ramp, z / ZMAX));
        cols.push(c.r, c.g, c.b);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < NR; i++)
      for (let j = 0; j < NA; j++) {
        const j2 = (j + 1) % NA;
        const p = i * NA + j;
        const q = i * NA + j2;
        const r = (i + 1) * NA + j;
        const u = (i + 1) * NA + j2;
        idx.push(p, q, u, p, u, r);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [fn, keyName, a[0], a[1], rho, ramp.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.7} />
    </mesh>
  );
}

const RS = Array.from({ length: 46 }, (_, i) => 10 ** (-2.5 + (2.5 * i) / 45));

export default function TangentPlaneFunnel({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('cubic');
  const [view, setView] = useState<'surface' | 'funnel'>('surface');
  const [a, setA] = useState<Vec2>([0, 0]);
  const [logRho, setLogRho] = useState(0);

  const fn = FNS[key];
  const rho = 10 ** logRho;
  const fa = fn.f(a[0], a[1]);
  const ga = fn.g(a[0], a[1]);
  const sup = supR(fn, key, a, rho, fa, ga);
  const curve = useMemo(() => RS.map((r) => [r, Math.max(1e-5, supR(fn, key, a, r, fa, ga))] as [number, number]), [fn, key, a[0], a[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const atOrigin = Math.hypot(a[0], a[1]) < 1e-9;
  // derivada direccional en u = (1, 1)/√2 por el cociente (exacta salvo redondeo) frente a ∇f·u
  const u: Vec2 = [Math.SQRT1_2, Math.SQRT1_2];
  const tt = 1e-6;
  const Du = (fn.f(a[0] + tt * u[0], a[1] + tt * u[1]) - fa) / tt;
  const gu = ga[0] * u[0] + ga[1] * u[1];
  const closes = curve[0][1] < 0.05 * Math.max(curve[curve.length - 1][1], 1e-3) || curve[0][1] < 1e-3;
  const sf = useMemo(() => (x: number, y: number) => fn.zs * fn.f(x, y), [fn]);
  const levels = key === 'gateaux' ? [-0.45, -0.3, -0.15, 0.15, 0.3, 0.45] : [-1.5, -1, -0.6, -0.3, 0, 0.3, 0.6, 1, 1.5];
  const cam: Vec3 = view === 'surface' ? [-4.4, -5.6, 4.4] : [4.7, -5.9, 5.3]; // en la superficie, cámara del lado x < 0: el plano z ≈ x no se ve de canto

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Choose the function, drag $\\vb{a}$ on the map and reduce $\\rho$ in the funnel view." : "Elige la función, arrastra $\\vb{a}$ en el mapa y reduce $\\rho$ en la vista del embudo."}
      onReset={() => {
        setKey('cubic');
        setView('surface');
        setA([0, 0]);
        setLogRho(0);
      }}
      controls={
        <>
          <Segmented label={en ? "Function" : "Función"} value={key} onChange={setKey} options={(Object.keys(FNS) as Key[]).map((k) => ({ value: k, label: en && k === 'smooth' ? 'Smooth' : FNS[k].label }))} />
          <Segmented
            label={en ? "View" : "Vista"}
            value={view}
            onChange={setView}
            options={[
              { value: 'surface', label: en ? 'Surface and plane' : 'Superficie y plano' },
              { value: 'funnel', label: en ? 'Error funnel' : 'Embudo del error' },
            ]}
          />
          <Slider label={en ? "Disk radius $\\rho$" : "Radio $\\rho$ del disco"} value={logRho} min={-2.5} max={0} step={0.01} onChange={setLogRho} format={() => sci(rho, 3)} color="var(--viz-5)" />
          <Button onClick={() => setA([0, 0])}>
            <RichText text={en ? "Move $\\vb{a}$ to the origin" : "Llevar $\\vb{a}$ al origen"} />
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{a}$" value={pair(a)} color="var(--viz-5)" />
          <Readout label={en ? "partials $(\\partial_x f, \\partial_y f)(\\vb{a})$" : "parciales $(\\partial_x f, \\partial_y f)(\\vb{a})$"} value={pair(ga, 3)} />
          <Readout label="$D_{\vb{u}} f(\vb{a})$, $\vb{u} = (1, 1)/\sqrt{2}$" value={fmtSigned(Du, 3)} />
          <Readout label={en ? "$\\nabla f(\\vb{a}) \\cdot \\vb{u}$ (predicted by linearity)" : "$\\nabla f(\\vb{a}) \\cdot \\vb{u}$ (lo que daría la linealidad)"} value={fmtSigned(gu, 3)} />
          <Readout label="$\sup_{\norm{\vb{h}} = \rho} R(\vb{h})$" value={sci(sup, 3)} emphasis />
          {closes ? (
            <Callout tone="good">
              <RichText text={en ? "The funnel closes: $R(\\vb{h}) \\to 0$ and the plane of the partial derivatives is tangent. $f$ is differentiable at $\\vb{a}$." : "El embudo se cierra: $R(\\vb{h}) \\to 0$ y el plano de las parciales es tangente. $f$ es diferenciable en $\\vb{a}$."} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText
                text={
                  key === 'gateaux'
                    ? en ? 'The funnel does not close: it grows like $1/(2\\rho)$ along $y = x^3$, although all directional derivatives at the origin equal $0$. It is not even continuous.' : 'El embudo no se cierra: crece como $1/(2\\rho)$ a lo largo de $y = x^3$, aunque todas las derivadas direccionales en el origen valgan $0$. Ni siquiera es continua.'
                    : en ? 'The funnel does not close: $R$ depends only on the direction of $\\vb{h}$. The directional derivatives exist, but $\\vb{u} \\mapsto D_{\\vb{u}} f$ is not linear.' : 'El embudo no se cierra: $R$ solo depende de la dirección de $\\vb{h}$. Las derivadas direccionales existen, pero $\\vb{u} \\mapsto D_{\\vb{u}} f$ no es lineal.'
                }
              />
            </Callout>
          )}
          {!atOrigin && key !== 'smooth' && (
            <Callout tone="info">
              <RichText text={en ? "Away from the origin this function is $C^1$, so it is differentiable. Click “Move $\\vb{a}$ to the origin”." : "Fuera del origen esta función es $C^1$, así que es diferenciable. Pulsa «Llevar $\\vb{a}$ al origen»."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.35rem' }}>
        <Legend
          items={
            view === 'surface'
              ? [
                  { label: `$z = ${fn.tex}$${fn.zs !== 1 ? en ? ` (vertical scale ×${fn.zs})` : ` (escala vertical ×${fn.zs})` : ''}`, color: t.seq[3], kind: 'area' },
                  { label: en ? 'plane of partial derivatives at $\\vb{a}$' : 'plano de las parciales en $\\vb{a}$', color: 'var(--viz-2)', kind: 'area' },
                  { label: '$(\\vb{a}, f(\\vb{a}))$', color: 'var(--viz-5)', kind: 'dot' },
                ]
              : [
                  { label: en ? '$R(\\vb{h})$ over $\\norm{\\vb{h}} \\le \\rho$ (rescaled radius)' : '$R(\\vb{h})$ sobre $\\norm{\\vb{h}} \\le \\rho$ (radio reescalado)', color: t.seq[3], kind: 'area' },
                  { label: en ? 'boundary $\\norm{\\vb{h}} = \\rho$' : 'borde $\\norm{\\vb{h}} = \\rho$', color: 'var(--viz-5)', kind: 'line' },
                ]
          }
        />
      </div>
      <Scene3D height={narrow ? 300 : 360} extent={D} camera={cam} axisLabels={view === 'surface'} ariaLabel={en ? "Surface with tangent plane or linearization error funnel" : "Superficie con plano tangente o embudo del error de linealización"}>
        {view === 'surface' ? (
          <>
            <Surface f={sf} x={[-D, D]} y={[-D, D]} resolution={key === 'gateaux' ? 140 : 90} opacity={0.92} />
            <TangentPatch a={a} fa={fa} ga={ga} zs={fn.zs} color={t.viz[1]} />
            <Points3D points={[[a[0], a[1], fn.zs * fa]]} color={t.viz[4]} size={0.07} />
          </>
        ) : (
          <>
            <FunnelMesh fn={fn} keyName={key} a={a} rho={rho} ramp={t.seq.slice(1, 7)} />
            <Curve3D
              points={Array.from({ length: 97 }, (_, i) => {
                const th = (2 * Math.PI * i) / 96;
                return [DISP * Math.cos(th), DISP * Math.sin(th), 0] as Vec3;
              })}
              color={t.viz[4]}
              width={2}
            />
            <Label3D at={[DISP + 0.75, 0, 0]} tex="h_1" color={t.ink2} />
            <Label3D at={[0, DISP + 0.75, 0]} tex="h_2" color={t.ink2} />
            <Label3D at={[0, 0, D + 0.95]} tex="R" color={t.ink2} />
          </>
        )}
      </Scene3D>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: '0.75rem', marginTop: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', padding: '0 0.25rem 0.3rem' }}>
            <RichText text={en ? "Contour map: drag $\\vb{a}$" : "Mapa de niveles: arrastra $\\vb{a}$"} />
          </div>
          <Plot x={[-D, D]} y={[-D, D]} height={narrow ? 240 : 250} ariaLabel={en ? "Contours of f with point a" : "Curvas de nivel de f con el punto a"}>
            <Contours f={fn.f} levels={levels} color="var(--viz-1)" width={1} resolution={key === 'gateaux' ? 200 : 110} />
            <PointMark at={[0, 0]} r={2.5} color="var(--ink-3)" />
            <Draggable
              value={a}
              onChange={(p) => {
                const q: Vec2 = [Math.max(-1.9, Math.min(1.9, p[0])), Math.max(-1.9, Math.min(1.9, p[1]))];
                setA(Math.hypot(q[0], q[1]) < 0.08 ? [0, 0] : [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]);
              }}
              color="var(--viz-5)"
              r={6}
              label="\vb{a}"
              name={en ? "point a" : "punto a"}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', padding: '0 0.25rem 0.3rem' }}>
            <RichText text={en ? "$\\sup_{\\norm{\\vb{h}} = r} R(\\vb{h})$ versus $r$ (log-log scale)" : "$\\sup_{\\norm{\\vb{h}} = r} R(\\vb{h})$ frente a $r$ (escala log-log)"} />
          </div>
          <LineChart
            height={narrow ? 220 : 250}
            series={[
              { name: 'sup R', points: curve, color: 'var(--viz-5)' },
              { name: en ? 'slope 1 (reference)' : 'pendiente 1 (referencia)', points: RS.map((r) => [r, 0.5 * r] as [number, number]), color: 'var(--ink-3)', dashed: true },
            ]}
            x={{ label: 'r', log: true, domain: [RS[0], 1] }}
            y={{ label: 'sup R', log: true, domain: [1e-5, 1e2] }}
            marker={rho}
            endDots={false}
          />
        </div>
      </div>
    </Widget>
  );
}
