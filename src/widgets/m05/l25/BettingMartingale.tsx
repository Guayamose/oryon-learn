import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, RichText, Button, Callout, Player, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, rng, panelTitle, twoCols, scaleOf, linearTicks, linePath, f2, pctf, wealthTex, COL } from './lib';

/*
  Interactivo 2 de m05-l25: apostar contra la nula.
  Pregunta: ¿cómo convierte una apuesta repetida un flujo de datos en un test válido en cualquier momento?
  Datos: X_t ∈ {0, 1} con P(X_t = 1) = p; nula H₀: p = 1/2. En cada paso el apostador arriesga una fracción λ_t de su capital
  a favor de «sale 1» (λ_t < 0: a favor de «sale 0»), con pago justo bajo H₀:
      W_t = W_{t−1} (1 + λ_t (2 X_t − 1)),  W_0 = 1.
  Si λ_t solo depende del pasado, W es una martingala de test bajo H₀ y, por la desigualdad de Ville, P(∃t: W_t ≥ 20) ≤ 1/20.
  Con fracción fija λ, el crecimiento por paso es g(λ) = p log(1 + λ) + (1 − p) log(1 − λ), máximo en λ* = 2p − 1 (Kelly) con
  g(λ*) = KL(Ber(p) ‖ Ber(1/2)). La estrategia adaptativa usa λ_t = 2 p̂_{t−1} − 1 recortado a ±0.6, con p̂ = (k + 1/2)/(t − 1 + 1).
  Se simulan 200 apostadores con los mismos uniformes (al mover p, los datos cambian de forma continua).
*/

const T = 500;
const P = 200;
const DRAW = 60;
const STEPS = 101;
const THR = 20;
const DEFAULTS = { p: 0.5, lam: 0.2, strat: 'fixed' as 'fixed' | 'kelly' };

const g = (p: number, l: number) => p * Math.log(1 + l) + (1 - p) * Math.log(1 - l);
const kl = (p: number) => (p > 0 ? p * Math.log(2 * p) : 0) + (p < 1 ? (1 - p) * Math.log(2 * (1 - p)) : 0);

