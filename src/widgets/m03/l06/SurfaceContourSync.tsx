import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Segment,
  Draggable,
  Contours,
  PointMark,
  Readout,
  Segmented,
  Toggle,
  ControlGroup,
  Legend,
  LiveTex,
  Callout,
  RichText,
  useThemeTokens,
  num,
  ROLE,
  type Vec2,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Surface, Curve3D, Arrow3D, Points3D } from '@/widgets/kit/Scene3D';
import { LANDSCAPES, levelPolylines, distanceToLevel, useMounted, useElementWidth, perp, nrm, tn, DEG } from './lib';

/*
  Interactivo 1 de m03-l06: superficie y mapa de contornos sincronizados.
  Pregunta: ¿qué son las derivadas parciales en la superficie y qué es el gradiente en el mapa?
  El lector arrastra un punto p en el mapa de contornos. En la superficie ve los dos cortes por p (y = p₂ en naranja,
  x = p₁ en aguamarina) con sus rectas tangentes, cuyas pendientes son ∂f/∂x y ∂f/∂y; en el mapa ve el gradiente
  como suma de esas dos componentes, perpendicular a la curva de nivel de p, y comprueba que la distancia al siguiente
  contorno es aproximadamente Δc/‖∇f‖: donde los contornos se apiñan, el gradiente es largo.
*/

type Key = 'quad' | 'rosen' | 'logi';
const OPTS: { value: Key; label: string }[] = [
  { value: 'quad', label: 'Cuadrática' },
  { value: 'rosen', label: 'Rosenbrock' },
  { value: 'logi', label: 'Logística' },
];

