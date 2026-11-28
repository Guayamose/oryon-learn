import type { Locale } from '@/lib/i18n';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Segment,
  Curve,
  InfiniteLine,
  Parametric,
  PointMark,
  HeatmapImage,
  Contours,
  MatrixInput,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  Legend,
  useAnimationFrame,
  useThemeTokens,
  svd2,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { cssToRgb, nf, pct, useMounted, useElementWidth } from './lib';

/*
  El paisaje de las aproximaciones de rango uno.
  Pregunta: ¿por qué la mejor matriz de rango uno es σ₁u₁v₁ᵀ, y es fácil encontrarla?
  Toda matriz de rango uno es s·u vᵀ con u, v unitarios. Fijados u y v, el mejor s es uᵀAv, y entonces
  ‖A − s u vᵀ‖_F² = ‖A‖_F² − (uᵀAv)². Minimizar el error equivale a maximizar (uᵀAv)². El mapa de calor muestra
  esa fracción de energía capturada en función de los ángulos de u (θ) y de v (φ): un único máximo en (u₁, v₁),
  un punto de silla en (u₂, v₂) y ningún máximo local espurio. A la izquierda, la geometría: v en la circunferencia,
  su imagen Av en la elipse, y la proyección de Av sobre la recta de u.
*/

const A0: Mat2 = [
  [1.6, 1.1],
  [-0.3, 1.2],
];
const DEG = Math.PI / 180;
const wrap180 = (a: number) => ((a % 180) + 180) % 180;
const unit = (deg: number): Vec2 => [Math.cos(deg * DEG), Math.sin(deg * DEG)];
const ang = (v: Vec2) => wrap180((Math.atan2(v[1], v[0]) * 180) / Math.PI);

