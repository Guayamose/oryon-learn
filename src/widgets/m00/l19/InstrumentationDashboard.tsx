import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Select, Segmented, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { createSim, SIM_SIZES, SIM_STEPS, num, pct, sciTex, pow10Label, px, useNarrow, useWidth, type InitKind, type SimCfg, type SimHist } from './lib';

/*
  Interactivo 3 de m00-l19: el tablero de instrumentación.
  Pregunta: ¿qué dicen las normas de gradiente por capa, el ratio de actualización frente a peso y la fracción de ReLU
  muertas, y cuánto antes que la pérdida lo dicen?
  Un MLP real de 6 capas con pesos (2 → 32 × 5 → 3, ReLU) se entrena en el navegador con SGD con momentum 0.9 sobre la
  espiral de tres brazos, en lotes de 64, durante 400 pasos. En cada paso se registran ‖∇W‖ y ‖ΔW‖/‖W‖ de cada capa y,
  en las ocultas, la fracción de unidades a cero en todo el lote y la desviación típica de la activación. El lector cambia
  el learning rate, la inicialización y el sesgo inicial, y ve los síntomas aparecer en el tablero antes que en la
  pérdida: con lr 0.2 el ratio pasa de 10⁻² en los primeros pasos y las ReLU mueren mientras la pérdida aún baja.
*/

type Preset = 'high' | 'healthy' | 'tiny' | 'huge' | 'negbias' | 'custom';
const PRESETS: Record<Exclude<Preset, 'custom'>, { label: string; cfg: SimCfg }> = {
  high: { label: 'lr alto (0.2)', cfg: { lr: 0.2, init: 'he', bias: 0, seed: 2 } },
  healthy: { label: 'Sano (lr 0.01)', cfg: { lr: 0.01, init: 'he', bias: 0, seed: 2 } },
  tiny: { label: 'Inicialización diminuta', cfg: { lr: 0.05, init: 'small', bias: 0, seed: 2 } },
  huge: { label: 'Inicialización enorme', cfg: { lr: 0.05, init: 'large', bias: 0, seed: 2 } },
  negbias: { label: 'Sesgo inicial negativo', cfg: { lr: 0.01, init: 'he', bias: -0.5, seed: 2 } },
};
const NL = SIM_SIZES.length - 1;
const LAYER_COLORS = ['var(--seq-200)', 'var(--seq-300)', 'var(--seq-400)', 'var(--seq-500)', 'var(--seq-600)', 'var(--seq-700)'];
const LAYER_DASHES = ['', '8 3', '2 3', '10 3 2 3', '5 3 2 3', '12 3 2 3 2 3'];
const PER_FRAME = 6;
const LOG3 = Math.log(3);

/** media de a[k − w .. k + w] (para que las reglas del diagnóstico no salten con el ruido de un lote) */
const around = (a: number[], k: number, w = 4) => {
  let s = 0;
  let n = 0;
  for (let i = Math.max(0, k - w); i <= Math.min(a.length - 1, k + w); i++) {
    s += a[i];
    n++;
  }
  return n ? s / n : NaN;
};

function firstWarning(h: SimHist): number | null {
  const T = h.loss.length;
  for (let k = 0; k < T; k++) {
    const rMax = Math.max(...h.ratio.map((r) => around(r, k, 2)));
    const dMax = Math.max(...h.dead.map((d) => around(d, k, 2)));
    if (rMax > 1e-2 || (k >= 5 && rMax < 1e-5) || dMax > 0.5) return k;
  }
  return null;
}

function bestLossStep(h: SimHist): number {
  let ema = h.loss[0];
  let best = Infinity;
  let at = 0;
  h.loss.forEach((l, k) => {
    ema = k === 0 ? l : 0.9 * ema + 0.1 * l;
    if (ema < best * 0.99) {
      best = ema;
      at = k;
    }
  });
  return at;
}

