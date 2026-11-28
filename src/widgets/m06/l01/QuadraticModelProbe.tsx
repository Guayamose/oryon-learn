import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Contours,
  HeatmapImage,
  PointMark,
  Segment,
  Select,
  Slider,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  useNarrow,
  useThemeTokens,
  type Vec2,
} from '@/widgets/kit';
import { Curve } from '@/widgets/kit';
import { FAMS, famById, eigSym, kindOf, KIND_LABEL, KIND_COLOR, newtonTarget, hexA, num, PlotText, type Mat } from './lib';
import { KIND_LABEL_EN, FAMILY_LABEL_EN, FAMILY_TRUTH_EN } from './libEn';

/*
  Interactivo 3 de m06-l01 (diseño: taylor-quadratic-model): el modelo cuadrático local.
  Pregunta: ¿cuándo el modelo de Taylor de segundo orden decide el tipo de un punto, y cuándo engaña?
  El lector arrastra un punto a sobre las curvas de nivel de f (azul) y ve las de su modelo
  q(x) = f(a) + ∇f(a)ᵀ(x − a) + ½ (x − a)ᵀ H(a) (x − a) (naranja) con los mismos niveles. Ve el punto estacionario del
  modelo (el paso de Newton), el disco donde confiar y el error máximo allí, y puede sombrear la región f < f(a):
  en un mínimo local desaparece alrededor del punto; en el ejemplo de Peano, no.
*/

type FamId = 'himmelblau' | 'rosenbrock' | 'monkey' | 'quartic' | 'cubic' | 'peano';
const OPTIONS = FAMS.map((f) => ({ value: f.id as FamId, label: f.label }));

const START: Record<FamId, Vec2> = {
  himmelblau: [2.2, 1.6], // H(a) ≻ 0, pero el punto estacionario del modelo, (5.58, −0.47), no es ningún punto crítico de f
  rosenbrock: [-0.6, 0.9],
  monkey: [0.55, 0.35],
  quartic: [0.7, 0.5],
  cubic: [0.7, 0.5],
  peano: [0.45, 0.9],
};