/** Interactivo de m02-l17: el problema de rango uno como maximización de uᵀAv sobre dos ángulos. */
export default function RankOneLandscape({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [A, setA] = useState<Mat2>(A0);
  const [th, setTh] = useState(150); // ángulo de u
  const [ph, setPh] = useState(120); // ángulo de v
  const [showSvd, setShowSvd] = useState(false);
  const [climb, setClimb] = useState(false);
  const [trail, setTrail] = useState<Vec2[]>([]);
  const pos = useRef<[number, number]>([th, ph]);
  pos.current = [th, ph];

  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const twoCol = width >= 560;

  const fro2 = A[0][0] ** 2 + A[0][1] ** 2 + A[1][0] ** 2 + A[1][1] ** 2;
  const uAv = (t: number, p: number) => {
    const u = unit(t);
    const v = unit(p);
    const Av: Vec2 = [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
    return u[0] * Av[0] + u[1] * Av[1];
  };
  const g = useCallback((p: number, t: number) => (fro2 > 0 ? uAv(t, p) ** 2 / fro2 : 0), [A]); // eslint-disable-line react-hooks/exhaustive-deps

  const { U, s, V } = useMemo(() => svd2(A), [A]);
  const u1 = ang([U[0][0], U[1][0]]);
  const v1 = ang([V[0][0], V[1][0]]);
  const u2 = ang([U[0][1], U[1][1]]);
  const v2 = ang([V[0][1], V[1][1]]);

  const tok = useThemeTokens();
  const ramp = useMemo(() => tok.seq.map(cssToRgb), [tok.seq]);
  const color = useCallback(
    (x: number) => {
      const t = Math.max(0, Math.min(1, x)) * (ramp.length - 1);
      const i = Math.min(ramp.length - 2, Math.floor(t));
      const f = t - i;
      const c = ramp[i].map((a, j) => Math.round(a + (ramp[i + 1][j] - a) * f));
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    },
    [ramp],
  );
  const levels = useMemo(() => [0.2, 0.4, 0.6, 0.8], []);

  // ascenso por gradiente sobre (θ, φ)
  useAnimationFrame(() => {
    const [t, p] = pos.current;
    const h = 0.5;
    const gt = (g(p, t + h) - g(p, t - h)) / (2 * h);
    const gp = (g(p + h, t) - g(p - h, t)) / (2 * h);
    const eta = 140;
    const nt = wrap180(t + eta * gt);
    const np = wrap180(p + eta * gp);
    setTh(nt);
    setPh(np);
    setTrail((tr) => [...tr.slice(-400), [np, nt]]);
    if (Math.hypot(gt, gp) < 2e-5) setClimb(false);
  }, climb);

  const val = uAv(th, ph);
  const energy = fro2 > 0 ? (val * val) / fro2 : 0;
  const errF = Math.sqrt(Math.max(0, fro2 - val * val));
  const u = unit(th);
  const v = unit(ph);
  const Av: Vec2 = [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
  const projP: Vec2 = [val * u[0], val * u[1]];
  const D: Mat2 = [
    [A[0][0] - val * u[0] * v[0], A[0][1] - val * u[0] * v[1]],
    [A[1][0] - val * u[1] * v[0], A[1][1] - val * u[1] * v[1]],
  ];
  const err2 = svd2(D).s[0];
  const atOpt = errF - s[1] < 1e-3;

  const reset = () => {
    setA(A0);
    setTh(150);
    setPh(120);
    setShowSvd(false);
    setClimb(false);
    setTrail([]);
  };

  const lim = Math.max(2.2, s[0] * 1.15);
  const trailPieces = useMemo(() => {
    // corta la estela cuando da la vuelta por la periodicidad
    const segs: Vec2[][] = [];
    let cur: Vec2[] = [];
    trail.forEach((q, i) => {
      if (i > 0 && (Math.abs(q[0] - trail[i - 1][0]) > 90 || Math.abs(q[1] - trail[i - 1][1]) > 90)) {
        segs.push(cur);
        cur = [];
      }
      cur.push(q);
    });
    segs.push(cur);
    return segs.filter((x) => x.length > 1);
  }, [trail]);

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Drag the point on the map or the tips of $\\vb{u}$ and $\\vb{v}$. Run gradient ascent from several starting points." : "Arrastra el punto del mapa (o las puntas de $\\vb{u}$ y $\\vb{v}$). Pulsa «Subir por el gradiente» desde varios puntos de partida."}
      onReset={reset}
      controls={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginBottom: 4 }}>
              <RichText text={en ? "Matrix $\\mat{A}$" : "Matriz $\\mat{A}$"} />
            </div>
            <MatrixInput value={A} onChange={(m) => setA(m as Mat2)} step={0.1} name="A" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 200 }}>
            <Button
              variant="primary"
              onClick={() => {
                setTrail([[ph, th]]);
                setClimb(true);
              }}
            >
              {en ? 'Run gradient ascent' : 'Subir por el gradiente'}
            </Button>
            <Toggle label={en ? "Show singular vectors" : "Mostrar los vectores singulares"} checked={showSvd} onChange={setShowSvd} />
          </div>
        </div>
      }
      readouts={
        <>
          <Readout label={en ? "$\\vb{u}\\T\\mat{A}\\vb{v}$ (optimal $s$)" : "$\\vb{u}\\T\\mat{A}\\vb{v}$ (el mejor $s$)"} value={nf(val, 3)} emphasis />
          <Readout label={en ? "captured energy $(\\vb{u}\\T\\mat{A}\\vb{v})^2 / \\norm{\\mat{A}}_F^2$" : "energía capturada $(\\vb{u}\\T\\mat{A}\\vb{v})^2 / \\norm{\\mat{A}}_F^2$"} value={pct(energy)} />
          <Readout label={en ? "error $\\norm{\\mat{A} - s\\vb{u}\\vb{v}\\T}_F$" : "error $\\norm{\\mat{A} - s\\vb{u}\\vb{v}\\T}_F$"} value={nf(errF, 3)} emphasis />
          <Readout label={en ? "spectral error $\\norm{\\mat{A} - s\\vb{u}\\vb{v}\\T}_2$" : "error espectral $\\norm{\\mat{A} - s\\vb{u}\\vb{v}\\T}_2$"} value={nf(err2, 3)} />
          <Readout label={en ? "minimum possible $\\sigma_2$" : "mínimo posible: $\\sigma_2$"} value={nf(s[1], 3)} />
          <Callout tone={atOpt ? 'good' : 'info'}>
            <RichText
              text={
                atOpt
                  ? (en ? "You reached the maximum. At $\\vb{u} = \\pm\\vb{u}_1$, $\\vb{v} = \\pm\\vb{v}_1$ and $s = \\sigma_1$, the error is $\\sigma_2$ in both norms." : 'Has llegado al máximo: $\\vb{u} = \\pm\\vb{u}_1$, $\\vb{v} = \\pm\\vb{v}_1$, $s = \\sigma_1$, y el error es $\\sigma_2$ en las dos normas.')
                  : (en ? "For any pair $(\\vb{u}, \\vb{v})$, the Frobenius error is $\\sqrt{\\norm{\\mat{A}}_F^2 - (\\vb{u}\\T\\mat{A}\\vb{v})^2} \\ge \\sigma_2$." : 'Para cualquier par $(\\vb{u}, \\vb{v})$, el error de Frobenius es $\\sqrt{\\norm{\\mat{A}}_F^2 - (\\vb{u}\\T\\mat{A}\\vb{v})^2} \\ge \\sigma_2$.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: twoCol ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ marginBottom: 6 }}>
            <Legend
              items={[
                { label: (en ? "$\\vb{v}$ (input)" : '$\\vb{v}$ (entrada)'), color: 'var(--viz-7)', kind: 'arrow' },
                { label: '$\\mat{A}\\vb{v}$', color: 'var(--viz-5)', kind: 'arrow' },
                { label: '$(\\vb{u}\\T\\mat{A}\\vb{v})\\,\\vb{u}$', color: 'var(--viz-3)', kind: 'arrow' },
              ]}
            />
          </div>
          <Plot x={[-lim, lim]} y={[-lim, lim]} grid axes ariaLabel={en ? "Geometry of v, Av and the projection onto u" : "Geometría: v, Av y su proyección sobre u"}>
            <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} color="var(--ink-3)" width={1.25} />
            <Parametric f={(t) => [A[0][0] * Math.cos(t) + A[0][1] * Math.sin(t), A[1][0] * Math.cos(t) + A[1][1] * Math.sin(t)]} color="var(--viz-1)" width={1.5} opacity={0.6} />
            <InfiniteLine point={[0, 0]} direction={u} color="var(--viz-3)" width={1.25} dashed />
            <Segment from={Av} to={projP} color="var(--ink-3)" width={1} dashed />
            <Arrow to={projP} color="var(--viz-3)" width={2.5} />
            <Arrow to={Av} color="var(--viz-5)" width={2.25} label="\mat{A}\vb{v}" />
            <Arrow to={v} color="var(--viz-7)" width={2.25} />
            {showSvd && <Arrow to={[s[0] * U[0][0], s[0] * U[1][0]]} color="var(--ink-2)" width={1.25} dashed label="\sigma_1\vb{u}_1" />}
            <Draggable value={v} onChange={(q) => setPh(ang(q[1] < 0 || (q[1] === 0 && q[0] < 0) ? [-q[0], -q[1]] : q))} constrain={(q) => { const n = Math.hypot(q[0], q[1]) || 1; return [q[0] / n, q[1] / n]; }} color="var(--viz-7)" r={6} label="\vb{v}" name="vector v" />
            <Draggable value={[1.0 * u[0] * lim * 0.85, 1.0 * u[1] * lim * 0.85]} onChange={(q) => setTh(ang(q))} constrain={(q) => { const n = Math.hypot(q[0], q[1]) || 1; return [(q[0] / n) * lim * 0.85, (q[1] / n) * lim * 0.85]; }} color="var(--viz-3)" r={6} label="\vb{u}" name={en ? "direction u" : "dirección u"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginBottom: 6, lineHeight: 1.35 }}>
            <RichText text={en ? "Captured energy as a function of $\\vb{v}$ angle $\\varphi$ (horizontal) and $\\vb{u}$ angle $\\theta$ (vertical), in degrees." : "Energía capturada según el ángulo $\\varphi$ de $\\vb{v}$ (horizontal) y el ángulo $\\theta$ de $\\vb{u}$ (vertical), en grados."} />
          </div>
          <Plot x={[0, 180]} y={[0, 180]} grid={false} axes ticks equal xStep={45} yStep={45} xLabel={en ? "φ (degrees)" : "φ (grados)"} yLabel={en ? "θ (degrees)" : "θ (grados)"} margin={{ left: 34, bottom: 30 }} ariaLabel={en ? "Map of energy captured by s·u·vᵀ" : "Mapa de la energía capturada por s·u·vᵀ"}>
            <HeatmapImage f={g} color={color} resolution={120} />
            <Contours f={g} levels={levels} color="var(--viz-surface)" width={0.9} resolution={90} />
            {trailPieces.map((seg, i) => (
              <Curve key={i} points={seg} color="var(--viz-5)" width={2} />
            ))}
            {showSvd && (
              <>
                <PointMark at={[v1, u1]} color="var(--viz-2)" r={6} label={en ? "\\text{max: }(\\vb{v}_1, \\vb{u}_1)" : "\\text{máx: }(\\vb{v}_1, \\vb{u}_1)"} labelOffset={v1 > 120 ? [-118, -14] : [10, -12]} />
                <PointMark at={[v2, u2]} color="var(--viz-2)" r={5} hollow label={en ? "\\text{saddle: }(\\vb{v}_2, \\vb{u}_2)" : "\\text{silla: }(\\vb{v}_2, \\vb{u}_2)"} labelOffset={v2 > 120 ? [-122, -14] : [10, -12]} />
              </>
            )}
            <Draggable value={[ph, th]} onChange={(q) => { setClimb(false); setPh(wrap180(q[0])); setTh(wrap180(q[1])); }} constrain={(q) => [Math.max(0, Math.min(179.9, q[0])), Math.max(0, Math.min(179.9, q[1]))]} color="var(--viz-5)" r={7} name={en ? "angle pair" : "par de ángulos"} />
          </Plot>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, paddingLeft: 34, fontSize: '0.74rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>
            <span>0 %</span>
            <span
              aria-hidden="true"
              style={{ flex: 1, height: 8, borderRadius: 4, background: `linear-gradient(to right, ${Array.from({ length: 11 }, (_, i) => color(i / 10)).join(', ')})` }}
            />
            <span>{en ? '100% of energy' : '100 % de la energía'}</span>
          </div>
        </div>
      </div>
    </Widget>
  );
}
