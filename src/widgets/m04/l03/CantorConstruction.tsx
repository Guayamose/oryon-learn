import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, Legend, RichText, LineChart, num, r2, useWidth, useNarrow } from '@/widgets/kit';

/*
  Interactivo 3 (de 5) de m04-l03: construyendo el conjunto de Cantor.
  Se eliminan tercios centrales (o, en la variante «gorda», un hueco de longitud 4^-k en cada intervalo del paso k). El
  contador muestra la longitud restante: (2/3)^n → 0 en el caso clásico y 1/2 + 2^-(n+1) → 1/2 en el gordo.
  Un punto x (arrastrable) muestra su expansión ternaria con la regla «elige 0 o 2 siempre que puedas»: x está en el
  conjunto de Cantor si y solo si nunca hace falta el dígito 1. Los dígitos 0/2, leídos como 0/1, dan un punto de [0, 1]:
  el conjunto de Cantor es no numerable aunque tenga medida nula.
*/

type Kind = 'classic' | 'fat';
const Q = 100000;
const ROWS = 5; // pasos dibujados
const NMAX = 20;
const DIGITS = 24; // dígitos que se calculan
const SHOWN = 14; // dígitos que se muestran

interface Pt {
  p: number;
  q: number;
}

const PRESETS: { label: string; pt: Pt }[] = [
  { label: '1/4', pt: { p: 1, q: 4 } },
  { label: '1/3', pt: { p: 1, q: 3 } },
  { label: '1/2', pt: { p: 1, q: 2 } },
  { label: '1/10', pt: { p: 1, q: 10 } },
  { label: '0.05', pt: { p: 5000, q: Q } },
];

/** dígitos ternarios con la regla de Cantor (aritmética entera exacta); `firstOne` = posición (desde 1) del primer 1 */
function ternary({ p, q }: Pt, K: number): { digits: number[]; firstOne: number | null } {
  let r = p;
  let alive = true;
  let firstOne: number | null = null;
  const digits: number[] = [];
  for (let k = 0; k < K; k++) {
    const t = 3 * r;
    let d: number;
    if (alive) {
      if (t <= q) {
        d = 0;
        r = t;
      } else if (t >= 2 * q) {
        d = 2;
        r = t - 2 * q;
      } else {
        d = 1;
        r = t - q;
        alive = false;
        firstOne = k + 1;
      }
    } else {
      d = Math.min(2, Math.floor(t / q));
      r = t - d * q;
    }
    digits.push(d);
  }
  return { digits, firstOne };
}

/**
 * Posición exacta del primer dígito ternario forzosamente igual a 1 (null si no hay ninguno, es decir, x ∈ C).
 * Con la regla de Cantor el resto r ∈ {0, ..., q} determina todo lo que sigue: si se repite antes de un 1, nunca habrá 1.
 */
function cantorFirstOne({ p, q }: Pt): number | null {
  const seen = new Uint8Array(q + 1);
  let r = p;
  for (let k = 1; k <= q + 2; k++) {
    const t = 3 * r;
    if (t <= q) r = t;
    else if (t >= 2 * q) r = t - 2 * q;
    else return k;
    if (seen[r]) return null;
    seen[r] = 1;
  }
  return null;
}

/** primer paso del Cantor gordo en el que x cae en un hueco abierto (null si sobrevive a los NMAX pasos) */
function fatOutAt(x: number): number | null {
  let a = 0;
  let b = 1;
  for (let k = 1; k <= NMAX; k++) {
    const gap = 4 ** -k;
    const mid = (a + b) / 2;
    if (x > mid - gap / 2 && x < mid + gap / 2) return k;
    if (x <= mid - gap / 2) b = mid - gap / 2;
    else a = mid + gap / 2;
  }
  return null;
}

