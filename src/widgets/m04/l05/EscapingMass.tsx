import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segment, Slider, Select, Button, Readout, Legend, RichText, Player, useStepper, type Vec2 } from '@/widgets/kit';
import { PlotText, Rect, panelTitle, useNarrow, fx, harmonic } from './lib';

/*
  Interactivo 2 de m04-l05: masa que escapa.
  Pregunta: ¿cuándo se puede intercambiar límite e integral?
  El lector avanza n en cinco sucesiones f_n ≥ 0. En tres (la masa se concentra, viaja o se aplana) el límite
  puntual es 0 y la integral vale 1 siempre. Dibuja la envolvente sup_{k≤n} f_k, la menor dominante posible, y la
  integral de esa envolvente crece sin tope (H_n, n): no hay dominante integrable. El lector prueba además su
  propia candidata g = c·x^(-α) y ve que en esas tres sucesiones nunca domina e integra a la vez. En las otras dos
  (dominadas) el límite y la integral sí conmutan.
*/

type FKey = 'conc' | 'travel' | 'flat' | 'dom' | 'pow';
type Shape = { rects: [number, number, number][]; curve?: Vec2[] };

interface Fam {
  label: string;
  /** descripción tex de f_n */
  tex: string;
  x: [number, number];
  y: (n: number) => [number, number];
  shape: (n: number) => Shape;
  limit: Vec2[];
  intN: (n: number) => number;
  intLim: number;
  supN: (n: number) => number;
  envInt: (n: number) => number;
  envNote: string;
  /** candidata g (en el dominio de dibujo) */
  g: (c: number, a: number) => Vec2[];
  gForm: string;
  gInt: (c: number, a: number) => number;
  gDominates: (c: number, a: number) => boolean;
  defaults: [number, number];
  /** texto del veredicto */
  verdict: string;
}

const geo = (a: number, b: number, k: number) => Array.from({ length: k }, (_, i) => a * (b / a) ** (i / (k - 1)));
const lin = (a: number, b: number, k: number) => Array.from({ length: k }, (_, i) => a + ((b - a) * i) / (k - 1));
const pw = (c: number, a: number) => (x: number) => c * x ** a;

