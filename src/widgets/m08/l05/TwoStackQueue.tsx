import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Player, useStepper, useWidth } from '@/widgets/kit';
import { makeSeries, num, px, windowEvents, windowMinBrute, type QEvent } from './lib';

/*
  Interactivo 4 de m08-l05: «La cola de dos pilas».
  Pregunta: ¿cómo se obtiene el mínimo de una ventana deslizante en O(1) amortizado con solo pilas?
  Se recorre una serie con una ventana de tamaño w. La cola son dos pilas (entrada y salida); cada elemento guarda el
  mínimo de su pila hasta él. Cuando la pila de salida se vacía, se vuelcan todos los elementos de la de entrada: una sola
  operación puede costar 2w + 1, pero cada elemento solo se vuelca una vez. Las monedas dibujadas junto a los elementos
  de la pila de entrada son el crédito (2 por elemento) que paga ese volcado.
*/

const C_IN = 'var(--viz-1)';
const C_OUT = 'var(--viz-7)';
const C_MOVE = 'var(--viz-2)';
const C_ANS = 'var(--viz-5)';
const C_COIN = 'var(--viz-4)';
const C_DEQ = 'var(--viz-8)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

const N = 28;
const KINDS = [
  { value: 'random', label: 'Aleatoria' },
  { value: 'up', label: 'Creciente' },
  { value: 'down', label: 'Decreciente' },
  { value: 'saw', label: 'Sierra' },
] as const;
type Kind = (typeof KINDS)[number]['value'];

