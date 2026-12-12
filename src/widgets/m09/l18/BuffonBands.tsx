import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, LineChart, Button, Player, useStepper, useWidth, useNarrow, r2, fmtCount, pct } from '@/widgets/kit';
import { makeThrower, piEstimate, exactCoverage, pHit, Z95, type BuffonMode, type Throw } from './lib';

/*
  Interactivo 1 de m09-l18: Buffon y las bandas de error.
  Pregunta: ¿cómo se estrecha el intervalo de Monte Carlo y con qué frecuencia contiene el valor real?
  Modelo: dardos uniformes en [0, 1]² (acierto si x² + y² ≤ 1, p = π/4, π̂ = 4K/N) o agujas de Buffon con ℓ = t
  (p = 2/π, π̂ = 2N/K, error estándar por el método delta). Todo se simula con rng(seed) del kit; las agujas toman
  su dirección por rechazo en el disco, sin usar π. La cobertura «exacta» suma la masa binomial de los K cuyo
  intervalo de Wald contiene π; el bosque de la derecha son 40 réplicas independientes con N lanzamientos cada una.
*/

const NMAX = 100_000;
const EXP_MIN = 1;
const EXP_MAX = 5;
const STEPS = 81;
const expAt = (i: number) => EXP_MIN + ((EXP_MAX - EXP_MIN) * i) / (STEPS - 1);
const nAt = (i: number) => Math.round(10 ** expAt(i));
const DRAW_MAX: Record<BuffonMode, number> = { dardos: 1500, agujas: 260 };
const REPS = 40;
const INIT = 40; // N = 1000
const YLO = 2.3;
const YHI = 4.0;
const clampY = (v: number) => Math.min(YHI, Math.max(YLO, v));

const C_HIT = 'var(--viz-1)';
const C_MISS = 'var(--viz-2)';
const C_OUT = 'var(--viz-8)';

function ThrowsPanel({ mode, throws, locale }: { mode: BuffonMode; throws: Throw[]; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, w] = useWidth<HTMLDivElement>(320, 200);
  const size = Math.min(w, 300);
  const pad = 6;
  const span = mode === 'dardos' ? 1 : 3;
  const sc = (size - 2 * pad) / span;
  const X = (x: number) => r2(pad + x * sc);
  const Y = (y: number) => r2(size - pad - y * sc);
  const arc = Array.from({ length: 61 }, (_, i) => {
    const a = (i / 60) * (Math.PI / 2);
    return `${i === 0 ? 'M' : 'L'}${X(Math.cos(a))},${Y(Math.sin(a))}`;
  }).join(' ');
  return (
    <div ref={ref} style={{ minWidth: 0, display: 'flex', justifyContent: 'center' }}>
      <svg width={size} height={size} role="img" aria-label={mode === 'dardos' ? tr("Dardos en el cuadrado unidad", "Darts in the unit square") : tr("Agujas sobre rectas paralelas", "Needles over parallel lines")}>
        <rect x={pad} y={pad} width={r2(size - 2 * pad)} height={r2(size - 2 * pad)} fill="none" stroke="var(--line-strong)" strokeWidth={1} />
        {mode === 'dardos' ? (
          <>
            <path d={`${arc} L${X(0)},${Y(0)} Z`} fill="var(--viz-1)" opacity={0.07} />
            <path d={arc} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
            {throws.map((t, i) => (
              <circle key={i} cx={X(t.x)} cy={Y(t.y)} r={throws.length > 600 ? 1.4 : 2.2} fill={t.hit ? C_HIT : C_MISS} opacity={0.8} />
            ))}
          </>
        ) : (
          <>
            {[0, 1, 2, 3].map((k) => (
              <line key={k} x1={X(0)} x2={X(3)} y1={Y(k)} y2={Y(k)} stroke="var(--ink-2)" strokeWidth={1.4} />
            ))}
            {throws.map((t, i) => (
              <line key={i} x1={X(t.x - t.c / 2)} y1={Y(t.y - t.s / 2)} x2={X(t.x + t.c / 2)} y2={Y(t.y + t.s / 2)} stroke={t.hit ? C_HIT : C_MISS} strokeWidth={1.3} opacity={0.75} />
            ))}
          </>
        )}
      </svg>
    </div>
  );
}

