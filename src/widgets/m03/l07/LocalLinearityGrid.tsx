import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  Polygon,
  PointMark,
  Draggable,
  Slider,
  Segmented,
  Toggle,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  ROLE,
  useNarrow,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { polarMap, squareMap, waveMap, layerMap, pullBack, signedArea, det, mv, texM, sci, fmtSigned, type PlaneMap } from './lib';

/*
  Interactivo 1 de m03-l07: la malla que se vuelve lineal.
  Pregunta: ¿qué quiere decir que una aplicación no lineal «es lineal de cerca»?
  A la izquierda, la imagen global de una malla por f; el cuadrado Q de lado 2ρ alrededor de a va en magenta.
  A la derecha, una lupa que reescala la imagen de Q por 1/ρ: al reducir ρ, la malla curva se confunde con la
  malla de paralelogramos de J = Df(a), y el área con signo de f(Q) dividida por la de Q tiende a det J.
*/

type Key = 'polar' | 'square' | 'wave' | 'layer';
type Box = [[number, number], [number, number]];

interface Preset {
  label: string;
  box: Box;
  /** número de divisiones de la malla global en cada eje */
  div: [number, number];
  view: { x: [number, number]; y: [number, number] };
  viewNarrow?: { x: [number, number]; y: [number, number] };
  a0: Vec2;
  vars: [string, string];
}

const PRESETS: Record<Key, Preset> = {
  polar: { label: 'Polares', box: [[0.25, 2.25], [-Math.PI, Math.PI]], div: [8, 24], view: { x: [-2.5, 2.5], y: [-2.45, 2.45] }, a0: [1.2, 0.7], vars: ['r', '\\theta'] },
  square: { label: '$z^2$', box: [[0.3, 1.5], [-1, 1]], div: [6, 10], view: { x: [-1.25, 2.4], y: [-3.15, 3.15] }, a0: [1, 0.4], vars: ['x', 'y'] },
  wave: { label: 'Ondulación', box: [[-3, 3], [-3, 3]], div: [12, 12], view: { x: [-4.7, 4.7], y: [-4.6, 4.6] }, a0: [0.9, 0.5], vars: ['x', 'y'] },
  layer: { label: '$\\tanh(\\mat{W}\\vb{x} + \\vb{b})$', box: [[-2.5, 2.5], [-2.5, 2.5]], div: [10, 10], view: { x: [-1.15, 1.15], y: [-1.12, 1.12] }, a0: [0.3, -0.2], vars: ['x', 'y'] },
};

const POS = 'var(--viz-1)';
const NEG = 'var(--viz-8)';
const QCOL = ROLE.w;
const LOG_RHO0 = -0.22; // literal: Math.log10 puede diferir en el último bit entre Node y el navegador (hidratación)
const LUPA_N = 4; // líneas de la lupa a cada lado del centro

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Borde del rectángulo [u0, u1] × [v0, v1] muestreado (antihorario). */
function rectBoundary(u0: number, u1: number, v0: number, v1: number, k = 6): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < k; i++) pts.push([lerp(u0, u1, i / k), v0]);
  for (let i = 0; i < k; i++) pts.push([u1, lerp(v0, v1, i / k)]);
  for (let i = 0; i < k; i++) pts.push([lerp(u1, u0, i / k), v1]);
  for (let i = 0; i < k; i++) pts.push([u0, lerp(v1, v0, i / k)]);
  return pts;
}

