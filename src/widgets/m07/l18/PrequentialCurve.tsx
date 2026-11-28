import { useEffect, useId, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, Button, Player, useStepper, num, useWidth, useNarrow } from '@/widgets/kit';
import { BLOCK_RIDGE, UNIFORM_BITS, blockEnds, makeData, meanSd, niceTicks, permutation, polyEval, polyFit, prequentialBits, px, type PreqMode } from './lib';

/*
  Interactivo 3 de m07-l18: longitud precuencial.
  Pregunta: si cada dato se codifica con el modelo entrenado en los anteriores, ¿qué modelo describe los datos con menos
  bits, y cómo depende la respuesta de cuántos datos hay?
  Dos regresiones polinómicas sobre los mismos datos: «pequeño» (grado 1) y «grande» (grado 9). Los datos se codifican
  por bloques que se duplican (4, 8, 16, ...): el primero con un código uniforme y cada uno de los siguientes con el
  ajuste sobre todos los anteriores. Panel superior: bits por punto de cada bloque; el área bajo cada curva es la
  longitud de descripción. Panel inferior: la ventaja acumulada del pequeño, L_grande(t) − L_pequeño(t).
  El modo bayesiano sustituye el ajuste por la mezcla bayesiana actualizada punto a punto: su longitud es la
  verosimilitud marginal y deja de depender del orden.
*/

const NMAX = 1024;
const DATA_SEED = 13;
const D_SMALL = 1;
const D_BIG = 9;
const C_SMALL = 'var(--viz-2)';
const C_BIG = 'var(--viz-7)';
const CAP = 16;
const ORDERS = 20;

function blockMeans(bits: Float64Array, ends: number[]) {
  const out: number[] = [];
  let s = 0;
  for (const e of ends) {
    let t = 0;
    for (let i = s; i < e; i++) t += bits[i];
    out.push(t / Math.max(1, e - s));
    s = e;
  }
  return out;
}

