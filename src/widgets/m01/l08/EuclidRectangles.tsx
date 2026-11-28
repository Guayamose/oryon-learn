import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Slider, Readout, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { extendedEuclid, euclidSquares, lameBound, fib } from './lib';

/*
  Interactivo 3 de m01-l08: Euclides como teselado con cuadrados.
  Pregunta: ¿por qué el algoritmo de Euclides termina en mcd(a, b) y de dónde salen los coeficientes de Bézout?
  Un rectángulo a × b se tesela con los mayores cuadrados posibles: cada paso del algoritmo es una franja de q_i
  cuadrados de lado r_i y el rectángulo que sobra mide r_i × r_{i+1}. El último cuadrado tiene lado mcd(a, b), y como
  cualquier cuadrado que tesele el rectángulo tesela también cada franja, el mcd es el mayor lado posible. La tabla
  acompaña cada resto con sus coeficientes r_i = s_i·a + t_i·b; las lecturas siguen la variante (el resto, que baja
  estrictamente) y comparan el número de divisiones con la cota de Lamé.
*/

const PRESETS: Record<string, { label: string; a: number; b: number }> = {
  fib: { label: '89 × 55 (Fibonacci)', a: 89, b: 55 },
  ex: { label: '240 × 46', a: 240, b: 46 },
  big: { label: '144 × 21', a: 144, b: 21 },
  coprime: { label: '41 × 29', a: 41, b: 29 },
  multiple: { label: '60 × 12 (múltiplo)', a: 60, b: 12 },
};
const STEP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];
const stepColor = (k: number) => STEP_COLORS[(k - 1) % STEP_COLORS.length];