export default function LocalLinearityGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('wave');
  const [A, setA] = useState(0.9);
  const [a, setAPoint] = useState<Vec2>(PRESETS.wave.a0);
  const [logRho, setLogRho] = useState(LOG_RHO0);
  const [showLin, setShowLin] = useState(true);
  const narrow = useNarrow();

  const P = PRESETS[key];
  const map: PlaneMap = useMemo(() => (key === 'polar' ? polarMap : key === 'square' ? squareMap : key === 'wave' ? waveMap(A) : layerMap), [key, A]);
  const rho = 10 ** logRho;
  const J: Mat2 = map.J(a);
  const dJ = det(J);
  const fa = map.f(a);

  // malla global: líneas u = cte y v = cte, y celdas coloreadas por el signo de det J en su centro
  const global = useMemo(() => {
    const [[u0, u1], [v0, v1]] = P.box;
    const [nu, nv] = P.div;
    const lines: Vec2[][] = [];
    for (let i = 0; i <= nu; i++) {
      const u = lerp(u0, u1, i / nu);
      lines.push(Array.from({ length: 49 }, (_, k) => map.f([u, lerp(v0, v1, k / 48)])));
    }
    for (let j = 0; j <= nv; j++) {
      const v = lerp(v0, v1, j / nv);
      lines.push(Array.from({ length: 49 }, (_, k) => map.f([lerp(u0, u1, k / 48), v])));
    }
    const cells: { pts: Vec2[]; pos: boolean }[] = [];
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const ua = lerp(u0, u1, i / nu);
        const ub = lerp(u0, u1, (i + 1) / nu);
        const va = lerp(v0, v1, j / nv);
        const vb = lerp(v0, v1, (j + 1) / nv);
        cells.push({ pts: rectBoundary(ua, ub, va, vb, 3).map(map.f), pos: det(map.J([(ua + ub) / 2, (va + vb) / 2])) >= 0 });
      }
    return { lines, cells };
  }, [map, P]);

  // el cuadrado Q = a + [−ρ, ρ]² y su imagen
  const qBoundary = rectBoundary(a[0] - rho, a[0] + rho, a[1] - rho, a[1] + rho, 24);
  const fQ = qBoundary.map(map.f);
  const areaRatio = signedArea(fQ) / (4 * rho * rho);

  // lupa: φ(s) = (f(a + ρs) − f(a)) / ρ frente a J s, con s ∈ [−1, 1]²
  const phi = (s: Vec2): Vec2 => {
    const q = map.f([a[0] + rho * s[0], a[1] + rho * s[1]]);
    return [(q[0] - fa[0]) / rho, (q[1] - fa[1]) / rho];
  };
  const ticks = Array.from({ length: 2 * LUPA_N + 1 }, (_, i) => (i - LUPA_N) / LUPA_N);
  const curved: Vec2[][] = [];
  const linear: Vec2[][] = [];
  for (const c of ticks) {
    curved.push(Array.from({ length: 33 }, (_, k) => phi([c, lerp(-1, 1, k / 32)])));
    curved.push(Array.from({ length: 33 }, (_, k) => phi([lerp(-1, 1, k / 32), c])));
    linear.push([mv(J, [c, -1]), mv(J, [c, 1])]);
    linear.push([mv(J, [-1, c]), mv(J, [1, c])]);
  }
  const lupaCells: { pts: Vec2[]; pos: boolean }[] = [];
  for (let i = 0; i < 2 * LUPA_N; i++)
    for (let j = 0; j < 2 * LUPA_N; j++) {
      const sa = ticks[i];
      const sb = ticks[i + 1];
      const ta = ticks[j];
      const tb = ticks[j + 1];
      lupaCells.push({ pts: rectBoundary(sa, sb, ta, tb, 3).map(phi), pos: det(map.J([a[0] + (rho * (sa + sb)) / 2, a[1] + (rho * (ta + tb)) / 2])) >= 0 });
    }
  let mis = 0;
  for (const s of ticks) for (const t of ticks) {
    const p = phi([s, t]);
    const l = mv(J, [s, t]);
    mis = Math.max(mis, Math.hypot(p[0] - l[0], p[1] - l[1]));
  }
  let ext = 0.6;
  for (const c of curved) for (const p of c) ext = Math.max(ext, Math.abs(p[0]), Math.abs(p[1]));
  for (const c of linear) for (const p of c) ext = Math.max(ext, Math.abs(p[0]), Math.abs(p[1]));
  ext = Math.ceil(ext * 1.15 * 4) / 4;

  const nJ = Math.hypot(J[0][0], J[0][1], J[1][0], J[1][1]);
  const nearSing = Math.abs(dJ) < 0.04 * Math.max(nJ * nJ, 1e-9);
  const view = narrow && P.viewNarrow ? P.viewNarrow : P.view;

  const choose = (k: Key) => {
    setKey(k);
    setAPoint(PRESETS[k].a0);
  };

  const panelTitle = (t: string) => (
    <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', color: 'var(--ink)', padding: '0 0.25rem 0.3rem' }}>
      <RichText text={t} />
    </div>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag $f(\\vb{a})$ in the image and reduce $\\rho$: the magnifier no longer distinguishes the curved grid from the $\\mat{J}$ grid." : "Arrastra $f(\\vb{a})$ en la imagen y reduce $\\rho$: la lupa deja de distinguir la malla curva de la de $\\mat{J}$."}
      onReset={() => {
        setKey('wave');
        setA(0.9);
        setAPoint(PRESETS.wave.a0);
        setLogRho(LOG_RHO0);
        setShowLin(true);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Map" : "Aplicación"}
            value={key}
            onChange={choose}
            options={(Object.keys(PRESETS) as Key[]).map((k) => ({ value: k, label: en && k === 'polar' ? 'Polar' : en && k === 'wave' ? 'Ripple' : PRESETS[k].label }))}
          />
          <Slider label={en ? "Magnifier radius $\\rho$" : "Radio de la lupa $\\rho$"} value={logRho} min={-2.3} max={0} step={0.01} onChange={setLogRho} format={() => sci(rho, rho < 0.1 ? 3 : 2)} color={QCOL} />
          {key === 'wave' && <Slider label={en ? "Amplitude $A$" : "Amplitud $A$"} value={A} min={0} max={1.6} step={0.05} onChange={setA} format={(v) => v.toFixed(2)} />}
          <Toggle label={en ? "Linear grid $\\mat{J}\\vb{h}$" : "Malla lineal $\\mat{J}\\vb{h}$"} checked={showLin} onChange={setShowLin} color={ROLE.e1} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{J}(\\vb{a}) = ${texM(J)}`} caption={`$\\vb{a} = (${P.vars[0]}, ${P.vars[1]}) = (${a[0].toFixed(2)}, ${a[1].toFixed(2)})$`} />
          <Readout label="$\det \mat{J}(\vb{a})$" value={fmtSigned(dJ, 3)} emphasis />
          <Readout label={en ? "signed area of $f(Q)$ / area of $Q$" : "área con signo de $f(Q)$ / área de $Q$"} value={fmtSigned(areaRatio, 3)} color={QCOL} />
          <Readout label={en ? "magnified mismatch, $\\max \\norm{\\varphi - \\mat{J}\\vb{s}}$" : "desajuste en la lupa, $\\max \\norm{\\varphi - \\mat{J}\\vb{s}}$"} value={sci(mis, 3)} />
          {nearSing ? (
            <Callout tone="warn">
              <RichText text={en ? "$\\det \\mat{J} \\approx 0$: the grid folds here. The magnified parallelograms degenerate into segments and, nearby, distinct points map to the same place." : "$\\det \\mat{J} \\approx 0$: aquí la malla se pliega. Los paralelogramos de la lupa degeneran en segmentos y, cerca, puntos distintos van al mismo sitio."} />
            </Callout>
          ) : dJ < 0 ? (
            <Callout tone="info">
              <RichText text={en ? "$\\det \\mat{J} < 0$: the map reverses orientation here (red cells). The turn from $\\mat{J}\\vb{e}_1$ to $\\mat{J}\\vb{e}_2$ is clockwise." : "$\\det \\mat{J} < 0$: la aplicación invierte la orientación aquí (celdas rojas). El giro de $\\mat{J}\\vb{e}_1$ a $\\mat{J}\\vb{e}_2$ es horario."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {panelTitle(en ? 'Image of the grid under $f$' : 'Imagen de la malla por $f$')}
          <Plot x={view.x} y={view.y} ticks={!narrow} ariaLabel={en ? "Global image of the grid under f" : "Imagen global de la malla por f"}>
            {global.cells.map((c, i) => (
              <Polygon key={i} points={c.pts} fill={c.pos ? POS : NEG} fillOpacity={c.pos ? 0.08 : 0.2} stroke="none" width={0} />
            ))}
            {global.lines.map((l, i) => (
              <Curve key={i} points={l} color="var(--viz-1)" width={1} opacity={0.6} />
            ))}
            <Polygon points={fQ} fill={QCOL} fillOpacity={0.3} stroke={QCOL} width={1.75} />
            <PointMark at={fa} r={3} color={QCOL} />
            <Draggable value={fa} onChange={(q) => setAPoint(pullBack(map, a, q, P.box))} color={QCOL} r={6} label="f(\vb{a})" labelOffset={[10, -16]} name={en ? "image of point a" : "imagen del punto a"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          {panelTitle(en ? `Magnifier: $f(Q)$ rescaled by $1/\\rho$` : `Lupa: $f(Q)$ reescalada por $1/\\rho$`)}
          <Plot x={[-ext, ext]} y={[-ext, ext]} ticks={false} ariaLabel={en ? "Magnifier: rescaled image of square Q" : "Lupa: imagen del cuadrado Q reescalada"}>
            {lupaCells.map((c, i) => (
              <Polygon key={i} points={c.pts} fill={c.pos ? POS : NEG} fillOpacity={c.pos ? 0.1 : 0.24} stroke="none" width={0} />
            ))}
            {curved.map((l, i) => (
              <Curve key={i} points={l} color="var(--viz-1)" width={i === 2 * LUPA_N || i === 2 * LUPA_N + 1 ? 2 : 1.25} />
            ))}
            {showLin && linear.map((l, i) => <Curve key={i} points={l} color={ROLE.e1} width={1.25} dashed opacity={0.95} />)}
            <Arrow to={col0(J)} color={ROLE.e1} width={2.5} label="\mat{J}\vb{e}_1" labelOffset={labelOff(col0(J))} />
            <Arrow to={col1(J)} color={ROLE.e2} width={2.5} label="\mat{J}\vb{e}_2" labelOffset={labelOff(col1(J))} />
            <PointMark at={[0, 0]} r={3.5} color={QCOL} />
          </Plot>
        </div>
      </div>
      <div style={{ padding: '0.5rem 0.25rem 0' }}>
        <Legend
          items={[
            { label: en ? '$f$ grid (curved)' : 'malla $f$ (curva)', color: 'var(--viz-1)', kind: 'line' },
            ...(showLin ? [{ label: en ? 'linear grid $\\mat{J}\\vb{h}$' : 'malla lineal $\\mat{J}\\vb{h}$', color: ROLE.e1, kind: 'dash' as const }] : []),
            { label: en ? '$Q = \\vb{a} + [-\\rho, \\rho]^2$ and its image' : '$Q = \\vb{a} + [-\\rho, \\rho]^2$ y su imagen', color: QCOL, kind: 'area' as const },
            { label: '$\\det \\mat{J} > 0$', color: POS, kind: 'area' as const },
            { label: '$\\det \\mat{J} < 0$', color: NEG, kind: 'area' as const },
          ]}
        />
      </div>
    </Widget>
  );
}

const col0 = (J: Mat2): Vec2 => [J[0][0], J[1][0]];
const col1 = (J: Mat2): Vec2 => [J[0][1], J[1][1]];
function labelOff(v: Vec2): Vec2 {
  const n = Math.hypot(v[0], v[1]);
  if (n < 1e-9) return [10, -10];
  return [(v[0] / n) * 22 - 10, (-v[1] / n) * 18 - 8];
}
