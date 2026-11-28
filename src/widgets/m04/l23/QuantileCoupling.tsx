import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, rng, Frame, SvgText, linePath, linearTicks, scaleOf, fx, p2, panelTitle, twoCols, cellStyle, TXT } from './lib';

/*
  Interactivo 3 de m04-l23: en 1D el transporte óptimo ordena.
  Pregunta: ¿por qué el emparejamiento óptimo entre dos muestras de la recta es el que las empareja en orden?
  Dos muestras de tamaño n = 8 (x arriba, y abajo) parten de un emparejamiento al azar. Cada paso de la animación
  deshace un cruce: toma dos parejas (xᵢ, yⱼ), (xₖ, yₗ) con xᵢ < xₖ e yⱼ > yₗ y las intercambia, eligiendo el
  intercambio que más baja el coste (1/n) Σ |x − y|ᵖ. El coste nunca sube (desigualdad de Monge para costes
  convexos) y el proceso termina en el emparejamiento ordenado, que es el acoplamiento por cuantiles. Abajo, el
  coste paso a paso y las funciones cuantil empíricas: el área entre ellas es W₁ (o, con p = 2, la integral del
  cuadrado de la diferencia es W₂²).
*/

const N = 8;
const C_X = 'var(--viz-1)';
const C_Y = 'var(--viz-2)';
const C_SWAP = 'var(--viz-5)';
const C_LINK = 'var(--ink-3)';

function samples(seed: number) {
  const r = rng(seed);
  const x = Array.from({ length: N }, () => r.normal(-0.7, 0.75));
  // y: mezcla asimétrica, más a la derecha
  const y = Array.from({ length: N }, (_, i) => (i % 3 === 0 ? r.normal(1.6, 0.35) : r.normal(0.4, 0.8)));
  const clip = (v: number) => Math.max(-2.85, Math.min(2.85, v));
  return { x: x.map(clip).sort((a, b) => a - b), y: y.map(clip) };
}