export default function PrequentialCurve({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lN, setLN] = useState(8); // log2 N
  const [sigma, setSigma] = useState(0.3);
  const [mode, setMode] = useState<PreqMode>('blocks');
  const [orderSeed, setOrderSeed] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();
  const clipId = `preq${useId().replace(/:/g, '')}`;

  const N = Math.round(2 ** lN);
  const ends = useMemo(() => blockEnds(N), [N]);
  const stepper = useStepper(ends.length, { interval: 700, startAtEnd: true });
  const j = Math.min(stepper.step, ends.length - 1);
  const upto = ends[j];
  const from = j === 0 ? 0 : ends[j - 1];

  const data = useMemo(() => makeData(NMAX, sigma, DATA_SEED), [sigma]);
  const order = useMemo(() => (orderSeed === 0 ? Array.from({ length: N }, (_, i) => i) : permutation(N, 1000 + orderSeed)), [N, orderSeed]);
  const bitsA = useMemo(() => prequentialBits(data.x, data.y, order, D_SMALL, mode, ends), [data, order, mode, ends]);
  const bitsB = useMemo(() => prequentialBits(data.x, data.y, order, D_BIG, mode, ends), [data, order, mode, ends]);
  const meansA = blockMeans(bitsA, ends);
  const meansB = blockMeans(bitsB, ends);
  const cum = useMemo(() => {
    const a = new Float64Array(N + 1);
    const b = new Float64Array(N + 1);
    for (let t = 0; t < N; t++) {
      a[t + 1] = a[t] + bitsA[t];
      b[t + 1] = b[t] + bitsB[t];
    }
    return { a, b };
  }, [bitsA, bitsB, N]);
  // a partir de qué n el grande va por delante para siempre
  let cross: number | null = null;
  for (let t = N; t >= 1; t--) {
    if (cum.b[t] >= cum.a[t]) {
      cross = t === N ? null : t + 1;
      break;
    }
    if (t === 1) cross = 1;
  }

  // dispersión entre órdenes (solo en el cliente)
  const spread = useMemo(() => {
    if (!mounted) return null;
    const ta: number[] = [];
    const tb: number[] = [];
    for (let o = 1; o <= ORDERS; o++) {
      const perm = permutation(N, 5000 + o);
      ta.push(prequentialBits(data.x, data.y, perm, D_SMALL, mode, ends).reduce((s, v) => s + v, 0));
      tb.push(prequentialBits(data.x, data.y, perm, D_BIG, mode, ends).reduce((s, v) => s + v, 0));
    }
    return { a: meanSd(ta), b: meanSd(tb) };
  }, [mounted, data, mode, ends, N]);

  // ajustes que codifican el bloque actual (entrenados con los datos anteriores)
  const prevX = order.slice(0, from).map((i) => data.x[i]);
  const prevY = order.slice(0, from).map((i) => data.y[i]);
  const lam = mode === 'bayes' ? 0.25 : BLOCK_RIDGE;
  const fitA = from > 0 ? polyFit(prevX, prevY, D_SMALL, 0, lam) : null;
  const fitB = from > 0 ? polyFit(prevX, prevY, D_BIG, 0, lam) : null;

  // ---------- geometría ----------
  const m = { l: 40, r: 12 };
  const plotW = w - m.l - m.r;
  const side = !narrow && w >= 520;
  const scW = side ? Math.round(plotW * 0.34) : plotW;
  const hS = side ? 180 : 130;
  const topS = 6;
  const topA = side ? topS : topS + hS + 34;
  const xA0 = side ? m.l + scW + 46 : m.l;
  const wA = side ? w - m.r - xA0 : plotW;
  const hA = narrow ? 150 : side ? 180 : 170;
  const gap = 70;
  const topB = topA + hA + gap;
  const hB = narrow ? 120 : side ? 210 : 170;
  const H = topB + hB + 34;

  // diagrama de dispersión
  const XS = (x: number) => px(m.l + ((x + 1) / 2) * scW);
  const YS = (v: number) => px(topS + hS * (1 - (Math.max(-2.4, Math.min(2.4, v)) + 2.4) / 4.8));
  const fitPath = (c: number[]) => {
    let s = '';
    for (let i = 0; i <= 80; i++) {
      const x = -1 + i / 40;
      s += `${i ? 'L' : 'M'}${XS(x)},${YS(polyEval(c, x))}`;
    }
    return s;
  };

  // bits por punto
  const XA = (t: number) => px(xA0 + (t / N) * wA);
  const yTop = CAP;
  const yBot = 4;
  const YA = (v: number) => px(topA + hA * (1 - (Math.max(yBot, Math.min(yTop, v)) - yBot) / (yTop - yBot)));
  const stepPath = (means: number[]) => {
    let s = '';
    let prev = 0;
    for (let b = 0; b <= j; b++) {
      s += `${b ? 'L' : 'M'}${XA(prev)},${YA(means[b])}L${XA(ends[b])},${YA(means[b])}`;
      prev = ends[b];
    }
    return s;
  };
  const areaPath = (means: number[]) => `${stepPath(means)}L${XA(upto)},${YA(yBot)}L${XA(0)},${YA(yBot)}Z`;

  // ventaja acumulada
  const diff: [number, number][] = [];
  const stride = Math.max(1, Math.floor(N / 256));
  for (let t = 0; t <= upto; t += stride) diff.push([t, cum.b[t] - cum.a[t]]);
  if (diff[diff.length - 1][0] !== upto) diff.push([upto, cum.b[upto] - cum.a[upto]]);
  let dLo = 0;
  let dHi = 0;
  for (let t = 0; t <= N; t++) {
    const v = cum.b[t] - cum.a[t];
    dLo = Math.min(dLo, v);
    dHi = Math.max(dHi, v);
  }
  const padD = 0.08 * Math.max(10, dHi - dLo);
  const dDom: [number, number] = [dLo - padD, dHi + padD];
  const YB = (v: number) => px(topB + hB * (1 - (v - dDom[0]) / (dDom[1] - dDom[0])));

  const LA = cum.a[upto];
  const LB = cum.b[upto];
  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const title = { font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

  const xTicks = niceTicks(0, N, narrow ? 4 : 5);

  const note = (() => {
    if (mode === 'bayes')
      return { tone: 'good' as const, text: en ? `Pointwise Bayesian mixture: length is $-\\log_2$ marginal likelihood, the same in every order (standard deviation across orders ${spread ? num(spread.b.sd, 2) : '…'} bits). The prior keeps the large model's startup cost down.` : `Mezcla bayesiana punto a punto: la longitud es $-\\log_2$ de la verosimilitud marginal, la misma en cualquier orden (desviación entre órdenes ${spread ? num(spread.b.sd, 2) : '…'} bits). El prior evita que el grande pague caro su arranque.` };
    if (LB > LA)
      return { tone: 'info' as const, text: en ? `With ${upto} data points the small model describes better: ${num(LB - LA, 0)} fewer bits. The large model still pays for blocks overfit on little data.` : `Con ${upto} datos el pequeño describe mejor: ${num(LB - LA, 0)} bits menos. El grande aún está pagando los bloques en que sobreajustó con pocos datos.` };
    return { tone: 'info' as const, text: en ? `With ${upto} data points the large model has recovered its startup cost and wins by ${num(LA - LB, 0)} bits: each new block costs less because it captures curvature the small model cannot see.` : `Con ${upto} datos el grande ya ha recuperado su arranque y gana por ${num(LA - LB, 0)} bits: cada bloque nuevo le cuesta menos porque captura la curvatura que el pequeño no puede ver.` };
  })();

  return (
    <Widget
      onReset={() => {
        setLN(8);
        setSigma(0.3);
        setMode('blocks');
        setOrderSeed(0);
        stepper.setPlaying(false);
        stepper.setStep(blockEnds(256).length - 1);
      }}
      hint={en ? "Play through the blocks. Change the data count: with few points the small model wins. Increase noise and see the crossover delayed. Shuffle the order." : "Reproduce los bloques. Cambia el número de datos: con pocos gana el pequeño. Sube el ruido y mira cómo se retrasa el cruce. Baraja el orden."}
      controls={
        <>
          <Player stepper={stepper} label={(s) => `${en ? 'block' : 'bloque'} ${Math.min(s, ends.length - 1) + 1} ${en ? 'of' : 'de'} ${ends.length}`} />
          <Slider label={en ? "Data $N$" : "Datos $N$"} value={lN} min={4} max={10} step={0.05} onChange={(v) => setLN(v)} format={() => String(N)} />
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0.1} max={0.6} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          <Segmented
            label="Predictor"
            value={mode}
            options={[
              { value: 'blocks', label: en ? 'Retrain by blocks' : 'Reentrenar por bloques' },
              { value: 'bayes', label: en ? 'Bayesian mixture' : 'Mezcla bayesiana' },
            ]}
            onChange={setMode}
          />
          <Button onClick={() => setOrderSeed((s) => s + 1)}>{en ? 'Shuffle order' : 'Barajar el orden'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Small (degree ${D_SMALL}), bits` : `Pequeño (grado ${D_SMALL}), bits`} value={num(LA, 0)} color={C_SMALL} />
          <Readout label={en ? `Large (degree ${D_BIG}), bits` : `Grande (grado ${D_BIG}), bits`} value={num(LB, 0)} color={C_BIG} />
          <Readout label={en ? "Uniform code, bits" : "Código uniforme, bits"} value={num(upto * UNIFORM_BITS, 0)} />
          <Readout label={en ? "Large model wins from $n \\approx$" : "El grande gana desde $n \\approx$"} value={cross === null ? `${en ? 'not with' : 'no, con'} ${N}` : String(cross)} emphasis />
          <Readout label={en ? `Small across ${ORDERS} orders` : `Pequeño en ${ORDERS} órdenes`} value={spread ? `${num(spread.a.mean, 0)} ± ${num(spread.a.sd, mode === 'bayes' ? 2 : 0)}` : '…'} color={C_SMALL} />
          <Readout label={en ? `Large across ${ORDERS} orders` : `Grande en ${ORDERS} órdenes`} value={spread ? `${num(spread.b.mean, 0)} ± ${num(spread.b.sd, mode === 'bayes' ? 2 : 0)}` : '…'} color={C_BIG} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? "Online block loss of two models and their cumulative difference" : "Pérdida en línea por bloques de dos modelos y su diferencia acumulada"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---------- dispersión ---------- */}
          <rect x={m.l} y={topS} width={scW} height={hS} fill="none" stroke="var(--viz-grid)" />
          <text x={m.l + 6} y={topS + 13} style={{ ...txt, ...halo }}>
            {j === 0 ? (mode === 'bayes' ? (en ? 'block 1: prior prediction' : 'bloque 1: predicción del prior') : (en ? 'block 1: uniform code' : 'bloque 1: código uniforme')) : mode === 'bayes' ? (en ? `posterior means with ${from} points` : `medias posteriores con ${from} datos`) : (en ? `fits with ${from} points` : `ajustes con ${from} datos`)}
          </text>
          {order.slice(0, upto).map((i, t) => (
            <circle key={i} cx={XS(data.x[i])} cy={YS(data.y[i])} r={t >= from ? 2.8 : 1.8} fill={t >= from ? 'var(--viz-1)' : 'var(--ink-3)'} opacity={t >= from ? 0.95 : 0.35} />
          ))}
          <clipPath id={clipId}>
            <rect x={m.l} y={topS} width={scW} height={hS} />
          </clipPath>
          {fitA && <path d={fitPath(fitA)} fill="none" stroke={C_SMALL} strokeWidth={2.25} clipPath={`url(#${clipId})`} />}
          {fitB && <path d={fitPath(fitB)} fill="none" stroke={C_BIG} strokeWidth={2.25} clipPath={`url(#${clipId})`} />}

          {/* ---------- bits por punto ---------- */}
          {[4, 8, 12, 16].map((t) => (
            <g key={t}>
              <line x1={xA0} x2={xA0 + wA} y1={YA(t)} y2={YA(t)} stroke="var(--viz-grid)" />
              <text x={xA0 - 6} y={YA(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {t}
              </text>
            </g>
          ))}
          <line x1={xA0} x2={xA0 + wA} y1={YA(UNIFORM_BITS)} y2={YA(UNIFORM_BITS)} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="5 4" />
          <text x={xA0 + wA - 2} y={px(YA(UNIFORM_BITS) - 5)} textAnchor="end" style={{ ...txt, ...halo }}>
            {en ? 'uniform code' : 'código uniforme'}
          </text>
          <rect x={XA(from)} y={topA} width={px(Math.max(1, XA(upto) - XA(from)))} height={hA} fill="var(--viz-1)" opacity={0.08} />
          <path d={areaPath(meansA)} fill={C_SMALL} opacity={0.14} />
          <path d={areaPath(meansB)} fill={C_BIG} opacity={0.14} />
          <path d={stepPath(meansA)} fill="none" stroke={C_SMALL} strokeWidth={2.5} strokeLinejoin="round" />
          <path d={stepPath(meansB)} fill="none" stroke={C_BIG} strokeWidth={2.5} strokeLinejoin="round" />
          {ends.slice(0, j + 1).map((e, b) => {
            const s = b === 0 ? 0 : ends[b - 1];
            const over = [
              { v: meansA[b], c: C_SMALL },
              { v: meansB[b], c: C_BIG },
            ].filter((o) => o.v > CAP);
            return over.map((o, q) => (
              <text key={`${b}-${q}`} x={px((XA(s) + XA(e)) / 2)} y={topA + 11 + q * 12} textAnchor="middle" style={{ ...txt, fill: o.c, fontWeight: 700, ...halo }}>
                {`↑${num(o.v, 0)}`}
              </text>
            ));
          })}
          <line x1={xA0} x2={xA0 + wA} y1={topA + hA} y2={topA + hA} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {xTicks.map((t) => (
            <text key={t} x={XA(t)} y={topA + hA + 14} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={xA0 + wA} y={topA + hA + 29} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'bits per point · area is length' : 'bits por punto · el área es la longitud'}
          </text>

          {/* ---------- ventaja acumulada ---------- */}
          <text x={m.l - 36} y={topB - 26} style={title}>
            {en ? 'Cumulative L(large) − L(small), bits' : 'L(grande) − L(pequeño) acumulada, bits'}
          </text>
          <text x={m.l - 36} y={topB - 10} style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'above 0 the small model leads; below, the large model' : 'por encima de 0 va ganando el pequeño; por debajo, el grande'}
          </text>
          {niceTicks(dDom[0], dDom[1], 4).map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={YB(t)} y2={YB(t)} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={m.l - 6} y={YB(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, 0)}
              </text>
            </g>
          ))}
          <path
            d={diff.map(([t, v], i) => `${i ? 'L' : 'M'}${px(m.l + (t / N) * plotW)},${YB(v)}`).join('')}
            fill="none"
            stroke="var(--viz-5)"
            strokeWidth={2.25}
            strokeLinejoin="round"
          />
          {cross !== null && cross <= upto && (
            <line x1={px(m.l + (cross / N) * plotW)} x2={px(m.l + (cross / N) * plotW)} y1={topB} y2={topB + hB} stroke="var(--viz-5)" strokeWidth={1.25} strokeDasharray="2 3" />
          )}
          {xTicks.map((t) => (
            <text key={t} x={px(m.l + (t / N) * plotW)} y={topB + hB + 14} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - m.r} y={H - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'encoded data' : 'datos codificados'}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? `small, degree ${D_SMALL}` : `pequeño, grado ${D_SMALL}`, color: C_SMALL, kind: 'line' },
            { label: en ? `large, degree ${D_BIG}` : `grande, grado ${D_BIG}`, color: C_BIG, kind: 'line' },
            { label: en ? 'block being encoded' : 'bloque que se codifica', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'cumulative difference' : 'diferencia acumulada', color: 'var(--viz-5)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