function Forest({ reps, locale }: { reps: { est: number; se: number; covers: boolean }[]; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, w] = useWidth<HTMLDivElement>(320, 200);
  const H = 220;
  const L = 34;
  const R = 6;
  const T = 8;
  const B = 18;
  const lo = 2.6;
  const hi = 3.7;
  const Y = (v: number) => r2(T + ((hi - Math.min(hi, Math.max(lo, v))) / (hi - lo)) * (H - T - B));
  const dx = (w - L - R) / reps.length;
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg width={w} height={H} role="img" aria-label={tr("Intervalos de 40 réplicas", "Intervals from 40 replicates")}>
        {[2.8, 3.0, 3.2, 3.4, 3.6].map((v) => (
          <g key={v}>
            <line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={L - 5} y={Y(v) + 4} textAnchor="end" style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
              {v.toFixed(1)}
            </text>
          </g>
        ))}
        <line x1={L} x2={w - R} y1={Y(Math.PI)} y2={Y(Math.PI)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
        {reps.map((r, i) => {
          const x = r2(L + (i + 0.5) * dx);
          const col = r.covers ? C_HIT : C_OUT;
          return (
            <g key={i}>
              <line x1={x} x2={x} y1={Y(r.est + Z95 * r.se)} y2={Y(r.est - Z95 * r.se)} stroke={col} strokeWidth={Math.max(1.5, Math.min(3, dx * 0.45))} strokeLinecap="round" />
              <circle cx={x} cy={Y(r.est)} r={2.2} fill={col} />
            </g>
          );
        })}
      </svg>
      <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)', textAlign: 'center' }}>{tr("40 réplicas con la misma N; en rojo, las que no contienen π", "40 replicates with the same N; red indicates intervals that miss π")}</div>
    </div>
  );
}

