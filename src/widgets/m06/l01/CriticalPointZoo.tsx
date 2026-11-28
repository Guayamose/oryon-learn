import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Polygon,
  Segment,
  PointMark,
  Select,
  Segmented,
  Slider,
  Readout,
  Callout,
  RichText,
  Legend,
  useNarrow,
  useThemeTokens,
  type Vec2,
} from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Curve3D } from '@/widgets/kit/Scene3D';
import { FAMS, famById, quadFam, eigSym, inertia, kindOf, indexOf, KIND_LABEL, KIND_COLOR, PlotText, num, type Kind, type Fam } from './lib';
import { KIND_LABEL_EN, FAMILY_LABEL_EN, FAMILY_TRUTH_EN } from './libEn';

/*
  Interactivo 1 de m06-l01 (diseño: critical-point-zoo): el zoológico de puntos críticos.
  Pregunta: ¿qué dice el hessiano sobre el tipo de un punto crítico, y cuándo deja de decir?
  A la izquierda, la superficie en 3D con sus puntos críticos y, en el seleccionado, las dos secciones a lo largo de las
  direcciones principales. A la derecha, el plano (λ₁, λ₂) de los autovalores del hessiano: en la cuadrática, el punto
  arrastrable es la propia función; en las demás familias, cada punto crítico es un punto del plano.
*/

type FamId = 'quad' | 'himmelblau' | 'rosenbrock' | 'monkey' | 'quartic' | 'cubic' | 'peano';
const OPTIONS: { value: FamId; label: string }[] = [
  { value: 'quad', label: 'Cuadrática' },
  ...FAMS.map((f) => ({ value: f.id as FamId, label: f.label })),
];

const TOL = 1e-6;
const W = 3; // semianchura del mundo 3D
const ZAMP = 2.6;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Pt {
  p: Vec2;
  fv: number;
  l: [number, number];
  kind: Kind;
  v: [Vec2, Vec2];
}

function niceMax(v: number) {
  const steps = [1, 2, 2.5, 5, 10, 25, 50, 100, 150, 250, 500, 1000, 1500, 2500];
  return steps.find((s) => s >= v * 1.12) ?? v * 1.2;
}

function quadTruth(la: number, lb: number): string | null {
  const za = Math.abs(la) < TOL;
  const zb = Math.abs(lb) < TOL;
  if (za && zb) return '$f \\equiv 0$: todo punto es a la vez mínimo y máximo, ninguno estricto.';
  if (za || zb) {
    const other = za ? lb : la;
    return other > 0
      ? 'Hay un valle plano: $f \\ge 0$ y vale $0$ en toda una recta. Todos esos puntos son mínimos globales, pero ninguno es estricto.'
      : 'Hay una cresta plana: $f \\le 0$ y vale $0$ en toda una recta. Todos esos puntos son máximos, pero ninguno es estricto.';
  }
  return null;
}

