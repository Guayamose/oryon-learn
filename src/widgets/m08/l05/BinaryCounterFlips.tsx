import { useState } from 'react';
import { Widget, Button, Segmented, Toggle, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { BITS, KEEP, incrementCounter, newCounter, num, popcount, predictedFlips, px, type CounterState } from './lib';

/*
  Interactivo 3 de m08-l05: «Bits que cambian en un contador».
  Pregunta: un incremento puede cambiar 16 bits a la vez; ¿cuántos cambian en media?
  El usuario incrementa un contador de 16 bits paso a paso o en ráfagas. Cada bit lleva la cuenta de sus cambios (el bit i
  cambia floor(m/2^i) veces) y el total se compara con 2m. Con el modo «monedas», cada 1 guarda una moneda: la
  del método contable, cuyo número es exactamente el potencial Φ = nº de unos.
*/

const C_FLIP = 'var(--viz-2)';
const C_BAR = 'var(--viz-1)';
const C_COIN = 'var(--viz-4)';
const C_BOUND = 'var(--viz-5)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

const compact = (v: number) => (v >= 10000 ? `${num(v / 1000, 0)}k` : v >= 1000 ? `${num(v / 1000, 1)}k` : String(v));
const bin = (v: number) => v.toString(2).padStart(BITS, '0').replace(/(.{4})(?=.)/g, '$1 ');

const STARTS = [0, 127, 255, 4095] as const;
/** Estado de partida: 100 incrementos desde 0, para que la figura ya muestre la mitad de cambios por bit. */
const initial = () => incrementCounter(newCounter(0), 100);

export default function BinaryCounterFlips({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [start, setStart] = useState<number>(0);
  const [c, setC] = useState<CounterState>(initial);
  const [coins, setCoins] = useState(true);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const full = c.value >= 2 ** BITS - 1;
  const inc = (t: number) => setC((s) => incrementCounter(s, t));
  const restart = (v: number) => {
    setStart(v);
    setC(newCounter(v));
  };

  // ---------- geometría ----------
  const mL = 8;
  const mR = 8;
  const cw = (W - mL - mR) / BITS;
  const colX = (b: number) => mL + (BITS - 1 - b) * cw; // bit 15 a la izquierda
  const cellH = 34;
  const yCells = 22;
  const yBars = yCells + cellH + 46;
  const hBars = 96;
  const yStem = yBars + hBars + 54;
  const hStem = 58;
  const yTot = yStem + hStem + 34;
  const H = yTot + 54;

  const maxFlip = Math.max(1, ...c.flips, ...c.flips.map((_, i) => predictedFlips(c.start, c.m, i)));
  const yBar = (v: number) => yBars + hBars - (v / maxFlip) * hBars;
  const stemMax = Math.max(4, ...c.costs);
  const stemW = (W - mL - mR) / KEEP;

  const ones = popcount(c.value);
  const t = c.last.length - 1; // bits que pasan de 1 a 0
  const bound = 2 * c.m + popcount(c.start);
  const barScale = Math.max(1, bound, c.total);
  const wTot = W - mL - mR;

  const status = (() => {
    if (c.m === 0) return { tone: 'info' as const, text: en ? 'Counter at rest. Press “+1”: each increment flips trailing bits until it finds a 0, which becomes 1. With coins enabled, each 1 stores a coin.' : 'Contador en reposo. Pulsa «+1»: cada incremento cambia los bits finales hasta encontrar un 0, que pasa a 1. Con las monedas activas, cada 1 guarda una.' };
    return {
      tone: (t >= 4 ? 'warn' : 'good') as 'warn' | 'good',
      text: en ? `Increment ${c.m}: ${t} bit${t === 1 ? '' : 's'} change from 1 to 0 and one bit changes from 0 to 1. Actual cost ${c.last.length}. ${coins && t === 0 ? 'No 1 is spent: changing to 1 costs 1 and leaves 1 coin. Charged: 2.' : ''}${coins && t > 0 ? `The ${t} changes to 0 are paid with the coins stored by those bits; changing to 1 costs 1 and leaves 1 coin. Charged: 2.` : ''}` : `Incremento ${c.m}: ${t} ${t === 1 ? 'bit pasa' : 'bits pasan'} de 1 a 0 y un bit pasa de 0 a 1. Coste real ${c.last.length}. ${coins && t === 0 ? 'Ningún 1 se gasta: el cambio a 1 cuesta 1 y deja 1 moneda. Cobrado: 2.' : ''}${coins && t > 0 ? `Los ${t} cambios a 0 se pagan con las monedas que esos bits guardaban; el cambio a 1 cuesta 1 y deja 1 moneda. Cobrado: 2.` : ''}`,
    };
  })();

  return (
    <Widget
      onReset={() => {
        setStart(0);
        setC(initial());
      }}
      hint={en ? "Press “+1” and then “+100”. Each bar shows how often that bit flipped. Start from 255: one increment flips 9 bits, and the average can exceed 2 slightly because coins not previously charged are spent (the bound is 2m + Φ₀)." : "Pulsa «+1» y luego «+100». Cada barra es el número de veces que ha cambiado ese bit. Empieza desde 255: un solo incremento cambia 9 bits, y la media puede pasar un poco de 2 porque se gastan monedas que no se cobraron (la cota es 2m + Φ₀)."}
      controls={
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
            <Button variant="primary" onClick={() => inc(1)} disabled={full}>
              +1
            </Button>
            <Button onClick={() => inc(10)} disabled={full}>
              +10
            </Button>
            <Button onClick={() => inc(100)} disabled={full}>
              +100
            </Button>
          </div>
          <Segmented
            label={en ? "Starting value" : "Valor inicial"}
            value={String(start)}
            options={STARTS.map((v) => ({ value: String(v), label: String(v) }))}
            onChange={(v) => restart(Number(v))}
          />
          <Toggle label={en ? "Show coins (one for each 1)" : "Mostrar monedas (una por cada 1)"} checked={coins} onChange={setCoins} color={C_COIN} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Increments $m$" : "Incrementos $m$"} value={String(c.m)} />
          <Readout label={en ? "Value" : "Valor"} value={`${c.value}`} />
          <Readout label={en ? "Total flips" : "Cambios totales"} value={String(c.total)} emphasis />
          <Readout label={en ? "Mean per increment" : "Media por incremento"} value={c.m ? num(c.total / c.m, 3) : '·'} color={C_BOUND} />
          <Readout label={en ? "Exact: $2m - \\Delta(\\text{ones})$" : "Exacto: $2m - \\Delta(\\text{unos})$"} value={String(2 * c.m - ones + popcount(c.start))} />
          <Readout label={en ? "Coins = ones = $\\Phi$" : "Monedas = unos = $\\Phi$"} value={String(ones)} color={C_COIN} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "16-bit binary counter with the number of flips per bit" : "Contador binario de 16 bits con el número de cambios de cada bit"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---- bits ---- */}
          <text x={mL} y={yCells - 8} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? 'Counter' : 'El contador'}: {bin(c.value)}
          </text>
          {Array.from({ length: BITS }, (_, b) => {
            const v = (c.value >> b) & 1;
            const flipped = c.last.includes(b);
            const x = colX(b);
            return (
              <g key={b}>
                <rect
                  x={px(x + 1.2)}
                  y={yCells}
                  width={px(cw - 2.4)}
                  height={cellH}
                  rx={4}
                  fill={flipped ? 'color-mix(in srgb, var(--viz-2) 26%, var(--viz-surface))' : v ? 'color-mix(in srgb, var(--viz-1) 16%, var(--viz-surface))' : 'var(--surface-2)'}
                  stroke={flipped ? C_FLIP : v ? C_BAR : 'var(--line-strong)'}
                  strokeWidth={flipped ? 2 : 1.2}
                />
                <text x={px(x + cw / 2)} y={yCells + cellH / 2 + 5} textAnchor="middle" style={{ ...txt, fontSize: 14, fontWeight: 700, fill: v ? 'var(--ink)' : 'var(--ink-muted)', fontFamily: 'var(--font-mono)' }}>
                  {v}
                </text>
                {coins && v === 1 && <circle cx={px(x + cw / 2)} cy={yCells + cellH + 9} r={Math.min(5.2, cw / 2 - 2)} fill={C_COIN} stroke="var(--viz-surface)" strokeWidth={1.2} />}
              </g>
            );
          })}

          {/* ---- cambios por bit ---- */}
          <text x={mL} y={yBars - 12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? 'Flips per bit (diamond: prediction)' : 'Cambios de cada bit (rombo: predicción)'}
          </text>
          <line x1={mL} x2={W - mR} y1={yBars + hBars} y2={yBars + hBars} stroke="var(--line-strong)" />
          {Array.from({ length: BITS }, (_, b) => {
            const x = colX(b);
            const f = c.flips[b];
            const p = predictedFlips(c.start, c.m, b);
            const hh = (f / maxFlip) * hBars;
            return (
              <g key={`f${b}`}>
                <rect x={px(x + 3)} y={px(yBar(f))} width={px(cw - 6)} height={px(hh)} fill={C_BAR} opacity={0.85} rx={2} />
                <text x={px(x + cw / 2)} y={px(Math.min(yBar(f), yBar(predictedFlips(c.start, c.m, b))) - 7)} textAnchor="middle" style={{ ...txt, fontSize: 9, fill: 'var(--ink-2)', fontWeight: 600 }}>
                  {f > 0 ? compact(f) : ''}
                </text>
                <path
                  d={`M ${px(x + cw / 2)} ${px(yBar(p) - 4)} l 4 4 l -4 4 l -4 -4 z`}
                  fill="var(--viz-surface)"
                  stroke="var(--ink)"
                  strokeWidth={1.2}
                  opacity={c.m > 0 ? 1 : 0}
                />
              </g>
            );
          })}
          {Array.from({ length: BITS }, (_, b) => (
            <text key={`l${b}`} x={px(colX(b) + cw / 2)} y={yBars + hBars + 12} textAnchor="middle" style={{ ...txt, fontSize: 9 }}>
              {b}
            </text>
          ))}

          {/* ---- coste de los últimos incrementos ---- */}
          <text x={mL} y={yStem - 10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? 'Cost of the last' : 'Coste de los últimos'} {Math.min(KEEP, Math.max(c.costs.length, 0))} {en ? 'increments' : 'incrementos'}
          </text>
          <line x1={mL} x2={W - mR} y1={yStem + hStem} y2={yStem + hStem} stroke="var(--line-strong)" />
          {c.costs.map((v, idx) => {
            const h = (v / stemMax) * hStem;
            const x = mL + (idx + KEEP - c.costs.length) * stemW + stemW / 2;
            return <line key={idx} x1={px(x)} x2={px(x)} y1={yStem + hStem} y2={px(yStem + hStem - h)} stroke={v >= 4 ? C_FLIP : C_BAR} strokeWidth={Math.max(1.5, stemW * 0.6)} opacity={0.9} />;
          })}
          <text x={mL + 2} y={px(yStem + 8)} style={{ ...txt, fontSize: 9 }}>
            {stemMax}
          </text>

          {/* ---- total frente a 2m ---- */}
          <text x={mL} y={yTot - 8} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? 'Total flips versus bound 2m + Φ₀ (initial ones)' : 'Cambios totales frente a la cota 2m + Φ₀ (unos al empezar)'}
          </text>
          <rect x={mL} y={yTot} width={px(wTot)} height={13} rx={3} fill="var(--surface-3)" opacity={0.6} />
          <rect x={mL} y={yTot} width={px((c.total / barScale) * wTot)} height={13} rx={3} fill={C_BAR} opacity={0.9} />
          <rect x={mL} y={yTot + 20} width={px(wTot)} height={13} rx={3} fill="var(--surface-3)" opacity={0.6} />
          <rect x={mL} y={yTot + 20} width={px((bound / barScale) * wTot)} height={13} rx={3} fill={C_BOUND} opacity={0.75} />
          <text x={px(mL + 6)} y={yTot + 10} style={{ ...txt, fontSize: 9.5, fontWeight: 600, fill: 'var(--ink)' }}>
            total {c.total}
          </text>
          <text x={px(mL + 6)} y={yTot + 30} style={{ ...txt, fontSize: 9.5, fontWeight: 600, fill: 'var(--ink)' }}>
            {en ? 'bound' : 'cota'} {bound}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
