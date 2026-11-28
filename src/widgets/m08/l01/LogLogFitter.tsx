import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, LineChart, Segmented, Slider, Toggle, Button, Readout, Callout, RichText, num, fmtTime, fmtCount, VIZ } from '@/widgets/kit';
import { fitLogLog, mulberry } from './lib';

/*
  Interactivo 3 de m08-l01: ajuste log-log de mediciones reales.
  Pregunta: ¿qué exponente tiene realmente una implementación y cuánto se parece al análisis?
  El lector ejecuta en su navegador cuatro tareas para tamaños en progresión geométrica (cada medición es el
  mínimo de tres series de repeticiones, para no medir el ruido). En escala log-log una ley de potencias es una
  recta de pendiente b; debajo, la pendiente local entre tamaños consecutivos delata los escalones de la jerarquía
  de memoria, que el modelo RAM no contempla.
*/

type FnKey = 'sum' | 'sort' | 'pairs' | 'chase';
interface Spec {
  label: string;
  name: string;
  color: string;
  model: string;
  sizes: number[];
  setup: (n: number) => unknown;
  run: (d: any) => number;
}

const pow2 = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => 2 ** (a + i));
const HOPS = 1 << 19;

const SPECS: Record<FnKey, Spec> = {
  sum: {
    label: 'Suma',
    name: 'suma',
    color: VIZ(1),
    model: 'lineal, b = 1',
    sizes: pow2(10, 22),
    setup: (n) => {
      const a = new Float64Array(n);
      for (let i = 0; i < n; i++) a[i] = i * 0.5;
      return a;
    },
    run: (a: Float64Array) => {
      let s = 0;
      for (let i = 0; i < a.length; i++) s += a[i];
      return s;
    },
  },
  sort: {
    label: 'Ordenación',
    name: 'ordenación',
    color: VIZ(7),
    model: 'n log n, b algo mayor que 1',
    sizes: pow2(10, 19),
    setup: (n) => {
      const r = mulberry(5);
      const a = new Float64Array(n);
      for (let i = 0; i < n; i++) a[i] = r();
      return a;
    },
    run: (a: Float64Array) => a.slice().sort()[0],
  },
  pairs: {
    label: 'Doble bucle',
    name: 'doble bucle',
    color: VIZ(2),
    model: 'cuadrático, b = 2',
    sizes: pow2(6, 12),
    setup: (n) => {
      const r = mulberry(9);
      const a = new Int32Array(n);
      for (let i = 0; i < n; i++) a[i] = Math.floor(r() * 1e6);
      return a;
    },
    run: (a: Int32Array) => {
      let c = 0;
      const n = a.length;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (a[i] + a[j] === 1234567) c++;
      return c;
    },
  },
  chase: {
    label: 'Acceso aleatorio',
    name: 'acceso aleatorio',
    color: VIZ(8),
    model: 'constante, b = 0',
    sizes: pow2(10, 23),
    setup: (n) => {
      // permutación de un solo ciclo (Sattolo): cada acceso depende del anterior y cae en un sitio imprevisible
      const r = mulberry(3);
      const a = new Uint32Array(n);
      for (let i = 0; i < n; i++) a[i] = i;
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(r() * i);
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
      }
      return a;
    },
    run: (a: Uint32Array) => {
      let p = 0;
      for (let k = 0; k < HOPS; k++) p = a[p];
      return p;
    },
  },
};
const ORDER: FnKey[] = ['sum', 'sort', 'pairs', 'chase'];
const nextTick = () => new Promise<void>((res) => setTimeout(res, 0));

let sink = 0; // impide que el motor elimine el cálculo medido

/** Tiempo por llamada: mínimo de 3 series, cada una con las repeticiones necesarias para pasar de 5 ms. */
function measure(spec: Spec, n: number): number {
  const d = spec.setup(n);
  sink += spec.run(d); // calentamiento
  let reps = 1;
  for (;;) {
    const t0 = performance.now();
    for (let r = 0; r < reps; r++) sink += spec.run(d);
    const dt = performance.now() - t0;
    if (dt >= 5 || reps >= 1 << 16) break;
    reps = Math.min(1 << 16, Math.max(reps * 2, Math.ceil((reps * 6) / Math.max(dt, 0.05))));
  }
  let best = Infinity;
  for (let s = 0; s < 3; s++) {
    const t0 = performance.now();
    for (let r = 0; r < reps; r++) sink += spec.run(d);
    best = Math.min(best, (performance.now() - t0) / reps / 1000);
  }
  return best;
}

