import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Polygon,
  Arrow,
  PointMark,
  Slider,
  Segmented,
  Toggle,
  Button,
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
import { ClientOnly, Dots, cmaRun2, rotatedQuad, rosenbrock, eigSym2, ellipsePts, lineAngleDeg, windowLevels, windowAround, fnum, logTick, type M2, type Prob2, type CmaGen } from './lib';

/*
  Interactivo 2 de m06-l22: CMA-ES aprende la forma del valle.
  Pregunta: ¿cómo descubre CMA-ES, solo con comparaciones de valores, la geometría del problema?
  Generación a generación se dibujan las λ muestras (las μ mejores rellenas), la elipse de la distribución de búsqueda
  N(m, σ²C) a 1 y 2 desviaciones y el paso de la media. En la cuadrática rotada, la elipse gris discontinua es la forma
  de H⁻¹ con la misma área: CMA-ES acaba copiándola. Abajo, f(m) − f*, σ y el número de condición de C frente al de H.
  El lector cambia la función, λ, la semilla y si se adapta C o solo σ; «Seguir la media» hace zoom en la distribución.
*/

type Key = 'quad' | 'rosen';
type Adapt = 'full' | 'sigma';

const QUAD = rotatedQuad(30, 35);
const PROBS: Record<Key, Prob2> = { quad: QUAD, rosen: rosenbrock };
// en la cuadrática se empieza cerca del fondo del valle pero lejos del mínimo: hay que recorrerlo a lo largo
const START: Record<Key, Vec2> = { quad: [-2.55, -1.5], rosen: [-1.2, 1] };
const SIGMA0: Record<Key, number> = { quad: 0.25, rosen: 0.25 };
/** generación que se muestra al cargar: la de mayor σ, cuando la distribución es grande y ya se está alargando */
const teachGen = (gens: CmaGen[]) => {
  let best = 0;
  gens.forEach((g, i) => {
    if (g.sigma * Math.sqrt(eigSym2(g.C).vals[1]) > gens[best].sigma * Math.sqrt(eigSym2(gens[best].C).vals[1])) best = i;
  });
  return best;
};
const MAXGEN = 400;

const C_SEL = 'var(--viz-5)';
const C_DIST = 'var(--viz-1)';
const C_STEP = 'var(--viz-2)';

