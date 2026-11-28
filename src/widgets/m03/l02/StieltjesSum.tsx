import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Curve,
  PointMark,
  Segment,
  Slider,
  Segmented,
  Select,
  Readout,
  Legend,
  Callout,
  RichText,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { Rects, Dots, type RectSpec } from './lib';

/*
  Interactivo 4 de m03-l02: sumas de Riemann-Stieltjes y esperanzas.
  Pregunta: ¿cómo puede una misma fórmula, ∫ f dg, ser a la vez una suma (variable discreta) y una integral
  (variable con densidad)?
  El integrador g es una función de distribución F en [0, 4]: mixta (dos átomos y una parte uniforme), discreta o
  continua. La suma S = Σ f(tᵢ)·(g(xᵢ) − g(xᵢ₋₁)) pesa cada valor de f por el incremento de g: los átomos se llevan
  barras altas y la parte continua, barras finas. S converge a E[f(X)] al refinar. Si f salta justo donde g tiene un
  átomo, la suma depende de la etiqueta y la integral no existe. Con un integrador sin variación acotada,
  Σ|Δg| crece sin cota al refinar.
*/

type GKey = 'mixed' | 'discrete' | 'continuous' | 'nonbv';
type FKey = 'x' | 'x2' | 'step';
type Tag = 'left' | 'mid' | 'right';

const A = 0;
const B = 4;
const CUT = 2.5;

interface GSpec {
  label: string;
  g: (x: number) => number;
  atoms: { c: number; p: number }[];
  /** densidad de la parte absolutamente continua (para el valor exacto) */
  dens?: (x: number) => number;
  y: [number, number];
}

const step = (x: number, c: number) => (x >= c ? 1 : 0);
const GS: Record<GKey, GSpec> = {
  mixed: {
    label: 'Mixta: átomos y uniforme',
    g: (x) => 0.5 * (x / 4) + 0.2 * step(x, 1) + 0.3 * step(x, CUT),
    atoms: [
      { c: 1, p: 0.2 },
      { c: CUT, p: 0.3 },
    ],
    dens: () => 0.5 / 4,
    y: [-0.05, 1.08],
  },
  discrete: {
    label: 'Discreta: 0.5, 1.5, 2.5, 3.5',
    g: (x) => 0.1 * step(x, 0.5) + 0.2 * step(x, 1.5) + 0.3 * step(x, CUT) + 0.4 * step(x, 3.5),
    atoms: [
      { c: 0.5, p: 0.1 },
      { c: 1.5, p: 0.2 },
      { c: CUT, p: 0.3 },
      { c: 3.5, p: 0.4 },
    ],
    y: [-0.05, 1.08],
  },
  continuous: {
    label: 'Continua: densidad x/8',
    g: (x) => (x / 4) * (x / 4),
    atoms: [],
    dens: (x) => x / 8,
    y: [-0.05, 1.08],
  },
  nonbv: {
    label: 'Sin variación acotada',
    g: (x) => (x <= 0 ? 0.45 : 0.45 + 0.12 * x * Math.sin(6 / x) + 0.05 * x),
    atoms: [],
    y: [-0.05, 1.08],
  },
};

const FS: Record<FKey, { label: string; f: (x: number) => number; y: [number, number]; tex: string }> = {
  x: { label: 'f(x) = x', f: (x) => x, y: [-0.2, 4.3], tex: 'X' },
  x2: { label: 'f(x) = x²', f: (x) => x * x, y: [-0.8, 17], tex: 'X^2' },
  step: { label: 'f = 1 si x > 2.5', f: (x) => (x > CUT ? 1 : 0), y: [-0.08, 1.15], tex: '\\ind[X > 2.5]' },
};

function tagPoint(a: number, b: number, tag: Tag) {
  return tag === 'left' ? a : tag === 'right' ? b : (a + b) / 2;
}

