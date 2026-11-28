import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Region, Slider, Button, Readout, Callout, RichText, Legend, useNarrow, num } from '@/widgets/kit';
import { gridX, errorOnGrid, signedExtrema, remezStep, minimax, chebExtremes, chebCoeffs, sci, AxisText } from './lib';

/*
  Interactivo 2 de m09-l10: a la caza de la equioscilación.
  Pregunta: ¿cómo es el mejor polinomio de grado 3 para eˣ en [−1, 1] en norma del máximo?
  El lector mueve los cuatro coeficientes de p = c₀T₀ + c₁T₁ + c₂T₂ + c₃T₃ y ve la curva de error e = eˣ − p con la
  banda ±máx|e|. Al bajar el máximo descubre que el óptimo toca la banda en 5 puntos con signos alternos. «Paso de
  Remez» ejecuta un intercambio (remezStep en lib.ts, el mismo algoritmo que la celda de la lección) desde la
  referencia que forman los extremos alternos del error actual. El óptimo E* se calcula en vivo con minimax().
*/

const F = Math.exp;
const TAYLOR = [1.25, 1.125, 0.25, 1 / 24]; // 1 + x + x²/2 + x³/6 en la base de Chebyshev
const RANGES: [number, number][] = [
  [1.2, 1.33],
  [1.08, 1.18],
  [0.23, 0.31],
  [0.02, 0.065],
];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