export default function EuclidRectangles({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('fib');
  const [a0, setA0] = useState(89);
  const [b0, setB0] = useState(55);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();

  const a = Math.max(a0, b0);
  const b = Math.min(a0, b0);
  const rows = useMemo(() => extendedEuclid(a, b), [a, b]);
  const squares = useMemo(() => euclidSquares(a, b), [a, b]);
  const K = rows.length - 2; // número de divisiones
  const g = rows[K].r;
  const stepper = useStepper(K + 1, { interval: 1000, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  // al cambiar los lados se muestra el teselado completo; el reproductor permite rebobinarlo
  useEffect(() => {
    setStep(K);
    setPlaying(false);
  }, [a, b, K, setStep, setPlaying]);
  const k = Math.min(stepper.step, K);

  // geometría
  const wide = !narrow && width >= 600;
  const W = Math.max(240, wide ? Math.round((width - 12) * 0.6) : width);
  const padL = 30;
  const padR = 8;
  const padT = 22;
  const maxH = narrow ? 230 : 300;
  const s = Math.min((W - padL - padR) / a, maxH / b);
  const H = r2(padT + b * s + 10);
  const X = (u: number) => r2(padL + u * s);
  const Y = (v: number) => r2(padT + v * s);

  // rectángulo que queda sin cubrir tras el paso k
  const covered = squares.filter((q) => q.step <= k);
  let rem: { x: number; y: number; w: number; h: number } | null = null;
  if (k < K) {
    // se reconstruye avanzando el teselado k pasos
    let x = 0;
    let y = 0;
    let w = a;
    let h = b;
    for (let t = 0; t < k; t++) {
      if (w >= h) {
        const q = Math.floor(w / h);
        x += q * h;
        w -= q * h;
      } else {
        const q = Math.floor(h / w);
        y += q * w;
        h -= q * w;
      }
    }
    rem = { x, y, w, h };
  }

  const variantAll = rows.slice(1, k + 2).map((r) => r.r);
  const variantSeq = variantAll.length > 5 ? ['…', ...variantAll.slice(-4)] : variantAll;
  // fila cuya identidad de Bézout se muestra: la del resto recién calculado o, al final, la del mcd
  const curIdx = k === K ? K : k + 1;
  const cur = rows[curIdx];
  const lame = lameBound(b);

  const setFrom = (key: string) => {
    setPreset(key);
    setA0(PRESETS[key].a);
    setB0(PRESETS[key].b);
  };

  const cellStyle = (active: boolean, dim: boolean) => ({
    padding: '0.12rem 0.4rem',
    textAlign: 'right' as const,
    fontVariantNumeric: 'tabular-nums' as const,
    color: dim ? 'var(--ink-3)' : 'var(--ink)',
    fontWeight: active ? 700 : 400,
    backgroundColor: active ? 'var(--accent-softer)' : undefined,
    whiteSpace: 'nowrap' as const,
  });

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setFrom('fib');
        stepper.reset();
      }}
      hint={en ? 'Play the tiling or advance step by step. Change the sides and look for pairs that need the most divisions.' : 'Reproduce el teselado o avanza paso a paso. Cambia los lados y busca los pares que más divisiones necesitan.'}
      controls={
        <>
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={Object.entries(PRESETS).map(([v, p]) => ({ value: v, label: en ? p.label.replace('múltiplo', 'multiple') : p.label }))} onChange={setFrom} />
          <Slider label="$a$" value={a0} min={1} max={144} step={1} onChange={(v) => { setA0(v); setPreset(''); }} format={(v) => String(v)} />
          <Slider label="$b$" value={b0} min={1} max={144} step={1} onChange={(v) => { setB0(v); setPreset(''); }} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Variant: the remainder' : 'Variante: el resto'} value={variantSeq.join(' → ')} />
          <Readout label={`Bézout: $r_{${curIdx}}$`} value={`${cur.r} = ${num(cur.s, 0)}·${a} ${cur.t < 0 ? '−' : '+'} ${Math.abs(cur.t)}·${b}`} />
          <Readout label={en ? 'Divisions' : 'Divisiones'} value={String(K)} emphasis />
          <Readout label={en ? 'Lamé bound for this $b$' : 'Cota de Lamé para este $b$'} value={String(lame)} />
          {k === K && (
            <Callout tone="good">
              <RichText text={en ? `The last square has side $\\gcd(${a}, ${b}) = ${g}$ and the row before remainder 0 gives Bézout’s identity: $${g} = ${rows[K].s}\\cdot ${a} ${rows[K].t < 0 ? '-' : '+'} ${Math.abs(rows[K].t)}\\cdot ${b}$.${K === lame && K > 1 ? ` This pair reaches Lamé’s bound: no divisor $${b}$ can require more divisions (the Fibonacci pair $(${fib(lame + 2)}, ${fib(lame + 1)})$ reaches it first).` : ''}` : `El último cuadrado tiene lado $\\gcd(${a}, ${b}) = ${g}$ y la fila anterior al resto 0 da la identidad de Bézout: $${g} = ${rows[K].s}\\cdot ${a} ${rows[K].t < 0 ? '-' : '+'} ${Math.abs(rows[K].t)}\\cdot ${b}$.${K === lame && K > 1 ? ` Este par alcanza la cota de Lamé: con divisor $${b}$ no se puede hacer peor (el par de Fibonacci $(${fib(lame + 2)}, ${fib(lame + 1)})$ es el que la alcanza primero).` : ''}`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 3fr) minmax(0, 2fr)' : 'minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? `${a} by ${b} rectangle tiled with squares according to Euclid's algorithm` : `Rectángulo de ${a} por ${b} teselado con cuadrados según el algoritmo de Euclides`} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
          {/* rectángulo completo */}
          <rect x={X(0)} y={Y(0)} width={r2(a * s)} height={r2(b * s)} fill="var(--surface-sunken)" stroke="var(--ink-2)" strokeWidth={1.25} />
          <text x={r2(X(0) + (a * s) / 2)} y={padT - 7} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
            {`a = ${a}`}
          </text>
          <text x={padL - 6} y={r2(Y(0) + (b * s) / 2)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--ink-2)">
            {`${b}`}
          </text>
          {/* cuadrados colocados */}
          {covered.map((q, idx) => {
            const isCur = q.step === k;
            const last = k === K && q.step === K && idx === covered.length - 1;
            const col = stepColor(q.step);
            const side = q.side * s;
            return (
              <g key={idx}>
                <rect
                  x={r2(X(q.x) + 0.5)}
                  y={r2(Y(q.y) + 0.5)}
                  width={r2(Math.max(0.5, side - 1))}
                  height={r2(Math.max(0.5, side - 1))}
                  fill={col}
                  fillOpacity={isCur ? 0.42 : 0.2}
                  stroke={last ? 'var(--ink)' : col}
                  strokeWidth={last ? 2.5 : isCur ? 1.75 : 1}
                />
                {side > 26 && (idx === 0 || covered[idx - 1].step !== q.step) && (
                  <text x={r2(X(q.x) + side / 2)} y={r2(Y(q.y) + side / 2)} textAnchor="middle" dominantBaseline="central" fontSize={side > 60 ? 13 : 11} fill="var(--ink)" fontWeight={isCur ? 700 : 500}>
                    {q.side}
                  </text>
                )}
              </g>
            );
          })}
          {/* lo que queda por cubrir */}
          {rem && rem.w > 0 && rem.h > 0 && (
            <g>
              <rect x={X(rem.x)} y={Y(rem.y)} width={r2(rem.w * s)} height={r2(rem.h * s)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 4" />
              {rem.w * s > 48 && rem.h * s > 18 && (
                <text x={r2(X(rem.x) + (rem.w * s) / 2)} y={r2(Y(rem.y) + (rem.h * s) / 2)} textAnchor="middle" dominantBaseline="central" fontSize={11} fill="var(--ink-2)">
                  {`${Math.max(rem.w, rem.h)} × ${Math.min(rem.w, rem.h)}`}
                </text>
              )}
            </g>
          )}
        </svg>
        <Player locale={locale} stepper={stepper} label={(t) => (Math.min(t, K) === 0 ? (en ? 'start' : 'inicio') : `${en ? 'division' : 'división'} ${Math.min(t, K)} ${en ? 'of' : 'de'} ${K}`)} />
        </div>
      <div style={{ overflowX: 'auto', minWidth: 0 }}>
        <table style={{ borderCollapse: 'collapse', fontSize: '0.8rem', margin: '0 auto', fontFamily: 'var(--font-mono)' }}>
          <thead>
            <tr style={{ color: 'var(--ink-2)', borderBottom: '1px solid var(--line)' }}>
              {['i', 'r_i', 'q_i', 's_i', 't_i'].map((h) => (
                <th key={h} style={{ padding: '0.12rem 0.4rem', textAlign: 'right', fontWeight: 600 }}>
                  <RichText text={`$${h}$`} />
                </th>
              ))}
              <th style={{ padding: '0.12rem 0.4rem', textAlign: 'right', fontWeight: 600 }}>
                <RichText text={`$s_i a + t_i b$`} />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const dim = i > k + 1;
              const active = i === curIdx;
              return (
                <tr key={i}>
                  <td style={cellStyle(active, dim)}>{i}</td>
                  <td style={cellStyle(active, dim)}>{row.r}</td>
                  <td style={cellStyle(active, dim)}>{row.q !== null && i <= k ? row.q : ''}</td>
                  <td style={cellStyle(active, dim)}>{num(row.s, 0)}</td>
                  <td style={cellStyle(active, dim)}>{num(row.t, 0)}</td>
                  <td style={cellStyle(active, dim)}>{num(row.s * a + row.t * b, 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
        </div>
      </div>
    </Widget>
  );
}
