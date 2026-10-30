import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Polygon,
  Arrow,
  PointMark,
  Segment,
  Segmented,
  Toggle,
  Readout,
  Callout,
  Legend,
  LineChart,
  Player,
  useStepper,
  RichText,
  useNarrow,
  type Vec2,
  type Series,
} from '@/widgets/kit';
import {
  ClientOnly,
  Dots,
  PlotText,
  nmRun,
  compassRun,
  mckinnon,
  rosenbrock,
  rotatedQuad,
  MCK_SIMPLEX,
  NM_OP_LABEL,
  NM_OP_COLOR,
  windowLevels,
  windowAround,
  fnum,
  logTick,
  type Prob2,
  type NmOp,
} from './lib';

/*
  Interactivo 3 de m06-l22: el símplex que se arrastra.
  Pregunta: ¿qué hace Nelder-Mead en cada iteración y por qué puede fallar incluso en una función convexa y suave?
  Cada paso muestra el símplex anterior (discontinuo), los puntos de prueba (r, e, c), la operación aceptada con su
  color y el símplex nuevo. En la función de McKinnon, el símplex inicial de su artículo provoca una contracción
  interior tras otra: el símplex se encoge sobre (0, 0), donde ∇f = (0, 1). Con «Seguir el símplex» se ve que,
  a esa escala, las curvas de nivel son rectas horizontales y −∇f apunta hacia abajo, pero el símplex nunca lo explora.
  La búsqueda por patrones (compass search) desde el mismo punto sí llega al mínimo (0, −0.5).
*/

type Key = 'mck' | 'rosen' | 'quad';
type Method = 'nm' | 'compass';

const QUAD = rotatedQuad(12, 35);
const PROBS: Record<Key, Prob2> = { mck: mckinnon, rosen: rosenbrock, quad: QUAD };
const SIMPLEX: Record<Key, Vec2[]> = {
  mck: MCK_SIMPLEX,
  rosen: [
    [-1.2, 1],
    [-0.95, 1],
    [-1.2, 1.25],
  ],
  quad: [
    [-2.2, 1.6],
    [-1.8, 1.6],
    [-2.2, 2.0],
  ],
};
// en McKinnon, Δ₀ = 0.3 (con 0.5 el primer sondeo hacia abajo cae justo en el mínimo y no se ve nada)
const DELTA0: Record<Key, number> = { mck: 0.3, rosen: 0.25, quad: 0.5 };
const TEACH: Record<Method, number> = { nm: 8, compass: 12 };
const MAXIT = 160;
const C_GRAD = 'var(--viz-6)';
const OPS: NmOp[] = ['r', 'e', 'oc', 'ic', 's'];
const NM_OP_SHORT: Record<NmOp, string> = { inicio: 'inicio', r: 'reflexión', e: 'expansión', oc: 'contr. ext.', ic: 'contr. int.', s: 'encogimiento' };

/** el punto de la lista más alejado de a: extremo de la recta de búsqueda que pasa por el centroide */
const farthest = (a: Vec2, pts: Vec2[]) => pts.reduce((b, p) => (Math.hypot(p[0] - a[0], p[1] - a[1]) > Math.hypot(b[0] - a[0], b[1] - a[1]) ? p : b), pts[0]);

const diam = (S: Vec2[]) => Math.max(Math.hypot(S[1][0] - S[0][0], S[1][1] - S[0][1]), Math.hypot(S[2][0] - S[0][0], S[2][1] - S[0][1]), Math.hypot(S[2][0] - S[1][0], S[2][1] - S[1][1]));