export default function BettingMartingale({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [p, setP] = useState(DEFAULTS.p);
  const [lam, setLam] = useState(DEFAULTS.lam);
  const [strat, setStrat] = useState(DEFAULTS.strat);
  const [seed, setSeed] = useState(0);
  const stepper = useStepper(STEPS, { interval: 70, startAtEnd: true });
  const [refA, wA] = useWidth<HTMLDivElement>(540, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);
  const tNow = Math.max(1, Math.round((stepper.step / (STEPS - 1)) * T));

  const U = useMemo(() => {
    const r = rng(2525 + 71 * seed);
    const u = new Float64Array(P * T);
    for (let i = 0; i < u.length; i++) u[i] = r.uniform();
    return u;
  }, [seed]);

  /* log10 de la riqueza de cada apostador y primer instante en que llega a 20 */
  const sim = useMemo(() => {
    const lw = new Float32Array(P * (T + 1));
    const hit = new Int32Array(P).fill(-1);
    for (let a = 0; a < P; a++) {
      let w = 0;
      let k = 0;
      lw[a * (T + 1)] = 0;
      for (let t = 1; t <= T; t++) {
        const x = U[a * T + t - 1] < p ? 1 : 0;
        let l = lam;
        if (strat === 'kelly') {
          const ph = (k + 0.5) / t;
          l = Math.max(-0.6, Math.min(0.6, 2 * ph - 1));
        }
        w += Math.log10(1 + l * (2 * x - 1));
        k += x;
        lw[a * (T + 1) + t] = w;
        if (hit[a] < 0 && w >= Math.log10(THR)) hit[a] = t;
      }
    }
    return { lw, hit };
  }, [U, p, lam, strat]);

  const lwAt = (a: number, t: number) => sim.lw[a * (T + 1) + t];
  const hitsNow = Array.from(sim.hit).filter((h) => h > 0 && h <= tNow).length;
  const wNow = 10 ** lwAt(0, tNow);
  let maxW = 0;
  for (let t = 0; t <= tNow; t++) maxW = Math.max(maxW, lwAt(0, t));
  const sorted = Array.from({ length: P }, (_, a) => lwAt(a, tNow)).sort((x, y) => x - y);
  const median = 10 ** sorted[Math.floor(P / 2)];
  const null0 = Math.abs(p - 0.5) < 0.005;
  const gNow = strat === 'fixed' ? g(p, lam) : NaN;

  /* panel A */
  const Y0 = -3;
  const Y1 = 3.2;
  const mA = { l: 44, r: 12, t: 12, b: 34 };
  const hA = narrow ? 270 : 330;
  const sxA = scaleOf(0, T, mA.l, wA - mA.r);
  const syA = scaleOf(Y0, Y1, hA - mA.b, mA.t);
  const xsAll = useMemo(() => Array.from({ length: T + 1 }, (_, t) => t), []);
  const paths = useMemo(() => {
    const out: string[] = [];
    for (let a = 0; a < DRAW; a++) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let t = 0; t <= tNow; t += t < 50 ? 1 : 2) {
        xs.push(t);
        ys.push(Math.max(Y0 - 0.5, sim.lw[a * (T + 1) + t]));
      }
      xs.push(tNow);
      ys.push(Math.max(Y0 - 0.5, sim.lw[a * (T + 1) + tNow]));
      out.push(linePath(xs, ys, sxA, syA));
    }
    return out;
  }, [sim, tNow, sxA, syA]);
  const hiPath = linePath(xsAll.slice(0, tNow + 1), Array.from(sim.lw.slice(0, tNow + 1)).map((v) => Math.max(Y0 - 0.5, v)), sxA, syA);
  const hitColor = null0 ? COL.bad : COL.good;
  const yTicksA = ['0.001', '0.01', '0.1', '1', '10', '100', '1000'].map((label, i) => ({ v: i - 3, label }));

  /* panel B: tasa de crecimiento g(λ) */
  const mB = { l: 46, r: 12, t: 12, b: 34 };
  const hB = narrow ? 210 : 330;
  const gMax = Math.max(0.04, kl(p) * 1.25 + 0.01);
  const sxB = scaleOf(-0.95, 0.95, mB.l, wB - mB.r);
  const syB = scaleOf(-0.16, gMax, hB - mB.b, mB.t);
  const gCurve = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= 190; i++) {
      const l = -0.95 + i * 0.01;
      xs.push(l);
      ys.push(g(p, l));
    }
    return linePath(xs, ys, sxB, syB);
  }, [p, sxB, syB]);
  const lamShown = (() => {
    if (strat === 'fixed') return lam;
    let k = 0;
    for (let t = 1; t < tNow; t++) k += U[t - 1] < p ? 1 : 0;
    return Math.max(-0.6, Math.min(0.6, (2 * (k + 0.5)) / tNow - 1));
  })();

  const verdict = (() => {
    if (en) {
      if (null0) return { tone: 'good' as const, text: `**The null is true.** ${hitsNow} of ${P} gamblers (${pctf(hitsNow / P, 1)}) have reached 20; Ville bounds that probability by 5 %, even when looking after every bet. Median wealth ($${wealthTex(median)}$) collapses, but its expectation is always 1: a few lucky paths offset those ruined.` };
      if (strat === 'fixed' && gNow <= 0) return { tone: 'warn' as const, text: `**Poorly sized bet.** With $p = ${f2(p, 2)}$ and $\\lambda = ${f2(lam, 2)}$, growth rate is $g = ${f2(gNow, 4)} \\le 0$: wealth does not grow even when the null is false. Kelly would bet $\\lambda^* = 2p - 1 = ${f2(2 * p - 1, 2)}$.` };
      return { tone: 'good' as const, text: `**An effect exists and the bet exploits it.** ${pctf(hitsNow / P, 0)} of gamblers have rejected. Maximum growth: $\\mathrm{KL} = ${f2(kl(p), 4)}$ per observation, about ${Math.ceil(Math.log(THR) / kl(p))} observations to multiply wealth by 20.` };
    }
    if (null0)
      return { tone: 'good' as const, text: `**La nula es cierta.** ${hitsNow} de ${P} apostadores (${pctf(hitsNow / P, 1)}) han llegado alguna vez a 20; Ville garantiza que la probabilidad de llegar es a lo sumo del 5 %, aunque se mire tras cada apuesta. La mediana de la riqueza ($${wealthTex(median)}$) se hunde, pero su esperanza es 1 en todo momento: la apuesta es justa, y unos pocos caminos afortunados compensan a todos los que se arruinan.` };
    if (strat === 'fixed' && gNow <= 0)
      return { tone: 'warn' as const, text: `**Apuesta mal dimensionada.** Con $p = ${f2(p, 2)}$ y $\\lambda = ${f2(lam, 2)}$ la tasa de crecimiento es $g = ${f2(gNow, 4)} \\le 0$: aunque la nula sea falsa, la riqueza no crece. Kelly apostaría $\\lambda^* = 2p - 1 = ${f2(2 * p - 1, 2)}$.` };
    return { tone: 'good' as const, text: `**Hay efecto y la apuesta lo explota.** ${pctf(hitsNow / P, 0)} de los apostadores ya han rechazado. Crecimiento máximo posible: $\\mathrm{KL} = ${f2(kl(p), 4)}$ por observación, unas ${Math.ceil(Math.log(THR) / kl(p))} observaciones para multiplicar por 20.` };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setP(DEFAULTS.p);
        setLam(DEFAULTS.lam);
        setStrat(DEFAULTS.strat);
        setSeed(0);
        stepper.setStep(STEPS - 1);
      }}
      hint={en ? 'With $p = 0.5$, count gamblers touching 20: Ville guarantees at most 5 %. Then raise $p$ to 0.6 and try small bets, Kelly and excessively large bets.' : 'Con $p = 0.5$ cuenta cuántos apostadores tocan la línea de 20: Ville dice que como mucho un 5 %. Después sube $p$ a 0.6 y prueba apuestas pequeñas, la de Kelly y apuestas demasiado grandes.'}
      controls={
        <>
          <Slider label={en ? 'True probability of 1, $p$ (null: 0.5)' : 'Probabilidad real de un 1, $p$ (nula: 0.5)'} value={p} min={0.3} max={0.8} step={0.01} onChange={setP} format={(v) => v.toFixed(2)} />
          <Segmented label={en ? 'Strategy' : 'Estrategia'} value={strat} options={[{ value: 'fixed', label: en ? 'fixed fraction $\\lambda$' : 'fracción fija $\\lambda$' }, { value: 'kelly', label: en ? 'adaptive Kelly' : 'Kelly adaptativo' }]} onChange={setStrat} />
          {strat === 'fixed' && <Slider label={en ? 'Bet fraction $\\lambda$ (negative: favor 0)' : 'Fracción apostada $\\lambda$ (negativa: a favor del 0)'} value={lam} min={-0.9} max={0.9} step={0.01} onChange={setLam} format={(v) => f2(v, 2)} color={COL.bet} />}
          <Player stepper={stepper} label={() => `t = ${tNow}`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another 200 gamblers' : 'Otros 200 apostadores'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Highlighted gambler's wealth at t = ${tNow}` : `Riqueza del apostador resaltado en t = ${tNow}`} value={wealthTex(wNow)} tex emphasis />
          <Readout label={en ? 'Maximum reached' : 'Máximo que ha alcanzado'} value={wealthTex(10 ** maxW)} tex />
          <Readout label={en ? 'Gamblers who reached 1/α = 20' : 'Apostadores que han llegado a 1/α = 20'} value={`${hitsNow} ${en ? 'of' : 'de'} ${P} (${pctf(hitsNow / P, 1)})`} emphasis={null0} />
          <Readout label={en ? 'Median wealth of 200' : 'Mediana de la riqueza de los 200'} value={wealthTex(median)} tex />
          <Readout label={en ? (strat === 'fixed' ? 'Growth per bet $g(\\lambda)$ | maximum (Kelly)' : 'Current fraction $\\lambda_t$ | Kelly $2p - 1$') : (strat === 'fixed' ? 'Crecimiento por apuesta $g(\\lambda)$ | máximo (Kelly)' : 'Fracción actual $\\lambda_t$ | Kelly $2p - 1$')} value={strat === 'fixed' ? `${f2(gNow, 4)} | ${f2(kl(p), 4)}` : `${f2(lamShown, 2)} | ${f2(2 * p - 1, 2)}`} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.6)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Wealth $W_t$ of 60 gamblers (log scale)' : 'Riqueza $W_t$ de 60 apostadores (escala logarítmica)'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={hA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={linearTicks(0, T, narrow ? 4 : 5)}
              yTicks={yTicksA}
              xLabel={en ? 'observations t' : 'observaciones t'}
              ariaLabel={en ? 'Gamblers’ wealth on a log scale and rejection threshold 1/α = 20' : 'Riqueza de los apostadores en escala logarítmica y el umbral de rechazo 1/α = 20'}
              overlay={
                <SvgText x={mA.l + 6} y={syA(Math.log10(THR)) - 6} color={COL.bad} size={10.5}>
                  {en ? '1/α = 20: reject' : '1/α = 20: rechazo'}
                </SvgText>
              }
            >
              <rect x={mA.l} y={syA(Y1)} width={wA - mA.l - mA.r} height={syA(Math.log10(THR)) - syA(Y1)} fill={COL.bad} opacity={0.07} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(Math.log10(THR))} y2={syA(Math.log10(THR))} stroke={COL.bad} strokeWidth={1.4} strokeDasharray="5 3" />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--ink-2)" strokeWidth={1} />
              {paths.map((d, a) => (
                <path key={a} d={d} fill="none" stroke={sim.hit[a] > 0 && sim.hit[a] <= tNow ? hitColor : 'var(--ink-3)'} strokeWidth={sim.hit[a] > 0 && sim.hit[a] <= tNow ? 1.2 : 0.8} opacity={sim.hit[a] > 0 && sim.hit[a] <= tNow ? 0.75 : 0.35} />
              ))}
              {Array.from({ length: DRAW }, (_, a) => a).map((a) =>
                sim.hit[a] > 0 && sim.hit[a] <= tNow ? <circle key={`h${a}`} cx={sxA(sim.hit[a])} cy={syA(Math.log10(THR))} r={3} fill={hitColor} /> : null,
              )}
              <path d={hiPath} fill="none" stroke={COL.path} strokeWidth={2.4} />
              <circle cx={sxA(tNow)} cy={syA(Math.max(Y0, Math.min(Y1, lwAt(0, tNow))))} r={5} fill={COL.path} stroke="var(--viz-surface)" strokeWidth={1.5} />
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Expected growth per bet $g(\\lambda)$' : 'Crecimiento esperado por apuesta $g(\\lambda)$'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame
              width={wB}
              height={hB}
              m={mB}
              sx={sxB}
              sy={syB}
              xTicks={linearTicks(-0.8, 0.8, 4)}
              yTicks={linearTicks(-0.15, gMax, 4)}
              xLabel={en ? 'bet fraction λ' : 'fracción apostada λ'}
              ariaLabel={en ? 'Expected wealth growth rate by bet fraction' : 'Tasa de crecimiento esperada de la riqueza en función de la fracción apostada'}
            >
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0)} y2={syB(0)} stroke="var(--ink-2)" strokeWidth={1} />
              <path d={gCurve} fill="none" stroke={COL.bet} strokeWidth={2.2} />
              <line x1={sxB(2 * p - 1)} x2={sxB(2 * p - 1)} y1={syB(kl(p))} y2={syB(-0.16)} stroke={COL.good} strokeWidth={1.2} strokeDasharray="3 3" />
              <circle cx={sxB(2 * p - 1)} cy={syB(kl(p))} r={4.5} fill={COL.good} />
              <circle cx={sxB(lamShown)} cy={syB(Math.max(-0.16, g(p, lamShown)))} r={5.5} fill="var(--viz-surface)" stroke={COL.path} strokeWidth={2.2} />
              <SvgText x={sxB(2 * p - 1)} y={syB(kl(p)) - 8} anchor={2 * p - 1 > 0.5 ? 'end' : 'middle'} color={COL.good} size={10.5}>
                Kelly
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'highlighted gambler' : 'apostador resaltado', color: COL.path, kind: 'line' },
            { label: en ? (null0 ? 'reaches 20: false rejection' : 'reaches 20: correct rejection') : (null0 ? 'llega a 20: falso rechazo' : 'llega a 20: rechazo correcto'), color: hitColor, kind: 'line' },
            { label: en ? 'has not reached 20' : 'no ha llegado a 20', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? '$g(\\lambda)$ with true $p$' : '$g(\\lambda)$ con el $p$ real', color: COL.bet, kind: 'line' },
            { label: en ? 'Kelly bet $\\lambda^* = 2p - 1$' : 'apuesta de Kelly $\\lambda^* = 2p - 1$', color: COL.good, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
