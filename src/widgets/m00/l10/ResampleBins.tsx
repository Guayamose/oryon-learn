import { useState } from 'react';
import { Widget, ControlGroup, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { hms, num, r2, useElementWidth, useNarrow } from './lib';

/*
  Interactivo 2 de m00-l10: ¿a qué barra pertenece este tick?
  Ticks irregulares entre las 09:00 y las 09:20 (cuatro de ellos justo en un borde) y barras de 5 minutos.
  El lector elige closed y label y ve a qué barra va cada tick, con qué marca de tiempo aparece la barra y qué
  ticks son posteriores a esa marca: información que todavía no existía en el instante que dice la etiqueta.
*/

type Side = 'left' | 'right';
const T0 = 9 * 3600; // 09:00:00
const BIN = 300;
/** segundos desde las 09:00 y precio */
const TICKS: [number, number][] = [
  [0, 100.0],
  [72, 100.05],
  [160, 99.98],
  [298, 100.04],
  [300, 100.1],
  [391, 100.2],
  [485, 100.16],
  [599, 100.25],
  [600, 100.3],
  [707, 100.22],
  [800, 100.18],
  [900, 100.15],
  [1004, 100.27],
  [1110, 100.33],
  [1152, 100.29],
];
const K_MIN = -1; // primera barra dibujada: 08:55
const K_MAX = 3; // última: 09:15
const XMIN = K_MIN * BIN;
const XMAX = (K_MAX + 1) * BIN;
const BAR_COLORS = ['var(--viz-7)', 'var(--viz-1)', 'var(--viz-3)', 'var(--viz-2)', 'var(--viz-5)'];
const C_LEAK = 'var(--viz-8)';

const binOf = (s: number, closed: Side) => (closed === 'left' ? Math.floor(s / BIN) : Math.ceil(s / BIN) - 1);
const stampOf = (k: number, label: Side) => (label === 'left' ? k : k + 1) * BIN;

export default function ResampleBins({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [closed, setClosed] = useState<Side>('left');
  const [label, setLabel] = useState<Side>('left');
  const [sel, setSel] = useState<number>(4);
  const [ref, W] = useElementWidth<HTMLDivElement>();
  const narrow = useNarrow();

  const assign = TICKS.map(([s]) => binOf(s, closed));
  const bars: { k: number; stamp: number; n: number; o: number; h: number; l: number; c: number; complete: number; future: number }[] = [];
  for (let k = K_MIN; k <= K_MAX; k++) {
    const idx = TICKS.map((_, i) => i).filter((i) => assign[i] === k);
    if (!idx.length) continue;
    const p = idx.map((i) => TICKS[i][1]);
    const stamp = stampOf(k, label);
    const complete = (k + 1) * BIN; // la barra solo está completa al llegar su borde derecho
    bars.push({ k, stamp, n: idx.length, o: p[0], h: Math.max(...p), l: Math.min(...p), c: p[p.length - 1], complete, future: idx.filter((i) => TICKS[i][0] > stamp).length });
  }
  const futureTicks = TICKS.filter(([s], i) => s > stampOf(assign[i], label)).length;
  const exactTicks = TICKS.filter(([s], i) => s === stampOf(assign[i], label)).length;

  /* ------------------------------ geometría ------------------------------ */
  const ML = 12;
  const MR = 12;
  const pw = Math.max(240, W - ML - MR);
  const x = (s: number) => ML + ((s - XMIN) / (XMAX - XMIN)) * pw;
  const fs = narrow ? 10.5 : 11.5;
  const yTop = 26;
  const hP = narrow ? 120 : 150;
  const prices = TICKS.map((t) => t[1]);
  const pMin = Math.min(...prices) - 0.03;
  const pMax = Math.max(...prices) + 0.03;
  const y = (p: number) => yTop + hP - ((p - pMin) / (pMax - pMin)) * hP;
  const yAxis = yTop + hP + 8;
  const yPins = yAxis + 34;
  const H = yPins + 34;
  const s0 = TICKS[sel][0];
  const kSel = assign[sel];
  const stampSel = stampOf(kSel, label);

  const code = `ticks.resample("5min", closed="${closed}", label="${label}").ohlc()`;
  const leak = label === 'left';

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setClosed('left');
        setLabel('left');
        setSel(4);
      }}
      hint={en ? 'Change closed and label. Select a tick to see its bar and timestamp.' : 'Cambia closed y label. Toca un tick para ver a qué barra va y con qué marca aparece.'}
      controls={
        <>
          <ControlGroup title={en ? 'Resample parameters' : 'Parámetros de resample'}>
            <Segmented label={en ? '`closed`: which edge belongs to the interval' : '`closed`: qué borde pertenece al intervalo'} value={closed} onChange={setClosed} options={[{ value: 'left', label: '`left`: [a, b)' }, { value: 'right', label: '`right`: (a, b]' }]} />
            <Segmented label={en ? '`label`: which edge names the bar' : '`label`: qué borde da nombre a la barra'} value={label} onChange={setLabel} options={[{ value: 'left', label: '`left`: a' }, { value: 'right', label: '`right`: b' }]} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Ticks after their bar timestamp' : 'Ticks posteriores a la marca de su barra'} value={`${futureTicks} ${en ? 'of' : 'de'} ${TICKS.length}`} color={futureTicks ? C_LEAK : undefined} emphasis />
          <Readout label={en ? 'Ticks exactly at the timestamp' : 'Ticks justo en la marca'} value={String(exactTicks)} />
          <Readout
            label={en ? `Tick at ${hms(T0 + s0)}: interval → timestamp` : `Tick de las ${hms(T0 + s0)}: intervalo → marca`}
            value={`${closed === 'left' ? '[' : '('}${hms(T0 + kSel * BIN, false)}, ${hms(T0 + (kSel + 1) * BIN, false)}${closed === 'left' ? ')' : ']'} → ${hms(T0 + stampSel, false)}`}
            color={BAR_COLORS[kSel - K_MIN]}
          />
          <Callout tone={leak ? 'warn' : closed === 'right' ? 'info' : 'good'}>
            <RichText
              text={
                leak
                  ? closed === 'left'
                    ? (en ? 'With `label="left"` each bar carries its **start** time: the 09:00 row contains prices through 09:04:59. Joining it to data or decisions at 09:00 uses five minutes of future data.' : 'Con `label="left"` cada barra lleva la hora a la que **empieza**: la fila de las 09:00 contiene precios de hasta las 09:04:59. Si la unes con datos o decisiones fechados a las 09:00, usas cinco minutos de futuro.')
                    : (en ? 'The worst combination: the 09:00 row is interval (09:00, 09:05] and **all** its ticks, including 09:05:00, occur after its timestamp.' : 'La peor combinación: la fila de las 09:00 es el intervalo (09:00, 09:05] y **todos** sus ticks, incluido el de las 09:05:00, son posteriores a su marca.')
                  : closed === 'right'
                    ? (en ? 'Causal but borderline: the 09:05 bar includes the tick at exactly 09:05:00. A decision “at 09:05” cannot have processed it yet.' : 'Causal, pero al límite: la barra de las 09:05 incluye el tick de las 09:05:00 exactas. Una decisión «a las 09:05» no puede haberlo procesado todavía.')
                    : (en ? 'Each bar carries its **end** time and contains only earlier ticks: the safe convention for joining signals and orders.' : 'Cada barra lleva la hora a la que **termina** y solo contiene ticks anteriores: es la convención segura para unirla con señales y órdenes.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.35rem', minWidth: 0 }}>
        <code style={{ fontSize: '0.9em', overflowWrap: 'anywhere' }}>{code}</code>
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${r2(W)} ${r2(H)}`} width="100%" style={{ display: 'block', touchAction: 'manipulation' }} role="img" aria-label={en ? 'Ticks on a timeline grouped into five-minute bars' : 'Ticks en una línea de tiempo agrupados en barras de cinco minutos'}>
          {/* barras: fondos alternos y corchetes */}
          {Array.from({ length: K_MAX - K_MIN + 1 }, (_, i) => {
            const k = K_MIN + i;
            const a = x(k * BIN);
            const b = x((k + 1) * BIN);
            const c = BAR_COLORS[i];
            const has = bars.some((bb) => bb.k === k);
            return (
              <g key={k}>
                <rect x={r2(a)} y={yTop - 6} width={r2(b - a)} height={hP + 12} fill={c} opacity={has ? 0.08 : 0.025} />
                <text x={r2(a + 4)} y={r2(yTop - 10)} fontSize={fs + 3} fontWeight={700} fill={c} fontFamily="var(--font-mono)">
                  {closed === 'left' ? '[' : '('}
                </text>
                <text x={r2(b - 4)} y={r2(yTop - 10)} textAnchor="end" fontSize={fs + 3} fontWeight={700} fill={c} fontFamily="var(--font-mono)">
                  {closed === 'left' ? ')' : ']'}
                </text>
              </g>
            );
          })}
          {/* bordes */}
          {Array.from({ length: K_MAX - K_MIN + 2 }, (_, i) => {
            const s = (K_MIN + i) * BIN;
            return <line key={s} x1={r2(x(s))} x2={r2(x(s))} y1={yTop - 6} y2={yAxis} stroke="var(--line-strong)" strokeWidth={1} strokeDasharray="3 3" />;
          })}
          {/* eje de tiempo */}
          <line x1={ML} x2={ML + pw} y1={yAxis} y2={yAxis} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {Array.from({ length: K_MAX - K_MIN + 2 }, (_, i) => {
            const s = (K_MIN + i) * BIN;
            const anchor = i === 0 ? 'start' : i === K_MAX - K_MIN + 1 ? 'end' : 'middle';
            return (
              <text key={s} x={r2(x(s))} y={yAxis + 13} textAnchor={anchor} fontSize={fs - 0.5} fill="var(--viz-text)" fontFamily="var(--font-mono)">
                {hms(T0 + s, false)}
              </text>
            );
          })}
          {/* ticks */}
          {TICKS.map(([s, p], i) => {
            const k = assign[i];
            const c = BAR_COLORS[k - K_MIN];
            const fut = s > stampOf(k, label);
            const isSel = i === sel;
            return (
              <g key={i} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>
                <line x1={r2(x(s))} x2={r2(x(s))} y1={r2(y(p))} y2={yAxis} stroke={c} strokeWidth={1} opacity={0.35} />
                <circle cx={r2(x(s))} cy={r2(y(p))} r={12} fill="transparent" />
                {fut && <circle cx={r2(x(s))} cy={r2(y(p))} r={narrow ? 7.5 : 8.5} fill="none" stroke={C_LEAK} strokeWidth={1.6} />}
                <circle cx={r2(x(s))} cy={r2(y(p))} r={narrow ? 4.2 : 5} fill={c} stroke={isSel ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={isSel ? 2 : 1.2} />
              </g>
            );
          })}
          {/* marcas de las barras */}
          {bars.map((b) => {
            const c = BAR_COLORS[b.k - K_MIN];
            const xs = x(b.stamp);
            return (
              <g key={b.k}>
                <path d={`M${r2(xs)} ${yAxis + 18} l-5 8 h10 z`} fill={c} />
                <line x1={r2(x(b.k * BIN) + 2)} x2={r2(x((b.k + 1) * BIN) - 2)} y1={yAxis + 18} y2={yAxis + 18} stroke={c} strokeWidth={2} opacity={0.5} />
                <text x={r2(Math.min(ML + pw - 18, Math.max(ML + 18, xs)))} y={yPins + 6} textAnchor="middle" fontSize={fs} fontWeight={700} fill={c} fontFamily="var(--font-mono)">
                  {hms(T0 + b.stamp, false)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ overflowX: 'auto', minWidth: 0, padding: '0.25rem 0.1rem 0' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: narrow ? '0.74rem' : '0.82rem', fontVariantNumeric: 'tabular-nums' }}>
          <thead>
            <tr style={{ color: 'var(--ink-2)', textAlign: 'right' }}>
              <th style={{ textAlign: 'left', padding: '0.2rem 0.3rem' }}>{en ? 'timestamp' : 'marca'}</th>
              <th style={{ padding: '0.2rem 0.3rem' }}>n</th>
              <th style={{ padding: '0.2rem 0.3rem' }}>{narrow ? 'o' : 'open'}</th>
              <th style={{ padding: '0.2rem 0.3rem' }}>{narrow ? 'h' : 'high'}</th>
              <th style={{ padding: '0.2rem 0.3rem' }}>{narrow ? 'l' : 'low'}</th>
              <th style={{ padding: '0.2rem 0.3rem' }}>{narrow ? 'c' : 'close'}</th>
              <th style={{ padding: '0.2rem 0.3rem' }}>{en ? (narrow ? 'end' : 'complete at') : (narrow ? 'fin' : 'completa a las')}</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => {
              const late = b.complete > b.stamp;
              return (
                <tr key={b.k} style={{ borderTop: '1px solid var(--line)', textAlign: 'right' }}>
                  <td style={{ textAlign: 'left', padding: '0.2rem 0.3rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: BAR_COLORS[b.k - K_MIN] }}>{hms(T0 + b.stamp, false)}</td>
                  <td style={{ padding: '0.2rem 0.3rem' }}>{b.n}</td>
                  <td style={{ padding: '0.2rem 0.3rem' }}>{num(b.o, 2)}</td>
                  <td style={{ padding: '0.2rem 0.3rem' }}>{num(b.h, 2)}</td>
                  <td style={{ padding: '0.2rem 0.3rem' }}>{num(b.l, 2)}</td>
                  <td style={{ padding: '0.2rem 0.3rem' }}>{num(b.c, 2)}</td>
                  <td style={{ padding: '0.2rem 0.3rem', color: late ? C_LEAK : 'var(--ink-2)', fontWeight: late ? 700 : 400 }}>
                    {hms(T0 + b.complete, false)}
                    {late && !narrow ? (en ? ' (later)' : ' (después)') : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {narrow && bars.some((b) => b.complete > b.stamp) && (
          <div style={{ fontSize: '0.74rem', color: C_LEAK, padding: '0.2rem 0.3rem 0' }}>{en ? 'end: when the bar completes; red if after its timestamp.' : 'fin: instante en que la barra se completa; en rojo, si es posterior a su marca.'}</div>
        )}
      </div>
      <div style={{ padding: '0.4rem 0.25rem 0' }}>
        <Legend
          items={[
            { label: en ? 'tick, colored by its bar' : 'tick, del color de su barra', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'tick after its bar timestamp' : 'tick posterior a la marca de su barra', color: C_LEAK, kind: 'dot' },
            { label: en ? 'bar timestamp' : 'marca de tiempo de la barra', color: 'var(--ink-2)', kind: 'arrow' },
          ]}
        />
      </div>
    </Widget>
  );
}