function Inner() {
  const [key, setKey] = useState<Key>('mck');
  const [method, setMethod] = useState<Method>('nm');
  const [follow, setFollow] = useState(false);
  const narrow = useNarrow();
  const prob = PROBS[key];
  const gnorm = (p: Vec2) => Math.hypot(...prob.grad(p[0], p[1]));

  const nm = useMemo(() => nmRun(prob.f, SIMPLEX[key], MAXIT), [prob, key]);
  const cs = useMemo(() => compassRun(prob.f, SIMPLEX[key][0], DELTA0[key], MAXIT), [prob, key]);
  const total = method === 'nm' ? nm.length : cs.length;
  const stepper = useStepper(total, { interval: 420 });
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(Math.min(TEACH[method], total - 1));
  }, [key, method, total]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = Math.min(stepper.step, total - 1);

  // punto de referencia (mejor vértice o iterado) y geometría del paso actual
  const N = method === 'nm' ? nm[k] : null;
  const S = method === 'compass' ? cs[k] : null;
  const best: Vec2 = N ? N.S[0] : S!.x;
  const fbest = N ? N.F[0] : S!.fx;
  const scale = N ? diam(N.S) : S!.delta;

  const win = useMemo(() => {
    if (!follow) return { x: prob.x, y: prob.y };
    const pts: Vec2[] = N ? [...N.S, ...(N.prev ?? []), ...N.trials.map((t) => t.p)] : [S!.x, ...S!.polled, [S!.x[0] + S!.delta, S!.x[1] + S!.delta], [S!.x[0] - S!.delta, S!.x[1] - S!.delta]];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const c: Vec2 = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const h = Math.max(0.75 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), 1e-9);
    return windowAround(c, h, prob);
  }, [follow, prob, N, S]);
  const levels = useMemo(() => (follow ? windowLevels(prob.f, win.x, win.y, 12) : prob.levels), [follow, prob, win]);

  const series = useMemo(() => {
    const fstar = prob.fstar;
    if (method === 'nm') {
      const s: Series[] = [
        { name: 'f(mejor) − f*', points: nm.map((st, i) => [i, Math.max(st.F[0] - fstar, 1e-12)] as [number, number]), color: 'var(--viz-1)' },
        { name: 'diámetro del símplex', points: nm.map((st, i) => [i, Math.max(diam(st.S), 1e-12)] as [number, number]), color: 'var(--viz-2)' },
        { name: '‖∇f(mejor)‖', points: nm.map((st, i) => [i, Math.max(gnorm(st.S[0]), 1e-12)] as [number, number]), color: C_GRAD },
      ];
      return s;
    }
    const s: Series[] = [
      { name: 'f(x) − f*', points: cs.map((st, i) => [i, Math.max(st.fx - fstar, 1e-12)] as [number, number]), color: 'var(--viz-1)' },
      { name: 'Δ', points: cs.map((st, i) => [i, Math.max(st.delta, 1e-12)] as [number, number]), color: 'var(--viz-2)' },
      { name: '‖∇f(x)‖', points: cs.map((st, i) => [i, Math.max(gnorm(st.x), 1e-12)] as [number, number]), color: C_GRAD },
    ];
    return s;
  }, [method, nm, cs, prob]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const c: Record<NmOp, number> = { inicio: 0, r: 0, e: 0, oc: 0, ic: 0, s: 0 };
    for (let i = 1; i <= k && i < nm.length; i++) c[nm[i].op]++;
    return c;
  }, [nm, k]);

  const reset = () => {
    setKey('mck');
    setMethod('nm');
    setFollow(false);
  };

  // flecha −∇f en el mejor punto, con longitud fija en la ventana
  const gr = prob.grad(best[0], best[1]);
  const gn = Math.hypot(...gr) || 1;
  const L = 0.13 * (win.x[1] - win.x[0]);
  const tip: Vec2 = [best[0] - (L * gr[0]) / gn, best[1] - (L * gr[1]) / gn];

  const trail = N ? nm.slice(Math.max(0, k - 7), k).map((st) => st.S) : [];
  const csPath = S ? cs.slice(0, k + 1).map((st) => st.x) : [];

  const status = (() => {
    if (key === 'mck' && method === 'nm' && k >= 6)
      return { tone: 'warn' as const, text: `El símplex se encoge sobre $(0, 0)$ con contracciones interiores mientras $\\|\\nabla f\\| = ${fnum(gnorm(best), 3)}$: Nelder-Mead se detiene en un punto no estacionario de una función convexa y suave. Activa «Seguir el símplex» o prueba la búsqueda por patrones.` };
    if (key === 'mck' && method === 'compass' && k >= 6)
      return { tone: 'good' as const, text: 'La búsqueda por patrones solo reduce $\\Delta$ cuando ningún sondeo mejora, y eso obliga a $\\|\\nabla f\\|$ a ir a cero con $\\Delta$: llega al mínimo $(0, -0.5)$.' };
    if (method === 'compass' && key === 'rosen' && k >= 40)
      return { tone: 'info' as const, text: 'En el valle curvo de Rosenbrock, las direcciones fijas $\\pm\\vb{e}_i$ obligan a avanzar en escalera con pasos diminutos: segura, pero lenta.' };
    return null;
  })();

  const opNow: NmOp | null = N ? N.op : null;

  return (
    <Widget
      onReset={reset}
      hint="Avanza paso a paso y fíjate en qué punto de prueba se acepta. En McKinnon, activa «Seguir el símplex» y compara con la búsqueda por patrones."
      controls={
        <>
          <Segmented
            label="Función"
            value={key}
            options={[
              { value: 'mck', label: 'McKinnon' },
              { value: 'rosen', label: 'Rosenbrock' },
              { value: 'quad', label: 'Cuadrática' },
            ]}
            onChange={setKey}
          />
          <Segmented
            label="Método"
            value={method}
            options={[
              { value: 'nm', label: 'Nelder-Mead' },
              { value: 'compass', label: 'Búsqueda por patrones' },
            ]}
            onChange={setMethod}
          />
          <Player stepper={stepper} label={(s) => `iteración ${s}`} />
          <Toggle label={method === 'nm' ? 'Seguir el símplex (zoom)' : 'Seguir el iterado (zoom)'} checked={follow} onChange={setFollow} />
        </>
      }
      readouts={
        <>
          {N && <Readout label="Operación" value={NM_OP_SHORT[N.op]} color={NM_OP_COLOR[N.op]} emphasis />}
          {S && <Readout label="Sondeo" value={k === 0 ? 'punto inicial' : S.success ? 'éxito: se mueve' : 'fracaso: Δ ← Δ/2'} emphasis />}
          <Readout label="Evaluaciones de $f$" value={String(N ? N.evals : S!.evals)} />
          <Readout label="$f(\text{mejor}) - f^\star$" value={fnum(fbest - prob.fstar, 3)} />
          <Readout label={N ? 'Diámetro del símplex' : 'Tamaño de paso $\\Delta$'} value={fnum(scale, 3)} />
          <Readout label="$\|\nabla f(\text{mejor})\|$" value={fnum(gnorm(best), 3)} color={C_GRAD} />
          {N && <Readout label="Recuento (r, e, ce, ci, enc.)" value={OPS.map((o) => counts[o]).join(', ')} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={win.x} y={win.y} height={narrow ? 330 : 450} grid={false} ticks={!narrow && !follow} ariaLabel="Iteraciones de Nelder-Mead o de la búsqueda por patrones sobre las curvas de nivel">
        <g opacity={0.5}>
          <Contours f={prob.f} levels={levels} color="var(--ink-3)" width={1} resolution={narrow ? 120 : 160} />
        </g>
        {!follow && <PointMark at={prob.xstar} color="var(--ink-2)" r={4} hollow />}
        {N && (
          <>
            {trail.map((T, i) => (
              <Curve key={i} points={[...T, T[0]]} color="var(--ink-3)" width={1} opacity={0.25 + (0.35 * i) / Math.max(1, trail.length)} />
            ))}
            {N.prev && <Curve points={[...N.prev, N.prev[0]]} color="var(--ink-2)" width={1.25} dashed />}
            <Polygon points={N.S} fill={NM_OP_COLOR[N.op]} fillOpacity={0.16} stroke={NM_OP_COLOR[N.op]} width={2.25} />
            {N.centroid && N.prev && <Segment from={N.prev[2]} to={farthest(N.prev[2], [N.centroid, ...N.trials.map((t) => t.p)])} color="var(--ink-3)" width={1} dashed />}
            {N.centroid && <Dots pts={[N.centroid]} color="var(--ink-2)" r={2.5} />}
            {N.trials.map((t, i) => (
              <g key={i}>
                <Dots pts={[t.p]} color={opNow ? NM_OP_COLOR[opNow] : 'var(--ink-2)'} r={4.5} hollow={!t.accepted} />
                <PlotText at={t.p} offset={[10, -10]}>
                  {t.label}
                </PlotText>
              </g>
            ))}
          </>
        )}
        {S && (
          <>
            <Curve points={csPath} color="var(--viz-1)" width={1.5} opacity={0.7} />
            {S.polled.map((p, i) => (
              <Segment key={`s${i}`} from={cs[Math.max(0, k - 1)].x} to={p} color="var(--ink-3)" width={1} dashed />
            ))}
            <Dots pts={S.polled.filter((_, i) => !(S.success && i === S.polled.length - 1))} color="var(--viz-8)" r={4} hollow />
            {S.success && <Dots pts={[S.polled[S.polled.length - 1]]} color="var(--viz-3)" r={4.5} />}
          </>
        )}
        <Arrow from={best} to={tip} color={C_GRAD} width={2.25} headSize={8} label="-\nabla f" labelOffset={[26, -2]} />
        <PointMark at={best} color="var(--ink)" r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={
            method === 'nm'
              ? [
                  ...OPS.map((o) => ({ label: NM_OP_LABEL[o], color: NM_OP_COLOR[o], kind: 'area' as const })),
                  { label: 'punto de prueba (hueco si se rechaza)', color: 'var(--ink-2)', kind: 'dot' as const },
                  { label: '$-\\nabla f$ en el mejor vértice', color: C_GRAD, kind: 'arrow' as const },
                ]
              : [
                  { label: 'sondeo sin mejora (hueco)', color: 'var(--viz-8)', kind: 'dot' as const },
                  { label: 'sondeo aceptado', color: 'var(--viz-3)', kind: 'dot' as const },
                  { label: 'trayectoria', color: 'var(--viz-1)', kind: 'line' as const },
                  { label: '$-\\nabla f$', color: C_GRAD, kind: 'arrow' as const },
                ]
          }
        />
      </div>
      <div style={{ marginTop: '0.5rem', minWidth: 0 }}>
        <LineChart height={narrow ? 190 : 210} marker={k} series={series} x={{ label: 'iteración', domain: [0, Math.max(1, total - 1)] }} y={{ label: 'escala logarítmica', log: true, domain: [1e-12, 1e3], format: logTick }} />
      </div>
    </Widget>
  );
}

export default function NelderMeadSimplex() {
  return (
    <ClientOnly minHeight={820}>
      <Inner />
    </ClientOnly>
  );
}
