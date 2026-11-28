import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, Callout, RichText, Player, useStepper, useNarrow, useWidth, rng, num, r2 } from '@/widgets/kit';
import { randomOrthogonal, matmul, transpose, hessenberg, qrStepTridiag, wilkinsonShift, copy, type Mat } from './lib';
import { useMounted } from './useMounted';

/*
  Interactivo 2 de m09-l06: el algoritmo QR en un mapa de calor.
  Pregunta: ¿qué hacen los desplazamientos y la deflación, y por qué el de Wilkinson y no el de Rayleigh?
  Modelo explícito (calculado aquí en float64):
    - «Espectro 8 … 0.5»: A = Q diag(8, 6.5, 5, 4, 3, 2, 1.2, 0.5) Qᵀ con Q ortogonal aleatoria de semilla fija.
    - «Espectro ±»: tridiagonal simétrica de diagonal nula (la matriz de Golub-Kahan de una bidiagonal 4×4),
      cuyos autovalores son ±σᵢ.
  Fotograma 0: la matriz; fotograma 1: tras la reducción de Householder a tridiagonal; después, un paso QR por
  fotograma sobre el bloque activo inferior (desplazamiento elegido) con deflación cuando
  |t_{k+1,k}| ≤ 10⁻¹⁴ (|t_kk| + |t_{k+1,k+1}|). Mapa: log₁₀|t_ij| en 7 tramos de la rampa secuencial.
*/

type Mode = 'none' | 'rayleigh' | 'wilkinson';
type Which = 'pos' | 'pm';
const N = 8;
const MAX_STEPS = 200;
const TOL = 1e-14;
const LAMS = [8, 6.5, 5, 4, 3, 2, 1.2, 0.5];
const OFF_PM = [1, 0.8, 1.2, 0.6, 0.9, 0.7, 1.1];

function startMatrix(which: Which): Mat {
  if (which === 'pm') {
    const T: Mat = Array.from({ length: N }, () => new Array(N).fill(0));
    OFF_PM.forEach((b, k) => {
      T[k][k + 1] = b;
      T[k + 1][k] = b;
    });
    return T;
  }
  const g = rng(2024);
  const Q = randomOrthogonal(N, () => g.normal());
  const D = LAMS.map((l, i) => LAMS.map((_, j) => (i === j ? l : 0)));
  const A = matmul(matmul(Q, D), transpose(Q));
  return A.map((r, i) => r.map((_, j) => (A[i][j] + A[j][i]) / 2));
}

type Frame = { T: Mat; lo: number; hi: number; mu: number | null; deflated: number; phase: 'orig' | 'hess' | 'qr'; done: boolean };

function simulate(which: Which, mode: Mode): Frame[] {
  const A = startMatrix(which);
  const frames: Frame[] = [{ T: copy(A), lo: 0, hi: N - 1, mu: null, deflated: 0, phase: 'orig', done: false }];
  const T = hessenberg(A);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      if (Math.abs(i - j) > 1) T[i][j] = 0;
      else if (i > j) T[i][j] = T[j][i] = (T[i][j] + T[j][i]) / 2;
    }
  let hi = N - 1;
  let deflated = 0;
  // criterio relativo a la diagonal vecina, con un suelo relativo a ‖T‖ para cuando la diagonal es nula
  const normT = Math.max(...T.map((r) => r.reduce((s, a) => s + Math.abs(a), 0)));
  const small = (k: number) => Math.abs(T[k][k - 1]) <= TOL * Math.max(Math.abs(T[k][k]) + Math.abs(T[k - 1][k - 1]), 1e-2 * normT);
  const deflate = () => {
    // deflación por abajo y búsqueda del bloque activo
    while (hi > 0 && small(hi)) {
      T[hi][hi - 1] = T[hi - 1][hi] = 0;
      hi--;
      deflated++;
    }
    if (hi === 0) return 0;
    let lo = hi - 1;
    while (lo > 0 && !small(lo)) lo--;
    if (lo > 0) T[lo][lo - 1] = T[lo - 1][lo] = 0;
    return lo;
  };
  let lo = deflate();
  frames.push({ T: copy(T), lo, hi, mu: null, deflated, phase: 'hess', done: hi === 0 });
  for (let s = 0; s < MAX_STEPS && hi > 0; s++) {
    // si el bloque activo tiene tamaño 1 (deflación en medio), sube
    const mu = mode === 'none' ? 0 : mode === 'rayleigh' ? T[hi][hi] : wilkinsonShift(T[hi - 1][hi - 1], T[hi][hi - 1], T[hi][hi]);
    qrStepTridiag(T, lo, hi, mu);
    lo = deflate();
    frames.push({ T: copy(T), lo, hi, mu, deflated, phase: 'qr', done: hi === 0 });
  }
  return frames;
}

