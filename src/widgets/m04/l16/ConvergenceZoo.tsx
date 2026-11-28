import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { createElement, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Segmented, Select, Toggle, Player, useStepper, Readout, Callout, Legend, RichText, usePlot, type Vec2 } from '@/widgets/kit';
import { PlotText, PlotRect, AxisTicks, panelTitle, normCdf, num, rng, range, useNarrow } from './lib';

/*
  Interactivo 1 de m04-l16 (zoo de modos de convergencia).
  Pregunta: dada una sucesión X_n, ¿en qué modos converge a 0? Se simulan M = 1000 trayectorias n ↦ X_n(ω) hasta un horizonte H = 2048
  y se muestran hasta n = 512. Tres paneles: P(|X_n| > ε), E|X_n|^p (en escalas log-log: la pendiente es el exponente) y la fracción de
  trayectorias ya estabilizadas (|X_k| ≤ ε para todo k de n a H). La familia del pico es X_n = n^a · 1{U_n < n^(-s)}, con un único U
  para todos los n (acoplada) o con U_n independientes.
*/

const M = 1000;
const H = 2048;
const NV = 512;
const LV = Math.log10(NV);
const SHOWN = 26;
const K_STEPS = 48;

type Kind = 'spike' | 'typewriter' | 'mean';
interface Cfg {
  kind: Kind;
  a: number;
  s: number;
  shared: boolean;
}
const PRESETS: Record<string, { label: string } & Cfg> = {
  picoCompartido: { label: 'Pico, un solo U', kind: 'spike', a: 1, s: 1, shared: true },
  picoIndep: { label: 'Picos indep., prob. 1/n', kind: 'spike', a: 1, s: 1, shared: false },
  picoIndep2: { label: 'Picos indep., prob. 1/n²', kind: 'spike', a: 1, s: 2, shared: false },
  maquina: { label: 'Máquina de escribir', kind: 'typewriter', a: 1, s: 1, shared: true },
  media: { label: 'Media de normales', kind: 'mean', a: 1, s: 1, shared: true },
};
const INIT = 'picoCompartido';

const COL_EMP = 'var(--viz-1)';
const COL_LATE = 'var(--viz-2)';
const COL_BAND = 'var(--viz-3)';
const COL_OK = 'var(--viz-6)';
const COL_NO = 'var(--viz-8)';

/** Escala de las trayectorias positivas: log10(1 + x). */
const h = (x: number) => Math.log10(1 + x);
const px = (x: number) => Math.round(x * 100) / 100;

/** Trayectoria de valores no negativos como «tallos»: un segmento vertical desde 0 en cada n con valor no nulo, rematado con un punto. */
function Stems({ pts, color, width, opacity }: { pts: Vec2[]; color: string; width: number; opacity: number }) {
  const { sx, sy } = usePlot();
  const y0 = px(sy(0));
  let stems = '';
  let tops = '';
  for (const [x, y] of pts) {
    if (y <= 1e-9) continue;
    const X = px(sx(x));
    const Y = px(sy(y));
    stems += `M${X},${y0}V${Y}`;
    tops += `M${X},${Y}h0`;
  }
  return createElement(
    'g',
    { style: { pointerEvents: 'none' }, opacity },
    createElement('path', { d: stems, stroke: color, strokeWidth: width, fill: 'none' }),
    createElement('path', { d: tops, stroke: color, strokeWidth: width + 3, strokeLinecap: 'round', fill: 'none' }),
  );
}

function useBase() {
  return useMemo(() => {
    const r = rng(160207);
    const Ush = new Float32Array(M);
    for (let m = 0; m < M; m++) Ush[m] = r.uniform();
    const Uind = new Float32Array(M * H);
    for (let i = 0; i < M * H; i++) Uind[i] = r.uniform();
    const means = new Float32Array(M * H);
    for (let m = 0; m < M; m++) {
      let c = 0;
      for (let k = 0; k < H; k++) {
        c += r.normal();
        means[m * H + k] = c / (k + 1);
      }
    }
    return { Ush, Uind, means };
  }, []);
}

