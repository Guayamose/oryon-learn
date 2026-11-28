import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { euclidVariant, binaryVariant, collatz, lexPath } from './lib';

/*
  Interactivo 4 de m01-l08: funciones de variante frente a Collatz.
  Pregunta: ¿qué aspecto tiene una demostración de terminación y qué pasa cuando no se conoce ninguna?
  El lector compara el valor de la variante a lo largo de las iteraciones de varios bucles: Euclides (el resto, que al
  menos se divide por dos cada dos pasos), la búsqueda binaria (hi − lo, que se divide por dos en cada paso), un bucle
  sobre (x, y) que solo termina por el orden lexicográfico (x + y sube a veces; el par siempre baja) y la trayectoria de
  Collatz, que sube y baja sin que nadie sepa demostrar que siempre llega a 1. Los tramos que suben se pintan en rojo.
*/

type Mode = 'euclid' | 'binary' | 'lex' | 'collatz';
const DOWN = 'var(--viz-3)';
const UP = 'var(--viz-8)';
const REF = 'var(--ink-2)';
const XCOL = 'var(--viz-2)';
const YCOL = 'var(--viz-1)';

function niceLogTicks(lo: number, hi: number) {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(Math.max(lo, 1))); e <= Math.ceil(Math.log10(hi)); e++) out.push(10 ** e);
  return out.filter((t) => t >= lo * 0.999 && t <= hi * 1.001);
}
function niceLinTicks(hi: number) {
  const raw = hi / 4;
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? p * 10;
  const out: number[] = [];
  for (let t = 0; t <= hi * 1.0001; t += step) out.push(Math.round(t));
  return out;
}
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** Números grandes como m·10ᵉ (10ᵉ si m = 1); por debajo de cien mil, el entero tal cual. */
const fmtTick = (v: number) => {
  if (v < 1e5) return num(v, 0);
  const e = Math.floor(Math.log10(v) + 1e-9);
  const m = Math.round((v / 10 ** e) * 100) / 100;
  const pow = `10${String(e).split('').map((c) => SUP[c]).join('')}`;
  return m === 1 ? pow : `${m}·${pow}`;
};
/** Lo mismo en LaTeX, para los textos con fórmulas. */
const fmtTex = (v: number) => {
  if (v < 1e6) return num(v, 0);
  const e = Math.floor(Math.log10(v) + 1e-9);
  const m = Math.round((v / 10 ** e) * 100) / 100;
  return m === 1 ? `10^{${e}}` : `${m} \\cdot 10^{${e}}`;
};

/** Serie V_0, V_1, ... con los tramos que suben en rojo; ref opcional (cota teórica) en discontinua. */
function SeriesChart({ values, log, reference, width, height, yLabel, locale }: { values: number[]; log: boolean; reference?: number[]; width: number; height: number; yLabel: string; locale: Locale }) {
  const ml = 46;
  const mr = 10;
  const mt = 22;
  const mb = 30;
  const n = values.length;
  const all = [...values, ...(reference ?? [])].filter((v) => v > 0 || !log);
  const vmax = Math.max(1, ...all);
  const vmin = log ? Math.max(0.5, Math.min(...values.filter((v) => v > 0), ...(reference ?? []).filter((v) => v > 0))) : 0;
  const lo = log ? vmin / (values.some((v) => v <= 0) ? 5 : 1.6) : 0;
  const hi = log ? vmax * 1.6 : vmax * 1.08;
  const X = (k: number) => r2(ml + (n <= 1 ? 0 : (k / (n - 1)) * (width - ml - mr)));
  const Y = (v: number) => {
    if (log) {
      if (v <= 0) return height - mb;
      const vv = Math.max(v, lo);
      return r2(mt + (1 - (Math.log(vv) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * (height - mt - mb));
    }
    return r2(mt + (1 - (v - lo) / (hi - lo)) * (height - mt - mb));
  };
  const yTicks = log ? niceLogTicks(lo, hi) : niceLinTicks(vmax);
  const xStep = n <= 12 ? 1 : n <= 30 ? 5 : n <= 80 ? 10 : n <= 200 ? 25 : 100;
  const xTicks: number[] = [];
  for (let k = 0; k < n; k += xStep) xTicks.push(k);
  const r = n > 60 ? 1.6 : 3;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={locale === 'en' ? 'Candidate variant value at each iteration' : 'Valor de la candidata a variante en cada iteración'} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={ml} x2={width - mr} y1={Y(t)} y2={Y(t)} stroke="var(--viz-grid)" />
          <text x={ml - 5} y={Y(t)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--viz-text)">
            {fmtTick(t)}
          </text>
        </g>
      ))}
      {xTicks.map((k) => (
        <text key={k} x={X(k)} y={height - mb + 14} textAnchor="middle" fontSize={10} fill="var(--viz-text)">
          {k}
        </text>
      ))}
      <text x={width - mr} y={height - 3} textAnchor="end" fontSize={10} fill="var(--ink-2)">
        {locale === 'en' ? 'iteration k' : 'iteración k'}
      </text>
      <text x={4} y={4} fontSize={10} fill="var(--ink-2)" dominantBaseline="hanging">
        {yLabel}
      </text>
      <line x1={ml} x2={width - mr} y1={height - mb} y2={height - mb} stroke="var(--viz-axis)" />
      {log && values.some((v) => v <= 0) && (
        <text x={ml - 5} y={height - mb} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--viz-text)">
          0
        </text>
      )}
      {reference && (
        <polyline
          points={reference.map((v, k) => `${X(k)},${Y(v)}`).join(' ')}
          fill="none"
          stroke={REF}
          strokeWidth={1.25}
          strokeDasharray="5 4"
        />
      )}
      {values.slice(1).map((v, k) => {
        const up = v > values[k];
        return <line key={k} x1={X(k)} y1={Y(values[k])} x2={X(k + 1)} y2={Y(v)} stroke={up ? UP : DOWN} strokeWidth={up ? 2.25 : 1.75} />;
      })}
      {values.map((v, k) => (
        <circle key={k} cx={X(k)} cy={Y(v)} r={r} fill={k > 0 && v > values[k - 1] ? UP : DOWN} />
      ))}
    </svg>
  );
}

