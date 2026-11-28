import type { Locale } from '@/lib/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, useAnimationFrame } from '@/widgets/kit';
import { ViewsLab, now, num, minus, panelTitle, SvgText, useNarrow, useWidth, scaleOf, linearTicks, rng } from './lib';

/*
  Interactivo «Qué conserva la representación» de m12-l22.
  Pregunta: si los aumentos solo perturban un factor, ¿qué factor retiene el codificador entrenado con InfoNCE?
  Modelo (explícito y comprobable): 600 ejemplos con un factor de contenido c ∈ [−1, 1]² y uno de estilo s ∈ [−1, 1]²;
  se observa x = Q [c; s] ∈ R⁴ con Q ortogonal fija. Un aumento suma ruido normal de desviación σ_c a c y σ_s a s.
  Codificador MLP 4 → 32 (tanh) → 3 con salida unitaria, NT-Xent con lotes de 64 ejemplos (128 vistas) y τ = 0.3, descenso
  de gradiente con ritmo 0.5 (gradiente exacto). Retención de un factor = R² de una regresión de los 5 vecinos más próximos
  del factor sobre la incrustación, ajustada con 400 ejemplos y evaluada en los otros 200 (R² < 0 es peor que predecir la media).
  Todo lo que se ve sale de este entrenamiento, que sucede en tu navegador.
*/

const SHOW = 10;
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)', 'var(--viz-4)', 'var(--viz-6)'];
const PRESETS: { label: string; sc: number; ss: number }[] = [
  { label: 'Perturbar el estilo', sc: 0.1, ss: 1.0 },
  { label: 'Perturbar el contenido', sc: 1.0, ss: 0.1 },
  { label: 'Perturbar los dos', sc: 0.6, ss: 0.6 },
  { label: 'Sin aumentos', sc: 0, ss: 0 },
];
const EVERY = 100;

interface Pt {
  step: number;
  content: number;
  style: number;
}

function makeNoise() {
  const g = rng(41);
  return Float64Array.from({ length: SHOW * 8 }, () => g.normal());
}
const NOISE = makeNoise();