interface Sim {
  V: Float32Array;
  P: number[]; // P[n-1], n = 1..NV
  E: number[];
  stab: number[];
}

function simulate(base: ReturnType<typeof useBase>, cfg: Cfg, eps: number, p: number): Sim {
  const V = new Float32Array(M * H);
  const lev = new Float64Array(H + 1);
  const lo = new Float64Array(H + 1);
  const hi = new Float64Array(H + 1);
  for (let k = 1; k <= H; k++) {
    const l = Math.floor(Math.log2(k));
    const w = 2 ** l;
    lev[k] = l;
    lo[k] = (k - w) / w;
    hi[k] = (k - w + 1) / w;
  }
  for (let m = 0; m < M; m++) {
    for (let k = 1; k <= H; k++) {
      let v = 0;
      if (cfg.kind === 'spike') {
        const u = cfg.shared ? base.Ush[m] : base.Uind[m * H + k - 1];
        v = u < k ** -cfg.s ? k ** cfg.a : 0;
      } else if (cfg.kind === 'typewriter') {
        const u = base.Ush[m];
        v = u >= lo[k] && u < hi[k] ? 1 : 0;
      } else {
        v = base.means[m * H + k - 1];
      }
      V[m * H + k - 1] = v;
    }
  }
  const P: number[] = [];
  const E: number[] = [];
  for (let k = 1; k <= NV; k++) {
    let cp = 0;
    let ce = 0;
    for (let m = 0; m < M; m++) {
      const a = Math.abs(V[m * H + k - 1]);
      if (a > eps) cp++;
      ce += p === 1 ? a : a * a;
    }
    P.push(cp / M);
    E.push(ce / M);
  }
  const last = new Int32Array(M); // último n con |X_n| > ε (0 si ninguno)
  for (let m = 0; m < M; m++) {
    let l = 0;
    for (let k = H; k >= 1; k--) {
      if (Math.abs(V[m * H + k - 1]) > eps) {
        l = k;
        break;
      }
    }
    last[m] = l;
  }
  const stab: number[] = [];
  const hist = new Int32Array(NV + 2);
  for (let m = 0; m < M; m++) hist[Math.min(last[m], NV + 1)]++;
  let acc = 0;
  for (let n = 1; n <= NV; n++) {
    acc += hist[n - 1]; // los que tienen last < n
    stab.push(acc / M);
  }
  return { V, P, E, stab };
}

/** Teoría: P(|X_n| > ε) y E|X_n|^p. */
function theory(cfg: Cfg, n: number, eps: number, p: number): { P: number; E: number } {
  if (cfg.kind === 'spike') return { P: n ** cfg.a > eps ? n ** -cfg.s : 0, E: n ** (cfg.a * p - cfg.s) };
  if (cfg.kind === 'typewriter') {
    const w = 2 ** Math.floor(Math.log2(n));
    return { P: eps < 1 ? 1 / w : 0, E: 1 / w };
  }
  const sd = 1 / Math.sqrt(n);
  return { P: 2 * (1 - normCdf(eps / sd)), E: p === 1 ? Math.sqrt(2 / Math.PI) * sd : sd * sd };
}