function stieltjes(f: (x: number) => number, g: (x: number) => number, n: number, tag: Tag) {
  let S = 0;
  let V = 0;
  const bars: RectSpec[] = [];
  const tags: { at: Vec2 }[] = [];
  const poly: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const x = A + ((B - A) * i) / n;
    poly.push([x, g(x)]);
  }
  for (let i = 1; i <= n; i++) {
    const a = A + ((B - A) * (i - 1)) / n;
    const b = A + ((B - A) * i) / n;
    const t = tagPoint(a, b, tag);
    const dg = poly[i][1] - poly[i - 1][1];
    const c = f(t) * dg;
    S += c;
    V += Math.abs(dg);
    bars.push({ x0: a, x1: b, y0: 0, y1: c });
    tags.push({ at: [t, f(t)] });
  }
  return { S, V, bars, tags, poly };
}

/** E[f(X)]: átomos más la integral de f·densidad (Simpson, partida en el corte de f escalón) */
function exactValue(G: GSpec, f: (x: number) => number): number | null {
  if (!G.dens && G.atoms.length === 0) return null;
  let v = G.atoms.reduce((s, a) => s + a.p * f(a.c), 0);
  if (G.dens) {
    const dens = G.dens;
    const simpson = (a: number, b: number, m: number) => {
      const h = (b - a) / m;
      let s = f(a) * dens(a) + f(b - 1e-12) * dens(b);
      for (let i = 1; i < m; i++) s += (i % 2 ? 4 : 2) * f(a + i * h) * dens(a + i * h);
      return (s * h) / 3;
    };
    v += simpson(A, CUT, 2000) + simpson(CUT + 1e-12, B, 2000);
  }
  return v;
}

