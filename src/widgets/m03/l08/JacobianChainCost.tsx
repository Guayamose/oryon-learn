import { useMemo, useState } from 'react';
import {
  Widget,
  Segmented,
  Select,
  Slider,
  Readout,
  Callout,
  Player,
  RichText,
  Tex,
  useStepper,
  useWidth,
  fmtBytes,
  r2,
} from '@/widgets/kit';
import { pow10, sci, sciTex } from './lib';

type Strategy = 'fwd' | 'rev' | 'opt';
type PresetKey = 'red' | 'escalar' | 'cuello' | 'custom';

const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; e: number[] }> = {
  red: { label: 'Red con pérdida escalar', e: [6, 3, 3, 2, 0] },
  escalar: { label: 'Entrada escalar', e: [0, 2, 3, 4] },
  cuello: { label: 'Cuello de botella', e: [2, 3, 0, 3, 2] },
};

const STRAT_LABEL: Record<Strategy, string> = {
  fwd: 'Hacia delante (JVP)',
  rev: 'Hacia atrás (VJP)',
  opt: 'Orden óptimo',
};
const STRAT_COLOR: Record<Strategy, string> = { fwd: 'var(--viz-2)', rev: 'var(--viz-3)', opt: 'var(--viz-7)' };

/** Un paso: multiplicar el bloque [a, b] por el bloque [b + 1, c] (índices de factores en el orden escrito, 1..k). */
interface Step {
  a: number;
  b: number;
  c: number;
  cost: number;
}

/**
 * Factores en el orden en que se escriben: M₁ = J_k, ..., M_k = J₁. El factor M_i es p[i−1] × p[i], con p = [n_k, ..., n₀].
 * Devuelve los pasos de cada estrategia y su coste en multiplicaciones escalares (p q r por producto p×q por q×r).
 */
function plan(p: number[], s: Strategy): Step[] {
  const k = p.length - 1;
  const steps: Step[] = [];
  if (s === 'fwd') {
    // J_k (⋯ (J₂ J₁)): se acumula desde la derecha, M_{i} · [M_{i+1} ⋯ M_k]
    for (let i = k - 1; i >= 1; i--) steps.push({ a: i, b: i, c: k, cost: p[i - 1] * p[i] * p[k] });
  } else if (s === 'rev') {
    // ((J_k J_{k−1}) ⋯) J₁: se acumula desde la izquierda, [M₁ ⋯ M_i] · M_{i+1}
    for (let i = 1; i <= k - 1; i++) steps.push({ a: 1, b: i, c: i + 1, cost: p[0] * p[i] * p[i + 1] });
  } else {
    const m: number[][] = Array.from({ length: k + 1 }, () => Array(k + 1).fill(0));
    const sp: number[][] = Array.from({ length: k + 1 }, () => Array(k + 1).fill(0));
    for (let len = 2; len <= k; len++)
      for (let i = 1; i + len - 1 <= k; i++) {
        const j = i + len - 1;
        m[i][j] = Infinity;
        for (let t = i; t < j; t++) {
          const c = m[i][t] + m[t + 1][j] + p[i - 1] * p[t] * p[j];
          if (c < m[i][j]) {
            m[i][j] = c;
            sp[i][j] = t;
          }
        }
      }
    const rec = (i: number, j: number) => {
      if (i === j) return;
      const t = sp[i][j];
      rec(i, t);
      rec(t + 1, j);
      steps.push({ a: i, b: t, c: j, cost: p[i - 1] * p[t] * p[j] });
    };
    rec(1, k);
  }
  return steps;
}

const sub = (i: number) => '₀₁₂₃₄₅₆₇₈₉'[i] ?? String(i);
/** nombre del bloque [a, b] en el orden escrito: J_{k+1−a} ⋯ J_{k+1−b} */
const blockName = (a: number, b: number, k: number) => {
  const hi = k + 1 - a;
  const lo = k + 1 - b;
  if (hi === lo) return `J${sub(hi)}`;
  if (hi - lo === 1) return `J${sub(hi)}J${sub(lo)}`;
  return `J${sub(hi)}⋯J${sub(lo)}`;
};