const BINS: { min: number; color: string; label: string }[] = [
  { min: 0, color: 'var(--seq-700)', label: '≥ 1' },
  { min: -1, color: 'var(--seq-600)', label: '10⁻¹' },
  { min: -3, color: 'var(--seq-500)', label: '10⁻³' },
  { min: -6, color: 'var(--seq-400)', label: '10⁻⁶' },
  { min: -9, color: 'var(--seq-300)', label: '10⁻⁹' },
  { min: -12, color: 'var(--seq-200)', label: '10⁻¹²' },
  { min: -Infinity, color: 'var(--seq-100)', label: '< 10⁻¹²' },
];
const cellColor = (v: number) => {
  if (v === 0) return 'var(--viz-surface)';
  const l = Math.log10(Math.abs(v));
  return BINS.find((b) => l >= b.min)!.color;
};

function Heat({ f, size, locale }: { f: Frame; size: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const pad = 4;
  const c = (size - 2 * pad) / N;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={tr("Mapa de calor de |t_ij|", "Heatmap of |t_ij|")} style={{ display: 'block', margin: '0 auto' }}>
      {f.T.map((row, i) =>
        row.map((v, j) => (
          <rect key={`${i}-${j}`} x={r2(pad + j * c)} y={r2(pad + i * c)} width={r2(c - 1.5)} height={r2(c - 1.5)} rx={2} fill={cellColor(v)} stroke="var(--viz-grid)" strokeWidth={v === 0 ? 1 : 0} />
        )),
      )}
      {f.phase !== 'orig' && f.hi > 0 && (
        <rect x={r2(pad + f.lo * c - 2)} y={r2(pad + f.lo * c - 2)} width={r2((f.hi - f.lo + 1) * c + 2.5)} height={r2((f.hi - f.lo + 1) * c + 2.5)} fill="none" stroke="var(--viz-5)" strokeWidth={2.5} rx={3} />
      )}
      {f.phase !== 'orig' &&
        Array.from({ length: N }, (_, i) => i)
          .filter((i) => i > f.hi || (f.hi === 0 && f.done))
          .map((i) => <circle key={`d${i}`} cx={r2(pad + i * c + c / 2 - 0.75)} cy={r2(pad + i * c + c / 2 - 0.75)} r={r2(Math.max(2, c * 0.12))} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.2} />)}
    </svg>
  );
}

function SubdiagChart({ frames, k, width, height, locale }: { frames: Frame[]; k: number; width: number; height: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const h = height;
  const m = { l: 58, r: 10, t: 10, b: 34 };
  const n = frames.length - 1;
  const W = width - m.l - m.r;
  const H = h - m.t - m.b;
  const sx = (i: number) => r2(m.l + (W * Math.max(0, i - 1)) / Math.max(1, n - 1));
  const sy = (l: number) => r2(m.t + (H * (1 - l)) / 17);
  const lines: { pts: string; active: boolean; end: [number, number] | null }[] = [];
  for (let q = 0; q < N - 1; q++) {
    const pts: [number, number][] = [];
    let end: [number, number] | null = null;
    for (let i = 1; i <= n; i++) {
      const v = Math.abs(frames[i].T[q + 1][q]);
      if (v === 0) {
        if (pts.length) end = pts[pts.length - 1];
        break;
      }
      pts.push([sx(i), sy(Math.max(-16, Math.min(1, Math.log10(v))))]);
    }
    const last = frames[Math.min(k, n)];
    lines.push({ pts: pts.map((p) => p.join(',')).join(' '), active: last.phase !== 'orig' && q === last.hi - 1, end });
  }
  const ticksY = [0, -4, -8, -12, -16];
  const stepTicks = (() => {
    const steps = n - 1;
    const st = steps <= 20 ? 5 : steps <= 60 ? 10 : 50;
    const out: number[] = [];
    for (let s = 0; s <= steps; s += st) out.push(s);
    return out;
  })();
  return (
    <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} role="img" aria-label={tr("Elementos subdiagonales en escala logarítmica", "Subdiagonal entries on a log scale")} style={{ display: 'block' }}>
      {ticksY.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={width - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" strokeWidth={1} />
          <text x={m.l - 6} y={sy(t) + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {t === 0 ? '1' : `1e${t}`.replace('-', '−')}
          </text>
        </g>
      ))}
      {stepTicks.map((s) => (
        <text key={s} x={sx(s + 1)} y={h - m.b + 16} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
          {s}
        </text>
      ))}
      <text x={m.l + W / 2} y={h - 4} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
        {tr("pasos QR tras la reducción", "QR steps after reduction")}
      </text>
      <text x={12} y={r2(m.t + H / 2)} textAnchor="middle" fontSize={11} fill="var(--ink-2)" transform={`rotate(-90 12 ${r2(m.t + H / 2)})`}>
        |t(k+1, k)|
      </text>
      {k >= 1 && <line x1={sx(Math.min(k, n))} x2={sx(Math.min(k, n))} y1={m.t} y2={m.t + H} stroke="var(--ink-3)" strokeDasharray="3 3" />}
      {lines.map((L, q) => (
        <g key={q}>
          <polyline points={L.pts} fill="none" stroke={L.active ? 'var(--viz-5)' : 'var(--viz-1)'} strokeWidth={L.active ? 2.4 : 1.4} opacity={L.active ? 1 : 0.55} />
          {L.end && <circle cx={L.end[0]} cy={L.end[1]} r={3} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.2} />}
        </g>
      ))}
    </svg>
  );
}

