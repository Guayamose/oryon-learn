import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, LiveTex, Legend, Callout, RichText, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { partialSums, ZETA2 } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 3 de m01-l05: laboratorio de hipótesis reforzadas.
  Pregunta: ¿por qué «Σ 1/k² < 2» no se puede demostrar por inducción directamente y qué hipótesis más fuerte sí?
  El lector elige una hipótesis candidata H(n): S(n) ≤ B(n) (la original S(n) < 2, la familia 2 − c/n o la familia
  a − 1/(n + ½)) y el caso base n₀. Arriba, lo que es cierto: S(n) frente a la cota. Abajo, el paso inductivo como
  presupuesto: la cota deja subir B(n+1) − B(n) y el nuevo término gasta 1/(n+1)². El paso se cierra usando solo
  la hipótesis si y solo si el cociente presupuesto/gasto es ≥ 1. Lecturas: caso base, primer n en que falla el paso
  y la expresión simbólica del margen.
*/

type Mode = 'orig' | 'c' | 'half';
const N = 30;
const OK = 'var(--viz-3)';
const BAD = 'var(--viz-8)';
const SUM = 'var(--viz-1)';
const BOUND = 'var(--viz-2)';

function boundOf(mode: Mode, c: number, a: number) {
  if (mode === 'orig') return (_n: number) => 2;
  if (mode === 'c') return (n: number) => 2 - c / n;
  return (n: number) => a - 1 / (n + 0.5);
}

/** presupuesto / gasto del paso: (B(n+1) − B(n)) · (n+1)² */
function ratioOf(mode: Mode, c: number, n: number) {
  if (mode === 'orig') return 0;
  if (mode === 'c') return (c * (n + 1)) / n;
  return ((n + 1) * (n + 1)) / ((n + 1) * (n + 1) - 0.25);
}