/** intervalos de cada paso (0..ROWS) y longitud restante exacta hasta NMAX */
function build(kind: Kind) {
  const rows: [number, number][][] = [[[0, 1]]];
  for (let k = 1; k <= ROWS; k++) {
    const next: [number, number][] = [];
    for (const [a, b] of rows[k - 1]) {
      const gap = kind === 'classic' ? (b - a) / 3 : 4 ** -k;
      const mid = (a + b) / 2;
      next.push([a, mid - gap / 2], [mid + gap / 2, b]);
    }
    rows.push(next);
  }
  const total: number[] = [];
  for (let n = 0; n <= NMAX; n++) total.push(kind === 'classic' ? (2 / 3) ** n : 0.5 + 2 ** (-n - 1));
  return { rows, total };
}

const inRow = (row: [number, number][], x: number) => row.some(([a, b]) => x >= a - 1e-12 && x <= b + 1e-12);

export default function CantorConstruction({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [kind, setKind] = useState<Kind>('classic');
  const [n, setN] = useState(5);
  const [pt, setPt] = useState<Pt>({ p: 1, q: 4 });
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);
  const svgRef = useRef<SVGSVGElement>(null);
  const narrow = useNarrow();

  const classic = useMemo(() => build('classic'), []);
  const fat = useMemo(() => build('fat'), []);
  const cur = kind === 'classic' ? classic : fat;
  const x = pt.p / pt.q;

  const digits = useMemo(() => ternary(pt, DIGITS).digits, [pt]);
  const firstOne = useMemo(() => cantorFirstOne(pt), [pt]);

  /* primer paso en el que x sale del conjunto (exacto en el clásico; hasta NMAX en el gordo) */
  const outAt = kind === 'classic' ? firstOne : fatOutAt(x);
  const inC = outAt === null || outAt > n;

  /* punto binario asociado (solo en el caso clásico y si x ∈ C) */
  const binary = useMemo(() => {
    if (kind !== 'classic' || firstOne !== null) return null;
    const dg = ternary(pt, 24).digits;
    return { bits: dg.map((d) => d / 2), value: dg.reduce((s, d, i) => s + d / 2 / 2 ** (i + 1), 0) };
  }, [kind, firstOne, pt]);

  /* geometría */
  const H = 12;
  const rowH = 26;
  const top = 22;
  const svgH = top + (ROWS + 1) * rowH + 26;
  const PL = 14;
  const PR = 14;
  const iw = W - PL - PR;
  const X = (v: number) => PL + v * iw;
  const shownRows = Math.min(n, ROWS);

  const move = (clientX: number) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const v = Math.min(1, Math.max(0, (((clientX - rect.left) / rect.width) * W - PL) / iw));
    setPt({ p: Math.round(v * Q), q: Q });
  };

  const len = cur.total[n];
  const pieceLen = kind === 'classic' ? 3 ** -n : len / 2 ** n;
  const fmtSmall = (v: number) => (v < 1e-3 ? v.toExponential(2).replace('e-', '·10⁻').replace('+', '') : num(v, 4));

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      hint={en?'Increase step $n$ and drag or select a point. For the classical set it survives exactly when its ternary expansion needs no 1.':'Sube el paso $n$ y arrastra el punto sobre el esquema (o elige uno). Con el conjunto clásico, el punto sobrevive justo si su expansión ternaria no necesita ningún 1.'}
      onReset={() => {
        setKind('classic');
        setN(5);
        setPt({ p: 1, q: 4 });
      }}
      controls={
        <>
          <Segmented
            label={en?'What is removed':'Qué se elimina'}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'classic', label: en?'middle third':'tercio central' },
              { value: 'fat', label: en?'gap $4^{-k}$ (fat Cantor)':'hueco $4^{-k}$ (Cantor gordo)' },
            ]}
          />
          <Slider label={en?'Step $n$':'Paso $n$'} value={n} min={0} max={NMAX} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en?'Point $x$':'Punto $x$'} value={pt.p / pt.q} min={0} max={1} step={1 / Q} onChange={(v) => setPt({ p: Math.round(v * Q), q: Q })} format={(v) => num(v, 4)} color="var(--viz-5)" />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{en?'Named points:':'Puntos con nombre:'}</span>
            {PRESETS.map((s) => (
              <Button key={s.label} onClick={() => setPt(s.pt)}>
                {s.label}
              </Button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en?'intervals at step $n$':'intervalos en el paso $n$'} value={`2^${n} = ${(2 ** n).toLocaleString('en-US').replace(/,/g, ' ')}`} />
          <Readout label={en?'length of each':'longitud de cada uno'} value={kind === 'classic' ? `3^−${n} = ${fmtSmall(pieceLen)}` : fmtSmall(pieceLen)} />
          <Readout label={en?'total remaining length':'longitud total restante'} value={kind === 'classic' ? `(2/3)^${n} = ${fmtSmall(len)}` : `1/2 + 2^−${n + 1} = ${num(len, 5)}`} emphasis />
          <Readout label={en?`Does $x$ survive step $${n}$?`:`¿$x$ sobrevive al paso $${n}$?`} value={inC ? (en?'yes':'sí') : (en?`no, removed at step ${outAt ?? '?'}`:`no, sale en el paso ${outAt ?? '?'}`)} color={inC ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Callout tone={kind === 'classic' ? 'info' : 'warn'}>
            <RichText
              text={
                kind === 'classic'
                  ? (en?'Length $(2/3)^n \\to 0$: Cantor set $C = \\bigcap_n C_n$ has measure $0$ by continuity from above, yet is uncountable.':'La longitud $(2/3)^n \\to 0$: el conjunto de Cantor $C = \\bigcap_n C_n$ tiene medida $0$ por continuidad desde arriba, y sin embargo es no numerable.')
                  : (en?'Here length tends to $1/2 > 0$: the remainder is equally full of gaps (closed, interval-free) but has positive measure. Null measure is not topological smallness.':'Aquí la longitud tiende a $1/2 > 0$: el conjunto que queda es igual de «agujereado» (cerrado, sin intervalos), pero su medida es positiva. Medida nula no es lo mismo que ser pequeño topológicamente.')
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={W}
          height={svgH}
          viewBox={`0 0 ${W} ${svgH}`}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'ew-resize' }}
          role="img"
          aria-label={en?'Cantor construction steps with a draggable point':'Pasos de la construcción del conjunto de Cantor con un punto arrastrable'}
          onPointerDown={(e) => {
            (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            move(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons) move(e.clientX);
          }}
        >
          {cur.rows.slice(0, shownRows + 1).map((row, k) => {
            const y = top + k * rowH;
            return (
              <g key={k}>
                <text x={PL} y={r2(y - 4)} fontSize={10} fill="var(--ink-3)">
                  {k === 0 ? (en?'step 0: [0, 1]':'paso 0: [0, 1]') : `${en?'step':'paso'} ${k}`}
                </text>
                <rect x={PL} y={y} width={iw} height={H} rx={2} fill="var(--line)" fillOpacity={0.35} />
                {row.map(([a, b], i) => (
                  <rect key={i} x={r2(X(a))} y={y} width={r2(Math.max(0.8, (b - a) * iw))} height={H} fill="var(--viz-1)" fillOpacity={k === shownRows ? 0.95 : 0.55} />
                ))}
              </g>
            );
          })}
          {n > ROWS && (
            <text x={W - PR} y={r2(top + (shownRows + 1) * rowH + 4)} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
              {en?'diagram stops at step':'el esquema se detiene en el paso'} {ROWS}: {en?'later intervals are nearly invisible':'después los intervalos son casi invisibles'}
            </text>
          )}
          {/* punto x */}
          <line x1={r2(X(x))} x2={r2(X(x))} y1={top - 8} y2={top + (shownRows + 1) * rowH - 6} stroke="var(--viz-5)" strokeWidth={1.4} strokeDasharray="3 3" />
          {cur.rows.slice(0, shownRows + 1).map((row, k) => {
            const ok = inRow(row, x);
            const y = top + k * rowH + H / 2;
            return ok ? (
              <circle key={k} cx={r2(X(x))} cy={y} r={4.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            ) : (
              <g key={k} stroke="var(--viz-8)" strokeWidth={2} strokeLinecap="round">
                <line x1={r2(X(x) - 4)} y1={y - 4} x2={r2(X(x) + 4)} y2={y + 4} />
                <line x1={r2(X(x) - 4)} y1={y + 4} x2={r2(X(x) + 4)} y2={y - 4} />
              </g>
            );
          })}
          <circle cx={r2(X(x))} cy={r2(top + (shownRows + 1) * rowH + 2)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} style={{ cursor: 'grab' }} />
        </svg>

        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', marginTop: '0.4rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: '0.25rem' }}>
              <RichText text={kind === 'classic' ? en?`Ternary expansion of $x = ${num(x, 4)}$ (Cantor rule: $0$ or $2$ if possible):`:`Expansión ternaria de $x = ${num(x, 4)}$ (regla de Cantor: $0$ o $2$ si se puede):` : en?`With gap $4^{-k}$ there are no digits to read. The step where $x$ falls in a gap is shown.`:`Con el hueco $4^{-k}$ no hay dígitos que leer. Se ve el paso en que $x$ cae en un hueco.`} />
            </div>
            {kind === 'classic' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, fontFamily: 'var(--font-mono)', fontSize: '0.95rem' }} aria-label={en?'ternary digits':'dígitos ternarios'}>
                <span style={{ color: 'var(--ink-3)' }}>0.</span>
                {digits.slice(0, SHOWN).map((d, i) => {
                  const after = firstOne !== null && i + 1 > firstOne;
                  const bad = d === 1 && firstOne === i + 1;
                  return (
                    <span
                      key={i}
                      style={{
                        minWidth: '1.15em',
                        textAlign: 'center',
                        borderRadius: 4,
                        fontWeight: 650,
                        padding: '0 2px',
                        color: bad ? 'var(--viz-8)' : after ? 'var(--ink-3)' : 'var(--viz-3)',
                        background: bad ? 'color-mix(in srgb, var(--viz-8) 15%, transparent)' : undefined,
                        opacity: after ? 0.55 : 1,
                        outline: i + 1 === n ? '1.5px solid var(--ink-2)' : undefined,
                      }}
                    >
                      {d}
                    </span>
                  );
                })}
                <span style={{ color: 'var(--ink-3)' }}>…</span>
                <sub style={{ color: 'var(--ink-3)', alignSelf: 'flex-end' }}>3</sub>
              </div>
            )}
            {kind === 'classic' && (
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: '0.35rem' }}>
                {firstOne === null ? (
                  <RichText text={en?`$x \\in C$. Its $0/2$ digits read as $0/1$ in base 2 give $y = ${num(binary?.value ?? 0, 6)}$. This map $x \\mapsto y$ covers $[0, 1]$, so $C$ is uncountable.`:`$x \\in C$. Sus dígitos $0/2$, leídos como $0/1$ en base 2, dan $y = ${num(binary?.value ?? 0, 6)}$. Esa correspondencia $x \\mapsto y$ cubre todo $[0, 1]$: por eso $C$ es no numerable.`} />
                ) : (
                  <RichText text={en?`Digit $${firstOne}$ must be $1$: $x$ falls in the gap at step ${firstOne} and is not in $C$.`:`El dígito $${firstOne}$-ésimo es forzosamente $1$: $x$ cae en el hueco del paso ${firstOne} y no está en $C$.`} />
                )}
              </div>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <LineChart
              height={narrow ? 170 : 190}
              marker={n}
              endDots={false}
              series={[
                { name: en?'middle third: (2/3)ⁿ':'tercio central: (2/3)ⁿ', points: classic.total.map((v, i) => [i, v] as [number, number]), color: 'var(--viz-1)' },
                { name: en?'fat Cantor: 1/2 + 2⁻⁽ⁿ⁺¹⁾':'Cantor gordo: 1/2 + 2⁻⁽ⁿ⁺¹⁾', points: fat.total.map((v, i) => [i, v] as [number, number]), color: 'var(--viz-2)' },
              ]}
              x={{ label: en?'step n':'paso n', domain: [0, NMAX] }}
              y={{ label: en?'remaining length':'longitud restante', domain: [0, 1] }}
            />
          </div>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en?'remaining intervals':'intervalos que quedan', color: 'var(--viz-1)', kind: 'area' },
              { label: en?'point $x$':'el punto $x$', color: 'var(--viz-5)', kind: 'dot' },
              { label: en?'removed point':'el punto ya eliminado', color: 'var(--viz-8)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
