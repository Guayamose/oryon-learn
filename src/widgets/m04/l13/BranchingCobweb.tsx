import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Segmented, Player, useStepper, Readout, Callout, Legend, RichText, type Vec2 } from '@/widgets/kit';
import { PlotText, AxisTicks, num, linspace, range, useNarrow } from './lib';

/*
  Interactivo 2 de m04-l13 (en el texto, la segunda figura): probabilidad de extinción por iteración de la PGF.
  Pregunta: ¿cuándo se extingue un proceso de ramificación? Con G la PGF del número de hijos, P(Z_n = 0) = G_n(0) = G(G(...G(0)))
  es la escalera (cobweb) entre la curva y = G(s) y la diagonal y = s empezando en s = 0. Converge a la menor raíz q de G(s) = s.
  La tangente en (1, 1) tiene pendiente m = E[hijos]: si m ≤ 1 la curva queda sobre la diagonal y q = 1; si m > 1 hay otro corte q < 1.
*/

type Fam = 'poisson' | 'binomial' | 'geometrica' | 'dosoNada';

interface FamDef {
  label: string;
  mMax: number;
  G: (m: number) => (s: number) => number;
  pmf: (m: number) => number[];
}

const FAMS: Record<Fam, FamDef> = {
  poisson: {
    label: 'Poisson',
    mMax: 3,
    G: (m) => (s) => Math.exp(m * (s - 1)),
    pmf: (m) => {
      const out: number[] = [];
      let a = Math.exp(-m);
      for (let k = 0; k < 6; k++) {
        out.push(a);
        a = (a * m) / (k + 1);
      }
      return out;
    },
  },
  binomial: {
    label: 'Binomial(3, p)',
    mMax: 3,
    G: (m) => {
      const p = Math.min(1, m / 3);
      return (s) => (1 - p + p * s) ** 3;
    },
    pmf: (m) => {
      const p = Math.min(1, m / 3);
      return [(1 - p) ** 3, 3 * p * (1 - p) ** 2, 3 * p * p * (1 - p), p ** 3, 0, 0];
    },
  },
  geometrica: {
    label: 'Geométrica',
    mMax: 3,
    G: (m) => {
      const th = m / (1 + m);
      return (s) => (1 - th) / (1 - th * s);
    },
    pmf: (m) => {
      const th = m / (1 + m);
      return range(6).map((k) => (1 - th) * th ** k);
    },
  },
  dosoNada: {
    label: '0 o 2 hijos',
    mMax: 2,
    G: (m) => {
      const p = Math.min(1, m / 2);
      return (s) => 1 - p + p * s * s;
    },
    pmf: (m) => {
      const p = Math.min(1, m / 2);
      return [1 - p, 0, p, 0, 0, 0];
    },
  },
};

