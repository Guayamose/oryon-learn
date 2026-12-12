import { useEffect, useId, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import {
  NC,
  MU_GOOD,
  MU_BAD,
  DELTA,
  initState,
  proposal,
  applyStep,
  outcome,
  autoVerdict,
  calibratedTau,
  measure,
  makeHistory,
  runsPerMeasure,
  simulate,
  theorySuccess,
  shortHash,
  num,
  pct,
  px,
  useNarrow,
  useWidth,
  type EvalCfg,
  type NoiseMode,
  type BisectState,
  type Verdict,
} from './lib';

/*
  Interactivo 1 de m00-l23: git bisect sobre una métrica.
  Pregunta: ¿cómo encuentra git bisect el commit que empeoró una métrica en unos 6 pasos entre 64, y qué le pasa
  cuando la evaluación es ruidosa?
  Historial lineal de 64 commits: el 0 es el último bueno conocido y el 63 (HEAD) el primero malo conocido; en un commit
  desconocido la precisión de validación baja 0.6 puntos. El lector evalúa el commit que propone bisect (o el que elija
  en la tira), lee la métrica y lo marca como bueno o malo; o deja que un script con umbral decida (git bisect run).
  Arriba, las medidas frente al índice del commit con el umbral; abajo, la tira de commits con el intervalo de
  candidatos, que se parte por la mitad en cada paso. Con ruido descubre que una sola evaluación por commit falla a
  menudo; la lectura de Monte Carlo (2000 historias) y la fórmula exacta cuantifican cuánto ayudan las repeticiones,
  la semilla fija y un umbral calibrado con las mismas semillas.
*/

const C_GOOD = 'var(--viz-3)';
const C_BAD = 'var(--viz-8)';
const C_TAU = 'var(--viz-5)';
const C_CUR = 'var(--viz-1)';

const MODES: { value: NoiseMode; label: string }[] = [
  { value: 'exact', label: 'Exacta' },
  { value: 'random', label: 'Semilla aleatoria' },
  { value: 'fixed', label: 'Semilla fija' },
  { value: 'seeds', label: 'Varias semillas fijas' },
];

const BASE_CFG: EvalCfg = { mode: 'exact', sigma: 0.3, reps: 1, rho: 0.8 };
const BASE_TAU = (MU_GOOD + MU_BAD) / 2;
const BASE_SEED = 6;

interface Pending {
  commit: number;
  value: number | null;
}

export default function GitBisectVisual({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const modeNames: Record<NoiseMode, string> = { exact: 'Exact', random: 'Random seed', fixed: 'Fixed seed', seeds: 'Several fixed seeds' };
  const [cfg, setCfg] = useState<EvalCfg>(BASE_CFG);
  const [tauManual, setTauManual] = useState(BASE_TAU);
  const [calibrated, setCalibrated] = useState(false);
  const [withBroken, setWithBroken] = useState(false);
  const [seed, setSeed] = useState(BASE_SEED);
  const [reveal, setReveal] = useState(false);
  const [state, setState] = useState<BisectState>(initState);
  const [pending, setPending] = useState<Pending | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [counter, setCounter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(720);
  const pid = useId().replace(/:/g, '');

  const hist = useMemo(() => makeHistory(seed, withBroken), [seed, withBroken]);
  const cal = useMemo(() => calibratedTau(hist, cfg), [hist, cfg]);
  const tau = calibrated ? cal.tau : tauManual;
  const out = outcome(state);
  const prop = proposal(state);
  const next = pending ? pending.commit : target !== null && target > state.lo && target < state.hi && !state.skipped[target] ? target : prop;
  const runs = runsPerMeasure(cfg);
  const steps = state.log.filter((s) => s.verdict !== 'skip').length;

  const mc = useMemo(() => simulate(cfg, { calibrated, tau: tauManual, withBroken, trials: 2000, seed: 1 }), [cfg, calibrated, tauManual, withBroken]);
  const theory = !calibrated && !withBroken && (cfg.mode === 'exact' || cfg.mode === 'random') ? theorySuccess(cfg, tauManual) : null;

  const resetRun = () => {
    setState(initState());
    setPending(null);
    setTarget(null);
    setPlaying(false);
  };
  const setC = (p: Partial<EvalCfg>) => {
    setCfg((c) => ({ ...c, ...p }));
    resetRun();
  };

  const evalCommit = (c: number): Pending => {
    const value = hist.broken[c] ? null : measure(hist, c, cfg, counter);
    setCounter((k) => k + 1);
    return { commit: c, value };
  };

  const evaluate = () => {
    if (next === null || out) return;
    setPending(evalCommit(next));
  };

  const mark = (verdict: Verdict) => {
    if (!pending) return;
    setState((s) => applyStep(s, { commit: pending.commit, value: pending.value, verdict }));
    setPending(null);
    setTarget(null);
  };

  /** un paso de git bisect run: evaluar (si hace falta) y decidir con el umbral */
  const autoStep = () => {
    if (out) return false;
    const p = pending ?? (next !== null ? evalCommit(next) : null);
    if (!p) return false;
    setState((s) => applyStep(s, { commit: p.commit, value: p.value, verdict: autoVerdict(hist, p.value, tau) }));
    setPending(null);
    setTarget(null);
    return true;
  };

  const runAll = () => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      // sin animación: toda la bisección de golpe
      let s = state;
      let k = counter;
      let p = pending;
      for (let g = 0; g < 4 * NC && !outcome(s); g++) {
        const c = p ? p.commit : proposal(s);
        if (c === null) break;
        const value = p ? p.value : hist.broken[c] ? null : measure(hist, c, cfg, k++);
        s = applyStep(s, { commit: c, value, verdict: autoVerdict(hist, value, tau) });
        p = null;
      }
      setState(s);
      setCounter(k);
      setPending(null);
      setTarget(null);
      return;
    }
    setPlaying(true);
  };

  useEffect(() => {
    if (!playing) return;
    if (out) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => {
      if (!autoStep()) setPlaying(false);
    }, 520);
    return () => window.clearTimeout(id);
  });

  const newHistory = () => {
    setSeed((s) => s + 1);
    setReveal(false);
    resetRun();
  };

  const resetAll = () => {
    setCfg(BASE_CFG);
    setTauManual(BASE_TAU);
    setCalibrated(false);
    setWithBroken(false);
    setSeed(BASE_SEED);
    setReveal(false);
    setCounter(0);
    resetRun();
  };

  /* ---------------- geometría ---------------- */
  const mL = narrow ? 36 : 46;
  const mR = narrow ? 8 : 14;
  const top = 24;
  const Hc = narrow ? 150 : 196;
  const cw = (W - mL - mR) / NC;
  const sx = (i: number) => px(mL + (i + 0.5) * cw);
  const sdEff = cfg.mode === 'exact' ? 0 : cfg.sigma / Math.sqrt(cfg.mode === 'fixed' ? 1 : runs);
  const span = Math.max(0.5, 3.2 * Math.max(sdEff, cfg.mode === 'exact' ? 0 : 0.12));
  const yLo = MU_BAD - span;
  const yHi = MU_GOOD + span;
  const sy = (v: number) => px(top + ((yHi - Math.min(yHi, Math.max(yLo, v))) / (yHi - yLo)) * Hc);
  const yStep = yHi - yLo > 4 ? 1 : yHi - yLo > 2 ? 0.5 : 0.25;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yLo / yStep) * yStep; v <= yHi + 1e-9; v += yStep) yTicks.push(Number(v.toFixed(2)));
  const stripY = top + Hc + 34;
  const stripH = narrow ? 18 : 22;
  const H = stripY + stripH + 30;
  const showTruth = reveal || !!out;
  const xTicks = narrow ? [0, 16, 32, 48, 63] : [0, 8, 16, 24, 32, 40, 48, 56, 63];

  const truthOf = (c: number): Verdict => (hist.broken[c] ? 'skip' : c >= hist.culprit ? 'bad' : 'good');
  const firstWrong = state.log.find((s) => s.verdict !== 'skip' && s.verdict !== truthOf(s.commit));

  const status = (() => {
    if (english) {
      if (out?.kind === 'found') {
        if (out.commit === hist.culprit) return { tone: 'good' as const, text: `\`${shortHash(out.commit)}\` (c${out.commit}) is the first bad commit. Correct: found the culprit in ${steps} bisect evaluations.` };
        const w = firstWrong, wasGood = w ? truthOf(w.commit) === 'good' : false, misled = w && w.value !== null ? (wasGood ? w.value < tau : w.value >= tau) : false;
        const why = w ? ` The first wrong decision was c${w.commit}: it was ${wasGood ? 'good' : 'bad'}, ${misled ? `but measured ${num(w.value ?? NaN, 2)} ${wasGood ? 'below' : 'above'} the threshold` : `measured ${num(w.value ?? NaN, 2)} and was marked ${wasGood ? 'bad' : 'good'}`}. From then on the culprit was outside the interval.` : '';
        return { tone: 'warn' as const, text: `bisect identifies c${out.commit}, but the culprit is c${hist.culprit}.${why}` };
      }
      if (out?.kind === 'ambiguous') return { tone: 'info' as const, text: `Only skipped commits remain: “the first bad commit could be any of” ${out.candidates.map((c) => `c${c}`).join(', ')}. Inspect them manually.` };
      if (pending && pending.value === null) return { tone: 'info' as const, text: `c${pending.commit} cannot be evaluated (does not compile): the script exits 125 and bisect skips it.` };
      return null;
    }
    if (out?.kind === 'found') {
      const h = shortHash(out.commit);
      if (out.commit === hist.culprit)
        return { tone: 'good' as const, text: `\`${h}\` (c${out.commit}) es el primer commit malo. Correcto: es el culpable, encontrado con ${steps} evaluaciones de bisect.` };
      const w = firstWrong;
      const wasGood = w ? truthOf(w.commit) === 'good' : false;
      // ¿la medida engañó al umbral, o el commit se marcó a mano contra lo que decía la medida?
      const misled = w && w.value !== null ? (wasGood ? w.value < tau : w.value >= tau) : false;
      const why = w
        ? ` La primera decisión equivocada fue la de c${w.commit}: era ${wasGood ? 'bueno' : 'malo'}, ${
            misled
              ? `pero midió ${num(w.value ?? NaN, 2)}, ${wasGood ? 'por debajo' : 'por encima'} del umbral`
              : `midió ${num(w.value ?? NaN, 2)} y se marcó como ${wasGood ? 'malo' : 'bueno'}`
          }. Desde ahí el culpable quedó fuera del intervalo.`
        : '';
      return { tone: 'warn' as const, text: `bisect señala c${out.commit}, pero el culpable es c${hist.culprit}.${why}` };
    }
    if (out?.kind === 'ambiguous')
      return { tone: 'info' as const, text: `Solo quedan commits omitidos: «the first bad commit could be any of» ${out.candidates.map((c) => `c${c}`).join(', ')}. Hay que mirarlos a mano.` };
    if (pending && pending.value === null) return { tone: 'info' as const, text: `c${pending.commit} no se puede evaluar (no compila): el script sale con 125 y bisect lo omite.` };
    return null;
  })();

  const lastVal = pending?.value ?? null;

  return (
    <Widget
      layout="bottom"
      onReset={resetAll}
      hint={english ? 'Press “Evaluate”, compare the metric to the threshold and mark the commit. Or let the script decide with “bisect run step”.' : 'Pulsa «Evaluar», compara la métrica con el umbral y marca el commit. O deja que decida el script: «Paso de bisect run».'}
      controls={
        <>
          <Segmented label={english ? 'Evaluation per commit' : 'Evaluación de cada commit'} value={cfg.mode} options={MODES.map((m) => ({ ...m, label: english ? modeNames[m.value] : m.label }))} onChange={(m) => setC({ mode: m })} />
          <Slider label={english ? String.raw`Evaluation noise $\sigma$ (points)` : String.raw`Ruido de una evaluación $\sigma$ (puntos)`} value={cfg.sigma} min={0.05} max={1} step={0.05} onChange={(v) => setC({ sigma: v })} format={(v) => num(v, 2)} disabled={cfg.mode === 'exact'} />
          <Slider
            label={english ? (cfg.mode === 'seeds' ? 'Fixed seeds averaged $r$' : 'Repetitions averaged $r$') : (cfg.mode === 'seeds' ? 'Semillas fijas promediadas $r$' : 'Repeticiones promediadas $r$')}
            value={cfg.reps}
            min={1}
            max={25}
            step={1}
            onChange={(v) => setC({ reps: v })}
            format={(v) => String(Math.round(v))}
            disabled={cfg.mode === 'exact' || cfg.mode === 'fixed'}
          />
          <Slider label={english ? String.raw`Noise common to commits with the same seed $\rho$` : String.raw`Ruido común a todos los commits con la misma semilla $\rho$`} value={cfg.rho} min={0} max={1} step={0.05} onChange={(v) => setC({ rho: v })} format={(v) => num(v, 2)} disabled={cfg.mode === 'exact' || cfg.mode === 'random'} />
          <Slider label={english ? String.raw`Threshold $\tau$ (accuracy, %)` : String.raw`Umbral $\tau$ (precisión, %)`} value={tauManual} min={MU_BAD - 0.8} max={MU_GOOD + 0.6} step={0.05} onChange={(v) => { setTauManual(v); resetRun(); }} format={(v) => num(v, 2)} color={C_TAU} disabled={calibrated} />
          <Toggle label={english ? 'Threshold calibrated at endpoints (same seeds)' : 'Umbral calibrado en los extremos (mismas semillas)'} checked={calibrated} onChange={(v) => { setCalibrated(v); resetRun(); }} color={C_TAU} />
          <Toggle label={english ? 'Commits that do not compile (code 125)' : 'Commits que no compilan (código 125)'} checked={withBroken} onChange={(v) => { setWithBroken(v); setReveal(false); resetRun(); }} />
          <Toggle label={english ? 'Show culprit' : 'Mostrar el culpable'} checked={reveal} onChange={setReveal} color={C_TAU} />
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '0.45rem', minWidth: 0 }}>
            <Button variant="primary" onClick={evaluate} disabled={!!out || !!pending || playing || next === null}>
              {next !== null && !out ? `${english ? 'Evaluate' : 'Evaluar'} c${next}` : english ? 'Evaluate' : 'Evaluar'}
            </Button>
            <Button onClick={() => mark('good')} disabled={!pending || pending.value === null || playing}>
              {english ? 'Good' : 'Bueno'}
            </Button>
            <Button onClick={() => mark('bad')} disabled={!pending || pending.value === null || playing}>
              {english ? 'Bad' : 'Malo'}
            </Button>
            <Button onClick={() => mark('skip')} disabled={!pending || playing}>
              {english ? 'Skip' : 'Omitir'}
            </Button>
            <Button onClick={() => autoStep()} disabled={!!out || playing}>
              {english ? 'bisect run step' : 'Paso de bisect run'}
            </Button>
            <Button onClick={runAll} disabled={!!out || playing}>
              {english ? 'Run to completion' : 'Ejecutar hasta el final'}
            </Button>
            <Button onClick={resetRun} disabled={playing || (!state.log.length && !pending)}>
              {english ? 'Repeat on this history' : 'Repetir en este historial'}
            </Button>
            <Button onClick={newHistory} disabled={playing}>
              {english ? 'New history' : 'Nuevo historial'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Candidates for first bad commit' : 'Candidatos a primer commit malo'} value={out?.kind === 'found' ? '1' : `${state.hi - state.lo} (c${state.lo + 1} ${english ? 'to' : 'a'} c${state.hi})`} emphasis />
          <Readout label={english ? 'Bisect evaluations' : 'Evaluaciones de bisect'} value={`${steps} (${english ? 'bound' : 'cota'}: ⌈log₂ 63⌉ = 6)`} />
          <Readout label={english ? 'Script runs' : 'Ejecuciones del script'} value={String(steps * runs + (calibrated ? 2 * runs : 0))} />
          <Readout label={english ? String.raw`Effective threshold $\tau$` : String.raw`Umbral efectivo $\tau$`} value={num(tau, 2)} />
          {pending && <Readout label={`${english ? 'Metric of' : 'Métrica de'} c${pending.commit}`} value={lastVal === null ? (english ? 'does not compile' : 'no compila') : `${num(lastVal, 2)} ${lastVal >= tau ? '≥' : '<'} τ`} emphasis />}
          <Readout label={english ? 'Simulated success (2000 histories)' : 'Aciertos simulados (2000 historias)'} value={pct(mc.success, 1)} emphasis />
          {theory !== null && <Readout label={english ? 'Theoretical success' : 'Acierto teórico'} value={pct(theory, 1)} />}
          {withBroken && <Readout label={english ? 'End with several candidates' : 'Terminan con varios candidatos'} value={pct(mc.ambiguous, 1)} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={english ? 'Metric by commit and commit strip with search interval' : 'Medidas de la métrica por commit y tira de commits con el intervalo de búsqueda'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <defs>
            <pattern id={`hatch-${pid}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="4" height="4" fill="var(--surface-2)" />
              <line x1="0" y1="0" x2="0" y2="4" stroke="var(--ink-3)" strokeWidth="1.4" />
            </pattern>
          </defs>
          {/* intervalo de candidatos en la gráfica */}
          <rect x={px(mL + (state.lo + 1) * cw)} y={top} width={px((state.hi - state.lo) * cw)} height={Hc} fill="var(--accent-softer)" />
          {/* rejilla y eje y */}
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={mL} x2={W - mR} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={mL - 5} y={sy(v)} fontSize={narrow ? 10 : 11} textAnchor="end" dominantBaseline="middle" fill="var(--viz-text)">
                {num(v, yStep < 0.5 ? 2 : 1)}
              </text>
            </g>
          ))}
          <text x={mL} y={11} fontSize={11} fill="var(--ink-2)">
            {english ? 'validation accuracy (%)' : 'precisión de validación (%)'}
          </text>
          {/* verdad: niveles antes y después del culpable */}
          {showTruth && (
            <g opacity={0.9}>
              <line x1={mL} x2={px(mL + hist.culprit * cw)} y1={sy(MU_GOOD)} y2={sy(MU_GOOD)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
              <line x1={px(mL + hist.culprit * cw)} x2={W - mR} y1={sy(MU_BAD)} y2={sy(MU_BAD)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
              <line x1={px(mL + hist.culprit * cw)} x2={px(mL + hist.culprit * cw)} y1={sy(MU_GOOD)} y2={sy(MU_BAD)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="2 3" />
            </g>
          )}
          {/* umbral */}
          <line x1={mL} x2={W - mR} y1={sy(tau)} y2={sy(tau)} stroke={C_TAU} strokeWidth={1.75} strokeDasharray="6 4" />
          <text x={W - mR - 2} y={px(sy(tau) - 5)} fontSize={11} textAnchor="end" fill={C_TAU} fontWeight={600}>
            {`τ = ${num(tau, 2)}`}
          </text>
          {/* extremos conocidos */}
          {[
            { c: 0, v: cal.m0, col: C_GOOD },
            { c: NC - 1, v: cal.m1, col: C_BAD },
          ].map((e) => (
            <circle key={e.c} cx={sx(e.c)} cy={sy(e.v)} r={4.5} fill="var(--viz-surface)" stroke={e.col} strokeWidth={2} />
          ))}
          {/* medidas registradas */}
          {state.log.map((s, k) =>
            s.value === null ? null : (
              s.verdict === 'good' ? <circle key={k} cx={sx(s.commit)} cy={sy(s.value)} r={k === state.log.length - 1 ? 5.5 : 4.5} fill={C_GOOD} stroke="var(--viz-surface)" strokeWidth={1.25}>
                <title>{`c${s.commit}: ${num(s.value, 2)}`}</title>
              </circle> : <rect key={k} x={sx(s.commit)-4.5} y={sy(s.value)-4.5} width="9" height="9" fill={C_BAD} stroke="var(--viz-surface)" strokeWidth={1.25}>
                <title>{`c${s.commit}: ${num(s.value, 2)}`}</title>
              </rect>
            ),
          )}
          {pending && pending.value !== null && (
            <g>
              <circle cx={sx(pending.commit)} cy={sy(pending.value)} r={7.5} fill="none" stroke={C_CUR} strokeWidth={2} />
              <circle cx={sx(pending.commit)} cy={sy(pending.value)} r={3.5} fill={C_CUR} />
              <text
                x={px(sx(pending.commit) + (pending.commit > NC * 0.7 ? -11 : 11))}
                y={px(sy(pending.value) + (sy(pending.value) < top + 18 ? 14 : -9))}
                fontSize={12}
                fontWeight={600}
                textAnchor={pending.commit > NC * 0.7 ? 'end' : 'start'}
                fill={C_CUR}
              >
                {num(pending.value, 2)}
              </text>
            </g>
          )}
          {/* corchete del intervalo */}
          {(() => {
            const x0 = px(mL + (state.lo + 1) * cw);
            const x1 = px(mL + state.hi * cw + cw);
            const y = stripY - 8;
            const n = state.hi - state.lo;
            return (
              <g>
                <path d={`M${x0} ${y + 4} L${x0} ${y} L${x1} ${y} L${x1} ${y + 4}`} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} />
                <text x={px((x0 + x1) / 2)} y={y - 4} fontSize={11} textAnchor="middle" fill="var(--ink-2)">
                  {n === 1 ? (english ? 'the culprit' : 'el culpable') : `${n} ${english ? 'candidates' : 'candidatos'}`}
                </text>
              </g>
            );
          })()}
          {/* tira de commits */}
          {Array.from({ length: NC }, (_, i) => {
            const inside = i > state.lo && i <= state.hi;
            const logged = [...state.log].reverse().find((s) => s.commit === i);
            const deduced = i <= state.lo ? 'good' : i >= state.hi ? 'bad' : null;
            let fill = 'var(--surface-3)';
            let op = 1;
            if (logged?.verdict === 'skip' || (state.skipped[i] && inside)) fill = `url(#hatch-${pid})`;
            else if (logged) fill = logged.verdict === 'good' ? C_GOOD : C_BAD;
            else if (i === 0) fill = C_GOOD;
            else if (i === NC - 1) fill = C_BAD;
            else if (deduced) {
              fill = deduced === 'good' ? C_GOOD : C_BAD;
              op = 0.28;
            }
            const clickable = inside && i < state.hi && !state.skipped[i] && !pending && !out && !playing;
            const bad = logged?.verdict === 'bad' || (!logged && (i === NC - 1 || deduced === 'bad'));
            return (
              <g key={i}>
              <rect
                x={px(mL + i * cw + 0.6)}
                y={stripY}
                width={px(Math.max(1, cw - 1.2))}
                height={stripH}
                rx={1.5}
                fill={fill}
                opacity={op}
                style={{ cursor: clickable ? 'pointer' : 'default' }}
                onClick={() => clickable && setTarget(i)}
              >
                <title>{`c${i} · ${shortHash(i)}`}</title>
              </rect>
              {bad && <line x1={px(mL + i * cw + 1)} x2={px(mL + (i + 1) * cw - 1)} y1={stripY + stripH / 2} y2={stripY + stripH / 2} stroke="var(--ink)" strokeWidth="1.2" pointerEvents="none" />}
              </g>
            );
          })}
          {/* commit que se evaluará */}
          {next !== null && !out && (
            <rect x={px(mL + next * cw - 0.6)} y={stripY - 2} width={px(cw + 1.2)} height={stripH + 4} rx={2} fill="none" stroke={C_CUR} strokeWidth={2.25} />
          )}
          {/* culpable */}
          {showTruth && (
            <path d={`M${sx(hist.culprit)} ${stripY + stripH + 3} l5 7 l-10 0 z`} fill={C_TAU} />
          )}
          {xTicks.map((t) => (
            <text key={t} x={sx(t)} y={stripY + stripH + 22} fontSize={narrow ? 10 : 11} textAnchor="middle" fill="var(--viz-text)">
              {`c${t}`}
            </text>
          ))}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'good: circle; plain strip' : 'bueno: círculo; tira lisa', color: C_GOOD, kind: 'dot' },
            { label: english ? 'bad: square; strip with center line' : 'malo: cuadrado; tira con línea central', color: C_BAD, kind: 'area' },
            { label: english ? 'commit being evaluated' : 'commit que se evalúa', color: C_CUR, kind: 'dot' },
            { label: english ? 'script threshold' : 'umbral del script', color: C_TAU, kind: 'dash' },
            ...(showTruth ? [{ label: english ? `truth: ${num(MU_GOOD, 1)} → ${num(MU_BAD, 1)} at the culprit` : `verdad: ${num(MU_GOOD, 1)} → ${num(MU_BAD, 1)} en el culpable`, color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <BisectLog state={state} tau={tau} english={english} />
      <p style={{ margin: '0.3rem 0 0', font: '400 0.78rem/1.4 var(--font-sans)', color: 'var(--ink-2)' }}>
        {english ? `Model: the regression costs ${num(DELTA, 1)} points. An evaluation is the metric plus Gaussian noise of standard deviation σ; with “Fixed seed”, fraction ρ of noise is shared by all commits, the rest is specific, and repetition returns the same number. Select a commit in the interval to evaluate it instead of bisect’s proposal.` : `Modelo: la regresión cuesta ${num(DELTA, 1)} puntos. Una evaluación es la métrica más un ruido gaussiano de desviación σ; con «Semilla fija», una fracción ρ del ruido es la misma en todos los commits y el resto es propia de cada uno, y repetir da el mismo número. Puedes pulsar un commit del intervalo para evaluarlo en lugar del que propone bisect.`}
      </p>
    </Widget>
  );
}

function BisectLog({ state, tau, english }: { state: BisectState; tau: number; english: boolean }) {
  if (!state.log.length) return null;
  return (
    <div
      style={{
        marginTop: '0.45rem',
        padding: '0.45rem 0.6rem',
        borderRadius: 'var(--r-md)',
        background: 'var(--surface-sunken)',
        font: '400 0.76rem/1.5 var(--font-mono)',
        color: 'var(--ink-2)',
        overflowX: 'auto',
      }}
      aria-label={english ? 'git bisect log' : 'Registro de git bisect'}
    >
      {state.log.map((s, k) => {
        const cmd = s.verdict === 'skip' ? 'skip' : s.verdict;
        const why = s.value === null ? 'exit 125' : `${num(s.value, 2)} ${s.value >= tau ? '≥' : '<'} ${num(tau, 2)}`;
        return (
          <div key={k} style={{ whiteSpace: 'nowrap' }}>
            <span style={{ color: s.verdict === 'good' ? C_GOOD : s.verdict === 'bad' ? C_BAD : 'var(--ink-2)', fontWeight: 600 }}>{`git bisect ${cmd.padEnd(4, ' ')}`}</span>
            {` ${shortHash(s.commit)}  # c${s.commit}: ${why}`}
          </div>
        );
      })}
    </div>
  );
}
