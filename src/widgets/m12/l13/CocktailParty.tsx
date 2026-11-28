import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import { Widget, Slider, Button, Readout, Callout, RichText, MatrixInput, Legend, rng, num, useWidth, useNarrow, r2 } from '@/widgets/kit';
import { amariIndex, applyAffine, corr, det, fasticaSym, matMul, moments, panelTitle, whiten, type Mat } from './lib';

/*
  Interactivo 1 de m12-l13: el problema del cóctel.
  Modelo explícito: tres fuentes muestreadas a 8000 Hz durante 1.5 s (12000 muestras), centradas y con varianza 1:
    s1 = sen(2π·330 t) (tono), s2 = diente de sierra de 110 Hz, s3 = ruido impulsivo b_t·g_t con b_t ~ Bern(0.03) y g_t ~ N(0, 1) (rng(7)).
  Mezclas x = A s con la A que edita el lector. ICA: centrado, blanqueado con C^{-1/2} y FastICA simétrica con G = log cosh,
  estimadas con las n primeras muestras de una permutación fija (rng(11)) y aplicadas a toda la señal. Arranque W0 fijo (rng(3)).
  Índice de Amari de P = W V A (normalizado a [0, 1]).
*/

const FS = 8000;
const N = 12000;
const NAMES = ['tono', 'sierra', 'impulsos'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];

const standardize = (a: Float64Array) => {
  const { mean, sd } = moments(a);
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - mean) / sd;
  return a;
};

const SOURCES: Float64Array[] = (() => {
  const g = rng(7);
  const s1 = new Float64Array(N);
  const s2 = new Float64Array(N);
  const s3 = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / FS;
    s1[i] = Math.sin(2 * Math.PI * 330 * t);
    const ph = 110 * t + 0.25;
    s2[i] = 2 * (ph - Math.floor(ph)) - 1;
    s3[i] = g.uniform() < 0.03 ? g.normal() : 0;
  }
  return [standardize(s1), standardize(s2), standardize(s3)];
})();
const KURT = SOURCES.map((s) => moments(s).kurt);

// permutación fija para estimar con n muestras repartidas por toda la señal
const PERM: number[] = (() => {
  const g = rng(11);
  const p = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
})();
const W0: Mat = (() => {
  const g = rng(3);
  return [0, 1, 2].map(() => [g.normal(), g.normal(), g.normal()]);
})();

const A_DEFAULT: Mat = [
  [1, 0.5, 0.4],
  [0.6, 1, -0.3],
  [-0.4, 0.5, 1],
];
const A_NEAR_SING: Mat = [
  [1, 0.9, 0.8],
  [0.9, 1, 0.9],
  [0.8, 0.9, 1],
];
// dos micrófonos en el mismo sitio: rango 2, más fuentes que mezclas distintas
const A_RANK2: Mat = [
  [1, 0.5, 0.4],
  [1, 0.5, 0.4],
  [-0.4, 0.5, 1],
];
const N_STEPS = [40, 80, 150, 300, 600, 1200, 3000, 12000];
const WIN0 = 2000;
const WIN = 240; // 30 ms

