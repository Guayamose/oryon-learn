import { useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Segmented, Slider, Readout, Callout, RichText, Legend, LiveTex, useWidth, r2 } from '@/widgets/kit';
import { binom, binomModLucas, digits, int } from './lib';

/*
  Interactivo 3 de m01-l10: identidades en el triángulo de Pascal.
  Pregunta: ¿qué dicen geométricamente las identidades binomiales y por qué el triángulo módulo p es un fractal?
  El lector pulsa (o pasa el ratón por) una casilla y el triángulo resalta los términos de la identidad elegida:
  regla de Pascal, palo de hockey, suma de una fila (2ⁿ y la suma alternada) o Vandermonde (dos filas que se
  combinan en una tercera). En el modo «módulo p» las casillas se colorean por su resto: aparece el triángulo de
  Sierpinski y las lecturas comprueban el teorema de Lucas sobre la casilla elegida, con los dígitos en base p.
*/

type Mode = 'pascal' | 'hockey' | 'row' | 'vander' | 'mod';
const MODES: { value: Mode; label: string }[] = [
  { value: 'pascal', label: 'Regla de Pascal' },
  { value: 'hockey', label: 'Palo de hockey' },
  { value: 'row', label: 'Sumas de una fila' },
  { value: 'vander', label: 'Vandermonde' },
  { value: 'mod', label: 'Módulo p (Lucas)' },
];
const DEFAULT_SEL: Record<Mode, [number, number]> = {
  pascal: [6, 3],
  hockey: [8, 3],
  row: [6, 0],
  vander: [8, 4],
  mod: [21, 6],
};
const ROWS_ID = 13; // filas 0..12 en los modos de identidades
const ROWS_MOD: Record<number, number> = { 2: 32, 3: 27, 5: 25 };
const RES_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

const C_TERM = 'var(--viz-1)';
const C_TERM2 = 'var(--viz-3)';
const C_TARGET = 'var(--viz-5)';

