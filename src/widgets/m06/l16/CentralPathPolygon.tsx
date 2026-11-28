import { useCallback, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Polygon,
  Segment,
  Curve,
  Contours,
  Arrow,
  PointMark,
  Draggable,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { convexHull, polyFromVerts, barrierObj, barrierObjExt, center2, centralPath, optimalVertex, slacks, fnum, PlotText } from './lib';

/*
  Interactivo 1 de m06-l16: el camino central.
  Pregunta: ¿qué punto elige la barrera para cada t, y por qué ese punto certifica una cota de subóptimo m/t?
  LP 2D: min cᵀx s.a. aᵢᵀx ≤ bᵢ (las aristas de un polígono que se edita arrastrando los vértices). El deslizador
  mueve t en escala logarítmica; x*(t) minimiza t·cᵀx − Σ log(bᵢ − aᵢᵀx) y recorre el camino central desde el centro
  analítico hasta el vértice óptimo. Las curvas de nivel de la barrera se deforman en vivo. Con «Fuerzas» se ve el
  equilibrio t·c + Σ aᵢ/sᵢ = 0; con «Repetir una restricción» se comprueba que el camino depende de la descripción del
  poliedro y no solo del conjunto.
*/

const START: Vec2[] = [
  [0.3, 0.4],
  [3.4, 0.2],
  [4.0, 1.9],
  [2.6, 3.0],
  [0.5, 2.4],
];
const C_DIR0: Vec2 = [0.55, 1]; // dirección de −c (hacia donde se quiere ir)
const LOG_T0 = Math.log10(2);
const GRID = Array.from({ length: 141 }, (_, i) => -3 + i * 0.05); // log10 t de −3 a 4
const WIN = { x: [-1.35, 4.6] as [number, number], y: [-0.6, 3.6] as [number, number] };
const COMPASS: Vec2 = [-0.8, 2.75];
const COMPASS_R = 0.5;
const LEVELS = [0.08, 0.35, 0.9, 1.8, 3, 4.6, 6.8];
const REPEAT = 10;

const unit = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / n, v[1] / n];
};
const clampWin = (p: Vec2): Vec2 => [Math.max(-0.15, Math.min(4.4, p[0])), Math.max(-0.4, Math.min(3.4, p[1]))];