export default function QRHeatmap({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [which, setWhich] = useState<Which>('pos');
  const [mode, setMode] = useState<Mode>('wilkinson');
  const frames = useMemo(() => simulate(which, mode), [which, mode]);
  const stepper = useStepper(frames.length, { interval: 380, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  // al cambiar de matriz o de desplazamiento se muestra el estado final, con toda la historia en la gráfica
  useEffect(() => {
    setPlaying(false);
    setStep(frames.length - 1);
  }, [frames, setStep, setPlaying]);
  const narrow = useNarrow();
  const mounted = useMounted();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const k = Math.min(stepper.step, frames.length - 1);
  const f = frames[k];
  const finished = frames[frames.length - 1].done;
  const qrSteps = frames.length - 2;
  const heatSize = Math.min(narrow ? Math.min(w, 300) : 280, w);
  const chartW = narrow ? w : Math.max(260, w - heatSize - 16);
  const sub = f.hi > 0 ? Math.abs(f.T[f.hi][f.hi - 1]) : 0;
  const prevSub = k >= 2 && frames[k - 1].hi === f.hi && f.hi > 0 ? Math.abs(frames[k - 1].T[f.hi][f.hi - 1]) : null;
  const gained = prevSub && sub > 0 ? Math.log10(prevSub / sub) : null;
  const eigFound = f.phase === 'orig' ? [] : f.T.map((r, i) => r[i]).filter((_, i) => i > f.hi || (f.done && i === 0));

  const phaseText = f.phase === 'orig' ? tr("matriz original", "original matrix") : f.phase === 'hess' ? tr("tras la reducción a tridiagonal", "after tridiagonal reduction") : `${tr('paso QR', 'QR step')} ${k - 1}`;
  const status = locale === 'en' ? (!finished && mode === 'none' && which === 'pm' ? 'Eigenvalues come in $\\pm\\sigma_i$ pairs of equal magnitude: entries separating distinct pairs vanish, but not those inside a pair, and the final $2\\times 2$ block never converges.' : !finished && mode === 'rayleigh' && which === 'pm' ? 'The diagonal is zero and remains so: the Rayleigh shift is always 0, equivalent to no shift, and the final $2\\times 2$ block does not advance.' : !finished ? `It does not finish in ${MAX_STEPS} steps: unshifted convergence is linear, with factors $|\\lambda_{j+1}/\\lambda_j|$ near 1.` : null) :
    !finished && mode === 'none' && which === 'pm'
      ? 'Los autovalores van por pares $\\pm\\sigma_i$ del mismo módulo: se apagan los elementos que separan pares distintos, pero no los de dentro de un par, y el bloque $2\\times 2$ final no converge nunca.'
      : !finished && mode === 'rayleigh' && which === 'pm'
        ? 'La diagonal es nula y sigue siéndolo: el desplazamiento de Rayleigh vale siempre 0, es lo mismo que no desplazar y el bloque $2\\times 2$ final no avanza.'
        : !finished
          ? `No termina en ${MAX_STEPS} pasos: la convergencia sin desplazamiento es lineal, con factores $|\\lambda_{j+1}/\\lambda_j|$ cercanos a 1.`
          : null;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setWhich('pos');
        setMode('wilkinson');
        stepper.setPlaying(false);
        stepper.setStep(frames.length - 1);
      }}
      hint={tr("Reproduce desde el principio. Cambia el desplazamiento y mira la curva rosa: una recta (lineal) o un desplome que triplica las cifras (cúbica). Prueba después el espectro ±.", "Play from the beginning. Change the shift and watch the pink curve: a straight line (linear) or a plunge tripling the digits (cubic). Then try the ± spectrum.")}
      controls={
        <>
          <Segmented<Which>
            label={tr("Matriz", "Matrix")}
            value={which}
            onChange={(v) => {
              setWhich(v);
              stepper.setPlaying(false);
            }}
            options={[
              { value: 'pos', label: tr("Espectro 8 … 0.5", "Spectrum 8 … 0.5") },
              { value: 'pm', label: tr('Espectro $\\pm\\sigma_i$', 'Spectrum $\\pm\\sigma_i$') },
            ]}
          />
          <Segmented<Mode>
            label={tr("Desplazamiento", "Shift")}
            value={mode}
            onChange={(v) => {
              setMode(v);
              stepper.setPlaying(false);
            }}
            options={[
              { value: 'none', label: tr("Ninguno", "None") },
              { value: 'rayleigh', label: 'Rayleigh' },
              { value: 'wilkinson', label: 'Wilkinson' },
            ]}
          />
          <Player stepper={stepper} label={(s) => (s === 0 ? 'original' : s === 1 ? 'Householder' : `${tr('paso', 'step')} ${s - 1}`)} />
        </>
      }
      readouts={!mounted ? <Readout label={tr("Calculando", "Computing")} value="…" /> :
        <>
          <Readout label={tr("Fotograma", "Frame")} value={phaseText} />
          <Readout label={tr("Desplazamiento $\\mu$ de este paso", "Shift $\\mu$ at this step")} value={f.mu === null ? '−' : num(f.mu, 6)} />
          <Readout label={tr("$|t_{m,m-1}|$ del bloque activo", "$|t_{m,m-1}|$ of active block")} value={f.hi > 0 ? (sub === 0 ? '0' : sub.toExponential(1).replace('-', '−')) : '−'} color="var(--viz-5)" />
          <Readout label={tr("Cifras ganadas en este paso", "Digits gained this step")} value={gained === null ? '−' : num(gained, 1)} />
          <Readout label={tr("Autovalores deflactados", "Deflated eigenvalues")} value={`${f.phase === 'orig' ? 0 : eigFound.length} ${tr('de', 'of')} ${N}`} emphasis />
          <Readout label={tr("Pasos QR en total", "Total QR steps")} value={finished ? String(qrSteps) : `${tr('más de', 'more than')} ${MAX_STEPS}`} />
          {eigFound.length > 0 && (
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>
              {tr('Encontrados', 'Found')}: {eigFound.map((x) => num(x, 4)).join(' · ')}
            </div>
          )}
          {status && (
            <Callout tone="warn">
              <RichText text={status} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: narrow ? 'column' : 'row', gap: 16, alignItems: 'center', minWidth: 0 }}>
        <div style={{ flex: '0 0 auto' }}>
          <Heat locale={locale} f={f} size={heatSize} />
        </div>
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          <SubdiagChart locale={locale} frames={frames} k={k} width={chartW} height={narrow ? 210 : Math.max(220, heatSize - 10)} />
        </div>
      </div>
      <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.9rem', alignItems: 'center', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
        <RichText text="$|t_{ij}|$:" />
        {BINS.map((b) => (
          <span key={b.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 12, height: 12, borderRadius: 2, background: b.color, display: 'inline-block' }} />
            {b.label}
          </span>
        ))}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 12, height: 12, borderRadius: 2, background: 'var(--viz-surface)', border: '1px solid var(--viz-grid)', display: 'inline-block' }} />
          0 {tr('exacto', 'exact')}
        </span>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: tr("bloque activo y su último elemento subdiagonal", "active block and its last subdiagonal entry"), color: 'var(--viz-5)', kind: 'line' },
            { label: tr("resto de elementos subdiagonales", "other subdiagonal entries"), color: 'var(--viz-1)', kind: 'line' },
            { label: tr("deflación (autovalor aislado)", "deflation (isolated eigenvalue)"), color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
