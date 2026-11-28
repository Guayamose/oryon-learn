import RoundedArrow from './RoundedArrow';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,

  Draggable,
  Contours,
  Polygon,
  InfiniteLine,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  useThemeTokens,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { Scene3D, Surface, Points3D } from '@/widgets/kit/Scene3D';
import { SURFS, taylorModels, trustProfile, profilePolygon, eigSym, classifyEigs, num, ClipDisk, DiskOutline, PlotText, type SurfKey } from './lib';

/*
  Interactivo 1 de m03-l09: el modelo cuadrático y su región de confianza.
  Pregunta: ¿hasta dónde puedo fiarme del desarrollo de Taylor de segundo orden en un punto?
  El lector arrastra el punto a sobre el mapa de contornos de una superficie. El modelo cuadrático
  q(x) = f(a) + ∇f(a)ᵀh + ½hᵀH(a)h se superpone (en 3D como parche, en el mapa como contornos dentro de un disco de
  radio ρ). La región sombreada es donde el error relativo del modelo no supera la tolerancia; la del modelo lineal,
  en otro color, es mucho menor. Donde la curvatura cambia deprisa la región se encoge.
*/

const COL_Q = ROLE.model; // naranja
const COL_L = 'var(--viz-3)'; // aguamarina

export default function QuadraticModelOverlay({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<SurfKey>('rosenbrock');
  const S = SURFS[key];
  const [a, setA] = useState<Vec2>(SURFS.rosenbrock.a0);
  const [rho, setRho] = useState(SURFS.rosenbrock.rho0);
  const [tau, setTau] = useState(0.1);
  const [showLin, setShowLin] = useState(true);
  const narrow = useNarrow();
  const t = useThemeTokens();

  const W = S.x[1] - S.x[0];
  const cx = (S.x[0] + S.x[1]) / 2;
  const cy = (S.y[0] + S.y[1]) / 2;
  const sc = 3 / (W / 2); // coordenadas 3D: el dominio entra en [−3, 3]²

  const M = useMemo(() => taylorModels(S, a), [S, a]);
  const rCap = W * 0.3;
  const profQ = useMemo(() => trustProfile(S, a, M, 'quad', tau, rCap), [S, a, M, tau, rCap]);
  const profL = useMemo(() => trustProfile(S, a, M, 'lin', tau, rCap), [S, a, M, tau, rCap]);
  const polyQ = useMemo(() => profilePolygon(a, profQ), [a, profQ]);
  const polyL = useMemo(() => profilePolygon(a, profL), [a, profL]);
  const rQ = Math.min(...profQ);
  const rL = Math.min(...profL);
  const eig = useMemo(() => eigSym(M.H), [M]);
  const cls = classifyEigs(eig.l1, eig.l2, 1e-3 * Math.max(1, Math.abs(eig.l1), Math.abs(eig.l2)));
  const gn = Math.hypot(M.g[0], M.g[1]);
  // a casi nunca es un punto crítico: la clasificación «mínimo/máximo/silla» solo vale si ∇f(a) = 0.
  // Fuera de los puntos críticos, el signo de los autovalores describe la forma local del modelo cuadrático.
  const crit = gn < 1e-6;
  const shapeText =
    cls.kind === 'min'
      ? crit
        ? (en ? 'critical point with positive definite Hessian: local minimum' : 'punto crítico con hessiano definido positivo: mínimo local')
        : (en ? 'positive definite Hessian: $q$ is a bowl and $f$ is locally convex, but $\\vb{a}$ is not a critical point ($\\grad f \\neq \\vb{0}$)' : 'hessiano definido positivo: $q$ es un cuenco y $f$ es localmente convexa, pero $\\vb{a}$ no es un punto crítico ($\\grad f \\neq \\vb{0}$)')
      : cls.kind === 'max'
        ? crit
          ? (en ? 'critical point with negative definite Hessian: local maximum' : 'punto crítico con hessiano definido negativo: máximo local')
          : (en ? 'negative definite Hessian: $q$ is an inverted bowl and $f$ is locally concave, but $\\vb{a}$ is not a critical point' : 'hessiano definido negativo: $q$ es un cuenco invertido y $f$ es localmente cóncava, pero $\\vb{a}$ no es un punto crítico')
        : cls.kind === 'saddle'
          ? (en ? 'indefinite Hessian: $f$ curves upward along one eigendirection and downward along the other (saddle shape)' : 'hessiano indefinido: $f$ se curva hacia arriba en una dirección propia y hacia abajo en la otra (forma de silla)')
          : (en ? 'singular Hessian: nearly zero curvature in some direction' : 'hessiano singular: curvatura casi nula en alguna dirección');

  const change = (k: SurfKey) => {
    setKey(k);
    setA(SURFS[k].a0);
    setRho(SURFS[k].rho0);
  };
  const reset = () => {
    change(key);
    setTau(0.1);
    setShowLin(true);
  };

  const clampA = (p: Vec2): Vec2 => [Math.min(S.x[1] - 0.05 * W, Math.max(S.x[0] + 0.05 * W, p[0])), Math.min(S.y[1] - 0.05 * W, Math.max(S.y[0] + 0.05 * W, p[1]))];

  // 3D: la superficie y el parche del modelo, con el dominio reescalado a [−3, 3]²
  const f3 = useMemo(() => (u: number, v: number) => S.zk * (S.f(cx + u / sc, cy + v / sc) - S.fmin), [S, cx, cy, sc]);
  const patch = useMemo(() => {
    const lo = (c: number, m: number) => Math.max(-3, (c - m) * sc - rho * sc);
    const hi = (c: number, m: number) => Math.min(3, (c - m) * sc + rho * sc);
    return { x: [lo(a[0], cx), hi(a[0], cx)] as [number, number], y: [lo(a[1], cy), hi(a[1], cy)] as [number, number] };
  }, [a, rho, cx, cy, sc]);
  const q3 = useMemo(
    () => (u: number, v: number) => {
      const z = S.zk * (M.quad(cx + u / sc, cy + v / sc) - S.fmin);
      return Math.min(5.5, Math.max(-0.3, z));
    },
    [S, M, cx, cy, sc],
  );
  const a3: [number, number, number] = [(a[0] - cx) * sc, (a[1] - cy) * sc, S.zk * (M.f0 - S.fmin) + 0.03];

  // flecha del gradiente con longitud fija (la dirección es lo que importa; el módulo está en las lecturas)
  const gArrow: Vec2 = gn < 1e-9 ? [0, 0] : [(M.g[0] / gn) * 0.11 * W, (M.g[1] / gn) * 0.11 * W];
  const arrowUp: Vec2 = [-gArrow[0], -gArrow[1]];

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag $\\vb{a}$ across the map. The orange region is where the quadratic model is accurate ($q$ is drawn inside the dashed circle); the green region is for the linear model. Try moving along the Rosenbrock valley and changing the surface." : "Arrastra el punto $\\vb{a}$ por el mapa. La región naranja es donde el modelo cuadrático acierta (dentro del círculo discontinuo se dibuja $q$); la verde, la del lineal. Prueba a moverte por el valle de Rosenbrock y a cambiar la superficie."}
      controls={
        <>
          <Segmented<SurfKey>
            label={en ? "Surface" : "Superficie"}
            value={key}
            options={[
              { value: 'rosenbrock', label: 'Rosenbrock' },
              { value: 'himmelblau', label: 'Himmelblau' },
              { value: 'perceptron', label: en ? 'Perceptron' : 'Perceptrón' },
            ]}
            onChange={change}
          />
          <Slider label={en ? "Disk radius $\\rho$" : "Radio del disco $\\rho$"} value={rho} min={0.02} max={W * 0.45} step={0.01} onChange={setRho} color={COL_Q} format={(v) => num(v, 2)} />
          <Slider label={en ? "Relative error tolerance" : "Tolerancia del error relativo"} value={tau} min={0.02} max={0.4} step={0.01} onChange={setTau} format={(v) => `${Math.round(v * 100)} %`} />
          <Toggle label={en ? "Compare with linear model" : "Comparar con el modelo lineal"} checked={showLin} onChange={setShowLin} color={COL_L} />
          <Button onClick={() => setRho(Math.max(0.02, Math.min(W * 0.45, rQ)))}>Ajustar ρ al radio de confianza</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Point $\\vb{a}$" : "Punto $\\vb{a}$"} value={`(${num(a[0], 2)}, ${num(a[1], 2)})`} />
          <Readout label="$f(\vb{a})$" value={num(M.f0, 3)} />
          <Readout label="$\norm{\grad f(\vb{a})}$" value={num(gn, 3)} />
          <Readout label={en ? "Eigenvalues of $\\hess f(\\vb{a})$" : "Autovalores de $\\hess f(\\vb{a})$"} value={`${num(eig.l1, 2)},  ${num(eig.l2, 2)}`} />
          <Readout label={en ? "Quadratic trust radius" : "Radio de confianza cuadrático"} value={num(rQ, 3)} color={COL_Q} emphasis />
          {showLin && <Readout label={en ? "Linear trust radius" : "Radio de confianza lineal"} value={num(rL, 3)} color={COL_L} />}
          <Callout tone={cls.kind === 'saddle' ? 'warn' : 'info'}>
            <RichText text={`${en ? 'At' : 'En'} $\\vb{a}$: ${shapeText}.`} />
          </Callout>
        </>
      }
    >
      <Plot x={S.x} y={S.y} height={narrow ? 320 : 380} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={en ? `Contour map of ${S.label} with the second-order Taylor model at point a` : `Mapa de contornos de ${S.label} con el modelo de Taylor de segundo orden en el punto a`}>
        <Contours f={S.f} levels={S.levels} color="var(--ink-3)" width={1} resolution={120} />
        {showLin && <Polygon points={polyL} fill={COL_L} fillOpacity={0.16} stroke={COL_L} width={1.75} />}
        <Polygon points={polyQ} fill={COL_Q} fillOpacity={0.2} stroke={COL_Q} width={2} />
        <ClipDisk center={a} radius={rho}>
          <Contours f={M.quad} levels={S.levels} color={COL_Q} width={1.75} resolution={120} />
          <InfiniteLine point={a} direction={eig.v1} color={COL_Q} width={1} dashed opacity={0.7} />
          <InfiniteLine point={a} direction={eig.v2} color={COL_Q} width={1} dashed opacity={0.7} />
        </ClipDisk>
        <DiskOutline center={a} radius={rho} color={COL_Q} />
        {gn > 1e-9 && <RoundedArrow from={a} to={[a[0] + arrowUp[0], a[1] + arrowUp[1]]} color={ROLE.u} width={2.25} label="-\grad f" labelOffset={[8, -12]} />}
        <Draggable value={a} onChange={(p) => setA(clampA(p))} color={ROLE.u} r={7} label="\vb{a}" labelOffset={[12, 14]} name={en ? "point a" : "punto a"} />
        <PlotText at={[S.x[0] + 0.02 * W, S.y[1] - 0.04 * W]} anchor="start" style={{ fontWeight: 500, fontSize: 11.5 }}>
          {en ? `contours: f in gray, quadratic model in orange` : `contornos: f en gris, modelo cuadrático en naranja`}
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? '$f$ (true)' : '$f$ (verdad)', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'quadratic model $q$ and its trust region' : 'modelo cuadrático $q$ y su región de confianza', color: COL_Q, kind: 'area' },
            ...(showLin ? [{ label: en ? 'linear model region' : 'región del modelo lineal', color: COL_L, kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Scene3D height={narrow ? 260 : 320} camera={[7.8, -8.6, 6.8]} extent={3} axes={false} ariaLabel={en ? `${S.label} surface with the quadratic model patch at point a` : `Superficie ${S.label} con el parche del modelo cuadrático en el punto a`}>
          <Surface f={f3} x={[-3, 3]} y={[-3, 3]} resolution={64} opacity={0.92} />
          <Surface f={q3} x={patch.x} y={patch.y} resolution={36} colors={[t.viz[1], t.viz[1]]} opacity={0.62} />
          <Points3D points={[a3]} color={t.viz[0]} size={0.1} />
        </Scene3D>
      </div>
    </Widget>
  );
}