export default function BuffonBands({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [mode, setMode] = useState<BuffonMode>('dardos');
  const [seed, setSeed] = useState(1);
  const stepper = useStepper(STEPS, { interval: 160 });
  // estado inicial N = 1000 (paso 40); el reproductor recorre N de 10 a 10⁵
  useEffect(() => stepper.setStep(INIT), []); // eslint-disable-line react-hooks/exhaustive-deps
  const i = stepper.step;
  const N = nAt(i);

  // trayectoria de la semilla actual: aciertos acumulados en cada N de la rejilla
  const traj = useMemo(() => {
    const thr = makeThrower(mode, seed);
    const drawn: Throw[] = [];
    const hitsAt: number[] = [];
    let k = 0;
    let next = 0;
    for (let n = 1; n <= NMAX; n++) {
      const t = thr();
      if (t.hit) k++;
      if (n <= DRAW_MAX[mode]) drawn.push(t);
      while (next < STEPS && nAt(next) === n) {
        hitsAt.push(k);
        next++;
      }
    }
    return { drawn, hitsAt };
  }, [mode, seed]);

  // 40 réplicas independientes con N lanzamientos
  const reps = useMemo(() => {
    return Array.from({ length: REPS }, (_, j) => {
      const thr = makeThrower(mode, 1000 + 97 * j + seed);
      let k = 0;
      for (let n = 0; n < N; n++) if (thr().hit) k++;
      const { est, se } = piEstimate(mode, k, N);
      return { est, se, covers: Number.isFinite(est) && Math.abs(est - Math.PI) <= Z95 * se };
    });
  }, [mode, N, seed]);

  const cover = useMemo(() => exactCoverage(mode, N), [mode, N]);

  const series = useMemo(() => {
    const pts: [number, number][] = [];
    const band: [number, number, number][] = [];
    for (let j = 0; j <= i; j++) {
      const n = nAt(j);
      const { est, se } = piEstimate(mode, traj.hitsAt[j], n);
      if (!Number.isFinite(est)) continue;
      pts.push([n, clampY(est)]);
      band.push([n, clampY(est - Z95 * se), clampY(est + Z95 * se)]);
    }
    return [
      { name: tr("Estimación ± 1.96 SE", "Estimate ± 1.96 SE"), points: pts, band, color: C_HIT },
      { name: 'π', points: [[10, Math.PI], [NMAX, Math.PI]] as [number, number][], color: 'var(--ink-2)', dashed: true },
    ];
  }, [traj, i, mode, locale]);

  const cur = piEstimate(mode, traj.hitsAt[i], N);
  const inside = Number.isFinite(cur.est) && Math.abs(cur.est - Math.PI) <= Z95 * cur.se;
  const shown = traj.drawn.slice(0, Math.min(N, DRAW_MAX[mode]));
  const nCover = reps.filter((r) => r.covers).length;
  const sigma = mode === 'dardos' ? 4 * Math.sqrt(pHit('dardos') * (1 - pHit('dardos'))) : Math.sqrt(Math.PI ** 3 / 2 - Math.PI ** 2);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setMode('dardos');
        setSeed(1);
        stepper.setPlaying(false);
        stepper.setStep(INIT);
      }}
      hint={tr("Pulsa reproducir: la banda se estrecha como 1/√N. Cambia de semilla varias veces y cuenta cuántas veces la banda deja fuera a π. Prueba N = 10 con dardos: la cobertura exacta baja mucho del 95 %.", "Press play: the band narrows as 1/√N. Change seed several times and count how often the band misses π. Try N = 10 with darts: exact coverage falls well below 95%.")}
      controls={
        <>
          <Segmented label={tr("Experimento", "Experiment")} value={mode} options={[{ value: 'dardos', label: tr("Dardos", "Darts") }, { value: 'agujas', label: tr("Agujas de Buffon", "Buffon needles") }]} onChange={(m) => setMode(m)} />
          <Player stepper={stepper} label={(s) => `N = ${fmtCount(nAt(s))}`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr('Otra semilla', 'Another seed')} ({seed})</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Estimación de π", "Estimate of π")} value={Number.isFinite(cur.est) ? cur.est.toFixed(4) : '∞'} emphasis color={C_HIT} />
          <Readout label={tr("Error estándar estimado", "Estimated standard error")} value={Number.isFinite(cur.se) ? cur.se.toFixed(4) : '∞'} />
          <Readout label={tr("σ por lanzamiento", "σ per throw")} value={sigma.toFixed(3)} />
          <Readout label={tr("Cobertura exacta del IC al 95 %", "Exact 95% CI coverage")} value={pct(cover, 1)} />
          <Readout label={tr("Réplicas que contienen π", "Replicates containing π")} value={`${nCover} ${tr('de', 'of')} ${REPS}`} color={nCover < REPS ? C_OUT : undefined} />
          <Callout tone={inside ? 'good' : 'warn'}>
            <RichText text={locale === 'en' ? (inside ? `With this seed, $\\pi$ is inside the band at $N = ${N}$.` : `With this seed, the band at $N = ${N}$ misses $\\pi$; see the exact coverage above.`) : inside ? `Con esta semilla, $\\pi$ está dentro de la banda en $N = ${N}$.` : `Con esta semilla, la banda en $N = ${N}$ deja fuera a $\\pi$; consulta la cobertura exacta de arriba.`} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <ThrowsPanel mode={mode} throws={shown} locale={locale} />
          <div style={{ textAlign: 'center', font: '12px var(--font-sans)', color: 'var(--ink-3)', marginTop: 4 }}>
            {locale === 'en' ? (N > DRAW_MAX[mode] ? `showing the first ${DRAW_MAX[mode]} of ${fmtCount(N)}` : `${fmtCount(N)} throws`) : N > DRAW_MAX[mode] ? `se dibujan los ${DRAW_MAX[mode]} primeros de ${fmtCount(N)}` : `${fmtCount(N)} lanzamientos`}; {tr('aciertos en azul', 'hits in blue')}
          </div>
        </div>
        <Forest reps={reps} locale={locale} />
      </div>
      <LineChart height={narrow ? 220 : 250} series={series} x={{ label: tr("lanzamientos N", "throws N"), log: true, domain: [10, NMAX] }} y={{ label: tr("estimación de π", "estimate of π"), domain: [YLO, YHI] }} endDots />
    </Widget>
  );
}
