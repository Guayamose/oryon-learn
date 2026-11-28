import { useMemo, useState, type ReactElement } from 'react';
import {
  Widget,
  Segmented,
  Toggle,
  ControlGroup,
  Readout,
  Callout,
  RichText,
  LineChart,
  Histogram,
  Player,
  useStepper,
  useWidth,
  rng,
  r2,
  num,
  fmtCount,
} from '@/widgets/kit';
import { fmix32, hash32, hllErrors, hllEstimate, hllSplit } from './lib';

/*
  Interactivo 2 de m08-l24: los registros de HyperLogLog.
  Pregunta: ¿cómo cuentan unos pocos registros de 5 bits decenas de miles de elementos distintos, y con qué error?
  Un stream de direcciones IP con repeticiones pasa por un hash de 32 bits. Los p primeros bits eligen el registro y
  ρ = posición del primer 1 del resto; cada registro guarda el máximo ρ visto. Se ve la estimación frente al número real
  de distintos (log-log) y, a la derecha, el histograma del error relativo en 300 conjuntos de 10 000 elementos
  frente a la normal de desviación 1.04/√m. Sin correcciones, para cardinales pequeños la estimación cruda se atasca en ≈ 0.7 m.
*/

const PS: { value: string; label: string }[] = [
  { value: '4', label: '16' },
  { value: '6', label: '64' },
  { value: '8', label: '256' },
  { value: '10', label: '1024' },
];
const L = 30000; // longitud del stream
const SEED = 2024;
const RUNS = 300;
const CARD = 10000;

/** posiciones del stream en las que se detiene la animación: una a una al principio y luego geométricas */
const FRAMES: number[] = (() => {
  const out: number[] = [];
  let t = 1;
  while (t < L) {
    out.push(t);
    t = Math.max(t + 1, Math.round(t * 1.075));
  }
  out.push(L);
  return out;
})();

/** el stream: con probabilidad 0.6 una IP nueva, si no, una ya vista */
const STREAM: { ids: Int32Array; isNew: Uint8Array } = (() => {
  const R = rng(SEED);
  const ids = new Int32Array(L);
  const isNew = new Uint8Array(L);
  let next = 0;
  for (let t = 0; t < L; t++) {
    if (next === 0 || R.uniform() < 0.6) {
      ids[t] = next++;
      isNew[t] = 1;
    } else ids[t] = Math.floor(R.uniform() * next);
  }
  return { ids, isNew };
})();

/** marcas de los ejes logarítmicos: 1, 10, 100, 1000, 10 k */
const logTick = (t: number) => (t < 10000 ? String(Math.round(t)) : `${Math.round(t / 1000)} k`);

const ipOf = (id: number) => {
  const h = fmix32(id + 0x1234567);
  return `${10 + (h >>> 24) % 180}.${(h >>> 16) & 255}.${(h >>> 8) & 255}.${h & 255}`;
};