export default function EquioscillationHunter({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [c, setC] = useState<number[]>(TAYLOR);
  const [ref, setRef] = useState<number[] | null>(null);
  const [steps, setSteps] = useState(0);
  const [lastH, setLastH] = useState<number | null>(null);
  const narrow = useNarrow();

  const best = useMemo(() => minimax(F, 3), []);
  const trunc = useMemo(() => chebCoeffs(F, 64).slice(0, 4), []);
  const e = useMemo(() => errorOnGrid(F, c), [c]);
  const emax = Math.max(...e.map(Math.abs));
  const ext = useMemo(() => signedExtrema(e), [e]);
  // extremos que tocan la banda (a menos del 2 % del máximo)
  const touching = ext.filter((p) => Math.abs(p.e) >= 0.98 * emax);
  // número de alternancias: la mayor cadena de extremos que tocan la banda con signos alternos
  const alternations = useMemo(() => {
    let best = 0;
    let run = 0;
    let prev = 0;
    for (const p of ext) {
      if (Math.abs(p.e) >= 0.98 * emax) {
        const s = Math.sign(p.e);
        run = s !== prev ? run + 1 : 1;
        prev = s;
        best = Math.max(best, run);
      }
    }
    return best;
  }, [ext, emax]);

  const Y = Math.max(0.0075, emax * 1.15);
  const set = (k: number, v: number) => {
    setC((old) => old.map((x, i) => (i === k ? v : x)));
    setRef(null);
  };

  const step = () => {
    // referencia: los extremos alternos actuales si hay 5 o más; si no, los extremos de T₄
    let r = ref;
    if (!r) {
      r = ext.length >= 5 ? pick5(ext.map((p) => p.x), ext.map((p) => p.e)) : chebExtremes(3);
    }
    const s = remezStep(F, 3, r);
    setC(s.c);
    setRef(s.next);
    setLastH(Math.abs(s.h));
    setSteps((k) => k + 1);
  };

  const load = (v: number[]) => {
    setC(v);
    setRef(null);
    setLastH(null);
    setSteps(0);
  };

  const ratio = emax / best.h;
  const status = locale === 'en' ? (alternations >= 5 && ratio < 1.002 ? { tone: 'good' as const, text: `It equioscillates at 5 points with alternating signs: this is the minimax polynomial. No other cubic falls below $E^* = ${num(best.h * 1000, 3)}\\cdot 10^{-3}$.` } : ratio < 1.15 ? { tone: 'info' as const, text: `Close: you are ${num((ratio - 1) * 100, 1)}% from optimal. Find the extremum touching the band and lower it without raising the others.` } : { tone: 'warn' as const, text: 'The error is unbalanced: one extremum dominates and the others are far from the band. The maximum can be lowered.' }) :
    alternations >= 5 && ratio < 1.002
      ? { tone: 'good' as const, text: `Equioscila en 5 puntos con signos alternos: es el polinomio minimax. Ningún otro cúbico baja de $E^* = ${num(best.h * 1000, 3)}\\cdot 10^{-3}$.` }
      : ratio < 1.15
        ? { tone: 'info' as const, text: `Cerca: estás a un ${num((ratio - 1) * 100, 1)} % del óptimo. Mira qué extremo toca la banda y baja ese sin levantar los demás.` }
        : { tone: 'warn' as const, text: 'El error está desequilibrado: un extremo manda y los demás quedan lejos de la banda. Hay margen para bajar el máximo.' };

  return (
    <Widget locale={locale}
      onReset={() => load(TAYLOR)}
      hint={tr("Mueve los coeficientes para bajar el máximo del error, o pulsa «Paso de Remez» varias veces.", "Move the coefficients to reduce maximum error, or press “Remez step” several times.")}
      controls={
        <>
          <div>
            <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
              <RichText text="$p = c_0T_0 + c_1T_1 + c_2T_2 + c_3T_3$" />
            </div>
            {c.map((v, k) => (
              <Slider key={k} label={`$c_${k}$`} value={v} min={RANGES[k][0]} max={RANGES[k][1]} step={0.0001} onChange={(x) => set(k, x)} color={COLORS[k]} format={(x) => x.toFixed(4)} />
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={step}>
              {tr("Paso de Remez", "Remez step")}
            </Button>
            <Button onClick={() => load(TAYLOR)}>Taylor</Button>
            <Button onClick={() => load(trunc)}>{tr("Chebyshev truncada", "Truncated Chebyshev")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\max\abs{e^x - p(x)}$" value={sci(emax, 3)} emphasis />
          <Readout label={tr("Cociente con el óptimo $E^*$", "Ratio to optimum $E^*$")} value={num(ratio, 3)} />
          <Readout label={tr("Extremos alternos en la banda", "Alternating extrema on the band")} value={String(alternations)} />
          <Readout label={tr("Pasos de Remez", "Remez steps")} value={steps ? `${steps} (|h| = ${sci(lastH ?? 0, 4)})` : '0'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
        <RichText text={tr("Error $e(x) = e^x - p(x)$ en $[-1, 1]$, con la banda $\\pm\\max\\abs{e}$", "Error $e(x) = e^x - p(x)$ on $[-1, 1]$, with band $\\pm\\max\\abs{e}$")} />
      </div>
      <Plot x={[-1, 1]} y={[-Y, Y]} equal={false} height={narrow ? 250 : 320} grid={false} axes={false} ticks={false} margin={{ left: 46, bottom: 22, top: 8, right: 10 }} ariaLabel={tr("Curva de error del polinomio de grado 3", "Degree-3 polynomial error curve")}>
        <Region f={() => emax} g={() => -emax} a={-1} b={1} color="var(--viz-5)" opacity={0.08} />
        {[-1, -0.5, 0, 0.5, 1].map((x) => (
          <g key={x}>
            <Segment from={[x, -Y]} to={[x, Y]} color="var(--viz-grid)" width={1} />
            <AxisText at={[x, -Y]} offset={[0, 12]}>{String(x).replace('-', '−')}</AxisText>
          </g>
        ))}
        {[-1, -0.5, 0, 0.5, 1].map((t) => (
          <AxisText key={t} at={[-1, t * Y * 0.85]} offset={[-6, 0]} anchor="end">{t === 0 ? '0' : sci(t * Y * 0.85, 1)}</AxisText>
        ))}
        <Segment from={[-1, 0]} to={[1, 0]} color="var(--viz-axis)" width={1.25} />
        <Segment from={[-1, emax]} to={[1, emax]} color="var(--viz-5)" width={1} dashed />
        <Segment from={[-1, -emax]} to={[1, -emax]} color="var(--viz-5)" width={1} dashed />
        <Segment from={[-1, best.h]} to={[1, best.h]} color="var(--ink-3)" width={1} dashed opacity={0.8} />
        <Segment from={[-1, -best.h]} to={[1, -best.h]} color="var(--ink-3)" width={1} dashed opacity={0.8} />
        <Curve points={gridX.filter((_, i) => i % 4 === 0).map((x, j) => [x, e[j * 4]] as [number, number])} color="var(--viz-1)" width={2.25} />
        {ext.map((p) => (
          <PointMark key={p.i} at={[p.x, p.e]} r={touching.includes(p) ? 6 : 3.5} color={p.e >= 0 ? 'var(--viz-2)' : 'var(--viz-3)'} hollow={!touching.includes(p)} />
        ))}
        {ref && ref.map((x, i) => <Segment key={`r${i}`} from={[x, -Y * 0.08]} to={[x, Y * 0.08]} color="var(--ink-2)" width={1.5} />)}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: 'error $e(x)$', color: 'var(--viz-1)', kind: 'line' },
            { label: tr('banda $\\pm\\max\\abs{e}$', 'band $\\pm\\max\\abs{e}$'), color: 'var(--viz-5)', kind: 'dash' },
            { label: tr('nivel óptimo $\\pm E^*$', 'optimal level $\\pm E^*$'), color: 'var(--ink-3)', kind: 'dash' },
            { label: tr("extremo positivo (lleno si toca la banda)", "positive extremum (filled if touching band)"), color: 'var(--viz-2)', kind: 'dot' },
            { label: tr("extremo negativo", "negative extremum"), color: 'var(--viz-3)', kind: 'dot' },
            ...(ref ? [{ label: tr("referencia de Remez", "Remez reference"), color: 'var(--ink-2)', kind: 'line' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}

/** De los extremos alternos, elige 5 consecutivos que contengan el de mayor |e|. */
function pick5(xs: number[], es: number[]): number[] {
  let g = 0;
  es.forEach((v, i) => {
    if (Math.abs(v) > Math.abs(es[g])) g = i;
  });
  const s = Math.max(0, Math.min(xs.length - 5, g - 2));
  return xs.slice(s, s + 5);
}