function shuffle(seed: number): number[] {
  const r = rng(seed);
  const a = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const costOf = (x: number[], y: number[], s: number[], p: number) => x.reduce((acc, xi, i) => acc + Math.abs(xi - y[s[i]]) ** p, 0) / N;

/** Número de cruces: pares i < k (x ordenadas) con y_{s(i)} > y_{s(k)}. */
function crossings(y: number[], s: number[]) {
  let c = 0;
  for (let i = 0; i < N; i++) for (let k = i + 1; k < N; k++) if (y[s[i]] > y[s[k]]) c++;
  return c;
}

/** Secuencia de emparejamientos: en cada paso, el intercambio de un cruce que más baja el coste. */
function uncross(x: number[], y: number[], s0: number[], p: number) {
  const seq: { s: number[]; pair: [number, number] | null }[] = [{ s: s0.slice(), pair: null }];
  let s = s0.slice();
  for (let it = 0; it < 64; it++) {
    let best: [number, number] | null = null;
    let bestGain = -Infinity;
    for (let i = 0; i < N; i++)
      for (let k = i + 1; k < N; k++) {
        if (y[s[i]] <= y[s[k]]) continue;
        const before = Math.abs(x[i] - y[s[i]]) ** p + Math.abs(x[k] - y[s[k]]) ** p;
        const after = Math.abs(x[i] - y[s[k]]) ** p + Math.abs(x[k] - y[s[i]]) ** p;
        // a igualdad de ganancia, el cruce que elimina más inversiones
        const gain = before - after + 1e-9 * (k - i);
        if (gain > bestGain) {
          bestGain = gain;
          best = [i, k];
        }
      }
    if (!best) break;
    s = s.slice();
    [s[best[0]], s[best[1]]] = [s[best[1]], s[best[0]]];
    seq.push({ s, pair: best });
  }
  return seq;
}

export default function QuantileCoupling({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [seed, setSeed] = useState(7);
  const [perm, setPerm] = useState(3);
  const [p, setP] = useState<'1' | '2'>('2');
  const narrow = useNarrow();
  const [refT, WT] = useWidth<HTMLDivElement>(620);
  const [refL, WL] = useWidth<HTMLDivElement>(300);
  const [refR, WR] = useWidth<HTMLDivElement>(300);
  const pp = Number(p);

  const { x, y } = useMemo(() => samples(seed), [seed]);
  const s0 = useMemo(() => shuffle(1000 + perm), [perm]);
  const seq = useMemo(() => uncross(x, y, s0, pp), [x, y, s0, pp]);
  const stepper = useStepper(seq.length, { interval: 900 });
  const k = Math.min(stepper.step, seq.length - 1);
  const cur = seq[k];
  const prev = k > 0 ? seq[k - 1] : null;
  const costs = seq.map((e) => costOf(x, y, e.s, pp));
  const ySorted = useMemo(() => y.slice().sort((a, b) => a - b), [y]);
  const optCost = x.reduce((acc, xi, i) => acc + Math.abs(xi - ySorted[i]) ** pp, 0) / N;
  const delta = prev ? costs[k] - costs[k - 1] : 0;
  const nCross = crossings(y, cur.s);
  const done = nCross === 0;

  const reset = () => {
    setSeed(7);
    setPerm(3);
    setP('2');
    stepper.reset();
  };

  /* ---------- recta con las dos muestras ---------- */
  const HT = narrow ? 150 : 160;
  const sx = scaleOf(-3, 3, 16, WT - 16);
  const yTop = 34;
  const yBot = HT - 34;
  const inPair = (i: number) => !!cur.pair && (cur.pair[0] === i || cur.pair[1] === i);

  /* ---------- coste por paso ---------- */
  const HL = narrow ? 170 : 190;
  const mL = { l: 40, r: 12, t: 18, b: 30 };
  const steps = Math.max(1, seq.length - 1);
  const cMax = Math.max(...costs) * 1.08;
  const sxL = scaleOf(0, steps, mL.l, WL - mL.r);
  const syL = scaleOf(0, cMax, HL - mL.b, mL.t);

  /* ---------- funciones cuantil ---------- */
  const HR = HL;
  const mR = { l: 34, r: 12, t: 18, b: 30 };
  const sxR = scaleOf(0, 1, mR.l, WR - mR.r);
  const syR = scaleOf(-3, 3, HR - mR.b, mR.t);
  const stepXs: number[] = [];
  const qx: number[] = [];
  const qy: number[] = [];
  for (let i = 0; i < N; i++) {
    stepXs.push(i / N, (i + 1) / N);
    qx.push(x[i], x[i]);
    qy.push(ySorted[i], ySorted[i]);
  }
  const area = x.map((xi, i) => {
    const a = sxR(i / N);
    const b = sxR((i + 1) / N);
    const t = syR(Math.max(xi, ySorted[i]));
    const bb = syR(Math.min(xi, ySorted[i]));
    return <rect key={i} x={a} y={t} width={p2(b - a)} height={p2(bb - t)} fill={C_SWAP} opacity={0.2} />;
  });

  const status = done
    ? { tone: 'good' as const, text: en ? `No crossings: this is the ordered matching, $x_{(i)} \\leftrightarrow y_{(i)}$. Its cost ${fx(optCost, 3)} is $W_${p}^${p}$ between the two samples.` : `Sin cruces: es el emparejamiento ordenado, $x_{(i)} \\leftrightarrow y_{(i)}$. Su coste ${fx(optCost, 3)} es $W_${p}^${p}$ entre las dos muestras.` }
    : prev && Math.abs(delta) < 1e-9
      ? { tone: 'info' as const, text: (en ? "This swap does not change cost: with $p = 1$ ties and multiple optimal plans exist, but removing a crossing never makes things worse." : 'Este intercambio no cambia el coste: con $p = 1$ hay empates y varios planes óptimos, pero deshacer un cruce nunca empeora.') }
      : k === 0
        ? { tone: 'info' as const, text: en ? `Random matching with ${nCross} crossings. Press play: each step swaps two crossing pairs and removes at least one crossing.` : `Emparejamiento al azar con ${nCross} cruces. Pulsa reproducir: cada paso intercambia dos parejas cruzadas y deshace al menos un cruce.` }
        : null;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Play or advance step by step. Change $p$, shuffle the matching or draw new samples: the result is always the ordered matching." : "Reproduce o avanza paso a paso. Cambia $p$, baraja el emparejamiento o saca muestras nuevas: el final siempre es el emparejamiento ordenado."}
      controls={
        <>
          <Player locale={localeOverride} stepper={stepper} label={(s) => `${en ? "step" : "paso"} ${Math.min(s, seq.length - 1)} ${en ? "of" : "de"} ${seq.length - 1}`} />
          <Segmented
            label={en ? "Cost $|x - y|^p$" : "Coste $|x - y|^p$"}
            value={p}
            options={[
              { value: '1', label: '$p = 1$' },
              { value: '2', label: '$p = 2$' },
            ]}
            onChange={(v) => {
              setP(v);
              stepper.reset();
            }}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                setPerm((v) => v + 1);
                stepper.reset();
              }}
            >{en ? "Shuffle matching" : "\n              Barajar emparejamiento\n            "}</Button>
            <Button
              onClick={() => {
                setSeed((v) => v + 1);
                stepper.reset();
              }}
            >{en ? "New samples" : "\n              Muestras nuevas\n            "}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Remaining crossings" : "Cruces que quedan"} value={String(nCross)} emphasis={done} />
          <Readout label={`${en ? "Cost" : "Coste"} $\\frac1n\\sum_i |x_i - y_{\\sigma(i)}|^${p}$`} value={fx(costs[k], 3)} emphasis />
          {prev && <Readout label={en ? "Change at this step" : "Cambio en este paso"} value={fx(delta, 3)} color={C_SWAP} />}
          <Readout label={`${en ? "Ordered cost" : "Coste ordenado"} $= W_${p}^${p}$`} value={fx(optCost, 3)} />
          <Readout label={`$W_${p}$ ${en ? "between the samples" : "entre las muestras"}`} value={fx(optCost ** (1 / pp), 3)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={refT} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Matching $\\sigma$ between samples $x$ (top) and $y$ (bottom); the last swap is magenta" : "Emparejamiento $\\sigma$ entre las muestras $x$ (arriba) e $y$ (abajo); en magenta, el último intercambio"} />
        </div>
        <svg width={WT} height={HT} viewBox={`0 0 ${WT} ${HT}`} role="img" aria-label={en ? "Two samples on the line connected by a matching" : "Dos muestras en la recta unidas por un emparejamiento"} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={sx(-3)} x2={sx(3)} y1={yTop} y2={yTop} stroke="var(--viz-axis)" strokeWidth={1} />
          <line x1={sx(-3)} x2={sx(3)} y1={yBot} y2={yBot} stroke="var(--viz-axis)" strokeWidth={1} />
          {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
            <g key={t}>
              <line x1={sx(t)} x2={sx(t)} y1={yBot} y2={yBot + 4} stroke="var(--viz-axis)" />
              <text x={sx(t)} y={yBot + 17} textAnchor="middle" style={TXT}>
                {String(t).replace('-', '−')}
              </text>
            </g>
          ))}
          {prev && cur.pair &&
            cur.pair.map((i) => <line key={`old${i}`} x1={sx(x[i])} y1={yTop} x2={sx(y[prev.s[i]])} y2={yBot} stroke={C_SWAP} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.55} />)}
          {x.map((xi, i) => (
            <line key={`l${i}`} x1={sx(xi)} y1={yTop} x2={sx(y[cur.s[i]])} y2={yBot} stroke={inPair(i) && prev ? C_SWAP : C_LINK} strokeWidth={inPair(i) && prev ? 2.75 : 1.5} opacity={inPair(i) && prev ? 1 : 0.8} />
          ))}
          {x.map((xi, i) => (
            <circle key={`x${i}`} cx={sx(xi)} cy={yTop} r={5.5} fill={C_X} stroke="var(--viz-surface)" strokeWidth={1.5} />
          ))}
          {y.map((yi, j) => (
            <circle key={`y${j}`} cx={sx(yi)} cy={yBot} r={5.5} fill={C_Y} stroke="var(--viz-surface)" strokeWidth={1.5} />
          ))}
          <SvgText x={6} y={yTop - 12} color={C_X} weight={700}>
            x ∼ P
          </SvgText>
          <SvgText x={6} y={yBot - 10} color={C_Y} weight={700}>
            y ∼ Q
          </SvgText>
        </svg>
      </div>
      <div style={{ ...twoCols(narrow, 1), marginTop: '0.4rem' }}>
        <div style={cellStyle} ref={refL}>
          <div style={panelTitle}>
            <RichText text={en ? "Cost at each step: it never increases" : "Coste en cada paso: nunca sube"} />
          </div>
          <Frame width={WL} height={HL} m={mL} sx={sxL} sy={syL} xTicks={linearTicks(0, steps, Math.min(6, steps))} yTicks={linearTicks(0, cMax, 4)} xLabel={en ? "step" : "paso"} ariaLabel={en ? "Matching cost at each step" : "Coste del emparejamiento en cada paso"}>
            <path d={`M${sxL(0)},${syL(optCost)}L${sxL(steps)},${syL(optCost)}`} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="5 4" />
            <path d={linePath(costs.map((_, i) => i), costs, sxL, syL)} stroke={C_SWAP} strokeWidth={2} fill="none" />
            {costs.map((c, i) => (
              <circle key={i} cx={sxL(i)} cy={syL(c)} r={i === k ? 5 : 3} fill={i <= k ? C_SWAP : 'var(--viz-surface)'} stroke={C_SWAP} strokeWidth={1.25} />
            ))}
          </Frame>
        </div>
        <div style={cellStyle} ref={refR}>
          <div style={panelTitle}>
            <RichText text={`${en ? "Quantile functions" : "Funciones cuantil"} $F^{-1}$, $G^{-1}$: ${p === '1' ? (en ? 'the shaded area is $W_1$' : 'el área sombreada es $W_1$') : (en ? 'the integral of the squared difference is $W_2^2$' : 'la integral de la diferencia al cuadrado es $W_2^2$')}`} />
          </div>
          <Frame width={WR} height={HR} m={mR} sx={sxR} sy={syR} xTicks={linearTicks(0, 1, 4)} yTicks={linearTicks(-3, 3, 3)} xLabel="t" ariaLabel={en ? "Empirical quantile functions of the two samples" : "Funciones cuantil empíricas de las dos muestras"}>
            {area}
            <path d={linePath(stepXs, qx, sxR, syR)} stroke={C_X} strokeWidth={2} fill="none" />
            <path d={linePath(stepXs, qy, sxR, syR)} stroke={C_Y} strokeWidth={2} fill="none" />
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "sample $x \\sim P$ and its quantile $F^{-1}$" : 'muestra $x \\sim P$ y su cuantil $F^{-1}$'), color: C_X, kind: 'dot' },
            { label: (en ? "sample $y \\sim Q$ and its quantile $G^{-1}$" : 'muestra $y \\sim Q$ y su cuantil $G^{-1}$'), color: C_Y, kind: 'dot' },
            { label: (en ? "swap removing a crossing" : 'intercambio que deshace un cruce'), color: C_SWAP, kind: 'line' },
            { label: (en ? "ordered-matching cost" : 'coste del emparejamiento ordenado'), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
