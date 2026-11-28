import { useState } from 'react';
import { Widget, Button, Slider, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { A_K1, alphaFromLog2, log2OfPow10, logStarFromLog2, num, px } from './lib';

/*
  Interactivo 3 de m08-l11: «Lo despacio que crece α(n)».
  Pregunta: ¿cuántas veces hay que descender por la jerarquía de Ackermann para llegar a n? ¿Se llega alguna vez a 5?
  El usuario elige un tamaño n (de unidades a 10^19728) y lee log₂ n, log₂ log₂ n, log* n y α(n); la gráfica compara las
  cuatro funciones en escala logarítmica vertical y la escalera de A_k(1) muestra en qué peldaño cae n.
*/

const C_LOG = 'var(--viz-1)';
const C_LL = 'var(--viz-4)';
const C_STAR = 'var(--viz-2)';
const C_ALPHA = 'var(--viz-5)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (s: string) => s.replace(/[0-9]/g, (d) => SUP[d]);

const LMAX = 25000;
/** Pendiente: el control es cúbico para poder recorrer desde decenas hasta 10^19728 con un solo deslizador. */
const lOfS = (s: number) => LMAX * (s / 100) ** 3;
const sOfL = (L: number) => 100 * Math.cbrt(L / LMAX);

const LOG10_2POW64 = 64 * Math.log10(2);
const LOG10_2POW65536 = 65536 * Math.log10(2);

const PRESETS: { label: string; L: number }[] = [
  { label: '10³', L: 3 },
  { label: '10⁹ (mil millones)', L: 9 },
  { label: '2⁶⁴', L: LOG10_2POW64 },
  { label: '10⁸⁰ (átomos del universo)', L: 80 },
  { label: '10¹²⁰', L: 120 },
  { label: '2⁶⁵⁵³⁶', L: LOG10_2POW65536 },
];

function fmtN(L: number): string {
  if (L < 4) return String(Math.max(1, Math.round(10 ** L)));
  const r = Math.round(L);
  return `10${sup(String(r))}`;
}

const L0 = 80;

export default function AckermannGrowth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [L, setL] = useState(L0);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  // por debajo de 10^4 se muestra n redondeado a entero: las funciones se evalúan en ese mismo entero
  const y = L < 4 ? Math.log2(Math.max(1, Math.round(10 ** L))) : log2OfPow10(L);
  const ll = y > 1 ? Math.log2(y) : 0;
  const ls = logStarFromLog2(y);
  const al = alphaFromLog2(y);

  // ---------- geometría ----------
  const mL = 36;
  const mR = 10;
  const yChart = 28 + 5 * 19 + 40;
  const hChart = 150;
  const H = yChart + hChart + 48;
  const XMAX = 400;
  const cx = (x: number) => mL + (x / XMAX) * (W - mL - mR);
  const YMIN = 1;
  const YMAXV = 2000;
  const cy = (v: number) => yChart + hChart - ((Math.log10(v) - Math.log10(YMIN)) / (Math.log10(YMAXV) - Math.log10(YMIN))) * hChart;

  const xs = Array.from({ length: 201 }, (_, i) => 1 + (i / 200) * (XMAX - 1));
  const path = (f: (l: number) => number, step = false) => {
    const pts: string[] = [];
    let prev: number | null = null;
    for (const x of xs) {
      const v = f(x);
      if (!(v >= YMIN)) continue;
      // funciones enteras (log*, α): escalón, en horizontal y luego salto vertical
      if (step && prev !== null && v !== prev) pts.push(`L ${px(cx(x))} ${px(cy(prev))}`);
      pts.push(`${pts.length ? 'L' : 'M'} ${px(cx(x))} ${px(cy(v))}`);
      prev = v;
    }
    return pts.join(' ');
  };
  const fLog = (l: number) => log2OfPow10(l);
  const fLL = (l: number) => Math.log2(Math.max(1.0001, log2OfPow10(l)));
  const fStar = (l: number) => logStarFromLog2(log2OfPow10(l));
  const fAlpha = (l: number) => alphaFromLog2(log2OfPow10(l));

  // escalera de A_k(1)
  const rows = [
    { k: 0, a: '2', range: 'n ≤ 2' },
    { k: 1, a: '3', range: 'n = 3' },
    { k: 2, a: '7', range: '4 ≤ n ≤ 7' },
    { k: 3, a: '2047', range: '8 ≤ n ≤ 2047' },
    { k: 4, a: en ? 'a tower of at least 2048 twos' : 'una torre de 2048 doses o más', range: '2048 ≤ n ≤ A₄(1)' },
  ];
  const rowH = 17;

  const status =
    al <= 3
      ? { tone: 'info' as const, text: en ? `With $n$ = ${fmtN(L)}, $\\alpha(n) = ${al}$: $A_${al}(1) = ${A_K1[al]} \\ge n$ already holds.${al === 3 ? ' Up to 2047 elements, α does not exceed 3.' : ''}` : `Con $n$ = ${fmtN(L)}, $\\alpha(n) = ${al}$: ya se cumple $A_${al}(1) = ${A_K1[al]} \\ge n$.${al === 3 ? ' Hasta 2047 elementos, α no pasa de 3.' : ''}` }
      : { tone: 'good' as const, text: en ? `With $n$ = ${fmtN(L)}, $\\alpha(n) = 4$. To reach 5 requires $n > A_4(1)$, a tower of at least 2048 twos: a number with vastly more digits than atoms in the observable universe.` : `Con $n$ = ${fmtN(L)}, $\\alpha(n) = 4$. Para llegar a 5 haría falta $n > A_4(1)$, una torre de al menos 2048 doses: un número con muchísimos más dígitos que átomos tiene el universo observable.` };

  return (
    <Widget
      locale={locale}
      onReset={() => setL(L0)}
      hint={en ? "Start at 10⁸⁰, the order of magnitude of the number of atoms in the observable universe: α is 4 and log* is 5. Move the slider to 2⁶⁵⁵³⁶ and see that α does not change; in the chart, while log₂ n keeps rising, the other three functions look almost flat." : "Empieza en 10⁸⁰, el orden de magnitud del número de átomos del universo observable: α vale 4 y log* vale 5. Recorre el deslizador hasta 2⁶⁵⁵³⁶ y comprueba que α no cambia; en la gráfica, mientras log₂ n sube sin freno, las otras tres funciones parecen rectas casi planas."}
      controls={
        <>
          <Slider label={en ? "Size n (cubic scale)" : "Tamaño n (escala cúbica)"} value={sOfL(L)} min={0} max={100} step={0.05} onChange={(s) => setL(lOfS(s))} format={() => (L < 4 ? fmtN(L) : `10^${Math.round(L)}`)} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
            {PRESETS.map((p) => (
              <Button key={en ? p.label.replace('mil millones', 'one billion').replace('átomos del universo', 'atoms in the universe') : p.label} onClick={() => setL(p.L)}>
                {en ? p.label.replace('mil millones', 'one billion').replace('átomos del universo', 'atoms in the universe') : p.label}
              </Button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\log_2 n$" value={y >= 1e6 ? num(y, 0) : num(y, 1)} color={C_LOG} />
          <Readout label="$\log_2 \log_2 n$" value={y > 1 ? num(ll, 2) : '·'} color={C_LL} />
          <Readout label="$\log^* n$" value={String(ls)} color={C_STAR} emphasis />
          <Readout label="$\alpha(n)$" value={String(al)} color={C_ALPHA} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Ackermann function staircase and comparison of log n, log log n, log-star n and alpha of n" : "Escalera de la función de Ackermann y comparación de log n, log log n, log estrella n y alfa de n"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mL - 22} y={16} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {W < 480 ? (en ? 'Staircase: α(n) = first k with Aₖ(1) ≥ n' : 'La escalera: α(n) = primer k con Aₖ(1) ≥ n') : (en ? 'Staircase: α(n) is the first rung k with Aₖ(1) ≥ n' : 'La escalera: α(n) es el primer peldaño k con Aₖ(1) ≥ n')}
          </text>
          {rows.map((r, i) => {
            const y0 = 28 + i * (rowH + 2);
            const active = r.k === al;
            return (
              <g key={r.k}>
                <rect x={mL - 22} y={y0} width={px(W - mL - mR + 22)} height={rowH} rx={4} fill={active ? 'color-mix(in srgb, var(--viz-5) 18%, var(--viz-surface))' : 'var(--surface-2)'} stroke={active ? C_ALPHA : 'transparent'} strokeWidth={1.6} />
                <text x={mL - 14} y={y0 + 12} style={{ ...txt, fontSize: 10.5, fontWeight: 700, fill: active ? 'var(--ink)' : 'var(--ink-2)' }}>
                  k = {r.k}
                </text>
                <text x={mL + 34} y={y0 + 12} style={{ ...txt, fontSize: 10, fill: active ? 'var(--ink)' : 'var(--ink-2)', fontWeight: active ? 700 : 500 }}>
                  A{String.fromCharCode(0x2080 + r.k)}(1) = {r.k <= 3 ? A_K1[r.k] : r.a}
                </text>
                {W > 440 && (
                  <text x={px(W - mR - 8)} y={y0 + 12} textAnchor="end" style={{ ...txt, fontSize: 10, fill: active ? 'var(--ink)' : 'var(--ink-3)' }}>
                    α = {r.k} {en ? 'if' : 'si'} {r.range}
                  </text>
                )}
              </g>
            );
          })}

          {/* gráfica */}
          <text x={mL - 22} y={yChart - 12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {W < 480 ? (en ? 'Four functions of n (logarithmic vertical axis)' : 'Cuatro funciones de n (eje vertical logarítmico)') : (en ? 'Four functions of n (logarithmic vertical axis; horizontal axis: digits of n)' : 'Cuatro funciones de n (eje vertical logarítmico, eje horizontal: dígitos de n)')}
          </text>
          <line x1={mL} x2={W - mR} y1={yChart + hChart} y2={yChart + hChart} stroke="var(--line-strong)" />
          <line x1={mL} x2={mL} y1={yChart} y2={yChart + hChart} stroke="var(--line-strong)" />
          {[1, 10, 100, 1000].map((v) => (
            <g key={v}>
              <line x1={mL} x2={W - mR} y1={px(cy(v))} y2={px(cy(v))} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={mL - 5} y={px(cy(v) + 3)} textAnchor="end" style={{ ...txt, fontSize: 9 }}>
                {v}
              </text>
            </g>
          ))}
          {[0, 100, 200, 300, 400].map((x) => (
            <text key={x} x={px(cx(x))} y={yChart + hChart + 13} textAnchor={x === 0 ? 'start' : x === 400 ? 'end' : 'middle'} style={{ ...txt, fontSize: 9 }}>
              {x === 0 ? '1' : `10${sup(String(x))}`}
            </text>
          ))}
          <path d={path(fLog)} fill="none" stroke={C_LOG} strokeWidth={2} />
          <path d={path(fLL)} fill="none" stroke={C_LL} strokeWidth={2} />
          <path d={path(fStar, true)} fill="none" stroke={C_STAR} strokeWidth={2} />
          <path d={path(fAlpha, true)} fill="none" stroke={C_ALPHA} strokeWidth={2.4} />
          {L <= XMAX && <line x1={px(cx(L))} x2={px(cx(L))} y1={yChart} y2={yChart + hChart} stroke="var(--ink-2)" strokeDasharray="4 3" />}
          {L > XMAX && (
            <text x={W - mR} y={yChart + 12} textAnchor="end" style={{ ...txt, fontSize: 10, fontWeight: 700, fill: 'var(--ink)' }}>
              n = {fmtN(L)} {en ? 'is to the right' : 'queda a la derecha'} →
            </text>
          )}
          {/* leyenda */}
          {[
            { c: C_LOG, t: 'log₂ n' },
            { c: C_LL, t: 'log₂ log₂ n' },
            { c: C_STAR, t: 'log* n' },
            { c: C_ALPHA, t: 'α(n)' },
          ].map((l, i) => {
            const lx = mL - 22 + i * ((W - mL - mR + 22) / 4);
            return (
              <g key={l.t}>
                <rect x={px(lx)} y={yChart + hChart + 27} width={11} height={3.5} rx={1.7} fill={l.c} />
                <text x={px(lx + 15)} y={yChart + hChart + 32} style={{ ...txt, fontSize: 10, fill: 'var(--ink-2)', fontWeight: 600 }}>
                  {l.t}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}
