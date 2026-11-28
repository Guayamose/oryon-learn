import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { blockHuffman, blockTable, h2, num, px } from './lib';

/*
  Interactivo 4 de m07-l05: «Huffman frente a bloques».
  Pregunta: ¿cuánto desperdicia Huffman con una fuente muy sesgada y cuánto hay que agrandar el bloque para llegar a la entropía?
  Para una fuente binaria con P(a) = p y un tamaño de bloque k, se construye el Huffman de los 2^k bloques y se dibuja la
  longitud por símbolo L_k / k junto a h₂(p) y a la cota h₂(p) + 1/k. Con p = 0.95 y k = 1 el código gasta 1 bit donde
  bastan 0.286: el exceso es 3.5 veces la entropía. Un selector cambia entre bits por símbolo y exceso en escala logarítmica.
*/

const KMAX = 12;
const C_HUFF = 'var(--viz-1)';
const C_BOUND = 'var(--viz-2)';
const C_RAW = 'var(--ink-3)';
const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

type Mode = 'bits' | 'exceso';

export default function HuffmanBlocks({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState(0.95);
  const [k, setK] = useState(2);
  const [mode, setMode] = useState<Mode>('bits');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const hp = h2(p);
  const per = useMemo(() => Array.from({ length: KMAX }, (_, i) => blockHuffman(p, i + 1).total / (i + 1)), [p]);
  const table = useMemo(() => (k <= 3 ? blockTable(p, k) : []), [p, k]);
  const Lk = per[k - 1];
  const red = Lk - hp;
  const firstOk = per.findIndex((v) => v <= 1.1 * hp + 1e-12) + 1;

  // ---------- geometría ----------
  const padL = narrow ? 36 : 44;
  const padR = 12;
  const top = 14;
  const H = 250;
  const base = H - 40;
  const xk = (kk: number) => padL + ((kk - 1) / (KMAX - 1)) * (w - padL - padR);
  const LOGMIN = 1e-3;
  const yv = (v: number) => {
    if (mode === 'bits') return base - (Math.min(Math.max(v, 0), 1.3) / 1.3) * (base - top);
    const t = (Math.log10(Math.min(Math.max(v, LOGMIN), 1.2)) - Math.log10(LOGMIN)) / (Math.log10(1.2) - Math.log10(LOGMIN));
    return base - t * (base - top);
  };
  const ticksY = mode === 'bits' ? [0, 0.25, 0.5, 0.75, 1] : [0.001, 0.01, 0.1, 1];
  const fmtY = (t: number) => (mode === 'bits' ? t.toFixed(t === 0 || t === 0.5 || t === 1 ? 1 : 2) : String(t));

  // series
  const huffVals = per.map((v) => (mode === 'bits' ? v : Math.max(v - hp, 0)));
  const boundVals = Array.from({ length: KMAX }, (_, i) => (mode === 'bits' ? hp + 1 / (i + 1) : 1 / (i + 1)));
  const polyline = (vals: number[]) => vals.map((v, i) => `${px(xk(i + 1))},${px(yv(v))}`).join(' ');

  const status = (() => {
    if (p < 0.52) return { tone: 'info' as const, text: en ? 'With $p \\approx 0.5$ the source is nearly uniform: $h_2 \\approx 1$ and one bit per symbol is optimal. Move $p$ toward 1.' : 'Con $p \\approx 0.5$ la fuente ya es casi uniforme: $h_2 \\approx 1$ y un bit por símbolo es óptimo. Desplaza $p$ hacia 1.' };
    if (k === 1)
      return {
        tone: 'warn' as const,
        text: en ? `With $k = 1$ the code is 0 and 1: it uses **1 bit** per symbol, although entropy is $${num(hp, 3)}$. It uses ${num(1 / hp, 1)} times the required amount.` : `Con $k = 1$ el código es 0 y 1: gasta **1 bit** por símbolo, aunque la entropía es $${num(hp, 3)}$. Gasta ${num(1 / hp, 1)} veces lo necesario.`,
      };
    if (red < 0.01) return { tone: 'good' as const, text: en ? `With blocks of ${k} symbols, excess is only $${num(red, 3)}$ bits per symbol, below the bound $1/k = ${num(1 / k, 3)}$.` : `Con bloques de ${k} símbolos el exceso es de solo $${num(red, 3)}$ bits por símbolo, por debajo de la cota $1/k = ${num(1 / k, 3)}$.` };
    return {
      tone: 'info' as const,
      text: en ? `Blocks of ${k}: $L_k/k = ${num(Lk, 3)}$ versus $h_2 = ${num(hp, 3)}$. Excess ${num(red, 3)} respects bound 1/k = ${num(1 / k, 3)}; the table now has ${2 ** k} codewords.` : `Bloques de ${k}: $L_k/k = ${num(Lk, 3)}$ frente a $h_2 = ${num(hp, 3)}$. El exceso ${num(red, 3)} respeta la cota 1/k = ${num(1 / k, 3)}; a cambio, la tabla ya tiene ${2 ** k} palabras.`,
    };
  })();

  return (
    <Widget locale={locale}
      onReset={() => {
        setP(0.95);
        setK(2);
        setMode('bits');
      }}
      hint={en ? 'Increase bias $p$ and watch the blue line separate from entropy. Then increase block size $k$: each added symbol doubles the table.' : 'Sube el sesgo $p$ y mira cómo se despega la línea azul de la entropía. Después aumenta el bloque $k$: cada símbolo nuevo del bloque cuesta un factor 2 en la tabla.'}
      controls={
        <>
          <Slider label={en ? 'Probability of a' : 'Probabilidad de a'} value={p} min={0.5} max={0.995} step={0.005} onChange={setP} format={(v) => num(v, 3)} color="var(--viz-1)" />
          <Slider label={en ? 'Block size k' : 'Tamaño del bloque k'} value={k} min={1} max={KMAX} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => `${v}`} color="var(--viz-3)" />
          <Segmented label={en ? 'Vertical axis' : 'Eje vertical'} value={mode} onChange={setMode} options={[{ value: 'bits', label: en ? 'Bits per symbol' : 'Bits por símbolo' }, { value: 'exceso', label: en ? 'Excess (log)' : 'Exceso (log)' }]} />
        </>
      }
      readouts={
        <>
          <Readout label="Huffman $L_k/k$" value={`${num(Lk, 3)} bits`} emphasis color={C_HUFF} />
          <Readout label={en ? 'Entropy $h_2(p)$' : 'Entropía $h_2(p)$'} value={`${num(hp, 3)} bits`} />
          <Readout label={en ? 'Excess $L_k/k - h_2$' : 'Exceso $L_k/k - h_2$'} value={`${num(red, 3)} bits`} />
          <Readout label={en ? 'Codewords in table' : 'Palabras de la tabla'} value={String(2 ** k)} />
          <Readout label={en ? 'Smallest $k$ with $L_k/k \\le 1.1\\,h_2$' : 'Menor $k$ con $L_k/k \\le 1.1\\,h_2$'} value={firstOk > 0 ? String(firstOk) : `> ${KMAX}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          {mode === 'bits' ? (en ? 'Bits per symbol for Huffman blocks of k symbols' : 'Bits por símbolo del Huffman de bloques de k símbolos') : (en ? 'Excess over entropy, in bits per symbol (log scale)' : 'Exceso sobre la entropía, en bits por símbolo (escala logarítmica)')}
        </div>
        <svg width={w} height={H} role="img" aria-label={en ? 'Block Huffman length per symbol versus block size' : 'Longitud por símbolo del Huffman de bloques frente al tamaño de bloque'} style={{ display: 'block', maxWidth: '100%' }}>
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={px(yv(t))} y2={px(yv(t))} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={padL - 6} y={px(yv(t))} textAnchor="end" dominantBaseline="middle" style={txt}>
                {fmtY(t)}
              </text>
            </g>
          ))}
          {Array.from({ length: KMAX }, (_, i) => (
            <text key={i} x={px(xk(i + 1))} y={base + 16} textAnchor="middle" style={{ ...txt, fontWeight: i + 1 === k ? 700 : 400, fill: i + 1 === k ? 'var(--ink)' : 'var(--ink-3)' }}>
              {i + 1}
            </text>
          ))}
          <text x={px((padL + w - padR) / 2)} y={base + 33} textAnchor="middle" style={txt}>
            {en ? 'block size k' : 'tamaño de bloque k'}
          </text>

          {mode === 'bits' && (
            <g>
              <line x1={padL} x2={w - padR} y1={px(yv(1))} y2={px(yv(1))} stroke={C_RAW} strokeWidth={1.5} strokeDasharray="2 4" />
              <text x={w - padR} y={px(yv(1) - 5)} textAnchor="end" style={{ ...txt, fill: C_RAW }}>
              {en ? 'uncompressed (1 bit)' : 'sin comprimir (1 bit)'}
              </text>
              <line x1={padL} x2={w - padR} y1={px(yv(hp))} y2={px(yv(hp))} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
              <text x={w - padR} y={px(yv(hp) + 14)} textAnchor="end" style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600 }}>
                {en ? 'entropy h₂(p)' : 'entropía h₂(p)'}
              </text>
            </g>
          )}

          <polyline points={polyline(boundVals)} fill="none" stroke={C_BOUND} strokeWidth={1.8} strokeDasharray="1 4" strokeLinecap="round" />
          <polyline points={polyline(huffVals)} fill="none" stroke={C_HUFF} strokeWidth={2.2} />
          {huffVals.map((v, i) => {
            const sel = i + 1 === k;
            const clamped = mode === 'exceso' && v < LOGMIN;
            return (
              <g key={i} style={{ cursor: 'pointer' }} onClick={() => setK(i + 1)}>
                <circle cx={px(xk(i + 1))} cy={px(yv(v))} r={sel ? 6.5 : 4} fill={sel ? C_HUFF : 'var(--viz-surface)'} stroke={C_HUFF} strokeWidth={2} opacity={clamped ? 0.5 : 1} />
                <rect x={px(xk(i + 1) - 12)} y={top} width={24} height={base - top} fill="transparent" />
              </g>
            );
          })}
          {/* etiqueta de la cota */}
          <text x={px(xk(KMAX) - 4)} y={px(yv(boundVals[KMAX - 1]) - 8)} textAnchor="end" style={{ ...txt, fill: C_BOUND, fontWeight: 600 }}>
            {mode === 'bits' ? 'cota h₂ + 1/k' : 'cota 1/k'}
          </text>
          {/* guía del k elegido */}
          <line x1={px(xk(k))} x2={px(xk(k))} y1={px(yv(huffVals[k - 1]) + 8)} y2={base} stroke={C_HUFF} strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
          <text x={px(k >= KMAX - 1 ? xk(k) - 10 : xk(k) + 10)} y={px(yv(huffVals[k - 1]) - 10)} textAnchor={k >= KMAX - 1 ? 'end' : 'start'} style={{ ...txt, fill: C_HUFF, fontWeight: 700 }}>
            {num(huffVals[k - 1], 3)}
          </text>
        </svg>

        {table.length > 0 && (
          <div style={{ margin: '0.5rem 0 0 0.25rem', minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>
              {en ? `Code table for blocks of ${k} ${k === 1 ? 'symbol' : 'symbols'}` : `Tabla del código para bloques de ${k} ${k === 1 ? 'símbolo' : 'símbolos'}`}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.7rem' }}>
              {table.map((row) => (
                <span key={row.block} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, fontVariantNumeric: 'tabular-nums', font: '400 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
                  <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--ink)', fontWeight: 700 }}>{row.block}</code>
                  <span>{num(row.prob, row.prob < 0.01 ? 4 : 3)}</span>
                  <span aria-hidden="true">→</span>
                  <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: C_HUFF, fontWeight: 700 }}>{row.word}</code>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </Widget>
  );
}