export default function InstrumentationDashboard({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const presetNames: Record<Exclude<Preset, 'custom'>, string> = { high: 'High lr (0.2)', healthy: 'Healthy (lr 0.01)', tiny: 'Tiny initialization', huge: 'Huge initialization', negbias: 'Negative initial bias' };
  const [preset, setPreset] = useState<Preset>('high');
  const [cfg, setCfg] = useState<SimCfg>(PRESETS.high.cfg);
  const [inspect, setInspect] = useState<number | null>(null); // null: sigue al último paso
  const [, setTick] = useState(0);
  const histRef = useRef<SimHist | null>(null);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640);

  const key = JSON.stringify(cfg);
  useEffect(() => {
    const sim = createSim(cfg);
    histRef.current = sim.hist;
    setInspect(null);
    setTick((t) => t + 1);
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      while (sim.step()) {
        /* todo de una vez */
      }
      setTick((t) => t + 1);
      return;
    }
    let id = 0;
    let alive = true;
    const frame = () => {
      if (!alive) return;
      let more = true;
      for (let i = 0; i < PER_FRAME && more; i++) more = sim.step();
      setTick((t) => t + 1);
      if (more) id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const h = histRef.current;
  const T = h ? h.loss.length : 0;
  const done = !!h && (T >= SIM_STEPS || h.diverged !== null);
  const k = T === 0 ? 0 : Math.min(T - 1, inspect ?? T - 1);
  const warn = useMemo(() => (h && done ? firstWarning(h) : null), [h, done, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = useMemo(() => (h && done && T ? bestLossStep(h) : null), [h, done, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<SimCfg>) => {
    setPreset('custom');
    setCfg((c) => ({ ...c, ...patch }));
  };

  /* ---------------- geometría ---------------- */
  const gap = 14;
  const two = !narrow && W >= 520;
  const halfW = two ? Math.floor((W - gap) / 2) : W;
  const M = { l: 40, r: 8, t: 8, b: 22 };
  const sxT = (w: number) => (s: number) => px(M.l + ((w - M.l - M.r) * s) / (SIM_STEPS - 1));

  const timePanel = (opts: {
    w: number;
    hgt: number;
    log?: boolean;
    lo: number;
    hi: number;
    series: { v: number[]; c: string; wd?: number; dash?: string }[];
    ticks: number[];
    fmt: (v: number) => string;
    band?: [number, number];
    refLine?: { v: number; label: string };
    aria: string;
  }) => {
    const { w, hgt, log, lo, hi } = opts;
    const sx = sxT(w);
    const f = (v: number) => (log ? Math.log10(Math.max(v, lo)) : Math.min(Math.max(v, lo), hi));
    const a = log ? Math.log10(lo) : lo;
    const b = log ? Math.log10(hi) : hi;
    const sy = (v: number) => px(M.t + (hgt - M.t - M.b) * (1 - (f(v) - a) / (b - a)));
    return (
      <svg width={w} height={hgt} viewBox={`0 0 ${w} ${hgt}`} role="img" aria-label={opts.aria} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
        {opts.band && <rect x={M.l} width={px(w - M.l - M.r)} y={sy(opts.band[1])} height={px(sy(opts.band[0]) - sy(opts.band[1]))} fill="var(--viz-6)" opacity={0.13} />}
        {opts.ticks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={w - M.r} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" />
            <text x={M.l - 5} y={sy(t)} fontSize={10} textAnchor="end" dominantBaseline="middle" fill="var(--viz-text)">
              {opts.fmt(t)}
            </text>
          </g>
        ))}
        <line x1={M.l} x2={w - M.r} y1={hgt - M.b} y2={hgt - M.b} stroke="var(--viz-axis)" />
        {[0, 100, 200, 300, 400].map((s) => (
          <text key={s} x={sx(Math.min(s, SIM_STEPS - 1))} y={hgt - 7} fontSize={10} textAnchor={s === 0 ? 'start' : s === 400 ? 'end' : 'middle'} fill="var(--viz-text)">
            {s}
          </text>
        ))}
        {opts.refLine && (
          <>
            <line x1={M.l} x2={w - M.r} y1={sy(opts.refLine.v)} y2={sy(opts.refLine.v)} stroke="var(--ink-2)" strokeDasharray="5 4" />
            <text x={w - M.r - 2} y={px(sy(opts.refLine.v) - 5)} fontSize={10} textAnchor="end" fill="var(--ink-2)">
              {opts.refLine.label}
            </text>
          </>
        )}
        {opts.series.map((s, i) =>
          s.v.length > 1 ? <path key={i} d={s.v.map((v, j) => `${j ? 'L' : 'M'} ${sx(j)} ${sy(v)}`).join(' ')} fill="none" stroke={s.c} strokeWidth={s.wd ?? 1.5} strokeDasharray={s.dash || undefined} strokeLinejoin="round" /> : null,
        )}
        {T > 0 && <line x1={sx(k)} x2={sx(k)} y1={M.t} y2={hgt - M.b} stroke="var(--accent)" strokeWidth={1.5} opacity={0.8} />}
        {warn !== null && <line x1={sx(warn)} x2={sx(warn)} y1={M.t} y2={hgt - M.b} stroke="var(--status-serious)" strokeWidth={1.2} strokeDasharray="3 3" />}
      </svg>
    );
  };

  const depthPanel = (opts: { w: number; hgt: number; vals: number[]; color: string; title: string; aria: string }) => {
    const { w, hgt, vals } = opts;
    const fin = vals.filter((v) => v > 0 && Number.isFinite(v));
    let lo = fin.length ? Math.min(...fin) : 1e-3;
    let hi = fin.length ? Math.max(...fin) : 1;
    let a = Math.floor(Math.log10(lo));
    let b = Math.ceil(Math.log10(hi));
    if (b - a < 2) {
      a -= 1;
      b += 1;
    }
    lo = 10 ** a;
    hi = 10 ** b;
    const n = vals.length;
    const x = (i: number) => px(M.l + 10 + ((w - M.l - M.r - 20) * i) / Math.max(1, n - 1));
    const y = (v: number) => px(M.t + (hgt - M.t - M.b) * (1 - (Math.log10(Math.max(v, lo)) - a) / (b - a)));
    const step = Math.max(1, Math.ceil((b - a) / 4));
    const ticks: number[] = [];
    for (let e = a; e <= b; e += step) ticks.push(e);
    return (
      <svg width={w} height={hgt} viewBox={`0 0 ${w} ${hgt}`} role="img" aria-label={opts.aria} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
        {ticks.map((e) => (
          <g key={e}>
            <line x1={M.l} x2={w - M.r} y1={y(10 ** e)} y2={y(10 ** e)} stroke="var(--viz-grid)" />
            <text x={M.l - 5} y={y(10 ** e)} fontSize={10} textAnchor="end" dominantBaseline="middle" fill="var(--viz-text)">
              {pow10Label(e)}
            </text>
          </g>
        ))}
        <line x1={M.l} x2={w - M.r} y1={hgt - M.b} y2={hgt - M.b} stroke="var(--viz-axis)" />
        {vals.map((_, i) => (
          <text key={i} x={x(i)} y={hgt - 7} fontSize={10} textAnchor="middle" fill="var(--viz-text)">
            {i + 1}
          </text>
        ))}
        {n > 0 && fin.length === 0 && (
          <text x={px((M.l + w - M.r) / 2)} y={px((M.t + hgt - M.b) / 2)} fontSize={11} textAnchor="middle" fill="var(--ink-2)">
            {english ? 'all zero' : 'todas nulas'}
          </text>
        )}
        {n > 1 && fin.length > 0 && <path d={vals.map((v, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(v)}`).join(' ')} fill="none" stroke={opts.color} strokeWidth={1.5} opacity={0.6} />}
        {vals.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={4.5} fill={v > 0 ? LAYER_COLORS[Math.min(i, LAYER_COLORS.length - 1)] : 'none'} stroke={v > 0 ? 'var(--viz-surface)' : 'var(--ink-3)'} strokeWidth={1.2} />
        ))}
      </svg>
    );
  };

  const title = (t: string) => (
    <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.2rem' }}>
      <RichText text={t} />
    </div>
  );

  const lossMax = h && T ? Math.min(4, Math.max(1.4, ...h.loss.slice(0, Math.min(T, 400)).map((l) => (Number.isFinite(l) ? l : 0)))) : 1.4;
  const hgtTS = narrow ? 120 : 132;

  // lecturas en el paso inspeccionado
  const rAt = h && T ? h.ratio.map((r) => r[k]) : [];
  const gAt = h && T ? h.gnorm.map((g) => g[k]) : [];
  const dAt = h && T ? h.dead.map((d) => d[k]) : [];
  const sAt = h && T ? h.astd.map((s) => s[k]) : [];
  const rMaxS = h && T ? Math.max(...h.ratio.map((r) => around(r, k))) : NaN;
  const dMaxS = h && T ? Math.max(...h.dead.map((d) => around(d, k))) : NaN;
  const gRatio = gAt.length ? gAt[0] / Math.max(1e-300, gAt[NL - 1]) : NaN;

  const diagnosis = (() => {
    if (english) {
      if (!h || T === 0) return { tone: 'info' as const, text: 'Training…' };
      if (h.diverged !== null && k >= T - 1) return { tone: 'warn' as const, text: `Loss became nonfinite at step ${h.diverged}.` };
      if (dMaxS >= 0.9 && rMaxS < 1e-3) return { tone: 'warn' as const, text: 'Almost all ReLUs in a layer are inactive on the inspected batches and updates are small. Check other batches and earlier layers: units may reactivate.' };
      if (rMaxS > 1e-2) return { tone: 'warn' as const, text: `Update ratio $${sciTex(rMaxS)}$: the update norm exceeds 1% of the weight norm in a layer. Investigate the learning rate and inactive units.` };
      if (k >= 5 && rMaxS < 1e-5) return { tone: 'warn' as const, text: `Weights barely move: ratio $${sciTex(rMaxS)}$. Inspect the $\\norm{\\nabla \\mat{W}}$ profile: if it falls from layer to layer, gradients vanish with depth.` };
      if (dMaxS > 0.5) return { tone: 'warn' as const, text: `${pct(dMaxS)} of units in a layer activate for no example in the inspected batches. Check other batches before concluding they are permanently inactive.` };
      if (gRatio < 1e-2) return { tone: 'warn' as const, text: 'The first layer gradient is over a hundred times smaller than the last: it vanishes with depth.' };
      return { tone: 'good' as const, text: 'Readings within the reference range: update ratio between $10^{-4}$ and $10^{-2}$, few batch-inactive units and similarly sized gradients across depth.' };
    }
    if (!h || T === 0) return { tone: 'info' as const, text: 'Entrenando…' };
    if (h.diverged !== null && k >= T - 1) return { tone: 'warn' as const, text: `La pérdida dejó de ser finita en el paso ${h.diverged}.` };
    if (dMaxS >= 0.9 && rMaxS < 1e-3) return { tone: 'warn' as const, text: 'Casi todas las ReLU de alguna capa están inactivas en los lotes inspeccionados y las actualizaciones son pequeñas. Comprueba otros lotes y capas anteriores: las unidades pueden reactivarse.' };
    if (rMaxS > 1e-2) return { tone: 'warn' as const, text: `Ratio de actualización de $${sciTex(rMaxS)}$: la norma del cambio supera el 1 % de la norma de los pesos de alguna capa. Investiga el learning rate y las unidades inactivas.` };
    if (k >= 5 && rMaxS < 1e-5) return { tone: 'warn' as const, text: `Los pesos apenas se mueven: ratio de $${sciTex(rMaxS)}$. Mira el perfil de $\\norm{\\nabla \\mat{W}}$: si cae de una capa a la siguiente, el gradiente se desvanece en profundidad.` };
    if (dMaxS > 0.5) return { tone: 'warn' as const, text: `El ${pct(dMaxS)} de las unidades de alguna capa no se activa en los lotes inspeccionados. Comprueba otros lotes antes de concluir que su inactividad es permanente.` };
    if (gRatio < 1e-2) return { tone: 'warn' as const, text: 'El gradiente de la primera capa es más de cien veces menor que el de la última: se desvanece en profundidad.' };
    return { tone: 'good' as const, text: 'Lecturas dentro de la referencia: ratio de actualización entre $10^{-4}$ y $10^{-2}$, pocas unidades inactivas en el lote y gradientes de tamaño parecido en profundidad.' };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPreset('high');
        setCfg(PRESETS.high.cfg);
        setInspect(null);
      }}
      hint={english ? 'Start with a high lr: compare when the dashboard warns (orange line) with when loss stops falling. Move the inspected step to see the depth profile.' : 'Empiezas con un lr alto: compara cuándo avisa el tablero (línea naranja) y cuándo la pérdida deja de bajar. Mueve el paso inspeccionado para ver el perfil en profundidad.'}
      controls={
        <>
          <Select
            label={english ? 'Configuration' : 'Configuración'}
            value={preset}
            options={[...(Object.keys(PRESETS) as Exclude<Preset, 'custom'>[]).map((p) => ({ value: p, label: english ? presetNames[p] : PRESETS[p].label })), { value: 'custom' as Preset, label: english ? 'Custom' : 'Personalizada' }]}
            onChange={(p) => {
              setPreset(p);
              if (p !== 'custom') setCfg(PRESETS[p].cfg);
            }}
          />
          <Slider label="Learning rate, $\eta$" value={Math.log10(cfg.lr)} min={-3} max={0} step={0.05} onChange={(v) => set({ lr: Number((10 ** v).toPrecision(2)) })} format={() => num(cfg.lr, cfg.lr < 0.01 ? 4 : cfg.lr < 0.1 ? 3 : 2)} />
          <Segmented
            label={english ? 'Weight initialization' : 'Inicialización de los pesos'}
            value={cfg.init}
            options={[
              { value: 'small' as InitKind, label: '$\\sigma = 0.01$' },
              { value: 'he' as InitKind, label: 'He' },
              { value: 'large' as InitKind, label: '$\\sigma = 1$' },
            ]}
            onChange={(v) => set({ init: v })}
          />
          <Slider label={english ? 'Initial hidden-layer bias' : 'Sesgo inicial de las capas ocultas'} value={cfg.bias} min={-1} max={0.5} step={0.1} onChange={(v) => set({ bias: Number(v.toFixed(1)) })} format={(v) => num(v, 1)} />
          <Slider label={english ? 'Inspected step' : 'Paso inspeccionado'} value={k} min={0} max={Math.max(1, T - 1)} step={1} onChange={(v) => setInspect(Math.round(v))} format={(v) => String(Math.round(v))} disabled={!done} />
          <Button onClick={() => set({ seed: cfg.seed + 1 })}>{english ? 'Another seed' : 'Otra semilla'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Batch loss at inspected step' : 'Pérdida del lote en el paso inspeccionado'} value={T ? num(h!.loss[k], 3) : '…'} />
          <Readout label={english ? String.raw`$\norm{\Delta \mat{W}} / \norm{\mat{W}}$: minimum and maximum across layers` : String.raw`$\norm{\Delta \mat{W}} / \norm{\mat{W}}$: mínimo y máximo entre capas`} value={rAt.length ? `${sciTex(Math.min(...rAt))} \\text{ ${english ? 'to' : 'a'} } ${sciTex(Math.max(...rAt))}` : '…'} tex={rAt.length > 0} emphasis />
          <Readout label="$\norm{\nabla \mat{W}_1} / \norm{\nabla \mat{W}_6}$" value={!gAt.length ? '…' : gAt[NL - 1] === 0 ? (english ? 'no gradient' : 'sin gradiente') : sciTex(gRatio)} tex={gAt.length > 0 && gAt[NL - 1] !== 0} />
          <Readout label={english ? 'ReLUs inactive on batch (worst layer)' : 'ReLU inactivas en el lote (peor capa)'} value={dAt.length ? pct(Math.max(...dAt)) : '…'} />
          <Readout label={english ? 'First dashboard warning' : 'Primer aviso del tablero'} value={done ? (warn === null ? (english ? 'none' : 'ninguno') : `${english ? 'step' : 'paso'} ${warn}`) : '…'} emphasis={warn !== null} />
          <Readout label={english ? 'Last loss improvement (moving average)' : 'Última mejora de la pérdida (media móvil)'} value={done && best !== null ? `${english ? 'step' : 'paso'} ${best}` : '…'} />
          <Readout label={english ? 'Final accuracy over 300 points' : 'Exactitud final sobre los 300 puntos'} value={done && Number.isFinite(h!.acc) ? pct(h!.acc) : '…'} />
          <Callout tone={diagnosis.tone}>
            <RichText text={diagnosis.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        {title(english ? 'Batch loss' : 'Pérdida del lote')}
        {timePanel({
          w: W,
          hgt: hgtTS,
          lo: 0,
          hi: lossMax,
          series: h ? [{ v: h.loss, c: 'var(--viz-1)', wd: 1.4 }] : [],
          ticks: (lossMax > 2.5 ? [0, 1, 2, 3, 4] : [0, 0.5, 1, 1.5]).filter((t) => t <= lossMax + 1e-9),
          fmt: (v) => num(v, lossMax > 2.5 ? 0 : 1),
          refLine: { v: LOG3, label: 'log 3' },
          aria: english ? 'Batch loss versus step' : 'Pérdida del lote frente al paso',
        })}
        <div style={{ display: 'grid', gridTemplateColumns: two ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', columnGap: gap }}>
          <div style={{ minWidth: 0 }}>
            {title(english ? '$\\norm{\\Delta \\mat{W}} / \\norm{\\mat{W}}$ by layer (band: $10^{-4}$ to $10^{-2}$)' : '$\\norm{\\Delta \\mat{W}} / \\norm{\\mat{W}}$ por capa (banda: $10^{-4}$ a $10^{-2}$)')}
            {timePanel({
              w: halfW,
              hgt: hgtTS + 14,
              log: true,
              lo: 1e-8,
              hi: 1,
              band: [1e-4, 1e-2],
              series: h ? h.ratio.map((r, i) => ({ v: r, c: LAYER_COLORS[i], dash: LAYER_DASHES[i] })) : [],
              ticks: [1e-8, 1e-6, 1e-4, 1e-2, 1],
              fmt: (v) => pow10Label(Math.round(Math.log10(v))),
              aria: english ? 'Update-to-weight ratio by layer' : 'Ratio de actualización frente a peso por capa',
            })}
          </div>
          <div style={{ minWidth: 0 }}>
            {title(english ? 'Fraction of batch-inactive ReLUs by hidden layer' : 'Fracción de ReLU inactivas en el lote por capa oculta')}
            {timePanel({
              w: halfW,
              hgt: hgtTS + 14,
              lo: 0,
              hi: 1,
              series: h ? h.dead.map((d, i) => ({ v: d, c: LAYER_COLORS[i], dash: LAYER_DASHES[i] })) : [],
              ticks: [0, 0.5, 1],
              fmt: (v) => pct(v),
              aria: english ? 'Fraction of batch-inactive units by layer' : 'Fracción de unidades inactivas en el lote por capa',
            })}
          </div>
          <div style={{ minWidth: 0 }}>
            {title(english ? `$\\norm{\\nabla \\mat{W}}$ by layer at step ${k}` : `$\\norm{\\nabla \\mat{W}}$ por capa en el paso ${k}`)}
            {depthPanel({ w: halfW, hgt: hgtTS, vals: gAt, color: 'var(--ink-3)', title: '', aria: english ? 'Gradient norm by layer' : 'Norma del gradiente por capa' })}
          </div>
          <div style={{ minWidth: 0 }}>
            {title(english ? `Activation standard deviation by hidden layer at step ${k}` : `Desviación típica de la activación por capa oculta en el paso ${k}`)}
            {depthPanel({ w: halfW, hgt: hgtTS, vals: sAt, color: 'var(--ink-3)', title: '', aria: english ? 'Activation standard deviation by layer' : 'Desviación típica de la activación por capa' })}
          </div>
        </div>
        <div style={{ marginTop: '0.35rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.8rem', fontSize: 'var(--text-sm)' }}>
            {LAYER_COLORS.map((color, i) => <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" stroke={color} strokeWidth="2" strokeDasharray={LAYER_DASHES[i] || undefined} /></svg>
              {english ? `layer ${i + 1}` : `capa ${i + 1}`}
            </span>)}
          </div>
          <Legend
            items={[
              { label: english ? 'first warning' : 'primer aviso', color: 'var(--status-serious)', kind: 'dash' as const },
              { label: english ? 'inspected step' : 'paso inspeccionado', color: 'var(--accent)', kind: 'line' as const },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
