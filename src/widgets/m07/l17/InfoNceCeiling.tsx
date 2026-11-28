import { useEffect, useRef, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, Callout, RichText, Button, ControlGroup, num, rng, useWidth, useNarrow } from '@/widgets/kit';
import { px } from './lib';

/*
  Interactivo 3 de m07-l17: el techo de InfoNCE.
  Pregunta: ¿qué devuelven InfoNCE, NWJ y MINE cuando la información verdadera sube hasta 10 nats?
  Experimento de Poole et al. (2019) a escala de navegador: X, Y ∈ R^20 gaussianas con correlación ρ por coordenada, y la
  información verdadera sube por escalones 0, 2, 4, 6, 8, 10 nats. Tres críticos cuadráticos
  f(x, y) = a xᵀy + b (‖x‖² + ‖y‖²) + c (la familia contiene el crítico óptimo log p(x, y)/(p(x)p(y))) se entrenan con
  Adam, cada uno con su propia cota, sobre lotes de K pares. Se dibuja el valor de cada cota en el lote de cada paso
  (fino) y su media móvil (grueso). Con «crítico óptimo» los parámetros se fijan en su valor exacto: InfoNCE se satura
  igual, luego el techo log K no es un fallo del entrenamiento.
*/

const D = 20;
const LEVELS = [0, 2, 4, 6, 8, 10];
const STEPS = 250;
const TOTAL = LEVELS.length * STEPS;
const YMIN = -3;
const YMAX = 13;
const LR = 0.02;

type Est = 'nce' | 'nwj' | 'mine';
const ESTS: Est[] = ['nce', 'nwj', 'mine'];
const COLOR: Record<Est, string> = { nce: 'var(--viz-1)', nwj: 'var(--viz-2)', mine: 'var(--viz-7)' };
const NAME: Record<Est, string> = { nce: 'InfoNCE', nwj: 'NWJ', mine: 'MINE (DV)' };

interface TrainState {
  step: number;
  th: Record<Est, number[]>;
  m: Record<Est, number[]>;
  v: Record<Est, number[]>;
  logma: number | null;
  vals: Record<Est, number[]>;
  g: ReturnType<typeof rng>;
}

const zeros = () => [0, 0, 0];

function fresh(seed: number): TrainState {
  return {
    step: 0,
    th: { nce: zeros(), nwj: zeros(), mine: zeros() },
    m: { nce: zeros(), nwj: zeros(), mine: zeros() },
    v: { nce: zeros(), nwj: zeros(), mine: zeros() },
    logma: null,
    vals: { nce: [], nwj: [], mine: [] },
    g: rng(seed),
  };
}