function Plane({ title, F, sigma, W, H, noiseOff }: { title: string; F: Float64Array; sigma: number; W: number; H: number; noiseOff: number }) {
  const R = 2.6;
  const m = { l: 8, r: 8, t: 6, b: 6 };
  const sx = scaleOf(-R, R, m.l, W - m.r);
  const sy = scaleOf(-R, R, H - m.b, m.t);
  const clip = (v: number) => Math.max(-R + 0.05, Math.min(R - 0.05, v));
  const idx = Array.from({ length: SHOW }, (_, i) => i * 60 + 7);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={title} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={title} style={{ display: 'block', maxWidth: '100%' }}>
        <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} fill="var(--viz-surface)" stroke="var(--viz-axis)" />
        <line x1={sx(0)} x2={sx(0)} y1={m.t} y2={H - m.b} stroke="var(--viz-grid)" />
        <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} stroke="var(--viz-grid)" />
        {Array.from({ length: 600 }, (_, i) => (
          <circle key={i} cx={sx(F[2 * i])} cy={sy(F[2 * i + 1])} r={1.6} fill="var(--ink-3)" opacity={0.35} />
        ))}
        {idx.map((i, a) => {
          const x0 = F[2 * i];
          const y0 = F[2 * i + 1];
          const x1 = clip(x0 + sigma * NOISE[a * 8 + noiseOff]);
          const y1 = clip(y0 + sigma * NOISE[a * 8 + noiseOff + 1]);
          const x2 = clip(x0 + sigma * NOISE[a * 8 + noiseOff + 2]);
          const y2 = clip(y0 + sigma * NOISE[a * 8 + noiseOff + 3]);
          const c = COLORS[a % COLORS.length];
          return (
            <g key={i}>
              <line x1={sx(x1)} y1={sy(y1)} x2={sx(x2)} y2={sy(y2)} stroke={c} strokeWidth={1.5} opacity={0.8} />
              <circle cx={sx(x1)} cy={sy(y1)} r={4} fill={c} stroke="var(--viz-surface)" strokeWidth={1} />
              <circle cx={sx(x2)} cy={sy(y2)} r={4} fill="var(--viz-surface)" stroke={c} strokeWidth={1.75} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function ToyViews({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const [sc, setSc] = useState(PRESETS[0].sc);
  const [ss, setSs] = useState(PRESETS[0].ss);
  const [running, setRunning] = useState(false);
  const [, setTick] = useState(0);
  const labRef = useRef<ViewsLab | null>(null);
  if (!labRef.current) labRef.current = new ViewsLab(0);
  const lab = labRef as { current: ViewsLab };
  const hist = useRef<Pt[]>([]);
  const par = useRef({ sc, ss });
  par.current = { sc, ss };

  const record = useCallback(() => {
    const r = lab.current.retention();
    hist.current.push({ step: lab.current.step, content: r.content, style: r.style });
  }, []);

  const train = useCallback(
    (budgetMs: number) => {
      const t0 = now();
      while (now() - t0 < budgetMs && lab.current.step < 3000) {
        lab.current.train(par.current.sc, par.current.ss, 20);
        if (lab.current.step % EVERY === 0) record();
      }
      if (lab.current.step >= 3000) setRunning(false);
    },
    [record],
  );

  useAnimationFrame(() => {
    train(10);
    setTick((t) => t + 1);
  }, running);

  useEffect(() => {
    record();
    train(300);
    setTick((t) => t + 1);
    setRunning(true);
  }, [record, train]);

  const restart = (nsc: number, nss: number) => {
    lab.current = new ViewsLab(0);
    hist.current = [];
    par.current = { sc: nsc, ss: nss };
    record();
    setTick((t) => t + 1);
    setRunning(true);
  };
  const choose = (p: { sc: number; ss: number }) => {
    setSc(p.sc);
    setSs(p.ss);
    restart(p.sc, p.ss);
  };

  const L = lab.current;
  const last = hist.current[hist.current.length - 1] ?? { step: 0, content: 0, style: 0 };
  const hs = hist.current;

  const PW = narrow ? Math.max(200, w) : Math.max(200, Math.floor((w - 12) / 2));
  const PH = narrow ? 200 : Math.min(240, PW);
  const TW = Math.max(240, w);
  const TH = narrow ? 170 : 190;
  const m = { l: 40, r: 14, t: 10, b: 30 };
  const xMax = 3000;
  const sx = scaleOf(0, xMax, m.l, TW - m.r);
  const sy = scaleOf(-0.4, 1, TH - m.b, m.t);
  const xt = linearTicks(0, xMax, 3);
  const yt = linearTicks(-0.4, 1, 4);
  const pathOf = (k: 'content' | 'style') => hs.map((q) => `${sx(q.step)},${sy(Math.max(-0.4, q[k]))}`).join(' ');

  const diag =
    sc <= 0.25 && ss > 0.5
      ? (en ? "Augmentations change style, so the representation retains content." : 'Los aumentos cambian el estilo: la representación conserva el contenido.')
      : ss <= 0.25 && sc > 0.5
        ? (en ? "Augmentations change content, so the representation retains style." : 'Los aumentos cambian el contenido: la representación conserva el estilo.')
        : sc > 0.4 && ss > 0.4
          ? (en ? "Augmentations change both factors, leaving little of either." : 'Los aumentos cambian los dos factores: queda poco de cada uno.')
          : (en ? "With almost no augmentation, the encoder may retain whichever factor is easiest." : 'Casi no hay aumentos: el codificador puede quedarse con lo que le resulte más fácil.');

  return (
    <Widget locale={locale}
      onReset={() => choose(PRESETS[0])}
      hint={en ? "Each color represents one example. The filled and hollow circles are its two views. See which plane separates the views and which line rises below. Move the sliders while training runs." : "Cada color es un ejemplo; el círculo lleno y el vacío son sus dos vistas. Mira en qué plano se separan las vistas y qué línea de abajo sube. Mueve los deslizadores con el entrenamiento en marcha."}
      controls={
        <>
          <Slider label={en ? "Content perturbation $\\sigma_c$" : "Perturbación del contenido $\\sigma_c$"} value={sc} min={0} max={1.5} step={0.05} onChange={setSc} format={(v) => num(v, 2)} />
          <Slider label={en ? "Style perturbation $\\sigma_s$" : "Perturbación del estilo $\\sigma_s$"} value={ss} min={0} max={1.5} step={0.05} onChange={setSs} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {PRESETS.map((p, i) => (
              <Button key={en ? ['Perturb style', 'Perturb content', 'Perturb both', 'No augmentations'][i] : p.label} onClick={() => choose(p)}>
                {en ? ['Perturb style', 'Perturb content', 'Perturb both', 'No augmentations'][i] : p.label}
              </Button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setRunning((r) => !r)} disabled={L.step >= 3000 && !running}>
              {running ? (en ? "Pause" : 'Pausa') : (en ? "Train" : 'Entrenar')}
            </Button>
            <Button onClick={() => restart(par.current.sc, par.current.ss)}>{en ? 'Reset network' : 'Reiniciar red'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Training steps" : "Pasos de entrenamiento"} value={`${L.step}`} />
          <Readout label={en ? "Content retained ($R^2$)" : "Contenido retenido ($R^2$)"} value={minus(num(last.content, 2))} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Style retained ($R^2$)" : "Estilo retenido ($R^2$)"} value={minus(num(last.style, 2))} emphasis color="var(--viz-2)" />
          <RichText text={diag} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
          <Plane title={en ? "**Content** plane $c$: both views of each example" : "Plano del **contenido** $c$: las dos vistas de cada ejemplo"} F={L.C} sigma={sc} W={PW} H={PH} noiseOff={0} />
          <Plane title={en ? "**Style** plane $s$: both views of each example" : "Plano del **estilo** $s$: las dos vistas de cada ejemplo"} F={L.S} sigma={ss} W={PW} H={PH} noiseOff={4} />
        </div>
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text={en ? "How much of each factor the embedding retains (nearest-neighbor regression, held-out data)" : "Cuánto de cada factor se puede leer de la incrustación (regresión de vecinos, datos retenidos)"} />
        </div>
        <svg viewBox={`0 0 ${TW} ${TH}`} width={TW} height={TH} role="img" aria-label={en ? "Content and style retained during training" : "Retención de contenido y de estilo durante el entrenamiento"} style={{ display: 'block', maxWidth: '100%' }}>
          {xt.map((t) => (
            <g key={`x${t.v}`}>
              <line x1={sx(t.v)} x2={sx(t.v)} y1={m.t} y2={TH - m.b} stroke="var(--viz-grid)" />
              <SvgText x={sx(t.v)} y={TH - m.b + 14} anchor="middle" size={10} weight={500}>{t.label}</SvgText>
            </g>
          ))}
          {yt.map((t) => (
            <g key={`y${t.v}`}>
              <line x1={m.l} x2={TW - m.r} y1={sy(t.v)} y2={sy(t.v)} stroke={Math.abs(t.v) < 1e-9 ? 'var(--ink-3)' : 'var(--viz-grid)'} strokeDasharray={Math.abs(t.v) < 1e-9 ? '4 3' : undefined} />
              <SvgText x={m.l - 5} y={sy(t.v) + 3} anchor="end" size={10} weight={500}>{t.label}</SvgText>
            </g>
          ))}
          <polyline points={pathOf('content')} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" />
          <polyline points={pathOf('style')} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeLinejoin="round" />
          <circle cx={sx(last.step)} cy={sy(Math.max(-0.4, last.content))} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
          <circle cx={sx(last.step)} cy={sy(Math.max(-0.4, last.style))} r={4.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={2} />
          <SvgText x={(m.l + TW - m.r) / 2} y={TH - 3} anchor="middle" size={10} weight={500}>{en ? 'training steps' : 'pasos de entrenamiento'}</SvgText>
        </svg>
        <Legend
          items={[
            { label: (en ? "content $c$" : 'contenido $c$'), color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? "style $s$" : 'estilo $s$'), color: 'var(--viz-2)', kind: 'line' },
            { label: (en ? "view 1 (filled) and view 2 (hollow)" : 'vista 1 (lleno) y vista 2 (vacío)'), color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