interface Verdict {
  as: boolean;
  P: boolean;
  Lp: boolean;
  asWhy: string;
  LpWhy: string;
}
function verdict(cfg: Cfg, p: number): Verdict {
  if (cfg.kind === 'typewriter')
    return { as: false, P: true, Lp: true, asWhy: 'cada $\\omega$ cae en intervalos $I_n$ de todos los niveles: $X_n(\\omega) = 1$ infinitas veces.', LpWhy: '$\\E|X_n|^p = \\abs{I_n} \\to 0$ para todo $p$.' };
  if (cfg.kind === 'mean')
    return { as: true, P: true, Lp: true, asWhy: 'ley fuerte de los grandes números (la lección siguiente).', LpWhy: '$\\E|\\bar Z_n|^p \\propto n^{-p/2} \\to 0$.' };
  const e = cfg.a * p - cfg.s;
  const lp = e < 0;
  const asOk = cfg.shared ? true : cfg.s > 1;
  return {
    as: asOk,
    P: true,
    Lp: lp,
    asWhy: cfg.shared
      ? 'un solo $U$: $U > 0$ casi seguro, luego $U \\ge n^{-s}$ desde un $n$ en adelante y la trayectoria acaba en $0$.'
      : cfg.s > 1
        ? `$\\sum_n n^{-s} < \\infty$ con $s = ${num(cfg.s, 2)} > 1$: Borel-Cantelli I, solo finitos picos.`
        : `$\\sum_n n^{-s} = \\infty$ con sucesos independientes: Borel-Cantelli II, infinitos picos casi seguro.`,
    LpWhy: `$\\E|X_n|^p = n^{ap - s} = n^{${num(e, 2)}}$ ${lp ? '$\\to 0$.' : e === 0 ? 'es constante $= 1$.' : 'no tiende a $0$.'}`,
  };
}

function verdictEn(cfg: Cfg, p: number): Verdict {
  const base = verdict(cfg, p);
  if (cfg.kind === 'typewriter') return { ...base, asWhy: 'every $\\omega$ falls in intervals $I_n$ at every level: $X_n(\\omega) = 1$ infinitely often.', LpWhy: '$\\E|X_n|^p = \\abs{I_n} \\to 0$ for every $p$.' };
  if (cfg.kind === 'mean') return { ...base, asWhy: 'the strong law of large numbers (next lesson).', LpWhy: '$\\E|\\bar Z_n|^p \\propto n^{-p/2} \\to 0$.' };
  const e = cfg.a * p - cfg.s;
  return { ...base, asWhy: cfg.shared
    ? 'a single $U$: $U > 0$ almost surely, so $U \\ge n^{-s}$ eventually and the path ends at $0$.'
    : cfg.s > 1
      ? `$\\sum_n n^{-s} < \\infty$ with $s = ${num(cfg.s, 2)} > 1$: Borel–Cantelli I, only finitely many spikes.`
      : '$\\sum_n n^{-s} = \\infty$ with independent events: Borel–Cantelli II, infinitely many spikes almost surely.',
    LpWhy: `$\\E|X_n|^p = n^{ap - s} = n^{${num(e, 2)}}$ ${e < 0 ? '$\\to 0$.' : e === 0 ? 'is constant $= 1$.' : 'does not tend to $0$.'}` };
}

const yTicksPos = (ymaxVal: number): [number, string][] => {
  const out: [number, string][] = [[0, '0']];
  [1, 10, 100, 1000, 10000].forEach((v, i) => {
    if (v <= ymaxVal * 1.05) out.push([h(v), ['1', '10', '10²', '10³', '10⁴'][i]]);
  });
  return out;
};

