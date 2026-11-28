import type { Locale } from '@/lib/i18n';
import { useState, type CSSProperties } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, LineChart, ControlGroup, type Series } from '@/widgets/kit';
import { fmtBytes, fmtGiB, fmtTime, fmtInt, useElementWidth } from './lib';

/*
  Distancias por pares: tiempo contra memoria.
  Pregunta: ¿por qué la versión «más vectorizada» puede ser la que no termina?
  Tarea fija: el índice del vecino más cercano de cada fila de X (n × d) entre las filas de Y (m × d).
  Tres implementaciones con un modelo de coste calibrado con medidas reales (CPython 3.13 + NumPy 2.5 en un
  portátil, un hilo de BLAS efectivo): doble bucle, broadcasting ingenuo con el tensor (n, m, d) y la
  identidad del producto escalar. El pico de memoria se midió con tracemalloc: 2·n·m·d·8 bytes en la ingenua
  (la diferencia y su cuadrado conviven un instante) y 3·n·m·8 en la identidad. Con «Por bloques», las dos
  vectorizadas procesan b filas de X cada vez, con b elegido para no pasar del presupuesto.
*/

const RAM = 32e9;
// constantes del modelo (segundos)
const C_LOOP = 7.5e-6; // por par (i, j): tres operaciones de NumPy sobre vectores de longitud d
const C_LOOP_D = 1.2e-8; // por par y por dimensión: el trabajo del bucle crece algo con d
const C_NAIVE = 8e-9; // por elemento del tensor (n, m, d): restar, elevar al cuadrado, sumar
const C_NAIVE_PAIR = 3e-8; // por par: la suma sobre un eje corto y el argmin dominan con d pequeño
const C_DOT_PAIR = 12e-9; // por par: pasadas elemento a elemento sobre la matriz (n, m) y argmin
const GEMM_FLOPS = 1e11; // X @ Y.T
const C_BLOCK = 4e-5; // sobrecarga fija por bloque

const NS = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
const DS = [2, 3, 8, 16, 32, 64, 128, 256, 512, 768, 1024];
const BUDGETS = [16e6, 64e6, 256e6, 1e9, 4e9];
const I_N = 5; // 5000
const I_M = 5; // 5000
const I_D = 5; // 64
const I_B = 2; // 256 MB

type Method = { key: string; name: string; code: string; color: string; time: number; mem: number; blocks?: number; rows?: number; fails: boolean; failShape?: string };

function model(n: number, m: number, d: number, chunk: boolean, budget: number, en: boolean) {
  const tLoop = n * m * (C_LOOP + d * C_LOOP_D);
  const tNaive = n * m * (C_NAIVE_PAIR + d * C_NAIVE);
  const memLoop = 8 * n;
  let naive: Omit<Method, 'key' | 'name' | 'code' | 'color'>;
  let dot: Omit<Method, 'key' | 'name' | 'code' | 'color'>;
  if (!chunk) {
    const mem = 2 * n * m * d * 8;
    naive = { time: tNaive, mem, fails: mem > RAM, failShape: `(${n}, ${m}, ${d})` };
    const memD = 3 * n * m * 8;
    dot = { time: n * m * (C_DOT_PAIR + (2 * d) / GEMM_FLOPS), mem: memD, fails: memD > RAM, failShape: `(${n}, ${m})` };
  } else {
    const rowsN = Math.max(1, Math.min(n, Math.floor(budget / (2 * m * d * 8))));
    const blocksN = Math.ceil(n / rowsN);
    const memN = 2 * rowsN * m * d * 8 + 8 * n;
    naive = { time: tNaive + blocksN * C_BLOCK, mem: memN, fails: memN > RAM, blocks: blocksN, rows: rowsN, failShape: `(${rowsN}, ${m}, ${d})` };
    const rowsD = Math.max(1, Math.min(n, Math.floor(budget / (3 * m * 8))));
    const blocksD = Math.ceil(n / rowsD);
    const memD = 3 * rowsD * m * 8 + 8 * n;
    dot = { time: n * m * (C_DOT_PAIR + (2 * d) / GEMM_FLOPS) * 1.1 + blocksD * C_BLOCK, mem: memD, fails: memD > RAM, blocks: blocksD, rows: rowsD, failShape: `(${rowsD}, ${m})` };
  }
  return [
    { key: 'loop', name: (en ? "Nested loops" : "Doble bucle"), code: 'for i, j: np.sum((X[i] - Y[j])**2)', color: 'var(--viz-2)', time: tLoop, mem: memLoop, fails: false },
    { key: 'naive', name: chunk ? (en ? "Chunked naive" : "Ingenua por bloques") : (en ? "Naive broadcasting" : "Broadcasting ingenuo"), code: chunk ? '((X[s:e, None] - Y)**2).sum(-1)' : '((X[:, None] - Y[None])**2).sum(-1)', color: 'var(--viz-8)', ...naive },
    { key: 'dot', name: chunk ? (en ? "Chunked identity" : "Identidad por bloques") : (en ? "Dot-product identity" : "Identidad del producto escalar"), code: chunk ? 'yy - 2 * X[s:e] @ Y.T' : 'xx[:, None] + yy - 2 * X @ Y.T', color: 'var(--viz-1)', ...dot },
  ] as Method[];
}