export default function QuadraticModelProbe({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fid, setFid] = useState<FamId>('himmelblau');
  const [a, setA] = useState<Vec2>(START.himmelblau);
  const [rho, setRho] = useState(0.8);
  const [showModel, setShowModel] = useState(true);
  const [shade, setShade] = useState(false);
  const narrow = useNarrow();
  const t = useThemeTokens();

  const fam = famById(fid);
  const spanX = fam.x[1] - fam.x[0];
  const spanY = fam.y[1] - fam.y[0];
  const span = Math.max(spanX, spanY);

  const fa = fam.f(a[0], a[1]);
  const g = fam.grad(a[0], a[1]);
  const H: Mat = fam.hess(a[0], a[1]);
  const e = eigSym(H);
  const gnorm = Math.hypot(g[0], g[1]);

  // punto crítico cercano: el imán lo coloca exactamente (así el gradiente es exactamente nulo)
  const snapR = 0.035 * span;
  const onCrit = fam.crit.find((c) => Math.hypot(c[0] - a[0], c[1] - a[1]) < 1e-9);
  const isCritical = !!onCrit || gnorm < 1e-7 * Math.max(1, Math.abs(fa));

  const q = useMemo(() => {
    const [ax, ay] = a;
    return (x: number, y: number) => {
      const dx = x - ax;
      const dy = y - ay;
      return fa + g[0] * dx + g[1] * dy + 0.5 * (dx * (H[0][0] * dx + H[0][1] * dy) + dy * (H[1][0] * dx + H[1][1] * dy));
    };
  }, [a, fa, g[0], g[1], H[0][0], H[0][1], H[1][1]]); // eslint-disable-line react-hooks/exhaustive-deps

  // error máximo del modelo en el disco de radio ρ
  const maxErr = useMemo(() => {
    let m = 0;
    for (let i = 0; i < 28; i++) {
      for (let j = 1; j <= 8; j++) {
        const th = (2 * Math.PI * i) / 28;
        const r = (rho * j) / 8;
        const x = a[0] + r * Math.cos(th);
        const y = a[1] + r * Math.sin(th);
        m = Math.max(m, Math.abs(fam.f(x, y) - q(x, y)));
      }
    }
    return m;
  }, [fam, a, rho, q]);

  const target = newtonTarget(H, g, a);
  const k = kindOf(e.l, 1e-7);

  // niveles: el de f(a) y los vecinos a paso dl
  const levels = useMemo(() => {
    const out: number[] = [];
    for (let j = -7; j <= 9; j++) if (j !== 0) out.push(fa + j * fam.dl);
    return out;
  }, [fa, fam]);
  const levelA = useMemo(() => [fa], [fa]);

  // sombreado de la región f < f(a)
  const shadeColor = useMemo(() => {
    const tint = hexA(t.viz[7], 0.3);
    return (v: number) => (v < fa - 1e-9 ? tint : 'rgba(0,0,0,0)');
  }, [fa, t.viz]);
  const shadeF = useMemo(() => (x: number, y: number) => fam.f(x, y), [fam]);

  const circlePts = (cx: number, cy: number, r: number): Vec2[] => Array.from({ length: 73 }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / 72), cy + r * Math.sin((2 * Math.PI * i) / 72)] as Vec2);

  const verdict = (() => {
    if (en) {
      if (!isCritical) return { tone: 'info' as const, text: `$\\grad f(\\vb{a}) \\neq \\vb{0}$: this is not a critical point, so there is nothing to classify. The model $q$ has its own stationary point${target ? ` (the orange circle, classified as “${KIND_LABEL_EN[k]}”)` : ', but its Hessian is singular and has no unique stationary point'}. Check it: it can lie far from the actual critical points of $f$.` };
      if (k === 'degenerate') return { tone: 'warn' as const, text: `Critical point with singular $\\mat{H}$. The model $q$ cannot distinguish this case from others with the same gradient and Hessian. What actually happens: ${FAMILY_TRUTH_EN[fid] ?? ''}` };
      return { tone: 'good' as const, text: `Nondegenerate critical point: the model decides. ${k === 'saddle' ? 'The contours of $q$ are hyperbolas and $f$ imitates them near the point.' : 'The contours of $q$ are concentric ellipses and $f$ imitates them near the point.'}` };
    }
    if (!isCritical) {
      return {
        tone: 'info' as const,
        text: `$\\grad f(\\vb{a}) \\neq \\vb{0}$: no es un punto crítico, así que no hay nada que clasificar. El modelo $q$ sí tiene su propio punto estacionario${target ? ` (el círculo naranja, que sería de tipo «${KIND_LABEL[k]}»)` : ', pero el hessiano es singular y no tiene uno único'}. Compruébalo: a veces cae lejos de los puntos críticos reales de $f$.`,
      };
    }
    if (k === 'degenerate') {
      return { tone: 'warn' as const, text: `Punto crítico con $\\mat{H}$ singular. El modelo $q$ no distingue este caso de otros con igual gradiente y hessiano. Lo que ocurre de verdad: ${fam.truth ?? ''}` };
    }
    return { tone: 'good' as const, text: `Punto crítico no degenerado: el modelo decide. ${k === 'min' ? 'Las curvas de $q$ son elipses concéntricas y $f$ las imita cerca del punto.' : k === 'max' ? 'Las curvas de $q$ son elipses concéntricas y $f$ las imita cerca del punto.' : 'Las curvas de $q$ son hipérbolas y $f$ las imita cerca del punto.'}` };
  })();

  const move = (p: Vec2) => {
    const clamped: Vec2 = [Math.max(fam.x[0], Math.min(fam.x[1], p[0])), Math.max(fam.y[0], Math.min(fam.y[1], p[1]))];
    const near = fam.crit.find((c) => Math.hypot(c[0] - clamped[0], c[1] - clamped[1]) < snapR);
    setA(near ?? clamped);
  };

  const change = (id: FamId) => {
    setFid(id);
    setA(START[id]);
    setRho(0.1 * Math.max(famById(id).x[1] - famById(id).x[0], famById(id).y[1] - famById(id).y[0]));
  };

  const plotH = narrow ? 320 : 440;
  const first = fam.crit[0];

  return (
    <Widget
      onReset={() => {
        change('himmelblau');
        setRho(0.8);
        setShowModel(true);
        setShade(false);
      }}
      hint={en ? String.raw`Drag point $\vb{a}$. Near a critical point it snaps to it. Shade the region $f < f(\vb{a})$ and compare a minimum with Peano's example.` : String.raw`Arrastra el punto $\vb{a}$. Cerca de un punto crítico se pega a él. Sombrea la región $f < f(\vb{a})$ y compara cómo se ve en un mínimo y en el ejemplo de Peano.`}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={fid} options={en ? OPTIONS.map((o) => ({ ...o, label: FAMILY_LABEL_EN[o.value] })) : OPTIONS} onChange={change} />
          <Slider label={en ? String.raw`Disk radius $\rho$` : String.raw`Radio del disco $\rho$`} value={rho} min={0.02 * span} max={0.4 * span} step={0.01 * span} onChange={setRho} format={(v) => num(v, 2)} />
          <Toggle label={en ? 'Quadratic model $q$' : 'Modelo cuadrático $q$'} checked={showModel} onChange={setShowModel} color="var(--viz-2)" />
          <Toggle label={en ? String.raw`Shade $f < f(\vb{a})$` : String.raw`Sombrear $f < f(\vb{a})$`} checked={shade} onChange={setShade} color="var(--viz-8)" />
          {first && (
            <button
              type="button"
              onClick={() => setA(first)}
              style={{ font: '600 0.8rem var(--font-sans)', padding: '0.35rem 0.6rem', borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--surface)', color: 'var(--ink)', cursor: 'pointer', textAlign: 'left' }}
            >
              {en ? 'Go to a critical point' : 'Ir a un punto crítico'}
            </button>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{a}$" value={`(${num(a[0], 3)}, ${num(a[1], 3)})`} />
          <Readout label="$\norm{\grad f(\vb{a})}$" value={num(gnorm, 4)} emphasis={isCritical} />
          <Readout label={en ? String.raw`Eigenvalues of $\mat{H}(\vb{a})$` : String.raw`Autovalores de $\mat{H}(\vb{a})$`} value={`${num(e.l[0], 3)},  ${num(e.l[1], 3)}`} />
          <Readout label={en ? 'According to the model' : 'Según el modelo'} value={isCritical ? (en ? KIND_LABEL_EN[k] : KIND_LABEL[k]) : (en ? 'not critical' : 'no es crítico')} color={isCritical ? KIND_COLOR[k] : undefined} />
          <Readout label={en ? String.raw`$\max\abs{f - q}$ in the disk` : String.raw`$\max\abs{f - q}$ en el disco`} value={num(maxErr, 3)} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <Plot x={fam.x} y={fam.y} height={plotH} grid={false} ticks={!narrow} ariaLabel={en ? 'Contours of f and its quadratic model at point a' : 'Curvas de nivel de f y de su modelo cuadrático en el punto a'}>
        {shade && <HeatmapImage f={shadeF} color={shadeColor} resolution={narrow ? 110 : 170} />}
        <Contours f={fam.f} levels={levels} color="var(--viz-1)" width={1.1} resolution={narrow ? 90 : 130} />
        <Contours f={fam.f} levels={levelA} color="var(--viz-1)" width={2.6} resolution={narrow ? 110 : 170} />
        {showModel && (
          <>
            <Contours f={q} levels={levels} color="var(--viz-2)" width={1.1} resolution={narrow ? 90 : 130} />
            <Contours f={q} levels={levelA} color="var(--viz-2)" width={2.6} resolution={narrow ? 110 : 170} />
          </>
        )}
        <Curve points={circlePts(a[0], a[1], rho)} closed color="var(--ink-2)" width={1.5} dashed />
        {fam.crit.map((c, i) => (
          <PointMark key={i} at={c} color="var(--ink)" r={3.5} />
        ))}
        {showModel && target && !isCritical && (
          <>
            <Segment from={a} to={target} color="var(--viz-2)" width={1.5} dashed />
            <PointMark at={target} color="var(--viz-2)" r={6} hollow />
            <PlotText at={target} offset={[0, -14]} style={{ fill: 'var(--viz-2)' }}>{en ? 'stationary point of q' : 'punto estacionario de q'}</PlotText>
          </>
        )}
        <Draggable value={a} onChange={move} color="var(--viz-1)" r={8} label="\vb{a}" labelOffset={[12, -12]} name={en ? 'point a' : 'punto a'} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'contours of $f$' : 'curvas de nivel de $f$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'contours of $q$ (same levels)' : 'curvas de nivel de $q$ (mismos niveles)', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'disk of radius $\\rho$' : 'disco de radio $\\rho$', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'critical points of $f$' : 'puntos críticos de $f$', color: 'var(--ink)', kind: 'dot' },
            ...(shade ? [{ label: '$f < f(\\vb{a})$', color: 'var(--viz-8)', kind: 'area' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