type Data = Partial<Record<FnKey, { n: number; t: number }[]>>;

const ENGLISH_SPECS: Record<FnKey, { label: string; name: string; model: string }> = {
  sum: { label: 'Sum', name: 'sum', model: 'linear, b = 1' },
  sort: { label: 'Sorting', name: 'sorting', model: 'n log n, b slightly above 1' },
  pairs: { label: 'Nested loop', name: 'nested loop', model: 'quadratic, b = 2' },
  chase: { label: 'Random access', name: 'random access', model: 'constant, b = 0' },
};

export default function LogLogFitter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [fn, setFn] = useState<FnKey>('sort');
  const [data, setData] = useState<Data>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [kmin, setKmin] = useState(0); // se ignoran los primeros kmin tamaños en el ajuste
  const [ref, setRef] = useState(true);
  const alive = useRef(true);
  const token = useRef(0);

  useEffect(() => {
    alive.current = true;
    void run(['sort']);
    return () => {
      alive.current = false;
    };
  }, []);

  async function run(keys: FnKey[]) {
    const my = ++token.current;
    for (const k of keys) {
      const spec = SPECS[k];
      const pts: { n: number; t: number }[] = [];
      for (const n of spec.sizes) {
        if (!alive.current || token.current !== my) return;
        setBusy(`${english ? ENGLISH_SPECS[k].label : spec.label}: n = ${fmtCount(n)}`);
        await nextTick();
        pts.push({ n, t: measure(spec, n) });
        setData((d) => ({ ...d, [k]: [...pts] }));
      }
    }
    if (alive.current && token.current === my) setBusy(null);
  }

  const measured = ORDER.filter((k) => (data[k]?.length ?? 0) >= 1);
  const cur = data[fn] ?? [];
  const kmax = Math.max(0, Math.min(cur.length - 3, 8));
  const kk = Math.min(kmin, kmax);
  const fit = useMemo(() => fitLogLog(cur.slice(kk)), [cur, kk]);

  const slopes = cur.slice(1).map((p, i) => {
    const q = cur[i];
    return { n: Math.sqrt(p.n * q.n), s: Math.log(p.t / q.t) / Math.log(p.n / q.n) };
  });
  const sl = slopes.slice(kk);
  const dup = sl.length ? 2 ** (sl.reduce((s, v) => s + v.s, 0) / sl.length) : NaN;

  const series = measured.map((k) => ({ name: english ? ENGLISH_SPECS[k].name : SPECS[k].name, color: SPECS[k].color, points: (data[k] ?? []).map((p) => [p.n, p.t] as [number, number]) }));
  if (ref && cur.length >= 2) {
    const p0 = cur[0];
    const last = cur[cur.length - 1].n;
    const yTop = 4 * Math.max(...measured.flatMap((k) => (data[k] ?? []).map((p) => p.t)));
    for (const b of [1, 2]) {
      // la recta de referencia se corta donde sale por arriba de los datos, para no aplastarlos
      const end = Math.min(last, p0.n * (yTop / p0.t) ** (1 / b));
      series.push({ name: `${english ? 'slope' : 'pendiente'} ${b}`, color: b === 1 ? 'var(--ink-3)' : 'var(--ink-2)', points: [[p0.n, p0.t], [end, p0.t * (end / p0.n) ** b]] });
    }
  }
  const dashed = new Set(english ? ['slope 1', 'slope 2'] : ['pendiente 1', 'pendiente 2']);

  const chart = (
    <LineChart
      series={series.map((s) => ({ ...s, dashed: dashed.has(s.name) }))}
      x={{ log: true, label: english ? 'size n' : 'tamaño n', format: fmtCount }}
      y={{ log: true, format: fmtTime, ticks: 5 }}
      height={290}
      endDots={false}
    />
  );
  const clamp = (v: number) => Math.max(-0.5, Math.min(3.5, v));
  const slopeChart =
    slopes.length >= 2 ? (
      <LineChart
        series={[
          { name: english ? 'local slope' : 'pendiente local', color: SPECS[fn].color, points: slopes.map((s) => [s.n, clamp(s.s)] as [number, number]) },
          ...(fit ? [{ name: english ? 'fitted slope' : 'pendiente del ajuste', color: 'var(--ink-3)', dashed: true, points: [[slopes[0].n, fit.b], [slopes[slopes.length - 1].n, fit.b]] as [number, number][] }] : []),
        ]}
        x={{ log: true, label: english ? 'size n' : 'tamaño n', format: fmtCount }}
        y={{ domain: [-0.5, 3.5], label: english ? 'local exponent' : 'exponente local', ticks: 4 }}
        height={150}
        endDots={false}
      />
    ) : null;

  const worst = slopes.length ? Math.max(...slopes.map((s) => s.s)) : 0;
  const spread = slopes.length ? worst - Math.min(...slopes.map((s) => s.s)) : 0;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setKmin(0);
        setRef(true);
        setFn('sort');
        setData({});
        void run(['sort']);
      }}
      hint={english ? 'Each point is the minimum of three measurements in your browser. On a log-log plot, a power law is a line whose slope is its exponent.' : 'Cada punto es el mínimo de tres mediciones en tu navegador. En log-log, una ley de potencias es una recta; su pendiente es el exponente.'}
      controls={
        <>
          <Segmented<FnKey> label={english ? 'Task to analyze' : 'Tarea a analizar'} value={fn} onChange={(k) => { setFn(k); setKmin(0); if (!data[k] && !busy) void run([k]); }} options={ORDER.map((k) => ({ value: k, label: english ? ENGLISH_SPECS[k].label : SPECS[k].label }))} />
          <Slider label={english ? 'Skip first sizes' : 'Ignorar los primeros tamaños'} value={kk} min={0} max={Math.max(1, kmax)} step={1} onChange={setKmin} format={(v) => (v === 0 ? (english ? 'none' : 'ninguno') : `${v}`)} disabled={cur.length < 4} />
          <Toggle label={english ? 'Reference slopes 1 and 2' : 'Rectas de pendiente 1 y 2'} checked={ref} onChange={setRef} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => void run([fn])} disabled={!!busy}>
              {english ? 'Measure again' : 'Medir de nuevo'}
            </Button>
            <Button onClick={() => void run(ORDER)} disabled={!!busy}>
              {english ? 'Measure all four' : 'Medir las cuatro'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'RAM model predicts' : 'Predice el modelo RAM'} value={english ? ENGLISH_SPECS[fn].model : SPECS[fn].model} />
          <Readout label={english ? 'Fitted exponent $b$' : 'Exponente ajustado $b$'} value={fit ? `${num(fit.b, 2)}${Number.isFinite(fit.se) ? ` ± ${num(2 * fit.se, 2)}` : ''}` : '...'} emphasis />
          <Readout label={english ? 'Doubling ratio $T(2n)/T(n)$' : 'Razón de duplicación $T(2n)/T(n)$'} value={Number.isFinite(dup) ? num(dup, 2) : '...'} />
          <Readout label={english ? 'Points in fit' : 'Puntos en el ajuste'} value={fit ? String(fit.m) : '0'} />
          {busy && (
            <Callout tone="info">
              <RichText text={english ? `Measuring. ${busy}` : `Midiendo. ${busy}`} />
            </Callout>
          )}
          {!busy && fn === 'chase' && spread > 0.35 && (
            <Callout tone="warn">
              <RichText text={english ? 'The local slope is not 0: as $n$ grows, data outgrows cache and each access costs more. The RAM model does not capture this.' : 'La pendiente local no es 0: al crecer $n$ los datos salen de la caché y cada acceso cuesta más. El modelo RAM no lo ve.'} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        {!measured.some((k) => (data[k]?.length ?? 0) >= 2) ? <div style={{ height: 290, display: 'grid', placeItems: 'center', color: 'var(--ink-3)' }}>{english ? 'Measuring...' : 'Midiendo...'}</div> : (
          <>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>{english ? 'Time per call versus input size (both axes logarithmic)' : 'Tiempo por llamada frente al tamaño de la entrada (ambos ejes logarítmicos)'}</div>
            {chart}
          </>
        )}
        {slopeChart && (
          <div style={{ marginTop: 8 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>{english ? 'Local exponent between consecutive sizes' : 'Exponente local entre tamaños consecutivos'} ({(english ? ENGLISH_SPECS[fn].label : SPECS[fn].label).toLowerCase()})</div>
            {slopeChart}
          </div>
        )}
      </div>
    </Widget>
  );
}