/** Un paso: lote nuevo, valor de las tres cotas y (si se entrena) un paso de Adam para cada crítico. */
function trainStep(st: TrainState, K: number, optimal: boolean) {
  const I = LEVELS[Math.min(LEVELS.length - 1, Math.floor(st.step / STEPS))];
  const rho = Math.sqrt(1 - Math.exp((-2 * I) / D));
  const s = Math.sqrt(1 - rho * rho);
  const x = new Float64Array(K * D);
  const y = new Float64Array(K * D);
  const nx = new Float64Array(K);
  const ny = new Float64Array(K);
  for (let i = 0; i < K; i++)
    for (let t = 0; t < D; t++) {
      const a = st.g.normal();
      const b = rho * a + s * st.g.normal();
      x[i * D + t] = a;
      y[i * D + t] = b;
      nx[i] += a * a;
      ny[i] += b * b;
    }
  const S = new Float64Array(K * K);
  for (let i = 0; i < K; i++)
    for (let j = 0; j < K; j++) {
      let acc = 0;
      for (let t = 0; t < D; t++) acc += x[i * D + t] * y[j * D + t];
      S[i * K + j] = acc;
    }
  const Q = (i: number, j: number) => nx[i] + ny[j];
  if (optimal) {
    const a = rho / (1 - rho * rho);
    const b = (-rho * rho) / (2 * (1 - rho * rho));
    const c = (-D / 2) * Math.log(1 - rho * rho);
    st.th = { nce: [a, b, c], nwj: [a, b, c + 1], mine: [a, b, c] };
  }
  const grads: Record<Est, number[]> = { nce: zeros(), nwj: zeros(), mine: zeros() };

  // InfoNCE: media de log softmax de la diagonal más log K
  {
    const [a, b, c] = st.th.nce;
    let val = 0;
    const row = new Float64Array(K);
    for (let i = 0; i < K; i++) {
      let M = -Infinity;
      for (let j = 0; j < K; j++) {
        row[j] = a * S[i * K + j] + b * Q(i, j) + c;
        if (row[j] > M) M = row[j];
      }
      let Z = 0;
      let zs = 0;
      let zq = 0;
      for (let j = 0; j < K; j++) {
        const e = Math.exp(row[j] - M);
        Z += e;
        zs += e * S[i * K + j];
        zq += e * Q(i, j);
      }
      val += row[i] - (M + Math.log(Z));
      grads.nce[0] += S[i * K + i] - zs / Z;
      grads.nce[1] += Q(i, i) - zq / Z;
    }
    st.vals.nce.push(val / K + Math.log(K));
    grads.nce[0] /= K;
    grads.nce[1] /= K;
  }
  // NWJ y MINE: diagonal (conjunta) frente a fuera de la diagonal (producto de marginales)
  {
    const tw = st.th.nwj;
    const tm = st.th.mine;
    let dW = 0;
    let dM = 0;
    let dS = 0;
    let dQ = 0;
    for (let i = 0; i < K; i++) {
      dW += tw[0] * S[i * K + i] + tw[1] * Q(i, i) + tw[2];
      dM += tm[0] * S[i * K + i] + tm[1] * Q(i, i) + tm[2];
      dS += S[i * K + i];
      dQ += Q(i, i);
    }
    const mOff = K * (K - 1);
    let eW = 0;
    let eWs = 0;
    let eWq = 0;
    let Mm = -Infinity;
    for (let i = 0; i < K; i++)
      for (let j = 0; j < K; j++) {
        if (i === j) continue;
        const f = tw[0] * S[i * K + j] + tw[1] * Q(i, j) + tw[2];
        const e = Math.exp(Math.min(f - 1, 50));
        eW += e;
        eWs += e * S[i * K + j];
        eWq += e * Q(i, j);
        const g = tm[0] * S[i * K + j] + tm[1] * Q(i, j) + tm[2];
        if (g > Mm) Mm = g;
      }
    let eM = 0;
    let eMs = 0;
    let eMq = 0;
    for (let i = 0; i < K; i++)
      for (let j = 0; j < K; j++) {
        if (i === j) continue;
        const e = Math.exp(tm[0] * S[i * K + j] + tm[1] * Q(i, j) + tm[2] - Mm);
        eM += e;
        eMs += e * S[i * K + j];
        eMq += e * Q(i, j);
      }
    st.vals.nwj.push(dW / K - eW / mOff);
    grads.nwj = [dS / K - eWs / mOff, dQ / K - eWq / mOff, 1 - eW / mOff];
    const lme = Mm + Math.log(eM / mOff);
    st.vals.mine.push(dM / K - lme);
    // MINE: el denominador del gradiente es una media móvil de E[e^T] (corrige el sesgo del gradiente del lote)
    st.logma = st.logma === null ? lme : Math.max(st.logma, lme) + Math.log(0.99 * Math.exp(st.logma - Math.max(st.logma, lme)) + 0.01 * Math.exp(lme - Math.max(st.logma, lme)));
    const wscale = Math.exp(Math.min(50, Mm - st.logma)) / mOff;
    grads.mine = [dS / K - wscale * eMs, dQ / K - wscale * eMq, 0];
  }
  st.step++;
  if (!optimal) {
    const t = st.step;
    for (const e of ESTS) {
      for (let q = 0; q < 3; q++) {
        const gq = grads[e][q];
        if (!Number.isFinite(gq)) continue;
        st.m[e][q] = 0.9 * st.m[e][q] + 0.1 * gq;
        st.v[e][q] = 0.999 * st.v[e][q] + 0.001 * gq * gq;
        st.th[e][q] += (LR * (st.m[e][q] / (1 - 0.9 ** t))) / (Math.sqrt(st.v[e][q] / (1 - 0.999 ** t)) + 1e-8);
      }
    }
  }
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function InfoNceCeiling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [K, setK] = useState<'16' | '64' | '256'>('64');
  const [mode, setMode] = useState<'train' | 'opt'>('train');
  const [seed, setSeed] = useState(1);
  const [show, setShow] = useState<Record<Est, boolean>>({ nce: true, nwj: true, mine: true });
  const [, setTick] = useState(0);
  const stRef = useRef<TrainState | null>(null);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();
  const Kn = Number(K);

  useEffect(() => {
    const st = fresh(seed * 7919 + Kn);
    stRef.current = st;
    setTick((t) => t + 1);
    const per = Kn >= 256 ? 8 : Kn >= 64 ? 25 : 40;
    if (reducedMotion()) {
      while (st.step < TOTAL) trainStep(st, Kn, mode === 'opt');
      setTick((t) => t + 1);
      return;
    }
    let raf = 0;
    const loop = () => {
      for (let q = 0; q < per && st.step < TOTAL; q++) trainStep(st, Kn, mode === 'opt');
      setTick((t) => t + 1);
      if (st.step < TOTAL) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [Kn, mode, seed]);

  const st = stRef.current;
  const step = st?.step ?? 0;
  const level = Math.min(LEVELS.length - 1, Math.floor(Math.max(0, step - 1) / STEPS));
  const logK = Math.log(Kn);

  // ---------- geometría ----------
  const m = { l: 36, r: 12, t: 22, b: 34 };
  const H = narrow ? 280 : 340;
  const pw = w - m.l - m.r;
  const ph = H - m.t - m.b;
  const X = (s: number) => px(m.l + (s / TOTAL) * pw);
  const Y = (v: number) => px(m.t + ph * (1 - (Math.max(YMIN, Math.min(YMAX, v)) - YMIN) / (YMAX - YMIN)));

  const raw = (vals: number[]) => {
    const stride = vals.length > 900 ? 2 : 1;
    let d = '';
    for (let i = 0; i < vals.length; i += stride) d += `${i ? 'L' : 'M'}${X(i)},${Y(Number.isFinite(vals[i]) ? vals[i] : YMIN)}`;
    return d;
  };
  const ema = (vals: number[]) => {
    let d = '';
    let e = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = Number.isFinite(vals[i]) ? Math.max(YMIN - 5, Math.min(YMAX + 5, vals[i])) : YMIN - 5;
      e = i % STEPS === 0 ? v : 0.94 * e + 0.06 * v;
      d += `${i % STEPS === 0 ? 'M' : 'L'}${X(i)},${Y(e)}`;
    }
    return d;
  };
  const truth = LEVELS.map((I, q) => `M${X(q * STEPS)},${Y(I)}L${X((q + 1) * STEPS)},${Y(I)}`).join('');

  const tailStats = (e: Est) => {
    if (!st) return null;
    const a = st.vals[e];
    const start = Math.max(level * STEPS + Math.floor(STEPS / 2), a.length - 100);
    const seg = a.slice(Math.max(level * STEPS, start), level * STEPS + STEPS);
    if (seg.length < 10) return null;
    const mean = seg.reduce((p, q) => p + q, 0) / seg.length;
    const sd = Math.sqrt(seg.reduce((p, q) => p + (q - mean) ** 2, 0) / (seg.length - 1));
    return { mean, sd };
  };

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

  const reset = () => {
    setK('64');
    setMode('train');
    setShow({ nce: true, nwj: true, mine: true });
    setSeed(1);
  };

  const done = step >= TOTAL;
  const nce = tailStats('nce');
  const note = (() => {
    if (!done) return { tone: 'info' as const, text: en ? `Training: step ${step} of ${TOTAL}. The dashed staircase is the true information.` : `Entrenando: paso ${step} de ${TOTAL}. La escalera discontinua es la información verdadera.` };
    if (mode === 'opt')
      return { tone: 'warn' as const, text: en ? `With the exact critic InfoNCE still saturates at $\\log K = ${num(logK, 2)}$: the ceiling belongs to the bound, not training. NWJ is unbiased but noisy, and batch-evaluated MINE overestimates (the log of a batch mean is downward biased).` : `Con el crítico exacto InfoNCE se satura igual en $\\log K = ${num(logK, 2)}$: el techo es de la cota, no del entrenamiento. NWJ es insesgada pero ruidosa, y MINE evaluada en el lote sobreestima (el logaritmo de una media de lote está sesgado hacia abajo).` };
    return { tone: 'good' as const, text: en ? `InfoNCE finishes at ${nce ? num(nce.mean, 2) : '…'} with 10 true nats: it can never exceed $\\log K = ${num(logK, 2)}$, though variance is minimal. NWJ and MINE rise higher but fluctuate by several nats. Try another $K$.` : `InfoNCE termina en ${nce ? num(nce.mean, 2) : '…'} con 10 nats verdaderos: nunca puede pasar de $\\log K = ${num(logK, 2)}$, aunque su varianza es mínima. NWJ y MINE suben más, pero con oscilaciones de varios nats. Prueba otro $K$.` };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change batch size $K$ and compare the blue line with $\\log K$. Switch to the optimal critic: does the ceiling disappear?" : "Cambia el tamaño de lote $K$ y compara la línea azul con $\\log K$. Pasa al crítico óptimo: ¿desaparece el techo?"}
      controls={
        <>
          <Segmented
            label={en ? "Batch size $K$" : "Tamaño de lote $K$"}
            value={K}
            options={[
              { value: '16', label: '16' },
              { value: '64', label: '64' },
              { value: '256', label: '256' },
            ]}
            onChange={setK}
          />
          <Segmented
            label={en ? "Critic" : "Crítico"}
            value={mode}
            options={[
              { value: 'train', label: en ? 'Trained' : 'Entrenado' },
              { value: 'opt', label: en ? 'Optimal' : 'Óptimo' },
            ]}
            onChange={setMode}
          />
          <ControlGroup title={en ? "Visible bounds" : "Cotas visibles"}>
            {ESTS.map((e) => (
              <Toggle key={e} label={NAME[e]} checked={show[e]} onChange={(v) => setShow((s) => ({ ...s, [e]: v }))} color={COLOR[e]} />
            ))}
          </ControlGroup>
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Retrain' : 'Volver a entrenar'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Current step: true $I$" : "Escalón actual: $I$ verdadera"} value={`${LEVELS[level]} nats`} />
          <Readout label={en ? "Ceiling $\\log K$" : "Techo $\\log K$"} value={num(logK, 2)} color="var(--viz-8)" />
          {ESTS.map((e) => {
            const s = tailStats(e);
            return <Readout key={e} label={`${NAME[e]} (${en ? 'mean ± sd' : 'media ± desv.'})`} value={s ? `${num(s.mean, 2)} ± ${num(s.sd, 2)}` : '…'} color={COLOR[e]} emphasis={e === 'nce'} />;
          })}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? "InfoNCE, NWJ and MINE estimates during training with true information in steps" : "Estimaciones de InfoNCE, NWJ y MINE durante el entrenamiento con la información verdadera en escalera"} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 2, 4, 6, 8, 10, 12].map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={Y(t)} y2={Y(t)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={Y(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {t}
              </text>
            </g>
          ))}
          {LEVELS.map((I, q) => (
            <g key={I}>
              {q > 0 && <line x1={X(q * STEPS)} x2={X(q * STEPS)} y1={m.t} y2={m.t + ph} stroke="var(--viz-grid)" strokeDasharray="3 3" />}
              <text x={X(q * STEPS + STEPS / 2)} y={m.t - 8} textAnchor="middle" style={{ ...txt, fill: q === level ? 'var(--ink)' : 'var(--ink-3)', fontWeight: q === level ? 700 : 400 }}>
                {narrow ? `${I}` : `I = ${I}`}
              </text>
            </g>
          ))}
          <text x={w - m.r} y={H - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'training step (nats on vertical axis)' : 'paso de entrenamiento (nats en el eje vertical)'}
          </text>
          <line x1={m.l} x2={w - m.r} y1={Y(logK)} y2={Y(logK)} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={m.l + 4} y={Y(logK) - 5} style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 600, ...halo }}>
            log K
          </text>
          <path d={truth} fill="none" stroke="var(--ink-2)" strokeWidth={1.75} strokeDasharray="5 4" />
          {st &&
            (['mine', 'nwj', 'nce'] as Est[]).filter((e) => show[e]).map((e) => (
              <g key={e}>
                <path d={raw(st.vals[e])} fill="none" stroke={COLOR[e]} strokeWidth={1} opacity={0.28} />
                <path d={ema(st.vals[e])} fill="none" stroke={COLOR[e]} strokeWidth={2.5} strokeLinejoin="round" />
              </g>
            ))}
          {!done && <line x1={X(step)} x2={X(step)} y1={m.t} y2={m.t + ph} stroke="var(--ink-3)" strokeWidth={1} />}
        </svg>
        <Legend
          items={[
            ...ESTS.filter((e) => show[e]).map((e) => ({ label: NAME[e], color: COLOR[e], kind: 'line' as const })),
            { label: en ? 'true $I$' : '$I$ verdadera', color: 'var(--ink-2)', kind: 'dash' },
            { label: '$\\log K$', color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
