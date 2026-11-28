import { useState } from 'react';
import { Widget, Slider, Select, Readout, Legend, Callout, RichText, useWidth, useNarrow, r2 } from '@/widgets/kit';
import { FMT, roundTo, minNormal, minSub, maxFinite, sci, type FloatFormat } from './lib';

/*
  Interactivo 3 de m09-l01: regla de rango y precisión de FP32, BF16, FP16 y FP8.
  Pregunta: ¿qué formato puede guardar un valor concreto de una red y con cuánto error?
  Regla en log10 con la zona normal (barra llena) y subnormal (barra clara) de cada formato, calculadas con la
  definición de cada formato (FP8 según la tabla 1 de Micikevicius et al., 2022). El lector elige un valor típico
  (gradiente de 1e−8, activación de 7·10⁴, probabilidad de 0.9999...) y un factor de escala 2^k, como el escalado de
  la pérdida, y ve en cada formato el valor redondeado al más cercano par, si desborda, si es subnormal o se anula,
  y el error relativo. Descubre que 1e−8 desaparece en FP16 y sobrevive en BF16, y que multiplicar por 2^k lo rescata
  en FP16 sin coste de precisión (las potencias de 2 solo cambian el exponente).
*/

const ROWS: { f: FloatFormat; color: string }[] = [
  { f: FMT.fp32, color: 'var(--viz-1)' },
  { f: FMT.bf16, color: 'var(--viz-3)' },
  { f: FMT.fp16, color: 'var(--viz-2)' },
  { f: FMT.e5m2, color: 'var(--viz-7)' },
  { f: FMT.e4m3, color: 'var(--viz-5)' },
];

const PRESETS: { value: string; label: string; x: number; note: string }[] = [
  { value: 'grad', label: 'gradiente pequeño: 1e−8', x: 1e-8, note: 'Un valor de ejemplo para un gradiente pequeño.' },
  { value: 'act', label: 'activación grande: 7·10⁴', x: 7e4, note: 'Un valor atípico en una activación o en una suma de cuadrados.' },
  { value: 'prob', label: 'probabilidad: 0.9999', x: 0.9999, note: 'Con 8 u 11 bits de precisión, 0.9999 no se distingue de 1, y log(1 − p) da −∞.' },
  { value: 'w', label: 'peso: 0.02', x: 0.02, note: 'Es la desviación típica con la que se inicializan los pesos de GPT-2 y BERT.' },
  { value: 'sq', label: 'suma de 256 cuadrados de 20', x: 102400, note: '256 · 20² = 102 400 > 65 504: el máximo de FP16.' },
  { value: 'tiny', label: 'cerca del límite de FP32: 1e−40', x: 1e-40, note: 'Por debajo de 2^−126 ≈ 1.18·10^−38, FP32 y BF16 ya son subnormales.' },
];
const EN_PRESETS: Record<string, { label: string; note: string }> = {
  grad: { label: 'small gradient: 1e−8', note: 'An example value for a small gradient.' },
  act: { label: 'large activation: 7·10⁴', note: 'An outlier in an activation or a sum of squares.' },
  prob: { label: 'probability: 0.9999', note: 'With 8 or 11 bits of precision, 0.9999 is indistinguishable from 1, and log(1 − p) gives −∞.' },
  w: { label: 'weight: 0.02', note: 'The standard deviation used to initialize GPT-2 and BERT weights.' },
  sq: { label: 'sum of 256 squares of 20', note: '256 · 20² = 102 400 > 65 504: the FP16 maximum.' },
  tiny: { label: 'near the FP32 limit: 1e−40', note: 'Below 2^−126 ≈ 1.18·10^−38, FP32 and BF16 are subnormal.' },
};

/** nombre corto: FP32, BF16, FP16, E5M2, E4M3 */
const shortName = (f: FloatFormat) => f.label.replace(/^.*\((.*)\)$/, '$1').replace('FP8 ', '');

type Status = 'ok' | 'sub' | 'zero' | 'over';
const STATUS_LABEL: Record<Status, string> = { ok: 'normal', sub: 'subnormal', zero: 'se anula', over: 'desborda' };

function classify(x: number, f: FloatFormat): { v: number; st: Status; rel: number } {
  const v = roundTo(x, f);
  if (!Number.isFinite(v)) return { v, st: 'over', rel: NaN };
  if (v === 0) return { v, st: 'zero', rel: 1 };
  const rel = Math.abs(v - x) / Math.abs(x);
  return { v, st: Math.abs(v) < minNormal(f) ? 'sub' : 'ok', rel };
}

const LMIN = -46;
const LMAX = 40;