export default function SurfaceContourSync({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 720 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('quad');
  const L = LANDSCAPES.find((l) => l.key === key)!;
  const [p, setP] = useState<Vec2>(L.p0);
  const [showSlices, setShowSlices] = useState(true);
  const [showLevel, setShowLevel] = useState(true);
  const [ref, w] = useElementWidth<HTMLDivElement>(720);
  const narrow = w < 640;
  const tk = useThemeTokens();

  const choose = (k: Key) => {
    setKey(k);
    setP(LANDSCAPES.find((l) => l.key === k)!.p0);
  };

  const { f, grad } = L;
  const fp = f(p[0], p[1]);
  const g = grad(p[0], p[1]);
  const gn = nrm(g);
  const ghat: Vec2 = gn > 1e-12 ? [g[0] / gn, g[1] / gn] : [1, 0];

  // niveles uniformes: c0, c0 + dc, ...
  const { levels, fmin, fmax } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    const N = 60;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        const v = L.f(L.x[0] + ((L.x[1] - L.x[0]) * i) / N, L.y[0] + ((L.y[1] - L.y[0]) * j) / N);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    const lv: number[] = [];
    for (let c = L.c0; c < hi && lv.length < 60; c += L.dc) lv.push(Math.round(c * 1e6) / 1e6);
    return { levels: lv, fmin: lo, fmax: hi };
  }, [L]);

  // siguiente contorno por encima de f(p), a lo largo del gradiente
  const nextLevel = levels.find((c) => c > fp + 1e-9);
  const measured = nextLevel !== undefined && gn > 1e-9 ? distanceToLevel(f, p, ghat, nextLevel, (L.x[1] - L.x[0]) * 1.5) : null;
  const predicted = nextLevel !== undefined && gn > 1e-9 ? (nextLevel - fp) / gn : null;

  // ---- escena 3D: el dominio se lleva a [-2, 2]² y la altura a [0, 2.2]
  const cx = (L.x[0] + L.x[1]) / 2;
  const cy = (L.y[0] + L.y[1]) / 2;
  const S = 4 / (L.x[1] - L.x[0]);
  const Zs = 2.2 / (fmax - fmin);
  const toScene = (x: number, y: number, z: number): Vec3 => [(x - cx) * S, (y - cy) * S, (z - fmin) * Zs];
  const fScene = useMemo(() => (X: number, Y: number) => (L.f(X / S + cx, Y / S + cy) - fmin) * Zs, [L, S, cx, cy, fmin, Zs]);

  const N = 90;
  const sliceX: Vec3[] = Array.from({ length: N + 1 }, (_, i) => {
    const x = L.x[0] + ((L.x[1] - L.x[0]) * i) / N;
    const v = toScene(x, p[1], f(x, p[1]));
    return [v[0], v[1], v[2] + 0.012];
  });
  const sliceY: Vec3[] = Array.from({ length: N + 1 }, (_, i) => {
    const y = L.y[0] + ((L.y[1] - L.y[0]) * i) / N;
    const v = toScene(p[0], y, f(p[0], y));
    return [v[0], v[1], v[2] + 0.012];
  });
  const P3 = toScene(p[0], p[1], fp);
  const tangent = (d: Vec3, len = 0.75): Vec3[] => {
    const n = Math.hypot(...d);
    const u: Vec3 = [(d[0] / n) * len, (d[1] / n) * len, (d[2] / n) * len];
    return [
      [P3[0] - u[0], P3[1] - u[1], P3[2] - u[2] + 0.02],
      [P3[0] + u[0], P3[1] + u[1], P3[2] + u[2] + 0.02],
    ];
  };
  const tanX = tangent([S, 0, Zs * g[0]]);
  const tanY = tangent([0, S, Zs * g[1]]);

  const level = useMemo(() => levelPolylines(f, L.x, L.y, fp, 110), [f, L, fp]);
  const level3D = level.map((pl) => pl.map(([x, y]) => toScene(x, y, fp)).map((v) => [v[0], v[1], v[2] + 0.015] as Vec3));
  const levelFloor = level.map((pl) => pl.map(([x, y]) => [(x - cx) * S, (y - cy) * S, 0.004] as Vec3));

  const arrowTip: Vec2 = [p[0] + L.arrow * g[0], p[1] + L.arrow * g[1]];
  const tip3 = toScene(arrowTip[0], arrowTip[1], fmin);

  // ángulo medido entre ∇f y el segmento de la curva de nivel (calculada por d3-contour) más cercano a p
  const measuredAngle = useMemo(() => {
    let best = Infinity;
    let t: Vec2 | null = null;
    for (const pl of level)
      for (let i = 0; i + 1 < pl.length; i++) {
        const m: Vec2 = [(pl[i][0] + pl[i + 1][0]) / 2, (pl[i][1] + pl[i + 1][1]) / 2];
        const d = Math.hypot(m[0] - p[0], m[1] - p[1]);
        if (d < best) {
          best = d;
          t = [pl[i + 1][0] - pl[i][0], pl[i + 1][1] - pl[i][1]];
        }
      }
    if (!t || gn < 1e-6) return null;
    const c = Math.abs(t[0] * ghat[0] + t[1] * ghat[1]) / (Math.hypot(t[0], t[1]) || 1);
    return Math.acos(Math.min(1, c)) * DEG;
  }, [level, p, gn, ghat[0], ghat[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- mapa 2D
  const tanDir = perp(ghat);
  const tlen = (L.x[1] - L.x[0]) * 0.16;
  const plotH = narrow ? 330 : 380;
  const inside = (q: Vec2): Vec2 => [Math.min(L.x[1], Math.max(L.x[0], q[0])), Math.min(L.y[1], Math.max(L.y[0], q[1]))];

  const cam: Vec3 = narrow ? [4.4, -6.2, 4.6] : [4.6, -5.8, 4.2];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setP(L.p0);
        setShowSlices(true);
        setShowLevel(true);
      }}
      hint={en ? 'Drag point $\\vb{p}$ on the contour map; rotate the surface by dragging it. Where contours crowd together, $\\grad f$ lengthens.' : 'Arrastra el punto $\\vb{p}$ en el mapa de contornos; gira la superficie arrastrándola. Donde se apiñan los contornos, $\\grad f$ se alarga.'}
      controls={
        <>
          <Segmented label={en ? 'Function' : 'Función'} options={en ? OPTS.map((o) => ({ ...o, label: o.label.replace('Cuadrática', 'Quadratic').replace('Logística', 'Logistic') })) : OPTS} value={key} onChange={choose} />
          <ControlGroup title={en ? 'Show' : 'Mostrar'}>
            <Toggle label={en ? 'Slices and tangents' : 'Cortes y tangentes'} checked={showSlices} onChange={setShowSlices} />
            <Toggle label={en ? 'Level curve through $\\vb{p}$' : 'Curva de nivel de $\\vb{p}$'} checked={showLevel} onChange={setShowLevel} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <LiveTex tex={L.tex} />
          <Readout label="$\vb{p}$" value={`(${num(p[0], 2)}, ${num(p[1], 2)})`} />
          <Readout label="$f(\vb{p})$" value={num(fp, 3)} />
          <Readout label={en ? '$\\partial f/\\partial x$ (orange slope)' : '$\\partial f/\\partial x$ (pendiente naranja)'} value={num(g[0], 3)} color={ROLE.e1} />
          <Readout label={en ? '$\\partial f/\\partial y$ (aqua slope)' : '$\\partial f/\\partial y$ (pendiente aguamarina)'} value={num(g[1], 3)} color={ROLE.e2} />
          <Readout label="$\norm{\grad f(\vb{p})}$" value={num(gn, 3)} emphasis />
          {measuredAngle !== null && <Readout label={en ? 'Measured angle between $\\grad f$ and level curve' : 'Ángulo medido entre $\\grad f$ y la curva de nivel'} value={`${num(measuredAngle, 1)}°`} />}
          {measured !== null && predicted !== null && (
            <>
              <Readout label={en ? 'Measured distance to next contour' : 'Distancia al siguiente contorno, medida'} value={num(measured, 3)} />
              <Readout label={en ? 'Prediction $\\Delta c/\\norm{\\grad f}$' : 'Predicción $\\Delta c/\\norm{\\grad f}$'} value={num(predicted, 3)} />
            </>
          )}
          {gn < 1e-3 && (
            <Callout tone="info">
              <RichText text={en ? 'Zero gradient: you are at a critical point. The level curve degenerates and there is no ascent direction.' : 'Gradiente nulo: estás en un punto crítico. La curva de nivel degenera y no hay dirección de ascenso.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Scene3D height={narrow ? 320 : 380} extent={2} camera={cam} axes={false} ariaLabel={en ? 'Surface z = f(x, y) with slices through p' : 'Superficie z = f(x, y) con los cortes por el punto p'}>
            <Surface f={fScene} x={[-2, 2]} y={[-2, 2]} resolution={84} opacity={0.82} />
            {showSlices && (
              <>
                <Curve3D points={sliceX} color={tk.viz[1]} width={2.6} />
                <Curve3D points={sliceY} color={tk.viz[2]} width={2.6} />
                <Curve3D points={tanX} color={tk.viz[1]} width={4} />
                <Curve3D points={tanY} color={tk.viz[2]} width={4} />
              </>
            )}
            {showLevel &&
              level3D.map((pl, i) => <Curve3D key={`l${i}`} points={pl} color={tk.accent} width={2.4} />)}
            {showLevel && levelFloor.map((pl, i) => <Curve3D key={`f${i}`} points={pl} color={tk.ink3} width={1.4} />)}
            <Curve3D points={[[P3[0], P3[1], 0], P3]} color={tk.ink3} width={1.2} />
            {gn > 1e-6 && <Arrow3D from={[P3[0], P3[1], 0.01]} to={[tip3[0], tip3[1], 0.01]} color={tk.viz[0]} width={0.03} />}
            <Points3D points={[P3]} color={tk.ink} size={0.06} />
          </Scene3D>
          <div style={{ padding: '6px 2px 0' }}>
            <Legend
              items={[
                { label: en ? 'slice $y = p_2$ and tangent' : 'corte $y = p_2$ y su tangente', color: ROLE.e1, kind: 'line' },
                { label: en ? 'slice $x = p_1$ and tangent' : 'corte $x = p_1$ y su tangente', color: ROLE.e2, kind: 'line' },
                { label: en ? 'level curve through $\\vb{p}$' : 'curva de nivel de $\\vb{p}$', color: 'var(--accent)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={L.x} y={L.y} height={plotH} grid={false} ticks={!narrow} ariaLabel={en ? 'Contour map with gradient at p' : 'Mapa de contornos con el gradiente en p'}>
            <Contours f={f} levels={levels} color="var(--ink-3)" width={0.9} resolution={140} />
            {showSlices && (
              <>
                <Segment from={[L.x[0], p[1]]} to={[L.x[1], p[1]]} color={ROLE.e1} width={1} opacity={0.45} dashed />
                <Segment from={[p[0], L.y[0]]} to={[p[0], L.y[1]]} color={ROLE.e2} width={1} opacity={0.45} dashed />
              </>
            )}
            {showLevel && gn > 1e-3 && <Contours f={f} levels={[fp]} color="var(--accent)" width={2.4} resolution={160} />}
            {showLevel && gn > 1e-3 && (
              <Segment from={[p[0] - tanDir[0] * tlen, p[1] - tanDir[1] * tlen]} to={[p[0] + tanDir[0] * tlen, p[1] + tanDir[1] * tlen]} color="var(--accent)" width={1.5} dashed />
            )}
            {L.min && <PointMark at={L.min} color="var(--ink-2)" r={4} hollow />}
            {showSlices && gn > 1e-6 && (
              <>
                <Arrow from={p} to={[p[0] + L.arrow * g[0], p[1]]} color={ROLE.e1} width={2} headSize={8} />
                <Arrow from={[p[0] + L.arrow * g[0], p[1]]} to={arrowTip} color={ROLE.e2} width={2} headSize={8} />
              </>
            )}
            {gn > 1e-6 && <Arrow from={p} to={arrowTip} color={ROLE.u} width={2.8} label="\grad f" labelOffset={g[0] >= 0 ? [8, -16] : [-38, -16]} />}
            <Draggable value={p} onChange={(q) => setP(inside(q))} color="var(--ink)" r={7} label="\vb{p}" labelOffset={[-22, 14]} name={en ? 'point p' : 'punto p'} />
          </Plot>
          <div style={{ padding: '6px 2px 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
            <RichText
              text={en ? `Contours every $\\Delta c = ${tn(L.dc, L.dc < 1 ? 1 : 0)}$. Arrow: $${tn(L.arrow, L.arrow < 0.1 ? 3 : 2)}\\,\\grad f$, sum of orange and aqua components.` : `Contornos cada $\\Delta c = ${tn(L.dc, L.dc < 1 ? 1 : 0)}$. Flecha: $${tn(L.arrow, L.arrow < 0.1 ? 3 : 2)}\\,\\grad f$, suma de sus componentes naranja y aguamarina.`}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