const FAMS: Record<FKey, Fam> = {
  conc: {
    label: '1. Se concentra',
    tex: 'f_n = n\\,\\ind_{(0,\\,1/n)}',
    x: [0, 1.05],
    y: (n) => [0, Math.max(2.4, n * 1.12)],
    shape: (n) => ({ rects: [[0, 1 / n, n]] }),
    limit: [[0, 0], [1.05, 0]],
    intN: () => 1,
    intLim: 0,
    supN: (n) => n,
    envInt: (n) => harmonic(n),
    envNote: String.raw`$H_n = 1 + \tfrac12 + \cdots + \tfrac1n$`,
    g: (c, a) => geo(0.004, 1, 160).map((x) => [x, c * x ** -a] as Vec2),
    gForm: String.raw`$g(x) = c\,x^{-\alpha}$ en $(0, 1]$`,
    gInt: (c, a) => (a < 1 ? c / (1 - a) : Infinity),
    gDominates: (c, a) => a >= 1 && c >= 1,
    defaults: [1, 0.5],
    verdict: String.raw`La menor dominante, $\sup_k f_k \approx 1/x$, no es integrable`,
  },
  travel: {
    label: '2. Viaja',
    tex: 'f_n = \\ind_{(n,\\,n+1)}',
    x: [0, 44],
    y: () => [0, 1.35],
    shape: (n) => ({ rects: [[n, n + 1, 1]] }),
    limit: [[0, 0], [44, 0]],
    intN: () => 1,
    intLim: 0,
    supN: () => 1,
    envInt: (n) => n,
    envNote: '$n$ (la envolvente es $1$ sobre $(1, n+1)$)',
    g: (c, a) => lin(1, 44, 120).map((x) => [x, c * x ** -a] as Vec2),
    gForm: String.raw`$g(x) = c\,x^{-\alpha}$ en $[1, \infty)$`,
    gInt: (c, a) => (a > 1 ? c / (a - 1) : Infinity),
    gDominates: (c, a) => a <= 0 && c >= 1,
    defaults: [1, 1.5],
    verdict: String.raw`La menor dominante vale $1$ sobre $(1, \infty)$: no es integrable`,
  },
  flat: {
    label: '3. Se aplana',
    tex: 'f_n = \\tfrac1n \\ind_{(0,\\,n)}',
    x: [0, 44],
    y: () => [0, 1.15],
    shape: (n) => ({ rects: [[0, n, 1 / n]] }),
    limit: [[0, 0], [44, 0]],
    intN: () => 1,
    intLim: 0,
    supN: (n) => 1 / n,
    envInt: (n) => harmonic(n),
    envNote: '$H_n$ (la envolvente vale $1/j$ en $(j-1, j]$)',
    g: (c, a) => [[0, 1], [1, 1], ...lin(1, 44, 120).map((x) => [x, c * x ** -a] as Vec2)],
    gForm: String.raw`$g = 1$ en $(0, 1)$ y $g(x) = c\,x^{-\alpha}$ en $[1, \infty)$`,
    gInt: (c, a) => (a > 1 ? 1 + c / (a - 1) : Infinity),
    // envolvente 1/j en (j−1, j]; con j ≥ 2 el peor punto es x = j: c·j^(−α) ≥ 1/j ⟺ c ≥ j^(α−1), cuyo máximo (α ≤ 1) es en j = 2
    gDominates: (c, a) => a <= 1 && c >= 2 ** (a - 1) - 1e-9,
    defaults: [1, 1.5],
    verdict: String.raw`La menor dominante, $1/\lceil x \rceil$, no es integrable (serie armónica)`,
  },
  dom: {
    label: '4. Dominada (potencia)',
    tex: 'f_n = \\big(1 + \\tfrac{x}{n+1}\\big)^{-(n+1)}',
    x: [0, 8],
    y: () => [0, 1.1],
    shape: (n) => ({ rects: [], curve: lin(0, 8, 161).map((x) => [x, (1 + x / (n + 1)) ** -(n + 1)] as Vec2) }),
    limit: lin(0, 8, 161).map((x) => [x, Math.exp(-x)] as Vec2),
    intN: (n) => (n + 1) / n,
    intLim: 1,
    supN: () => 1,
    envInt: () => 2,
    envNote: '$2$ (la envolvente es $f_1 = (1 + x/2)^{-2}$)',
    g: (c, a) => lin(0, 8, 161).map((x) => [x, c * (1 + x / 2) ** -a] as Vec2),
    gForm: String.raw`$g(x) = c\,(1 + x/2)^{-\alpha}$`,
    gInt: (c, a) => (a > 1 ? (2 * c) / (a - 1) : Infinity),
    gDominates: (c, a) => a <= 2 && c >= 1,
    defaults: [1, 1.5],
    verdict: 'Dominada por $(1 + x/2)^{-2}$, integrable: el límite y la integral conmutan',
  },
  pow: {
    label: '5. Dominada (xⁿ)',
    tex: 'f_n = x^n \\, \\ind_{[0,1]}',
    x: [0, 1.05],
    y: () => [0, 1.1],
    shape: (n) => ({ rects: [], curve: lin(0, 1, 121).map((x) => [x, x ** n] as Vec2) }),
    limit: [[0, 0], [1, 0]],
    intN: (n) => 1 / (n + 1),
    intLim: 0,
    supN: () => 1,
    envInt: () => 0.5,
    envNote: '$1/2$ (la envolvente es $x$)',
    g: (c, a) => lin(0, 1, 121).map((x) => [x, c * x ** a] as Vec2),
    gForm: String.raw`$g(x) = c\,x^{\alpha}$ en $[0, 1]$`,
    gInt: (c, a) => c / (a + 1),
    gDominates: (c, a) => a <= 1 && c >= 1,
    defaults: [1, 1],
    verdict: 'Dominada por $1$ (o por $x$), integrable: el límite y la integral conmutan',
  },
};

const FAMILY_EN: Record<FKey, { label: string; gForm: string; envNote: string; verdict: string }> = {
  conc: { label: '1. Concentrates', gForm: String.raw`$g(x) = c\,x^{-\alpha}$ on $(0, 1]$`, envNote: String.raw`$H_n = 1 + \tfrac12 + \cdots + \tfrac1n$`, verdict: String.raw`The smallest dominating function, $\sup_k f_k \approx 1/x$, is not integrable` },
  travel: { label: '2. Travels', gForm: String.raw`$g(x) = c\,x^{-\alpha}$ on $[1, \infty)$`, envNote: '$n$ (the envelope is $1$ on $(1, n+1)$)', verdict: String.raw`The smallest dominating function is $1$ on $(1, \infty)$: it is not integrable` },
  flat: { label: '3. Flattens', gForm: String.raw`$g = 1$ on $(0, 1)$ and $g(x) = c\,x^{-\alpha}$ on $[1, \infty)$`, envNote: '$H_n$ (the envelope is $1/j$ on $(j-1, j]$)', verdict: String.raw`The smallest dominating function, $1/\lceil x \rceil$, is not integrable (harmonic series)` },
  dom: { label: '4. Dominated (power)', gForm: String.raw`$g(x) = c\,(1 + x/2)^{-\alpha}$`, envNote: '$2$ (the envelope is $f_1 = (1 + x/2)^{-2}$)', verdict: 'Dominated by $(1 + x/2)^{-2}$, integrable: limit and integral commute' },
  pow: { label: '5. Dominated (xⁿ)', gForm: String.raw`$g(x) = c\,x^{\alpha}$ on $[0, 1]$`, envNote: '$1/2$ (the envelope is $x$)', verdict: 'Dominated by $1$ (or $x$), integrable: limit and integral commute' },
};