export default function FormatRuler({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640);
  const [preset, setPreset] = useState('grad');
  const [lx, setLx] = useState(-8);
  const [k, setK] = useState(0);

  const x0 = 10 ** lx;
  const x = x0 * 2 ** k;
  const lxs = Math.log10(x);

  const labelW = narrow ? 44 : 64;
  const padR = 10;
  const rowH = narrow ? 24 : 26;
  const top = 8;
  const plotW = Math.max(100, W - labelW - padR);
  const H = top + ROWS.length * rowH + 30;
  const sx = (l: number) => r2(labelW + ((Math.min(LMAX, Math.max(LMIN, l)) - LMIN) / (LMAX - LMIN)) * plotW);
  const ticks: number[] = [];
  for (let t = -40; t <= 40; t += narrow ? 20 : 10) ticks.push(t);

  const res = ROWS.map((r) => ({ ...r, ...classify(x, r.f) }));
  const p = PRESETS.find((q) => q.value === preset);

  const fp16 = res.find((r) => r.f.key === 'fp16')!;
  const bf16 = res.find((r) => r.f.key === 'bf16')!;
  const msg = english
    ? fp16.st === 'zero' && bf16.st !== 'zero'
      ? { tone: 'warn' as const, text: `The value rounds to zero in FP16 but not BF16: BF16 has FP32's exponent. Raise the scale factor until FP16 stores it; at $2^{${Math.floor(Math.log2(minSub(FMT.fp16) / 2 / x0)) + 1}}$ it no longer rounds to zero, and at $2^{${Math.ceil(Math.log2(minNormal(FMT.fp16) / x0))}}$ it is normal.` }
      : fp16.st === 'over' && bf16.st === 'ok'
        ? { tone: 'warn' as const, text: 'FP16 overflows to $\\infty$ (its maximum is 65 504), but BF16 does not. Scaling down would make it fit, but would push small values in the same tensor toward underflow: FP16 range is a fixed-width window.' }
        : fp16.st === 'sub'
          ? { tone: 'info' as const, text: 'In FP16 the value is subnormal: it is stored, but with fewer bits of precision (see its relative error).' }
          : null
    : fp16.st === 'zero' && bf16.st !== 'zero'
      ? { tone: 'warn' as const, text: `En FP16 el valor se anula y en BF16 no: BF16 tiene el exponente de FP32. Sube el factor de escala hasta que FP16 lo guarde; con $2^{${Math.floor(Math.log2(minSub(FMT.fp16) / 2 / x0)) + 1}}$ deja de anularse y con $2^{${Math.ceil(Math.log2(minNormal(FMT.fp16) / x0))}}$ ya es normal.` }
      : fp16.st === 'over' && bf16.st === 'ok'
        ? { tone: 'warn' as const, text: 'FP16 desborda a $\\infty$ (su máximo es 65 504) y BF16 no. Escalar hacia abajo lo haría caber, pero empujaría hacia el underflow a los valores pequeños del mismo tensor: el rango de FP16 es una ventana de anchura fija.' }
        : fp16.st === 'sub'
          ? { tone: 'info' as const, text: 'En FP16 el valor es subnormal: se guarda, pero con menos bits de precisión (mira su error relativo).' }
          : null;

  const colTpl = narrow ? 'minmax(0, 0.9fr) minmax(0, 1.2fr) minmax(0, 0.9fr) minmax(0, 0.8fr)' : 'minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 0.9fr) minmax(0, 0.9fr)';
  const cellStyle = { minWidth: 0, overflowWrap: 'anywhere' as const, fontVariantNumeric: 'tabular-nums' as const };

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setPreset('grad');
        setLx(-8);
        setK(0);
      }}
      hint={english ? 'Choose a value and see which formats can hold it. Then increase the scale factor $2^k$ and observe what happens in FP16.' : 'Elige un valor y mira en qué formatos cabe. Después sube el factor de escala $2^k$ y observa qué pasa en FP16.'}
      controls={
        <>
          <Select
            label={english ? 'Typical value' : 'Valor típico'}
            value={preset}
            options={[...PRESETS.map((q) => ({ value: q.value, label: english ? EN_PRESETS[q.value].label : q.label })), { value: 'custom', label: english ? 'other (use slider)' : 'otro (usa el deslizador)' }]}
            onChange={(v) => {
              setPreset(v);
              const q = PRESETS.find((r) => r.value === v);
              if (q) {
                setLx(Math.log10(q.x));
                setK(0);
              }
            }}
          />
          <Slider
            label="$\log_{10}|x|$"
            value={lx}
            min={-45}
            max={39}
            step={0.01}
            onChange={(v) => {
              setLx(v);
              setPreset('custom');
            }}
            format={(v) => sci(10 ** v, 4)}
          />
          <Slider label={english ? 'scale factor $2^k$ (as in loss scaling)' : 'factor de escala $2^k$ (como el escalado de la pérdida)'} value={k} min={0} max={24} step={1} onChange={setK} format={(v) => `2^${v} = ${sci(2 ** v, 4)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Stored value $x \\cdot 2^k$' : 'Valor que se guarda $x \\cdot 2^k$'} value={sci(x, 6)} emphasis />
          {p && (
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)' }}>
              <RichText text={english ? EN_PRESETS[p.value].note : p.note} />
            </div>
          )}
          {msg && (
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={english ? 'Representable range of each format on a logarithmic scale' : 'Rango representable de cada formato en escala logarítmica'} style={{ display: 'block' }}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={sx(t)} x2={sx(t)} y1={top} y2={top + ROWS.length * rowH} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={sx(t)} y={top + ROWS.length * rowH + 16} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)' }}>
                {t === 0 ? '1' : `10^${t}`.replace('-', '−')}
              </text>
            </g>
          ))}
          {res.map((r, i) => {
            const y = top + i * rowH;
            const a = Math.log10(minSub(r.f));
            const b = Math.log10(minNormal(r.f));
            const c = Math.log10(maxFinite(r.f));
            return (
              <g key={r.f.key}>
                <text x={labelW - 6} y={y + rowH / 2} textAnchor="end" dominantBaseline="middle" style={{ fontSize: narrow ? 10.5 : 12, fontWeight: 600, fill: 'var(--ink)', fontFamily: 'var(--font-sans)' }}>
                  {shortName(r.f)}
                </text>
                <rect x={sx(a)} y={y + 6} width={Math.max(1, r2(sx(b) - sx(a)))} height={rowH - 12} fill={r.color} opacity={0.3} rx={2} />
                <rect x={sx(b)} y={y + 6} width={Math.max(1, r2(sx(c) - sx(b)))} height={rowH - 12} fill={r.color} opacity={0.9} rx={2} />
              </g>
            );
          })}
          <line x1={sx(lxs)} x2={sx(lxs)} y1={top - 4} y2={top + ROWS.length * rowH + 2} stroke="var(--ink)" strokeWidth={2} />
          {k > 0 && <line x1={sx(lx)} x2={sx(lx)} y1={top - 4} y2={top + ROWS.length * rowH + 2} stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="4 3" />}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>{english ? 'Solid bar: normal range. Light bar: subnormals, with fewer bits of precision.' : 'Barra llena: rango normal. Barra clara: subnormales, con menos bits de precisión.'}</div>
          <Legend
            items={[
              { label: english ? '$x \\cdot 2^k$, stored value' : '$x \\cdot 2^k$, el valor que se guarda', color: 'var(--ink)', kind: 'line' },
              ...(k > 0 ? [{ label: english ? 'unscaled $x$' : '$x$ sin escalar', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
            ]}
          />
        </div>
        <div role="table" aria-label={english ? 'Result in each format' : 'Resultado en cada formato'} style={{ marginTop: '0.5rem', fontSize: narrow ? '0.78rem' : '0.86rem', color: 'var(--ink)' }}>
          <div role="row" style={{ display: 'grid', gridTemplateColumns: colTpl, gap: '0.4rem', fontWeight: 600, color: 'var(--ink-2)', borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: 'var(--line)', paddingBottom: '0.2rem' }}>
            <span role="columnheader" style={cellStyle}>{english ? 'format (p)' : 'formato (p)'}</span>
            <span role="columnheader" style={cellStyle}>{english ? 'stored' : 'guardado'}</span>
            <span role="columnheader" style={cellStyle}>{english ? 'status' : 'estado'}</span>
            <span role="columnheader" style={cellStyle}>{english ? 'rel. error' : 'error rel.'}</span>
          </div>
          {res.map((r) => (
            <div key={r.f.key} role="row" style={{ display: 'grid', gridTemplateColumns: colTpl, gap: '0.4rem', padding: '0.18rem 0', borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: 'var(--line)' }}>
              <span role="cell" style={{ ...cellStyle, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: r.color, flex: '0 0 auto' }} />
                {`${shortName(r.f)} (${r.f.mbits + 1})`}
              </span>
              <span role="cell" style={cellStyle}>
                {Number.isNaN(r.v) ? 'NaN' : sci(r.v, 5)}
              </span>
              <span role="cell" style={{ ...cellStyle, fontWeight: r.st === 'ok' ? 400 : 700, color: r.st === 'ok' ? 'var(--ink-2)' : 'var(--ink)' }}>
                {english ? ({ ok: 'normal', sub: 'subnormal', zero: 'rounds to zero', over: 'overflow' } as Record<Status, string>)[r.st] : STATUS_LABEL[r.st]}
              </span>
              <span role="cell" style={cellStyle}>
                {r.st === 'over' ? '(no)' : r.rel === 0 ? '0' : sci(r.rel, narrow ? 1 : 2)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Widget>
  );
}