export default function StieltjesSum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [gk, setGk] = useState<GKey>('mixed');
  const [fk, setFk] = useState<FKey>('x');
  const [tag, setTag] = useState<Tag>('mid');
  const [n, setN] = useState(10);
  const narrow = useNarrow();
  const G = GS[gk];
  const F = FS[fk];

  const R = useMemo(() => stieltjes(F.f, G.g, n, tag), [F, G, n, tag]);
  const exact = useMemo(() => (gk === 'nonbv' ? null : exactValue(G, F.f)), [G, F, gk]);
  const sLeft = useMemo(() => stieltjes(F.f, G.g, n, 'left').S, [F, G, n]);
  const sRight = useMemo(() => stieltjes(F.f, G.g, n, 'right').S, [F, G, n]);
  const conflict = fk === 'step' && G.atoms.some((a) => a.c === CUT);

  // trazo de g sin unir los saltos
  const gPieces = useMemo(() => {
    const cuts = [A, ...G.atoms.map((a) => a.c), B];
    return cuts.slice(0, -1).map((a, i) => [a, cuts[i + 1]] as [number, number]);
  }, [G]);

  const barMax = Math.max(0.05, ...R.bars.map((b) => Math.abs(b.y1)));
  const barMin = Math.min(0, ...R.bars.map((b) => b.y1));
  const margin = { left: 30, right: 10, top: 8, bottom: 20 };

  const note = (() => {
    if (gk === 'nonbv') return { tone: 'warn' as const, text: en ? `$g$ oscillates infinitely near 0 with amplitude $\\sim x$. Partition variation $\\sum_i |\\Delta g_i| = ${num(R.V, 3)}$ grows like $\\log n$ under refinement: $g$ has unbounded variation and Riemann–Stieltjes theory gives no guarantee.` : `$g$ oscila infinitas veces junto a 0 con amplitud $\\sim x$. La variación de la partición, $\\sum_i |\\Delta g_i| = ${num(R.V, 3)}$, crece como $\\log n$ al refinar: $g$ no tiene variación acotada y la teoría de Riemann-Stieltjes no garantiza nada.` };
    if (conflict) return { tone: 'warn' as const, text: en ? `$f$ jumps at 2.5, exactly where $g$ has an atom. Left tags give ${num(sLeft, 4)}, right tags ${num(sRight, 4)}: when 2.5 lies inside a subinterval, the difference is at least $0.3$, the atom's weight, however fine the partition. The integral does not exist.` : `$f$ salta en 2.5, justo donde $g$ tiene un átomo. Con etiqueta izquierda la suma es ${num(sLeft, 4)} y con derecha ${num(sRight, 4)}: cuando 2.5 cae dentro de un subintervalo, la diferencia es al menos $0.3$, el peso del átomo, por fina que sea la partición. La integral no existe.` };
    if (gk === 'continuous') return { tone: 'info' as const, text: en ? 'Differentiable integrator: $\\int f\\,\\mathrm{d}g = \\int f(x)\\,g\'(x)\\,\\mathrm{d}x$, a Riemann integral with density $x/8$.' : 'Integrador derivable: $\\int f\\,\\mathrm{d}g = \\int f(x)\\,g\'(x)\\,\\mathrm{d}x$, una integral de Riemann con densidad $x/8$.' };
    if (gk === 'discrete') return { tone: 'info' as const, text: en ? 'Step integrator: only subintervals containing an atom contribute, and the sum tends to $\\sum_k f(c_k)\\,p_k$.' : 'Integrador escalonado: solo los subintervalos que contienen un átomo aportan, y la suma tiende a $\\sum_k f(c_k)\\,p_k$.' };
    return { tone: 'info' as const, text: en ? 'Atoms and density together: the sum converges to $0.2 f(1) + 0.3 f(2.5) + \\int f(x)\\,\\tfrac{1}{8}\\,\\mathrm{d}x$. Neither a sum nor a Riemann integral expresses both alone.' : 'Átomos y densidad a la vez: la suma converge a $0.2 f(1) + 0.3 f(2.5) + \\int f(x)\\,\\tfrac{1}{8}\\,\\mathrm{d}x$. Ni una suma ni una integral de Riemann lo expresan por separado.' };
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setGk('mixed');
        setFk('x');
        setTag('mid');
        setN(10);
      }}
      hint={en ? 'Increase $n$ and watch $S$ approach $\\E[f(X)]$. Choose $f$ with a jump at 2.5 and change the tag.' : 'Sube $n$ y mira cómo $S$ se acerca a $\\E[f(X)]$. Elige $f$ con salto en 2.5 y cambia la etiqueta.'}
      controls={
        <>
          <Select label={en ? 'Integrator $g = F$' : 'Integrador $g = F$'} value={gk} options={(Object.keys(GS) as GKey[]).map((k) => ({ value: k, label: en ? GS[k].label.replace('Mixta: átomos y uniforme', 'Mixed: atoms and uniform').replace('Discreta:', 'Discrete:').replace('Continua: densidad', 'Continuous: density').replace('Sin variación acotada', 'Unbounded variation') : GS[k].label }))} onChange={setGk} />
          <Select label={en ? 'Integrand $f$' : 'Integrando $f$'} value={fk} options={(Object.keys(FS) as FKey[]).map((k) => ({ value: k, label: en ? FS[k].label.replace(' si ', ' if ') : FS[k].label }))} onChange={setFk} />
          <Segmented
            label={en ? 'Tag $t_i$' : 'Etiqueta $t_i$'}
            value={tag}
            options={[
              { value: 'left', label: en ? 'Left' : 'Izquierda' },
              { value: 'mid', label: en ? 'Middle' : 'Centro' },
              { value: 'right', label: en ? 'Right' : 'Derecha' },
            ]}
            onChange={setTag}
          />
          <Slider label={en ? 'Subintervals $n$' : 'Subintervalos $n$'} value={n} min={1} max={200} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label="$S = \sum_i f(t_i)\,\Delta g_i$" value={num(R.S, 4)} color={ROLE.w} emphasis />
          <Readout label={`$\\E[${F.tex}] = \\int f\\,\\mathrm{d}F$`} value={exact === null ? (en ? 'undefined' : 'no definida') : num(exact, 4)} />
          {exact !== null && <Readout label="Error $|S - \int f\,\mathrm{d}g|$" value={num(Math.abs(R.S - exact), 4)} />}
          <Readout label={en ? 'Variation $\\sum_i |\\Delta g_i|$' : 'Variación $\\sum_i |\\Delta g_i|$'} value={num(R.V, 4)} />
          {conflict && <Readout label={en ? 'Sum with left / right tag' : 'Suma con etiqueta izquierda / derecha'} value={`${num(sLeft, 3)} / ${num(sRight, 3)}`} />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={en ? 'Integrand $f$ and values at tags $t_i$' : 'Integrando $f$ y sus valores en las etiquetas $t_i$'} />
      </div>
      <Plot x={[A - 0.1, B + 0.1]} y={F.y} equal={false} height={narrow ? 150 : 165} grid="major" xStep={1} yStep={fk === 'x2' ? 4 : fk === 'x' ? 1 : 0.5} margin={margin} ariaLabel={en ? 'Integrand f with tag points' : 'Integrando f con los puntos de etiqueta'}>
        {fk === 'step' ? (
          <>
            <Segment from={[A, 0]} to={[CUT, 0]} color="var(--ink)" width={2} />
            <Segment from={[CUT, 1]} to={[B, 1]} color="var(--ink)" width={2} />
            <PointMark at={[CUT, 0]} color="var(--ink)" r={3.5} />
            <PointMark at={[CUT, 1]} color="var(--ink)" r={3.5} hollow />
          </>
        ) : (
          <FunctionGraph f={F.f} domain={[A, B]} color="var(--ink)" width={2} />
        )}
        {n <= 120 && <Dots points={R.tags} r={n > 40 ? 2 : 3} color={ROLE.w} />}
      </Plot>
      <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.45rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? 'Integrator $g$ and polygonal line of increments $\\Delta g_i$' : 'Integrador $g$ y la poligonal de sus incrementos $\\Delta g_i$'} />
      </div>
      <Plot x={[A - 0.1, B + 0.1]} y={G.y} equal={false} height={narrow ? 165 : 185} grid="major" xStep={1} yStep={0.25} margin={margin} ariaLabel={en ? 'Integrator g with partition' : 'Integrador g con la partición'}>
        {gPieces.map(([a, b], i) => (
          <FunctionGraph key={i} f={G.g} domain={[a + (i > 0 ? 1e-9 : 0), b - (i < gPieces.length - 1 ? 1e-9 : 0)]} color={ROLE.u} width={2.25} samples={gk === 'nonbv' ? 3000 : 120} />
        ))}
        {G.atoms.map((a) => (
          <g key={a.c}>
            <Segment from={[a.c, G.g(a.c - 1e-9)]} to={[a.c, G.g(a.c)]} color={ROLE.u} width={1} dashed opacity={0.6} />
            <PointMark at={[a.c, G.g(a.c)]} color={ROLE.u} r={3.5} />
            <PointMark at={[a.c, G.g(a.c - 1e-9)]} color={ROLE.u} r={3.5} hollow />
          </g>
        ))}
        <Curve points={R.poly} color={ROLE.w} width={1.5} opacity={0.85} />
        {n <= 120 && R.poly.map((p, i) => <Segment key={i} from={[p[0], G.y[0]]} to={[p[0], G.y[0] + 0.04]} color="var(--ink-2)" width={1} />)}
      </Plot>
      <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.45rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? 'Contributions $f(t_i)\\,\\Delta g_i$ from each subinterval (their sum is $S$)' : 'Aportaciones $f(t_i)\\,\\Delta g_i$ de cada subintervalo (su suma es $S$)'} />
      </div>
      <Plot x={[A - 0.1, B + 0.1]} y={[barMin - 0.06 * barMax, barMax * 1.12]} equal={false} height={narrow ? 110 : 120} grid={false} axes ticks={false} margin={margin} ariaLabel={en ? 'Each subinterval’s contribution to the Riemann–Stieltjes sum' : 'Aportaciones de cada subintervalo a la suma de Riemann-Stieltjes'}>
        <Rects rects={R.bars} fill={ROLE.w} fillOpacity={0.55} stroke={ROLE.w} strokeWidth={n > 80 ? 0 : 1} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'integrand $f$' : 'integrando $f$', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'integrator $g$ (distribution function)' : 'integrador $g$ (función de distribución)', color: ROLE.u, kind: 'line' },
            { label: en ? 'tags, increments and contributions' : 'etiquetas, incrementos y aportaciones', color: ROLE.w, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