// escalas logarítmicas de las barras
const T_RANGE: [number, number] = [-4, 6]; // 0.1 ms … 11.6 días
const M_RANGE: [number, number] = [4, 14]; // 10 kB … 100 TB
const frac = (v: number, [a, b]: [number, number]) => Math.min(1, Math.max(0, (Math.log10(Math.max(v, 1e-12)) - a) / (b - a)));

function Bar({ value, range, color, fails, label, ram, locale }: { value: number; range: [number, number]; color: string; fails?: boolean; label: string; ram?: boolean; locale: Locale }) {
  const f = frac(value, range);
  const ramF = ram ? frac(RAM, range) : null;
  const track: CSSProperties = { position: 'relative', height: 18, borderRadius: 4, background: 'var(--surface-2)', overflow: 'visible', minWidth: 0 };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 5.2rem', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <div style={track}>
        {/* décadas */}
        {Array.from({ length: range[1] - range[0] - 1 }, (_, k) => (
          <span key={k} aria-hidden="true" style={{ position: 'absolute', left: `${((k + 1) / (range[1] - range[0])) * 100}%`, top: 3, bottom: 3, width: 1, background: 'var(--line)' }} />
        ))}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${Math.max(1.5, f * 100)}%`,
            borderRadius: 4,
            background: fails ? `repeating-linear-gradient(135deg, ${color} 0 5px, color-mix(in srgb, ${color} 45%, transparent) 5px 10px)` : color,
            opacity: 0.9,
            transition: 'width 220ms var(--ease-out)',
          }}
        />
        {ramF !== null && (
          <span aria-hidden="true" title={locale === 'en' ? '32 GB of RAM' : '32 GB de RAM'} style={{ position: 'absolute', left: `${ramF * 100}%`, top: -4, bottom: -4, width: 2, background: 'var(--ink)', borderRadius: 1 }} />
        )}
      </div>
      <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: 'var(--text-xs)', textAlign: 'right', color: fails ? 'var(--danger-ink)' : 'var(--ink)', fontWeight: fails ? 700 : 500, whiteSpace: 'nowrap' }}>
        {label}
      </span>
    </div>
  );
}

function Scale({ range, labels }: { range: [number, number]; labels: [number, string][] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 5.2rem', gap: 8 }}>
      <div style={{ position: 'relative', height: 14 }}>
        {labels.map(([v, s]) => (
          <span key={s} style={{ position: 'absolute', left: `${frac(v, range) * 100}%`, transform: 'translateX(-50%)', fontSize: 10.5, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
            {s}
          </span>
        ))}
      </div>
      <span />
    </div>
  );
}

export default function PairwiseMemory({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [iN, setIN] = useState(I_N);
  const [iM, setIM] = useState(I_M);
  const [iD, setID] = useState(I_D);
  const [chunk, setChunk] = useState(false);
  const [iB, setIB] = useState(I_B);
  const [ref, w] = useElementWidth<HTMLDivElement>(640);
  const narrow = w < 520;

  const n = NS[iN];
  const m = NS[iM];
  const d = DS[iD];
  const budget = BUDGETS[iB];
  const methods = model(n, m, d, chunk, budget, en);
  const inputs = (n + m) * d * 8;
  const naive = methods[1];

  // curvas de memoria frente a n (m y d fijos)
  const series: Series[] = methods.map((mt, k) => ({
    name: mt.name,
    color: mt.color,
    points: NS.map((nn) => {
      const v = model(nn, m, d, chunk, budget, en)[k].mem;
      return [nn, Math.min(Math.max(v, 1e3), 1e15)] as [number, number];
    }),
  }));
  series.push({ name: 'RAM (32 GB)', color: 'var(--ink-2)', points: [[NS[0], RAM], [NS[NS.length - 1], RAM]], dashed: true });

  const timeLabels: [number, string][] = [
    [1e-3, '1 ms'],
    [1, '1 s'],
    [60, '1 min'],
    [3600, '1 h'],
    [86400, (en ? "1 day" : "1 día")],
  ];
  const memLabels: [number, string][] = [
    [1e6, '1 MB'],
    [1e9, '1 GB'],
    [1e12, '1 TB'],
  ];

  return (
    <Widget locale={locale}
      hint={en ? "Change n, m, and d. See when the naive version exceeds available RAM, then try chunking." : "Mueve n, m y d. Lleva la versión ingenua más allá de la RAM y activa «Por bloques»."}
      onReset={() => {
        setIN(I_N);
        setIM(I_M);
        setID(I_D);
        setChunk(false);
        setIB(I_B);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Sizes" : "Tamaños"}>
            <Slider label={en ? "$n$ (rows of $\\mat{X}$)" : "$n$ (filas de $\\mat{X}$)"} value={iN} min={0} max={NS.length - 1} step={1} onChange={setIN} format={(i) => fmtInt(NS[i])} color="var(--ink-2)" />
            <Slider label={en ? "$m$ (rows of $\\mat{Y}$)" : "$m$ (filas de $\\mat{Y}$)"} value={iM} min={0} max={NS.length - 1} step={1} onChange={setIM} format={(i) => fmtInt(NS[i])} color="var(--ink-2)" />
            <Slider label={en ? "$d$ (dimension)" : "$d$ (dimensión)"} value={iD} min={0} max={DS.length - 1} step={1} onChange={setID} format={(i) => String(DS[i])} color="var(--ink-2)" />
          </ControlGroup>
          <Toggle label={en ? "Chunking" : "Por bloques"} checked={chunk} onChange={setChunk} color="var(--viz-3)" />
          {chunk && <Slider label={en ? "Budget per chunk" : "Presupuesto por bloque"} value={iB} min={0} max={BUDGETS.length - 1} step={1} onChange={setIB} format={(i) => fmtBytes(BUDGETS[i])} color="var(--viz-3)" />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Inputs $\\mat{X}$, $\\mat{Y}$" : "Datos de entrada $\\mat{X}$, $\\mat{Y}$"} value={fmtBytes(inputs)} />
          <Readout label={chunk ? (en ? "Intermediate tensor per chunk" : "Tensor intermedio por bloque") : (en ? "Intermediate tensor $(n, m, d)$" : "Tensor intermedio $(n, m, d)$")} value={fmtBytes((chunk ? naive.rows! : n) * m * d * 8)} />
          {chunk && <Readout label={en ? "Rows per chunk (naive / identity)" : "Filas por bloque (ingenua / identidad)"} value={`${fmtInt(methods[1].rows!)} / ${fmtInt(methods[2].rows!)}`} />}
          {chunk && <Readout label={en ? "Chunks (naive / identity)" : "Bloques (ingenua / identidad)"} value={`${fmtInt(methods[1].blocks!)} / ${fmtInt(methods[2].blocks!)}`} />}
          <Readout label={en ? "Naive vs. identity" : "Ingenua frente a identidad"} value={`× ${(naive.time / methods[2].time).toFixed(0)} ${en ? 'slower' : 'más lenta'}`} />
          {chunk && methods[1].rows === 1 && 2 * m * d * 8 > budget && (
            <Callout tone="warn">
              <RichText text={en ? "Even a single row of $\\mat{X}$ exceeds the naive method's budget. Split $\\mat{Y}$ into chunks as well." : "Ni una sola fila de $\\mat{X}$ cabe en el presupuesto con la versión ingenua: habría que trocear también $\\mat{Y}$."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', padding: '0.25rem 0.25rem 0.4rem' }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
          <RichText text={en ? `Task: find the nearest neighbor of each of the $n = ${fmtInt(n).replace(/ /g, '\\,')}$ rows of $\\mat{X}$ among the $m = ${fmtInt(m).replace(/ /g, '\\,')}$ rows of $\\mat{Y}$ in $\\R^{${d}}$, using float64.` : `Tarea: el vecino más cercano de cada una de las $n = ${fmtInt(n).replace(/ /g, '\\,')}$ filas de $\\mat{X}$ entre las $m = ${fmtInt(m).replace(/ /g, '\\,')}$ filas de $\\mat{Y}$, en $\\R^{${d}}$, con float64.`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? '0.35rem' : '0.3rem 1.4rem', alignItems: 'center' }}>
          {!narrow && (
            <>
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)' }}>{en ? 'Estimated time' : 'Tiempo estimado'}</span>
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)' }}>{en ? 'Peak memory (vertical mark: 32 GB of RAM)' : 'Memoria pico (la marca vertical: 32 GB de RAM)'}</span>
            </>
          )}
          {methods.map((mt) => (
            <MethodRow key={mt.key} mt={mt} narrow={narrow} locale={locale} />
          ))}
          {!narrow && (
            <>
              <Scale range={T_RANGE} labels={timeLabels} />
              <Scale range={M_RANGE} labels={memLabels} />
            </>
          )}
        </div>
        {methods.some((mt) => mt.fails) && (
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', padding: '0.5rem 0.65rem', borderRadius: 'var(--r-md)', border: '1px solid color-mix(in srgb, var(--viz-8) 50%, transparent)', background: 'color-mix(in srgb, var(--viz-8) 8%, transparent)', overflowWrap: 'anywhere' }}>
            {methods
              .filter((mt) => mt.fails)
              .map((mt) => {
                const shape = mt.failShape!;
                const dims = shape.replace(/[()]/g, '').split(', ').map(Number);
                const bytes = dims.reduce((a, b) => a * b, 1) * 8;
                return (
                  <div key={mt.key}>
                    {`MemoryError: Unable to allocate ${fmtGiB(bytes)} for an array with shape ${shape} and data type float64`}
                    <span style={{ fontFamily: 'var(--font-sans)', color: 'var(--ink-2)' }}>{` (${mt.name.toLowerCase()})`}</span>
                  </div>
                );
              })}
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? 'Peak memory against $n$ with fixed $m$ and $d$' : 'Memoria pico frente a $n$ (con $m$ y $d$ fijos)'} />
          </div>
          <LineChart
            series={series}
            height={narrow ? 200 : 230}
            marker={n}
            endDots={false}
            x={{ log: true, domain: [NS[0], NS[NS.length - 1]], label: 'n', format: (v) => (v >= 1e6 ? '10⁶' : v >= 1e5 ? '10⁵' : v >= 1e4 ? '10⁴' : v >= 1e3 ? '10³' : '10²'), ticks: 4 }}
            y={{ log: true, domain: [1e3, 1e15], format: (v) => (Math.abs(Math.log10(v) - Math.round(Math.log10(v))) < 1e-9 ? fmtBytes(v).replace('.0', '') : ''), ticks: 6 }}
          />
        </div>
      </div>
    </Widget>
  );
}

function MethodRow({ mt, narrow, locale }: { mt: Method; narrow: boolean; locale: Locale }) {
  const en = locale === 'en';
  const head = (
    <div style={{ minWidth: 0, gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10, rowGap: 2, marginTop: narrow ? 0 : 6 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 'var(--text-sm)' }}>
        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: mt.color, flex: 'none' }} />
        {mt.name}
      </span>
      <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-3)', overflowWrap: 'anywhere', lineHeight: 1.35 }}>{mt.code}</code>
    </div>
  );
  const time = <Bar locale={locale} value={mt.fails ? 1e9 : mt.time} range={T_RANGE} color={mt.color} fails={mt.fails} label={mt.fails ? (en ? "fails to finish" : "no termina") : fmtTime(mt.time, locale)} />;
  const mem = <Bar locale={locale} value={mt.mem} range={M_RANGE} color={mt.color} fails={mt.fails} label={fmtBytes(mt.mem)} ram />;
  if (narrow)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0.45rem 0', borderTop: '1px solid var(--line)' }}>
        {head}
        <div style={{ display: 'grid', gridTemplateColumns: '4.2rem minmax(0, 1fr)', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
          <span>{en ? 'Time' : 'Tiempo'}</span>
          {time}
          <span>{en ? 'Memory' : 'Memoria'}</span>
          {mem}
        </div>
      </div>
    );
  return (
    <>
      {head}
      {time}
      {mem}
    </>
  );
}