export default function StrengtheningLab({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('orig');
  const [c, setC] = useState(1);
  const [a, setA] = useState(5 / 3);
  const [n0, setN0] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();

  const S = useMemo(() => partialSums(N + 1), []);
  const B = boundOf(mode, c, a);

  // caso base
  const baseOk = mode === 'orig' ? S[n0] < 2 : S[n0] <= B(n0) + 1e-12;
  // primer n ≥ n₀ en que el paso falla (búsqueda exacta hasta 10⁶; analítica en la familia c)
  let firstFail: number | null = null;
  if (mode === 'orig') firstFail = n0;
  else if (mode === 'c' && c < 1) {
    const t = c / (1 - c);
    let m = Math.max(n0, Math.floor(t) - 1);
    while (ratioOf(mode, c, m) >= 1 - 1e-12) m++;
    firstFail = m;
  }
  const proven = baseOk && firstFail === null;

  // geometría de los dos paneles
  const W = Math.max(260, width);
  const ml = narrow ? 34 : 42;
  const mr = 10;
  const h1 = narrow ? 150 : 180;
  const h2 = narrow ? 110 : 130;
  const gap = 34;
  const H = 14 + h1 + gap + h2 + 26;
  const xs = (n: number) => r2(ml + ((n - 0.5) / N) * (W - ml - mr));
  const y1lo = 0.9;
  const y1hi = 2.1;
  const ys1 = (v: number) => r2(14 + (1 - (v - y1lo) / (y1hi - y1lo)) * h1);
  const top2 = 14 + h1 + gap;
  const rMax = 2.2;
  const ys2 = (v: number) => r2(top2 + (1 - Math.min(v, rMax) / rMax) * h2);
  const bw = r2(Math.max(2, ((W - ml - mr) / N) * 0.62));

  const boundPts = Array.from({ length: N }, (_, i) => `${xs(i + 1)},${ys1(Math.max(y1lo, B(i + 1)))}`).join(' ');

  const texBound = mode === 'orig' ? String.raw`H(n):\ S(n) < 2` : mode === 'c' ? String.raw`H(n):\ S(n) \le 2 - \frac{${num(c, 2)}}{n}` : String.raw`H(n):\ S(n) \le ${num(a, 3)} - \frac{1}{n + \frac12}`;
  const texMargin =
    mode === 'orig'
      ? String.raw`-\frac{1}{(n+1)^2} < 0`
      : mode === 'c'
        ? String.raw`\frac{${num(c, 2)}\,(n+1) - n}{n(n+1)^2}`
        : String.raw`\frac{1}{(n+1)^2(2n+1)(2n+3)} > 0`;

  const baseText =
    mode === 'orig'
      ? `S(${n0}) = ${num(S[n0], 3)} < 2`
      : `S(${n0}) = ${num(S[n0], 3)} ${baseOk ? '≤' : '>'} ${num(B(n0), 3)}`;

  let verdict: { tone: 'good' | 'warn'; text: string };
  if (mode === 'orig')
    verdict = {
      tone: 'warn',
      text: 'La hipótesis $S(n) < 2$ permite que $S(n)$ esté tan cerca de 2 como quieras, y entonces $S(n) + \\frac{1}{(n+1)^2}$ se pasa. El paso no se cierra en ningún $n$, aunque el enunciado sea cierto.',
    };
  else if (!baseOk)
    verdict = {
      tone: 'warn',
      text:
        mode === 'c'
          ? `El caso base falla: $S(${n0}) > 2 - c/${n0}$. Con $n_0 = ${n0}$ hace falta $c \\le ${num(n0 * (2 - S[n0]), 3)}$. Una cota más ambiciosa necesita empezar más tarde.`
          : `El caso base falla: hace falta $a \\ge S(${n0}) + \\frac{1}{${n0} + 1/2} = ${num(S[n0] + 1 / (n0 + 0.5), 4)}$.`,
    };
  else if (firstFail !== null)
    verdict = {
      tone: 'warn',
      text: `El caso base vale, pero el paso falla en $n = ${firstFail}$: la cota solo sube $\\frac{c}{n(n+1)}$, que con $c < 1$ acaba siendo menor que el término $\\frac{1}{(n+1)^2}$. La hipótesis es demasiado débil para sostenerse a sí misma.`,
    };
  else
    verdict = {
      tone: 'good',
      text:
        mode === 'c'
          ? `Inducción cerrada: $S(n) \\le 2 - ${num(c, 2)}/n < 2$ para todo $n \\ge ${n0}$${n0 > 1 ? ` (y los casos $n < ${n0}$ se comprueban a mano)` : ''}. La hipótesis reforzada es más fuerte que el enunciado y, aun así, más fácil de demostrar.`
          : `Inducción cerrada: $S(n) \\le ${num(a, 3)} - \\frac{1}{n + 1/2} < ${num(a, 3)}$ para todo $n \\ge ${n0}$. La cota real es $\\pi^2/6 \\approx 1.6449$.`,
    };

  if (en) {
    if (mode === 'orig') verdict = { tone: 'warn', text: 'The hypothesis $S(n) < 2$ allows $S(n)$ to be arbitrarily close to 2, so adding $\\frac{1}{(n+1)^2}$ may exceed 2. The step does not close for any $n$, even though the statement is true.' };
    else if (!baseOk) verdict = { tone: 'warn', text: mode === 'c'
      ? `The base case fails: $S(${n0}) > 2 - c/${n0}$. With $n_0 = ${n0}$ we need $c \\le ${num(n0 * (2 - S[n0]), 3)}$. A more ambitious bound requires starting later.`
      : `The base case fails: we need $a \\ge S(${n0}) + \\frac{1}{${n0} + 1/2} = ${num(S[n0] + 1 / (n0 + 0.5), 4)}$.` };
    else if (firstFail !== null) verdict = { tone: 'warn', text: `The base case holds, but the step fails at $n = ${firstFail}$: the bound increases by only $\\frac{c}{n(n+1)}$, which for $c < 1$ eventually becomes smaller than the term $\\frac{1}{(n+1)^2}$. The hypothesis is too weak to sustain itself.` };
    else verdict = { tone: 'good', text: mode === 'c'
      ? `Induction complete: $S(n) \\le 2 - ${num(c, 2)}/n < 2$ for every $n \\ge ${n0}$${n0 > 1 ? ` (and the cases $n < ${n0}$ are checked separately)` : ''}. The strengthened hypothesis is stronger than the statement, yet easier to prove.`
      : `Induction complete: $S(n) \\le ${num(a, 3)} - \\frac{1}{n + 1/2} < ${num(a, 3)}$ for every $n \\ge ${n0}$. The true bound is $\\pi^2/6 \\approx 1.6449$.` };
  }

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={() => {
        setMode('orig');
        setC(1);
        setA(5 / 3);
        setN0(1);
      }}
      hint={en ? 'Choose a hypothesis and adjust it until the base case and every step bar are teal.' : 'Elige una hipótesis y ajústala hasta que el caso base y todas las barras del paso queden en aguamarina.'}
      controls={
        <>
          <Segmented
            label={en ? 'Candidate hypothesis' : 'Hipótesis candidata'}
            options={[
              { value: 'orig', label: '$< 2$' },
              { value: 'c', label: '$2 - c/n$' },
              { value: 'half', label: '$a - \\frac{1}{n + 1/2}$' },
            ]}
            value={mode}
            onChange={(v) => setMode(v as Mode)}
          />
          {mode === 'c' && <Slider label="$c$" value={c} min={0.5} max={1.6} step={0.01} onChange={setC} format={(v) => num(v, 2)} color={BOUND} />}
          {mode === 'half' && <Slider label="$a$" value={a} min={1.6} max={2} step={0.001} onChange={setA} format={(v) => num(v, 3)} color={BOUND} />}
          <Slider label={en ? 'Base case $n_0$' : 'Caso base $n_0$'} value={n0} min={1} max={8} step={1} onChange={setN0} format={(v) => String(v)} />
          <LiveTex tex={texBound} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Base case' : 'Caso base'} value={baseText} color={baseOk ? OK : BAD} />
          <Readout label={en ? 'Inductive step' : 'Paso inductivo'} value={firstFail === null ? (en ? 'closes' : 'se cierra') : `${en ? 'fails at' : 'falla en'} n = ${firstFail}`} color={firstFail === null ? OK : BAD} emphasis />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
            <RichText text={en ? 'Step margin (increase in the bound minus the new term):' : 'Margen del paso (lo que sube la cota menos el término nuevo):'} />
          </div>
          <LiveTex tex={texMargin} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Partial sums against the candidate bound and the margin of the inductive step' : 'Sumas parciales frente a la cota candidata y margen del paso inductivo'} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
          {/* panel 1 */}
          <text x={ml} y={8} fontSize={11} fill="var(--ink-2)" dominantBaseline="middle">
            {en ? 'What is true: S(n) and the bound B(n)' : 'Lo que es cierto: S(n) y la cota B(n)'}
          </text>
          {[1, 1.25, 1.5, 1.75, 2].map((v) => (
            <g key={v}>
              <line x1={ml} x2={W - mr} y1={ys1(v)} y2={ys1(v)} stroke="var(--viz-grid)" />
              <text x={ml - 5} y={ys1(v)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--ink-2)">
                {num(v, 2)}
              </text>
            </g>
          ))}
          <line x1={ml} x2={W - mr} y1={ys1(ZETA2)} y2={ys1(ZETA2)} stroke="var(--ink-3)" strokeDasharray="2 3" />
          <text x={W - mr - 2} y={ys1(ZETA2) - 6} textAnchor="end" fontSize={10} fill="var(--ink-2)">
            π²/6 ≈ 1.645
          </text>
          {/* zona n < n₀ */}
          {n0 > 1 && <rect x={ml} y={14} width={r2(xs(n0) - ml - (W - ml - mr) / N / 2)} height={h1} fill="var(--surface-sunken)" opacity={0.7} />}
          <polyline points={boundPts} fill="none" stroke={BOUND} strokeWidth={2} strokeDasharray={mode === 'orig' ? '6 4' : undefined} />
          {Array.from({ length: N }, (_, i) => (
            <circle key={i} cx={xs(i + 1)} cy={ys1(S[i + 1])} r={narrow ? 2.4 : 3} fill={SUM} opacity={i + 1 < n0 ? 0.4 : 1} />
          ))}
          {/* caso base */}
          <line x1={xs(n0)} x2={xs(n0)} y1={ys1(S[n0])} y2={ys1(Math.max(y1lo, B(n0)))} stroke={baseOk ? OK : BAD} strokeWidth={2.25} strokeLinecap="round" opacity={0.85} />
          <circle cx={xs(n0)} cy={ys1(S[n0])} r={5} fill="none" stroke={baseOk ? OK : BAD} strokeWidth={2} />
          <text x={xs(n0) + 8} y={ys1(S[n0]) + 14} fontSize={10} fill="var(--ink)">
            base
          </text>

          {/* panel 2 */}
          <text x={ml} y={top2 - 14} fontSize={11} fill="var(--ink-2)" dominantBaseline="middle">
            {en ? 'The step: increase in bound / new term 1/(n+1)²' : 'El paso: lo que sube la cota / lo que suma 1/(n+1)²'}
          </text>
          {[0, 1, 2].map((v) => (
            <g key={v}>
              <line x1={ml} x2={W - mr} y1={ys2(v)} y2={ys2(v)} stroke={v === 1 ? 'var(--ink-2)' : 'var(--viz-grid)'} strokeDasharray={v === 1 ? '5 3' : undefined} />
              <text x={ml - 5} y={ys2(v)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--ink-2)">
                {v}
              </text>
            </g>
          ))}
          {Array.from({ length: N }, (_, i) => {
            const n = i + 1;
            const rv = ratioOf(mode, c, n);
            const ok = rv >= 1 - 1e-12;
            const active = n >= n0;
            const y = ys2(Math.max(rv, 0));
            return (
              <g key={n}>
                {rv > 0 ? (
                  <rect x={r2(xs(n) - bw / 2)} y={y} width={bw} height={r2(ys2(0) - y)} fill={ok ? OK : BAD} opacity={active ? 0.9 : 0.25} rx={1} />
                ) : (
                  <rect x={r2(xs(n) - bw / 2)} y={r2(ys2(0) - 3)} width={bw} height={3} fill={BAD} opacity={active ? 0.9 : 0.25} />
                )}
              </g>
            );
          })}
          {[1, 5, 10, 15, 20, 25, 30].map((n) => (
            <text key={n} x={xs(n)} y={top2 + h2 + 14} textAnchor="middle" fontSize={10} fill="var(--ink-2)">
              {n}
            </text>
          ))}
          <text x={W - mr} y={top2 + h2 + 14} textAnchor="end" fontSize={10} fill="var(--ink-2)" dy={10}>
            n
          </text>
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$S(n) = \\sum_{k \\le n} 1/k^2$', color: SUM, kind: 'dot' },
            { label: en ? 'candidate bound $B(n)$' : 'cota candidata $B(n)$', color: BOUND, kind: mode === 'orig' ? 'dash' : 'line' },
            { label: en ? 'step closes' : 'paso cerrado', color: OK, kind: 'area' },
            { label: en ? 'step open' : 'paso abierto', color: BAD, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