/** Menor raíz de G(s) = s en [0, 1]: 1 si m ≤ 1; si no, bisección entre 0 y 1 − 10⁻⁹. */
function extinction(G: (s: number) => number, m: number): number {
  if (m <= 1 + 1e-12) return 1;
  if (G(0) < 1e-15) return 0;
  let lo = 0;
  let hi = 1 - 1e-9;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (G(mid) - mid > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const N_STEPS = 26;
const M_INIT = 1.5;
const COL_G = 'var(--viz-1)';
const COL_WALK = 'var(--viz-5)';
const COL_Q = 'var(--viz-8)';

export default function BranchingCobweb({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const familyEn: Record<string, string> = {"Geométrica":"Geometric","0 o 2 hijos":"0 or 2 offspring"};
  const [fam, setFam] = useState<Fam>('poisson');
  const [m0, setM] = useState(M_INIT);
  const stepper = useStepper(N_STEPS, { interval: 420, startAtEnd: true });
  const narrow = useNarrow();
  const def = FAMS[fam];
  const m = Math.min(m0, def.mMax);
  const G = useMemo(() => def.G(m), [fam, m]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = extinction(G, m);
  const n = stepper.step;

  const iterates = useMemo(() => {
    const out = [0];
    for (let i = 1; i < 61; i++) out.push(G(out[i - 1]));
    return out;
  }, [G]);

  const curve = useMemo(() => linspace(0, 1, 160).map((s) => [s, G(s)] as Vec2), [G]);
  const stair: Vec2[] = [[0, 0]];
  for (let i = 0; i < n; i++) {
    stair.push([iterates[i], iterates[i + 1]]);
    stair.push([iterates[i + 1], iterates[i + 1]]);
  }
  const tangentFrom = Math.max(0, 1 - 1 / m);
  const tangent: Vec2[] = [
    [tangentFrom, 1 + m * (tangentFrom - 1)],
    [1, 1],
  ];
  const p = def.pmf(m);
  const regime = Math.abs(m - 1) < 0.005 ? tr("crítico", "critical") : m < 1 ? tr("subcrítico", "subcritical") : tr("supercrítico", "supercritical");

  const reset = () => {
    setFam('poisson');
    setM(M_INIT);
    stepper.setPlaying(false);
    stepper.setStep(N_STEPS - 1);
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Pulsa reproducir para ver cómo $G_n(0)$, la probabilidad de estar extinto en la generación $n$, escala hacia la menor raíz de $G(s) = s$. Mueve la media $m$ por encima y por debajo de $1$.", "Press play to see $G_n(0)$, the probability of extinction by generation $n$, climb toward the smallest root of $G(s) = s$. Move mean $m$ above and below $1$.")}
      controls={
        <>
          <Segmented<Fam> label={tr("Número de hijos", "Number of offspring")} value={fam} onChange={setFam} options={(Object.keys(FAMS) as Fam[]).map((k) => ({ value: k, label: tr(FAMS[k].label, familyEn[FAMS[k].label] ?? FAMS[k].label) }))} />
          <Slider label={tr("Media de hijos $m = G'(1)$", "Mean offspring $m = G'(1)$")} value={m} min={0.3} max={def.mMax} step={0.01} onChange={setM} color={COL_G} />
          <Player locale={locale} stepper={stepper} label={(s) => `n = ${s}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("régimen", "regime")} value={`${regime}, m = ${num(m, 2)}`} />
          <Readout label={tr("probabilidad de extinción $q$", "extinction probability $q$")} value={num(q, 4)} emphasis color={COL_Q} />
          <Readout label={tr("$\\Pr(Z_n = 0) = G_n(0)$ en $n$ actual", "$\\Pr(Z_n = 0) = G_n(0)$ at current $n$")} value={num(iterates[n], 4)} color={COL_WALK} />
          <Readout label={tr("probabilidad de supervivencia $1 - q$", "survival probability $1 - q$")} value={num(1 - q, 4)} />
          <Readout label="$p_0, p_1, p_2, p_3$" value={p.slice(0, 4).map((v) => num(v, 2)).join(', ')} />
          <Callout tone={m > 1 ? 'good' : 'warn'}>
            <RichText
              text={
                m > 1
                  ? tr("Con $m > 1$ la curva $G$ corta la diagonal en un punto $q < 1$: con probabilidad $1 - q$ el proceso nunca se extingue.", "With $m > 1$, curve $G$ meets the diagonal at $q < 1$: the process never becomes extinct with probability $1 - q$.")
                  : tr("$G$ es convexa y su tangente en $(1, 1)$ tiene pendiente $m \\le 1$: la curva queda sobre la diagonal y la escalera sube hasta $1$. La extinción es segura.", "$G$ is convex and its tangent at $(1, 1)$ has slope $m \\le 1$: the curve lies above the diagonal and the staircase rises to $1$. Extinction is certain.")
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-0.04, 1.04]} y={[-0.04, 1.04]} height={narrow ? 300 : 340} grid={false} axes={false} margin={{ bottom: 26, left: 30, right: 14 }} ariaLabel={tr("Escalera de iteración de la función generadora hasta la probabilidad de extinción", "Generating-function iteration staircase toward extinction probability")}>
            <AxisTicks xs={[[0, '0'], [0.5, '0.5'], [1, '1']]} ys={[[0.5, '0.5'], [1, '1']]} xAt={0} yAt={0} />
            <Segment from={[0, 0]} to={[1, 0]} color="var(--ink-3)" width={1} />
            <Segment from={[0, 0]} to={[0, 1]} color="var(--ink-3)" width={1} />
            <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1.4} dashed />
            <Curve points={tangent} color="var(--ink-2)" width={1.3} dashed opacity={0.85} />
            <Curve points={curve} color={COL_G} width={2.6} />
            <Curve points={stair} color={COL_WALK} width={1.8} />
            <PointMark at={[iterates[n], iterates[n]]} color={COL_WALK} r={5.5} />
            <PointMark at={[q, q]} color={COL_Q} r={6.5} hollow />
            <PlotText at={[q, q]} anchor="start" offset={[9, 12]} style={{ fill: COL_Q }}>
              {q > 0.999 ? 'q = 1' : `q = ${num(q, 3)}`}
            </PlotText>
            <PlotText at={[1, G(1)]} anchor="end" offset={[-8, 14]} style={{ fill: COL_G, fontSize: 11.5 }}>
              y = G(s)
            </PlotText>
          </Plot>
          <Legend
            items={[
              { label: '$y = G(s)$', color: COL_G, kind: 'line' },
              { label: '$y = s$', color: 'var(--ink-3)', kind: 'dash' },
              { label: tr("tangente en $(1,1)$, pendiente $m$", "tangent at $(1,1)$, slope $m$"), color: 'var(--ink-2)', kind: 'dash' },
              { label: tr("escalera $G_n(0)$", "staircase $G_n(0)$"), color: COL_WALK, kind: 'line' },
              { label: tr("menor raíz $q$ de $G(s) = s$", "smallest root $q$ of $G(s) = s$"), color: COL_Q, kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 }}>
            <RichText text={tr("Probabilidad de haberse extinguido a la generación $n$", "Probability of extinction by generation $n$")} />
          </div>
          <Plot x={[0, N_STEPS - 0.4]} y={[-0.06, 1.08]} equal={false} height={narrow ? 220 : 340} grid={false} axes={false} margin={{ bottom: 26, left: 30, right: 14 }} ariaLabel={tr("Probabilidad de extinción antes de la generación n", "Probability of extinction by generation n")}>
            {[0, 0.5, 1].map((v) => (
              <Segment key={v} from={[0, v]} to={[N_STEPS - 1, v]} color="var(--viz-grid)" width={1} />
            ))}
            <AxisTicks xs={[0, 5, 10, 15, 20, 25].map((v) => [v, String(v)] as [number, string])} ys={[[0, '0'], [0.5, '0.5'], [1, '1']]} />
            <Segment from={[0, q]} to={[N_STEPS - 1, q]} color={COL_Q} width={1.6} dashed />
            <Curve points={range(N_STEPS).map((i) => [i, iterates[i]] as Vec2)} color={COL_WALK} width={2.2} />
            <PointMark at={[n, iterates[n]]} color={COL_WALK} r={5.5} />
          </Plot>
        </div>
      </div>
    </Widget>
  );
}