export default function CriticalPointZoo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [famId, setFamId] = useState<FamId>('quad');
  const [la, setLa] = useState(1.2);
  const [lb, setLb] = useState(-0.8);
  const [phi, setPhi] = useState(0.5);
  const [sel, setSel] = useState(0);
  const narrow = useNarrow();
  const t = useThemeTokens();

  const quad = famId === 'quad';
  const fam: Fam = useMemo(() => (quad ? quadFam(la, lb, phi) : famById(famId)), [quad, famId, la, lb, phi]);

  const pts: Pt[] = useMemo(
    () =>
      fam.crit
        .map((p) => {
          const e = eigSym(fam.hess(p[0], p[1]));
          return { p, fv: fam.f(p[0], p[1]), l: e.l, kind: kindOf(e.l, TOL), v: e.v };
        })
        .sort((a, b) => a.fv - b.fv),
    [fam],
  );
  const si = Math.min(sel, pts.length - 1);
  const cur = pts[si];
  const inert = inertia(cur.l, TOL);

  // geometría del mundo 3D
  const cx = (fam.x[0] + fam.x[1]) / 2;
  const cy = (fam.y[0] + fam.y[1]) / 2;
  const hx = (fam.x[1] - fam.x[0]) / 2;
  const hy = (fam.y[1] - fam.y[0]) / 2;
  const zOf = (v: number) => clamp(v / fam.cap, -1, 1) * ZAMP;
  const world = (X: number, Y: number): [number, number, number] => [((X - cx) / hx) * W, ((Y - cy) / hy) * W, zOf(fam.f(X, Y))];
  const surf = useMemo(() => (wx: number, wy: number) => zOf(fam.f(cx + (wx * hx) / W, cy + (wy * hy) / W)), [fam]); // eslint-disable-line react-hooks/exhaustive-deps

  const colorOf = (k: Kind) => ({ min: t.viz[0], max: t.viz[7], saddle: t.viz[1], degenerate: t.viz[6] })[k];
  const byKind = (k: Kind) => pts.filter((q) => q.kind === k && q !== cur).map((q) => world(q.p[0], q.p[1]));

  // secciones a lo largo de las direcciones principales del punto seleccionado
  const sections = useMemo(() => {
    const T = 0.5 * Math.min(hx, hy);
    return [0, 1].map((i) => {
      const v = cur.v[i];
      const l = cur.l[i];
      const col = l > TOL ? t.viz[0] : l < -TOL ? t.viz[7] : t.viz[6];
      const arr: [number, number, number][] = [];
      for (let k = -30; k <= 30; k++) {
        const s = (k / 30) * T;
        const w = world(cur.p[0] + s * v[0], cur.p[1] + s * v[1]);
        arr.push([w[0], w[1], w[2] + 0.04]);
      }
      return { arr, col };
    });
  }, [cur, fam, t.viz]); // eslint-disable-line react-hooks/exhaustive-deps

  const R = quad ? 2.5 : niceMax(Math.max(...pts.map((q) => Math.max(Math.abs(q.l[0]), Math.abs(q.l[1])))));

  const counts = { min: 0, max: 0, saddle: 0, degenerate: 0 } as Record<Kind, number>;
  pts.forEach((q) => counts[q.kind]++);
  const morse = pts.reduce((s, q) => s + (-1) ** indexOf(q.l, TOL), 0);

  const truth = cur.kind === 'degenerate' ? (quad ? en ? (Math.abs(la) < TOL && Math.abs(lb) < TOL ? '$f \\equiv 0$: every point is both a minimum and a maximum, neither strict.' : (Math.abs(la) < TOL ? lb : la) > 0 ? 'There is a flat valley: $f \\ge 0$ and equals $0$ along a line. All its points are global minima, none strict.' : 'There is a flat ridge: $f \\le 0$ and equals $0$ along a line. All its points are maxima, none strict.') : quadTruth(la, lb) : en ? FAMILY_TRUTH_EN[famId] ?? null : fam.truth ?? null) : null;
  const verdict = (() => {
    if (en) {
      switch (cur.kind) {
        case 'min': return { tone: 'good' as const, text: 'Both eigenvalues are positive ($\\mat{H} \\succ 0$): a strict local minimum. The function rises in every direction.' };
        case 'max': return { tone: 'good' as const, text: 'Both eigenvalues are negative ($\\mat{H} \\prec 0$): a strict local maximum. The function falls in every direction.' };
        case 'saddle': return { tone: 'info' as const, text: 'Eigenvalues have opposite signs: a saddle point. It rises in one principal direction and falls in the other, so it is not a local extremum even though $\\grad f = \\vb{0}$.' };
        default: return { tone: 'warn' as const, text: `One eigenvalue is zero: the Hessian is inconclusive. ${truth ?? ''}` };
      }
    }
    switch (cur.kind) {
      case 'min':
        return { tone: 'good' as const, text: 'Los dos autovalores son positivos ($\\mat{H} \\succ 0$): mínimo local estricto. La función sube en todas las direcciones.' };
      case 'max':
        return { tone: 'good' as const, text: 'Los dos autovalores son negativos ($\\mat{H} \\prec 0$): máximo local estricto. La función baja en todas las direcciones.' };
      case 'saddle':
        return { tone: 'info' as const, text: 'Autovalores de signos opuestos: punto de silla. Sube en una dirección principal y baja en la otra, así que no es extremo local aunque $\\grad f = \\vb{0}$.' };
      default:
        return { tone: 'warn' as const, text: `Hay un autovalor nulo: el hessiano no decide. ${truth ?? ''}` };
    }
  })();

  const reset = () => {
    setFamId('quad');
    setLa(1.2);
    setLb(-0.8);
    setPhi(0.5);
    setSel(0);
  };

  const planeH = narrow ? 250 : 290;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? String.raw`Drag the point in the $(\lambda_1, \lambda_2)$ plane (or the sliders) and rotate the surface with the mouse. Set an eigenvalue to $0$ and observe the test. Change families to see actual critical points.` : String.raw`Arrastra el punto del plano $(\lambda_1, \lambda_2)$ (o los deslizadores) y gira la superficie con el ratón. Lleva un autovalor a $0$ y mira qué pasa con la prueba. Cambia de familia para ver puntos críticos reales.`}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={famId} options={en ? OPTIONS.map((o) => ({ ...o, label: FAMILY_LABEL_EN[o.value] })) : OPTIONS} onChange={(v) => { setFamId(v); setSel(0); }} />
          {quad && (
            <>
              <Slider label="$\lambda_1$" value={la} min={-2.5} max={2.5} step={0.1} onChange={setLa} format={(v) => num(v, 1)} color="var(--viz-1)" />
              <Slider label="$\lambda_2$" value={lb} min={-2.5} max={2.5} step={0.1} onChange={setLb} format={(v) => num(v, 1)} color="var(--viz-3)" />
              <Slider label={en ? String.raw`Axis rotation $\varphi$` : String.raw`Giro de los ejes $\varphi$`} value={phi} min={0} max={1.57} step={0.01} onChange={setPhi} format={(v) => `${num((v * 180) / Math.PI, 0)}°`} />
            </>
          )}
          {!quad && pts.length > 1 && (
            <Segmented<string> label={en ? 'Critical point' : 'Punto crítico'} value={String(si)} options={pts.map((_, i) => ({ value: String(i), label: String(i + 1) }))} onChange={(v) => setSel(Number(v))} />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Point' : 'Punto'} value={`(${num(cur.p[0], 3)}, ${num(cur.p[1], 3)})`} />
          <Readout label="$f$" value={num(cur.fv, 3)} />
          <Readout label={en ? String.raw`Eigenvalues of $\mat{H}$` : String.raw`Autovalores de $\mat{H}$`} value={`${num(cur.l[0], 3)},  ${num(cur.l[1], 3)}`} emphasis />
          <Readout label={en ? 'Inertia $(n_+, n_-, n_0)$' : 'Inercia $(n_+, n_-, n_0)$'} value={`(${inert.pos}, ${inert.neg}, ${inert.zero})`} />
          <Readout label={en ? 'Verdict' : 'Veredicto'} value={en ? KIND_LABEL_EN[cur.kind] : KIND_LABEL[cur.kind]} color={KIND_COLOR[cur.kind]} />
          {!quad && pts.length > 1 && <Readout label={en ? 'Count' : 'Recuento'} value={en ? `${counts.min} min, ${counts.saddle} saddles, ${counts.max} max` : `${counts.min} mín, ${counts.saddle} sillas, ${counts.max} máx`} />}
          {fam.coercive && !quad && pts.length > 1 && <Readout label={en ? String.raw`$\sum (-1)^{\text{index}}$` : String.raw`$\sum (-1)^{\text{índice}}$`} value={String(morse)} />}
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Scene3D height={narrow ? 300 : 380} camera={[6.5, -8, 5.5]} extent={W} axisLabels={false} ariaLabel={en ? `${FAMILY_LABEL_EN[famId]} surface with its critical points` : `Superficie ${fam.label} con sus puntos críticos`}>
            <Surface f={surf} x={[-W, W]} y={[-W, W]} resolution={72} />
            {sections.map((s, i) => (
              <Curve3D key={i} points={s.arr} color={s.col} width={3.2} />
            ))}
            {(['min', 'max', 'saddle', 'degenerate'] as Kind[]).map((k) => {
              const arr = byKind(k);
              return arr.length ? <Points3D key={k} points={arr} color={colorOf(k)} size={0.13} /> : null;
            })}
            <Points3D points={[world(cur.p[0], cur.p[1])]} color={colorOf(cur.kind)} size={0.24} />
            <Curve3D points={[world(cur.p[0], cur.p[1]), (() => { const w = world(cur.p[0], cur.p[1]); return [w[0], w[1], w[2] + 1.1] as [number, number, number]; })()]} color={t.ink} width={1.5} />
          </Scene3D>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: en ? 'minimum' : 'mínimo', color: 'var(--viz-1)', kind: 'dot' },
                { label: en ? 'saddle' : 'silla', color: 'var(--viz-2)', kind: 'dot' },
                { label: en ? 'maximum' : 'máximo', color: 'var(--viz-8)', kind: 'dot' },
                { label: en ? 'degenerate' : 'degenerado', color: 'var(--viz-7)', kind: 'dot' },
                { label: en ? 'section with $\\lambda > 0$' : 'sección con $\\lambda > 0$', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'section with $\\lambda < 0$' : 'sección con $\\lambda < 0$', color: 'var(--viz-8)', kind: 'line' },
                { label: en ? 'section with $\\lambda = 0$' : 'sección con $\\lambda = 0$', color: 'var(--viz-7)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? String.raw`Hessian eigenvalue plane $(\lambda_1, \lambda_2)$` : String.raw`Plano de autovalores $(\lambda_1, \lambda_2)$ del hessiano`} />
          </div>
          <Plot x={[-R, R]} y={[-R, R]} height={planeH} grid={false} ticks={false} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={en ? 'Hessian eigenvalue plane with minimum, saddle and maximum regions' : 'Plano de autovalores del hessiano con las regiones mínimo, silla y máximo'}>
            <Polygon points={[[0, 0], [R, 0], [R, R], [0, R]]} fill="var(--viz-1)" fillOpacity={0.16} stroke="none" />
            <Polygon points={[[0, 0], [-R, 0], [-R, -R], [0, -R]]} fill="var(--viz-8)" fillOpacity={0.16} stroke="none" />
            <Polygon points={[[0, 0], [-R, 0], [-R, R], [0, R]]} fill="var(--viz-2)" fillOpacity={0.16} stroke="none" />
            <Polygon points={[[0, 0], [R, 0], [R, -R], [0, -R]]} fill="var(--viz-2)" fillOpacity={0.16} stroke="none" />
            <Segment from={[-R, 0]} to={[R, 0]} color="var(--viz-7)" width={2.5} />
            <Segment from={[0, -R]} to={[0, R]} color="var(--viz-7)" width={2.5} />
            {!quad && <Segment from={[-R, -R]} to={[R, R]} color="var(--ink-3)" width={1} dashed opacity={0.7} />}
            <PlotText at={[0.55 * R, 0.55 * R]} style={{ fill: 'var(--viz-1)' }}>{en ? 'minimum' : 'mínimo'}</PlotText>
            <PlotText at={[-0.55 * R, -0.55 * R]} style={{ fill: 'var(--viz-8)' }}>{en ? 'maximum' : 'máximo'}</PlotText>
            <PlotText at={[-0.55 * R, 0.55 * R]} style={{ fill: 'var(--viz-2)' }}>{en ? 'saddle' : 'silla'}</PlotText>
            <PlotText at={[0.55 * R, -0.55 * R]} style={{ fill: 'var(--viz-2)' }}>{en ? 'saddle' : 'silla'}</PlotText>
            <PlotText at={[R, 0]} anchor="end" offset={[-4, -10]}>{'λ₁'}</PlotText>
            <PlotText at={[0, R]} anchor="start" offset={[6, 8]}>{'λ₂'}</PlotText>
            {quad ? (
              <Draggable
                value={[la, lb]}
                onChange={(p) => {
                  setLa(Math.round(clamp(p[0], -2.5, 2.5) * 10) / 10);
                  setLb(Math.round(clamp(p[1], -2.5, 2.5) * 10) / 10);
                }}
                color={colorOf(cur.kind)}
                r={8}
                name={en ? 'Hessian eigenvalues' : 'autovalores del hessiano'}
                snap={0.1}
              />
            ) : (
              pts.map((q, i) => <PointMark key={i} at={[q.l[0], q.l[1]]} color={KIND_COLOR[q.kind]} r={i === si ? 8 : 5} hollow={i !== si} />)
            )}
          </Plot>
          <div style={{ font: '400 0.75rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.3rem 0 0 0.25rem' }}>
            <RichText text={en ? (quad ? 'The purple axes are degenerate cases ($\\lambda_i = 0$).' : 'Each critical point is a point in the plane. The purple axes are the degenerate cases.') : (quad ? 'Los ejes violetas son los casos degenerados ($\\lambda_i = 0$).' : 'Cada punto crítico es un punto del plano. Los ejes violetas son los degenerados.')} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