export default function CentralPathPolygon({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [pts, setPts] = useState<Vec2[]>(START);
  const [dirC, setDirC] = useState<Vec2>(unit(C_DIR0));
  const [logT, setLogT] = useState(LOG_T0);
  const [showLevels, setShowLevels] = useState(true);
  const [showForces, setShowForces] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const narrow = useNarrow();

  const c: Vec2 = [-dirC[0], -dirC[1]];
  const t = Number((10 ** logT).toPrecision(6));

  const P = useMemo(() => {
    const h = convexHull(pts).map((i) => pts[i]);
    const base = polyFromVerts(h);
    return repeat ? { ...base, w: base.w.map((w, i) => (i === 0 ? REPEAT : w)) } : base;
  }, [pts, repeat]);
  const mEff = P.w.reduce((s, w) => s + w, 0);

  const path = useMemo(() => centralPath(P, c, GRID), [P, c[0], c[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const opt = useMemo(() => optimalVertex(P, c), [P, c[0], c[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const xt = useMemo(() => {
    const j = Math.max(0, Math.min(GRID.length - 1, Math.round((logT - GRID[0]) / 0.05)));
    return center2(P, c, t, path.x[j]).x;
  }, [P, c[0], c[1], t, logT, path]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = slacks(P, xt);
  const lam = s.map((si, i) => P.w[i] / (t * si));
  const subopt = c[0] * xt[0] + c[1] * xt[1] - opt.p;
  const bound = mEff / t;
  const fStar = barrierObj(P, c, t, xt);
  let nf0 = t * c[0];
  let nf1 = t * c[1];
  P.A.forEach((a, i) => {
    nf0 += (P.w[i] * a[0]) / s[i];
    nf1 += (P.w[i] * a[1]) / s[i];
  });
  const netForce = Math.hypot(nf0, nf1);

  const fRel = useCallback(
    (a: number, b: number) => {
      const v = barrierObjExt(P, c, t, [a, b]) - fStar;
      return Math.min(v, 60);
    },
    [P, c[0], c[1], t, fStar], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const pathPts: Vec2[] = [path.xc, ...path.x.map((p) => [p[0], p[1]] as Vec2)];

  // fuerzas en x*(t): −t·c (objetivo) y −wᵢ aᵢ/sᵢ (cada restricción empuja hacia dentro); se dibujan a escala común
  const k = 0.9 / t;
  const forces = P.A.map((a, i) => {
    const f: Vec2 = [(-k * P.w[i] * a[0]) / s[i], (-k * P.w[i] * a[1]) / s[i]];
    const L = Math.hypot(f[0], f[1]);
    const cap = 2.2;
    return L > cap ? ([(f[0] * cap) / L, (f[1] * cap) / L] as Vec2) : f;
  });

  const reset = () => {
    setPts(START);
    setDirC(unit(C_DIR0));
    setLogT(LOG_T0);
    setShowLevels(true);
    setShowForces(false);
    setRepeat(false);
  };

  const movePoint = (i: number, p: Vec2) => {
    const next = pts.map((q, j) => (j === i ? clampWin(p) : q));
    const h = convexHull(next);
    // se rechazan polígonos degenerados (menos de tres vértices o área casi nula)
    if (h.length < 3) return;
    let area = 0;
    for (let j = 0; j < h.length; j++) {
      const u = next[h[j]];
      const v = next[h[(j + 1) % h.length]];
      area += u[0] * v[1] - u[1] * v[0];
    }
    if (area / 2 < 0.4) return;
    setPts(next);
  };

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (repeat) {
    tone = 'warn';
    msg = en ? `The highlighted edge counts ${REPEAT} times in the barrier: the feasible set is unchanged, but the analytic center moves away from it, the path changes, and the bound becomes $${mEff}/t$.` : `La arista resaltada cuenta ${REPEAT} veces en la barrera: el conjunto factible no cambia, pero el centro analítico se aleja de ella, el camino es otro y la cota pasa a $${mEff}/t$.`;
  } else if (logT < -0.5) {
    msg = en ? 'At small $t$ the barrier dominates: $\\vb{x}^\\star(t)$ is near the analytic center, far from every edge, and the $m/t$ bound is huge.' : 'Con $t$ pequeño manda la barrera: $\\vb{x}^\\star(t)$ está cerca del centro analítico, lejos de todas las aristas, y la cota $m/t$ es enorme.';
  } else if (logT < 1.2) {
    msg = en ? 'As $t$ grows the objective gains weight and $\\vb{x}^\\star(t)$ approaches the optimal vertex without touching the boundary.' : 'Al crecer $t$ el objetivo gana peso y $\\vb{x}^\\star(t)$ avanza hacia el vértice óptimo sin tocar nunca la frontera.';
  } else {
    tone = 'good';
    msg = en ? `At large $t$ the barrier matters only within distance $\\sim 1/t$ of active edges. Actual suboptimality behaves like $n/t = 2/t$: $t\\,(\\vb{c}\\T\\vb{x}^\\star - p^\\star) = ${fnum(t * subopt, 3)}$.` : `Con $t$ grande la barrera solo pesa a distancia $\\sim 1/t$ de las aristas activas. El subóptimo real se comporta como $n/t = 2/t$: $t\\,(\\vb{c}\\T\\vb{x}^\\star - p^\\star) = ${fnum(t * subopt, 3)}$.`;
  }

  const plotH = narrow ? 300 : 420;
  const tip: Vec2 = [COMPASS[0] + COMPASS_R * dirC[0], COMPASS[1] + COMPASS_R * dirC[1]];

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Move $t$ and watch $\\vb{x}^\\star(t)$ advance. Drag vertices to change the polygon and the corner arrow to change $-\\vb{c}$." : "Mueve $t$ y mira avanzar $\\vb{x}^\\star(t)$. Arrastra los vértices para cambiar el polígono y la flecha de la esquina para cambiar $-\\vb{c}$."}
      controls={
        <>
          <Slider label="$\log_{10} t$" value={logT} min={-1.5} max={3} step={0.01} onChange={setLogT} format={(v) => `t = ${fnum(10 ** v, 3)}`} color="var(--viz-2)" />
          <Toggle label={en ? "Barrier contours" : "Curvas de nivel de la barrera"} checked={showLevels} onChange={setShowLevels} color="var(--viz-7)" />
          <Toggle label={en ? "Forces at $\\vb{x}^\\star(t)$" : "Fuerzas en $\\vb{x}^\\star(t)$"} checked={showForces} onChange={setShowForces} color="var(--viz-3)" />
          <Toggle label={en ? `Repeat a constraint ${REPEAT} times` : `Repetir ${REPEAT} veces una restricción`} checked={repeat} onChange={setRepeat} color="var(--viz-4)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Constraints $m$" : "Restricciones $m$"} value={repeat ? en ? `${P.b.length} distinct, ${mEff} in the barrier` : `${P.b.length} distintas, ${mEff} en la barrera` : String(P.b.length)} />
          <Readout label={en ? "Bound $m/t$" : "Cota $m/t$"} value={fnum(bound, 3)} emphasis />
          <Readout label={en ? "Suboptimality $\\vb{c}\\T\\vb{x}^\\star(t) - p^\\star$" : "Subóptimo $\\vb{c}\\T\\vb{x}^\\star(t) - p^\\star$"} value={fnum(subopt, 3)} />
          <Readout label={en ? "Dual gap $\\sum_i \\lambda_i s_i$" : "Gap dual $\\sum_i \\lambda_i s_i$"} value={fnum(lam.reduce((acc, l, i) => acc + l * s[i], 0), 3)} />
          <Readout label={en ? "Minimum slack" : "Holgura mínima"} value={fnum(Math.min(...s), 3)} />
          <Readout label={en ? "Net force at $\\vb{x}^\\star(t)$" : "Fuerza neta en $\\vb{x}^\\star(t)$"} value={fnum(netForce, 2)} />
          <div style={{ font: '0.8rem/1.5 var(--font-mono)', color: 'var(--ink-2)', minWidth: 0, overflowWrap: 'anywhere' }}>
            <RichText text="$\lambda_i = w_i/(t s_i)$:" /> {lam.map((l) => fnum(l, 2)).join('  ')}
          </div>
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <Plot x={WIN.x} y={WIN.y} height={plotH} grid="major" ticks={!narrow} ariaLabel={en ? "Feasible polygon, barrier contours and central path" : "Polígono factible, curvas de nivel de la barrera y camino central"}>
        <Polygon points={P.verts} fill="var(--viz-1)" fillOpacity={0.07} stroke="var(--ink-3)" width={1.5} />
        {repeat && <Segment from={P.verts[0]} to={P.verts[1 % P.verts.length]} color="var(--viz-4)" width={5} opacity={0.85} />}
        {showLevels && <Contours f={fRel} levels={narrow ? LEVELS.slice(0, -1) : LEVELS} color="var(--viz-7)" width={1.1} resolution={narrow ? 90 : 120} />}
        <Curve points={pathPts} color="var(--viz-2)" width={2.6} />
        <Segment from={pathPts[pathPts.length - 1]} to={opt.v} color="var(--viz-2)" width={2.6} />
        <PointMark at={path.xc} color="var(--ink-2)" r={4.5} hollow />
        <PlotText at={path.xc} offset={[0, 16]}>{en ? 'analytic center' : 'centro analítico'}</PlotText>
        <PointMark at={opt.v} color="var(--ink-2)" r={6} hollow />
        {showForces && (
          <>
            {forces.map((f, i) => (
              <Arrow key={i} from={xt} to={[xt[0] + f[0], xt[1] + f[1]]} color="var(--viz-3)" width={2} />
            ))}
            <Arrow from={xt} to={[xt[0] + 0.9 * dirC[0], xt[1] + 0.9 * dirC[1]]} color="var(--viz-1)" width={2.6} />
          </>
        )}
        <PointMark at={xt} color="var(--viz-8)" r={6} />
        {pts.map((p, i) => (
          <Draggable key={i} value={p} onChange={(q) => movePoint(i, q)} color="var(--ink-2)" r={6} name={`${en ? 'polygon vertex' : 'vértice del polígono'} ${i + 1}`} />
        ))}
        <PointMark at={COMPASS} color="var(--viz-1)" r={3} />
        <Arrow from={COMPASS} to={tip} color="var(--viz-1)" width={2.4} />
        <Draggable
          value={tip}
          onChange={(p) => setDirC(unit([p[0] - COMPASS[0], p[1] - COMPASS[1]]))}
          constrain={(p) => {
            const u = unit([p[0] - COMPASS[0], p[1] - COMPASS[1]]);
            return [COMPASS[0] + COMPASS_R * u[0], COMPASS[1] + COMPASS_R * u[1]];
          }}
          color="var(--viz-1)"
          r={6}
          label="-\vb{c}"
          labelOffset={[10, -12]}
          name={en ? "direction of minus c" : "dirección de menos c"}
        />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'central path' : 'camino central', color: 'var(--viz-2)', kind: 'line' },
            { label: '$\\vb{x}^\\star(t)$', color: 'var(--viz-8)', kind: 'dot' },
            ...(showLevels ? [{ label: en ? 'contours of $t\\,\\vb{c}\\T\\vb{x} + \\phi(\\vb{x})$' : 'curvas de nivel de $t\\,\\vb{c}\\T\\vb{x} + \\phi(\\vb{x})$', color: 'var(--viz-7)', kind: 'line' as const }] : []),
            ...(showForces
              ? [
                  { label: en ? 'objective force $-t\\vb{c}$' : 'fuerza del objetivo $-t\\vb{c}$', color: 'var(--viz-1)', kind: 'arrow' as const },
                  { label: en ? 'constraint forces $-\\vb{a}_i/s_i$' : 'fuerzas de las restricciones $-\\vb{a}_i/s_i$', color: 'var(--viz-3)', kind: 'arrow' as const },
                ]
              : []),
            { label: en ? 'analytic center and optimal vertex' : 'centro analítico y vértice óptimo', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
