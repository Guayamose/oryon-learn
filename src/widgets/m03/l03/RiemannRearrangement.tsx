import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LiveTex, Legend, Callout, RichText, Player, Button, useStepper, useWidth, useNarrow, ROLE } from '@/widgets/kit';
import { rearrange, naturalSum, posTerm, negTerm, px, fx, sciTex, int, type SeriesKind } from './lib';

/*
  Interactivo 1 de m03-l03: reordenar para llegar a cualquier número.
  Pregunta: ¿puede una reordenación cambiar la suma de una serie convergente?
  El lector fija un objetivo T y ve al algoritmo voraz reordenar la armónica alternada: positivos (azul) mientras
  la suma no supera T, negativos (rojo) en cuanto la supera. Las sumas parciales, en escala logarítmica de n,
  oscilan alrededor de T con amplitud acotada por el último término usado. Lectura clave: cuántos positivos se
  usan por cada negativo, que tiende a e^{2(T − ln 2)}. Con Σ(−1)^{k+1}/k² (absolutamente convergente) el voraz se
  atasca porque las reservas de positivos y negativos son finitas, y cualquier reordenación por bloques da π²/12.
*/

const N = 40000;
const FRAMES = 90;
const LOGN = Math.log10(N);
const nAt = (f: number) => Math.max(2, Math.min(N, Math.round(10 ** ((f / (FRAMES - 1)) * LOGN))));
const DENSE = 1500; // hasta aquí se dibuja cada término con el color de su signo
const POS = ROLE.u;
const NEG = ROLE.v;

type Strategy = 'greedy' | 'blocks';

/** Primeros términos de la reordenación en TeX. */
function headTex(kind: SeriesKind, sign: Int8Array, count: number): string {
  let ip = 0;
  let iq = 0;
  const parts: string[] = [];
  for (let i = 0; i < Math.min(count, sign.length); i++) {
    if (sign[i] > 0) {
      ip += 1;
      const d = kind === 'conditional' ? 2 * ip - 1 : (2 * ip - 1) ** 2;
      parts.push(`${i === 0 ? '' : '+'}${d === 1 ? '1' : `\\tfrac{1}{${d}}`}`);
    } else {
      iq += 1;
      const d = kind === 'conditional' ? 2 * iq : 4 * iq * iq;
      parts.push(`-\\tfrac{1}{${d}}`);
    }
  }
  return `${parts.join(' ')} + \\cdots`;
}

function niceStep(span: number) {
  const raw = span / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
}

const SUPS = ['', '', '²', '³', '⁴'];