export default function ConvergenceZoo({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const base = useBase();
  const narrow = useNarrow();
  const [cfg, setCfg] = useState<Cfg>(PRESETS[INIT]);
  const [eps, setEps] = useState(0.25);
  const [p, setP] = useState<'1' | '2'>('1');
  const pn = Number(p);
  const stepper = useStepper(K_STEPS, { interval: 260, startAtEnd: true });
  const nAt = (s: number) => Math.max(1, Math.round(NV ** (s / (K_STEPS - 1))));
  const n = nAt(stepper.step);

  const sim = useMemo(() => simulate(base, cfg, eps, pn), [base, cfg, eps, pn]);
  const th = useMemo(() => range(NV).map((i) => theory(cfg, i + 1, eps, pn)), [cfg, eps, pn]);
  const vd = en ? verdictEn(cfg, pn) : verdict(cfg, pn);

  const presetKey = Object.keys(PRESETS).find((k) => {
    const q = PRESETS[k];
    return q.kind === cfg.kind && (cfg.kind !== 'spike' || (q.a === cfg.a && q.s === cfg.s && q.shared === cfg.shared));
  });

  // Trayectorias mostradas
  const isPos = cfg.kind !== 'mean';
  const tf = (v: number) => (isPos ? h(Math.abs(v)) : v);
  const maxVal = cfg.kind === 'spike' ? NV ** cfg.a : 1;
  const yTop = isPos ? h(Math.max(1, maxVal)) * 1.06 : 2.6;
  const yBot = isPos ? -0.05 * h(Math.max(1, maxVal)) : -2.6;
  const trajs = useMemo(
    () =>
      range(SHOWN).map((m) => ({
        pts: range(NV).map((k) => [Math.log10(k + 1), tf(sim.V[m * H + k])] as Vec2),
        last: range(H).reduce((acc, k) => (Math.abs(sim.V[m * H + k]) > eps ? k + 1 : acc), 0),
      })),
    [sim, eps, isPos], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const lx = Math.log10(n);
  const Pcur = sim.P[n - 1];
  const Ecur = sim.E[n - 1];
  const Scur = sim.stab[n - 1];

  const pEmp = range(NV).map((i) => [Math.log10(i + 1), sim.P[i]] as Vec2);
  const pTh = range(NV).map((i) => [Math.log10(i + 1), th[i].P] as Vec2);
  const eEmp = range(NV).filter((i) => sim.E[i] > 0).map((i) => [Math.log10(i + 1), Math.log10(sim.E[i])] as Vec2);
  const eTh = range(NV).filter((i) => th[i].E > 0).map((i) => [Math.log10(i + 1), Math.log10(th[i].E)] as Vec2);
  const sEmp = range(NV).map((i) => [Math.log10(i + 1), sim.stab[i]] as Vec2);

  const xTicks: [number, string][] = [[0, '1'], [1, '10'], [2, '100'], [LV, '512']];
  const mg = { bottom: 26, left: 38, right: 10, top: 8 };
  const set = (patch: Partial<Cfg>) => setCfg((c) => ({ ...c, ...patch }));
  const reset = () => {
    setCfg(PRESETS[INIT]);
    setEps(0.25);
    setP('1');
    stepper.setPlaying(false);
    stepper.setStep(K_STEPS - 1);
  };
  const isSpike = cfg.kind === 'spike';
  const yesNo = (b: boolean) => (b ? (en ? 'yes' : 'sí') : 'no');

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Choose a sequence and explore $n$ with the player. Blue: paths that will no longer exceed $\\varepsilon$ (up to horizon $2048$); orange: paths that will jump again. Compare the three panels." : "Elige una sucesión y recorre $n$ con el reproductor. Azul: trayectorias que ya no volverán a superar $\\varepsilon$ (hasta el horizonte $2048$); naranja: las que aún saltarán. Compara los tres paneles."}
      controls={
        <>
          <Select<string>
            label={en ? "Sequence" : "Sucesión"}
            value={presetKey ?? 'custom'}
            onChange={(k) => {
              if (k !== 'custom') setCfg(PRESETS[k]);
            }}
            options={[...Object.keys(PRESETS).map((k) => ({ value: k, label: en ? ({ picoCompartido: "Spike, one U", picoIndep: "Independent spikes, prob. 1/n", picoIndep2: "Independent spikes, prob. 1/n²", maquina: "Typewriter", media: "Mean of normals" } as Record<string, string>)[k] : PRESETS[k].label })), ...(presetKey ? [] : [{ value: 'custom', label: (en ? "Custom" : 'Personalizada') }])]}
          />
          <Slider label={en ? "Spike height $a$ ($n^a$)" : "Altura del pico $a$ ($n^a$)"} value={cfg.a} min={0} max={1.6} step={0.05} onChange={(a) => set({ a })} disabled={!isSpike} color="var(--viz-2)" />
          <Slider label={en ? "Exponent $s$ (prob. $n^{-s}$)" : "Exponente $s$ (prob. $n^{-s}$)"} value={cfg.s} min={0.2} max={2.5} step={0.05} onChange={(s) => set({ s })} disabled={!isSpike} color="var(--viz-7)" />
          <Toggle label={en ? "same $U$ for every $n$" : "mismo $U$ para todos los $n$"} checked={cfg.shared} onChange={(shared) => set({ shared })} disabled={!isSpike} />
          <Segmented<'1' | '2'> label={en ? "$L^p$ norm" : "Norma $L^p$"} value={p} onChange={setP} options={[{ value: '1', label: '$p = 1$' }, { value: '2', label: '$p = 2$' }]} />
          <Slider label={en ? "Threshold $\\varepsilon$" : "Umbral $\\varepsilon$"} value={eps} min={0.05} max={0.95} step={0.05} onChange={setEps} color="var(--viz-3)" />
          <Player locale={localeOverride} stepper={stepper} label={(s) => `n = ${nAt(s)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "converges almost surely" : "converge casi seguro"} value={yesNo(vd.as)} color={vd.as ? COL_OK : COL_NO} emphasis />
          <Readout label={en ? "converges in probability" : "converge en probabilidad"} value={yesNo(vd.P)} color={vd.P ? COL_OK : COL_NO} emphasis />
          <Readout label={`${en ? "converges in" : "converge en"} $L^{${p}}$`} value={yesNo(vd.Lp)} color={vd.Lp ? COL_OK : COL_NO} emphasis />
          <Readout label={en ? "converges in distribution to $0$" : "converge en distribución a $0$"} value={yesNo(vd.P)} color={vd.P ? COL_OK : COL_NO} />
          <Readout label={`$\\hat{\\Pr}(|X_n| > \\varepsilon)$ ${en ? "at" : "en"} $n = ${n}$`} value={num(Pcur, 3)} color={COL_EMP} />
          <Readout label={`$\\hat{\\E}|X_n|^{${p}}$ ${en ? "at" : "en"} $n = ${n}$`} value={num(Ecur, 3)} color={COL_EMP} />
          <Readout label={en ? "stabilized paths" : "trayectorias estabilizadas"} value={`${num(100 * Scur, 1)} %`} color={COL_EMP} />
          <Callout tone={vd.as && vd.Lp ? 'good' : 'warn'}>
            <RichText text={`**${en ? "Almost surely" : "Casi seguro"}: ${yesNo(vd.as)}.** ${en ? "Reason" : "Motivo"}: ${vd.asWhy} **${en ? "In order" : "En media de orden"} ${p}${en ? " mean" : ""}: ${yesNo(vd.Lp)}.** ${en ? "Reason" : "Motivo"}: ${vd.LpWhy}`} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Paths $n \\mapsto X_n(\\omega)$ (logarithmic $n$ axis)" : "Trayectorias $n \\mapsto X_n(\\omega)$ (eje $n$ logarítmico)"} />
        </div>
        <Plot x={[-0.04, LV + 0.04]} y={[yBot, yTop]} equal={false} height={narrow ? 210 : 250} grid={false} axes={false} margin={mg} ariaLabel={en ? "Paths of the simulated sequence" : "Trayectorias de la sucesión simulada"}>
          <AxisTicks xs={xTicks} ys={isPos ? yTicksPos(maxVal) : [[-2, '−2'], [0, '0'], [2, '2']]} xAt={yBot} />
          <Segment from={[0, 0]} to={[LV, 0]} color="var(--ink-3)" width={1} />
          {isPos ? <PlotRect x0={0} x1={LV} y0={0} y1={h(eps)} fill={COL_BAND} opacity={0.18} /> : <PlotRect x0={0} x1={LV} y0={-eps} y1={eps} fill={COL_BAND} opacity={0.18} />}
          {trajs.map((t, i) => (
            isPos ? <Stems key={i} pts={t.pts} color={t.last < n ? COL_EMP : COL_LATE} width={t.last < n ? 1 : 1.3} opacity={t.last < n ? 0.5 : 0.9} /> : <Curve key={i} points={t.pts} color={t.last < n ? COL_EMP : COL_LATE} width={t.last < n ? 1.1 : 1.5} opacity={t.last < n ? 0.5 : 0.9} />
          ))}
          <Segment from={[lx, yBot]} to={[lx, yTop]} color="var(--ink)" width={1.2} dashed opacity={0.55} />
          <PlotText at={[LV, isPos ? h(eps) : eps]} anchor="end" offset={[-3, -9]} style={{ fill: COL_BAND, fontSize: 11 }}>
            banda |x| ≤ ε
          </PlotText>
        </Plot>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.6rem', marginTop: '0.6rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text="$\Pr(|X_n| > \varepsilon)$" />
          </div>
          <Plot x={[-0.04, LV + 0.04]} y={[-0.05, 1.05]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} margin={mg} ariaLabel={en ? "Probability of exceeding the threshold" : "Probabilidad de superar el umbral"}>
            <AxisTicks xs={xTicks} ys={[[0, '0'], [0.5, '0.5'], [1, '1']]} xAt={-0.05} />
            <Segment from={[0, 0]} to={[LV, 0]} color="var(--ink-3)" width={1} />
            <Curve points={pTh} color="var(--ink-2)" width={1.6} dashed />
            <Curve points={pEmp} color={COL_EMP} width={1.8} />
            <Segment from={[lx, -0.05]} to={[lx, 1.05]} color="var(--ink)" width={1.2} dashed opacity={0.45} />
            <PointMark at={[lx, Pcur]} color={COL_EMP} r={4.5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`$\\E|X_n|^{${p}}$ ${en ? "(log-log: slope is the exponent)" : "(log-log: la pendiente es el exponente)"}`} />
          </div>
          <Plot x={[-0.04, LV + 0.04]} y={[-3.2, 2.8]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} margin={mg} ariaLabel={en ? "Order-p moment on log-log axes" : "Momento de orden p en escala log-log"}>
            <AxisTicks xs={xTicks} ys={[[-3, '10⁻³'], [-2, '10⁻²'], [-1, '10⁻¹'], [0, '1'], [1, '10'], [2, '10²']]} xAt={-3.2} />
            <Segment from={[0, 0]} to={[LV, 0]} color="var(--viz-grid)" width={1} />
            <Curve points={eTh} color="var(--ink-2)" width={1.6} dashed />
            <Curve points={eEmp} color={COL_EMP} width={1.8} />
            <Segment from={[lx, -3.2]} to={[lx, 2.8]} color="var(--ink)" width={1.2} dashed opacity={0.45} />
            {Ecur > 0 && <PointMark at={[lx, Math.max(-3.2, Math.log10(Ecur))]} color={COL_EMP} r={4.5} />}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "fraction of stabilized paths" : "fracción de trayectorias estabilizadas"} />
          </div>
          <Plot x={[-0.04, LV + 0.04]} y={[-0.05, 1.05]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} margin={mg} ariaLabel={en ? "Fraction of stabilized paths" : "Fracción de trayectorias estabilizadas"}>
            <AxisTicks xs={xTicks} ys={[[0, '0'], [0.5, '0.5'], [1, '1']]} xAt={-0.05} />
            <Segment from={[0, 0]} to={[LV, 0]} color="var(--ink-3)" width={1} />
            <Curve points={sEmp} color={COL_EMP} width={1.9} />
            <Segment from={[lx, -0.05]} to={[lx, 1.05]} color="var(--ink)" width={1.2} dashed opacity={0.45} />
            <PointMark at={[lx, Scur]} color={COL_EMP} r={4.5} />
          </Plot>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "already stabilized path · estimate from $1000$ paths" : 'trayectoria ya estabilizada · estimación con $1000$ trayectorias'), color: COL_EMP, kind: 'line' },
          { label: (en ? "path that will still jump" : 'trayectoria que aún saltará'), color: COL_LATE, kind: 'line' },
          { label: (en ? "theoretical value" : 'valor teórico'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "band $\\abs{x} \\le \\varepsilon$" : 'banda $\\abs{x} \\le \\varepsilon$'), color: COL_BAND, kind: 'area' },
        ]}
      />
    </Widget>
  );
}