/** tamaño de un lado del rectángulo que representa una dimensión n (escala logarítmica) */
const side = (n: number) => 10 + 12 * Math.log10(n);

/**
 * Interactivo 2 de m03-l08: el coste de evaluar J_k ⋯ J₁ según el orden de asociación.
 * Cada jacobiano es un rectángulo con lados proporcionales al logaritmo de sus dimensiones. El lector elige la cadena y la
 * estrategia, recorre los productos paso a paso y compara multiplicaciones y memoria de las tres estrategias.
 */
export default function JacobianChainCost({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const strategyLabel = (t: Strategy) => en ? ({ fwd: 'Forward (JVP)', rev: 'Backward (VJP)', opt: 'Optimal order' } as const)[t] : STRAT_LABEL[t];
  const [preset, setPreset] = useState<PresetKey>('red');
  const [custom, setCustom] = useState<number[]>(PRESETS.red.e);
  const [strategy, setStrategy] = useState<Strategy>('rev');
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);

  const e = preset === 'custom' ? custom : PRESETS[preset].e;
  const n = e.map((x) => 10 ** x);
  const k = n.length - 1;
  const p = [...n].reverse();

  const all = useMemo(() => {
    const res = {} as Record<Strategy, { steps: Step[]; total: number; mem: number }>;
    for (const s of ['fwd', 'rev', 'opt'] as Strategy[]) {
      const steps = plan(p, s);
      res[s] = {
        steps,
        total: steps.reduce((acc, st) => acc + st.cost, 0),
        mem: steps.reduce((acc, st) => Math.max(acc, p[st.a - 1] * p[st.c]), 0),
      };
    }
    return res;
  }, [p.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const { steps, total, mem } = all[strategy];
  const stepper = useStepper(steps.length + 1, { interval: 1100 });
  const s = Math.min(stepper.step, steps.length);

  // bloques tras s pasos: intervalos [a, b] de factores ya multiplicados
  const blocks = useMemo(() => {
    let bl: [number, number][] = Array.from({ length: k }, (_, i) => [i + 1, i + 1]);
    for (let t = 0; t < s; t++) {
      const st = steps[t];
      bl = bl.filter(([a, b]) => b < st.a || a > st.c);
      bl.push([st.a, st.c]);
      bl.sort((x, y) => x[0] - y[0]);
    }
    return bl;
  }, [s, steps, k]);
  const last = s > 0 ? steps[s - 1] : null;

  // geometría del diagrama de bloques, escalada al ancho disponible
  const GAP = 26;
  const raw = blocks.map(([a, b]) => ({ a, b, w: side(p[b]), h: side(p[a - 1]) }));
  const need = raw.reduce((acc, r) => acc + r.w, 0) + GAP * (raw.length - 1) + 24;
  const sc = Math.min(1.25, (width - 8) / need);
  const maxH = Math.max(...raw.map((r) => r.h)) * sc;
  const H = r2(maxH + 64);
  let cx = (width - (need - 24) * sc) / 2;
  const laid = raw.map((r) => {
    const out = { ...r, x: r2(cx), y: r2(10 + (maxH - r.h * sc) / 2), W: r2(r.w * sc), Hh: r2(r.h * sc) };
    cx += r.w * sc + GAP * sc;
    return out;
  });

  const maxLog = Math.max(...(['fwd', 'rev', 'opt'] as Strategy[]).map((t) => Math.log10(Math.max(10, all[t].total))));
  const ratio = all.fwd.total / all.rev.total;

  const dimsText = e.map((x) => pow10(x)).join(' → ');

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose a chain and a strategy, then step through the products using the player. Each rectangle is a matrix with sides proportional to the logarithm of its dimensions." : "Elige una cadena y una estrategia, y recorre los productos con el reproductor. Cada rectángulo es una matriz con lados proporcionales al logaritmo de sus dimensiones."}
      onReset={() => {
        setPreset('red');
        setCustom(PRESETS.red.e);
        setStrategy('rev');
        stepper.reset();
      }}
      controls={
        <>
          <Select
            label={en ? "Chain" : "Cadena"}
            value={preset}
            onChange={(v) => {
              if (v === 'custom') setCustom(e);
              setPreset(v);
              stepper.reset();
            }}
            options={[
              ...(Object.keys(PRESETS) as Exclude<PresetKey, 'custom'>[]).map((key) => ({ value: key as PresetKey, label: en ? ({ red: 'Network with scalar loss', escalar: 'Scalar input', cuello: 'Bottleneck' } as const)[key] : PRESETS[key].label })),
              { value: 'custom', label: en ? 'Custom' : 'Personalizada' },
            ]}
          />
          <Segmented
            label={en ? "Strategy" : "Estrategia"}
            value={strategy}
            onChange={(v) => {
              setStrategy(v);
              stepper.reset();
            }}
            options={(['fwd', 'rev', 'opt'] as Strategy[]).map((t) => ({ value: t, label: strategyLabel(t) }))}
          />
          {preset === 'custom' && (
            <>
              <Slider
                label={en ? "Number of functions $k$" : "Número de funciones $k$"}
                value={k}
                min={2}
                max={5}
                step={1}
                format={(v) => String(v)}
                onChange={(v) => {
                  const next = [...custom];
                  while (next.length - 1 < v) next.push(1);
                  while (next.length - 1 > v) next.pop();
                  setCustom(next);
                  stepper.reset();
                }}
              />
              {custom.map((x, i) => (
                <Slider
                  key={i}
                  label={i === 0 ? `$n_0$ (${en ? 'input' : 'entrada'})` : i === k ? `$n_${i}$ (${en ? 'output' : 'salida'})` : `$n_${i}$`}
                  value={x}
                  min={0}
                  max={7}
                  step={1}
                  format={(v) => pow10(v)}
                  onChange={(v) => {
                    const next = [...custom];
                    next[i] = v;
                    setCustom(next);
                    stepper.reset();
                  }}
                />
              ))}
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Scalar multiplications" : "Multiplicaciones escalares"} value={sciTex(total)} tex emphasis color={STRAT_COLOR[strategy]} />
          <Readout label={en ? "Entries in the largest product formed" : "Entradas del mayor producto formado"} value={sciTex(mem)} tex />
          <Readout label={en ? "Its memory in float32" : "Su memoria en float32"} value={fmtBytes(4 * mem)} />
          <Readout label={en ? "Forward / backward" : "Delante / atrás"} value={ratio >= 1 ? `${sci(ratio)} ×` : `1 / ${sci(1 / ratio)}`} />
          {n[k] === 1 && n[0] > 1 && (
            <Callout tone="info">
              <RichText text={en ? "Scalar output: going backward, each step is a row vector times a matrix (a VJP), and nothing larger than $1 \\times n$ is formed." : "Salida escalar: hacia atrás, cada paso es un vector fila por una matriz (un VJP) y nunca se forma nada mayor que $1 \\times n$."} />
            </Callout>
          )}
          {n[0] === 1 && n[k] > 1 && (
            <Callout tone="info">
              <RichText text={en ? "Scalar input: going forward, each step is a matrix times a column vector (a JVP)." : "Entrada escalar: hacia delante, cada paso es una matriz por un vector columna (un JVP)."} />
            </Callout>
          )}
          {all.opt.total < 0.5 * Math.min(all.fwd.total, all.rev.total) && (
            <Callout tone="good">
              <RichText text={en ? "Neither extreme is optimal here: this parenthesization costs less than half of either one." : "Aquí ninguno de los dos extremos es óptimo: esta agrupación cuesta menos de la mitad que cualquiera de ellos."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: '0.25rem' }}>
        <RichText text={`${en ? 'Dimensions' : 'Dimensiones'} $n_0 \\to \\cdots \\to n_${k}$: ${dimsText}`} />
      </div>
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={en ? "Jacobian chain factors and products formed so far" : "Factores de la cadena de jacobianos y productos ya formados"} style={{ display: 'block' }}>
          {laid.map((r, i) => {
            const merged = r.a !== r.b;
            const fresh = last && r.a === last.a && r.b === last.c;
            const color = merged ? STRAT_COLOR[strategy] : 'var(--ink-3)';
            return (
              <g key={`${r.a}-${r.b}`}>
                <rect
                  x={r.x}
                  y={r.y}
                  width={r.W}
                  height={r.Hh}
                  rx={3}
                  fill={color}
                  fillOpacity={fresh ? 0.42 : merged ? 0.24 : 0.14}
                  stroke={color}
                  strokeWidth={fresh ? 2.5 : 1.25}
                />
                <text x={r2(r.x + r.W / 2)} y={r2(10 + maxH + 18)} textAnchor="middle" style={{ fontSize: 13, fill: 'var(--ink)', fontWeight: merged ? 650 : 500 }}>
                  {blockName(r.a, r.b, k)}
                </text>
                <text x={r2(r.x + r.W / 2)} y={r2(10 + maxH + 35)} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--ink-3)' }}>
                  {`${pow10(Math.round(Math.log10(p[r.a - 1])))}×${pow10(Math.round(Math.log10(p[r.b])))}`}
                </text>
                {i < laid.length - 1 && (
                  <text x={r2(r.x + r.W + (GAP * sc) / 2)} y={r2(10 + maxH / 2 + 4)} textAnchor="middle" style={{ fontSize: 13, fill: 'var(--ink-3)' }}>
                    ·
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ margin: '0.25rem 0 0.5rem' }}>
        <Player locale={locale} stepper={stepper} label={(t) => (t === 0 ? (en ? 'start' : 'inicio') : (en ? `product ${t} of ${steps.length}` : `producto ${t} de ${steps.length}`))} />
      </div>
      <div style={{ minHeight: '2.6em', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', textAlign: 'center', overflowX: 'auto', overflowY: 'hidden' }}>
        {last ? (
          <Tex>{`\\underbrace{${pow10Tex(p[last.a - 1])}\\times ${pow10Tex(p[last.b])}}_{\\text{${blockName(last.a, last.b, k)}}}\\;\\cdot\\;\\underbrace{${pow10Tex(p[last.b])}\\times ${pow10Tex(p[last.c])}}_{\\text{${blockName(last.b + 1, last.c, k)}}}\\;:\\; ${sciTex(last.cost)}\\ \\text{${en ? "multiplications" : "multiplicaciones"}}`}</Tex>
        ) : (
          <RichText text={en ? "Press play or advance step by step. Each product of a $p \\times q$ matrix by a $q \\times r$ matrix costs $pqr$ multiplications." : "Pulsa reproducir o avanza paso a paso. Cada producto de una matriz $p \\times q$ por otra $q \\times r$ cuesta $pqr$ multiplicaciones."} />
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 7.5rem) minmax(0, 1fr)', gap: '0.35rem 0.6rem', alignItems: 'center', marginTop: '0.6rem' }}>
        {(['fwd', 'rev', 'opt'] as Strategy[]).map((t) => {
          const frac = Math.log10(Math.max(10, all[t].total)) / maxLog;
          return [
            <span key={`${t}l`} style={{ fontSize: 'var(--text-xs)', color: t === strategy ? 'var(--ink)' : 'var(--ink-3)', fontWeight: t === strategy ? 650 : 500 }}>
              {strategyLabel(t)}
            </span>,
            <div key={`${t}b`} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
              <div style={{ height: 12, width: `${Math.max(3, frac * 78)}%`, background: STRAT_COLOR[t], opacity: t === strategy ? 0.95 : 0.45, borderRadius: 3 }} />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{sci(all[t].total)}</span>
            </div>,
          ];
        })}
      </div>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center', marginTop: '0.35rem' }}>
        {en ? "Each bar length is proportional to the logarithm of the number of multiplications." : "Longitud de cada barra proporcional al logaritmo del número de multiplicaciones."}
      </div>
    </Widget>
  );
}

function pow10Tex(v: number) {
  const ex = Math.round(Math.log10(v));
  return ex === 0 ? '1' : ex === 1 ? '10' : `10^{${ex}}`;
}