export default function VariantPlot({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('euclid');
  const [ea, setEa] = useState(987);
  const [eb, setEb] = useState(610);
  const [bexp, setBexp] = useState(6);
  const [bfrac, setBfrac] = useState(0.37);
  const [cn, setCn] = useState(27);
  const [log, setLog] = useState(true);
  const [lx, setLx] = useState(4);
  const [lymax, setLymax] = useState(8);
  const [seed, setSeed] = useState(7);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();
  const W = Math.max(260, width);

  const nBin = Math.round(10 ** bexp);
  const series = useMemo(() => {
    if (mode === 'euclid') return euclidVariant(Math.max(ea, eb), Math.min(ea, eb));
    if (mode === 'binary') return binaryVariant(nBin, Math.floor(bfrac * nBin));
    if (mode === 'collatz') return collatz(cn);
    return [];
  }, [mode, ea, eb, nBin, bfrac, cn]);
  const path = useMemo(() => (mode === 'lex' ? lexPath(lx, 3, lymax, seed) : []), [mode, lx, lymax, seed]);

  const reference = useMemo(() => {
    if (mode === 'binary') return series.map((_, k) => nBin / 2 ** k).filter((v) => v >= 0.5);
    if (mode === 'euclid') return series.map((_, k) => Math.min(ea, eb) / 2 ** Math.floor(k / 2));
    return undefined;
  }, [mode, series, nBin, ea, eb]);

  const ups = series.slice(1).filter((v, k) => v > series[k]).length;
  const sums = path.map(([x, y]) => x + y);
  const sumUps = sums.slice(1).filter((v, k) => v > sums[k]).length;
  const xOnlyStalls = path.slice(1).filter(([x], k) => x === path[k][0]).length;

  const H = narrow ? 230 : 280;

  let info: { tone: 'good' | 'warn' | 'info'; text: string };
  if (mode === 'euclid')
    info = {
      tone: 'good',
      text: `El resto baja en cada paso y nunca es negativo: ${series.length - 1} divisiones. La cota discontinua es $b/2^{\\lfloor k/2 \\rfloor}$: cada dos pasos el resto, al menos, se divide por dos.`,
    };
  else if (mode === 'binary')
    info = { tone: 'good', text: `$\\mathit{hi} - \\mathit{lo}$ se divide por dos (o algo más) en cada paso: ${series.length - 1} iteraciones para $n = ${fmtTex(nBin)}$, frente a $\\lceil\\log_2(n + 1)\\rceil = ${Math.ceil(Math.log2(nBin + 1))}$.` };
  else if (mode === 'collatz')
    info = {
      tone: 'warn',
      text: `$n$ no es una variante: sube ${ups} veces y llega hasta ${num(Math.max(...series), 0)}. Tampoco se conoce ninguna otra: que la trayectoria llegue siempre a 1 es la conjetura de Collatz.`,
    };
  else
    info = {
      tone: 'good',
      text: `$x + y$ subió ${sumUps} veces y $x$ se quedó quieto en ${xOnlyStalls} pasos: ninguno de los dos es variante. El par $(x, y)$ baja en el orden lexicográfico en los ${path.length - 1} pasos, y ese orden está bien fundado.`,
    };

  if (en) {
    if (mode === 'euclid') info = { tone: 'good', text: `The remainder decreases at each step and is never negative: ${series.length - 1} divisions. The dashed bound is $b/2^{\\lfloor k/2 \\rfloor}$: the remainder is at least halved every two steps.` };
    else if (mode === 'binary') info = { tone: 'good', text: `$\\mathit{hi} - \\mathit{lo}$ is at least halved at each step: ${series.length - 1} iterations for $n = ${fmtTex(nBin)}$, compared with $\\lceil\\log_2(n + 1)\\rceil = ${Math.ceil(Math.log2(nBin + 1))}$.` };
    else if (mode === 'collatz') info = { tone: 'warn', text: `$n$ is not a variant: it increases ${ups} times and reaches ${num(Math.max(...series), 0)}. No other variant is known either: the claim that every trajectory reaches 1 is the Collatz conjecture.` };
    else info = { tone: 'good', text: `$x + y$ increased ${sumUps} times and $x$ stayed constant for ${xOnlyStalls} steps: neither is a variant. The pair $(x, y)$ decreases in lexicographic order at all ${path.length - 1} steps, and that order is well founded.` };
  }
  // retícula del bucle lexicográfico
  const lexChart = () => {
    const ml = 34;
    const mr = 10;
    const mt = 12;
    const mb = 30;
    const ymax = Math.max(lymax, 3);
    const Hl = narrow ? 230 : 270;
    const X = (x: number) => r2(ml + (x / Math.max(lx, 1)) * (W - ml - mr));
    const Y = (y: number) => r2(mt + (1 - y / ymax) * (Hl - mt - mb));
    return (
      <svg width={W} height={Hl} viewBox={`0 0 ${W} ${Hl}`} role="img" aria-label={en ? 'Path of the pair (x, y) in the grid' : 'Camino del par (x, y) en la retícula'} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
        {Array.from({ length: lx + 1 }, (_, x) => (
          <g key={`x${x}`}>
            <line x1={X(x)} x2={X(x)} y1={Y(0)} y2={Y(ymax)} stroke="var(--viz-grid)" />
            <text x={X(x)} y={Hl - mb + 14} textAnchor="middle" fontSize={10} fill="var(--viz-text)">
              {x}
            </text>
          </g>
        ))}
        {Array.from({ length: ymax + 1 }, (_, y) => (
          <g key={`y${y}`}>
            <line x1={X(0)} x2={X(lx)} y1={Y(y)} y2={Y(y)} stroke="var(--viz-grid)" opacity={0.6} />
            {(ymax <= 10 || y % 2 === 0) && (
              <text x={ml - 6} y={Y(y)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--viz-text)">
                {y}
              </text>
            )}
          </g>
        ))}
        <text x={W - mr} y={Hl - 3} textAnchor="end" fontSize={10} fill="var(--ink-2)">
          x
        </text>
        <text x={4} y={mt} fontSize={10} fill="var(--ink-2)" dominantBaseline="middle">
          y
        </text>
        {path.slice(1).map(([x, y], k) => {
          const [px, py] = path[k];
          const jump = x < px;
          return (
            <line
              key={k}
              x1={X(px)}
              y1={Y(py)}
              x2={X(x)}
              y2={Y(y)}
              stroke={jump ? XCOL : YCOL}
              strokeWidth={jump ? 2 : 2.5}
              strokeDasharray={jump ? '5 3' : undefined}
              opacity={0.9}
            />
          );
        })}
        {path.map(([x, y], k) => (
          <circle key={k} cx={X(x)} cy={Y(y)} r={k === 0 || k === path.length - 1 ? 5 : 3} fill={k === 0 ? 'var(--ink)' : k === path.length - 1 ? 'var(--viz-5)' : YCOL} />
        ))}
      </svg>
    );
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setMode('euclid');
        setEa(987);
        setEb(610);
        setBexp(6);
        setBfrac(0.37);
        setCn(27);
        setLog(true);
        setLx(4);
        setLymax(8);
        setSeed(7);
      }}
      hint={en ? 'Compare the four loops. In the first three the candidate decreases at each step; for Collatz, look for values of n with long trajectories.' : 'Compara los cuatro bucles. En los tres primeros la candidata baja en cada paso; en Collatz busca valores de n con trayectorias largas.'}
      controls={
        <>
          <Segmented
            label={en ? 'Loop' : 'Bucle'}
            value={mode}
            options={[
              { value: 'euclid', label: en ? 'Euclid' : 'Euclides' },
              { value: 'binary', label: en ? 'Binary' : 'Binaria' },
              { value: 'lex', label: en ? 'Lexicographic' : 'Lexicográfico' },
              { value: 'collatz', label: 'Collatz' },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          {mode === 'euclid' && (
            <>
              <Slider label="$a$" value={ea} min={1} max={1000} step={1} onChange={setEa} format={(v) => String(v)} />
              <Slider label="$b$" value={eb} min={1} max={1000} step={1} onChange={setEb} format={(v) => String(v)} />
            </>
          )}
          {mode === 'binary' && (
            <>
              <Slider label={en ? 'Size $n$' : 'Tamaño $n$'} value={bexp} min={1} max={9} step={0.5} onChange={setBexp} format={() => fmtTick(nBin)} />
              <Slider label={en ? 'Position of $x$' : 'Posición de $x$'} value={bfrac} min={0} max={1} step={0.01} onChange={setBfrac} format={(v) => `${Math.round(v * 100)} %`} />
            </>
          )}
          {mode === 'collatz' && <Slider label={en ? 'Initial $n$' : '$n$ inicial'} value={cn} min={1} max={10000} step={1} onChange={setCn} format={(v) => String(v)} />}
          {mode === 'lex' && (
            <>
              <Slider label={en ? 'Initial $x$' : '$x$ inicial'} value={lx} min={1} max={8} step={1} onChange={setLx} format={(v) => String(v)} />
              <Slider label={en ? 'Maximum $y$ on a jump' : 'Máximo de $y$ al saltar'} value={lymax} min={2} max={16} step={1} onChange={setLymax} format={(v) => String(v)} />
              <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another run' : 'Otra ejecución'}</Button>
            </>
          )}
          {mode !== 'lex' && <Toggle label={en ? 'Logarithmic scale' : 'Escala logarítmica'} checked={log} onChange={setLog} />}
        </>
      }
      readouts={
        <>
          {mode !== 'lex' ? (
            <>
              <Readout label={en ? 'Iterations' : 'Iteraciones'} value={String(series.length - 1)} />
              <Readout label={en ? 'Steps increasing' : 'Pasos en que sube'} value={String(ups)} color={ups ? 'var(--danger-ink)' : 'var(--success-ink)'} emphasis />
              {mode === 'collatz' && <Readout label={en ? 'Maximum reached' : 'Máximo alcanzado'} value={num(Math.max(...series), 0)} />}
            </>
          ) : (
            <>
              <Readout label={en ? 'Iterations' : 'Iteraciones'} value={String(path.length - 1)} />
              <Readout label={en ? 'Steps where $x + y$ increases' : 'Pasos en que sube $x + y$'} value={String(sumUps)} color={sumUps ? 'var(--danger-ink)' : 'var(--success-ink)'} />
              <Readout label={en ? 'Steps where $(x, y)$ decreases' : 'Pasos en que baja $(x, y)$'} value={`${path.length - 1} ${en ? 'of' : 'de'} ${path.length - 1}`} color="var(--success-ink)" emphasis />
            </>
          )}
          <Callout tone={info.tone}>
            <RichText text={info.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        {mode === 'lex' ? (
          lexChart()
        ) : (
          <SeriesChart
            locale={locale}
            values={series}
            log={log}
            reference={reference}
            width={W}
            height={H}
            yLabel={mode === 'euclid' ? (en ? 'remainder b' : 'resto b') : mode === 'binary' ? 'hi − lo' : 'n'}
          />
        )}
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={
            mode === 'lex'
              ? [
                  { label: en ? '$y$ decreases' : 'baja $y$', color: YCOL, kind: 'line' },
                  { label: en ? '$x$ decreases and $y$ jumps to an arbitrary value' : 'baja $x$ y $y$ salta a un valor arbitrario', color: XCOL, kind: 'dash' },
                  { label: en ? 'start' : 'inicio', color: 'var(--ink)', kind: 'dot' },
                  { label: en ? 'end $(0, 0)$' : 'final $(0, 0)$', color: 'var(--viz-5)', kind: 'dot' },
                ]
              : [
                  { label: en ? 'decreasing step' : 'paso en que baja', color: DOWN, kind: 'line' },
                  { label: en ? 'increasing step' : 'paso en que sube', color: UP, kind: 'line' },
                  ...(reference ? [{ label: mode === 'binary' ? '$n/2^k$' : '$b/2^{\\lfloor k/2 \\rfloor}$', color: REF, kind: 'dash' as const }] : []),
                ]
          }
        />
      </div>
    </Widget>
  );
}