let audioCtx: AudioContext | null = null;
function play(sig: Float64Array) {
  if (typeof window === 'undefined') return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  audioCtx = audioCtx ?? new AC();
  let peak = 1e-9;
  for (let i = 0; i < sig.length; i++) peak = Math.max(peak, Math.abs(sig[i]));
  const buf = audioCtx.createBuffer(1, sig.length, FS);
  const ch = buf.getChannelData(0);
  const fade = 200;
  for (let i = 0; i < sig.length; i++) {
    const env = Math.min(1, i / fade, (sig.length - 1 - i) / fade);
    ch[i] = (0.7 * sig[i] * env) / peak;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  src.connect(audioCtx.destination);
  void audioCtx.resume();
  src.start();
}

function Trace({ sig, color, label, w, locale }: { sig: Float64Array; color: string; label: string; w: number; locale: Locale }) {
  const playLabel = locale === 'en' ? `Listen to ${label}` : `Escuchar ${label}`;
  const H = 46;
  const lab = 20;
  const pw = Math.max(60, w - lab - 4);
  let mx = 1e-9;
  for (let i = WIN0; i < WIN0 + WIN; i++) mx = Math.max(mx, Math.abs(sig[i]));
  let d = '';
  for (let i = 0; i < WIN; i++) {
    const x = r2(lab + 2 + (i / (WIN - 1)) * pw);
    const y = r2(H / 2 - (sig[WIN0 + i] / mx) * (H / 2 - 3));
    d += `${i ? 'L' : 'M'}${x},${y}`;
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minWidth: 0 }}>
      <button type="button" onClick={() => play(sig)} aria-label={playLabel} title={playLabel} style={{ flex: '0 0 auto', width: 26, height: 26, borderRadius: 13, border: '1px solid var(--line)', background: 'var(--surface-2, transparent)', color, display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 }}>
        <Play size={13} aria-hidden="true" />
      </button>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={label} style={{ display: 'block', maxWidth: '100%', minWidth: 0 }}>
        <line x1={lab} x2={w} y1={H / 2} y2={H / 2} stroke="var(--viz-grid)" strokeWidth={1} />
        <text x={2} y={H / 2 + 4} style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
          {label}
        </text>
        <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export default function CocktailParty({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [A, setA] = useState<Mat>(A_DEFAULT);
  const [nIdx, setNIdx] = useState(N_STEPS.length - 1);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const colW = narrow ? width : Math.floor((width - 24) / 3);
  const traceW = Math.max(120, colW - 34);
  const nUse = N_STEPS[nIdx];

  const res = useMemo(() => {
    const X = applyAffine(A, SOURCES);
    const Xp = X.map((c) => Float64Array.from(PERM, (i) => c[i]));
    const wh = whiten(Xp, nUse);
    const Zp = applyAffine(wh.V, Xp, wh.mean);
    const { W, iters } = fasticaSym(Zp, W0, nUse, 300, 1e-9);
    const B = matMul(W, wh.V);
    const Y = applyAffine(B, X, wh.mean);
    const P = matMul(B, A);
    const C = Y.map((y) => SOURCES.map((s) => corr(y, s)));
    const match = C.map((r) => {
      let j = 0;
      for (let k = 1; k < 3; k++) if (Math.abs(r[k]) > Math.abs(r[j])) j = k;
      return { j, sign: Math.sign(r[j]) || 1, c: Math.abs(r[j]) };
    });
    const perm = new Set(match.map((m) => m.j)).size === 3;
    return { X, Y, P, C, match, perm, iters, amari: amariIndex(P), detA: det(A) };
  }, [A, nUse]);

  const isPerm = res.match.every((m, i) => m.j === i);
  const names = en ? ['tone', 'sawtooth', 'impulses'] : NAMES;
  const signs = res.match.filter((m) => m.sign < 0).length;
  const good = res.amari < 0.05 && res.perm;
  const singular = Math.abs(res.detA) < 1e-6;

  const col = (title: string, body: ReactNode) => (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <div style={{ display: 'grid', gap: '0.25rem' }}>{body}</div>
    </div>
  );

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setA(A_DEFAULT);
        setNIdx(N_STEPS.length - 1);
      }}
      hint={en ? "Press ▶ to hear each signal (1.5 s). Drag the entries of $\\mathbf{A}$ or try the preset mixtures, then reduce the sample count used to estimate the separation." : "Pulsa ▶ para escuchar cada señal (1.5 s). Edita $\\mathbf{A}$ arrastrando sus celdas o prueba las mezclas preparadas, y baja el número de muestras con que se estima la separación."}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', alignItems: 'center' }}>
            <div>
              <div style={panelTitle}>
                <RichText text={en ? "Mixing matrix $\\mathbf{A}$" : "Matriz de mezcla $\\mathbf{A}$"} />
              </div>
              <MatrixInput value={A} onChange={setA} step={0.05} min={-2} max={2} digits={2} name="A" columnColors={COLORS} />
            </div>
            <div style={{ display: 'grid', gap: '0.35rem' }}>
              <Button onClick={() => setA(A_DEFAULT)}>{en ? 'Default mix' : 'Mezcla por defecto'}</Button>
              <Button onClick={() => setA(A_NEAR_SING)}>{en ? 'Nearly singular' : 'Casi singular'}</Button>
              <Button onClick={() => setA(A_RANK2)}>{en ? 'Two identical microphones' : 'Dos micrófonos iguales'}</Button>
            </div>
          </div>
          <Slider label={en ? "Samples used to estimate the separation" : "Muestras para estimar la separación"} value={nIdx} min={0} max={N_STEPS.length - 1} step={1} onChange={setNIdx} format={(v) => `${N_STEPS[v]} (${num((N_STEPS[v] / FS) * 1000, 0)} ms)`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Amari index of $\\mathbf{W}\\mathbf{A}$ (0 = perfect separation)" : "Índice de Amari de $\\mathbf{W}\\mathbf{A}$ (0 = separación perfecta)"} value={num(res.amari, 3)} tex emphasis />
          <Readout label="$\det \mathbf{A}$" value={num(res.detA, 3)} tex />
          <Readout label={en ? "FastICA iterations" : "Iteraciones de FastICA"} value={String(res.iters)} />
          <Readout label="$|\mathrm{corr}(\hat s_i, s_{\pi(i)})|$" value={res.match.map((m) => num(m.c, 3)).join(' · ')} tex />
          <Callout tone={good ? 'good' : 'warn'}>
            <RichText
              text={
                singular
                  ? (en ? "When $\\det\\mathbf{A} = 0$, three sources produce only two distinct mixtures. A linear $\\mathbf{W}$ cannot separate them, and the outputs are copies of the same mixture. There are more sources than sensors." : 'Con $\\det\\mathbf{A} = 0$ solo hay dos mezclas distintas de tres fuentes: ninguna $\\mathbf{W}$ lineal puede separarlas, y las salidas son copias de la misma mezcla. Es el caso de más fuentes que sensores.')
                  : good
                    ? (en ? `All three sources are recovered, ${isPerm ? 'in their original order by chance' : 'in a different order'}, with ${signs === 0 ? 'all signs unchanged, also by chance' : signs === 1 ? 'one sign flipped' : `${signs} signs flipped`}. ICA identifies independence and leaves source order and sign ambiguous.${Math.abs(res.detA) < 0.1 ? ' Even with a nearly degenerate $\\mathbf{A}$, the Amari index equals the default mixture’s index because the result is independent of $\\mathbf{A}$ after whitening.' : ''}` : `Las tres fuentes vuelven, pero ${isPerm ? 'en su orden original por casualidad' : 'en otro orden'} y con ${signs === 0 ? 'todos los signos correctos (también por casualidad)' : signs === 1 ? 'un signo cambiado' : `${signs} signos cambiados`}. ICA no puede saber cuál era la primera ni qué signo tenía: solo que son independientes.${Math.abs(res.detA) < 0.1 ? ' Y aunque $\\mathbf{A}$ está casi degenerada, el índice de Amari es el mismo que con la mezcla por defecto: tras blanquear, el resultado no depende de $\\mathbf{A}$.' : ''}`)
                    : (en ? `Separation is poor (Amari ${num(res.amari, 2)}). ${nUse < 600 ? 'With so few samples, the whitening covariance and non-Gaussianity estimates are poor, and some outputs still contain mixtures.' : 'Some outputs still contain mixtures of sources.'}` : `La separación es mala (Amari ${num(res.amari, 2)}): ${nUse < 600 ? 'con tan pocas muestras, ni la covarianza del blanqueado ni la no gaussianidad se estiman bien, y alguna salida sigue siendo una mezcla.' : 'alguna salida sigue siendo una mezcla de fuentes.'}`)
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.75rem' }}>
        {col(
          (en ? "Sources $\\mathbf{s}$ (hidden)" : 'Fuentes $\\mathbf{s}$ (ocultas)'),
          SOURCES.map((s, i) => <Trace locale={locale} key={i} sig={s} color={COLORS[i]} label={`s${i + 1}`} w={traceW} />),
        )}
        {col(
          (en ? "Microphones $\\mathbf{x} = \\mathbf{A}\\mathbf{s}$" : 'Micrófonos $\\mathbf{x} = \\mathbf{A}\\mathbf{s}$'),
          res.X.map((s, i) => <Trace locale={locale} key={i} sig={s} color="var(--ink-2)" label={`x${i + 1}`} w={traceW} />),
        )}
        {col(
          'ICA: $\\hat{\\mathbf{s}} = \\mathbf{W}\\mathbf{x}$',
          res.Y.map((s, i) => (
            <div key={i} style={{ minWidth: 0 }}>
              <Trace locale={locale} sig={s} color={COLORS[res.match[i].j]} label={`ŝ${i + 1}`} w={traceW} />
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.72rem', color: 'var(--ink-2)', margin: '0 0 0 2.2rem' }}>
                <RichText text={`$\\hat s_${i + 1} \\approx ${res.match[i].sign < 0 ? '-' : ''}s_${res.match[i].j + 1}$ (${names[res.match[i].j]})`} />
              </div>
            </div>
          )),
        )}
      </div>
      <Legend
        items={names.map((nm, i) => ({ label: `s${i + 1}: ${nm} (${en ? 'kurtosis' : 'curtosis'} ${num(KURT[i], 1)})`, color: COLORS[i] }))}
      />
    </Widget>
  );
}