function Tower({ x, w, items, maxStack, color, title, coins, flash, topLabel }: { x: number; w: number; items: { v: number; m: number }[]; maxStack: number; color: string; title: string; coins?: boolean; flash: 'new' | 'gone' | null; topLabel: string }) {
  const ch = 22;
  const base = 22 + maxStack * ch;
  return (
    <g transform={`translate(${px(x)} 0)`}>
      <text x={px(w / 2)} y={12} textAnchor="middle" style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
        {title}
      </text>
      <line x1={0} x2={px(w)} y1={base} y2={base} stroke="var(--ink-3)" strokeWidth={1.6} />
      {items.map((it, j) => {
        const y = base - (j + 1) * ch;
        const top = j === items.length - 1;
        return (
          <g key={j}>
            <rect x={1} y={px(y + 1.5)} width={px(w - 2)} height={ch - 3} rx={4} fill={`color-mix(in srgb, ${color} ${top && flash === 'new' ? 38 : 16}%, var(--viz-surface))`} stroke={color} strokeWidth={top && flash === 'new' ? 2.4 : 1.2} />
            <text x={10} y={px(y + ch / 2 + 4)} style={{ ...txt, fontSize: 12, fontWeight: 700, fill: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>
              {it.v}
            </text>
            <text x={px(w - 8)} y={px(y + ch / 2 + 4)} textAnchor="end" style={{ ...txt, fontSize: 10.5 }}>
              mín {it.m}
            </text>
            {coins && (
              <g>
                <circle cx={px(w + 9)} cy={px(y + ch / 2)} r={4.2} fill={C_COIN} stroke="var(--viz-surface)" strokeWidth={1} />
                <circle cx={px(w + 20)} cy={px(y + ch / 2)} r={4.2} fill={C_COIN} stroke="var(--viz-surface)" strokeWidth={1} />
              </g>
            )}
          </g>
        );
      })}
      <text x={px(w / 2)} y={px(base + 15)} textAnchor="middle" style={{ ...txt, fill: flash === 'gone' ? C_DEQ : 'var(--ink-3)', fontWeight: flash === 'gone' ? 700 : 400 }}>
        {topLabel}
      </text>
    </g>
  );
}

export default function TwoStackQueue() {
  const [kind, setKind] = useState<Kind>('random');
  const [w, setW] = useState(4);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const series = useMemo(() => makeSeries(kind, N), [kind]);
  const ev = useMemo(() => windowEvents(series, w), [series, w]);
  const brute = useMemo(() => windowMinBrute(series, w), [series, w]);
  const m = ev.length;
  const stepper = useStepper(m + 1, { interval: 520 });
  // estado de partida con algo que ver: tras el primer volcado, con una entrada nueva ya en la pila de entrada
  const firstDeq = ev.findIndex((e) => e.kind === 'deq');
  const showStep = Math.min(m, firstDeq >= 0 ? firstDeq + 3 : m);
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(showStep);
  }, [showStep, kind, w]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = Math.min(stepper.step, m);
  const cur: QEvent | null = k > 0 ? ev[k - 1] : null;

  const maxStack = Math.max(3, ...ev.map((e) => Math.max(e.inn.length, e.out.length)));
  // coste de la operación de cola más cara: un dequeue incluye su volcado (2 por elemento movido) más el pop final
  const maxCost = useMemo(() => {
    let acc = 0;
    let mx = 1;
    for (const e of ev) {
      if (e.kind === 'move') acc += e.cost;
      else if (e.kind === 'deq') {
        mx = Math.max(mx, acc + e.cost);
        acc = 0;
      }
    }
    return mx;
  }, [ev]);

  // respuestas ya emitidas hasta el evento actual
  const answers = new Map<number, number>();
  ev.slice(0, k).forEach((e) => {
    if (e.answer !== null) answers.set(e.t, e.answer);
  });
  const allOk = ev.every((e) => e.answer === null || e.answer === brute[e.t]);

  // ---------- geometría ----------
  const mL = 10;
  const mR = 10;
  const iw = W - mL - mR;
  const bw = iw / N;
  const hChart = 96;
  const yC = 22;
  const vmax = 9;
  const yv = (v: number) => yC + hChart - (v / vmax) * hChart;
  const tNow = cur ? cur.t : -1;
  const inWin = (t: number) => cur !== null && t <= tNow && t > tNow - w;

  const towerW = Math.max(84, Math.min(150, (W - 28 - 16 - 36) / 2));
  const gapMid = Math.max(30, Math.min(120, W - 2 * towerW - 28 - 16));
  const xOut = Math.max(4, (W - (2 * towerW + gapMid + 28)) / 2);
  const xIn = xOut + towerW + gapMid;
  const hTow = 22 + maxStack * 22 + 24;

  const innN = cur ? cur.inn.length : 0;
  const phi = 2 * innN;
  const lastEnq = cur ? cur.enqs : 0;

  const label = (e: QEvent) => (e.kind === 'enq' ? `entra ${e.v}` : e.kind === 'move' ? `vuelca ${e.v}` : `sale ${e.v}`);
  const status = (() => {
    if (!cur) return { tone: 'info' as const, text: `Ventana de tamaño ${w} sobre ${N} valores. Cada paso del reproductor es una operación elemental: push, volcado (pop más push) o pop.` };
    if (cur.kind === 'move') return { tone: 'warn' as const, text: `La pila de salida estaba vacía: se vuelca el ${cur.v} de la entrada a la salida (coste 2). Cada elemento solo se vuelca una vez en su vida, y las 2 monedas que guardaba pagan este paso.` };
    if (cur.kind === 'deq') return { tone: 'info' as const, text: `Sale el ${cur.v}, el más antiguo, de la cima de la pila de salida (coste 1).` };
    return { tone: 'good' as const, text: `Entra ${cur.v} en la pila de entrada (coste 1) y se le asignan 2 monedas para su futuro volcado. Cobrado: 3 por la entrada.` };
  })();

  return (
    <Widget
      onReset={() => {
        setKind('random');
        setW(4);
        stepper.setPlaying(false);
        stepper.setStep(showStep);
      }}
      hint="Avanza paso a paso y vigila las monedas. Con una serie creciente el mínimo de la ventana es siempre el más antiguo; con una decreciente, el más nuevo. Sube la ventana: el volcado dura más, pero ocurre menos veces."
      controls={
        <>
          <Segmented label="Serie" value={kind} options={KINDS.map((o) => ({ value: o.value, label: o.label }))} onChange={(v) => setKind(v)} />
          <Slider label="Ventana $w$" value={w} min={2} max={8} step={1} onChange={(v) => setW(v)} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label="Mínimo de la ventana" value={cur && cur.answer !== null ? String(cur.answer) : '·'} color={C_ANS} emphasis />
          <Readout label="Coste acumulado" value={cur ? String(cur.total) : '0'} />
          <Readout label="Elementos entrados" value={String(lastEnq)} />
          <Readout label="Coste por elemento" value={lastEnq ? num((cur?.total ?? 0) / lastEnq, 2) : '·'} />
          <Readout label="Potencial $\Phi = 2\,\lvert\text{entrada}\rvert$" value={String(phi)} color={C_COIN} />
          <Readout label="Dequeue más caro" value={`${maxCost} = 2·${(maxCost - 1) / 2} + 1`} />
          <Readout label="Contra fuerza bruta" value={allOk ? 'coincide' : 'NO coincide'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={yC + hChart + 22} role="img" aria-label="Serie, ventana deslizante y mínimo de cada ventana" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mL} y={13} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {W < 480 ? 'Serie, ventana y mínimos (rombos)' : 'Serie (la ventana actual en azul) y mínimo de cada ventana (rombos)'}
          </text>
          <line x1={mL} x2={W - mR} y1={yC + hChart} y2={yC + hChart} stroke="var(--line-strong)" />
          {series.map((v, t) => (
            <g key={t}>
              <rect x={px(mL + t * bw + 1)} y={px(yv(v))} width={px(Math.max(1.5, bw - 2))} height={px(yC + hChart - yv(v))} rx={1.5} fill={inWin(t) ? C_IN : 'var(--ink-muted)'} opacity={inWin(t) ? 0.9 : t <= tNow ? 0.45 : 0.22} />
              {answers.has(t) && (
                <path d={`M ${px(mL + t * bw + bw / 2)} ${px(yv(answers.get(t)!) - 5)} l 4.5 5 l -4.5 5 l -4.5 -5 z`} fill={C_ANS} stroke="var(--viz-surface)" strokeWidth={1} />
              )}
            </g>
          ))}
          {cur && cur.answer !== null && (
            <line x1={px(mL + Math.max(0, tNow - w + 1) * bw)} x2={px(mL + (tNow + 1) * bw)} y1={px(yv(cur.answer))} y2={px(yv(cur.answer))} stroke={C_ANS} strokeWidth={2} strokeDasharray="4 3" />
          )}
        </svg>

        <svg width={W} height={hTow + 6} role="img" aria-label="Las dos pilas de la cola" style={{ display: 'block', maxWidth: '100%', marginTop: 4 }}>
          <Tower x={xOut} w={towerW} items={cur ? cur.out : []} maxStack={maxStack} color={C_OUT} title={W < 480 ? 'Salida' : 'Pila de salida (el más antiguo arriba)'} flash={cur?.kind === 'move' ? 'new' : cur?.kind === 'deq' ? 'gone' : null} topLabel={cur?.kind === 'deq' ? `sale ${cur.v}` : ''} />
          <Tower x={xIn} w={towerW} items={cur ? cur.inn : []} maxStack={maxStack} color={C_IN} title={W < 480 ? 'Entrada' : 'Pila de entrada (el más nuevo arriba)'} coins flash={cur?.kind === 'enq' ? 'new' : null} topLabel={cur?.kind === 'enq' ? `entra ${cur.v}` : ''} />
          {cur?.kind === 'move' && (
            <g>
              <path d={`M ${px(xIn - 6)} 40 L ${px(xOut + towerW + 8)} 40`} stroke={C_MOVE} strokeWidth={2.6} fill="none" />
              <path d={`M ${px(xOut + towerW + 8)} 40 l 8 -5 l 0 10 z`} fill={C_MOVE} />
              <text x={px((xIn + xOut + towerW) / 2)} y={32} textAnchor="middle" style={{ ...txt, fill: 'var(--ink)', fontWeight: 700 }}>
                {label(cur)}
              </text>
            </g>
          )}
        </svg>
        <div style={{ margin: '0.1rem 0 0 0.25rem' }}>
          <Player stepper={stepper} label={(q) => (q === 0 ? 'Inicio' : `${q} de ${m}`)} />
        </div>
      </div>
    </Widget>
  );
}
