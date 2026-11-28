import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Segment, Polygon, Select, Slider, Readout, Callout, RichText, Legend, LiveTex, Player, useStepper, useNarrow, num, fmtCount } from '@/widgets/kit';
import { adaptiveSimpson, simpson, type Fn } from './lib';

/*
  Interactivo 3 de m09-l11: subdivisión adaptativa.
  Pregunta: ¿dónde gasta las evaluaciones una cuadratura adaptativa y cuánto ahorra frente a la regla uniforme?
  Simpson adaptativo global (lib.ts: en cada paso se divide el panel con mayor |S₂ − S₁|/15) sobre un integrando
  con una singularidad integrable 1/√|x − s| y un pico gaussiano estrecho, cuya integral exacta es conocida.
  Arriba, el integrando y las evaluaciones; abajo, el árbol de subdivisiones por profundidad. La comparación con
  Simpson uniforme usa los errores reales de la regla compuesta con 2^k subintervalos, calculados aquí mismo.
*/

type Key = 'hard' | 'smooth';
const S_SING = 0.3 * Math.SQRT2; // 0.4243: irracional, ningún punto diádico cae encima
const C_PEAK = 0.8;
const W_PEAK = 0.01;
const A_PEAK = 6;

const CASES: Record<Key, { label: string; tex: string; f: Fn; exact: number; ymax: number }> = {
  hard: {
    label: 'Singularidad y pico',
    tex: String.raw`f(x) = \frac{1}{\sqrt{\abs{x - s}}} + 6\,e^{-((x - 0.8)/0.01)^2},\ s = 0.3\sqrt2`,
    f: (x) => 1 / Math.sqrt(Math.abs(x - S_SING)) + A_PEAK * Math.exp(-(((x - C_PEAK) / W_PEAK) ** 2)),
    // ∫ del pico = (A w √π / 2)(erf(20) + erf(80)) y erf(20) = 1 en coma flotante (1 − erf(20) ≈ 5e−176)
    exact: 2 * (Math.sqrt(S_SING) + Math.sqrt(1 - S_SING)) + A_PEAK * W_PEAK * Math.sqrt(Math.PI),
    ymax: 12,
  },
  smooth: {
    label: 'Suave: eˣ',
    tex: String.raw`f(x) = e^{x}`,
    f: Math.exp,
    exact: Math.E - 1,
    ymax: 3,
  },
};

const TOLS = [-2, -2.5, -3, -3.5, -4, -4.5, -5, -5.5, -6, -6.5, -7];