const cond = (C: M2) => {
  const e = eigSym2(C);
  return e.vals[1] / Math.max(e.vals[0], 1e-300);
};
const scaleM = (A: M2, s: number): M2 => [
  [A[0][0] * s, A[0][1] * s],
  [A[1][0] * s, A[1][1] * s],
];
const det = (A: M2) => A[0][0] * A[1][1] - A[0][1] * A[1][0];

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('quad');
  const [lam, setLam] = useState(6);
  const [adapt, setAdapt] = useState<Adapt>('full');
  const [seed, setSeed] = useState(3);
  const [follow, setFollow] = useState(false);
  const narrow = useNarrow();
  const prob = PROBS[key];

  const gens = useMemo(() => cmaRun2(prob, START[key], SIGMA0[key], lam, seed, adapt === 'full', MAXGEN), [prob, key, lam, seed, adapt]);
  const stepper = useStepper(gens.length, { interval: 260 });
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(Math.min(teachGen(gens), gens.length - 1));
  }, [gens]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = Math.min(stepper.step, gens.length - 1);
  const G = gens[g];

  const Cs = scaleM(G.C, G.sigma * G.sigma);
  const eC = eigSym2(G.C);
  const kC = cond(G.C);
  const kH = prob.H ? cond(prob.H) : null;
  // eje mayor de C frente al eje lento de H (autovector del menor autovalor de H = mayor de H⁻¹)
  const angle = prob.H ? lineAngleDeg(eC.vecs[1], eigSym2(prob.H).vecs[0]) : null;

  const win = useMemo(() => {
    if (!follow) return { x: prob.x, y: prob.y };
    const h = Math.max(3.2 * G.sigma * Math.sqrt(eC.vals[1]), Math.hypot(G.mNext[0] - G.m[0], G.mNext[1] - G.m[1]) * 1.6, 1e-9);
    return windowAround(G.m, h, prob);
  }, [follow, prob, G, eC.vals]);
  const levels = useMemo(() => (follow ? windowLevels(prob.f, win.x, win.y, 12) : prob.levels), [follow, prob, win]);

  const hinvShape = useMemo(() => {
    if (!prob.H) return null;
    const Hi: M2 = (() => {
      const d = det(prob.H!);
      return [
        [prob.H![1][1] / d, -prob.H![0][1] / d],
        [-prob.H![1][0] / d, prob.H![0][0] / d],
      ];
    })();
    // misma área que σ²C
    const s = Math.sqrt(det(Cs) / det(Hi));
    return ellipsePts(G.m, scaleM(Hi, s), 1);
  }, [prob, G, Cs]);

  const path = gens.slice(0, g + 1).map((x) => x.m);
  const sel = G.X.slice(0, G.mu);
  const rej = G.X.slice(G.mu);

  const fstar = prob.fstar;
  const series = useMemo(() => {
    const fm: [number, number][] = gens.map((x, i) => [i, Math.max(x.fm - fstar, 1e-12)]);
    const sg: [number, number][] = gens.map((x, i) => [i, Math.max(x.sigma, 1e-12)]);
    const kc: [number, number][] = gens.map((x, i) => [i, cond(x.C)]);
    const s: Series[] = [
      { name: 'f(m) − f*', points: fm, color: C_DIST },
      { name: 'σ', points: sg, color: C_STEP },
      { name: 'κ(C)', points: kc, color: 'var(--viz-3)' },
    ];
    if (kH) s.push({ name: 'κ(H)', points: [[0, kH], [gens.length - 1, kH]], color: 'var(--ink-2)', dashed: true });
    return s;
  }, [gens, fstar, kH]);

  const reset = () => {
    setKey('quad');
    setLam(6);
    setAdapt('full');
    setSeed(3);
    setFollow(false);
  };

  const statusEn =
    adapt === 'sigma'
      ? { tone: 'warn' as const, text: 'Without adapting $\\mat{C}$ the distribution remains a circle: $\\sigma$ is limited by the steepest direction and progress through the valley is slow. Compare the required generations.' }
      : G.psRatio > 1.25
        ? { tone: 'info' as const, text: 'Long evolution path: recent steps point in the same direction, so $\\sigma$ increases.' }
        : G.psRatio < 0.75
          ? { tone: 'info' as const, text: 'Short evolution path: steps cancel each other, so $\\sigma$ decreases.' }
          : null;
  const status =
    adapt === 'sigma'
      ? { tone: 'warn' as const, text: 'Sin adaptar $\\mat{C}$ la distribución es siempre un círculo: $\\sigma$ queda limitado por la dirección más curvada y el avance por el valle es lento. Compara las generaciones necesarias.' }
      : G.psRatio > 1.25
        ? { tone: 'info' as const, text: 'Camino de evolución largo: los pasos recientes apuntan en la misma dirección, así que $\\sigma$ crece.' }
        : G.psRatio < 0.75
          ? { tone: 'info' as const, text: 'Camino de evolución corto: los pasos se cancelan entre sí, así que $\\sigma$ se reduce.' }
          : null;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play and watch the ellipse: it first expands, then stretches along the valley, and finally shrinks over the minimum." : "Reproduce la animación y mira la elipse: primero crece, después se alarga a lo largo del valle y por último se encoge sobre el mínimo."}
      controls={
        <>
          <Segmented
            label={en ? "Function" : "Función"}
            value={key}
            options={[
              { value: 'quad', label: en ? 'Rotated quadratic' : 'Cuadrática rotada' },
              { value: 'rosen', label: 'Rosenbrock' },
            ]}
            onChange={setKey}
          />
          <Segmented
            label={en ? "What adapts" : "Qué se adapta"}
            value={adapt}
            options={[
              { value: 'full', label: en ? 'Covariance and step' : 'Covarianza y paso' },
              { value: 'sigma', label: en ? 'Step only' : 'Solo el paso' },
            ]}
            onChange={setAdapt}
          />
          <Slider label={en ? "Population $\\lambda$" : "Población $\\lambda$"} value={lam} min={3} max={30} step={1} onChange={(v) => setLam(Math.round(v))} format={(v) => `${Math.round(v)} (μ = ${Math.floor(Math.round(v) / 2)})`} />
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'generation' : 'generación'} ${s}`} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another seed' : 'Otra semilla'}</Button>
          </div>
          <Toggle label={en ? "Follow the mean (zoom)" : "Seguir la media (zoom)"} checked={follow} onChange={setFollow} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Evaluations of $f$" : "Evaluaciones de $f$"} value={String(G.evals)} />
          <Readout label="$f(\vb{m}) - f^\star$" value={fnum(G.fm - fstar, 3)} emphasis />
          <Readout label={en ? "Step size $\\sigma$" : "Tamaño de paso $\\sigma$"} value={fnum(G.sigma, 3)} />
          <Readout label={kH ? `$\\kappa(\\mat{C})$ ${en ? 'versus' : 'frente a'} $\\kappa(\\mat{H}) = ${fnum(kH, 3)}$` : '$\\kappa(\\mat{C})$'} value={fnum(kC, 3)} />
          {angle !== null && <Readout label={en ? "Angle between major axis of $\\mat{C}$ and slow axis of $\\mat{H}$" : "Ángulo entre el eje mayor de $\\mat{C}$ y el eje lento de $\\mat{H}$"} value={`${angle.toFixed(1)}°`} />}
          <Readout label="$\|\vb{p}_\sigma\| / \E\|\Normal(\vb{0}, \mat{I})\|$" value={fnum(G.psRatio, 2)} />
          <Readout label={en ? "Generations to $f - f^\\star < 10^{-12}$" : "Generaciones hasta $f - f^\\star < 10^{-12}$"} value={gens.length >= MAXGEN ? `${en ? 'more than' : 'más de'} ${MAXGEN}` : String(gens.length)} />
          {(en ? statusEn : status) && (
            <Callout tone={(en ? statusEn : status)!.tone}>
              <RichText text={(en ? statusEn : status)!.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={win.x} y={win.y} height={narrow ? 320 : 440} grid={false} ticks={!narrow && !follow} ariaLabel={en ? "CMA-ES samples and search distribution ellipse" : "Muestras de CMA-ES y elipse de la distribución de búsqueda"}>
        <g opacity={0.5}>
          <Contours f={prob.f} levels={levels} color="var(--ink-3)" width={1} resolution={narrow ? 110 : 150} />
        </g>
        {!follow && <PointMark at={prob.xstar} color="var(--ink-2)" r={4} hollow />}
        <Curve points={path} color={C_DIST} width={1.5} opacity={0.7} />
        {hinvShape && <Curve points={hinvShape} color="var(--ink-2)" width={1.5} dashed closed />}
        <Curve points={ellipsePts(G.m, Cs, 2)} color={C_DIST} width={1.25} dashed opacity={0.7} closed />
        <Polygon points={ellipsePts(G.m, Cs, 1)} fill={C_DIST} fillOpacity={0.12} stroke={C_DIST} width={2} />
        <Dots pts={rej} color="var(--ink-3)" r={3.5} hollow />
        <Dots pts={sel} color={C_SEL} r={4} />
        <Arrow from={G.m} to={G.mNext} color={C_STEP} width={2.5} headSize={8} />
        <PointMark at={G.m} color={C_DIST} r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: `${en ? 'the best' : 'las'} $\\mu = ${G.mu}$ ${en ? 'samples' : 'mejores muestras'}`, color: C_SEL, kind: 'dot' },
            { label: en ? 'discarded (hollow)' : 'descartadas (huecas)', color: 'var(--ink-3)', kind: 'dot' },
            { label: en ? '$\\Normal(\\vb{m}, \\sigma^2\\mat{C})$ at 1 and 2 standard deviations' : '$\\Normal(\\vb{m}, \\sigma^2\\mat{C})$ a 1 y 2 desviaciones', color: C_DIST, kind: 'area' },
            { label: en ? 'mean step' : 'paso de la media', color: C_STEP, kind: 'arrow' },
            ...(prob.H ? [{ label: en ? 'shape of $\\mat{H}^{-1}$ (same area)' : 'forma de $\\mat{H}^{-1}$ (misma área)', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem', minWidth: 0 }}>
        <LineChart
          height={narrow ? 200 : 220}
          marker={g}
          series={series}
          x={{ label: en ? 'generation' : 'generación', domain: [0, Math.max(1, gens.length - 1)] }}
          y={{ label: en ? 'log scale' : 'escala logarítmica', log: true, domain: [1e-12, 1e4], format: logTick }}
        />
      </div>
    </Widget>
  );
}

export default function CmaEsEllipse({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return (
    <ClientOnly minHeight={820}>
      <Inner locale={locale} />
    </ClientOnly>
  );
}
