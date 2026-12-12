import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Button, Readout, LineChart, RichText, Player, useStepper, useThemeTokens, useNarrow, rng, num, ROLE } from '@/widgets/kit';
import { relax, sineModes, parseColor, ramp, type RelaxMethod } from './lib';

/*
  Interactivo 3 de m09-l07: relajación de la ecuación de Poisson.
  Pregunta: ¿qué parte del error eliminan deprisa Jacobi y Gauss-Seidel, y cuál se les resiste?
  Malla 32 × 32 con contorno nulo. El error inicial es ruido uniforme en [−1, 1] (semilla fija). Para los métodos
  estacionarios el error evoluciona como e_{k+1} = G e_k; para CG se resuelve A x = 0 desde x₀ = e₀.
  Izquierda: el campo de error (escala ajustada a cada iteración). Derecha: |ê_ij|, sus coeficientes en la base de
  senos sin(iπx)sin(jπy), que son los autovectores de A: arriba a la izquierda las ondas largas, abajo a la derecha
  las cortas (escala logarítmica fija, de 10⁻⁶ al máximo inicial).
*/

const M = 32;
const SNAPS = [0, 1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 4000];
const MAXIT = 4000;
const METHODS: { value: RelaxMethod; label: string; color: string }[] = [
  { value: 'jacobi', label: 'Jacobi', color: 'var(--viz-8)' },
  { value: 'wjacobi', label: 'Jacobi ω = 2/3', color: 'var(--viz-2)' },
  { value: 'gs', label: 'Gauss-Seidel', color: 'var(--viz-3)' },
  { value: 'cg', label: 'CG', color: ROLE.u },
];

function initialError(seed: number) {
  const g = rng(seed);
  const e = new Float64Array(M * M);
  for (let i = 0; i < M * M; i++) e[i] = 2 * g.uniform() - 1;
  return e;
}

type Runs = Record<RelaxMethod, ReturnType<typeof relax>>;

function Field({ data, kind, size, locale }: { data: Float64Array; kind: 'field' | 'modes'; size: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const ref = useRef<HTMLCanvasElement>(null);
  const tk = useThemeTokens();
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const img = g.createImageData(M, M);
    const neg = parseColor(tk.divNeg);
    const mid = parseColor(tk.divMid);
    const pos = parseColor(tk.divPos);
    const seq = [parseColor(tk.surface), ...tk.seq.map(parseColor)];
    let maxAbs = 0;
    for (let i = 0; i < data.length; i++) maxAbs = Math.max(maxAbs, Math.abs(data[i]));
    for (let i = 0; i < M; i++)
      for (let j = 0; j < M; j++) {
        const v = data[i * M + j];
        let c: [number, number, number];
        if (kind === 'field') {
          const t = maxAbs > 0 ? v / maxAbs : 0;
          c = t < 0 ? ramp([mid, neg], -t) : ramp([mid, pos], t);
        } else {
          // log10 |ê| de −6 a log10(2.5), escala fija
          const t = (Math.log10(Math.abs(v) + 1e-30) + 6) / (6 + Math.log10(2.5));
          c = ramp(seq, t);
        }
        const o = 4 * (i * M + j);
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }, [data, kind, tk]);
  return (
    <canvas
      ref={ref}
      width={M}
      height={M}
      style={{ width: size, height: size, imageRendering: 'pixelated', borderRadius: 6, border: '1px solid var(--viz-grid)', display: 'block' }}
      aria-label={kind === 'field' ? tr("Campo de error en la malla", "Error field on the grid") : tr("Amplitud de cada modo de seno del error", "Amplitude of each sine mode of the error")}
    />
  );
}