export default function AdaptiveSubdivision({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('hard');
  const [it, setIt] = useState(6); // 1e−5
  const c = CASES[key];
  const tol = 10 ** TOLS[it];

  const hist = useMemo(() => adaptiveSimpson(c.f, 0, 1, tol), [c, tol]);
  const stepper = useStepper(hist.length, { interval: hist.length > 120 ? 60 : 160, startAtEnd: true });
  const k = Math.min(stepper.step, hist.length - 1);
  const st = hist[k];
  const last = hist[hist.length - 1];

  // árbol: todos los paneles creados hasta el paso k (las hojas actuales más los que se dividieron)
  const tree = useMemo(() => {
    const split = hist.slice(1, k + 1).map((h) => h.split!);
    return { split, leaves: st.panels };
  }, [hist, k, st]);
  const maxDepth = Math.max(...last.panels.map((p) => p.depth));
  const evalXs = useMemo(() => {
    const xs: number[] = [];
    for (const p of st.panels) {
      const m = (p.a + p.b) / 2;
      xs.push(p.a, (p.a + m) / 2, m, (m + p.b) / 2);
    }
    xs.push(1);
    return xs;
  }, [st]);

  // Simpson uniforme: errores reales con 2^j subintervalos (j = 1…20)
  const uniform = useMemo(() => {
    const out: { evals: number; err: number }[] = [];
    for (let j = 1; j <= 20; j++) {
      const n = 2 ** j;
      out.push({ evals: n + 1, err: Math.abs(simpson(c.f, 0, 1, n) - c.exact) });
    }
    return out;
  }, [c]);
  const trueErr = Math.abs(st.value - c.exact);
  const uniformNeeded = (target: number) => {
    for (let j = 0; j < uniform.length; j++) if (uniform.slice(j).every((u) => u.err <= target)) return uniform[j].evals;
    return null;
  };
  const uN = uniformNeeded(trueErr);
  const missedPeak = key === 'hard' && !evalXs.some((x) => Math.abs(x - C_PEAK) < 2 * W_PEAK);
  const atEnd = k === hist.length - 1;

  const rows = Math.max(8, maxDepth + 1);
  const minW = 0.0025;

  return (
    <Widget locale={locale}
      onReset={() => {
        setKey('hard');
        setIt(6);
        stepper.setPlaying(false);
        stepper.setStep(Number.MAX_SAFE_INTEGER);
      }}
      hint={tr("Mueve la tolerancia y reproduce la subdivisión. Cada paso parte en dos el panel con mayor error estimado; mira dónde se apilan los niveles.", "Change the tolerance and play the subdivision. Each step splits the panel with greatest estimated error; see where levels accumulate.")}
      controls={
        <>
          <Select
            label={tr("Integrando", "Integrand")}
            value={key}
            options={(Object.keys(CASES) as Key[]).map((q) => ({ value: q, label: locale === 'en' ? (q === 'hard' ? 'Singularity and peak' : 'Smooth: eˣ') : CASES[q].label }))}
            onChange={(v) => {
              setKey(v);
              stepper.setPlaying(false);
              stepper.setStep(Number.MAX_SAFE_INTEGER);
            }}
          />
          <LiveTex tex={c.tex} />
          <Slider
            label={tr("Tolerancia", "Tolerance")}
            value={it}
            min={0}
            max={TOLS.length - 1}
            step={1}
            onChange={(v) => {
              setIt(Math.round(v));
              stepper.setPlaying(false);
              stepper.setStep(Number.MAX_SAFE_INTEGER);
            }}
            format={(v) => (10 ** TOLS[Math.round(v)]).toExponential(0).replace('-', '−')}
          />
          <Player stepper={stepper} label={(s) => `${tr('división', 'split')} ${Math.min(s, hist.length - 1)} ${tr('de', 'of')} ${hist.length - 1}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Evaluaciones de f", "f evaluations")} value={String(st.evals)} emphasis />
          <Readout label={tr("Paneles · profundidad máxima", "Panels · maximum depth")} value={`${st.panels.length} · ${Math.max(...st.panels.map((p) => p.depth))}`} />
          <Readout label={tr("Error estimado $\\sum \\abs{S_2 - S_1}/15$", "Estimated error $\\sum \\abs{S_2 - S_1}/15$")} value={st.estimate.toExponential(1).replace('-', '−')} />
          <Readout label={tr("Error real", "Actual error")} value={trueErr.toExponential(1).replace('-', '−')} color={trueErr > 3 * Math.max(st.estimate, tol) ? 'var(--viz-8)' : undefined} />
          <Readout label={tr("Evaluaciones de Simpson uniforme para el mismo error real", "Uniform Simpson evaluations for the same actual error")} value={uN === null ? '> 10⁶' : fmtCount(uN)} />
          {missedPeak && (
            <Callout tone="warn">
              <RichText text={tr("Ninguna evaluación ha caído en el pico: para el algoritmo no existe. El error estimado es pequeño y el real, enorme.", "No evaluation has landed on the peak: to the algorithm it does not exist. Estimated error is small and actual error enormous.")} />
            </Callout>
          )}
          {!missedPeak && atEnd && key === 'hard' && trueErr > 2 * tol && (
            <Callout tone="warn">
              <RichText text={locale === 'en' ? `Actual error is ${num(trueErr / tol, 1)} times the tolerance: the estimator assumes panel error falls as $h^4$, but near the singularity it falls as $h^{1/2}$.` : `El error real es ${num(trueErr / tol, 1)} veces la tolerancia: el estimador supone que el error del panel baja como $h^4$, y junto a la singularidad baja como $h^{1/2}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0, 1]} y={[-0.06 * c.ymax, c.ymax]} equal={false} height={narrow ? 170 : 190} grid ticks={!narrow} ariaLabel={tr("Integrando y puntos evaluados", "Integrand and evaluated points")}>
        <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1.25} />
        {tree.split.length > 0 && st.split && (
          <Polygon
            points={[
              [st.split.a, 0],
              [Math.max(st.split.b, st.split.a + minW), 0],
              [Math.max(st.split.b, st.split.a + minW), c.ymax],
              [st.split.a, c.ymax],
            ]}
            fill="var(--viz-5)"
            fillOpacity={0.14}
            width={0}
          />
        )}
        <FunctionGraph f={(x) => Math.min(c.f(x), c.ymax * 1.5)} color="var(--ink-2)" width={1.75} samples={1200} />
        {evalXs.map((x, i) => (
          <Segment key={i} from={[x, -0.05 * c.ymax]} to={[x, 0]} color="var(--viz-1)" width={1} opacity={0.7} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Plot x={[0, 1]} y={[-rows, 0.2]} equal={false} height={narrow ? 170 : 200} grid={false} ticks={false} ariaLabel={tr("Árbol de subdivisiones por profundidad", "Subdivision tree by depth")}>
          {tree.split.map((p, i) => (
            <Polygon
              key={`s${i}`}
              points={[
                [p.a, -p.depth],
                [Math.max(p.b, p.a + minW), -p.depth],
                [Math.max(p.b, p.a + minW), -p.depth - 0.82],
                [p.a, -p.depth - 0.82],
              ]}
              fill="var(--ink-3)"
              fillOpacity={0.22}
              width={0}
            />
          ))}
          {tree.leaves.map((p, i) => (
            <Polygon
              key={`l${i}`}
              points={[
                [p.a, -p.depth],
                [Math.max(p.b, p.a + minW), -p.depth],
                [Math.max(p.b, p.a + minW), -p.depth - 0.82],
                [p.a, -p.depth - 0.82],
              ]}
              fill={st.split && p.depth === st.split.depth + 1 && p.a >= st.split.a && p.b <= st.split.b ? 'var(--viz-5)' : 'var(--viz-1)'}
              fillOpacity={0.75}
              width={0}
            />
          ))}
        </Plot>
      </div>
      <Legend
        items={[
          { label: tr("puntos evaluados", "evaluated points"), color: 'var(--viz-1)', kind: 'line' },
          { label: tr("paneles finales (hojas), uno por nivel de profundidad hacia abajo", "final panels (leaves), one per depth level downward"), color: 'var(--viz-1)', kind: 'area' },
          { label: tr("paneles ya divididos", "already split panels"), color: 'var(--ink-3)', kind: 'area' },
          { label: tr("división del paso actual", "split in current step"), color: 'var(--viz-5)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
