import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Readout, Callout, RichText, LineChart, Legend, Player, useStepper, useWidth, useNarrow, rng, r2 } from '@/widgets/kit';
import { f32SetBits, exponent2, sci } from './lib';

/*
  Interactivo 2 de m09-l02: carrera de sumas.
  Pregunta: ¿cómo crece el error de una suma larga en float32 según el algoritmo y los datos?
  Se suman los n primeros de 10⁶ valores float32 (n de 10 a 10⁶) con suma recursiva, por pares y de Kahan,
  emulando float32 con Math.fround tras cada operación (que da el redondeo correcto de float32, porque el
  double tiene más de 2·24 + 2 bits). La referencia es la suma en double, que aquí es EXACTA: los datos son
  múltiplos de 2⁻²⁴ (o de 2⁻⁴⁸ en «uno grande») y la suma cabe en 53 bits. La gráfica log-log enseña el error
  relativo a Σ|xᵢ| junto a las cotas de peor caso: (n−1)u, ⌈log₂ n⌉u y 2u. El zoom muestra en bits el último
  paso de Kahan: los bits de y que t = fl(s + y) no puede guardar reaparecen, con el signo cambiado, en c.
*/

type Dist = 'unif' | 'alt' | 'desc' | 'asc' | 'big';
const DIST_LABEL: Record<Dist, string> = {
  unif: 'uniformes en [0, 1)',
  alt: 'signos alternos',
  desc: 'de mayor a menor',
  asc: 'de menor a mayor',
  big: 'un 1 y muchos diminutos',
};
const EN_DIST: Record<Dist, string> = { unif: 'uniform in [0, 1)', alt: 'alternating signs', desc: 'largest to smallest', asc: 'smallest to largest', big: 'one 1 and many tiny values' };
const N = 1_000_000;
const CHECKS = Array.from({ length: 21 }, (_, j) => Math.round(10 ** (1 + 0.25 * j)));
const U = 2 ** -24;
const F = Math.fround;
const FLOOR = 1e-12;

const C_REC = 'var(--viz-8)';
const C_PAIR = 'var(--viz-1)';
const C_KAHAN = 'var(--viz-3)';

function makeBase(dist: Dist): Float64Array {
  const r = rng(7);
  const x = new Float64Array(N);
  for (let i = 0; i < N; i++) x[i] = Math.floor(r.uniform() * 2 ** 24) / 2 ** 24;
  if (dist === 'alt') for (let i = 1; i < N; i += 2) x[i] = -x[i];
  if (dist === 'big') {
    for (let i = 1; i < N; i++) x[i] = x[i] / 2 ** 24; // múltiplos de 2⁻⁴⁸ en [0, 2⁻²⁴)
    x[0] = 1;
  }
  return x;
}

function pairwise(x: Float64Array, a: number, b: number): number {
  const n = b - a;
  if (n === 1) return x[a];
  if (n === 2) return F(x[a] + x[a + 1]);
  const m = a + (n >> 1);
  return F(pairwise(x, a, m) + pairwise(x, m, b));
}

interface Step {
  s: number;
  y: number;
  t: number;
  c: number;
}
interface Row {
  n: number;
  rec: number;
  pair: number;
  kahan: number;
  exact: number;
  abs: number;
  step: Step;
}

function compute(dist: Dist): Row[] {
  const base = makeBase(dist);
  const rows: Row[] = [];
  for (const n of CHECKS) {
    let x = base.subarray(0, n);
    if (dist === 'desc' || dist === 'asc') {
      x = Float64Array.from(x).sort();
      if (dist === 'desc') x.reverse();
    }
    let rec = 0;
    let s = 0;
    let c = 0;
    let exact = 0;
    let abs = 0;
    let step: Step = { s: 0, y: 0, t: 0, c: 0 };
    for (let i = 0; i < n; i++) {
      const xi = x[i];
      rec = F(rec + xi);
      const y = F(xi - c);
      const t = F(s + y);
      const cNew = F(F(t - s) - y);
      if (i === n - 1) step = { s, y, t, c: cNew };
      c = cNew;
      s = t;
      exact += xi; // exacto: ver el comentario de cabecera
      abs += Math.abs(xi);
    }
    rows.push({ n, rec, pair: pairwise(x, 0, n), kahan: s, exact, abs, step });
  }
  return rows;
}

const relErr = (v: number, r: Row) => Math.abs(v - r.exact) / r.abs;
const gamma = (k: number) => (k * U) / (1 - k * U);