export default function RiemannRearrangement({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<SeriesKind>('conditional');
  const [strategy, setStrategy] = useState<Strategy>('greedy');
  const [target, setTarget] = useState(Math.PI);
  const [p, setP] = useState(2);
  const [q, setQ] = useState(1);
  const stepper = useStepper(FRAMES, { interval: 70, startAtEnd: true });
  const narrow = useNarrow();
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);

  const data = useMemo(
    () => rearrange(kind, N, strategy === 'greedy' ? { greedy: true, target } : { greedy: false, p, q }),
    [kind, strategy, target, p, q],
  );
  const n = nAt(stepper.step);
  const Sn = data.S[n - 1];
  const natural = naturalSum(kind);
  const predicted = strategy === 'greedy' ? target : kind === 'conditional' ? Math.LN2 + 0.5 * Math.log(p / q) : natural;

  // rango vertical fijo para la configuración (no salta durante la animación)
  const [yLo, yHi] = useMemo(() => {
    let lo = Math.min(0, predicted, natural);
    let hi = Math.max(predicted, natural);
    for (let i = 0; i < N; i++) {
      const s = data.S[i];
      if (s < lo) lo = s;
      if (s > hi) hi = s;
    }
    const pad = 0.08 * (hi - lo || 1);
    return [lo - pad, hi + pad];
  }, [data, predicted, natural]);

  const H = narrow ? 250 : 320;
  const M = { left: 42, right: 12, top: 12, bottom: 34 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const sx = (k: number) => px(M.left + (Math.log10(k) / LOGN) * iw);
  const sy = (y: number) => px(M.top + ((yHi - y) / (yHi - yLo)) * ih);

  // segmentos coloreados (n ≤ DENSE) y trazo diezmado (n > DENSE)
  const dense = useMemo(() => {
    const segs: { x1: number; y1: number; x2: number; y2: number; pos: boolean }[] = [];
    for (let i = 1; i < Math.min(n, DENSE); i++) segs.push({ x1: sx(i), y1: sy(data.S[i - 1]), x2: sx(i + 1), y2: sy(data.S[i]), pos: data.sign[i] > 0 });
    return segs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, n, W, H, yLo, yHi]);
  const tail = useMemo(() => {
    if (n <= DENSE) return '';
    const pts: string[] = [`${sx(DENSE)},${sy(data.S[DENSE - 1])}`];
    const bins = Math.max(40, Math.round(iw * 0.4));
    const l0 = Math.log10(DENSE);
    const l1 = Math.log10(n);
    let i = DENSE;
    for (let b = 1; b <= bins; b++) {
      const end = Math.min(n, Math.round(10 ** (l0 + ((l1 - l0) * b) / bins)));
      if (end <= i) continue;
      let mn = Infinity;
      let mx = -Infinity;
      let imn = i;
      let imx = i;
      for (let j = i; j < end; j++) {
        const s = data.S[j];
        if (s < mn) [mn, imn] = [s, j];
        if (s > mx) [mx, imx] = [s, j];
      }
      const order = imn < imx ? [[imn, mn], [imx, mx]] : [[imx, mx], [imn, mn]];
      for (const [j, s] of order) pts.push(`${sx(j + 1)},${sy(s)}`);
      i = end;
    }
    return `M${pts.join('L')}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, n, W, H, yLo, yHi]);

  const yStep = niceStep(yHi - yLo);
  const yTicks: number[] = [];
  for (let v = Math.ceil(yLo / yStep) * yStep; v <= yHi + 1e-9; v += yStep) yTicks.push(Math.abs(v) < 1e-9 ? 0 : v);
  const decades = [0, 1, 2, 3, 4];

  const ip = data.pos[n - 1];
  const iq = data.neg[n - 1];
  const lastPos = ip > 0 ? posTerm(kind, ip) : NaN;
  const lastNeg = iq > 0 ? negTerm(kind, iq) : NaN;
  const ratio = iq > 0 ? ip / iq : Infinity;
  const ratioPred = Math.exp(2 * (target - Math.LN2));
  const err = Math.abs(Sn - predicted);

  // ¿se ha atascado el voraz? (todos los últimos términos del mismo signo)
  let stuck = false;
  if (strategy === 'greedy') {
    const s0 = data.sign[N - 1];
    stuck = true;
    for (let i = N - 2; i >= N / 2; i--)
      if (data.sign[i] !== s0) {
        stuck = false;
        break;
      }
  }
  const P = (Math.PI * Math.PI) / 8;
  const Nn = (Math.PI * Math.PI) / 24;

  const status =
    strategy === 'greedy' && kind === 'absolute' && stuck
      ? {
          tone: 'warn' as const,
          text: en ? `The greedy algorithm gets stuck: positives sum to only $\\pi^2/8 \\approx ${fx(P, 3)}$ and negatives to $\\pi^2/24 \\approx ${fx(Nn, 3)}$. Eventually it uses terms of only one sign, omitting infinitely many of the other, so this is not a rearrangement and its limit is not $T$.` : `El voraz se atasca: todos los positivos juntos solo suman $\\pi^2/8 \\approx ${fx(P, 3)}$ y todos los negativos $\\pi^2/24 \\approx ${fx(Nn, 3)}$. A partir de cierto punto ya solo usa términos de un signo, deja fuera infinitos del otro y no es una reordenación. Su límite no es $T$.`,
        }
      : strategy === 'greedy' && kind === 'conditional'
        ? { tone: 'good' as const, text: en ? 'Positive and negative sums diverge separately: there are always terms left to cross $T$ again, and error is bounded by the last term used.' : `Las sumas de positivos y de negativos divergen por separado: siempre queda reserva para cruzar $T$ otra vez, y el error queda acotado por el último término usado.` }
        : strategy === 'blocks' && kind === 'absolute'
          ? { tone: 'good' as const, text: en ? `Absolute convergence: every rearrangement sums to $\\pi^2/12 \\approx ${fx(natural, 4)}$, whatever the pattern.` : `Convergencia absoluta: cualquier reordenación suma $\\pi^2/12 \\approx ${fx(natural, 4)}$, sea cual sea el patrón.` }
          : null;

  const reset = () => {
    setKind('conditional');
    setStrategy('greedy');
    setTarget(Math.PI);
    setP(2);
    setQ(1);
    stepper.setPlaying(false);
    stepper.setStep(FRAMES - 1);
  };
  const restart = () => {
    stepper.setStep(0);
    stepper.setPlaying(true);
  };

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? 'Choose target $T$ and play. Compare positives used per negative with $e^{2(T - \\ln 2)}$; then switch to the absolutely convergent series.' : 'Elige un objetivo $T$ y reproduce. Compara los positivos usados por cada negativo con $e^{2(T - \\ln 2)}$; después cambia a la serie absolutamente convergente.'}
      controls={
        <>
          <Segmented
            label={en ? 'Series' : 'Serie'}
            value={kind}
            onChange={(v) => {
              setKind(v);
              restart();
            }}
            options={[
              { value: 'conditional', label: '$\\sum \\frac{(-1)^{k+1}}{k}$' },
              { value: 'absolute', label: '$\\sum \\frac{(-1)^{k+1}}{k^2}$' },
            ]}
          />
          <Segmented
            label={en ? 'Rearrangement' : 'Reordenación'}
            value={strategy}
            onChange={(v) => {
              setStrategy(v);
              restart();
            }}
            options={[
              { value: 'greedy', label: en ? 'Greedy toward $T$' : 'Voraz hacia $T$' },
              { value: 'blocks', label: en ? 'Blocks $p{:}q$' : 'Bloques $p{:}q$' },
            ]}
          />
          {strategy === 'greedy' ? (
            <>
              <Slider label={en ? 'Target $T$' : 'Objetivo $T$'} value={target} min={-3} max={3.5} step={0.01} onChange={(v) => setTarget(v)} format={(v) => fx(v, 2)} color="var(--ink-2)" />
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <Button onClick={() => { setTarget(Math.PI); restart(); }}>π</Button>
                <Button onClick={() => { setTarget(-2); restart(); }}>−2</Button>
                <Button onClick={() => { setTarget(Math.LN2); restart(); }}>ln 2</Button>
                <Button onClick={() => { setTarget(0); restart(); }}>0</Button>
              </div>
            </>
          ) : (
            <>
              <Slider label={en ? 'Positives per block $p$' : 'Positivos por bloque $p$'} value={p} min={1} max={5} step={1} onChange={(v) => setP(Math.round(v))} format={(v) => String(Math.round(v))} color={POS} />
              <Slider label={en ? 'Negatives per block $q$' : 'Negativos por bloque $q$'} value={q} min={1} max={5} step={1} onChange={(v) => setQ(Math.round(v))} format={(v) => String(Math.round(v))} color={NEG} />
            </>
          )}
          <Player locale={locale} stepper={stepper} label={() => `n = ${int(n)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Partial sum $S_n$' : 'Suma parcial $S_n$'} value={fx(Sn, 5)} emphasis />
          {strategy === 'greedy' ? <Readout label="$|S_n - T|$" value={sciTex(err)} tex /> : <Readout label={en ? 'Predicted limit' : 'Límite previsto'} value={fx(predicted, 5)} />}
          {strategy === 'blocks' && <Readout label={en ? '$|S_n - \\text{limit}|$' : '$|S_n - \\text{límite}|$'} value={sciTex(err)} tex />}
          <Readout label={en ? 'Positives / negatives used' : 'Positivos / negativos usados'} value={`${int(ip)} / ${int(iq)}`} />
          {strategy === 'greedy' && kind === 'conditional' && (
            <Readout label={en ? 'Positives per negative (predicted $e^{2(T-\\ln 2)}$)' : 'Positivos por negativo (previsto $e^{2(T-\\ln 2)}$)'} value={`${sciTex(ratio, 3)}\\ \\ (${sciTex(ratioPred, 3)})`} tex />
          )}
          <Readout label={en ? 'Last positive / negative' : 'Último positivo / negativo'} value={`${Number.isNaN(lastPos) ? (en ? '\\text{none}' : '\\text{ninguno}') : sciTex(lastPos)} \\,/\\, ${Number.isNaN(lastNeg) ? (en ? '\\text{none}' : '\\text{ninguno}') : sciTex(lastNeg)}`} tex />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <LiveTex tex={headTex(kind, data.sign, narrow ? 7 : 10)} />
      <div ref={wrapRef} style={{ width: '100%', minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? 'Partial sums of the rearranged series versus term count, logarithmic scale' : 'Sumas parciales de la serie reordenada frente al número de términos, en escala logarítmica'}>
          <g aria-hidden="true">
            {yTicks.map((v) => (
              <g key={`y${v.toFixed(4)}`}>
                <line x1={M.left} x2={W - M.right} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={M.left - 7} y={px(sy(v) + 4)} textAnchor="end" style={{ fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
                  {fx(v, yStep < 0.1 ? 2 : yStep < 1 ? 1 : 0)}
                </text>
              </g>
            ))}
            {decades.map((d) => (
              <g key={`x${d}`}>
                <line x1={sx(10 ** d)} x2={sx(10 ** d)} y1={M.top} y2={H - M.bottom} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={sx(10 ** d)} y={H - M.bottom + 15} textAnchor="middle" style={{ fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontSize: 11 }}>
                  {d === 0 ? '1' : d === 1 ? '10' : `10${SUPS[d]}`}
                </text>
              </g>
            ))}
            <line x1={M.left} x2={W - M.right} y1={H - M.bottom} y2={H - M.bottom} stroke="var(--viz-axis)" strokeWidth={1.25} />
            <text x={M.left + iw / 2} y={H - 4} textAnchor="middle" style={{ fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 560 }}>
              {en ? 'terms used n (logarithmic scale)' : 'términos usados n (escala logarítmica)'}
            </text>
          </g>
          {/* suma en el orden natural */}
          <line x1={M.left} x2={W - M.right} y1={sy(natural)} y2={sy(natural)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="2 4" />
          {/* objetivo o límite previsto */}
          {Math.abs(predicted - natural) > 1e-9 && <line x1={M.left} x2={W - M.right} y1={sy(predicted)} y2={sy(predicted)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />}
          {dense.map((s, i) => (
            <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.pos ? POS : NEG} strokeWidth={1.75} strokeLinecap="round" />
          ))}
          {tail && <path d={tail} fill="none" stroke="var(--ink-2)" strokeWidth={1.25} strokeLinejoin="round" />}
          <circle cx={sx(n)} cy={sy(Sn)} r={4.5} fill={data.sign[n - 1] > 0 ? POS : NEG} stroke="var(--viz-surface)" strokeWidth={2} />
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'positive step' : 'paso positivo', color: POS, kind: 'line' },
            { label: en ? 'negative step' : 'paso negativo', color: NEG, kind: 'line' },
            ...(Math.abs(predicted - natural) > 1e-9 ? [{ label: strategy === 'greedy' ? (en ? 'target $T$' : 'objetivo $T$') : (en ? 'predicted limit' : 'límite previsto'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
            { label: kind === 'conditional' ? (en ? 'natural order: $\\ln 2$' : 'orden natural: $\\ln 2$') : (en ? 'natural order: $\\pi^2/12$' : 'orden natural: $\\pi^2/12$'), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
