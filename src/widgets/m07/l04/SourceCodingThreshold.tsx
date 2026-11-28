import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { h2, num, optimalError, optimalSets, probText, px, typicalStats } from './lib';

/*
  Interactivo 4 de m07-l04: «El umbral de la compresión».
  Pregunta: ¿qué probabilidad de error tiene el mejor código de bloque de longitud fija con tasa R, y cómo depende de n?
  Para una Bernoulli(p), el mejor código con 2^(nR) palabras indexa las 2^(nR) secuencias más probables; su error es 1 menos la
  masa de ese conjunto (cálculo exacto por clases). Al crecer n la curva R ↦ P_e se endurece hasta un escalón en R = h₂(p):
  a la izquierda el error tiende a 1 (recíproco fuerte) y a la derecha a 0 (alcanzabilidad).
*/

const NS = [10, 30, 100, 300, 1000] as const;
const P0 = 0.1;
const FLOOR = 1e-9;
const NR = 200;

export default function SourceCodingThreshold({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState(P0);
  const [R, setR] = useState(0.55);
  const [nSel, setNSel] = useState<string>('100');
  const [logY, setLogY] = useState<'lin' | 'log'>('lin');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const H = h2(p);
  const sets = useMemo(() => NS.map((n) => optimalSets(n, p)), [p]);
  const curves = useMemo(() => sets.map((o) => Array.from({ length: NR + 1 }, (_, i) => optimalError(o, i / NR))), [sets]);

  const idx = NS.findIndex((n) => String(n) === nSel);
  const n = NS[idx];
  const peOpt = curves[idx][Math.round(R * NR)];
  const peExact = optimalError(sets[idx], R);
  const typ = R > H + 1e-9 ? typicalStats(n, p, R - H) : null;
  const peTyp = typ ? Math.max(0, 1 - typ.prob) : 1;

  // ---------- geometría ----------
  const Hh = narrow ? 270 : 380;
  const m = { l: 46, r: 14, t: 14, b: 38 };
  const X = (v: number) => px(m.l + v * (w - m.l - m.r));
  const yv = (e: number) => (logY === 'lin' ? e : Math.max(0, 1 + Math.log10(Math.max(FLOOR, e)) / 9));
  const Y = (e: number) => px(m.t + (1 - yv(e)) * (Hh - m.t - m.b));
  const curvePath = (c: number[]) => c.map((e, i) => `${i === 0 ? 'M' : 'L'}${X(i / NR)},${Y(e)}`).join('');

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };
  const yTicks = logY === 'lin' ? [0, 0.25, 0.5, 0.75, 1] : [1, 1e-3, 1e-6, 1e-9];
  const yLabel = (v: number) => (logY === 'lin' ? String(v) : v === 1 ? '1' : `10⁻${String(-Math.log10(v)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])}`);

  const reset = () => {
    setP(P0);
    setR(0.55);
    setNSel('100');
    setLogY('lin');
  };

  const note = (() => {
    if (R < H - 0.005) return { tone: 'warn' as const, text: en ? `With $R < H$ the code has too little room for the likely sequences: error ${n >= 100 ? 'is already almost 1' : 'approaches 1 as $n$ grows'} and no design avoids this (strong converse).` : `Con $R < H$ el código no tiene sitio para tantas secuencias probables: el error ${n >= 100 ? 'ya es casi 1' : 'sube hacia 1 al crecer $n$'} y ningún diseño lo evita (recíproco fuerte).` };
    if (R <= H + 0.005) return { tone: 'info' as const, text: en ? 'At $R = H$ you are at the center of the transition, where error tends neither to 0 nor to 1: it depends on the second-order term, $\\sqrt{V/n}$.' : 'Justo en $R = H$ estás en el centro de la transición, donde el error no tiende ni a 0 ni a 1: depende del segundo orden, $\\sqrt{V/n}$.' };
    return { tone: 'good' as const, text: en ? `With $R > H$, error decreases as $n$ grows: from ${probText(curves[0][Math.round(R * NR)])} at $n = 10$ to ${probText(curves[NS.length - 1][Math.round(R * NR)])} at $n = 1000$.` : `Con $R > H$ el error decae al crecer $n$: pasa de ${probText(curves[0][Math.round(R * NR)])} con $n = 10$ a ${probText(curves[NS.length - 1][Math.round(R * NR)])} con $n = 1000$.` };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Move $R$ across $H$ and change $n$. Then switch to logarithmic scale to see how error falls on the right.' : 'Arrastra $R$ de un lado a otro de $H$ y cambia $n$. Después pasa a escala logarítmica para ver cuánto cae el error a la derecha.'}
      controls={
        <>
          <Slider label={en ? 'Bias $p = \\Pr(1)$' : 'Sesgo $p = \\Pr(1)$'} value={p} min={0.05} max={0.5} step={0.01} onChange={setP} color="var(--viz-1)" />
          <Slider label={en ? 'Rate $R$ (bits per symbol)' : 'Tasa $R$ (bits por símbolo)'} value={R} min={0} max={1} step={0.005} onChange={setR} color="var(--viz-5)" />
          <Segmented label={en ? 'Block length $n$' : 'Longitud de bloque $n$'} value={nSel} onChange={setNSel} options={NS.map((v) => ({ value: String(v), label: String(v) }))} />
          <Segmented label={en ? 'Error axis' : 'Eje del error'} value={logY} onChange={setLogY} options={[{ value: 'lin', label: en ? 'linear' : 'lineal' }, { value: 'log', label: en ? 'logarithmic' : 'logarítmico' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Entropy $h_2(p)$' : 'Entropía $h_2(p)$'} value={`${num(H, 3)} bits`} color="var(--ink-2)" />
          <Readout label={en ? 'Bits per block $nR$' : 'Bits por bloque $nR$'} value={`${num(n * R, 1)} ${en ? 'of' : 'de'} ${n}`} />
          <Readout label={en ? 'Best code error' : 'Error del mejor código'} value={probText(peExact)} emphasis color="var(--viz-5)" />
          <Readout label={en ? 'Error indexing $A_\\varepsilon$, $\\varepsilon = R - H$' : 'Error indexando $A_\\varepsilon$, $\\varepsilon = R - H$'} value={typ ? probText(peTyp) : (en ? 'not applicable' : 'no aplica')} />
          <Readout label="$R - H$" value={`${num(R - H, 3)} bits`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Error probability of the best block code with $2^{nR}$ codewords' : 'Probabilidad de error del mejor código de bloque con $2^{nR}$ palabras'} />
        </div>
        <svg width={w} height={Hh} role="img" aria-label={en ? 'Best code error probability versus rate for several block lengths' : 'Probabilidad de error del mejor código frente a la tasa, para varias longitudes de bloque'} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={m.l} y={m.t} width={Math.max(0, px(X(Math.min(1, H)) - m.l))} height={Hh - m.t - m.b} fill="var(--viz-8)" opacity={0.07} />
          <rect x={X(Math.min(1, H))} y={m.t} width={Math.max(0, px(w - m.r - X(Math.min(1, H))))} height={Hh - m.t - m.b} fill="var(--viz-3)" opacity={0.07} />
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={Y(v)} y2={Y(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 6} y={Y(v)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {yLabel(v)}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <text key={v} x={X(v)} y={Hh - m.b + 16} textAnchor="middle" style={txt}>
              {v}
            </text>
          ))}
          <text x={w - m.r} y={Hh - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'rate R (bits per symbol)' : 'tasa R (bits por símbolo)'}
          </text>
          {/* abajo a la izquierda: zona vacía (las curvas están cerca de 1 a la izquierda de H) */}
          <text x={m.l + 6} y={Hh - m.b - 8} style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 600, ...halo }}>
            R &lt; H: error → 1
          </text>
          <text x={w - m.r - 6} y={Y(1) + 30} textAnchor="end" style={{ ...txt, fill: 'var(--viz-3)', fontWeight: 600, ...halo }}>
            R &gt; H: error → 0
          </text>
          {/* H */}
          <line x1={X(H)} x2={X(H)} y1={m.t} y2={Hh - m.b} stroke="var(--ink)" strokeWidth={1.75} strokeDasharray="6 4" />
          <text x={X(H) + (H > 0.75 ? -5 : 5)} y={m.t + 13} textAnchor={H > 0.75 ? 'end' : 'start'} style={{ ...txt, fill: 'var(--ink)', fontWeight: 700, ...halo }}>
            H = {num(H, 3)}
          </text>
          {/* curvas */}
          {curves.map((c, i) =>
            i === idx ? null : <path key={i} d={curvePath(c)} fill="none" stroke="var(--viz-1)" strokeWidth={1.4} opacity={0.22 + 0.13 * i} strokeLinejoin="round" />,
          )}
          <path d={curvePath(curves[idx])} fill="none" stroke="var(--viz-1)" strokeWidth={3.25} strokeLinejoin="round" />
          {/* etiqueta de la curva elegida, a la izquierda de H donde se separa de las demás */}
          {(() => {
            const rl = Math.max(0.06, H - 0.1);
            const e = curves[idx][Math.round(rl * NR)];
            return (
              <text x={X(rl) - 9} y={Y(e) + 4} textAnchor="end" style={{ ...txt, fill: 'var(--viz-1)', fontWeight: 700, ...halo }}>
                n = {n}
              </text>
            );
          })()}
          {/* punto elegido */}
          <line x1={X(R)} x2={X(R)} y1={Y(peOpt)} y2={Hh - m.b} stroke="var(--viz-5)" strokeWidth={1.5} strokeDasharray="2 3" />
          <circle cx={X(R)} cy={Y(peOpt)} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} />
        </svg>
        <Legend
          items={[
            { label: en ? 'best code for selected block $n$' : 'mejor código con bloque $n$ elegido', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'other lengths (darker = longer)' : 'otras longitudes (más intensa = más larga)', color: 'color-mix(in srgb, var(--viz-1) 50%, transparent)', kind: 'line' },
            { label: en ? 'point $(R, P_e)$' : 'punto $(R, P_e)$', color: 'var(--viz-5)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