/** Fila de bits alineada por exponente: una casilla por potencia de 2, de hi (izquierda) a lo (derecha). */
function BitRow({ label, value, hi, lo, cell, ch, color, cut, y, lw }: { label: string; value: number; hi: number; lo: number; cell: number; ch: number; color: string; cut: number; y: number; lw: number }) {
  const set = new Set(f32SetBits(value));
  const cols = hi - lo + 1;
  return (
    <g>
      <text x={lw - 6} y={r2(y + ch / 2 + 4)} textAnchor="end" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
        {label}
      </text>
      {Array.from({ length: cols }, (_, j) => {
        const k = hi - j;
        const on = set.has(k);
        return (
          <rect
            key={j}
            x={r2(lw + j * cell + 0.5)}
            y={r2(y + 0.5)}
            width={r2(Math.max(1, cell - 1))}
            height={r2(ch - 1)}
            rx={1.5}
            fill={on ? color : 'transparent'}
            stroke={k < cut ? 'var(--line)' : 'var(--line-strong)'}
            strokeWidth={0.75}
            opacity={on ? 1 : 0.8}
          />
        );
      })}
    </g>
  );
}

function KahanZoom({ step, narrow, english }: { step: Step; narrow: boolean; english: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const negC = -step.c;
  const vals = [step.s, step.y, step.t, negC].filter((v) => v !== 0);
  const hi = Math.max(...vals.map((v) => exponent2(v)));
  const lo = Math.min(...vals.map((v) => exponent2(v) - 23));
  const cols = Math.max(1, hi - lo + 1);
  const lw = narrow ? 30 : 104;
  const cell = Math.max(2, Math.min(14, (width - lw - 4) / cols));
  const ch = Math.max(cell, 12);
  const cut = step.t !== 0 ? exponent2(step.t) - 23 : lo; // último bit que t puede guardar
  const rowH = ch + 5;
  const H = 4 * rowH;
  const xCut = lw + (hi - cut + 1) * cell;
  const labels = narrow ? ['s', 'y', 't', '−c'] : [english ? 's (accumulated)' : 's (acumulada)', 'y = xₙ − c', 't = fl(s + y)', english ? '−c (recovered)' : '−c (recuperado)'];
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg viewBox={`0 0 ${r2(width)} ${r2(H)}`} width="100%" height={r2(H)} style={{ display: 'block' }} role="img" aria-label={english ? 'Bits of the final Kahan summation step' : 'Bits del último paso de la suma de Kahan'}>
        {cut > lo && <rect x={r2(xCut)} y={0} width={r2(Math.max(0, (cut - lo) * cell))} height={r2(H)} fill="var(--viz-8)" opacity={0.07} />}
        <BitRow label={labels[0]} value={step.s} hi={hi} lo={lo} cell={cell} ch={ch} color="var(--ink-2)" cut={cut} y={0} lw={lw} />
        <BitRow label={labels[1]} value={step.y} hi={hi} lo={lo} cell={cell} ch={ch} color={C_PAIR} cut={cut} y={rowH} lw={lw} />
        <BitRow label={labels[2]} value={step.t} hi={hi} lo={lo} cell={cell} ch={ch} color="var(--ink)" cut={cut} y={2 * rowH} lw={lw} />
        <BitRow label={labels[3]} value={negC} hi={hi} lo={lo} cell={cell} ch={ch} color={C_KAHAN} cut={cut} y={3 * rowH} lw={lw} />
      </svg>
      <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
        {narrow ? (english ? 's: accumulated sum; y = xₙ − c; t = fl(s + y); −c: recovered bits. ' : 's: suma acumulada; y = xₙ − c; t = fl(s + y); −c: lo recuperado. ') : ''}
        {english ? 'The shaded region is below the last bit of t: what falls there is lost in t and reappears in −c.' : 'La zona sombreada está por debajo del último bit de t: lo que cae ahí se pierde en t y reaparece en −c.'}
      </div>
    </div>
  );
}

