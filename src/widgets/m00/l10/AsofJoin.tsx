import { useState } from 'react';
import { Widget, ControlGroup, Segmented, Toggle, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { num, r2, useElementWidth, useNarrow } from './lib';

/*
  Interactivo 4 de m00-l10: merge_asof paso a paso.
  Pregunta: ¿qué cotización le corresponde a cada operación y cuándo esa cotización es información del futuro?
  El lector cambia direction, tolerance y allow_exact_matches, y añade un retraso de llegada a las cotizaciones.
  Si une por la hora de la bolsa en lugar de por la hora de llegada, algunas uniones «hacia atrás» usan cotizaciones
  que todavía no habían llegado: la fuga sutil de los datos publicados con retraso.
*/

type Dir = 'backward' | 'forward' | 'nearest';
const QUOTES: [number, number][] = [
  [1.0, 10.0],
  [4.0, 10.02],
  [9.0, 10.05],
  [15.5, 10.01],
  [16.0, 10.03],
  [24.0, 10.08],
];
const TRADES = [0.5, 4.0, 6.2, 12.0, 15.8, 23.0, 29.0];
const TMAX = 30;
const C_Q = 'var(--viz-3)';
const C_T = 'var(--viz-1)';
const C_OK = 'var(--viz-1)';
const C_LEAK = 'var(--viz-8)';

interface Match {
  j: number; // índice de la cotización, −1 si no hay
}

function asof(left: number[], right: number[], dir: Dir, exact: boolean, tol: number | null): Match[] {
  return left.map((t) => {
    let jb = -1;
    for (let j = 0; j < right.length; j++) if (exact ? right[j] <= t : right[j] < t) jb = j;
    let jf = -1;
    for (let j = right.length - 1; j >= 0; j--) if (exact ? right[j] >= t : right[j] > t) jf = j;
    if (tol !== null) {
      if (jb >= 0 && t - right[jb] > tol) jb = -1;
      if (jf >= 0 && right[jf] - t > tol) jf = -1;
    }
    if (dir === 'backward') return { j: jb };
    if (dir === 'forward') return { j: jf };
    if (jb < 0) return { j: jf };
    if (jf < 0) return { j: jb };
    return { j: right[jf] - t < t - right[jb] ? jf : jb };
  });
}

export default function AsofJoin({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [dir, setDir] = useState<Dir>('backward');
  const [exact, setExact] = useState(true);
  const [useTol, setUseTol] = useState(false);
  const [tol, setTol] = useState(3);
  const [lag, setLag] = useState(0.75);
  const [byArrival, setByArrival] = useState(false);
  const [ref, W] = useElementWidth<HTMLDivElement>();
  const narrow = useNarrow();

  const arrival = QUOTES.map(([t]) => t + lag);
  const onTimes = byArrival ? arrival : QUOTES.map(([t]) => t);
  const matches = asof(TRADES, onTimes, dir, exact, useTol ? tol : null);
  const isFuture = (i: number) => matches[i].j >= 0 && arrival[matches[i].j] > TRADES[i] + 1e-9;
  const nMatched = matches.filter((m) => m.j >= 0).length;
  const nFuture = TRADES.filter((_, i) => isFuture(i)).length;
  const ages = TRADES.map((t, i) => (matches[i].j >= 0 ? t - arrival[matches[i].j] : NaN)).filter((v) => Number.isFinite(v) && v >= 0);

  /* ------------------------------ geometría ------------------------------ */
  const ML = narrow ? 14 : 20;
  const MR = narrow ? 14 : 20;
  const pw = Math.max(240, W - ML - MR);
  const X = (t: number) => ML + (t / TMAX) * pw;
  const fs = narrow ? 10.5 : 11.5;
  const yQ = 40;
  const yT = narrow ? 150 : 170;
  const yAx = yT + 46;
  const H = yAx + 22;

  const tolStr = useTol ? `, tolerance=pd.Timedelta("${num(tol, 1)}s")` : '';
  const exStr = exact ? '' : ', allow_exact_matches=False';
  const code = `pd.merge_asof(trades, quotes, on="${byArrival ? 't_llegada' : 't_bolsa'}", direction="${dir}"${tolStr}${exStr})`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setDir('backward');
        setExact(true);
        setUseTol(false);
        setTol(3);
        setLag(0.75);
        setByArrival(false);
      }}
      hint={en ? 'Each line joins a trade to the quote assigned by merge_asof. Red lines use a quote that had not arrived yet.' : 'Cada línea une una operación con la cotización que le asigna merge_asof. En rojo, las que usan una cotización que aún no había llegado.'}
      controls={
        <>
          <ControlGroup title="merge_asof">
            <Segmented
              label="`direction`"
              value={dir}
              onChange={setDir}
              options={[
                { value: 'backward', label: 'backward' },
                { value: 'forward', label: 'forward' },
                { value: 'nearest', label: 'nearest' },
              ]}
            />
            <Toggle label="`allow_exact_matches`" checked={exact} onChange={setExact} color={C_OK} />
            <Toggle label={en ? 'With `tolerance`' : 'Con `tolerance`'} checked={useTol} onChange={setUseTol} color={C_OK} />
            {useTol && <Slider label="tolerance (s)" value={tol} min={0.5} max={10} step={0.5} onChange={setTol} format={(v) => v.toFixed(1)} />}
          </ControlGroup>
          <ControlGroup title={en ? 'Arrival delay' : 'Retraso de llegada'}>
            <Slider label={en ? 'Quote arrival delay (s)' : 'Las cotizaciones llegan con (s)'} value={lag} min={0} max={3} step={0.25} onChange={setLag} color={C_Q} format={(v) => v.toFixed(2)} />
            <Toggle label={en ? 'Join by arrival time' : 'Unir por la hora de llegada'} checked={byArrival} onChange={setByArrival} color={C_Q} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Trades with a quote' : 'Operaciones con cotización'} value={`${nMatched} ${en ? 'of' : 'de'} ${TRADES.length}`} />
          <Readout label={en ? 'Use a quote not yet received' : 'Usan una cotización aún no recibida'} value={String(nFuture)} color={nFuture ? C_LEAK : undefined} emphasis />
          <Readout label={en ? 'Mean age of quote used' : 'Antigüedad media de la cotización usada'} value={ages.length ? `${num(ages.reduce((a, b) => a + b, 0) / ages.length, 2)} s` : '·'} />
          <Callout tone={nFuture ? 'warn' : 'good'}>
            <RichText
              text={
                dir !== 'backward' && nFuture
                  ? (en ? `With \`direction="${dir}"\` the join looks forward: useful for comparing with a later price during evaluation, unacceptable for constructing a feature.` : `Con \`direction="${dir}"\` la unión mira hacia delante: perfecta para comparar con el precio posterior (al evaluar), inaceptable para construir una característica.`)
                  : nFuture
                    ? (en ? 'A backward join by exchange time: quotes arrive late and some trades use one not yet in your system. Join by arrival time.' : 'Unión hacia atrás, pero por la hora de la bolsa: las cotizaciones llegan tarde y algunas operaciones usan una que aún no estaba en tu sistema. Une por la hora de llegada.')
                    : (en ? 'Each trade uses the latest quote available at its time. Unmatched trades (NaN) are honest: nothing was available or it was too old.' : 'Cada operación usa la última cotización disponible en su instante. Las que quedan sin pareja (NaN) son honestas: no había nada, o era demasiado antiguo.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.35rem', minWidth: 0 }}>
        <code style={{ fontSize: '0.88em', overflowWrap: 'anywhere' }}>{code}</code>
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${r2(W)} ${r2(H)}`} width="100%" style={{ display: 'block' }} role="img" aria-label={en ? 'Trades joined to quotes on a timeline' : 'Operaciones unidas con cotizaciones en una línea de tiempo'}>
          <text x={ML} y={yQ - 24} fontSize={fs} fontWeight={600} fill="var(--ink-2)">
            {en ? 'quotes (right): exchange time ○ → arrival time ●' : 'cotizaciones (right): hora de bolsa ○ → hora de llegada ●'}
          </text>
          <text x={ML} y={yT + 32} fontSize={fs} fontWeight={600} fill="var(--ink-2)">
            {en ? 'trades (left)' : 'operaciones (left)'}
          </text>
          <line x1={ML} x2={ML + pw} y1={yQ} y2={yQ} stroke="var(--line)" strokeWidth={1} />
          <line x1={ML} x2={ML + pw} y1={yT} y2={yT} stroke="var(--line)" strokeWidth={1} />
          {/* tolerancia: ventana detrás (o delante) de cada operación */}
          {useTol &&
            TRADES.map((t, i) => {
              const a = dir === 'forward' ? t : t - tol;
              const b = dir === 'backward' ? t : t + tol;
              return <rect key={`tol${i}`} x={r2(X(Math.max(0, a)))} y={yT - 7} width={r2(X(Math.min(TMAX, b)) - X(Math.max(0, a)))} height={14} rx={3} fill={C_T} opacity={0.1} />;
            })}
          {/* uniones */}
          {TRADES.map((t, i) => {
            const j = matches[i].j;
            if (j < 0) return null;
            const fut = isFuture(i);
            return <line key={`m${i}`} x1={r2(X(t))} y1={yT - 6} x2={r2(X(onTimes[j]))} y2={yQ + 6} stroke={fut ? C_LEAK : C_OK} strokeWidth={fut ? 2.2 : 1.6} opacity={0.85} />;
          })}
          {/* cotizaciones */}
          {QUOTES.map(([t, bid], j) => (
            <g key={`q${j}`}>
              {lag > 0 && <line x1={r2(X(t))} x2={r2(X(arrival[j]))} y1={yQ} y2={yQ} stroke={C_Q} strokeWidth={2} opacity={0.6} />}
              <circle cx={r2(X(t))} cy={yQ} r={4} fill="var(--viz-surface)" stroke={C_Q} strokeWidth={1.5} />
              <circle cx={r2(X(arrival[j]))} cy={yQ} r={5} fill={C_Q} />
              {(!narrow || j % 2 === 0 || j === 3) && (
                <text x={r2(X(arrival[j]) + (j === 3 ? -6 : 0))} y={yQ - (j === 4 ? 8 : 10)} textAnchor={j === 3 ? 'end' : j === 4 ? 'start' : 'middle'} fontSize={fs - 1} fill="var(--ink-2)" fontFamily="var(--font-mono)">
                  {bid.toFixed(2)}
                </text>
              )}
            </g>
          ))}
          {/* operaciones */}
          {TRADES.map((t, i) => {
            const j = matches[i].j;
            return (
              <g key={`t${i}`}>
                <rect x={r2(X(t) - 4.5)} y={yT - 4.5} width={9} height={9} fill={j < 0 ? 'var(--viz-surface)' : C_T} stroke={j < 0 ? 'var(--ink-3)' : C_T} strokeWidth={1.5} transform={`rotate(45 ${r2(X(t))} ${yT})`} />
                <text x={r2(X(t) + (narrow && i === 2 ? -1 : 0))} y={yT + 16} textAnchor={narrow && i === 2 ? 'start' : 'middle'} fontSize={fs - 1} fill={j < 0 ? 'var(--ink-3)' : isFuture(i) ? C_LEAK : 'var(--ink-2)'} fontFamily="var(--font-mono)" fontWeight={isFuture(i) ? 700 : 400}>
                  {j < 0 ? 'NaN' : QUOTES[j][1].toFixed(2)}
                </text>
              </g>
            );
          })}
          {/* eje */}
          <line x1={ML} x2={ML + pw} y1={yAx} y2={yAx} stroke="var(--viz-axis)" strokeWidth={1} />
          {[0, 5, 10, 15, 20, 25, 30].map((s) => (
            <g key={s}>
              <line x1={r2(X(s))} x2={r2(X(s))} y1={yAx} y2={yAx + 4} stroke="var(--viz-axis)" strokeWidth={1} />
              <text x={r2(X(s))} y={yAx + 15} textAnchor="middle" fontSize={fs - 1} fill="var(--viz-text)">
                {`${s} s`}
              </text>
            </g>
          ))}
        </svg>
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={[
              { label: en ? 'trade (assigned bid below)' : 'operación (con su bid asignado debajo)', color: C_T, kind: 'dot' },
              { label: en ? 'quote' : 'cotización', color: C_Q, kind: 'dot' },
              { label: en ? 'valid join' : 'unión válida', color: C_OK, kind: 'line' },
              { label: en ? 'join using future information' : 'unión con información futura', color: C_LEAK, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