const mix = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, var(--viz-surface))`;
const sub = (s: number[]) => s.join('');

export default function PascalIdentities({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('hockey');
  const [p, setP] = useState(2);
  const [sel, setSel] = useState<[number, number]>(DEFAULT_SEL.hockey);
  const [m, setM] = useState(5);
  const [ref, width] = useWidth<HTMLDivElement>(600, 280);

  const rows = mode === 'mod' ? ROWS_MOD[p] : ROWS_ID;
  const pad = 6;
  const W = Math.min(width, mode === 'mod' ? 560 : 680);
  const cw = (W - 2 * pad) / rows;
  const ch = mode === 'mod' ? cw * 0.86 : Math.min(cw * 0.78, 32);
  const H = r2(rows * ch + 2 * pad);
  const cx = (n: number, k: number) => r2(W / 2 + (k - n / 2) * cw);
  const cy = (n: number) => r2(pad + n * ch + ch / 2);

  const [sn, sk] = sel;
  const mEff = Math.min(m, sn);

  // papel de cada casilla según la identidad: 'target' (resultado), 'a' / 'b' (términos que se suman)
  const role = (n: number, k: number): 'target' | 'a' | 'b' | null => {
    switch (mode) {
      case 'pascal':
        if (n === sn && k === sk) return 'target';
        if (n === sn - 1 && (k === sk - 1 || k === sk)) return 'a';
        return null;
      case 'hockey':
        if (n === sn && k === sk) return 'target';
        if (sk >= 1 && k === sk - 1 && n >= sk - 1 && n <= sn - 1) return 'a';
        return null;
      case 'row':
        return n === sn ? 'a' : null;
      case 'vander': {
        if (n === sn && k === sk) return 'target';
        const r = sk;
        if (n === mEff && k <= r && r - k <= sn - mEff) return 'a';
        if (n === sn - mEff && k <= r && r - k <= mEff) return n === mEff ? 'a' : 'b';
        return null;
      }
      default:
        return n === sn && k === sk ? 'target' : null;
    }
  };

  const changeMode = (md: Mode) => {
    setMode(md);
    setSel(DEFAULT_SEL[md]);
    if (md === 'vander') setM(5);
  };

  const pick = (n: number, k: number) => {
    if (mode === 'row') setSel([n, 0]);
    else setSel([n, k]);
    if (mode === 'vander' && m > n) setM(Math.floor(n / 2));
  };

  // lecturas por modo
  let readouts: ReactNode = null;
  let formula = '';
  let general = '';
  if (mode === 'pascal') {
    const ok = sn >= 1 && sk >= 1 && sk <= sn - 1;
    general = String.raw`Regla de Pascal: $\binom{n}{k} = \binom{n-1}{k-1} + \binom{n-1}{k}$`;
    formula = ok
      ? String.raw`\binom{${sn}}{${sk}} = \binom{${sn - 1}}{${sk - 1}} + \binom{${sn - 1}}{${sk}} = ${binom(sn - 1, sk - 1)} + ${binom(sn - 1, sk)} = ${binom(sn, sk)}`
      : String.raw`\binom{${sn}}{${sk}} = 1 \quad \text{(borde del triángulo)}`;
    readouts = (
      <Callout tone="info">
        <RichText text={en ? 'Fix one element: the subsets of size $k$ containing it number $\\binom{n-1}{k-1}$, and those without it number $\\binom{n-1}{k}$.' : 'Fija un elemento: los subconjuntos de tamaño $k$ que lo contienen son $\\binom{n-1}{k-1}$ y los que no, $\\binom{n-1}{k}$.'} />
      </Callout>
    );
  } else if (mode === 'hockey') {
    const terms = sk >= 1 ? Array.from({ length: sn - sk + 1 }, (_, i) => binom(sk - 1 + i, sk - 1)) : [];
    general = String.raw`Palo de hockey: $\sum_{i=r}^{n} \binom{i}{r} = \binom{n+1}{r+1}$`;
    formula =
      sk >= 1
        ? String.raw`\sum_{i=${sk - 1}}^{${sn - 1}} \binom{i}{${sk - 1}} = ${terms.join(' + ')} = ${binom(sn, sk)} = \binom{${sn}}{${sk}}`
        : String.raw`\text{elige una casilla con } k \ge 1`;
    readouts = (
      <>
        <Readout label={en ? 'Terms' : 'Sumandos'} value={String(terms.length)} />
        {sk >= 1 ? (
          <Callout tone="info">
            <RichText
              text={en ? String.raw`A subset of size $${sk}$ of $\{1, \dots, ${sn}\}$ is determined by its largest element $j$ and the remaining $${sk - 1}$ elements chosen from $\{1, \dots, j - 1\}$: one term per $j$.` : String.raw`Un subconjunto de tamaño $${sk}$ de $\{1, \dots, ${sn}\}$ queda determinado por su mayor elemento $j$ y los $${sk - 1}$ restantes, elegidos de $\{1, \dots, j - 1\}$: un sumando por cada $j$.`}
            />
          </Callout>
        ) : (
          <Callout tone="warn">
            <RichText text={en ? 'Select a cell away from the left edge ($k \\ge 1$): the stick lies on diagonal $k - 1$.' : 'Elige una casilla que no esté en el borde izquierdo ($k \\ge 1$): el mango del palo está en la diagonal $k - 1$.'} />
          </Callout>
        )}
      </>
    );
  } else if (mode === 'row') {
    const row = Array.from({ length: sn + 1 }, (_, k) => binom(sn, k));
    const sq = row.reduce((a, b) => a + b * b, 0);
    general = 'El teorema del binomio en $(1 + 1)^n$.';
    formula = String.raw`\sum_k \binom{${sn}}{k} = ${row.join(' + ')} = ${int(2 ** sn)} = 2^{${sn}}`;
    readouts = (
      <>
        <Readout label={en ? 'Alternating sum' : 'Suma alternada'} tex value={String.raw`\textstyle\sum_k (-1)^k \binom{${sn}}{k} = ${sn === 0 ? 1 : 0}`} />
        <Readout label={en ? 'Sum of squares' : 'Suma de cuadrados'} tex value={String.raw`${int(sq)} = \binom{${2 * sn}}{${sn}}`} />
        <Callout tone="info">
          <RichText text={en ? 'The alternating sum is $(1 - 1)^n$: there are equally many subsets of even and odd size. The squares are Vandermonde with $m = n = r$.' : 'La suma alternada es $(1 - 1)^n$: hay tantos subconjuntos de tamaño par como impar. Los cuadrados son Vandermonde con $m = n = r$.'} />
        </Callout>
      </>
    );
  } else if (mode === 'vander') {
    const r = sk;
    const terms: string[] = [];
    for (let k = 0; k <= r; k++) {
      const a = binom(mEff, k);
      const b = binom(sn - mEff, r - k);
      if (a && b) terms.push(String.raw`${a}\cdot ${b}`);
    }
    general = String.raw`Vandermonde: $\sum_k \binom{m}{k}\binom{n}{r-k} = \binom{m+n}{r}$`;
    formula = String.raw`\sum_k \binom{${mEff}}{k}\binom{${sn - mEff}}{${r} - k} = ${terms.join(' + ') || '0'} = ${binom(sn, r)} = \binom{${sn}}{${r}}`;
    readouts = (
      <>
        <Readout label={en ? 'Rows combined' : 'Filas que se combinan'} tex value={String.raw`m = ${mEff},\; n = ${sn - mEff}`} />
        <Callout tone="info">
          <RichText text={en ? String.raw`A committee of $${r}$ chosen from $${mEff}$ people in one group and $${sn - mEff}$ in another: $k$ from the first and $${r} - k$ from the second.` : String.raw`Un comité de $${r}$ entre $${mEff}$ personas de un grupo y $${sn - mEff}$ de otro: $k$ del primero y $${r} - k$ del segundo.`} />
        </Callout>
      </>
    );
  } else {
    const dn = digits(sn, p);
    const dk = digits(sk, p);
    const len = Math.max(dn.length, dk.length);
    while (dn.length < len) dn.push(0);
    while (dk.length < len) dk.push(0);
    const prodTex = dn
      .map((d, i) => String.raw`\tbinom{${d}}{${dk[i]}}`)
      .reverse()
      .join('');
    const prod = dn.reduce((acc, d, i) => (acc * binom(d, dk[i])) % p, 1);
    const nonzeroRow = Array.from({ length: sn + 1 }, (_, k) => binomModLucas(sn, k, p)).filter((v) => v !== 0).length;
    const factors = digits(sn, p)
      .map((d) => `(${d}+1)`)
      .reverse()
      .join('');
    general = String.raw`Lucas, dígito a dígito: $${sn} = (${sub([...dn].reverse())})_{${p}}$ y $${sk} = (${sub([...dk].reverse())})_{${p}}$.`;
    formula = String.raw`\binom{${sn}}{${sk}} = ${int(binom(sn, sk))} \equiv ${prodTex} \equiv ${prod} \pmod{${p}}`;
    readouts = (
      <>
        <Readout label={en ? 'Direct remainder' : 'Resto directo'} tex value={String.raw`${int(binom(sn, sk))} \bmod ${p} = ${binom(sn, sk) % p}`} />
        <Readout label={`${en ? 'Nonzero entries in row' : 'No nulos en la fila'} ${sn}`} value={String(nonzeroRow)} emphasis />
        <Callout tone="info">
          <RichText text={en ? String.raw`By Lucas, row $${sn}$ has $${factors} = ${nonzeroRow}$ entries not divisible by $${p}$: one for each choice of digits $k_i \le n_i$.` : String.raw`Por Lucas, la fila $${sn}$ tiene $${factors} = ${nonzeroRow}$ entradas no divisibles por $${p}$: una por cada elección de dígitos $k_i \le n_i$.`} />
        </Callout>
      </>
    );
  }

  if (en) {
    general = general.replace('Regla de Pascal', 'Pascal’s rule').replace('Palo de hockey', 'Hockey-stick identity').replace('El teorema del binomio en', 'The binomial theorem at').replace('Lucas, dígito a dígito', 'Lucas, digit by digit').replace('$ y $', '$ and $');
    formula = formula.replace('borde del triángulo', 'edge of the triangle').replace('elige una casilla con', 'select a cell with');
  }
  return (
    <Widget
      locale={locale}
      onReset={() => {
        changeMode('hockey');
        setP(2);
      }}
      hint={en ? 'Select or hover over a cell: the triangle highlights the terms of the identity ending there.' : 'Pulsa o pasa el ratón por una casilla: el triángulo resalta los términos de la identidad que acaba en ella.'}
      controls={
        <>
          <Select label={en ? 'Identity' : 'Identidad'} value={mode} options={MODES.map(o => ({ ...o, label: en ? ({ pascal: 'Pascal’s rule', hockey: 'Hockey-stick identity', row: 'Row sums', vander: 'Vandermonde', mod: 'Modulo p (Lucas)' } as const)[o.value] : o.label }))} onChange={(v) => changeMode(v)} />
          {mode === 'mod' && (
            <Segmented
              label={en ? 'Prime $p$' : 'Primo $p$'}
              options={[
                { value: '2', label: '2' },
                { value: '3', label: '3' },
                { value: '5', label: '5' },
              ]}
              value={String(p) as '2' | '3' | '5'}
              onChange={(v) => {
                const pp = Number(v);
                setP(pp);
                if (sn >= ROWS_MOD[pp]) setSel([ROWS_MOD[pp] - 1, Math.min(sk, ROWS_MOD[pp] - 1)]);
              }}
            />
          )}
          {mode === 'vander' && (
            <Slider label={en ? 'Size of first group $m$' : 'Tamaño del primer grupo $m$'} value={mEff} min={0} max={sn} step={1} onChange={setM} color={C_TERM} />
          )}
        </>
      }
      readouts={readouts}
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Pascal’s triangle' : 'Triángulo de Pascal'} style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation' }}>
          {Array.from({ length: rows }, (_, n) =>
            Array.from({ length: n + 1 }, (_, k) => {
              const x = cx(n, k);
              const y = cy(n);
              const w = r2(Math.max(1, cw - (mode === 'mod' ? 1 : 2.5)));
              const h = r2(Math.max(1, ch - (mode === 'mod' ? 1 : 2.5)));
              let fill: string;
              let text = 'var(--ink-2)';
              const rl = role(n, k);
              if (mode === 'mod') {
                const res = binomModLucas(n, k, p);
                fill = res === 0 ? 'var(--surface-2)' : RES_COLORS[(res - 1) % RES_COLORS.length];
              } else if (rl === 'target') {
                fill = C_TARGET;
                text = 'var(--viz-surface)';
              } else if (rl === 'a') {
                fill = mix(C_TERM, 38);
                text = 'var(--ink)';
              } else if (rl === 'b') {
                fill = mix(C_TERM2, 42);
                text = 'var(--ink)';
              } else fill = 'var(--surface-2)';
              const isSel = n === sn && k === sk;
              const v = binom(n, k);
              const fs = Math.min(13, cw * (v >= 100 ? 0.34 : 0.42));
              return (
                <g key={`${n}-${k}`} onMouseEnter={() => pick(n, k)} onClick={() => pick(n, k)} style={{ cursor: 'pointer' }}>
                  <rect
                    x={r2(x - w / 2)}
                    y={r2(y - h / 2)}
                    width={w}
                    height={h}
                    rx={mode === 'mod' ? 1.5 : 5}
                    style={{ fill }}
                    stroke={isSel && mode === 'mod' ? 'var(--ink)' : rl ? 'none' : 'var(--line)'}
                    strokeWidth={isSel && mode === 'mod' ? 2 : 0.8}
                  />
                  {mode !== 'mod' && (
                    <text x={x} y={r2(y + fs * 0.36)} textAnchor="middle" style={{ font: `${rl ? 700 : 500} ${r2(fs)}px var(--font-mono)`, fill: text, pointerEvents: 'none' }}>
                      {v}
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>
      </div>
      <div style={{ overflowX: 'auto', minWidth: 0, maxWidth: '100%' }}>
        <LiveTex tex={formula} caption={general} />
      </div>
      <Legend
        items={
          mode === 'mod'
            ? [
                { label: en ? `remainder 0 (divisible by ${p})` : `resto 0 (divisible por ${p})`, color: 'var(--ink-3)', kind: 'area' },
                ...Array.from({ length: p - 1 }, (_, i) => ({ label: `${en ? 'remainder' : 'resto'} ${i + 1}`, color: RES_COLORS[i], kind: 'dot' as const })),
              ]
            : mode === 'row'
              ? [{ label: en ? 'selected row' : 'fila elegida', color: C_TERM, kind: 'area' }]
              : mode === 'vander'
                ? [
                    { label: `${en ? 'row' : 'fila'} $m = ${mEff}$`, color: C_TERM, kind: 'area' },
                    { label: `${en ? 'row' : 'fila'} $n = ${sn - mEff}$`, color: C_TERM2, kind: 'area' },
                    { label: en ? 'result' : 'resultado', color: C_TARGET, kind: 'area' },
                  ]
                : [
                    { label: en ? 'terms' : 'sumandos', color: C_TERM, kind: 'area' },
                    { label: en ? 'result' : 'resultado', color: C_TARGET, kind: 'area' },
                  ]
        }
      />
    </Widget>
  );
}