export default function SummationRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [dist, setDist] = useState<Dist>('unif');
  const [rows, setRows] = useState<Row[] | null>(null);
  const stepper = useStepper(CHECKS.length, { interval: 450, startAtEnd: true });
  const narrow = useNarrow();

  useEffect(() => {
    // el cálculo (unos 2·10⁶ sumandos por método) se hace solo en el navegador, no en el renderizado del servidor
    setRows(null);
    const id = setTimeout(() => setRows(compute(dist)), 30);
    return () => clearTimeout(id);
  }, [dist]);

  const j = stepper.step;
  const series = useMemo(() => {
    if (!rows) return [];
    const upto = rows.slice(0, j + 1);
    const pts = (f: (r: Row) => number) => upto.map((r) => [r.n, Math.max(f(r), FLOOR)] as [number, number]);
    const bound = (f: (n: number) => number) => CHECKS.map((n) => [n, Math.min(f(n), 1)] as [number, number]);
    return [
      { name: english ? 'recursive' : 'recursiva', points: pts((r) => relErr(r.rec, r)), color: C_REC },
      { name: english ? 'pairwise' : 'por pares', points: pts((r) => relErr(r.pair, r)), color: C_PAIR },
      { name: 'Kahan', points: pts((r) => relErr(r.kahan, r)), color: C_KAHAN },
      { name: english ? 'bound γₙ₋₁' : 'cota γₙ₋₁', points: bound((n) => gamma(n - 1)), color: C_REC, dashed: true },
      { name: english ? 'bound γ⌈log₂ n⌉' : 'cota γ⌈log₂ n⌉', points: bound((n) => gamma(Math.ceil(Math.log2(n)))), color: C_PAIR, dashed: true },
      { name: english ? 'bound 2u' : 'cota 2u', points: bound(() => 2 * U), color: C_KAHAN, dashed: true },
    ];
  }, [rows, j, english]);

  const row = rows?.[j];
  const status = (() => {
    if (!row) return null;
    const er = relErr(row.rec, row);
    const ek = relErr(row.kahan, row);
    if (dist === 'big' && row.n >= 100)
      return { tone: 'warn' as const, text: english ? `Stagnation: each addend is less than half a float32 spacing at 1, so $\\operatorname{fl}(s + x_i) = s$ and the recursive sum stays at ${sci(row.rec, 6)}. Kahan stores what is lost in $c$.` : `Estancamiento: cada sumando es menor que media separación de float32 en 1, así que $\\operatorname{fl}(s + x_i) = s$ y la suma recursiva se queda en ${sci(row.rec, 6)}. Kahan guarda en $c$ lo que se pierde.` };
    if (er > 100 * ek && ek > 0) return { tone: 'info' as const, text: english ? `With $n = ${row.n.toLocaleString('en-US')}$ recursive summation has ${Math.round(er / ek)} times Kahan's error.` : `Con $n = ${row.n.toLocaleString('es-ES')}$ la suma recursiva tiene ${Math.round(er / ek)} veces el error de Kahan.` };
    return null;
  })();

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setDist('unif');
        stepper.setPlaying(false);
        stepper.setStep(CHECKS.length - 1);
      }}
      hint={english ? 'Press play to see n grow. Change the data: which algorithm is affected by order? Below is the last Kahan step in bits.' : 'Pulsa reproducir para ver crecer n. Cambia los datos: ¿qué algoritmo nota el orden y cuál no? Debajo, el último paso de Kahan en bits.'}
      controls={
        <>
          <Select<Dist>
            label={english ? 'Data (float32)' : 'Datos (float32)'}
            value={dist}
            options={(Object.keys(DIST_LABEL) as Dist[]).map((d) => ({ value: d, label: english ? EN_DIST[d] : DIST_LABEL[d] }))}
            onChange={(d) => setDist(d)}
          />
          <Player locale={locale} stepper={stepper} label={(s) => `n = ${CHECKS[s].toLocaleString(english ? 'en-US' : 'es-ES')}`} />
        </>
      }
      readouts={
        row ? (
          <>
            <Readout label={english ? '$n$ addends' : '$n$ sumandos'} value={row.n.toLocaleString(english ? 'en-US' : 'es-ES')} />
            <Readout label={english ? 'Exact sum' : 'Suma exacta'} value={sci(row.exact, 8)} />
            <Readout label={english ? 'Relative error, recursive' : 'Error relativo, recursiva'} value={sci(relErr(row.rec, row), 1)} color={C_REC} emphasis />
            <Readout label={english ? 'Relative error, pairwise' : 'Error relativo, por pares'} value={sci(relErr(row.pair, row), 1)} color={C_PAIR} />
            <Readout label={english ? 'Relative error, Kahan' : 'Error relativo, Kahan'} value={sci(relErr(row.kahan, row), 1)} color={C_KAHAN} />
            {status && (
              <Callout tone={status.tone}>
                <RichText text={status.text} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label={english ? 'Status' : 'Estado'} value={english ? 'summing 10⁶ values…' : 'sumando 10⁶ valores…'} />
        )
      }
    >
      <div style={{ minWidth: 0 }}>
        <LineChart
          height={narrow ? 260 : 320}
          marker={row ? row.n : undefined}
          endDots={false}
          series={series.length ? series : [{ name: english ? 'calculating' : 'calculando', points: [[10, FLOOR]] }]}
          x={{ label: english ? 'n (number of addends)' : 'n (número de sumandos)', log: true, domain: [10, N] }}
          y={{ label: '|ŝ − s| / Σ|xᵢ|', log: true, domain: [FLOOR, 1] }}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.25rem 0.2rem' }}>
        <RichText text={english ? 'Zoom: the last Kahan step, bit by bit (each box is a power of 2; filled boxes are 1)' : 'Zoom: el último paso de Kahan, bit a bit (cada casilla es una potencia de 2; las llenas valen 1)'} />
      </div>
      {row ? <KahanZoom step={row.step} narrow={narrow} english={english} /> : <div style={{ height: 90 }} />}
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: english ? 'measured' : 'medido', color: 'var(--ink-2)', kind: 'line' },
            { label: english ? 'worst-case bound (same color)' : 'cota de peor caso (mismo color)', color: 'var(--ink-2)', kind: 'dash' },
            { label: english ? 'zero error is drawn at $10^{-12}$' : 'error 0 se dibuja en $10^{-12}$', color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