export default function PoissonRelaxation({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [method, setMethod] = useState<RelaxMethod>('wjacobi');
  const [seed, setSeed] = useState(7);
  const [runs, setRuns] = useState<Runs | null>(null);
  const stepper = useStepper(SNAPS.length, { interval: 700 });
  const START = SNAPS.indexOf(50);
  // el estado inicial ya enseña el fenómeno: k = 50, ruido eliminado y onda larga intacta
  useEffect(() => stepper.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const e0 = initialError(seed);
    // se calcula en el navegador (no en SSR): unos 10⁸ flops entre los cuatro métodos
    const id = window.setTimeout(() => {
      const out = {} as Runs;
      for (const m of METHODS) out[m.value] = relax(m.value, e0, M, MAXIT, SNAPS);
      setRuns(out);
    }, 30);
    return () => window.clearTimeout(id);
  }, [seed]);

  const k = SNAPS[stepper.step];
  const run = runs?.[method];
  const field = run?.shots.get(k) ?? null;
  const modes = useMemo(() => (field ? sineModes(field, M) : null), [field]);

  const stats = useMemo(() => {
    if (!run || !modes) return null;
    let tot = 0;
    let low = 0;
    let high = 0;
    let best = 0;
    let bi = 0;
    let bj = 0;
    for (let i = 0; i < M; i++)
      for (let j = 0; j < M; j++) {
        const v = modes[i * M + j] ** 2;
        tot += v;
        if (i < 4 && j < 4) low += v;
        if (i >= M - 4 && j >= M - 4) high += v;
        if (v > best) {
          best = v;
          bi = i + 1;
          bj = j + 1;
        }
      }
    return { rel: run.norms[k] / run.norms[0], low: tot > 0 ? low / tot : 0, high: tot > 0 ? high / tot : 0, bi, bj };
  }, [run, modes, k]);

  const series = useMemo(() => {
    if (!runs) return [];
    return METHODS.map((m, index) => {
      const nr = runs[m.value].norms;
      const pts: [number, number][] = [];
      // muestreo logarítmico del eje de iteraciones (x = k + 1)
      for (let i = 0; i <= 200; i++) {
        const kk = Math.min(MAXIT, Math.round(10 ** ((Math.log10(MAXIT + 1) * i) / 200)) - 1);
        if (pts.length && pts[pts.length - 1][0] === kk + 1) continue;
        pts.push([kk + 1, Math.max(1e-10, nr[kk] / nr[0])]);
      }
      return { name: m.label, points: pts, color: m.color, dashed: index % 2 === 1 };
    });
  }, [runs]);

  const size = narrow ? 150 : 200;
  const reset = () => {
    setMethod('wjacobi');
    setSeed(7);
    stepper.reset();
    stepper.setStep(START);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Reproduce las iteraciones con cada método. Fíjate en qué esquina del mapa de modos se apaga primero.", "Play the iterations for each method. Notice which corner of the mode map fades first.")}
      controls={
        <>
          <Segmented label={tr("Método", "Method")} value={method} options={METHODS.map(({ value, label }) => ({ value, label }))} onChange={setMethod} />
          <Player stepper={stepper} label={(s) => `k = ${SNAPS[s]}`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otro error aleatorio", "Another random error")}</Button>
        </>
      }
      readouts={
        stats && (
          <>
            <Readout label={tr("Iteración $k$", "Iteration $k$")} value={String(k)} />
            <Readout label="$\norm{\vb{e}_k}_2 / \norm{\vb{e}_0}_2$" value={stats.rel < 1e-3 ? stats.rel.toExponential(2) : num(stats.rel, 4)} emphasis />
            <Readout label={tr("Energía en ondas largas ($i, j \\le 4$)", "Energy in long waves ($i, j \\le 4$)")} value={`${num(100 * stats.low, 1)} %`} />
            <Readout label={tr("Energía en ondas cortas ($i, j \\ge 29$)", "Energy in short waves ($i, j \\ge 29$)")} value={`${num(100 * stats.high, 1)} %`} />
            <Readout label={tr("Modo dominante $(i, j)$", "Dominant mode $(i, j)$")} value={`(${stats.bi}, ${stats.bj})`} />
          </>
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem', justifyItems: 'center' }}>
        {[
          { kind: 'field' as const, title: tr("Error $e_k$ en la malla", "Error $e_k$ on the grid") },
          { kind: 'modes' as const, title: tr('Modos $\\abs{\\hat e_{ij}}$: $i \\downarrow$, $j \\rightarrow$', 'Modes $\\abs{\\hat e_{ij}}$: $i \\downarrow$, $j \\rightarrow$') },
        ].map((p) => (
          <div key={p.kind} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center' }}>
              <RichText text={p.title} />
            </div>
            {field && modes ? <Field locale={locale} data={p.kind === 'field' ? field : modes} kind={p.kind} size={size} /> : <div style={{ width: size, height: size, borderRadius: 6, border: '1px solid var(--viz-grid)' }} />}
            <div style={{ font: '0.7rem var(--font-sans)', color: 'var(--ink-3)', textAlign: 'center' }}>
              {p.kind === 'field' ? tr("azul negativo, rojo positivo; escala de cada paso", "blue negative, red positive; scaled at each step") : tr("color del fondo: amplitud despreciable; azul: grande", "background color: negligible amplitude; blue: large")}
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: '0.75rem' }}>
        {runs ? (
          <>
            <LineChart series={series.slice(0, 2)} height={narrow ? 220 : 250} marker={k + 1} x={{ label: tr("iteración k + 1", "iteration k + 1"), log: true, domain: [1, MAXIT + 1] }} y={{ label: '‖e_k‖ / ‖e_0‖', log: true, domain: [1e-10, 1.5] }} />
            <LineChart series={series.slice(2, 4)} height={narrow ? 220 : 250} marker={k + 1} x={{ label: tr("iteración k + 1", "iteration k + 1"), log: true, domain: [1, MAXIT + 1] }} y={{ label: '‖e_k‖ / ‖e_0‖', log: true, domain: [1e-10, 1.5] }} />
          </>
        ) : (
          <div style={{ height: narrow ? 220 : 250 }} />
        )}
      </div>
    </Widget>
  );
}