export default function HLLRegisters({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [pStr, setPStr] = useState('6');
  const [corrected, setCorrected] = useState(true);
  const stepper = useStepper(FRAMES.length, { interval: 280, startAtEnd: true });
  const [gridRef, W] = useWidth<HTMLDivElement>(360, 240);
  const p = Number(pStr);
  const m = 1 << p;
  const f = stepper.step;

  // simulación completa para este m: instantáneas de los registros en cada fotograma
  const sim = useMemo(() => {
    const reg = new Uint8Array(m);
    const snaps: Uint8Array[] = [];
    const distinct: number[] = [];
    const info: { id: number; h: number; j: number; rho: number; before: number; isNew: boolean }[] = [];
    let t = 0;
    let d = 0;
    for (const end of FRAMES) {
      let last = null as (typeof info)[number] | null;
      while (t < end) {
        const id = STREAM.ids[t];
        if (STREAM.isNew[t]) d++;
        const h = hash32(id, 99);
        const { j, rho } = hllSplit(h, p);
        last = { id, h, j, rho, before: reg[j], isNew: STREAM.isNew[t] === 1 };
        if (rho > reg[j]) reg[j] = rho;
        t++;
      }
      snaps.push(reg.slice());
      distinct.push(d);
      info.push(last!);
    }
    return { snaps, distinct, info };
  }, [m, p]);

  const reg = sim.snaps[f];
  const D = sim.distinct[f];
  const est = hllEstimate(reg, corrected);
  const cur = sim.info[f];
  const rel = est.value / D - 1;
  const sigma = 1.04 / Math.sqrt(m);

  const curve = useMemo(() => {
    const e: [number, number][] = [];
    for (let i = 0; i < FRAMES.length; i++) e.push([sim.distinct[i], Math.max(1, hllEstimate(sim.snaps[i], corrected).value)]);
    return e;
  }, [sim, corrected]);
  const Dmax = sim.distinct[FRAMES.length - 1];
  const xs = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, Dmax];

  const errs = useMemo(() => hllErrors(p, CARD, RUNS).map((e) => 100 * e), [p]);
  const sdMeas = Math.sqrt(errs.reduce((a, e) => a + e * e, 0) / errs.length);
  const span = Math.max(4 * 100 * sigma, 1);

  /* ------------------------------ bits del hash ------------------------------ */
  const bitW = Math.max(7, Math.min(16, Math.floor((W - 4) / 32)));
  const bitsEl: ReactElement[] = [];
  const firstOne = cur ? p + cur.rho - 1 : -1; // índice del primer 1 tras los p bits
  for (let b = 0; b < 32; b++) {
    const bit = cur ? (cur.h >>> (31 - b)) & 1 : 0;
    const isIdx = b < p;
    const isZero = !isIdx && b < firstOne;
    const isOne = b === firstOne;
    const fill = isIdx ? 'var(--viz-2)' : isZero ? 'var(--viz-8)' : isOne ? 'var(--viz-5)' : 'var(--surface-3)';
    const op = isIdx || isZero || isOne ? (isIdx ? 0.85 : isZero ? 0.25 : 0.9) : 1;
    bitsEl.push(
      <g key={b}>
        <rect x={r2(b * bitW + 0.5)} y={0.5} width={bitW - 1} height={20} rx={2} fill={fill} fillOpacity={op} />
        <text x={r2(b * bitW + bitW / 2)} y={14.5} textAnchor="middle" fontSize={bitW >= 11 ? 11 : 8.5} fontFamily="var(--font-mono)" fill={isOne || isIdx ? 'var(--surface)' : 'var(--ink)'} fontWeight={isOne ? 700 : 500}>
          {bit}
        </text>
      </g>,
    );
  }

  /* ------------------------------ registros ------------------------------ */
  // con pocos registros, celdas grandes que muestran el valor; con muchos, una rejilla compacta
  const cols = m <= 16 ? 16 : W < 330 ? (m <= 64 ? 16 : 32) : m <= 64 ? 32 : 64;
  const cs = Math.max(4, Math.floor((W - 4) / cols));
  const rows = Math.ceil(m / cols);
  const Hreg = rows * cs + 4;
  const maxR = Math.max(1, ...reg);
  const regEl: ReactElement[] = [];
  for (let j = 0; j < m; j++) {
    const v = reg[j];
    const x = 2 + (j % cols) * cs;
    const y = 2 + Math.floor(j / cols) * cs;
    const lvl = v === 0 ? 0 : Math.min(7, 1 + Math.floor((6 * (v - 1)) / Math.max(1, maxR - 1)));
    const hit = cur && j === cur.j;
    regEl.push(
      <g key={j}>
        <rect
          x={r2(x + 0.5)}
          y={r2(y + 0.5)}
          width={r2(cs - 1)}
          height={r2(cs - 1)}
          rx={cs > 10 ? 2 : 1}
          fill={v === 0 ? 'var(--surface-3)' : `var(--seq-${lvl}00)`}
          stroke={hit ? 'var(--viz-5)' : 'none'}
          strokeWidth={hit ? 2.5 : 0}
        />
        {cs >= 18 && v > 0 && (
          <text x={r2(x + cs / 2)} y={r2(y + cs / 2 + 4)} textAnchor="middle" fontSize={11} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2.4} paintOrder="stroke" fontWeight={600}>
            {v}
          </text>
        )}
      </g>,
    );
  }

  const changed = cur && cur.rho > cur.before;
  const desc = cur
    ? en ? `${cur.isNew ? 'New IP' : 'Repeated IP'} ${ipOf(cur.id)}: register $j = ${cur.j}$, $\\rho = ${cur.rho}$. ${changed ? `The register changes from ${cur.before} to ${cur.rho}.` : `The register was already ${cur.before} $\\ge \\rho$: it does not change.`}${!cur.isNew ? ' A repeat has the same hash and never changes anything.' : ''}` : `${cur.isNew ? 'IP nueva' : 'IP repetida'} ${ipOf(cur.id)}: registro $j = ${cur.j}$, $\\rho = ${cur.rho}$. ${
        changed ? `El registro pasa de ${cur.before} a ${cur.rho}.` : `El registro ya valía ${cur.before} $\\ge \\rho$: no cambia.`
      }${!cur.isNew ? ' Una repetición tiene el mismo hash: nunca cambia nada.' : ''}`
    : '';

  const message = !corrected && est.raw > 2 * D && D < 2.5 * m
    ? `Sin corrección, con pocos elementos casi todos los registros siguen a 0 y la media armónica da $\\approx 0.7\\,m = ${num(0.7 * m, 0)}$ aunque solo haya ${D} distintos. Activa la corrección: con $V$ registros a 0 se usa el conteo lineal $m\\ln(m/V)$.`
    : est.usedLinear
      ? `Régimen pequeño ($E \\le 2.5\\,m$ y hay registros a 0): se usa el conteo lineal $m \\ln(m/V)$ con $V = ${est.zeros}$.`
      : `Régimen normal: media armónica de $2^{-M_j}$. El error típico es $1.04/\\sqrt{m} = ${num(100 * sigma, 1)}\\,\\%$; cuadruplicar $m$ lo divide por 2.`;
  const messageEn = !corrected && est.raw > 2 * D && D < 2.5 * m
    ? `Without correction, with few items nearly all registers remain 0 and the harmonic mean gives $\\approx 0.7\\,m = ${num(0.7 * m, 0)}$ even though only ${D} are distinct. Enable correction: with $V$ zero registers, use linear counting $m\\ln(m/V)$.`
    : est.usedLinear ? `Small-cardinality regime ($E \\le 2.5\\,m$ and zero registers remain): use linear counting $m \\ln(m/V)$ with $V = ${est.zeros}$.`
      : `Normal regime: harmonic mean of $2^{-M_j}$. Typical error is $1.04/\\sqrt{m} = ${num(100 * sigma, 1)}\\,\\%$; quadrupling $m$ halves it.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Press play: the first steps advance one at a time and then accelerate. Change the number of registers and compare the histogram with the bell curve.' : 'Pulsa reproducir: los primeros pasos van de uno en uno y luego se aceleran. Cambia el número de registros y compara el histograma con la campana.'}
      onReset={() => {
        setPStr('6');
        setCorrected(true);
        stepper.setPlaying(false);
        stepper.setStep(FRAMES.length - 1);
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Registers' : 'Registros'}>
            <Segmented label={en ? 'Number of registers $m = 2^p$' : 'Número de registros $m = 2^p$'} value={pStr} onChange={(v) => setPStr(v)} options={PS} />
            <Toggle label={en ? 'Small-cardinality correction' : 'Corrección para cardinales pequeños'} checked={corrected} onChange={setCorrected} />
          </ControlGroup>
          <ControlGroup title="Stream">
            <Player locale={locale} stepper={stepper} label={() => en ? `item ${fmtCount(FRAMES[f])} of ${fmtCount(L)}` : `elemento ${fmtCount(FRAMES[f])} de ${fmtCount(L)}`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Distinct IPs (exact)' : 'IP distintas (exacto)'} value={fmtCount(D)} />
          <Readout label={en ? 'HyperLogLog estimate' : 'Estimación de HyperLogLog'} value={fmtCount(Math.round(est.value))} emphasis />
          <Readout label={en ? 'Relative error' : 'Error relativo'} value={`${rel >= 0 ? '+' : ''}${num(100 * rel, 1)} %`} />
          <Readout label={en ? 'Zero registers ($V$) and estimator' : 'Registros a 0 ($V$) y estimador'} value={`${est.zeros} · ${est.usedLinear ? (en ? 'linear counting' : 'conteo lineal') : (en ? 'harmonic mean' : 'media armónica')}`} />
          <Readout label={en ? 'Typical error: $1.04/\\sqrt{m}$ / measured' : 'Error típico: $1.04/\\sqrt{m}$ / medido'} value={`${num(100 * sigma, 1)} % / ${num(sdMeas, 1)} %`} />
          <Readout label={en ? 'Memory' : 'Memoria'} value={`${m} × 5 bits = ${num((m * 5) / 8, 0)} bytes`} />
          <Callout tone={!corrected && est.raw > 2 * D && D < 2.5 * m ? 'warn' : 'info'}>
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div ref={gridRef} style={{ minWidth: 0 }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.3rem' }}>
          <RichText text={en ? `32-bit hash of the last item: ${p} register bits (orange), leading zeros (red) and first 1 (magenta)` : `Hash de 32 bits del último elemento: ${p} bits de registro (naranja), ceros iniciales (rojo) y primer 1 (magenta)`} />
        </div>
        <svg width={32 * bitW + 1} height={22} role="img" aria-label={en ? 'Hash bits of the current item' : 'Bits del hash del elemento actual'} style={{ display: 'block', maxWidth: '100%' }}>
          {bitsEl}
        </svg>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)', padding: '0.35rem 0.1rem 0.6rem', minHeight: '2.6em' }}>
          <RichText text={desc} />
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.3rem' }}>
          <RichText text={en ? `The ${m} registers $M_j$ (color = value, current maximum ${maxR})` : `Los ${m} registros $M_j$ (color = valor, máximo actual ${maxR})`} />
        </div>
        <svg width={cols * cs + 4} height={Hreg} role="img" aria-label={en ? 'HyperLogLog registers' : 'Registros de HyperLogLog'} style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6, maxWidth: '100%' }}>
          {regEl}
        </svg>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.75rem 1rem', marginTop: '0.8rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>{en ? 'Estimate versus true distinct count' : 'Estimación frente al número real de distintos'}</div>
          <LineChart
            height={260}
            x={{ label: en ? 'true distinct count' : 'distintos reales', log: true, domain: [1, Dmax], format: logTick }}
            y={{ label: en ? 'estimate' : 'estimación', log: true, domain: [1, Dmax * 1.3], format: logTick }}
            marker={D}
            endDots={false}
            series={[
              { name: 'HyperLogLog', points: curve.slice(0, f + 1), color: 'var(--viz-1)' },
              {
                name: en ? 'true value ± 2 standard errors' : 'valor real ± 2 errores típicos',
                points: xs.map((x) => [x, x] as [number, number]),
                color: 'var(--ink-2)',
                dashed: true,
                band: xs.map((x) => [x, x * Math.max(0.05, 1 - 2 * sigma), x * (1 + 2 * sigma)] as [number, number, number]),
              },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            {en ? `Relative error across ${RUNS} sets of 10,000 distinct items (%)` : `Error relativo en ${RUNS} conjuntos de 10 000 distintos (%)`}
          </div>
          <Histogram
            values={errs}
            bins={25}
            domain={[-span, span]}
            density
            height={240}
            name="HyperLogLog"
            overlay={{ f: (x) => Math.exp(-(x * x) / (2 * (100 * sigma) ** 2)) / (100 * sigma * Math.sqrt(2 * Math.PI)), name: 'normal, σ = 1.04/√m', color: 'var(--ink-2)' }}
            x={{ label: en ? 'relative error (%)' : 'error relativo (%)' }}
          />
        </div>
      </div>
    </Widget>
  );
}