const NMAX = 40;
const START = 4; // paso inicial: n = 5

export default function EscapingMass({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [fk, setFk] = useState<FKey>('conc');
  const [c, setC] = useState(FAMS.conc.defaults[0]);
  const [a, setA] = useState(FAMS.conc.defaults[1]);
  const [showEnv, setShowEnv] = useState(true);
  const [showG, setShowG] = useState(true);
  const stepper = useStepper(NMAX, { interval: 520 });
  const { setStep } = stepper;
  useEffect(() => setStep(START), [setStep]);
  const n = stepper.step + 1;
  const narrow = useNarrow();
  const fam = FAMS[fk];

  const pick = (k: FKey) => {
    setFk(k);
    setC(FAMS[k].defaults[0]);
    setA(FAMS[k].defaults[1]);
  };

  const shape = useMemo(() => fam.shape(n), [fam, n]);
  const envShape = useMemo<Shape>(() => {
    if (fk === 'conc') return { rects: [...Array.from({ length: n - 1 }, (_, i) => [1 / (i + 2), 1 / (i + 1), i + 1] as [number, number, number]), [0, 1 / n, n]] };
    if (fk === 'travel') return { rects: [[1, n + 1, 1]] };
    if (fk === 'flat') return { rects: Array.from({ length: n }, (_, j) => [j, j + 1, 1 / (j + 1)] as [number, number, number]) };
    if (fk === 'dom') return { rects: [], curve: FAMS.dom.g(1, 2) };
    return { rects: [], curve: lin(0, 1, 2).map((x) => [x, x] as Vec2) };
  }, [fk, n]);
  const gCurve = useMemo(() => fam.g(c, a), [fam, c, a]);

  const gInt = fam.gInt(c, a);
  const dominates = fam.gDominates(c, a);
  const integrable = Number.isFinite(gInt);
  const good = dominates && integrable;
  const margin = { left: 36, right: 12, top: 10, bottom: 26 };
  const yTop = fam.y(n);

  const reset = () => {
    pick('conc');
    setShowEnv(true);
    setShowG(true);
    stepper.setPlaying(false);
    setStep(START);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Advance $n$ in the first three sequences: the pointwise limit is $0$ while the integral stays $1$. Watch the integral of the envelope. Then use the sliders to look for an integrable dominating function $g$: does one exist?" : "Avanza $n$ en las tres primeras sucesiones: el límite puntual es $0$ y la integral sigue valiendo $1$. Mira la integral de la envolvente. Después busca una dominante $g$ integrable con los deslizadores: ¿existe?"}
      controls={
        <>
          <Select label={en ? "Sequence" : "Sucesión"} value={fk} options={(Object.keys(FAMS) as FKey[]).map((k) => ({ value: k, label: en ? FAMILY_EN[k].label : FAMS[k].label }))} onChange={pick} />
          <Player locale={localeOverride} stepper={stepper} label={(s) => `n = ${s + 1}`} />
          <Slider label={en ? "Your candidate: $c$" : "Tu candidata: $c$"} value={c} min={0.2} max={3} step={0.05} onChange={setC} format={(v) => fx(v, 2)} color="var(--viz-8)" />
          <Slider label={(en ? "Your candidate: $\\alpha$" : 'Tu candidata: $\\alpha$')} value={a} min={0} max={3} step={0.05} onChange={setA} format={(v) => fx(v, 2)} color="var(--viz-8)" />
          <Button onClick={() => { setC(fam.defaults[0]); setA(fam.defaults[1]); }}>{en ? "Initial candidate" : "Candidata inicial"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `$\\int f_n \\, \\dd x$ with $n = ${n}$` : `$\\int f_n \\, \\dd x$ con $n = ${n}$`} value={fx(fam.intN(n), 4)} color="var(--viz-1)" emphasis />
          <Readout label={'$\\int \\lim_n f_n \\, \\dd x$'} value={fx(fam.intLim, 4)} />
          <Readout label={String.raw`$\max f_n$`} value={fx(fam.supN(n), 3)} />
          <Readout label={String.raw`$\int \sup_{k \le n} f_k \, \dd x$`} value={fx(fam.envInt(n), 3)} color="var(--viz-7)" />
          <Readout label={en ? `Your $g$: dominates all $f_n$` : `Tu $g$: domina a todas las $f_n$`} value={dominates ? (en ? "yes" : 'sí') : 'no'} />
          <Readout label={en ? String.raw`Your $g$: $\int g \, \dd x$` : String.raw`Tu $g$: $\int g \, \dd x$`} value={integrable ? fx(gInt, 3) : '∞'} color="var(--viz-8)" />
          <Readout label={en ? "Dominated convergence assumptions" : "Hipótesis de la convergencia dominada"} value={good ? (en ? "are satisfied" : 'se cumplen') : (en ? "are not satisfied by this g" : 'no se cumplen con esta g')} emphasis />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `$${fam.tex}$ (blue), its pointwise limit (gray), envelope $\\sup_{k \\le n} f_k$ (purple) and your candidate $g$ (red)` : `$${fam.tex}$ (azul), su límite puntual (gris), la envolvente $\\sup_{k \\le n} f_k$ (violeta) y tu candidata $g$ (rojo)`} />
        </div>
        <Plot x={fam.x} y={yTop} equal={false} height={narrow ? 250 : 300} grid="major" xStep={fk === "travel" || fk === "flat" ? 5 : fk === "dom" ? 1 : 0.25} margin={margin} xLabel="x" ariaLabel={en ? "Sequence of functions, its limit and its envelope" : "Sucesión de funciones, su límite y su envolvente"}>
          {showEnv && envShape.rects.map(([x0, x1, h], i) => <Rect key={`e${i}`} x0={x0} x1={x1} y0={0} y1={h} fill="var(--viz-7)" opacity={0.2} stroke="var(--viz-7)" strokeWidth={0.6} />)}
          {showEnv && envShape.curve && <Polygon points={[[envShape.curve[0][0], 0], ...envShape.curve, [envShape.curve[envShape.curve.length - 1][0], 0]] as Vec2[]} fill="var(--viz-7)" fillOpacity={0.2} stroke="var(--viz-7)" width={1} />}
          {shape.rects.map(([x0, x1, h], i) => <Rect key={`r${i}`} x0={x0} x1={x1} y0={0} y1={h} fill="var(--viz-1)" opacity={0.55} stroke="var(--viz-1)" strokeWidth={1.5} />)}
          {shape.curve && <Polygon points={[[0, 0], ...shape.curve, [shape.curve[shape.curve.length - 1][0], 0]] as Vec2[]} fill="var(--viz-1)" fillOpacity={0.35} stroke="var(--viz-1)" width={2.25} />}
          <Curve points={fam.limit} color="var(--ink-2)" width={2} dashed />
          {showG && <Curve points={gCurve} color="var(--viz-8)" width={2.25} dashed />}
          {fk === 'conc' && n > 3 && <PlotText at={[Math.min(0.5, 2.5 / n + 0.08), Math.min(n, yTop[1] * 0.95)]} anchor="start" style={{ fontWeight: 600, fontSize: 11, fill: 'var(--viz-1)' }}>{`${en ? "height" : "altura"} n = ${n}, base 1/n`}</PlotText>}
          <Segment from={[fam.x[0], 0]} to={[fam.x[1], 0]} color="var(--ink-3)" width={1} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.3rem', display: 'flex', flexWrap: 'wrap', gap: '0.3rem 1.1rem', alignItems: 'center' }}>
        <label style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center', fontSize: '0.82rem' }}>
          <input type="checkbox" checked={showEnv} onChange={(e) => setShowEnv(e.target.checked)} />{en ? "show envelope" : " mostrar la envolvente\n        "}</label>
        <label style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center', fontSize: '0.82rem' }}>
          <input type="checkbox" checked={showG} onChange={(e) => setShowG(e.target.checked)} />{en ? " show my candidate" : " mostrar mi candidata"}
        </label>
        <span style={{ fontSize: '0.8rem', color: 'var(--ink-3)', minWidth: 0 }}><RichText text={en ? FAMILY_EN[fk].gForm : fam.gForm} /></span>
      </div>
      <div style={{ marginTop: '0.3rem', fontSize: '0.84rem', color: 'var(--ink-2)', minWidth: 0 }}>
        <RichText text={en ? `**Verdict.** ${FAMILY_EN[fk].verdict}. Integral of the envelope: ${FAMILY_EN[fk].envNote}.` : `**Veredicto.** ${fam.verdict}. Integral de la envolvente: ${fam.envNote}.`} />
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: '$f_n$', color: 'var(--viz-1)', kind: 'area' },
            { label: (en ? "pointwise limit" : 'límite puntual'), color: 'var(--ink-2)', kind: 'dash' },
            { label: (en ? "envelope $\\sup_{k \\le n} f_k$" : 'envolvente $\\sup_{k \\le n} f_k$'), color: 'var(--viz-7)', kind: 'area' },
            { label: (en ? "candidate $g$" : 'candidata $g$'), color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
